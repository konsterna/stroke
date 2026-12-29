-- | Examples for 'Stroke.Tag': the tags a block can carry -
-- claims about what a block's expression answers, stated in
-- literals a learner can write, and checked against the
-- expression's real answer (ADR 0027). A tag is not part of
-- the program: these examples state what a tag is, how its
-- stored form is read and refused, and the three outcomes a
-- check can come to - it holds, it does not hold and the real
-- answer is named, or it cannot be checked and the reason is
-- named. The second form of tags (ADR 0027, amended) is here
-- too: an example tag giving several named arguments, a
-- color stated by name, and an activity tag claiming what a
-- run's model becomes after a short script of events.
module Stroke.TagSpec (spec) where

import Data.Aeson (object, (.=))
import qualified Data.Aeson as Aeson
import Data.Ratio ((%))
import Data.Text (Text)
import Stroke.Ast (ArithOp (..), Expr (..), Pattern (..))
import Stroke.Blockly (BlocklyError (..), parseWorkspace)
import Stroke.Eval (EvalError (..))
import Stroke.Event (Event (..))
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..))
import Stroke.Program (Program (..))
import Stroke.Tag
  ( BlockTags (..)
  , Given (..)
  , Literal (..)
  , Tag (..)
  , TagBlindness (..)
  , TagError (..)
  , TagOutcome (..)
  , checkActivityTag
  , checkBlockTag
  , checkFrameTag
  , checkTag
  , literalValue
  , parameterNames
  , parseEvent
  , parseLiteral
  , parseTagData
  , workspaceTags
  )
