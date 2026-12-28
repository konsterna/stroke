// Headless end-to-end verification of the assembled site
// (apps/web/out/, produced by build-site.sh).
//
// This is a verification harness, not part of the product: it
// loads the real static site into jsdom (the devDependency in
// apps/web/package.json), waits for the Haskell shell and the
// Blockly glue to come up, builds small programs out of real
// blocks in the injected workspace, and checks what the stage
// console shows after each one. It proves the whole wire - blocks
// -> workspace JSON -> Haskell parse -> evaluate -> console -
// works in the assembled site. It does NOT prove the site works
// in a real browser: jsdom is a DOM implementation, not a browser
// (docs/toolchain.md records the distinction).
//
// TypeScript under the project's strictest configuration
// (apps/web/tsconfig.json, ADR 0011), executed directly by Node's
// type stripping - which is why only erasable syntax appears
// here. The window it drives is jsdom's; the two Stroke
// properties on it are the FFI surface declared in
// apps/web/types/stroke-globals.d.ts.
//
// The harness is split by area, and then by kind. The
// checks live in the per-area modules (shell.mts, blocks.mts,
// pictures.mts, sound.mts, projects.mts, activities.mts,
// examples.mts), which run.mts, the runner, calls in order.
// The shared plumbing they stand on stands in two modules by
// kind: page.mts (the page and its faked browser APIs, the
// check primitives) and builders.mts (the block builders and
// the stage queries). This module only re-exports the two,
// so every area imports the one shared surface from here, as
// it always has.

export * from './page.mts';
export * from './builders.mts';
