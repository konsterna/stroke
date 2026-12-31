// Lists: building a list value out of its items, in order.
// The Lists toolbox category; glue.ts assembles the categories
// in palette order. The shared types are in defs.ts, loaded
// before this file.
//
// The colour is 345, a red: Scratch's lists are red, and the
// homage echoes Scratch's mapping at a shifted hue rather than
// copying it (docs/spec/homage.md). It is also a hue no other
// category uses - Values is 230, Arithmetic 120, Choice 40,
// Binding 270.
//
// The list block is the first block whose shape is not fixed:
// its gear dialog (Blockly's mutator) adds and removes item
// inputs. A mutator is behaviour, not data, so the three blocks
// in this file are defined in code - the way Blockly's own
// library defines its lists_create_with - instead of as JSON
// definitions in the defs.ts types, and they register
// themselves in Blockly.Blocks when this file loads, before
// glue.ts injects the editor. The other two are the dialog's
// scaffolding: the container is the list as the dialog shows
// it, and an item block stands for one item input. Neither is
// a Stroke program: they exist only inside the dialog, they
// are in no toolbox category, and if one ever reached the core
// it would be refused by name, like any block outside the
// language.
//
// The category's remaining blocks have fixed shapes, so they
// are ordinary JSON definitions in the shared types, gathered
// in listsBlocks below and registered by glue.ts like every
// other category's. All three wear the container (ADR 0015):
// each one holds a whole composed expression - a function -
// and composition is what grows downward in Stroke. The map
// block reads downward in the order the core's MapExpr takes
// its parts: a header row, "map"; the function on its own row
// inside; a row led by "over" carrying the list it is used
// over; and a closing row. The filter block mirrors map's
// shape exactly, because its shape is the same, a function
// used over a list; that the function is a predicate, asked
// about each item, is said by its tooltip rather than by a
// different label grammar. The fold block names all three of
// its parts in the order a reader meets them going down -
// "fold", the step, "over" the list, "from" the value it
// starts from - and so needs a fifth row, its closing one,
// which is why the definition type in defs.ts carries a
// message4. (The core's FoldExpr takes its parts in a
// different order - step, initial, list; the parser reads
// them in the core's order, and the block is free to read in
// the learner's.) Only the rows changed: each block's type,
// input names, and output check are the pill's, so saved
// programs and the core parser are untouched.
//
// The block classes are reached through the Blockly global,
// which is how the site loads Blockly (apps/web/types/
// stroke-globals.d.ts): a plain script has no module to import
// types from, so the instance types are taken from the
// global's constructors.

type StrokeBlock = InstanceType<typeof Blockly.Block>;
type StrokeBlockSvg = InstanceType<typeof Blockly.BlockSvg>;
type StrokeWorkspaceSvg = InstanceType<typeof Blockly.WorkspaceSvg>;
type StrokeConnection = InstanceType<typeof Blockly.Connection>;

// A list block, beyond what Blockly gives every block: the
// item count its shape is built from, and the reshaping that
// count drives. The mutator methods below are written against
// this type, so each one states the surface it uses.
type StrokeListBlock = StrokeBlockSvg & {
  itemCount_: number;
  updateShape_: () => void;
};

const listsStyle = 'lists_blocks';

// Which value connection each dialog item stands for, recorded
// by saveConnections and read back by compose, so a value
// follows its item when items are reordered in the dialog.
// Blockly's own implementation stores this as an extra
// property on the item block; the glue's rules (ADR 0011)
// forbid the type assertion that would take it back off, so
// the association lives here instead, keyed by the item blocks
// this module creates.
const itemConnections = new WeakMap<StrokeBlock, StrokeConnection | null>();