import Stroke.TestHelpers (addFn, doubleFn, listOf, num, vlistOf, vnum)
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
    it "reads a color by its name, the name the console calls it" $ do
      parseLiteral "Red" `shouldBe` Right (LitColor Red)
      parseLiteral "Teal" `shouldBe` Right (LitColor Teal)
    it "refuses a color word that is not one of the palette's names" $
      parseLiteral "Cerulean" `shouldBe` Left (UnreadableLiteral "Cerulean")
    it "refuses a color name in the wrong case - the written form is the console's" $
      parseLiteral "red" `shouldBe` Left (UnreadableLiteral "red")
    it "reads a list of numbers" $
      parseLiteral "[1, 2, 3]"
        `shouldBe` Right (LitList [LitNumber 1, LitNumber 2, LitNumber 3])
    it "reads the empty list" $
      parseLiteral "[]" `shouldBe` Right (LitList [])
    it "reads a mixed list holding a list" $
      parseLiteral "[true, \"x\", [1]]"
        `shouldBe` Right
          (LitList [LitBool True, LitText "x", LitList [LitNumber 1]])
    it "reads a list of colors" $
      parseLiteral "[Red, Teal]"
        `shouldBe` Right (LitList [LitColor Red, LitColor Teal])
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
      literalValue (LitColor Teal) `shouldBe` VColor Teal

  describe "tag events" $ do
    it "reads a tick of whole seconds" $
      parseEvent "tick 2" `shouldBe` Right (Tick 2)
    it "reads a tick of fractional seconds, exactly" $
      parseEvent "tick 1/2" `shouldBe` Right (Tick (1 % 2))
    it "reads a click at two coordinates" $
      parseEvent "click 30 20" `shouldBe` Right (Click 30 20)
    it "reads a click at negative coordinates - the stage's own" $
      parseEvent "click -10 -20" `shouldBe` Right (Click (-10) (-20))
    it "refuses a tick of negative seconds" $
      parseEvent "tick -1" `shouldBe` Left (UnreadableEvent "tick -1")
    it "refuses an event that is neither a tick nor a click" $
      parseEvent "jump 3" `shouldBe` Left (UnreadableEvent "jump 3")
    it "refuses a tick with no seconds" $
      parseEvent "tick" `shouldBe` Left (UnreadableEvent "tick")
    it "refuses a click with one coordinate" $
      parseEvent "click 30" `shouldBe` Left (UnreadableEvent "click 30")
    it "refuses words after the event" $
      parseEvent "tick 2 please"
        `shouldBe` Left (UnreadableEvent "tick 2 please")

  describe "the stored form of a block's tags" $ do
    it "reads a value tag" $
      parseTagData "{\"strokeTags\":[{\"expected\":\"6\"}]}"
        `shouldBe` [Right (ValueTag (LitNumber 6))]
    it "reads an example tag, with its one given input" $
      parseTagData "{\"strokeTags\":[{\"given\":\"3\",\"expected\":\"6\"}]}"
        `shouldBe`
          [ Right (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 6)) ]
    it "reads named givens, in order" $
      parseTagData
        "{\"strokeTags\":[{\"givens\":[{\"name\":\"x\",\"value\":\"3\"},{\"name\":\"y\",\"value\":\"4\"}],\"expected\":\"7\"}]}"
        `shouldBe`
          [ Right
              ( ExampleTag
                  [ Given (Just (Name "x")) (LitNumber 3)
                  , Given (Just (Name "y")) (LitNumber 4)
                  ]
                  (LitNumber 7)
              )
          ]
    it "reads a given whose name was not stored, as an unnamed given" $
      parseTagData
        "{\"strokeTags\":[{\"givens\":[{\"value\":\"3\"}],\"expected\":\"6\"}]}"
        `shouldBe`
          [ Right (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 6)) ]
    it "reads an empty givens list as a value tag - no givens, no call" $
      parseTagData "{\"strokeTags\":[{\"givens\":[],\"expected\":\"6\"}]}"
        `shouldBe` [Right (ValueTag (LitNumber 6))]
    it "reads an activity tag, with its script of events" $
      parseTagData
        "{\"strokeTags\":[{\"events\":[\"tick 2\",\"click 30 20\"],\"expected\":\"2\"}]}"
        `shouldBe`
          [ Right (ActivityTag [Tick 2, Click 30 20] (LitNumber 2)) ]
    it "reads several tags on one block, in order" $
      parseTagData
        "{\"strokeTags\":[{\"given\":\"3\",\"expected\":\"6\"},{\"given\":\"5\",\"expected\":\"10\"}]}"
        `shouldBe`
          [ Right (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 6))
          , Right (ExampleTag [Given Nothing (LitNumber 5)] (LitNumber 10))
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
    it "refuses an entry carrying both a script and givens - one claim, one form" $
      parseTagData
        "{\"strokeTags\":[{\"events\":[\"tick 2\"],\"givens\":[{\"value\":\"3\"}],\"expected\":\"2\"}]}"
        `shouldBe` [Left MalformedTagEntry]
    it "refuses an entry whose event does not read, naming the event" $
      parseTagData
        "{\"strokeTags\":[{\"events\":[\"tick soon\"],\"expected\":\"2\"}]}"
        `shouldBe` [Left (UnreadableEvent "tick soon")]
    it "keeps the readable tags around a refused one" $
      parseTagData
        "{\"strokeTags\":[{\"expected\":\"6\"},{\"given\":\"3\"},{\"expected\":\"7\"}]}"
        `shouldBe`
          [ Right (ValueTag (LitNumber 6))
          , Left MalformedTagEntry
          , Right (ValueTag (LitNumber 7))
          ]

  describe "checking a value tag" $ do
    it "holds when the answer is the claimed one" $
      checkTag (num 6) (ValueTag (LitNumber 6)) `shouldBe` Holds
    it "does not hold, and names the real answer" $
      checkTag (num 6) (ValueTag (LitNumber 7))
        `shouldBe` DoesNotHold (vnum 6)
    it "holds for a text answer" $
      checkTag (TextLit "hello") (ValueTag (LitText "hello"))
        `shouldBe` Holds
    it "holds for a list answer" $
      checkTag (listOf [1, 2]) (ValueTag (LitList [LitNumber 1, LitNumber 2]))
        `shouldBe` Holds
    it "does not hold for a list answer, naming the whole list" $
      checkTag (listOf [1, 2]) (ValueTag (LitList [LitNumber 1, LitNumber 3]))
        `shouldBe` DoesNotHold (vlistOf [1, 2])
    it "holds for a color answer, claimed by name" $
      checkTag (NamedColorExpr Teal) (ValueTag (LitColor Teal))
        `shouldBe` Holds
    it "does not hold for a color answer, naming the real color" $
      checkTag (NamedColorExpr Teal) (ValueTag (LitColor Red))
        `shouldBe` DoesNotHold (VColor Teal)
    it "cannot be checked when the program refuses" $
      checkTag
        (Arith Divide (num 1) (num 0))
        (ValueTag (LitNumber 0))
        `shouldBe` CannotCheck (ProgramRefused DivisionByZero)
    it "cannot be checked against a picture answer" $
      checkTag (CircleExpr (num 5)) (ValueTag (LitNumber 5))
        `shouldBe` CannotCheck (UncheckableAnswer KindPicture)
    it "cannot be checked against a function answer" $
      checkTag doubleFn (ValueTag (LitNumber 6))
        `shouldBe` CannotCheck (UncheckableAnswer KindFunction)
    it "cannot be checked against a sound answer" $
      checkTag (NoteExpr (num 60) (num 1)) (ValueTag (LitNumber 1))
        `shouldBe` CannotCheck (UncheckableAnswer KindSound)

  describe "checking an example tag" $ do
    it "holds when the function answers as claimed for the given input" $
      checkTag doubleFn (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 6))
        `shouldBe` Holds
    it "does not hold, and names the real answer" $
      checkTag
        doubleFn
        (ExampleTag [Given Nothing (LitNumber 5)] (LitNumber 11))
        `shouldBe` DoesNotHold (vnum 10)
    it "applies several givens in order, through the currying" $
      checkTag
        addFn
        ( ExampleTag
            [ Given (Just (Name "acc")) (LitNumber 3)
            , Given (Just (Name "x")) (LitNumber 4)
            ]
            (LitNumber 7)
        )
        `shouldBe` Holds
    it "the order of the givens is the order of the call" $
      checkTag
        subtractFn
        ( ExampleTag
            [ Given Nothing (LitNumber 3)
            , Given Nothing (LitNumber 10)
            ]
            (LitNumber (-7))
        )
        `shouldBe` Holds
    it "a stored name that fits nothing still checks - checking is positional" $
      checkTag
        doubleFn
        (ExampleTag [Given (Just (Name "zzz")) (LitNumber 3)] (LitNumber 6))
        `shouldBe` Holds
    it "cannot be checked when the application refuses" $
      checkTag
        (Lambda (Name "x") (Arith Divide (num 10) (Var (Name "x"))))
        (ExampleTag [Given Nothing (LitNumber 0)] (LitNumber 0))
        `shouldBe` CannotCheck (ProgramRefused DivisionByZero)
    it "cannot be checked when the given input meets no function" $
      checkTag (num 5) (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 5))
        `shouldBe` CannotCheck (GivenToNonFunction KindNumber)
    it "cannot be checked when the givens run out and a function is left" $
      checkTag
        addFn
        (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 7))
        `shouldBe` CannotCheck (UncheckableAnswer KindFunction)
    it "cannot be checked when a given too many meets a number on the way" $
      checkTag
        doubleFn
        ( ExampleTag
            [Given Nothing (LitNumber 3), Given Nothing (LitNumber 4)]
            (LitNumber 6)
        )
        `shouldBe` CannotCheck (GivenToNonFunction KindNumber)
    it "an event script on an expression cannot be checked - it is not an activity" $
      checkTag (num 6) (ActivityTag [Tick 2] (LitNumber 6))
        `shouldBe` CannotCheck EventsOnNonActivity

  describe "checking an activity tag" $ do
    it "holds when the model after the script is the claimed one" $
      checkActivityTag secondsProgram (ActivityTag [Tick 2] (LitNumber 2))
        `shouldBe` Holds
    it "does not hold, and names the real model" $
      checkActivityTag secondsProgram (ActivityTag [Tick 2] (LitNumber 5))
        `shouldBe` DoesNotHold (vnum 2)
    it "a tag with no script claims the starting model" $
      checkActivityTag secondsProgram (ValueTag (LitNumber 0))
        `shouldBe` Holds
    it "the ticks of a script run on across a click - the clock does not restart" $
      checkActivityTag
        secondsProgram
        (ActivityTag [Tick 1, Click 30 20, Tick 1] (LitNumber 2))
        `shouldBe` Holds
    it "a click alone leaves the model it found" $
      checkActivityTag secondsProgram (ActivityTag [Click 30 20] (LitNumber 0))
        `shouldBe` Holds
    it "cannot be checked when a tick does not land on the clock's steps" $
      checkActivityTag
        secondsProgram
        (ActivityTag [Tick (1 % 7)] (LitNumber 0))
        `shouldBe` CannotCheck (TickOffTheStep (1 % 7))
    it "cannot be checked when the run itself refuses" $
      checkActivityTag
        brokenViewProgram
        (ActivityTag [Tick 1] (LitNumber 1))
        `shouldBe`
          CannotCheck (ProgramRefused (TypeMismatch KindPicture KindNumber))
    it "cannot be checked against a picture model - no literal claims one" $
      checkActivityTag pictureModelProgram (ValueTag (LitNumber 5))
        `shouldBe` CannotCheck (UncheckableAnswer KindPicture)
    it "an example tag on an activity cannot be checked - an activity takes events" $
      checkActivityTag
        secondsProgram
        (ExampleTag [Given Nothing (LitNumber 3)] (LitNumber 3))
        `shouldBe` CannotCheck GivenToActivity

  describe "checking a block's tag, refusals first" $ do
    it "an unreadable tag cannot be checked, and the refusal is named" $
      checkBlockTag (Right (num 6)) (Left MalformedTagEntry)
        `shouldBe` CannotCheck (TagUnreadable MalformedTagEntry)
    it "a tag on an unfinished block cannot be checked, and the refusal is named" $
      checkBlockTag
        (Left (MissingInput "stroke_lambda" "BODY"))
        (Right (ValueTag (LitNumber 6)))
        `shouldBe` CannotCheck
          (ProgramUnreadable (MissingInput "stroke_lambda" "BODY"))
    it "a readable tag on a readable block is checked" $
      checkBlockTag (Right (num 6)) (Right (ValueTag (LitNumber 6)))
        `shouldBe` Holds

  describe "checking a frame's tag, refusals first" $ do
    it "an unreadable tag cannot be checked, and the refusal is named" $
      checkFrameTag (Right secondsProgram) (Left MalformedTagEntry)
        `shouldBe` CannotCheck (TagUnreadable MalformedTagEntry)
    it "a tag on an unreadable frame cannot be checked, and the refusal is named" $
      checkFrameTag
        (Left (NestedActivityFrame "stroke_activity"))
        (Right (ActivityTag [Tick 2] (LitNumber 2)))
        `shouldBe` CannotCheck
          (ProgramUnreadable (NestedActivityFrame "stroke_activity"))
    it "a readable tag on a readable frame is checked against the run" $
      checkFrameTag
        (Right secondsProgram)
        (Right (ActivityTag [Tick 2] (LitNumber 2)))
        `shouldBe` Holds

  describe "the parameter names a tag completes from" $ do
    it "a one-argument function offers its parameter" $
      parameterNames doubleFn `shouldBe` [Name "x"]
    it "a curried function offers its parameters in order" $
      parameterNames addFn `shouldBe` [Name "acc", Name "x"]
    it "a value that is not a function offers no names" $
      parameterNames (num 6) `shouldBe` []

  describe "the tags a workspace carries" $ do
    it "a workspace with no tag data carries no tags" $
      workspaceTags (workspaceOf [plainNumberBlock]) `shouldBe` []
    it "finds a tagged block, its program, and its tag" $
      workspaceTags (workspaceOf [taggedNumberBlock])
        `shouldBe` [ BlockTags
                       { taggedBlockId = "block-a"
                       , taggedBlockType = "stroke_number"
                       , taggedProgram = Right (num 6)
                       , taggedTags = [Right (ValueTag (LitNumber 6))]
                       }
                   ]
    it "finds a tagged block nested inside another block's input" $
      workspaceTags (workspaceOf [ifBlockHolding taggedNumberBlock])
        `shouldBe` [ BlockTags
                       { taggedBlockId = "block-a"
                       , taggedBlockType = "stroke_number"
                       , taggedProgram = Right (num 6)
                       , taggedTags = [Right (ValueTag (LitNumber 6))]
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
        [found] -> do
          taggedBlockType found `shouldBe` "stroke_activity"
          taggedProgram found
            `shouldBe` Left (NestedActivityFrame "stroke_activity")
        other -> map taggedBlockId other `shouldBe` []
    it "a frame's activity tag is read in its own form" $
      case workspaceTags (workspaceOf [taggedFrameBlock]) of
        [found] ->
          taggedTags found
            `shouldBe` [Right (ActivityTag [Tick 2] (LitNumber 2))]
        other -> map taggedBlockId other `shouldBe` []
    it "the program of a tagged workspace is the program it parses to untagged" $
      case workspaceTags (workspaceOf [taggedNumberBlock]) of
        [found] ->
          taggedProgram found
            `shouldBe` parseWorkspace (workspaceOf [taggedNumberBlock])
        other -> map taggedBlockId other `shouldBe` []

-- | @fun a -> fun b -> a - b@: the function whose two
-- arguments do not commute, so an example can prove the
-- givens were applied in their order and not another.
subtractFn :: Expr
subtractFn =
  Lambda
    (Name "a")
    (Lambda (Name "b") (Arith Subtract (Var (Name "a")) (Var (Name "b"))))

-- | A counting-seconds activity, as an AST: the model starts
-- at 0, a tick makes the model the tick's own seconds, a
-- click leaves the model alone, and the view draws the model
-- as a circle's radius. Sample 08's program, stated here so
-- the activity checks read as specifications of it.
secondsProgram :: Program
secondsProgram =
  Program
    { programInit = num 0
    , programUpdate =
        Lambda
          (Name "event")
          ( Lambda
              (Name "model")
              ( MatchExpr
                  (Var (Name "event"))
                  [
                    ( TickPattern (NamePattern (Name "t"))
                    , Var (Name "t")
                    )
                  ,
                    ( ClickPattern WildcardPattern WildcardPattern
                    , Var (Name "model")
                    )
                  ]
              )
          )
    , programView = Lambda (Name "model") (CircleExpr (Var (Name "model")))
    }

-- | An activity whose view answers with the model itself - a
-- number, not a picture - so every run of it refuses at the
-- first drawing: the run's refusal is the tag's blindness.
brokenViewProgram :: Program
brokenViewProgram =
  secondsProgram {programView = Lambda (Name "model") (Var (Name "model"))}

-- | An activity whose model is a picture from the start: a
-- claim about it in a literal is a claim no literal can make.
pictureModelProgram :: Program
pictureModelProgram =
  Program
    { programInit = CircleExpr (num 5)
    , programUpdate =
        Lambda
          (Name "event")
          (Lambda (Name "model") (Var (Name "model")))
    , programView = Lambda (Name "model") (Var (Name "model"))
    }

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

-- | The activity frame carrying an activity tag: after a tick
-- of two seconds, the model is 2. The frame is a program, not
-- an expression, so its program is refused by name here and
-- its tags are checked by the frame's own path (ADR 0026,
-- ADR 0027).
taggedFrameBlock :: Aeson.Value
taggedFrameBlock =
  object
    [ "type" .= ("stroke_activity" :: Text)
    , "id" .= ("block-frame" :: Text)
    , "data"
        .= ( "{\"strokeTags\":[{\"events\":[\"tick 2\"],\"expected\":\"2\"}]}" ::
               Text
           )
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
