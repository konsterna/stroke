// The Stroke glue: the whole hand-written JavaScript surface of
// the web shell (ADR 0004). Its only job is to host Blockly and
// expose the FFI surface the Haskell side expects. It holds no
// language logic: block shapes are declared here because Blockly
// definitions are data for the editor, but what a program *means*
// is decided entirely by the Haskell core, which receives the
// workspace as JSON through window.strokeOnWorkspaceChanged (the
// callback the Miso subscription installs) and answers with the
// value - or the refusal - to display.
//
// Plain JavaScript on purpose: no TypeScript, no build step, small
// enough to review in one sitting.
'use strict';

// ----------------------------------------------------------------
// Block definitions.
//
// Stroke blocks are expressions, so every block here is a value
// block: it has an output connection and no previous/next statement
// connections, and it can only sit inside another block's input.
// The set is exactly the set Stroke.Blockly in the core can read:
// literals, the four arithmetic operations, if, and let. The
// toolbox further down gives the arithmetic blocks shadow number
// blocks as their inputs, so a freshly dragged-out block is already
// a complete program the core can evaluate.
Blockly.common.defineBlocksWithJsonArray([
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
]);

// ----------------------------------------------------------------
// The toolbox: the same semantic categories the shell's palette
// names (docs/SPEC.md). Arithmetic blocks arrive with shadow
// numbers already in their inputs (see the note above).

function shadowNumber(value) {
  return {shadow: {type: 'stroke_number', fields: {NUM: value}}};
}

var toolbox = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: 'Values',
      colour: '230',
      contents: [
        {kind: 'block', type: 'stroke_number'},
        {kind: 'block', type: 'stroke_text'},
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

var workspace = null;

function reportWorkspace() {
  if (workspace === null) return;
  if (typeof window.strokeOnWorkspaceChanged !== 'function') return;
  var state = Blockly.serialization.workspaces.save(workspace);
  window.strokeOnWorkspaceChanged(JSON.stringify(state));
}

function initEditor() {
  var host = document.getElementById('blockly-workspace');
  if (host === null) return false;
  if (typeof window.strokeOnWorkspaceChanged !== 'function') return false;

  workspace = Blockly.inject(host, {
    toolbox: toolbox,
    renderer: 'zelos',
    sounds: false,
    trashcan: true,
    zoom: {controls: true, wheel: true, startScale: 0.9},
    grid: {spacing: 24, length: 2, colour: '#d8dee9', snap: true},
  });

  // The verification harness (apps/web/verify) and curious readers
  // can reach the workspace here; it is Blockly's surface, and the
  // canonical program remains the JSON the core parses.
  window.strokeWorkspace = workspace;

  workspace.addChangeListener(function (event) {
    if (event.isUiEvent) return;
    reportWorkspace();
  });
  window.addEventListener('resize', function () {
    Blockly.svgResize(workspace);
  });

  // Report the starting state too, so the console describes the
  // empty workspace honestly instead of waiting for a first edit.
  reportWorkspace();
  return true;
}

var initTimer = window.setInterval(function () {
  if (initEditor()) window.clearInterval(initTimer);
}, 50);
