// The block builders: small programs assembled out of real
// blocks in the injected, rendered workspace - the same
// objects a learner drags together, assembled by API because
// a headless DOM has no pointer to drag with - together with
// the queries that read the stage the shell draws around the
// workspace (its picture, its sound and activity controls,
// its File menu).
//
// This is the second half of the shared plumbing the per-area
// check modules stand on; the page itself - the real page,
// its recorded browser boundaries, the check primitives - lives in
// page.mts, which the builders read the page's window and
// document from. harness.mts re-exports both halves as the
// one surface the areas import.

import type {BlockSvg, Connection, WorkspaceSvg} from 'blockly';
import {document, waitFor, window} from './page.mts';

// Build with real blocks in the injected, rendered workspace -
// the same objects a learner drags together, assembled by API
// because a headless DOM has no pointer to drag with.
export function freshBlock(workspace: WorkspaceSvg, type: string): BlockSvg {
  const block = workspace.newBlock(type);
  block.initSvg();
  block.render();
  return block;
}

export function numberBlock(workspace: WorkspaceSvg, value: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_number');
  block.setFieldValue(String(value), 'NUM');
  return block;
}

// A boolean block set through its dropdown field, whose value is
// the serialized choice ('TRUE' or 'FALSE'), as in the JSON the
// core parser reads.
export function boolBlock(workspace: WorkspaceSvg, value: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_bool');
  block.setFieldValue(value, 'BOOL');
  return block;
}

// A comparison block: two number inputs and the operator chosen
// through its dropdown field, whose value is the serialized
// choice ('EQ', 'NE', 'LT', 'LE', 'GT', 'GE').
export function compareBlock(
  workspace: WorkspaceSvg,
  op: string,
  a: number,
  b: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_compare');
  block.setFieldValue(op, 'OP');
  connect(block, 'A', numberBlock(workspace, a));
  connect(block, 'B', numberBlock(workspace, b));
  return block;
}

// A logic block: two boolean inputs and the operator chosen
// through its dropdown field, whose value is the serialized
// choice ('AND' or 'OR'). The operands are boolean blocks set
// through their own dropdowns, as a learner would drag them in.
export function logicBlock(
  workspace: WorkspaceSvg,
  op: string,
  a: string,
  b: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_logic');
  block.setFieldValue(op, 'OP');
  connect(block, 'A', boolBlock(workspace, a));
  connect(block, 'B', boolBlock(workspace, b));
  return block;
}

// A text block: the text is typed into its field, between the
// quotes the block's definition shows around it.
export function textBlock(workspace: WorkspaceSvg, text: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_text');
  block.setFieldValue(text, 'TEXT');
  return block;
}

// A name-reference block: the name is typed into its text
// field, the same field a let's name is typed into.
export function varBlock(workspace: WorkspaceSvg, name: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_var');
  block.setFieldValue(name, 'NAME');
  return block;
}

// A lambda block: the parameter name typed into its text
// field, and the body connected as its one input.
export function lambdaBlock(
  workspace: WorkspaceSvg,
  param: string,
  body: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_lambda');
  block.setFieldValue(param, 'PARAM');
  connect(block, 'BODY', body);
  return block;
}

// An apply block: the function in its FUN input, called with
// the value in its ARG input.
export function applyBlock(
  workspace: WorkspaceSvg,
  fun: BlockSvg,
  arg: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_apply');
  connect(block, 'FUN', fun);
  connect(block, 'ARG', arg);
  return block;
}

// A map block: the function in its FUN input, used on every
// item of the list in its LIST input.
export function mapBlock(
  workspace: WorkspaceSvg,
  fun: BlockSvg,
  list: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_map');
  connect(block, 'FUN', fun);
  connect(block, 'LIST', list);
  return block;
}

// A filter block: the predicate in its FUN input, keeping the
// items of the list in its LIST input for which it answers true.
export function filterBlock(
  workspace: WorkspaceSvg,
  fun: BlockSvg,
  list: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_filter');
  connect(block, 'FUN', fun);
  connect(block, 'LIST', list);
  return block;
}

// A fold block: the step in its FUN input, folding the list in
// its LIST input from the value in its START input. The step is
// a curried two-argument function - the running answer first,
// then the item - as the core's left fold applies it.
export function foldBlock(
  workspace: WorkspaceSvg,
  fun: BlockSvg,
  list: BlockSvg,
  start: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_fold');
  connect(block, 'FUN', fun);
  connect(block, 'LIST', list);
  connect(block, 'START', start);
  return block;
}

