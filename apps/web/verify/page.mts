// Headless end-to-end verification of the assembled site
// (apps/web/out/, produced by build-site.sh), in a real
// browser: the harness drives Chromium through Playwright
// (ADR 0028, superseding the jsdom harness of ADR 0011).
//
// This is a verification harness, not part of the product: the
// driver (run.mts, a Node program) serves the real static site
// and this suite to one origin, opens the site in Chromium,
// and injects the suite as a module script. The suite builds
// small programs out of real blocks in the injected workspace
// and checks what the stage console shows after each one. It
// proves the whole wire - blocks -> workspace JSON -> Haskell
// parse -> evaluate -> console - works in the assembled site,
// in the same kind of browser a learner opens.
//
// TypeScript under the project's strictest configuration
// (apps/web/tsconfig.json, ADR 0011), transpiled by the driver
// (only erasable syntax appears here, as before). The window
// it drives is the page's own; the two Stroke properties on
// it are the FFI surface declared in
// apps/web/types/stroke-globals.d.ts.
//
// The harness is split by area, and then by kind. This
// module is the page: the real page the driver opened, the
// few browser APIs the harness still records at their
// boundary, and the check primitives every area asserts
// with. The block builders live in builders.mts, and
// harness.mts re-exports both halves, so the per-area modules
// (shell.mts, blocks.mts, pictures.mts, sound.mts,
// projects.mts, activities.mts, examples.mts) import one
// shared surface, as they always have; suite.mts is the
// in-page runner that calls them in order, and run.mts is
// the driver around it.

// The bridge the driver installs before any site script runs
// (an init script) and the functions it exposes from Node.
// The recorders below are the observation points the checks
// read; they are installed in-page because that is where the
// glue calls them, and a real browser's own dialogs cannot be
// read back at all - the same reasoning that faked them under
// jsdom, kept deliberately (ADR 0028).
interface StrokeHarnessBridge {
  alerts: string[];
  blobs: Blob[];
  confirmAnswer: boolean;
  pageErrors: string[];
  files: {
    names: string[];
    texts: Record<string, string>;
  };
}

interface StrokeDriver {
  setNarrow: (narrow: boolean) => Promise<void>;
  reloadFacts: () => Promise<{
    consoleText: string | null;
    blockCount: number;
    highContrastRoot: boolean;
    storedColorMode: string | null;
    turboMode: boolean;
    storedLanguage: string | null;
    settingsButtonText: string | null;
  }>;
  finish: (failures: number) => Promise<void>;
}

const bridge = (
  window as unknown as {__strokeHarness: StrokeHarnessBridge}
).__strokeHarness;

const driver = window as unknown as {
  __strokeSetNarrow: StrokeDriver['setNarrow'];
  __strokeReloadFacts: StrokeDriver['reloadFacts'];
  __strokeFinish: StrokeDriver['finish'];
};

// The page's own window and document: the suite runs in the
// page, so there is nothing to unwrap.
const pageWindow = window;
const pageDocument = window.document;
export {pageWindow as window, pageDocument as document};

// Every alert the page has shown, in the order it showed
// them, recorded by the bridge: the refusal checks read this
// the way a learner reads the dialog.
export const harnessAlerts: string[] = bridge.alerts;

// Every blob the glue handed to URL.createObjectURL, in
// order: the download check reads the exact bytes the glue
// offered the browser.
export const downloadedBlobs: Blob[] = bridge.blobs;

// Page errors the bridge observed, informational only (the
// runner prints them at the end; no check stands on them).
export const pageErrors: string[] = bridge.pageErrors;

// The New checks answer the confirm dialog the way a learner
// would; the bridge's confirm reads this variable, so the
// areas set it through this function rather than reaching
// for it.
export function setHarnessConfirmAnswer(answer: boolean): void {
  bridge.confirmAnswer = answer;
}

// The browser's own storage, under the harness's old name:
// the project checks read the autosave the glue wrote, and
// the real localStorage of the driver's origin is exactly
// the store a learner's browser keeps. Only the reads and
// writes the checks use are offered, over the real thing.
export const harnessStorageData = {
  get: (key: string): string | undefined =>
    window.localStorage.getItem(key) ?? undefined,
  set: (key: string, value: string): void => {
    window.localStorage.setItem(key, value);
  },
  delete: (key: string): void => {
    window.localStorage.removeItem(key);
  },
  clear: (): void => {
    window.localStorage.clear();
  },
};

// The sample projects, served by the driver from the
// repository's examples/ folder: the checks read the files
// from here rather than from copies kept in the harness, as
// they always have - the folder's listing is itself a check.
export function sampleFileNames(): string[] {
  return bridge.files.names;
}

export function sampleFileText(name: string): string {
  const text = bridge.files.texts[name];
  if (text === undefined) {
    throw new Error(`The driver did not serve the sample ${name}.`);
  }
  return text;
}

// Flip the viewport across the narrow breakpoint, through
// the driver: a real resize, so the page's own matchMedia
// answers and its change listeners fire, as a browser honours
// on a resize or a rotation. The query the glue asks is its
// own (site/glue.ts, NARROW_MAX_WIDTH_PX, and the Clay
// stylesheet's media query, ADR 0014); the driver's two
// widths stand on either side of it.
export async function setNarrowViewport(narrow: boolean): Promise<void> {
  await driver.__strokeSetNarrow(narrow);
}

// A reload, staged by the driver as a second page in the
// same browser context - the same store, a new page (ADR
// 0021). The driver opens it, waits for its console to
// settle, counts its blocks, and closes it; what comes back
// is what the reload check asserts on.
export async function reloadFacts(): Promise<{
  consoleText: string | null;
  blockCount: number;
  highContrastRoot: boolean;
  storedColorMode: string | null;
  turboMode: boolean;
  storedLanguage: string | null;
  settingsButtonText: string | null;
}> {
  return driver.__strokeReloadFacts();
}

// The suite's verdict, handed to the driver, which exits
// with it.
export async function finishSuite(failures: number): Promise<void> {
  await driver.__strokeFinish(failures);
}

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
