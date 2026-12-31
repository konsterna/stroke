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
Scratch's purple itself is never used. Beside the logo stand
the three menus, in Scratch's order: first the Settings menu
(ADR 0030) - a gear button with the word Settings, opening a
list of two items: the Language (ADR 0032), with a submenu of
the languages the editor speaks, each named in its own tongue
- English, 日本語, 한국어, 简体中文, 繁體中文 - the standing
one checked, its globe from the shell's one icon family; and
the Color Mode, with a submenu of the two palettes, Default
and High Contrast, the standing one checked, the item and
each palette carrying its icon from the same family, Lucide
(ADR 0030) - then
the File menu
(ADR 0021), modelled on Scratch's screen menu: a menu button
with Lucide's file glyph, the word File, and a caret,
opening a list of exactly the three things a learner can do
with a project - New, Load from your computer, Save to your
computer - and then the Edit menu (ADR 0031): a pencil
button with the word Edit, opening a list of one item, Turbo
Mode, checked while it stands on. The Color Mode restyles the blocks and the
whole chrome as one theme, and it is a shell setting, stored
in the browser and never in the project file, so the same
project opens identically on any machine. The Language is a
shell setting of the same kind: stored in the browser, never
in the project file, and picking one rewords the whole
editor - the menus, the blocks' labels and tooltips, the
categories, the tag sheets - from the language's own table
(ADR 0032), the program itself untouched, since a program
names no word. The console and the error wording stay in
English in every language: they are the core's text, and
their presentation is a separate redesign (issue #88). Turbo Mode is a
shell setting of the other kind: the session's only, stored
nowhere, speeding a run up inside its own tick callback and
painting only the states a frame is due, so a turboed run
reaches the very states the plain run reaches. The modelling is of
structure, idiom, and behaviour; the glyph and the words are
ours, and the bar carries no project title, as the modelled
bar carries none that this phase can honour.

One Scratch furniture piece is absent on purpose, and its seat
is occupied: the comment. Scratch ties a sticky note of free
prose to a block; Stroke ties a **tag** （荷札） - a claim about
the block's answer, in a form the editor checks by evaluating
(ADR 0027, [Tags](tags.md)). The experience follows the model -
Add Tag stands in the block menu where Add Comment stood, and
each tag is a note tied to its block, stacking downward as
more are added, with a header's collapse and remove - but the
note's paper, glyphs, and words are Stroke's own, and there is
no place anywhere in the editor to write prose about a
program: the only annotation is a verified claim. The absence
is the homage's point, not a gap in it.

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
