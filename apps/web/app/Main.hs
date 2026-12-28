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

import Control.Monad (void, when)
import Data.Aeson (eitherDecodeStrict, encode)
import qualified Data.Aeson as Aeson
import qualified Data.ByteString.Lazy as LazyByteString
import Data.Maybe (fromMaybe)
import Data.Ratio ((%), denominator, numerator)
import Data.Text (Text)
import qualified Data.Text as Text
import Data.Text.Encoding (decodeUtf8, encodeUtf8)
import Miso
  ( App
  , Effect
  , Sub
  , View
  , component
  , defaultEvents
  , io
  , io_
  , ms
  , startApp
  , subs
  , text
  )
import Miso.DSL (JSVal, fromJSVal, toJSVal)
import Miso.FFI (syncCallback, syncCallback1)
import Miso.Property (textProp)
import qualified Miso.Html as H
import Miso.Html.Event (onClick)
import Miso.Html.Property (alt_, class_, id_, src_)
import Miso.Lens (this, use, (.=))
import qualified Miso.Svg as S
import qualified Miso.Svg.Property as SP
import Stroke.Blockly
  ( BlocklyError (..)
  , WorkspaceProgram (..)
  , parseProgramJson
  , parseWorkspaceJson
  )
import Stroke.Project
  ( ProjectError (..)
  , ProjectFile (..)
  , parseProjectFile
  , renderProjectFile
  )
import Stroke.Web.Classes
  ( activityControlClass
  , activityControlsClass
  , blocklyWorkspaceId
  , buildStampClass
  , charactersClass
  , consoleClass
  , consoleId
  , fileMenuButtonClass
  , fileMenuClass
  , fileMenuItemClass
  , fileMenuListClass
  , logoClass
  , memoClass
  , menuScrimClass
  , panesClass
  , pictureClass
  , playSoundClass
  , rightColumnClass
  , soundControlsClass
  , stageClass
  , strokeAppId
  , tempoButtonClass
  , tempoClass
  , toolbarClass
  , wordmarkClass
  )
import Stroke.Ast (Expr)
import Stroke.Eval (EvalError (..), eval)
import Stroke.Event (Event (..), tickAtStep)
import Stroke.Name (Name (..))
import Stroke.Program (Program, startProgram, stepProgram)
import Stroke.Picture
  ( Color (..)
  , Picture (..)
  , colorHex
  , defaultColor
  , lineStrokeWidth
  , textFontSize
  )
import Stroke.Sound
  ( NoteEvent (..)
  , Performance (..)
  , Sound
  , Waveform
  , flattenSound
  , soundLength
  )
import qualified Stroke.Sound as Sound
import Stroke.Value (Value (..))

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

-- | The entry point. Starting the app is the one effectful act;
-- everything below it is a function of the model. The build
-- stamp is read first, from the page's build-info (ADR 0016),
-- so the toolbar can carry it from the first render.
main :: IO ()
main = do
  stamp <- readBuildStamp
  startApp defaultEvents (app stamp)

-- | The shell as a Miso component: initial model, update, view,
-- and the subscription that connects the editor. The build
-- stamp is the view's, not the model's: it never changes while
-- the page lives, so it is not state - it is a fact about the
-- page, handed to the view once.
app :: Text -> App Model Action
app stamp =
  (component initialModel updateModel (viewModel stamp))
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
initialModel :: Model
initialModel =
  Model
    { display = WaitingForProgram
    , fileMenu = FileMenuClosed
    , currentWorkspace = emptyWorkspaceJson
    , activity = NoActivity
    , tempo = defaultTempo
    }

-- | The workspace serialization of no blocks at all, in the
-- shape Blockly's serializer writes: the starting state the
-- model assumes, and the state New loads into the editor.
emptyWorkspaceJson :: Text
emptyWorkspaceJson = "{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}}"

-- | The update function. A workspace report is run through the
-- core - parse, then evaluate - and the outcome, value or refusal,
-- becomes what the console shows; the same report settles the
-- activity state, and never leaves a run live (ADR 0026: editing
-- stops a run). The activity actions are the run's controls and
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
    let (shown, activityState) = presentWorkspace workspaceJson
    this
      .= model
        { display = shown
        , currentWorkspace = workspaceJson
        , activity = activityState
        }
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
        }
  CloseFileMenu -> do
    model <- use this
    this .= model {fileMenu = FileMenuClosed}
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

-- | Start a new project: load the empty workspace into the
-- editor, which reports it back like any other change. A
-- workspace holding blocks is cleared only after the learner
-- says so - the browser's own confirm, asked in words that
-- name the one durable copy a project has: a downloaded file
-- (ADR 0021). An empty workspace restarts silently; there is
-- nothing to lose.
startNewProject :: Text -> IO ()
startNewProject workspaceJson
  | workspaceIsEmpty workspaceJson =
      void (loadWorkspaceIntoEditor emptyWorkspaceJson)
  | otherwise = do
      confirmed <- askConfirm newProjectQuestion
      when confirmed (void (loadWorkspaceIntoEditor emptyWorkspaceJson))

