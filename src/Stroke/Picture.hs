-- | Pictures: the first thing a Stroke learner composes.
--
-- The functional concept this module demonstrates is the monoid
-- as a design tool. A picture is built from simple shapes, and
-- pictures combine with 'Overlay' - later pictures drawn on top
-- of earlier ones - with 'EmptyPicture' as the identity. That is
-- exactly a monoid, so the module says so: the 'Semigroup' and
-- 'Monoid' instances are the overlay and the empty picture, and
-- the test suite states the three monoid laws as QuickCheck
-- properties. The same monoid returns in the monad layer, where
-- a @do@ block's lines accumulate by this very @(<>)@
-- (docs/spec/pictures.md).
--
-- Two pictures are equal when they are the same drawing: same
-- leaves, in the same drawing order, with the same colors and
-- the same transforms. 'flattenPicture' computes that drawing -
-- a list of leaves with colors and transforms pushed down onto
-- the shapes they wrap - and the 'Eq' instance compares
-- flattenings. This is what makes the monoid laws true as
-- stated: @(a <> b) <> c@ and @a <> (b <> c)@ are different
-- trees, but they flatten to the same drawing, so they are
-- equal, the way two different sums that name the same number
-- are equal.
--
-- Coordinates are the mathematics convention a learner meets in
-- school: the origin is the centre of the stage, @x@ grows to
-- the right, @y@ grows up, and a turning is counter-clockwise
-- in degrees. Turning that into screen coordinates is the
-- renderer's business, at the boundary (the web shell flips the
-- @y@ axis when it draws); the core never speaks screen.
module Stroke.Picture
  ( Color (..)
  , colorHex
  , defaultColor
  , Picture (..)
  , LeafShape (..)
  , Transform (..)
  , Leaf (..)
  , flattenPicture
  , lineStrokeWidth
  , textFontSize
  ) where

import Data.Text (Text)
import qualified Data.Text as Text

-- | A color a picture can be painted in. Most colors are one
-- of the named palette: a small set a learner can hold in
-- their head, named rather than numbered, so a program says
-- "red" the way a learner would. The palette is part of the
-- language - the editor's named-color block offers exactly
-- these names.
--
-- A color can also be mixed: 'Rgb' carries three numbers -
-- how much red, how much green, how much blue - kept exactly
-- as the program wrote them, the way every number in Stroke
-- is kept exact. Nothing is rounded or clamped here; that
-- happens once, at resolution time, in 'colorHex' - the same
-- boundary discipline as the stage's number rendering, which
-- approximates only what it draws, never the value itself.
-- Two mixed colors are equal when their numbers are equal,
-- exactly as written, not merely when they would draw alike.
data Color
  = Red
  | Orange
  | Yellow
  | Green
  | Blue
  | Purple
  | Pink
  | Brown
  | Black
  | White
  | Teal
  | -- | A color mixed from three numbers: red, green, blue.
    Rgb Rational Rational Rational
  deriving (Eq, Show)

-- | The color a shape is drawn in when no 'Colored' wrapper
-- names one: Memo's teal, the shell's own color.
defaultColor :: Color
defaultColor = Teal

-- | The canonical rendering of a color, as a CSS hex string:
-- the one place the palette's shades are written, so every
-- renderer draws the same red. Teal is Memo's shell color,
-- the same teal the web shell draws him in.
--
-- Resolving a color is also where a mixed color meets the
-- range a screen can show: each of its numbers is rounded to
-- the nearest whole number and clamped to 0-255, here and
-- nowhere else. The color value itself keeps its numbers
-- exact; only its rendering is resolved, the way only an SVG
-- attribute is approximated when a picture is drawn.
colorHex :: Color -> Text
colorHex color = case color of
  Red -> "#E74C3C"
  Orange -> "#E67E22"
  Yellow -> "#F1C40F"
  Green -> "#2ECC71"
  Blue -> "#3498DB"
  Purple -> "#9B59B6"
  Pink -> "#F472B6"
  Brown -> "#A0522D"
  Black -> "#222222"
  White -> "#FFFFFF"
  Teal -> "#2AA198"
  Rgb red green blue ->
    "#"
      <> hexComponent red
      <> hexComponent green
      <> hexComponent blue

-- | One component of a mixed color, resolved for rendering:
-- rounded to the nearest whole number, clamped into the
-- 0-255 range a hex pair can state, and written as two
-- hexadecimal digits, upper case - the case the palette's own
-- hexes above are written in.
hexComponent :: Rational -> Text
hexComponent component =
  let resolved = max 0 (min 255 (round component))
   in Text.pack
        [ hexDigit (resolved `div` 16)
        , hexDigit (resolved `mod` 16)
        ]

-- | One hexadecimal digit, 0-9 then A-F. Its argument here is
-- a nibble of an already-clamped component, so it always lies
-- between 0 and 15; the guards are the whole story for that
-- range.
hexDigit :: Integer -> Char
hexDigit digit
  | digit < 10 = toEnum (fromEnum '0' + fromInteger digit)
  | otherwise = toEnum (fromEnum 'A' + fromInteger digit - 10)

-- | The width a line is stroked at, in the stage's logical
-- units: one fixed width for every line, named here so the
-- core and the renderer agree on it, the way 'colorHex' is
-- the one place the palette's shades are written. A line
-- block takes no width of its own - choosing one is a later
-- refinement, and one width keeps a first drawing legible.
lineStrokeWidth :: Rational
lineStrokeWidth = 3

