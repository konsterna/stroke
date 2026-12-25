-- | The abstract syntax tree of Stroke's pure expression layer.
--
-- The functional concept this module demonstrates is the algebraic
-- data type as the definition of a language: the whole grammar is
-- one type, each form is one constructor, and every tool that works
-- on programs (the evaluator today, the type checker and the block
-- editor later) is a function over this type that the compiler
-- forces to handle every case.
--
-- Every node is an expression: there is no statement type, no
-- assignment form, and no loop form, and there never will be
-- (docs/SPEC.md, Guardrails). Sequence exists only in the monad
-- layer, which this slice does not implement yet.
--
-- The tree stores node kinds and values only - never label text -
-- so a program is identical in every UI language (ADR 0007).
module Stroke.Ast
  ( Expr (..)
  , ArithOp (..)
  , CompareOp (..)
  , LogicOp (..)
  ) where

import Data.Text (Text)
import Stroke.Name (Name)
import Stroke.Picture (Color)

-- | Binary arithmetic operators. Division is by zero-checked at
-- evaluation time; see 'Stroke.Eval.EvalError'.
data ArithOp
  = Add
  | Subtract
  | Multiply
  | Divide
  deriving (Eq, Show)

-- | Comparison operators. The ordering operators apply to numbers
-- only; 'EqualTo' and 'NotEqualTo' apply to any two values except
-- functions, which are not comparable.
data CompareOp
  = LessThan
  | LessThanOrEqual
  | GreaterThan
  | GreaterThanOrEqual
  | EqualTo
  | NotEqualTo
  deriving (Eq, Show)

-- | Boolean combination operators. Both are short-circuiting:
-- the right operand is evaluated only when the left one does not
-- already decide the answer (see 'Stroke.Eval.evalIn').
data LogicOp
  = And
  | Or
  deriving (Eq, Show)

-- | A pure Stroke expression.
data Expr
  = -- | A number literal. Numbers are exact rationals: a child who
    -- divides 1 by 3 and multiplies by 3 gets 1 back.
    NumberLit Rational
  | -- | A text literal.
    TextLit Text
  | -- | A boolean literal.
    BoolLit Bool
  | -- | A variable reference, resolved against the environment.
    Var Name
  | -- | Arithmetic on two number expressions.
    Arith ArithOp Expr Expr
  | -- | A comparison, producing a boolean.
    Compare CompareOp Expr Expr
  | -- | A boolean combination of two booleans. Short-circuiting:
    -- for @and@, a false left operand settles the answer without
    -- evaluating the right one; for @or@, a true left operand
    -- does. An error hiding on the side that cannot change the
    -- answer is therefore never reported - the same reason an
    -- @if@ never evaluates the branch it does not take.
    Logic LogicOp Expr Expr
  | -- | Negation of a boolean: the answer is the opposite of the
    -- operand's. The smallest boolean operation there is - one
    -- operand, no operator to choose - and unlike @and@ and @or@
    -- it raises no short-circuit question: its one operand is
    -- always evaluated, because the answer always depends on it.
    Not Expr
  | -- | @if@ as an expression: condition, then-branch, else-branch.
    IfExpr Expr Expr Expr
  | -- | Immutable binding: @Let name bound body@ binds the value of
    -- @bound@ to @name@ inside @body@ only. There is no assignment;
    -- this is the only way a name gains a value.
    Let Name Expr Expr
  | -- | A one-argument function. Multi-argument functions are built
    -- by currying, as in Haskell.
    Lambda Name Expr
  | -- | Function application.
    Apply Expr Expr
  | -- | A list of expressions, evaluated element by element.
    ListLit [Expr]
  | -- | @MapExpr function list@: apply a function to every element.
    MapExpr Expr Expr
  | -- | @FilterExpr predicate list@: keep the elements for which
    -- the predicate returns true.
    FilterExpr Expr Expr
  | -- | @FoldExpr step initial list@: fold a list to one value with
    -- a curried two-argument step function, from the left:
    -- @step (step initial first) second ...@.
    FoldExpr Expr Expr Expr
  | -- | A filled circle of the given radius: a picture.
    CircleExpr Expr
  | -- | A filled rectangle of the given width and height: a
    -- picture.
    RectangleExpr Expr Expr
  | -- | @LineExpr x y@: a straight line from the origin to
    -- the point the two numbers name: a picture. The line is
    -- stroked in the color that reaches it, at the core's one
    -- stroke width ('Stroke.Picture.lineStrokeWidth').
    LineExpr Expr Expr
  | -- | @TriangleExpr width height@: a filled isosceles
    -- triangle whose base, of the given width, is centred on
    -- the origin, its apex the given height above: a picture.
    TriangleExpr Expr Expr
  | -- | A text picture: the words the text expression answers
    -- with, drawn as a picture at the core's one text size
    -- ('Stroke.Picture.textFontSize'), centred on the origin.
    TextPictureExpr Expr
  | -- | The empty picture: nothing drawn. The identity of
    -- overlay, and the picture every composition can start
    -- from.
    BlankExpr
  | -- | Memo, as a picture: the mascot is a value like any
    -- shape, so he can be colored, moved, and overlaid.
    MemoExpr
  | -- | @OverlayExpr below above@: two pictures drawn one over
    -- the other, the second on top of the first. Overlay is the
    -- picture monoid's operation (see 'Stroke.Picture.Picture').
    OverlayExpr Expr Expr
  | -- | @ColorExpr color picture@: a picture painted in a
    -- color. The color is an expression like everything else
    -- (ADR 0018): a named color, a color mixed from numbers,
    -- or any expression that answers with a color - so a
    -- color can be computed, named with a @let@, and passed
    -- around, the way a picture can.
    ColorExpr Expr Expr
  | -- | A named palette color, as a value: the leaf the
    -- named-color block parses to. The palette is a fixed
    -- part of the language, so the name is carried by the
    -- node itself.
    NamedColorExpr Color
  | -- | @RgbExpr red green blue@: a color mixed from three
    -- numbers - how much red, how much green, how much blue.
    -- The numbers are kept exactly as written; resolving them
    -- into the range a screen can show is 'Stroke.Picture.colorHex'.
    RgbExpr Expr Expr Expr
  | -- | @MoveExpr picture dx dy@: a picture moved right by
    -- @dx@ and up by @dy@ (the mathematics convention; the
    -- renderer flips the screen axis at the boundary).
    MoveExpr Expr Expr Expr
  | -- | A picture turned counter-clockwise by the given number
    -- of degrees.
    RotateExpr Expr Expr
  | -- | A picture scaled by the given factor.
    ScaleExpr Expr Expr
  | -- | @NoteExpr pitch beats@: a note - the pitch a MIDI
    -- note number (60 is middle C), sounded for the given
    -- number of beats: a sound.
    NoteExpr Expr Expr
  | -- | @RestExpr beats@: silence for the given number of
    -- beats: a sound with no notes in it, only time.
    RestExpr Expr
  | -- | @SequenceExpr first second@: a melody - the second
    -- sound starts when the first ends: a sound.
    SequenceExpr Expr Expr
  | -- | @TogetherExpr first second@: a chord - the two
    -- sounds start together: a sound. Playing together is
    -- the sound monoid's operation, the @<>@ of sounds (see
    -- 'Stroke.Sound.Sound').
    TogetherExpr Expr Expr
  | -- | @TransposeExpr sound semitones@: every pitch of the
    -- sound shifted by the given number of semitones.
    TransposeExpr Expr Expr
  deriving (Eq, Show)
