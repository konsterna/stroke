// The tag checks (ADR 0027): claims tied to blocks from the
// block's right-click menu - "Add Tag", in the seat Scratch's
// "Add Comment" occupies, there being no comments in Stroke -
// one sheet of tags per block, tied to it by a rope, the tags
// as rows in the sheet, each row showing its claim and its
// state, edited in the row itself. The states are the Haskell
// shell's, computed by the core and handed over the wire; the
// sheet and its rope are the glue's drawing of them. These
// checks drive the real paths a learner takes: the registered
// menu item's own callback (what a click on the menu calls),
// the row's own editor fields and buttons, the sheet's header
// furniture, and the load path of the File menu. jsdom cannot
// see pixels, so - as everywhere in this harness - the
// assertions are on the DOM the page builds: the sheets' and
// rows' text and states, the rope's endpoints against the
// block's own geometry, and the data on the blocks.

import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {BlockSvg, WorkspaceSvg} from 'blockly';
import {
  checkNow,
  connect,
  document,
  expectCondition,
  expectConsole,
  freshBlock,
  lambdaBlock,
  numberBlock,
  pageBlockly,
  pickFileWith,
  varBlock,
  window,
} from './harness.mts';

// The sheet tied to one block, as a DOM element: the glue
// marks each block's sheet with the block's id, the editor's
// own name for the block, which is how a state finds its
// sheet. One block has at most one sheet, however many tags
// it carries - the tags are rows in the sheet.
function sheetsOf(blockId: string): Element[] {
  return Array.from(document.querySelectorAll('.stroke-tag-sheet')).filter(
    (sheet) => sheet.getAttribute('data-tag-block') === blockId,
  );
}

// The rope tied to one block: the straight line from the
// block's edge to its sheet's edge, in the glue's own layer.
function ropesOf(blockId: string): Element[] {
  return Array.from(document.querySelectorAll('.stroke-tag-rope')).filter(
    (rope) => rope.getAttribute('data-tag-block') === blockId,
  );
}

// The rows in a sheet, one per tag, in the tags' order.
function rowsOf(sheet: Element): Element[] {
  return Array.from(sheet.querySelectorAll('.stroke-tag-row'));
}

function rowText(row: Element): string {
  return row.textContent ?? '';
}

// The state one row's chip reports: 'holds', 'misses', or
// 'blind', as the shell named it over the wire.
function rowState(row: Element): string | null {
  return (
    row.querySelector('.stroke-tag-chip')?.getAttribute('data-state') ?? null
  );
}

// The editor open in a row, if one is: the row's own form,
// with the claim's two blanks.
function editorOf(row: Element): Element | null {
  return row.querySelector('.stroke-tag-editor');
}

function setEditorField(row: Element, fieldClass: string, value: string): void {
  const input = row.querySelector<HTMLInputElement>(`.${fieldClass}`);
  if (input === null) {
    throw new Error(`The tag editor has no .${fieldClass} field.`);
  }
  input.value = value;
}

function clickElement(element: Element | null, what: string): void {
  if (element === null) {
    throw new Error(`Nothing to click: ${what}.`);
  }
  element.dispatchEvent(new window.MouseEvent('click', {bubbles: true}));
}

// Press the editor's Done in a row, the way a learner does:
// the fields hold what was typed, and the press is the row's
// own button.
function finishEditing(row: Element): void {
  clickElement(
    row.querySelector('.stroke-tag-done'),
    'the tag editor’s Done button',
  );
}

// Open a row's editor by clicking the row's claim, as a
// learner does.
function openEditor(row: Element): void {
  clickElement(row.querySelector('.stroke-tag-claim'), 'the tag row’s claim');
}

// A pointer press, move, or release at a client position,
// dispatched the way the browser delivers them: the press on
// the element under the pointer, the move and the release on
// the window, as a drag delivers them.
function pointerDown(element: Element, x: number, y: number): void {
  element.dispatchEvent(
    new window.MouseEvent('pointerdown', {
      bubbles: true,
      clientX: x,
      clientY: y,
    }),
  );
}

