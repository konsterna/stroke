// The activity checks: the activity skeleton (ADR 0026) -
// the frame block standing in the workspace, the shell's
// activity mode and its controls, and runs driven end to end.
//
// A run needs events, and the checks deliver them at the two
// boundaries the shell itself uses (harness.mts): a stage
// click arrives through window.strokeOnStageClick, the call
// the glue's pixel mapping makes, and a tick through
// window.strokeOnActivityTick, the call the shell's timer
// makes - so what is driven is the shell's real run machinery,
// with the events counted rather than waited for. One
// honesty note: the page's real timer also fires while these
// checks run, so a live run receives its ticks too. The
// checks are written to hold anyway - the click activities
// answer a tick with the model unchanged, so a timer tick
// moves nothing they assert exactly, and the tick activity
// asserts only that its model grows while running and stops
// growing when stopped, which is the timer's own behaviour
// stated as a check.

import type {BlockSvg, WorkspaceSvg} from 'blockly';
import {
  activityControl,
  activityControlLabels,
  activityControls,
  activityTick,
  activityBlock,
  anyPatternBlock,
  canonicalJson,
  checkNow,
  clickPatternBlock,
  connect,
  consoleText,
  editMenuButton,
  editMenuItems,
  expectCondition,
  expectConsole,
  freshBlock,
  lambdaBlock,
  matchBlock,
  matchCaseBlock,
  namePatternBlock,
  numberBlock,
  pageBlockly,
  sleep,
  stageClick,
  stageShapes,
  tickPatternBlock,
  turboModeFlag,
  varBlock,
  window,
  workspaceChangedCallback,
} from './harness.mts';

// An add block over two blocks already built: the harness's
// binaryBlock takes numbers, and an activity's arithmetic is
// over names.
function addBlocks(
  workspace: WorkspaceSvg,
  a: BlockSvg,
  b: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_add');
  connect(block, 'A', a);
  connect(block, 'B', b);
  return block;
}

// A circle block whose radius is a block already built.
function circleOf(workspace: WorkspaceSvg, radius: BlockSvg): BlockSvg {
  const block = freshBlock(workspace, 'stroke_circle');
  connect(block, 'RADIUS', radius);
  return block;
}

// The view of the activities below: the model, drawn as a
// circle whose radius it is - so the stage shows the model
// as a size, and the console names it as a number.
function circleView(workspace: WorkspaceSvg): BlockSvg {
  return lambdaBlock(
    workspace,
    'model',
    circleOf(workspace, varBlock(workspace, 'model')),
  );
}

// The counter activity: the model starts at 10, a click adds
// the click's two coordinates to it, anything else (a tick)
// leaves it alone, and the view draws it as a circle.
function counterActivity(workspace: WorkspaceSvg): BlockSvg {
  const clickBody = addBlocks(
    workspace,
    addBlocks(workspace, varBlock(workspace, 'model'), varBlock(workspace, 'x')),
    varBlock(workspace, 'y'),
  );
  const update = lambdaBlock(
    workspace,
    'event',
    lambdaBlock(
      workspace,
      'model',
      matchBlock(workspace, varBlock(workspace, 'event'), [
        matchCaseBlock(
          workspace,
          clickPatternBlock(
            workspace,
            namePatternBlock(workspace, 'x'),
            namePatternBlock(workspace, 'y'),
          ),
          clickBody,
        ),
        matchCaseBlock(
          workspace,
          anyPatternBlock(workspace),
          varBlock(workspace, 'model'),
        ),
      ]),
    ),
  );
  return activityBlock(
    workspace,
    numberBlock(workspace, 10),
    update,
    circleView(workspace),
  );
}

// The ticker activity: the model starts at 0, a tick adds
// one to it, anything else leaves it alone.
function tickerActivity(workspace: WorkspaceSvg): BlockSvg {
  const update = lambdaBlock(
    workspace,
    'event',
    lambdaBlock(
      workspace,
      'model',
      matchBlock(workspace, varBlock(workspace, 'event'), [
        matchCaseBlock(
          workspace,
          tickPatternBlock(workspace, namePatternBlock(workspace, 't')),
          addBlocks(workspace, varBlock(workspace, 'model'), numberBlock(workspace, 1)),
        ),
        matchCaseBlock(
          workspace,
          anyPatternBlock(workspace),
          varBlock(workspace, 'model'),
        ),
      ]),
    ),
  );
  return activityBlock(
    workspace,
    numberBlock(workspace, 0),
    update,
    circleView(workspace),
  );
}

