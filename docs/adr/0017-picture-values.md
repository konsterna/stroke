# ADR 0017: Picture as a value - the monoid, the palette, and the stage canvas

Status: accepted, 2026-12-25. The palette-only clause -
color as a named palette and nothing else - is superseded
by [ADR 0018](0018-color-as-a-value.md); the rest of this
ADR stands. Scope: 0.3.0 phase 1 - the `Picture` value in
the core, its blocks (the Pictures category), and the stage
rendering in the web shell.

## Context

Until this change Stroke could only calculate: a program's
value was a number, a text, a boolean, a list, or a function,
and the stage showed it as text in the console. The curriculum
(docs/SPEC.md) puts pictures second - "pictures as values:
compose with `<>`, transform with functions" - because a
drawing is the first thing a learner can compose and *see*.
The SPEC already fixed the shape of the idea (a Picture is a
value; the Draw monad later accumulates pictures by the same
`<>`); this ADR records the concrete choices the phase made
inside that shape.

## Decision

- **The primitives are a filled circle, a filled rectangle,
  and the empty picture.** Each shape is centred on the
  origin; position is never a shape's own property, only a
  transform's. Lines, polygons, and text wait for later
  phases: a line needs endpoints (a second coordinate idea),
  a polygon needs a list of points (lists of pairs are not in
  the language yet), and text-as-picture belongs with the
  speech the SPEC assigns to Memo's tutorials. Two shapes and
  the empty picture already teach the whole algebra -
  composition, color, transforms - and a later phase adds
  primitives without touching it.
- **Composition is a monoid, stated as one.** `Overlay`
  (later on top of earlier) is `Picture`'s `Semigroup`
  operation and the empty picture its `Monoid` identity. Two
  pictures are equal when they are the same *drawing*:
  `flattenPicture` pushes colors and transforms down onto
  the leaves and lists them in drawing order, and the `Eq`
  instance compares flattenings. That is what makes the
  monoid laws true as QuickCheck states them - `(a <> b) <> c`
  and `a <> (b <> c)` are different trees but the same
  drawing. Program-level `=` on pictures uses the same
  equality.
- **Color is a named palette, not a number.** `Color` is an
  ADT of eleven names - red, orange, yellow, green, blue,
  purple, pink, brown, black, white, and Memo's teal - and the
  color block is a dropdown of exactly those names. A color
  applies to a picture subtree; a color nearer the shape
  wins. `colorHex` in the core gives each name its one
  canonical rendering (red #E74C3C, orange #E67E22, yellow
  #F1C40F, green #2ECC71, blue #3498DB, purple #9B59B6, pink
  #F472B6, brown #A0522D, black #222222, white #FFFFFF, teal
  #2AA198), so every renderer draws the same red. A shape no
  color reaches is drawn in the default color, Memo's teal.
  Free color choice (RGB sliders, hex fields) is rejected
  for this phase: a named palette is sayable by an
  eight-year-old, keeps programs readable aloud, and keeps
  the AST language-independent (ADR 0007) - a color is a node
  kind, never a label.
- **Transforms are picture-to-picture structure**:
  `Translated` (right, up), `Rotated` (counter-clockwise
  degrees), `Scaled` (one uniform factor). The core speaks
  the mathematics convention throughout: origin at the
  centre, y up, turns counter-clockwise.
- **The stage renders a picture value as SVG.** The canvas is
  a fixed logical viewBox, `-100 -75 200 150` - x from -100 to
  100, y from -75 to 75, the stage's own 4:3 - with the origin
  at its centre. The y-axis flip lives in the renderer alone,
  at the boundary: a move up renders as `translate(dx -dy)`,
  a counter-clockwise turn as `rotate(-d)`. SVG paints in
  document order, which is the core's drawing order, so
  overlay needs no z machinery; colors render as inherited
  fills, the fill nearest the shape painting it, exactly the
  core's rule. A non-positive radius or side draws nothing -
  the core keeps such pictures as values (a computed size may
  cross zero), and the refusal to draw them is the renderer's.
  Non-picture values keep the console-only behaviour they
  always had; a picture is also named in the console, as
  `= <picture>`, like any value. Memo stays on stage as the
  host beside the canvas.
- **Memo is a picture.** The `stroke_memo` block is a leaf of
  the drawing: the shell's one Memo artwork, shared between
  his host portrait and the leaf (a group that moves and
  scales the same shapes onto the canvas, drawn 80 by 60
  units). He fits the design without force - he was always a
  value, never a sprite (ADR 0001) - so the block is in this
  phase, not deferred.
- **The Pictures category wears hue 310**, a magenta-pink:
  Scratch's looks category is a purple, and the homage echoes
  the mapping at a shifted hue (ADR 0006); Binding holds the
  violet at 270 and Lists the red at 345, so Pictures takes
  the unused hue between them. Every picture block's output
  and every picture input carries the `Picture` connection
  check, so pictures only connect where a picture fits.

## Consequences

Every expression form in the core still has exactly one
block, and the block set stays identical across the editor,
the parser, and the evaluator; the SPEC's implemented-block
list and its Pictures section record the new forms. The Draw
monad, when it arrives, accumulates by this same monoid -
the teaching bridge in the SPEC (`do { tell a; tell b }` is
`a <> b`) is now a fact about a type that exists. One visual
consequence is recorded honestly: the stage box grows taller
than its 4:3 when a picture is showing, because the canvas,
Memo's portrait, and the console stack inside it; the canvas
itself keeps the 4:3 logical space. Whether the stage layout
should instead bound the canvas is a layout question for a
later phase, not a semantics one.
