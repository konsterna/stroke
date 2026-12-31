{-# LANGUAGE OverloadedStrings #-}

-- | How the shell words what the core decided: values,
-- events, and numbers written for a learner to read, and the
-- core's refusals described in the editor's own words.
--
-- The functional concept this module demonstrates is
-- rendering as a pure function. Nothing here touches the
-- page; each function takes a value the core produced and
-- answers the one text the console or an alert should show,
-- so the wording is decided in exactly one place and can be
-- read - and checked - without a browser. The core keeps
-- its numbers exact and its errors as data; this module is
-- where exactness is kept in the writing (a third is @1\/3@,
-- never 0.333...) and where a refusal becomes a sentence.
module Stroke.Web.Format
  ( formatValue
  , formatLiteral
  , tagClaimParts
  , describeTagOutcome
  , describeBlocklyError
  , describeProjectError
  , describeEvalError
  )
where

import Data.Ratio (denominator, numerator)
import Data.Text (Text)
import qualified Data.Text as Text
import Stroke.Blockly (BlocklyError (..))
import Stroke.Eval (EvalError (..))
import Stroke.Event (Event (..))
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..), colorHex)
import Stroke.Project (ProjectError (..))
import Stroke.Sound (soundLength)
import Stroke.Tag
  ( Given (..)
  , Literal (..)
  , Tag (..)
  , TagBlindness (..)
  , TagOutcome (..)
  )
import Stroke.Value (Value (..), ValueKind (..))
import Stroke.Web.Language (Words (..))
import Stroke.Web.Types (TagNoteState (..))

-- | A value, written the way a learner should read it: exact
-- numbers stay exact (a third is @1\/3@, not 0.333...), text is
-- shown as itself, a function is named as what it is rather than
-- printed as its innards. A named color is shown by its name,
-- the word the learner picked; a mixed color has no name, so
-- it is shown as the hex it resolves to - the one canonical
-- rendering the core keeps for every color. A sound is named
-- by the one fact a learner can check without hearing it: how
-- long it lasts, in beats - @<sound: 8 beats>@, with the
-- singular for a sound of exactly one beat. An event is
-- written in its block's words, by the numbers it carries
-- ('formatEvent').
formatValue :: Value -> Text
formatValue value = case value of
  VNumber number -> formatNumber number
  VText textValue -> textValue
  VBool bool -> if bool then "true" else "false"
  VList elements ->
    "[" <> Text.intercalate ", " (map formatValue elements) <> "]"
  VPicture _ -> "<picture>"
  VColor color -> case color of
    Rgb {} -> colorHex color
    _ -> Text.pack (show color)
  VSound sound ->
    "<sound: "
      <> formatNumber (soundLength sound)
      <> " "
      <> beatsWord (soundLength sound)
      <> ">"
  VEvent event -> formatEvent event
  VClosure {} -> "<function>"

-- | An event, written the way a learner should read it: a
-- tick by the seconds it carries, a click by its two
-- coordinates - the block's own words (tick, click) and the
-- console's exact numbers. A model that keeps an event in it
-- (an activity remembering the last click, say) reads in the
-- console like this.
formatEvent :: Event -> Text
formatEvent event = case event of
  Tick seconds -> "tick " <> formatNumber seconds
  Click x y ->
    "click " <> formatNumber x <> " " <> formatNumber y

-- | A number, written exactly: whole numbers stay whole, and
-- anything else is its numerator over its denominator - the
-- console never prints a decimal approximation of a value.
formatNumber :: Rational -> Text
formatNumber number
  | denominator number == 1 = Text.pack (show (numerator number))
  | otherwise =
      Text.pack (show (numerator number))
        <> "/"
        <> Text.pack (show (denominator number))

-- | The word for a span of beats: the singular for exactly
-- one, the plural otherwise - zero beats of silence is
-- plural, as in English generally.
beatsWord :: Rational -> Text
beatsWord total = if total == 1 then "beat" else "beats"