// A circle block: the radius in its RADIUS input.
export function circleBlock(workspace: WorkspaceSvg, radius: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_circle');
  connect(block, 'RADIUS', numberBlock(workspace, radius));
  return block;
}

// A rectangle block: the width and height in their inputs.
export function rectangleBlock(
  workspace: WorkspaceSvg,
  width: number,
  height: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_rectangle');
  connect(block, 'WIDTH', numberBlock(workspace, width));
  connect(block, 'HEIGHT', numberBlock(workspace, height));
  return block;
}

// An overlay block: the first picture below, the second on top.
export function overlayBlock(
  workspace: WorkspaceSvg,
  first: BlockSvg,
  second: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_overlay');
  connect(block, 'FIRST', first);
  connect(block, 'SECOND', second);
  return block;
}

// A named-color block: one of the palette, chosen through
// its dropdown field, whose value is the serialized palette
// name ('RED', 'BLUE', ...). A color is a value of its own
// now (ADR 0018), so the name sits on this block and the
// color block takes the block as an input.
export function namedColorBlock(workspace: WorkspaceSvg, color: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_named_color');
  block.setFieldValue(color, 'COLOR');
  return block;
}

// An rgb block: a color mixed from the blocks in its RED,
// GREEN, and BLUE inputs - numbers, or anything that answers
// with a number, since the components are expressions like
// everything else.
export function rgbBlock(
  workspace: WorkspaceSvg,
  red: BlockSvg,
  green: BlockSvg,
  blue: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_rgb');
  connect(block, 'RED', red);
  connect(block, 'GREEN', green);
  connect(block, 'BLUE', blue);
  return block;
}

// A color block: the color in its COLOR input painted around
// the picture in its PIC input.
export function colorWithBlock(
  workspace: WorkspaceSvg,
  colorSource: BlockSvg,
  pic: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_color');
  connect(block, 'COLOR', colorSource);
  connect(block, 'PIC', pic);
  return block;
}

// A color block painted in a named palette color: the color
// block around a named-color block set to that name.
export function colorBlock(
  workspace: WorkspaceSvg,
  color: string,
  pic: BlockSvg,
): BlockSvg {
  return colorWithBlock(workspace, namedColorBlock(workspace, color), pic);
}

// A move block: the picture in its PIC input, moved by the
// numbers in DX and DY.
export function moveBlock(
  workspace: WorkspaceSvg,
  pic: BlockSvg,
  dx: number,
  dy: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_move');
  connect(block, 'PIC', pic);
  connect(block, 'DX', numberBlock(workspace, dx));
  connect(block, 'DY', numberBlock(workspace, dy));
  return block;
}

// A rotate block: the picture in its PIC input, turned by the
// degrees in DEGREES.
export function rotateBlock(
  workspace: WorkspaceSvg,
  pic: BlockSvg,
  degrees: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_rotate');
  connect(block, 'PIC', pic);
  connect(block, 'DEGREES', numberBlock(workspace, degrees));
  return block;
}

// A scale block: the picture in its PIC input, scaled by the
// factor in FACTOR.
export function scaleBlock(
  workspace: WorkspaceSvg,
  pic: BlockSvg,
  factor: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_scale');
  connect(block, 'PIC', pic);
  connect(block, 'FACTOR', numberBlock(workspace, factor));
  return block;
}

// A note block: the pitch (a MIDI note number) in PITCH and
// the length in beats in BEATS.
export function noteBlock(
  workspace: WorkspaceSvg,
  pitch: number,
  beats: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_note');
  connect(block, 'PITCH', numberBlock(workspace, pitch));
  connect(block, 'BEATS', numberBlock(workspace, beats));
  return block;
}

// A rest block: the length of the silence, in beats, in BEATS.
export function restBlock(workspace: WorkspaceSvg, beats: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_rest');
  connect(block, 'BEATS', numberBlock(workspace, beats));
  return block;
}

// A sequence block: the first sound, then the second when the
// first ends.
export function sequenceBlock(
  workspace: WorkspaceSvg,
  first: BlockSvg,
  second: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_sequence');
  connect(block, 'FIRST', first);
  connect(block, 'SECOND', second);
  return block;
}

