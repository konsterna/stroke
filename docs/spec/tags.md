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

A block carries a **list** of tags. Each tag is one of three
claims, and stands on its row as notation - a lead word in
bold, its bindings in parentheses, a drawn arrow, and the
claimed answer:

- A **value tag**, on any expression: the answer alone -
  "6". It claims what the block's expression answers.
- An **example tag**, on a function: "**for** (x = 3, y = 4)
  → 7". It gives the function its arguments - any number of
  them, each a name = value pair, applied one at a time
  through the currying - and claims the answer. A function
  naturally earns several example tags (3 → 6, 5 → 10,
  0 → 0), each checked on its own. The names are for reading
  and for the editor's completion: checking is positional,
  and the row shows the function's current parameter names,
  so a name the function has outgrown is quietly superseded
  on the row while the check never notices.
- An **activity tag**, on the activity frame: "**after**
  (tick 2) → 2". It claims what the run's model becomes
  after a short script of events, starting from the frame's
  own init - which the learner never writes in the tag. The
  events are the runner's vocabulary at literal size: a
  tick of so many seconds, a click at a point. A tick of
  *n* seconds is the clock's own ticks arriving one by one,
  *n* × 30 of them; a tick that does not land on a whole
  number of the clock's steps cannot be delivered, and the
  tag cannot be checked. An intermediate state is a second
  tag with a shorter script. A value tag on the frame is
  the same claim with an empty script - the starting model.

The arguments, the events' numbers, and the expected answer
are literals, written the way the learner writes values:
numbers (exact, as everywhere in Stroke), text in quotes,
`true` and `false`, a color by its name (`Red`, `Teal` -
a color is a value with a name and an equality), and lists
of those in brackets. A picture or a sound has no written
form here, so no tag can claim one.

A tag is **metadata on its block**, never part of the
program: it rides in the block's serialization data, so it
is saved and loaded with the project (the project format is
unchanged) and the program parses and evaluates exactly as
it would with no tags at all. Checking answers one of three
outcomes:

- **Holds** - the answer is the claimed one; the row is
  the claim alone, its check mark the whole verdict.
- **Does not hold** - the row corrects itself in the
  claim: the claimed answer struck through, the actual
  answer standing after it in bold red.
- **Cannot check** - with the reason in words under the
  claim: the tag
  itself does not read, the block's program does not parse
  or itself refuses, the answer is of a kind a literal
  cannot claim (a picture, a sound, a function, an event),
  a "for" tag stands on a block whose answer is not a
  function - or stops being one partway through its givens -
  a tag's form does not fit its block (an example tag on
  the frame, an activity tag on an expression), or a tick
  lands between the clock's steps.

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
its tag's claim, with the tag's state as a chip - glyph and
colour - and the claim itself carrying a miss in words,
never colour alone -
and its own remove. The claim on the row is notation, not
a sentence: the lead in bold, the bindings in parentheses,
then a small arrow drawn in the sheet's faded colour - a
mark, not the two characters "->" - kept restrained, the
sheet being a side note that must never out-shout the
blocks. A value tag's row is its answer alone.

Clicking a row opens its editor in the row: the claim laid
out as the notation it will stand as. An example tag's
editor holds a row per given - a name blank and a value
blank - with a button for another input; the name blanks
complete from the target function's parameter names, in
order. An activity tag's editor holds a row per event - a
tick with its seconds, a click with its two coordinates.
The answer blank adapts to the kind of the target's actual
answer, which the check already knows: a true/false switch
for a boolean, a picker over the named colors for a color,
a plain blank for the rest. The blanks wear the blocks' own
field dress - the white, rounded fields the editor draws
on the blocks themselves - and the editor stands as tall
as what it holds, measured from the form itself, so its
Done button is never clipped. Rows left empty are left out
when the edit is done, so a tag whose givens are all
cleared is the value tag it reads as.

Any expression block may carry tags, and the activity
frame may - its tags are the activity claims above. The
blocks that may not are the ones that are neither:
match cases and patterns, and the containers' scaffolding
blocks.

Deferred, by decision (ADR 0027): property tags ("the
answer is always ...") and expectations over pictures and
sounds.
