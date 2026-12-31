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
  settingsMenuButton,
  settingsMenuList,
  settingsMenuItems,
  settingsSubmenuList,
  settingsSubmenuItems,
  editMenuButton,
  editMenuList,
  editMenuItems,
  turboModeFlag,
  toolboxCategoryNames,
  flyoutBlockTexts,
  freshBlock,
  numberBlock,
  pageBlockly,
  reloadFacts,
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

// The two palettes, category by category (ADR 0030): one
// sample block per category, the colour it reports in the
// default mode - the shipped look, captured from the running
// site when the palettes became themes - and the colour it
// reports in high contrast, darkened from the same hue until
// white block text on it passes 4.5 to 1.
const categorySamples: readonly {
  category: string;
  type: string;
  defaultColour: string;
  highContrastColour: string;
}[] = [
  {category: 'Values', type: 'stroke_number', defaultColour: '#5b67a5', highContrastColour: '#5b67a5'},
  {category: 'Arithmetic', type: 'stroke_add', defaultColour: '#5ba55b', highContrastColour: '#478147'},
  {category: 'Choice', type: 'stroke_if', defaultColour: '#a58c5b', highContrastColour: '#86724a'},
  {category: 'Binding', type: 'stroke_let', defaultColour: '#805ba5', highContrastColour: '#805ba5'},
  {category: 'Lists', type: 'stroke_list', defaultColour: '#a55b6d', highContrastColour: '#a55b6d'},
  {category: 'Functions', type: 'stroke_lambda', defaultColour: '#5ba59f', highContrastColour: '#457e79'},
  {category: 'Pictures', type: 'stroke_circle', defaultColour: '#a55b99', highContrastColour: '#a55b99'},
  {category: 'Sound', type: 'stroke_note', defaultColour: '#86a55b', highContrastColour: '#657c44'},
];

// A colour's WCAG contrast ratio against white, computed
// from its hex: the arithmetic ADR 0030's floor is stated
// in, done here over the colours the blocks actually report.
function contrastAgainstWhite(hex: string): number {
  const channel = (at: number): number => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}

// The colour each category’s sample block reports right now.
function sampleColours(workspace: WorkspaceSvg): Map<string, string> {
  const colours = new Map<string, string>();
  for (const sample of categorySamples) {
    const block = freshBlock(workspace, sample.type);
    colours.set(sample.category, block.getColour());
    block.dispose();
  }
  return colours;
}