// A together block: the two sounds starting at once.
export function togetherBlock(
  workspace: WorkspaceSvg,
  first: BlockSvg,
  second: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_together');
  connect(block, 'FIRST', first);
  connect(block, 'SECOND', second);
  return block;
}

// A transpose block: the sound in SOUND, shifted by the
// semitones in SEMITONES.
export function transposeBlock(
  workspace: WorkspaceSvg,
  sound: BlockSvg,
  semitones: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_transpose');
  connect(block, 'SOUND', sound);
  connect(block, 'SEMITONES', numberBlock(workspace, semitones));
  return block;
}

// A pitch block: a pitch chosen by name - the note name in
// its NAME field and the octave in its OCTAVE field, the two
// dropdown choices the block's definition offers (ADR 0020,
// as amended). The block is a number: the MIDI number of the
// name it carries.
export function pitchBlock(
  workspace: WorkspaceSvg,
  name: string,
  octave: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pitch');
  block.setFieldValue(name, 'NAME');
  block.setFieldValue(octave, 'OCTAVE');
  return block;
}

// A wave block: the sound in SOUND, given the waveform its
// WAVE field names - the serialized dropdown value the core
// parser reads ('SINE', 'TRIANGLE', or 'SQUARE').
export function waveBlock(
  workspace: WorkspaceSvg,
  sound: BlockSvg,
  waveform: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_wave');
  block.setFieldValue(waveform, 'WAVE');
  connect(block, 'SOUND', sound);
  return block;
}

// A line block: the point the line runs to, in its X and Y
// inputs - the end of a segment that starts at the origin.
export function lineBlock(workspace: WorkspaceSvg, x: number, y: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_line');
  connect(block, 'X', numberBlock(workspace, x));
  connect(block, 'Y', numberBlock(workspace, y));
  return block;
}

// A triangle block: the base width and the height in their
// inputs.
export function triangleBlock(
  workspace: WorkspaceSvg,
  width: number,
  height: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_triangle');
  connect(block, 'WIDTH', numberBlock(workspace, width));
  connect(block, 'HEIGHT', numberBlock(workspace, height));
  return block;
}

// A text picture block: the words, a text block in its TEXT
// input.
export function textPictureBlock(workspace: WorkspaceSvg, words: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_text_picture');
  connect(block, 'TEXT', textBlock(workspace, words));
  return block;
}

// The picture the stage is showing, if the program's value is
// one: the shell renders it as an SVG with the picture class in
// the stage. Its shapes are the leaves of the drawing, in
// drawing order.
export const stagePicture = (): Element | null =>
  document.querySelector('.stage svg.picture');

export const stageShapes = (): Element[] => {
  const svg = stagePicture();
  return svg === null
    ? []
    : Array.from(svg.querySelectorAll('circle, rect'));
};

// The stage's Play control, when the program's value is a
// sound: the button the shell renders in the stage for it
// (ADR 0020). Absent for every other value.
export const playControl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.stage .play-sound');

// The stage's tempo control, when the program's value is a
// sound: the stepper that stands beside Play in the sound
// controls row (ADR 0020, as amended), and its statement -
// the tempo in beats per minute, in the control's own words.
// Absent for every other value, like Play.
export const tempoControl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.stage .tempo');

export const tempoStatement = (): string =>
  tempoControl()?.textContent?.replace(/[−+]/g, '').trim() ?? '';

// One of the tempo control's step buttons, by the sign it
// wears: '−' steps slower, '+' steps faster.
export const tempoStepButton = (sign: string): HTMLElement | null =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.stage .tempo-button'),
  ).find((button) => button.textContent === sign) ?? null;

// The File menu (ADR 0021): the toolbar's menu button, the
// scrim behind its open list, the list itself, and one item by
// its label. All four are the shell's own elements, rendered by
// the Haskell view; the list and the scrim exist only while
// the menu stands open.
export const fileMenuButton = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.file-menu-button');

export const fileMenuList = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.file-menu-list');

export const fileMenuItems = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>('.file-menu-item'));

export const fileMenuItem = (label: string): HTMLElement | null =>
  fileMenuItems().find((item) => item.textContent === label) ?? null;

export const menuScrim = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.menu-scrim');

