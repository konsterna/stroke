// Arithmetic: the four operations on numbers. The definitions
// and the Arithmetic toolbox category; glue.ts assembles the
// categories in palette order. The types are in defs.ts, loaded
// before this file, and the toolbox entries use its shadowNumber
// helper, so a freshly dragged-out block already holds numbers.

const arithmeticBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_add',
    message0: '%1 + %2',
    args0: [
      {type: 'input_value', name: 'A', check: 'Number'},
      {type: 'input_value', name: 'B', check: 'Number'},
    ],
    inputsInline: true,
    output: 'Number',
    style: 'arithmetic_blocks',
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
    style: 'arithmetic_blocks',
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
    style: 'arithmetic_blocks',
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
    style: 'arithmetic_blocks',
    tooltip: 'Divide the first number by the second. The answer stays exact.',
  },
];

const arithmeticToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Arithmetic',
  categorystyle: 'arithmetic_category',
  contents: [
    {kind: 'block', type: 'stroke_add', inputs: {A: shadowNumber(1), B: shadowNumber(2)}},
    {kind: 'block', type: 'stroke_subtract', inputs: {A: shadowNumber(3), B: shadowNumber(1)}},
    {kind: 'block', type: 'stroke_multiply', inputs: {A: shadowNumber(2), B: shadowNumber(3)}},
    {kind: 'block', type: 'stroke_divide', inputs: {A: shadowNumber(1), B: shadowNumber(3)}},
  ],
};
