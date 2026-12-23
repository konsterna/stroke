# Contributing to Stroke

Start with [AGENTS.md](AGENTS.md). It is canonical for humans and AI
agents alike: the iron rules, the reading index, and the completion
bar all live there, not here. This file only adds the practical
route in.

## Before you write anything

1. Read [docs/SPEC.md](docs/SPEC.md). It is the canonical design:
   thesis, the two layers, the curriculum order, and the guardrails.
2. Read the ADR for the area you are touching
   ([docs/adr/](docs/adr/README.md)). Decisions are recorded there
   with their reasoning; relitigating one needs a new ADR that
   supersedes it, not a quiet change.
3. Check [docs/toolchain.md](docs/toolchain.md) for what is actually
   installed and verified. Do not assume the browser target works
   because it is planned; the toolchain record says what was run.

## How changes are made

- Strict TDD with a verified RED: test first, watch it fail for the
  expected reason, then implement. This is not optional and applies
  to the Haskell core and to any future shell code.
- Keep the core pure. `stroke-core` is the functional core; browser,
  DOM, and file access belong in shells that do not exist yet.
- Every decision you settle lands in the repository in the same
  change: SPEC for design, an ADR for a decision, AGENTS.md only
  when an iron rule itself changes.
- Dependencies: read ADR 0008 first. pnpm only on the JavaScript
  side, pinned cabal freeze on the Haskell side, GitHub Actions
  pinned to full commit SHAs.
- English only, everywhere, including commit messages.

## Completion bar

```sh
cabal build all   # warning-free under -Wall -Werror
cabal test        # all tests passing; report the actual count
```

A change that makes a document false is incomplete. A claim that a
check was run, when it was not, is worse than a failing check.
