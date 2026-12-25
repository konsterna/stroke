// Headless end-to-end verification of the assembled site
// (apps/web/out/, produced by build-site.sh).
//
// This is a verification harness, not part of the product: it
// loads the real static site into jsdom (the devDependency in
// apps/web/package.json), waits for the Haskell shell and the
// Blockly glue to come up, builds small programs out of real
// blocks in the injected workspace, and checks what the stage
// console shows after each one. It proves the whole wire - blocks
// -> workspace JSON -> Haskell parse -> evaluate -> console -
// works in the assembled site. It does NOT prove the site works
// in a real browser: jsdom is a DOM implementation, not a browser
// (docs/toolchain.md records the distinction).
//
// TypeScript under the project's strictest configuration
// (apps/web/tsconfig.json, ADR 0011), executed directly by Node's
// type stripping - which is why only erasable syntax appears
// here. The window it drives is jsdom's; the two Stroke
// properties on it are the FFI surface declared in
// apps/web/types/stroke-globals.d.ts.
//
// Run from apps/web, after ./build-site.sh:
//   node verify/run.mts        (or: pnpm verify)

import {JSDOM, VirtualConsole} from 'jsdom';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import type {BlockSvg, WorkspaceSvg} from 'blockly';

// A controllable stand-in for window.matchMedia, installed in
// beforeParse below. jsdom's own matchMedia always answers "does
// not match", which would leave the glue's narrow-layout switch
// untestable; this fake starts at the wide answer and lets the
// checks flip it, firing the change listeners the glue registered
// - the contract a browser honours when a window crosses the
// breakpoint. The query text is the glue's own: the breakpoint
// constant lives in site/glue.ts (NARROW_MAX_WIDTH_PX) and in
// the Clay stylesheet's media query (ADR 0014), and the three
// must move together.
// Any other query answers "does not match", as a wide viewport
// answers most of them.
const narrowMediaQuery = '(max-width: 720px)';
type MediaChangeListener = (event: {matches: boolean; media: string}) => void;
const mediaChangeListeners = new Set<MediaChangeListener>();
let viewportIsNarrow = false;

function fakeMatchMedia(query: string): {
  matches: boolean;
  media: string;
  onchange: null;
  addEventListener: (type: string, listener: MediaChangeListener) => void;
  removeEventListener: (type: string, listener: MediaChangeListener) => void;
  addListener: (listener: MediaChangeListener) => void;
  removeListener: (listener: MediaChangeListener) => void;
  dispatchEvent: () => boolean;
} {
  return {
    get matches() {
      return query === narrowMediaQuery ? viewportIsNarrow : false;
    },
    media: query,
    onchange: null,
    addEventListener: (_type, listener) => {
      mediaChangeListeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      mediaChangeListeners.delete(listener);
    },
    addListener: (listener) => {
      mediaChangeListeners.add(listener);
    },
    removeListener: (listener) => {
      mediaChangeListeners.delete(listener);
    },
    dispatchEvent: () => false,
  };
}

// Flip the fake viewport across the breakpoint, notifying the
// listeners the page registered, as a browser would on a resize
// or a rotation.
function setNarrowViewport(narrow: boolean): void {
  viewportIsNarrow = narrow;
  for (const listener of mediaChangeListeners) {
    listener({matches: narrow, media: narrowMediaQuery});
  }
}

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
const pageUrl = pathToFileURL(join(siteDir, 'index.html')).href;
const html = readFileSync(join(siteDir, 'index.html'), 'utf8');

// The build stamp (ADR 0016): build-site.sh generates
// build-info.js into out/ from the VERSION file and the git
// checkout, and the shell reads it before it starts. The harness
// replaces it with a known stamp, so the toolbar check below can
// assert the exact string the shell renders from it - the same
// contract a deployed build honours, with a hash no real build
// would have.
writeFileSync(
  join(siteDir, 'build-info.js'),
  'window.strokeBuildInfo = {version: "0.2.0", hash: "cafe123"};\n',
);

const virtualConsole = new VirtualConsole();
const pageErrors: string[] = [];
virtualConsole.on('jsdomError', (error) => {
  pageErrors.push(error.message);
});
virtualConsole.on('error', (message) => {
  pageErrors.push(String(message));
});

const dom = new JSDOM(html, {
  url: pageUrl,
  resources: 'usable',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole,
  beforeParse(window) {
    // jsdom does not implement SVG geometry. Blockly's renderer
    // measures text and blocks through these APIs; the stubs give
    // every measurement the same harmless answer, which is all a
    // logic check needs (nothing here asserts pixels). They are
    // installed with Object.assign because that is the honest API
    // for extending a prototype with properties its type does not
    // declare - the SVGElement prototype has no getBBox in the DOM
    // types, and a stub is exactly an undeclared addition.
    Object.assign(window.SVGElement.prototype, {
      getBBox: () => ({x: 0, y: 0, width: 20, height: 20}),
      getComputedTextLength: () => 20,
      getScreenCTM: () => ({
        a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
        inverse() {
          return this;
        },
        multiply() {
          return this;
        },
      }),
    });
    window.scrollTo = () => undefined;
    Object.assign(window.Element.prototype, {
      scrollIntoView: () => undefined,
    });
    // The fake matchMedia above, for the same reason as the SVG
    // stubs: it replaces a browser API jsdom answers too weakly
    // with one the harness controls. Object.assign for the same
    // reason as above - the fake's listener shape is the harness's
    // own, narrower than the DOM type's.
    Object.assign(window, {matchMedia: fakeMatchMedia});
  },
});

const {window} = dom;
const {document} = window;

