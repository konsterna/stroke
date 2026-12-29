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
import Stroke.Blockly (WorkspaceProgram (..), parseProgramJson)
import Stroke.Eval (eval)
import Stroke.Program (Program, startProgram)
import Stroke.Tag
  ( BlockTags (..)
  , checkBlockTag
  , workspaceTags
  )
import Stroke.Value (Value (..))
import Stroke.Web.Format
  ( describeBlocklyError
  , describeEvalError
  , describeTagOutcome
  , formatValue
  , tagClaim
  )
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
presentTags :: Text -> [TagReport]
presentTags workspaceJson =
  case eitherDecodeStrict (encodeUtf8 workspaceJson) of
    Left _ -> []
    Right value -> map tagReport (workspaceTags value)
  where
    tagReport blockTags =
      TagReport
        (taggedBlockId blockTags)
        (map (tagNote blockTags) (taggedTags blockTags))
    tagNote blockTags slot = case slot of
      Left _ -> TagNote "this tag could not be read" "" TagNoteBlind
      Right tag ->
        let (state, verdict) =
              describeTagOutcome
                tag
                (checkBlockTag (taggedProgram blockTags) slot)
         in TagNote (tagClaim tag) verdict state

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
