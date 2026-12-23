# ADR 0002: Haskell via GHC's built-in JavaScript backend

Status: accepted, 2026-12-23.

## Context

Stroke is implemented in Haskell, not TypeScript: the codebase is
itself a teaching artefact for functional programming, and the
functional-core discipline should be enforced by the implementation
language, not by convention alone. The deliverable is a browser
application, so Haskell must reach JavaScript or WebAssembly.

The Haskell-to-browser landscape, checked 2026-12-23:

- **GHCJS** was upstreamed into GHC in December 2022 and released
  as GHC's built-in JavaScript backend with GHC 9.6. The standalone
  GHCJS compiler is frozen at GHC 8.10 and Cabal's GHCJS support is
  being retired. The built-in backend is the maintained route.
- **Asterius** (Haskell to WebAssembly) is archived and deprecated
  in favour of GHC's own WebAssembly backend.
- **Haste** and **Fay** are unmaintained.
- **GHC's WebAssembly backend** is still documented as a tech
  preview and is not in the official binary distributions.

## Decision

- Implement in Haskell and compile to JavaScript with **GHC's
  built-in JavaScript backend** (the `javascript-unknown-ghcjs`
  cross compiler), installed via GHCup's cross release channel with
  the Emscripten version the bindist requires. Exact versions and
  the install state of the development machine are recorded in
  [../toolchain.md](../toolchain.md).
- Do not use standalone GHCJS, Asterius, Haste, or Fay. They are
  legacy routes; if the built-in backend ever becomes unusable, the
  fallback is the GHC WebAssembly backend, not a return to them.
- Defer the WebAssembly backend: it is the likely long-term target
  (the chosen framework, ADR 0003, targets both from one codebase),
  but a tech preview is not a foundation. Revisit when it ships in
  official binary distributions.

## Consequences

- The whole application - core, editor logic, front end - is one
  language with one type system; the interpreter's laws are
  property-testable in the same language that ships.
- The toolchain is younger than the TypeScript ecosystem's: cross
  compiler installation is a documented, manual step (see the
  toolchain record), and build times and bundle sizes are accepted
  risks to be measured, not assumed.
- No TypeScript application code exists anywhere in the project;
  the only JavaScript written by hand is the minimal glue of
  ADR 0004, and the only other JavaScript is compiler output.
