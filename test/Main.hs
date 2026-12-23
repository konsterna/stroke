-- | Tests for the pure evaluator of stroke-core.
--
-- Written before the implementation (strict TDD): the first run of
-- this suite against the not-yet-written 'Stroke.Eval' module is
-- the verified RED. The QuickCheck properties state the laws the
-- language itself teaches: evaluation is deterministic, an unused
-- binding never changes a result (referential transparency), and
-- map / filter / fold obey their identities.
module Main (main) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..))
import Stroke.Eval (EvalError (..), eval, evalIn)
import Stroke.Name (Name (..))
import Stroke.Value (Value (..), ValueKind (..), emptyEnv, extendEnv)
import Test.Hspec (Spec, describe, hspec, it, shouldBe)
import Test.QuickCheck (forAll, getPositive, (==>))
import qualified Test.QuickCheck as QC

main :: IO ()
main = hspec spec

-- | Run a QuickCheck property as an hspec example. (Written out by
-- hand so the suite needs no glue package: QuickCheck reports, and
-- a failed property is a failed example.)
prop :: QC.Testable prop => String -> prop -> Spec
prop name property =
  it name $ do
    result <-
      QC.quickCheckWithResult QC.stdArgs {QC.chatty = False} property
    QC.isSuccess result `shouldBe` True


-- Helpers ---------------------------------------------------------------------

num :: Integer -> Expr
num n = NumberLit (fromInteger n)

vnum :: Integer -> Value
vnum n = VNumber (fromInteger n)

listOf :: [Integer] -> Expr
listOf = ListLit . map num

vlistOf :: [Integer] -> Value
vlistOf = VList . map vnum

identityFn :: Expr
identityFn = Lambda (Name "x") (Var (Name "x"))

doubleFn :: Expr
doubleFn = Lambda (Name "x") (Arith Multiply (Var (Name "x")) (num 2))

addFn :: Expr
addFn =
  Lambda
    (Name "acc")
    (Lambda (Name "x") (Arith Add (Var (Name "acc")) (Var (Name "x"))))

genRational :: QC.Gen Rational
genRational = do
  n <- QC.arbitrary
  d <- getPositive <$> QC.arbitrary
  pure (n % d)

-- Unit tests ------------------------------------------------------------------