-- | A tag's literal, written the way a learner reads it: a
-- number exact, as every Stroke number is written; a text in
-- its quotes, the clothing it was claimed in; a color by its
-- name, the word it was claimed in; a list in its brackets.
-- This is the written form the tag was stated in, come
-- back - a claim should be shown in its own words.
formatLiteral :: Literal -> Text
formatLiteral literal = case literal of
  LitNumber number -> formatNumber number
  LitText text -> "\"" <> text <> "\""
  LitBool bool -> if bool then "true" else "false"
  LitColor color -> Text.pack (show color)
  LitList literals ->
    "[" <> Text.intercalate ", " (map formatLiteral literals) <> "]"

-- | A tag's claim, in the parts its notation is drawn from
-- (ADR 0027, second form): the lead word, the bindings, and
-- the claimed answer, which the glue sets as @for (x = 3,
-- y = 4)@, a drawn arrow, and the answer - notation, not a
-- sentence, the sheet being a side note beside the blocks. A
-- value tag has neither lead nor bindings: the answer alone
-- is the claim. An example tag leads with "for" and binds
-- each given to a name: the function's current parameter at
-- that position, when the shell could read the function -
-- the names are passed in for that - and the name the given
-- was stored under where the function offers none, the
-- check being positional either way. An activity tag leads
-- with "after" and binds the script's events, in the
-- console's own event words.
tagClaimParts :: [Name] -> Tag -> (Maybe Text, Text, Text)
tagClaimParts params tag = case tag of
  ValueTag expected -> (Nothing, "", formatLiteral expected)
  ExampleTag givens expected ->
    ( Just "for"
    , Text.intercalate ", " (givenBindings params givens)
    , formatLiteral expected
    )
  ActivityTag events expected ->
    ( Just "after"
    , Text.intercalate ", " (map formatEvent events)
    , formatLiteral expected
    )

-- | The bindings of an example tag's givens, in order: each
-- given shown against the function's current parameter at
-- its position while parameters last, then against the name
-- it was stored under, and a given with no name from either
-- stands as its bare value - the first form's givens all
-- stand so until the function's name is read for them.
givenBindings :: [Name] -> [Given] -> [Text]
givenBindings = go
  where
    go (param : rest) (given : more) =
      binding (Just param) given : go rest more
    go [] (given : more) = binding (givenName given) given : go [] more
    go _ [] = []
    binding shownName given = case shownName of
      Just (Name name) -> name <> " = " <> formatLiteral (givenValue given)
      Nothing -> formatLiteral (givenValue given)

