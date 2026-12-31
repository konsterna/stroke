// The driver of the verify harness (ADR 0028): a Node
// program that opens the assembled site (apps/web/out/,
// produced by build-site.sh) in a real Chromium through
// Playwright, injects the check suite into the page, and
// exits with the suite's verdict.
//
// This file is the imperative shell of the harness; the
// checks themselves live in the page (suite.mts and the
// per-area modules it calls), written against the page's own
// window and document, as a learner's browser offers them.
// The driver serves three things from one origin on
// 127.0.0.1: the assembled site, the transpiled suite under
// /__verify__/, and - in place of the site's own
// build-info.js - the known build stamp the toolbar check
// asserts on, the same contract the jsdom harness kept by
// overwriting the file, kept here without touching out/.
//
// Before any site script runs, an init script installs the
// harness bridge on the page (window.__strokeHarness): the
// recorders for the three browser boundaries a real browser
// will not let a page read back - the alert dialog's words,
// the confirm dialog's answer, and the blobs handed to
// URL.createObjectURL - a collector for page errors, and the
// sample projects' texts, read from the repository's
// examples/ folder so the checks read the files on disk, as
// they always have. Three functions are exposed from Node
// for the things only the driver can do: resizing the
// viewport across the narrow breakpoint, opening a second
// page over the same store for the reload check, and
// receiving the suite's verdict.
//
// TypeScript under the project's strictest configuration
// (ADR 0011), executed directly by Node's type stripping -
// which is why only erasable syntax appears here.
//
// Run from apps/web, after ./build-site.sh:
//   node verify/run.mts        (or: pnpm verify)

import {createServer} from 'node:http';
import {mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname, extname, join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const verifyDir = dirname(fileURLToPath(import.meta.url));
const siteDir = join(verifyDir, '..', 'out');
const examplesDir = join(verifyDir, '..', '..', '..', 'examples');

// The build stamp (ADR 0016), as the jsdom harness served
// it: a version and hash no real build would have, so the
// toolbar check can assert the exact string the shell
// renders from it.
const fakeBuildInfo =
  'window.strokeBuildInfo = {version: "0.2.0", hash: "cafe123"};\n';

// Strip the types from the suite (every verify module but
// this driver) into plain ES modules the page can load,
// rewriting the .mts specifiers the modules import each
// other by - the specifiers Node's type stripping resolves
// here - to the .js names the stripped files carry. Only
// erasable syntax appears in the suite (the base tsconfig's
// erasableSyntaxOnly), and Node's stripper is exactly that
// operation; it refuses anything more, which keeps the
// convention honest. (The typescript package itself is the
// native port in this workspace and offers no programmatic
// transpiler to call.)
function transpileSuite(): string {
  const scratch = mkdtempSync(join(tmpdir(), 'stroke-verify-'));
  for (const name of readdirSync(verifyDir)) {
    if (!name.endsWith('.mts') || name === 'run.mts') continue;
    const source = readFileSync(join(verifyDir, name), 'utf8');
    const stripped = stripTypeScriptTypes(source);
    const rewritten = stripped
      .split('\n')
      .map((line: string) =>
        line.includes("from '") || line.startsWith("import '")
          ? line.replaceAll(".mts'", ".js'")
          : line,
      )
      .join('\n');
    writeFileSync(join(scratch, name.replace(/\.mts$/, '.js')), rewritten);
  }
  return scratch;
}

// The sample projects, read from disk: the listing (the
// .stroke.json names, sorted, as the folder check expects)
// and each file's text.
function sampleFiles(): {names: string[]; texts: Record<string, string>} {
  const names = readdirSync(examplesDir)
    .filter((name) => name.endsWith('.stroke.json'))
    .sort();
  const texts: Record<string, string> = {};
  for (const name of names) {
    texts[name] = readFileSync(join(examplesDir, name), 'utf8');
  }
  return {names, texts};
}

const contentTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
};

// The one input this server does not control is the request
// path: confine what it names to the directory it is served
// from. A '..' segment is refused outright, and the resolved
// path must stay under the resolved root - a request can
// name a file of the site or the suite, and nothing else
// (CodeQL's js/path-injection, found on PR #78).
function confinedPath(base: string, relative: string): string | null {
  const segments = relative
    .split('/')
    .filter((segment) => segment !== '' && segment !== '.');
  if (segments.some((segment) => segment === '..')) return null;
  const root = resolve(base);
  const target = resolve(root, ...segments);
  return target === root || target.startsWith(root + sep) ? target : null;
}

