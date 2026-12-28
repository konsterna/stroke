[![Stroke - Learn functional programming by playing, and learn by reading the code.](docs/og.png)](https://stroke-6nw.pages.dev/)

# Stroke

**Learn functional programming by playing, and learn by reading
the code.** That sentence is the mission, on both of its surfaces:
the product teaches functional programming through play, and the
source code is teaching material too - this repository is written
to be read by someone learning functional Haskell.

A functional-first block programming language for ages 8-16, built as
an antithesis to Scratch: the same snap-together fun, the opposite
teaching order. Learners meet values and expressions first, then
functions, lists, and pictures as values; sequence appears last, and
only inside monads, where it means dependency between effects. There
is no assignment, no loop block, and no hat block, by design.

The name is the contrast itself: a scratch is a rough mark torn into
a surface; a stroke is a gentle caress, and also a single drawn line.
The mascot is a turtle named Memo (ADR 0001): programming education's
original character, returned as a value rather than a stateful pen
agent.

> [!CAUTION]
> Stroke is experimental and pre-1.0. Until 1.0.0, the project file
> format carries **no compatibility guarantee**: a future 0.x release
> may refuse or change files written today. Treat Stroke as something
> to try out, not as the only home for a project you care about: keep
> an exported copy of anything that matters somewhere else.

## Status: expressions, pattern matching, and running activities

What exists today, stated against its evidence:

- **The design, in full, in this repository.** [docs/SPEC.md](docs/SPEC.md)
  is the canonical specification; [docs/adr/](docs/adr/README.md)
  records every decision and its reasoning. If a claim about Stroke
  is not in the spec or an ADR, it is not decided yet.
- **The pure core of the language**, as the Haskell library
  `stroke-core`: the expression AST, the value type, and a pure
  evaluator returning `Either EvalError Value`, with hspec and
  QuickCheck tests. Every expression form in the SPEC has a core
  implementation, including pictures and sounds as values,
  pattern matching over values, and the pure stepping of whole
  activities - a starting model folded through a sequence of
  events.
- **The block editor, live.** Blockly with the Zelos renderer
  (ADR 0004) and a Miso front end (ADR 0003), in the three-pane
  homage layout: a category palette, a workspace, and a stage.
  Every core expression form has a block; expressions evaluate
  live as they are built, pictures draw on the stage, and sounds
  play from it. A workspace holding an activity frame runs as a
  program instead - the frame's three slots, labelled
  Initialize, Update Model, and Draw Updated Model, hold its
  `init`, `update`, and `view` (ADR 0026) - while a workspace
  without a frame keeps the live expression playground,
  unchanged. Programs autosave in the browser as they are built,
  and travel as downloaded project files through the toolbar's
  File menu (ADR 0021). The site is fully static and deploys on
  every merge (ADR 0005, ADR 0013).
- **The toolchain record.** [docs/toolchain.md](docs/toolchain.md)
  states exactly what is installed and verified on the development
  machine, and what is still an open item. Nothing is claimed there
  that was not run.
- **Sample projects.** Ten small programs that load through the
  File menu live in [examples/](examples/README.md), ordered from
  a first picture to running activities; the verify harness loads
  and checks every one.

Not built yet: the monad layer, keyboard events, the sound
refinements recorded in issue #48, tutorials, and any language
other than English.

## The shape of every program

```haskell
init   :: Model
update :: Event -> Model -> Model
view   :: Model -> Picture

main :: IO ()
main = runActivity init update view
```

Events are data, received by one `update` function and handled by
pattern matching. There is exactly one entry point. Animation is a
function from time to a picture. Drawing accumulates with `<>`:
the draw monad is a Writer over pictures, so `do { tell a; tell b }`
is exactly `a <> b` (see [docs/SPEC.md](docs/SPEC.md)).

## Repository layout

```text
src/               The stroke-core Haskell library (pure core)
test/              hspec and QuickCheck tests for the core
docs/              Specification, toolchain record, ADRs
docs/adr/          Architecture decision records, numbered
.github/workflows/ CI: cabal build and test
AGENTS.md          Canonical rules for humans and AI agents alike
```

The core library is pure Haskell and imports no browser, DOM, or
file-system code; shells (the future editor and site) sit around it.
[AGENTS.md](AGENTS.md) is canonical for how work is done here.

## Development

The native toolchain is GHC and cabal via GHCup (GHC 9.10.3,
cabal 3.16 at the time of writing; [docs/toolchain.md](docs/toolchain.md)
is authoritative):

```sh
cabal build all   # must be warning-free under -Wall -Werror
cabal test        # hspec and QuickCheck; all tests must pass
```

The browser target uses GHC's built-in JavaScript backend
(ADR 0002); its install status is recorded in
[docs/toolchain.md](docs/toolchain.md), not assumed.

JavaScript-side dependencies, when they arrive, are managed with
pnpm only, under the supply-chain standard of ADR 0008 (Flatt Takumi
Guard registry, a three-day minimum release age, exact versions, a
committed lockfile). There are no JavaScript dependencies yet.

## Sharing

Stroke has no accounts and no sharing server, and will not grow one
(ADR 0005). If you want to share a project, export its project file
and share the file yourself, however you like.

## Contributing

Start with [AGENTS.md](AGENTS.md), then [CONTRIBUTING.md](CONTRIBUTING.md).
The specification and the ADRs are the source of truth for what
Stroke is; please do not file bug reports against planned features.

## License

Code is licensed under the [MIT License](LICENSE). Bundled assets,
when they arrive, are original or licence-clean with provenance
recorded per asset (ADR 0006).
