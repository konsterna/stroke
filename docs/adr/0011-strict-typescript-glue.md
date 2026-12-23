# ADR 0011: The glue is strict TypeScript, not plain JavaScript

Status: accepted, 2026-12-23. Supersedes the plain-JavaScript
clause of [ADR 0004](0004-blockly-zelos-ffi.md); the rest of
ADR 0004 (Blockly with the Zelos renderer, driven from Haskell
through the FFI, the narrow boundary) stands unchanged.

## Context

ADR 0004 made the hand-written JavaScript a minimal plain-JS glue
file and declined TypeScript "just for the glue". Two things have
weighed against that since:

- The project's mission has two surfaces (AGENTS.md): the program
  learners play with, and the code they learn by reading. Plain
  JavaScript at the FFI boundary is the one part of the repository
  that cannot be read as an example of the discipline the rest of
  the codebase teaches - no types at exactly the place where two
  languages meet.
- The boundary has already produced one runtime defect: the first
  draft of the callback installation compiled and failed only when
  run, because GHC's JavaScript backend applies the import string
  as a function rather than substituting arguments into it
  (recorded in `apps/web/app/Main.hs`). The defect class - a
  contract between two languages, checked by neither compiler -
  is what types on the glue exist to close down.

## Decision

- The glue is **TypeScript**: `apps/web/site/glue.ts`, compiled by
  `tsc` during site assembly (`apps/web/build-site.sh`); the
  emitted `glue.js` is a build artefact, never edited by hand.
  The verification harness is TypeScript too
  (`apps/web/verify/run.mts`), executed directly by Node's type
  stripping and typechecked like the glue.
- The configuration is **the strictest the project knows how to
  hold**: `apps/web/tsconfig.json` is the project owner's
  canonical strictest option set, copied verbatim - `strict` with
  every stricter flag the compiler offers
  (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`,
  `noPropertyAccessFromIndexSignature`, `noImplicitReturns`,
  `noImplicitThis`, `allowUnreachableCode: false`,
  `erasableSyntaxOnly`, `verbatimModuleSyntax`, and the rest).
  The coding rules that accompany the configuration apply as
  written: no `any`, no `as` assertions (except `as const` /
  `satisfies`), no `ts-ignore` family, no enums or namespaces,
  boundary values narrowed from the declared contract, never
  coerced.
- The FFI contract is declared once, in
  `apps/web/types/stroke-globals.d.ts`: the `Blockly` global is
  bound to the blockly package's own types, and the two `Window`
  properties (`strokeOnWorkspaceChanged`, installed by the Haskell
  shell; `strokeWorkspace`, published by the glue for the harness)
  are typed there. Neither side reaches across with an untyped
  value; an absent callback is an `undefined` to check, not an
  assumption.
- Per-target adaptations, each forced and recorded here and in
  the target's tsconfig: the site target gains the `DOM` library
  (it runs in a page) and an empty `types` list (no ambient
  `@types` package may leak Node globals into a browser program);
  the site target emits with `module: Preserve` and
  `moduleResolution: Bundler`, because `index.html` loads the
  glue as a classic script and NodeNext emit appends
  `export {};`, which a classic script cannot parse - Preserve
  emits the source's own absent module syntax, and the glue's
  only import is a type import, which is elided; the site target
  also sets `moduleDetection: legacy`, because the glue is
  several classic scripts loaded in order by `index.html` - the
  shared block-definition vocabulary in `site/blocks/defs.ts`
  and one module per palette category under `site/blocks/` -
  whose top-level names are shared on purpose, and the canonical
  `force` would make every file a module and those names private
  to their file; the verify
  target gains the `DOM` library (jsdom's window is typed with
  DOM types) and `types: ["node"]` (it is a Node program).
- `skipLibCheck` was tried at `false` and reverted to the
  canonical `true`: Blockly 13.5.1's own declarations fail the
  check (TS2415, `FieldVariable` incorrectly extends
  `FieldDropdown`, in `core/field_variable.d.ts`). The failure is
  in the library's shipped types, not in this project's code;
  the flag stays `true` until a Blockly release passes it.
- One smaller boundary note: Blockly's
  `defineBlocksWithJsonArray` is declared by Blockly as taking
  `any[]`, which refuses a `readonly` array (TS4104). The block
  definitions therefore live in a non-readonly array of readonly
  definition objects - created once, never mutated - rather than
  weakening the definitions' own types to match the signature.
- Toolchain versions are exact-pinned devDependencies under
  ADR 0008: typescript 7.1.2, @types/node 26.6.12,
  @types/jsdom 30.0.0. CI runs `tsc --noEmit` over both targets
  (the `typescript` job in `.github/workflows/ci.yml`).

## Rejected

- JSDoc-typed JavaScript with `tsc --checkJs`: typechecking
  without a source language change, but the annotations are
  strictly more verbose and less precise than the TypeScript
  they imitate, and the readable-code mission is worse served.
- Keeping plain JavaScript (the ADR 0004 position): rejected
  for the reasons in Context.

## Consequences

- Site assembly gains one step (`tsc` in `build-site.sh`) and a
  scratch directory (`apps/web/.build/`, git-ignored).
- The emitted `glue.js` is behaviourally unchanged: the six
  headless end-to-end checks pass against the compiled output,
  exactly as they did against the hand-written file
  (docs/toolchain.md).
- Any future JavaScript-surface code in this repository is
  TypeScript under the same configuration, or it needs an ADR.
