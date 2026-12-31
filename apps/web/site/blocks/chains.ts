// The chains: one container each for the compositions that
// stack. Five pictures overlaid with the two-operand overlay
// block would be five outlines deep; the over chain is one
// outline whose rows are the pictures, each row after the
// first led by "over", the way the overlay block leads its
// second row (ADR 0022). A melody or a chord of many sounds
// nests the same way, so Sound's two compositions wear the
// same shape: the sequence chain's rows are led by "then",
// the together chain's by "with", each standing in the Sound
// toolbox beside the two-operand block it extends (ADR 0023).
// A long condition stacks the same way, so the logic block's
// two operators wear the shape too, in the Choice toolbox:
// the and chain's rows are led by "and", the or chain's by
// "or" (ADR 0024).
//
// A chain is sugar, and its meaning is its expansion: the core
// parser folds the rows from the left into the two-operand
// form - rows a, b, c parse as (a over b) over c - so the
// language, the evaluator, and the laws never learn that
// chains exist. Issue #49 specified chains for the boolean
// combinators too (and, or); the maintainer approved those
// as well, and they complete the set as their own change
// (ADR 0024): a long condition stacks like a picture does,
// and the chains' left-nested expansion keeps the logic
// blocks' short circuit, the deciding row standing where the
// binary form's left operand stands. ADR 0022 records the
// original narrowing to over alone, and ADR 0023 the extension
// to Sound that the maintainer decided once the over chain
// had shipped; the standing exclusions are unchanged (an
// arbitrary function as the combinator would be a second
// spelling of fold; the non-associative operations would
// import a left-or-right question a chain cannot answer
// honestly).
//
// Like the list block, the chain's shape is state: its gear
// dialog (Blockly's mutator) adds and removes rows, so the
// block is defined in code, the way lists.ts defines the list,
// instead of as a JSON definition. Its scaffolding - a
// container and a row block - exists only inside the dialog,
// is in no toolbox category, and if one ever reached the core
// it would be refused by name, like any block outside the
// language. A chain never has fewer than two rows - two is the
// two-operand form, and one row would name no application of
// "over" at all - so the dialog's answer is clamped at two,
// and the core refuses a chain that still arrives with fewer
// (a hand-written workspace, or rows left empty), naming the
// missing row.
//
// The block classes are reached through the Blockly global,
// and the instance types are the ones lists.ts declares from
// it (StrokeBlock, StrokeBlockSvg, StrokeWorkspaceSvg,
// StrokeConnection): this file loads after lists.js, in the
// order index.html's load-order comment records.

// A chain block, beyond what Blockly gives every block: the
// row count its shape is built from, and the reshaping that
// count drives. The mutator methods below are written against
// this type, so each one states the surface it uses.
type StrokeChainBlock = StrokeBlockSvg & {
  rowCount_: number;
  updateShape_: () => void;
};

// What makes one chain itself: its category's style, the
// connection check its rows ask for and its output offers, the
// word that leads every row after the first, and what it tells
// the learner it does.
interface ChainShape {
  readonly style: string;
  readonly check: string;
  readonly leader: string;
  readonly tooltip: string;
}

// Which value connection each dialog row stands for, recorded
// by saveConnections and read back by compose, so a value
// follows its row when rows are reordered in the dialog. The
// list block's table (lists.ts) is the same idea for items;
// the two are separate because a dialog holds one block's rows
// or items, never both, and each module owns its own rows.
const chainRowConnections = new WeakMap<
  StrokeBlock,
  StrokeConnection | null
>();

