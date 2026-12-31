-- | The Stroke web shell's state, as data: the types the
-- shell's modules share.
--
-- The functional concept this module demonstrates is the
-- Elm-architecture model made of algebraic data types. The
-- shell's whole state is one record ('Model') whose fields
-- are themselves small sum types - 'Display', 'ActivityState',
-- 'FileMenuState' - each constructor one situation the shell
-- can be in, so a state the shell cannot mean (a run live in
-- a workspace with no frame, a menu both open and closed)
-- has no value to be. Everything that can happen is likewise
-- data: 'Action' names every event the update function
-- answers. The types stand in their own module because every
-- other shell module speaks them - the view draws them, the
-- wire delivers them, the update steps them - and a type
-- family with that many readers is a vocabulary, not a
-- detail of one file.
module Stroke.Web.Types
  ( Display (..)
  , ActivityState (..)
  , FileMenuState (..)
  , ColorMode (..)
  , Language (..)
  , SettingsMenuState (..)
  , EditMenuState (..)
  , TagNoteState (..)
  , TagNote (..)
  , TagReport (..)
  , Model (..)
  , Action (..)
  )
where

import Data.Text (Text)
import Stroke.Picture (Picture)
import Stroke.Program (Program)
import Stroke.Sound (Sound)
import Stroke.Value (Value, ValueKind)

-- | What the stage is showing, as data: a learner either has
-- no complete program yet, is looking at a value in the
-- console, is looking at a picture on the stage (the console
-- names it, like any value), is looking at a sound (the
-- console names it, and the stage offers its Play control),
-- is looking at a running activity (the stage draws its
-- view, and the console names its model - the one display
-- that pairs a picture with another value's name, because an
-- activity's picture is its model's portrait, not the model
-- itself), or is looking at the reason the program was
-- refused. Six different situations, six constructors -
-- never a flag.
data Display
  = WaitingForProgram
  | ShowingValue Text
  | ShowingPicture Picture
  | ShowingSound Sound
  | ShowingActivity Picture Text
  | ShowingError Text
  deriving (Eq, Show)

-- | The shell's half of an activity (ADR 0026): whether the
-- workspace holds a frame at all, and if it does, whether a
-- run is live, and what the run has reached. The program
-- itself is the core's 'Program'; the running state is the
-- current model - a value, carried from step to step the way
-- the core's runner carries it - and the count of ticks the
-- run has delivered, from which the next tick's event is
-- made. Three situations, three constructors.
data ActivityState
  = -- | The workspace holds no frame: the shell is in its
    -- expression mode, evaluating live.
    NoActivity
  | -- | The workspace holds a frame, and no run is live:
    -- the stage shows the starting state, and Run stands
    -- ready.
    ActivityIdle Program
  | -- | A run is live: its program, its current model, and
    -- the ticks it has delivered so far.
    ActivityRunning Program Value Int
  deriving (Eq, Show)

-- | Whether the toolbar's File menu stands open. A menu is
-- open or it is not - two situations, two constructors, in the
-- house style.
data FileMenuState
  = FileMenuClosed
  | FileMenuOpen
  deriving (Eq, Show)

-- | The Color Mode (ADR 0030): the palette the whole page -
-- blocks and chrome together - stands in. Two situations,
-- two constructors. The mode is the shell's own setting,
-- like the tempo: it never enters the workspace or the
-- project file, so the same project opens identically on
-- any machine.
data ColorMode
  = DefaultColorMode
  | HighContrastColorMode
  deriving (Eq, Show)

-- | A language the chrome can speak (ADR 0032). English is
-- the source language - the words the product was written
-- in, and the language a stored code this shell does not
-- know falls back to. The other constructors are the
-- translations the maintainer settled: Japanese first, then
-- Korean and the two written Chinese standards - Mandarin
-- in simplified characters, and Taiwan Mandarin in
-- traditional. The words themselves, and the codes the glue
-- stores, live in "Stroke.Web.Language"; this type is the
-- shell's shared name for the choice, the way 'ColorMode'
-- is. Five situations, five constructors.
data Language
  = EnglishLanguage
  | JapaneseLanguage
  | KoreanLanguage
  | SimplifiedChineseLanguage
  | TraditionalChineseLanguage
  deriving (Eq, Show)

-- | Whether the toolbar's Settings menu stands open, and
-- how far: closed, open, or open with one item's own
-- submenu standing beside it - the Color Mode's two palettes
-- (ADR 0030) or the Language's five languages (ADR 0032),
-- Scratch's arrangement for both. Four situations, four
-- constructors.
data SettingsMenuState
  = SettingsMenuClosed
  | SettingsMenuOpen
  | SettingsMenuColorModeOpen
  | SettingsMenuLanguageOpen
  deriving (Eq, Show)

-- | Whether the toolbar's Edit menu stands open. A menu is
-- open or it is not - two situations, two constructors.
data EditMenuState
  = EditMenuClosed
  | EditMenuOpen
  deriving (Eq, Show)

-- | The state of one tag, as its note shows it (ADR 0027):
-- the claim holds, the claim does not hold, or the claim
-- cannot be checked yet. Three situations, three
-- constructors; the note's chip carries the state as a glyph
-- and a colour, and the claim itself carries a miss in
-- words - the claim struck, the real answer named - so
-- the state never rides on colour alone.
data TagNoteState
  = TagNoteHolds
  | TagNoteMisses
  | TagNoteBlind
  | TagNoteUnreadable
  deriving (Eq, Show)