// The Settings menu (ADR 0030): the gear button, its list and
// items, and the Color Mode submenu's list and choices - the
// shell's own elements, like the File menu's, existing only
// while the menu stands open.
// The palette's standing blocks, read from the flyout's own
// workspace: the language checks read what the palette
// actually offers, in the language standing (issue #92).
export const flyoutBlockTexts = (workspace: WorkspaceSvg): string[] => {
  const flyoutWorkspace = workspace.getFlyout()?.getWorkspace();
  if (flyoutWorkspace === undefined || flyoutWorkspace === null) return [];
  return flyoutWorkspace
    .getTopBlocks(false)
    .map((block) => block.toString());
};

// The toolbox's category names, in palette order, read from
// the toolbox itself: the language checks (ADR 0032) read the
// names the learner reads, in the language standing.
export const toolboxCategoryNames = (workspace: WorkspaceSvg): string[] => {
  const toolbox = workspace.getToolbox();
  if (toolbox === null) return [];
  return toolbox
    .getToolboxItems()
    .map((item) => (item as unknown as {name_: string}).name_);
};

export const settingsMenuButton = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.settings-menu-button');

export const settingsMenuList = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.settings-menu-list');

export const settingsMenuItems = (): HTMLElement[] =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.settings-menu-list > .settings-menu-item'),
  );

export const settingsSubmenuList = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.settings-submenu-list');

export const settingsSubmenuItems = (): HTMLElement[] =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.settings-submenu-list > .settings-menu-item'),
  );

// The Edit menu (ADR 0031): the pencil button after File, its
// list and its one item - the shell's own elements again,
// existing only while the menu stands open.
export const editMenuButton = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.edit-menu-button');

export const editMenuList = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.edit-menu-list');

export const editMenuItems = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>('.edit-menu-item'));

// Whether the shell has published Turbo Mode as standing:
// the wire sets window.strokeTurboMode when the mode is
// picked, and a page that never picked it has no flag at all.
export const turboModeFlag = (): boolean =>
  (window as unknown as {strokeTurboMode?: boolean}).strokeTurboMode ===
  true;

// The Blockly global of a page the harness opened, read off
// its window: the compressed distribution the page loads sets
// it there, and the harness process itself has no Blockly -
// the global the type declarations name is the page's, and it
// is reached through the window that holds it.
export function pageBlockly(
  pageWindow: typeof window,
): typeof import('blockly') {
  return (
    pageWindow as unknown as {Blockly: typeof import('blockly')}
  ).Blockly;
}

