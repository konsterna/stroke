// The example checks: the ten sample projects in the
// repository's examples/ folder, loaded through the real
// project-load path - the File menu's Load, with the file's
// own text - and checked against the one promise each sample
// makes in examples/README.md. The samples are teaching
// material a learner imports; a change to the language, the
// blocks, or the shell that silently breaks one of them is a
// change that breaks a learner's first hour, so the samples
// are verified like everything else, from the files on disk
// rather than from copies of their programs kept here. The
// folder's listing is itself a check: a sample added without
// a promise here, or a promise whose file is gone, fails.

import type {WorkspaceSvg} from 'blockly';
import {
  activityControl,
  activityControlLabels,
  activityTick,
  checkNow,
  consoleText,
  editMenuButton,
  editMenuItems,
  expectCondition,
  expectConsole,
  harnessAlerts,
  pickFileWith,
  playControl,
  sampleFileNames,
  sampleFileText,
  sleep,
  stageClick,
  stagePicture,
  turboModeFlag,
} from './harness.mts';

// The samples, in the order examples/README.md presents
// them: the listing check below compares the folder against
// this list exactly, so the two cannot drift apart quietly.
const sampleFiles = [
  '01-first-picture.stroke.json',
  '02-little-house.stroke.json',
  '03-doubling-a-list.stroke.json',
  '04-how-many-altogether.stroke.json',
  '05-a-short-tune.stroke.json',
  '06-first-or-empty.stroke.json',
  '07-click-follower.stroke.json',
  '08-counting-seconds.stroke.json',
  '09-click-painting.stroke.json',
  '10-drifting-ball.stroke.json',
];

// Load one sample the way a learner does, and check the load
// itself: no refusal alert answers it (a refused file would
// leave the previous workspace standing and say so in a
// dialog). Returns the file's text, as loaded.
async function loadSample(
  outcomes: boolean[],
  name: string,
): Promise<void> {
  const text = sampleFileText(name);
  const alertsBefore = harnessAlerts.length;
  await pickFileWith(text);
  outcomes.push(
    checkNow(
      `loading ${name} is accepted`,
      harnessAlerts.length === alertsBefore,
      'no alert answered the load - the file opened',
    ),
  );
}

// The number the console is showing as a value, read exactly
// as the console writes numbers: a whole number, or a
// numerator over a denominator. Anything else answers null.
function consoleNumber(): number | null {
  const text = consoleText();
  if (text === null || !text.startsWith('= ')) return null;
  const body = text.slice(2);
  const parts = body.split('/');
  if (parts.length === 2) {
    const numerator = Number(parts[0]);
    const denominator = Number(parts[1]);
    return !Number.isNaN(numerator) &&
      !Number.isNaN(denominator) &&
      denominator !== 0
      ? numerator / denominator
      : null;
  }
  const parsed = Number(body);
  return Number.isNaN(parsed) ? null : parsed;
}

// The circles a drawn picture holds outside Memo's own group:
// the shapes a sample itself drew, as opposed to Memo's
// shell, head, and eye, which are circles too.
function drawnCircles(): Element[] {
  const svg = stagePicture();
  if (svg === null) return [];
  return Array.from(svg.querySelectorAll('circle')).filter(
    (circle) => circle.closest('g.memo') === null,
  );
}

const circlesOfRadius = (radius: string): Element[] =>
  drawnCircles().filter((circle) => circle.getAttribute('r') === radius);

// Press Run and wait until the run is the state the stage
// shows: the controls of a live run are Stop and Reset.
async function startRun(outcomes: boolean[], name: string): Promise<void> {
  activityControl('▶ Run')?.click();
  outcomes.push(
    await expectCondition(
      `${name} starts running`,
      'the controls of a live run are Stop and Reset',
      () =>
        JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['■ Stop', '↺ Reset']),
    ),
  );
}

// Press Stop and wait until the halted state stands: the
// controls offer Run again.
async function stopRun(outcomes: boolean[], name: string): Promise<void> {
  activityControl('■ Stop')?.click();
  outcomes.push(
    await expectCondition(
      `${name} stops`,
      'the controls of a halted run are Run and Reset',
      () =>
        JSON.stringify(activityControlLabels()) ===
        JSON.stringify(['▶ Run', '↺ Reset']),
    ),
  );
}

