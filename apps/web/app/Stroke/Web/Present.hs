{-# LANGUAGE OverloadedStrings #-}

-- | What a workspace report means, decided purely: the
-- shell's one end-to-end path from workspace JSON to what
-- the console and stage show.
--
-- The functional concept this module demonstrates is keeping
-- the decision pure at an impure boundary. The wire delivers
-- text; this module parses it with the core, evaluates the
-- expression or starts the activity, and answers the display
-- and the activity state - no page, no effects - which is
-- what lets the shell's update function stay a thin reader
-- of outcomes. The workspace chooses the mode (ADR 0026): a
-- frame makes an activity, anything else is the live
-- expression evaluation the shell has always done.
module Stroke.Web.Present
  ( presentWorkspace
  , presentTags
  , startingDisplay
  )
where

import Data.Aeson (eitherDecodeStrict)
import Data.Text (Text)
import Data.Text.Encoding (encodeUtf8)
import Stroke.Ast (Expr)
import Stroke.Blockly
  ( BlocklyError (..)
  , WorkspaceProgram (..)
  , parseProgramJson
  )
import Stroke.Eval (eval)
import Stroke.Name (Name (..))
import Stroke.Program (Program, startProgram)
import Stroke.Tag
  ( BlockTags (..)
  , Tag
  , TagBlindness (..)
  , TagOutcome (..)
  , checkBlockTag
  , checkFrameTag
  , literalValue
  , parameterNames
  , tagExpected
  , workspaceTags
  )
import Stroke.Value (Value (..), ValueKind, kindOf)
import Stroke.Web.Format
  ( describeBlocklyError
  , describeEvalError
  , describeTagOutcome
  , formatValue
  , tagClaimParts
  )
import Stroke.Web.Language (Words (..))
import Stroke.Web.Types
  ( ActivityState (..)
  , Display (..)
  , TagNote (..)
  , TagNoteState (..)
  , TagReport (..)
  )

-- | The whole end-to-end path of the shell, as a pure function:
-- workspace JSON in, console display and activity state out.
-- Keeping it pure (and separate from the update function) is
-- what lets the boundary stay thin: the FFI delivers text,
-- this function decides. A frame's starting state is computed
-- at once - a fact about the program a learner can read
-- before anything moves. A workspace change is also where a
-- run ends: a report always lands here, and the state it
-- computes is never a running one, because the program being
-- edited is not the program that started (ADR 0026).
presentWorkspace :: Text -> (Display, ActivityState)
presentWorkspace workspaceJson =
  case parseProgramJson (encodeUtf8 workspaceJson) of
    Left parseError ->
      (ShowingError (describeBlocklyError parseError), NoActivity)
    Right (ExpressionProgram expr) -> (evaluateExpression expr, NoActivity)
    Right (ActivityProgram program) ->
      (startingDisplay program, ActivityIdle program)

-- | The tag reports of a workspace: every tagged block, with
-- each of its tags checked and worded for its note (ADR 0027).
-- The path is the workspace path's smaller sibling - the same
-- JSON, read by the tag reader instead of the program reader -
-- and it is deliberately separate from 'presentWorkspace': a
-- tag is not part of the program, so its states are not part
-- of the display, and a workspace whose program is refused
-- still has its tags reported (each one blind, with the
-- refusal as its reason). A workspace that is not JSON at all
-- has no tags to report; its refusal is the display's story.
-- A tag on the activity frame is checked the other way -
-- through the workspace's program, by the activity check -
-- because its claim is about a run, and the frame's own
-- subtree is no expression to check against; the program is
-- read once, here, and a workspace that holds no program
-- answers the frame's tags with that refusal, the frame
-- standing where no frame can be read being the refusal the
-- workspace reader itself gives a frame inside an expression.
presentTags :: Words -> Text -> [TagReport]
presentTags words workspaceJson =
  case eitherDecodeStrict (encodeUtf8 workspaceJson) of
    Left _ -> []
    Right value -> map (tagReport frameProgram) (workspaceTags value)
  where
    frameProgram = case parseProgramJson (encodeUtf8 workspaceJson) of
      Right (ActivityProgram program) -> Right program
      Right (ExpressionProgram _) ->
        Left (NestedActivityFrame "stroke_activity")
      Left refusal -> Left refusal
    tagReport program blockTags =
      TagReport
        (taggedBlockId blockTags)
        (map (tagNote program blockTags) (taggedTags blockTags))
    tagNote program blockTags slot = case slot of
      Left _ ->
        TagNote
          Nothing
          ""
          ""
          Nothing
          (tagInvalidWord words)
          TagNoteUnreadable
          (fallbackKind blockTags)
          (map (\(Name name) -> name) (paramsOf blockTags))
      Right tag ->
        let outcome =
              if onFrame
                then checkFrameTag program slot
                else checkBlockTag (taggedProgram blockTags) slot
            (state, actual, below) = describeTagOutcome words outcome
            params = paramsOf blockTags
            (lead, bindings, answer) = tagClaimParts params tag
            metKind = case answerKind tag outcome of
              Just kind -> Just kind
              Nothing -> fallbackKind blockTags
         in TagNote
              lead
              bindings
              answer
              actual
              below
              state
              metKind
              (map (\(Name name) -> name) params)
      where
        onFrame = taggedBlockType blockTags == "stroke_activity"
    paramsOf blockTags
      | taggedBlockType blockTags == "stroke_activity" = []
      | otherwise = case taggedProgram blockTags of
          Right expr -> parameterNames expr
          Left _ -> []

-- | The kind of the answer a tag's check met, when it met
-- one: the kind the note's editor adapts its answer blank
-- to. A claim that holds met the answer its literal names;
-- a claim that misses met the real answer; a claim that
-- could not be checked because the answer - or the value
-- the givens ran into - is of a kind no literal names met
-- that kind. Every other blindness met no answer at all: a
-- tag that did not read, a program that refused before
-- answering, a claim whose form does not fit its block.
answerKind :: Tag -> TagOutcome -> Maybe ValueKind
answerKind tag outcome = case outcome of
  Holds -> Just (kindOf (literalValue (tagExpected tag)))
  DoesNotHold actual -> Just (kindOf actual)
  CannotCheck (UncheckableAnswer kind) -> Just kind
  CannotCheck (GivenToNonFunction kind) -> Just kind
  CannotCheck _ -> Nothing

-- | The kind of a tagged block's own answer, when its
-- program evaluates to one: the editor's fallback for a tag
-- whose check met no answer. A fresh tag - its expected
-- blank still empty, its claim not yet readable - deserves
-- an answer blank fitted to what its block answers, and so
-- does a tag on a program that refuses only once the tag's
-- own givens are applied. A frame's subtree is no
-- expression, so a frame's tags have no fallback here;
-- their claims are about a run's model, and the model's
-- kind is the check's to meet or no one's.
fallbackKind :: BlockTags -> Maybe ValueKind
fallbackKind blockTags = case taggedProgram blockTags of
  Right expr -> case eval expr of
    Right value -> Just (kindOf value)
    Left _ -> Nothing
  Left _ -> Nothing

-- | An expression, evaluated live: the shell's original
-- behaviour, kept as its own function so the two modes of
-- 'presentWorkspace' read side by side.
evaluateExpression :: Expr -> Display
evaluateExpression expr = case eval expr of
  Left evalError -> ShowingError (describeEvalError evalError)
  Right value -> case value of
    VPicture picture -> ShowingPicture picture
    VSound sound -> ShowingSound sound
    _ -> ShowingValue (formatValue value)

-- | An activity's starting display: its first model in the
-- console and its first picture on the stage, or the refusal
-- its init or its first view meets - which is also the
-- refusal Run would meet, shown before the press rather than
-- after it.
startingDisplay :: Program -> Display
startingDisplay program = case startProgram program of
  Left refusal -> ShowingError (describeEvalError refusal)
  Right (model0, picture) ->
    ShowingActivity picture (formatValue model0)
