# ADR 0009: Formal verification is a staged roadmap, not phase 1

Status: accepted, 2026-12-23. Roadmap only: nothing in this ADR is
implemented yet, and phase 1 contains no verification tooling.

## Context

Stroke's core is a small, pure, total language core - exactly the
kind of artefact formal verification is good at. It is tempting to
reach for a prover immediately. But the language specification is
still moving (the pure layer exists; pictures, the monad layer, and
polymorphism are not yet designed in full), and a formalisation is
a second implementation of the semantics that must be kept in step
by hand. Proofs written now would be re-proved at every design
change, and the churn would either slow the design down or quietly
diverge from it - a proof of a language that no longer exists is
worse than no proof.

## Decision

Verification arrives in three stages, in this order:

1. **Foundation (phase 1, done).** Totality by construction:
   exhaustive pattern matching treated as a build error
   (`-Wall -Werror`), no partial functions, expected failures as
   `Either` values - plus QuickCheck property tests stating the
   laws the language teaches (determinism, referential transparency,
   the map / filter / fold identities). This stage is already the
   project's floor and never gets weaker.
2. **Refinement types (later).** Liquid Haskell, applied to the
   pure core modules only (`stroke-core`), module by module:
   evaluator totality, and the first form of "well-typed programs
   do not get stuck". Cabal integration for Liquid Haskell is
   delicate, so it lands one module at a time behind its own
   commits, and a module that cannot yet be verified stays at
   stage 1 rather than blocking the others.
3. **Machine-checked semantics (before the format and spec freeze
   toward 1.0).** A formalisation of the core semantics in a proof
   assistant - Lean or Agda; the choice is deliberately left open
   until this stage starts - with machine-checked progress and
   preservation theorems. This stage is scheduled against the
   freeze on purpose: the semantics must be stable enough that the
   proofs describe the language that ships.

## Why formalisation waits

The specification is still moving, and proofs would churn. Every
design change to the semantics would invalidate part of the
formalisation, and the project would pay the proof cost repeatedly
for a language that is not finished being designed. Stages 1 and 2
buy most of the practical assurance - totality, laws under test,
refinement-checked invariants - at a fraction of the maintenance
cost, and they compound: the stage 1 property tests become the
stage 3 theorem statements. Formalisation is deferred, not
dismissed; this ADR is the commitment that it happens, and when.

## Consequences

- No Liquid Haskell, Lean, or Agda code, dependency, or CI job
  exists in phase 1, and none may be added casually: starting a
  stage is its own decision, recorded by amending this ADR's
  status.
- The core is written from day one as if stage 2 and 3 were
  coming: total functions, small modules, semantics concentrated
  in the evaluator rather than spread across the codebase.
