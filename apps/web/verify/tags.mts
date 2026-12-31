// The tag checks (ADR 0027): claims tied to blocks from the
// block's right-click menu - "Add Tag", in the seat Scratch's
// "Add Comment" occupies, there being no comments in Stroke -
// one sheet of tags per block, tied to it by a rope, the tags
// as rows in the sheet, each row showing its claim as
// notation - the lead word in bold, its bindings, a drawn
// arrow, the claimed answer - and its state, edited in the
// row itself. A claim that holds is that one line alone; a
// claim that misses corrects itself in the line, the claimed
// answer struck through and the real answer standing after
// it in bold red; a claim that cannot be checked says its
// reason under the line. The second form's claims are
// checked too:
// several named givens on a function, a color claimed by its
// name, and an activity tag on the frame, claiming the model
// after a script of events. The states are the Haskell
// shell's, computed by the core and handed over the wire; the
// sheet and its rope are the glue's drawing of them. These
// checks drive the real paths a learner takes: the registered
// menu item's own callback (what a click on the menu calls),
// the row's own editor fields and buttons, the sheet's header
// furniture, and the load path of the File menu. As
// everywhere in this harness, the
// assertions are on the DOM the page builds: the sheets' and
// rows' text and states, the rope's endpoints against the
// block's own geometry, and the data on the blocks.