function pointerMove(x: number, y: number): void {
  window.dispatchEvent(
    new window.MouseEvent('pointermove', {clientX: x, clientY: y}),
  );
}

function pointerUp(x: number, y: number): void {
  window.dispatchEvent(
    new window.MouseEvent('pointerup', {clientX: x, clientY: y}),
  );
}

// The sheet's position in workspace coordinates, read from
// the transform the glue sets on it.
function sheetPosition(sheet: Element): {x: number; y: number} {
  const transform = sheet.getAttribute('transform') ?? '';
  const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(transform);
  if (match === null) {
    throw new Error(`The sheet has no readable position: ${transform}`);
  }
  return {x: Number(match[1]), y: Number(match[2])};
}

// The sheet's height, from its paper: the rect the glue sizes
// to the sheet.
function sheetHeight(sheet: Element): number {
  const paper = sheet.querySelector('.stroke-tag-paper');
  return Number(paper?.getAttribute('height') ?? '0');
}

// A rope's endpoints, as the glue drew them.
function ropeEnds(rope: Element): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} {
  return {
    x1: Number(rope.getAttribute('x1')),
    y1: Number(rope.getAttribute('y1')),
    x2: Number(rope.getAttribute('x2')),
    y2: Number(rope.getAttribute('y2')),
  };
}

function near(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) <= 2;
}

// The tag envelope in a block's saved data, read as data:
// the serialization's blocks, found by id, their data parsed
// as the JSON envelope it is (ADR 0027), rather than text
// matched inside the escaped string.
function savedEnvelope(
  saved: string,
  blockId: string,
): {strokeTags?: unknown; strokeTagSheet?: unknown} | null {
  const parsed: unknown = JSON.parse(saved);
  if (typeof parsed !== 'object' || parsed === null) return null;
  const blocks = (parsed as {blocks?: {blocks?: unknown}}).blocks?.blocks;
  if (!Array.isArray(blocks)) return null;
  const mine = blocks.find(
    (block) =>
      typeof block === 'object' &&
      block !== null &&
      (block as {id?: unknown}).id === blockId,
  );
  const data = (mine as {data?: unknown} | undefined)?.data;
  if (typeof data !== 'string') return null;
  try {
    const envelope: unknown = JSON.parse(data);
    return typeof envelope === 'object' && envelope !== null
      ? (envelope as {strokeTags?: unknown; strokeTagSheet?: unknown})
      : null;
  } catch {
    return null;
  }
}