-- | The question New asks before clearing a non-empty
-- workspace.
newProjectQuestion :: Text
newProjectQuestion =
  "Start a new project? This clears the blocks you have now - "
    <> "save to your computer first if you want to keep them."

-- | Whether a workspace report holds no blocks, asked of the
-- core: the parser's 'EmptyWorkspace' refusal is the one that
-- means an empty canvas. Any other outcome - a program, or a
-- refusal naming why not - is a workspace holding something.
workspaceIsEmpty :: Text -> Bool
workspaceIsEmpty workspaceJson =
  case parseWorkspaceJson (encodeUtf8 workspaceJson) of
    Left EmptyWorkspace -> True
    _ -> False

-- | Load a parsed project into the editor, and report the
-- outcome as the action the update is waiting for. The glue
-- loads the workspace and reports it back through the usual
-- channel, so a successful load needs no further state here; a
-- failed one is answered by 'ProjectLoadFinished' with the
-- refusal the alert shows.
loadProjectIntoEditor :: ProjectFile -> IO Action
loadProjectIntoEditor project = do
  loaded <-
    loadWorkspaceIntoEditor
      (decodeUtf8 (LazyByteString.toStrict (encode (projectWorkspace project))))
  pure (ProjectLoadFinished loaded)

-- | The refusal for a project the editor itself could not
-- load, after the file parsed: the workspace the file carried
-- was not one this editor can build. The glue restores the
-- workspace it replaced, so the learner's program is still
-- there behind the alert.
projectLoadFailedMessage :: Text
projectLoadFailedMessage =
  "That project's blocks could not be loaded into the workspace."

-- | Download the current workspace as a project file: the core
-- renders the file ('Stroke.Project.renderProjectFile'), and
-- the glue saves it under the format's one file name. The
-- workspace arrives as JSON text and is decoded to a value for
-- the renderer; the decode cannot fail for text the editor
-- itself serialized or a parsed project supplied, and the
-- empty object stands in only to keep the boundary total.
downloadProject :: Text -> IO ()
downloadProject workspaceJson = do
  fileText <-
    toJSVal
      ( decodeUtf8
          (renderProjectFile (ProjectFile (workspaceValue workspaceJson)))
      )
  downloadProjectFile fileText

-- | A workspace report as a JSON value: see 'downloadProject'
-- for why the fallback cannot be reached.
workspaceValue :: Text -> Aeson.Value
workspaceValue workspaceJson =
  case eitherDecodeStrict (encodeUtf8 workspaceJson) of
    Right value -> value
    Left _ -> Aeson.Object mempty

-- | The whole end-to-end path of the shell, as a pure function:
-- workspace JSON in, console display and activity state out.
-- Keeping it pure (and separate from 'updateModel') is what
-- lets the boundary stay thin: the FFI delivers text, this
-- function decides. The workspace chooses the shell's mode
-- (ADR 0026): a frame makes an activity, whose starting state
-- is computed at once - a fact about the program a learner can
-- read before anything moves - and anything else is the live
-- expression evaluation the shell has always done, unchanged.
-- A workspace change is also where a run ends: a report
-- always lands here, and the state it computes is never a
-- running one, because the program being edited is not the
-- program that started (ADR 0026).
presentWorkspace :: Text -> (Display, ActivityState)
presentWorkspace workspaceJson =
  case parseProgramJson (encodeUtf8 workspaceJson) of
    Left parseError ->
      (ShowingError (describeBlocklyError parseError), NoActivity)
    Right (ExpressionProgram expr) -> (evaluateExpression expr, NoActivity)
    Right (ActivityProgram program) ->
      (startingDisplay program, ActivityIdle program)

-- | An expression, evaluated live: the shell's original
-- behaviour, kept as its own function so the two modes of
-- 'presentWorkspace' read side by side.
evaluateExpression :: Stroke.Ast.Expr -> Display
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

-- | The view function: the model, drawn as the toolbar over the
-- three-pane homage layout. The workspace pane is an empty
-- element with a fixed id; the JavaScript glue (ADR 0004)
-- injects Blockly into it, toolbox included, because the
-- workspace - palette and all - is Blockly's surface, while
-- everything around it is this function's. There is
-- deliberately no second, shell-drawn palette: one drawer,
-- and it is the working one.
viewModel :: Text -> Model -> View context props Model Action
viewModel stamp model =
  H.div_
    [id_ (ms strokeAppId)]
    [ H.header_
        [class_ (ms toolbarClass)]
        [ H.img_
            [ class_ (ms logoClass)
            , src_ "logo.svg"
            , alt_ "Stroke"
            ]
        , H.span_ [class_ (ms wordmarkClass)] [text "Stroke"]
        , H.nav_
            [class_ (ms fileMenuClass)]
            ( fileMenuButtonView
                : fileMenuDropdownViews (fileMenu model)
            )
        , H.span_ [class_ (ms buildStampClass)] [text (ms stamp)]
        ]
    , H.div_
        [class_ (ms panesClass)]
        [ H.main_
            []
            [H.div_ [id_ (ms blocklyWorkspaceId)] []]
        , H.section_
            [class_ (ms rightColumnClass)]
            [ H.div_
                [class_ (ms stageClass)]
                ( stagePictureViews (display model)
                    ++ [memoSvg]
                    ++ stageSoundViews (display model) (tempo model)
                    ++ stageActivityViews (activity model)
                    ++ [ H.div_
                           [id_ (ms consoleId), class_ (ms consoleClass)]
                           [text (ms (displayText (display model)))]
                       ]
                )
            , H.div_
                [class_ (ms charactersClass)]
                [text "Memo"]
            ]
        ]
    ]

