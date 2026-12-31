# Architecture Decision Records

One file per decision, numbered in the order it was made. An ADR is
immutable once accepted: to change a decision, write a new ADR that
supersedes it and mark the old one superseded. The design itself is
in [../SPEC.md](../SPEC.md); ADRs record why it is that way.

| ADR | Decision |
| --- | --- |
| [0001](0001-name-and-mascot.md) | Name Stroke; mascot a turtle named Memo, a stateless value |
| [0002](0002-haskell-ghc-javascript-backend.md) | Haskell via GHC's built-in JavaScript backend |
| [0003](0003-miso-framework.md) | Miso as the front-end framework |
| [0004](0004-blockly-zelos-ffi.md) | Blockly with the Zelos renderer, via FFI (glue clause superseded by ADR 0011) |
| [0005](0005-static-web-sharing-by-export.md) | Fully static web; sharing by user-exported files only |
| [0006](0006-scratch-homage-original-assets.md) | Scratch homage in UI, original assets only, provenance recorded |
| [0007](0007-english-first-i18n-keys.md) | English first; labels are keys; the AST stores node kinds |
| [0008](0008-supply-chain-security.md) | Supply-chain security: pnpm, Flatt, 3-day quarantine, pins everywhere |
| [0009](0009-formal-verification-roadmap.md) | Formal verification as a staged roadmap (roadmap only, not implemented) |
| [0010](0010-static-analysis.md) | Static analysis: GHC first, then HLint and cabal-audit in CI |
| [0011](0011-strict-typescript-glue.md) | The glue is strict TypeScript, not plain JavaScript (supersedes ADR 0004's glue clause; its harness part is superseded by ADR 0028) |
| [0012](0012-dependabot-hybrid.md) | Dependency automation is a hybrid: Dependabot for Actions and JS, cabal-audit for Haskell |
| [0013](0013-deployment-cloudflare-pages.md) | Deployment is an Actions-built direct upload to Cloudflare Pages |
| [0014](0014-clay-for-own-styles.md) | Stroke's own styles are written in Clay; Blockly overrides stay plain CSS |
| [0015](0015-sandwich-blocks.md) | Container-shaped ("sandwich") blocks for expressions, starting with the lambda |
| [0016](0016-toolbar-logo-build-stamp.md) | A toolbar across the top, the brush-ring logo, and a build stamp |
| [0017](0017-picture-values.md) | Picture as a value: the monoid, the named palette, and the stage canvas |
| [0018](0018-color-as-a-value.md) | Color as a value: named colors, rgb mixtures, and the color input (supersedes ADR 0017's palette-only clause) |
| [0019](0019-line-triangle-text.md) | Three more picture leaves: the stroked line, the triangle, and text (never mirrored) |
| [0020](0020-sound-values.md) | Sound as a value: the performance model, two monoids on one identity, and playback as shell rendering |
| [0021](0021-project-files-and-the-file-menu.md) | Project files and the File menu: the format, the autosave, and a menu modelled on Scratch's |
| [0022](0022-over-chain.md) | The over chain: one chain container, as sugar for its left-nested expansion |
| [0023](0023-sound-chains.md) | The sound chains: the chain container extended to sequence and together |
| [0024](0024-boolean-chains.md) | The boolean chains: the chain container completed at and and or, short circuit intact |
| [0025](0025-pattern-matching.md) | Pattern matching: patterns as blocks with their own check, cases as stacked blocks, no static exhaustiveness |
| [0026](0026-activity-skeleton.md) | The activity skeleton: one frame block, events as data with constructor patterns, a fixed clock, running as a pure fold |
| [0027](0027-tags-not-notes.md) | Tags, not notes: verified claims tied to blocks as metadata, checked live by evaluation, and prose comments deliberately absent |
| [0028](0028-playwright-harness.md) | The verify harness runs in a real browser (Playwright), not jsdom (supersedes ADR 0011's harness part) |
| [0029](0029-versioning-dev-suffix.md) | Versions carry a -dev suffix during development, dropped when the version is settled |
| [0030](0030-high-contrast-color-mode.md) | High contrast: a Color Mode for blocks and chrome, as two themes and a shell setting |
| [0031](0031-turbo-mode.md) | Turbo mode: an Edit menu, a session-only shell setting, and a run sped up inside its one tick callback |
| [0032](0032-localization.md) | Localization: five languages, one table each, notation translated too - the Scratch way |
