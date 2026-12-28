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
  sequenceChainBlock,
  togetherChainBlock,
  binaryBlock,
  connect,
  freshBlock,
  numberBlock,
  pageBlockly,
  canonicalJson,
  pitchBlock,
  playControl,
  tempoControl,
  tempoStatement,
  tempoStepButton,
  waveBlock,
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
  // performance of the program on the workspace - with the
  // tempo beside it, never inside it: the tempo is the
  // shell's own (ADR 0020, as amended), so a press records
  // the pair, and the checks below read the two apart. The
  // DOM checks wait for their condition, not the console, for
  // the picture checks' reason: consecutive sound programs can
  // show the same console text, so only the stage itself says
  // which program it is offering.
  interface PlayedPerformance {
    readonly eventsJson: string;
    readonly tempo: number;
  }
  const playedPerformances: PlayedPerformance[] = [];
  window.strokePlaySound = (
    eventsJson: string,
    tempoBeatsPerMinute: number,
  ): void => {
    playedPerformances.push({eventsJson, tempo: tempoBeatsPerMinute});
  };
  // A recorded performance, parsed and re-serialized, so the
  // comparison is of the data - events, numbers, and all - and
  // not of the JSON text's spacing.
  const playedEvents = (index: number): string =>
    JSON.stringify(
      JSON.parse(playedPerformances[index]?.eventsJson ?? 'null'),
    );
  // The tempo a recorded press was handed: the shell's tempo
  // at the moment of the press, asserted apart from the
  // performance it sounded.
  const playedTempo = (index: number): number | undefined =>
    playedPerformances[index]?.tempo;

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
            {start: 0, pitch: 60, beats: 1, wave: 'triangle'},
            {start: 1, pitch: 62, beats: 2, wave: 'triangle'},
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
        playedEvents(2) ===
          JSON.stringify([{start: 1, pitch: 60, beats: 1, wave: 'triangle'}]),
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
        playedEvents(3) ===
          JSON.stringify([{start: 0, pitch: 72, beats: 1, wave: 'triangle'}]),
    ),
  );

  // The sound chains (ADR 0023): the over chain's shape for
  // Sound's two compositions - one container whose rows fold
  // into the nested two-operand forms. Their shape is state,
  // so the sequence chain's checks also walk its rows up and
  // down through the block's saved-state entry point and read
  // the workspace serialization at each step, as the picture
  // chain's checks do.
  interface SavedChain {
    readonly extraState?: {readonly rowCount?: number};
    readonly inputs?: Readonly<Record<string, unknown>>;
  }
  const savedChain = (): SavedChain => {
    const saved = pageBlockly(window).serialization.workspaces.save(
      workspace,
    ) as {blocks: {blocks: SavedChain[]}};
    const top = saved.blocks.blocks[0];
    if (top === undefined) {
      throw new Error('The workspace saved no top block.');
    }
    return top;
  };
  const savedRowNames = (): string[] =>
    Object.keys(savedChain().inputs ?? {}).sort();

  workspace.clear();
  const melody = sequenceChainBlock(workspace, [
    noteBlock(workspace, 60, 1),
    noteBlock(workspace, 62, 1),
    noteBlock(workspace, 64, 2),
  ]);
  outcomes.push(
    await expectConsole('a melody of three notes in a sequence chain', '= <sound: 4 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the sequence chain\'s performance shifts each row\'s start',
      'three events: note 60 at 0, note 62 at 1, note 64 at 2 - ' +
        'each row starting when the rows above it have sounded, ' +
        'the nested sequences\' flattening, exactly',
      () =>
        playedPerformances.length === 5 &&
        playedEvents(4) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 1, wave: 'triangle'},
            {start: 1, pitch: 62, beats: 1, wave: 'triangle'},
            {start: 2, pitch: 64, beats: 2, wave: 'triangle'},
          ]),
    ),
  );
  outcomes.push(
    await expectCondition(
      'the sequence chain serializes its row count and its rows',
      'extraState rowCount 3, with ROW0, ROW1, ROW2 inputs - the ' +
        'shape a saved program carries and the core reads back',
      () =>
        savedChain().extraState?.rowCount === 3 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2',
    ),
  );

  // Rows added through the saved-state entry point: two more
  // rows, filled, and the serialization follows.
  melody.loadExtraState?.({rowCount: 5});
  connect(melody, 'ROW3', noteBlock(workspace, 65, 1));
  connect(melody, 'ROW4', restBlock(workspace, 1));
  outcomes.push(
    await expectConsole('the sequence chain grown to five rows', '= <sound: 6 beats>'),
  );
  outcomes.push(
    await expectCondition(
      'the grown sequence chain serializes five rows',
      'extraState rowCount 5, with ROW0 through ROW4 inputs',
      () =>
        savedChain().extraState?.rowCount === 5 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2,ROW3,ROW4',
    ),
  );

  // Rows removed the same way, down to the two-operand form.
  for (const name of ['ROW4', 'ROW3', 'ROW2']) {
    melody.getInput(name)?.connection?.targetBlock()?.dispose(false);
  }
  melody.loadExtraState?.({rowCount: 2});
  outcomes.push(
    await expectConsole('the sequence chain shrunk back to two rows', '= <sound: 2 beats>'),
  );
  outcomes.push(
    await expectCondition(
      'the shrunk sequence chain serializes two rows',
      'extraState rowCount 2, with ROW0 and ROW1 inputs only',
      () =>
        savedChain().extraState?.rowCount === 2 &&
        savedRowNames().join(',') === 'ROW0,ROW1',
    ),
  );

  // The round trip itself: the saved workspace loads back into
  // a cleared workspace and saves to the same serialization.
  const savedOnce = pageBlockly(window).serialization.workspaces.save(workspace);
  workspace.clear();
  pageBlockly(window).serialization.workspaces.load(savedOnce, workspace);
  outcomes.push(
    await expectConsole('the sequence chain after a save and load round trip', '= <sound: 2 beats>'),
  );
  outcomes.push(
    await expectCondition(
      'the round trip saves to the same serialization',
      'the reloaded workspace serializes exactly as the saved one did',
      () =>
        canonicalJson(
          pageBlockly(window).serialization.workspaces.save(workspace),
        ) === canonicalJson(savedOnce),
    ),
  );

  // The chord lasts three beats, a length no earlier program
  // here shows: the console text is then this program's own,
  // so the Play press below is known to offer this chord and
  // not the two-beat program before it - the same care the
  // checks above take wherever a press depends on the text.
  workspace.clear();
  togetherChainBlock(workspace, [
    noteBlock(workspace, 60, 3),
    noteBlock(workspace, 64, 3),
    noteBlock(workspace, 67, 3),
  ]);
  outcomes.push(
    await expectConsole('a chord of three notes in a together chain', '= <sound: 3 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the together chain\'s events all start at beat 0',
      'three events, every one at start 0 - the rows sound at ' +
        'once, the nested togethers\' flattening, exactly',
      () =>
        playedPerformances.length === 6 &&
        playedEvents(5) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 3, wave: 'triangle'},
            {start: 0, pitch: 64, beats: 3, wave: 'triangle'},
            {start: 0, pitch: 67, beats: 3, wave: 'triangle'},
          ]),
    ),
  );
  outcomes.push(
    await expectCondition(
      'the together chain serializes its row count and its rows',
      'extraState rowCount 3, with ROW0, ROW1, ROW2 inputs',
      () =>
        savedChain().extraState?.rowCount === 3 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2',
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
  outcomes.push(
    await expectCondition(
      'a non-sound value offers no tempo control either',
      'the stage holds no .tempo for a number; the tempo stands ' +
        'with Play, and Play is not offered',
      () => tempoControl() === null,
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

  // The pitch block (ADR 0020, as amended): a number literal
  // in named clothing. On its own the console reads it as the
  // number it names - middle C is 60 - and a note built on it
  // plays the performance the same note built on the number
  // plays, because there is only the one number underneath.
  workspace.clear();
  pitchBlock(workspace, 'C', '4');
  outcomes.push(
    await expectConsole('a pitch block on its own is its number', '= 60'),
  );

  workspace.clear();
  const noteOnPitch = freshBlock(workspace, 'stroke_note');
  connect(noteOnPitch, 'PITCH', pitchBlock(workspace, 'C', '4'));
  connect(noteOnPitch, 'BEATS', numberBlock(workspace, 1));
  outcomes.push(
    await expectConsole('a note built on a pitch block', '= <sound: 1 beat>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the note on a pitch block plays pitch 60, as the number does',
      'the one event is note 60 for 1 beat at 0, in the triangle ' +
        'wave - the performance of the note on the number 60, exactly',
      () =>
        playedPerformances.length === 7 &&
        playedEvents(6) ===
          JSON.stringify([{start: 0, pitch: 60, beats: 1, wave: 'triangle'}]),
    ),
  );
  outcomes.push(
    await expectCondition(
      'the press is handed the starting tempo, 120',
      'the tempo beside the performance is 120 beats per minute - ' +
        'the shell\'s starting tempo, untouched so far',
      () => playedTempo(6) === 120,
    ),
  );
  outcomes.push(
    await expectCondition(
      'the stage offers a tempo control beside Play',
      'a .tempo stands in the stage, stating 120 beats per minute',
      () =>
        tempoControl() !== null &&
        tempoStatement() === '120 beats per minute',
    ),
  );

  // The wave block: timbre as a value operation. Over a
  // sequence it reaches every event the sequence flattens
  // to; over a together, every voice of the chord.
  workspace.clear();
  waveBlock(
    workspace,
    sequenceBlock(workspace, noteBlock(workspace, 60, 1), noteBlock(workspace, 62, 1)),
    'SQUARE',
  );
  outcomes.push(
    await expectConsole('a sequence in a square wave', '= <sound: 2 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the wave sets every event of the sequence',
      'both events carry the square wave - the operation covers ' +
        'the whole sound it wraps, not its first note',
      () =>
        playedPerformances.length === 8 &&
        playedEvents(7) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 1, wave: 'square'},
            {start: 1, pitch: 62, beats: 1, wave: 'square'},
          ]),
    ),
  );

  // The chord lasts three beats, a length the program before
  // it does not show: the console text is then this program's
  // own, so the press below is known to offer this chord and
  // not the two-beat sequence before it - the care the chain
  // checks above take wherever a press depends on the text.
  workspace.clear();
  waveBlock(
    workspace,
    togetherBlock(workspace, noteBlock(workspace, 60, 3), noteBlock(workspace, 64, 3)),
    'SINE',
  );
  outcomes.push(
    await expectConsole('a chord in a sine wave', '= <sound: 3 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the wave sets every voice of the chord',
      'both events carry the sine wave - together\'s voices are ' +
        'the wave\'s whole subtree too',
      () =>
        playedPerformances.length === 9 &&
        playedEvents(8) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 3, wave: 'sine'},
            {start: 0, pitch: 64, beats: 3, wave: 'sine'},
          ]),
    ),
  );

  // The tempo control: one step faster, and the next press
  // carries the new tempo beside the very same performance -
  // the tempo changes the call, never the data. The tempo
  // then survives an edit of the workspace: it is the
  // shell's state, not the program's.
  tempoStepButton('+')?.click();
  outcomes.push(
    await expectCondition(
      'one step faster states 125 beats per minute',
      'the tempo control\'s statement follows the step',
      () => tempoStatement() === '125 beats per minute',
    ),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the faster press hands the same performance at tempo 125',
      'the events are the chord\'s, unchanged, and the tempo ' +
        'beside them is 125 - tempo is performance, not content',
      () =>
        playedPerformances.length === 10 &&
        playedEvents(9) === playedEvents(8) &&
        playedTempo(9) === 125,
    ),
  );

  workspace.clear();
  noteBlock(workspace, 64, 1);
  outcomes.push(
    await expectConsole('a new program after the tempo step', '= <sound: 1 beat>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the tempo survives an edit of the workspace',
      'the new program\'s press still carries tempo 125: editing ' +
        'the program does not reset the shell\'s tempo',
      () =>
        playedPerformances.length === 11 &&
        playedEvents(10) ===
          JSON.stringify([{start: 0, pitch: 64, beats: 1, wave: 'triangle'}]) &&
        playedTempo(10) === 125,
    ),
  );
}
