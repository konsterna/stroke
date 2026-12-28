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
// The harness is split by area: this module is the shared
// plumbing every area stands on - the page and its faked
// browser APIs, the check primitives, and the block builders.
// The checks themselves live in the per-area modules
// (shell.mts, blocks.mts, pictures.mts, sound.mts,
// projects.mts, activities.mts); run.mts is the runner that
// opens the page and calls them in order.

import {JSDOM, VirtualConsole} from 'jsdom';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import type {BlockSvg, Connection, WorkspaceSvg} from 'blockly';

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
// One listener set per opened page: the harness opens the page
// twice (see openPage), and a flip of the fake viewport is a
// fact about the first page's window - the second page is a
// reload, closed again before any flipping happens.
const pageMediaListeners: Array<Set<MediaChangeListener>> = [];
let viewportIsNarrow = false;

function fakeMatchMedia(
  listeners: Set<MediaChangeListener>,
  query: string,
): {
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
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
    addListener: (listener) => {
      listeners.add(listener);
    },
    removeListener: (listener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => false,
  };
}

// Flip the fake viewport across the breakpoint, notifying the
// listeners the first page registered, as a browser would on a
// resize or a rotation.
export function setNarrowViewport(narrow: boolean): void {
  viewportIsNarrow = narrow;
  for (const listener of pageMediaListeners[0] ?? []) {
    listener({matches: narrow, media: narrowMediaQuery});
  }
}

// Three more browser APIs jsdom answers too weakly, faked the
// same way as matchMedia above, for the project-file checks
// (ADR 0021):
//
// - localStorage: jsdom refuses it for the harness's file://
//   origin ("not available for opaque origins"), so the fake
//   below is an in-memory store. It is backed by one Map shared
//   by every page the harness opens, which is what makes the
//   reload check possible: a second page over the same Map is
//   the same browser's storage, reopened.
// - confirm: jsdom's is unimplemented and answers undefined;
//   the fake answers the variable below, which the New checks
//   set to yes or no as a learner at the dialog would.
// - alert: jsdom's is unimplemented; the fake records every
//   message it is shown, in order, so the load-refusal checks
//   can read exactly what a learner would be told, and count
//   how many times they were told it.
// - URL.createObjectURL: jsdom has none; the fake records the
//   blob it is handed, so the download check can read the exact
//   bytes the glue offered the browser, and answers a harmless
//   URL for the anchor the glue clicks.
export const harnessStorageData = new Map<string, string>();
let harnessConfirmAnswer = true;

// The New checks answer the confirm dialog the way a learner
// would; the fake above reads the variable, so the areas set
// it through this function rather than reaching for it.
export function setHarnessConfirmAnswer(answer: boolean): void {
  harnessConfirmAnswer = answer;
}

// Every alert the page has shown, in the order it showed
// them, recorded by the fake below: the refusal checks read
// this the way a learner reads the dialog.
export const harnessAlerts: string[] = [];
export const downloadedBlobs: Blob[] = [];

function fakeLocalStorage(): Storage {
  return {
    get length() {
      return harnessStorageData.size;
    },
    clear: () => {
      harnessStorageData.clear();
    },
    getItem: (key: string) => harnessStorageData.get(key) ?? null,
    key: (index: number) =>
      Array.from(harnessStorageData.keys())[index] ?? null,
    removeItem: (key: string) => {
      harnessStorageData.delete(key);
    },
    setItem: (key: string, value: string) => {
      harnessStorageData.set(key, value);
    },
  };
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
export const pageErrors: string[] = [];
virtualConsole.on('jsdomError', (error) => {
  pageErrors.push(error.message);
});
virtualConsole.on('error', (message) => {
  pageErrors.push(String(message));
});

// Open the assembled site in a fresh page. The harness opens
// the page twice: once for the checks themselves, and once
// more over the same fake storage, which is what a reload is -
// the same browser, the same store, a new page (ADR 0021).
export function openPage(): JSDOM {
  return new JSDOM(html, {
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
      // own, narrower than the DOM type's. Each page gets its own
      // listener set, so the second page's glue cannot hear the
      // first page's viewport flips.
      const mediaListeners = new Set<MediaChangeListener>();
      pageMediaListeners.push(mediaListeners);
      Object.assign(window, {
        matchMedia: (query: string) => fakeMatchMedia(mediaListeners, query),
      });
      // The project-file fakes above, installed the same way:
      // the storage as an own property (jsdom's own localStorage
      // is a throwing getter for this origin), the confirm and
      // the alert as shadowing own properties, and the
      // object-URL pair as statics on the page's URL
      // constructor.
      Object.defineProperty(window, 'localStorage', {
        value: fakeLocalStorage(),
        configurable: true,
      });
      Object.assign(window, {
        confirm: () => harnessConfirmAnswer,
        alert: (message: string) => {
          harnessAlerts.push(message);
        },
      });
      Object.assign(window.URL, {
        createObjectURL: (blob: Blob) => {
          downloadedBlobs.push(blob);
          return 'blob:harness-download';
        },
        revokeObjectURL: () => undefined,
      });
    },
  });
}

const dom = openPage();

export const {window} = dom;
export const {document} = window;

export const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export async function waitFor(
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

export const consoleText = (): string | null => {
  const el = document.querySelector('#console');
  return el === null ? null : el.textContent;
};

export async function expectConsole(step: string, expected: string): Promise<boolean> {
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

// An alert the page should show: the load refusals are
// answered with the browser's alert dialog, Scratch's way
// (issue #43) - a learner who just picked a file is looking
// at the dialog, not at the console pane. The check waits for
// exactly one new alert since it began, reading exactly the
// expected words. Exactly one matters: a refusal is one
// dialog, not a chorus - and a short settle after the first
// arrival keeps the count honest rather than first-arrival
// only.
export async function expectAlert(
  step: string,
  expected: string,
): Promise<boolean> {
  const before = harnessAlerts.length;
  try {
    await waitFor(step, () => harnessAlerts.length > before);
    await sleep(250);
    const fresh = harnessAlerts.slice(before);
    if (fresh.length === 1 && fresh[0] === expected) {
      console.log(`PASS ${step}: one alert shows ${JSON.stringify(expected)}`);
      return true;
    }
    console.log(
      `FAIL ${step}: expected exactly one alert ${JSON.stringify(expected)}, ` +
        `saw ${fresh.length}: ${JSON.stringify(fresh)}`,
    );
    return false;
  } catch {
    console.log(
      `FAIL ${step}: expected an alert ${JSON.stringify(expected)}, none arrived`,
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
export async function expectCondition(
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
export function checkNow(step: string, ok: boolean, detail: string): boolean {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${step}: ${detail}`);
  return ok;
}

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
// change a real pick fires. jsdom has no file dialog, so the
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
// picture's coordinates - rather than a pixel jsdom cannot
// place on a stage it cannot lay out. The shell installs the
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
