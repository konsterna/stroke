# ADR 0015: Container-shaped ("sandwich") blocks for expressions, starting with the lambda

Status: accepted, 2026-12-24. Scope: `stroke_lambda` first,
as a prototype; then, on the maintainer's approval of the
deployed lambda, `stroke_let` and `stroke_apply`. Extending
the shape to any further block is still a per-block decision.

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
- **The rollout: `let` and `call` wear it too.** Each split
  keeps the block's reading across its rows. The let's: a
  header row, `let <name> =`, holding the name field; the
  VALUE input on its own row inside - the value is the part
  worth reading on its own, and it can be a whole lambda; a
  body row led by `in`, with the BODY input beside it; and
  the closing row. The apply's: a header row carrying just
  `call`; the FUN input on its own row inside - a container
  nested in a one-line pill was the widest shape the editor
  made; an argument row led by `with`, with the ARG input
  beside it; and the closing row. Same types, fields, input
  names, output checks, and colour as the pills, so saved
  programs and the core parser are untouched again - the 47
  harness checks pass unmodified, and the core suite stays
  at 95 examples. The one supporting change: the definition
  type in `defs.ts` grew `message3`/`args3`, because these
  blocks need a fourth row where the lambda needed three.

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

The same two examples re-measured after the rollout, whole
program only, across the three eras:

| Example | Pill | Lambda sandwich | Lambda, let, and call sandwich |
| --- | --- | --- | --- |
| A: the whole `let` | 450.6 × 128 | 402.3 × 168 | 327.3 × 296 |
| B: the whole outer lambda | 489 × 72 | 392.3 × 152 | 302.9 × 240 |

Widths fall by about another fifth in both examples. The
lambda parts measure identically in the two sandwich eras
(269.6 × 104 in A; the inner lambda 187.6 × 96 in B), as
they must: only the containers around them changed. Height
is the other side of the exchange, and with all three
containers it is no longer small: example A's program stands
296 tall against the pill's 128.

## The honest limit

Blockly's connection model has no true C-notch for a value:
a statement input is what gives Scratch's blocks their mouth,
and an expression cannot plug into one. What the row layout
produces is a container *region*, not a notch - the block's
left edge stays the smooth curve of a value pill, the closing
row is a thin band rather than Scratch's chunky bottom arm,
and a sandwich nested inside a wide pill (the apply in
example B) still inherits that pill's width - the rollout
retired that case for `call`, the widest offender. Within
those limits the reading is the intended one: a header, a
drop down into the body held inside, and a band closing it -
the loop blocks' posture, holding an expression. The
maintainer's eye on the deployed lambda approved the shape,
and the rollout to `let` and `call` followed.

The rollout adds limits of its own, recorded as plainly:

- **A call with small contents reads hollow.** The container
  is sized by its widest row, so a one-letter function and a
  two-digit number leave most of their rows empty inside it,
  where the pill hugged them. Example A shows it: the `call`
  holding `f` and `21` is mostly empty teal. The shape pays
  off exactly when the function is a container itself, as in
  example B, and costs room when it is not.
- **The let's `in` floats at its body's mid-height.** The
  word leads the body row, and the row is as tall as the
  body, so with a sandwiched body the label sits vertically
  centered beside it instead of at its top, where text `in`
  would lead. It stays unambiguous - no other reading is
  available - but it is the one label that does not sit on a
  header row of its own block.
- **Height is the price, and it compounds.** Each container
  adds its header and closing rows, so a program using all
  three more than doubles the pill's height (example A: 296
  against 128). Deep programs scroll down instead of right.
  That is the intended exchange - downward is how Scratch
  programs grow, and how text code grows - and its size is
  recorded here rather than discovered later.
