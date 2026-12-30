// Headless end-to-end verification of the assembled site
// (apps/web/out/, produced by build-site.sh), in a real
// browser (ADR 0028).
//
// This is a verification harness, not part of the product: the
// driver (run.mts) opens the real static site in Chromium and
// injects the suite (suite.mts), which waits for the Haskell
// shell and the Blockly glue to come up, builds small
// programs out of real blocks in the injected workspace, and
// checks what the stage console shows after each one. It
// proves the whole wire - blocks -> workspace JSON -> Haskell
// parse -> evaluate -> console - works in the assembled site,
// in the same kind of browser a learner opens.
//
// TypeScript under the project's strictest configuration
// (apps/web/tsconfig.json, ADR 0011), transpiled by the
// driver - which is why only erasable syntax appears
// here. The window it drives is the page's own; the two Stroke
// properties on it are the FFI surface declared in
// apps/web/types/stroke-globals.d.ts.
//
// The harness is split by area, and then by kind. The
// checks live in the per-area modules (shell.mts, blocks.mts,
// pictures.mts, sound.mts, projects.mts, activities.mts,
// examples.mts), which suite.mts, the in-page runner, calls in order.
// The shared plumbing they stand on stands in two modules by
// kind: page.mts (the page and its recorded browser
// boundaries, the check primitives) and builders.mts (the
// block builders and the stage queries). This module only
// re-exports the two, so every area imports the one shared
// surface from here, as it always has.

export * from './page.mts';
export * from './builders.mts';