const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function waitFor(
  description: string,
  predicate: () => boolean,
  timeoutMs = 20000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const poll = async (): Promise<void> => {
    if (predicate()) return;
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for: ${description}`);
    }
    await sleep(50);
    return poll();
  };
  return poll();
}

const consoleText = (): string | null => {
  const el = document.querySelector('#console');
  return el === null ? null : el.textContent;
};

async function expectConsole(step: string, expected: string): Promise<boolean> {
  try {
    await waitFor(step, () => consoleText() === expected);
    console.log(`PASS ${step}: console shows ${JSON.stringify(expected)}`);
    return true;
  } catch {
    console.log(
      `FAIL ${step}: expected console ${JSON.stringify(expected)}, ` +
        `last seen ${JSON.stringify(consoleText())}`,
    );
    return false;
  }
}

// A DOM condition that should come to hold (the layout checks
// below): like expectConsole, but for the state of the page
// rather than the console's text. The timeout is shorter than
// expectConsole's default wait because these predicates read
// state the glue sets synchronously in response to an event the
// check itself just fired; if it is coming, it is already here.
async function expectCondition(
  step: string,
  description: string,
  predicate: () => boolean,
): Promise<boolean> {
  try {
    await waitFor(step, predicate, 5000);
    console.log(`PASS ${step}: ${description}`);
    return true;
  } catch {
    console.log(`FAIL ${step}: ${description} (the condition never held)`);
    return false;
  }
}

// An immediate assertion, for state a click has already settled.
function checkNow(step: string, ok: boolean, detail: string): boolean {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${step}: ${detail}`);
  return ok;
}

// Build with real blocks in the injected, rendered workspace -
// the same objects a learner drags together, assembled by API
// because a headless DOM has no pointer to drag with.
function freshBlock(workspace: WorkspaceSvg, type: string): BlockSvg {
  const block = workspace.newBlock(type);
  block.initSvg();
  block.render();
  return block;
}

function numberBlock(workspace: WorkspaceSvg, value: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_number');
  block.setFieldValue(String(value), 'NUM');
  return block;
}

// A boolean block set through its dropdown field, whose value is
// the serialized choice ('TRUE' or 'FALSE'), as in the JSON the
// core parser reads.
function boolBlock(workspace: WorkspaceSvg, value: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_bool');
  block.setFieldValue(value, 'BOOL');
  return block;
}

