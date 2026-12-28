// Choice: choosing between values - the comparisons, which
// produce the booleans, the logic blocks, which combine them,
// the not block, which negates one, if, which chooses with
// them, and the match block, which chooses by a value's shape
// (ADR 0025), with the pattern blocks its cases are made of.
// The definitions and the Choice toolbox category; glue.ts
// assembles the categories in palette order. The types are in
// defs.ts, loaded before this file.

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
    colour: 40,
    tooltip: 'A number pattern: fits a value that is exactly this number.',
  },
  {
    type: 'stroke_pattern_text',
    message0: '"%1"',
    args0: [{type: 'field_input', name: 'TEXT', text: 'hello'}],
    output: 'Pattern',
    colour: 40,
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
    colour: 40,
    tooltip: 'A true-or-false pattern: fits a value that is exactly this one.',
  },
  {
    type: 'stroke_pattern_name',
    message0: '%1',
    args0: [{type: 'field_input', name: 'NAME', text: 'x'}],
    output: 'Pattern',
    colour: 40,
    tooltip: 'A name pattern: fits any value, and binds it to this name in the case\u2019s answer, so the answer can use it.',
  },
  {
    type: 'stroke_pattern_any',
    message0: 'anything',
    args0: [],
    output: 'Pattern',
    colour: 40,
    tooltip: 'The anything pattern: fits any value, and binds nothing - the case for anything else.',
  },
  {
    type: 'stroke_pattern_empty',
    message0: '[ ]',
    args0: [],
    output: 'Pattern',
    colour: 40,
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
    colour: 40,
    tooltip: 'A pattern for a list with something in it: the first pattern fits the first item, the second fits the rest of the list, as a list of its own.',
  },
];

// The match block (ADR 0025): a container whose shape is
// state - its gear dialog (Blockly's mutator) adds and removes
// cases - so, like the list block and the chains, it is
// defined in code rather than as a JSON definition, and it
// registers itself when this file loads. Its scaffolding - a
// container and a case block - exists only inside the dialog,
// is in no toolbox category, and if one ever reached the core
// it would be refused by name, like any block outside the
// language.
//
// The shape: a header row - "match" and the value input the
// cases are tried against; then, per case, a row led by
// "when" holding the case's pattern input (checked 'Pattern',
// so only pattern blocks fit it) and a row led by "then"
// holding the body, the expression that is the case's answer;
// and an empty closing row behind them, the bottom arm of
// the container (ADR 0015). The "then" row steps in from the
// "when" row (matchBodyIndent below): a case is one pair -
// the pattern standing out, its answer tucked under it - not
// two rows of one flat list. A match never has fewer than one
// case - a match with no case could fit nothing and answer
// nothing - so the dialog's answer is clamped at one, and the
// core refuses a match that still arrives with none (a
// hand-written workspace), naming the missing pattern input.
//
// The block classes are reached through the Blockly global,
// and the instance types are the ones lists.ts declares from
// it (StrokeBlock, StrokeBlockSvg, StrokeWorkspaceSvg,
// StrokeConnection): the site compiles its scripts as one
// program (site/tsconfig.json), so the types are shared even
// though this file's script runs before lists'.

type StrokeMatchBlock = StrokeBlockSvg & {
  caseCount_: number;
  updateShape_: () => void;
};

// The two connections each dialog case stands for: the value
// connections in the case's pattern and body inputs, recorded
// by saveConnections and read back by compose, so a pattern
// and its body follow their case when cases are reordered in
// the dialog. The chains' table (chains.ts) is the same idea
// for one connection per row; a case has two, so the record
// is a pair.
interface MatchCaseConnections {
  readonly pattern: StrokeConnection | null;
  readonly body: StrokeConnection | null;
}

const matchCaseConnections = new WeakMap<
  StrokeBlock,
  MatchCaseConnections
>();

// The step the "then" row takes in from the "when" row: a
// label of non-breaking spaces in front of "then", about as
// wide as the "when" label itself, so the body socket stands
// under the pattern socket. Ordinary spaces would be
// collapsed by the browser's text rendering; these cannot
// be.
const matchBodyIndent = '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0';

