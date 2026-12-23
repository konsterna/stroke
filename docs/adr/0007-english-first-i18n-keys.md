# ADR 0007: English first; labels are keys; the AST stores node kinds

Status: accepted, 2026-12-23.

## Context

Multilingual localisation is a goal from the start, with English as
the first language. Block languages localise badly when label text
is baked into block definitions or, worse, into saved programs: the
program then changes when the language does, and a project made in
one language opens broken in another. Stroke's canonical AST is
JSON and is meant to be written by AI, read by humans, and checked
by machines in any country.

## Decision

- **English first.** All repository content is English only
  (AGENTS.md), and the first UI language is English. Other languages
  are added as translations, never as forks.
- **Block labels are translation keys, never hard-coded text.**
  Block definitions refer to keys; each locale supplies the words.
  Labels are kept short and idiom-free (they will be translated for
  children), paired with icons where possible.
- **The AST stores node kinds, never label text.** A project file
  contains what the program is, not what any block was called.
  Switching the UI language re-renders every block and does not
  touch the program; a project file opens identically in every
  locale.
- **Block sizes are stable across languages.** Controls are fixed
  size so translation never stretches or shrinks the layout.

## Consequences

- Localisation is a data problem (key tables), not a code problem,
  and can be contributed without touching the language.
- The text view of a program (SPEC) renders from the same keys, so
  the Haskell-like text is also locale-dependent in presentation
  and locale-independent in structure.
- Discipline is required from the first block definition: a label
  written as a literal string anywhere in block definitions is a
  defect, on the same footing as a type error.
