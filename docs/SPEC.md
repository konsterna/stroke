# Stroke - Design Specification

**Mission: learn functional programming by playing, and learn by
reading the code.** Stroke teaches on two surfaces at once: the
product teaches functional programming through play, and the source
code is itself teaching material - a reader who opens this
repository to learn functional Haskell should learn from reading it.

Status: canonical. This document is the single source of truth for
what Stroke is. Decisions and their reasoning are recorded in
[adr/](adr/README.md); working rules are in
[../AGENTS.md](../AGENTS.md). If any other document, memo, or chat
disagrees with this specification, this specification wins.

Decided 2026-12-23 unless an ADR says otherwise.

## Thesis

Stroke is a block programming language for education, for ages 8-16,
with the same fun as Scratch - snapping blocks, immediate preview,
pictures, animation, games, make something and watch it run - and
the opposite teaching order. It is an antithesis to Scratch as the
de facto beginner standard, and the antithesis is the order in which
ideas are taught:

- The first idea is not a sequence of commands but values and
  expressions.
- Repetition is met as `map`, patterns, and recursion before any
  notion of looping - and looping itself never arrives.
- Sequence appears last, and only inside monads, where it means
  dependency between effects.

Reasoning about programs is the means, never a reason to remove
fun. The fun is a requirement, on equal footing with the semantics.

## The antithesis, point by point

| Scratch | Stroke |
| --- | --- |
| Stacked command blocks; sequential execution is the medium | Every block is an expression; nesting is the medium. Stacking exists only inside `do`, as sugar for `>>=` chains |
| A sprite is a mutable object that owns scripts | No objects. Values and functions only. What is drawn is a Picture value |
| Hat blocks (when flag clicked, when I receive) scattered across sprites, running in parallel | One entry point, `main`. Events are data (an ADT) delivered to a single `update` function |
| Variables are global or per-sprite, hidden, and rewritten by assignment | Binding is `let` and `<-` only, and immutable. No rebinding, no shadowing in the same scope (MVP). There is no `set` block |
| Loop blocks (forever, repeat) | No loops. `map` / `filter` / `fold` and recursion |
| Types are invisible and dynamic; you find out by running | The type decides the connector shape and color. A block that does not fit does not physically connect |
| State hides in the screen and in variables | State is explicit in types: an argument and a result of `update :: Event -> Model -> Model` |
| Effects can happen anywhere | Effects are confined to monad types. The pure layer has none. IO exists only at the edge, in `main` |
| Blocks are not a bridge to text code | Blocks and Haskell-like text are two views of one program, kept equivalent. The canonical AST is JSON: writable by AI, readable by humans, checkable by machines |
| Execution runs one way and cannot be rewound | Programs are pure, so runs are reproducible: replay and time travel over an event sequence are possible in principle |

## Program skeleton (forced shape)

Every activity has exactly this shape:

```haskell
data Model = ...
data Event = ...

init   :: Model
update :: Event -> Model -> Model
view   :: Model -> Picture

main :: IO ()
main = runActivity init update view
```

- There are no hat blocks. Events are defined as an algebraic data
  type and received in `update` by pattern matching (a `case`).
- Animation is a function of time, e.g.
  `animationOf :: (Double -> Picture)`.
- Because `update` and `view` are pure, a run is a fold over an
  event list: replay, rewind, and time travel need no extra
  machinery.

## Two layers

### 1. Pure layer

Expression blocks only: numbers, booleans, text, lists, pictures,
lambda, `if` as an expression, `let`, `case` / pattern matching,
recursion, and higher-order functions. The live value of every block
is shown under it. Nothing in this layer performs an effect.
Boolean combination (`and`, `or`) is short-circuiting: the right
operand is not evaluated when the left one already decides the
answer, so an error on the side that cannot change the answer is
never reported.

### Pictures

