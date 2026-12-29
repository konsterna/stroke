// The tag checks (ADR 0027): claims tied to blocks from the
// block's right-click menu - "Add Tag", in the seat Scratch's
// "Add Comment" occupies, there being no comments in Stroke -
// each tag a note tied to its block, showing its claim and its
// state, edited in the note itself. The states are the Haskell
// shell's, computed by the core and handed over the wire; the
// notes are the glue's drawing of them. These checks drive the
// real paths a learner takes: the registered menu item's own
// callback (what a click on the menu calls), the note's own
// editor fields and buttons, and the load path of the File
// menu. jsdom cannot see pixels, so - as everywhere in this
// harness - the assertions are on the DOM the page builds:
// the notes' text, their states, and the data on the blocks.

import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {WorkspaceSvg} from 'blockly';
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

// The notes tied to one block, as DOM elements: the glue
// marks each tag's note with the block's id, the editor's own
// name for the block, which is how a state finds its note.
function notesOf(blockId: string): Element[] {
  return Array.from(document.querySelectorAll('.stroke-tag-note')).filter(
    (note) => note.getAttribute('data-tag-block') === blockId,
  );
}

function noteText(note: Element): string {
  return note.textContent ?? '';
}

// The state one note's chip reports: 'holds', 'misses', or
// 'blind', as the shell named it over the wire.
function noteState(note: Element): string | null {
  return (
    note.querySelector('.stroke-tag-chip')?.getAttribute('data-state') ?? null
  );
}

// The editor open in a note, if one is: the note's own form,
// with the claim's two blanks.
function editorOf(note: Element): Element | null {
  return note.querySelector('.stroke-tag-editor');
}

