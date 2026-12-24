# ADR 0015: Container-shaped ("sandwich") blocks for expressions, starting with the lambda

Status: accepted, 2026-12-24; amended 2026-12-25 (the
amendment at the end states the general principle and the
shape policy, and extends the shape under it). Scope:
`stroke_lambda` first, as a prototype; then, on the
maintainer's approval of the deployed lambda, `stroke_let`
and `stroke_apply`; and, under the amendment's policy, the
picture blocks `stroke_color`, `stroke_move`, `stroke_rotate`,
`stroke_scale`, and `stroke_overlay`; and the list blocks
`stroke_map`, `stroke_filter`, and `stroke_fold`.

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

## Amendment, 2026-12-25: the principle, and the shape policy

The prototype and the rollout above were decided shape by
shape. The maintainer has since stated the principle they
were instances of, and it is recorded here as the rule that
governs block shapes generally.

**The principle.** In Scratch, what grows downward is the
procedure: statements stack one under another, in the order
they run. Stroke has no procedures - nothing in the language
is a statement, and nothing runs in stack order. The one
"one thing after another" Stroke does have is function
composition: a value passed through a function, whose answer
is passed through another. So the downward axis that in
Scratch belongs to the statement stack is given in Stroke
to composition. A composed expression stacks downward,
container row under container row, instead of nesting
sideways into one widening pill. The lambda, `let`, and
`call` sandwiches above are instances; so are this
amendment's extensions.

**The policy.** The container shape is the default for
anything beyond the basically trivial. Leaves and small
operator pills stay compact: the literals, name references,
the picture leaves (`stroke_circle`, `stroke_rectangle`,
`stroke_blank`, `stroke_memo`), and the small operators
(arithmetic, comparison, logic, `not`). The yardstick for
the judgment is the composition length and depth the block
is expected to carry: a block whose insides are expected to
be whole composed expressions wears the container; a block
whose insides are a number, a name, or one small operation
stays a pill. And the choice is made once, per block type,
at design time: a Blockly block's shape is fixed by its type
definition, so there is no runtime shape-switching and none
is wanted - a future block design applies the policy when
the block is designed, not when a program happens to grow.

**The extensions under the policy.** The four picture
transforms - `stroke_color`, `stroke_move`, `stroke_rotate`,
`stroke_scale` - are functions from picture to picture, so
nesting them is composition itself, and each now wears the
container: a header row carrying the verb and its own small
inputs (the color dropdown; the degrees; the factor), the
picture on its own row inside, and a closing row. The move
is the one variation: its two numbers would not share a
header row - with external inputs the renderer gives every
input a row of its own, and a second number asked to share
the header wraps under the first, comma and all, as the
first sandwich build of it showed - so they take a labelled
row each (`move right %1`, then `up %1`) above the picture.
`stroke_overlay` wears it too: the first
picture on its own row inside, a second row led by `over`
carrying the second picture - the let's `in` row, one
category over - and a closing row, so "A over B" reads
downward. As with every sandwich before them, only the rows
changed: types, fields, input names, and output checks are
the pills', saved programs and the core parser are
untouched, and all 71 harness checks pass unmodified.

Measured in headless Chrome on the assembled site, in
workspace units, the transform chain `move (turn (scale
(circle)))` before and after:

| Block | Pill (before) | Sandwich (after) |
| --- | --- | --- |
| the whole `move` | 642 × 72 | 385.3 × 216 |
| the `turn` inside it | 424 × 64 | 327.6 × 112 |
| the `scale` inside it | 262 × 56 | 177.6 × 104 |
| the circle inside it | 114 × 48 | 114 × 48 |

The width falls by two fifths, and each nesting level now
costs rows instead of the full width of everything inside
it; the circle, a leaf, is unchanged, as the policy says it
should be. The height triples - the same exchange the limits
section records, paid on purpose: composition is Stroke's
downward growth, and this chain is three compositions deep.

The higher-order list blocks followed on the same day, under
the same policy: `stroke_map` and `stroke_filter` each hold a
whole function - a composed expression in the making - so
each is now a header row (`map`, `filter`), the function on
its own row inside, a row led by `over` carrying the list,
and a closing row, mirroring the overlay's two-picture
reading one category over. `stroke_fold` carries three
parts, so it takes one row more: `fold`, the step inside, a
row led by `over` carrying the list, a row led by `from`
carrying the starting value, and the closing row - the first
five-row block, which is why the definition type in `defs.ts`
grew `message4`/`args4`, as it grew `message3`/`args3` for
the `let` and `call` rollout. Types, input names (FUN, LIST,
START), and output checks are the pills' throughout, so
saved programs and the core parser are untouched, and the
harness passes unmodified.
