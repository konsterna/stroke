// The Stroke glue: the whole hand-written TypeScript surface of
// the web shell (ADR 0004, ADR 0011). Its only job is to host
// Blockly and expose the FFI surface the Haskell side expects. It
// holds no language logic: block shapes are declared here because
// Blockly definitions are data for the editor, but what a program
// *means* is decided entirely by the Haskell core, which receives
// the workspace as JSON through window.strokeOnWorkspaceChanged
// (the callback the Miso subscription installs, typed in
// apps/web/types/stroke-globals.d.ts) and answers with the value -
// or the refusal - to display.
//
// This file is TypeScript under the project's strictest
// configuration (apps/web/tsconfig.json, ADR 0011) and is compiled
// to plain JavaScript by build-site.sh; the emitted glue.js is a
// build artefact and is never edited by hand. The FFI boundary
// this file forms is exactly where a runtime defect already
// happened once (the callback-install convention, recorded in
// apps/web/app/Main.hs), which is why the boundary is typed rather
// than trusted.
import type { WorkspaceSvg } from 'blockly';

// ----------------------------------------------------------------
// Block definitions.
//
// Stroke blocks are expressions, so every block here is a value
// block: it has an output connection and no previous/next statement
// connections, and it can only sit inside another block's input.
// The set is exactly the set Stroke.Blockly in the core can read:
// literals (number, text, boolean), the four arithmetic
// operations, if, and let. The
// toolbox further down gives the arithmetic blocks shadow number
// blocks as their inputs, so a freshly dragged-out block is already
// a complete program the core can evaluate.
//
// The interfaces below are the JSON block-definition format,
// stated precisely on our side of the boundary. Blockly's own
// entry point (defineBlocksWithJsonArray) is declared by Blockly
// as taking any[], so these types are what keep our definitions
// honest; nothing here weakens them to match that signature.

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

// A dropdown field: the definition pairs each visible label with
// the value Blockly serializes for that choice, which is the
// string the core parser reads.
interface FieldDropdownArgument {
  readonly type: 'field_dropdown';
  readonly name: string;
  readonly options: readonly (readonly [string, string])[];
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
  // Whether value inputs render on one line; the arithmetic
  // blocks set it, the rest leave it absent.
  readonly inputsInline?: boolean;
  // The connection check this block's output offers, or null for
  // "any kind of value" (if and let, whose kind is their branches').
  readonly output: string | null;
  readonly colour: number;
  readonly tooltip: string;
}

