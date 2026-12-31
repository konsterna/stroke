// Functions: making a function value - a lambda block, whose
// parameter name is typed in and whose body is the answer the
// function gives for that input - and calling one: an apply
// block, whose first input is the function and whose second is
// the value it is called with. The definitions and the
// Functions toolbox category; glue.ts assembles the categories
// in palette order. The types are in defs.ts, loaded before
// this file.
//
// The colour is 175, a teal - Memo's family
// (docs/spec/homage.md: the accent is teal, and Memo is a teal
// turtle). It sits between
// Arithmetic's green (120) and Values' blue (230), far enough
// from both to tell apart at a glance, and no other category
// uses it.
//
// The label is "fun x → …": the arrow says what a function
// does - an input goes in, an answer comes out - without the
// school-mathematics word "function", which the curriculum
// does not assume (docs/SPEC.md). The parameter is a name like
// a let's: inside the body, a var block with that name means
// the input.
//
// The lambda's shape is the sandwich (ADR 0015): a header row
// ("fun x →"), the body on its own row inside the block, and
// an empty closing row, so the block reads as one of Scratch's
// C-shaped containers - the loop blocks' silhouette - holding
// an expression instead of statements. Stroke is the
// antithesis of procedural Scratch, and the homage is the
// point: the layout reads as Scratch at a glance, yet there is
// no loop and no assignment anywhere in it. The shape is also
// the width answer for an expression language: a nested body
// grows the block downward, a row at a time, instead of
// stretching it sideways. Only the rows changed; the block's
// type, field, and input names are the pill's, so saved
// programs and the core parser are untouched.
//
// The apply block wears the sandwich too (ADR 0015), split so
// the reading "call <function> with <value>" survives the
// rows: a header row carrying just "call"; the function on
// its own row inside the block - it can be a whole lambda,
// itself a container, and a container inside a one-line pill
// was the widest shape the editor made; the argument row,
// led by "with", with the value beside it; and an empty
// closing row. Calling is the plain word for using a
// function, and "with" names the value it is used on. The
// output carries no check - the answer's kind is the
// function's body's kind, which only the function knows. The
// function input accepts only a function; anything else the
// editor lets through anyway is the evaluator's refusal to
// name, not the editor's. Only the rows changed; the block's
// type and input names are the pill's, so saved programs and
// the core parser are untouched.

const functionsBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_lambda',
    message0: 'fun %1 →',
    args0: [{type: 'field_input', name: 'PARAM', text: 'x'}],
    message1: '%1',
    args1: [{type: 'input_value', name: 'BODY'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the body, the bottom arm
    // of the container (ADR 0015).
    message2: '',
    args2: [],
    output: 'Function',
    style: 'functions_blocks',
    tooltip: 'A function: a value that takes an input. The input gets the name, and the part inside - with that name meaning the input - is the answer.',
  },
  {
    type: 'stroke_apply',
    message0: 'call',
    args0: [],
    message1: '%1',
    args1: [{type: 'input_value', name: 'FUN', check: 'Function'}],
    message2: 'with %1',
    args2: [{type: 'input_value', name: 'ARG'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the argument, the bottom
    // arm of the container (ADR 0015).
    message3: '',
    args3: [],
    output: null,
    style: 'functions_blocks',
    tooltip: 'Call a function with a value: the answer is what the function gives for that value.',
  },
];

const functionsToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Functions',
  categorystyle: 'functions_category',
  contents: [
    {kind: 'block', type: 'stroke_lambda'},
    {kind: 'block', type: 'stroke_apply'},
  ],
};
