# ADR 0018: Color as a value - named colors, rgb mixtures, and the color input

Status: accepted, 2026-12-25. Scope: the `Color` type and its
blocks (the Pictures category), the evaluator's color values,
and the stage's rendering of them. This ADR supersedes the
palette-only clause of [ADR 0017](0017-picture-values.md) -
the clause that made color a named palette and nothing else;
the rest of ADR 0017 (the monoid, the primitives, the stage
canvas) stands.

## Context

ADR 0017 made color a fixed palette carried by the
`stroke_color` block itself: the block held a dropdown of the
eleven names, and the AST node held the chosen `Color`. That
kept the first pictures simple, but it made color the one
thing in the language that was not a value. A color could not
be computed (a sunset cannot darken as a number grows), could
not be named with a `let` and reused, could not sit in a list
or be passed to a function, and could not be mixed - a learner
who wanted a color between blue and green, or the exact teal
of a friend's drawing, had no way to say it. Every other idea
in Stroke composes; color stood outside the composition it
most invites.

The maintainer's direction is the general one: make color a
value, with a block that mixes a color from red, green, and
blue numbers. The palette stays - it is still how a young
learner first says a color - but it becomes one way to make a
color value among two, not a separate mechanism.

## Decision

- **Color is a first-class value.** The evaluator gains a
  `VColor` value kind (`KindColor` in refusals), so a color
  can be the answer of a whole program, the value of a `let`,
  an element of a list, or a function's argument and answer -
  everything a number or a picture already could be. The
  console shows a color value the way a learner would say it:
  a named color by its name (`Teal`), a mixed color as the
  hex it resolves to (`#3FA7C4`), since a mixture has no name
  to show.
- **`Color` gains one constructor: `Rgb`, three exact
  numbers.** A mixture's red, green, and blue are the
  language's own `Rational`s, stored exactly as written -
  300 stays 300 in the value, and a third stays a third.
  Resolution happens once, in `colorHex`, the core's one
  canonical rendering: each component is rounded to the
  nearest whole number and clamped to 0-255 there, and
  nowhere else. This is the boundary discipline the codebase
  already keeps for drawing (an SVG attribute is approximate;
  the value never is), applied to color.
- **Equality compares colors as written, not as resolved.**
  `Rgb 300 0 0` and `Rgb 255 0 0` draw the same red but are
  different values, the way 1/3 and a long decimal are
  different numbers that draw alike. Flattening carries the
  stored color down to the leaves unchanged, so picture
  equality - sameness of drawing - compares mixtures by their
  exact components. The picture monoid laws are untouched by
  all of this: overlay and the empty picture never look inside
  a color, and the law suite's color generator now mixes
  named and rgb colors to prove it.
- **Two blocks make colors; one block spends them.**
  `stroke_named_color` is a pill holding only the palette
  dropdown - the swatch-and-name labels, the serialized names,
  and the parser's field check move with it, unchanged.
  `stroke_rgb` is a pill of three number inputs (`rgb` with
  shadows 255, 0, 0, so it drags out as red). Both carry the
  `Color` connection check. `stroke_color` changes shape: its
  COLOR is an *input* asking for the `Color` check - the
  first row inside its sandwich, the picture under it - and
  the toolbox entry arrives with a shadow named color (red,
  the old dropdown's default) already in it, so a freshly
  dragged-out color block still paints at once. The AST
  follows: `ColorExpr` takes a color expression and a picture
  expression; `NamedColorExpr` is the palette leaf;
  `RgbExpr` takes the three component expressions, so a
  component can itself be computed (`30 + 34` paints as 64).
- **The migration is safe because no save/load format exists
  yet.** `stroke_color`'s serialized shape changes - a COLOR
  field becomes a COLOR input - and workspaces written by the
  old editor would not parse under the new one. There are no
  saved workspaces to break: project files are a later phase
  (ADR 0005), and the demo's workspace lives only in the
  page. The rename-and-reshape freedom this phase enjoys is
  exactly the freedom that ends when the file format lands,
  which is why the change is made now, in one step, rather
  than shimmed.

## Consequences

The block set's rule - every expression form has exactly one
block, identical across editor, parser, and evaluator - now
covers colors: three AST forms (`NamedColorExpr`, `RgbExpr`,
`ColorExpr`) and three blocks. The SPEC's block catalogue and
its Pictures section record colors as values. The palette's
shades stay canonical in the core's `colorHex`, with the
editor's dropdown table still a mirror of it. What a learner
can now say that they could not before: a color computed from
a number (a sky that darkens), a list of colors mapped over a
list of shapes, a house style named once with a `let` and
painted everywhere. Free color choice arrived without sliders
or hex fields - a mixture is three numbers, written with the
number blocks a learner already has, which keeps the AST
language-independent (ADR 0007): a color is node kinds and
numbers, never label text.
