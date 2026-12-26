// Choice: choosing between two values - the comparisons, which
// produce the booleans, the logic blocks, which combine them,
// the not block, which negates one, and if, which chooses with
// them. The
// definitions and the Choice toolbox category; glue.ts assembles
// the categories in palette order. The types are in defs.ts,
// loaded before this file.

// The category's colour, named once: the JSON definitions
// below carry it as their colour, and the chain blocks in
// chains.ts - which are code, not JSON - read it from here,
// as they read picturesColor and soundColor from their files.
const choiceColor = 40;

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
    type: 'stroke_logic',
    message0: '%1 %2 %3',
    args0: [
      {type: 'input_value', name: 'A', check: 'Boolean'},
      {
        type: 'field_dropdown',
        name: 'OP',
        options: [
          ['and', 'AND'],
          ['or', 'OR'],
        ],
      },
      {type: 'input_value', name: 'B', check: 'Boolean'},
    ],
    inputsInline: true,
    output: 'Boolean',
    colour: 40,
    tooltip: 'Combine two true-or-false values: "and" needs both to be true, "or" needs either. The right side is only asked when the left side has not already decided.',
  },
  {
    type: 'stroke_not',
    message0: 'not %1',
    args0: [{type: 'input_value', name: 'A', check: 'Boolean'}],
    output: 'Boolean',
    colour: 40,
    tooltip: 'The opposite of a true-or-false value: not true is false, and not false is true.',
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
    {kind: 'block', type: 'stroke_logic', inputs: {A: shadowBool(true), B: shadowBool(false)}},
    {
      // The and chain (chains.ts, ADR 0024): the logic
      // block's "and" as rows, three to start with, the gear
      // adding and removing from there.
      kind: 'block',
      type: 'stroke_and_chain',
      extraState: {rowCount: 3},
      inputs: {
        ROW0: shadowBool(true),
        ROW1: shadowBool(true),
        ROW2: shadowBool(false),
      },
    },
    {
      // The or chain (chains.ts, ADR 0024): the logic
      // block's "or" as rows, three to start with, the gear
      // adding and removing from there.
      kind: 'block',
      type: 'stroke_or_chain',
      extraState: {rowCount: 3},
      inputs: {
        ROW0: shadowBool(false),
        ROW1: shadowBool(false),
        ROW2: shadowBool(true),
      },
    },
    {kind: 'block', type: 'stroke_not', inputs: {A: shadowBool(false)}},
    {kind: 'block', type: 'stroke_if'},
  ],
};
