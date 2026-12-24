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
-- (docs/SPEC.md, "Two layers").
--
-- Two pictures are equal when they are the same drawing: same
-- leaves, in the same drawing order, with the same colours and
-- the same transforms. 'flattenPicture' computes that drawing -
-- a list of leaves with colours and transforms pushed down onto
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
  ( Colour (..)
  , colourHex
  , defaultColour
  , Picture (..)
  , LeafShape (..)
  , Transform (..)
  , Leaf (..)
  , flattenPicture
  ) where

import Data.Text (Text)

-- | The named colours a picture can be painted in: a small
-- palette a learner can hold in their head, named rather than
-- numbered, so a program says "red" the way a learner would.
-- The palette is part of the language - the editor's colour
-- block offers exactly these names - and 'colourHex' gives each
-- one its canonical rendering.
data Colour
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
  deriving (Eq, Show)

-- | The colour a shape is drawn in when no 'Coloured' wrapper
-- names one: Memo's teal, the shell's own colour.
defaultColour :: Colour
defaultColour = Teal

-- | The canonical rendering of a named colour, as a CSS hex
-- string: the one place the palette's shades are written, so
-- every renderer draws the same red. Teal is Memo's shell
-- colour, the same teal the web shell draws him in.
colourHex :: Colour -> Text
colourHex colour = case colour of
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
  | -- | Memo himself, as a picture: the mascot is a value, so
    -- he can be coloured, moved, and overlaid like any shape.
    MemoPicture
  | -- | A colour, applied to every shape inside the picture
    -- that does not carry a colour of its own (a 'Coloured'
    -- closer to the shape wins).
    Coloured Colour Picture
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

-- | One drawn thing, after flattening: a shape, the colour it
-- carries (if any named one reaches it), and the transforms
-- that wrap it, outermost first.
data LeafShape
  = LeafCircle Rational
  | LeafRectangle Rational Rational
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
  , leafColour :: Maybe Colour
  , leafTransforms :: [Transform]
  }
  deriving (Eq, Show)

-- | A picture as its drawing: the leaves in drawing order -
-- the order a renderer paints them, first leaf at the bottom -
-- with each wrapper's colour and transforms pushed down onto
-- the leaves they wrap. An overlay flattens to the appending
-- of its two drawings, which is why overlay is associative as
-- a drawing even though the trees differ.
flattenPicture :: Picture -> [Leaf]
flattenPicture = flattenWithin Nothing []

-- | Flatten under an inherited colour and the transforms
-- gathered so far. A 'Coloured' replaces the inherited colour
-- for everything inside it: the colour nearest the shape is
-- the one that paints it.
flattenWithin :: Maybe Colour -> [Transform] -> Picture -> [Leaf]
flattenWithin inherited transforms picture = case picture of
  EmptyPicture -> []
  Circle radius -> [Leaf (LeafCircle radius) inherited transforms]
  Rectangle width height ->
    [Leaf (LeafRectangle width height) inherited transforms]
  MemoPicture -> [Leaf LeafMemo inherited transforms]
  Coloured colour inner -> flattenWithin (Just colour) transforms inner
  Translated dx dy inner ->
    flattenWithin inherited (transforms ++ [MoveBy dx dy]) inner
  Rotated degrees inner ->
    flattenWithin inherited (transforms ++ [TurnBy degrees]) inner
  Scaled factor inner ->
    flattenWithin inherited (transforms ++ [ScaleBy factor]) inner
  Overlay below above ->
    flattenWithin inherited transforms below
      ++ flattenWithin inherited transforms above
