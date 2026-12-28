{-# LANGUAGE OverloadedStrings #-}

-- | Pictures drawn as SVG: the stage's rendering of the
-- core's 'Stroke.Picture.Picture' values, and of Memo, the
-- shell's host.
--
-- The functional concept this module demonstrates is a
-- structural recursion over an algebraic data type, one SVG
-- shape per constructor, at the one place the core's
-- mathematics convention (y up) meets the screen's (y down):
-- the flip is per-coordinate here, in this renderer, and
-- nowhere else - never a negative scale on a group, which is
-- what keeps a text picture's glyphs reading the right way
-- round. A picture is a value the learner's program made;
-- this module is only its portrait.
module Stroke.Web.Picture
  ( pictureSvg
  , memoSvg
  )
where

import Data.Ratio ((%), denominator, numerator)
import Data.Text (Text)
import qualified Data.Text as Text
import Miso (View, ms, text)
import Miso.Html.Property (class_)
import Miso.Property (textProp)
import qualified Miso.Svg as S
import qualified Miso.Svg.Property as SP
import Stroke.Picture
  ( Color (..)
  , Picture (..)
  , colorHex
  , defaultColor
  , lineStrokeWidth
  , textFontSize
  )
import Stroke.Web.Classes (memoClass, pictureClass)
import Stroke.Web.Types (Action, Model)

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