export async function runExampleChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // The folder holds exactly the promised samples: a file
  // with no promise here, or a promise with no file, fails
  // this check before any of them is loaded.
  const listing: string[] = sampleFileNames();
  outcomes.push(
    checkNow(
      'the examples folder holds the ten samples',
      JSON.stringify(listing) === JSON.stringify(sampleFiles),
      `the folder's project files are the ten the checks ` +
        `promise, in order; saw ${JSON.stringify(listing)}`,
    ),
  );
  const loadable = sampleFiles.filter((name) => listing.includes(name));

  // 01 - a first picture: the console names a picture, and
  // the stage holds Memo with the sample's circle over him.
  if (loadable.includes('01-first-picture.stroke.json')) {
    await loadSample(outcomes, '01-first-picture.stroke.json');
    outcomes.push(await expectConsole('01-first-picture', '= <picture>'));
    outcomes.push(
      await expectCondition(
        'the first picture draws its circle over Memo',
        'Memo stands on the stage and one circle of radius 25 ' +
          'is drawn over him',
        () =>
          stagePicture()?.querySelector('g.memo') !== null &&
          circlesOfRadius('25').length === 1,
      ),
    );
  }

  // 02 - a little house: walls, a roof, and a sun on the
  // stage together.
  if (loadable.includes('02-little-house.stroke.json')) {
    await loadSample(outcomes, '02-little-house.stroke.json');
    outcomes.push(await expectConsole('02-little-house', '= <picture>'));
    outcomes.push(
      await expectCondition(
        'the house stands with its roof and sun',
        'a rectangle 60 wide, a triangle for the roof, and ' +
          'the sun, a circle of radius 12',
        () => {
          const svg = stagePicture();
          return (
            svg !== null &&
            svg.querySelector('rect[width="60"]') !== null &&
            svg.querySelector('polygon') !== null &&
            circlesOfRadius('12').length === 1
          );
        },
      ),
    );
  }

  // 03 - doubling a list: the console shows the doubled list.
  if (loadable.includes('03-doubling-a-list.stroke.json')) {
    await loadSample(outcomes, '03-doubling-a-list.stroke.json');
    outcomes.push(
      await expectConsole('03-doubling-a-list', '= [2, 4, 6, 8]'),
    );
  }

  // 04 - how many altogether: the fold's sum.
  if (loadable.includes('04-how-many-altogether.stroke.json')) {
    await loadSample(outcomes, '04-how-many-altogether.stroke.json');
    outcomes.push(await expectConsole('04-how-many-altogether', '= 15'));
  }

  // 05 - a short tune: four beats of sound, and the Play
  // control a sound value brings with it.
  if (loadable.includes('05-a-short-tune.stroke.json')) {
    await loadSample(outcomes, '05-a-short-tune.stroke.json');
    outcomes.push(
      await expectConsole('05-a-short-tune', '= <sound: 4 beats>'),
    );
    outcomes.push(
      checkNow(
        'the tune can be played',
        playControl() !== null,
        'the Play control stands on the stage for the sound',
      ),
    );
  }

  // 06 - first or empty: the match answers the list's first
  // item.
  if (loadable.includes('06-first-or-empty.stroke.json')) {
    await loadSample(outcomes, '06-first-or-empty.stroke.json');
    outcomes.push(await expectConsole('06-first-or-empty', '= 7'));
  }

  // 07 - click follower: the starting model is the centre as
  // [0, 0]; a run, given one click, makes the click's point
  // the model and draws the circle there.
  if (loadable.includes('07-click-follower.stroke.json')) {
    const name = '07-click-follower';
    await loadSample(outcomes, `${name}.stroke.json`);
    outcomes.push(await expectConsole(name, '= [0, 0]'));
    await startRun(outcomes, name);
    stageClick(30, 20);
    outcomes.push(
      await expectConsole('a click becomes the model', '= [30, 20]'),
    );
    outcomes.push(
      await expectCondition(
        'the follower circle is drawn at the click',
        'the circle of radius 20 stands moved right 30 and up 20',
        () =>
          circlesOfRadius('20').some(
            (circle) =>
              circle.parentElement?.getAttribute('transform') ===
              'translate(30 -20)',
          ),
      ),
    );
    await stopRun(outcomes, name);
  }

  // 08 - counting seconds: the model starts at 0; in a run it
  // becomes the tick's seconds, and the stage's circle is
  // three times that, the cap aside. The page's own timer
  // delivers ticks too, so the seconds are read, not counted:
  // the run is stopped first, and the frozen model and the
  // frozen circle are compared.
  if (loadable.includes('08-counting-seconds.stroke.json')) {
    const name = '08-counting-seconds';
    await loadSample(outcomes, `${name}.stroke.json`);
    outcomes.push(await expectConsole(name, '= 0'));
    await startRun(outcomes, name);
    activityTick();
    activityTick();
    activityTick();
    outcomes.push(
      await expectCondition(
        'the seconds advance in a run',
        'the model leaves 0 behind',
        () => (consoleNumber() ?? 0) > 0,
      ),
    );
    await stopRun(outcomes, name);
    const seconds = consoleNumber() ?? 0;
    const circle = stagePicture()?.querySelector('circle');
    const radius = Number(circle?.getAttribute('r') ?? Number.NaN);
    const expected = Math.min(3 * seconds, 60);
    outcomes.push(
      checkNow(
        'the circle grows with the seconds',
        seconds > 0 && Math.abs(radius - expected) < 0.05,
        `the model is ${seconds} seconds and the circle's ` +
          `radius is ${radius}, three times that (capped at 60)`,
      ),
    );
  }

  // 09 - click painting: the model is the painting, a
  // picture, blank at the start; two clicks in a run leave
  // two circles standing on it, where they were clicked.
  if (loadable.includes('09-click-painting.stroke.json')) {
    const name = '09-click-painting';
    await loadSample(outcomes, `${name}.stroke.json`);
    outcomes.push(await expectConsole(name, '= <picture>'));
    outcomes.push(
      checkNow(
        'the painting starts blank',
        circlesOfRadius('10').length === 0,
        'no painted circle stands on the stage yet',
      ),
    );
    await startRun(outcomes, name);
    stageClick(30, 20);
    stageClick(-40, -10);
    outcomes.push(
      await expectCondition(
        'two clicks paint two circles',
        'two circles of radius 10 stand on the stage',
        () => circlesOfRadius('10').length === 2,
      ),
    );
    const transforms = circlesOfRadius('10').map((circle) =>
      circle.parentElement?.getAttribute('transform'),
    );
    outcomes.push(
      checkNow(
        'the painted circles stand where they were clicked',
        transforms.includes('translate(30 -20)') &&
          transforms.includes('translate(-40 10)'),
        `the circles stand at the two clicked points; saw ` +
          JSON.stringify(transforms),
      ),
    );
    await stopRun(outcomes, name);
  }

  // 10 - drifting ball: the model starts at the left edge,
  // -90; ticks move it right by 5 a step, and past the right
  // edge it wraps to -90 and crosses again. The page's timer
  // ticks too, so the check drives ticks and watches the
  // console: the ball is seen away from the edge, then seen
  // back at it - the wrap, observed rather than timed. The
  // driving bound is patience, not a frame rate: the wrap
  // needs some forty ticks to land, and how fast a loaded
  // machine lands them is the machine's business, not the
  // claim's - the old bound of eighty drives assumed an
  // answer rate the CI runner did not have (the deploy run
  // of 2026-12-30 stopped at x 65, still climbing, when the
  // drives ran out). Two thousand drives is the hang guard
  // only: a ball that never wraps still fails, when they
  // run out.
  if (loadable.includes('10-drifting-ball.stroke.json')) {
    const name = '10-drifting-ball';
    await loadSample(outcomes, `${name}.stroke.json`);
    outcomes.push(await expectConsole(name, '= -90'));
    outcomes.push(
      checkNow(
        'the ball starts at the left edge',
        circlesOfRadius('10').some(
          (circle) =>
            circle.parentElement?.getAttribute('transform') ===
            'translate(-90 0)',
        ),
        'the ball of radius 10 stands at x -90, centred in height',
      ),
    );
    await startRun(outcomes, name);
    let moved = false;
    let wrapped = false;
    for (let step = 0; step < 2000 && !wrapped; step++) {
      activityTick();
      await sleep(25);
      const value = consoleNumber();
      if (value !== null && value > -90) moved = true;
      if (moved && value === -90) wrapped = true;
    }
    outcomes.push(
      checkNow(
        'the ball drifts right and wraps to the left edge',
        moved && wrapped,
        moved
          ? 'the model left -90, climbed by fives, and came ' +
            'back to -90 past the right edge'
          : 'the model never left -90; no drift was observed',
      ),
    );
    await stopRun(outcomes, name);
    const resting = consoleNumber();
    outcomes.push(
      checkNow(
        'the stopped ball stands at the model',
        resting !== null &&
          circlesOfRadius('10').some(
            (circle) =>
              circle.parentElement?.getAttribute('transform') ===
              `translate(${resting} 0)`,
          ),
        `the ball stands at x ${resting}, the model the ` +
          'console names',
      ),
    );

    // The same ball, turboed (ADR 0031): Turbo Mode on, the
    // activity reset to its start, and the run driven by the
    // page's timer alone - no ticks delivered by hand. The
    // burst inside the timer's calls must carry the ball
    // through the same landmarks - away from the edge, then
    // wrapped back to it. The states are the plain run's
    // states; only the painting between them is skipped. The
    // bound is patience, not a frame rate - the lesson the
    // plain check above learned on the CI runner: how fast a
    // loaded machine lands its bursts is the machine's
    // business, not the claim's. (That turbo outruns the
    // plain rate is the counting activity's claim to prove,
    // in activities.mts, where the plain rate's ceiling is a
    // count the timer's own interval sets.)
    editMenuButton()?.click();
    outcomes.push(
      await expectCondition(
        'the Edit menu opens over the ball',
        'the Turbo Mode item stands in the list',
        () => editMenuItems().length === 1,
      ),
    );
    editMenuItems()[0]?.click();
    outcomes.push(
      await expectCondition(
        'turbo stands on for the ball',
        'the wire published the mode when the item was picked',
        () => turboModeFlag(),
      ),
    );
    activityControl('↺ Reset')?.click();
    outcomes.push(await expectConsole(name, '= -90'));
    await startRun(outcomes, name);
    // The landmarks, judged as the plain run's check judges
    // them, with one allowance for the burst's speed: a burst
    // can carry the ball past the edge between two polls, so
    // the wrap shows itself either as the edge value itself
    // or as the value falling - the wrap is the only fall the
    // ball ever makes.
    let turboMoved = false;
    let turboWrapped = false;
    let previous: number | null = null;
    const turboDeadline = Date.now() + 10000;
    while (Date.now() < turboDeadline && !turboWrapped) {
      await sleep(25);
      const value = consoleNumber();
      if (value !== null && value > -90) turboMoved = true;
      if (turboMoved && value === -90) turboWrapped = true;
      if (previous !== null && value !== null && value < previous) {
        turboWrapped = true;
      }
      if (value !== null) previous = value;
    }
    outcomes.push(
      checkNow(
        'the turboed ball drifts and wraps on the timer alone',
        turboMoved && turboWrapped,
        turboWrapped
          ? 'the model left -90 and came back to it on the ' +
            'timer alone, no ticks driven by hand'
          : 'the ball did not complete its wrap on the ' +
            'timer alone within the patience bound',
      ),
    );
    await stopRun(outcomes, name);
    editMenuButton()?.click();
    await expectCondition(
      'the Edit menu opens for the way back',
      'the Turbo Mode item stands in the list',
      () => editMenuItems().length === 1,
    );
    editMenuItems()[0]?.click();
    outcomes.push(
      await expectCondition(
        'turbo stands down after the ball',
        'the published flag is false once more',
        () => !turboModeFlag(),
      ),
    );
  }

  // Leave the page as the areas before left it: an empty
  // workspace, honestly reported.
  workspace.clear();
  outcomes.push(
    await expectConsole(
      'the example checks leave an empty workspace',
      'The workspace is empty - there is no program yet.',
    ),
  );
}
