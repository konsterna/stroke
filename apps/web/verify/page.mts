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
// The harness is split by area, and then by kind. This
// module is the page: the assembled site opened in jsdom,
// the browser APIs faked around it, and the check primitives
// every area asserts with. The block builders live in
// builders.mts, and harness.mts re-exports both halves, so
// the per-area modules (shell.mts, blocks.mts, pictures.mts,
// sound.mts, projects.mts, activities.mts, examples.mts)
// import one shared surface, as they always have; run.mts is
// the runner that calls them in order.
import {JSDOM, VirtualConsole} from 'jsdom';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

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