function setEditorField(note: Element, fieldClass: string, value: string): void {
  const input = note.querySelector<HTMLInputElement>(`.${fieldClass}`);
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

// Press the editor's Done in a note, the way a learner does:
// the fields hold what was typed, and the press is the note's
// own button.
function finishEditing(note: Element): void {
  clickElement(
    note.querySelector('.stroke-tag-done'),
    'the tag editor’s Done button',
  );
}

// Open a note's editor by clicking the note's face, as a
// learner does.
function openEditor(note: Element): void {
  clickElement(
    note.querySelector('.stroke-tag-claim'),
    'the tag note’s claim',
  );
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
  // item's own callback on a number block.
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
  addTagItem.callback(
    {block: six},
    new window.Event('contextmenu'),
    new window.Event('click'),
    new Blockly.utils.Coordinate(0, 0),
  );
  outcomes.push(
    await expectCondition(
      'adding a tag opens its note’s editor',
      'one note stands tied to the block, its editor open',
      () =>
        notesOf(six.id).length === 1 &&
        editorOf(notesOf(six.id)[0]!) !== null,
    ),
  );
  const firstNote = notesOf(six.id)[0]!;
  setEditorField(firstNote, 'stroke-tag-expected', '6');
  finishEditing(firstNote);
  outcomes.push(
    await expectCondition(
      'a true value tag holds',
      'the note claims “the answer is 6” and its chip says holds',
      () => {
        const notes = notesOf(six.id);
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('the answer is 6') &&
          noteText(notes[0]!).includes('right') &&
          noteState(notes[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    await expectConsole('the program is untouched by its tag', '= 6'),
  );

  // Editing the claim in the note turns it into a miss, and
  // the miss names the real answer beside the claim.
  openEditor(notesOf(six.id)[0]!);
  const editingNote = notesOf(six.id)[0]!;
  setEditorField(editingNote, 'stroke-tag-expected', '7');
  finishEditing(editingNote);
  outcomes.push(
    await expectCondition(
      'a false value tag misses, naming the real answer',
      'the note says “you said 7; the answer is 6” and its chip says misses',
      () => {
        const notes = notesOf(six.id);
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('you said 7; the answer is 6') &&
          noteState(notes[0]!) === 'misses'
        );
      },
    ),
  );

  // The round trip: the tag rides the block's own data
  // through a save and a load, and still holds afterwards.
  openEditor(notesOf(six.id)[0]!);
  setEditorField(notesOf(six.id)[0]!, 'stroke-tag-expected', '6');
  finishEditing(notesOf(six.id)[0]!);
  await expectCondition(
    'the tag is restored to holding before the round trip',
    'the note holds again',
    () => {
      const notes = notesOf(six.id);
      return notes.length === 1 && noteState(notes[0]!) === 'holds';
    },
  );
  const saved = JSON.stringify(
    Blockly.serialization.workspaces.save(workspace),
  );
  // The tag rides in the block's own data, a JSON envelope in
  // a string (ADR 0027): read the saved workspace back and
  // open the envelope, rather than matching text inside the
  // escaped string.
  const savedBlocks: unknown = JSON.parse(saved);
  const savedBlockData = ((): string | null => {
    if (typeof savedBlocks !== 'object' || savedBlocks === null) return null;
    const blocks = (savedBlocks as {blocks?: {blocks?: unknown}}).blocks
      ?.blocks;
    if (!Array.isArray(blocks)) return null;
    const mine = blocks.find(
      (block) =>
        typeof block === 'object' &&
        block !== null &&
        (block as {id?: unknown}).id === six.id,
    );
    const data = (mine as {data?: unknown} | undefined)?.data;
    return typeof data === 'string' ? data : null;
  })();
  let savedTagExpected: unknown = null;
  if (savedBlockData !== null) {
    try {
      const envelope: unknown = JSON.parse(savedBlockData);
      if (typeof envelope === 'object' && envelope !== null) {
        const entries = (envelope as {strokeTags?: unknown}).strokeTags;
        if (Array.isArray(entries) && entries.length === 1) {
          savedTagExpected = (entries[0] as {expected?: unknown}).expected;
        }
      }
    } catch {
      savedTagExpected = null;
    }
  }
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
      'after the load, a note on the reloaded block claims 6 and holds',
      () => {
        const reloaded = workspace.getBlockById(six.id);
        if (reloaded === null) return false;
        const notes = notesOf(reloaded.id);
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('the answer is 6') &&
          noteState(notes[0]!) === 'holds'
        );
      },
    ),
  );

  // Removing the tag from its note's header takes the note
  // and the data away.
  clickElement(
    notesOf(six.id)[0]!.querySelector('.stroke-tag-remove'),
    'the tag note’s remove button',
  );
  outcomes.push(
    await expectCondition(
      'removing a tag removes its note and its data',
      'no note stands on the block and its data is empty',
      () => {
        const reloaded = workspace.getBlockById(six.id);
        return notesOf(six.id).length === 0 && reloaded?.data == null;
      },
    ),
  );

  // Example tags on a function: two of them, checked one by
  // one - the first holds, the second misses and names the
  // real answer. A function earns several tags the way it
  // earns several examples.
  workspace.clear();
  const times = freshBlock(workspace, 'stroke_multiply');
  connect(times, 'A', varBlock(workspace, 'x'));
  connect(times, 'B', numberBlock(workspace, 2));
  const doubling = lambdaBlock(workspace, 'x', times);
  outcomes.push(
    await expectConsole('a doubling function on its own', '= <function>'),
  );
  addTagItem.callback(
    {block: doubling},
    new window.Event('contextmenu'),
    new window.Event('click'),
    new Blockly.utils.Coordinate(0, 0),
  );
  await expectCondition(
    'the first example tag opens its editor',
    'one note stands on the function',
    () => notesOf(doubling.id).length === 1,
  );
  const exampleNote = notesOf(doubling.id)[0]!;
  setEditorField(exampleNote, 'stroke-tag-given', '3');
  setEditorField(exampleNote, 'stroke-tag-expected', '6');
  finishEditing(exampleNote);
  outcomes.push(
    await expectCondition(
      'a true example tag holds',
      'the note claims “for 3, the answer is 6” and holds',
      () => {
        const notes = notesOf(doubling.id);
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('for 3, the answer is 6') &&
          noteState(notes[0]!) === 'holds'
        );
      },
    ),
  );
  addTagItem.callback(
    {block: doubling},
    new window.Event('contextmenu'),
    new window.Event('click'),
    new Blockly.utils.Coordinate(0, 0),
  );
  await expectCondition(
    'a second tag adds a second note below',
    'two notes stand on the function, the new one editing',
    () => {
      const notes = notesOf(doubling.id);
      return notes.length === 2 && editorOf(notes[1]!) !== null;
    },
  );
  const secondNote = notesOf(doubling.id)[1]!;
  setEditorField(secondNote, 'stroke-tag-given', '5');
  setEditorField(secondNote, 'stroke-tag-expected', '11');
  finishEditing(secondNote);
  outcomes.push(
    await expectCondition(
      'the second example tag misses, naming the real answer',
      'the second note says “you said 11; the answer is 10”, the first still holds',
      () => {
        const notes = notesOf(doubling.id);
        return (
          notes.length === 2 &&
          noteText(notes[1]!).includes('you said 11; the answer is 10') &&
          noteState(notes[1]!) === 'misses' &&
          noteState(notes[0]!) === 'holds'
        );
      },
    ),
  );
  outcomes.push(
    await expectConsole('the function is untouched by its tags', '= <function>'),
  );

  // A tag whose stored form does not read is reported on its
  // face, never a crash: a hand-corrupted data string, loaded
  // like any workspace, earns a note saying so.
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
      'a corrupt tag is reported on its note',
      'a note on the block says the tag could not be read',
      () => {
        const notes = notesOf('block-corrupt');
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('this tag could not be read') &&
          noteState(notes[0]!) === 'blind'
        );
      },
    ),
  );

  // Sample 03 carries a tag on its map block claiming the
  // sample's headline answer: loaded through the File menu,
  // the note stands and holds.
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
      'the map block’s note claims [2, 4, 6, 8] and holds',
      () => {
        const top = workspace.getTopBlocks(false)[0];
        if (top === undefined) return false;
        const notes = notesOf(top.id);
        return (
          notes.length === 1 &&
          noteText(notes[0]!).includes('the answer is [2, 4, 6, 8]') &&
          noteState(notes[0]!) === 'holds'
        );
      },
    ),
  );
}
