// Choice: choosing between two values with if. The definition
// and the Choice toolbox category; glue.ts assembles the
// categories in palette order. The types are in defs.ts, loaded
// before this file.

const choiceBlocks: readonly JsonBlockDefinition[] = [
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
  contents: [{kind: 'block', type: 'stroke_if'}],
};
