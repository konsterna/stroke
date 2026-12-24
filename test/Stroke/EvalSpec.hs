-- | Examples for the evaluator, 'Stroke.Eval': literals, the
-- operations on them, binding, functions, and the list
-- primitives. Each example states one behaviour of 'eval' as a
-- readable specification.
module Stroke.EvalSpec (spec) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..))
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
import Stroke.TestHelpers
  ( addFn
  , doubleFn
  , identityFn
  , listOf
  , num
  , vlistOf
  , vnum
  )
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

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

  describe "boolean logic" $ do
    -- The expression that must never be evaluated in the
    -- short-circuit examples below: (1 / 0) = 0, whose left side
    -- is a division by zero.
    let unreachable = Compare EqualTo (Arith Divide (num 1) (num 0)) (num 0)
    it "and is true only when both sides are true" $ do
      eval (Logic And (BoolLit True) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic And (BoolLit True) (BoolLit False)) `shouldBe` Right (VBool False)
      eval (Logic And (BoolLit False) (BoolLit True)) `shouldBe` Right (VBool False)
      eval (Logic And (BoolLit False) (BoolLit False)) `shouldBe` Right (VBool False)
    it "or is false only when both sides are false" $ do
      eval (Logic Or (BoolLit True) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit True) (BoolLit False)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit False) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit False) (BoolLit False)) `shouldBe` Right (VBool False)
    it "does not evaluate the right side of and when the left is false" $
      eval (Logic And (BoolLit False) unreachable) `shouldBe` Right (VBool False)
    it "does not evaluate the right side of or when the left is true" $
      eval (Logic Or (BoolLit True) unreachable) `shouldBe` Right (VBool True)
    it "does evaluate the right side when the left does not decide" $ do
      eval (Logic And (BoolLit True) unreachable) `shouldBe` Left DivisionByZero
      eval (Logic Or (BoolLit False) unreachable) `shouldBe` Left DivisionByZero
    it "rejects non-boolean operands" $ do
      eval (Logic And (num 1) (BoolLit True))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Logic And (BoolLit True) (num 1))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Logic Or (TextLit "a") (BoolLit False))
        `shouldBe` Left (TypeMismatch KindBool KindText)

  describe "negation" $ do
    it "negates true to false" $
      eval (Not (BoolLit True)) `shouldBe` Right (VBool False)
    it "negates false to true" $
      eval (Not (BoolLit False)) `shouldBe` Right (VBool True)
    it "negating twice returns the original value" $ do
      eval (Not (Not (BoolLit True))) `shouldBe` Right (VBool True)
      eval (Not (Not (BoolLit False))) `shouldBe` Right (VBool False)
    it "rejects a non-boolean operand" $ do
      eval (Not (num 1))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Not (TextLit "a"))
        `shouldBe` Left (TypeMismatch KindBool KindText)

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