const strokeMatchBlock = {
  // A match arrives with two cases - the smallest match that
  // shows what cases are for - and the toolbox hands out
  // three, the state its toolbox entry carries. The gear
  // dialog changes the count from there.
  init: function (this: StrokeMatchBlock): void {
    this.setColour(choiceColor);
    this.setOutput(true, null);
    // A code-defined block's inputs default to inline, but a
    // container's rows must stand one under another, so the
    // match asks for external inputs explicitly (the chains'
    // lesson, chains.ts).
    this.setInputsInline(false);
    this.setTooltip(
      'Choose by the shape of a value: the cases are tried from the ' +
        'top, and the first pattern that fits gives the answer. The ' +
        'gear adds and removes cases.',
    );
    this.caseCount_ = 2;
    this.updateShape_();
    this.setMutator(
      new Blockly.icons.MutatorIcon(['stroke_match_case'], this),
    );
  },

  // The case count, carried as the block's saved state in the
  // workspace JSON - the serialization the site uses. The
  // core parser does not read it: the cases are the inputs,
  // and the count is the editor's record of the shape between
  // them.
  saveExtraState: function (this: StrokeMatchBlock): {caseCount: number} {
    return {caseCount: this.caseCount_};
  },

  loadExtraState: function (
    this: StrokeMatchBlock,
    state: {caseCount: number},
  ): void {
    this.caseCount_ = state.caseCount;
    this.updateShape_();
  },

  // The same count for Blockly's XML serialization, which the
  // site does not use; kept so the block stays correct if a
  // workspace is ever carried as XML instead of JSON.
  mutationToDom: function (this: StrokeMatchBlock): Element {
    const container = Blockly.utils.xml.createElement('mutation');
    container.setAttribute('cases', String(this.caseCount_));
    return container;
  },

  domToMutation: function (
    this: StrokeMatchBlock,
    xmlElement: Element,
  ): void {
    const cases = xmlElement.getAttribute('cases');
    if (cases === null) {
      throw new TypeError('A match mutation carries no cases count.');
    }
    this.caseCount_ = parseInt(cases, 10);
    this.updateShape_();
  },

  // Populate the gear dialog: a container holding one case
  // block per case, in order.
  decompose: function (
    this: StrokeMatchBlock,
    workspace: StrokeWorkspaceSvg,
  ): StrokeBlockSvg {
    const containerBlock = workspace.newBlock('stroke_match_container');
    containerBlock.initSvg();
    const stackInput = containerBlock.getInput('STACK');
    if (stackInput === null || stackInput.connection === null) {
      throw new Error('The match container block has no STACK input.');
    }
    let connection: StrokeConnection = stackInput.connection;
    for (let i = 0; i < this.caseCount_; i++) {
      const caseBlock = workspace.newBlock('stroke_match_case');
      caseBlock.initSvg();
      const previous = caseBlock.previousConnection;
      if (previous === null) {
        throw new Error('A match case block has no previous connection.');
      }
      connection.connect(previous);
      const next = caseBlock.nextConnection;
      if (next === null) {
        throw new Error('A match case block has no next connection.');
      }
      connection = next;
    }
    return containerBlock;
  },

  // Rebuild the block from the dialog: the cases in the
  // container, in order, become the case inputs, and each
  // pattern and body follows the case it was recorded
  // against, so reordering cases in the dialog reorders the
  // patterns and bodies with them. The count is clamped at
  // one - a match of no cases names no answer at all - so a
  // dialog emptied past that leaves the block with one case,
  // both its inputs empty.
  compose: function (
    this: StrokeMatchBlock,
    containerBlock: StrokeBlock,
  ): void {
    let caseBlock = containerBlock.getInputTargetBlock('STACK');
    const connections: MatchCaseConnections[] = [];
    while (caseBlock !== null) {
      if (caseBlock.isInsertionMarker()) {
        caseBlock = caseBlock.getNextBlock();
        continue;
      }
      connections.push(
        matchCaseConnections.get(caseBlock) ?? {pattern: null, body: null},
      );
      caseBlock = caseBlock.getNextBlock();
    }
    // Disconnect any values whose cases were removed: they
    // stay in the workspace as blocks of their own rather than
    // being deleted with the shape that held them.
    for (let i = 0; i < this.caseCount_; i++) {
      for (const inputName of [`PATTERN${i}`, `BODY${i}`]) {
        const target =
          this.getInput(inputName)?.connection?.targetConnection ?? null;
        if (
          target !== null &&
          !connections.some(
            (pair) => pair.pattern === target || pair.body === target,
          )
        ) {
          target.disconnect();
        }
      }
    }
    this.caseCount_ = Math.max(1, connections.length);
    this.updateShape_();
    // Reconnect the patterns and bodies to their cases' new
    // positions.
    for (let i = 0; i < connections.length; i++) {
      connections[i]?.pattern?.reconnect(this, `PATTERN${i}`);
      connections[i]?.body?.reconnect(this, `BODY${i}`);
    }
  },

  // Record, before the dialog's contents are read back, which
  // pattern and body each case stands for: the values now in
  // the pattern and body inputs of the same position.
  saveConnections: function (
    this: StrokeMatchBlock,
    containerBlock: StrokeBlock,
  ): void {
    let caseBlock = containerBlock.getInputTargetBlock('STACK');
    let i = 0;
    while (caseBlock !== null) {
      if (caseBlock.isInsertionMarker()) {
        caseBlock = caseBlock.getNextBlock();
        continue;
      }
      matchCaseConnections.set(caseBlock, {
        pattern:
          this.getInput(`PATTERN${i}`)?.connection?.targetConnection ?? null,
        body: this.getInput(`BODY${i}`)?.connection?.targetConnection ?? null,
      });
      caseBlock = caseBlock.getNextBlock();
      i++;
    }
  },

  // Keep the inputs in step with the case count: the header
  // row - "match" and the value - made once and never removed;
  // one pattern-and-body pair of rows per case, the pattern
  // row led by "when" and checked 'Pattern', the body row led
  // by "then"; and the empty closing row behind them, taken
  // off and put back each time so it stays last.
  updateShape_: function (this: StrokeMatchBlock): void {
    if (this.getInput('VALUE') === null) {
      this.appendValueInput('VALUE').appendField('match');
    }
    if (this.getInput('CLOSE') !== null) {
      this.removeInput('CLOSE');
    }
    // Add any missing case rows, in case order.
    for (let i = 0; i < this.caseCount_; i++) {
      if (this.getInput(`PATTERN${i}`) === null) {
        const patternInput = this.appendValueInput(`PATTERN${i}`);
        patternInput.setCheck('Pattern');
        patternInput.appendField('when');
        this.appendValueInput(`BODY${i}`)
          .appendField(matchBodyIndent)
          .appendField('then');
      }
    }
    // Remove case rows past the count.
    for (let i = this.caseCount_; this.getInput(`PATTERN${i}`) !== null; i++) {
      this.removeInput(`PATTERN${i}`);
      this.removeInput(`BODY${i}`);
    }
    this.appendDummyInput('CLOSE');
  },
};

