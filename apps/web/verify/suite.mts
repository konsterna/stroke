// The in-page runner of the verify harness (ADR 0028): the
// driver (run.mts) opens the assembled site in Chromium and
// injects this suite as a module script; the suite waits for
// the Haskell shell and the Blockly glue to come up, then
// calls the per-area check modules in the order the checks
// have always run, because the areas share one page and build
// on each other's programs. Its PASS and FAIL lines are the
// page's console lines, which the driver forwards to its own
// stdout; its verdict goes back through the driver's finish
// bridge, and the driver exits with it.

import {
  consoleText,
  finishSuite,
  messageOf,
  pageErrors,
  waitFor,
  window,
} from './harness.mts';
import {
  runCategoryStripChecks,
  runSettingsMenuChecks,
  runEditMenuChecks,
  runLanguageChecks,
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
  await runSettingsMenuChecks(outcomes, workspace);
  await runEditMenuChecks(outcomes);
  await runLanguageChecks(outcomes, workspace);
  await runNarrowLayoutChecks(outcomes, workspace);

  if (pageErrors.length > 0) {
    console.log(`Page errors observed (informational): ${pageErrors.length}`);
    for (const message of pageErrors.slice(0, 5)) console.log(`  ${message}`);
  }

  const failures = outcomes.filter((passed) => !passed).length;
  if (failures > 0) {
    console.log(`${failures} check(s) failed.`);
  } else {
    console.log('All end-to-end checks passed.');
  }
  await finishSuite(failures);
}

main().catch(async (error: unknown) => {
  console.log(`FAIL harness: ${messageOf(error)}`);
  if (pageErrors.length > 0) {
    for (const message of pageErrors.slice(0, 5)) {
      console.log(`  page error: ${message}`);
    }
  }
  await finishSuite(1);
});
