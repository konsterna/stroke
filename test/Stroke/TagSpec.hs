-- | Examples for 'Stroke.Tag': the tags a block can carry -
-- claims about what a block's expression answers, stated in
-- literals a learner can write, and checked against the
-- expression's real answer (ADR 0027). A tag is not part of
-- the program: these examples state what a tag is, how its
-- stored form is read and refused, and the three outcomes a
-- check can come to - it holds, it does not hold and the real
-- answer is named, or it cannot be checked and the reason is
-- named.
module Stroke.TagSpec (spec) where

import Data.Aeson (object, (.=))
import qualified Data.Aeson as Aeson
import Data.Ratio ((%))
import Data.Text (Text)
import Stroke.Ast (ArithOp (..), Expr (..))
import Stroke.Blockly (BlocklyError (..), parseWorkspace)
import Stroke.Eval (EvalError (..))
import Stroke.Name (Name (..))
import Stroke.Tag
  ( BlockTags (..)
  , Literal (..)
  , Tag (..)
  , TagBlindness (..)
  , TagError (..)
  , TagOutcome (..)
  , checkBlockTag
  , checkTag
  , literalValue
  , parseLiteral
  , parseTagData
  , workspaceTags
  )
import Stroke.TestHelpers (doubleFn, listOf, num, vlistOf, vnum)
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