export async function runSettingsMenuChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // The Settings menu and the Color Mode (ADR 0030): the
  // gear button beside File, its one item, the item's submenu
  // of two palettes with the standing one checked - and the
  // mode itself, judged where it lands: the blocks' colours,
  // the toolbox circles, the tag sheets' paper, the page
  // root's class, the stored setting, and a reloaded page.
  outcomes.push(
    checkNow(
      'the Settings menu button stands in the toolbar',
      settingsMenuButton() !== null &&
        (settingsMenuButton()?.textContent ?? '').includes('Settings') &&
        settingsMenuButton()?.querySelectorAll('svg').length === 2,
      'a .settings-menu-button labelled Settings, with the ' +
        'gear glyph and caret the view draws as two inline SVGs',
    ),
  );
  outcomes.push(
    checkNow(
      'the Settings menu starts closed',
      settingsMenuList() === null &&
        settingsSubmenuList() === null &&
        menuScrim() === null,
      'no list, no submenu and no scrim stand in the page ' +
        'before the button is pressed',
    ),
  );
  settingsMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'pressing the gear opens the Settings menu',
      'the list holds the Language item above the Color Mode item',
      () =>
        settingsMenuList() !== null &&
        settingsMenuItems().length === 2 &&
        (settingsMenuItems()[0]?.textContent ?? '').includes('Language') &&
        (settingsMenuItems()[1]?.textContent ?? '').includes('Color Mode'),
    ),
  );
  outcomes.push(
    checkNow(
      'the Color Mode submenu starts hidden',
      settingsSubmenuList() === null,
      'no submenu stands before the Color Mode item is pressed',
    ),
  );
  menuScrim()?.click();
  outcomes.push(
    await expectCondition(
      'pressing away from the Settings menu closes it',
      'the list and the scrim are gone after the scrim is pressed',
      () => settingsMenuList() === null && menuScrim() === null,
    ),
  );

  // The default palette, locked to the shipped look.
  const defaults = sampleColours(workspace);
  outcomes.push(
    checkNow(
      'the default palette is the shipped look',
      categorySamples.every(
        (sample) => defaults.get(sample.category) === sample.defaultColour,
      ),
      'each category sample reports the colour the Zelos ' +
        'renderer gave its hue before the palettes were themes',
    ),
  );

  // Into high contrast, through the menu itself.
  settingsMenuButton()?.click();
  await expectCondition(
    'the Settings menu reopens for the Color Mode pick',
    'the list stands open again',
    () => settingsMenuList() !== null,
  );
  settingsMenuItems()[1]?.click();
  outcomes.push(
    await expectCondition(
      'the Color Mode submenu offers the two palettes, Default checked',
      'the submenu holds Default, checked, and High Contrast, in that order',
      () =>
        settingsSubmenuItems().map((item) => item.textContent?.trim()).join('|') ===
        '✓ Default|High Contrast',
    ),
  );
  outcomes.push(
    checkNow(
      'the Color Mode item and its choices carry Lucide icons',
      settingsMenuItems()[1]?.querySelector('svg[data-icon="palette"]') !==
        null &&
        settingsMenuItems()[1]?.querySelector(
          'svg[data-icon="chevron-right"]',
        ) !== null &&
        settingsSubmenuItems()[0]?.querySelector('svg[data-icon="palette"]') !==
          null &&
        settingsSubmenuItems()[1]?.querySelector(
          'svg[data-icon="contrast"]',
        ) !== null,
      'the palette stands before the Color Mode word and ' +
        'before Default’s name, the contrast circle before ' +
        'High Contrast’s, and the chevron at the item’s end - ' +
        'one icon family through the menu (ADR 0030)',
    ),
  );
  settingsSubmenuItems()
    .find((item) => item.textContent?.includes('High Contrast'))
    ?.click();
  outcomes.push(
    await expectCondition(
      'picking High Contrast closes the menu and marks the page',
      'the lists are gone, and the page root carries the stroke-high-contrast class',
      () =>
        settingsMenuList() === null &&
        settingsSubmenuList() === null &&
        document.documentElement.classList.contains('stroke-high-contrast'),
    ),
  );
  outcomes.push(
    checkNow(
      'the Color Mode is stored as a shell setting',
      window.localStorage.getItem('stroke.color-mode') === 'high-contrast',
      'the stroke.color-mode key holds high-contrast - the ' +
        'glue stored what the shell picked',
    ),
  );
  const highContrasts = sampleColours(workspace);
  outcomes.push(
    checkNow(
      'the high-contrast palette is the theme table’s',
      categorySamples.every(
        (sample) => highContrasts.get(sample.category) === sample.highContrastColour,
      ),
      'each category sample reports its high-contrast colour',
    ),
  );
  outcomes.push(
    checkNow(
      'every high-contrast category passes 4.5 to 1 against white',
      categorySamples.every(
        (sample) => contrastAgainstWhite(sample.highContrastColour) >= 4.5,
      ),
      'white block text on each high-contrast primary meets ' +
        'the WCAG AA floor, computed from the reported colours',
    ),
  );
  outcomes.push(
    checkNow(
      'the toolbox circles follow the mode',
      Array.from(document.querySelectorAll('.blocklyToolboxCategory'))
        .find((row) => (row.textContent ?? '').includes('Sound'))
        ?.querySelector<HTMLElement>('.blocklyToolboxCategoryIcon')
        ?.style.backgroundColor === 'rgb(101, 124, 68)',
      'the Sound category’s circle wears the high-contrast ' +
        'sound colour, #657c44',
    ),
  );

  // A tag sheet in high contrast: white paper, the deepened
  // band - the glue's half of the mode, on a real sheet.
  workspace.clear();
  const six = numberBlock(workspace, 6);
  const Blockly = pageBlockly(window);
  const addTagItem = Blockly.ContextMenuRegistry.registry.getItem('strokeAddTag');
  if (addTagItem?.callback === undefined) {
    throw new Error('The Add Tag menu item is not registered.');
  }
  addTagItem.callback(
    {block: six},
    new window.Event('contextmenu'),
    new window.Event('click'),
    new Blockly.utils.Coordinate(0, 0),
  );
  outcomes.push(
    await expectCondition(
      'a tag sheet in high contrast stands on white paper',
      'the sheet’s fills hold the white paper and the deepened band, #c4de9f',
      () => {
        const sheet = document.querySelector(
          `.stroke-tag-sheet[data-tag-block="${six.id}"]`,
        );
        if (sheet === null) return false;
        const fills = Array.from(sheet.querySelectorAll('[fill]')).map((el) =>
          (el.getAttribute('fill') ?? '').toLowerCase(),
        );
        return fills.includes('#ffffff') && fills.includes('#c4de9f');
      },
    ),
  );
  outcomes.push(
    checkNow(
      'the autosave carries no trace of the mode',
      !(window.localStorage.getItem('stroke.autosave') ?? '').includes(
        'high-contrast',
      ),
      'the stored workspace serialization names no Color ' +
        'Mode: the setting is the shell’s, never the project’s',
    ),
  );
  workspace.clear();

  // A reloaded page opens in the stored mode.
  const reloaded = await reloadFacts();
  outcomes.push(
    checkNow(
      'a reloaded page opens in the stored mode',
      reloaded.highContrastRoot && reloaded.storedColorMode === 'high-contrast',
      'the second page’s root carries the class and its ' +
        'store holds the mode, from the setting alone',
    ),
  );

  // And back to Default, the same way.
  settingsMenuButton()?.click();
  await expectCondition(
    'the Settings menu opens for the way back',
    'the list stands open',
    () => settingsMenuList() !== null,
  );
  settingsMenuItems()[1]?.click();
  await expectCondition(
    'the submenu now checks High Contrast',
    'the submenu holds Default and ✓ High Contrast',
    () =>
      settingsSubmenuItems().map((item) => item.textContent?.trim()).join('|') ===
      'Default|✓ High Contrast',
  );
  settingsSubmenuItems()
    .find((item) => item.textContent?.trim() === 'Default')
    ?.click();
  outcomes.push(
    await expectCondition(
      'picking Default unmarks the page',
      'the root class is gone and the store holds default',
      () =>
        !document.documentElement.classList.contains('stroke-high-contrast') &&
        window.localStorage.getItem('stroke.color-mode') === 'default',
    ),
  );
  const restored = sampleColours(workspace);
  outcomes.push(
    checkNow(
      'the default palette is restored',
      categorySamples.every(
        (sample) => restored.get(sample.category) === sample.defaultColour,
      ),
      'each category sample reports its shipped colour again',
    ),
  );
}

