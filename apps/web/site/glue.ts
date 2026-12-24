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
import type { WorkspaceSvg } from 'blockly';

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

  // The palette stays open, Scratch-style: the flyout does not
  // auto-close, so choosing a category swaps what the flyout
  // shows and dragging a block out leaves it standing. The first
  // category starts selected, so the palette is open from the
  // start rather than waiting for a first click. autoClose is
  // the flyout's own public switch for exactly this.
  const flyout = injected.getFlyout();
  if (flyout !== null) {
    flyout.autoClose = false;
  }
  const injectedToolbox = injected.getToolbox();
  if (injectedToolbox !== null) {
    injectedToolbox.selectItemByPosition(0);
  }

  // The verification harness (apps/web/verify) and curious readers
  // can reach the workspace here; it is Blockly's surface, and the
  // canonical program remains the JSON the core parses.
  window.strokeWorkspace = injected;

  injected.addChangeListener((event) => {
    if (event.isUiEvent) return;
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
