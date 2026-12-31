{-# LANGUAGE OverloadedStrings #-}

-- | The Stroke web shell: a Miso front end (ADR 0003) hosting the
-- Blockly editor (ADR 0004) around the pure core.
--
-- The functional concept this module demonstrates is the
-- imperative shell around a functional core. Everything this
-- module does is boundary work - rendering the page, receiving
-- the workspace JSON that the JavaScript glue hands over, showing
-- results - and everything it decides is delegated to the core:
-- 'Stroke.Blockly.parseProgramJson' turns the JSON into an
-- expression or an activity, 'Stroke.Eval.eval' turns the
-- expression into a value, 'Stroke.Program' steps the activity
-- one event at a time, and this module merely formats the
-- outcomes - and carries the run's model between steps, the
-- one piece of state an activity needs, held as a value and
-- never mutated. The shell holds no language logic of its own.
--
-- The architecture is the one Stroke teaches (docs/SPEC.md,
-- curriculum stage 4), because Miso is built on it: a starting
-- model, an update function, a view function. The page layout is
-- the Scratch homage of ADR 0006: a toolbar across the top
-- (ADR 0016) carrying the logo, the File menu (ADR 0021), and
-- the build stamp; below it,
-- the editor's toolbox - category strip and flyout as one unit,
-- the way Scratch has it - on the left, workspace in the
-- center, stage at the top right (4:3) with the character strip
-- below it. On a narrow screen the same pieces rearrange
-- (docs/spec/homage.md): the stage becomes a strip across
-- the top and the palette a sheet over the workspace. The rearrangement is
-- the stylesheet's and the glue's, not this view's - the view
-- draws the same elements either way.
module Main (main) where

import Data.Text (Text)
import Data.Text.Encoding (encodeUtf8)
import Miso
  ( App
  , Effect
  , component
  , defaultEvents
  , io
  , io_
  , startApp
  , subs
  )
import Miso.Lens (this, use, (.=))
import Stroke.Program (Program, startProgram, stepProgram)
import Stroke.Value (Value)
import Stroke.Project (parseProjectFile)
import Stroke.Event (Event (..), tickAtStep)
import Stroke.Web.Format (describeEvalError, describeProjectError, formatValue)
import Stroke.Web.Language (wordsFor)
import Stroke.Web.Playback
  ( defaultTempo
  , fastestTempo
  , playSound
  , slowestTempo
  , tempoStep
  )
import Stroke.Web.Present (presentTags, presentWorkspace, startingDisplay)
import Stroke.Web.Types
  ( Action (..)
  , ActivityState (..)
  , ColorMode (..)
  , Display (..)
  , EditMenuState (..)
  , FileMenuState (..)
  , Language (..)
  , Model (..)
  , SettingsMenuState (..)
  )
import Stroke.Web.View (viewModel)
import Stroke.Web.Wire
  ( activityTickSubscription
  , applyColorMode
  , applyTurboMode
  , downloadProject
  , emptyWorkspaceJson
  , loadProjectIntoEditor
  , pickProjectFile
  , projectFileSubscription
  , projectLoadFailedMessage
  , readBuildStamp
  , readColorMode
  , readLanguage
  , applyLanguage
  , sendTagReports
  , showAlert
  , stageClickSubscription
  , startNewProject
  , workspaceSubscription
  )

-- | The entry point. Starting the app is the one effectful act;
-- everything below it is a function of the model. The build
-- stamp is read first, from the page's build-info (ADR 0016),
-- so the toolbar can carry it from the first render.
main :: IO ()
main = do
  stamp <- readBuildStamp
  mode <- readColorMode
  language <- readLanguage
  startApp defaultEvents (app stamp mode language)

-- | The shell as a Miso component: initial model, update, view,
-- and the subscription that connects the editor. The build
-- stamp is the view's, not the model's: it never changes while
-- the page lives, so it is not state - it is a fact about the
-- page, handed to the view once.
app :: Text -> ColorMode -> Language -> App Model Action
app stamp mode language =
  (component (initialModel mode language) updateModel (viewModel stamp))
    { subs =
        [ workspaceSubscription
        , projectFileSubscription
        , activityTickSubscription
        , stageClickSubscription
        ]
    }

-- | The starting model: no program has been reported yet, the
-- menu is closed, the workspace on record is the empty one
-- the editor starts with, and the tempo is the starting one.
initialModel :: ColorMode -> Language -> Model
initialModel mode language =
  Model
    { display = WaitingForProgram
    , fileMenu = FileMenuClosed
    , settingsMenu = SettingsMenuClosed
    , editMenu = EditMenuClosed
    , turboMode = False
    , colorMode = mode
    , language = language
    , currentWorkspace = emptyWorkspaceJson
    , activity = NoActivity
    , tempo = defaultTempo
    }


-- | The update function. A workspace report is run through the
-- core - parse, then evaluate - and the outcome, value or refusal,
-- becomes what the console shows; the same report settles the
-- activity state, and never leaves a run live (ADR 0026: editing
-- stops a run). The same report's tags are checked and worded
-- by the core and handed to the glue for their notes
-- (ADR 0027): a tag's state is a function of the workspace, so
-- it is recomputed with every report and kept nowhere. The activity actions are the run's controls and
-- its events: Run starts the program the workspace holds, Stop
-- halts it where it stands, Reset starts it over, and a tick or
-- a stage click is delivered to a live run through the core's
-- stepper - each one a model change and nothing else. A press
-- of Play hands the
-- sound's performance to the glue's audio layer: the model does
-- not change, because playing a value is the shell rendering it,
-- not a state the program has (ADR 0020). The File menu's
-- actions are the shell's own housekeeping: opening and closing
-- are model changes, and the three items hand their work to the
-- glue - the file picker, the download, the editor's loading -
-- through the FFI calls below, because files and dialogs are
-- the browser's, not the core's.
updateModel :: Action -> Effect context props Model Action
updateModel action = case action of
  WorkspaceChanged workspaceJson -> do
    model <- use this
    -- A report that names the workspace already on record is
    -- not an edit: the glue reports on every change it hears,
    -- and a build's own events can still be settling when a
    -- run starts, so a late report may repeat the standing
    -- serialization word for word. A repeat must not stop a
    -- run or reset what the stage shows (ADR 0026, as
    -- amended) - only a workspace that differs is an edit.
    -- The one exception is the first report: the starting
    -- model records the empty workspace before anything has
    -- been presented, so a report naming it must still land.
    if workspaceJson == currentWorkspace model
      && display model /= WaitingForProgram
      then pure ()
      else do
        let (shown, activityState) = presentWorkspace workspaceJson
        this
          .= model
            { display = shown
            , currentWorkspace = workspaceJson
            , activity = activityState
            }
        io_ (sendTagReports (presentTags (wordsFor (language model)) workspaceJson))
  PlaySound sound -> do
    model <- use this
    io_ (playSound (tempo model) sound)
  SlowerTempo -> do
    model <- use this
    this .= model {tempo = max slowestTempo (tempo model - tempoStep)}
  FasterTempo -> do
    model <- use this
    this .= model {tempo = min fastestTempo (tempo model + tempoStep)}
  ToggleFileMenu -> do
    model <- use this
    this
      .= model
        { fileMenu = case fileMenu model of
            FileMenuClosed -> FileMenuOpen
            FileMenuOpen -> FileMenuClosed
        , settingsMenu = SettingsMenuClosed
        , editMenu = EditMenuClosed
        }
  CloseFileMenu -> do
    model <- use this
    this .= model {fileMenu = FileMenuClosed}
  ToggleSettingsMenu -> do
    model <- use this
    this
      .= model
        { settingsMenu = case settingsMenu model of
            SettingsMenuClosed -> SettingsMenuOpen
            _ -> SettingsMenuClosed
        , fileMenu = FileMenuClosed
        , editMenu = EditMenuClosed
        }
  CloseSettingsMenu -> do
    model <- use this
    this .= model {settingsMenu = SettingsMenuClosed}
  ToggleEditMenu -> do
    model <- use this
    this
      .= model
        { editMenu = case editMenu model of
            EditMenuClosed -> EditMenuOpen
            EditMenuOpen -> EditMenuClosed
        , fileMenu = FileMenuClosed
        , settingsMenu = SettingsMenuClosed
        }
  CloseEditMenu -> do
    model <- use this
    this .= model {editMenu = EditMenuClosed}
  ToggleTurboMode -> do
    model <- use this
    let standing = not (turboMode model)
    this .= model {turboMode = standing, editMenu = EditMenuClosed}
    io_ (applyTurboMode standing)
  OpenColorModeMenu -> do
    model <- use this
    this .= model {settingsMenu = SettingsMenuColorModeOpen}
  PickColorMode picked -> do
    model <- use this
    this .= model {colorMode = picked, settingsMenu = SettingsMenuClosed}
    io_ (applyColorMode picked)
  OpenLanguageMenu -> do
    model <- use this
    this .= model {settingsMenu = SettingsMenuLanguageOpen}
  PickLanguage picked -> do
    model <- use this
    this .= model {language = picked, settingsMenu = SettingsMenuClosed}
    io_ (applyLanguage picked)
    -- The tag sheets are worded by the shell, so a language
    -- change rewords them - but the reload the glue answers
    -- with reports the standing serialization unchanged,
    -- which WorkspaceChanged passes over (ADR 0026, as
    -- amended), so the reports are re-sent from here, in
    -- the new language, for the standing workspace.
    io_ (sendTagReports (presentTags (wordsFor picked) (currentWorkspace model)))
  NewProject -> do
    model <- use this
    this .= model {fileMenu = FileMenuClosed}
    io_ (startNewProject (currentWorkspace model))
  LoadProjectFromComputer -> do
    model <- use this
    this .= model {fileMenu = FileMenuClosed}
    io_ pickProjectFile
  ProjectFileRead fileText ->
    case parseProjectFile (encodeUtf8 fileText) of
      Left refusal -> io_ (showAlert (describeProjectError refusal))
      Right project -> io (loadProjectIntoEditor project)
  ProjectLoadFinished loaded
    | loaded -> pure ()
    | otherwise -> io_ (showAlert projectLoadFailedMessage)
  DownloadProject -> do
    model <- use this
    this .= model {fileMenu = FileMenuClosed}
    io_ (downloadProject (currentWorkspace model))
  RunActivity -> do
    model <- use this
    case activity model of
      ActivityIdle program -> case startProgram program of
        Left refusal ->
          this .= model {display = ShowingError (describeEvalError refusal)}
        Right (model0, picture) ->
          this
            .= model
              { display = ShowingActivity picture (formatValue model0)
              , activity = ActivityRunning program model0 0
              }
      _ -> pure ()
  StopActivity -> do
    model <- use this
    case activity model of
      ActivityRunning program _ _ ->
        this .= model {activity = ActivityIdle program}
      _ -> pure ()
  ResetActivity -> do
    model <- use this
    case activity model of
      NoActivity -> pure ()
      ActivityIdle program -> resetActivity program model
      ActivityRunning program _ _ -> resetActivity program model
  ActivityTick -> do
    model <- use this
    case activity model of
      ActivityRunning program current steps ->
        deliverEvent (tickAtStep (steps + 1)) (steps + 1) program current model
      _ -> pure ()
  StageClicked x y -> do
    model <- use this
    case activity model of
      ActivityRunning program current steps ->
        deliverEvent (Click x y) steps program current model
      _ -> pure ()

-- | Reset an activity: stop the run, wherever it stands, and
-- start again from init - the starting state computed afresh
-- and shown, the run not resumed. The activity is idle
-- afterwards, as it is before its first Run.
resetActivity :: Program -> Model -> Effect context props Model Action
resetActivity program model =
  this
    .= model
      { display = startingDisplay program
      , activity = ActivityIdle program
      }

-- | Deliver one event to a live run: the core steps the
-- program, and the step's answer becomes the display - the
-- new model in the console, its picture on the stage. A
-- refusal ends the run where it stands and is shown in the
-- console: the program has no answer to this event, and
-- pretending otherwise would run a model the program never
-- made. The step count the run carries forward is the
-- caller's: a tick advances it, a click does not.
deliverEvent ::
  Event -> Int -> Program -> Value -> Model -> Effect context props Model Action
deliverEvent event steps program current model =
  case stepProgram program event current of
    Left refusal ->
      this
        .= model
          { display = ShowingError (describeEvalError refusal)
          , activity = ActivityIdle program
          }
    Right (next, picture) ->
      this
        .= model
          { display = ShowingActivity picture (formatValue next)
          , activity = ActivityRunning program next steps
          }