-- | The height a text picture's words are drawn at, in the
-- stage's logical units: one fixed size for every text
-- picture, named here for the same reason as
-- 'lineStrokeWidth'. Words a learner writes are captions for
-- a drawing, and one calm size serves them all.
textFontSize :: Rational
textFontSize = 16

-- | A picture: a value, composed from shapes and other pictures.
-- Every shape is centred on the origin; where it ends up is the
-- transforms' doing. There is no pen, no position, and no other
-- hidden state - a picture means the same drawing wherever it
-- is used, which is what lets a learner name one with a @let@
-- and use it twice.
data Picture
  = -- | The empty picture: nothing drawn. The monoid identity.
    EmptyPicture
  | -- | A filled circle of the given radius, centred on the
    -- origin.
    Circle Rational
  | -- | A filled rectangle of the given width and height,
    -- centred on the origin.
    Rectangle Rational Rational
  | -- | A straight line from the origin to the given point:
    -- the end's @x@ and @y@, in the mathematics convention.
    -- A line has no inside, so it is stroked, not filled:
    -- drawn 'lineStrokeWidth' wide in the color that reaches
    -- it (see 'Leaf').
    Line Rational Rational
  | -- | A filled triangle: an isosceles triangle whose base,
    -- of the given width, is centred on the origin, and whose
    -- apex stands the given height above the base's centre.
    Triangle Rational Rational
  | -- | A piece of text, as a picture: the words themselves,
    -- drawn 'textFontSize' tall with their centre on the
    -- origin, in the color that reaches them.
    TextPicture Text
  | -- | Memo himself, as a picture: the mascot is a value, so
    -- he can be colored, moved, and overlaid like any shape.
    MemoPicture
  | -- | A color, applied to every shape inside the picture
    -- that does not carry a color of its own (a 'Colored'
    -- closer to the shape wins).
    Colored Color Picture
  | -- | A picture moved: right by the first number, up by the
    -- second.
    Translated Rational Rational Picture
  | -- | A picture turned counter-clockwise, by the given
    -- number of degrees.
    Rotated Rational Picture
  | -- | A picture scaled by the given factor, in both
    -- directions at once.
    Scaled Rational Picture
  | -- | Two pictures drawn one over the other: the first is
    -- drawn first, the second lands on top of it.
    Overlay Picture Picture
  deriving (Show)

-- | Overlay is the picture composition: associative, with the
-- empty picture as identity - a monoid, stated as instances so
-- the rest of the language (and later, the @Draw@ monad's
-- accumulation) can use the operators directly.
instance Semigroup Picture where
  (<>) = Overlay

-- | The identity of 'Overlay': the empty picture.
instance Monoid Picture where
  mempty = EmptyPicture

-- | Two pictures are equal when they are the same drawing:
-- their flattenings are equal (see the module header). The
-- instance is written by hand, not derived, because the
-- derived one would compare trees - and the monoid laws are
-- about drawings, not trees.
instance Eq Picture where
  left == right = flattenPicture left == flattenPicture right

-- | One drawn thing, after flattening: a shape, the color it
-- carries (if any color reaches it), and the transforms
-- that wrap it, outermost first.
data LeafShape
  = LeafCircle Rational
  | LeafRectangle Rational Rational
  | LeafLine Rational Rational
  | LeafTriangle Rational Rational
  | LeafText Text
  | LeafMemo
  deriving (Eq, Show)

-- | A transform, as it lands on a leaf: the constructors of
-- 'Picture' that move a drawing, kept as data so a drawing can
-- be compared and rendered without re-walking the tree.
data Transform
  = MoveBy Rational Rational
  | TurnBy Rational
  | ScaleBy Rational
  deriving (Eq, Show)

-- | One leaf of a flattened picture.
data Leaf = Leaf
  { leafShape :: LeafShape
  , leafColor :: Maybe Color
  , leafTransforms :: [Transform]
  }
  deriving (Eq, Show)

-- | A picture as its drawing: the leaves in drawing order -
-- the order a renderer paints them, first leaf at the bottom -
-- with each wrapper's color and transforms pushed down onto
-- the leaves they wrap. An overlay flattens to the appending
-- of its two drawings, which is why overlay is associative as
-- a drawing even though the trees differ.
flattenPicture :: Picture -> [Leaf]
flattenPicture = flattenWithin Nothing []

-- | Flatten under an inherited color and the transforms
-- gathered so far. A 'Colored' replaces the inherited color
-- for everything inside it: the color nearest the shape is
-- the one that paints it.
flattenWithin :: Maybe Color -> [Transform] -> Picture -> [Leaf]
flattenWithin inherited transforms picture = case picture of
  EmptyPicture -> []
  Circle radius -> [Leaf (LeafCircle radius) inherited transforms]
  Rectangle width height ->
    [Leaf (LeafRectangle width height) inherited transforms]
  Line x y -> [Leaf (LeafLine x y) inherited transforms]
  Triangle width height ->
    [Leaf (LeafTriangle width height) inherited transforms]
  TextPicture text -> [Leaf (LeafText text) inherited transforms]
  MemoPicture -> [Leaf LeafMemo inherited transforms]
  Colored color inner -> flattenWithin (Just color) transforms inner
  Translated dx dy inner ->
    flattenWithin inherited (transforms ++ [MoveBy dx dy]) inner
  Rotated degrees inner ->
    flattenWithin inherited (transforms ++ [TurnBy degrees]) inner
  Scaled factor inner ->
    flattenWithin inherited (transforms ++ [ScaleBy factor]) inner
  Overlay below above ->
    flattenWithin inherited transforms below
      ++ flattenWithin inherited transforms above
