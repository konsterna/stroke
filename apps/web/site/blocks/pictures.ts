// Pictures: drawing with values. A picture is a value like a
// number or a list - it is built from shapes, painted with a
// color, moved and turned and scaled by blocks that take a
// picture and give a picture back, and composed with overlay.
// Nothing here draws anything: the stage draws the picture the
// whole program evaluates to, and these blocks only say what
// the picture is. The definitions and the Pictures toolbox
// category; glue.ts assembles the categories in palette order.
// The types are in defs.ts, loaded before this file.
//
// The colour is 310, a magenta-pink. Scratch's looks category
// is a purple, and the homage echoes Scratch's mapping at a
// shifted hue (docs/spec/homage.md); Binding already holds the
// at 270 and Lists the red at 345, so Pictures takes the hue
// between them that neither uses, far enough from both to tell
// apart at a glance.
//
// Every picture block's output carries the Picture check, and
// every picture input asks for it, so a picture only connects
// where a picture fits - the type decides the connector shape,
// as docs/SPEC.md promises. Colors are values too (ADR 0018):
// the two color blocks carry the Color check, and the color
// block's COLOR input asks for it, so a color only connects
// where a color fits. The number inputs (a radius, a move,
// a number of degrees, a color's components) carry the Number
// check, like the arithmetic blocks' inputs.
//
// The toolbox entries arrive complete: shapes hold shadow
// numbers, the composing blocks hold whole shadow pictures
// (a circle, a rectangle), the color block holds a shadow
// named color, and the rgb block holds its three shadow
// numbers (255, 0, 0 - red, the mixture a learner expects
// those numbers to make), so a freshly dragged-out block is
// already a program the core can evaluate and the stage can
// draw. The overlay's reading is drawing order - "… then … on
// top": the first picture is drawn first, the second lands on
// top of it, the same order the core's Overlay takes them in
// and the order a Draw block's lines accumulate in later. The
// overlay wears the sandwich too (ADR 0015): the first
// picture on its own row inside, a second row led by "over"
// carrying the second picture - the let's "in" row, one
// category over - and a closing row, so "A over B" reads
// downward instead of stretching sideways.
//
// The four blocks that take a picture and give one back -
// color, move, turn, scale - wear the sandwich (ADR 0015):
// each is a function from picture to picture, so putting one
// inside another is function composition. Stroke has no
// procedures at all; composition is the only "one thing after
// another" the language has, so the downward axis that in
// Scratch belongs to the statement stack belongs in Stroke
// to composition. The header row carries the verb
// and its own small inputs (the degrees, the factor; the
// move's two numbers take a labelled row each, for the reason
// the move block's own comment gives); the picture sits on
// its own row inside the block; and an empty closing row is
// the container's bottom arm. A chain like
// move (turn (scale (circle))) stacks a row at a time instead
// of stretching into one long pill. The color block's first
// row inside is its COLOR input - the color is a block of its
// own now, not a dropdown on the color block (ADR 0018) - and
// its picture takes the row under it.

const picturesStyle = 'pictures_blocks';

// One color of the palette: the name a learner knows it by,
// the value Blockly serializes for it - the name in capitals,
// the string the core parser reads - and its shade.
//
// The shades are a mirror: colorHex in the core
// (src/Stroke/Picture.hs) is the canonical table, the one
// place the palette's shades are written for the language,
// and the hexes here copy it so the named-color block's
// dropdown can draw each color's swatch in its true shade.
// If a shade ever changes, it changes in the core first and
// this table follows.
interface PaletteColor {
  readonly name: string;
  readonly value: string;
  readonly hex: string;
}

const paletteColors: readonly PaletteColor[] = [
  {name: 'red', value: 'RED', hex: '#E74C3C'},
  {name: 'orange', value: 'ORANGE', hex: '#E67E22'},
  {name: 'yellow', value: 'YELLOW', hex: '#F1C40F'},
  {name: 'green', value: 'GREEN', hex: '#2ECC71'},
  {name: 'blue', value: 'BLUE', hex: '#3498DB'},
  {name: 'purple', value: 'PURPLE', hex: '#9B59B6'},
  {name: 'pink', value: 'PINK', hex: '#F472B6'},
  {name: 'brown', value: 'BROWN', hex: '#A0522D'},
  {name: 'black', value: 'BLACK', hex: '#222222'},
  {name: 'white', value: 'WHITE', hex: '#FFFFFF'},
  {name: 'teal', value: 'TEAL', hex: '#2AA198'},
];