// The array itself is not readonly: Blockly's any[] parameter
// refuses a readonly array (TS4104), and the array is created
// once, here, and never mutated. Its elements stay readonly.
const blockDefinitions: JsonBlockDefinition[] = [
  {
    type: 'stroke_number',
    message0: '%1',
    args0: [{type: 'field_number', name: 'NUM', value: 0}],
    output: 'Number',
    colour: 230,
    tooltip: 'A number. Stroke numbers are exact: 1 / 3 is a third, not 0.333...',
  },
  {
    type: 'stroke_text',
    message0: '"%1"',
    args0: [{type: 'field_input', name: 'TEXT', text: 'hello'}],
    output: 'String',
    colour: 230,
    tooltip: 'A piece of text.',
  },
  {
    type: 'stroke_bool',
    message0: '%1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'BOOL',
        options: [
          ['true', 'TRUE'],
          ['false', 'FALSE'],
        ],
      },
    ],
    output: 'Boolean',
    colour: 230,
    tooltip: 'True or false: the kind of value an if block chooses with.',
  },
  {
    type: 'stroke_add',
    message0: '%1 + %2',
    args0: [
      {type: 'input_value', name: 'A', check: 'Number'},
      {type: 'input_value', name: 'B', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Number',
    colour: 120,
    tooltip: 'Add two numbers.',
  },
  {
    type: 'stroke_subtract',
    message0: '%1 − %2',
    args0: [
      {type: 'input_value', name: 'A', check: 'Number'},
      {type: 'input_value', name: 'B', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Number',
    colour: 120,
    tooltip: 'Subtract the second number from the first.',
  },
  {
    type: 'stroke_multiply',
    message0: '%1 × %2',
    args0: [
      {type: 'input_value', name: 'A', check: 'Number'},
      {type: 'input_value', name: 'B', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Number',
    colour: 120,
    tooltip: 'Multiply two numbers.',
  },
  {
    type: 'stroke_divide',
    message0: '%1 ÷ %2',
    args0: [
      {type: 'input_value', name: 'A', check: 'Number'},
      {type: 'input_value', name: 'B', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Number',
    colour: 120,
    tooltip: 'Divide the first number by the second. The answer stays exact.',
  },
  {
    type: 'stroke_if',
    message0: 'if %1',
    args0: [{type: 'input_value', name: 'COND'}],
    message1: 'then %1',
    args1: [{type: 'input_value', name: 'THEN'}],
    message2: 'else %1',
    args2: [{type: 'input_value', name: 'ELSE'}],
    output: null,
    colour: 40,
    tooltip: 'Choose between two values: the first when the condition is true, the second when it is false.',
  },
  {
    type: 'stroke_let',
    message0: 'let %1 = %2',
    args0: [
      {type: 'field_input', name: 'NAME', text: 'x'},
      {type: 'input_value', name: 'VALUE'},
    ],
    message1: 'in %1',
    args1: [{type: 'input_value', name: 'BODY'}],
    output: null,
    colour: 270,
    tooltip: 'Give a value a name, and use that name inside the second part. The name only exists there.',
  },
];

Blockly.common.defineBlocksWithJsonArray(blockDefinitions);

// ----------------------------------------------------------------
// The toolbox: the same semantic categories the shell's palette
// names (docs/SPEC.md). Arithmetic blocks arrive with shadow
// numbers already in their inputs (see the note above).

interface ShadowNumber {
  readonly shadow: {
    readonly type: 'stroke_number';
    readonly fields: {readonly NUM: number};
  };
}

function shadowNumber(value: number): ShadowNumber {
  return {shadow: {type: 'stroke_number', fields: {NUM: value}}};
}

const toolbox = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: 'Values',
      colour: '230',
      contents: [
        {kind: 'block', type: 'stroke_number'},
        {kind: 'block', type: 'stroke_text'},
        {kind: 'block', type: 'stroke_bool'},
      ],
    },
    {
      kind: 'category',
      name: 'Arithmetic',
      colour: '120',
      contents: [
        {kind: 'block', type: 'stroke_add', inputs: {A: shadowNumber(1), B: shadowNumber(2)}},
        {kind: 'block', type: 'stroke_subtract', inputs: {A: shadowNumber(3), B: shadowNumber(1)}},
        {kind: 'block', type: 'stroke_multiply', inputs: {A: shadowNumber(2), B: shadowNumber(3)}},
        {kind: 'block', type: 'stroke_divide', inputs: {A: shadowNumber(1), B: shadowNumber(3)}},
      ],
    },
    {
      kind: 'category',
      name: 'Choice',
      colour: '40',
      contents: [{kind: 'block', type: 'stroke_if'}],
    },
    {
      kind: 'category',
      name: 'Binding',
      colour: '270',
      contents: [{kind: 'block', type: 'stroke_let'}],
    },
  ],
};

// ----------------------------------------------------------------
// Injection and the wire to Haskell.
//
// The shell (Haskell) renders an empty #blockly-workspace element
// and installs window.strokeOnWorkspaceChanged; neither exists
// until the Miso app has started, so injection waits until both
// are present. From then on, every workspace change that is not a
// pure UI gesture is serialized and handed over; the Haskell side
// parses, evaluates, and re-renders the console on its own.

let workspace: WorkspaceSvg | null = null;

function reportWorkspace(): void {
  if (workspace === null) return;
  const callback = window.strokeOnWorkspaceChanged;
  if (callback === undefined) return;
  const state = Blockly.serialization.workspaces.save(workspace);
  callback(JSON.stringify(state));
}

function initEditor(): boolean {
  const host = document.getElementById('blockly-workspace');
  if (host === null) return false;
  if (window.strokeOnWorkspaceChanged === undefined) return false;

  const injected = Blockly.inject(host, {
    toolbox: toolbox,
    renderer: 'zelos',
    sounds: false,
    trashcan: true,
    zoom: {controls: true, wheel: true, startScale: 0.9},
    grid: {spacing: 24, length: 2, colour: '#d8dee9', snap: true},
  });
  workspace = injected;

  // The verification harness (apps/web/verify) and curious readers
  // can reach the workspace here; it is Blockly's surface, and the
  // canonical program remains the JSON the core parses.
  window.strokeWorkspace = injected;

  injected.addChangeListener((event) => {
    if (event.isUiEvent) return;
    reportWorkspace();
  });
  window.addEventListener('resize', () => {
    Blockly.svgResize(injected);
  });

  // Report the starting state too, so the console describes the
  // empty workspace honestly instead of waiting for a first edit.
  reportWorkspace();
  return true;
}

const initTimer = window.setInterval(() => {
  if (initEditor()) window.clearInterval(initTimer);
}, 50);
