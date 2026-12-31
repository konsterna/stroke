// Choice: choosing between values - the comparisons, which
// produce the booleans, the logic blocks, which combine them,
// the not block, which negates one, if, which chooses with
// them, and the match block, which chooses by a value's shape
// (ADR 0025), with the pattern blocks its cases are made of -
// the event patterns among them (ADR 0026), and the activity
// frame itself, the one block that is a whole program rather
// than an expression. The definitions and the Choice toolbox
// category; glue.ts assembles the categories in palette
// order. The types are in defs.ts, loaded before this file.

// The category's style, named once: the JSON definitions
// below carry it as their style, and the chain blocks in
// chains.ts - which are code, not JSON - read it from here,
// as they read picturesStyle and soundStyle from their files.
const choiceStyle = 'choice_blocks';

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
    style: choiceStyle,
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
    style: choiceStyle,
    tooltip: 'Combine two true-or-false values: "and" needs both to be true, "or" needs either. The right side is only asked when the left side has not already decided.',
  },
  {
    type: 'stroke_not',
    message0: 'not %1',
    args0: [{type: 'input_value', name: 'A', check: 'Boolean'}],
    output: 'Boolean',
    style: choiceStyle,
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
    style: choiceStyle,
    tooltip: 'Choose between two values: the first when the condition is true, the second when it is false.',
  },
  // The pattern blocks (ADR 0025): the shapes a match case
  // looks for. A pattern is not a value, so these blocks offer
  // a connection check of their own - 'Pattern' - which only a
  // match case's pattern input (and a cons pattern's two
  // inputs) accepts: a pattern cannot be dropped into an
  // expression's socket, nor an expression into a pattern's
  // place, and the core reads pattern blocks only in pattern
  // position. The three literal patterns are three blocks,
  // mirroring the three literal blocks of Values, because each
  // carries its literal in a field of a different kind - a
  // number field, a text field, a true/false dropdown.
  {
    type: 'stroke_pattern_number',
    message0: '%1',
    args0: [{type: 'field_number', name: 'NUM', value: 0}],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A number pattern: fits a value that is exactly this number.',
  },
  {
    type: 'stroke_pattern_text',
    message0: '"%1"',
    args0: [{type: 'field_input', name: 'TEXT', text: 'hello'}],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A text pattern: fits a value that is exactly this text.',
  },
  {
    type: 'stroke_pattern_bool',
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
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A true-or-false pattern: fits a value that is exactly this one.',
  },
  {
    type: 'stroke_pattern_name',
    message0: '%1',
    args0: [{type: 'field_input', name: 'NAME', text: 'x'}],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A name pattern: fits any value, and binds it to this name in the case\u2019s answer, so the answer can use it.',
  },
  {
    type: 'stroke_pattern_any',
    message0: 'anything',
    args0: [],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'The anything pattern: fits any value, and binds nothing - the case for anything else.',
  },
  {
    type: 'stroke_pattern_empty',
    message0: '[ ]',
    args0: [],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'The empty-list pattern: fits the empty list, and nothing else.',
  },
  {
    type: 'stroke_pattern_cons',
    message0: '%1',
    args0: [{type: 'input_value', name: 'HEAD', check: 'Pattern'}],
    message1: ': %1',
    args1: [{type: 'input_value', name: 'TAIL', check: 'Pattern'}],
    // The closing row, as on the other containers (ADR 0015).
    message2: '',
    args2: [],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A pattern for a list with something in it: the first pattern fits the first item, the second fits the rest of the list, as a list of its own.',
  },
  // The event patterns (ADR 0026): the constructors of the
  // built-in Event type, in pattern form. An event is a value
  // with parts, like a list, so these are sandwiches in the
  // cons pattern's shape: the positions they carry hold
  // patterns of their own - in practice name patterns, which
  // bind the parts for the case's answer. A tick carries the
  // seconds since the activity started; a click carries its
  // two stage coordinates, right then up, the comma between
  // them standing where the cons pattern's colon stands.
  {
    type: 'stroke_pattern_tick',
    message0: 'tick %1',
    args0: [{type: 'input_value', name: 'SECONDS', check: 'Pattern'}],
    // The closing row, as on the other containers (ADR 0015).
    message1: '',
    args1: [],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A tick pattern: fits a tick of the activity clock, and the pattern inside fits the seconds since the activity started - name them to use the time.',
  },
  {
    type: 'stroke_pattern_click',
    message0: 'click %1',
    args0: [{type: 'input_value', name: 'X', check: 'Pattern'}],
    message1: ', %1',
    args1: [{type: 'input_value', name: 'Y', check: 'Pattern'}],
    // The closing row, as on the other containers (ADR 0015).
    message2: '',
    args2: [],
    output: 'Pattern',
    style: choiceStyle,
    tooltip: 'A click pattern: fits a click on the stage, the first pattern fitting how far right of the centre it was and the second how far up - name them to use the place.',
  },
];