// A comparison block: two number inputs and the operator chosen
// through its dropdown field, whose value is the serialized
// choice ('EQ', 'NE', 'LT', 'LE', 'GT', 'GE').
function compareBlock(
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
function logicBlock(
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
function textBlock(workspace: WorkspaceSvg, text: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_text');
  block.setFieldValue(text, 'TEXT');
  return block;
}

// A name-reference block: the name is typed into its text
// field, the same field a let's name is typed into.
function varBlock(workspace: WorkspaceSvg, name: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_var');
  block.setFieldValue(name, 'NAME');
  return block;
}

// A lambda block: the parameter name typed into its text
// field, and the body connected as its one input.
function lambdaBlock(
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
function applyBlock(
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
function mapBlock(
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
function filterBlock(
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
function foldBlock(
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
function circleBlock(workspace: WorkspaceSvg, radius: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_circle');
  connect(block, 'RADIUS', numberBlock(workspace, radius));
  return block;
}

// A rectangle block: the width and height in their inputs.
function rectangleBlock(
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
function overlayBlock(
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
function namedColorBlock(workspace: WorkspaceSvg, color: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_named_color');
  block.setFieldValue(color, 'COLOR');
  return block;
}

// An rgb block: a color mixed from the blocks in its RED,
// GREEN, and BLUE inputs - numbers, or anything that answers
// with a number, since the components are expressions like
// everything else.
function rgbBlock(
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
function colorWithBlock(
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
function colorBlock(
  workspace: WorkspaceSvg,
  color: string,
  pic: BlockSvg,
): BlockSvg {
  return colorWithBlock(workspace, namedColorBlock(workspace, color), pic);
}

// A move block: the picture in its PIC input, moved by the
// numbers in DX and DY.
function moveBlock(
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
function rotateBlock(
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
function scaleBlock(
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
function noteBlock(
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
function restBlock(workspace: WorkspaceSvg, beats: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_rest');
  connect(block, 'BEATS', numberBlock(workspace, beats));
  return block;
}

// A sequence block: the first sound, then the second when the
// first ends.
function sequenceBlock(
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
function togetherBlock(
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
function transposeBlock(
  workspace: WorkspaceSvg,
  sound: BlockSvg,
  semitones: number,
): BlockSvg {
  const block = freshBlock(workspace, 'stroke_transpose');
  connect(block, 'SOUND', sound);
  connect(block, 'SEMITONES', numberBlock(workspace, semitones));
  return block;
}

// A line block: the point the line runs to, in its X and Y
// inputs - the end of a segment that starts at the origin.
function lineBlock(workspace: WorkspaceSvg, x: number, y: number): BlockSvg {
  const block = freshBlock(workspace, 'stroke_line');
  connect(block, 'X', numberBlock(workspace, x));
  connect(block, 'Y', numberBlock(workspace, y));
  return block;
}

// A triangle block: the base width and the height in their
// inputs.
function triangleBlock(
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
function textPictureBlock(workspace: WorkspaceSvg, words: string): BlockSvg {
  const block = freshBlock(workspace, 'stroke_text_picture');
  connect(block, 'TEXT', textBlock(workspace, words));
  return block;
}

// The picture the stage is showing, if the program's value is
// one: the shell renders it as an SVG with the picture class in
// the stage. Its shapes are the leaves of the drawing, in
// drawing order.
const stagePicture = (): Element | null =>
  document.querySelector('.stage svg.picture');

const stageShapes = (): Element[] => {
  const svg = stagePicture();
  return svg === null
    ? []
    : Array.from(svg.querySelectorAll('circle, rect'));
};

// The stage's Play control, when the program's value is a
// sound: the button the shell renders in the stage for it
// (ADR 0020). Absent for every other value.
const playControl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.stage .play-sound');

// The fold step that adds: fun a → fun x → a + x, two nested
// lambdas around an add block over the two names.
function addStepBlock(workspace: WorkspaceSvg): BlockSvg {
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
function listBlock(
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

// An if block whose condition is a logic block.
function ifLogicBlock(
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
function notBlock(workspace: WorkspaceSvg, operand: BlockSvg): BlockSvg {
  const block = freshBlock(workspace, 'stroke_not');
  connect(block, 'A', operand);
  return block;
}

// An if block whose condition is a not block around the given
// boolean block.
function ifNotBlock(workspace: WorkspaceSvg, operand: BlockSvg): BlockSvg {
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
function shortCircuitBlock(workspace: WorkspaceSvg): BlockSvg {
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
function ifCompareBlock(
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

function connect(parent: BlockSvg, inputName: string, child: BlockSvg): void {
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

function binaryBlock(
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

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function main(): Promise<void> {
  await waitFor('the Haskell shell to render #console', () => consoleText() !== null);
  await waitFor(
    'the glue to inject Blockly (window.strokeWorkspace)',
    () => window.strokeWorkspace !== undefined,
  );
  const workspace = window.strokeWorkspace;
  if (workspace === undefined) {
    throw new Error('The glue did not publish window.strokeWorkspace.');
  }
  console.log('Shell and editor are up.');

  const outcomes: boolean[] = [];

  // The toolbar (ADR 0016): a bar across the top of the shell
  // carrying the logo - the brush ring as an image, the wordmark
  // as live text beside it - and, at its right end, the build
  // stamp the shell read from the build-info.js this harness
  // supplied above. A headless DOM cannot judge the bar's look,
  // but it can judge that the pieces stand where the view puts
  // them and that the stamp is the supplied one, character for
  // character.
  const toolbar = document.querySelector('.toolbar');
  outcomes.push(
    checkNow(
      'the toolbar stands across the top of the shell',
      toolbar !== null && toolbar.parentElement?.id === 'stroke-app',
      'a .toolbar is the shell root\'s bar, above the panes',
    ),
  );
  const logoImage = document.querySelector<HTMLImageElement>('img.logo');
  outcomes.push(
    checkNow(
      'the toolbar carries the logo',
      logoImage !== null && logoImage.getAttribute('src') === 'logo.svg',
      'an img.logo in the toolbar loads logo.svg, the brush ring',
    ),
  );
  outcomes.push(
    checkNow(
      'the build stamp renders the supplied build-info',
      document.querySelector('.build-stamp')?.textContent ===
        'Pre-release v0.2.0 cafe123',
      'the stamp reads "Pre-release v0.2.0 cafe123", the version ' +
        'and hash build-info.js supplied',
    ),
  );

  outcomes.push(
    await expectConsole(
      'empty workspace',
      'The workspace is empty - there is no program yet.',
    ),
  );

  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('add block with 1 and 2', '= 3'));

  workspace.clear();
  binaryBlock(workspace, 'stroke_divide', 1, 3);
  outcomes.push(
    await expectConsole('divide block with 1 and 3 (exact answer)', '= 1/3'),
  );

  workspace.clear();
  const letBlock = freshBlock(workspace, 'stroke_let');
  letBlock.setFieldValue('x', 'NAME');
  connect(letBlock, 'VALUE', binaryBlock(workspace, 'stroke_divide', 1, 3));
  connect(letBlock, 'BODY', numberBlock(workspace, 42));
  outcomes.push(await expectConsole('let x = 1 / 3 in 42', '= 42'));

  workspace.clear();
  const letVarBlock = freshBlock(workspace, 'stroke_let');
  letVarBlock.setFieldValue('x', 'NAME');
  connect(letVarBlock, 'VALUE', numberBlock(workspace, 5));
  const addVarBlock = freshBlock(workspace, 'stroke_add');
  connect(addVarBlock, 'A', varBlock(workspace, 'x'));
  connect(addVarBlock, 'B', numberBlock(workspace, 1));
  connect(letVarBlock, 'BODY', addVarBlock);
  outcomes.push(
    await expectConsole('let x = 5 in x + 1, the name used in the body', '= 6'),
  );

  workspace.clear();
  listBlock(workspace, [1, 2, 3]);
  outcomes.push(await expectConsole('the list [1, 2, 3]', '= [1, 2, 3]'));

  workspace.clear();
  listBlock(workspace, []);
  outcomes.push(await expectConsole('the empty list', '= []'));

  workspace.clear();
  const letListBlock = freshBlock(workspace, 'stroke_let');
  letListBlock.setFieldValue('xs', 'NAME');
  connect(letListBlock, 'VALUE', listBlock(workspace, [1, 2]));
  connect(letListBlock, 'BODY', varBlock(workspace, 'xs'));
  outcomes.push(
    await expectConsole('let xs = [1, 2] in xs, the list under its name', '= [1, 2]'),
  );

  workspace.clear();
  lambdaBlock(workspace, 'x', varBlock(workspace, 'x'));
  outcomes.push(
    await expectConsole(
      'a lambda block on its own, a function as a value',
      '= <function>',
    ),
  );

  workspace.clear();
  const letFnBlock = freshBlock(workspace, 'stroke_let');
  letFnBlock.setFieldValue('f', 'NAME');
  const addOneBlock = freshBlock(workspace, 'stroke_add');
  connect(addOneBlock, 'A', varBlock(workspace, 'x'));
  connect(addOneBlock, 'B', numberBlock(workspace, 1));
  connect(letFnBlock, 'VALUE', lambdaBlock(workspace, 'x', addOneBlock));
  connect(letFnBlock, 'BODY', varBlock(workspace, 'f'));
  outcomes.push(
    await expectConsole(
      'let f = fun x → x + 1 in f, the function under its name',
      '= <function>',
    ),
  );

  workspace.clear();
  const applyAddBlock = freshBlock(workspace, 'stroke_add');
  connect(applyAddBlock, 'A', varBlock(workspace, 'x'));
  connect(applyAddBlock, 'B', numberBlock(workspace, 1));
  applyBlock(
    workspace,
    lambdaBlock(workspace, 'x', applyAddBlock),
    numberBlock(workspace, 41),
  );
  outcomes.push(
    await expectConsole('(fun x → x + 1) called with 41', '= 42'),
  );

  workspace.clear();
  const letApplyBlock = freshBlock(workspace, 'stroke_let');
  letApplyBlock.setFieldValue('f', 'NAME');
  const doubleBlock = freshBlock(workspace, 'stroke_multiply');
  connect(doubleBlock, 'A', varBlock(workspace, 'x'));
  connect(doubleBlock, 'B', numberBlock(workspace, 2));
  connect(letApplyBlock, 'VALUE', lambdaBlock(workspace, 'x', doubleBlock));
  connect(
    letApplyBlock,
    'BODY',
    applyBlock(workspace, varBlock(workspace, 'f'), numberBlock(workspace, 21)),
  );
  outcomes.push(
    await expectConsole(
      'let f = fun x → x × 2 in call f with 21, the function called under its name',
      '= 42',
    ),
  );

  workspace.clear();
  const mapDoubleBlock = freshBlock(workspace, 'stroke_multiply');
  connect(mapDoubleBlock, 'A', varBlock(workspace, 'x'));
  connect(mapDoubleBlock, 'B', numberBlock(workspace, 2));
  mapBlock(
    workspace,
    lambdaBlock(workspace, 'x', mapDoubleBlock),
    listBlock(workspace, [1, 2, 3]),
  );
  outcomes.push(
    await expectConsole('map (fun x → x × 2) over [1, 2, 3]', '= [2, 4, 6]'),
  );

  workspace.clear();
  const mapEmptyDoubleBlock = freshBlock(workspace, 'stroke_multiply');
  connect(mapEmptyDoubleBlock, 'A', varBlock(workspace, 'x'));
  connect(mapEmptyDoubleBlock, 'B', numberBlock(workspace, 2));
  mapBlock(
    workspace,
    lambdaBlock(workspace, 'x', mapEmptyDoubleBlock),
    listBlock(workspace, []),
  );
  outcomes.push(
    await expectConsole('map (fun x → x × 2) over the empty list', '= []'),
  );

  workspace.clear();
  const filterPredicateBody = freshBlock(workspace, 'stroke_compare');
  filterPredicateBody.setFieldValue('GT', 'OP');
  connect(filterPredicateBody, 'A', varBlock(workspace, 'x'));
  connect(filterPredicateBody, 'B', numberBlock(workspace, 1));
  filterBlock(
    workspace,
    lambdaBlock(workspace, 'x', filterPredicateBody),
    listBlock(workspace, [1, 2, 3]),
  );
  outcomes.push(
    await expectConsole('filter (fun x → x > 1) over [1, 2, 3]', '= [2, 3]'),
  );

  workspace.clear();
  const filterEmptyPredicateBody = freshBlock(workspace, 'stroke_compare');
  filterEmptyPredicateBody.setFieldValue('GT', 'OP');
  connect(filterEmptyPredicateBody, 'A', varBlock(workspace, 'x'));
  connect(filterEmptyPredicateBody, 'B', numberBlock(workspace, 1));
  filterBlock(
    workspace,
    lambdaBlock(workspace, 'x', filterEmptyPredicateBody),
    listBlock(workspace, []),
  );
  outcomes.push(
    await expectConsole('filter (fun x → x > 1) over the empty list', '= []'),
  );

  workspace.clear();
  foldBlock(
    workspace,
    addStepBlock(workspace),
    listBlock(workspace, [1, 2, 3]),
    numberBlock(workspace, 0),
  );
  outcomes.push(
    await expectConsole(
      'fold (fun a → fun x → a + x) over [1, 2, 3] from 0',
      '= 6',
    ),
  );

  workspace.clear();
  foldBlock(
    workspace,
    addStepBlock(workspace),
    listBlock(workspace, []),
    numberBlock(workspace, 5),
  );
  outcomes.push(
    await expectConsole('fold (fun a → fun x → a + x) over [] from 5', '= 5'),
  );

  workspace.clear();
  textBlock(workspace, 'hello');
  outcomes.push(await expectConsole('a text block on its own', '= hello'));

  workspace.clear();
  const letTextBlock = freshBlock(workspace, 'stroke_let');
  letTextBlock.setFieldValue('s', 'NAME');
  connect(letTextBlock, 'VALUE', textBlock(workspace, 'memo'));
  connect(letTextBlock, 'BODY', varBlock(workspace, 's'));
  outcomes.push(
    await expectConsole('let s = "memo" in s, the text under its name', '= memo'),
  );

  workspace.clear();
  const ifTrueBlock = freshBlock(workspace, 'stroke_if');
  connect(ifTrueBlock, 'COND', boolBlock(workspace, 'TRUE'));
  connect(ifTrueBlock, 'THEN', numberBlock(workspace, 1));
  connect(ifTrueBlock, 'ELSE', numberBlock(workspace, 2));
  outcomes.push(
    await expectConsole('if with a true block as its condition', '= 1'),
  );

  workspace.clear();
  const ifFalseBlock = freshBlock(workspace, 'stroke_if');
  connect(ifFalseBlock, 'COND', boolBlock(workspace, 'FALSE'));
  connect(ifFalseBlock, 'THEN', numberBlock(workspace, 1));
  connect(ifFalseBlock, 'ELSE', numberBlock(workspace, 2));
  outcomes.push(
    await expectConsole('if with a false block as its condition', '= 2'),
  );

  workspace.clear();
  ifCompareBlock(workspace, 'LT', 1, 2);
  outcomes.push(
    await expectConsole('if with 1 < 2 as its condition', '= 10'),
  );

  workspace.clear();
  ifCompareBlock(workspace, 'EQ', 2, 2);
  outcomes.push(
    await expectConsole('if with 2 = 2 as its condition', '= 10'),
  );

  workspace.clear();
  ifCompareBlock(workspace, 'LE', 3, 2);
  outcomes.push(
    await expectConsole('if with 3 ≤ 2 as its condition', '= 20'),
  );

  workspace.clear();
  ifLogicBlock(workspace, 'AND', 'TRUE', 'FALSE');
  outcomes.push(
    await expectConsole('if with true and false as its condition', '= 20'),
  );

  workspace.clear();
  ifLogicBlock(workspace, 'OR', 'FALSE', 'TRUE');
  outcomes.push(
    await expectConsole('if with false or true as its condition', '= 10'),
  );

  workspace.clear();
  ifNotBlock(workspace, boolBlock(workspace, 'FALSE'));
  outcomes.push(
    await expectConsole('if with not false as its condition', '= 10'),
  );

  workspace.clear();
  ifNotBlock(workspace, compareBlock(workspace, 'EQ', 1, 1));
  outcomes.push(
    await expectConsole('if with not (1 = 1) as its condition', '= 20'),
  );

  workspace.clear();
  shortCircuitBlock(workspace);
  outcomes.push(
    await expectConsole(
      'false and (1 / 0 = 0), answered without evaluating the right side',
      '= false',
    ),
  );

  workspace.clear();
  const ifBlock = freshBlock(workspace, 'stroke_if');
  connect(ifBlock, 'COND', numberBlock(workspace, 1));
  connect(ifBlock, 'THEN', numberBlock(workspace, 10));
  connect(ifBlock, 'ELSE', numberBlock(workspace, 20));
  outcomes.push(
    await expectConsole(
      'if with a number as its condition (a named refusal)',
      'Expected a KindBool but found a KindNumber.',
    ),
  );

  workspace.clear();
  varBlock(workspace, 'y');
  outcomes.push(
    await expectConsole(
      'a name with no binding (a named refusal)',
      'The name "y" has no value yet.',
    ),
  );

  // No block in the toolbox is unknown to the core, so the
  // unsupported-block refusal is exercised through the same
  // callback the glue uses, with a hand-written workspace.
  const callback = window.strokeOnWorkspaceChanged;
  if (callback === undefined) {
    throw new Error('The shell did not install window.strokeOnWorkspaceChanged.');
  }
  // The apply block's function input only accepts a function,
  // so the editor itself keeps a number out of it; the refusal
  // for calling a number is exercised through the callback too,
  // with a hand-written workspace the core must still refuse by
  // name if one ever arrives.
  callback(
    JSON.stringify({
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'stroke_apply',
            inputs: {
              FUN: {block: {type: 'stroke_number', fields: {NUM: 5}}},
              ARG: {block: {type: 'stroke_number', fields: {NUM: 41}}},
            },
          },
        ],
      },
    }),
  );
  outcomes.push(
    await expectConsole(
      'a number called as a function (a named refusal)',
      'Expected a KindFunction but found a KindNumber.',
    ),
  );

  callback(
    JSON.stringify({blocks: {languageVersion: 0, blocks: [{type: 'stroke_teleport'}]}}),
  );
  outcomes.push(
    await expectConsole(
      'unsupported block reported by name',
      'The block "stroke_teleport" is not part of Stroke yet.',
    ),
  );

  // Pictures (ADR 0017): a program whose value is a picture
  // shows "= <picture>" in the console, as every value does, and
  // the stage draws the picture itself as SVG - centred
  // coordinates, y up, the core's drawing order preserved. A
  // headless DOM cannot judge the drawing's look, but it can
  // judge the shapes, their order, their colors, and their
  // transforms, which is what the checks below read.
  //
  // The DOM checks wait for their condition (expectCondition),
  // not for the console: every picture program shows the same
  // console text, so the console cannot say which program the
  // stage is showing yet - only the drawing itself can.
  workspace.clear();
  circleBlock(workspace, 50);
  outcomes.push(await expectConsole('a circle block on its own', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the stage draws the circle',
      'one circle of radius 50, filled with the default color, Memo\'s teal',
      () =>
        stageShapes().length === 1 &&
        stageShapes()[0]?.tagName === 'circle' &&
        stageShapes()[0]?.getAttribute('r') === '50' &&
        stageShapes()[0]?.parentElement?.getAttribute('fill') === '#2AA198',
    ),
  );

  workspace.clear();
  overlayBlock(
    workspace,
    colorBlock(workspace, 'BLUE', rectangleBlock(workspace, 80, 50)),
    moveBlock(workspace, colorBlock(workspace, 'RED', circleBlock(workspace, 50)), 20, 30),
  );
  outcomes.push(
    await expectConsole(
      'a red circle moved onto a blue rectangle',
      '= <picture>',
    ),
  );
  outcomes.push(
    await expectCondition(
      'the composed drawing keeps its order, colors, and transform',
      'the blue rectangle (80 by 50) is drawn first; the red circle ' +
        'lands on top of it, moved by translate(20 -30) - the y axis ' +
        'flipped at the boundary, as the renderer documents',
      () => {
        const shapes = stageShapes();
        const rect = shapes.find((el) => el.tagName === 'rect');
        const circle = shapes.find((el) => el.tagName === 'circle');
        return (
          shapes.length === 2 &&
          shapes[0] === rect &&
          shapes[1] === circle &&
          rect?.getAttribute('width') === '80' &&
          rect?.getAttribute('height') === '50' &&
          rect?.parentElement?.getAttribute('fill') === '#3498DB' &&
          circle?.parentElement?.getAttribute('fill') === '#E74C3C' &&
          circle?.closest('g[transform]')?.getAttribute('transform') ===
            'translate(20 -30)'
        );
      },
    ),
  );

  // Colors are values (ADR 0018): a named color on its own is
  // a program whose answer is a color, shown by its name, and
  // a mixed color is a program too, shown as the hex it
  // resolves to. Painted on a shape, the mixed color reaches
  // the stage resolved - rounded and clamped by the core's
  // colorHex, the only place resolution happens.
  workspace.clear();
  namedColorBlock(workspace, 'TEAL');
  outcomes.push(await expectConsole('a named color on its own', '= Teal'));

  workspace.clear();
  rgbBlock(
    workspace,
    numberBlock(workspace, 64),
    numberBlock(workspace, 160),
    numberBlock(workspace, 200),
  );
  outcomes.push(await expectConsole('a mixed color on its own', '= #40A0C8'));

  workspace.clear();
  colorWithBlock(
    workspace,
    rgbBlock(
      workspace,
      numberBlock(workspace, 64),
      numberBlock(workspace, 160),
      numberBlock(workspace, 200),
    ),
    circleBlock(workspace, 50),
  );
  outcomes.push(
    await expectConsole('a circle painted in a mixed color', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'the mixed color reaches the stage resolved',
      'the circle is filled #40A0C8, the hex of 64, 160, 200',
      () =>
        stageShapes().length === 1 &&
        stageShapes()[0]?.parentElement?.getAttribute('fill') === '#40A0C8',
    ),
  );

  workspace.clear();
  colorWithBlock(
    workspace,
    rgbBlock(
      workspace,
      numberBlock(workspace, 300),
      numberBlock(workspace, 0),
      numberBlock(workspace, 0),
    ),
    circleBlock(workspace, 50),
  );
  outcomes.push(
    await expectConsole('a circle painted past the brightest red', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'a component past 255 is clamped at resolution',
      'the circle is filled #FF0000: 300 became 255 on the way to the ' +
        'stage, while the color value itself keeps the 300',
      () =>
        stageShapes().length === 1 &&
        stageShapes()[0]?.parentElement?.getAttribute('fill') === '#FF0000',
    ),
  );

  workspace.clear();
  colorWithBlock(
    workspace,
    rgbBlock(
      workspace,
      binaryBlock(workspace, 'stroke_add', 30, 34),
      numberBlock(workspace, 160),
      numberBlock(workspace, 200),
    ),
    circleBlock(workspace, 50),
  );
  outcomes.push(
    await expectConsole('a circle painted in a computed color', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'a computed component paints with the number it answers with',
      'the red component is 30 + 34 = 64, so the circle is filled #40A0C8',
      () =>
        stageShapes().length === 1 &&
        stageShapes()[0]?.parentElement?.getAttribute('fill') === '#40A0C8',
    ),
  );

  workspace.clear();
  rotateBlock(workspace, rectangleBlock(workspace, 80, 50), 45);
  outcomes.push(await expectConsole('a rectangle turned by 45 degrees', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'a counter-clockwise turn reaches the stage as rotate(-45)',
      'the core speaks counter-clockwise; the screen renderer negates',
      () =>
        stageShapes()[0]
          ?.closest('g[transform]')
          ?.getAttribute('transform') === 'rotate(-45)',
    ),
  );

  workspace.clear();
  scaleBlock(workspace, circleBlock(workspace, 50), 2);
  outcomes.push(await expectConsole('a circle scaled by 2', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'a scaling reaches the stage as scale(2)',
      'the factor is the transform, unchanged',
      () =>
        stageShapes()[0]
          ?.closest('g[transform]')
          ?.getAttribute('transform') === 'scale(2)',
    ),
  );

  // The second wave of shapes (ADR 0019): a line is stroked,
  // a triangle is a filled polygon, and a text picture is the
  // words themselves on stage. The line's end point and the
  // triangle's corners are y-flipped at the boundary like
  // everything else; the text is not flipped at all - its
  // glyphs must read the right way round, so no scale with a
  // negative factor may appear anywhere in its drawing.
  workspace.clear();
  lineBlock(workspace, 50, 50);
  outcomes.push(await expectConsole('a line block on its own', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the stage draws the line, stroked in the default color',
      'a line from (0, 0) to (50, -50) on screen - the y of the end ' +
        'point flipped - stroked #2AA198 at width 3 with round caps',
      () => {
        const line = stagePicture()?.querySelector('line');
        return (
          line !== null &&
          line !== undefined &&
          line.getAttribute('x1') === '0' &&
          line.getAttribute('y1') === '0' &&
          line.getAttribute('x2') === '50' &&
          line.getAttribute('y2') === '-50' &&
          line.getAttribute('stroke') === '#2AA198' &&
          line.getAttribute('stroke-width') === '3' &&
          line.getAttribute('stroke-linecap') === 'round'
        );
      },
    ),
  );

  workspace.clear();
  colorBlock(workspace, 'RED', lineBlock(workspace, 50, 50));
  outcomes.push(await expectConsole('a red line', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'a color paints a line\'s stroke, not a fill',
      'the line is stroked #E74C3C, the red of the palette',
      () =>
        stagePicture()?.querySelector('line')?.getAttribute('stroke') ===
        '#E74C3C',
    ),
  );

  workspace.clear();
  triangleBlock(workspace, 60, 50);
  outcomes.push(await expectConsole('a triangle block on its own', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the stage draws the triangle as a polygon',
      'points -30,25 30,25 0,-25: the base centred on the origin, ' +
        'the apex up - its y flipped to -25 on screen',
      () =>
        stagePicture()?.querySelector('polygon')?.getAttribute('points') ===
        '-30,25 30,25 0,-25',
    ),
  );

  workspace.clear();
  colorBlock(workspace, 'BLUE', textPictureBlock(workspace, 'hello'));
  outcomes.push(await expectConsole('a text picture', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the stage draws the words, filled, centred, and the right way round',
      'a text element reading hello, filled #3498DB, anchored at its ' +
        'centre at 16 units, and no flipped transform anywhere in ' +
        'the drawing that could mirror the glyphs',
      () => {
        const svg = stagePicture();
        const words = svg?.querySelector('text');
        return (
          words !== null &&
          words !== undefined &&
          words.textContent === 'hello' &&
          words.getAttribute('fill') === '#3498DB' &&
          words.getAttribute('text-anchor') === 'middle' &&
          words.getAttribute('dominant-baseline') === 'central' &&
          words.getAttribute('font-size') === '16' &&
          svg?.querySelector('[transform*="-1"]') === null
        );
      },
    ),
  );

  workspace.clear();
  freshBlock(workspace, 'stroke_blank');
  outcomes.push(await expectConsole('a blank block on its own', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the blank picture draws nothing',
      'the stage holds a picture svg with no shapes in it',
      () => stagePicture() !== null && stageShapes().length === 0,
    ),
  );

  workspace.clear();
  freshBlock(workspace, 'stroke_memo');
  outcomes.push(await expectConsole('a memo block on its own', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'Memo himself is a drawable picture',
      'the memo leaf draws the shell artwork: a group holding his ' +
        'light-teal shell circle',
      () =>
        stagePicture()?.querySelector('g.memo circle[fill="#3FBFB2"]') != null,
    ),
  );

  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('a number program again', '= 3'));
  outcomes.push(
    await expectCondition(
      'a non-picture value draws no picture',
      'the stage holds no picture svg for a number; the console alone reports it',
      () => stagePicture() === null,
    ),
  );

  // A picture socket only accepts pictures in the editor, so a
  // number overlaid on a circle is exercised through the
  // callback, with a hand-written workspace the core must still
  // refuse by name.
  callback(
    JSON.stringify({
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'stroke_overlay',
            inputs: {
              FIRST: {block: {type: 'stroke_number', fields: {NUM: 5}}},
              SECOND: {
                block: {
                  type: 'stroke_circle',
                  inputs: {
                    RADIUS: {block: {type: 'stroke_number', fields: {NUM: 50}}},
                  },
                },
              },
            },
          },
        ],
      },
    }),
  );
  outcomes.push(
    await expectConsole(
      'a number overlaid on a circle (a named refusal)',
      'Expected a KindPicture but found a KindNumber.',
    ),
  );

  // Sound (ADR 0020): a program whose value is a sound shows
  // "= <sound: N beats>" in the console, like every value, and
  // the stage offers a Play control for it. jsdom cannot hear -
  // it has no Web Audio - so these checks assert at the data
  // boundary, as the task of this harness always is: the
  // recorder below stands in for the glue's audio layer at
  // window.strokePlaySound, and the performance JSON the shell
  // hands over on a press must be exactly the flattened
  // performance of the program on the workspace. The DOM
  // checks wait for their condition, not the console, for the
  // picture checks' reason: consecutive sound programs can
  // show the same console text, so only the stage itself says
  // which program it is offering.
  const playedPerformances: string[] = [];
  window.strokePlaySound = (eventsJson: string): void => {
    playedPerformances.push(eventsJson);
  };
  // A recorded performance, parsed and re-serialized, so the
  // comparison is of the data - events, numbers, and all - and
  // not of the JSON text's spacing.
  const playedEvents = (index: number): string =>
    JSON.stringify(JSON.parse(playedPerformances[index] ?? 'null'));

  workspace.clear();
  noteBlock(workspace, 60, 1);
  outcomes.push(
    await expectConsole('a note block on its own', '= <sound: 1 beat>'),
  );
  outcomes.push(
    await expectCondition(
      'the stage offers a Play control for a sound value',
      'a .play-sound button stands in the stage, labelled Play',
      () =>
        playControl() !== null &&
        (playControl()?.textContent ?? '').includes('Play'),
    ),
  );

  workspace.clear();
  sequenceBlock(workspace, noteBlock(workspace, 60, 1), noteBlock(workspace, 62, 2));
  outcomes.push(
    await expectConsole('a melody of two notes in sequence', '= <sound: 3 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'pressing Play hands the melody\'s performance to the audio layer',
      'one performance: note 60 for 1 beat at 0, then note 62 for ' +
        '2 beats starting at 1 - the sequence\'s flattening, exactly',
      () =>
        playedPerformances.length === 1 &&
        playedEvents(0) ===
          JSON.stringify([
            {start: 0, pitch: 60, beats: 1},
            {start: 1, pitch: 62, beats: 2},
          ]),
    ),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'pressing Play again hands the performance over again',
      'a second, identical performance arrives: the restart is a ' +
        'fresh playing of the same value, not a continuation',
      () =>
        playedPerformances.length === 2 && playedEvents(1) === playedEvents(0),
    ),
  );

  workspace.clear();
  sequenceBlock(workspace, restBlock(workspace, 1), noteBlock(workspace, 60, 1));
  outcomes.push(
    await expectConsole('a rest, then a note', '= <sound: 2 beats>'),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the rest moves the note\'s start in the performance',
      'the one event starts at beat 1: the rest is time in the ' +
        'performance, not an event in it',
      () =>
        playedPerformances.length === 3 &&
        playedEvents(2) === JSON.stringify([{start: 1, pitch: 60, beats: 1}]),
    ),
  );

  workspace.clear();
  togetherBlock(workspace, noteBlock(workspace, 60, 2), noteBlock(workspace, 67, 1));
  outcomes.push(
    await expectConsole('two notes played together', '= <sound: 2 beats>'),
  );

  workspace.clear();
  transposeBlock(workspace, noteBlock(workspace, 60, 1), 12);
  outcomes.push(
    await expectConsole(
      'a note transposed by twelve semitones',
      '= <sound: 1 beat>',
    ),
  );
  playControl()?.click();
  outcomes.push(
    await expectCondition(
      'the transposition reaches the performance as pitch 72',
      'the one event is note 72 for 1 beat at 0 - an octave above ' +
        'the written 60',
      () =>
        playedPerformances.length === 4 &&
        playedEvents(3) === JSON.stringify([{start: 0, pitch: 72, beats: 1}]),
    ),
  );

  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('a number program after the sounds', '= 3'));
  outcomes.push(
    await expectCondition(
      'a non-sound value offers no Play control',
      'the stage holds no .play-sound for a number; there is nothing to hear',
      () => playControl() === null,
    ),
  );

  workspace.clear();
  circleBlock(workspace, 50);
  outcomes.push(
    await expectConsole('a picture program after the sounds', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'a picture offers no Play control either',
      'the stage holds no .play-sound for a picture',
      () => playControl() === null,
    ),
  );

  // The category strip (docs/spec/homage.md): each
  // category is its colour as a filled circle with a glyph
  // inside and its name under it, and the selected category's
  // row is painted with that same colour. Two of Blockly's own
  // category rules work against this, and style.css answers
  // both: its icon span is an expand-arrow slot - a 16px sprite
  // box with visibility: hidden, shown only for collapsible
  // categories - and its row height is fixed at 22px, one line
  // of text, so a taller row's content overflows the background
  // the selection paints. A headless DOM cannot judge pixels,
  // but it can judge the cascade the browser will settle on:
  // the icon computed visible and coloured, the row's height
  // left to its content, and the selected row carrying the
  // selection class with its own category's colour.
  const categoryRows = Array.from(
    document.querySelectorAll('.blocklyToolboxCategory'),
  );
  const rowIcon = (row: Element): Element | null =>
    row.querySelector('.blocklyToolboxCategoryIcon');
  const computed = (el: Element, property: string): string =>
    window.getComputedStyle(el).getPropertyValue(property);
  const isColoured = (el: Element): boolean => {
    const colour = computed(el, 'background-color');
    return colour !== 'transparent' && colour !== 'rgba(0, 0, 0, 0)';
  };
  outcomes.push(
    checkNow(
      'the toolbox lists the eight categories',
      categoryRows.length === 8,
      'eight category rows stand in the strip',
    ),
  );
  outcomes.push(
    checkNow(
      'every category row shows its circle',
      categoryRows.every((row) => {
        const icon = rowIcon(row);
        return (
          icon !== null &&
          icon.querySelector('svg') !== null &&
          computed(icon, 'visibility') === 'visible' &&
          isColoured(icon)
        );
      }),
      'each row has an icon holding a glyph, computed visible, ' +
        'filled with the category colour',
    ),
  );
  outcomes.push(
    checkNow(
      'category rows size to their content',
      categoryRows.every((row) => computed(row, 'height') === 'auto'),
      "no row keeps Blockly's fixed 22px height; each row's box " +
        'grows around its circle and label',
    ),
  );
  const selectedRows = categoryRows.filter((row) =>
    row.classList.contains('blocklyToolboxSelected'),
  );
  const selectedRow = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const selectedIcon =
    selectedRow === undefined ? null : rowIcon(selectedRow);
  outcomes.push(
    checkNow(
      'the selected row is painted with its category colour',
      selectedRow !== undefined &&
        selectedIcon !== null &&
        isColoured(selectedRow) &&
        computed(selectedRow, 'background-color') ===
          computed(selectedIcon, 'background-color'),
      'exactly one row carries the selection class, painted ' +
        'with the same colour its circle wears',
    ),
  );

  // The narrow layout (docs/spec/homage.md): the same
  // editor under a viewport at most 720px wide, driven through
  // the fake matchMedia installed above. The stage strip and the
  // sheet's look are the stylesheet's, which jsdom cannot judge;
  // what it can judge is the behaviour the glue switches: the
  // standing palette hides, the Blocks button the glue adds opens
  // the palette as a sheet, the backdrop and a dragged-out block
  // close it, and the program survives every switch because the
  // workspace is never re-injected.
  const blocksButton = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#blocks-button');
  const paletteBackdrop = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#palette-backdrop');
  const toolboxIsShown = (): boolean => {
    const div = document.querySelector<HTMLElement>('.blocklyToolbox');
    return div !== null && div.style.display !== 'none';
  };
  const flyoutIsShown = (): boolean =>
    workspace.getFlyout()?.isVisible() === true;

  outcomes.push(
    checkNow(
      'the glue adds the narrow layout furniture',
      blocksButton() !== null && paletteBackdrop() !== null,
      'a #blocks-button and a #palette-backdrop exist beside the workspace',
    ),
  );

  // A program whose survival the switches below are checked
  // against.
  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('a program before the switches', '= 3'));

  setNarrowViewport(true);
  outcomes.push(
    await expectCondition(
      'a narrow viewport hides the standing palette',
      'the toolbox and its flyout are hidden',
      () => !toolboxIsShown() && !flyoutIsShown(),
    ),
  );
  outcomes.push(
    await expectConsole(
      'the program survives entering the narrow layout',
      '= 3',
    ),
  );
  outcomes.push(
    checkNow(
      'the backdrop starts hidden with the sheet closed',
      paletteBackdrop()?.hidden === true,
      'the backdrop is hidden while the sheet is closed',
    ),
  );

  blocksButton()?.click();
  outcomes.push(
    await expectCondition(
      'the Blocks button opens the palette as a sheet',
      'the toolbox and its flyout are shown over the workspace',
      () => toolboxIsShown() && flyoutIsShown(),
    ),
  );
  outcomes.push(
    checkNow(
      'the open sheet shows its backdrop and renames the button',
      paletteBackdrop()?.hidden === false &&
        blocksButton()?.textContent === 'Close' &&
        blocksButton()?.getAttribute('aria-expanded') === 'true',
      'the backdrop is shown, the button reads Close, aria-expanded is true',
    ),
  );

  paletteBackdrop()?.click();
  outcomes.push(
    await expectCondition(
      'tapping the backdrop closes the sheet',
      'the toolbox and its flyout are hidden again',
      () => !toolboxIsShown() && !flyoutIsShown(),
    ),
  );
  outcomes.push(
    checkNow(
      'the closed sheet restores the button',
      blocksButton()?.textContent === 'Blocks' &&
        blocksButton()?.getAttribute('aria-expanded') === 'false',
      'the button reads Blocks, aria-expanded is false',
    ),
  );

  // A block dragged out of the sheet: assembled by API, as every
  // program here is, and assembling it fires the same
  // block-create event a drag out of the flyout fires - which is
  // the signal the glue closes the sheet on. The workspace is
  // cleared first so the new program stands alone; clearing
  // fires deletions, not creations, so the sheet stays open for
  // the drag itself.
  blocksButton()?.click();
  outcomes.push(
    await expectCondition(
      'the sheet reopens for the drag',
      'the toolbox and its flyout are shown again',
      () => toolboxIsShown() && flyoutIsShown(),
    ),
  );
  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 4, 5);
  outcomes.push(
    await expectCondition(
      'a block dragged out of the sheet closes it',
      'the toolbox and its flyout are hidden after the block lands',
      () => !toolboxIsShown() && !flyoutIsShown(),
    ),
  );
  outcomes.push(
    await expectConsole('the dragged-out program evaluates', '= 9'),
  );

  setNarrowViewport(false);
  outcomes.push(
    await expectCondition(
      'widening restores the standing palette',
      'the toolbox and its flyout are shown, palette standing',
      () => toolboxIsShown() && flyoutIsShown(),
    ),
  );
  outcomes.push(
    await expectConsole(
      'the program survives the switch back to wide',
      '= 9',
    ),
  );
  outcomes.push(
    checkNow(
      'the switches never re-injected the editor',
      window.strokeWorkspace === workspace &&
        workspace.getAllBlocks(false).length === 3,
      'the workspace is the same object, still holding the program',
    ),
  );

  if (pageErrors.length > 0) {
    console.log(`Page errors observed (informational): ${pageErrors.length}`);
    for (const message of pageErrors.slice(0, 5)) console.log(`  ${message}`);
  }

  window.close();
  const failures = outcomes.filter((passed) => !passed).length;
  if (failures > 0) {
    console.log(`${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log('All end-to-end checks passed.');
}

main().catch((error: unknown) => {
  console.log(`FAIL harness: ${messageOf(error)}`);
  if (pageErrors.length > 0) {
    for (const message of pageErrors.slice(0, 5)) {
      console.log(`  page error: ${message}`);
    }
  }
  process.exit(1);
});
