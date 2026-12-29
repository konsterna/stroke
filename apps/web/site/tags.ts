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
// sheet whose words are claims the editor checks. This file
// is the sheets' drawing and handling, in the glue's half of
// the shell: the claims live in each block's own
// serialization data (Blockly's `data` string, which rides
// through saves, loads, and the autosave untouched, so the
// project format never changes), the states are the Haskell
// shell's - the core checks every tag on every workspace
// report and hands the outcomes over through
// window.strokeSetTagStates, worded and ready - and this
// file keeps the two in step: one sheet per tagged block,
// tied to it by a rope, the tags as rows in the sheet.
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
// The envelope is one JSON object, {"strokeTags": [...]},
// each entry a claim in one of its forms: an "expected"
// answer alone (a value tag), with a "givens" list of named
// arguments - each a "value" text and the "name" it was
// stored under, if any (an example tag) - or with an
// "events" list of event texts (an activity tag). An entry
// written by the first form of tags carries one unnamed
// "given" text instead of the list; it reads as a givens
// list of one unnamed given, the core reading it the same
// way. The texts are the core's to judge (its literal and
// event grammars own what they mean); this file only carries
// them between the block and the row's editor, and reads
// them no more deeply than the rows and their editors need.
// An entry the carrier cannot read is kept as an unreadable
// slot, in its place: the core reads entries one by one and
// reports each on its own, so the rows must line up with the
// core's count even then. Data whose envelope itself does
// not read is one unreadable slot.
//
// The envelope may also carry the sheet's placement, under
// "strokeTagSheet": the offset from the sheet's default
// standing place, and a width if the learner took one at the
// grip. The placement is the carrier's own business - the
// core looks up only "strokeTags" and reads past the rest -
// and an envelope without it (every envelope written before
// sheets could be dragged) reads as the default placement.

// One argument an example tag gives: the value's text, and
// the name it was stored under, if it was stored under one.
interface StoredGiven {
  readonly name?: string;
  readonly value: string;
}

interface StoredTag {
  readonly givens?: readonly StoredGiven[];
  readonly events?: readonly string[];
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
// reads: an object whose expected is a text, with at most
// one claim form beside it - an events list of texts, a
// givens list of name-and-value objects, or the first form's
// one given text. An entry claiming two forms, or a form of
// the wrong shape, is an unreadable slot, kept in place.
function readStoredTag(entry: unknown): StoredTag {
  const unreadable: StoredTag = {expected: '', readable: false};
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    return unreadable;
  }
  const fields = new Map(Object.entries(entry));
  const expected = fields.get('expected');
  if (typeof expected !== 'string') return unreadable;
  const events = fields.get('events');
  const givens = fields.get('givens');
  const given = fields.get('given');
  const formsPresent =
    (events === undefined ? 0 : 1) +
    (givens === undefined ? 0 : 1) +
    (given === undefined ? 0 : 1);
  if (formsPresent > 1) return unreadable;
  if (events !== undefined) {
    if (!Array.isArray(events)) return unreadable;
    const texts: string[] = [];
    for (const eventText of events) {
      if (typeof eventText !== 'string') return unreadable;
      texts.push(eventText);
    }
    return {events: texts, expected, readable: true};
  }
  if (givens !== undefined) {
    if (!Array.isArray(givens)) return unreadable;
    const read: StoredGiven[] = [];
    for (const item of givens) {
      const storedGiven = readStoredGiven(item);
      if (storedGiven === null) return unreadable;
      read.push(storedGiven);
    }
    return {givens: read, expected, readable: true};
  }
  if (given !== undefined) {
    if (typeof given !== 'string') return unreadable;
    return {givens: [{value: given}], expected, readable: true};
  }
  return {expected, readable: true};
}

// One stored given, read as far as the carrier reads: an
// object with a value text, and a name text if it carries
// one. Anything else does not read.
function readStoredGiven(item: unknown): StoredGiven | null {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    return null;
  }
  const fields = new Map(Object.entries(item));
  const value = fields.get('value');
  const name = fields.get('name');
  if (typeof value !== 'string') return null;
  if (name === undefined) return {value};
  if (typeof name !== 'string') return null;
  return name === '' ? {value} : {name, value};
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
    strokeTags: tags.map(storedTagJson),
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