function makeChainBlock(shape: ChainShape): {
  init: (this: StrokeChainBlock) => void;
  saveExtraState: (this: StrokeChainBlock) => {rowCount: number};
  loadExtraState: (
    this: StrokeChainBlock,
    state: {rowCount: number},
  ) => void;
  mutationToDom: (this: StrokeChainBlock) => Element;
  domToMutation: (this: StrokeChainBlock, xmlElement: Element) => void;
  decompose: (
    this: StrokeChainBlock,
    workspace: StrokeWorkspaceSvg,
  ) => StrokeBlockSvg;
  compose: (this: StrokeChainBlock, containerBlock: StrokeBlock) => void;
  saveConnections: (
    this: StrokeChainBlock,
    containerBlock: StrokeBlock,
  ) => void;
  updateShape_: (this: StrokeChainBlock) => void;
} {
  return {
    // A chain arrives with two rows - the two-operand form it
    // extends - and the toolbox hands out three, the state its
    // toolbox entry carries. The gear dialog changes the count
    // from there.
    init: function (this: StrokeChainBlock): void {
      this.setStyle(shape.style);
      this.setOutput(true, shape.check);
      // A code-defined block's inputs default to inline - the
      // list sets them inline on purpose - but a container's
      // rows must stand one under another, so the chain asks
      // for external inputs explicitly, as the JSON-defined
      // containers get by their definitions' silence.
      this.setInputsInline(false);
      this.setTooltip(tr(shape.tooltip));
      this.rowCount_ = 2;
      this.updateShape_();
      this.setMutator(
        new Blockly.icons.MutatorIcon(['stroke_chain_item'], this),
      );
    },

    // The row count, carried as the block's saved state in the
    // workspace JSON - the serialization the site uses. The
    // core parser does not read it: the rows are the inputs,
    // and the count is the editor's record of the shape
    // between them.
    saveExtraState: function (this: StrokeChainBlock): {rowCount: number} {
      return {rowCount: this.rowCount_};
    },

    loadExtraState: function (
      this: StrokeChainBlock,
      state: {rowCount: number},
    ): void {
      this.rowCount_ = state.rowCount;
      this.updateShape_();
    },

    // The same count for Blockly's XML serialization, which
    // the site does not use; kept so the block stays correct
    // if a workspace is ever carried as XML instead of JSON.
    mutationToDom: function (this: StrokeChainBlock): Element {
      const container = Blockly.utils.xml.createElement('mutation');
      container.setAttribute('rows', String(this.rowCount_));
      return container;
    },

    domToMutation: function (
      this: StrokeChainBlock,
      xmlElement: Element,
    ): void {
      const rows = xmlElement.getAttribute('rows');
      if (rows === null) {
        throw new TypeError('A chain mutation carries no rows count.');
      }
      this.rowCount_ = parseInt(rows, 10);
      this.updateShape_();
    },

    // Populate the gear dialog: a container holding one row
    // block per row input, in order.
    decompose: function (
      this: StrokeChainBlock,
      workspace: StrokeWorkspaceSvg,
    ): StrokeBlockSvg {
      const containerBlock = workspace.newBlock('stroke_chain_container');
      containerBlock.initSvg();
      const stackInput = containerBlock.getInput('STACK');
      if (stackInput === null || stackInput.connection === null) {
        throw new Error('The chain container block has no STACK input.');
      }
      let connection: StrokeConnection = stackInput.connection;
      for (let i = 0; i < this.rowCount_; i++) {
        const rowBlock = workspace.newBlock('stroke_chain_item');
        rowBlock.initSvg();
        const previous = rowBlock.previousConnection;
        if (previous === null) {
          throw new Error('A chain row block has no previous connection.');
        }
        connection.connect(previous);
        const next = rowBlock.nextConnection;
        if (next === null) {
          throw new Error('A chain row block has no next connection.');
        }
        connection = next;
      }
      return containerBlock;
    },

    // Rebuild the block from the dialog: the rows in the
    // container, in order, become the row inputs, and each
    // value follows the row it was recorded against, so
    // reordering rows in the dialog reorders the values. The
    // count is clamped at two - a chain of one row names no
    // application of its combinator - so a dialog emptied past
    // that leaves the block with two rows, the second empty.
    compose: function (
      this: StrokeChainBlock,
      containerBlock: StrokeBlock,
    ): void {
      let rowBlock = containerBlock.getInputTargetBlock('STACK');
      const connections: (StrokeConnection | null)[] = [];
      while (rowBlock !== null) {
        if (rowBlock.isInsertionMarker()) {
          rowBlock = rowBlock.getNextBlock();
          continue;
        }
        connections.push(chainRowConnections.get(rowBlock) ?? null);
        rowBlock = rowBlock.getNextBlock();
      }
      // Disconnect any values whose rows were removed: they
      // stay in the workspace as blocks of their own rather
      // than being deleted with the shape that held them.
      for (let i = 0; i < this.rowCount_; i++) {
        const target =
          this.getInput(`ROW${i}`)?.connection?.targetConnection ?? null;
        if (target !== null && !connections.includes(target)) {
          target.disconnect();
        }
      }
      this.rowCount_ = Math.max(2, connections.length);
      this.updateShape_();
      // Reconnect the values to their rows' new positions.
      for (let i = 0; i < connections.length; i++) {
        connections[i]?.reconnect(this, `ROW${i}`);
      }
    },

    // Record, before the dialog's contents are read back,
    // which value each row stands for: the value now in the
    // row input of the same position.
    saveConnections: function (
      this: StrokeChainBlock,
      containerBlock: StrokeBlock,
    ): void {
      let rowBlock = containerBlock.getInputTargetBlock('STACK');
      let i = 0;
      while (rowBlock !== null) {
        if (rowBlock.isInsertionMarker()) {
          rowBlock = rowBlock.getNextBlock();
          continue;
        }
        const input = this.getInput(`ROW${i}`);
        chainRowConnections.set(
          rowBlock,
          input?.connection?.targetConnection ?? null,
        );
        rowBlock = rowBlock.getNextBlock();
        i++;
      }
    },

    // Keep the inputs in step with the row count: one value
    // input per row - the first bare, each later one led by
    // the combinator's word - and an empty closing row behind
    // them, the bottom arm of the container (ADR 0015), taken
    // off and put back each time so it stays last.
    updateShape_: function (this: StrokeChainBlock): void {
      if (this.getInput('CLOSE') !== null) {
        this.removeInput('CLOSE');
      }
      // Add any missing row inputs, in row order.
      for (let i = 0; i < this.rowCount_; i++) {
        if (this.getInput(`ROW${i}`) === null) {
          const input = this.appendValueInput(`ROW${i}`);
          input.setCheck(shape.check);
          if (i > 0) {
            input.appendField(tr(shape.leader));
          }
        }
      }
      // Remove row inputs past the count.
      for (let i = this.rowCount_; this.getInput(`ROW${i}`) !== null; i++) {
        this.removeInput(`ROW${i}`);
      }
      this.appendDummyInput('CLOSE');
    },
  };
}