export async function runTagChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  const Blockly = pageBlockly(window);
  const registry = Blockly.ContextMenuRegistry.registry;

  // The menu itself: Add Tag stands registered in the seat
  // the comment item held, and the comment item is gone -
  // Stroke has tags instead of comments (ADR 0027), and the
  // absence is structural, not a hiding.
  const addTagItem = registry.getItem('strokeAddTag');
  outcomes.push(
    checkNow(
      'the block menu offers Add Tag',
      addTagItem !== null,
      'the registry holds a strokeAddTag item',
    ),
  );
  outcomes.push(
    checkNow(
      'the block menu has no comment item',
      registry.getItem('blockComment') === null,
      'blockComment is unregistered - comments are absent, not hidden',
    ),
  );
  outcomes.push(
    checkNow(
      'the workspace itself refuses comments',
      workspace.options.comments === false,
      'the editor was injected with comments off',
    ),
  );

  // A value tag, added the way a learner adds it: the menu
  // item's own callback on a number block. One sheet stands
  // tied to the block by one rope, with one row in it, its
  // editor open.
  workspace.clear();
  const six = numberBlock(workspace, 6);
  outcomes.push(await expectConsole('a plain number program', '= 6'));
  if (
    addTagItem === null ||
    addTagItem.preconditionFn === undefined ||
    addTagItem.callback === undefined
  ) {
    throw new Error('The Add Tag menu item is not registered.');
  }
  outcomes.push(
    checkNow(
      'the Add Tag item is worded “Add Tag”',
      (typeof addTagItem.displayText === 'function'
        ? addTagItem.displayText({block: six})
        : addTagItem.displayText) === 'Add Tag',
      'the item’s display text is the product’s wording',
    ),
  );
  outcomes.push(
    checkNow(
      'Add Tag is offered on an expression block',
      addTagItem.preconditionFn(
        {block: six},
        new window.Event('contextmenu'),
      ) === 'enabled',
      'the item’s precondition answers enabled for a number block',
    ),
  );
  const addTag = (block: BlockSvg): void => {
    addTagItem.callback(
      {block},
      new window.Event('contextmenu'),
      new window.Event('click'),
      new Blockly.utils.Coordinate(0, 0),
    );
  };
  addTag(six);
  outcomes.push(
    await expectCondition(
      'adding a tag ties on a sheet with one row, its editor open',
      'one sheet and one rope stand on the block, the row editing',
      () => {
        const sheets = sheetsOf(six.id);
        return (
          sheets.length === 1 &&
          ropesOf(six.id).length === 1 &&
          rowsOf(sheets[0]!).length === 1 &&
          editorOf(rowsOf(sheets[0]!)[0]!) !== null
        );
      },
    ),
  );

  // The sheet's form, in Scratch's comment arrangement: a
  // header band across the top with the collapse triangle and
  // the close, and the resize grip at the bottom-right.
  const firstSheet = sheetsOf(six.id)[0]!;
  outcomes.push(
    checkNow(
      'the sheet wears the comment form: band, collapse, close, grip',
      firstSheet.querySelector('.stroke-tag-band') !== null &&
        firstSheet.querySelector('.stroke-tag-collapse') !== null &&
        firstSheet.querySelector('.stroke-tag-close') !== null &&
        firstSheet.querySelector('.stroke-tag-grip') !== null,
      'the band, its two ends, and the grip are all drawn',
    ),
  );

  // The rope runs from the block's own edge to the sheet's
  // own edge: its ends are where the two stand, read from
  // the block's geometry and the sheet's, not from constants.
  outcomes.push(
    checkNow(
      'the rope runs from the block’s edge to the sheet’s edge',
      (() => {
        const sheet = sheetsOf(six.id)[0]!;
        const ends = ropeEnds(ropesOf(six.id)[0]!);
        const at = six.getRelativeToSurfaceXY();
        const size = six.getHeightWidth();
        const sheetAt = sheetPosition(sheet);
        return (
          near(ends.x1, at.x + size.width) &&
          near(ends.y1, at.y + size.height / 2) &&
          near(ends.x2, sheetAt.x) &&
          near(ends.y2, sheetAt.y + sheetHeight(sheet) / 2)
        );
      })(),
      'the rope’s ends match the block’s right edge and the sheet’s left edge',
    ),
  );

  // Dragging the block moves the rope's block end with it:
  // the rope is recomputed from where the block now stands,
  // so its start is the block's new edge, read from the block
  // itself, and no longer its old one.
  const ropeBeforeDrag = ropeEnds(ropesOf(six.id)[0]!);
  six.moveBy(40, 24);
  outcomes.push(
    await expectCondition(
      'moving the block moves the rope’s block end',
      'the rope’s start is the block’s new right edge, and moved to reach it',
      () => {
        const ends = ropeEnds(ropesOf(six.id)[0]!);
        const at = six.getRelativeToSurfaceXY();
        const size = six.getHeightWidth();
        return (
          near(ends.x1, at.x + size.width) &&
          near(ends.y1, at.y + size.height / 2) &&
          !near(ends.x1, ropeBeforeDrag.x1)
        );
      },
    ),
  );

  const firstRow = rowsOf(sheetsOf(six.id)[0]!)[0]!;
  setEditorField(firstRow, 'stroke-tag-expected', '6');
  finishEditing(firstRow);
  outcomes.push(
    await expectCondition(
      'a true value tag holds',
      'the row claims “the answer is 6” and its chip says holds',
      () => {
        const rows = rowsOf(sheetsOf(six.id)[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('the answer is 6') &&
          rowText(rows[0]!).includes('right') &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    await expectConsole('the program is untouched by its tag', '= 6'),
  );

  // Editing the claim in the row turns it into a miss, and
  // the miss names the real answer beside the claim.
  openEditor(rowsOf(sheetsOf(six.id)[0]!)[0]!);
  const editingRow = rowsOf(sheetsOf(six.id)[0]!)[0]!;
  setEditorField(editingRow, 'stroke-tag-expected', '7');
  finishEditing(editingRow);
  outcomes.push(
    await expectCondition(
      'a false value tag misses, naming the real answer',
      'the row says “you said 7; the answer is 6” and its chip says misses',
      () => {
        const rows = rowsOf(sheetsOf(six.id)[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('you said 7; the answer is 6') &&
          rowState(rows[0]!) === 'misses'
        );
      },
    ),
  );

  // Collapsing folds the whole sheet to its band; the rope
  // stays tied on. Standing it back up brings the rows back.
  const fullHeight = sheetHeight(sheetsOf(six.id)[0]!);
  clickElement(
    sheetsOf(six.id)[0]!.querySelector('.stroke-tag-collapse'),
    'the sheet’s collapse triangle',
  );
  outcomes.push(
    checkNow(
      'collapsing folds the sheet to its band, the rope still tied',
      sheetHeight(sheetsOf(six.id)[0]!) < fullHeight &&
        ropesOf(six.id).length === 1,
      'the sheet is shorter than its full height and its rope remains',
    ),
  );
  clickElement(
    sheetsOf(six.id)[0]!.querySelector('.stroke-tag-collapse'),
    'the sheet’s collapse triangle',
  );
  outcomes.push(
    checkNow(
      'uncollapsing brings the rows back',
      sheetHeight(sheetsOf(six.id)[0]!) === fullHeight,
      'the sheet stands at its full height again',
    ),
  );

  // The round trip: the tag rides the block's own data
  // through a save and a load, and still holds afterwards.
  openEditor(rowsOf(sheetsOf(six.id)[0]!)[0]!);
  setEditorField(rowsOf(sheetsOf(six.id)[0]!)[0]!, 'stroke-tag-expected', '6');
  finishEditing(rowsOf(sheetsOf(six.id)[0]!)[0]!);
  await expectCondition(
    'the tag is restored to holding before the round trip',
    'the row holds again',
    () => {
      const rows = rowsOf(sheetsOf(six.id)[0]!);
      return rows.length === 1 && rowState(rows[0]!) === 'holds';
    },
  );
  const saved = JSON.stringify(
    Blockly.serialization.workspaces.save(workspace),
  );
  const envelope = savedEnvelope(saved, six.id);
  const savedTagExpected = ((): unknown => {
    const entries = envelope?.strokeTags;
    if (!Array.isArray(entries) || entries.length !== 1) return null;
    return (entries[0] as {expected?: unknown}).expected;
  })();
  outcomes.push(
    checkNow(
      'the saved workspace carries the tag in the block’s data',
      savedTagExpected === '6',
      'the serialization holds the strokeTags envelope in the block’s data',
    ),
  );
  const loadWorkspace = window.strokeLoadWorkspace;
  if (loadWorkspace === undefined) {
    throw new Error('The glue did not install strokeLoadWorkspace.');
  }
  loadWorkspace(saved);
  outcomes.push(
    await expectCondition(
      'the tag survives a load, still holding',
      'after the load, a sheet on the reloaded block holds its row’s claim of 6',
      () => {
        const reloaded = workspace.getBlockById(six.id);
        if (reloaded === null) return false;
        const sheets = sheetsOf(reloaded.id);
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('the answer is 6') &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );

  // Dragging the sheet by its band moves it off its default
  // standing place, and the offset rides the envelope through
  // a save and a load: the sheet stands where it was left.
  const sheetBeforeDrag = sheetPosition(sheetsOf(six.id)[0]!);
  const band = sheetsOf(six.id)[0]!.querySelector('.stroke-tag-band');
  if (band === null) throw new Error('The sheet has no header band.');
  pointerDown(band, 300, 200);
  pointerMove(360, 230);
  pointerUp(360, 230);
  outcomes.push(
    await expectCondition(
      'dragging the sheet by its band moves the sheet',
      'the sheet stands a drag’s step from where it stood',
      () => {
        const at = sheetPosition(sheetsOf(six.id)[0]!);
        return (
          near(at.x, sheetBeforeDrag.x + 60 / workspace.scale) &&
          near(at.y, sheetBeforeDrag.y + 30 / workspace.scale)
        );
      },
    ),
  );
  const savedAfterDrag = JSON.stringify(
    Blockly.serialization.workspaces.save(workspace),
  );
  const dragEnvelope = savedEnvelope(savedAfterDrag, six.id);
  const sheetPlacement = dragEnvelope?.strokeTagSheet as
    | {dx?: unknown; dy?: unknown}
    | undefined;
  outcomes.push(
    checkNow(
      'the dragged sheet’s offset is in the saved envelope',
      sheetPlacement !== undefined &&
        typeof sheetPlacement.dx === 'number' &&
        typeof sheetPlacement.dy === 'number' &&
        near(sheetPlacement.dx, 60 / workspace.scale) &&
        near(sheetPlacement.dy, 30 / workspace.scale),
      'the envelope’s strokeTagSheet holds the drag’s offset',
    ),
  );
  loadWorkspace(savedAfterDrag);
  outcomes.push(
    await expectCondition(
      'a loaded sheet stands where the drag left it',
      'the reloaded sheet keeps the dragged offset from its block',
      () => {
        const reloaded = workspace.getBlockById(six.id);
        if (reloaded === null) return false;
        const sheets = sheetsOf(reloaded.id);
        if (sheets.length !== 1) return false;
        const at = sheetPosition(sheets[0]!);
        return (
          near(at.x, sheetBeforeDrag.x + 60 / workspace.scale) &&
          near(at.y, sheetBeforeDrag.y + 30 / workspace.scale)
        );
      },
    ),
  );

  // Removing the tag from its row takes the row, the sheet,
  // the rope, and the data away.
  clickElement(
    rowsOf(sheetsOf(six.id)[0]!)[0]!.querySelector('.stroke-tag-remove'),
    'the tag row’s remove button',
  );
  outcomes.push(
    await expectCondition(
      'removing a tag removes its sheet, its rope, and its data',
      'no sheet or rope stands on the block and its data is empty',
      () => {
        const reloaded = workspace.getBlockById(six.id);
        return (
          sheetsOf(six.id).length === 0 &&
          ropesOf(six.id).length === 0 &&
          reloaded?.data == null
        );
      },
    ),
  );

  // The layering: blocks at the bottom, the ropes above
  // the blocks, the sheets above the ropes - so a rope on
  // its way to a sheet standing well away stays readable
  // where it crosses an unrelated block, drawn over the
  // block it crosses, and the sheet still caps the rope's
  // far end. The crossing block is created after the tag
  // layer, as a block dragged in from the palette is:
  // rendered later, it would stand over the rope if the
  // layer did not keep its place above the blocks.
  workspace.clear();
  const tagged = numberBlock(workspace, 6);
  addTag(tagged);
  await expectCondition(
    'a sheet stands on the block before the crossing is set',
    'one sheet and one rope stand on the block',
    () =>
      sheetsOf(tagged.id).length === 1 && ropesOf(tagged.id).length === 1,
  );
  const layerRow = rowsOf(sheetsOf(tagged.id)[0]!)[0]!;
  setEditorField(layerRow, 'stroke-tag-expected', '6');
  finishEditing(layerRow);
  const standingBand = sheetsOf(tagged.id)[0]!.querySelector(
    '.stroke-tag-band',
  );
  if (standingBand === null) throw new Error('The sheet has no header band.');
  pointerDown(standingBand, 300, 200);
  pointerMove(540, 200);
  pointerUp(540, 200);
  const crosser = numberBlock(workspace, 9);
  await expectCondition(
    'the sheet stands far from its block after the drag',
    'the rope’s far end is well right of its block end',
    () => {
      const ends = ropeEnds(ropesOf(tagged.id)[0]!);
      return ends.x2 - ends.x1 > 150;
    },
  );
  const ropeMid = ((): {x: number; y: number} => {
    const ends = ropeEnds(ropesOf(tagged.id)[0]!);
    return {x: (ends.x1 + ends.x2) / 2, y: (ends.y1 + ends.y2) / 2};
  })();
  const crosserAt = crosser.getRelativeToSurfaceXY();
  const crosserSize = crosser.getHeightWidth();
  crosser.moveBy(
    ropeMid.x - (crosserAt.x + crosserSize.width / 2),
    ropeMid.y - (crosserAt.y + crosserSize.height / 2),
  );
  outcomes.push(
    checkNow(
      'the later block stands across the rope',
      ((): boolean => {
        const at = crosser.getRelativeToSurfaceXY();
        const size = crosser.getHeightWidth();
        return (
          ropeMid.x > at.x &&
          ropeMid.x < at.x + size.width &&
          ropeMid.y > at.y &&
          ropeMid.y < at.y + size.height
        );
      })(),
      'the crossing block’s body covers the rope’s midpoint',
    ),
  );
  outcomes.push(
    await expectCondition(
      'the rope draws over the block it crosses, the sheet over the rope',
      'in the canvas’s order, both blocks stand below the ropes group, and the ropes group below the sheets group',
      () => {
        const canvas = workspace.getCanvas();
        if (canvas === null) return false;
        const order = Array.from(canvas.children);
        const ropesAt = order.findIndex((child) =>
          child.classList.contains('stroke-tag-ropes'),
        );
        const sheetsAt = order.findIndex((child) =>
          child.classList.contains('stroke-tag-sheets'),
        );
        return (
          ropesAt !== -1 &&
          sheetsAt !== -1 &&
          order.indexOf(tagged.getSvgRoot()) < ropesAt &&
          order.indexOf(crosser.getSvgRoot()) < ropesAt &&
          ropesAt < sheetsAt
        );
      },
    ),
  );

  // Example tags on a function: two of them, rows in one
  // sheet - the second Add Tag grows the same sheet rather
  // than tying on a second one - checked one by one: the
  // first holds, the second misses and names the real answer.
  // A function earns several tags the way it earns several
  // examples.
  workspace.clear();
  const times = freshBlock(workspace, 'stroke_multiply');
  connect(times, 'A', varBlock(workspace, 'x'));
  connect(times, 'B', numberBlock(workspace, 2));
  const doubling = lambdaBlock(workspace, 'x', times);
  outcomes.push(
    await expectConsole('a doubling function on its own', '= <function>'),
  );
  addTag(doubling);
  await expectCondition(
    'the first example tag opens its editor',
    'one sheet with one row stands on the function',
    () => {
      const sheets = sheetsOf(doubling.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 1 &&
        editorOf(rowsOf(sheets[0]!)[0]!) !== null
      );
    },
  );
  const exampleRow = rowsOf(sheetsOf(doubling.id)[0]!)[0]!;
  setEditorField(exampleRow, 'stroke-tag-given', '3');
  setEditorField(exampleRow, 'stroke-tag-expected', '6');
  finishEditing(exampleRow);
  outcomes.push(
    await expectCondition(
      'a true example tag holds',
      'the row claims “for 3, the answer is 6” and holds',
      () => {
        const rows = rowsOf(sheetsOf(doubling.id)[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('for 3, the answer is 6') &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  addTag(doubling);
  await expectCondition(
    'a second tag grows the same sheet by a row',
    'still one sheet and one rope, now with two rows, the new one editing',
    () => {
      const sheets = sheetsOf(doubling.id);
      return (
        sheets.length === 1 &&
        ropesOf(doubling.id).length === 1 &&
        rowsOf(sheets[0]!).length === 2 &&
        editorOf(rowsOf(sheets[0]!)[1]!) !== null
      );
    },
  );
  const secondRow = rowsOf(sheetsOf(doubling.id)[0]!)[1]!;
  setEditorField(secondRow, 'stroke-tag-given', '5');
  setEditorField(secondRow, 'stroke-tag-expected', '11');
  finishEditing(secondRow);
  outcomes.push(
    await expectCondition(
      'the second example tag misses, naming the real answer',
      'the second row says “you said 11; the answer is 10”, the first still holds',
      () => {
        const rows = rowsOf(sheetsOf(doubling.id)[0]!);
        return (
          rows.length === 2 &&
          rowText(rows[1]!).includes('you said 11; the answer is 10') &&
          rowState(rows[1]!) === 'misses' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    await expectConsole('the function is untouched by its tags', '= <function>'),
  );

  // The sheet's close takes the whole sheet - every tag,
  // the sheet, the rope, and the data - in one press.
  clickElement(
    sheetsOf(doubling.id)[0]!.querySelector('.stroke-tag-close'),
    'the sheet’s close button',
  );
  outcomes.push(
    await expectCondition(
      'closing the sheet removes every tag on the block',
      'no sheet or rope stands on the function and its data is empty',
      () =>
        sheetsOf(doubling.id).length === 0 &&
        ropesOf(doubling.id).length === 0 &&
        doubling.data == null,
    ),
  );

  // A tag whose stored form does not read is reported on its
  // face, never a crash: a hand-corrupted data string, loaded
  // like any workspace, earns a sheet saying so. Deleting the
  // block afterwards takes its sheet and rope with it.
  workspace.clear();
  loadWorkspace(
    JSON.stringify({
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'stroke_number',
            id: 'block-corrupt',
            x: 40,
            y: 40,
            fields: {NUM: 6},
            data: 'this is not json',
          },
        ],
      },
    }),
  );
  outcomes.push(
    await expectCondition(
      'a corrupt tag is reported on its sheet',
      'a sheet on the block holds a row saying the tag could not be read',
      () => {
        const sheets = sheetsOf('block-corrupt');
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('this tag could not be read') &&
          rowState(rows[0]!) === 'blind'
        );
      },
    ),
  );
  const corrupt = workspace.getBlockById('block-corrupt');
  if (corrupt === null) throw new Error('The corrupt block did not load.');
  corrupt.dispose();
  outcomes.push(
    await expectCondition(
      'deleting a tagged block takes its sheet and rope with it',
      'no sheet or rope stands for the deleted block',
      () =>
        sheetsOf('block-corrupt').length === 0 &&
        ropesOf('block-corrupt').length === 0,
    ),
  );

  // Sample 03 carries a tag on its map block claiming the
  // sample's headline answer: loaded through the File menu,
  // the sheet stands and its row holds.
  const sampleText = readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '..',
      '..',
      '..',
      'examples',
      '03-doubling-a-list.stroke.json',
    ),
    'utf8',
  );
  await pickFileWith(sampleText);
  outcomes.push(
    await expectCondition(
      'sample 03’s tag stands and holds',
      'the map block’s sheet holds a row claiming [2, 4, 6, 8], and it holds',
      () => {
        const top = workspace.getTopBlocks(false)[0];
        if (top === undefined) return false;
        const sheets = sheetsOf(top.id);
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 1 &&
          rowText(rows[0]!).includes('the answer is [2, 4, 6, 8]') &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
}