spec :: Spec
spec = do
  describe "tag literals" $ do
    it "reads a whole number" $
      parseLiteral "6" `shouldBe` Right (LitNumber 6)
    it "reads a negative number" $
      parseLiteral "-3" `shouldBe` Right (LitNumber (-3))
    it "reads a decimal exactly, as a rational" $
      parseLiteral "1.5" `shouldBe` Right (LitNumber (3 % 2))
    it "reads a negative decimal exactly" $
      parseLiteral "-1.25" `shouldBe` Right (LitNumber ((-5) % 4))
    it "reads a fraction" $
      parseLiteral "3/2" `shouldBe` Right (LitNumber (3 % 2))
    it "reads text in quotes" $
      parseLiteral "\"hello\"" `shouldBe` Right (LitText "hello")
    it "reads text holding an escaped quote" $
      parseLiteral "\"a \\\"quoted\\\" word\""
        `shouldBe` Right (LitText "a \"quoted\" word")
    it "reads the two booleans" $ do
      parseLiteral "true" `shouldBe` Right (LitBool True)
      parseLiteral "false" `shouldBe` Right (LitBool False)
    it "reads a list of numbers" $
      parseLiteral "[1, 2, 3]"
        `shouldBe` Right (LitList [LitNumber 1, LitNumber 2, LitNumber 3])
    it "reads the empty list" $
      parseLiteral "[]" `shouldBe` Right (LitList [])
    it "reads a mixed list holding a list" $
      parseLiteral "[true, \"x\", [1]]"
        `shouldBe` Right
          (LitList [LitBool True, LitText "x", LitList [LitNumber 1]])
    it "ignores spaces around a literal" $
      parseLiteral "  [ 1 , 2 ]  "
        `shouldBe` Right (LitList [LitNumber 1, LitNumber 2])
    it "refuses a bare word, which is not a literal" $
      parseLiteral "hello" `shouldBe` Left (UnreadableLiteral "hello")
    it "refuses an unterminated text" $
      parseLiteral "\"hello" `shouldBe` Left (UnreadableLiteral "\"hello")
    it "refuses a number with two points" $
      parseLiteral "1.5.2" `shouldBe` Left (UnreadableLiteral "1.5.2")
    it "refuses a fraction with a zero denominator" $
      parseLiteral "3/0" `shouldBe` Left (UnreadableLiteral "3/0")
    it "refuses an unclosed list" $
      parseLiteral "[1, 2" `shouldBe` Left (UnreadableLiteral "[1, 2")
    it "refuses the empty text" $
      parseLiteral "" `shouldBe` Left (UnreadableLiteral "")
    it "turns a literal into the value it names" $ do
      literalValue (LitNumber (3 % 2)) `shouldBe` VNumber (3 % 2)
      literalValue (LitList [LitBool True, LitText "x"])
        `shouldBe` VList [VBool True, VText "x"]

  describe "the stored form of a block's tags" $ do
    it "reads a value tag" $
      parseTagData "{\"strokeTags\":[{\"expected\":\"6\"}]}"
        `shouldBe` [Right (Tag Nothing (LitNumber 6))]
    it "reads an example tag, with its given input" $
      parseTagData "{\"strokeTags\":[{\"given\":\"3\",\"expected\":\"6\"}]}"
        `shouldBe` [Right (Tag (Just (LitNumber 3)) (LitNumber 6))]
    it "reads several tags on one block, in order" $
      parseTagData
        "{\"strokeTags\":[{\"given\":\"3\",\"expected\":\"6\"},{\"given\":\"5\",\"expected\":\"10\"}]}"
        `shouldBe` [ Right (Tag (Just (LitNumber 3)) (LitNumber 6))
                   , Right (Tag (Just (LitNumber 5)) (LitNumber 10))
                   ]
    it "reads an empty tag list as no tags" $
      parseTagData "{\"strokeTags\":[]}" `shouldBe` []
    it "refuses data that is not the tag envelope" $
      parseTagData "{\"other\":[]}" `shouldBe` [Left NotTagData]
    it "refuses data that is not JSON, by name" $
      ( case parseTagData "not json" of
          [Left (MalformedTagData _)] -> True
          _ -> False
      )
        `shouldBe` True
    it "refuses an entry that is not an object" $
      parseTagData "{\"strokeTags\":[7]}" `shouldBe` [Left MalformedTagEntry]
    it "refuses an entry with no expected answer" $
      parseTagData "{\"strokeTags\":[{\"given\":\"3\"}]}"
        `shouldBe` [Left MalformedTagEntry]
    it "refuses an entry whose literal does not read, naming the literal" $
      parseTagData "{\"strokeTags\":[{\"expected\":\"abc\"}]}"
        `shouldBe` [Left (UnreadableLiteral "abc")]
    it "keeps the readable tags around a refused one" $
      parseTagData
        "{\"strokeTags\":[{\"expected\":\"6\"},{\"given\":\"3\"},{\"expected\":\"7\"}]}"
        `shouldBe` [ Right (Tag Nothing (LitNumber 6))
                   , Left MalformedTagEntry
                   , Right (Tag Nothing (LitNumber 7))
                   ]

  describe "checking a value tag" $ do
    it "holds when the answer is the claimed one" $
      checkTag (num 6) (Tag Nothing (LitNumber 6)) `shouldBe` Holds
    it "does not hold, and names the real answer" $
      checkTag (num 6) (Tag Nothing (LitNumber 7))
        `shouldBe` DoesNotHold (vnum 6)
    it "holds for a text answer" $
      checkTag (TextLit "hello") (Tag Nothing (LitText "hello"))
        `shouldBe` Holds
    it "holds for a list answer" $
      checkTag (listOf [1, 2]) (Tag Nothing (LitList [LitNumber 1, LitNumber 2]))
        `shouldBe` Holds
    it "does not hold for a list answer, naming the whole list" $
      checkTag (listOf [1, 2]) (Tag Nothing (LitList [LitNumber 1, LitNumber 3]))
        `shouldBe` DoesNotHold (vlistOf [1, 2])
    it "cannot be checked when the program refuses" $
      checkTag
        (Arith Divide (num 1) (num 0))
        (Tag Nothing (LitNumber 0))
        `shouldBe` CannotCheck (ProgramRefused DivisionByZero)
    it "cannot be checked against a picture answer" $
      checkTag (CircleExpr (num 5)) (Tag Nothing (LitNumber 5))
        `shouldBe` CannotCheck (UncheckableAnswer KindPicture)
    it "cannot be checked against a function answer" $
      checkTag doubleFn (Tag Nothing (LitNumber 6))
        `shouldBe` CannotCheck (UncheckableAnswer KindFunction)
    it "cannot be checked against a sound answer" $
      checkTag (NoteExpr (num 60) (num 1)) (Tag Nothing (LitNumber 1))
        `shouldBe` CannotCheck (UncheckableAnswer KindSound)

  describe "checking an example tag" $ do
    it "holds when the function answers as claimed for the given input" $
      checkTag doubleFn (Tag (Just (LitNumber 3)) (LitNumber 6))
        `shouldBe` Holds
    it "does not hold, and names the real answer" $
      checkTag doubleFn (Tag (Just (LitNumber 5)) (LitNumber 11))
        `shouldBe` DoesNotHold (vnum 10)
    it "cannot be checked when the application refuses" $
      checkTag
        (Lambda (Name "x") (Arith Divide (num 10) (Var (Name "x"))))
        (Tag (Just (LitNumber 0)) (LitNumber 0))
        `shouldBe` CannotCheck (ProgramRefused DivisionByZero)
    it "cannot be checked when the given input meets no function" $
      checkTag (num 5) (Tag (Just (LitNumber 3)) (LitNumber 5))
        `shouldBe` CannotCheck (GivenToNonFunction KindNumber)

  describe "checking a block's tag, refusals first" $ do
    it "an unreadable tag cannot be checked, and the refusal is named" $
      checkBlockTag (Right (num 6)) (Left MalformedTagEntry)
        `shouldBe` CannotCheck (TagUnreadable MalformedTagEntry)
    it "a tag on an unfinished block cannot be checked, and the refusal is named" $
      checkBlockTag
        (Left (MissingInput "stroke_lambda" "BODY"))
        (Right (Tag Nothing (LitNumber 6)))
        `shouldBe` CannotCheck
          (ProgramUnreadable (MissingInput "stroke_lambda" "BODY"))
    it "a readable tag on a readable block is checked" $
      checkBlockTag (Right (num 6)) (Right (Tag Nothing (LitNumber 6)))
        `shouldBe` Holds

  describe "the tags a workspace carries" $ do
    it "a workspace with no tag data carries no tags" $
      workspaceTags (workspaceOf [plainNumberBlock]) `shouldBe` []
    it "finds a tagged block, its program, and its tag" $
      workspaceTags (workspaceOf [taggedNumberBlock])
        `shouldBe` [ BlockTags
                       { taggedBlockId = "block-a"
                       , taggedProgram = Right (num 6)
                       , taggedTags = [Right (Tag Nothing (LitNumber 6))]
                       }
                   ]
    it "finds a tagged block nested inside another block's input" $
      workspaceTags (workspaceOf [ifBlockHolding taggedNumberBlock])
        `shouldBe` [ BlockTags
                       { taggedBlockId = "block-a"
                       , taggedProgram = Right (num 6)
                       , taggedTags = [Right (Tag Nothing (LitNumber 6))]
                       }
                   ]
    it "finds two tagged blocks in the order they stand" $
      map taggedBlockId
        (workspaceTags (workspaceOf [taggedNumberBlock, secondTaggedBlock]))
        `shouldBe` ["block-a", "block-b"]
    it "reports a block whose tag data does not read, without losing its program" $
      case workspaceTags (workspaceOf [corruptTaggedBlock]) of
        [found] -> do
          taggedProgram found `shouldBe` Right (num 6)
          case taggedTags found of
            [Left (MalformedTagData _)] -> True `shouldBe` True
            other -> other `shouldBe` []
        other -> other `shouldBe` []
    it "a tag on the activity frame is carried, and its program refused by name" $
      case workspaceTags (workspaceOf [taggedFrameBlock]) of
        [found] ->
          taggedProgram found
            `shouldBe` Left (NestedActivityFrame "stroke_activity")
        other -> map taggedBlockId other `shouldBe` []
    it "the program of a tagged workspace is the program it parses to untagged" $
      case workspaceTags (workspaceOf [taggedNumberBlock]) of
        [found] ->
          taggedProgram found
            `shouldBe` parseWorkspace (workspaceOf [taggedNumberBlock])
        other -> map taggedBlockId other `shouldBe` []