-- | One tag, worded for its note, in the parts the
-- notation is drawn from (ADR 0027, second form): the lead
-- word, if the claim has one ("for" for an example, "after"
-- for an activity's script; a value tag leads with nothing),
-- the bindings the lead introduces (the givens as name =
-- value pairs, or the script's events), the claimed answer,
-- the real answer when the claim missed (drawn in the
-- claim itself, after the struck claim; a claim that holds
-- or cannot be checked has none), the words under the
-- claim (a cannot-check reason, empty otherwise - a tag
-- that could not be read carries its saying so here), and
-- the state the note's chip shows. Two further
-- facts ride along for the note's editor, not its face: the
-- kind of the target's actual answer, when the check met
-- one, which is what the editor's answer blank adapts to;
-- and the target function's parameter names, in order, which
-- are what the editor completes given names from. The
-- wording is the shell's ('Stroke.Web.Format'); the note is
-- the glue's drawing of these facts.
data TagNote = TagNote
  { noteLead :: Maybe Text
  , noteBindings :: Text
  , noteAnswer :: Text
  , noteActual :: Maybe Text
  , noteBelow :: Text
  , noteState :: TagNoteState
  , noteAnswerKind :: Maybe ValueKind
  , noteParams :: [Text]
  }
  deriving (Eq, Show)

-- | The tag notes of one block, addressed by the block's id:
-- the editor's name for the block, which is how a state finds
-- the note it belongs to. A report is computed fresh from
-- every workspace report and handed to the glue whole; the
-- shell keeps no tag state of its own, because the tags live
-- in the workspace and their states are a function of it.
data TagReport = TagReport
  { reportBlockId :: Text
  , reportNotes :: [TagNote]
  }
  deriving (Eq, Show)

-- | The shell's model: what the console shows, whether the
-- File menu stands open, the workspace itself, as the JSON
-- text the editor last reported, the activity the
-- workspace holds, if it holds one, and the tempo sound
-- playback runs at, in beats per minute. The program lives in the
-- workspace (a view, ADR 0004), but the shell keeps the latest
-- report because the File menu's work is done on it: a download
-- wraps it as a project file, and New asks whether it holds
-- anything before clearing it. The tempo is the shell's own
-- state, not the program's (ADR 0020, as amended): a sound
-- value says how many beats it lasts, never how fast they go,
-- so the tempo stands apart from the workspace - editing the
-- program does not touch it, and only the tempo control does.
data Model = Model
  { display :: Display
  , fileMenu :: FileMenuState
  , settingsMenu :: SettingsMenuState
  , editMenu :: EditMenuState
  , turboMode :: Bool
  , colorMode :: ColorMode
  , language :: Language
  , currentWorkspace :: Text
  , activity :: ActivityState
  , tempo :: Int
  }
  deriving (Eq, Show)

-- | Everything that can happen in the shell, as data. The
-- editor reports a changed workspace; the learner can press
-- the stage's Play control to hear the sound on offer, and
-- step the tempo beside it slower or faster; and the
-- File menu (ADR 0021) can be opened, closed, and chosen from -
-- a new project, a project file read from the learner's
-- computer (whose contents arrive as their own action, through
-- the glue's file picker), a finished or failed loading of that
-- file into the editor, and a download of the current project.
-- An activity (ADR 0026) adds its own happenings: the three
-- controls pressed, the clock's tick arriving, and the stage
-- clicked - the shell's own events, named apart from the
-- program's, which the core's 'Stroke.Event.Event' names.
data Action
  = WorkspaceChanged Text
  | PlaySound Sound
  | -- | Slow the stage's tempo by one step (ADR 0020, as
    -- amended): the tempo control beside Play, pressed down.
    SlowerTempo
  | -- | Speed the stage's tempo by one step.
    FasterTempo
  | ToggleFileMenu
  | CloseFileMenu
  | -- | Open or close the toolbar's Settings menu (ADR 0030),
    -- and with it the Color Mode's seat.
    ToggleSettingsMenu
  | -- | Close the Settings menu, from its scrim or a choice.
    CloseSettingsMenu
  | -- | Stand the Color Mode item's submenu beside it.
    OpenColorModeMenu
  | -- | Pick a Color Mode: the shell records it and hands it
    -- to the glue, which stores and applies it (ADR 0030).
    PickColorMode ColorMode
  | -- | Stand the Language item's submenu beside it (ADR 0032).
    OpenLanguageMenu
  | -- | Pick a language: the shell records it and hands it
    -- to the glue, which stores it and rewords the whole
    -- editor - blocks, toolbox, tag sheets - in it (ADR 0032).
    PickLanguage Language
  | -- | Open or close the toolbar's Edit menu (ADR 0031),
    -- Turbo Mode's seat.
    ToggleEditMenu
  | -- | Close the Edit menu, from its scrim.
    CloseEditMenu
  | -- | Flip Turbo Mode: the shell records the new standing
    -- and hands it to the wire, which publishes it for the
    -- activity timer's callback (ADR 0031). The mode is the
    -- session's only - nothing is stored.
    ToggleTurboMode
  | NewProject
  | LoadProjectFromComputer
  | ProjectFileRead Text
  | ProjectLoadFinished Bool
  | DownloadProject
  | -- | Start the workspace's activity (ADR 0026).
    RunActivity
  | -- | Halt a run where it stands.
    StopActivity
  | -- | Stop, and start again from init.
    ResetActivity
  | -- | One tick of the activity clock: the shell's timer
    -- reports at the fixed step whether or not a run is
    -- live, and a report with no run behind it is ignored.
    ActivityTick
  | -- | A click on the stage, in the stage's own
    -- coordinates, measured exactly by the shell (see
    -- 'measuredCoordinate').
    StageClicked Rational Rational
  deriving (Eq, Show)