const strokeChainContainerBlock = {
  // The dialog's picture of a chain: a stack of row blocks
  // under a heading. Scaffolding for the gear dialog, never a
  // program.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle('scaffolding_blocks');
    this.appendDummyInput().appendField(tr('chain'));
    this.appendStatementInput('STACK');
    this.setTooltip(tr('The rows of the chain, in order.'));
    this.contextMenu = false;
    this.mixin({isDuplicatable: (): boolean => false}, true);
  },
};

const strokeChainItemBlock = {
  // One row of the dialog's chain. Dragging it into the
  // container adds a row; dragging it out removes one.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle('scaffolding_blocks');
    this.appendDummyInput().appendField(tr('row'));
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setTooltip(tr('One row of the chain.'));
    this.contextMenu = false;
  },
};

Blockly.Blocks['stroke_over_chain'] = makeChainBlock({
  style: picturesStyle,
  check: 'Picture',
  leader: 'over',
  tooltip:
    'Draw the pictures in the rows, each on top of the ones above ' +
    'it: one picture made of them all. The gear adds and removes rows.',
});

Blockly.Blocks['stroke_sequence_chain'] = makeChainBlock({
  style: soundStyle,
  check: 'Sound',
  leader: 'then (chain)',
  tooltip:
    'A melody of the sounds in the rows: each one starts when ' +
    'the one above it ends. The gear adds and removes rows.',
});

Blockly.Blocks['stroke_together_chain'] = makeChainBlock({
  style: soundStyle,
  check: 'Sound',
  leader: 'with',
  tooltip:
    'The sounds in the rows, all starting together: one sound ' +
    'made of them all, lasting as long as the longest row. ' +
    'The gear adds and removes rows.',
});

Blockly.Blocks['stroke_and_chain'] = makeChainBlock({
  style: choiceStyle,
  check: 'Boolean',
  leader: 'and',
  tooltip:
    'True only when every row is true. The rows are asked ' +
    'from the top, and the first false row decides the ' +
    'answer, so the rows below it are never asked. The gear ' +
    'adds and removes rows.',
});

Blockly.Blocks['stroke_or_chain'] = makeChainBlock({
  style: choiceStyle,
  check: 'Boolean',
  leader: 'or',
  tooltip:
    'True when any row is true. The rows are asked from the ' +
    'top, and the first true row decides the answer, so the ' +
    'rows below it are never asked. The gear adds and ' +
    'removes rows.',
});

Blockly.Blocks['stroke_chain_container'] = strokeChainContainerBlock;
Blockly.Blocks['stroke_chain_item'] = strokeChainItemBlock;
