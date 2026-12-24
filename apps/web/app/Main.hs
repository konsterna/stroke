{-# LANGUAGE OverloadedStrings #-}

-- | The Stroke web shell: a Miso front end (ADR 0003) hosting the
-- Blockly editor (ADR 0004) around the pure core.
--
-- The functional concept this module demonstrates is the
-- imperative shell around a functional core. Everything this
-- module does is boundary work - rendering the page, receiving
-- the workspace JSON that the JavaScript glue hands over, showing
-- results - and everything it decides is delegated to the core:
-- 'Stroke.Blockly.parseWorkspaceJson' turns the JSON into an
-- expression, 'Stroke.Eval.eval' turns the expression into a
-- value, and this module merely formats the outcome. The shell
-- holds no language logic of its own.
--
-- The architecture is the one Stroke teaches (docs/SPEC.md,
-- curriculum stage 4), because Miso is built on it: a starting
-- model, an update function, a view function. The page layout is
-- the Scratch homage of ADR 0006: the editor's toolbox - category
-- strip and flyout as one unit, the way Scratch has it - on the
-- left, workspace in the center, stage at the top right (4:3)
-- with the character strip below it. On a narrow screen the same
-- pieces rearrange (docs/SPEC.md): the stage becomes a strip
-- across the top and the palette a sheet over the workspace.
-- The rearrangement is the stylesheet's and the glue's, not this
-- view's - the view draws the same elements either way.
module Main (main) where

import Data.Ratio (denominator, numerator)
import Data.Text (Text)
import qualified Data.Text as Text
import Data.Text.Encoding (encodeUtf8)
import Miso
  ( App
  , Effect
  , Sub
  , View
  , component
  , defaultEvents
  , ms
  , startApp
  , subs
  , text
  )
import Miso.DSL (JSVal, fromJSVal)
import Miso.FFI (syncCallback1)
import qualified Miso.Html as H
import Miso.Html.Property (class_, id_)
import Miso.Lens (this, (.=))
import qualified Miso.Svg as S
import qualified Miso.Svg.Property as SP
import Stroke.Blockly (BlocklyError (..), parseWorkspaceJson)
import Stroke.Web.Classes
  ( blocklyWorkspaceId
  , charactersClass
  , consoleClass
  , consoleId
  , rightColumnClass
  , stageClass
  , strokeAppId
  )
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
import Stroke.Value (Value (..))

-- | What the stage console is showing, as data: a learner either
-- has no complete program yet, is looking at a value, or is
-- looking at the reason the program was refused. Three different
-- situations, three constructors - never a flag.
data Display
  = WaitingForProgram
  | ShowingValue Text
  | ShowingError Text
  deriving (Eq, Show)

-- | The shell's model. For now it is only what the console shows;
-- the program itself lives in the workspace (a view, ADR 0004)
-- and reaches this model as JSON text whenever it changes.
newtype Model = Model
  { display :: Display
  }
  deriving (Eq, Show)

-- | Everything that can happen in the shell, as data. The editor
-- reports a changed workspace; nothing else can happen yet.
data Action
  = WorkspaceChanged Text
  deriving (Eq, Show)

-- | The entry point. Starting the app is the one effectful act;
-- everything below it is a function of the model.
main :: IO ()
main = startApp defaultEvents app

-- | The shell as a Miso component: initial model, update, view,
-- and the subscription that connects the editor.
app :: App Model Action
app =
  (component initialModel updateModel viewModel)
    { subs = [workspaceSubscription]
    }

-- | The starting model: no program has been reported yet.
initialModel :: Model
initialModel = Model {display = WaitingForProgram}

-- | The update function. A workspace report is run through the
-- core - parse, then evaluate - and the outcome, value or refusal,
-- becomes what the console shows.
updateModel :: Action -> Effect context props Model Action
updateModel action = case action of
  WorkspaceChanged workspaceJson ->
    this .= Model {display = runWorkspace workspaceJson}

-- | The whole end-to-end path of the shell, as a pure function:
-- workspace JSON in, console display out. Keeping it pure (and
-- separate from 'updateModel') is what lets the boundary stay
-- thin: the FFI delivers text, this function decides.
runWorkspace :: Text -> Display
runWorkspace workspaceJson =
  case parseWorkspaceJson (encodeUtf8 workspaceJson) of
    Left parseError -> ShowingError (describeBlocklyError parseError)
    Right expr -> case eval expr of
      Left evalError -> ShowingError (describeEvalError evalError)
      Right value -> ShowingValue (formatValue value)

-- | A value, written the way a learner should read it: exact
-- numbers stay exact (a third is @1\/3@, not 0.333...), text is
-- shown as itself, a function is named as what it is rather than
-- printed as its innards.
formatValue :: Value -> Text
formatValue value = case value of
  VNumber number
    | denominator number == 1 -> Text.pack (show (numerator number))
    | otherwise ->
        Text.pack (show (numerator number))
          <> "/"
          <> Text.pack (show (denominator number))
  VText textValue -> textValue
  VBool bool -> if bool then "true" else "false"
  VList elements ->
    "[" <> Text.intercalate ", " (map formatValue elements) <> "]"
  VClosure {} -> "<function>"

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

-- | The view function: the model, drawn as the three-pane homage
-- layout. The workspace pane is an empty element with a fixed id;
-- the JavaScript glue (ADR 0004) injects Blockly into it, toolbox
-- included, because the workspace - palette and all - is Blockly's
-- surface, while everything around it is this function's. There
-- is deliberately no second, shell-drawn palette: one drawer,
-- and it is the working one.
viewModel :: Model -> View context props Model Action
viewModel model =
  H.div_
    [id_ (ms strokeAppId)]
    [ H.main_
        []
        [H.div_ [id_ (ms blocklyWorkspaceId)] []]
    , H.section_
        [class_ (ms rightColumnClass)]
        [ H.div_
            [class_ (ms stageClass)]
            [ memoSvg
            , H.div_
                [id_ (ms consoleId), class_ (ms consoleClass)]
                [text (ms (displayText (display model)))]
            ]
        , H.div_
            [class_ (ms charactersClass)]
            [text "Memo"]
        ]
    ]

-- | The console's text for each display state.
displayText :: Display -> Text
displayText shown = case shown of
  WaitingForProgram -> "Build something in the workspace."
  ShowingValue value -> "= " <> value
  ShowingError message -> message

-- | Memo, drawn as an original inline SVG: a round teal shell, a
-- head, four feet. A placeholder with the right shape and colors
-- (ADR 0006: the accent inverts the Scratch Cat's orange to teal);
-- the real artwork is a later phase. Memo here is a picture drawn
-- by a function of no arguments - a value, not a sprite with
-- state, exactly as docs/SPEC.md requires of the mascot.
memoSvg :: View context props Model Action
memoSvg =
  S.svg_
    [SP.viewBox_ "0 0 120 90"]
    [ S.ellipse_ [SP.cx_ "60", SP.cy_ "58", SP.rx_ "34", SP.ry_ "24", SP.fill_ "#2AA198"]
    , S.circle_ [SP.cx_ "60", SP.cy_ "52", SP.r_ "22", SP.fill_ "#3FBFB2"]
    , S.circle_ [SP.cx_ "95", SP.cy_ "62", SP.r_ "10", SP.fill_ "#3FBFB2"]
    , S.circle_ [SP.cx_ "92", SP.cy_ "59", SP.r_ "2", SP.fill_ "#10312E"]
    , S.ellipse_ [SP.cx_ "34", SP.cy_ "80", SP.rx_ "8", SP.ry_ "5", SP.fill_ "#2AA198"]
    , S.ellipse_ [SP.cx_ "86", SP.cy_ "80", SP.rx_ "8", SP.ry_ "5", SP.fill_ "#2AA198"]
    ]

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
