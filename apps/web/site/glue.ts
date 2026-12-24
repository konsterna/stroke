// The Stroke glue: the whole hand-written TypeScript surface of
// the web shell (ADR 0004, ADR 0011). Its only job is to host
// Blockly and expose the FFI surface the Haskell side expects. It
// holds no language logic: block shapes are declared in the
// category modules under blocks/ because Blockly definitions are
// data for the editor, but what a program
// *means* is decided entirely by the Haskell core, which receives
// the workspace as JSON through window.strokeOnWorkspaceChanged
// (the callback the Miso subscription installs, typed in
// apps/web/types/stroke-globals.d.ts) and answers with the value -
// or the refusal - to display.
//
// This file is TypeScript under the project's strictest
// configuration (apps/web/tsconfig.json, ADR 0011) and is compiled
// to plain JavaScript by build-site.sh; the emitted glue.js is a
// build artefact and is never edited by hand. The FFI boundary
// this file forms is exactly where a runtime defect already
// happened once (the callback-install convention, recorded in
// apps/web/app/Main.hs), which is why the boundary is typed rather
// than trusted.
import type { IToolbox, WorkspaceSvg } from 'blockly';

// ----------------------------------------------------------------
// Block definitions and the toolbox, assembled from the category
// modules under blocks/: each contributes its blocks' definitions
// and its toolbox category, in palette order, and this file
// registers the one and injects with the other. The definitions
// themselves live with their categories (blocks/values.ts and its
// siblings); the types they are written in live in blocks/defs.ts.
// The one exception is the list literal block: a mutator is
// behaviour, not data, so blocks/lists.ts defines it in code
// and registers it itself. The Lists category's fixed-shape
// blocks (map) are ordinary definitions, contributed through
// listsBlocks like every other category's.

// The array itself is not readonly: Blockly's any[] parameter
// refuses a readonly array (TS4104), and the array is created
// once, here, and never mutated. Its elements stay readonly.
const blockDefinitions: JsonBlockDefinition[] = [
  ...valuesBlocks,
  ...picturesBlocks,
  ...arithmeticBlocks,
  ...choiceBlocks,
  ...bindingBlocks,
  ...functionsBlocks,
  ...listsBlocks,
];

Blockly.common.defineBlocksWithJsonArray(blockDefinitions);

const toolbox = {
  kind: 'categoryToolbox',
  contents: [
    valuesToolbox,
    picturesToolbox,
    arithmeticToolbox,
    choiceToolbox,
    bindingToolbox,
    functionsToolbox,
    listsToolbox,
  ],
};

// ----------------------------------------------------------------
// Injection and the wire to Haskell.
//
// The shell (Haskell) renders an empty #blockly-workspace element
// and installs window.strokeOnWorkspaceChanged; neither exists
// until the Miso app has started, so injection waits until both
// are present. From then on, every workspace change that is not a
// pure UI gesture is serialized and handed over; the Haskell side
// parses, evaluates, and re-renders the console on its own.

let workspace: WorkspaceSvg | null = null;

function reportWorkspace(): void {
  if (workspace === null) return;
  const callback = window.strokeOnWorkspaceChanged;
  if (callback === undefined) return;
  const state = Blockly.serialization.workspaces.save(workspace);
  callback(JSON.stringify(state));
}

// ----------------------------------------------------------------
// The two layouts: wide and narrow.
//
// The shell arranges the same pieces two ways (docs/SPEC.md,
// "Homage boundary"), and this file and the Clay stylesheet
// (style/src/Stroke/Web/Styles.hs, ADR 0014) switch together at
// one width: NARROW_MAX_WIDTH_PX, which the stylesheet uses in
// its media query and the glue uses for the matchMedia query in
// initEditor below. If one moves, the other must move with it.
//
// Wide: the palette stands open on the left, Scratch-style. The
// flyout does not auto-close, so choosing a category swaps what
// the flyout shows and dragging a block out leaves it standing.
//
// Narrow: the stage becomes a strip across the top (the
// stylesheet's half of the switch) and the palette stops
// standing. It becomes a sheet over the workspace - the toolbox,
// category strip and flyout together, shown and hidden through
// the toolbox's own visibility switch and selection methods -
// which the Blocks button created in initEditor opens. The sheet
// closes when a block is dragged out of it (the block-create
// event the drag ends in), when the backdrop behind it is
// tapped, or when the button is pressed again. While the sheet
// is open the flyout auto-closes, so it is out of the way the
// moment a drag leaves it, and closing the sheet proper is the
// create event's work in the change listener below.
//
// The workspace itself is never re-injected for a switch, so the
// program in it survives untouched: the same object keeps
// evaluating. The verification harness proves exactly that.
const NARROW_MAX_WIDTH_PX = 720;

let narrowLayout = false;
let paletteSheetOpen = false;
let paletteButton: HTMLButtonElement | null = null;
let paletteBackdrop: HTMLDivElement | null = null;

// The category the sheet reopens on, remembered by position:
// hiding the palette clears its selection, so afterwards there
// is no selection left to ask where the learner was.
let lastCategoryPosition = 0;

function currentToolbox(): IToolbox | null {
  return workspace === null ? null : workspace.getToolbox();
}

// Remember the selected category's position, against the
// palette being hidden before it is shown again.
function rememberCategoryPosition(toolbox: IToolbox): void {
  const selected = toolbox.getSelectedItem();
  if (selected === null) return;
  const position = toolbox.getToolboxItems().indexOf(selected);
  if (position >= 0) lastCategoryPosition = position;
}