-- | The File menu's button (ADR 0021): an original document
-- glyph, the word File, and a small caret - the menu-button
-- form modelled on Scratch's screen menu, drawn in our own
-- assets on our own ground. Pressing it opens the menu, and
-- pressing it again closes it.
fileMenuButtonView :: View context props Model Action
fileMenuButtonView =
  H.button_
    [ class_ (ms fileMenuButtonClass)
    , onClick ToggleFileMenu
    ]
    [ fileGlyphSvg
    , text "File"
    , caretSvg
    ]

-- | What stands under the File button when the menu is open:
-- a scrim over the whole page, whose press is the press that
-- closes the menu, and the list itself - exactly the three
-- things a learner can do with a project, in the modelled
-- menu's order. Choosing one closes the menu (each item's own
-- update does that), as does pressing the button again.
fileMenuDropdownViews ::
  FileMenuState -> [View context props Model Action]
fileMenuDropdownViews state = case state of
  FileMenuClosed -> []
  FileMenuOpen ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseFileMenu
        ]
        []
    , H.div_
        [class_ (ms fileMenuListClass)]
        [ fileMenuItemView NewProject "New"
        , fileMenuItemView
            LoadProjectFromComputer
            "Load from your computer"
        , fileMenuItemView DownloadProject "Save to your computer"
        ]
    ]

-- | One item of the File menu's list.
fileMenuItemView ::
  Action -> Text -> View context props Model Action
fileMenuItemView action label =
  H.button_
    [ class_ (ms fileMenuItemClass)
    , onClick action
    ]
    [text (ms label)]

-- | The File button's glyph: a page with a folded corner,
-- drawn as two strokes - an original in the menu-button
-- idiom, not Scratch's artwork (ADR 0006). The strokes take
-- the button's own colour, so the glyph sits in the bar's
-- palette rather than bringing one of its own.
fileGlyphSvg :: View context props Model Action
fileGlyphSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "none"
    , textProp "stroke" "currentColor"
    , textProp "stroke-width" "2"
    , textProp "stroke-linecap" "round"
    , textProp "stroke-linejoin" "round"
    ]
    [ S.path_ [SP.d_ "M6 3h8l4 4v14H6z"]
    , S.path_ [SP.d_ "M14 3v4h4"]
    ]

-- | The File button's caret: a small filled triangle, drawn
-- small inside its own box so it reads as a caret beside the
-- word, not a second glyph competing with the document.
caretSvg :: View context props Model Action
caretSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "currentColor"
    ]
    [S.path_ [SP.d_ "M8 9.5h8l-4 5.5z"]]

-- | The console's text for each display state. A picture is
-- named in the console like any other value - the console
-- writes values as text, and a picture's text is its kind -
-- while the stage itself carries the drawing. A sound is
-- named the same way, by its length; the hearing of it is
-- the Play control's business, not the console's.
displayText :: Display -> Text
displayText shown = case shown of
  WaitingForProgram -> "Build something in the workspace."
  ShowingValue value -> "= " <> value
  ShowingPicture _ -> "= <picture>"
  ShowingSound sound -> "= " <> formatValue (VSound sound)
  ShowingActivity _ modelText -> "= " <> modelText
  ShowingError message -> message

-- | The stage's drawing, when the program's value is a
-- picture: one SVG above Memo, who stays on stage as the host
-- whatever the program draws. Any other display has no drawing.
stagePictureViews :: Display -> [View context props Model Action]
stagePictureViews shown = case shown of
  ShowingPicture picture -> [pictureSvg picture]
  ShowingActivity picture _ -> [pictureSvg picture]
  _ -> []

-- | The stage's sound controls, when the program's value is
-- a sound: the Play control that hears the value on offer,
-- and beside it the tempo control. The button carries the
-- sound itself, so pressing it always plays the sound the
-- console is naming - a new evaluation replaces the
-- display, and with it the sound the button offers. The
-- tempo beside it is the shell's own (ADR 0020, as
-- amended): it sets how fast a performance sounds, never
-- what the sound is, so it stands with the rendering
-- controls and not in the program. Any other display has
-- no controls: there is nothing to hear.
stageSoundViews :: Display -> Int -> [View context props Model Action]
stageSoundViews shown tempoBpm = case shown of
  ShowingSound sound ->
    [ H.div_
        [class_ (ms soundControlsClass)]
        [ H.button_
            [ class_ (ms playSoundClass)
            , onClick (PlaySound sound)
            ]
            [text "▶ Play"]
        , tempoControlView tempoBpm
        ]
    ]
  _ -> []

