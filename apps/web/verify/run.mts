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
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import type {BlockSvg, WorkspaceSvg} from 'blockly';

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
const pageUrl = pathToFileURL(join(siteDir, 'index.html')).href;
const html = readFileSync(join(siteDir, 'index.html'), 'utf8');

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
