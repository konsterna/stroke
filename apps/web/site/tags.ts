// Tags: the sheets tied to blocks, and the menu that adds
// to them (ADR 0027).
//
// A tag is a claim about what a block's expression answers -
// "the answer is 6", or, on a function, "for 3, the answer is
// 6" - and Stroke has tags instead of comments: where Scratch's
// block menu offers Add Comment and a yellow note of free
// prose, Stroke's offers Add Tag and a sheet whose words are
// claims the editor checks. This file is the sheets' drawing
// and handling, in the glue's half of the shell: the claims
// live in each block's own serialization data (Blockly's
// `data` string, which rides through saves, loads, and the
// autosave untouched, so the project format never changes),
// the states are the Haskell shell's - the core checks every
// tag on every workspace report and hands the outcomes over
// through window.strokeSetTagStates, worded and ready - and
// this file keeps the two in step: one sheet per tagged
// block, tied to it by a rope, the tags as rows in the sheet.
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
// The file is a companion script to glue.ts, in its style: no
// module syntax, names shared with the glue on purpose. Its
// Blockly types come through the import types below rather
// than an import statement, so the file stays a script whose
// names are shared, as the category modules under blocks/
// are; an import would make it a module and its names its own
// (site/tsconfig.json, on moduleDetection). It loads before
// glue.js (index.html), because the glue calls syncTagNotes
// on every workspace report and installTags when it injects.
type BlockSvg = import('blockly').BlockSvg;
type WorkspaceSvg = import('blockly').WorkspaceSvg;
type Size = import('blockly').utils.Size;
type Coordinate = import('blockly').utils.Coordinate;

// ----------------------------------------------------------------
// The stored form: a block's tags in its data string.
//
// The envelope is one JSON object, {"strokeTags": [...]}, each
// entry the claim's two blanks as the learner typed them -
// "given" (absent for a value tag) and "expected" - as text.
// The texts are the core's to judge (its literal grammar owns
// what they mean); this file only carries them between the
// block and the row's editor, and reads them no more deeply
// than the row count needs. An entry the carrier cannot read
// is kept as an unreadable slot, in its place: the core reads
// entries one by one and reports each on its own, so the
// rows must line up with the core's count even then. Data
// whose envelope itself does not read is one unreadable slot.
//
// The envelope may also carry the sheet's placement, under
// "strokeTagSheet": the offset from the sheet's default
// standing place, and a width if the learner took one at the
// grip. The placement is the carrier's own business - the
// core looks up only "strokeTags" and reads past the rest -
// and an envelope without it (every envelope written before
// sheets could be dragged) reads as the default placement.

interface StoredTag {
  readonly given?: string;
  readonly expected: string;
  readonly readable: boolean;
}

type StoredTags =
  | {readonly kind: 'none'}
  | {readonly kind: 'unreadable'}
  | {readonly kind: 'tags'; readonly tags: readonly StoredTag[]};

// Where a block's sheet stands, beyond its default place
// beside the block: an offset in workspace units, and a
// width the learner chose, or null for the width the words
// ask for. The default is no offset and no chosen width.
interface SheetPlacement {
  dx: number;
  dy: number;
  width: number | null;
}

const DEFAULT_PLACEMENT: SheetPlacement = {dx: 0, dy: 0, width: null};

function placementIsDefault(placement: SheetPlacement): boolean {
  return (
    placement.dx === 0 && placement.dy === 0 && placement.width === null
  );
}

// Read a block's stored form whole: the tags, as the reader
// below reads them, and the sheet's placement, read as far
// as the carrier reads - an object with a numeric offset,
// and a numeric width if one is there. A placement that
// does not read is the default placement; it is furniture,
// not a claim, and no refusal rides on it.
function readStoredBlock(block: BlockSvg): {
  form: StoredTags;
  placement: SheetPlacement;
} {
  const data = block.data;
  if (data === null || data === '') {
    return {form: {kind: 'none'}, placement: {...DEFAULT_PLACEMENT}};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return {form: {kind: 'unreadable'}, placement: {...DEFAULT_PLACEMENT}};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {form: {kind: 'unreadable'}, placement: {...DEFAULT_PLACEMENT}};
  }
  const fields = new Map(Object.entries(parsed));
  const placement = readSheetPlacement(fields.get('strokeTagSheet'));
  const entries = fields.get('strokeTags');
  if (!Array.isArray(entries)) {
    return {form: {kind: 'unreadable'}, placement};
  }
  const tags: StoredTag[] = [];
  for (const entry of entries) {
    tags.push(readStoredTag(entry));
  }
  return {form: {kind: 'tags', tags}, placement};
}

