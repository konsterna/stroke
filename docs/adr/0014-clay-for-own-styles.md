# ADR 0014: Stroke's own styles are written in Clay; Blockly overrides stay plain CSS

Status: accepted, 2026-12-24.

## Context

The shell's stylesheet (`apps/web/site/style.css`) mixed two
kinds of rules in one hand-written file: Stroke's own layout
(shell, stage, console, character strip, the narrow layout's
furniture) and overrides aimed at Blockly's own DOM (the
`.blockly...` selectors that dress the toolbox and answer
Blockly's injected category stylesheet). The second kind caused
the defects of PR #25 - a selector naming a class Blockly never
renders, and cascade fights with Blockly's own rules - because a
hand-written selector is a string nothing checks. The maintainer
asked whether a CSS transpiler would make this less error-prone,
and chose a Clay spike over Tailwind (whose preflight resets
fight embedded widgets, and whose utility classes would live in
the Haskell view this project keeps readable on purpose) and
over Sass (organisation, but no types).

Clay is a CSS preprocessor embedded in Haskell: selectors and
properties are Haskell values, and - the property this spike
exists to test - a class name can be a single Haskell constant
shared by the stylesheet and the Miso view, so the two cannot
spell it differently.

## Decision

- **Adopt Clay for Stroke's own styles.** The stylesheet lives
  in a new package, `apps/web/style` (`stroke-style`), as
  `Stroke.Web.Styles` (the Clay `Css` value and its rendering)
  over `Stroke.Web.Classes` (the class names and ids as `Text`
  constants). The Miso view (`apps/web/app/Main.hs`) imports the
  same constants for every class and id it renders; no literal
  class name for Stroke's own elements remains in either place.
  The ids the glue creates in TypeScript (the Blocks button, the
  palette backdrop) keep their strings at the point of creation
  - the one duplication left, across a language boundary Haskell
  constants cannot cross; the stylesheet takes those two ids from
  the same constants module, with the reason recorded there.
- **The boundary is permanent, not a migration stage.** Rules
  targeting Blockly's own classes stay in plain CSS in
  `apps/web/site/style.css`, which now contains only those
  overrides under a header saying what it is. Clay's typed
  selectors gain nothing on a foreign DOM whose class names are
  Blockly's strings either way, and the PR #25 harness assertions
  already guard exactly those rules where they can be guarded.
- **Generation is a native executable, run by site assembly.**
  `stroke-css` (in the style package) renders the stylesheet to
  the file named on its command line. `build-site.sh` runs it
  through the root (native) cabal project - the web project is
  the JavaScript cross build and cannot run its own tools - and
  writes `apps/web/out/shell.css`, a build artefact that is
  never committed. `index.html` loads `shell.css` first and
  `style.css` second; that order is the documented cascade
  contract, so the Blockly overrides win their ties.
- **Supply chain (ADR 0008).** Clay 0.16.1 is the one new
  dependency; it depends only on base, mtl and text, all already
  pinned. Both freeze files were regenerated in the open: the
  root freeze gains exactly `clay ==0.16.1`; the web freeze
  gains Clay plus the hspec family at the versions the root
  freeze already pins (the web plan now solves the local test
  suites' dependencies too), and no existing pin changed
  version. Clay compiles under both GHC 9.10.3 (native) and the
  9.12.2 JavaScript cross compiler - verified in the builds
  below, which was the spike's main feasibility question.

## Evidence

- `cabal build all` warning-free under `-Wall -Werror`;
  `cabal test all`: core 95 examples, 0 failures, and the style
  package's own suite (10 checks: the shared constants are the
  rendered selectors, the narrow media query renders, and no
  `.blockly...` selector is generated) passes. The suite was
  written first and failed on the missing modules before the
  implementation existed.
- `bash apps/web/build-site.sh` assembles the site with the
  generated `shell.css` in place; `pnpm typecheck` is clean;
  `pnpm verify` passes all 47 end-to-end checks unchanged,
  including the PR #24 narrow-layout behaviour and the PR #25
  toolbox assertions.
- The generated CSS was compared rule by rule with the
  pre-spike file: every own-style rule is present with the same
  values. The differences are expansions, not changes:
  `flex: 1` renders as `1 1 0%`, four-value box shorthands are
  written out, `inset: 0` becomes the four longhands, the media
  query gains an explicit `all` (gap 1 below), and two
  properties carry Clay's vendor prefixes (gap 4 below).