export async function runEditMenuChecks(
  outcomes: boolean[],
): Promise<void> {
  // The Edit menu and Turbo Mode (ADR 0031): the pencil
  // button after File, its one item with the check that
  // follows the mode, the flag the wire publishes - and the
  // mode's session-only standing, judged on a reloaded page.
  const navs = Array.from(document.querySelectorAll('.toolbar nav'));
  outcomes.push(
    checkNow(
      'the Edit menu button stands after File',
      navs.length === 3 &&
        navs[0]?.classList.contains('settings-menu') === true &&
        navs[1]?.classList.contains('file-menu') === true &&
        navs[2]?.classList.contains('edit-menu') === true &&
        editMenuButton() !== null &&
        (editMenuButton()?.textContent ?? '').includes('Edit') &&
        editMenuButton()?.querySelector('svg[data-icon="pencil"]') !==
          null &&
        editMenuButton()?.querySelectorAll('svg').length === 2,
      'the toolbar’s menus stand Settings, File, Edit; the ' +
        'Edit button carries Lucide’s pencil, the word Edit, ' +
        'and the caret',
    ),
  );
  outcomes.push(
    checkNow(
      'the Edit menu starts closed and Turbo Mode stands off',
      editMenuList() === null && !turboModeFlag(),
      'no list stands, and the wire has published no turbo ' +
        'flag, before the button is pressed',
    ),
  );
  editMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'pressing the pencil opens the Edit menu',
      'the list holds exactly the Turbo Mode item, unchecked',
      () =>
        editMenuList() !== null &&
        editMenuItems().length === 1 &&
        (editMenuItems()[0]?.textContent ?? '').includes('Turbo Mode') &&
        !(editMenuItems()[0]?.textContent ?? '').includes('✓'),
    ),
  );
  editMenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'picking Turbo Mode closes the menu and publishes the flag',
      'the list is gone and window.strokeTurboMode stands true',
      () => editMenuList() === null && turboModeFlag(),
    ),
  );
  editMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'the standing Turbo Mode carries its check',
      'the item reads ✓ Turbo Mode while the mode stands on',
      () =>
        (editMenuItems()[0]?.textContent ?? '').includes('✓ Turbo Mode'),
    ),
  );
  menuScrim()?.click();
  outcomes.push(
    await expectCondition(
      'pressing away from the Edit menu closes it',
      'the list and the scrim are gone',
      () => editMenuList() === null && menuScrim() === null,
    ),
  );

  // The mode is the session's only: a reloaded page stands
  // unturboed, though this page has it on.
  const reloaded = await reloadFacts();
  outcomes.push(
    checkNow(
      'a reloaded page stands unturboed',
      !reloaded.turboMode,
      'the second page publishes no turbo flag: nothing was ' +
        'stored for it to read',
    ),
  );

  // And off again, the same way, leaving the page as found.
  editMenuButton()?.click();
  await expectCondition(
    'the Edit menu opens for the way back',
    'the list stands open',
    () => editMenuList() !== null,
  );
  editMenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'picking Turbo Mode again stands the mode down',
      'the published flag is false once more',
      () => !turboModeFlag(),
    ),
  );
}

