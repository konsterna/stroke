// Tags: the sheets tied to blocks, and the menu that adds
// to them (ADR 0027).
//
// A tag is a claim about what a block answers, stated as
// notation on its row - the answer alone, or "for (x = 3)"
// and the answer it gives for that input, or, on the
// activity frame, "after (tick 2)" and the model the run
// arrives at - and Stroke has tags instead of comments:
// where Scratch's block menu offers Add Comment and a
// yellow note of free prose, Stroke's offers Add Tag and a
// sheet whose words are claims the editor checks. These
// files are the sheets' drawing and handling, in the glue's
// half of the shell: the claims live in each block's own
// serialization data (Blockly's `data` string, which rides
// through saves, loads, and the autosave untouched, so the
// project format never changes), the states are the Haskell
// shell's - the core checks every tag on every workspace
// report and hands the outcomes over through
// window.strokeSetTagStates, worded and ready - and these
// files keep the two in step: one sheet per tagged block,
// tied to it by a rope, the tags as rows in the sheet. The
// family is split along its seams, one part to a file under
// tags/: store.ts carries the stored form, states.ts the
// shell's reports, look.ts the colours and measures the
// parts share, row.ts the row and its editor, sheet.ts the
// sheet and its layer, and icon.ts the block's glyph. This
// file keeps what is left: the menu, and the keeping of the
// workspace's sheets in step.
//
// The sheet is the glue's own drawing, not a Blockly bubble:
// a note a learner drags away from its block - Scratch's
// comment, standing across the canvas on the end of a long
// line - needs a straight rope drawn from the block to the
// sheet, and a bubble's tail is a short curve that hugs its
// block, so the association would read weakly. The sheets
// and their ropes are SVG in a layer of the glue's own,
// inside the block canvas, so they stand in workspace
// coordinates and the canvas's own transform carries them
// through pans and zooms; their places are recomputed from
// the blocks' live geometry whenever anything moves, never
// cached. A sheet wears Scratch's comment form - a header
// band across the top, its collapse triangle at the left and
// its close at the right, the rows below, a fine border, and
// a resize grip at the bottom-right - in Stroke's own colours
// and glyphs. Dragging a sheet by its band moves it, and the
// offset (and a width taken at the grip) rides in the tag
// envelope, so a save keeps the arrangement; the core reads
// only the claims and never sees the placement.
//
// The files are companion scripts to glue.ts, in its style:
// no module syntax, names shared with the glue on purpose.
// Their Blockly types come through the import types below
// rather than an import statement, so the files stay scripts
// whose names are shared, as the category modules under
// blocks/ are; an import would make it a module and its names
// its own (site/tsconfig.json, on moduleDetection). They load
// before glue.js (index.html), because the glue calls
// syncTagNotes on every workspace report and installTags when
// it injects.
type BlockSvg = import('blockly').BlockSvg;
type WorkspaceSvg = import('blockly').WorkspaceSvg;
type Size = import('blockly').utils.Size;
type Coordinate = import('blockly').utils.Coordinate;

// ----------------------------------------------------------------
// The menu, and keeping the workspace's sheets in step.

// The blocks a tag cannot stand on: the match case and the
// pattern blocks (not expressions), and the containers'
// scaffolding blocks, which are not programs at all.
// Everything else the editor defines is an expression a tag
// may stand on - and the activity frame, whose tags claim
// what its runs arrive at (ADR 0027, second form).
const UNTAGGABLE_TYPES: ReadonlySet<string> = new Set([
  'stroke_match_case',
  'stroke_chain_container',
  'stroke_chain_item',
  'stroke_list_container',
  'stroke_list_item',
]);

function isTaggableBlock(block: BlockSvg): boolean {
  return (
    block.type.startsWith('stroke_') &&
    !UNTAGGABLE_TYPES.has(block.type) &&
    !block.type.startsWith('stroke_pattern_')
  );
}

// Add a tag to a block, from the menu: a fresh claim with an
// empty expected answer, written into the block's data - a
// new row in the block's sheet, or the sheet itself if the
// block had none - its editor open in the row: the learner's
// next act is typing the answer they claim. A block whose
// data does not read gains the fresh tag in place of the
// unreadable envelope, as an edit of that row would.
function addTagToBlock(block: BlockSvg): void {
  const stored = readStoredBlock(block);
  const tags: StoredTag[] =
    stored.form.kind === 'tags' ? [...stored.form.tags] : [];
  tags.push({expected: '', readable: true});
  writeStoredBlock(block, tags, stored.placement);
  tagReportChange?.();
  syncTagNotes(block.workspace);
  liveSheets.get(block.id)?.openEditor(tags.length - 1, true);
}