-- | The tempo control: a step down, the tempo itself stated
-- in the words a learner reads - a number of beats per
-- minute - and a step up. The steps are the shell's own
-- bounds made visible: at the slowest tempo the down step
-- still stands (pressing it there changes nothing, the way
-- the update bounds it), because a control that vanishes at
-- its end would move the row it stands in.
tempoControlView :: Int -> View context props Model Action
tempoControlView tempoBpm =
  H.span_
    [class_ (ms tempoClass)]
    [ H.button_
        [ class_ (ms tempoButtonClass)
        , onClick SlowerTempo
        ]
        [text "−"]
    , H.span_ [] [text (ms (tempoLabel tempoBpm))]
    , H.button_
        [ class_ (ms tempoButtonClass)
        , onClick FasterTempo
        ]
        [text "+"]
    ]

-- | A tempo stated for a learner: the number, and what it
-- counts - "120 beats per minute". The control's own words,
-- so the number on the stage is never a bare figure whose
-- unit lives in a document.
tempoLabel :: Int -> Text
tempoLabel tempoBpm =
  Text.pack (show tempoBpm) <> " beats per minute"

-- | The tempo a page starts at, in beats per minute: the
-- tempo phase 1 fixed for every playing (ADR 0020), kept
-- as the starting point now that the tempo is the shell's
-- to step.
defaultTempo :: Int
defaultTempo = 120

-- | The slowest tempo the control steps to, in beats per
-- minute: slow enough to hear a melody's notes one by one.
slowestTempo :: Int
slowestTempo = 40

-- | The fastest tempo the control steps to: brisk, and no
-- faster - a learner's tune at twice this is a blur, not a
-- tempo.
fastestTempo :: Int
fastestTempo = 200

-- | One press of the tempo control, in beats per minute:
-- five at a time, so the change is one a learner hears at
-- once, and the whole range is a handful of presses.
tempoStep :: Int
tempoStep = 5

-- | The stage's activity controls (ADR 0026): the row of
-- buttons an activity workspace carries and an expression
-- workspace does not. The row offers what the state allows -
-- Run and Reset while idle, Stop and Reset while running -
-- so a press always means what it says, and a control that
-- could do nothing is not drawn. The buttons stand on the
-- stage pane, where the Play control stands (ADR 0020).
stageActivityViews ::
  ActivityState -> [View context props Model Action]
stageActivityViews state = case state of
  NoActivity -> []
  ActivityIdle _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView RunActivity "▶ Run"
        , activityControlView ResetActivity "↺ Reset"
        ]
    ]
  ActivityRunning _ _ _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView StopActivity "■ Stop"
        , activityControlView ResetActivity "↺ Reset"
        ]
    ]

-- | One activity control: a button of the row, carrying its
-- action and its label.
activityControlView ::
  Action -> Text -> View context props Model Action
activityControlView action label =
  H.button_
    [ class_ (ms activityControlClass)
    , onClick action
    ]
    [text (ms label)]

-- | Play a sound value at a tempo: flatten it to its
-- performance in the core, write the performance as JSON,
-- and hand the text - and the tempo, the shell's own - to
-- the glue's audio layer (@window.strokePlaySound@), which
-- sounds one oscillator per event (ADR 0020, as amended).
-- The tempo travels beside the performance, never inside
-- it: the same performance sounds at any tempo, so the
-- tempo changes nothing the core decided. This function is
-- the whole of playback on the Haskell side - a rendering
-- of a pure value at the boundary, the way 'pictureSvg'
-- renders a picture.
playSound :: Int -> Sound -> IO ()
playSound tempoBpm sound = do
  eventsJson <- toJSVal (performanceJson sound)
  tempoValue <- toJSVal tempoBpm
  playSoundJson eventsJson tempoValue

-- | A performance as JSON text: an array of event objects,
-- each with its @start@, @pitch@, and @beats@ - the data the
-- audio layer schedules from - and its @wave@, the name of
-- the waveform the event sounds in. The writing is by hand
-- because the shape is three numbers and a name in a fixed
-- frame; the numbers themselves are the one approximation
-- here (see 'performanceJsonNumber').
performanceJson :: Sound -> Text
performanceJson sound =
  "["
    <> Text.intercalate ", " (map eventJson (performanceEvents performance))
    <> "]"
  where
    performance = flattenSound sound
    eventJson event =
      "{\"start\": "
        <> performanceJsonNumber (eventStart event)
        <> ", \"pitch\": "
        <> performanceJsonNumber (eventPitch event)
        <> ", \"beats\": "
        <> performanceJsonNumber (eventLength event)
        <> ", \"wave\": \""
        <> waveformJsonName (eventWaveform event)
        <> "\"}"

-- | A waveform's name in the performance JSON: the name the
-- audio layer's oscillators are called by, which is the
-- waveform's own name in small letters - the boundary's
-- spelling of the core's value, the way 'colorHex' is a
-- color's.
waveformJsonName :: Waveform -> Text
waveformJsonName waveform = case waveform of
  Sound.Sine -> "sine"
  Sound.Triangle -> "triangle"
  Sound.Square -> "square"

-- | A number for the performance JSON: the decimal the
-- 'Double' conversion prints. A performance handed to the
-- audio layer is a rendering, like an SVG attribute (see
-- 'svgNumber'): the core's rationals stay exact, and only
-- their sounding is approximate - no ear can hear the
-- difference between a third of a beat and its decimal.
performanceJsonNumber :: Rational -> Text
performanceJsonNumber number =
  Text.pack (show (fromRational number :: Double))