// The match block and the case block (ADR 0025). A match is
// an expression: a header row - "match" and the value input
// the cases are tried against - over one statement input,
// CASES, whose stack holds the cases. A case is a block of
// its own that stacks in that input and nowhere else: the
// input and the case's own previous and next connections all
// carry the check 'MatchCase', so a case fits only in a
// match's mouth, and nothing else fits there. A case has two
// rows of its own: "when" and its pattern input (checked
// 'Pattern', so only pattern blocks fit it), and "then" -
// stepped in, see matchBodyIndent below - and its body
// input, the expression that is the case's answer. Cases are
// added, removed, and reordered by dragging, as blocks are
// stacked anywhere in Blockly, so neither block carries
// shape state: there is no case count to save, and the core
// parser reads the stack itself. The shape stays a
// container's (ADR 0015), but the cases are real blocks
// inside it, separated the way Scratch separates the
// sections of a block: by block boundaries and the steps of
// the outline, never by lines drawn between rows.
//
// The block classes are reached through the Blockly global,
// and the instance types are the ones lists.ts declares from
// it (StrokeBlock, StrokeBlockSvg, StrokeWorkspaceSvg,
// StrokeConnection): the site compiles its scripts as one
// program (site/tsconfig.json), so the types are shared even
// though this file's script runs before lists'.

// The step the "then" row takes in from the "when" row: a
// label of non-breaking spaces in front of "then", about as
// wide as the "when" label itself, so the body socket stands
// under the pattern socket. Ordinary spaces would be
// collapsed by the browser's text rendering; these cannot
// be.
const matchBodyIndent = '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0';

const strokeMatchBlock = {
  // The match itself: the header row and the mouth its cases
  // stack in. An empty mouth is possible - a match a learner
  // is still building - and the core refuses it by name, as
  // a match with no case could fit nothing and answer
  // nothing.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle(choiceStyle);
    // No output kind, like if's and let's: the kind of a
    // match is its cases' bodies'.
    this.setOutput(true, null);
    // A code-defined block's inputs default to inline, but
    // the header row and the mouth must stand one over
    // another, so the match asks for external inputs
    // explicitly (the chains' lesson, chains.ts).
    this.setInputsInline(false);
    this.setTooltip(
      tr(
        'Choose by the shape of a value: the case blocks stacked ' +
          'inside are tried from the top, and the first pattern ' +
          'that fits gives the answer.',
      ),
    );
    this.appendValueInput('VALUE').appendField(tr('match'));
    this.appendStatementInput('CASES').setCheck('MatchCase');
  },
};

const strokeMatchCaseBlock = {
  // One case of a match: the pattern it looks for, and the
  // answer it gives when the pattern fits. Its previous and
  // next connections carry the same check as the match's
  // cases input, so a case stacks in a match's mouth and
  // nowhere else - and no other block stacks in the mouth.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle(choiceStyle);
    this.setInputsInline(false);
    this.setPreviousStatement(true, 'MatchCase');
    this.setNextStatement(true, 'MatchCase');
    this.setTooltip(
      tr(
        'One case of a match: when the pattern fits the value, ' +
          'the answer under "then" is the match\u2019s answer.',
      ),
    );
    const patternInput = this.appendValueInput('PATTERN');
    patternInput.setCheck('Pattern');
    patternInput.appendField(tr('when'));
    this.appendValueInput('BODY')
      .appendField(matchBodyIndent)
      .appendField(tr('then (case)'));
  },
};