// The one thing this file needs from the glue: the way to
// report a workspace change made here (a tag written or
// removed, a sheet dragged), which the glue owns - it
// serializes, autosaves, and hands the workspace to the
// shell. installTags is called when the glue injects the
// editor; the menu below can only be reached after that, so
// the callback is always standing when a tag changes.
let tagReportChange: (() => void) | null = null;

// The Color Mode's reach into the sheets (ADR 0030): swap the
// look's palette and redraw every standing sheet in it. The
// glue calls this from its mode application; the workspace is
// the glue's, handed over with the call.
function applyTagColorMode(mode: StrokeColorMode, workspace: WorkspaceSvg): void {
  setSheetColorMode(mode);
  syncTagNotes(workspace);
}

function installTags(reportChange: () => void): void {
  tagReportChange = reportChange;  // The window's half of every sheet drag: the move and the
  // release arrive here, wherever the pointer has got to.
  window.addEventListener('pointermove', (event) => {
    activeSheetDrag?.sheet.dragTo(event.clientX, event.clientY);
  });
  window.addEventListener('pointerup', () => {
    activeSheetDrag?.sheet.endDrag();
  });
  // A resize recomputes nothing of the sheets' own - they
  // stand in workspace coordinates, which a window's size
  // does not move - but a relayout is cheap insurance against
  // the canvas having been re-placed under them.
  window.addEventListener('resize', () => {
    for (const sheet of liveSheets.values()) sheet.layout();
  });
}

// Keep every block's icon and sheet in step with its data: a
// block carrying tags has the icon and the sheet, a block
// left with none loses both. Called by the glue on every
// workspace report, which is every change - including the
// loads that bring tags in with a project.
function syncTagNotes(workspace: WorkspaceSvg): void {
  const layer = tagLayer(workspace);
  const seen = new Set<string>();
  for (const block of workspace.getAllBlocks(false)) {
    const stored = readStoredBlock(block);
    const icon = block.getIcon(TagIcon.TYPE);
    if (stored.form.kind === 'none') {
      if (icon !== undefined) block.removeIcon(TagIcon.TYPE);
      liveSheets.get(block.id)?.dispose();
    } else {
      seen.add(block.id);
      if (icon === undefined) block.addIcon(new TagIcon(block));
      let sheet = liveSheets.get(block.id);
      if (sheet !== undefined && !sheet.isFor(block)) {
        // The block under this id is a new object - a load
        // replaced it - and the standing sheet belongs to the
        // disposed one. It goes, and a fresh sheet reads the
        // new block's own envelope, placement and all.
        sheet.dispose();
        sheet = undefined;
      }
      if (sheet === undefined && layer !== null) {
        sheet = new TagSheet(workspace, block, layer, stored.placement);
        liveSheets.set(block.id, sheet);
      }
      sheet?.syncTags();
    }
  }
  for (const sheet of Array.from(liveSheets.values())) {
    if (sheet.workspace === workspace && !seen.has(sheet.blockId)) {
      sheet.dispose();
    }
  }
}

// The menu item, registered at this file's load - Blockly is
// already standing (index.html loads it first) - in the seat
// the comment item held: weight 2, after Duplicate, where a
// Scratch learner's eye goes for "add a note to this block".
// The comment item itself is unregistered, not hidden: Stroke
// has no comments (ADR 0027), and an unregistered item is an
// absence a check can state, not a presence behind a
// precondition. The workspace is also injected with comments
// off (glue.ts), which closes the paths that do not go
// through the menu.
Blockly.ContextMenuRegistry.registry.unregister('blockComment');
Blockly.ContextMenuRegistry.registry.register({
  displayText: tr('Add Tag'),
  preconditionFn(scope) {
    const block = scope.block;
    if (
      block === undefined ||
      block.isInFlyout ||
      !block.isEditable() ||
      block.isCollapsed() ||
      block.workspace.isMutator
    ) {
      return 'hidden';
    }
    return isTaggableBlock(block) ? 'enabled' : 'hidden';
  },
  callback(scope) {
    const block = scope.block;
    if (block !== undefined) addTagToBlock(block);
  },
  scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
  id: 'strokeAddTag',
  weight: 2,
});
