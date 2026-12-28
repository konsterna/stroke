# AGENTS.md - canonical rules for Stroke

The single source of truth for how to work here, kept short on
purpose: iron rules and an index. Detail lives in the linked files
and is read when the task touches it. If documents disagree, this
file wins for how to work, [docs/SPEC.md](docs/SPEC.md) wins for what
Stroke is, and the disagreement is a bug to fix in the same change.
Do not grow this file with status narrative or restated detail;
status belongs in the README, decisions in [docs/adr/](docs/adr/README.md).

## Project in one paragraph

Stroke is a functional-first block programming language for ages
8-16, an antithesis to Scratch with the same snap-together fun and
the opposite teaching order: values and expressions first, sequence
last and only inside monads. All blocks are expressions; stacking
exists only inside `do`, as sugar for `>>=`. There is no assignment
(`set` block), no loop block, no broadcast block, and no hat block,
ever. Programs have one entry point and the fixed skeleton
`init` / `update :: Event -> Model -> Model` / `view :: Model -> Picture`.
Drawing is a Writer over Picture (`Draw a = Writer Picture a`).
Implementation is Haskell, compiled to JavaScript by GHC's built-in
JavaScript backend, with a Miso front end and a Blockly (Zelos
renderer) editor; the result is a fully static web site with no
backend. The mascot is a turtle named Memo, a stateless value, not
a pen agent. Never describe planned work as existing, anywhere.

## Read what, when

| Task | Read first |
| --- | --- |
| Any work | [docs/SPEC.md](docs/SPEC.md), then the ADR for the area |
| A past decision | [docs/adr/](docs/adr/README.md) index, then that ADR only |
| Code | This file, the SPEC sections the code implements |
| Toolchain or browser target | [docs/toolchain.md](docs/toolchain.md), ADR 0002 |
| Adding a dependency | ADR 0008 (supply chain) before anything else |
| Assets, UI look | ADR 0006 (homage boundary, provenance) |
| Block labels, project format | ADR 0007 (i18n keys, AST stores node kinds) |

## Iron rules

- **Decisions live in this repository.** Every settled decision is
  recorded in [docs/SPEC.md](docs/SPEC.md) or an ADR in
  [docs/adr/](docs/adr/README.md) in the same change that settles it.
  Chat history, external memos, and memory are pointers, never the
  record. Other agents join this project and must find everything
  here. If it is not in the repo, it is not decided.
- **Strict TDD with a verified RED.** Write the test first, run it,
  and confirm it fails for the expected reason before writing the
  implementation. Never change a test to make broken code pass
  unless the specification explicitly changed, said in the commit.
  A bug fix starts with a failing regression test.
- **Exemplary idiomatic Haskell is an explicit quality bar.** This
  codebase is a teaching artefact as much as an implementation.
  Domain states are ADTs, never boolean flags (no boolean blindness
  beyond an immediate predicate). Expected failures are `Either`
  values, never exceptions. No partial functions (`head`, `fromJust`,
  irrefutable patterns), no incomplete pattern matches: build with
  `-Wall -Werror` and treat exhaustiveness warnings as errors.
  Parse, don't validate: untrusted input becomes a domain type at
  the boundary, and refined values (newtypes) flow inside. Pure
  core, imperative shell: the core imports no DOM, browser, or
  file-system code, and effects are passed in, never reached for.
- **Regular expressions are a last resort:** ready-made functions
  first, then structural decomposition; a pattern only when it is
  genuinely regular, bounded, and clearer than the alternatives.
- **The code is teaching material; write it to be read.** The
  mission (README, SPEC) has two surfaces, and this is the second:
  someone learning functional Haskell from this repository must be
  able to learn by reading it. Every public module carries a header
  saying what it is and which functional concept it demonstrates;
  every public function carries a Haddock comment that teaches, not
  one that restates the signature. Tests are written as readable
  specifications and examples, not bare assertions. Prefer clear
  names and straightforward idioms over clever compression:
  pointfree style is welcome where it clarifies and forbidden where
  it shows off. The bar: a new contributor or agent can explain any
  module's concept from its header alone. If they cannot, the
  header - or the module - is wrong.
- **The language guardrails are not negotiable in code or in UI:**
  no assignment, no loops, no hat blocks, no hidden state. Every
  line of a `do` block is an `m a` expression; pure values enter
  through `let` or `return`. If a feature seems to need one of the
  forbidden forms, it needs an ADR first, not an exception.
- **Supply chain (ADR 0008).** JavaScript dependencies are managed
  with pnpm only (never npm or yarn), through the Flatt Takumi Guard
  registry in `.npmrc`, with a three-day quarantine
  (`minimumReleaseAge: 4320` in `pnpm-workspace.yaml`), exact pinned
  versions, and a committed `pnpm-lock.yaml`. A security patch
  younger than three days bypasses the quarantine only through an
  explicit exclusion documented in the change that needs it.
  Haskell dependencies are pinned by the committed cabal freeze file
  and the `index-state` in `cabal.project`. GitHub Actions are
  pinned to full commit SHAs, never tags.
- **English only, everywhere in the repository:** code, comments,
  documentation, commit messages. American English spelling.
- **Homage boundary (ADR 0006).** The UI must read as a Scratch
  homage at a glance, and every asset is original or licence-clean
  with provenance recorded. No Scratch artwork, sprites, sounds,
  logo, or name is ever used.
- **Static only (ADR 0005).** No backend, no accounts, no sharing
  server. Sharing is by user-exported project files, full stop.
- One change, one verifiable purpose, with its tests and its
  documents updated together; a document made false makes the
  change incomplete. Hard-to-reverse or surprising decisions get
  an ADR. Never claim a check, a build, or a browser run that was
  not actually done; partial verification is reported as partial.

- **File size (the maintainer's coding conventions):** a source
  file past 1000 lines is split along its natural seams, with
  types moved into files of their own. A split is its own
  change - refactoring only, behaviour unchanged, the same
  test counts - never a side effect of feature work.

## Workflow

- Work lands as local commits with clear English messages
  (Conventional Commits style) until a remote exists; the remote
  and its protections are a later, separate decision.
- `cabal build all` warning-free and `cabal test` fully passing is
  the completion bar for core changes. State the actual test count
  when reporting.
