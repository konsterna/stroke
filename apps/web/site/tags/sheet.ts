// Tags: the sheet (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is the
// sheet itself: the layer it stands in inside the block
// canvas, the paper with its band and its rows, its rope
// to its block, and the drags that move and widen it.

// ----------------------------------------------------------------
// The sheet's layer: the glue's own groups inside the block
// canvas.
//
// The layering is blocks at the bottom, the ropes above the
// blocks, the sheets above the ropes: the ropes group
// stands after the blocks in the canvas, and the sheets
// group after it, so a sheet caps its rope's far end and a
// rope crossing an intervening block on its way to a far
// sheet is drawn over the block it crosses, the association
// readable at the crossing. A block rendered after the
// layer was made would land after the groups and stand
// over the ropes, so fetching the standing layer lifts its
// groups back to the canvas's end - and fetching happens
// on every workspace report, through syncTagNotes below,
// which is every change there is. Standing inside the
// block canvas is what puts the sheets in workspace
// coordinates: the canvas's own transform - pan, scroll,
// zoom - carries them, and nothing here translates between
// coordinate systems but the drag handlers, which divide
// by the scale.

interface TagLayer {
  readonly ropesGroup: SVGGElement;
  readonly sheetsGroup: SVGGElement;
}

const tagLayers = new WeakMap<WorkspaceSvg, TagLayer>();

function tagLayer(workspace: WorkspaceSvg): TagLayer | null {
  const standing = tagLayers.get(workspace);
  if (standing !== undefined) {
    const canvas = workspace.getCanvas();
    if (canvas !== null) {
      canvas.appendChild(standing.ropesGroup);
      canvas.appendChild(standing.sheetsGroup);
    }
    return standing;
  }
  const canvas = workspace.getCanvas();
  if (canvas === null) return null;
  const dom = Blockly.utils.dom;
  const svg = Blockly.utils.Svg;
  const ropesGroup = dom.createSvgElement(
    svg.G,
    {'class': 'stroke-tag-ropes'},
    canvas,
  ) as SVGGElement;
  const sheetsGroup = dom.createSvgElement(
    svg.G,
    {'class': 'stroke-tag-sheets'},
    canvas,
  ) as SVGGElement;
  const layer: TagLayer = {ropesGroup, sheetsGroup};
  tagLayers.set(workspace, layer);
  return layer;
}

// ----------------------------------------------------------------
// The sheet: one block's tags, as one sheet of paper.
//
// The form is Scratch's comment, in Stroke's own colours and
// glyphs: a rectangle of pale paper with a fine border, a
// header band across the top in a deeper tone of the same
// family - the collapse triangle at its left, the word
// "tags", the close at its right - the rows below it, and
// the resize grip at the bottom-right corner. The band is
// the sheet's handle: dragging it moves the sheet, and the
// sheet's rope follows. The close takes the whole sheet -
// every tag on the block - as the rows' own removes take
// one tag each. Collapsing folds the sheet to its band; the
// rope stays tied on. The sheet's text wears no blocklyText
// class: Blockly paints that class's words white, for text
// on coloured blocks, and a sheet's words are dark on pale
// paper - their font is style.css's, their fills their own
// attributes.

// A sheet drag in flight: the sheet, the kind (the band
// moves it, the grip widens it), where the pointer started,
// and where the placement stood then. One drag at a time,
// as one drag is all a pointer makes.
interface SheetDrag {
  readonly sheet: TagSheet;
  readonly kind: 'move' | 'resize';
  readonly startX: number;
  readonly startY: number;
  readonly startDx: number;
  readonly startDy: number;
  readonly startWidth: number | null;
  moved: boolean;
}

let activeSheetDrag: SheetDrag | null = null;

