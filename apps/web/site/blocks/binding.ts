// Binding: giving a value a name with let, and referring to a
// name with a var block. The definitions and the Binding toolbox
// category; glue.ts assembles the categories in palette order.
// The types are in defs.ts, loaded before this file.
//
// The let's shape is the sandwich (ADR 0015), split so the
// reading "let <name> = <value> in <body>" survives the rows:
// the header row carries "let", the name, and "="; the value
// sits on its own row inside the block, under the header; the
// body row is led by "in", with the body beside it; and an
// empty closing row is the container's bottom arm. The value
// gets a row of its own - rather than sharing the header, as
// the pill form had it - because the value is the part worth
// reading on its own: it can be a whole lambda, itself a
// container. Only the rows changed; the block's type, field,
// and input names are the pill's, so saved programs and the
// core parser are untouched.

const bindingBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_let',
    message0: 'let %1 =',
    args0: [{type: 'field_input', name: 'NAME', text: 'x'}],
    message1: '%1',
    args1: [{type: 'input_value', name: 'VALUE'}],
    message2: 'in %1',
    args2: [{type: 'input_value', name: 'BODY'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the body, the bottom arm
    // of the container (ADR 0015).
    message3: '',
    args3: [],
    output: null,
    style: 'binding_blocks',
    tooltip: 'Give a value a name, and use that name inside the second part. The name only exists there.',
  },
  {
    type: 'stroke_var',
    message0: '%1',
    args0: [{type: 'field_input', name: 'NAME', text: 'x'}],
    output: null,
    style: 'binding_blocks',
    tooltip: 'The value of a name: whatever the let that binds this name gave it. The output takes no kind, because a name can stand for any kind of value.',
  },
];

const bindingToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Binding',
  categorystyle: 'binding_category',
  contents: [
    {kind: 'block', type: 'stroke_let'},
    {kind: 'block', type: 'stroke_var'},
  ],
};
