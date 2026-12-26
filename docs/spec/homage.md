# Homage boundary

Part of the [Stroke design specification](../SPEC.md).

The homage takes Scratch's conventions - three-pane layout
(palette left, workspace center, stage top-right at 4:3, character
list bottom-right), color-coded categories, block shape grammar
(pill = value, hexagon = predicate, notched = stackable, with the
roles inverted so pills are the main body), snap sounds, a mascot -
and creates every asset originally. One shape bends the grammar
on purpose: a block that contains a part worth reading on its
own wears Scratch's container silhouette - a header row, the
part on its own row inside, and a closing row - with an
expression inside instead of statements, so the homage reads
at a glance while no loop and no assignment exists anywhere in
it (ADR 0015). The reason is the growth axis. In Scratch the
downward axis belongs to the statement stack; Stroke has no
statements, and its only "one thing after another" is function
composition, so the downward axis belongs to composition, and
composed expressions stack downward in container rows instead
of nesting sideways. The container is the default for anything
beyond the basically trivial - so far the lambda, let, call,
overlay, the picture transforms (color, move, turn, scale),
the higher-order list blocks (map, filter, fold), and the
sound blocks that compose (sequence, together, transpose) - while
leaves and small operator pills (literals, name
references, the picture leaves, arithmetic, comparison) stay
compact. The yardstick is the composition length and depth a
block is expected to carry, and the choice is made per block
type at design time: a block's shape is fixed by its
definition and never switches at runtime. The accent color inverts the
Scratch Cat's orange to its complement, teal, which is Memo's
color. Category colors echo Scratch's mapping at a shifted hue, and
categories are semantic: Values, Pictures, Sound, Functions, Lists,
Choice, Effects. No Scratch name, logo, artwork, sprite, or sound
is used. Every asset carries recorded provenance (ADR 0006).

Above the panes sits a toolbar in the place Scratch's own bar
sits (ADR 0016): at its left the logo - an original brush-ring
mark, with the wordmark as live text - and at its right a build
stamp naming the release and the commit the page was built
from, so the build's freshness is visible at a glance. The
bar's ground is the complement of Scratch's purple, #ADD65C;
Scratch's purple itself is never used. Beside the logo stands
the File menu (ADR 0021), modelled on Scratch's screen menu:
a menu button with an original document glyph, the word File,
and a caret, opening a list of exactly the three things a
learner can do with a project - New, Load from your computer,
Save to your computer. The modelling is of structure, idiom,
and behaviour; the glyph and the words are ours, and the bar
carries no other menus and no project title, as the modelled
bar carries none that this phase can honour.

The layout adapts to narrow screens (a viewport at most 720 px
wide). The stage becomes a strip across the top, with the console
beside Memo; the workspace fills the rest of the screen; and the
palette stops standing open. A Blocks button opens it as a sheet
over the workspace - category strip and flyout together - and the
sheet closes when a block is dragged out of it, when the backdrop
behind it is tapped, or when the button is pressed again. Widening
the viewport past the breakpoint restores the standing palette.
The switch never re-injects the editor, so the program in the
workspace is untouched by it.

The mascot is a turtle named Memo (ADR 0001). Poses are Picture
values returned by functions, never costumes on a mutable sprite;
speech is a text Picture. Memo's signature sound is the shell knock
"tok", used both for block snap and for Memo's replies in tutorials:
turtles are near-silent, so Memo does not have a cry. All sounds are
synthesized originally with Web Audio.