function readSheetPlacement(value: unknown): SheetPlacement {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {...DEFAULT_PLACEMENT};
  }
  const fields = new Map(Object.entries(value));
  const dx = fields.get('dx');
  const dy = fields.get('dy');
  const width = fields.get('width');
  if (typeof dx !== 'number' || typeof dy !== 'number') {
    return {...DEFAULT_PLACEMENT};
  }
  return {
    dx,
    dy,
    width: typeof width === 'number' ? width : null,
  };
}

function readStoredTags(block: BlockSvg): StoredTags {
  return readStoredBlock(block).form;
}

// One entry of the envelope, read as far as the carrier
// reads: an object whose expected (and given, if present) is
// a text. Anything else is an unreadable slot, kept in place.
function readStoredTag(entry: unknown): StoredTag {
  const unreadable: StoredTag = {expected: '', readable: false};
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    return unreadable;
  }
  const fields = new Map(Object.entries(entry));
  const expected = fields.get('expected');
  const given = fields.get('given');
  if (typeof expected !== 'string') return unreadable;
  if (given === undefined) return {expected, readable: true};
  if (typeof given === 'string') return {given, expected, readable: true};
  return unreadable;
}

// Write a block's tags back into its data: the envelope the
// reader above reads, with the sheet's placement beside the
// claims when it is not the default - or no data at all when
// the list is empty: a block with no tags carries no tag
// data, so its serialization is the serialization it always
// had, placement and all forgotten with the tags.
function writeStoredBlock(
  block: BlockSvg,
  tags: readonly StoredTag[],
  placement: SheetPlacement,
): void {
  if (tags.length === 0) {
    block.data = null;
    return;
  }
  const envelope: {
    strokeTags: unknown;
    strokeTagSheet?: unknown;
  } = {
    strokeTags: tags.map((tag) =>
      tag.given === undefined
        ? {expected: tag.expected}
        : {given: tag.given, expected: tag.expected},
    ),
  };
  if (!placementIsDefault(placement)) {
    envelope.strokeTagSheet = {
      dx: Math.round(placement.dx),
      dy: Math.round(placement.dy),
      ...(placement.width === null
        ? {}
        : {width: Math.round(placement.width)}),
    };
  }
  block.data = JSON.stringify(envelope);
}

// The tags alone, written with the placement they were read
// with: the form the writers below use when the placement is
// not theirs to change.
function writeStoredTags(block: BlockSvg, tags: readonly StoredTag[]): void {
  writeStoredBlock(block, tags, readStoredBlock(block).placement);
}

// ----------------------------------------------------------------
// The states the shell hands over.
//
// One report per workspace change, whole: a map from block id
// to that block's rows, each with its claim, its verdict, and
// its state's name, all worded by the shell (ADR 0027: the
// wording is Format's, the drawing is this file's). The map is
// replaced with every report, never edited in place, so a
// block whose tags were removed simply stops appearing.

type TagNoteStateName = 'holds' | 'misses' | 'blind';

interface TagNoteData {
  readonly claim: string;
  readonly verdict: string;
  readonly state: TagNoteStateName;
}

const tagStatesByBlock = new Map<string, readonly TagNoteData[]>();

// Every live sheet, by its block's id, so a report can find
// the sheets it rewords and a sync can find the ones it
// keeps. Sheets register themselves when they are made and
// leave when they are disposed; the map is the page's, and
// holds nothing the workspace does not.
const liveSheets = new Map<string, TagSheet>();

// Read a report's JSON into the map it states, or null when
// the text is not the shape the shell writes. The shell is
// the only caller and it writes this shape; the check is the
// boundary discipline of ADR 0011, as in the glue's sound
// reader - untrusted text becomes a domain value here, or is
// refused.
function readTagStates(
  statesJson: string,
): Map<string, readonly TagNoteData[]> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(statesJson);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const states = new Map<string, readonly TagNoteData[]>();
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) return null;
    const fields = new Map(Object.entries(item));
    const block = fields.get('block');
    const notes = fields.get('notes');
    if (typeof block !== 'string' || !Array.isArray(notes)) return null;
    const readNotes: TagNoteData[] = [];
    for (const note of notes) {
      if (typeof note !== 'object' || note === null) return null;
      const noteFields = new Map(Object.entries(note));
      const claim = noteFields.get('claim');
      const verdict = noteFields.get('verdict');
      const state = noteFields.get('state');
      if (
        typeof claim !== 'string' ||
        typeof verdict !== 'string' ||
        (state !== 'holds' && state !== 'misses' && state !== 'blind')
      ) {
        return null;
      }
      readNotes.push({claim, verdict, state});
    }
    states.set(block, readNotes);
  }
  return states;
}

