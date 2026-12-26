// The project checks (ADR 0021): the autosave, the reload
// that restores it, the download's bytes, the load that
// replaces the workspace, the refusals that leave it
// standing, and New. They run while the opening checks'
// 1 + 2 program stands in the workspace, and they rebuild
// it before handing the page back to blocks.mts.

import type {WorkspaceSvg} from 'blockly';
import {
  harnessStorageData,
  harnessAlerts,
  downloadedBlobs,
  openPage,
  sleep,
  waitFor,
  expectConsole,
  expectAlert,
  expectCondition,
  checkNow,
  binaryBlock,
  fileMenuButton,
  fileMenuList,
  fileMenuItem,
  pageBlockly,
  canonicalJson,
  pickFileWith,
  window,
  setHarnessConfirmAnswer,
} from './harness.mts';

export async function runProjectChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // Project files (ADR 0021), exercised end to end while this
  // program - 1 + 2, three blocks - stands in the workspace.
  //
  // The autosave first: every workspace report writes the
  // workspace serialization to the browser's store under the
  // glue's one key, so the store now holds exactly this
  // program.
  outcomes.push(
    checkNow(
      'the autosave holds the current workspace',
      canonicalJson(
        JSON.parse(harnessStorageData.get('stroke.autosave') ?? 'null'),
      ) === canonicalJson(pageBlockly(window).serialization.workspaces.save(workspace)),
      'the store\'s stroke.autosave is this workspace\'s ' +
        'serialization, written by the report the console answered',
    ),
  );

  // A reload, staged as a second page over the same store: the
  // autosaved program comes back on its own, evaluated.
  const secondPage = openPage();
  const secondWindow = secondPage.window;
  const secondDocument = secondWindow.document;
  const secondConsoleText = (): string | null =>
    secondDocument.querySelector('#console')?.textContent ?? null;
  try {
    await waitFor(
      'the reopened page to restore the autosaved program',
      () => secondConsoleText() === '= 3',
      20000,
    );
    console.log(
      'PASS reopening the page restores the autosaved program: ' +
        'the new page\'s console shows "= 3" without a touch',
    );
    outcomes.push(true);
  } catch {
    console.log(
      'FAIL reopening the page restores the autosaved program: ' +
        `last seen ${JSON.stringify(secondConsoleText())}`,
    );
    outcomes.push(false);
  }
  outcomes.push(
    checkNow(
      'the reopened page holds the same blocks',
      secondWindow.strokeWorkspace !== undefined &&
        secondWindow.strokeWorkspace.getAllBlocks(false).length === 3,
      'the second page\'s workspace holds the add and its two ' +
        'numbers, restored from the store alone',
    ),
  );
  secondWindow.close();
  outcomes.push(
    checkNow(
      'the restore showed no alert',
      harnessAlerts.length === 0,
      'the autosave came back silently, as it should - a ' +
        'reload is not a refusal, and no dialog answered it',
    ),
  );

  // Save to your computer: the downloaded bytes are the project
  // file the core renders - the format name, version 1, and
  // this workspace - captured at the object-URL boundary the
  // harness fakes, which is where the glue hands the file to
  // the browser.
  downloadedBlobs.length = 0;
  fileMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'the menu opens for the download',
      'the list stands open',
      () => fileMenuList() !== null,
    ),
  );
  fileMenuItem('Save to your computer')?.click();
  outcomes.push(
    await expectCondition(
      'choosing Save closes the menu and offers one file',
      'the list is gone and exactly one blob was handed to the ' +
        'browser',
      () => fileMenuList() === null && downloadedBlobs.length === 1,
    ),
  );
  const downloadedText = await downloadedBlobs[0]?.text();
  const downloadedFile: unknown = JSON.parse(downloadedText ?? 'null');
  outcomes.push(
    checkNow(
      'the downloaded file is the project file for this workspace',
      typeof downloadedFile === 'object' &&
        downloadedFile !== null &&
        (downloadedFile as {format?: unknown}).format ===
          'stroke-project' &&
        (downloadedFile as {version?: unknown}).version === 1 &&
        canonicalJson(
          (downloadedFile as {workspace?: unknown}).workspace,
        ) === canonicalJson(pageBlockly(window).serialization.workspaces.save(workspace)),
      'format "stroke-project", version 1, and the workspace ' +
        'is this program\'s serialization - the shape the core ' +
        'parser reads back',
    ),
  );

  // Load from your computer, with a file for a different
  // program (4 + 5): the workspace is replaced and the console
  // answers for the new program.
  const loadableProject = JSON.stringify({
    format: 'stroke-project',
    version: 1,
    workspace: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'stroke_add',
            inputs: {
              A: {block: {type: 'stroke_number', fields: {NUM: 4}}},
              B: {block: {type: 'stroke_number', fields: {NUM: 5}}},
            },
          },
        ],
      },
    },
  });
  await pickFileWith(loadableProject);
  outcomes.push(
    await expectConsole(
      'loading a project file replaces the workspace',
      '= 9',
    ),
  );
  outcomes.push(
    checkNow(
      'the loaded workspace holds the file\'s program',
      workspace.getAllBlocks(false).length === 3,
      'the add of 4 and 5 stands where 1 + 2 stood',
    ),
  );
  outcomes.push(
    checkNow(
      'a successful load shows no alert',
      harnessAlerts.length === 0,
      'no dialog answered the load - the console did, with "= 9"',
    ),
  );

  // The refusals: each is shown as an alert, Scratch's way
  // (issue #43) - a learner who just picked a file is looking
  // at the dialog, not at the console pane - and none of them
  // touches the workspace: the loaded program (three blocks)
  // stands behind every dialog.
  const workspaceSurvived = (): boolean =>
    workspace.getAllBlocks(false).length === 3;
  await pickFileWith(
    '{"format":"someone-elses-project","version":1,"workspace":{"blocks":{"blocks":[]}}}',
  );
  outcomes.push(
    await expectAlert(
      'a file of another format is refused by name',
      'That file is not a Stroke project.',
    ),
  );
  outcomes.push(
    checkNow(
      'the refused file left the workspace untouched',
      workspaceSurvived(),
      'the add of 4 and 5 still stands',
    ),
  );
  await pickFileWith('these are just words, not a project');
  outcomes.push(
    await expectAlert(
      'a file that is not JSON is refused the same way',
      'That file is not a Stroke project.',
    ),
  );
  outcomes.push(
    checkNow(
      'the non-project file left the workspace untouched',
      workspaceSurvived(),
      'the add of 4 and 5 still stands',
    ),
  );
  await pickFileWith(
    '{"format":"stroke-project","version":99,"workspace":{"blocks":{"languageVersion":0,"blocks":[]}}}',
  );
  outcomes.push(
    await expectAlert(
      'a file from a newer Stroke is refused by name',
      'That project was made by a newer Stroke, and this Stroke cannot open it yet.',
    ),
  );
  outcomes.push(
    checkNow(
      'the newer file left the workspace untouched',
      workspaceSurvived(),
      'the add of 4 and 5 still stands',
    ),
  );
  await pickFileWith(
    '{"format":"stroke-project","version":1,"workspace":42}',
  );
  outcomes.push(
    await expectAlert(
      'a file whose workspace cannot be read is refused by name',
      "That project's blocks could not be read.",
    ),
  );
  outcomes.push(
    checkNow(
      'the unreadable file left the workspace untouched',
      workspaceSurvived(),
      'the add of 4 and 5 still stands',
    ),
  );
  await pickFileWith(
    '{"format":"stroke-project","version":1,"workspace":{"blocks":{"languageVersion":0,"blocks":[{"type":"stroke_teleport"}]}}}',
  );
  outcomes.push(
    await expectAlert(
      'a file whose blocks the editor cannot build is refused by name',
      "That project's blocks could not be loaded into the workspace.",
    ),
  );
  outcomes.push(
    checkNow(
      'the unloadable file left the workspace untouched',
      workspaceSurvived(),
      'the add of 4 and 5 still stands - the glue restored it',
    ),
  );

  // New: the one destructive item asks first. With the dialog
  // answered no, nothing changes; answered yes, the workspace
  // is cleared and the console says so.
  setHarnessConfirmAnswer(false);
  fileMenuButton()?.click();
  await waitFor('the File menu to open for New', () => fileMenuList() !== null, 5000);
  fileMenuItem('New')?.click();
  await sleep(500);
  outcomes.push(
    checkNow(
      'New answered no changes nothing',
      workspaceSurvived() && fileMenuList() === null,
      'the program still stands and the menu closed',
    ),
  );
  setHarnessConfirmAnswer(true);
  fileMenuButton()?.click();
  await waitFor('the File menu to reopen for New', () => fileMenuList() !== null, 5000);
  fileMenuItem('New')?.click();
  outcomes.push(
    await expectConsole(
      'New answered yes clears the workspace',
      'The workspace is empty - there is no program yet.',
    ),
  );
  outcomes.push(
    checkNow(
      'the cleared workspace holds no blocks',
      workspace.getAllBlocks(false).length === 0,
      'the canvas is empty, as the console says',
    ),
  );

  // Rebuild the 1 + 2 program the checks below start from.
  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('add block with 1 and 2, rebuilt', '= 3'));
}
