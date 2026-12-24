# ADR 0016: A toolbar across the top, the brush-ring logo, and a build stamp

Status: accepted, 2026-12-25. Scope: the web shell's frame -
a toolbar, the logo it carries, and the build stamp at its
right end. The logo is provisional, as the release is: the
maintainer chose the direction and may revisit the artwork.

## Context

Scratch's editor wears a bar across the top: its logo at the
left, its menus beside it. Stroke's shell had no bar at all -
the panes filled the window - so the homage was missing its
most visible piece of furniture, and the shell had nowhere to
carry a name. Separately, nothing on the page said which build
it was: with a deploy on every merge, the maintainer could not
tell at a glance whether the page in front of him was current.

## Decision

- **A toolbar stands across the top of the shell**, above the
  panes, in both layouts (ADR 0006's layout, narrow included:
  the bar does not move; only its stamp shrinks, staying
  legible). The logo stands at its left; the build stamp at
  its right. There are no menus in it yet.
- **The bar's ground is the complement of Scratch's purple.**
  Scratch's bar is #855CD6, whose hue is 260.16 degrees; the
  opposite hue at the same saturation and lightness is
  #ADD65C, a yellow-green (the rotation was computed, not
  eyeballed). The homage inverts the colour the way the accent
  inverts the Scratch Cat's orange to teal (ADR 0006): the
  same place in the layout, in the opposite colour. Scratch's
  own purple is never used. Text on the bar is the shell's
  existing deep teal; any future buttons or accents in the bar
  take the same yellow-green family.
- **The logo is a brush ring and a wordmark.** The mark is a
  single brush stroke drawn as a ring - thick where the brush
  lands, feathering where it lifts, the silhouette nearly
  closed - in a deep teal, #0D5C6E. The maintainer selected
  this direction (of three concepts) on 2026-12-25. The
  shipped asset, `apps/web/site/logo.svg`, is an original SVG
  authored for Stroke and modelled on that selected concept;
  the concept's raster image is not used, and no third-party
  artwork is involved (ADR 0006). The same SVG is the favicon.
  The wordmark beside it is live text, not artwork, in a
  rounded-first font stack (the homage's rounded letterforms);
  no font is bundled yet, so the stack falls back to the
  shell's own faces where no rounded face is installed.
- **The build stamp names the build.** Its text is
  `Pre-release v<version> <short hash>`. The version's one
  source of truth is the `VERSION` file at the repository
  root (0.2.0). `build-site.sh` generates `out/build-info.js`
  from it and from the git checkout the build runs in - the
  short hash of its HEAD, or `dev` outside a checkout - as a
  build artefact, never committed, in the same spirit as
  `shell.css`. `index.html` loads it before the shell; the
  shell reads it at startup and words the stamp. A page whose
  build-info never arrived (a partial assembly) falls back to
  `Pre-release v0.2.0 dev` rather than inventing a commit.
  The deploy workflow runs `build-site.sh` in a checkout, so
  a deployed page carries the real short hash of the commit
  it serves.
- **A social-preview image lives in `docs/`.** `docs/og.svg`
  is its source: the ring (its geometry reused exactly from
  the logo) and the wordmark on the toolbar's ground,
  #ADD65C, with the tagline set to the README's mission
  sentence, verbatim. `docs/og.png` is that artwork rendered
  at 1280x640, GitHub's social-preview size, by screenshotting
  the SVG in headless Chrome (Chrome 160, the development
  environment's puppeteer build) at exactly that size; the
  README wears it at its top, linked to the live demo. The
  render's letterforms are the renderer's - the SVG asks for
  the rounded stack and the build environment answers with
  its installed faces (DejaVu Sans) - so the PNG is to be
  re-rendered once a rounded font is bundled. Setting the
  image as the repository's social preview is a manual step
  in the repository's GitHub settings; neither the API nor
  the GitHub App can set it.

## Consequences

The shell's root is now a column: the toolbar, then a panes
row holding the workspace and the stage column (the narrow
layout stacks the panes instead). The toolbar's styles are
Stroke's own, so they live in Clay with the other shell styles
(ADR 0014), and its class names are shared constants like the
rest. Cutting a release now means editing `VERSION` - and,
until 1.0, nothing else about the stamp changes.