-- | A tag check's outcome, in the parts its note is drawn
-- from: the state the chip shows; the real answer, when the
-- claim missed - drawn in the claim itself, after the
-- struck claim, so a miss corrects itself in its one line
-- and no sentence stands under it; and the words under the
-- claim, which only a claim that cannot be checked has -
-- its reason, in the sheet's own sentences, in the standing
-- language (ADR 0032, as amended for issue #93); a reason
-- that is the program's own refusal keeps the console's
-- sentence for it, quoted. A tag that could not be read is
-- its own state, not a blindness among the others: its
-- words are the short label the warning chip stands beside
-- (issue #95). A claim that holds has neither part: the
-- check mark is the whole verdict.
describeTagOutcome :: Words -> TagOutcome -> (TagNoteState, Maybe Text, Text)
describeTagOutcome words outcome = case outcome of
  Holds -> (TagNoteHolds, Nothing, "")
  DoesNotHold actual -> (TagNoteMisses, Just (formatValue actual), "")
  CannotCheck blindness -> case blindness of
    TagUnreadable _ ->
      (TagNoteUnreadable, Nothing, describeTagBlindness words blindness)
    _ -> (TagNoteBlind, Nothing, describeTagBlindness words blindness)

-- | Why a tag cannot be checked, in words, in the standing
-- language: a tag that could not be read carries the short
-- label; a block that cannot be read, or a program that
-- refuses, says what the console would say for the same
-- refusal, in the console's English; an answer of an
-- unclaimable kind names the kind, and the "yet" is honest
-- - those claim forms are a later form of tag (ADR 0027),
-- not a refusal forever.
describeTagBlindness :: Words -> TagBlindness -> Text
describeTagBlindness words blindness = case blindness of
  TagUnreadable _ -> tagInvalidWord words
  ProgramUnreadable refusal -> describeBlocklyError refusal
  ProgramRefused refusal -> describeEvalError refusal
  UncheckableAnswer kind ->
    tagCannotCheckPrefixWord words
      <> kindName words kind
      <> tagCannotCheckSuffixWord words
  GivenToNonFunction kind ->
    tagNotFunctionPrefixWord words
      <> kindName words kind
      <> tagNotFunctionSuffixWord words
  GivenToActivity -> tagGivenToActivityWord words
  EventsOnNonActivity -> tagEventsOnNonActivityWord words
  TickOffTheStep seconds ->
    tagTickPrefixWord words
      <> formatNumber seconds
      <> " "
      <> secondsWord words seconds
      <> tagTickSuffixWord words

-- | The word for a span of seconds: the singular for exactly
-- one, the plural otherwise, as 'beatsWord' words a span of
-- beats.
secondsWord :: Words -> Rational -> Text
secondsWord words total =
  if total == 1 then tagSecondWord words else tagSecondsWord words

-- | A value's kind, named the way a sentence names it: with
-- its article, as a learner would say it.
kindName :: Words -> ValueKind -> Text
kindName words kind = case kind of
  KindNumber -> tagKindNumberWord words
  KindText -> tagKindTextWord words
  KindBool -> tagKindBoolWord words
  KindList -> tagKindListWord words
  KindPicture -> tagKindPictureWord words
  KindColor -> tagKindColorWord words
  KindSound -> tagKindSoundWord words
  KindEvent -> tagKindEventWord words
  KindFunction -> tagKindFunctionWord words

-- | A parse refusal, written for a learner: what was wrong, named
-- in the same words the editor uses.
describeBlocklyError :: BlocklyError -> Text
describeBlocklyError err = case err of
  MalformedJson _ -> "That workspace could not be read as JSON."
  MalformedWorkspace _ -> "That workspace is not shaped like a workspace."
  EmptyWorkspace -> "The workspace is empty - there is no program yet."
  MultipleTopLevelBlocks count ->
    "A program is one expression, but the workspace has "
      <> Text.pack (show count)
      <> " separate blocks."
  UnsupportedBlock blockType ->
    "The block \"" <> blockType <> "\" is not part of Stroke yet."
  MissingField blockType fieldName ->
    "The block \"" <> blockType <> "\" is missing its " <> fieldName <> "."
  MissingInput blockType inputName ->
    "The block \"" <> blockType <> "\" has nothing in its " <> inputName <> " yet."
  InvalidField blockType fieldName ->
    "The " <> fieldName <> " of the block \"" <> blockType <> "\" is not usable."
  NotAPatternBlock blockType ->
    "The block \"" <> blockType <> "\" is not a pattern."
  NotAMatchCaseBlock blockType ->
    "The block \"" <> blockType <> "\" is not a match case."
  DuplicatePatternBinding blockType (Name name) ->
    "The block \""
      <> blockType
      <> "\" binds the name \""
      <> name
      <> "\" twice in one pattern."
  MultipleActivityFrames count ->
    "A program has one activity frame, but the workspace has "
      <> Text.pack (show count)
      <> "."
  ActivityFrameBesideOtherBlocks count ->
    "The activity frame is the whole program, but the workspace has "
      <> Text.pack (show count)
      <> " separate blocks."
  NestedActivityFrame blockType ->
    "The block \""
      <> blockType
      <> "\" is a whole program, not a value - it cannot stand inside another block."

-- | A project-file refusal, written for a learner
-- (ADR 0021): what the file turned out to be, in words that
-- say what to do next by implication - a different file, or a
-- newer Stroke.
describeProjectError :: ProjectError -> Text
describeProjectError err = case err of
  NotAProjectFile -> "That file is not a Stroke project."
  NewerProjectVersion _ ->
    "That project was made by a newer Stroke, and this Stroke cannot open it yet."
  UnreadableProjectWorkspace -> "That project's blocks could not be read."

-- | An evaluation refusal, written for a learner.
describeEvalError :: EvalError -> Text
describeEvalError err = case err of
  UnboundVariable (Name name) ->
    "The name \"" <> name <> "\" has no value yet."
  TypeMismatch expected actual ->
    "Expected a "
      <> Text.pack (show expected)
      <> " but found a "
      <> Text.pack (show actual)
      <> "."
  DivisionByZero -> "Division by zero has no answer."
  NotComparable _ -> "Functions cannot be compared."
  NoMatchingCase -> "None of the match's cases fits the value."
