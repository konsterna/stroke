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

## Contents

- [Thesis](#thesis)
- [The antithesis, point by point](#the-antithesis-point-by-point)
- [Program skeleton (forced shape)](#program-skeleton-forced-shape)
- [Two layers](#two-layers), with [Pictures](spec/pictures.md) and [Sound](spec/sound.md)
- [Tags](spec/tags.md) - verified claims tied to blocks, and no prose notes
- [Guardrails - do not slide back into procedural](#guardrails---do-not-slide-back-into-procedural)
- [Curriculum order](#curriculum-order)
- [Implementation summary](#implementation-summary), with the
  [implemented blocks](spec/blocks.md)
- [Homage boundary](spec/homage.md)
- [Open items](#open-items)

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

As built (ADR 0026), the skeleton stands in the editor as one
frame block holding the three expressions in labelled inputs -
the labels are the plain phrases Initialize (init), Update
Model (update), and Draw Updated Model (view), the names and
types above remaining the slots' statement here and in the
code - and the frame is the entry point:
there is no separate `main` block. `Event` is a built-in
algebraic data type with two constructors: `Tick`, carrying the
seconds since the activity started as an exact rational, and
`Click`, carrying a stage click's coordinates in the stage's
own coordinate system, also exact. Its constructors are
patterns, matched like the list's two shapes. Time is told only
as ticks, at a fixed thirty steps per second, so a step count
names the same moment in every replay of a run. A key press is
the named next event, recorded in ADR 0026 and not built. The
core runs a program purely - start, step, and a fold over an
event list - and the shell's activity mode renders that fold:
Run, Stop, and Reset on the stage pane, the model in the
console after each event, and editing the workspace stops a
run, because the program being edited is not the program that
started.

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

Pictures are specified in [spec/pictures.md](spec/pictures.md).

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

Sound is specified in [spec/sound.md](spec/sound.md). Composing
sounds is pure, and the shell renders a sound value by playing
it, the way it draws a picture value (ADR 0020). A sound played
from inside a program - a line of a `do` that sounds - is an
effect, and that remains the monad layer's business.

### Tags

Tags are specified in [spec/tags.md](spec/tags.md). A tag is a
claim tied to a block - "the answer is 6", or, on a function,
"for 3, the answer is 6" - that the editor checks by
evaluating, live, as the workspace changes. Stroke has tags
instead of comments: there is no prose annotation anywhere in
the editor, and the absence is deliberate (ADR 0027).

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
  The catalogue is in [spec/blocks.md](spec/blocks.md).
- Fully static web: no backend, no accounts, no sharing server.
  Sharing is by exported project files, done by the user (ADR 0005).
- Project files: a program autosaves in the browser as it is
  built, and travels as a downloaded `.stroke.json` file - a
  named, versioned wrapper around the workspace serialization -
  through the toolbar's File menu, which is modelled on
  Scratch's screen menu (ADR 0021).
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

The homage boundary is specified in [spec/homage.md](spec/homage.md).

## Open items

- Polymorphic blocks beyond the monomorphic MVP (see Guardrails).
- The exact required Emscripten and GHC JS-backend versions are
  pinned by the toolchain record, [toolchain.md](toolchain.md),
  which also lists what is not yet installed or verified.
- Remote hosting and repository protections are a later decision;
  the project is developed with local commits until then.