spec :: Spec
spec = do
  describe "literals" $ do
    it "evaluates a number literal to a number value" $
      eval (num 42) `shouldBe` Right (vnum 42)
    it "evaluates a text literal" $
      eval (TextLit "hello") `shouldBe` Right (VText "hello")
    it "evaluates a boolean literal" $
      eval (BoolLit True) `shouldBe` Right (VBool True)

  describe "arithmetic" $ do
    it "adds two numbers" $
      eval (Arith Add (num 2) (num 3)) `shouldBe` Right (vnum 5)
    it "divides exactly, as rationals" $
      eval (Arith Divide (num 1) (num 4)) `shouldBe` Right (VNumber (1 % 4))
    it "reports division by zero as data, not an exception" $
      eval (Arith Divide (num 1) (num 0)) `shouldBe` Left DivisionByZero
    it "rejects arithmetic on text" $
      eval (Arith Add (TextLit "a") (num 1))
        `shouldBe` Left (TypeMismatch KindNumber KindText)

  describe "comparison" $ do
    it "compares numbers with less-than" $
      eval (Compare LessThan (num 2) (num 3)) `shouldBe` Right (VBool True)
    it "tests equality across kinds as false, not an error" $
      eval (Compare EqualTo (num 1) (TextLit "one")) `shouldBe` Right (VBool False)
    it "refuses to compare functions" $
      eval (Compare EqualTo identityFn identityFn)
        `shouldBe` Left (NotComparable KindFunction)
    it "rejects ordering on text" $
      eval (Compare LessThan (TextLit "a") (TextLit "b"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)

  describe "if expressions" $ do
    it "takes the then branch when the condition is true" $
      eval (IfExpr (BoolLit True) (num 1) (num 2)) `shouldBe` Right (vnum 1)
    it "takes the else branch when the condition is false" $
      eval (IfExpr (BoolLit False) (num 1) (num 2)) `shouldBe` Right (vnum 2)
    it "rejects a non-boolean condition" $
      eval (IfExpr (num 1) (num 2) (num 3))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)

  describe "binding and variables" $ do
    it "looks up a let-bound name" $
      eval (Let (Name "x") (num 7) (Var (Name "x"))) `shouldBe` Right (vnum 7)
    it "reports an unbound variable by name" $
      eval (Var (Name "missing"))
        `shouldBe` Left (UnboundVariable (Name "missing"))
    it "does not leak a let binding outside its body" $
      eval (Let (Name "x") (num 1) (Var (Name "y")))
        `shouldBe` Left (UnboundVariable (Name "y"))

  describe "functions" $ do
    it "applies a lambda" $
      eval (Apply doubleFn (num 21)) `shouldBe` Right (vnum 42)
    it "captures the defining environment (closures)" $ do
      let expr =
            Let
              (Name "base")
              (num 10)
              ( Let
                  (Name "addBase")
                  (Lambda (Name "x") (Arith Add (Var (Name "x")) (Var (Name "base"))))
                  (Apply (Var (Name "addBase")) (num 5))
              )
      eval expr `shouldBe` Right (vnum 15)
    it "rejects applying a non-function" $
      eval (Apply (num 3) (num 4))
        `shouldBe` Left (TypeMismatch KindFunction KindNumber)

  describe "lists and higher-order primitives" $ do
    it "evaluates a list literal element by element" $
      eval (ListLit [num 1, Arith Add (num 1) (num 1)])
        `shouldBe` Right (vlistOf [1, 2])
    it "maps a function over a list" $
      eval (MapExpr doubleFn (listOf [1, 2, 3]))
        `shouldBe` Right (vlistOf [2, 4, 6])
    it "rejects mapping over a non-list" $
      eval (MapExpr doubleFn (num 5))
        `shouldBe` Left (TypeMismatch KindList KindNumber)
    it "filters with a predicate" $ do
      let isPositive =
            Lambda (Name "x") (Compare GreaterThan (Var (Name "x")) (num 0))
      eval (FilterExpr isPositive (listOf [2, -1, 3, 0]))
        `shouldBe` Right (vlistOf [2, 3])
    it "rejects a predicate that does not return a boolean" $
      eval (FilterExpr doubleFn (listOf [1]))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
    it "folds a list to a single value, from the left" $
      eval (FoldExpr addFn (num 0) (listOf [1, 2, 3, 4]))
        `shouldBe` Right (vnum 10)
    it "propagates an error from inside a mapped function" $
      eval (MapExpr (Lambda (Name "x") (Arith Divide (Var (Name "x")) (num 0))) (listOf [1]))
        `shouldBe` Left DivisionByZero

  describe "laws (QuickCheck)" $ do
    prop "addition of numbers commutes" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          eval (Arith Add (NumberLit a) (NumberLit b))
            == eval (Arith Add (NumberLit b) (NumberLit a))
    prop "let x = v in x is v" $
      forAll genRational $ \r ->
        eval (Let (Name "x") (NumberLit r) (Var (Name "x")))
          == Right (VNumber r)
    prop "map with the identity function changes nothing" $
      \(xs :: [Integer]) ->
        eval (MapExpr identityFn (listOf xs)) == Right (vlistOf xs)
    prop "filter with a constantly true predicate changes nothing" $
      \(xs :: [Integer]) ->
        eval (FilterExpr (Lambda (Name "x") (BoolLit True)) (listOf xs))
          == Right (vlistOf xs)
    prop "filter with a constantly false predicate empties the list" $
      \(xs :: [Integer]) ->
        eval (FilterExpr (Lambda (Name "x") (BoolLit False)) (listOf xs))
          == Right (VList [])
    prop "folding with addition sums the list" $
      \(xs :: [Integer]) ->
        eval (FoldExpr addFn (num 0) (listOf xs))
          == Right (vnum (sum xs))
    prop "an unused extra binding never changes a result" $
      \(xs :: [Integer]) ->
        let expr = MapExpr doubleFn (listOf xs)
            env = extendEnv (Name "unused") (vnum 99) emptyEnv
         in evalIn env expr == eval expr
    prop "evaluation is deterministic" $
      \(xs :: [Integer]) ->
        let expr = FoldExpr addFn (num 1) (listOf xs)
         in eval expr == eval expr
    prop "division by a non-zero rational is exact" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          b /= 0 ==>
            eval (Arith Divide (NumberLit a) (NumberLit b))
              == Right (VNumber (a / b))
