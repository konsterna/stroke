// The shared vocabulary of the block definitions: the types the
// category modules in this directory are written in, and the one
// helper they share.
//
// Stroke blocks are expressions, so every block is a value block:
// it has an output connection and no previous/next statement
// connections, and it can only sit inside another block's input.
// The set of definitions written in these types is exactly the
// set Stroke.Blockly in the core can read.
//
// The interfaces below are the JSON block-definition format,
// stated precisely on our side of the boundary. Blockly's own
// entry point (defineBlocksWithJsonArray) is declared by Blockly
// as taking any[], so these types are what keep our definitions
// honest; nothing here weakens them to match that signature.
//
// Like the rest of the glue, this file is a plain script, not a
// module (the site tsconfig records why): index.html loads it
// before the category modules, and its top-level names are shared
// with them and with glue.ts. Keep those names few and specific.

interface FieldNumberArgument {
  readonly type: 'field_number';
  readonly name: string;
  readonly value: number;
}

interface FieldInputArgument {
  readonly type: 'field_input';
  readonly name: string;
  readonly text: string;
}

// An image standing in for a dropdown option's label: Blockly
// draws the image in the open menu, and on the closed field
// when that option is selected. The shape is Blockly's own
// ImageProperties (core/field_dropdown), stated here so our
// definitions stay precise on our side of the boundary. The
// option's value is unaffected: still the string Blockly
// serializes and the core parser reads.
interface FieldDropdownImage {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

// A dropdown field: the definition pairs each visible label -
// a text label, or an image - with the value Blockly
// serializes for that choice, which is the string the core
// parser reads.
interface FieldDropdownArgument {
  readonly type: 'field_dropdown';
  readonly name: string;
  readonly options: readonly (readonly [string | FieldDropdownImage, string])[];
}

interface InputValueArgument {
  readonly type: 'input_value';
  readonly name: string;
  // A connection check ('Number', 'String', ...), when the input
  // only accepts one kind of value; absent when any value fits.
  readonly check?: string;
}

type BlockArgument =
  | FieldNumberArgument
  | FieldInputArgument
  | FieldDropdownArgument
  | InputValueArgument;

interface JsonBlockDefinition {
  readonly type: string;
  readonly message0: string;
  readonly args0: readonly BlockArgument[];
  readonly message1?: string;
  readonly args1?: readonly BlockArgument[];
  readonly message2?: string;
  readonly args2?: readonly BlockArgument[];
  readonly message3?: string;
  readonly args3?: readonly BlockArgument[];
  readonly message4?: string;
  readonly args4?: readonly BlockArgument[];
  // Whether value inputs render on one line; the arithmetic
  // blocks set it, the rest leave it absent.
  readonly inputsInline?: boolean;
  // The connection check this block's output offers, or null for
  // "any kind of value" (if and let, whose kind is their branches').
  readonly output: string | null;
  readonly style: string;
  readonly tooltip: string;
}

// ----------------------------------------------------------------
// Toolbox entries.
//
// The toolbox carries the semantic categories of
// docs/spec/homage.md:
// each category module in this directory
// contributes one ToolboxCategory, and glue.ts assembles them in
// palette order. The arithmetic blocks arrive with shadow number
// blocks and the logic block with shadow boolean blocks already
// in their inputs, so a freshly dragged-out block is already a
// complete program the core can evaluate.

interface ShadowNumber {
  readonly shadow: {
    readonly type: 'stroke_number';
    readonly fields: {readonly NUM: number};
  };
}

function shadowNumber(value: number): ShadowNumber {
  return {shadow: {type: 'stroke_number', fields: {NUM: value}}};
}

// A shadow boolean block: the field holds the serialized
// dropdown choice ('TRUE' or 'FALSE'), the same string the core
// parser reads from a real boolean block.
interface ShadowBool {
  readonly shadow: {
    readonly type: 'stroke_bool';
    readonly fields: {readonly BOOL: string};
  };
}

function shadowBool(value: boolean): ShadowBool {
  return {shadow: {type: 'stroke_bool', fields: {BOOL: value ? 'TRUE' : 'FALSE'}}};
}

// A shadow named-color block: the field holds the serialized
// palette name ('RED', 'TEAL', ...), the same string the core
// parser reads from a real named-color block. The color block
// arrives with one already in its COLOR input, so a freshly
// dragged-out color block paints at once.
interface ShadowNamedColor {
  readonly shadow: {
    readonly type: 'stroke_named_color';
    readonly fields: {readonly COLOR: string};
  };
}

function shadowNamedColor(value: string): ShadowNamedColor {
  return {shadow: {type: 'stroke_named_color', fields: {COLOR: value}}};
}

// A shadow text block: the field holds the words, the same
// string the core parser reads from a real text block. The
// text picture block arrives with one already in its TEXT
// input, so a freshly dragged-out text picture already says
// something.
interface ShadowText {
  readonly shadow: {
    readonly type: 'stroke_text';
    readonly fields: {readonly TEXT: string};
  };
}

function shadowText(words: string): ShadowText {
  return {shadow: {type: 'stroke_text', fields: {TEXT: words}}};
}

// A shadow circle block: a picture block pre-placed in a
// picture input, holding a shadow number as its radius - so a
// picture block dragged out of the toolbox already contains a
// complete picture, the way an arithmetic block already
// contains numbers.
interface ShadowCircle {
  readonly shadow: {
    readonly type: 'stroke_circle';
    readonly inputs: {readonly RADIUS: ShadowNumber};
  };
}

function shadowCircle(radius: number): ShadowCircle {
  return {shadow: {type: 'stroke_circle', inputs: {RADIUS: shadowNumber(radius)}}};
}

// A shadow rectangle block, the circle's sibling: width and
// height held by shadow numbers.
interface ShadowRectangle {
  readonly shadow: {
    readonly type: 'stroke_rectangle';
    readonly inputs: {
      readonly WIDTH: ShadowNumber;
      readonly HEIGHT: ShadowNumber;
    };
  };
}

function shadowRectangle(width: number, height: number): ShadowRectangle {
  return {
    shadow: {
      type: 'stroke_rectangle',
      inputs: {WIDTH: shadowNumber(width), HEIGHT: shadowNumber(height)},
    },
  };
}

// A shadow note block: a sound block pre-placed in a sound
// input, holding shadow numbers as its pitch and its length -
// so a sound block dragged out of the toolbox already contains
// a complete sound, the way a picture block already contains a
// picture. The pitch is a MIDI note number (60 is middle C),
// the length a number of beats.
interface ShadowNote {
  readonly shadow: {
    readonly type: 'stroke_note';
    readonly inputs: {
      readonly PITCH: ShadowNumber;
      readonly BEATS: ShadowNumber;
    };
  };
}

function shadowNote(pitch: number, beats: number): ShadowNote {
  return {
    shadow: {
      type: 'stroke_note',
      inputs: {PITCH: shadowNumber(pitch), BEATS: shadowNumber(beats)},
    },
  };
}

interface ToolboxBlockEntry {
  readonly kind: 'block';
  readonly type: string;
  // The saved state the block is created with, for a block
  // whose shape is state: the list block's state is its item
  // count, a chain block's state is its row count (chains.ts).
  // Absent when the block's definition alone fixes its shape.
  readonly extraState?:
    | {readonly itemCount: number}
    | {readonly rowCount: number};
  // The field values the block is created with, for a block
  // whose arrival choice the entry makes explicitly rather
  // than leaving it to the definition's first dropdown
  // option: the pitch block arrives naming middle C (C4),
  // not the lowest pitch its octave list starts from.
  // Absent when the definition's first options are the
  // arrival state, as they are for most blocks.
  readonly fields?: {readonly [fieldName: string]: string};
  // Shadow blocks pre-placed in the block's inputs, keyed by
  // input name; absent when the block arrives with empty inputs.
  readonly inputs?: {
    readonly [inputName: string]:
      | ShadowNumber
      | ShadowBool
      | ShadowNamedColor
      | ShadowText
      | ShadowCircle
      | ShadowRectangle
      | ShadowNote;
  };
}

interface ToolboxCategory {
  readonly kind: 'category';
  readonly name: string;
  readonly categorystyle: string;
  readonly contents: ToolboxBlockEntry[];
}