-- | A workspace value holding the given top-level blocks, in
-- Blockly's own shape: the shape 'workspaceTags' reads.
workspaceOf :: [Aeson.Value] -> Aeson.Value
workspaceOf blocks =
  object ["blocks" .= object ["blocks" .= blocks]]

-- | A number block with no tag data: invisible to 'workspaceTags'.
plainNumberBlock :: Aeson.Value
plainNumberBlock =
  object
    [ "type" .= ("stroke_number" :: Text)
    , "id" .= ("block-plain" :: Text)
    , "fields" .= object ["NUM" .= (5 :: Int)]
    ]

-- | A number block carrying one value tag claiming its own answer.
taggedNumberBlock :: Aeson.Value
taggedNumberBlock =
  object
    [ "type" .= ("stroke_number" :: Text)
    , "id" .= ("block-a" :: Text)
    , "fields" .= object ["NUM" .= (6 :: Int)]
    , "data" .= ("{\"strokeTags\":[{\"expected\":\"6\"}]}" :: Text)
    ]

-- | A second tagged block, claiming a wrong answer on purpose:
-- the tag is data, and a wrong claim is still a tag.
secondTaggedBlock :: Aeson.Value
secondTaggedBlock =
  object
    [ "type" .= ("stroke_number" :: Text)
    , "id" .= ("block-b" :: Text)
    , "fields" .= object ["NUM" .= (4 :: Int)]
    , "data" .= ("{\"strokeTags\":[{\"expected\":\"9\"}]}" :: Text)
    ]

