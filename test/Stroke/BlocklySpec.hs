-- | Examples for 'Stroke.Blockly': parsing Blockly workspace JSON
-- into the core AST, and the named refusals for workspaces the
-- language does not accept.
module Stroke.BlocklySpec (spec) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..), Pattern (..))
import Stroke.Blockly
  ( BlocklyError (..)
  , WorkspaceProgram (..)
  , parseProgramJson
  , parseWorkspaceJson
  )
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..), Picture (..))
import Stroke.Program (Program (..))
import Stroke.Sound (Sound (..), Waveform (..))
import Stroke.TestHelpers (num, vnum)
import Stroke.Value (Value (..))
import Test.Hspec (Spec, describe, it, shouldBe)

spec :: Spec
spec = do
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
    it "parses a named color block into a named color" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":\"BLUE\"}}]}}"
        `shouldBe` Right (NamedColorExpr Blue)
    it "reports a color outside the palette as an invalid field" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":\"BEIGE\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_named_color" "COLOR")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":3}}]}}"
        `shouldBe` Left (InvalidField "stroke_named_color" "COLOR")
    it "parses an rgb block into a mixed color" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rgb\",\"inputs\":{\"RED\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"GREEN\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":160}}},\"BLUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":200}}}}}]}}"
        `shouldBe` Right (RgbExpr (num 64) (num 160) (num 200))
    it "reports a missing component of an rgb block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rgb\",\"inputs\":{\"RED\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"GREEN\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":160}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_rgb" "BLUE")
    it "parses a color block for a color of the palette" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_color\",\"inputs\":{\"COLOR\":{\"block\":{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":\"RED\"}}},\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right (ColorExpr (NamedColorExpr Red) (CircleExpr (num 50)))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_color\",\"inputs\":{\"COLOR\":{\"block\":{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":\"TEAL\"}}},\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Right (ColorExpr (NamedColorExpr Teal) BlankExpr)
    it "parses a color block whose color is a mixed color" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_color\",\"inputs\":{\"COLOR\":{\"block\":{\"type\":\"stroke_rgb\",\"inputs\":{\"RED\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"GREEN\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":160}}},\"BLUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":200}}}}}},\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right (ColorExpr (RgbExpr (num 64) (num 160) (num 200)) (CircleExpr (num 50)))
    it "reports a missing color of a color block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_color\",\"inputs\":{\"PIC\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_color" "COLOR")
    it "evaluates a parsed color workspace end to end" $
      case parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_color\",\"inputs\":{\"COLOR\":{\"block\":{\"type\":\"stroke_named_color\",\"fields\":{\"COLOR\":\"RED\"}}},\"PIC\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}" of
        Left parseError -> fail (show parseError)
        Right expr -> eval expr `shouldBe` Right (VPicture (Colored Red (Circle 50)))
    it "parses a line block into a line expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_line\",\"inputs\":{\"X\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}},\"Y\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Right (LineExpr (num 50) (num 50))
    it "reports a missing height of a line block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_line\",\"inputs\":{\"X\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_line" "Y")
    it "parses a triangle block into a triangle expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_triangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}"
        `shouldBe` Right (TriangleExpr (num 60) (num 50))
    it "reports a missing height of a triangle block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_triangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_triangle" "HEIGHT")
    it "parses a text picture block into a text picture expression" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_text_picture\",\"inputs\":{\"TEXT\":{\"block\":{\"type\":\"stroke_text\",\"fields\":{\"TEXT\":\"hello\"}}}}}]}}"
        `shouldBe` Right (TextPictureExpr (TextLit "hello"))
    it "reports a missing text of a text picture block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_text_picture\"}]}}"
        `shouldBe` Left (MissingInput "stroke_text_picture" "TEXT")
    it "evaluates a parsed line workspace end to end" $
      case parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_line\",\"inputs\":{\"X\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}},\"Y\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}]}}" of
        Left parseError -> fail (show parseError)
        Right expr -> eval expr `shouldBe` Right (VPicture (Line 50 50))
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
    it "parses a note block into a note" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Right (NoteExpr (num 60) (num 1))
    it "accepts a shadow number as a note's pitch" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"shadow\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Right (NoteExpr (num 60) (num 1))
    it "reports a missing length of a note block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_note" "BEATS")
    it "parses a rest block into a rest" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}]}}"
        `shouldBe` Right (RestExpr (num 2))
    it "reports a missing length of a rest block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_rest\"}]}}"
        `shouldBe` Left (MissingInput "stroke_rest" "BEATS")
    it "parses a sequence block, the first sound before the second" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right (SequenceExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 62) (num 1)))
    it "reports a missing second sound of a sequence block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_sequence" "SECOND")
    it "parses a together block, the two sounds at once" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` Right (TogetherExpr (NoteExpr (num 60) (num 2)) (NoteExpr (num 67) (num 2)))
    it "reports a missing first sound of a together block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together\",\"inputs\":{\"SECOND\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_together" "FIRST")
    it "parses a transpose block into a transposition" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_transpose\",\"inputs\":{\"SOUND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"SEMITONES\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":12}}}}}]}}"
        `shouldBe` Right (TransposeExpr (NoteExpr (num 60) (num 1)) (num 12))
    it "reports a missing sound of a transpose block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_transpose\",\"inputs\":{\"SEMITONES\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":12}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_transpose" "SOUND")
    it "reports a missing shift of a transpose block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_transpose\",\"inputs\":{\"SOUND\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_transpose" "SEMITONES")
    it "parses a pitch block as the number it names: C4 is 60" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"C\",\"OCTAVE\":\"4\"}}]}}"
        `shouldBe` Right (num 60)
    it "parses a pitch block as the number it names: A4 is 69" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"A\",\"OCTAVE\":\"4\"}}]}}"
        `shouldBe` Right (num 69)
    it "parses a pitch block with a sharp in its name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"F#\",\"OCTAVE\":\"3\"}}]}}"
        `shouldBe` Right (num 54)
    it "parses the lowest pitch the pitch block offers: C2 is 36" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"C\",\"OCTAVE\":\"2\"}}]}}"
        `shouldBe` Right (num 36)
    it "parses the highest pitch the pitch block offers: B6 is 95" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"B\",\"OCTAVE\":\"6\"}}]}}"
        `shouldBe` Right (num 95)
    it "refuses a pitch block whose name is not a note name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"H\",\"OCTAVE\":\"4\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_pitch" "NAME")
    it "refuses a pitch block whose octave is not an offered octave" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"C\",\"OCTAVE\":\"7\"}}]}}"
        `shouldBe` Left (InvalidField "stroke_pitch" "OCTAVE")
    it "parses a note built on a pitch block as the note on the number" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_pitch\",\"fields\":{\"NAME\":\"C\",\"OCTAVE\":\"4\"}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Right (NoteExpr (num 60) (num 1))
    it "parses a wave block into a waving" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_wave\",\"fields\":{\"WAVE\":\"SQUARE\"},\"inputs\":{\"SOUND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right (WaveExpr Square (NoteExpr (num 60) (num 1)))
    it "reports a missing sound of a wave block by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_wave\",\"fields\":{\"WAVE\":\"SINE\"}}]}}"
        `shouldBe` Left (MissingInput "stroke_wave" "SOUND")
    it "refuses a wave block whose waveform is not a waveform" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_wave\",\"fields\":{\"WAVE\":\"SAWTOOTH\"},\"inputs\":{\"SOUND\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_wave" "WAVE")
    it "evaluates a parsed sound workspace end to end" $
      case parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}" of
        Left parseError -> fail (show parseError)
        Right expr -> eval expr `shouldBe` Right (VSound (Sequence (Note 60 1) (Note 62 1)))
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
    -- The over chain (ADR 0022): one container whose rows the
    -- parser folds from the left into exactly the nested
    -- overlay form. The chain is sugar: the AST it produces is
    -- the binary block's AST, so these examples state the
    -- expansion itself.
    it "parses a three-row over chain as left-nested overlays" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":3},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"ROW2\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Right
          ( OverlayExpr
              (OverlayExpr (CircleExpr (num 50)) (RectangleExpr (num 80) (num 50)))
              BlankExpr
          )
    it "parses a four-row over chain as left-nested overlays" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":4},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_blank\"}},\"ROW2\":{\"block\":{\"type\":\"stroke_memo\"}},\"ROW3\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right
          ( OverlayExpr
              ( OverlayExpr
                  (OverlayExpr (CircleExpr (num 50)) BlankExpr)
                  MemoExpr
              )
              (RectangleExpr (num 80) (num 50))
          )
    it "parses a two-row over chain as exactly the overlay block" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` Right (OverlayExpr (CircleExpr (num 50)) (RectangleExpr (num 80) (num 50)))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
        `shouldBe` parseWorkspaceJson
          "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_overlay\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_rectangle\",\"inputs\":{\"WIDTH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":80}}},\"HEIGHT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":50}}}}}}}}]}}"
    it "reports an over chain with fewer than two rows by name" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":1},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_blank\"}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_over_chain" "ROW1")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_over_chain\",\"extraState\":{\"rowCount\":2}}]}}"
        `shouldBe` Left (MissingInput "stroke_over_chain" "ROW0")
    -- The sound chains (ADR 0023): the over chain's treatment
    -- extended to Sound's two compositions. Each chain's rows
    -- fold from the left into exactly the nested two-operand
    -- form, so these examples state the expansions themselves.
    it "parses a three-row sequence chain as left-nested sequences" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":3},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW2\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` Right
          ( SequenceExpr
              (SequenceExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 62) (num 1)))
              (NoteExpr (num 64) (num 2))
          )
    it "parses a four-row sequence chain as left-nested sequences" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":4},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW2\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW3\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":65}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right
          ( SequenceExpr
              ( SequenceExpr
                  ( SequenceExpr
                      (NoteExpr (num 60) (num 1))
                      (NoteExpr (num 62) (num 2))
                  )
                  (RestExpr (num 1))
              )
              (NoteExpr (num 65) (num 1))
          )
    it "parses a two-row sequence chain as exactly the sequence block" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right (SequenceExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 62) (num 1)))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` parseWorkspaceJson
          "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":62}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
    it "reports a sequence chain with fewer than two rows by name" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":1},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_sequence_chain" "ROW1")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_sequence_chain\",\"extraState\":{\"rowCount\":2}}]}}"
        `shouldBe` Left (MissingInput "stroke_sequence_chain" "ROW0")
    it "parses a three-row together chain as left-nested togethers" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":3},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW2\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` Right
          ( TogetherExpr
              (TogetherExpr (NoteExpr (num 60) (num 2)) (NoteExpr (num 64) (num 2)))
              (NoteExpr (num 67) (num 2))
          )
    it "parses a four-row together chain as left-nested togethers" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":4},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":64}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW2\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW3\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":72}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right
          ( TogetherExpr
              ( TogetherExpr
                  ( TogetherExpr
                      (NoteExpr (num 60) (num 2))
                      (NoteExpr (num 64) (num 2))
                  )
                  (NoteExpr (num 67) (num 2))
              )
              (NoteExpr (num 72) (num 1))
          )
    it "parses a two-row together chain as exactly the together block" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` Right (TogetherExpr (NoteExpr (num 60) (num 2)) (NoteExpr (num 67) (num 2)))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"ROW1\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
        `shouldBe` parseWorkspaceJson
          "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together\",\"inputs\":{\"FIRST\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":60}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"SECOND\":{\"block\":{\"type\":\"stroke_note\",\"inputs\":{\"PITCH\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":67}}},\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}}}}]}}"
    it "reports a together chain with fewer than two rows by name" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":1},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_rest\",\"inputs\":{\"BEATS\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_together_chain" "ROW1")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_together_chain\",\"extraState\":{\"rowCount\":2}}]}}"
        `shouldBe` Left (MissingInput "stroke_together_chain" "ROW0")
    -- The boolean chains (ADR 0024): the chain shape for the
    -- logic block's two operators. Each chain's rows fold from
    -- the left into the nested Logic form, and the fold keeps
    -- the binary form's short circuit, as the last examples
    -- here witness by evaluating what the parser produced.
    it "parses a three-row and chain as left-nested ands" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":3},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW2\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Right (Logic And (Logic And (BoolLit True) (BoolLit False)) (BoolLit True))
    it "parses a four-row and chain as left-nested ands" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":4},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW2\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW3\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Right (Logic And (Logic And (Logic And (BoolLit True) (BoolLit True)) (BoolLit False)) (BoolLit True))
    it "parses a two-row and chain as exactly the logic block" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Right (Logic And (BoolLit True) (BoolLit False))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` parseWorkspaceJson
          "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"AND\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
    it "reports an and chain with fewer than two rows by name" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":1},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_and_chain" "ROW1")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":2}}]}}"
        `shouldBe` Left (MissingInput "stroke_and_chain" "ROW0")
    it "parses a three-row or chain as left-nested ors" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":3},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW2\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Right (Logic Or (Logic Or (BoolLit False) (BoolLit True)) (BoolLit False))
    it "parses a four-row or chain as left-nested ors" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":4},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW2\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW3\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Right (Logic Or (Logic Or (Logic Or (BoolLit False) (BoolLit False)) (BoolLit True)) (BoolLit False))
    it "parses a two-row or chain as exactly the logic block" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` Right (Logic Or (BoolLit False) (BoolLit True))
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
        `shouldBe` parseWorkspaceJson
          "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_logic\",\"fields\":{\"OP\":\"OR\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"B\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}}}}]}}"
    it "reports an or chain with fewer than two rows by name" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":1},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_or_chain" "ROW1")
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":2}}]}}"
        `shouldBe` Left (MissingInput "stroke_or_chain" "ROW0")
    -- The short circuit survives the fold: in each chain the
    -- deciding row comes first and the row behind it is
    -- (1 / 0) = 0, the comparison the evaluator must never
    -- reach - if the chain's expansion evaluated it, the
    -- answer would be the division-by-zero refusal instead.
    it "evaluates an and chain decided by its first row without reaching the rest" $
      fmap
        eval
        ( parseWorkspaceJson
            "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_and_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"FALSE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"EQ\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_divide\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        )
        `shouldBe` Right (Right (VBool False))
    it "evaluates an or chain decided by its first row without reaching the rest" $
      fmap
        eval
        ( parseWorkspaceJson
            "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_or_chain\",\"extraState\":{\"rowCount\":2},\"inputs\":{\"ROW0\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"ROW1\":{\"block\":{\"type\":\"stroke_compare\",\"fields\":{\"OP\":\"EQ\"},\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_divide\",\"inputs\":{\"A\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}},\"B\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        )
        `shouldBe` Right (Right (VBool True))
    -- The match block and the pattern blocks (ADR 0025): a
    -- value, and a stack of case blocks in its CASES input -
    -- each case a block of its own, pairing a pattern with a
    -- body. The patterns are blocks of their own too, read
    -- only in a case's pattern input; the cases are the
    -- stack, so the parser walks the stack's next chain and
    -- reads each case where it stands in it.
    it "parses a match over a list with empty, cons, and anything-else cases" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":2},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_empty\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}},\"next\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_cons\",\"inputs\":{\"HEAD\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"first\"}}},\"TAIL\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"rest\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"first\"}}}},\"next\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_any\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":99}}}}}}}}}}}}]}}"
        `shouldBe` Right
          ( MatchExpr
              (ListLit [num 1, num 2])
              [ (NilPattern, num 0)
              , ( ConsPattern
                    (NamePattern (Name "first"))
                    (NamePattern (Name "rest"))
                , Var (Name "first")
                )
              , (WildcardPattern, num 99)
              ]
          )
    it "parses the three literal pattern blocks" $ do
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_number\",\"fields\":{\"NUM\":2}}},\"BODY\":{\"block\":{\"type\":\"stroke_text\",\"fields\":{\"TEXT\":\"two\"}}}}}}}}]}}"
        `shouldBe` Right
          (MatchExpr (num 2) [(NumberPattern 2, TextLit "two")])
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_text\",\"fields\":{\"TEXT\":\"memo\"}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_text\",\"fields\":{\"TEXT\":\"memo\"}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right
          (MatchExpr (TextLit "memo") [(TextPattern "memo", num 1)])
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_bool\",\"fields\":{\"BOOL\":\"TRUE\"}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}}]}}"
        `shouldBe` Right
          (MatchExpr (BoolLit True) [(BoolPattern True, num 1)])
    it "parses a pattern nested inside a cons pattern" $
      -- 1 : rest - the head of the cons is a number pattern,
      -- the tail a name: patterns hold patterns.
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":2},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_cons\",\"inputs\":{\"HEAD\":{\"block\":{\"type\":\"stroke_pattern_number\",\"fields\":{\"NUM\":1}}},\"TAIL\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"rest\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"rest\"}}}}}}}}]}}"
        `shouldBe` Right
          ( MatchExpr
              (ListLit [num 1, num 2])
              [ ( ConsPattern
                    (NumberPattern 1)
                    (NamePattern (Name "rest"))
                , Var (Name "rest")
                )
              ]
          )
    it "allows the same name in two different cases" $
      -- Each case's bindings live in its own body, so a name
      -- may be bound once per case - only a repetition inside
      -- one pattern is a refusal (the next example).
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}},\"next\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"x\"}}}}}}}}}}]}}"
        `shouldBe` Right
          ( MatchExpr
              (num 1)
              [ (NamePattern (Name "x"), Var (Name "x"))
              , (NamePattern (Name "x"), Var (Name "x"))
              ]
          )
    it "refuses a pattern that binds one name twice, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":1},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_cons\",\"inputs\":{\"HEAD\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}},\"TAIL\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left
          (DuplicatePatternBinding "stroke_match_case" (Name "x"))
    it "refuses a block that is not a pattern in a pattern's place, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left (NotAPatternBlock "stroke_number")
    it "refuses a block that is not a case in a match's case stack, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_empty\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}},\"next\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}}}]}}"
        `shouldBe` Left (NotAMatchCaseBlock "stroke_number")
    it "refuses a match case standing alone as a program, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_any\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}]}}"
        `shouldBe` Left (UnsupportedBlock "stroke_match_case")
    it "reports a match with no cases as missing its cases" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_match" "CASES")
    it "reports a match case without a body by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_any\"}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_match_case" "BODY")
    it "reports a match case without a pattern by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_match_case" "PATTERN")
    it "reports a match without a value by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_any\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_match" "VALUE")
    it "reports a name pattern with a blank name as an invalid field" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"  \"}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left (InvalidField "stroke_pattern_name" "NAME")
    it "evaluates a parsed match: the cons case binds the head" $
      fmap
        eval
        ( parseWorkspaceJson
            "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":2},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}},\"ITEM1\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":2}}}}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_empty\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}},\"next\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_cons\",\"inputs\":{\"HEAD\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"first\"}}},\"TAIL\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"rest\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"first\"}}}},\"next\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_any\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":99}}}}}}}}}}}}]}}"
        )
        `shouldBe` Right (Right (vnum 1))
    it "evaluates a parsed match no case fits as the named refusal" $
      fmap
        eval
        ( parseWorkspaceJson
            "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_list\",\"extraState\":{\"itemCount\":1},\"inputs\":{\"ITEM0\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_empty\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        )
        `shouldBe` Right (Left NoMatchingCase)
    -- The event patterns (ADR 0026): the constructors of
    -- the built-in Event type, read in pattern position like
    -- every pattern - a tick pattern holding the pattern its
    -- seconds must fit, a click pattern holding one pattern
    -- per coordinate.
    it "parses a tick pattern in a match case" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"event\"}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_tick\",\"inputs\":{\"SECONDS\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"t\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"t\"}}}}}}}}]}}"
        `shouldBe` Right
          ( MatchExpr
              (Var (Name "event"))
              [(TickPattern (NamePattern (Name "t")), Var (Name "t"))]
          )
    it "parses a click pattern in a match case" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"event\"}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_click\",\"inputs\":{\"X\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}},\"Y\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"y\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Right
          ( MatchExpr
              (Var (Name "event"))
              [ ( ClickPattern
                    (NamePattern (Name "x"))
                    (NamePattern (Name "y"))
                , num 0
                )
              ]
          )
    it "refuses a click pattern that binds one name twice, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_match\",\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"event\"}}},\"CASES\":{\"block\":{\"type\":\"stroke_match_case\",\"inputs\":{\"PATTERN\":{\"block\":{\"type\":\"stroke_pattern_click\",\"inputs\":{\"X\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}},\"Y\":{\"block\":{\"type\":\"stroke_pattern_name\",\"fields\":{\"NAME\":\"x\"}}}}}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}}}}}}}]}}"
        `shouldBe` Left
          (DuplicatePatternBinding "stroke_match_case" (Name "x"))
    -- The activity frame (ADR 0026): one frame block holding
    -- the skeleton's three expressions in its INIT, UPDATE,
    -- and VIEW inputs. The program reader answers with the
    -- frame's Program, where the expression reader can only
    -- refuse the frame by name: a frame is not an expression.
    it "parses an activity frame as a program" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_activity\",\"inputs\":{\"INIT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}},\"UPDATE\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"event\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"model\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"model\"}}}}}}}}},\"VIEW\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"model\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_circle\",\"inputs\":{\"RADIUS\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"model\"}}}}}}}}}}}]}}"
        `shouldBe` Right
          ( ActivityProgram
              ( Program
                  { programInit = num 0
                  , programUpdate =
                      Lambda
                        (Name "event")
                        (Lambda (Name "model") (Var (Name "model")))
                  , programView =
                      Lambda
                        (Name "model")
                        (CircleExpr (Var (Name "model")))
                  }
              )
          )
    it "parses a lone expression as an expression program" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_number\",\"fields\":{\"NUM\":5}}]}}"
        `shouldBe` Right (ExpressionProgram (num 5))
    it "refuses two activity frames, by name" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_activity\"},{\"type\":\"stroke_activity\"}]}}"
        `shouldBe` Left (MultipleActivityFrames 2)
    it "refuses an activity frame beside another block, by name" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_activity\"},{\"type\":\"stroke_number\",\"fields\":{\"NUM\":5}}]}}"
        `shouldBe` Left (ActivityFrameBesideOtherBlocks 2)
    it "reports a frame missing one of its three expressions by name" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_activity\",\"inputs\":{\"INIT\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":0}}},\"UPDATE\":{\"block\":{\"type\":\"stroke_lambda\",\"fields\":{\"PARAM\":\"event\"},\"inputs\":{\"BODY\":{\"block\":{\"type\":\"stroke_var\",\"fields\":{\"NAME\":\"event\"}}}}}}}}]}}"
        `shouldBe` Left (MissingInput "stroke_activity" "VIEW")
    it "refuses a frame nested inside an expression, by name" $
      parseProgramJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_let\",\"fields\":{\"NAME\":\"x\"},\"inputs\":{\"VALUE\":{\"block\":{\"type\":\"stroke_activity\"}},\"BODY\":{\"block\":{\"type\":\"stroke_number\",\"fields\":{\"NUM\":1}}}}}]}}"
        `shouldBe` Left (NestedActivityFrame "stroke_activity")
    it "refuses a lone frame read as an expression, by name" $
      parseWorkspaceJson
        "{\"blocks\":{\"blocks\":[{\"type\":\"stroke_activity\"}]}}"
        `shouldBe` Left (NestedActivityFrame "stroke_activity")