// The refusing activity: its update has a case for a tick
// and no case for a click, so a click delivered to a run of
// it is the refusal a match makes when no case fits.
function refusingActivity(workspace: WorkspaceSvg): BlockSvg {
  const update = lambdaBlock(
    workspace,
    'event',
    lambdaBlock(
      workspace,
      'model',
      matchBlock(workspace, varBlock(workspace, 'event'), [
        matchCaseBlock(
          workspace,
          tickPatternBlock(workspace, namePatternBlock(workspace, 't')),
          varBlock(workspace, 'model'),
        ),
      ]),
    ),
  );
  return activityBlock(
    workspace,
    numberBlock(workspace, 0),
    update,
    circleView(workspace),
  );
}

// The number the console is showing as a value, if it is
// showing one: "= 19" answers 19, anything else answers null.
function consoleValue(): number | null {
  const text = consoleText();
  if (text === null || !text.startsWith('= ')) return null;
  const parsed = Number(text.slice(2));
  return Number.isNaN(parsed) ? null : parsed;
}

export async function runActivityChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // Expression mode first, for contrast: a lone number is
  // evaluated live, as it always has been, and the stage
  // carries no activity controls - the mode is the
  // workspace's, and this workspace holds no frame.
  workspace.clear();
  numberBlock(workspace, 5);
  outcomes.push(
    await expectConsole('an expression still evaluates live', '= 5'),
  );
  outcomes.push(
    checkNow(
      'an expression workspace has no activity controls',
      activityControls().length === 0,
      'no Run, Stop, or Reset stands on the stage without a frame',
    ),
  );

  // The counter activity, built standing in the workspace:
  // before any run, the stage shows the starting state - the
  // model in the console, its circle on the stage - and the
  // controls stand ready.
  workspace.clear();
  counterActivity(workspace);
  outcomes.push(
    await expectConsole(
      'an activity shows its starting model before it runs',
      '= 10',
    ),
  );
  outcomes.push(
    checkNow(
      'the starting view is drawn on the stage',
      stageShapes().length === 1 &&
        stageShapes()[0]?.getAttribute('r') === '10',
      'one circle of radius 10, the starting model drawn',
    ),
  );
  outcomes.push(
    checkNow(
      'the activity controls stand ready',
      JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['▶ Run', '↺ Reset']),
      'Run and Reset stand on the stage, and Stop does not',
    ),
  );

  // The frame round trip: the whole activity serializes as
  // ordinary blocks, and a cleared workspace loaded with the
  // serialization holds the same activity, saving to the same
  // serialization again.
  const savedActivity =
    pageBlockly(window).serialization.workspaces.save(workspace);
  workspace.clear();
  outcomes.push(
    await expectConsole(
      'a cleared workspace is empty again',
      'The workspace is empty - there is no program yet.',
    ),
  );
  pageBlockly(window).serialization.workspaces.load(savedActivity, workspace);
  outcomes.push(
    await expectConsole('the reloaded activity shows its starting model', '= 10'),
  );
  outcomes.push(
    checkNow(
      'the frame round trip saves to the same serialization',
      canonicalJson(
        pageBlockly(window).serialization.workspaces.save(workspace),
      ) === canonicalJson(savedActivity),
      'the frame and its three slots survive a save and a load whole',
    ),
  );

  // A run, driven by clicks: Run starts it, and each click
  // the stage receives moves the model by the click's
  // coordinates, the stage redrawing the model as it goes.
  activityControl('▶ Run')?.click();
  outcomes.push(
    await expectCondition(
      'a running activity offers Stop',
      'the controls of a run are Stop and Reset',
      () =>
        JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['■ Stop', '↺ Reset']),
    ),
  );
  stageClick(3, 4);
  outcomes.push(
    await expectConsole('a click adds its coordinates to the model', '= 17'),
  );
  outcomes.push(
    checkNow(
      'the stage redraws the model after a click',
      stageShapes()[0]?.getAttribute('r') === '17',
      'the circle grows to radius 17 with the model',
    ),
  );
  stageClick(1, 1);
  outcomes.push(
    await expectConsole('a second click adds its own coordinates', '= 19'),
  );

  // Stop halts the run where it stands: the controls go back
  // to offering Run, and a click after it changes nothing.
  activityControl('■ Stop')?.click();
  outcomes.push(
    await expectCondition(
      'a stopped activity offers Run again',
      'the controls of a halted run are Run and Reset',
      () =>
        JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['▶ Run', '↺ Reset']),
    ),
  );
  stageClick(5, 5);
  await sleep(300);
  outcomes.push(
    checkNow(
      'a click after Stop changes nothing',
      consoleText() === '= 19',
      'the model stands at 19, where the run was halted',
    ),
  );

  // Reset starts the activity over: the starting model is
  // shown again, computed afresh from init.
  activityControl('↺ Reset')?.click();
  outcomes.push(
    await expectConsole('Reset shows the starting model again', '= 10'),
  );

  // Editing stops a run: start one, move it, then change the
  // program - the shell re-reads the workspace, the run is
  // over, and the new program's starting state is what
  // stands, unmoved by clicks meant for the old run.
  activityControl('▶ Run')?.click();
  stageClick(3, 4);
  outcomes.push(
    await expectConsole('the run moves before the edit', '= 17'),
  );
  const frame = workspace
    .getAllBlocks(false)
    .find((block) => block.type === 'stroke_activity');
  const initBlock = frame
    ?.getInput('INIT')
    ?.connection?.targetBlock();
  initBlock?.setFieldValue('100', 'NUM');
  outcomes.push(
    await expectConsole(
      'editing the workspace ends the run and shows the new start',
      '= 100',
    ),
  );
  outcomes.push(
    checkNow(
      'the edited program is not running',
      JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['▶ Run', '↺ Reset']),
      'Run stands ready again; the edit stopped the run',
    ),
  );
  stageClick(1, 1);
  await sleep(300);
  outcomes.push(
    checkNow(
      'a click meant for the old run changes nothing',
      consoleText() === '= 100',
      'the new starting model stands at 100; no run is live to deliver to',
    ),
  );

  // The ticker: ticks move the model while the run is live -
  // three delivered here, plus whatever the page's own timer
  // delivers, so the assertion is growth, not a count - and
  // Stop ends the growth.
  workspace.clear();
  tickerActivity(workspace);
  outcomes.push(
    await expectConsole('the ticker shows its starting model', '= 0'),
  );
  activityControl('▶ Run')?.click();
  activityTick();
  activityTick();
  activityTick();
  outcomes.push(
    await expectCondition(
      'ticks advance the model while the run is live',
      'the model passes the three delivered ticks',
      () => (consoleValue() ?? 0) >= 3,
    ),
  );
  activityControl('■ Stop')?.click();
  await sleep(200);
  const haltedAt = consoleValue();
  await sleep(400);
  outcomes.push(
    checkNow(
      'the model stops advancing when the run stops',
      haltedAt !== null && consoleValue() === haltedAt,
      `the model stands at ${haltedAt} across a pause after Stop`,
    ),
  );

  // Turbo Mode (ADR 0031): the same ticker, sped up. The
  // Edit menu's item turns the mode on; the run then takes
  // only the page's own timer for company - no ticks are
  // delivered by hand - and the count must pass 150 well
  // inside the five seconds the plain rate's own interval
  // (1000/30 ms a step) needs for those steps. The count is
  // polled for with patience - how fast a loaded machine
  // lands its bursts is the machine's business, not the
  // claim's - and the elapsed time is what is asserted
  // against the floor, with a second to spare. The mode is
  // stood down again afterwards, so the checks that follow
  // run unturboed.
  workspace.clear();
  tickerActivity(workspace);
  outcomes.push(
    await expectConsole('the turbo ticker shows its starting model', '= 0'),
  );
  editMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'the Edit menu opens over the ticker',
      'the Turbo Mode item stands in the list',
      () => editMenuItems().length === 1,
    ),
  );
  editMenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'turbo stands on for the ticker run',
      'the wire published the mode when the item was picked',
      () => turboModeFlag(),
    ),
  );
  activityControl('▶ Run')?.click();
  const turboStart = Date.now();
  let turboCount = consoleValue() ?? 0;
  const turboPatience = Date.now() + 10000;
  while (turboCount <= 150 && Date.now() < turboPatience) {
    await sleep(25);
    turboCount = consoleValue() ?? 0;
  }
  const turboElapsed = Date.now() - turboStart;
  const tickerControlsAtRead = activityControlLabels().join('|');
  activityControl('■ Stop')?.click();
  outcomes.push(
    checkNow(
      'a turboed run outruns the plain rate',
      turboCount > 150 && turboElapsed < 4000,
      `the model reached ${turboCount} in ${turboElapsed} ms ` +
        'on the timer alone; the plain rate needs five seconds ' +
        'of its own interval to pass 150 ' +
        `[controls at read: ${tickerControlsAtRead}]`,
    ),
  );
  editMenuButton()?.click();
  await expectCondition(
    'the Edit menu opens for the way back',
    'the Turbo Mode item stands in the list',
    () => editMenuItems().length === 1,
  );
  editMenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'turbo stands down after the ticker run',
      'the published flag is false once more',
      () => !turboModeFlag(),
    ),
  );

  // A report is not always an edit. The glue hands the shell
  // the workspace's serialization on every change it hears,
  // and a build's own events can still be settling when Run
  // is pressed, so a late report may name the very workspace
  // the shell already holds. Such a repeat is not an edit and
  // must not stop a run (ADR 0026, as amended): the run below
  // is driven, reported at with its own serialization, and
  // driven again - it must stand past where the driving left
  // it, still live, the repeat having moved nothing.
  workspace.clear();
  tickerActivity(workspace);
  outcomes.push(
    await expectConsole(
      'the repeat-report ticker shows its starting model',
      '= 0',
    ),
  );
  activityControl('▶ Run')?.click();
  activityTick();
  activityTick();
  activityTick();
  outcomes.push(
    await expectCondition(
      'the repeat-report run is live and driven',
      'the model passes the three delivered ticks',
      () => (consoleValue() ?? 0) >= 3,
    ),
  );
  const driven = consoleValue() ?? 0;
  workspaceChangedCallback()(
    JSON.stringify(
      pageBlockly(window).serialization.workspaces.save(workspace),
    ),
  );
  activityTick();
  outcomes.push(
    await expectCondition(
      'an identical report is not an edit and does not stop the run',
      'the model stands past the driven point and Stop still stands',
      () =>
        (consoleValue() ?? 0) > driven &&
        activityControlLabels().includes('■ Stop'),
    ),
  );
  activityControl('■ Stop')?.click();

  // A refusal inside a run: the refusing activity has no
  // case for a click, so delivering one stops the run and
  // the console words the refusal - and the stopped run
  // takes no more events.
  workspace.clear();
  refusingActivity(workspace);
  outcomes.push(
    await expectConsole('the refusing activity shows its starting model', '= 0'),
  );
  activityControl('▶ Run')?.click();
  stageClick(1, 2);
  outcomes.push(
    await expectConsole(
      'a click no case fits stops the run with its refusal',
      "None of the match's cases fits the value.",
    ),
  );
  outcomes.push(
    await expectCondition(
      'the refused run is stopped',
      'the controls offer Run again after the refusal',
      () =>
        JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['▶ Run', '↺ Reset']),
    ),
  );
  stageClick(1, 2);
  await sleep(300);
  outcomes.push(
    checkNow(
      'the refused run takes no more events',
      consoleText() === "None of the match's cases fits the value.",
      'the refusal stands; nothing is delivered after it',
    ),
  );

  // The frame's pairing refusals, through the shell's
  // callback with hand-written workspaces the editor's
  // connections would never build: two frames, and a frame
  // beside a loose block. The editor's own workspace is
  // re-reported afterwards, so the page is left as it was.
  const report = workspaceChangedCallback();
  report(
    '{"blocks":{"blocks":[{"type":"stroke_activity"},{"type":"stroke_activity"}]}}',
  );
  outcomes.push(
    await expectConsole(
      'two frames are refused by name',
      'A program has one activity frame, but the workspace has 2.',
    ),
  );
  report(
    '{"blocks":{"blocks":[{"type":"stroke_activity"},{"type":"stroke_number","fields":{"NUM":5}}]}}',
  );
  outcomes.push(
    await expectConsole(
      'a frame beside a loose block is refused by name',
      'The activity frame is the whole program, but the workspace has 2 separate blocks.',
    ),
  );
  report(
    JSON.stringify(
      pageBlockly(window).serialization.workspaces.save(workspace),
    ),
  );
  outcomes.push(
    await expectConsole(
      'the real workspace is reported again',
      '= 0',
    ),
  );

  // Leave the page drained for the areas that follow: an
  // empty workspace, honestly reported.
  workspace.clear();
  outcomes.push(
    await expectConsole(
      'the activity checks leave an empty workspace',
      'The workspace is empty - there is no program yet.',
    ),
  );
}