-- | A block whose tag data is not JSON at all: the hand-edited
-- or corrupted case the reader must report, never crash on.
corruptTaggedBlock :: Aeson.Value
corruptTaggedBlock =
  object
    [ "type" .= ("stroke_number" :: Text)
    , "id" .= ("block-corrupt" :: Text)
    , "fields" .= object ["NUM" .= (6 :: Int)]
    , "data" .= ("this is not json" :: Text)
    ]

-- | The activity frame carrying a tag: the frame is a program,
-- not an expression, so its tags are carried and refused by
-- name (ADR 0026, ADR 0027).
taggedFrameBlock :: Aeson.Value
taggedFrameBlock =
  object
    [ "type" .= ("stroke_activity" :: Text)
    , "id" .= ("block-frame" :: Text)
    , "data" .= ("{\"strokeTags\":[{\"expected\":\"6\"}]}" :: Text)
    ]

-- | An if block holding the given block in its THEN input: the
-- nesting a tag search must walk through.
ifBlockHolding :: Aeson.Value -> Aeson.Value
ifBlockHolding child =
  object
    [ "type" .= ("stroke_if" :: Text)
    , "id" .= ("block-if" :: Text)
    , "inputs"
        .= object
          [ "COND"
              .= object
                [ "block"
                    .= object
                      [ "type" .= ("stroke_bool" :: Text)
                      , "id" .= ("block-cond" :: Text)
                      , "fields" .= object ["BOOL" .= ("TRUE" :: Text)]
                      ]
                ]
          , "THEN" .= object ["block" .= child]
          , "ELSE"
              .= object
                [ "block"
                    .= object
                      [ "type" .= ("stroke_number" :: Text)
                      , "id" .= ("block-else" :: Text)
                      , "fields" .= object ["NUM" .= (0 :: Int)]
                      ]
                ]
          ]
    ]
