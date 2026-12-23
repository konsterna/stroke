// Values: the literal blocks a program can start from - a
// number, a piece of text, a boolean. The definitions and the
// Values toolbox category; glue.ts assembles the categories in
// palette order. The types are in defs.ts, loaded before this
// file.

const valuesBlocks: readonly JsonBlockDefinition[] = [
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
];

const valuesToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Values',
  colour: '230',
  contents: [
    {kind: 'block', type: 'stroke_number'},
    {kind: 'block', type: 'stroke_text'},
    {kind: 'block', type: 'stroke_bool'},
  ],
};