const strokeListBlock = {
  // A list arrives with three items - the state the toolbox
  // hands out - and the gear dialog changes the count from
  // there.
  init: function (this: StrokeListBlock): void {
    this.setStyle(listsStyle);
    this.setOutput(true, 'Array');
    this.setInputsInline(true);
    this.setTooltip(
      tr('A list of values, in order. Open the gear to add or remove items.'),
    );
    this.itemCount_ = 3;
    this.updateShape_();
    this.setMutator(
      new Blockly.icons.MutatorIcon(['stroke_list_item'], this),
    );
  },

  // The item count, carried as the block's saved state in the
  // workspace JSON - the serialization the site uses. The core
  // parser does not read it: the items are the inputs, and the
  // count is the editor's record of the shape between them.
  saveExtraState: function (this: StrokeListBlock): {itemCount: number} {
    return {itemCount: this.itemCount_};
  },

  loadExtraState: function (
    this: StrokeListBlock,
    state: {itemCount: number},
  ): void {
    this.itemCount_ = state.itemCount;
    this.updateShape_();
  },

  // The same count for Blockly's XML serialization, which the
  // site does not use; kept so the block stays correct if a
  // workspace is ever carried as XML instead of JSON.
  mutationToDom: function (this: StrokeListBlock): Element {
    const container = Blockly.utils.xml.createElement('mutation');
    container.setAttribute('items', String(this.itemCount_));
    return container;
  },

  domToMutation: function (this: StrokeListBlock, xmlElement: Element): void {
    const items = xmlElement.getAttribute('items');
    if (items === null) {
      throw new TypeError('A list mutation carries no items count.');
    }
    this.itemCount_ = parseInt(items, 10);
    this.updateShape_();
  },

  // Populate the gear dialog: a container holding one item
  // block per item input, in order.
  decompose: function (
    this: StrokeListBlock,
    workspace: StrokeWorkspaceSvg,
  ): StrokeBlockSvg {
    const containerBlock = workspace.newBlock('stroke_list_container');
    containerBlock.initSvg();
    const stackInput = containerBlock.getInput('STACK');
    if (stackInput === null || stackInput.connection === null) {
      throw new Error('The list container block has no STACK input.');
    }
    let connection: StrokeConnection = stackInput.connection;
    for (let i = 0; i < this.itemCount_; i++) {
      const itemBlock = workspace.newBlock('stroke_list_item');
      itemBlock.initSvg();
      const previous = itemBlock.previousConnection;
      if (previous === null) {
        throw new Error('A list item block has no previous connection.');
      }
      connection.connect(previous);
      const next = itemBlock.nextConnection;
      if (next === null) {
        throw new Error('A list item block has no next connection.');
      }
      connection = next;
    }
    return containerBlock;
  },

  // Rebuild the block from the dialog: the items in the
  // container, in order, become the item inputs, and each
  // value follows the item it was recorded against, so
  // reordering items in the dialog reorders the values.
  compose: function (this: StrokeListBlock, containerBlock: StrokeBlock): void {
    let itemBlock = containerBlock.getInputTargetBlock('STACK');
    const connections: (StrokeConnection | null)[] = [];
    while (itemBlock !== null) {
      if (itemBlock.isInsertionMarker()) {
        itemBlock = itemBlock.getNextBlock();
        continue;
      }
      connections.push(itemConnections.get(itemBlock) ?? null);
      itemBlock = itemBlock.getNextBlock();
    }
    // Disconnect any values whose items were removed: they
    // stay in the workspace as blocks of their own rather than
    // being deleted with the shape that held them.
    for (let i = 0; i < this.itemCount_; i++) {
      const target =
        this.getInput(`ITEM${i}`)?.connection?.targetConnection ?? null;
      if (target !== null && !connections.includes(target)) {
        target.disconnect();
      }
    }
    this.itemCount_ = connections.length;
    this.updateShape_();
    // Reconnect the values to their items' new positions.
    for (let i = 0; i < this.itemCount_; i++) {
      connections[i]?.reconnect(this, `ITEM${i}`);
    }
  },

  // Record, before the dialog's contents are read back, which
  // value each item stands for: the value now in the item
  // input of the same position.
  saveConnections: function (
    this: StrokeListBlock,
    containerBlock: StrokeBlock,
  ): void {
    let itemBlock = containerBlock.getInputTargetBlock('STACK');
    let i = 0;
    while (itemBlock !== null) {
      if (itemBlock.isInsertionMarker()) {
        itemBlock = itemBlock.getNextBlock();
        continue;
      }
      const input = this.getInput(`ITEM${i}`);
      itemConnections.set(
        itemBlock,
        input?.connection?.targetConnection ?? null,
      );
      itemBlock = itemBlock.getNextBlock();
      i++;
    }
  },

  // Keep the inputs in step with the item count: one value
  // input per item, the first carrying the opening bracket and
  // each later one a comma, and a closing bracket behind them
  // - the shape of the value as the console writes it,
  // [1, 2, 3]. With no items, the whole list is one label: [ ].
  updateShape_: function (this: StrokeListBlock): void {
    if (this.itemCount_ === 0) {
      if (this.getInput('EMPTY') === null) {
        this.appendDummyInput('EMPTY').appendField('[ ]');
      }
    } else if (this.getInput('EMPTY') !== null) {
      this.removeInput('EMPTY');
    }
    // The closing bracket is a label with no connection, so
    // it is taken off and put back behind the items each time;
    // that keeps it last, whatever the count does.
    if (this.getInput('CLOSE') !== null) {
      this.removeInput('CLOSE');
    }
    // Add any missing item inputs, in item order.
    for (let i = 0; i < this.itemCount_; i++) {
      if (this.getInput(`ITEM${i}`) === null) {
        const input = this.appendValueInput(`ITEM${i}`);
        input.appendField(i === 0 ? '[' : ',');
      }
    }
    // Remove item inputs past the count.
    for (let i = this.itemCount_; this.getInput(`ITEM${i}`) !== null; i++) {
      this.removeInput(`ITEM${i}`);
    }
    if (this.itemCount_ > 0) {
      this.appendDummyInput('CLOSE').appendField(']');
    }
  },
};