// One tag in its stored JSON: the claim's form beside its
// expected answer, an unnamed given written without its
// name, an empty givens list written as the value tag it
// reads back as. An unreadable slot is written as an empty
// claim - the standing rule that writing over a block's data
// replaces what could not be read (ADR 0027).
function storedTagJson(tag: StoredTag): unknown {
  if (!tag.readable) return {expected: ''};
  if (tag.events !== undefined) {
    return {events: [...tag.events], expected: tag.expected};
  }
  if (tag.givens !== undefined && tag.givens.length > 0) {
    return {
      givens: tag.givens.map((given) =>
        given.name === undefined || given.name === ''
          ? {value: given.value}
          : {name: given.name, value: given.value},
      ),
      expected: tag.expected,
    };
  }
  return {expected: tag.expected};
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
// to that block's rows, each with its claim in parts - the
// lead word or null, the bindings, the claimed answer - its
// verdict, and its state's name, all worded by the shell
// (ADR 0027: the wording is Format's, the drawing is this
// file's), and, for the row's editor, the kind of the answer
// the check met and the target function's parameter names.
// The map is replaced with every report, never edited in
// place, so a block whose tags were removed simply stops
// appearing.

type TagNoteStateName = 'holds' | 'misses' | 'blind';

// The kinds an answer can be of, as the wire names them: the
// editor's answer blank adapts to the one the check met.
type TagAnswerKindName =
  | 'number'
  | 'text'
  | 'boolean'
  | 'list'
  | 'color'
  | 'picture'
  | 'sound'
  | 'function'
  | 'event';

const TAG_ANSWER_KINDS: readonly TagAnswerKindName[] = [
  'number',
  'text',
  'boolean',
  'list',
  'color',
  'picture',
  'sound',
  'function',
  'event',
];

// The named colors, in the palette's order: the choices of
// the editor's color answer blank, spelled as the core's
// literal grammar spells them.
const TAG_COLOR_NAMES: readonly string[] = [
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Blue',
  'Purple',
  'Pink',
  'Brown',
  'Black',
  'White',
  'Teal',
];

interface TagNoteData {
  readonly lead: string | null;
  readonly bindings: string;
  readonly answer: string;
  readonly verdict: string;
  readonly state: TagNoteStateName;
  readonly answerKind: TagAnswerKindName | null;
  readonly params: readonly string[];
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
      const lead = noteFields.get('lead');
      const bindings = noteFields.get('bindings');
      const answer = noteFields.get('answer');
      const verdict = noteFields.get('verdict');
      const state = noteFields.get('state');
      const answerKind = noteFields.get('answerKind');
      const params = noteFields.get('params');
      if (
        (lead !== null && typeof lead !== 'string') ||
        typeof bindings !== 'string' ||
        typeof answer !== 'string' ||
        typeof verdict !== 'string' ||
        (state !== 'holds' && state !== 'misses' && state !== 'blind') ||
        (answerKind !== null &&
          !TAG_ANSWER_KINDS.includes(answerKind as TagAnswerKindName)) ||
        !Array.isArray(params) ||
        params.some((param) => typeof param !== 'string')
      ) {
        return null;
      }
      readNotes.push({
        lead: lead as string | null,
        bindings,
        answer,
        verdict,
        state,
        answerKind: answerKind as TagAnswerKindName | null,
        params: params as string[],
      });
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

// The editor's size, in workspace units: wide enough for a
// given's name and value side by side, and as tall as its
// rows stand - a base for the lead word, the answer line,
// the hint, and the button, and one line per claim row (a
// given, an event) above them.
const EDITOR_WIDTH = 264;
const EDITOR_BASE_HEIGHT = 132;
const EDITOR_ROW_HEIGHT = 27;

// The arrow drawn between a claim's bindings and its
// answer: a short shaft with a small head, in the sheet's
// faded colour - a mark, not the two characters "->", and
// kept small, the sheet being a side note that must never
// out-shout the blocks (ADR 0027).
const ARROW_LENGTH = 11;
const ARROW_PATH = `M 0 0 L ${ARROW_LENGTH} 0 M 7 -3.5 L ${ARROW_LENGTH} 0 L 7 3.5`;

// What the row's editor needs beyond the tag itself: whether
// the block is the activity frame (its editor writes events,
// not givens), the target function's parameter names (what
// given names complete from), and the kind of the answer
// the check met (what the answer blank adapts to). All three
// are the shell's report's, handed down by the sheet.
interface TagEditorContext {
  readonly activity: boolean;
  readonly params: readonly string[];
  readonly answerKind: TagAnswerKindName | null;
}

// What a row asks of its sheet: the things a learner can do
// to a tag from its row, and a relayout when the editor
// grows or shrinks a row.
interface TagRowHost {
  rowEditRequested(index: number): void;
  rowEdited(index: number, tag: StoredTag): void;
  rowRemoved(index: number): void;
  rowLayoutChanged(): void;
}

// One given's editor controls: its row's element and its two
// blanks, the name and the value.
interface GivenRowControls {
  readonly row: HTMLDivElement;
  readonly nameInput: HTMLInputElement;
  readonly valueInput: HTMLInputElement;
}

// One event's editor controls: its row's element, the kind
// blank, and the number blanks - a tick's seconds, or a
// click's two coordinates, the second standing hidden for a
// tick. An event whose stored text the editor cannot split
// into its parts rides as raw text instead, carried through
// an edit untouched: the carrier does not rewrite what it
// cannot read, and the core judges the text as ever.
interface EventRowControls {
  readonly row: HTMLDivElement;
  readonly kindSelect: HTMLSelectElement | null;
  readonly firstInput: HTMLInputElement;
  readonly secondInput: HTMLInputElement | null;
  readonly rawText?: string;
}

// A serial for editor datalist ids: each open editor names
// its own list, so two sheets never share one.
let editorSerial = 0;

class TagRow {
  private readonly host: TagRowHost;
  private readonly rowIndex: number;
  private readonly group: SVGGElement;
  private readonly chipGroup: SVGGElement;
  private readonly chipCircle: SVGCircleElement;
  private readonly chipGlyph: SVGTextElement;
  private readonly leadElement: SVGTextElement;
  private readonly arrowPath: SVGPathElement;
  private readonly answerElement: SVGTextElement;
  private readonly verdictElement: SVGTextElement;
  private editorObject: SVGForeignObjectElement | null = null;
  private givenRows: GivenRowControls[] = [];
  private eventRows: EventRowControls[] = [];
  private answerControl: HTMLInputElement | HTMLSelectElement | null =
    null;
  private editorActivity = false;
  private editorParams: readonly string[] = [];
  private datalistId = '';
  private editorHeight = EDITOR_BASE_HEIGHT;
  private editing = false;
  private faceLead: string | null = null;
  private faceBindings = '';
  private faceAnswer = '';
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

    this.leadElement = dom.createSvgElement(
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
    this.arrowPath = dom.createSvgElement(
      svg.PATH,
      {
        'class': 'stroke-tag-arrow',
        'd': ARROW_PATH,
        'stroke': SHEET_FADED,
        'stroke-width': 1.3,
        'fill': 'none',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      this.group,
    ) as SVGPathElement;
    this.answerElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': 28,
        'y': 17,
        'class': 'stroke-tag-answer',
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

  // The claim's prefix as one string - the lead and its
  // parenthesised bindings - for measuring: the face draws
  // it as two spans, but its width is one width.
  private facePrefix(): string {
    return this.faceLead === null
      ? ''
      : `${this.faceLead} (${this.faceBindings})`;
  }

  // The width this row's words ask for: the chip's place,
  // the longer of the claim (its prefix, the arrow's run,
  // and its answer) and the verdict, and the remove button's
  // place. While editing, the editor's own width.
  contentWidth(): number {
    if (this.editing) return EDITOR_WIDTH + 16;
    const claimWidth =
      this.measuredWidth(this.leadElement, this.facePrefix()) +
      (this.faceLead === null ? 0 : ARROW_LENGTH + 10) +
      this.measuredWidth(this.answerElement, this.faceAnswer);
    const longest = Math.max(
      claimWidth,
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
      this.leadElement.style.display = 'none';
      this.arrowPath.style.display = 'none';
      this.answerElement.style.display = 'none';
      this.verdictElement.style.display = 'none';
      if (this.editorObject !== null) {
        this.editorObject.style.display = 'block';
        this.editorObject.setAttribute(
          'height',
          String(this.editorHeight),
        );
      }
      this.laidOutHeight = this.editorHeight + 6;
      return this.laidOutHeight;
    }
    if (this.editorObject !== null) {
      this.editorObject.style.display = 'none';
    }
    this.chipGroup.style.display = 'block';
    this.leadElement.style.display = 'block';
    this.answerElement.style.display = 'block';
    this.chipGroup.setAttribute('data-state', this.faceState);
    this.chipCircle.setAttribute('fill', STATE_COLOURS[this.faceState]);
    this.chipGlyph.textContent = STATE_GLYPHS[this.faceState];
    this.drawClaim();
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

  // Draw the claim from its parts: the lead in bold and its
  // bindings in parentheses, the drawn arrow, and the
  // answer, each standing where the one before it ends. A
  // claim with no lead - a value tag's - is its answer
  // alone, standing where the chip leaves off.
  private drawClaim(): void {
    this.leadElement.replaceChildren();
    if (this.faceLead !== null) {
      const dom = Blockly.utils.dom;
      const svg = Blockly.utils.Svg;
      const leadSpan = dom.createSvgElement(
        svg.TSPAN,
        {'class': 'stroke-tag-lead', 'font-weight': 'bold'},
        this.leadElement,
      ) as SVGTSpanElement;
      leadSpan.appendChild(document.createTextNode(this.faceLead));
      const bindingsSpan = dom.createSvgElement(
        svg.TSPAN,
        {'class': 'stroke-tag-bindings'},
        this.leadElement,
      ) as SVGTSpanElement;
      bindingsSpan.appendChild(
        document.createTextNode(` (${this.faceBindings})`),
      );
    }
    const prefixWidth = this.measuredWidth(
      this.leadElement,
      this.facePrefix(),
    );
    if (this.faceLead !== null) {
      this.arrowPath.style.display = 'block';
      this.arrowPath.setAttribute(
        'transform',
        `translate(${28 + prefixWidth + 5}, 12)`,
      );
      this.answerElement.setAttribute(
        'x',
        String(28 + prefixWidth + 5 + ARROW_LENGTH + 5),
      );
    } else {
      this.arrowPath.style.display = 'none';
      this.answerElement.setAttribute('x', '28');
    }
    this.answerElement.textContent = this.faceAnswer;
  }

  // Show a face: the claim's parts, the verdict, and the
  // state, as the shell worded them. An empty answer and
  // verdict - the state has not arrived yet - leaves the
  // chip standing alone, which is honest: the tag is tied
  // on, and its check is on its way.
  showFace(
    lead: string | null,
    bindings: string,
    answer: string,
    verdict: string,
    state: TagNoteStateName,
  ): void {
    this.faceLead = lead;
    this.faceBindings = bindings;
    this.faceAnswer = answer;
    this.faceVerdict = verdict;
    this.faceState = state;
  }

  // Open the editor in the row, built fresh from the tag and
  // what the shell's report says about its target: a fresh
  // build each time, because the editor's rows are the tag's
  // own count of givens or events, and no standing editor
  // could be the right shape for the next tag but by luck.
  showEditor(tag: StoredTag, context: TagEditorContext): void {
    this.editing = true;
    this.buildEditor(tag, context);
    this.answerControl?.focus();
  }

  // Close the editor, back to the row's face.
  showView(): void {
    this.editing = false;
  }

  // Whether the open editor still stands as it opened:
  // every blank the learner writes in is empty (the name
  // blanks are the editor's own seeding, and do not count).
  // A pristine editor may be rebuilt when the facts it was
  // built without arrive; one the learner has written in is
  // theirs, and is never rebuilt under them.
  isPristine(): boolean {
    if (!this.editing) return false;
    if ((this.answerControl?.value ?? '') !== '') return false;
    for (const controls of this.givenRows) {
      if (controls.valueInput.value !== '') return false;
    }
    for (const controls of this.eventRows) {
      if (controls.rawText !== undefined) return false;
      if (controls.firstInput.value !== '') return false;
      if ((controls.secondInput?.value ?? '') !== '') return false;
    }
    return true;
  }

  // Build the editor: a small form in a foreign object, the
  // claim laid out as the notation it will stand as - the
  // lead word over its rows of givens (a name blank, which
  // completes from the function's parameters, and a value
  // blank) or of events (a kind blank and its numbers), then
  // the arrow and the answer blank. The answer blank adapts
  // to the kind of answer the check met: a switch of the two
  // booleans, a picker over the named colors, a plain blank
  // for the rest - and a claimed answer that fits no switch
  // keeps the plain blank, so an edit never loses the
  // learner's words to the adaptation. Rows whose value
  // blanks are left empty are left out when the edit is
  // done, so a learner clears a given by clearing its value,
  // and a tag with no givens left is the value tag it reads
  // as. The form is HTML inside the sheet's SVG, the way
  // Blockly's own text-input bubble keeps its textarea.
  private buildEditor(tag: StoredTag, context: TagEditorContext): void {
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    if (this.editorObject !== null) {
      this.editorObject.remove();
      this.editorObject = null;
    }
    this.editorActivity = context.activity;
    this.editorParams = context.params;
    this.givenRows = [];
    this.eventRows = [];
    const editorObject = dom.createSvgElement(
      svg.FOREIGNOBJECT,
      {x: 2, y: 2, width: EDITOR_WIDTH, height: EDITOR_BASE_HEIGHT},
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

    const leadLine = document.createElement('div');
    leadLine.className = 'stroke-tag-sentence';
    const leadWord = document.createElement('span');
    leadWord.className = 'stroke-tag-lead-word';
    leadWord.textContent = context.activity ? 'after' : 'for';
    leadLine.append(leadWord);
    container.append(leadLine);

    const rowsArea = document.createElement('div');
    container.append(rowsArea);

    if (context.activity) {
      const events = tag.events ?? [];
      if (events.length === 0) {
        this.appendEventRow(rowsArea, null);
      } else {
        for (const eventText of events) {
          this.appendEventRow(rowsArea, eventText);
        }
      }
    } else {
      editorSerial += 1;
      this.datalistId = `stroke-tag-params-${editorSerial}`;
      const datalist = document.createElement('datalist');
      datalist.id = this.datalistId;
      for (const param of context.params) {
        const option = document.createElement('option');
        option.value = param;
        datalist.append(option);
      }
      container.append(datalist);
      const givens = tag.givens ?? [];
      if (givens.length === 0) {
        const seedName = context.params[0];
        this.appendGivenRow(
          rowsArea,
          seedName === undefined
            ? {value: ''}
            : {name: seedName, value: ''},
        );
      } else {
        for (const given of givens) {
          this.appendGivenRow(rowsArea, given);
        }
      }
    }

    const addRow = document.createElement('button');
    addRow.type = 'button';
    addRow.className = 'stroke-tag-add-row';
    addRow.textContent = context.activity
      ? 'Add another event'
      : 'Add another input';
    addRow.addEventListener('click', () => {
      if (this.editorActivity) {
        this.appendEventRow(rowsArea, null);
      } else {
        const nextName = this.editorParams[this.givenRows.length];
        this.appendGivenRow(
          rowsArea,
          nextName === undefined
            ? {value: ''}
            : {name: nextName, value: ''},
        );
      }
      this.refreshEditorHeight();
    });
    container.append(addRow);

    const answerLine = document.createElement('div');
    answerLine.className = 'stroke-tag-sentence';
    const arrowWord = document.createElement('span');
    arrowWord.className = 'stroke-tag-arrow-word';
    arrowWord.textContent = '→ ';
    this.answerControl = this.buildAnswerControl(
      context.answerKind,
      tag.expected,
    );
    answerLine.append(arrowWord, this.answerControl);
    container.append(answerLine);

    const hint = document.createElement('div');
    hint.className = 'stroke-tag-hint';
    hint.textContent = context.activity
      ? 'Events happen in order, from the start. Empty rows are left out.'
      : 'Empty input rows are left out. Leave them all empty to tag the block’s own answer.';
    container.append(hint);

    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'stroke-tag-done';
    done.textContent = 'Done';
    done.addEventListener('click', () => {
      const expected = (this.answerControl?.value ?? '').trim();
      if (this.editorActivity) {
        this.host.rowEdited(this.rowIndex, {
          events: this.collectEvents(),
          expected,
          readable: true,
        });
      } else {
        const givens = this.collectGivens();
        this.host.rowEdited(
          this.rowIndex,
          givens.length === 0
            ? {expected, readable: true}
            : {givens, expected, readable: true},
        );
      }
    });
    container.append(done);
    editorObject.appendChild(container);
    this.refreshEditorHeight();
  }

  // One given's editor row: the name blank (completing from
  // the editor's datalist of parameter names), the value
  // blank, and the remove that takes the row out.
  private appendGivenRow(area: HTMLDivElement, given: StoredGiven): void {
    const row = document.createElement('div');
    row.className = 'stroke-tag-given-row';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'stroke-tag-name';
    nameInput.size = 6;
    nameInput.setAttribute('list', this.datalistId);
    nameInput.value = given.name ?? '';
    const equals = document.createElement('span');
    equals.textContent = ' = ';
    const valueInput = document.createElement('input');
    valueInput.type = 'text';
    valueInput.className = 'stroke-tag-given';
    valueInput.size = 7;
    valueInput.value = given.value;
    const remove = this.editorRowRemove(() => {
      this.givenRows = this.givenRows.filter(
        (controls) => controls.row !== row,
      );
      row.remove();
      this.refreshEditorHeight();
    });
    row.append(nameInput, equals, valueInput, remove);
    area.append(row);
    this.givenRows.push({row, nameInput, valueInput});
  }

  // One event's editor row: the kind blank and its numbers -
  // a tick's seconds, a click's two coordinates, the second
  // standing hidden for a tick. An event whose stored text
  // does not split into its parts rides as one read-only
  // blank holding the text itself, carried through the edit
  // untouched.
  private appendEventRow(
    area: HTMLDivElement,
    eventText: string | null,
  ): void {
    const row = document.createElement('div');
    row.className = 'stroke-tag-event-row';
    const parts = eventText === null ? null : splitEventText(eventText);
    if (eventText !== null && parts === null) {
      const rawInput = document.createElement('input');
      rawInput.type = 'text';
      rawInput.className = 'stroke-tag-event-raw';
      rawInput.size = 16;
      rawInput.value = eventText;
      rawInput.readOnly = true;
      const remove = this.editorRowRemove(() => {
        this.eventRows = this.eventRows.filter(
          (controls) => controls.row !== row,
        );
        row.remove();
        this.refreshEditorHeight();
      });
      row.append(rawInput, remove);
      area.append(row);
      this.eventRows.push({
        row,
        kindSelect: null,
        firstInput: rawInput,
        secondInput: null,
        rawText: eventText,
      });
      return;
    }
    const kindSelect = document.createElement('select');
    kindSelect.className = 'stroke-tag-event-kind';
    for (const kind of ['tick', 'click']) {
      const option = document.createElement('option');
      option.value = kind;
      option.textContent = kind;
      kindSelect.append(option);
    }
    kindSelect.value = parts?.[0] === 'click' ? 'click' : 'tick';
    const firstInput = document.createElement('input');
    firstInput.type = 'text';
    firstInput.className = 'stroke-tag-event-number';
    firstInput.size = 5;
    firstInput.value = parts?.[1] ?? '';
    const secondInput = document.createElement('input');
    secondInput.type = 'text';
    secondInput.className = 'stroke-tag-event-number';
    secondInput.size = 5;
    secondInput.value = parts?.[2] ?? '';
    const syncKind = (): void => {
      secondInput.style.display =
        kindSelect.value === 'click' ? '' : 'none';
    };
    kindSelect.addEventListener('change', syncKind);
    syncKind();
    const remove = this.editorRowRemove(() => {
      this.eventRows = this.eventRows.filter(
        (controls) => controls.row !== row,
      );
      row.remove();
      this.refreshEditorHeight();
    });
    row.append(kindSelect, firstInput, secondInput, remove);
    area.append(row);
    this.eventRows.push({row, kindSelect, firstInput, secondInput});
  }

  // A row's remove button, in the editor's quiet furniture.
  private editorRowRemove(onRemove: () => void): HTMLButtonElement {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'stroke-tag-row-remove';
    remove.textContent = '✕';
    remove.addEventListener('click', onRemove);
    return remove;
  }

  // The answer blank, adapted to the kind of answer the
  // check met: a select of the two booleans for a boolean, a
  // select over the named colors for a color, a plain input
  // for every other kind and for no kind at all - and the
  // plain input whenever the claimed answer fits no select,
  // so the adaptation never swallows the learner's words.
  private buildAnswerControl(
    kind: TagAnswerKindName | null,
    expected: string,
  ): HTMLInputElement | HTMLSelectElement {
    const options =
      kind === 'boolean'
        ? ['', 'true', 'false']
        : kind === 'color'
          ? ['', ...TAG_COLOR_NAMES]
          : null;
    if (
      options !== null &&
      (expected === '' || options.includes(expected))
    ) {
      const select = document.createElement('select');
      select.className = 'stroke-tag-expected';
      for (const optionText of options) {
        const option = document.createElement('option');
        option.value = optionText;
        option.textContent = optionText;
        select.append(option);
      }
      select.value = expected;
      return select;
    }
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'stroke-tag-expected';
    input.size = 7;
    input.value = expected;
    return input;
  }

  // The givens the editor's rows state, in order: a row
  // whose value blank is empty states nothing and is left
  // out; a name left empty is no name.
  private collectGivens(): StoredGiven[] {
    const givens: StoredGiven[] = [];
    for (const controls of this.givenRows) {
      const value = controls.valueInput.value.trim();
      if (value === '') continue;
      const name = controls.nameInput.value.trim();
      givens.push(name === '' ? {value} : {name, value});
    }
    return givens;
  }

  // The script the editor's rows state, in order: a tick
  // with its seconds, a click with both coordinates; a row
  // missing a number it needs states nothing and is left
  // out; a raw row states its text as it rode in.
  private collectEvents(): string[] {
    const events: string[] = [];
    for (const controls of this.eventRows) {
      if (controls.rawText !== undefined) {
        events.push(controls.rawText);
        continue;
      }
      const first = controls.firstInput.value.trim();
      if (controls.kindSelect?.value === 'click') {
        const second = (controls.secondInput?.value ?? '').trim();
        if (first !== '' && second !== '') {
          events.push(`click ${first} ${second}`);
        }
      } else if (first !== '') {
        events.push(`tick ${first}`);
      }
    }
    return events;
  }

  // The editor's height, from its rows' count, restated on
  // the foreign object and in the sheet's layout: the
  // editor stands as tall as what it holds.
  private refreshEditorHeight(): void {
    const rows = this.editorActivity
      ? this.eventRows.length
      : this.givenRows.length;
    this.editorHeight = EDITOR_BASE_HEIGHT + rows * EDITOR_ROW_HEIGHT;
    this.editorObject?.setAttribute('height', String(this.editorHeight));
    this.host.rowLayoutChanged();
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

// Split an event's stored text into its word and its
// numbers, for the editor's blanks: "tick 2" and
// "click 30 20" are the whole grammar at the size the
// carrier reads it. Anything else does not split, and rides
// through an edit as raw text, the core judging it as ever.
function splitEventText(text: string): string[] | null {
  const parts = text.split(' ').filter((part) => part !== '');
  if (parts[0] === 'tick' && parts.length === 2) return parts;
  if (parts[0] === 'click' && parts.length === 3) return parts;
  return null;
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
          data.verdict,
          data.state,
        );
      } else {
        row.showFace(null, '', '', '', 'blind');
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