// A JSON value as one canonical text: object keys sorted, so
// two values compare equal exactly when they are the same
// value, whatever order their writers wrote the keys in. The
// project checks compare workspaces and files this way - the
// core re-encodes what the editor serialized, and key order is
// not part of a workspace's meaning.
export const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(
        ([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`,
      );
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};

// Load a project file the way a learner does: open the File
// menu, choose Load from your computer, and give the glue's
// hidden file input a file holding the given text, firing the
// change a real pick fires. A headless browser has no one
// to pick, so the
// pick itself is staged; the input, the reading of the file,
// and everything the shell does with its text are the page's
// own.
export async function pickFileWith(contents: string): Promise<void> {
  fileMenuButton()?.click();
  await waitFor(
    'the File menu to open for the pick',
    () => fileMenuList() !== null,
    5000,
  );
  fileMenuItem('Load from your computer')?.click();
  await waitFor(
    'the glue to create its file input',
    () => document.querySelector('input[type="file"]') !== null,
    5000,
  );
  const input = document.querySelector<HTMLInputElement>(
    'input[type="file"]',
  );
  if (input === null) {
    throw new Error('The glue did not create a file input.');
  }
  const file = new window.File([contents], 'project.stroke.json', {
    type: 'application/json',
  });
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new window.Event('change'));
}

// The fold step that adds: fun a → fun x → a + x, two nested
// lambdas around an add block over the two names.
export function addStepBlock(workspace: WorkspaceSvg): BlockSvg {
  const body = freshBlock(workspace, 'stroke_add');
  connect(body, 'A', varBlock(workspace, 'a'));
  connect(body, 'B', varBlock(workspace, 'x'));
  return lambdaBlock(workspace, 'a', lambdaBlock(workspace, 'x', body));
}

// A list block holding the given numbers. A fresh list block
// arrives with three item inputs - the state it is dragged out
// of the toolbox in - so the three-item case needs no state
// call; any other count is applied through the block's own
// saved-state entry point, the same call deserialization makes.
export function listBlock(
  workspace: WorkspaceSvg,
  values: readonly number[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_list');
  if (values.length !== 3) {
    block.loadExtraState?.({itemCount: values.length});
  }
  values.forEach((value, index) => {
    connect(block, `ITEM${index}`, numberBlock(workspace, value));
  });
  return block;
}

// The over chain block (chains.ts, ADR 0022) holding the
// given pictures as its rows. A fresh chain arrives with two
// rows - the two-operand form it extends - so the two-row case
// needs no state call; any other count is applied through the
// block's own saved-state entry point, the same call
// deserialization makes (the list block's precedent, in
// listBlock above).
export function overChainBlock(
  workspace: WorkspaceSvg,
  rows: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_over_chain');
  if (rows.length !== 2) {
    block.loadExtraState?.({rowCount: rows.length});
  }
  rows.forEach((row, index) => {
    connect(block, `ROW${index}`, row);
  });
  return block;
}

// The sequence chain block (chains.ts, ADR 0023) holding the
// given sounds as its rows: the over chain's shape for Sound's
// melody composition. The row-count handling is the over
// chain's, in overChainBlock above: two rows need no state
// call, any other count goes through the block's saved-state
// entry point.
export function sequenceChainBlock(
  workspace: WorkspaceSvg,
  rows: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_sequence_chain');
  if (rows.length !== 2) {
    block.loadExtraState?.({rowCount: rows.length});
  }
  rows.forEach((row, index) => {
    connect(block, `ROW${index}`, row);
  });
  return block;
}

// The together chain block (chains.ts, ADR 0023) holding the
// given sounds as its rows: the over chain's shape for Sound's
// chord composition, with the same row-count handling.
export function togetherChainBlock(
  workspace: WorkspaceSvg,
  rows: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_together_chain');
  if (rows.length !== 2) {
    block.loadExtraState?.({rowCount: rows.length});
  }
  rows.forEach((row, index) => {
    connect(block, `ROW${index}`, row);
  });
  return block;
}

// The and chain block (chains.ts, ADR 0024) holding the
// given booleans as its rows: the chain shape for the logic
// block's "and". The row-count handling is the over chain's,
// in overChainBlock above: two rows need no state call, any
// other count goes through the block's saved-state entry
// point.
export function andChainBlock(
  workspace: WorkspaceSvg,
  rows: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_and_chain');
  if (rows.length !== 2) {
    block.loadExtraState?.({rowCount: rows.length});
  }
  rows.forEach((row, index) => {
    connect(block, `ROW${index}`, row);
  });
  return block;
}

// The or chain block (chains.ts, ADR 0024) holding the given
// booleans as its rows: the chain shape for the logic block's
// "or", with the same row-count handling.
export function orChainBlock(
  workspace: WorkspaceSvg,
  rows: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_or_chain');
  if (rows.length !== 2) {
    block.loadExtraState?.({rowCount: rows.length});
  }
  rows.forEach((row, index) => {
    connect(block, `ROW${index}`, row);
  });
  return block;
}

// A number pattern block: the number typed into its field,
// as in the JSON the core parser reads.
export function numberPatternBlock(
  workspace: WorkspaceSvg,
  value: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_number');
  block.setFieldValue(String(value), 'NUM');
  return block;
}

// A text pattern block: the text typed into its field.
export function textPatternBlock(
  workspace: WorkspaceSvg,
  text: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_text');
  block.setFieldValue(text, 'TEXT');
  return block;
}

// A boolean pattern block set through its dropdown field,
// whose value is the serialized choice ('TRUE' or 'FALSE').
export function boolPatternBlock(
  workspace: WorkspaceSvg,
  value: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_bool');
  block.setFieldValue(value, 'BOOL');
  return block;
}

// A name pattern block: the name typed into its text field,
// the same field a let's name is typed into.
export function namePatternBlock(
  workspace: WorkspaceSvg,
  name: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_name');
  block.setFieldValue(name, 'NAME');
  return block;
}

// The anything pattern block: no field, no input.
export function anyPatternBlock(workspace: WorkspaceSvg): BlockSvg {
  return freshBlock(workspace, 'stroke_pattern_any');
}

// The empty-list pattern block: no field, no input.
export function emptyPatternBlock(workspace: WorkspaceSvg): BlockSvg {
  return freshBlock(workspace, 'stroke_pattern_empty');
}

// A cons pattern block: the head pattern in its HEAD input
// and the tail pattern in its TAIL input.
export function consPatternBlock(
  workspace: WorkspaceSvg,
  head: BlockSvg,
  tail: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_cons');
  connect(block, 'HEAD', head);
  connect(block, 'TAIL', tail);
  return block;
}

// A tick pattern block (choice.ts, ADR 0026): the pattern in
// its SECONDS input is the one the tick's seconds must fit.
export function tickPatternBlock(
  workspace: WorkspaceSvg,
  inner: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_tick');
  connect(block, 'SECONDS', inner);
  return block;
}

// A click pattern block (choice.ts, ADR 0026): the patterns
// in its X and Y inputs are the ones the click's two
// coordinates must fit.
export function clickPatternBlock(
  workspace: WorkspaceSvg,
  xPattern: BlockSvg,
  yPattern: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_pattern_click');
  connect(block, 'X', xPattern);
  connect(block, 'Y', yPattern);
  return block;
}

// The activity frame block (choice.ts, ADR 0026): the whole
// program's skeleton, holding the starting model in INIT, the
// event-answering function in UPDATE, and the drawing
// function in VIEW. It has no output connection - it is not
// an expression - so it is built standing alone, never
// connected into anything.
export function activityBlock(
  workspace: WorkspaceSvg,
  init: BlockSvg,
  update: BlockSvg,
  view: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_activity');
  connect(block, 'INIT', init);
  connect(block, 'UPDATE', update);
  connect(block, 'VIEW', view);
  return block;
}

// The stage's activity controls (ADR 0026): the buttons the
// shell renders in the stage in activity mode - Run and Reset
// while idle, Stop and Reset while running - and none at all
// in expression mode. Found by their labels, as a learner
// reads them.
export const activityControls = (): HTMLElement[] =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.stage .activity-control'),
  );

export const activityControl = (label: string): HTMLElement | null =>
  activityControls().find((item) => item.textContent === label) ?? null;

export const activityControlLabels = (): string[] =>
  activityControls().map((item) => item.textContent ?? '');

// Deliver a stage click to the shell, at the boundary the
// glue itself calls: window.strokeOnStageClick is where the
// glue's pixel-to-coordinate mapping arrives (site/glue.ts),
// so the checks drive the mapping's answer - a point in the
// picture's coordinates - rather than a pixel of the
// stage's own layout. The shell installs the
// callback when it starts; its absence is a broken page.
export function stageClick(x: number, y: number): void {
  const callback = window.strokeOnStageClick;
  if (callback === undefined) {
    throw new Error('The shell did not install window.strokeOnStageClick.');
  }
  callback(x, y);
}

// Deliver one tick of the activity clock to the shell, at the
// boundary the shell's own timer calls: the timer the shell
// installs fires window.strokeOnActivityTick at the fixed
// step, and the checks call it directly so a run's ticks are
// counted, not waited for. (The real timer also fires during
// the activity checks; the checks are written so its ticks
// change nothing they assert exactly - see activities.mts.)
export function activityTick(): void {
  const callback = window.strokeOnActivityTick;
  if (callback === undefined) {
    throw new Error('The shell did not install window.strokeOnActivityTick.');
  }
  callback();
}

// One case of a match: a case block of its own (choice.ts,
// ADR 0025), holding the given pattern in its PATTERN input
// and the given body block in its BODY input. Cases stack in
// a match's CASES input - the stackCases helper below does
// the stacking, as a learner's dragging would.
export function matchCaseBlock(
  workspace: WorkspaceSvg,
  patternBlock: BlockSvg,
  body: BlockSvg,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_match_case');
  connect(block, 'PATTERN', patternBlock);
  connect(block, 'BODY', body);
  return block;
}

// Stack case blocks in a match's CASES input, in the order
// given: the first case on the input's own connection, each
// following case on the next connection of the one above it
// - the connections dragging a case into the mouth makes.
export function stackCases(
  match: BlockSvg,
  cases: readonly BlockSvg[],
): void {
  const input = match.getInput('CASES');
  if (input === null || input.connection === null) {
    throw new Error(`Block ${match.type} has no CASES input.`);
  }
  let connection: Connection = input.connection;
  for (const caseBlock of cases) {
    const previous = caseBlock.previousConnection;
    if (previous === null) {
      throw new Error(`Block ${caseBlock.type} has no previous connection.`);
    }
    connection.connect(previous);
    const next = caseBlock.nextConnection;
    if (next === null) {
      throw new Error(`Block ${caseBlock.type} has no next connection.`);
    }
    connection = next;
  }
}

// The match block (choice.ts, ADR 0025) holding the given
// value and cases: the value in its VALUE input, the case
// blocks stacked in its CASES input, in the order given.
export function matchBlock(
  workspace: WorkspaceSvg,
  scrutinee: BlockSvg,
  cases: readonly BlockSvg[],
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_match');
  connect(block, 'VALUE', scrutinee);
  stackCases(block, cases);
  return block;
}

// An if block whose condition is a logic block.
export function ifLogicBlock(
  workspace: WorkspaceSvg,
  op: string,
  a: string,
  b: string,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_if');
  connect(block, 'COND', logicBlock(workspace, op, a, b));
  connect(block, 'THEN', numberBlock(workspace, 10));
  connect(block, 'ELSE', numberBlock(workspace, 20));
  return block;
}

// A not block around an already-built boolean block: the
// negation of whatever the operand answers.
export function notBlock(workspace: WorkspaceSvg, operand: BlockSvg): BlockSvg {
  const block = freshBlock(workspace, 'stroke_not');
  connect(block, 'A', operand);
  return block;
}

// An if block whose condition is a not block around the given
// boolean block.
export function ifNotBlock(workspace: WorkspaceSvg, operand: BlockSvg): BlockSvg {
  const block = freshBlock(workspace, 'stroke_if');
  connect(block, 'COND', notBlock(workspace, operand));
  connect(block, 'THEN', numberBlock(workspace, 10));
  connect(block, 'ELSE', numberBlock(workspace, 20));
  return block;
}

// The short-circuit witness: false and ((1 / 0) = 0). The right
// side of the and is a comparison whose left input divides by
// zero, so evaluating it at all would be a named refusal; the
// and must answer false without ever asking it.
export function shortCircuitBlock(workspace: WorkspaceSvg): BlockSvg {
  const block = freshBlock(workspace, 'stroke_logic');
  block.setFieldValue('AND', 'OP');
  connect(block, 'A', boolBlock(workspace, 'FALSE'));
  const comparison = freshBlock(workspace, 'stroke_compare');
  comparison.setFieldValue('EQ', 'OP');
  connect(comparison, 'A', binaryBlock(workspace, 'stroke_divide', 1, 0));
  connect(comparison, 'B', numberBlock(workspace, 0));
  connect(block, 'B', comparison);
  return block;
}

// An if block whose condition is a comparison, the shape the
// comparison block exists for.
export function ifCompareBlock(
  workspace: WorkspaceSvg,
  op: string,
  a: number,
  b: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_if');
  connect(block, 'COND', compareBlock(workspace, op, a, b));
  connect(block, 'THEN', numberBlock(workspace, 10));
  connect(block, 'ELSE', numberBlock(workspace, 20));
  return block;
}

export function connect(parent: BlockSvg, inputName: string, child: BlockSvg): void {
  const input = parent.getInput(inputName);
  if (input === null) {
    throw new Error(`Block ${parent.type} has no input named ${inputName}.`);
  }
  const target = input.connection;
  if (target === null) {
    throw new Error(`Input ${inputName} of block ${parent.type} has no connection.`);
  }
  const source = child.outputConnection;
  if (source === null) {
    throw new Error(`Block ${child.type} has no output connection.`);
  }
  target.connect(source);
}

export function binaryBlock(
  workspace: WorkspaceSvg,
  type: string,
  a: number,
  b: number,
): BlockSvg {
  const block = freshBlock(workspace, type);
  connect(block, 'A', numberBlock(workspace, a));
  connect(block, 'B', numberBlock(workspace, b));
  return block;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

// The callback the glue uses to report the workspace, which
// the refusal checks drive directly with hand-written
// workspaces the editor itself would never build. The shell
// installs it when it starts; a missing callback is a broken
// page, so its absence throws, as it did when these lines
// stood inline in the checks.
export function workspaceChangedCallback(): (workspaceJson: string) => void {
  const callback = window.strokeOnWorkspaceChanged;
  if (callback === undefined) {
    throw new Error('The shell did not install window.strokeOnWorkspaceChanged.');
  }
  return callback;
}
