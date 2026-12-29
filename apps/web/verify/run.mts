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
// The harness is split by area. This file is only the runner:
// the shared plumbing (the page, its faked browser APIs, the
// check primitives, the block builders) lives in harness.mts,
// and the checks live in the per-area modules - shell.mts,
// blocks.mts, pictures.mts, sound.mts, projects.mts,
// tags.mts, activities.mts, examples.mts - which main calls in the
// order the checks have always run, because the areas share
// one page and build on each other's programs.
//
// Run from apps/web, after ./build-site.sh:
//   node verify/run.mts        (or: pnpm verify)

import {
  consoleText,
  messageOf,
  pageErrors,
  waitFor,
  window,
} from './harness.mts';
import {
  runCategoryStripChecks,
  runNarrowLayoutChecks,
  runToolbarAndFileMenuChecks,
} from './shell.mts';
import {runExpressionChecks, runOpeningChecks} from './blocks.mts';
import {runPictureChecks} from './pictures.mts';
import {runProjectChecks} from './projects.mts';
import {runSoundChecks} from './sound.mts';
import {runTagChecks} from './tags.mts';
import {runActivityChecks} from './activities.mts';
import {runExampleChecks} from './examples.mts';

async function main(): Promise<void> {
  await waitFor('the Haskell shell to render #console', () => consoleText() !== null);
  await waitFor(
    'the glue to inject Blockly (window.strokeWorkspace)',
    () => window.strokeWorkspace !== undefined,
  );
  const workspace = window.strokeWorkspace;
  if (workspace === undefined) {
    throw new Error('The glue did not publish window.strokeWorkspace.');
  }
  console.log('Shell and editor are up.');

  const outcomes: boolean[] = [];

  await runToolbarAndFileMenuChecks(outcomes);
  await runOpeningChecks(outcomes, workspace);
  await runProjectChecks(outcomes, workspace);
  await runExpressionChecks(outcomes, workspace);
  await runPictureChecks(outcomes, workspace);
  await runSoundChecks(outcomes, workspace);
  await runTagChecks(outcomes, workspace);
  await runActivityChecks(outcomes, workspace);
  await runExampleChecks(outcomes, workspace);
  runCategoryStripChecks(outcomes);
  await runNarrowLayoutChecks(outcomes, workspace);

  if (pageErrors.length > 0) {
    console.log(`Page errors observed (informational): ${pageErrors.length}`);
    for (const message of pageErrors.slice(0, 5)) console.log(`  ${message}`);
  }

  window.close();
  const failures = outcomes.filter((passed) => !passed).length;
  if (failures > 0) {
    console.log(`${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log('All end-to-end checks passed.');
}

main().catch((error: unknown) => {
  console.log(`FAIL harness: ${messageOf(error)}`);
  if (pageErrors.length > 0) {
    for (const message of pageErrors.slice(0, 5)) {
      console.log(`  page error: ${message}`);
    }
  }
  process.exit(1);
});