-- | Hand a performance's JSON - and the tempo it is to
-- sound at - to the glue's audio layer,
-- @window.strokePlaySound@, which the glue installs when it
-- loads. The call checks for the function first, the way
-- 'readBuildStamp' checks for the build-info: a partial page
-- without the glue simply has nothing that can sound, and
-- pressing Play there is silently without effect rather than
-- an error. The import string is a JavaScript function
-- expression, as with 'installWorkspaceCallback' below.
foreign import javascript unsafe
  "((eventsJson, tempo) => { if (window.strokePlaySound) { window.strokePlaySound(eventsJson, tempo); } })"
  playSoundJson :: JSVal -> JSVal -> IO ()

-- | The stage's logical canvas (ADR 0017): @x@ from -100 to
-- 100, @y@ from -75 to 75 - the stage's own 4:3 shape - with
-- the origin at the centre. The core speaks these coordinates
-- in the mathematics convention (@y@ up); the viewBox is in
-- screen coordinates (@y@ down), so the flip happens in
-- 'renderPicture', at this boundary, and nowhere else.
pictureViewBox :: Text
pictureViewBox = "-100 -75 200 150"

-- | A picture value, drawn as SVG on the stage's canvas. The
-- root group carries the default color's fill, so a shape no
-- 'Colored' wrapper reaches is drawn in Memo's teal, the
-- core's 'Stroke.Picture.defaultColor'.
pictureSvg :: Picture -> View context props Model Action
pictureSvg picture =
  S.svg_
    [SP.viewBox_ (ms pictureViewBox), class_ (ms pictureClass)]
    [ S.g_
        [SP.fill_ (ms (colorHex defaultColor))]
        [renderPicture picture]
    ]