// The glue's language tables (site/labels.ts), standing in
// the page as classic-script globals: the parity check below
// reads them where they live.
declare const LABEL_TABLES: Readonly<
  Record<string, Readonly<Record<string, string>>>
>;
declare const LABEL_KEYS: readonly string[];
declare const LANGUAGE_CODES: readonly string[];


// Whether every category circle carries its own glyph rather
// than the plain dot an unknown category falls back to: the
// dot is the one-child svg, a circle of radius 3. The glyph
// is keyed by the category's style name, not its displayed
// name, so it must survive translation (issue #91).
const categoryGlyphsAreDrawn = (): boolean => {
  const rows = Array.from(
    document.querySelectorAll('.blocklyToolboxCategory'),
  );
  return (
    rows.length === 8 &&
    rows.every((row) => {
      const svg = row.querySelector('.stroke-category-circle svg');
      if (svg === null) return false;
      const children = Array.from(svg.children);
      const only = children[0];
      const isPlainDot =
        children.length === 1 &&
        only !== undefined &&
        only.tagName === 'circle' &&
        only.getAttribute('r') === '3';
      return !isPlainDot;
    })
  );
};

// The language checks (ADR 0032): the Settings menu's second
// item and its submenu, the tables' parity, and the switch
// itself judged where it lands - the chrome's words, the
// toolbox's names, a block's label, the stored setting, and
// a reloaded page. The section leaves the page in English,
// as it found it: the narrow checks after it read English.
export async function runLanguageChecks(
  outcomes: boolean[],
  workspace: WorkspaceSvg,
): Promise<void> {
  // Parity first, as data: every language's table holds
  // exactly the English key set, no value empty - a missing
  // word must fail here, never reach a learner as a silent
  // fallback.
  const keySet = [...LABEL_KEYS].sort().join('\n');
  outcomes.push(
    checkNow(
      'every language table holds exactly the English key set',
      LANGUAGE_CODES.every((code) => {
        const table = LABEL_TABLES[code];
        return (
          table !== undefined &&
          Object.keys(table).sort().join('\n') === keySet &&
          Object.values(table).every((value) => value.length > 0)
        );
      }),
      'five tables, one key set, no empty word: a language is ' +
        'a table, and a table is complete or the build is not',
    ),
  );

  outcomes.push(
    checkNow(
      'every category circle carries its glyph in English',
      categoryGlyphsAreDrawn(),
      'no circle falls back to the plain dot: the glyph is ' +
        'keyed by the category’s style name, not its name',
    ),
  );

  // Stand the palette on Values, so the flyout's language
  // can be judged before and after the switch without a
  // category click doing the rebuilding (issue #92). The
  // selection is only moved when it stands elsewhere:
  // selecting the standing position again is Blockly's
  // close-the-flyout gesture, and would leave nothing
  // standing for the switch to rebuild.
  const languageToolbox = workspace.getToolbox();
  if (languageToolbox !== null) {
    const standing = languageToolbox.getSelectedItem();
    const standingIndex =
      standing === null
        ? -1
        : languageToolbox.getToolboxItems().indexOf(standing);
    if (standingIndex !== 0) languageToolbox.selectItemByPosition(0);
  }
  outcomes.push(
    checkNow(
      'the palette offers the Values blocks in English',
      flyoutBlockTexts(workspace).join(' ').includes('true'),
      'the flyout stands on Values, its word in English',
    ),
  );

  // The submenu: five languages, each by its own name, the
  // standing one checked.
  settingsMenuButton()?.click();
  outcomes.push(
    await expectCondition(
      'the Settings menu opens for the Language pick',
      'the Language item stands above the Color Mode item',
      () =>
        settingsMenuItems().length === 2 &&
        (settingsMenuItems()[0]?.textContent ?? '').includes('Language'),
    ),
  );
  outcomes.push(
    checkNow(
      'the Language item carries the globe',
      settingsMenuItems()[0]?.querySelector('svg[data-icon="globe"]') !==
        null &&
        settingsMenuItems()[0]?.querySelector(
          'svg[data-icon="chevron-right"]',
        ) !== null,
      'Lucide’s globe before the word and the chevron at its ' +
        'end - the menu’s one icon family (ADR 0030, ADR 0032)',
    ),
  );
  settingsMenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'the Language submenu lists the five languages by their own names',
      'English checked, then Japanese, Korean, and the two Chinese standards',
      () =>
        settingsSubmenuItems()
          .map((item) => item.textContent?.trim())
          .join('|') ===
        '✓ English|日本語|한국어|简体中文|繁體中文',
    ),
  );

  // Into Japanese, through the menu itself.
  settingsSubmenuItems()[1]?.click();
  outcomes.push(
    await expectCondition(
      'picking Japanese rewords the chrome',
      'the Settings button reads 設定 and the menu is closed',
      () =>
        settingsMenuList() === null &&
        (settingsMenuButton()?.textContent ?? '').includes('設定'),
    ),
  );
  outcomes.push(
    checkNow(
      'the File and Edit buttons follow the language',
      (fileMenuButton()?.textContent ?? '').includes('ファイル') &&
        (editMenuButton()?.textContent ?? '').includes('編集'),
      'the whole toolbar speaks the picked language, not ' +
        'only the menu it was picked in',
    ),
  );
  outcomes.push(
    checkNow(
      'the toolbox categories are renamed',
      toolboxCategoryNames(workspace).join('|') ===
        '値|絵|音|計算|条件|名前|関数|リスト',
      'the eight categories read in Japanese, in palette order',
    ),
  );
  outcomes.push(
    checkNow(
      'every category circle still carries its glyph in Japanese',
      categoryGlyphsAreDrawn(),
      'the glyphs are keyed by style name, so translation ' +
        'renames the labels and leaves the marks standing ' +
        '(issue #91)',
    ),
  );
  workspace.clear();
  const circle = freshBlock(workspace, 'stroke_circle');
  outcomes.push(
    checkNow(
      'a block’s label reads in Japanese',
      circle.toString().includes('円'),
      'a circle block built after the switch says 円, where ' +
        'it said circle: the definitions were re-registered ' +
        'under the Japanese table',
    ),
  );
  workspace.clear();
  outcomes.push(
    checkNow(
      'the palette followed the switch without a click',
      flyoutBlockTexts(workspace).join(' ').includes('真'),
      'the flyout rebuilt itself on the switch: Values reads ' +
        '真 where it read true, no category click needed ' +
        '(issue #92)',
    ),
  );
  outcomes.push(
    checkNow(
      'the language is stored as a shell setting',
      window.localStorage.getItem('stroke.language') === 'ja' &&
        (window as unknown as {strokeLanguage?: string}).strokeLanguage ===
          'ja',
      'the stroke.language key holds ja and the wire ' +
        'publishes it - the glue stored what the shell picked',
    ),
  );
  const reloaded = await reloadFacts();
  outcomes.push(
    checkNow(
      'a reloaded page opens in the stored language',
      reloaded.storedLanguage === 'ja' &&
        (reloaded.settingsButtonText ?? '').includes('設定'),
      'the second page’s store holds ja and its Settings ' +
        'button already reads 設定, from the setting alone',
    ),
  );

  // And back to English, the same way, leaving the page as
  // found.
  settingsMenuButton()?.click();
  await expectCondition(
    'the Settings menu opens for the way back',
    'the list stands open, in Japanese',
    () => settingsMenuList() !== null,
  );
  settingsMenuItems()[0]?.click();
  await expectCondition(
    'the Language submenu opens for the way back',
    'the five names stand, Japanese checked',
    () =>
      settingsSubmenuItems()
        .map((item) => item.textContent?.trim())
        .join('|') === 'English|✓ 日本語|한국어|简体中文|繁體中文',
  );
  settingsSubmenuItems()[0]?.click();
  outcomes.push(
    await expectCondition(
      'picking English restores the chrome',
      'the Settings button reads Settings once more',
      () =>
        settingsMenuList() === null &&
        (settingsMenuButton()?.textContent ?? '').includes('Settings'),
    ),
  );
  outcomes.push(
    checkNow(
      'the palette followed the switch back',
      flyoutBlockTexts(workspace).join(' ').includes('true'),
      'Values reads true again: the rebuild happens on every ' +
        'switch, not only into another language',
    ),
  );
}
