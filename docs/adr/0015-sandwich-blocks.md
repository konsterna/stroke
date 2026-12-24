# ADR 0015: Container-shaped ("sandwich") blocks for expressions, starting with the lambda

Status: accepted, 2026-12-24. Scope: a prototype on
`stroke_lambda`; extending the shape to further blocks is a
later decision, taken per block.

## Context

Stroke is the antithesis of procedural Scratch, and the homage
is the point (ADR 0006): the layout should read at a glance as
Scratch-like, yet contain no loops and no assignment. Scratch's
most recognizable silhouette is the C-shaped container block -
the loop blocks - which wraps statements inside itself. Stroke
has no statements to wrap, but it has the mirror-image problem:
every block is an expression, and expressions nest sideways, so
a program grows to the right where a Scratch program grows
downward. A deeply nested expression becomes one long pill that
runs off the workspace.

The maintainer's direction, given with this prototype: lean
into the C-block silhouette for the blocks that contain a part
worth reading on its own. An expression lives inside the
container instead of statements, so the shape says "Scratch"
while the contents say the opposite - no loop, no assignment,
just a value inside.

## Decision

- **The lambda wears the sandwich form.** `stroke_lambda` is
  defined in three rows, using only Blockly's block-definition
  surface (the same multi-row layout `stroke_if` and
  `stroke_let` already use): a header row, `fun %1 →`, holding
  the parameter field; the BODY value input on its own row
  beneath the header, so the body sits inside the block's
  outline, indented under the header; and a closing row with
  no fields and no input - a band of the block's own colour
  under the body, the container's bottom arm.
- **Nothing else about the block changes.** Same type, same
  PARAM field, same BODY input name, same output check
  ('Function'), same colour. The serialized form is therefore
  unchanged: saved programs load identically and the core
  parser needed no change. All 47 end-to-end harness checks
  pass unmodified, which is the proof.
- **No renderer or CSS work.** The container look comes from
  row layout alone - the lightest supported route. A drawn
  left spine or bracket was considered and not needed for the
  prototype to read as a container.

## Evidence

Measured in headless Chrome (the real Zelos renderer) on the
assembled site, in workspace units (`getHeightWidth`), before
and after:

Example A, `let f = fun x → (x + 1) × 2 in call f with 21`:

| Block | Pill (before) | Sandwich (after) |
| --- | --- | --- |
| the whole `let` | 450.6 × 128 | 402.3 × 168 |
| the lambda inside it | 318 × 64 | 269.6 × 104 |

Example B, `fun x → call (fun y → x + y) with 3`:

| Block | Pill (before) | Sandwich (after) |
| --- | --- | --- |
| the outer lambda (whole) | 489 × 72 | 392.3 × 152 |
| the inner lambda | 236 × 56 | 187.6 × 96 |

Widths fall by roughly a tenth to a fifth, and the growth
moves to height: each nesting level now costs a row instead of
the full width of everything inside it. An empty lambda
dragged from the toolbox is 127.1 × 80 and shows its socket as
a visible empty mouth under the header, waiting for a body.

## The honest limit

Blockly's connection model has no true C-notch for a value:
a statement input is what gives Scratch's blocks their mouth,
and an expression cannot plug into one. What the row layout
produces is a container *region*, not a notch - the block's
left edge stays the smooth curve of a value pill, the closing
row is a thin band rather than Scratch's chunky bottom arm,
and a sandwich nested inside a wide pill (the apply in
example B) still inherits that pill's width. Within those
limits the reading is the intended one: a header, a drop down
into the body held inside, and a band closing it - the loop
blocks' posture, holding an expression. Whether the remaining
distance matters is a judgment for the maintainer's eye on the
deployed page, and the rollout to `let` and `call` - the other
blocks named when the direction was set - waits for that
judgment.
