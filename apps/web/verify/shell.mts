// The shell checks: what stands around the workspace rather
// than what programs answer - the toolbar and its File menu
// (ADR 0016, ADR 0021), the category strip, and the narrow
// layout's switches. The File menu's work with project files
// is projects.mts; this module checks the menu itself.

import type {WorkspaceSvg} from 'blockly';
import {
  setNarrowViewport,
  expectConsole,
  expectCondition,
  checkNow,
  binaryBlock,
  fileMenuButton,
  fileMenuList,
  fileMenuItems,
  menuScrim,
  window,
  document,
} from './harness.mts';

export async function runToolbarAndFileMenuChecks(
  outcomes: boolean[],
): Promise<void> {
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

  // The File menu (ADR 0021): the toolbar's menu, modelled on
  // Scratch's screen menu - a menu button beside the wordmark
  // (an original document glyph, the word File, a caret) and,
  // while it stands open, a list with exactly the three things
  // a learner can do with a project. The sampled bar carries
  // no project title, and neither does this one: the toolbar
  // holds no input at all. A headless DOM cannot judge the
  // bar's look, but it can judge the menu's presence, its
  // items, and its opening and closing.
  outcomes.push(
    checkNow(
      'the toolbar carries no title field',
      document.querySelector('.toolbar input') === null,
      'no input stands in the toolbar; projects are untitled',
    ),
  );
  outcomes.push(
    checkNow(
      'the File menu button stands in the toolbar',
      fileMenuButton() !== null &&
        (fileMenuButton()?.textContent ?? '').includes('File') &&
        fileMenuButton()?.querySelectorAll('svg').length === 2,
      'a .file-menu-button labelled File, with the glyph and ' +
        'caret the view draws as two inline SVGs',
    ),
  );
  outcomes.push(
    checkNow(
      'the File menu starts closed',
      fileMenuList() === null && menuScrim() === null,
      'no list and no scrim stand in the page before the ' +
        'button is pressed',
    ),
  );
  fileMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'pressing File opens the menu with its three items',
      'the list holds exactly New, Load from your computer, ' +
        'Save to your computer, in that order',
      () =>
        fileMenuList() !== null &&
        fileMenuItems().map((item) => item.textContent).join('|') ===
          'New|Load from your computer|Save to your computer',
    ),
  );
  menuScrim()?.click();
  outcomes.push(
    await expectCondition(
      'pressing away from the menu closes it',
      'the list and the scrim are gone after the scrim is pressed',
      () => fileMenuList() === null && menuScrim() === null,
    ),
  );
}

export function runCategoryStripChecks(outcomes: boolean[]): void {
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
      categoryRows.every((row) => {
        const icon = rowIcon(row);
        const height = row.getBoundingClientRect().height;
        return (
          icon !== null &&
          height !== 22 &&
          height > icon.getBoundingClientRect().height
        );
      }),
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
}

export async function runNarrowLayoutChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // The narrow layout (docs/spec/homage.md): the same
  // editor under a viewport at most 720px wide, driven through
  // a real resize of the driver's viewport. The stage strip and the
  // sheet's look are the stylesheet's, which these checks do not judge;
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

  await setNarrowViewport(true);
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

  await setNarrowViewport(false);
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
}