const strokeListContainerBlock = {
  // The dialog's picture of the list: a stack of item blocks
  // under a heading. Scaffolding for the gear dialog, never a
  // program.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle(listsStyle);
    this.appendDummyInput().appendField(tr('list'));
    this.appendStatementInput('STACK');
    this.setTooltip(tr('The items of the list, in order.'));
    this.contextMenu = false;
    this.mixin({isDuplicatable: (): boolean => false}, true);
  },
};

const strokeListItemBlock = {
  // One item of the dialog's list. Dragging it into the
  // container adds an item; dragging it out removes one.
  init: function (this: StrokeBlockSvg): void {
    this.setStyle(listsStyle);
    this.appendDummyInput().appendField(tr('item'));
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setTooltip(tr('One item of the list.'));
    this.contextMenu = false;
  },
};

Blockly.Blocks['stroke_list'] = strokeListBlock;
Blockly.Blocks['stroke_list_container'] = strokeListContainerBlock;
Blockly.Blocks['stroke_list_item'] = strokeListItemBlock;

const listsBlocks: readonly JsonBlockDefinition[] = [
  {
    type: 'stroke_map',
    message0: 'map',
    args0: [],
    message1: '%1',
    args1: [{type: 'input_value', name: 'FUN', check: 'Function'}],
    message2: 'over %1 (list)',
    args2: [{type: 'input_value', name: 'LIST', check: 'Array'}],
    // The closing row: no fields, no input - just a band of
    // the block's own colour under the list, the bottom arm
    // of the container (ADR 0015).
    message3: '',
    args3: [],
    output: 'Array',
    style: listsStyle,
    tooltip:
      'Use a function on every item of a list: the list of its answers, in the same order.',
  },
  {
    type: 'stroke_filter',
    message0: 'filter',
    args0: [],
    message1: '%1',
    args1: [{type: 'input_value', name: 'FUN', check: 'Function'}],
    message2: 'over %1 (list)',
    args2: [{type: 'input_value', name: 'LIST', check: 'Array'}],
    // The closing row, as on the map block above.
    message3: '',
    args3: [],
    output: 'Array',
    style: listsStyle,
    tooltip:
      'Keep the items of a list a function answers true for: the kept items, in the same order.',
  },
  {
    type: 'stroke_fold',
    message0: 'fold',
    args0: [],
    message1: '%1',
    args1: [{type: 'input_value', name: 'FUN', check: 'Function'}],
    message2: 'over %1 (list)',
    args2: [{type: 'input_value', name: 'LIST', check: 'Array'}],
    message3: 'from %1',
    args3: [{type: 'input_value', name: 'START'}],
    // The closing row, as on the map block above - the
    // fifth row, which is what message4 is for.
    message4: '',
    args4: [],
    output: null,
    style: listsStyle,
    tooltip:
      'Fold a list into one value: start from a value, and use a function on the running answer and each item, in order.',
  },
];

const listsToolbox: ToolboxCategory = {
  kind: 'category',
  name: 'Lists',
  categorystyle: 'lists_category',
  contents: [
    {
      kind: 'block',
      type: 'stroke_list',
      extraState: {itemCount: 3},
      inputs: {
        ITEM0: shadowNumber(1),
        ITEM1: shadowNumber(2),
        ITEM2: shadowNumber(3),
      },
    },
    {kind: 'block', type: 'stroke_map'},
    {kind: 'block', type: 'stroke_filter'},
    {
      kind: 'block',
      type: 'stroke_fold',
      inputs: {START: shadowNumber(0)},
    },
  ],
};