function serve(suiteDir: string): Promise<{origin: string; close: () => void}> {
  const server = createServer((request, response) => {
    const rawPath = (request.url ?? '/').split('?')[0] ?? '/';
    let path = rawPath;
    try {
      path = decodeURIComponent(rawPath);
    } catch {
      response.writeHead(400);
      response.end('unreadable path');
      return;
    }
    try {
      if (path === '/build-info.js') {
        response.writeHead(200, {'content-type': 'text/javascript'});
        response.end(fakeBuildInfo);
        return;
      }
      const isSuite = path.startsWith('/__verify__/');
      const base = isSuite ? suiteDir : siteDir;
      const relative = isSuite
        ? path.slice('/__verify__/'.length)
        : path === '/'
          ? 'index.html'
          : path.slice(1);
      const target = confinedPath(base, relative);
      if (target === null) {
        response.writeHead(404);
        response.end('not found');
        return;
      }
      const body = readFileSync(target);
      response.writeHead(200, {
        'content-type':
          contentTypes[extname(target)] ?? 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port =
        typeof address === 'object' && address !== null ? address.port : 0;
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () => server.close(),
      });
    });
  });
}

async function main(): Promise<void> {
  const suiteDir = transpileSuite();
  const {origin, close} = await serve(suiteDir);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: {width: 1280, height: 900},
  });

  // The bridge, installed before any site script on every
  // page of this context. The recorders stand where the glue
  // calls the browser: alert's words, confirm's answer, and
  // the blobs offered to createObjectURL (which answers a
  // real, harmless object URL for the anchor the glue
  // clicks, so nothing navigates).
  await context.addInitScript((files: {names: string[]; texts: Record<string, string>}) => {
    const harness = {
      alerts: [] as string[],
      blobs: [] as Blob[],
      confirmAnswer: true,
      pageErrors: [] as string[],
      files,
    };
    Object.defineProperty(window, '__strokeHarness', {
      value: harness,
      configurable: true,
    });
    window.addEventListener('error', (event) => {
      harness.pageErrors.push(String(event.message));
    });
    window.alert = (message?: unknown) => {
      harness.alerts.push(String(message));
    };
    window.confirm = () => harness.confirmAnswer;
    const realCreateObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source: Blob | MediaSource) => {
      if (source instanceof Blob) harness.blobs.push(source);
      return realCreateObjectURL(new Blob([]));
    };
  }, sampleFiles());

  const page = await context.newPage();
  page.on('console', (message) => {
    console.log(message.text());
  });

  let finishRun: ((failures: number) => void) | undefined;
  const finished = new Promise<number>((resolve) => {
    finishRun = resolve;
  });

  await context.exposeFunction(
    '__strokeSetNarrow',
    async (narrow: boolean) => {
      await page.setViewportSize({
        width: narrow ? 600 : 1280,
        height: 900,
      });
    },
  );
  await context.exposeFunction(
    '__strokeReloadFacts',
    async (): Promise<{
      consoleText: string | null;
      blockCount: number;
      highContrastRoot: boolean;
      storedColorMode: string | null;
      turboMode: boolean;
      storedLanguage: string | null;
      settingsButtonText: string | null;
    }> => {
      const second = await context.newPage();
      try {
        await second.goto(origin);
        const deadline = Date.now() + 20000;
        let consoleText: string | null = null;
        let previous: string | null = null;
        // Settle, rather than a fixed expectation: poll the
        // console until its text stands unchanged for a
        // moment, and report the last seen either way - the
        // check asserts on it, as it did under jsdom.
        while (Date.now() < deadline) {
          consoleText = await second.evaluate(() => {
            const el = document.querySelector('#console');
            return el === null ? null : el.textContent;
          });
          if (consoleText !== null && consoleText === previous) break;
          previous = consoleText;
          await second.waitForTimeout(250);
        }
        const facts = await second.evaluate(() => {
          const workspace = (
            window as unknown as {
              strokeWorkspace?: {getAllBlocks: (ordered: boolean) => unknown[]};
            }
          ).strokeWorkspace;
          return {
            blockCount:
              workspace === undefined
                ? -1
                : workspace.getAllBlocks(false).length,
            highContrastRoot: document.documentElement.classList.contains(
              'stroke-high-contrast',
            ),
            storedColorMode: window.localStorage.getItem('stroke.color-mode'),
            turboMode:
              (window as unknown as {strokeTurboMode?: boolean})
                .strokeTurboMode === true,
            storedLanguage: window.localStorage.getItem('stroke.language'),
            settingsButtonText:
              document.querySelector('.settings-menu-button')?.textContent ??
              null,
          };
        });
        return {consoleText, ...facts};
      } finally {
        await second.close();
      }
    },
  );
  await context.exposeFunction(
    '__strokeFinish',
    (failures: number) => {
      if (finishRun !== undefined) finishRun(failures);
    },
  );

  await page.goto(origin);
  await page.addScriptTag({
    url: `${origin}/__verify__/suite.js`,
    type: 'module',
  });

  const timeout = new Promise<never>((_resolve, reject) => {
    setTimeout(
      () => reject(new Error('the suite never handed back a verdict')),
      600000,
    );
  });
  try {
    const failures = await Promise.race([finished, timeout]);
    await browser.close();
    close();
    process.exit(failures > 0 ? 1 : 0);
  } catch (error) {
    console.log(
      `FAIL harness: ${error instanceof Error ? error.message : String(error)}`,
    );
    await browser.close();
    close();
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.log(
    `FAIL harness: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