import type {BlockSvg, WorkspaceSvg} from 'blockly';
import {
  boolBlock,
  checkNow,
  connect,
  document,
  expectCondition,
  expectConsole,
  freshBlock,
  lambdaBlock,
  namedColorBlock,
  numberBlock,
  pageBlockly,
  pickFileWith,
  sampleFileText,
  varBlock,
  waitFor,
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

// The claim's lead word on a row's face, if it has one: the
// bold word - "for", "after" - that opens the notation. A
// value tag's row has none.
function leadOf(row: Element): string | null {
  const lead = row.querySelector('.stroke-tag-lead');
  return lead === null ? null : (lead.textContent ?? '');
}

// Whether the row's lead stands in bold, as the notation
// asks: the lead span carries the weight as its attribute.
function leadIsBold(row: Element): boolean {
  return (
    row.querySelector('.stroke-tag-lead')?.getAttribute('font-weight') ===
    'bold'
  );
}

// The claim's bindings on a row's face, without their
// parentheses: "x = 3, y = 4" for an example tag, a script's
// events for an activity tag.
function bindingsOf(row: Element): string {
  const bindings = row.querySelector('.stroke-tag-bindings');
  const text = (bindings?.textContent ?? '').trim();
  return text.startsWith('(') && text.endsWith(')')
    ? text.slice(1, -1)
    : text;
}

// The claim's answer on a row's face: the value the tag
// claims, standing after the arrow.
function answerOf(row: Element): string {
  return row.querySelector('.stroke-tag-answer')?.textContent ?? '';
}

// Whether the row's arrow stands drawn: the small path the
// glue draws between the bindings and the answer, standing
// when the claim has a lead and hidden for a value tag's
// answer alone.
function arrowDrawn(row: Element): boolean {
  const arrow = row.querySelector('.stroke-tag-arrow') as
    | (Element & {style: CSSStyleDeclaration})
    | null;
  return arrow !== null && arrow.style.display !== 'none';
}

// The real answer a missing row names in its own claim,
// standing after the struck claim: the value the check met.
// A row that does not miss names none: its correction
// element stands empty and hidden.
function actualOf(row: Element): string | null {
  const actual = row.querySelector('.stroke-tag-actual');
  if (actual === null) return null;
  const text = actual.textContent ?? '';
  return text === '' ? null : text;
}

// Whether the row's claimed answer stands struck through:
// a miss strikes its claim, the real answer standing after
// it - the decoration rides as the answer's attribute.
function answerStruck(row: Element): boolean {
  return (
    row
      .querySelector('.stroke-tag-answer')
      ?.getAttribute('text-decoration') === 'line-through'
  );
}

// Whether the row's real answer stands bold, as a miss's
// correction stands: the weight rides as its attribute.
function actualIsBold(row: Element): boolean {
  return (
    row.querySelector('.stroke-tag-actual')?.getAttribute('font-weight') ===
    'bold'
  );
}

// The words under a row's claim: a cannot-check reason, and
// nothing else. A holding tag says nothing under its claim -
// the check mark is the whole verdict - and a missing tag
// corrects itself in the claim, so this is empty for both.
function belowOf(row: Element): string {
  return row.querySelector('.stroke-tag-below')?.textContent ?? '';
}

// The editor's given rows in a tag row, in their order: each
// holds a name blank and a value blank.
function givenRowsOf(row: Element): Element[] {
  return Array.from(row.querySelectorAll('.stroke-tag-given-row'));
}

// The editor's event rows in a tag row, in their order: each
// holds a kind blank and its number blanks.
function eventRowsOf(row: Element): Element[] {
  return Array.from(row.querySelectorAll('.stroke-tag-event-row'));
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
      'the row claims its answer alone, 6, its chip says holds, and nothing stands under the claim',
      () => {
        const rows = rowsOf(sheetsOf(six.id)[0]!);
        return (
          rows.length === 1 &&
          leadOf(rows[0]!) === null &&
          answerOf(rows[0]!) === '6' &&
          !answerStruck(rows[0]!) &&
          actualOf(rows[0]!) === null &&
          belowOf(rows[0]!) === '' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    checkNow(
      'a value tag’s row is its answer alone: no lead, no arrow',
      (() => {
        const row = rowsOf(sheetsOf(six.id)[0]!)[0]!;
        return leadOf(row) === null && !arrowDrawn(row);
      })(),
      'the row shows no lead word and its arrow stands hidden',
    ),
  );
  outcomes.push(
    await expectConsole('the program is untouched by its tag', '= 6'),
  );

  // The editor stands as tall as its content measures, not
  // as tall as a formula guesses: on a platform whose words
  // stand taller than the guess, the content would overflow
  // the editor's frame and its tail - the Done button -
  // would be clipped at the frame's edge. jsdom's own
  // measurements are stubs, so for this one opening the
  // page is told its content measures 400, and the editor's
  // frame must follow the telling; the patch comes off
  // before anything else reads a measurement.
  const htmlPrototype = window.HTMLElement.prototype;
  Object.defineProperty(htmlPrototype, 'scrollHeight', {
    configurable: true,
    get: () => 400,
  });
  openEditor(rowsOf(sheetsOf(six.id)[0]!)[0]!);
  outcomes.push(
    checkNow(
      'the editor stands as tall as its content measures',
      (() => {
        const row = rowsOf(sheetsOf(six.id)[0]!)[0]!;
        const frame = row.getElementsByTagName('foreignObject')[0];
        return frame?.getAttribute('height') === '400';
      })(),
      'the editor’s frame takes the measured height of its content, so nothing it holds stands clipped',
    ),
  );
  Reflect.deleteProperty(htmlPrototype, 'scrollHeight');

  // Editing the claim in the row turns it into a miss, and
  // the miss corrects itself in the claim: the claimed
  // answer struck through, the real answer in bold red
  // after it, and no sentence under the row.
  openEditor(rowsOf(sheetsOf(six.id)[0]!)[0]!);
  const editingRow = rowsOf(sheetsOf(six.id)[0]!)[0]!;
  setEditorField(editingRow, 'stroke-tag-expected', '7');
  finishEditing(editingRow);
  outcomes.push(
    await expectCondition(
      'a false value tag misses, correcting itself in the claim',
      'the row strikes its claimed 7, names the real answer 6 in bold red after it, and its chip says misses',
      () => {
        const rows = rowsOf(sheetsOf(six.id)[0]!);
        return (
          rows.length === 1 &&
          answerOf(rows[0]!) === '7' &&
          answerStruck(rows[0]!) &&
          actualOf(rows[0]!) === '6' &&
          actualIsBold(rows[0]!) &&
          belowOf(rows[0]!) === '' &&
          !rowText(rows[0]!).includes('you said') &&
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
          answerOf(rows[0]!) === '6' &&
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
      'the row reads “for (x = 3)” and the answer 6, and holds',
      () => {
        const rows = rowsOf(sheetsOf(doubling.id)[0]!);
        return (
          rows.length === 1 &&
          leadOf(rows[0]!) === 'for' &&
          bindingsOf(rows[0]!) === 'x = 3' &&
          answerOf(rows[0]!) === '6' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    checkNow(
      'the example tag’s row is notation: a bold lead and a drawn arrow',
      (() => {
        const row = rowsOf(sheetsOf(doubling.id)[0]!)[0]!;
        return leadIsBold(row) && arrowDrawn(row);
      })(),
      'the lead stands in bold and the arrow stands drawn, not typed',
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
      'the second example tag misses, correcting itself in the claim',
      'the second row strikes its claimed 11 and names the real answer 10 in bold red, the first still holds',
      () => {
        const rows = rowsOf(sheetsOf(doubling.id)[0]!);
        return (
          rows.length === 2 &&
          answerOf(rows[1]!) === '11' &&
          answerStruck(rows[1]!) &&
          actualOf(rows[1]!) === '10' &&
          actualIsBold(rows[1]!) &&
          belowOf(rows[1]!) === '' &&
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
      'a sheet on the block holds the unreadable row: the ' +
        'warning triangle for a chip, the short label ' +
        '“Invalid Expression” standing on the claim’s own ' +
        'line, and no claim above it (issues #93, #95)',
      () => {
        const sheets = sheetsOf('block-corrupt');
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        if (rows.length !== 1) return false;
        const row = rows[0]!;
        const warning = row.querySelector(
          '.stroke-tag-warning',
        ) as SVGPathElement | null;
        return (
          rowState(row) === 'unreadable' &&
          belowOf(row) === 'Invalid Expression' &&
          answerOf(row) === '' &&
          warning !== null &&
          warning.style.display !== 'none' &&
          row.querySelector('.stroke-tag-below')?.getAttribute('y') ===
            '19'
        );
      },
    ),
  );
  // The unreadable face speaks the standing language: the
  // label is the sheet's own word, carried in the shell's
  // Words, so the menu's switch rewords it like the chrome
  // (issue #93).
  const menuItemsWhenOpen = async (
    selector: string,
  ): Promise<NodeListOf<HTMLElement>> => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const items = document.querySelectorAll<HTMLElement>(selector);
      if (items.length > 0) return items;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return document.querySelectorAll<HTMLElement>(selector);
  };
  const pickLanguageFromMenu = async (index: number): Promise<void> => {
    document
      .querySelector<HTMLElement>('.settings-menu-button')
      ?.click();
    const settingsItems = await menuItemsWhenOpen(
      '.settings-menu-list > .settings-menu-item',
    );
    settingsItems[0]?.click();
    const languageItems = await menuItemsWhenOpen(
      '.settings-submenu-list .settings-menu-item',
    );
    languageItems[index]?.click();
  };
  await pickLanguageFromMenu(1);
  outcomes.push(
    await expectCondition(
      'the unreadable label reads in Japanese',
      'the sheet’s row says 式エラー under the warning ' +
        'triangle, the state unchanged',
      () => {
        const sheets = sheetsOf('block-corrupt');
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 1 &&
          rowState(rows[0]!) === 'unreadable' &&
          belowOf(rows[0]!) === '式エラー'
        );
      },
    ),
  );
  await pickLanguageFromMenu(0);
  outcomes.push(
    await expectCondition(
      'the unreadable label reads in English again',
      'the switch back rewords the sheet too',
      () => {
        const sheets = sheetsOf('block-corrupt');
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return rows.length === 1 && belowOf(rows[0]!) === 'Invalid Expression';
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
  const sampleText = sampleFileText('03-doubling-a-list.stroke.json');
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
          leadOf(rows[0]!) === null &&
          answerOf(rows[0]!) === '[2, 4, 6, 8]' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );

  // Several givens, named: a two-argument function tagged
  // through both of its arguments at once. The editor opens
  // with one given row named for the first parameter, the
  // name blank's list offers both parameters in order, and
  // "Add another input" opens a second row named for the
  // second parameter. The row then reads as the notation
  // states it: for (x = 3, y = 4), the arrow, and 7.
  workspace.clear();
  const addXy = freshBlock(workspace, 'stroke_add');
  connect(addXy, 'A', varBlock(workspace, 'x'));
  connect(addXy, 'B', varBlock(workspace, 'y'));
  const adder = lambdaBlock(
    workspace,
    'x',
    lambdaBlock(workspace, 'y', addXy),
  );
  outcomes.push(
    await expectConsole('a two-argument function on its own', '= <function>'),
  );
  addTag(adder);
  await expectCondition(
    'the two-argument tag opens its editor',
    'one sheet with one row stands on the function, editing',
    () => {
      const sheets = sheetsOf(adder.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 1 &&
        editorOf(rowsOf(sheets[0]!)[0]!) !== null
      );
    },
  );
  const adderRow = rowsOf(sheetsOf(adder.id)[0]!)[0]!;
  outcomes.push(
    await expectCondition(
      'the editor’s first given is named for the first parameter, and its list offers both',
      'one given row named x, and the datalist offers x then y',
      () => {
        const givens = givenRowsOf(adderRow);
        if (givens.length !== 1) return false;
        const name = givens[0]!.querySelector<HTMLInputElement>(
          '.stroke-tag-name',
        );
        const options = Array.from(
          adderRow.querySelectorAll('datalist option'),
        ).map((option) => option.getAttribute('value'));
        return (
          name?.value === 'x' &&
          options.length === 2 &&
          options[0] === 'x' &&
          options[1] === 'y'
        );
      },
    ),
  );
  setEditorField(givenRowsOf(adderRow)[0]!, 'stroke-tag-given', '3');
  clickElement(
    adderRow.querySelector('.stroke-tag-add-row'),
    'the editor’s Add another input button',
  );
  outcomes.push(
    checkNow(
      'adding another input opens a row named for the next parameter',
      (() => {
        const givens = givenRowsOf(adderRow);
        if (givens.length !== 2) return false;
        const name = givens[1]!.querySelector<HTMLInputElement>(
          '.stroke-tag-name',
        );
        return name?.value === 'y';
      })(),
      'two given rows, the second named y',
    ),
  );
  setEditorField(givenRowsOf(adderRow)[1]!, 'stroke-tag-given', '4');
  setEditorField(adderRow, 'stroke-tag-expected', '7');
  finishEditing(adderRow);
  outcomes.push(
    await expectCondition(
      'a two-given tag holds, read as notation',
      'the row reads “for (x = 3, y = 4)” and the answer 7, and holds',
      () => {
        const rows = rowsOf(sheetsOf(adder.id)[0]!);
        return (
          rows.length === 1 &&
          leadOf(rows[0]!) === 'for' &&
          bindingsOf(rows[0]!) === 'x = 3, y = 4' &&
          answerOf(rows[0]!) === '7' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );

  // Too few givens: the answer is still a function, and a
  // tag cannot check a function yet - the row says so.
  addTag(adder);
  await expectCondition(
    'a second tag on the adder opens its editor',
    'the sheet has two rows, the new one editing',
    () => {
      const sheets = sheetsOf(adder.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 2 &&
        editorOf(rowsOf(sheets[0]!)[1]!) !== null
      );
    },
  );
  const shortRow = rowsOf(sheetsOf(adder.id)[0]!)[1]!;
  setEditorField(givenRowsOf(shortRow)[0]!, 'stroke-tag-given', '3');
  setEditorField(shortRow, 'stroke-tag-expected', '7');
  finishEditing(shortRow);
  outcomes.push(
    await expectCondition(
      'too few givens cannot be checked: the answer is a function',
      'the row says tags cannot check a function yet, and its chip says blind',
      () => {
        const rows = rowsOf(sheetsOf(adder.id)[0]!);
        return (
          rows.length === 2 &&
          belowOf(rows[1]!).includes('tags cannot check a function yet') &&
          rowState(rows[1]!) === 'blind'
        );
      },
    ),
  );

  // Too many givens: partway through the calls the answer
  // stops being a function, and the row names what it is.
  addTag(adder);
  await expectCondition(
    'a third tag on the adder opens its editor',
    'the sheet has three rows, the new one editing',
    () => {
      const sheets = sheetsOf(adder.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 3 &&
        editorOf(rowsOf(sheets[0]!)[2]!) !== null
      );
    },
  );
  const longRow = rowsOf(sheetsOf(adder.id)[0]!)[2]!;
  setEditorField(givenRowsOf(longRow)[0]!, 'stroke-tag-given', '3');
  clickElement(
    longRow.querySelector('.stroke-tag-add-row'),
    'the editor’s Add another input button',
  );
  setEditorField(givenRowsOf(longRow)[1]!, 'stroke-tag-given', '4');
  clickElement(
    longRow.querySelector('.stroke-tag-add-row'),
    'the editor’s Add another input button',
  );
  setEditorField(givenRowsOf(longRow)[2]!, 'stroke-tag-given', '5');
  setEditorField(longRow, 'stroke-tag-expected', '7');
  finishEditing(longRow);
  outcomes.push(
    await expectCondition(
      'too many givens cannot be checked: the calls run out of function',
      'the row says the answer is a number, not a function, and its chip says blind',
      () => {
        const rows = rowsOf(sheetsOf(adder.id)[0]!);
        return (
          rows.length === 3 &&
          belowOf(rows[2]!).includes(
            "this block's answer is a number, not a function",
          ) &&
          rowState(rows[2]!) === 'blind'
        );
      },
    ),
  );

  // The stored forms of both generations, loaded together:
  // the first form's one unnamed "given" - the compatibility
  // the second form owes the first - and a given stored
  // under a name the function no longer has. Checking is
  // positional, so both hold, and both rows show the
  // function's current name, x.
  workspace.clear();
  const timesLegacy = freshBlock(workspace, 'stroke_multiply');
  connect(timesLegacy, 'A', varBlock(workspace, 'x'));
  connect(timesLegacy, 'B', numberBlock(workspace, 2));
  const doublingLegacy = lambdaBlock(workspace, 'x', timesLegacy);
  doublingLegacy.data = JSON.stringify({
    strokeTags: [
      {given: '3', expected: '6'},
      {givens: [{name: 'z', value: '4'}], expected: '8'},
    ],
  });
  loadWorkspace(
    JSON.stringify(Blockly.serialization.workspaces.save(workspace)),
  );
  outcomes.push(
    await expectCondition(
      'a first-form tag and an outgrown name both hold, under the current name',
      'two rows read “for (x = 3)” → 6 and “for (x = 4)” → 8, and both hold',
      () => {
        const sheets = sheetsOf(doublingLegacy.id);
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 2 &&
          leadOf(rows[0]!) === 'for' &&
          bindingsOf(rows[0]!) === 'x = 3' &&
          answerOf(rows[0]!) === '6' &&
          rowState(rows[0]!) === 'holds' &&
          bindingsOf(rows[1]!) === 'x = 4' &&
          answerOf(rows[1]!) === '8' &&
          rowState(rows[1]!) === 'holds'
        );
      },
    ),
  );

  // The typed answer blank: on a color block the blank is a
  // picker over the named colors, and the claim is the
  // color's name; on a boolean block it is the two-word
  // switch. The kind is the check's own knowledge, handed to
  // the editor by the shell's report.
  workspace.clear();
  const red = namedColorBlock(workspace, 'RED');
  outcomes.push(await expectConsole('a named color on its own', '= Red'));
  addTag(red);
  await expectCondition(
    'the color tag opens its editor',
    'one sheet with one row stands on the color block, editing',
    () => {
      const sheets = sheetsOf(red.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 1 &&
        editorOf(rowsOf(sheets[0]!)[0]!) !== null
      );
    },
  );
  const colorRow = rowsOf(sheetsOf(red.id)[0]!)[0]!;
  outcomes.push(
    await expectCondition(
      'the color tag’s answer blank is a picker over the named colors',
      'the answer blank is a select offering the palette’s names',
      () => {
        const blank = colorRow.querySelector('select.stroke-tag-expected');
        if (blank === null) return false;
        const options = Array.from(blank.querySelectorAll('option')).map(
          (option) => option.getAttribute('value'),
        );
        return options.includes('Red') && options.includes('Teal');
      },
    ),
  );
  setEditorField(colorRow, 'stroke-tag-expected', 'Red');
  finishEditing(colorRow);
  outcomes.push(
    await expectCondition(
      'a color tag holds, claimed by the color’s name',
      'the row claims Red and holds',
      () => {
        const rows = rowsOf(sheetsOf(red.id)[0]!);
        return (
          rows.length === 1 &&
          answerOf(rows[0]!) === 'Red' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );

  workspace.clear();
  const truth = boolBlock(workspace, 'TRUE');
  outcomes.push(await expectConsole('a boolean on its own', '= true'));
  addTag(truth);
  await expectCondition(
    'the boolean tag opens its editor',
    'one sheet with one row stands on the boolean block, editing',
    () => {
      const sheets = sheetsOf(truth.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 1 &&
        editorOf(rowsOf(sheets[0]!)[0]!) !== null
      );
    },
  );
  const boolRow = rowsOf(sheetsOf(truth.id)[0]!)[0]!;
  outcomes.push(
    await expectCondition(
      'the boolean tag’s answer blank is the true/false switch',
      'the answer blank is a select offering true and false',
      () => {
        const blank = boolRow.querySelector('select.stroke-tag-expected');
        if (blank === null) return false;
        const options = Array.from(blank.querySelectorAll('option')).map(
          (option) => option.getAttribute('value'),
        );
        return options.includes('true') && options.includes('false');
      },
    ),
  );
  setEditorField(boolRow, 'stroke-tag-expected', 'true');
  finishEditing(boolRow);
  outcomes.push(
    await expectCondition(
      'a boolean tag holds',
      'the row claims true and holds',
      () => {
        const rows = rowsOf(sheetsOf(truth.id)[0]!);
        return (
          rows.length === 1 &&
          answerOf(rows[0]!) === 'true' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );

  // Activity tags: sample 08 ships one on its frame - after
  // a tick of two seconds the model, which keeps the tick's
  // seconds, is 2 - and the frame takes Add Tag like any
  // block. Editing the shipped tag's script moves the claim
  // with the run; a tick that lands between the clock's
  // steps cannot be checked, and the row says why.
  const sample08Text = sampleFileText('08-counting-seconds.stroke.json');
  await pickFileWith(sample08Text);
  await waitFor('sample 08’s frame to load', () => {
    const top = workspace.getTopBlocks(false)[0];
    return top !== undefined && top.type === 'stroke_activity';
  });
  const frame = workspace.getTopBlocks(false)[0];
  if (frame === undefined) {
    throw new Error('Sample 08 did not load its activity frame.');
  }
  outcomes.push(
    await expectCondition(
      'sample 08’s activity tag stands and holds',
      'the frame’s sheet holds a row reading “after (tick 2)” and the answer 2, holding',
      () => {
        const sheets = sheetsOf(frame.id);
        if (sheets.length !== 1) return false;
        const rows = rowsOf(sheets[0]!);
        return (
          rows.length === 1 &&
          leadOf(rows[0]!) === 'after' &&
          bindingsOf(rows[0]!) === 'tick 2' &&
          answerOf(rows[0]!) === '2' &&
          rowState(rows[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    checkNow(
      'Add Tag is offered on the activity frame',
      addTagItem.preconditionFn(
        {block: frame},
        new window.Event('contextmenu'),
      ) === 'enabled',
      'the item’s precondition answers enabled for the frame',
    ),
  );
  openEditor(rowsOf(sheetsOf(frame.id)[0]!)[0]!);
  const frameRow = rowsOf(sheetsOf(frame.id)[0]!)[0]!;
  outcomes.push(
    checkNow(
      'the frame’s editor writes events, not givens',
      eventRowsOf(frameRow).length === 1 && givenRowsOf(frameRow).length === 0,
      'the editor holds one event row and no given rows',
    ),
  );
  setEditorField(
    eventRowsOf(frameRow)[0]!,
    'stroke-tag-event-number',
    '3',
  );
  setEditorField(frameRow, 'stroke-tag-expected', '5');
  finishEditing(frameRow);
  outcomes.push(
    await expectCondition(
      'an edited activity tag misses, correcting itself in the claim',
      'the row strikes its claimed 5 and names the model the run reaches, 3, in bold red, and its chip says misses',
      () => {
        const rows = rowsOf(sheetsOf(frame.id)[0]!);
        return (
          rows.length === 1 &&
          bindingsOf(rows[0]!) === 'tick 3' &&
          answerOf(rows[0]!) === '5' &&
          answerStruck(rows[0]!) &&
          actualOf(rows[0]!) === '3' &&
          actualIsBold(rows[0]!) &&
          belowOf(rows[0]!) === '' &&
          rowState(rows[0]!) === 'misses'
        );
      },
    ),
  );
  addTag(frame);
  await expectCondition(
    'a second activity tag opens its editor on the frame',
    'the frame’s sheet has two rows, the new one editing',
    () => {
      const sheets = sheetsOf(frame.id);
      return (
        sheets.length === 1 &&
        rowsOf(sheets[0]!).length === 2 &&
        editorOf(rowsOf(sheets[0]!)[1]!) !== null
      );
    },
  );
  const offStepRow = rowsOf(sheetsOf(frame.id)[0]!)[1]!;
  setEditorField(
    eventRowsOf(offStepRow)[0]!,
    'stroke-tag-event-number',
    '1/7',
  );
  setEditorField(offStepRow, 'stroke-tag-expected', '0');
  finishEditing(offStepRow);
  outcomes.push(
    await expectCondition(
      'a tick between the clock’s steps cannot be checked',
      'the row says the tick is not a whole number of clock ticks, and its chip says blind',
      () => {
        const rows = rowsOf(sheetsOf(frame.id)[0]!);
        return (
          rows.length === 2 &&
          belowOf(rows[1]!).includes(
            'is not a whole number of clock ticks',
          ) &&
          rowState(rows[1]!) === 'blind'
        );
      },
    ),
  );
}
