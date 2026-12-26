// The sound checks (ADR 0020): programs whose value is a
// sound, the Play control the stage offers for them, and
// the performance data a press hands to the audio layer -
// asserted at that boundary, because jsdom cannot hear.

import type {WorkspaceSvg} from 'blockly';
import {
  expectConsole,
  expectCondition,
  circleBlock,
  noteBlock,
  restBlock,
  sequenceBlock,
  togetherBlock,
  transposeBlock,
  binaryBlock,
  playControl,
  window,
} from './harness.mts';

export async function runSoundChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // Sound (ADR 0020): a program whose value is a sound shows
  // "= <sound: N beats>" in the console, like every value, and
  // the stage offers a Play control for it. jsdom cannot hear -
  // it has no Web Audio - so these checks assert at the data
  // boundary, as the task of this harness always is: the
  // recorder below stands in for the glue's audio layer at
  // window.strokePlaySound, and the performance JSON the shell
  // hands over on a press must be exactly the flattened
  // performance of the program on the workspace. The DOM
  // checks wait for their condition, not the console, for the
  // picture checks' reason: consecutive sound programs can
  // show the same console text, so only the stage itself says
  // which program it is offering.
  const playedPerformances: string[] = [];
  window.strokePlaySound = (eventsJson: string): void => {
    playedPerformances.push(eventsJson);
  };
  // A recorded performance, parsed and re-serialized, so the
  // comparison is of the data - events, numbers, and all - and
  // not of the JSON text's spacing.
  const playedEvents = (index: number): string =>
    JSON.stringify(JSON.parse(playedPerformances[index] ?? 'null'));

  workspace.clear();
  noteBlock(workspace, 60, 1);
  outcomes.push(
    await expectConsole('a note block on its own', '= <sound: 1 beat>'),
  );
  outcomes.push(
    await expectCondition(
      'the stage offers a Play control for a sound value',
      'a .play-sound button stands in the stage, labelled Play',
      () =>
        playControl() !== null &&
        (playControl()?.textContent ?? '').includes('Play'),
    ),
  );

  workspace.clear();
  sequenceBlock(workspace, noteBlock(workspace, 60, 1), noteBlock(workspace, 62, 2));
  outcomes.push(
    await expectConsole('a melody of two notes in sequence', '= <sound: 3 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'pressing Play hands the melody\'s performance to the audio layer',
      'one performance: note 60 for 1 beat at 0, then note 62 for ' +
        '2 beats starting at 1 - the sequence\'s flattening, exactly',
      () =>
        playedPerformances.length === 1 &&
        playedEvents(0) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 1},
            {start: 1, pitch: 62, beats: 2},
          ]),
    ),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'pressing Play again hands the performance over again',
      'a second, identical performance arrives: the restart is a ' +
        'fresh playing of the same value, not a continuation',
      () =>
        playedPerformances.length === 2 && playedEvents(1) === playedEvents(0),
    ),
  );

  workspace.clear();
  sequenceBlock(workspace, restBlock(workspace, 1), noteBlock(workspace, 60, 1));
  outcomes.push(
    await expectConsole('a rest, then a note', '= <sound: 2 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the rest moves the note\'s start in the performance',
      'the one event starts at beat 1: the rest is time in the ' +
        'performance, not an event in it',
      () =>
        playedPerformances.length === 3 &&
        playedEvents(2) === JSON.stringify([{start: 1, pitch: 60, beats: 1}]),
    ),
  );

  workspace.clear();
  togetherBlock(workspace, noteBlock(workspace, 60, 2), noteBlock(workspace, 67, 1));
  outcomes.push(
    await expectConsole('two notes played together', '= <sound: 2 beats>'),
  );

  workspace.clear();
  transposeBlock(workspace, noteBlock(workspace, 60, 1), 12);
  outcomes.push(
    await expectConsole(
      'a note transposed by twelve semitones',
      '= <sound: 1 beat>',
    ),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the transposition reaches the performance as pitch 72',
      'the one event is note 72 for 1 beat at 0 - an octave above ' +
        'the written 60',
      () =>
        playedPerformances.length === 4 &&
        playedEvents(3) === JSON.stringify([{start: 0, pitch: 72, beats: 1}]),
    ),
  );

  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('a number program after the sounds', '= 3'));
  outcomes.push(
    await expectCondition(
      'a non-sound value offers no Play control',
      'the stage holds no .play-sound for a number; there is nothing to hear',
      () => playControl() === null,
    ),
  );

  workspace.clear();
  circleBlock(workspace, 50);
  outcomes.push(
    await expectConsole('a picture program after the sounds', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'a picture offers no Play control either',
      'the stage holds no .play-sound for a picture',
      () => playControl() === null,
    ),
  );
}
