# ADR 0010: Static analysis is GHC first, then HLint and cabal-audit

Status: accepted, 2026-12-23.

## Context

Haskell's compiler already does much of what other ecosystems buy
separate static-analysis tooling for: the type checker, exhaustive
pattern matching enforced as errors, and a codebase rule against
partial functions together catch whole classes of defects before
any test runs. The question for Stroke is not "which analyser
replaces the compiler" but "what is left over that the compiler
cannot see". Two things are left over:

- **Idiom and anti-patterns.** Code can type-check and still be
  written against the grain of the language - and Stroke's code is
  teaching material (the mission's second surface), so idiom is a
  correctness property here, not a taste preference.
- **Dependency advisories.** Whether a pinned dependency version
  is the subject of a published security advisory is a fact about
  the outside world. No type system sees it; ADR 0008's pins make
  the dependency set exact, but exactness is not the same as
  safety.

CodeQL does not support Haskell, so the usual default is not even
available. That settles nothing by itself - the decision below is
made on coverage, not on availability.

## Decision

Static analysis for Stroke is three layers, in this order:

1. **GHC is the primary static analyser.** `-Wall -Werror` on
   every component (already in force via the `warnings` stanza in
   `stroke-core.cabal`), exhaustive matching as a build error, no
   partial functions, expected failures as `Either` values. This
   layer is not optional and never gets weaker.
2. **HLint** runs in CI over `src/` and `test/`. It covers the
   idiom layer: redundant or non-idiomatic constructions the
   compiler accepts. A hint is fixed in the code; a hint that is
   wrong for a specific site is suppressed only at that site, with
   a written reason next to the suppression - never globally.
   HLint itself is installed from Hackage at an exact pinned
   version in the workflow, under the same pinning discipline as
   any other dependency (ADR 0008).
3. **cabal-audit** runs in CI against the Haskell Security
   Response Team's advisory database
   (`haskell/security-advisories`), checking the project's exact
   dependency set - the set ADR 0008 pins - for known
   vulnerabilities. The tool is MangoIV's `cabal-audit`, built
   from an exact pinned commit of its repository. (The Hackage
   package that shares the name is a different, unmaintained tool
   and is never used.) A clean audit is part of "CI is green".

Not adopted:

- **CodeQL.** It has no Haskell support. It is also not adopted
  for the minimal plain-JavaScript glue (ADR 0004): the glue is a
  few hundred lines at most, generated-output scanning is noise,
  and the Haskell side is where this codebase's logic lives.
  Revisit only if the glue grows into real application code.
- **Stan.** A capable Haskell analyser, but its findings overlap
  HLint's for this codebase's size, and its maintenance cadence
  is slower. Two idiom checkers would mostly duplicate each
  other; one, run always, beats two run occasionally.

## Delivery note

The two new CI jobs live in `.github/workflows/ci.yml`, and
workflow files are special: the Muse GitHub App has no Workflows
permission, so changes to that file cannot be pushed through the
App at all. Workflow changes reach GitHub through the maintainer's
own `gh` flow, exactly as the initial `ci.yml` did. A commit that
touches `ci.yml` is therefore not "on GitHub" until that step has
happened, and reports must say so.

## Consequences

- CI has three jobs: the existing cabal build-and-test job, the
  HLint job, and the cabal-audit job. All Actions in them remain
  pinned to full commit SHAs (ADR 0008); the two tools are set up
  with the same already-pinned GHC/cabal setup action and exact
  version/commit pins, not new tag-based actions.
- Building cabal-audit from its pinned commit makes its CI job
  slower than a binary download would. That is accepted: the pin
  is the point, and the job is small next to the main build.
- An advisory hit or a new HLint hint fails CI like a failing
  test: it is fixed, or suppressed at one site with a written
  reason, in the open.