// The sheet's furniture back to its closed state: backdrop
// hidden, button offering to open again.
function closeSheetChrome(): void {
  paletteSheetOpen = false;
  if (paletteBackdrop !== null) paletteBackdrop.hidden = true;
  if (paletteButton !== null) {
    paletteButton.textContent = 'Blocks';
    paletteButton.setAttribute('aria-expanded', 'false');
  }
}

// Open the palette as the narrow layout's sheet, on the category
// the learner last used. Selecting a category is what shows the
// flyout; the toolbox's visibility switch shows the strip.
function showPaletteSheet(): void {
  const toolbox = currentToolbox();
  if (toolbox === null) return;
  toolbox.setVisible(true);
  toolbox.selectItemByPosition(lastCategoryPosition);
  paletteSheetOpen = true;
  if (paletteBackdrop !== null) paletteBackdrop.hidden = false;
  if (paletteButton !== null) {
    paletteButton.textContent = 'Close';
    paletteButton.setAttribute('aria-expanded', 'true');
  }
}

// Hide the palette entirely: clearing the selection hides the
// flyout, the visibility switch hides the strip.
function hidePalette(): void {
  const toolbox = currentToolbox();
  if (toolbox !== null) {
    rememberCategoryPosition(toolbox);
    toolbox.clearSelection();
    toolbox.setVisible(false);
  }
  closeSheetChrome();
}

// Put the palette into the current layout's arrangement: the
// sheet, closed, in the narrow layout; standing open in the wide
// one, on the category the learner last used if a switch cleared
// the selection. The flyout's autoClose is each layout's own
// answer to what a drag out of the palette should do to it.
function applyLayout(): void {
  if (workspace === null) return;
  const flyout = workspace.getFlyout();
  if (flyout !== null) {
    flyout.autoClose = narrowLayout;
  }
  const toolbox = currentToolbox();
  if (toolbox === null) return;
  if (narrowLayout) {
    hidePalette();
  } else {
    toolbox.setVisible(true);
    if (toolbox.getSelectedItem() === null) {
      toolbox.selectItemByPosition(lastCategoryPosition);
    }
    closeSheetChrome();
  }
  Blockly.svgResize(workspace);
}

function initEditor(): boolean {
  const host = document.getElementById('blockly-workspace');
  if (host === null) return false;
  if (window.strokeOnWorkspaceChanged === undefined) return false;

  const injected = Blockly.inject(host, {
    toolbox: toolbox,
    renderer: 'zelos',
    sounds: false,
    trashcan: true,
    zoom: {controls: true, wheel: true, startScale: 0.9},
    grid: {spacing: 24, length: 2, colour: '#d8dee9', snap: true},
  });
  workspace = injected;

  // The verification harness (apps/web/verify) and curious readers
  // can reach the workspace here; it is Blockly's surface, and the
  // canonical program remains the JSON the core parses.
  window.strokeWorkspace = injected;

  // The narrow layout's furniture, created here because the sheet
  // is the glue's behaviour: a Blocks button that opens the
  // palette sheet (and closes it again), and a backdrop behind
  // the sheet that a tap on it closes. Both live beside the
  // workspace in the shell's main element; the stylesheet shows
  // them only in the narrow layout and dresses them there.
  const mainElement = host.parentElement;
  if (mainElement !== null) {
    paletteButton = document.createElement('button');
    paletteButton.id = 'blocks-button';
    paletteButton.type = 'button';
    paletteButton.textContent = 'Blocks';
    paletteButton.setAttribute('aria-expanded', 'false');
    paletteButton.addEventListener('click', () => {
      if (!narrowLayout) return;
      if (paletteSheetOpen) {
        hidePalette();
      } else {
        showPaletteSheet();
      }
    });
    mainElement.appendChild(paletteButton);

    paletteBackdrop = document.createElement('div');
    paletteBackdrop.id = 'palette-backdrop';
    paletteBackdrop.hidden = true;
    paletteBackdrop.addEventListener('click', () => {
      hidePalette();
    });
    mainElement.appendChild(paletteBackdrop);
  }

  // The layout switch itself: the media query is the one width
  // both halves of the shell switch at (see the layout section
  // above), and its change event is what a resize or a rotation
  // arrives as.
  const narrowQuery = window.matchMedia(
    `(max-width: ${NARROW_MAX_WIDTH_PX}px)`,
  );
  narrowLayout = narrowQuery.matches;
  narrowQuery.addEventListener('change', (event) => {
    narrowLayout = event.matches;
    applyLayout();
  });
  applyLayout();

  injected.addChangeListener((event) => {
    if (event.isUiEvent) return;
    // A block arriving in the workspace while the sheet is open
    // is a block dragged out of it: the sheet has done its job
    // and closes. In the wide layout the palette stands, and
    // this does nothing.
    if (
      narrowLayout &&
      paletteSheetOpen &&
      event.type === Blockly.Events.BLOCK_CREATE
    ) {
      hidePalette();
    }
    reportWorkspace();
  });
  window.addEventListener('resize', () => {
    Blockly.svgResize(injected);
  });

  // Report the starting state too, so the console describes the
  // empty workspace honestly instead of waiting for a first edit.
  reportWorkspace();
  return true;
}

const initTimer = window.setInterval(() => {
  if (initEditor()) window.clearInterval(initTimer);
}, 50);