class TagSheet implements TagRowHost {
  readonly workspace: WorkspaceSvg;
  readonly blockId: string;
  private readonly block: BlockSvg;
  private readonly root: SVGGElement;
  private readonly rope: SVGLineElement;
  private readonly paper: SVGRectElement;
  private readonly band: SVGRectElement;
  private readonly chevron: SVGTextElement;
  private readonly closeGroup: SVGGElement;
  private readonly rowsGroup: SVGGElement;
  private readonly gripPath: SVGPathElement;
  private rows: TagRow[] = [];
  private editingIndex: number | null = null;
  private pendingEditorIndex: number | null = null;
  private collapsed = false;
  private hidden = false;
  private placement: SheetPlacement;
  private sheetWidth = 0;

  constructor(
    workspace: WorkspaceSvg,
    block: BlockSvg,
    layer: TagLayer,
    placement: SheetPlacement,
  ) {
    this.workspace = workspace;
    this.block = block;
    this.blockId = block.id;
    this.placement = {...placement};
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;

    this.rope = dom.createSvgElement(
      svg.LINE,
      {
        'class': 'stroke-tag-rope',
        'data-tag-block': block.id,
        'stroke': SHEET_LOOK.rope,
        'stroke-width': 1.5,
      },
      layer.ropesGroup,
    ) as SVGLineElement;

    this.root = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-sheet', 'data-tag-block': block.id},
      layer.sheetsGroup,
    ) as SVGGElement;