// A color's label: the color's swatch and its name side by
// side, drawn as one inline SVG image. A Blockly dropdown
// option is a string or an image, never both, so the name is
// baked into the graphic beside the circle; the dropdown
// shows it in the open menu and on the closed field, and a
// learner picks a color by its color and reads its name too.
// The name also rides along as the image's alt text. The
// thin grey ring keeps the pale colors - white above all -
// visible against the menu's light ground.
//
// Every label is 16 tall. The circle takes the left 16
// units and the name follows it, set at 11 and allowed 7
// units a letter, with a little air at the end - so each
// label is exactly as wide as its name needs and no wider.
function colorSwatch(color: PaletteColor): FieldDropdownImage {
  const height = 16;
  const width = 22 + color.name.length * 7;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<circle cx="8" cy="8" r="6.5" fill="${color.hex}"` +
    ' stroke="#888888" stroke-width="1"/>' +
    `<text x="20" y="12" font-family="sans-serif" font-size="11"` +
    ` fill="#333333">${color.name}</text></svg>`;
  return {
    src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
    alt: color.name,
    width,
    height,
  };
}

// The named-color block's dropdown: each color offered as
// its swatch-and-name label, paired with the value Blockly
// serializes for it.
const colorOptions: readonly (readonly [FieldDropdownImage, string])[] =
  paletteColors.map(
    (color): readonly [FieldDropdownImage, string] => [
      colorSwatch(color),
      color.value,
    ],
  );

const picturesBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_circle',
    message0: 'circle %1',
    args0: [{type: 'input_value', name: 'RADIUS', check: 'Number'}],
    inputsInline: true,
    output: 'Picture',
    style: picturesStyle,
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
    style: picturesStyle,
    tooltip: 'A filled rectangle: the first number wide, the second tall.',
  },
  {
    type: 'stroke_line',
    message0: 'line to %1, %2',
    args0: [
      {type: 'input_value', name: 'X', check: 'Number'},
      {type: 'input_value', name: 'Y', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    style: picturesStyle,
    tooltip:
      'A straight line from the middle of the stage to the point the ' +
      'two numbers name: the first across, the second up.',
  },
  {
    type: 'stroke_triangle',
    message0: 'triangle %1 × %2',
    args0: [
      {type: 'input_value', name: 'WIDTH', check: 'Number'},
      {type: 'input_value', name: 'HEIGHT', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Picture',
    style: picturesStyle,
    tooltip:
      'A filled triangle: the first number is the width of its base, ' +
      'the second how tall it stands.',
  },
  {
    type: 'stroke_text_picture',
    message0: 'text %1',
    args0: [{type: 'input_value', name: 'TEXT', check: 'String'}],
    inputsInline: true,
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'A piece of text, drawn on the stage as a picture.',
  },
  {
    type: 'stroke_blank',
    message0: 'blank',
    args0: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'The empty picture: nothing drawn. Overlaying it changes nothing.',
  },
  {
    type: 'stroke_memo',
    message0: 'Memo',
    args0: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'Memo himself, as a picture: color him, move him, put him on top.',
  },
  {
    type: 'stroke_overlay',
    message0: '%1',
    args0: [{type: 'input_value', name: 'FIRST', check: 'Picture'}],
    message1: 'over %1',
    args1: [{type: 'input_value', name: 'SECOND', check: 'Picture'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the second picture, the
    // bottom arm of the container (ADR 0015).
    message2: '',
    args2: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip:
      'Draw the first picture, then the second on top of it: one picture made of both.',
  },
  {
    type: 'stroke_named_color',
    message0: '%1',
    args0: [
      {type: 'field_dropdown', name: 'COLOR', options: colorOptions},
    ],
    output: 'Color',
    style: picturesStyle,
    tooltip: 'A color of the palette, picked by name.',
  },
  {
    type: 'stroke_rgb',
    message0: 'rgb %1 %2 %3',
    args0: [
      {type: 'input_value', name: 'RED', check: 'Number'},
      {type: 'input_value', name: 'GREEN', check: 'Number'},
      {type: 'input_value', name: 'BLUE', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Color',
    style: picturesStyle,
    tooltip:
      'A color mixed from three numbers: how much red, how much green, ' +
      'how much blue - each from 0 (none) to 255 (the most).',
  },
  {
    type: 'stroke_color',
    message0: 'color',
    args0: [],
    message1: '%1',
    args1: [{type: 'input_value', name: 'COLOR', check: 'Color'}],
    message2: '%1',
    args2: [{type: 'input_value', name: 'PIC', check: 'Picture'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the picture, the bottom
    // arm of the container (ADR 0015).
    message3: '',
    args3: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip:
      'Paint a picture in a color. A part that already has a color of its own keeps it.',
  },
  {
    type: 'stroke_move',
    // The two numbers take a labelled row each, not a shared
    // header: with external inputs the renderer gives every
    // input its own row anyway, and a second number asked to
    // share the header wraps under the first, comma and all
    // (ADR 0015, amendment). "move right" leads, the way the
    // let's "in" leads its row.
    message0: 'move right %1',
    args0: [{type: 'input_value', name: 'DX', check: 'Number'}],
    message1: 'up %1',
    args1: [{type: 'input_value', name: 'DY', check: 'Number'}],
    message2: '%1',
    args2: [{type: 'input_value', name: 'PIC', check: 'Picture'}],
    // The closing row, as on the color block above.
    message3: '',
    args3: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'Move a picture: right by the first number, up by the second.',
  },
  {
    type: 'stroke_rotate',
    message0: 'turn by %1°',
    args0: [{type: 'input_value', name: 'DEGREES', check: 'Number'}],
    message1: '%1',
    args1: [{type: 'input_value', name: 'PIC', check: 'Picture'}],
    // The closing row, as on the color block above.
    message2: '',
    args2: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'Turn a picture counter-clockwise, by a number of degrees.',
  },
  {
    type: 'stroke_scale',
    message0: 'scale by %1',
    args0: [{type: 'input_value', name: 'FACTOR', check: 'Number'}],
    message1: '%1',
    args1: [{type: 'input_value', name: 'PIC', check: 'Picture'}],
    // The closing row, as on the color block above.
    message2: '',
    args2: [],
    output: 'Picture',
    style: picturesStyle,
    tooltip: 'Make a picture bigger or smaller: every size times the number.',
  },
];

const picturesToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Pictures',
  categorystyle: 'pictures_category',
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
    {
      kind: 'block',
      type: 'stroke_line',
      inputs: {X: shadowNumber(50), Y: shadowNumber(50)},
    },
    {
      kind: 'block',
      type: 'stroke_triangle',
      inputs: {WIDTH: shadowNumber(60), HEIGHT: shadowNumber(50)},
    },
    {
      kind: 'block',
      type: 'stroke_text_picture',
      inputs: {TEXT: shadowText('hello')},
    },
    {kind: 'block', type: 'stroke_blank'},
    {kind: 'block', type: 'stroke_memo'},
    {
      kind: 'block',
      type: 'stroke_overlay',
      inputs: {FIRST: shadowCircle(50), SECOND: shadowRectangle(80, 50)},
    },
    {
      // The over chain (chains.ts, ADR 0022): the overlay's
      // rows, three to start with, the gear adding and
      // removing from there.
      kind: 'block',
      type: 'stroke_over_chain',
      extraState: {rowCount: 3},
      inputs: {
        ROW0: shadowCircle(50),
        ROW1: shadowRectangle(80, 50),
        ROW2: shadowCircle(25),
      },
    },
    {
      kind: 'block',
      type: 'stroke_color',
      inputs: {COLOR: shadowNamedColor('RED'), PIC: shadowCircle(50)},
    },
    {kind: 'block', type: 'stroke_named_color'},
    {
      kind: 'block',
      type: 'stroke_rgb',
      inputs: {
        RED: shadowNumber(255),
        GREEN: shadowNumber(0),
        BLUE: shadowNumber(0),
      },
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
