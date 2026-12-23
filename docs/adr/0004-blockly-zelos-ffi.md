# ADR 0004: Blockly with the Zelos renderer, via FFI

Status: accepted, 2026-12-23. The plain-JavaScript glue clause is
superseded by [ADR 0011](0011-strict-typescript-glue.md); the
rest of this ADR stands.

## Context

Stroke needs a snap-together block editor whose blocks are
expressions: nesting is the primary gesture, connector shapes encode
types, and the whole surface must read as a Scratch homage at a
glance (ADR 0006). Building a drag-and-drop block editor from
scratch is the largest single component in the project.

Blockly is the maintained block-editor library. Its **Zelos**
renderer is explicitly based on the Scratch 3.0 block design, so the
homage look comes from a maintained library rather than from the
legacy `scratch-blocks` codebase (statement-oriented, older, and
excluded by the no-legacy rule). Blockly is a JavaScript library;
from Haskell it is reachable through GHC's JavaScript FFI.

## Decision

- Use **Blockly with the Zelos renderer**, driven from Haskell
  (Miso, ADR 0003) through the JavaScript FFI.
- The boundary is deliberately narrow: block definitions, the
  toolbox, and the conversion between the workspace and Stroke's
  canonical AST (ADR 0007) are Haskell. The hand-written JavaScript
  is a **minimal plain-JavaScript glue file** whose only job is to
  host Blockly and expose the FFI surface.
- There is **no TypeScript application code**. TypeScript is not
  introduced "just for the glue": plain JavaScript, kept small
  enough to review in one sitting, is the whole JS surface besides
  Blockly itself and compiler output.
- The workspace is a view, not a model: the canonical AST is the
  program, and Blockly's own serialization is never the project
  format.

## Rejected

- A fully Haskell SVG block editor: total control and zero JS glue,
  at the cost of reimplementing dragging, snapping, and rendering -
  the largest risk in the project, spent on the component learners
  take for granted.
- `scratch-blocks`: the literal Scratch look, but statement-oriented
  and legacy; Zelos reaches the same look from maintained code.

## Consequences

- The editor inherits Blockly's accessibility and rendering work,
  and the homage look is a renderer choice, not a fork.
- Polymorphic connection checks (the element type of `map` fixed by
  what connects) are expressed through Blockly's connection-check
  mechanism; the monomorphic MVP (SPEC, Guardrails) keeps this
  simple at first.
- The glue file is a named, bounded exception to "everything is
  Haskell", and it is held to ADR 0008's supply-chain standard like
  every other JavaScript dependency.
