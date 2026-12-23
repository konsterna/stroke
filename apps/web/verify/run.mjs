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
// Run from apps/web, after ./build-site.sh:
//   node verify/run.mjs        (or: pnpm verify)

import {JSDOM, VirtualConsole} from 'jsdom';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
const pageUrl = pathToFileURL(join(siteDir, 'index.html')).href;
const html = readFileSync(join(siteDir, 'index.html'), 'utf8');

const virtualConsole = new VirtualConsole();
const pageErrors = [];
virtualConsole.on('jsdomError', (error) => pageErrors.push(error.message));
virtualConsole.on('error', (message) => pageErrors.push(String(message)));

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
    // logic check needs (nothing here asserts pixels).
    window.SVGElement.prototype.getBBox = () => ({x: 0, y: 0, width: 20, height: 20});
    window.SVGElement.prototype.getComputedTextLength = () => 20;
    window.SVGElement.prototype.getScreenCTM = () => ({
      a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
      inverse() { return this; },
      multiply() { return this; },
    });
    window.scrollTo = () => {};
    window.Element.prototype.scrollIntoView = () => {};
  },
});

const {window} = dom;
const {document} = window;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(description, predicate, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(50);
  }
  throw new Error(`Timed out waiting for: ${description}`);
}

const consoleText = () => {
  const el = document.querySelector('#console');
  return el === null ? null : el.textContent;
};

let failures = 0;
async function expectConsole(step, expected) {
  try {
    await waitFor(step, () => consoleText() === expected);
    console.log(`PASS ${step}: console shows ${JSON.stringify(expected)}`);
  } catch {
    failures += 1;
    console.log(
      `FAIL ${step}: expected console ${JSON.stringify(expected)}, ` +
        `last seen ${JSON.stringify(consoleText())}`,
    );
  }
}

// Build with real blocks in the injected, rendered workspace -
// the same objects a learner drags together, assembled by API
// because a headless DOM has no pointer to drag with.
function freshBlock(type) {
  const block = window.strokeWorkspace.newBlock(type);
  block.initSvg();
  block.render();
  return block;
}

function numberBlock(value) {
  const block = freshBlock('stroke_number');
  block.setFieldValue(String(value), 'NUM');
  return block;
}

function connect(parent, inputName, child) {
  parent.getInput(inputName).connection.connect(child.outputConnection);
}

function binaryBlock(type, a, b) {
  const block = freshBlock(type);
  connect(block, 'A', numberBlock(a));
  connect(block, 'B', numberBlock(b));
  return block;
}

async function main() {
  await waitFor('the Haskell shell to render #console', () => consoleText() !== null);
  await waitFor(
    'the glue to inject Blockly (window.strokeWorkspace)',
    () => window.strokeWorkspace !== undefined && window.strokeWorkspace !== null,
  );
  const workspace = window.strokeWorkspace;
  console.log('Shell and editor are up.');

  await expectConsole(
    'empty workspace',
    'The workspace is empty - there is no program yet.',
  );

  workspace.clear();
  binaryBlock('stroke_add', 1, 2);
  await expectConsole('add block with 1 and 2', '= 3');

  workspace.clear();
  binaryBlock('stroke_divide', 1, 3);
  await expectConsole('divide block with 1 and 3 (exact answer)', '= 1/3');

  workspace.clear();
  const letBlock = freshBlock('stroke_let');
  letBlock.setFieldValue('x', 'NAME');
  connect(letBlock, 'VALUE', binaryBlock('stroke_divide', 1, 3));
  connect(letBlock, 'BODY', numberBlock(42));
  await expectConsole('let x = 1 / 3 in 42', '= 42');

  workspace.clear();
  const ifBlock = freshBlock('stroke_if');
  connect(ifBlock, 'COND', numberBlock(1));
  connect(ifBlock, 'THEN', numberBlock(10));
  connect(ifBlock, 'ELSE', numberBlock(20));
  await expectConsole(
    'if with a number as its condition (a named refusal)',
    'Expected a KindBool but found a KindNumber.',
  );

  // No block in the toolbox is unknown to the core, so the
  // unsupported-block refusal is exercised through the same
  // callback the glue uses, with a hand-written workspace.
  window.strokeOnWorkspaceChanged(
    JSON.stringify({blocks: {languageVersion: 0, blocks: [{type: 'stroke_teleport'}]}}),
  );
  await expectConsole(
    'unsupported block reported by name',
    'The block "stroke_teleport" is not part of Stroke yet.',
  );

  if (pageErrors.length > 0) {
    console.log(`Page errors observed (informational): ${pageErrors.length}`);
    for (const message of pageErrors.slice(0, 5)) console.log(`  ${message}`);
  }

  window.close();
  if (failures > 0) {
    console.log(`${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log('All end-to-end checks passed.');
}

main().catch((error) => {
  console.log(`FAIL harness: ${error.message}`);
  if (pageErrors.length > 0) {
    for (const message of pageErrors.slice(0, 5)) console.log(`  page error: ${message}`);
  }
  process.exit(1);
});
