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
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..))
import Stroke.Blockly (BlocklyError (..), parseWorkspaceJson)
import Stroke.Eval (EvalError (..), eval, evalIn)
import Stroke.Name (Name (..))
import Stroke.Picture
  ( Colour (..)
  , Leaf (..)
  , LeafShape (..)
  , Picture (..)
  , Transform (..)
  , colourHex
  , defaultColour
  , flattenPicture
  )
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

-- Pictures --------------------------------------------------------------------

-- | A small exact rational for picture geometry: whole and half
-- units in a modest range, so generated pictures stay readable
-- when a property fails.
genSmallRational :: QC.Gen Rational
genSmallRational = QC.elements [fromInteger n / 2 | n <- [-6 .. 10]]

genColour :: QC.Gen Colour
genColour =
  QC.elements
    [Red, Orange, Yellow, Green, Blue, Purple, Pink, Brown, Black, White, Teal]

-- | One drawn thing, with no composition around it.
genLeafPicture :: QC.Gen Picture
genLeafPicture =
  QC.oneof
    [ pure EmptyPicture
    , Circle <$> genSmallRational
    , Rectangle <$> genSmallRational <*> genSmallRational
    , pure MemoPicture
    ]

-- | Pictures of bounded depth: leaves, overlays of smaller
-- pictures, and one wrapper (a colour or a transform) around a
-- smaller picture.
genPicture :: QC.Gen Picture
genPicture = QC.sized go
  where
    go size
      | size <= 1 = genLeafPicture
      | otherwise =
          let smaller = go (size `div` 2)
           in QC.oneof
                [ genLeafPicture
                , Overlay <$> smaller <*> smaller
                , Coloured <$> genColour <*> smaller
                , Translated <$> genSmallRational <*> genSmallRational <*> smaller
                , Rotated <$> genSmallRational <*> smaller
                , Scaled <$> genSmallRational <*> smaller
                ]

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

  describe "pictures" $ do
    it "evaluates a circle to a picture value" $
      eval (CircleExpr (num 50)) `shouldBe` Right (VPicture (Circle 50))
    it "evaluates a rectangle to a picture value" $
      eval (RectangleExpr (num 80) (num 50))
        `shouldBe` Right (VPicture (Rectangle 80 50))
    it "evaluates the blank block to the empty picture" $
      eval BlankExpr `shouldBe` Right (VPicture EmptyPicture)
    it "evaluates the memo block to Memo's picture" $
      eval MemoExpr `shouldBe` Right (VPicture MemoPicture)
    it "overlays two pictures, the second on top of the first" $
      eval (OverlayExpr (CircleExpr (num 50)) (RectangleExpr (num 80) (num 50)))
        `shouldBe` Right (VPicture (Overlay (Circle 50) (Rectangle 80 50)))
    it "colours a picture" $
      eval (ColourExpr Red (CircleExpr (num 50)))
        `shouldBe` Right (VPicture (Coloured Red (Circle 50)))
    it "moves a picture by the two numbers it is given" $
      eval (MoveExpr (CircleExpr (num 50)) (num 20) (num 30))
        `shouldBe` Right (VPicture (Translated 20 30 (Circle 50)))
    it "turns a picture by the degrees it is given" $
      eval (RotateExpr (CircleExpr (num 50)) (num 45))
        `shouldBe` Right (VPicture (Rotated 45 (Circle 50)))
    it "scales a picture by the factor it is given" $
      eval (ScaleExpr (CircleExpr (num 50)) (num 2))
        `shouldBe` Right (VPicture (Scaled 2 (Circle 50)))
    it "rejects a circle whose radius is not a number" $
      eval (CircleExpr (TextLit "big"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects overlaying a number" $
      eval (OverlayExpr (num 1) (CircleExpr (num 50)))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects overlaying onto a number" $
      eval (OverlayExpr (CircleExpr (num 50)) (num 1))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects colouring a number" $
      eval (ColourExpr Blue (num 3))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects moving a picture by a text" $
      eval (MoveExpr (CircleExpr (num 50)) (TextLit "left") (num 0))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "compares two pictures that draw the same thing as equal" $
      eval
        ( Compare
            EqualTo
            ( OverlayExpr
                (OverlayExpr (CircleExpr (num 1)) (CircleExpr (num 2)))
                (CircleExpr (num 3))
            )
            ( OverlayExpr
                (CircleExpr (num 1))
                (OverlayExpr (CircleExpr (num 2)) (CircleExpr (num 3)))
            )
        )
        `shouldBe` Right (VBool True)
    it "compares two pictures that draw different things as unequal" $
      eval (Compare EqualTo (CircleExpr (num 1)) (CircleExpr (num 2)))
        `shouldBe` Right (VBool False)

  describe "picture drawings (flattening)" $ do
    it "flattens an overlay into its leaves, in drawing order" $
      flattenPicture (Circle 1 <> Rectangle 2 3 <> MemoPicture)
        `shouldBe` [ Leaf (LeafCircle 1) Nothing []
                   , Leaf (LeafRectangle 2 3) Nothing []
                   , Leaf LeafMemo Nothing []
                   ]
    it "flattens the empty picture to no leaves" $
      flattenPicture EmptyPicture `shouldBe` []
    it "an outer colour reaches the leaves that have none of their own" $
      flattenPicture (Coloured Red (Circle 1 <> Coloured Blue (Circle 2)))
        `shouldBe` [ Leaf (LeafCircle 1) (Just Red) []
                   , Leaf (LeafCircle 2) (Just Blue) []
                   ]
    it "transforms gather on the leaves they wrap, outermost first" $
      flattenPicture (Translated 3 4 (Rotated 90 (Circle 1)))
        `shouldBe` [Leaf (LeafCircle 1) Nothing [MoveBy 3 4, TurnBy 90]]
    it "a transform around an overlay reaches every leaf inside it" $
      flattenPicture (Scaled 2 (Circle 1 <> Rectangle 2 3))
        `shouldBe` [ Leaf (LeafCircle 1) Nothing [ScaleBy 2]
                   , Leaf (LeafRectangle 2 3) Nothing [ScaleBy 2]
                   ]

  describe "the named colours" $ do
    it "every colour has a rendering hex" $ do
      colourHex Red `shouldBe` "#E74C3C"
      colourHex Blue `shouldBe` "#3498DB"
      colourHex Teal `shouldBe` "#2AA198"
    it "the default colour is Memo's teal" $
      defaultColour `shouldBe` Teal

  describe "Blockly workspace parsing" $ do
    -- The JSON in these examples is the shape Blockly's own
    -- serialization produces for a workspace: a "blocks" object
    -- holding an array of top-level blocks, each block a "type",
    -- optional "fields", and named "inputs" holding child blocks.
    it "parses a number block" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":5}}]}}"
        `shouldBe` Right (num 5)
    it "parses a decimal number exactly, as a rational" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1.5}}]}}"
        `shouldBe` Right (NumberLit (3 % 2))
    it "parses a text block" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_text\",\"fields\":{\"TEXT\":\"hello\"}}]}}"
        `shouldBe` Right (TextLit "hello")
    it "parses a text block holding no text as the empty text, not a refusal" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_text\",\"fields\":{\"TEXT\":\"\"}}]}}"
        `shouldBe` Right (TextLit "")
    it "parses a boolean block set to true" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}]}}"
        `shouldBe` Right (BoolLit True)
    it "parses a boolean block set to false" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}]}}"
        `shouldBe` Right (BoolLit False)
    it "reports a boolean field holding anything else as an invalid field" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"yes\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_bool" "BOOL")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":true}}]}}"
        `shouldBe` Left (InvalidField "stroke_bool" "BOOL")
    it "parses a comparison block for each of the six operators" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"EQ\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Compare EqualTo (num 2) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"NE\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}]}}"
        `shouldBe` Right (Compare NotEqualTo (num 2) (num 3))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"LT\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Compare LessThan (num 1) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"LE\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Compare LessThanOrEqual (num 3) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"GT\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Compare GreaterThan (num 3) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"GE\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}]}}"
        `shouldBe` Right (Compare GreaterThanOrEqual (num 3) (num 3))
    it "reports a comparison operator outside the six as an invalid field" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"APPROX\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_compare" "OP")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":0},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_compare" "OP")
    it "reports a missing input of a comparison block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"LT\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_compare" "B")
    it "parses a logic block for each of the two operators" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"AND\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Right (Logic And (BoolLit True) (BoolLit False))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"OR\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Right (Logic Or (BoolLit False) (BoolLit True))
    it "reports a logic operator outside the two as an invalid field" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"XOR\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_logic" "OP")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":0},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_logic" "OP")
    it "reports a missing input of a logic block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"AND\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_logic" "B")
    it "parses a not block into a negation" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_not\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Right (Not (BoolLit True))
    it "accepts a shadow boolean in a not block's input" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_not\",\"inputs\":{\"A\":{\"shadow\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Right (Not (BoolLit False))
    it "reports a missing input of a not block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_not\"}]}}"
        `shouldBe` Left (MissingInput "stroke_not" "A")
    it "parses addition of two number blocks" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}]}}"
        `shouldBe` Right (Arith Add (num 2) (num 3))
    it "parses subtraction, multiplication and division by block type" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_subtract\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Arith Subtract (num 7) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_multiply\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Arith Multiply (num 7) (num 2))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_divide\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Arith Divide (num 7) (num 2))
    it "parses nested blocks recursively" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_multiply\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}}}}]}}"
        `shouldBe` Right (Arith Add (num 1) (Arith Multiply (num 2) (num 3)))
    it "accepts a shadow block in an input, as Blockly emits for defaults" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"shadow\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (Arith Add (num 1) (num 2))
    it "parses an if block into an if expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_if\",\"inputs\":{\"COND\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"THEN\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":10}}},\"ELSE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":20}}}}}]}}"
        `shouldBe` Right (IfExpr (num 1) (num 10) (num 20))
    it "parses a let block, carrying the bound name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_let\",\"fields\":{\"NAME\":\"x\"},\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Right (Let (Name "x") (num 7) (num 1))
    it "parses a var block into a reference to its name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}]}}"
        `shouldBe` Right (Var (Name "x"))
    it "reports an empty var name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_var" "NAME")
    it "reports a whitespace-only var name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"   \"}}]}}"
        `shouldBe` Left (InvalidField "stroke_var" "NAME")
    it "parses a lambda block into a function" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}]}}"
        `shouldBe` Right (Lambda (Name "x") (Var (Name "x")))
    it "reports an empty lambda parameter name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_lambda" "PARAM")
    it "reports a whitespace-only lambda parameter name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"   \"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_lambda" "PARAM")
    it "reports a missing body of a lambda block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"}}]}}"
        `shouldBe` Left (MissingInput "stroke_lambda" "BODY")
    it "parses an apply block into an application" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_apply\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}},\"ARG\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":41}}}}}]}}"
        `shouldBe` Right (Apply (Lambda (Name "x") (Var (Name "x"))) (num 41))
    it "reports a missing function of an apply block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_apply\",\"inputs\":{\"ARG\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":41}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_apply" "FUN")
    it "reports a missing argument of an apply block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_apply\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_apply" "ARG")
    it "parses a map block into a mapping over a list" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_map\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}},\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":2},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` Right (MapExpr (Lambda (Name "x") (Var (Name "x"))) (ListLit [num 1, num 2]))
    it "reports a missing function of a map block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_map\",\"inputs\":{\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":0}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_map" "FUN")
    it "reports a missing list of a map block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_map\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_map" "LIST")
    it "parses a filter block into a filtering of a list" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_filter\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"GT\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}},\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":3},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"ITEM2\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}}}}]}}"
        `shouldBe` Right (FilterExpr (Lambda (Name "x") (Compare GreaterThan (Var (Name "x")) (num 1))) (ListLit [num 1, num 2, num 3]))
    it "reports a missing predicate of a filter block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_filter\",\"inputs\":{\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":0}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_filter" "FUN")
    it "reports a missing list of a filter block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_filter\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_filter" "LIST")
    it "parses a fold block into a folding of a list" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_fold\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"a\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"x\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"a\"}}},\"B\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}}}}}}}},\"START\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}},\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":3},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"ITEM2\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}}}}]}}"
        `shouldBe` Right (FoldExpr (Lambda (Name "a") (Lambda (Name "x") (Arith Add (Var (Name "a")) (Var (Name "x"))))) (num 0) (ListLit [num 1, num 2, num 3]))
    it "reports a missing step of a fold block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_fold\",\"inputs\":{\"START\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}},\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":0}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_fold" "FUN")
    it "reports a missing starting value of a fold block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_fold\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"a\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"a\"}}}}}},\"LIST\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":0}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_fold" "START")
    it "reports a missing list of a fold block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_fold\",\"inputs\":{\"FUN\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"a\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"a\"}}}}}},\"START\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_fold" "LIST")
    it "parses a list block into a list of its items, in item order" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":3},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"ITEM2\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}}}}]}}"
        `shouldBe` Right (ListLit [num 1, num 2, num 3])
    it "reads a list block's items by item index, not by their order in the JSON" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":2},\"inputs\":{\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Right (ListLit [num 1, num 2])
    it "parses a list block with no inputs as the empty list" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":0}}]}}"
        `shouldBe` Right (ListLit [])
    it "parses a list block with one item, held by a shadow block" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":1},\"inputs\":{\"ITEM0\":{\"shadow\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}}}}]}}"
        `shouldBe` Right (ListLit [num 7])
    it "parses a circle block into a circle expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Right (CircleExpr (num 50))
    it "accepts a shadow number as a circle's radius" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"shadow\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Right (CircleExpr (num 50))
    it "reports a missing radius of a circle block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_circle\"}]}}"
        `shouldBe` Left (MissingInput "stroke_circle" "RADIUS")
    it "parses a rectangle block into a rectangle expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Right (RectangleExpr (num 80) (num 50))
    it "reports a missing height of a rectangle block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_rectangle" "HEIGHT")
    it "parses a blank block into the empty picture" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_blank\"}]}}"
        `shouldBe` Right BlankExpr
    it "parses a memo block into Memo's picture" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_memo\"}]}}"
        `shouldBe` Right MemoExpr
    it "parses an overlay block, first picture below, second on top" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_overlay\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right (OverlayExpr (CircleExpr (num 50)) (RectangleExpr (num 80) (num 50)))
    it "reports a missing second picture of an overlay block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_overlay\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_overlay" "SECOND")
    it "parses a colour block for a colour of the palette" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_colour\",\"fields\":{\"COLOUR\":\"RED\"},\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right (ColourExpr Red (CircleExpr (num 50)))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_colour\",\"fields\":{\"COLOUR\":\"TEAL\"},\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Right (ColourExpr Teal BlankExpr)
    it "reports a colour outside the palette as an invalid field" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_colour\",\"fields\":{\"COLOUR\":\"BEIGE\"},\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_colour" "COLOUR")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_colour\",\"fields\":{\"COLOUR\":3},\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_colour" "COLOUR")
    it "parses a move block into a translation" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_move\",\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"DX\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":20}}},\"DY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":30}}}}}]}}"
        `shouldBe` Right (MoveExpr (CircleExpr (num 50)) (num 20) (num 30))
    it "reports a missing sideways move of a move block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_move\",\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}},\"DY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":30}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_move" "DX")
    it "parses a rotate block into a turning" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rotate\",\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"DEGREES\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":45}}}}}]}}"
        `shouldBe` Right (RotateExpr (RectangleExpr (num 80) (num 50)) (num 45))
    it "parses a scale block into a scaling" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_scale\",\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"FACTOR\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (ScaleExpr (CircleExpr (num 50)) (num 2))
    it "evaluates a parsed picture workspace end to end" $
      case parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_overlay\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}" of
        Left parseError -> fail (show parseError)
        Right expr -> eval expr `shouldBe` Right (VPicture (Overlay (Circle 50) EmptyPicture))
    it "evaluates a parsed workspace end to end" $
      case parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"B\":{\"block\":{\"type\":\"stroke_multiply\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":3}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":4}}}}}}}}]}}" of
        Left parseError -> fail (show parseError)
        Right expr -> eval expr `shouldBe` Right (vnum 14)
    it "rejects a block type outside the supported set, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"math_number\",\"fields\":{\"NUM\":5}}]}}"
        `shouldBe` Left (UnsupportedBlock "math_number")
    it "rejects an empty workspace" $
      parseWorkspaceJson "{\"blocks\":{\"blocks\":[]}}"
        `shouldBe` Left EmptyWorkspace
    it "rejects more than one top-level block, counting them" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}},{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}]}}"
        `shouldBe` Left (MultipleTopLevelBlocks 2)
    it "reports a missing input by block type and input name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_add\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_add" "B")
    it "reports a missing field by block type and field name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{}}]}}"
        `shouldBe` Left (MissingField "stroke_number" "NUM")
    it "reports a field of the wrong kind as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":\"five\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_number" "NUM")
    it "reports an empty let name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_let\",\"fields\":{\"NAME\":\"\"},\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":7}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_let" "NAME")
    it "reports JSON that is not JSON at all" $
      ( case parseWorkspaceJson "this is not json" of
          Left (MalformedJson _) -> True
          _ -> False
      )
        `shouldBe` True
    it "reads an object with no blocks entry as an empty workspace" $
      -- Blockly's own serialization of an empty workspace is the
      -- empty object: it omits sections that hold nothing. An
      -- absent blocks entry therefore means "no blocks", which is
      -- the same refusal as an empty block array - not a malformed
      -- shape. (Observed from Blockly 13.5.1's serializer while
      -- wiring the web shell, phase 2 step 3.)
      parseWorkspaceJson "{}"
        `shouldBe` Left EmptyWorkspace
    it "reports a blocks entry that is not an object as malformed" $
      ( case parseWorkspaceJson "{\"blocks\":5}" of
          Left (MalformedWorkspace _) -> True
          _ -> False
      )
        `shouldBe` True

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
    prop "the empty picture is a left identity for overlay" $
      forAll genPicture $ \picture ->
        EmptyPicture <> picture == picture
    prop "the empty picture is a right identity for overlay" $
      forAll genPicture $ \picture ->
        picture <> EmptyPicture == picture
    prop "overlay is associative" $
      forAll genPicture $ \a ->
        forAll genPicture $ \b ->
          forAll genPicture $ \c ->
            (a <> b) <> c == a <> (b <> c)
    prop "flattening an overlay appends the drawings, in order" $
      forAll genPicture $ \a ->
        forAll genPicture $ \b ->
          flattenPicture (a <> b) == flattenPicture a ++ flattenPicture b
    prop "division by a non-zero rational is exact" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          b /= 0 ==>
            eval (Arith Divide (NumberLit a) (NumberLit b))
              == Right (VNumber (a / b))