-- | One picture, drawn: a structural recursion over
-- 'Stroke.Picture.Picture', one SVG shape per constructor.
-- Overlay is a group holding the two drawings in order - SVG
-- paints in document order, so the second drawing lands on top
-- of the first, which is the core's drawing order exactly.
--
-- The y-axis flip lives here and only here: a core move of
-- @dy@ up is a screen move of @-dy@, and a counter-clockwise
-- turn of @d@ degrees is a screen rotation of @-d@. Colors
-- are SVG fills on groups, which inherit the way the core's
-- 'Colored' does: the fill nearest the shape paints it.
--
-- The recursion also carries the color that reaches the
-- picture ('renderPictureIn'), because two of the leaves
-- spend their color somewhere a group fill cannot reach: a
-- line is stroked, not filled, so its stroke is the color,
-- stated on the line itself; and a text picture's words name
-- their fill on the text element itself, so the words carry
-- their color with them whatever group they land in. The
-- filled shapes keep reading the inherited group fill, as
-- they always have.
--
-- Text is the flip's classic trap, and it is avoided by
-- never flipping a coordinate system: the flip in this
-- renderer is per-coordinate (an endpoint's @y@ is negated, a
-- move's @dy@ is negated), never a negative scale on a group,
-- so a text element's glyphs are drawn by the browser in
-- their own orientation - the words read the right way round
-- because nothing mirrors the box they are set in.
renderPicture :: Picture -> View context props Model Action
renderPicture = renderPictureIn defaultColor

-- | 'renderPicture' under a color: the color of the nearest
-- 'Colored' wrapper, or the default color where none reaches.
renderPictureIn :: Color -> Picture -> View context props Model Action
renderPictureIn inherited picture = case picture of
  EmptyPicture -> S.g_ [] []
  Circle radius
    | radius <= 0 -> S.g_ [] []
    | otherwise ->
        S.circle_
          [ SP.cx_ "0"
          , SP.cy_ "0"
          , SP.r_ (ms (svgNumber radius))
          ]
  -- A rectangle's width and height are stated with 'textProp'
  -- directly: this Miso version's "Miso.Svg.Property" does not
  -- export width_ or height_, and every attribute it does
  -- export is a 'textProp' under the hood, so these two are
  -- the same mechanism, named at the use site.
  Rectangle width height
    | width <= 0 || height <= 0 -> S.g_ [] []
    | otherwise ->
        S.rect_
          [ SP.x_ (ms (svgNumber (negate width / 2)))
          , SP.y_ (ms (svgNumber (negate height / 2)))
          , textProp "width" (ms (svgNumber width))
          , textProp "height" (ms (svgNumber height))
          ]
  -- A line's attributes are stated with 'textProp' directly,
  -- like the rectangle's width and height above: this Miso
  -- version's "Miso.Svg.Property" does not export the line's
  -- endpoint or stroke properties, and every attribute it does
  -- export is a 'textProp' under the hood. The end point's @y@
  -- is negated - the flip, at this boundary - and the stroke
  -- is the color that reaches the line, at the core's one
  -- stroke width, with round caps. A line that goes nowhere
  -- (both numbers zero) draws nothing.
  Line x y
    | x == 0 && y == 0 -> S.g_ [] []
    | otherwise ->
        S.line_
          [ textProp "x1" "0"
          , textProp "y1" "0"
          , textProp "x2" (ms (svgNumber x))
          , textProp "y2" (ms (svgNumber (negate y)))
          , textProp "stroke" (ms (colorHex inherited))
          , textProp "stroke-width" (ms (svgNumber lineStrokeWidth))
          , textProp "stroke-linecap" "round"
          ]
  -- A triangle's points, stated with 'textProp' like the
  -- line's attributes: the base's two corners and the apex,
  -- each @y@ negated at this boundary - the base sits below
  -- the centre on screen and the apex above it, the mirror of
  -- the core's y-up statement of the same points.
  Triangle width height
    | width <= 0 || height <= 0 -> S.g_ [] []
    | otherwise ->
        S.polygon_
          [ textProp
              "points"
              ( ms
                  ( svgNumber (negate width / 2)
                      <> ","
                      <> svgNumber (height / 2)
                      <> " "
                      <> svgNumber (width / 2)
                      <> ","
                      <> svgNumber (height / 2)
                      <> " "
                      <> "0,"
                      <> svgNumber (negate height / 2)
                  )
              )
          ]
  -- A text picture: the words as an SVG text element, centred
  -- on the origin at the core's one text size, in the shell's
  -- rounded font stack - the same stack the wordmark is set
  -- in (the style package's toolbar rule). No transform wraps
  -- the element, so nothing can mirror its glyphs (see the
  -- note at 'renderPicture').
  TextPicture textWords ->
    S.text_
      [ textProp "x" "0"
      , textProp "y" "0"
      , textProp "fill" (ms (colorHex inherited))
      , textProp "font-size" (ms (svgNumber textFontSize))
      , textProp
          "font-family"
          "Nunito, 'Baloo 2', 'Arial Rounded MT Bold', 'Helvetica Neue', Helvetica, Arial, sans-serif"
      , textProp "text-anchor" "middle"
      , textProp "dominant-baseline" "central"
      ]
      [text (ms textWords)]
  MemoPicture ->
    S.g_
      [ SP.transform_
          ( ms
              ( "translate(-40 -30) scale("
                  <> svgNumber (2 % 3)
                  <> ")"
              )
          )
      , class_ (ms memoClass)
      ]
      memoShapes
  Colored color inner ->
    S.g_ [SP.fill_ (ms (colorHex color))] [renderPictureIn color inner]
  Translated dx dy inner ->
    S.g_
      [ SP.transform_
          ( ms
              ( "translate("
                  <> svgNumber dx
                  <> " "
                  <> svgNumber (negate dy)
                  <> ")"
              )
          )
      ]
      [renderPictureIn inherited inner]
  Rotated degrees inner ->
    S.g_
      [SP.transform_ (ms ("rotate(" <> svgNumber (negate degrees) <> ")"))]
      [renderPictureIn inherited inner]
  Scaled factor inner ->
    S.g_
      [SP.transform_ (ms ("scale(" <> svgNumber factor <> ")"))]
      [renderPictureIn inherited inner]
  Overlay below above ->
    S.g_
      []
      [ renderPictureIn inherited below
      , renderPictureIn inherited above
      ]

-- | A number for an SVG attribute: whole numbers stay whole
-- ("50", not "50.0"), and anything else is the decimal the
-- 'Double' conversion prints - an attribute is a drawing
-- instruction, not a value, so the exactness the console
-- promises does not apply here. The core's numbers stay exact;
-- only their rendering on the stage is approximate.
svgNumber :: Rational -> Text
svgNumber number
  | denominator number == 1 = Text.pack (show (numerator number))
  | otherwise = Text.pack (show (fromRational number :: Double))

-- | Memo, drawn as an original inline SVG: a round teal shell, a
-- head, four feet. A placeholder with the right shape and colors
-- (ADR 0006: the accent inverts the Scratch Cat's orange to teal);
-- the real artwork is a later phase. Memo here is a picture drawn
-- by a function of no arguments - a value, not a sprite with
-- state, exactly as docs/spec/homage.md requires of the mascot.
memoSvg :: View context props Model Action
memoSvg =
  S.svg_
    [SP.viewBox_ "0 0 120 90"]
    memoShapes

-- | Memo's shapes, in his own 120-by-90 canvas: the one drawing
-- of him, shared by the stage's host portrait ('memoSvg') and
-- by the memo leaf of a learner's picture ('renderPicture'),
-- where a group moves and scales these same shapes onto the
-- stage's canvas - one Memo, two frames, no second drawing to
-- drift from the first.
memoShapes :: [View context props Model Action]
memoShapes =
  [ S.ellipse_ [SP.cx_ "60", SP.cy_ "58", SP.rx_ "34", SP.ry_ "24", SP.fill_ "#2AA198"]
  , S.circle_ [SP.cx_ "60", SP.cy_ "52", SP.r_ "22", SP.fill_ "#3FBFB2"]
  , S.circle_ [SP.cx_ "95", SP.cy_ "62", SP.r_ "10", SP.fill_ "#3FBFB2"]
  , S.circle_ [SP.cx_ "92", SP.cy_ "59", SP.r_ "2", SP.fill_ "#10312E"]
  , S.ellipse_ [SP.cx_ "34", SP.cy_ "80", SP.rx_ "8", SP.ry_ "5", SP.fill_ "#2AA198"]
  , S.ellipse_ [SP.cx_ "86", SP.cy_ "80", SP.rx_ "8", SP.ry_ "5", SP.fill_ "#2AA198"]
  ]

-- | The build stamp the toolbar carries (ADR 0016): the
-- release this page was built from, and the commit it was
-- built at, so a reader can tell at a glance whether the page
-- in front of them is the current build. build-site.sh
-- generates a build-info script from the VERSION file and the
-- git checkout, and index.html loads it before this shell;
-- this function reads the two facts it left on the window and
-- words the stamp. A page with no build-info - a partial
-- assembly, a stray copy of the shell on its own - falls back
-- to 'fallbackBuildStamp' rather than claiming a build it
-- cannot name.
readBuildStamp :: IO Text
readBuildStamp = do
  decoded <- fromJSVal =<< buildInfoValue
  pure $ case decoded of
    Just summary -> case Text.words summary of
      [version, build] -> "Pre-release v" <> version <> " " <> build
      _ -> fallbackBuildStamp
    Nothing -> fallbackBuildStamp

-- | The stamp for a page whose build-info never arrived. The
-- version written here mirrors the VERSION file - the source
-- of truth - at the time of ADR 0016; the build is honestly
-- unnamed, so it says @dev@.
fallbackBuildStamp :: Text
fallbackBuildStamp = "Pre-release v0.4.0 dev"

-- | The build-info the page carries, as one text: the version
-- and the build, space-separated, or the empty text when the
-- build-info script never ran. The import string is a
-- JavaScript function expression, as with
-- 'installWorkspaceCallback' below.
foreign import javascript unsafe
  "(() => { const info = window.strokeBuildInfo; return info ? info.version + ' ' + info.hash : ''; })"
  buildInfoValue :: IO JSVal

-- | The subscription that connects the editor: it hands the glue
-- a JavaScript callback, @window.strokeOnWorkspaceChanged@, and
-- every workspace report the glue sends arrives here as an action.
-- This is the entire Haskell side of the FFI wire (ADR 0004).
workspaceSubscription :: Sub Model Action
workspaceSubscription sink _getModel = do
  callback <- syncCallback1 $ \jsValue -> do
    decoded <- fromJSVal jsValue
    case decoded of
      Just workspaceJson -> sink (WorkspaceChanged workspaceJson)
      Nothing -> pure ()
  installWorkspaceCallback callback

-- | Install a JavaScript value as @window.strokeOnWorkspaceChanged@.
-- The glue calls it with the serialized workspace whenever the
-- workspace changes.
--
-- The import string is a JavaScript function /expression/: GHC's
-- JavaScript backend applies it to the Haskell arguments, so the
-- callback arrives as the arrow function's parameter. (This is
-- not GHCJS's older @$1@ template style; a @$1@ here would be
-- emitted verbatim and fail at run time.)
foreign import javascript unsafe
  "((callback) => { window.strokeOnWorkspaceChanged = callback; })"
  installWorkspaceCallback :: JSVal -> IO ()

-- | The subscription that receives project files: it hands the
-- glue a JavaScript callback, @window.strokeOnProjectFile@, and
-- the contents of every file the learner picks arrive here as
-- an action. Parsing them is the core's ('Stroke.Project');
-- this wire only carries the text, the way the workspace wire
-- carries the workspace's.
projectFileSubscription :: Sub Model Action
projectFileSubscription sink _getModel = do
  callback <- syncCallback1 $ \jsValue -> do
    decoded <- fromJSVal jsValue
    case decoded of
      Just fileText -> sink (ProjectFileRead fileText)
      Nothing -> pure ()
  installProjectFileCallback callback

-- | Install a JavaScript value as @window.strokeOnProjectFile@.
-- The glue calls it with a picked file's contents, read as
-- text.
foreign import javascript unsafe
  "((callback) => { window.strokeOnProjectFile = callback; })"
  installProjectFileCallback :: JSVal -> IO ()

-- | Ask the glue to open its file picker, whose chosen file
-- comes back through 'projectFileSubscription'. The check is
-- the one 'playSound' makes: a page without the glue has no
-- picker, and choosing Load there is without effect rather
-- than an error.
foreign import javascript unsafe
  "(() => { if (window.strokePickProjectFile) { window.strokePickProjectFile(); } })"
  pickProjectFile :: IO ()

-- | Hand a rendered project file to the glue's download,
-- @window.strokeDownloadProject@, which saves it under the
-- format's one file name (@project.stroke.json@, ADR 0021).
foreign import javascript unsafe
  "((fileText) => { if (window.strokeDownloadProject) { window.strokeDownloadProject(fileText); } })"
  downloadProjectFile :: JSVal -> IO ()

-- | Load a workspace serialization into the editor through the
-- glue's @window.strokeLoadWorkspace@, and learn whether it
-- loaded: the glue answers a boolean, because a workspace the
-- editor cannot build is an outcome the shell must word, not
-- an exception. A page without the glue answers false.
foreign import javascript unsafe
  "((stateJson) => { return window.strokeLoadWorkspace ? window.strokeLoadWorkspace(stateJson) : false; })"
  loadWorkspaceJson :: JSVal -> IO JSVal

-- | Load a workspace into the editor: the text goes over as a
-- JavaScript string, and the glue's boolean comes back.
loadWorkspaceIntoEditor :: Text -> IO Bool
loadWorkspaceIntoEditor workspaceJson = do
  argument <- toJSVal workspaceJson
  decoded <- fromJSVal =<< loadWorkspaceJson argument
  pure (fromMaybe False decoded)

-- | Ask a question with the browser's own confirm dialog, and
-- take its answer: the one question the shell asks this way is
-- New's, before it clears a workspace (ADR 0021). A dismissed
-- or unavailable dialog reads as a no - the answer that keeps
-- the learner's blocks.
foreign import javascript unsafe
  "((question) => { return !!window.confirm(question); })"
  confirmJson :: JSVal -> IO JSVal

-- | 'confirmJson' as a Haskell boolean.
askConfirm :: Text -> IO Bool
askConfirm question = do
  argument <- toJSVal question
  decoded <- fromJSVal =<< confirmJson argument
  pure (fromMaybe False decoded)

-- | Announce a message with the browser's own alert dialog:
-- the one-way counterpart of 'askConfirm', and the way a
-- project load's refusal is shown (ADR 0021, issue #43). A
-- learner who just picked a file is looking at the dialog -
-- Scratch shows its load failures the same way - not at the
-- console pane, which keeps its one job: what the program
-- evaluates to. The words themselves are the shell's, worded
-- where the refusals are described ('describeProjectError',
-- 'projectLoadFailedMessage'); this call only presents them.
foreign import javascript unsafe
  "((message) => { window.alert(message); })"
  alertJson :: JSVal -> IO ()

-- | 'alertJson' with its message as text.
showAlert :: Text -> IO ()
showAlert message = do
  argument <- toJSVal message
  alertJson argument

-- | The subscription that receives the activity clock: it
-- hands the glue a JavaScript callback,
-- @window.strokeOnActivityTick@, and installs the page's one
-- activity timer, which calls it at the fixed step whether or
-- not a run is live (ADR 0026). Miso subscriptions are fixed
-- at startup, so the timer cannot start with a run and stop
-- with it; instead every tick arrives as an action, and the
-- update ignores the ones no run is waiting for. The wiring
-- is static; the running is the model's.
activityTickSubscription :: Sub Model Action
activityTickSubscription sink _getModel = do
  callback <- syncCallback (sink ActivityTick)
  installActivityTickCallback callback

-- | Install a JavaScript value as @window.strokeOnActivityTick@
-- and start the activity timer that calls it. The interval is
-- the shell's rendering of the core's fixed rate
-- ('Stroke.Event.stepsPerSecond', thirty steps a second):
-- the number in the import string and the core's constant are
-- the one fact in two languages, and the core's is the source
-- of truth. The guard keeps a second subscription from
-- starting a second timer.
foreign import javascript unsafe
  "((callback) => { window.strokeOnActivityTick = callback; if (!window.strokeActivityTimer) { window.strokeActivityTimer = setInterval(() => { if (window.strokeOnActivityTick) { window.strokeOnActivityTick(); } }, 1000 / 30); } })"
  installActivityTickCallback :: JSVal -> IO ()

-- | The subscription that receives stage clicks: it hands
-- the glue a JavaScript callback, @window.strokeOnStageClick@,
-- which the glue calls with a click's coordinates already
-- mapped into the picture's coordinate system (the mapping
-- needs the stage's geometry, which is the glue's side of the
-- boundary). The two numbers arrive as one array, the shape
-- this wire's Haskell end decodes; a report that is not two
-- numbers is not a click and is dropped here, at the
-- boundary, rather than worded.
stageClickSubscription :: Sub Model Action
stageClickSubscription sink _getModel = do
  callback <- syncCallback1 $ \jsValue -> do
    decoded <- fromJSVal jsValue
    case decoded of
      Just [x, y] ->
        sink (StageClicked (measuredCoordinate x) (measuredCoordinate y))
      _ -> pure ()
  installStageClickCallback callback

-- | Install a JavaScript value as the receiver of stage
-- clicks: the glue calls @window.strokeOnStageClick(x, y)@
-- with the two coordinates as separate numbers, and the
-- wrapper packs them into the array the subscription decodes.
foreign import javascript unsafe
  "((callback) => { window.strokeOnStageClick = (x, y) => { callback([x, y]); }; })"
  installStageClickCallback :: JSVal -> IO ()

-- | A measured stage coordinate, kept exactly: the glue
-- measures a click in the stage's floating point, and the
-- shell rounds the measurement to the nearest millionth of a
-- stage unit - far finer than a pixel (a stage unit is about
-- two pixels on the rendered stage) - and keeps that fraction
-- as an exact rational, the way every Stroke number is kept.
-- A click between pixels is a fraction; it is never a
-- decimal approximation in the program's own arithmetic.
measuredCoordinate :: Double -> Rational
measuredCoordinate measured =
  fromIntegral (round (measured * 1000000) :: Integer) % 1000000
