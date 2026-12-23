# ADR 0006: Scratch homage in UI, original assets only

Status: accepted, 2026-12-23.

## Context

Stroke is openly an antithesis to Scratch, and the homage is part of
the design: a learner (or a teacher) should recognise the lineage
before reading a word. At the same time, Stroke is a public
educational product: Scratch's name, logo, artwork, sprites, and
sounds are the Scratch Foundation's, and using them would be both a
legal risk and a confusion risk - a child should never mistake
Stroke for Scratch itself.

## Decision

- The UI **must read as a Scratch homage at a glance**: the
  three-pane layout (palette left, workspace center, stage top-right
  at 4:3, character list bottom-right), color-coded categories, the
  block shape grammar, snap sounds, a stage, and a mascot character.
  The differences - Memo, the teal accent (the complement of the
  Scratch Cat's orange), expression blocks as the main body -
  register second.
- **Every asset is original or licence-clean.** No Scratch name,
  logo, Scratch Cat, official sprite, sound, or artwork is used,
  in the product, in documentation, or in marketing material.
- **Provenance is recorded for every asset**, even where the licence
  does not require it: what it is, who made it, how, and under what
  licence it is used. An asset without recorded provenance does not
  ship.
- Sounds are synthesized originally with Web Audio; nothing is
  sampled from Scratch's sound library. UI fonts are rounded sans
  typefaces under the OFL (Nunito / Baloo class).

## Consequences

- The homage lives at the level of conventions and grammar, which
  are not ownable expression, and never at the level of copied
  assets.
- Asset work is slower than asset reuse, deliberately: drawing Memo
  and synthesizing the sound set are project work items, not
  downloads.
- The boundary is reviewable: any proposed asset can be checked
  against "original or licence-clean, provenance recorded" in one
  step.
