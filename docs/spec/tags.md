# Tags

Part of the [Stroke design specification](../SPEC.md) - the
annotation the editor offers, filed here as its own document.
The decision and its reasoning are ADR 0027.

A tag is a claim tied to a block, stated in a form the editor
can check: where Scratch's sticky note holds free prose about
a block, a Stroke tag holds a claim about the block's answer,
and the editor checks it by evaluating, every time the
workspace changes. Stroke has tags and not notes - there is
no prose annotation anywhere in the editor, deliberately:
the lesson is "do not explain in words; verify it".

A block carries a **list** of tags. Each tag is one of two
claims:

- A **value tag**, on any expression: "the answer is
  \<expected\>".
- An **example tag**, on a function: "for \<argument\>, the
  answer is \<expected\>". The argument is the function's
  **first** argument only - functions are curried, so one
  argument is a complete claim about one call. A function
  naturally earns several example tags (3 → 6, 5 → 10, 0 → 0),
  each checked on its own.

The argument and the expected answer are literals, written
the way the learner writes values: numbers (exact, as
everywhere in Stroke), text in quotes, `true` and `false`,
and lists of those in brackets.

A tag is **metadata on its block**, never part of the
program: it rides in the block's serialization data, so it
is saved and loaded with the project (the project format is
unchanged) and the program parses and evaluates exactly as
it would with no tags at all. Checking answers one of three
outcomes:

- **Holds** - the answer is the claimed one.
- **Does not hold** - the note shows the actual answer
  beside the claim: "you said 7; the answer is 9".
- **Cannot check** - with the reason in words: the tag
  itself does not read, the block's program does not parse
  or itself refuses, the answer is of a kind a literal
  cannot claim (a picture, a sound, a function, an event, a
  color), or a "for" tag stands on a block whose answer is
  not a function.

A tag that does not hold, or cannot be checked, is shown as
exactly that - a claim about the program that the program
does not bear out. It never blocks, errors, or changes the
program or the console's readout; the states live on the
tags themselves.

A tag is added from its block's right-click menu - **Add
Tag**, in the seat the comment item held in Scratch - and
the block's tags present as one sheet tied to the block,
the way a comment is tied in Scratch: a single sheet of
paper per block, tied on by a straight rope drawn from the
block's edge to the sheet's edge, so the association reads
even when the sheet stands well away from its block. The
tags are rows in the sheet, listed downward in their order;
Add Tag appends a row, creating the sheet if the block had
none, and the sheet grows downward as rows are added. The
sheet wears Scratch's comment form - a rectangle with a
fine border, a header band across the top in a deeper tone
of the sheet's own colour (the collapse triangle at its
left, the close at its right), the rows below, and a
resize grip at the bottom-right - in Stroke's own colours
and glyphs, not Scratch's yellow. The band is the sheet's
handle: dragging it moves the sheet, the rope following,
and where a sheet is left is saved with the block's tags.
Collapsing folds the whole sheet to its band; the band's
close takes every tag on the block at once. Each row shows
its tag's claim and verdict, with the tag's state as a chip
- glyph, colour, and words together, never colour alone -
and its own remove. Clicking a row opens its editor in the
row: the claim as a sentence with two blanks, "for [3], the
answer is [6]", with an empty "for" tagging the block's own
answer.

Any expression block may carry tags. The blocks that may
not are the ones that are not expressions: the activity
frame, match cases and patterns, and the containers'
scaffolding blocks.

Deferred, by decision (ADR 0027): property tags ("the
answer is always ..."), expectations over pictures and
sounds, tags on the activity frame (claims about a run, in
the runner's vocabulary), and example tags giving more than
the first argument.
