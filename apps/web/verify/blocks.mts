// The block checks: programs built from the expression
// blocks, and what the console answers for each - values,
// exact fractions, names and functions, lists, choice, and
// the named refusals for programs that do not evaluate.
// The opening two checks stand apart from the rest because
// projects.mts runs between them: the project checks begin
// from the 1 + 2 program the opening builds.

import type {WorkspaceSvg} from 'blockly';
import {
  expectConsole,
  expectCondition,
  freshBlock,
  numberBlock,
  boolBlock,
  compareBlock,
  textBlock,
  varBlock,
  lambdaBlock,
  applyBlock,
  mapBlock,
  filterBlock,
  foldBlock,
  addStepBlock,
  listBlock,
  ifLogicBlock,
  ifNotBlock,
  shortCircuitBlock,
  ifCompareBlock,
  andChainBlock,
  orChainBlock,
  connect,
  binaryBlock,
  workspaceChangedCallback,
  pageBlockly,
  canonicalJson,
  window,
} from './harness.mts';

export async function runOpeningChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  outcomes.push(
    await expectConsole(
      'empty workspace',
      'The workspace is empty - there is no program yet.',
    ),
  );

  workspace.clear();
  binaryBlock(workspace, 'stroke_add', 1, 2);
  outcomes.push(await expectConsole('add block with 1 and 2', '= 3'));
}

export async function runExpressionChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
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

  // The boolean chains (ADR 0024): the chain shape for the
  // logic block's two operators - one container whose rows
  // fold into the nested logic forms. Their shape is state,
  // so the and chain's checks also walk its rows up and down
  // through the block's saved-state entry point and read the
  // workspace serialization at each step, as the sound
  // chains' checks do.
  interface SavedChain {
    readonly extraState?: {readonly rowCount?: number};
    readonly inputs?: Readonly<Record<string, unknown>>;
  }
  const savedChain = (): SavedChain => {
    const saved = pageBlockly(window).serialization.workspaces.save(
      workspace,
    ) as {blocks: {blocks: SavedChain[]}};
    const top = saved.blocks.blocks[0];
    if (top === undefined) {
      throw new Error('The workspace saved no top block.');
    }
    return top;
  };
  const savedRowNames = (): string[] =>
    Object.keys(savedChain().inputs ?? {}).sort();

  workspace.clear();
  const andChain = andChainBlock(workspace, [
    boolBlock(workspace, 'TRUE'),
    boolBlock(workspace, 'TRUE'),
    boolBlock(workspace, 'TRUE'),
  ]);
  outcomes.push(
    await expectConsole('an and chain of three true rows', '= true'),
  );
  outcomes.push(
    await expectCondition(
      'the and chain serializes its row count and its rows',
      'extraState rowCount 3, with ROW0, ROW1, ROW2 inputs - the ' +
        'shape a saved program carries and the core reads back',
      () =>
        savedChain().extraState?.rowCount === 3 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2',
    ),
  );

  // Rows added through the saved-state entry point: the
  // chain's answer follows the new rows.
  andChain.loadExtraState?.({rowCount: 5});
  connect(andChain, 'ROW3', boolBlock(workspace, 'TRUE'));
  connect(andChain, 'ROW4', boolBlock(workspace, 'FALSE'));
  outcomes.push(
    await expectConsole('the and chain grown to five rows', '= false'),
  );
  outcomes.push(
    await expectCondition(
      'the grown and chain serializes five rows',
      'extraState rowCount 5, with ROW0 through ROW4 inputs',
      () =>
        savedChain().extraState?.rowCount === 5 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2,ROW3,ROW4',
    ),
  );

  // Rows removed the same way, down to the two-operand form.
  for (const name of ['ROW4', 'ROW3', 'ROW2']) {
    andChain.getInput(name)?.connection?.targetBlock()?.dispose(false);
  }
  andChain.loadExtraState?.({rowCount: 2});
  outcomes.push(
    await expectConsole('the and chain shrunk back to two rows', '= true'),
  );
  outcomes.push(
    await expectCondition(
      'the shrunk and chain serializes two rows',
      'extraState rowCount 2, with ROW0 and ROW1 inputs only',
      () =>
        savedChain().extraState?.rowCount === 2 &&
        savedRowNames().join(',') === 'ROW0,ROW1',
    ),
  );

  // The round trip itself: the saved workspace loads back into
  // a cleared workspace and saves to the same serialization.
  const savedOnce = pageBlockly(window).serialization.workspaces.save(workspace);
  workspace.clear();
  pageBlockly(window).serialization.workspaces.load(savedOnce, workspace);
  outcomes.push(
    await expectConsole('the and chain after a save and load round trip', '= true'),
  );
  outcomes.push(
    await expectCondition(
      'the round trip saves to the same serialization',
      'the reloaded workspace serializes exactly as the saved one did',
      () =>
        canonicalJson(
          pageBlockly(window).serialization.workspaces.save(workspace),
        ) === canonicalJson(savedOnce),
    ),
  );

  // The or chain's rows are all false, so its answer is a
  // text no program above shows: the check below then waits
  // for this program's own report, not the and chain's
  // leftover "= true" - the same care the sound checks take
  // wherever a console text could duplicate the program
  // before it, and the callback checks after this section
  // depend on the workspace's reports being drained.
  workspace.clear();
  orChainBlock(workspace, [
    boolBlock(workspace, 'FALSE'),
    boolBlock(workspace, 'FALSE'),
    boolBlock(workspace, 'FALSE'),
  ]);
  outcomes.push(
    await expectConsole('an or chain of three false rows', '= false'),
  );
  outcomes.push(
    await expectCondition(
      'the or chain serializes its row count and its rows',
      'extraState rowCount 3, with ROW0, ROW1, ROW2 inputs',
      () =>
        savedChain().extraState?.rowCount === 3 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2',
    ),
  );

  // No block in the toolbox is unknown to the core, so the
  // unsupported-block refusal is exercised through the same
  // callback the glue uses, with a hand-written workspace.
  const callback = workspaceChangedCallback();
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
}
