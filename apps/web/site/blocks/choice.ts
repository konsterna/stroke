// Choice: choosing between two values - the comparisons, which
// produce the booleans, and if, which chooses with them. The
// definitions and the Choice toolbox category; glue.ts assembles
// the categories in palette order. The types are in defs.ts,
// loaded before this file.

const choiceBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_compare',
    message0: '%1 %2 %3',
    args0: [
      {type: 'input_value', name: 'A'},
      {
        type: 'field_dropdown',
        name: 'OP',
        options: [
          ['=', 'EQ'],
          ['≠', 'NE'],
          ['<', 'LT'],
          ['≤', 'LE'],
          ['>', 'GT'],
          ['≥', 'GE'],
        ],
      },
      {type: 'input_value', name: 'B'},
    ],
    inputsInline: true,
    output: 'Boolean',
    colour: 40,
    tooltip: 'Compare two values: the answer is true or false.',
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
];

const choiceToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Choice',
  colour: '40',
  contents: [
    {kind: 'block', type: 'stroke_compare', inputs: {A: shadowNumber(1), B: shadowNumber(2)}},
    {kind: 'block', type: 'stroke_if'},
  ],
};