const strokeMatchContainerBlock = {
  // The dialog's picture of a match: a stack of case blocks
  // under a heading. Scaffolding for the gear dialog, never a
  // program.
  init: function (this: StrokeBlockSvg): void {
    this.setColour(choiceColor);
    this.appendDummyInput().appendField('match');
    this.appendStatementInput('STACK');
    this.setTooltip('The cases of the match, in order.');
    this.contextMenu = false;
    this.mixin({isDuplicatable: (): boolean => false}, true);
  },
};

const strokeMatchCaseBlock = {
  // One case of the dialog's match. Dragging it into the
  // container adds a case; dragging it out removes one.
  init: function (this: StrokeBlockSvg): void {
    this.setColour(choiceColor);
    this.appendDummyInput().appendField('case');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setTooltip('One case of the match.');
    this.contextMenu = false;
  },
};

Blockly.Blocks['stroke_match'] = strokeMatchBlock;
Blockly.Blocks['stroke_match_container'] = strokeMatchContainerBlock;
Blockly.Blocks['stroke_match_case'] = strokeMatchCaseBlock;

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
    {
      // The match block (ADR 0025): the cases are its shape,
      // three to start with, the gear adding and removing from
      // there. Its inputs arrive empty, as the if block's do:
      // what a match is given, and what its cases look for, is
      // the program the learner is writing.
      kind: 'block',
      type: 'stroke_match',
      extraState: {caseCount: 3},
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
  ],
};