// The shell's receiver of tag reports, installed on the
// window: the reports arrive as one JSON text per workspace
// change, replace the standing map whole, and every live
// sheet rewords its rows from the new map.
function applyTagStates(statesJson: string): void {
  const states = readTagStates(statesJson);
  if (states === null) return;
  tagStatesByBlock.clear();
  for (const [blockId, notes] of states) {
    tagStatesByBlock.set(blockId, notes);
  }
  for (const sheet of liveSheets.values()) {
    sheet.refreshFaces();
  }
}

window.strokeSetTagStates = applyTagStates;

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

const SHEET_PAPER = '#F2F7E3';
const SHEET_BAND = '#DCEBC2';
const SHEET_BORDER = '#B9C8A8';
const SHEET_TEXT = '#263238';
const SHEET_FADED = '#5D6D7E';
const ROPE_COLOUR = '#7C8B6A';
const STATE_COLOURS: Record<TagNoteStateName, string> = {
  holds: '#27AE60',
  misses: '#E74C3C',
  blind: '#95A5A6',
};
const STATE_VERDICT_COLOURS: Record<TagNoteStateName, string> = {
  holds: '#1E8449',
  misses: '#C0392B',
  blind: '#5D6D7E',
};
const STATE_GLYPHS: Record<TagNoteStateName, string> = {
  holds: '✓',
  misses: '✗',
  blind: '?',
};

// The band's height, and the sheet's least widths: the band
// needs its two ends and its word, and a sheet narrower
// than its rows' furniture is no sheet at all.
const BAND_HEIGHT = 22;
const MIN_SHEET_WIDTH = 150;
const MAX_SHEET_WIDTH = 900;
// The rope's run: the sheet's default standing place is
// this far right of its block's edge.
const SHEET_GAP = 30;

// The editor's size, in workspace units: wide enough for the
// claim sentence with its two blanks, tall enough for the
// sentence, its hint, and its button.
const EDITOR_WIDTH = 264;
const EDITOR_HEIGHT = 110;

// What a row asks of its sheet: the three things a learner
// can do to a tag from its row.
interface TagRowHost {
  rowEditRequested(index: number): void;
  rowEdited(index: number, given: string, expected: string): void;
  rowRemoved(index: number): void;
}

class TagRow {
  private readonly host: TagRowHost;
  private readonly rowIndex: number;
  private readonly group: SVGGElement;
  private readonly chipGroup: SVGGElement;
  private readonly chipCircle: SVGCircleElement;
  private readonly chipGlyph: SVGTextElement;
  private readonly claimElement: SVGTextElement;
  private readonly verdictElement: SVGTextElement;
  private editorObject: SVGForeignObjectElement | null = null;
  private givenInput: HTMLInputElement | null = null;
  private expectedInput: HTMLInputElement | null = null;
  private editing = false;
  private faceClaim = '';
  private faceVerdict = '';
  private faceState: TagNoteStateName = 'blind';
  private laidOutHeight = 0;

