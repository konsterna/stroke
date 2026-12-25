# ADR 0019: Three more picture leaves - the stroked line, the triangle, and text

Status: accepted, 2026-12-25. Scope: 0.3.0 phase 2 - three new
leaves of `Picture` (a line, a triangle, a text picture), their
blocks, and their rendering on the stage. This ADR extends
[ADR 0017](0017-picture-values.md), which deferred lines,
polygons, and text to a later phase; that phase is this one.

## Context

Phase 1 (ADR 0017) shipped a filled circle, a filled rectangle,
and the empty picture - enough to teach the whole algebra of
pictures, but not enough to draw much: no straight edge, no
roof, no caption. ADR 0017 named the blockers as it deferred
them: a line needs endpoints (a second coordinate idea), a
polygon needs a list of points, and text belonged with speech.
Working with the phase-1 editor showed the three can each be
had without those costs: a line needs only one point when it
starts at the origin, the first polygon a learner reaches for
is a triangle with two numbers in it, and a text picture needs
no speech machinery at all - the words are the drawing.

## Decision

- **A line runs from the origin to a point.** `Line x y` is a
  segment from (0, 0) to (x, y); position comes from the move
  transform, as with every shape. A line has no inside, so it
  is *stroked, not filled*: the color that reaches it is its
  stroke color, and it is drawn at one fixed width,
  `lineStrokeWidth` = 3 logical units, with round caps. The
  width is a named constant in the core (`Stroke.Picture`),
  the one place the core and the renderer agree on it; a line
  block takes no width of its own. A line to (0, 0) has no
  length and draws nothing.
- **A triangle is filled, base and height.** `Triangle w h` is
  an isosceles triangle whose base, of width `w`, is centred
  on the origin, its apex `h` above the base's centre - the
  same centred-on-the-origin discipline as the rectangle, so
  the three shapes compose predictably. A non-positive width
  or height draws nothing, the rule the circle and rectangle
  already follow.
- **A text picture is the words.** `TextPicture` carries a
  text value - any expression that answers with text, so the
  words can be computed and named like everything else. The
  renderer draws them as an SVG text element centred on the
  origin (text-anchor middle, dominant-baseline central) at
  one fixed size, `textFontSize` = 16 logical units tall, in
  the shell's rounded font stack; the color that reaches the
  text is its fill. One fixed size, like the line's one fixed
  width: captions are the job, and sizing them is a later
  refinement.
- **Text is never mirrored.** The renderer's y-flip is
  per-coordinate - an endpoint's `y` is negated, a move's `dy`
  is negated, a turn's degrees are negated - and never a
  negative scale on a group. A text element therefore sits in
  an unmirrored coordinate system and its glyphs read the
  right way round. The harness pins this: it reads the text
  element's content and attributes, and checks that no
  transform containing a negative scale appears in a text
  picture's drawing.

## Consequences

The leaf set is now circle, rectangle, line, triangle, text,
and Memo. Flattening, equality, and the monoid laws cover the
new leaves - the law suite's generated pictures include them -
and program-level `=` on pictures compares them by their
drawings, as before. The renderer carries the reaching color
through its recursion now (a line's stroke and a text's fill
cannot be read off a group fill), while the filled shapes
keep the inherited group fill they always had. A general
polygon still waits for lists of points, and per-shape stroke
widths and text sizes wait until a lesson needs them; each
arrives, if it arrives, as its own decision.
