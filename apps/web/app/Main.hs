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
-- the Scratch homage of ADR 0006: a toolbar across the top
-- (ADR 0016) carrying the logo and the build stamp; below it,
-- the editor's toolbox - category strip and flyout as one unit,
-- the way Scratch has it - on the left, workspace in the
-- center, stage at the top right (4:3) with the character strip
-- below it. On a narrow screen the same pieces rearrange
-- (docs/spec/homage.md): the stage becomes a strip across
-- the top and the palette a sheet over the workspace. The rearrangement is
-- the stylesheet's and the glue's, not this view's - the view
-- draws the same elements either way.
module Main (main) where

import Data.Ratio ((%), denominator, numerator)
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
  , io_
  , ms
  , startApp
  , subs
  , text
  )
import Miso.DSL (JSVal, fromJSVal, toJSVal)
import Miso.FFI (syncCallback1)
import Miso.Property (textProp)
import qualified Miso.Html as H
import Miso.Html.Event (onClick)
import Miso.Html.Property (alt_, class_, id_, src_)
import Miso.Lens (this, (.=))
import qualified Miso.Svg as S
import qualified Miso.Svg.Property as SP
import Stroke.Blockly (BlocklyError (..), parseWorkspaceJson)
import Stroke.Web.Classes
  ( blocklyWorkspaceId
  , buildStampClass
  , charactersClass
  , consoleClass
  , consoleId
  , logoClass
  , memoClass
  , panesClass
  , pictureClass
  , playSoundClass
  , rightColumnClass
  , stageClass
  , strokeAppId
  , toolbarClass
  , wordmarkClass
  )
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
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
  , flattenSound
  , soundLength
  )
import Stroke.Value (Value (..))

-- | What the stage is showing, as data: a learner either has
-- no complete program yet, is looking at a value in the
-- console, is looking at a picture on the stage (the console
-- names it, like any value), is looking at a sound (the
-- console names it, and the stage offers its Play control),
-- or is looking at the reason the program was refused. Five
-- different situations, five constructors - never a flag.
data Display
  = WaitingForProgram
  | ShowingValue Text
  | ShowingPicture Picture
  | ShowingSound Sound
  | ShowingError Text
  deriving (Eq, Show)

-- | The shell's model. For now it is only what the console shows;
-- the program itself lives in the workspace (a view, ADR 0004)
-- and reaches this model as JSON text whenever it changes.
newtype Model = Model
  { display :: Display
  }
  deriving (Eq, Show)

-- | Everything that can happen in the shell, as data. The
-- editor reports a changed workspace, and the learner can
-- press the stage's Play control to hear the sound on offer;
-- nothing else can happen yet.
data Action
  = WorkspaceChanged Text
  | PlaySound Sound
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
    { subs = [workspaceSubscription]
    }

-- | The starting model: no program has been reported yet.
initialModel :: Model
initialModel = Model {display = WaitingForProgram}

-- | The update function. A workspace report is run through the
-- core - parse, then evaluate - and the outcome, value or refusal,
-- becomes what the console shows. A press of Play hands the
-- sound's performance to the glue's audio layer: the model does
-- not change, because playing a value is the shell rendering it,
-- not a state the program has (ADR 0020).
updateModel :: Action -> Effect context props Model Action
updateModel action = case action of
  WorkspaceChanged workspaceJson ->
    this .= Model {display = runWorkspace workspaceJson}
  PlaySound sound -> io_ (playSound sound)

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
      Right value -> case value of
        VPicture picture -> ShowingPicture picture
        VSound sound -> ShowingSound sound
        _ -> ShowingValue (formatValue value)

-- | A value, written the way a learner should read it: exact
-- numbers stay exact (a third is @1\/3@, not 0.333...), text is
-- shown as itself, a function is named as what it is rather than
-- printed as its innards. A named color is shown by its name,
-- the word the learner picked; a mixed color has no name, so
-- it is shown as the hex it resolves to - the one canonical
-- rendering the core keeps for every color. A sound is named
-- by the one fact a learner can check without hearing it: how
-- long it lasts, in beats - @<sound: 8 beats>@, with the
-- singular for a sound of exactly one beat.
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
  VClosure {} -> "<function>"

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
                    ++ stageSoundViews (display model)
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
  ShowingError message -> message

-- | The stage's drawing, when the program's value is a
-- picture: one SVG above Memo, who stays on stage as the host
-- whatever the program draws. Any other display has no drawing.
stagePictureViews :: Display -> [View context props Model Action]
stagePictureViews shown = case shown of
  ShowingPicture picture -> [pictureSvg picture]
  _ -> []

-- | The stage's Play control, when the program's value is a
-- sound: the button that hears the value on offer. The button
-- carries the sound itself, so pressing it always plays the
-- sound the console is naming - a new evaluation replaces the
-- display, and with it the sound the button offers. Any other
-- display has no control: there is nothing to hear.
stageSoundViews :: Display -> [View context props Model Action]
stageSoundViews shown = case shown of
  ShowingSound sound ->
    [ H.button_
        [ class_ (ms playSoundClass)
        , onClick (PlaySound sound)
        ]
        [text "▶ Play"]
    ]
  _ -> []

-- | Play a sound value: flatten it to its performance in the
-- core, write the performance as JSON, and hand the text to
-- the glue's audio layer (@window.strokePlaySound@), which
-- sounds one oscillator per event at the fixed tempo
-- (ADR 0020). This function is the whole of playback on the
-- Haskell side - a rendering of a pure value at the boundary,
-- the way 'pictureSvg' renders a picture - and it decides
-- nothing the core has not already decided.
playSound :: Sound -> IO ()
playSound sound = do
  eventsJson <- toJSVal (performanceJson sound)
  playSoundJson eventsJson

-- | A performance as JSON text: an array of event objects,
-- each with its @start@, @pitch@, and @beats@ - the data the
-- audio layer schedules from. The writing is by hand because
-- the shape is three numbers in a fixed frame; the numbers
-- themselves are the one approximation here (see
-- 'performanceJsonNumber').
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
        <> "}"

-- | A number for the performance JSON: the decimal the
-- 'Double' conversion prints. A performance handed to the
-- audio layer is a rendering, like an SVG attribute (see
-- 'svgNumber'): the core's rationals stay exact, and only
-- their sounding is approximate - no ear can hear the
-- difference between a third of a beat and its decimal.
performanceJsonNumber :: Rational -> Text
performanceJsonNumber number =
  Text.pack (show (fromRational number :: Double))

-- | Hand a performance's JSON to the glue's audio layer,
-- @window.strokePlaySound@, which the glue installs when it
-- loads. The call checks for the function first, the way
-- 'readBuildStamp' checks for the build-info: a partial page
-- without the glue simply has nothing that can sound, and
-- pressing Play there is silently without effect rather than
-- an error. The import string is a JavaScript function
-- expression, as with 'installWorkspaceCallback' below.
foreign import javascript unsafe
  "((eventsJson) => { if (window.strokePlaySound) { window.strokePlaySound(eventsJson); } })"
  playSoundJson :: JSVal -> IO ()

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
fallbackBuildStamp = "Pre-release v0.3.0 dev"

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
