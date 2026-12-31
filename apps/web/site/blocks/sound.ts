// Sound: music with values. A sound is a value like a number
// or a picture - it is built from notes and rests, composed in
// sequence (a melody: the second sound starts when the first
// ends) and together (a chord: both start at once), and
// transposed by semitones. Nothing here plays anything: the
// stage plays the sound the whole program evaluates to, when
// the learner presses its Play control, and these blocks only
// say what the sound is. The definitions and the Sound toolbox
// category; glue.ts assembles the categories in palette order.
// The types are in defs.ts, loaded before this file.
//
// The colour is 85, a yellow-green. Scratch's sound category
// is a pink, and Pictures already holds the homage's pink at
// 310; 85 is the hue in the strip's widest free gap - between
// Choice at 40 and Arithmetic at 120, far enough from both to
// tell apart at a glance - and it is kin to the toolbar's own
// complementary ground (ADR 0016), the one other place the
// shell wears this colour family.
//
// Every sound block's output carries the Sound check, and
// every sound input asks for it, so a sound only connects
// where a sound fits - the type decides the connector shape,
// as docs/SPEC.md promises. The number inputs (a pitch, a
// number of beats, a number of semitones) carry the Number
// check, like the arithmetic blocks' inputs. A pitch is a
// MIDI note number - 60 is middle C, each whole number one
// semitone - the numbering the wider music world already
// agrees on (ADR 0020).
//
// The two compositions wear the sandwich (ADR 0015), the way
// overlay does: the first sound on its own row inside, a
// second row led by a word - "then" for the melody, "with"
// for the chord - carrying the second sound, and a closing
// row. Time flows downward, the way Scratch's statement
// stack flows - except that what stacks here is composition,
// the only "one thing after another" Stroke has. The
// transpose wears the sandwich too, like turn and scale: the
// header carries the shift, the sound sits on its own row
// inside, and a closing row is the container's bottom arm.
//
// The toolbox entries arrive complete: a note holds its two
// shadow numbers (60, middle C, for one beat), a rest its one
// (one beat of silence), the compositions hold whole shadow
// notes, and the transpose holds a shadow note and its twelve
// semitones - an octave up, the shift a learner hears most
// clearly - so a freshly dragged-out block is already a
// program the core can evaluate and the stage can play.
//
// Two refinements of the phase after (ADR 0020, as amended)
// stand at the category's two ends. The pitch block is a
// number literal in named clothing: its two dropdowns - a
// note name and an octave - name the MIDI number a learner
// who does not yet read numbers as pitches can choose by
// name, and the core parses it to exactly that number; its
// output carries the Number check, because a number is what
// it is. The wave block is the transpose's sibling, a
// sandwich whose header carries a dropdown instead of a
// number: it gives the sound inside a waveform - a timbre -
// and where waves nest, the outer one wins.

const soundStyle = 'sound_blocks';

const soundBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_note',
    message0: 'note %1 for %2 beats',
    args0: [
      {type: 'input_value', name: 'PITCH', check: 'Number'},
      {type: 'input_value', name: 'BEATS', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Sound',
    style: soundStyle,
    tooltip:
      'A note: the first number is its pitch (a MIDI note number - ' +
      '60 is middle C), the second how many beats it sounds for.',
  },
  {
    type: 'stroke_pitch',
    message0: 'pitch %1 %2',
    args0: [
      {
        type: 'field_dropdown',
        name: 'NAME',
        options: [
          ['C', 'C'],
          ['C#', 'C#'],
          ['D', 'D'],
          ['D#', 'D#'],
          ['E', 'E'],
          ['F', 'F'],
          ['F#', 'F#'],
          ['G', 'G'],
          ['G#', 'G#'],
          ['A', 'A'],
          ['A#', 'A#'],
          ['B', 'B'],
        ],
      },
      {
        type: 'field_dropdown',
        name: 'OCTAVE',
        options: [
          ['2', '2'],
          ['3', '3'],
          ['4', '4'],
          ['5', '5'],
          ['6', '6'],
        ],
      },
    ],
    inputsInline: true,
    output: 'Number',
    style: soundStyle,
    tooltip:
      'A pitch chosen by name: the note name and its octave. ' +
      'It is the MIDI number of that name - C4, middle C, is 60 - ' +
      'so it fits anywhere a number fits.',
  },
  {
    type: 'stroke_rest',
    message0: 'rest %1 beats',
    args0: [{type: 'input_value', name: 'BEATS', check: 'Number'}],
    inputsInline: true,
    output: 'Sound',
    style: soundStyle,
    tooltip: 'Silence, for the number of beats: time passing with no note in it.',
  },
  {
    type: 'stroke_sequence',
    message0: '%1',
    args0: [{type: 'input_value', name: 'FIRST', check: 'Sound'}],
    message1: 'then %1',
    args1: [{type: 'input_value', name: 'SECOND', check: 'Sound'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the second sound, the
    // bottom arm of the container (ADR 0015).
    message2: '',
    args2: [],
    output: 'Sound',
    style: soundStyle,
    tooltip:
      'A melody: the first sound, then the second starts when the first ends.',
  },
  {
    type: 'stroke_together',
    message0: '%1',
    args0: [{type: 'input_value', name: 'FIRST', check: 'Sound'}],
    message1: 'with %1',
    args1: [{type: 'input_value', name: 'SECOND', check: 'Sound'}],
    // The closing row, as on the sequence block above.
    message2: '',
    args2: [],
    output: 'Sound',
    style: soundStyle,
    tooltip:
      'A chord: the two sounds start together, and the whole lasts ' +
      'as long as the longer of them.',
  },
  {
    type: 'stroke_transpose',
    message0: 'transpose by %1',
    args0: [{type: 'input_value', name: 'SEMITONES', check: 'Number'}],
    message1: '%1',
    args1: [{type: 'input_value', name: 'SOUND', check: 'Sound'}],
    // The closing row, as on the sequence block above.
    message2: '',
    args2: [],
    output: 'Sound',
    style: soundStyle,
    tooltip:
      'Shift every pitch of a sound by the number of semitones: ' +
      'up for a positive number, down for a negative one.',
  },
  {
    type: 'stroke_wave',
    message0: 'in a %1 wave',
    args0: [
      {
        type: 'field_dropdown',
        name: 'WAVE',
        options: [
          ['sine', 'SINE'],
          ['triangle', 'TRIANGLE'],
          ['square', 'SQUARE'],
        ],
      },
    ],
    message1: '%1',
    args1: [{type: 'input_value', name: 'SOUND', check: 'Sound'}],
    // The closing row, as on the sequence block above.
    message2: '',
    args2: [],
    output: 'Sound',
    style: soundStyle,
    tooltip:
      'Hear the sound inside in the chosen waveform - its timbre: ' +
      'sine is smooth and plain, triangle soft, square bright. ' +
      'A wave inside a wave: the outer one wins.',
  },
];

const soundToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Sound',
  categorystyle: 'sound_category',
  contents: [
    {
      kind: 'block',
      type: 'stroke_note',
      inputs: {PITCH: shadowNumber(60), BEATS: shadowNumber(1)},
    },
    {
      // The pitch block arrives naming middle C: the entry
      // states the fields, rather than leaving the arrival
      // to the octave dropdown's first option (defs.ts).
      kind: 'block',
      type: 'stroke_pitch',
      fields: {NAME: 'C', OCTAVE: '4'},
    },
    {
      kind: 'block',
      type: 'stroke_rest',
      inputs: {BEATS: shadowNumber(1)},
    },
    {
      kind: 'block',
      type: 'stroke_sequence',
      inputs: {FIRST: shadowNote(60, 1), SECOND: shadowNote(62, 1)},
    },
    {
      // The sequence chain (chains.ts, ADR 0023): the
      // sequence's rows, three to start with, the gear adding
      // and removing from there.
      kind: 'block',
      type: 'stroke_sequence_chain',
      extraState: {rowCount: 3},
      inputs: {
        ROW0: shadowNote(60, 1),
        ROW1: shadowNote(62, 1),
        ROW2: shadowNote(64, 1),
      },
    },
    {
      kind: 'block',
      type: 'stroke_together',
      inputs: {FIRST: shadowNote(60, 2), SECOND: shadowNote(64, 2)},
    },
    {
      // The together chain (chains.ts, ADR 0023): the
      // together's rows, three to start with - a triad - the
      // gear adding and removing from there.
      kind: 'block',
      type: 'stroke_together_chain',
      extraState: {rowCount: 3},
      inputs: {
        ROW0: shadowNote(60, 2),
        ROW1: shadowNote(64, 2),
        ROW2: shadowNote(67, 2),
      },
    },
    {
      kind: 'block',
      type: 'stroke_transpose',
      inputs: {SOUND: shadowNote(60, 1), SEMITONES: shadowNumber(12)},
    },
    {
      // The wave block arrives in the triangle waveform, the
      // waveform every unwaved sound already sounds in, so
      // dragging it out changes nothing until it is changed.
      kind: 'block',
      type: 'stroke_wave',
      fields: {WAVE: 'TRIANGLE'},
      inputs: {SOUND: shadowNote(60, 1)},
    },
  ],
};
