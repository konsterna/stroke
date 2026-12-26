// The picture checks (ADR 0017, ADR 0018, ADR 0019):
// programs whose value is a picture, and what the stage
// draws for them - shapes, order, colors resolved and
// clamped, transforms, and the leaves that draw words,
// lines, and Memo himself.

import type {WorkspaceSvg} from 'blockly';
import {
  expectConsole,
  expectCondition,
  freshBlock,
  numberBlock,
  circleBlock,
  rectangleBlock,
  overlayBlock,
  overChainBlock,
  connect,
  canonicalJson,
  pageBlockly,
  window,
  namedColorBlock,
  rgbBlock,
  colorWithBlock,
  colorBlock,
  moveBlock,
  rotateBlock,
  scaleBlock,
  lineBlock,
  triangleBlock,
  textPictureBlock,
  binaryBlock,
  stagePicture,
  stageShapes,
  workspaceChangedCallback,
} from './harness.mts';

export async function runPictureChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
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

  // The over chain (ADR 0022): one container whose rows are
  // the pictures, folded from the top - the same drawing the
  // nested overlays make, in the order the rows stand. Its
  // shape is state, so the checks below also walk the rows up
  // and down through the block's own saved-state entry point
  // and read the workspace serialization at each step: the row
  // count and the row inputs are what a saved program carries.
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
  const chain = overChainBlock(workspace, [
    circleBlock(workspace, 50),
    rectangleBlock(workspace, 80, 50),
    circleBlock(workspace, 25),
  ]);
  outcomes.push(await expectConsole('an over chain of three pictures', '= <picture>'));
  outcomes.push(
    await expectCondition(
      'the chain draws its rows in order, each on top of the last',
      'three shapes in row order: the circle of radius 50, the ' +
        'rectangle, then the circle of radius 25 on top',
      () => {
        const shapes = stageShapes();
        return (
          shapes.length === 3 &&
          shapes[0]?.tagName === 'circle' &&
          shapes[0]?.getAttribute('r') === '50' &&
          shapes[1]?.tagName === 'rect' &&
          shapes[2]?.tagName === 'circle' &&
          shapes[2]?.getAttribute('r') === '25'
        );
      },
    ),
  );
  outcomes.push(
    await expectCondition(
      'the chain serializes its row count and its rows',
      'extraState rowCount 3, with ROW0, ROW1, ROW2 inputs - the ' +
        'shape a saved program carries and the core reads back',
      () =>
        savedChain().extraState?.rowCount === 3 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2',
    ),
  );

  // Rows added through the saved-state entry point - the call
  // the gear dialog's compose makes, and deserialization: two
  // more rows, filled, and the serialization follows.
  chain.loadExtraState?.({rowCount: 5});
  connect(chain, 'ROW3', triangleBlock(workspace, 60, 50));
  connect(chain, 'ROW4', freshBlock(workspace, 'stroke_blank'));
  outcomes.push(
    await expectConsole('the chain grown to five rows', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'the grown chain serializes five rows',
      'extraState rowCount 5, with ROW0 through ROW4 inputs',
      () =>
        savedChain().extraState?.rowCount === 5 &&
        savedRowNames().join(',') === 'ROW0,ROW1,ROW2,ROW3,ROW4',
    ),
  );

  // Rows removed the same way: the values in the rows past the
  // new count are disposed of first, as a learner emptying the
  // rows would leave them out, and the serialization shrinks
  // to the two rows that remain - the two-operand form.
  for (const name of ['ROW4', 'ROW3', 'ROW2']) {
    chain.getInput(name)?.connection?.targetBlock()?.dispose(false);
  }
  chain.loadExtraState?.({rowCount: 2});
  outcomes.push(
    await expectConsole('the chain shrunk back to two rows', '= <picture>'),
  );
  outcomes.push(
    await expectCondition(
      'the shrunk chain serializes two rows',
      'extraState rowCount 2, with ROW0 and ROW1 inputs only',
      () =>
        savedChain().extraState?.rowCount === 2 &&
        savedRowNames().join(',') === 'ROW0,ROW1',
    ),
  );

  // The round trip itself: the saved workspace loads back into
  // a cleared workspace and saves to the same serialization -
  // the shape survives being a file and coming back.
  const savedOnce = pageBlockly(window).serialization.workspaces.save(workspace);
  workspace.clear();
  pageBlockly(window).serialization.workspaces.load(savedOnce, workspace);
  outcomes.push(
    await expectConsole('the chain after a save and load round trip', '= <picture>'),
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
  const callback = workspaceChangedCallback();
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
}
