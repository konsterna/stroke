{-# LANGUAGE OverloadedStrings #-}

-- | The shell's wire to the page: the FFI boundary between
-- the Haskell shell and the JavaScript glue (ADR 0004).
--
-- The functional concept this module demonstrates is the
-- imperative shell at its thinnest: every foreign import the
-- shell makes lives here, each one a checked, total Haskell
-- function over text and booleans, so the rest of the shell
-- never speaks JavaScript. The subscriptions hand the glue
-- callbacks and receive the editor's reports as actions; the
-- calls in the other direction - the file picker, the
-- download, the editor's loading, the browser's own dialogs -
-- are the browser's work, invoked here and answered as data.
-- A page without the glue is answered at this boundary, in
-- each import's own words, never with an exception.
module Stroke.Web.Wire
  ( readBuildStamp
  , readColorMode
  , applyColorMode
  , readLanguage
  , applyLanguage
  , applyTurboMode
  , workspaceSubscription
  , projectFileSubscription
  , activityTickSubscription
  , stageClickSubscription
  , emptyWorkspaceJson
  , startNewProject
  , loadProjectIntoEditor
  , projectLoadFailedMessage
  , downloadProject
  , pickProjectFile
  , showAlert
  , sendTagReports
  )
where

import Control.Monad (void, when)
import Data.Aeson (eitherDecodeStrict, encode, object, (.=))
import qualified Data.Aeson as Aeson
import qualified Data.ByteString.Lazy as LazyByteString
import Data.Maybe (fromMaybe)
import Data.Ratio ((%))
import Data.Text (Text)
import qualified Data.Text as Text
import Data.Text.Encoding (decodeUtf8, encodeUtf8)
import qualified Data.Vector as Vector
import Miso (Sub)
import Miso.DSL (JSVal, fromJSVal, toJSVal)
import Miso.FFI (syncCallback, syncCallback1)
import Stroke.Blockly (BlocklyError (..), parseWorkspaceJson)
import Stroke.Project (ProjectFile (..), renderProjectFile)
import Stroke.Value (ValueKind (..))
import Stroke.Web.Language (languageCode, languageFromCode)
import Stroke.Web.Types
  ( Action (..)
  , ColorMode (..)
  , Language (..)
  , Model
  , TagNote (..)
  , TagNoteState (..)
  , TagReport (..)
  )

-- | The workspace serialization of no blocks at all, in the
-- shape Blockly's serializer writes: the state the model
-- assumes at the start, and the state New loads into the
-- editor. It stands here because both readers are boundary
-- readers - the model's starting record and the editor's
-- loading - and the wire is the boundary's module.
emptyWorkspaceJson :: Text
emptyWorkspaceJson = "{\"blocks\":{\"languageVersion\":0,\"blocks\":[]}}"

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

-- | Hand the workspace's tag reports to the glue, which
-- draws each tag's note on its block (ADR 0027): the reports
-- go over as one JSON text, addressed by block id, each note
-- carrying its claim in parts - the lead word or null, the
-- bindings, the claimed answer - the real answer or null
-- when the claim missed, the words under the claim (a
-- cannot-check reason, or empty), and its state's name,
-- and, for the note's editor, the kind of the
-- answer the check met (or null) and the target function's
-- parameter names. The reports are recomputed from every
-- workspace report and sent whole - the wire keeps no tag
-- state, as the shell keeps none: the workspace is the
-- state, and this is its shadow. A page without the glue
-- has no notes to draw, and the call is without effect there
-- rather than an error, as with the file picker.
sendTagReports :: [TagReport] -> IO ()
sendTagReports reports = do
  argument <-
    toJSVal
      ( decodeUtf8
          ( LazyByteString.toStrict
              (encode (Aeson.Array (Vector.fromList (map reportValue reports))))
          )
      )
  setTagStates argument
  where
    reportValue report =
      object
        [ "block" .= reportBlockId report
        , "notes" .= map noteValue (reportNotes report)
        ]
    noteValue note =
      object
        [ "lead" .= noteLead note
        , "bindings" .= noteBindings note
        , "answer" .= noteAnswer note
        , "actual" .= noteActual note
        , "below" .= noteBelow note
        , "state" .= stateName (noteState note)
        , "answerKind" .= fmap kindWireName (noteAnswerKind note)
        , "params" .= noteParams note
        ]
    stateName state = case state of
      TagNoteHolds -> "holds" :: Text
      TagNoteMisses -> "misses" :: Text
      TagNoteBlind -> "blind" :: Text
      TagNoteUnreadable -> "unreadable" :: Text
    kindWireName kind = case kind of
      KindNumber -> "number" :: Text
      KindText -> "text"
      KindBool -> "boolean"
      KindList -> "list"
      KindPicture -> "picture"
      KindColor -> "color"
      KindSound -> "sound"
      KindEvent -> "event"
      KindFunction -> "function"

-- | The glue's receiver of tag reports,
-- @window.strokeSetTagStates@: the notes' states, as the one
-- JSON text 'sendTagReports' encoded.
foreign import javascript unsafe
  "((statesJson) => { if (window.strokeSetTagStates) { window.strokeSetTagStates(statesJson); } })"
  setTagStates :: JSVal -> IO ()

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

-- | The Color Mode the page opened in (ADR 0030): the glue
-- publishes its stored setting as @window.strokeColorMode@
-- before the shell starts, the way it leaves the build-info
-- for the stamp. The shell reads it once, here, so the
-- Settings menu can mark the standing choice from the first
-- render; a page whose glue never ran - or a stored word
-- this shell does not know - opens in the default mode.
readColorMode :: IO ColorMode
readColorMode = do
  decoded <- fromJSVal =<< colorModeValue
  pure $ case decoded of
    Just "high-contrast" -> HighContrastColorMode
    _ -> DefaultColorMode

-- | The stored Color Mode as the glue words it, or the empty
-- text when the glue never published one.
foreign import javascript unsafe
  "(() => { const mode = window.strokeColorMode; return mode ? mode : ''; })"
  colorModeValue :: IO JSVal

-- | Hand a Color Mode choice to the glue (ADR 0030), which
-- stores it, publishes it, and applies it - the workspace's
-- theme and the chrome's root class move there, together.
-- A page without the glue keeps the shell's own record of
-- the choice and nothing else happens, as with the file
-- picker.
applyColorMode :: ColorMode -> IO ()
applyColorMode mode = do
  argument <- toJSVal (colorModeWord mode)
  setColorMode argument

-- | A Color Mode as the word the glue stores and publishes.
colorModeWord :: ColorMode -> Text
colorModeWord mode = case mode of
  DefaultColorMode -> "default"
  HighContrastColorMode -> "high-contrast"

foreign import javascript unsafe
  "((mode) => { if (window.strokeSetColorMode) { window.strokeSetColorMode(mode); } })"
  setColorMode :: JSVal -> IO ()

-- | The language the page opened in (ADR 0032): the glue
-- publishes its stored setting as @window.strokeLanguage@
-- before the shell starts, the way it publishes the Color
-- Mode. The shell reads it once, here, so the Settings menu
-- can word itself in it and mark the standing choice from
-- the first render; a page whose glue never ran - or a code
-- this shell does not know - opens in the source language.
readLanguage :: IO Language
readLanguage = do
  decoded <- fromJSVal =<< languageValue
  pure $ case decoded of
    Just code -> fromMaybe EnglishLanguage (languageFromCode code)
    Nothing -> EnglishLanguage

-- | The stored language code as the glue published it, or
-- the empty text when the glue never published one.
foreign import javascript unsafe
  "(() => { const code = window.strokeLanguage; return code ? code : ''; })"
  languageValue :: IO JSVal

-- | Hand a language choice to the glue (ADR 0032), which
-- stores it, publishes it, and rewords the whole editor in
-- it - the block definitions, the toolbox, the tag sheets.
-- A page without the glue keeps the shell's own record of
-- the choice and nothing else happens, as with the Color
-- Mode.
applyLanguage :: Language -> IO ()
applyLanguage language = do
  argument <- toJSVal (languageCode language)
  setLanguage argument

foreign import javascript unsafe
  "((code) => { if (window.strokeSetLanguage) { window.strokeSetLanguage(code); } })"
  setLanguage :: JSVal -> IO ()

-- | Publish Turbo Mode's standing (ADR 0031): the activity
-- timer's callback reads @window.strokeTurboMode@ at each
-- call and bursts while it stands. Nothing is stored - the
-- flag lives on this page alone, and a reloaded page has
-- none, which is the mode's session-only standing stated in
-- the wire's own terms.
applyTurboMode :: Bool -> IO ()
applyTurboMode standing = do
  argument <- toJSVal standing
  setTurboMode argument

foreign import javascript unsafe
  "((on) => { window.strokeTurboMode = on; })"
  setTurboMode :: JSVal -> IO ()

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
--
-- What the page's callers call is a wrapper around the
-- Haskell callback, and Turbo Mode lives in it (ADR 0031):
-- unturboed, a call delivers the callback once, exactly as
-- the timer always has. Turboed - @window.strokeTurboMode@
-- standing, published by 'applyTurboMode' - a call delivers
-- it in a burst, again and again until a 25 millisecond
-- budget on the page's own clock is spent, against the
-- timer's 33 millisecond step: the run advances as fast as
-- the machine allows, and the page keeps its frame. There is
-- no second stepping path - each burst delivery is the same
-- callback, and so the same ordinary tick.
foreign import javascript unsafe
  "((callback) => { window.strokeOnActivityTick = () => { if (!window.strokeTurboMode) { callback(); return; } const deadline = performance.now() + 25; do { callback(); } while (performance.now() < deadline); }; if (!window.strokeActivityTimer) { window.strokeActivityTimer = setInterval(() => { if (window.strokeOnActivityTick) { window.strokeOnActivityTick(); } }, 1000 / 30); } })"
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