  constructor(parent: SVGGElement, host: TagRowHost, index: number) {
    this.host = host;
    this.rowIndex = index;
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    this.group = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-row', 'data-tag-index': String(index)},
      parent,
    ) as SVGGElement;
    // A press on the row is the sheet's business, never the
    // workspace's: the workspace would read it as the start
    // of a pan or a block drag.
    this.group.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    this.chipGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-chip', 'data-state': 'blind'},
      this.group,
    ) as SVGGElement;
    this.chipCircle = dom.createSvgElement(
      svg.CIRCLE,
      {cx: 14, cy: 12, r: 7.5, fill: STATE_COLOURS.blind},
      this.chipGroup,
    ) as SVGCircleElement;
    this.chipGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 14,
        'y': 16,
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 'bold',
        'fill': '#FFFFFF',
      },
      this.chipGroup,
    ) as SVGTextElement;
    this.chipGlyph.appendChild(document.createTextNode('?'));

    this.claimElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 17,
        'class': 'stroke-tag-claim',
        'font-size': 13,
        'fill': SHEET_TEXT,
      },
      this.group,
    ) as SVGTextElement;
    this.verdictElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 35,
        'class': 'stroke-tag-verdict',
        'font-size': 12,
        'fill': STATE_VERDICT_COLOURS.blind,
      },
      this.group,
    ) as SVGTextElement;

    const removeGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-remove'},
      this.group,
    ) as SVGGElement;
    dom.createSvgElement(
      svg.RECT,
      {x: -11, y: -12, width: 22, height: 26, fill: '#000000', 'fill-opacity': 0},
      removeGroup,
    );
    const removeGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': SHEET_FADED,
      },
      removeGroup,
    ) as SVGTextElement;
    removeGlyph.appendChild(document.createTextNode('✕'));
    removeGroup.setAttribute('transform', 'translate(0, 17)');
    removeGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.host.rowRemoved(this.rowIndex);
    });
    this.group.addEventListener('click', () => {
      if (!this.editing) this.host.rowEditRequested(this.rowIndex);
    });
    // The remove button rides at the sheet's right edge; the
    // row's layout moves it there.
    this.removeGroup = removeGroup;
  }

  private readonly removeGroup: SVGGElement;

  isEditing(): boolean {
    return this.editing;
  }

  // The width this row's words ask for: the chip's place,
  // the longer of the claim and the verdict, and the remove
  // button's place. While editing, the editor's own width.
  contentWidth(): number {
    if (this.editing) return EDITOR_WIDTH + 16;
    const longest = Math.max(
      this.measuredWidth(this.claimElement, this.faceClaim),
      this.measuredWidth(this.verdictElement, this.faceVerdict),
    );
    return longest + 28 + 24;
  }

  // Lay the row out at a height in its sheet, across the
  // sheet's width, and answer the height it stands at.
  layout(top: number, width: number): number {
    this.group.setAttribute('transform', `translate(0, ${top})`);
    this.removeGroup.setAttribute(
      'transform',
      `translate(${width - 11}, 17)`,
    );
    if (this.editing) {
      this.chipGroup.style.display = 'none';
      this.claimElement.style.display = 'none';
      this.verdictElement.style.display = 'none';
      if (this.editorObject !== null) {
        this.editorObject.style.display = 'block';
      }
      this.laidOutHeight = EDITOR_HEIGHT + 6;
      return this.laidOutHeight;
    }
    if (this.editorObject !== null) {
      this.editorObject.style.display = 'none';
    }
    this.chipGroup.style.display = 'block';
    this.claimElement.style.display = 'block';
    this.chipGroup.setAttribute('data-state', this.faceState);
    this.chipCircle.setAttribute('fill', STATE_COLOURS[this.faceState]);
    this.chipGlyph.textContent = STATE_GLYPHS[this.faceState];
    this.claimElement.textContent = this.faceClaim;
    this.verdictElement.textContent = this.faceVerdict;
    this.verdictElement.setAttribute(
      'fill',
      STATE_VERDICT_COLOURS[this.faceState],
    );
    const hasVerdict = this.faceVerdict !== '';
    this.verdictElement.style.display = hasVerdict ? 'block' : 'none';
    this.laidOutHeight = hasVerdict ? 42 : 24;
    return this.laidOutHeight;
  }

  // Show a face: the claim, the verdict, and the state, as
  // the shell worded them. An empty claim and verdict - the
  // state has not arrived yet - leaves the chip standing
  // alone, which is honest: the tag is tied on, and its
  // check is on its way.
  showFace(claim: string, verdict: string, state: TagNoteStateName): void {
    this.faceClaim = claim;
    this.faceVerdict = verdict;
    this.faceState = state;
  }

  // Open the editor in the row, with the claim's two blanks
  // holding what the learner last typed there.
  showEditor(given: string, expected: string): void {
    this.editing = true;
    if (this.editorObject === null) {
      this.buildEditor();
    }
    if (this.givenInput !== null) this.givenInput.value = given;
    if (this.expectedInput !== null) this.expectedInput.value = expected;
    this.expectedInput?.focus();
  }

  // Close the editor, back to the row's face.
  showView(): void {
    this.editing = false;
  }

  // Build the editor once: a small form in a foreign object,
  // the claim as a sentence with two blanks - "for [3], the
  // answer is [6]" - with the hint that an empty "for" tags
  // the block's own answer, and the one button that finishes.
  // The form is HTML inside the sheet's SVG, the way
  // Blockly's own text-input bubble keeps its textarea.
  private buildEditor(): void {
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    const editorObject = dom.createSvgElement(
      svg.FOREIGNOBJECT,
      {x: 2, y: 2, width: EDITOR_WIDTH, height: EDITOR_HEIGHT},
      this.group,
    );
    this.editorObject = editorObject;

    const container = document.createElement('div');
    container.className = 'stroke-tag-editor';
    container.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    container.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    // A click inside the editor is the editor's, never the
    // row's: the row's own click opens the editor, and the
    // Done press that closes it must not bubble up and open
    // it again in the same gesture.
    container.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    const sentence = document.createElement('div');
    sentence.className = 'stroke-tag-sentence';
    const forWord = document.createElement('span');
    forWord.textContent = 'for ';
    const givenInput = document.createElement('input');
    givenInput.type = 'text';
    givenInput.className = 'stroke-tag-given';
    givenInput.size = 5;
    const answerWords = document.createElement('span');
    answerWords.textContent = ', the answer is ';
    const expectedInput = document.createElement('input');
    expectedInput.type = 'text';
    expectedInput.className = 'stroke-tag-expected';
    expectedInput.size = 7;
    sentence.append(forWord, givenInput, answerWords, expectedInput);

    const hint = document.createElement('div');
    hint.className = 'stroke-tag-hint';
    hint.textContent = 'Leave “for” empty to tag the block’s own answer.';

    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'stroke-tag-done';
    done.textContent = 'Done';
    done.addEventListener('click', () => {
      this.host.rowEdited(
        this.rowIndex,
        (this.givenInput?.value ?? '').trim(),
        (this.expectedInput?.value ?? '').trim(),
      );
    });

    container.append(sentence, hint, done);
    editorObject.appendChild(container);
    this.givenInput = givenInput;
    this.expectedInput = expectedInput;
  }

  // A text element's width, measured, with the character
  // estimate behind it: a headless DOM's measurements are
  // stubs, and the sheet must still be a sane size there.
  private measuredWidth(element: SVGTextElement, text: string): number {
    if (text === '') return 0;
    let measured = 0;
    try {
      measured = element.getComputedTextLength();
    } catch {
      measured = 0;
    }
    return Math.max(measured, text.length * 6.5);
  }
}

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
        'stroke': ROPE_COLOUR,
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
        'fill': SHEET_PAPER,
        'stroke': SHEET_BORDER,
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
        'fill': SHEET_BAND,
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
        'fill': SHEET_FADED,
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
      {'x': 26, 'y': 15, 'font-size': 10, 'fill': SHEET_FADED},
      this.root,
    ) as SVGTextElement;
    title.appendChild(document.createTextNode('tags'));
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
        'fill': SHEET_FADED,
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
        'stroke': SHEET_FADED,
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
  // reworded when the edit finishes.
  refreshFaces(): void {
    const states = tagStatesByBlock.get(this.blockId);
    this.rows.forEach((row, index) => {
      if (index === this.editingIndex) return;
      const data = states?.[index];
      if (data !== undefined) {
        row.showFace(data.claim, data.verdict, data.state);
      } else {
        row.showFace('', '', 'blind');
      }
    });
    this.layout();
  }

  // Open one row's editor, closing any other: one tag is
  // edited at a time, as one comment is in Scratch.
  openEditor(index: number): void {
    const row = this.rows[index];
    if (row === undefined) return;
    this.rows.forEach((other, otherIndex) => {
      if (otherIndex !== index && other.isEditing()) other.showView();
    });
    this.editingIndex = index;
    const stored = readStoredBlock(this.block);
    const tag: StoredTag =
      stored.form.kind === 'tags'
        ? (stored.form.tags[index] ?? {expected: '', readable: false})
        : {expected: '', readable: false};
    row.showEditor(tag.given ?? '', tag.expected);
    this.layout();
  }

  rowEditRequested(index: number): void {
    this.openEditor(index);
  }

  // An edit finished: the row's two blanks become the tag,
  // written into the block's data in the row's place - or,
  // for an unreadable envelope, as the one tag that replaces
  // it, the learner's own words standing where the corrupt
  // ones were. The workspace is reported, so the shell
  // re-checks and the autosave keeps the tag with the program.
  rowEdited(index: number, given: string, expected: string): void {
    const replacement: StoredTag =
      given === ''
        ? {expected, readable: true}
        : {given, expected, readable: true};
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
      let top = BAND_HEIGHT + 4;
      for (const row of this.rows) {
        const height = row.layout(top, width);
        top += height + 2;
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

// ----------------------------------------------------------------
// The icon: the tag glyph on the block.
//
// The glyph is Stroke's own luggage tag - an outline with its
// hole - drawn in the block's colours the way Blockly draws
// its icon shapes. It is small on purpose: the sheet is the
// face, and the glyph only says "tags live here". Its other
// work is following: Blockly tells an icon when its block's
// location changes - through drags, not only at their ends -
// and when its block collapses, and the sheet rides on those
// two tellings.

class TagIcon extends Blockly.icons.Icon {
  static readonly TYPE = new Blockly.icons.IconType<TagIcon>('stroke_tag');

  constructor(sourceBlock: BlockSvg) {
    super(sourceBlock);
  }

  override getType() {
    return TagIcon.TYPE;
  }

  override initView(pointerdownListener: (e: PointerEvent) => void): void {
    if (this.svgRoot) return;
    super.initView(pointerdownListener);
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    // The tag: a luggage-tag outline, point to the upper
    // right, with the hole its string goes through.
    dom.createSvgElement(
      svg.PATH,
      {
        'class': 'blocklyIconShape',
        'd':
          'M3.5,13.5 L3.5,7 Q3.5,3.5 7,3.5 L13.5,3.5 Q15,3.5 15,5 ' +
          'L15,10.5 L9.5,16 Q8,17.2 6.7,15.9 L3.5,13.5 z',
      },
      this.svgRoot,
    );
    dom.createSvgElement(
      svg.CIRCLE,
      {'class': 'blocklyIconSymbol', 'cx': 11.8, 'cy': 6.8, 'r': 1.7},
      this.svgRoot,
    );
    dom.addClass(this.svgRoot!, 'stroke-tag-icon');
  }

  override getWeight(): number {
    return 3;
  }

  override getSize(): Size {
    return new Blockly.utils.Size(17, 17);
  }

  override isClickableInFlyout(): boolean {
    return false;
  }

  // The sheet follows its block: the block's new location is
  // the sheet's cue to stand and tie again.
  override onLocationChange(blockOrigin: Coordinate): void {
    super.onLocationChange(blockOrigin);
    liveSheets.get(this.sourceBlock.id)?.layout();
  }

  // Clicking the glyph opens the first row's editor: the
  // sheet stands open already, so the click's work is editing.
  override onClick(): void {
    super.onClick();
    liveSheets.get(this.sourceBlock.id)?.openEditor(0);
  }

  // A collapsed block hides its sheet with itself; standing
  // back up brings it back.
  override updateCollapsed(): void {
    super.updateCollapsed();
    liveSheets
      .get(this.sourceBlock.id)
      ?.setHidden(this.sourceBlock.isCollapsed());
  }

  // The bubble interface, for the base icon's sake: this
  // icon has no bubble - the sheet is a drawing of the
  // glue's own, in the canvas - so the interface answers
  // with the sheet's standing.
  bubbleIsVisible(): boolean {
    return liveSheets.has(this.sourceBlock.id);
  }

  async setBubbleVisible(visible: boolean): Promise<void> {
    if (visible) {
      syncTagNotes(this.sourceBlock.workspace as WorkspaceSvg);
    }
  }

  getBubble() {
    return null;
  }
}

// ----------------------------------------------------------------
// The menu, and keeping the workspace's sheets in step.

// The blocks a tag cannot stand on: the frame (a whole
// program, not a value - its tags are a deferred form,
// ADR 0027), the match case and the pattern blocks (not
// expressions), and the containers' scaffolding blocks,
// which are not programs at all. Everything else the editor
// defines is an expression, and a tag may stand on it.
const UNTAGGABLE_TYPES: ReadonlySet<string> = new Set([
  'stroke_activity',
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
  liveSheets.get(block.id)?.openEditor(tags.length - 1);
}

// The one thing this file needs from the glue: the way to
// report a workspace change made here (a tag written or
// removed, a sheet dragged), which the glue owns - it
// serializes, autosaves, and hands the workspace to the
// shell. installTags is called when the glue injects the
// editor; the menu below can only be reached after that, so
// the callback is always standing when a tag changes.
let tagReportChange: (() => void) | null = null;

function installTags(reportChange: () => void): void {
  tagReportChange = reportChange;
  // The window's half of every sheet drag: the move and the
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
  displayText: 'Add Tag',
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