    this.paper = dom.createSvgElement(
      svg.RECT,
      {
        'class': 'stroke-tag-paper',
        'x': 0,
        'y': 0,
        'fill': SHEET_LOOK.paper,
        'stroke': SHEET_LOOK.border,
        'stroke-width': 1,
      },
      this.root,
    ) as SVGRectElement;
    this.band = dom.createSvgElement(
      svg.RECT,
      {
        'class': 'stroke-tag-band',
        'x': 0,
        'y': 0,
        'height': BAND_HEIGHT,
        'fill': SHEET_LOOK.band,
      },
      this.root,
    ) as SVGRectElement;
    // The band is the sheet's handle: a press on it starts
    // the drag that moves the sheet (see beginDrag), and the
    // press is the sheet's, never the workspace's.
    this.band.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      this.beginDrag('move', event);
    });

    const collapseGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-collapse'},
      this.root,
    ) as SVGGElement;
    dom.createSvgElement(
      svg.RECT,
      {x: 0, y: 0, width: 22, height: BAND_HEIGHT, fill: '#000000', 'fill-opacity': 0},
      collapseGroup,
    );
    this.chevron = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 11,
        'y': 15,
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': SHEET_LOOK.faded,
      },
      collapseGroup,
    ) as SVGTextElement;
    this.chevron.appendChild(document.createTextNode('▾'));
    collapseGroup.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    collapseGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.collapsed = !this.collapsed;
      this.layout();
    });

    const title = dom.createSvgElement(
      svg.TEXT,
      {'x': 26, 'y': 15, 'font-size': 10, 'fill': SHEET_LOOK.faded},
      this.root,
    ) as SVGTextElement;
    title.appendChild(document.createTextNode(tr('tags')));
    title.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      this.beginDrag('move', event);
    });

    this.closeGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-close'},
      this.root,
    ) as SVGGElement;
    dom.createSvgElement(
      svg.RECT,
      {x: -11, y: 0, width: 22, height: BAND_HEIGHT, fill: '#000000', 'fill-opacity': 0},
      this.closeGroup,
    );
    const closeGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': SHEET_LOOK.faded,
        'y': 15,
      },
      this.closeGroup,
    ) as SVGTextElement;
    closeGlyph.appendChild(document.createTextNode('✕'));
    this.closeGroup.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.closeGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.closeSheet();
    });

    this.rowsGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-rows'},
      this.root,
    ) as SVGGElement;

    // The resize grip: two short diagonal strokes at the
    // bottom-right corner, Scratch's corner furniture. A
    // press on it starts the drag that widens the sheet.
    this.gripPath = dom.createSvgElement(
      svg.PATH,
      {
        'class': 'stroke-tag-grip',
        'stroke': SHEET_LOOK.faded,
        'stroke-width': 1.2,
        'fill': 'none',
      },
      this.root,
    ) as SVGPathElement;
    this.gripPath.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      this.beginDrag('resize', event);
    });
  }

  // Whether this sheet stands on that block object: a load
  // replaces the blocks under their ids, and a sheet left
  // standing on a disposed block would write its tags and
  // its placement into a block nothing reads.
  isFor(block: BlockSvg): boolean {
    return this.block === block;
  }

  // Bring the rows in line with the block's stored tags: the
  // rows are rebuilt when the count changes (a load, an edit
  // elsewhere), and only reworded when it does not, so an
  // open editor is never torn down by a report.
  syncTags(): void {
    const stored = readStoredBlock(this.block);
    if (stored.form.kind === 'none') return;
    const count =
      stored.form.kind === 'unreadable' ? 1 : stored.form.tags.length;
    if (count !== this.rows.length) {
      for (const rowGroup of Array.from(this.rowsGroup.children)) {
        rowGroup.remove();
      }
      this.rows = [];
      for (let index = 0; index < count; index++) {
        this.rows.push(new TagRow(this.rowsGroup, this, index));
      }
      if (this.editingIndex !== null && this.editingIndex >= count) {
        this.editingIndex = null;
      }
    }
    this.refreshFaces();
    this.layout();
  }

  // Reword every row from the shell's latest report for this
  // block. A row being edited keeps its editor; its face is
  // reworded when the edit finishes. The one exception is an
  // editor opened by Add Tag itself: it opened before the
  // shell's first report for its block could arrive, so the
  // facts it adapts to - the parameter names, the answer's
  // kind - were not yet the page's to give. When that report
  // lands, a still-pristine editor is rebuilt with them; one
  // the learner has written in is left exactly as it stands.
  refreshFaces(): void {
    const states = tagStatesByBlock.get(this.blockId);
    this.rows.forEach((row, index) => {
      if (index === this.editingIndex) return;
      const data = states?.[index];
      if (data !== undefined) {
        row.showFace(
          data.lead,
          data.bindings,
          data.answer,
          data.actual,
          data.below,
          data.state,
        );
      } else {
        row.showFace(null, '', '', null, '', 'blind');
      }
    });
    if (this.pendingEditorIndex !== null) {
      const pending = this.pendingEditorIndex;
      this.pendingEditorIndex = null;
      const row = this.rows[pending];
      if (
        row !== undefined &&
        this.editingIndex === pending &&
        row.isPristine()
      ) {
        this.openEditor(pending);
      }
    }
    this.layout();
  }

  // Open one row's editor, closing any other: one tag is
  // edited at a time, as one comment is in Scratch. The
  // editor is told what its target is - the frame's editor
  // writes events, a function's completes its given names
  // from the parameters and adapts its answer blank to the
  // answer's kind - from the shell's latest report for the
  // row, the facts being the check's own. An editor opened
  // by Add Tag (fromAdd) opened before that report could
  // exist for its block; it is marked pending, and the first
  // report to land rebuilds it while it stands pristine
  // (refreshFaces above).
  openEditor(index: number, fromAdd = false): void {
    const row = this.rows[index];
    if (row === undefined) return;
    this.pendingEditorIndex = fromAdd ? index : null;
    this.rows.forEach((other, otherIndex) => {
      if (otherIndex !== index && other.isEditing()) other.showView();
    });
    this.editingIndex = index;
    const stored = readStoredBlock(this.block);
    const tag: StoredTag =
      stored.form.kind === 'tags'
        ? (stored.form.tags[index] ?? {expected: '', readable: false})
        : {expected: '', readable: false};
    const notes = tagStatesByBlock.get(this.blockId);
    const data = notes?.[index];
    row.showEditor(tag, {
      activity: this.block.type === 'stroke_activity',
      // The parameter names are the target's, the same for
      // every row on the block: a row whose own report has
      // not landed yet - a tag just added - borrows them from
      // a sibling's note, and the pending rebuild corrects
      // the rest when its report arrives. The answer's kind
      // is the tag's own, and is never borrowed.
      params: data?.params ?? notes?.[0]?.params ?? [],
      answerKind: data?.answerKind ?? null,
    });
    this.layout();
  }

  rowEditRequested(index: number): void {
    this.openEditor(index);
  }

  // The editor grew or shrank a row: the sheet lays out
  // again around it.
  rowLayoutChanged(): void {
    this.layout();
  }

  // An edit finished: the tag the editor stated is written
  // into the block's data in the row's place - or, for an
  // unreadable envelope, as the one tag that replaces it,
  // the learner's own words standing where the corrupt ones
  // were. The workspace is reported, so the shell re-checks
  // and the autosave keeps the tag with the program.
  rowEdited(index: number, replacement: StoredTag): void {
    const stored = readStoredBlock(this.block);
    let tags: StoredTag[];
    if (stored.form.kind === 'tags') {
      tags = [...stored.form.tags];
      tags[index] = replacement;
    } else {
      tags = [replacement];
    }
    writeStoredBlock(this.block, tags, this.placement);
    this.editingIndex = null;
    this.rows[index]?.showView();
    tagReportChange?.();
    syncTagNotes(this.workspace);
  }

  // A tag removed from its row: the row leaves the list - or,
  // for an unreadable envelope, the whole data goes, that
  // being the only tag it ever had. The block is reported and
  // resynced, so a block left with no tags loses its sheet
  // with its last row.
  rowRemoved(index: number): void {
    const stored = readStoredBlock(this.block);
    if (stored.form.kind === 'tags') {
      writeStoredBlock(
        this.block,
        stored.form.tags.filter((_, tagIndex) => tagIndex !== index),
        this.placement,
      );
    } else {
      writeStoredBlock(this.block, [], this.placement);
    }
    if (this.editingIndex === index) this.editingIndex = null;
    tagReportChange?.();
    syncTagNotes(this.workspace);
  }

  // The sheet's close: every tag on the block goes, as one
  // press on a Scratch comment's close takes the comment.
  // The report that follows disposes the sheet itself.
  private closeSheet(): void {
    writeStoredBlock(this.block, [], this.placement);
    tagReportChange?.();
    syncTagNotes(this.workspace);
  }

  // A collapsed block hides its sheet with itself; standing
  // back up brings it back. The rope hides with it - a rope
  // to a hidden sheet would point at nothing.
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.applyVisibility();
  }

  private applyVisibility(): void {
    const display = this.hidden ? 'none' : 'block';
    this.root.style.display = display;
    this.rope.style.display = display;
  }

  // Lay the sheet out where it stands and draw its rope:
  // the sheet beside its block at the placement's offset,
  // its size from its rows (or the learner's chosen width),
  // the rope a straight line from the block's right edge at
  // its middle height to the sheet's left edge at its own.
  // Everything is recomputed from the block's live geometry,
  // so a moved block, a grown sheet, and a dragged sheet all
  // leave the rope true.
  layout(): void {
    let contentWidth = MIN_SHEET_WIDTH;
    for (const row of this.rows) {
      contentWidth = Math.max(contentWidth, row.contentWidth());
    }
    const width =
      this.placement.width === null
        ? contentWidth
        : Math.min(
            MAX_SHEET_WIDTH,
            Math.max(MIN_SHEET_WIDTH, this.placement.width),
          );
    let rowsHeight = 0;
    if (!this.collapsed) {
      let top = BAND_HEIGHT + 8;
      for (const row of this.rows) {
        const height = row.layout(top, width);
        top += height + 4;
        rowsHeight = top - BAND_HEIGHT;
      }
    }
    const height = this.collapsed ? BAND_HEIGHT : BAND_HEIGHT + rowsHeight + 2;
    this.sheetWidth = width;
    this.rowsGroup.style.display = this.collapsed ? 'none' : 'block';

    this.paper.setAttribute('width', String(width));
    this.paper.setAttribute('height', String(height));
    this.band.setAttribute('width', String(width));
    this.chevron.textContent = this.collapsed ? '▸' : '▾';
    this.closeGroup.setAttribute(
      'transform',
      `translate(${width - 11}, 0)`,
    );
    this.gripPath.setAttribute(
      'd',
      `M ${width - 13} ${height - 4} L ${width - 4} ${height - 13} ` +
        `M ${width - 8} ${height - 4} L ${width - 4} ${height - 8}`,
    );
    this.gripPath.style.display = this.collapsed ? 'none' : 'block';

    const at = this.block.getRelativeToSurfaceXY();
    const size = this.block.getHeightWidth();
    const sheetX = at.x + size.width + SHEET_GAP + this.placement.dx;
    const sheetY = at.y + this.placement.dy;
    this.root.setAttribute('transform', `translate(${sheetX}, ${sheetY})`);
    this.rope.setAttribute('x1', String(at.x + size.width));
    this.rope.setAttribute('y1', String(at.y + size.height / 2));
    this.rope.setAttribute('x2', String(sheetX));
    this.rope.setAttribute('y2', String(sheetY + height / 2));
  }

  // Begin a drag of this sheet: by the band, a move; by the
  // grip, a widening. The drag itself is the window's (see
  // the listeners in installTags): a drag leaves the sheet
  // long before it ends, so the sheet cannot hold it.
  private beginDrag(kind: 'move' | 'resize', event: PointerEvent): void {
    activeSheetDrag = {
      sheet: this,
      kind,
      startX: event.clientX,
      startY: event.clientY,
      startDx: this.placement.dx,
      startDy: this.placement.dy,
      startWidth:
        this.placement.width === null ? this.sheetWidth : this.placement.width,
      moved: false,
    };
  }

  // The window's half of a drag: the pointer's travel, in
  // workspace units (the screen's, divided by the scale),
  // becomes the placement's.
  dragTo(clientX: number, clientY: number): void {
    const drag = activeSheetDrag;
    if (drag === null || drag.sheet !== this) return;
    const scale = this.workspace.scale;
    const travelX = (clientX - drag.startX) / scale;
    const travelY = (clientY - drag.startY) / scale;
    if (travelX !== 0 || travelY !== 0) drag.moved = true;
    if (drag.kind === 'move') {
      this.placement.dx = drag.startDx + travelX;
      this.placement.dy = drag.startDy + travelY;
    } else {
      this.placement.width = Math.min(
        MAX_SHEET_WIDTH,
        Math.max(MIN_SHEET_WIDTH, (drag.startWidth ?? MIN_SHEET_WIDTH) + travelX),
      );
    }
    this.layout();
  }

  // A drag ended: a placement that moved is written into
  // the envelope beside the claims, and reported, so the
  // arrangement rides the autosave and the project file. A
  // press that never travelled writes nothing.
  endDrag(): void {
    const drag = activeSheetDrag;
    if (drag === null || drag.sheet !== this) return;
    activeSheetDrag = null;
    if (!drag.moved) return;
    const stored = readStoredBlock(this.block);
    if (stored.form.kind === 'tags') {
      writeStoredBlock(this.block, stored.form.tags, this.placement);
    }
    tagReportChange?.();
  }

  dispose(): void {
    this.root.remove();
    this.rope.remove();
    if (liveSheets.get(this.blockId) === this) {
      liveSheets.delete(this.blockId);
    }
    if (activeSheetDrag?.sheet === this) activeSheetDrag = null;
  }
}