Blockly.Blocks['stroke_match'] = strokeMatchBlock;
Blockly.Blocks['stroke_match_case'] = strokeMatchCaseBlock;

// The activity frame (ADR 0026): the program skeleton as one
// block. It is a container of three expressions - the slots
// stand one over another, as a container's rows do (ADR 0015)
// - and it is not an expression itself: it has no output
// connection, and no previous or next connection either, so
// it can only stand at the top of the workspace, alone, as
// the whole program. Each slot carries a label: a learner
// reads what each slot is for off the frame itself. The
// label stands on a
// row of its own, with the
// slot's expression on the row below, stepped in by
// matchBodyIndent - the match cases' reading, a header over
// its tucked-in content - because a label riding on the
// expression's own row floats at the middle of a tall slot,
// away from the expression's top where the reading starts.
// (A dummy input before a value input stands on its own row
// when inputs are not inline, which is what makes the two
// rows.) The labels are plain verb phrases - Initialize,
// Update Model, Draw Updated Model - saying what each
// slot does in a learner's words; the names they stand for
// (init, update, view) and the slots' types live in the
// code and docs/SPEC.md, and ADR 0026 states the mapping.
// The core reads a workspace holding the frame as a
// program, not an expression (Stroke.Blockly.parseProgram),
// and refuses a second frame, a frame beside a loose block,
// and a frame nested in an expression, each by name.
const strokeActivityBlock = {
  init: function (this: StrokeBlockSvg): void {
    this.setStyle(choiceStyle);
    this.setInputsInline(false);
    this.setTooltip(
      tr(
        'An activity: the whole program. Put the starting model in ' +
          'init, the function that answers events in update, and the ' +
          'function that draws the model in view, then press Run.',
      ),
    );
    this.appendDummyInput().appendField(tr('activity'));
    this.appendDummyInput().appendField(tr('Initialize'));
    this.appendValueInput('INIT').appendField(matchBodyIndent);
    this.appendDummyInput().appendField(tr('Update Model'));
    this.appendValueInput('UPDATE').appendField(matchBodyIndent);
    this.appendDummyInput().appendField(tr('Draw Updated Model'));
    this.appendValueInput('VIEW').appendField(matchBodyIndent);
  },
};

Blockly.Blocks['stroke_activity'] = strokeActivityBlock;

const choiceToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Choice',
  categorystyle: 'choice_category',
  contents: [
    {
      // The activity frame (ADR 0026), first in the category:
      // it is the program's entry point, the block a workspace
      // is built around. It arrives with empty slots, as the
      // match arrives with an empty mouth: what goes in them
      // is the program the learner is writing, and the core
      // names an empty slot until it is filled.
      kind: 'block',
      type: 'stroke_activity',
    },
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
    {
      // The match block (ADR 0025): an empty mouth that case
      // blocks stack into. Its inputs arrive empty, as the if
      // block's do: what a match is given, and what its cases
      // look for, is the program the learner is writing.
      kind: 'block',
      type: 'stroke_match',
    },
    {
      // One case of a match (ADR 0025), handed out beside the
      // match: it stacks in the match's mouth and nowhere
      // else. The pattern blocks it is made of follow below.
      kind: 'block',
      type: 'stroke_match_case',
    },
    // The pattern blocks the match's cases are made of, in
    // the order a reader meets them: the literals, the name,
    // anything, the empty list, and the cons.
    {kind: 'block', type: 'stroke_pattern_number'},
    {kind: 'block', type: 'stroke_pattern_text'},
    {kind: 'block', type: 'stroke_pattern_bool'},
    {kind: 'block', type: 'stroke_pattern_name'},
    {kind: 'block', type: 'stroke_pattern_any'},
    {kind: 'block', type: 'stroke_pattern_empty'},
    {kind: 'block', type: 'stroke_pattern_cons'},
    // The event patterns (ADR 0026), beside the other
    // patterns: the constructors of the Event type, for the
    // cases of an activity's update.
    {kind: 'block', type: 'stroke_pattern_tick'},
    {kind: 'block', type: 'stroke_pattern_click'},
  ],
};