A picture is a value (ADR 0017). It is built from a filled
circle, a filled rectangle, and the empty picture - each shape
centred on the origin - and composed with overlay: the picture
monoid, whose operation draws the later picture on top of the
earlier one and whose identity is the empty picture. Two
pictures are equal when they are the same drawing: flattened
to their leaves, in drawing order, with colors and transforms
pushed down onto the shapes they wrap. A color is one of
eleven named palette colors, applied to a whole picture
subtree (the color nearest a shape paints it; a shape no
color reaches is drawn in Memo's teal, the default). The
transforms are functions from picture to picture: move (right,
up), turn (counter-clockwise, in degrees), scale (one uniform
factor). Coordinates are the mathematics convention - origin
at the centre of the stage, y up - and the stage renders a
picture value as SVG on a fixed logical canvas, x from -100
to 100 and y from -75 to 75, flipping the y axis at the
rendering boundary only. Memo himself is a picture: a leaf of
the drawing, colorable and movable like any shape. Lines,
polygons, and text pictures are later phases.

### 2. Monad layer

Blocks stack only inside `do`, and stacking is sugar for `>>=`
chains. Binding with `<-` is immutable binding, not assignment.

- **Draw** - a Writer monad: `Draw a = Writer Picture a`. Each line
  of a `do` block tells a Picture; accumulation is `<>`, later
  pictures on top of earlier ones. There is no pen position and no
  other hidden state. The teaching bridge is exact:
  `do { tell a; tell b }` is `a <> b`, so the first monad collapses
  to the monoid the learner already knows from the pure layer.
- **IO** - browser-contained only: print and read a line in a
  console pane, time, randomness, saving and loading files. No real
  operating-system IO.
- **Maybe and State** - pure monads, used to teach short-circuiting
  and explicit state passing.
- Explicit `>>=`, `>>`, `return` / `pure`, `fmap`, and `<*>` live
  in an advanced toolbox. ApplicativeDo is out of MVP scope.
- A pure value enters a `do` block only through `let` or `return`.

### Sound

Sound is a first-class value like Picture, with two compositions:
parallel (a chord, `<>`) and sequential (a melody). Composing sounds
is pure; playing a sound is an effect and lives in the monad layer.

## Guardrails - do not slide back into procedural

These are specification, not style:

- No `set` (assignment) block, ever.
- No loop blocks, no broadcast/message blocks, no hat blocks.
- Every line of a `do` block is an `m a` expression; pure values
  enter through `let` or `return` only.
- No hidden state anywhere: no pen position, no global variables,
  no mutable sprites.
- Polymorphism is the known hard problem (the element type of `map`
  is fixed by what connects to it). The MVP is monomorphic: lists of
  one element type first.

## Curriculum order

This order is the product. Later stages never quietly reintroduce
what earlier stages excluded.

1. **Values and expressions.** Nesting blocks, with the live value
   shown under each block.
2. **Pictures as values.** Compose with `<>`, transform with
   functions. No stage state.
3. **Own functions, then lists** with `map` / `filter` / `fold`.
   Recursion presented as pattern cases.
4. **Animation and interaction.** Animation as a function of time;
   interaction as `update :: Event -> Model -> Model`.
5. **Effects last.** `do` and monads: Draw first, then IO. Sequence
   appears here for the first time, explained as dependency between
   effects, never as a list of assignment steps. Monad and
   type-class vocabulary is staged: hidden in the early stages,
   named at roughly ages 14-16, where the transition to Haskell text
   also lives.

Rough staging by age: 8-10 picture composition; 11-13 functions,
lists, animation; 14-16 Model/Event, monads, Haskell text.

The word for "function" cannot be assumed before school mathematics
teaches it; early stages use the function-machine metaphor.

## Implementation summary

Full reasoning lives in the ADRs; this is the settled shape:

- Haskell throughout the implementation; no TypeScript application
  code (ADR 0002, ADR 0004).
- Browser target: GHC's built-in JavaScript backend (ADR 0002).
  The WebAssembly backend is deferred while it is a tech preview.
- Front end: Miso, whose Model-View-Update is the architecture
  Stroke teaches (ADR 0003).
- Editor: Blockly with the Zelos renderer, driven from Haskell via
  FFI with a minimal glue file, written in strict TypeScript
  (ADR 0004, ADR 0011).
- The block subset implemented so far, identical in the editor,
  the core parser, and the evaluator; any other block type is
  refused by name:
  - `stroke_number` - a number literal (Values).
  - `stroke_text` - a text literal (Values).
  - `stroke_bool` - a boolean literal, true or false (Values).
  - `stroke_add`, `stroke_subtract`, `stroke_multiply`,
    `stroke_divide` - the four arithmetic operations (Arithmetic).
  - `stroke_compare` - a comparison of two values, one of
    =, ≠, <, ≤, >, ≥ (Choice).
  - `stroke_logic` - a combination of two booleans, one of
    and, or; short-circuiting (Choice).
  - `stroke_not` - a negation of a boolean (Choice).
  - `stroke_if` - a choice between two values (Choice).
  - `stroke_let` - an immutable binding (Binding).
  - `stroke_var` - a reference to a name bound by a `let`
    (Binding).
  - `stroke_list` - a list of values, in order; the gear dialog
    adds and removes items (Lists, the first block of its
    category).
  - `stroke_map` - a function used on every item of a list:
    the list of its answers, in the same order (Lists).
  - `stroke_filter` - the items of a list a predicate answers
    true for, in the same order (Lists).
  - `stroke_fold` - a list folded to one value by a step
    function, from a starting value, from the left (Lists).
  - `stroke_lambda` - a function of one input: the parameter
    name, and the body that is its answer (Functions, the first
    block of its category).
  - `stroke_apply` - a call of a function with a value: the
    answer is the function's body, with the value standing
    where the parameter's name stood (Functions).
  - `stroke_circle` - a filled circle of the given radius: a
    picture (Pictures, the first block of its category).
  - `stroke_rectangle` - a filled rectangle of the given
    width and height: a picture (Pictures).
  - `stroke_blank` - the empty picture: nothing drawn, the
    identity of overlay (Pictures).
  - `stroke_memo` - Memo himself, as a picture (Pictures).
  - `stroke_overlay` - two pictures drawn one over the other,
    the second on top of the first (Pictures).
  - `stroke_color` - a picture painted in one of the eleven
    named palette colors (Pictures).
  - `stroke_move` - a picture moved right and up by the two
    given numbers (Pictures).
  - `stroke_rotate` - a picture turned counter-clockwise by
    the given number of degrees (Pictures).
  - `stroke_scale` - a picture scaled by the given factor
    (Pictures).
- Fully static web: no backend, no accounts, no sharing server.
  Sharing is by exported project files, done by the user (ADR 0005).
- The UI reads as a Scratch homage at a glance, with original assets
  only (ADR 0006).
- English first; labels are translation keys and the AST stores
  node kinds, never label text (ADR 0007).
- Supply-chain security standard for both the JavaScript and the
  Haskell dependency surfaces (ADR 0008).
- The core library (`stroke-core`) is pure Haskell: no DOM, browser,
  or file-system imports. Shells sit around it.
- Formal verification is a staged roadmap - property-tested laws
  now, Liquid Haskell later, a machine-checked semantics before
  the 1.0 freeze - and is recorded in ADR 0009. It is not
  implemented in phase 1.

## Homage boundary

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
overlay, and the picture transforms (color, move, turn,
scale) - while leaves and small operator pills (literals, name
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
Scratch's purple itself is never used.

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

## Open items

- Polymorphic blocks beyond the monomorphic MVP (see Guardrails).
- The exact required Emscripten and GHC JS-backend versions are
  pinned by the toolchain record, [toolchain.md](toolchain.md),
  which also lists what is not yet installed or verified.
- Remote hosting and repository protections are a later decision;
  the project is developed with local commits until then.
