// Pictures: drawing with values. A picture is a value like a
// number or a list - it is built from shapes, painted with a
// colour, moved and turned and scaled by blocks that take a
// picture and give a picture back, and composed with overlay.
// Nothing here draws anything: the stage draws the picture the
// whole program evaluates to, and these blocks only say what
// the picture is. The definitions and the Pictures toolbox
// category; glue.ts assembles the categories in palette order.
// The types are in defs.ts, loaded before this file.
//
// The colour is 310, a magenta-pink. Scratch's looks category
// is a purple, and the homage echoes Scratch's mapping at a
// shifted hue (docs/SPEC.md); Binding already holds the violet
// at 270 and Lists the red at 345, so Pictures takes the hue
// between them that neither uses, far enough from both to tell
// apart at a glance.
//
// Every block's output carries the Picture check, and every
// picture input asks for it, so a picture only connects where a
// picture fits - the type decides the connector shape, as
// docs/SPEC.md promises. The number inputs (a radius, a move,
// a number of degrees) carry the Number check, like the
// arithmetic blocks' inputs.
//
// The toolbox entries arrive complete: shapes hold shadow
// numbers, and the composing blocks hold whole shadow pictures
// (a circle, a rectangle), so a freshly dragged-out block is
// already a program the core can evaluate and the stage can
// draw. The overlay's reading is drawing order - "… then … on
// top": the first picture is drawn first, the second lands on
// top of it, the same order the core's Overlay takes them in
// and the order a Draw block's lines accumulate in later.

const picturesColour = 310;

// The colour block's dropdown: each visible name paired with
// the value Blockly serializes for it, which is the name in
// capitals - the string the core parser reads, matching
// exactly the palette of the core's Colour type.
const colourOptions: readonly (readonly [string, string])[] = [
  ['red', 'RED'],
  ['orange', 'ORANGE'],
  ['yellow', 'YELLOW'],
  ['green', 'GREEN'],
  ['blue', 'BLUE'],
  ['purple', 'PURPLE'],
  ['pink', 'PINK'],
  ['brown', 'BROWN'],
  ['black', 'BLACK'],
  ['white', 'WHITE'],
  ['teal', 'TEAL'],
];

const picturesBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_circle',
    message0: 'circle %1',
    args0: [{type: 'input_value', name: 'RADIUS', check: 'Number'}],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'A filled circle, as wide across as twice the number.',
  },
  {
    type: 'stroke_rectangle',
    message0: 'rectangle %1 × %2',
    args0: [
      {type: 'input_value', name: 'WIDTH', check: 'Number'},
      {type: 'input_value', name: 'HEIGHT', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'A filled rectangle: the first number wide, the second tall.',
  },
  {
    type: 'stroke_blank',
    message0: 'blank',
    args0: [],
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'The empty picture: nothing drawn. Overlaying it changes nothing.',
  },
  {
    type: 'stroke_memo',
    message0: 'Memo',
    args0: [],
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'Memo himself, as a picture: colour him, move him, put him on top.',
  },
  {
    type: 'stroke_overlay',
    message0: '%1 then %2 on top',
    args0: [
      {type: 'input_value', name: 'FIRST', check: 'Picture'},
      {type: 'input_value', name: 'SECOND', check: 'Picture'},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip:
      'Draw the first picture, then the second on top of it: one picture made of both.',
  },
  {
    type: 'stroke_colour',
    message0: 'colour %1 %2',
    args0: [
      {type: 'input_value', name: 'PIC', check: 'Picture'},
      {type: 'field_dropdown', name: 'COLOUR', options: colourOptions},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip:
      'Paint a picture in a colour. A part that already has a colour of its own keeps it.',
  },
  {
    type: 'stroke_move',
    message0: 'move %1 by %2, %3',
    args0: [
      {type: 'input_value', name: 'PIC', check: 'Picture'},
      {type: 'input_value', name: 'DX', check: 'Number'},
      {type: 'input_value', name: 'DY', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'Move a picture: right by the first number, up by the second.',
  },
  {
    type: 'stroke_rotate',
    message0: 'turn %1 by %2°',
    args0: [
      {type: 'input_value', name: 'PIC', check: 'Picture'},
      {type: 'input_value', name: 'DEGREES', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'Turn a picture counter-clockwise, by a number of degrees.',
  },
  {
    type: 'stroke_scale',
    message0: 'scale %1 by %2',
    args0: [
      {type: 'input_value', name: 'PIC', check: 'Picture'},
      {type: 'input_value', name: 'FACTOR', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    colour: picturesColour,
    tooltip: 'Make a picture bigger or smaller: every size times the number.',
  },
];

const picturesToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Pictures',
  colour: '310',
  contents: [
    {
      kind: 'block',
      type: 'stroke_circle',
      inputs: {RADIUS: shadowNumber(50)},
    },
    {
      kind: 'block',
      type: 'stroke_rectangle',
      inputs: {WIDTH: shadowNumber(80), HEIGHT: shadowNumber(50)},
    },
    {kind: 'block', type: 'stroke_blank'},
    {kind: 'block', type: 'stroke_memo'},
    {
      kind: 'block',
      type: 'stroke_overlay',
      inputs: {FIRST: shadowCircle(50), SECOND: shadowRectangle(80, 50)},
    },
    {
      kind: 'block',
      type: 'stroke_colour',
      inputs: {PIC: shadowCircle(50)},
    },
    {
      kind: 'block',
      type: 'stroke_move',
      inputs: {
        PIC: shadowCircle(50),
        DX: shadowNumber(25),
        DY: shadowNumber(25),
      },
    },
    {
      kind: 'block',
      type: 'stroke_rotate',
      inputs: {PIC: shadowRectangle(80, 50), DEGREES: shadowNumber(45)},
    },
    {
      kind: 'block',
      type: 'stroke_scale',
      inputs: {PIC: shadowCircle(50), FACTOR: shadowNumber(2)},
    },
  ],
};
