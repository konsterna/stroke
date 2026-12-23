// Functions: making a function value - a lambda block, whose
// parameter name is typed in and whose body is the answer the
// function gives for that input. The definitions and the
// Functions toolbox category; glue.ts assembles the categories
// in palette order. The types are in defs.ts, loaded before
// this file.
//
// The colour is 175, a teal - Memo's family (docs/SPEC.md: the
// accent is teal, and Memo is a teal turtle). It sits between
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

const functionsBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_lambda',
    message0: 'fun %1 → %2',
    args0: [
      {type: 'field_input', name: 'PARAM', text: 'x'},
      {type: 'input_value', name: 'BODY'},
    ],
    output: 'Function',
    colour: 175,
    tooltip: 'A function: a value that takes an input. The input gets the first name, and the second part - with that name meaning the input - is the answer.',
  },
];

const functionsToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Functions',
  colour: '175',
  contents: [{kind: 'block', type: 'stroke_lambda'}],
};