- Line counts: `style.css` went from 260 lines to 106 (the
  Blockly overrides and their comments); the generated
  `shell.css` is 191 lines of Clay's pretty rendering.

## The Clay gaps found

Each gap is a minimal, generally applicable report against Clay
0.16.1, rated, with its workaround. Per the maintainer's
instruction, generally useful gaps were to be filed upstream;
filing was attempted on 2026-12-24 and refused
(`403 Resource not accessible by integration` - the Muse
GitHub App is scoped to the maintainer's own repositories, and
Clay's upstream, per its Hackage metadata, is
`sebastiaanvisser/clay`). Ready-to-file drafts (title and body
for each) are in
[docs/clay-upstream-issues.md](../clay-upstream-issues.md);
filing them needs the maintainer's own `gh`. Nothing was
contributed upstream by this change.

1. **Feature-only media queries are inexpressible.** `query`
   requires a `MediaType`, so `@media (max-width: 720px)`
   cannot be rendered; the closest form renders
   `@media all and (max-width: 720px)`. Severity: workaround
   exists (the `all` form is semantically equivalent here).
   A plausible upstream contribution: a feature-only query
   variant, or an optional media type.
2. **Modern generic font families are missing.**
   `GenericFontFamily` knows the CSS 2.1 families only;
   `ui-monospace`, `system-ui`, `ui-serif`, `ui-sans-serif`,
   `ui-rounded`, `math`, `emoji`, `fangsong` have no values,
   and passing `ui-monospace` as a named family would change
   its meaning (a quoted name is not the generic keyword).
   The console's stack is therefore written with Clay's raw
   property escape (`-:`). Severity: workaround exists.
   A plausible contribution: add the missing values.
3. **CSS-wide keywords are unavailable for `font-family`.**
   There is no way to render `font-family: inherit` through
   `fontFamily`; keyword support (`Inherit`/`Initial`/`Unset`
   instances) varies by property across Clay. The Blocks
   button's family uses the raw escape. Severity: workaround
   exists. A plausible contribution: a uniform keyword form
   for property functions whose argument types cannot take
   one.
4. **Vendor prefixes cannot be switched off.** `boxSizing`
   and `boxShadow` render their `-webkit-`/`-moz-`/`-ms-`/
   `-o-` forms alongside the standard property, and
   `Clay.Render.Config` offers no way to emit the plain form
   only. Severity: cosmetic (the extra declarations are dead
   in current browsers). A plausible contribution: a render
   flag, or plain `Prefixed` sets for these properties.
5. **No `inset` shorthand.** `Clay.Geometry` has the four
   longhands only; `inset: 0` is written as four declarations
   (twice: the workspace and the backdrop). Severity:
   cosmetic; workaround is mechanical. A plausible
   contribution: `inset` (and the logical forms) following
   the margin/padding pattern.
6. **Box shorthands take exactly four values.** `margin`,
   `padding` and `borderRadius` have no 1-, 2- or 3-value
   forms; values are repeated to fill four arguments.
   Severity: cosmetic. A plausible contribution: arity
   variants, as some other Clay shorthands already have.
7. **`border: none` has no form.** `border` requires width,
   stroke and color; the button uses
   `border (px 0) none white`, rendering
   `border: 0 none #ffffff` - equivalent, but it states a
   width and a color the design does not mean. Severity:
   cosmetic. A plausible contribution: a stroke-only form.

Not gaps, recorded so they are not re-litigated: Clay's
`flex` taking all three components (grow, shrink, basis) is
the honest form of the shorthand, and its `AspectRatio`
operator expresses the stage's 4:3 directly.

## Consequences

- A renamed class in Stroke's own shell is now a compile-time
  event on both sides of the boundary, which was the point.
- Site assembly gains one step (the generator) and the site
  one more file (`shell.css`); the deploy path is unchanged,
  because the generator runs inside `build-site.sh` under the
  native toolchain the deploy workflow already installs.
- The style package joins both cabal projects, so `cabal build
  all` at the root and the web cross build both compile it;
  its test suite runs with the root `cabal test all`.
- If Clay is ever dropped, the generated `shell.css` at the
  last build is the stylesheet, and the boundary this ADR
  draws is exactly the seam to cut on.
