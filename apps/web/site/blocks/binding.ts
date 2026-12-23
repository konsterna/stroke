// Binding: giving a value a name with let, and referring to a
// name with a var block. The definitions and the Binding toolbox
// category; glue.ts assembles the categories in palette order.
// The types are in defs.ts, loaded before this file.

const bindingBlocks: readonly JsonBlockDefinition[] = [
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
  {
    type: 'stroke_var',
    message0: '%1',
    args0: [{type: 'field_input', name: 'NAME', text: 'x'}],
    output: null,
    colour: 270,
    tooltip: 'The value of a name: whatever the let that binds this name gave it. The output takes no kind, because a name can stand for any kind of value.',
  },
];

const bindingToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Binding',
  colour: '270',
  contents: [
    {kind: 'block', type: 'stroke_let'},
    {kind: 'block', type: 'stroke_var'},
  ],
};
