// Tags: the notes tied to blocks, and the menu that adds
// them (ADR 0027).
//
// A tag is a claim about what a block's expression answers -
// "the answer is 6", or, on a function, "for 3, the answer is
// 6" - and Stroke has tags instead of comments: where Scratch's
// block menu offers Add Comment and a yellow note of free
// prose, Stroke's offers Add Tag and a note whose words are a
// claim the editor checks. This file is the notes' drawing
// and handling, in the glue's half of the shell: the claims
// live in each block's own serialization data (Blockly's
// `data` string, which rides through saves, loads, and the
// autosave untouched, so the project format never changes),
// the states are the Haskell shell's - the core checks every
// tag on every workspace report and hands the outcomes over
// through window.strokeSetTagStates, worded and ready - and
// this file keeps the two in step: a note per tag, tied to its
// block by its bubble's tail, stacked downward as tags are
// added, each showing its claim and its state on its face and
// edited in the note itself.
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
type Coordinate = import('blockly').utils.Coordinate;
type Size = import('blockly').utils.Size;
type Rect = import('blockly').utils.Rect;

// ----------------------------------------------------------------
// The stored form: a block's tags in its data string.
//
// The envelope is one JSON object, {"strokeTags": [...]}, each
// entry the claim's two blanks as the learner typed them -
// "given" (absent for a value tag) and "expected" - as text.
// The texts are the core's to judge (its literal grammar owns
// what they mean); this file only carries them between the
// block and the note's editor, and reads them no more deeply
// than the note count needs. An entry the carrier cannot read
// is kept as an unreadable slot, in its place: the core reads
// entries one by one and reports each on its own, so the
// notes must line up with the core's count even then. Data
// whose envelope itself does not read is one unreadable slot.

interface StoredTag {
  readonly given?: string;
  readonly expected: string;
  readonly readable: boolean;
}

type StoredTags =
  | {readonly kind: 'none'}
  | {readonly kind: 'unreadable'}
  | {readonly kind: 'tags'; readonly tags: readonly StoredTag[]};

function readStoredTags(block: BlockSvg): StoredTags {
  const data = block.data;
  if (data === null || data === '') return {kind: 'none'};
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return {kind: 'unreadable'};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {kind: 'unreadable'};
  }
  const entries = new Map(Object.entries(parsed)).get('strokeTags');
  if (!Array.isArray(entries)) return {kind: 'unreadable'};
  const tags: StoredTag[] = [];
  for (const entry of entries) {
    tags.push(readStoredTag(entry));
  }
  return {kind: 'tags', tags};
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
// reader above reads, or no data at all when the list is
// empty - a block with no tags carries no tag data, so its
// serialization is the serialization it always had.
function writeStoredTags(block: BlockSvg, tags: readonly StoredTag[]): void {
  if (tags.length === 0) {
    block.data = null;
    return;
  }
  block.data = JSON.stringify({
    strokeTags: tags.map((tag) =>
      tag.given === undefined
        ? {expected: tag.expected}
        : {given: tag.given, expected: tag.expected},
    ),
  });
}

// ----------------------------------------------------------------
// The states the shell hands over.
//
// One report per workspace change, whole: a map from block id
// to that block's notes, each with its claim, its verdict, and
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

// Every live tag icon, so a report can find the notes it
// rewords. Icons register themselves when they are made and
// leave when they are disposed; the set is the page's, and
// holds nothing the workspace does not.
const liveTagIcons = new Set<TagIcon>();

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
// icon rewords its notes from the new map.
function applyTagStates(statesJson: string): void {
  const states = readTagStates(statesJson);
  if (states === null) return;
  tagStatesByBlock.clear();
  for (const [blockId, notes] of states) {
    tagStatesByBlock.set(blockId, notes);
  }
  for (const icon of liveTagIcons) {
    icon.refreshFaces();
  }
}

window.strokeSetTagStates = applyTagStates;

// ----------------------------------------------------------------
// The note: one tag's bubble.
//
// A Blockly bubble, as a comment's bubble is, anchored to the
// block so its tail is the string the tag is tied on with -
// the bubble follows its block through drags the way the
// comment icon's bubble follows, because the icon moves its
// anchor. The face is a small header (the state chip, the
// collapse toggle, the remove button, in the arrangement
// Scratch's comment header taught) over the claim and its
// verdict. The state is carried three ways at once - the
// chip's glyph, the chip's colour, and the verdict's words -
// so it never rides on colour alone. Clicking the face opens
// the editor in the note: the claim as a sentence with two
// blanks, which is all a tag ever is. The note's text wears
// no blocklyText class: Blockly paints that class's words
// white, for text on coloured blocks, and a note's words are
// dark on pale paper - their font is style.css's, their fills
// their own attributes.

const NOTE_BACKGROUND = '#F2F7E3';
const NOTE_TEXT = '#263238';
const NOTE_FADED = '#5D6D7E';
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

// The editor's size, in workspace units: wide enough for the
// claim sentence with its two blanks, tall enough for the
// sentence, its hint, and its button.
const EDITOR_WIDTH = 264;
const EDITOR_HEIGHT = 110;

// What a note asks of its icon: the three things a learner
// can do to a tag from its note.
interface TagNoteHost {
  noteEditRequested(index: number): void;
  noteEdited(index: number, given: string, expected: string): void;
  noteRemoved(index: number): void;
  noteResized(): void;
}

class TagNoteBubble extends Blockly.bubbles.Bubble {
  private readonly host: TagNoteHost;
  private readonly noteIndex: number;
  private readonly headerGroup: SVGGElement;
  private readonly bodyGroup: SVGGElement;
  private readonly chipGroup: SVGGElement;
  private readonly chipCircle: SVGCircleElement;
  private readonly chipGlyph: SVGTextElement;
  private readonly claimElement: SVGTextElement;
  private readonly verdictElement: SVGTextElement;
  private readonly chevronElement: SVGTextElement;
  private readonly collapseGroup: SVGGElement;
  private readonly removeGroup: SVGGElement;
  private editorObject: SVGForeignObjectElement | null = null;
  private givenInput: HTMLInputElement | null = null;
  private expectedInput: HTMLInputElement | null = null;
  private collapsed = false;
  private editing = false;
  private currentHeight = 0;
  private faceClaim = '';
  private faceVerdict = '';
  private faceState: TagNoteStateName = 'blind';

  constructor(
    workspace: WorkspaceSvg,
    anchor: Coordinate,
    ownerRect: Rect,
    owner: TagIcon,
    host: TagNoteHost,
    noteIndex: number,
    blockId: string,
  ) {
    super(workspace, anchor, ownerRect, undefined, owner);
    this.host = host;
    this.noteIndex = noteIndex;
    this.setColour(NOTE_BACKGROUND);
    Blockly.utils.dom.addClass(this.svgRoot, 'stroke-tag-note');
    this.svgRoot.setAttribute('data-tag-block', blockId);

    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    const border = Blockly.bubbles.Bubble.BORDER_WIDTH;

    this.headerGroup = dom.createSvgElement(svg.G, {}, this.contentContainer);
    this.chipGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-chip', 'data-state': 'blind'},
      this.headerGroup,
    );
    this.chipCircle = dom.createSvgElement(
      svg.CIRCLE,
      {cx: border + 8, cy: border + 9, r: 7.5, fill: STATE_COLOURS.blind},
      this.chipGroup,
    );
    this.chipGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'x': border + 8,
        'y': border + 13,
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 'bold',
        'fill': '#FFFFFF',
      },
      this.chipGroup,
    );
    this.chipGlyph.appendChild(document.createTextNode('?'));
    const headerWord = dom.createSvgElement(
      svg.TEXT,
      {
        'x': border + 22,
        'y': border + 13,
        'font-size': 10,
        'fill': NOTE_FADED,
      },
      this.headerGroup,
    );
    headerWord.appendChild(document.createTextNode('tag'));

    const collapseGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-collapse'},
      this.headerGroup,
    );
    this.chevronElement = dom.createSvgElement(
      svg.TEXT,
      {
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': NOTE_FADED,
      },
      collapseGroup,
    );
    this.chevronElement.appendChild(document.createTextNode('▾'));
    collapseGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.collapsed = !this.collapsed;
      this.layout();
      this.host.noteResized();
    });

    const removeGroup = dom.createSvgElement(
      svg.G,
      {'class': 'stroke-tag-remove'},
      this.headerGroup,
    );
    const removeGlyph = dom.createSvgElement(
      svg.TEXT,
      {
        'text-anchor': 'middle',
        'font-size': 11,
        'fill': NOTE_FADED,
      },
      removeGroup,
    );
    removeGlyph.appendChild(document.createTextNode('✕'));
    removeGroup.addEventListener('click', (event) => {
      event.stopPropagation();
      this.host.noteRemoved(this.noteIndex);
    });
    this.removeGroup = removeGroup;
    this.collapseGroup = collapseGroup;

    this.bodyGroup = dom.createSvgElement(svg.G, {}, this.contentContainer);
    this.claimElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': border + 2,
        'y': border + 36,
        'class': 'stroke-tag-claim',
        'font-size': 13,
        'fill': NOTE_TEXT,
      },
      this.bodyGroup,
    );
    this.verdictElement = dom.createSvgElement(
      svg.TEXT,
      {
        'x': border + 2,
        'y': border + 54,
        'class': 'stroke-tag-verdict',
        'font-size': 12,
        'fill': STATE_VERDICT_COLOURS.blind,
      },
      this.bodyGroup,
    );
    this.bodyGroup.addEventListener('click', () => {
      if (!this.editing) this.host.noteEditRequested(this.noteIndex);
    });
    this.layout();
  }

  // The note's height as it stands, which the icon stacks by.
  noteHeight(): number {
    return this.currentHeight;
  }

  isEditing(): boolean {
    return this.editing;
  }

  // Show a face: the claim, the verdict, and the state, as
  // the shell worded them. An empty claim and verdict - the
  // state has not arrived yet - leaves the header standing
  // alone, which is honest: the tag is tied on, and its check
  // is on its way.
  showFace(claim: string, verdict: string, state: TagNoteStateName): void {
    this.faceClaim = claim;
    this.faceVerdict = verdict;
    this.faceState = state;
    if (!this.editing) this.layout();
  }

  // Open the editor in the note, with the claim's two blanks
  // holding what the learner last typed there.
  showEditor(given: string, expected: string): void {
    this.editing = true;
    if (this.editorObject === null) {
      this.buildEditor();
    }
    if (this.givenInput !== null) this.givenInput.value = given;
    if (this.expectedInput !== null) this.expectedInput.value = expected;
    this.layout();
    this.expectedInput?.focus();
  }

  // Close the editor, back to the note's face.
  showView(): void {
    this.editing = false;
    this.layout();
  }

  // Build the editor once: a small form in a foreign object,
  // the claim as a sentence with two blanks - "for [3], the
  // answer is [6]" - with the hint that an empty "for" tags
  // the block's own answer, and the one button that finishes.
  // The form is HTML inside the bubble's SVG, the way
  // Blockly's own text-input bubble keeps its textarea.
  private buildEditor(): void {
    const dom = Blockly.utils.dom;
    const svg = Blockly.utils.Svg;
    const border = Blockly.bubbles.Bubble.BORDER_WIDTH;
    const editorObject = dom.createSvgElement(
      svg.FOREIGNOBJECT,
      {x: border, y: border, width: EDITOR_WIDTH, height: EDITOR_HEIGHT},
      this.contentContainer,
    );
    this.editorObject = editorObject;

    const container = document.createElement('div');
    container.className = 'stroke-tag-editor';
    container.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    container.addEventListener('pointerdown', (event) => {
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
      this.host.noteEdited(
        this.noteIndex,
        (this.givenInput?.value ?? '').trim(),
        (this.expectedInput?.value ?? '').trim(),
      );
    });

    container.append(sentence, hint, done);
    editorObject.appendChild(container);
    this.givenInput = givenInput;
    this.expectedInput = expectedInput;
  }

  // Lay the note out as it stands: the header always; the
  // body when not collapsed; the editor instead of both when
  // editing. The width follows the longest line, measured
  // the way the browser measures text, with a character
  // estimate standing behind the measurement - a headless
  // DOM's measurements are stubs, and the note must still be
  // a sane size there.
  private layout(): void {
    const border = Blockly.bubbles.Bubble.BORDER_WIDTH;
    if (this.editing) {
      this.headerGroup.style.display = 'none';
      this.bodyGroup.style.display = 'none';
      if (this.editorObject !== null) {
        this.editorObject.style.display = 'block';
      }
      this.setSize(
        new Blockly.utils.Size(
          EDITOR_WIDTH + border * 2,
          EDITOR_HEIGHT + border * 2,
        ),
        false,
      );
      this.currentHeight = EDITOR_HEIGHT + border * 2;
      return;
    }
    if (this.editorObject !== null) {
      this.editorObject.style.display = 'none';
    }
    this.headerGroup.style.display = 'block';
    this.bodyGroup.style.display = this.collapsed ? 'none' : 'block';

    this.chipGroup.setAttribute('data-state', this.faceState);
    this.chipCircle.setAttribute('fill', STATE_COLOURS[this.faceState]);
    this.chipGlyph.textContent = STATE_GLYPHS[this.faceState];
    this.claimElement.textContent = this.faceClaim;
    this.verdictElement.textContent = this.faceVerdict;
    this.verdictElement.setAttribute(
      'fill',
      STATE_VERDICT_COLOURS[this.faceState],
    );
    this.verdictElement.style.display = this.faceVerdict === '' ? 'none' : 'block';
    this.chevronElement.textContent = this.collapsed ? '▸' : '▾';

    const bodyLines = this.collapsed
      ? 0
      : (this.faceClaim === '' ? 0 : 1) + (this.faceVerdict === '' ? 0 : 1);
    const height =
      border * 2 + 20 + (bodyLines === 0 ? 2 : 6 + bodyLines * 18);
    const longest = Math.max(
      this.measuredWidth(this.claimElement, this.faceClaim),
      this.measuredWidth(this.verdictElement, this.faceVerdict),
      44,
    );
    const width = Math.max(120, longest + border * 2 + 40);
    this.collapseGroup.setAttribute(
      'transform',
      `translate(${width - 30}, ${border + 13})`,
    );
    this.removeGroup.setAttribute(
      'transform',
      `translate(${width - 13}, ${border + 13})`,
    );
    this.setSize(new Blockly.utils.Size(width, height), false);
    this.currentHeight = height;
  }

  // A text element's width, measured, with the character
  // estimate behind it (see layout).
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

// ----------------------------------------------------------------
// The icon: the tag glyph on the block, and the keeper of
// its notes.
//
// The glyph is Stroke's own luggage tag - an outline with its
// hole - drawn in the block's colours the way Blockly draws
// its icon shapes. The icon itself is small on purpose: the
// notes are the face, and the glyph only says "tags live
// here" and gives the notes their anchor. It follows the
// warning icon's shape (Blockly's own small icon with a
// bubble), with a stack of note bubbles where that icon has
// one text bubble.

class TagIcon extends Blockly.icons.Icon implements TagNoteHost {
  static readonly TYPE = new Blockly.icons.IconType<TagIcon>('stroke_tag');

  private notes: TagNoteBubble[] = [];
  private editingIndex: number | null = null;

  constructor(sourceBlock: BlockSvg) {
    super(sourceBlock);
    liveTagIcons.add(this);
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

  override dispose(): void {
    this.clearNotes();
    liveTagIcons.delete(this);
    super.dispose();
  }

  // The notes follow their block: the anchor points move
  // with it, and the stack is laid out again from them.
  override onLocationChange(blockOrigin: Coordinate): void {
    super.onLocationChange(blockOrigin);
    this.restackNotes();
  }

  // Clicking the glyph opens the first note's editor: the
  // notes stand open already, so the click's work is editing.
  override onClick(): void {
    super.onClick();
    if (this.notes.length > 0) this.openEditor(0);
  }

  // A collapsed block hides its notes with itself; standing
  // back up brings them back. The base icon hides its glyph
  // and (through the bubble interface below) the notes; the
  // restoration is this override's, after the base has run.
  override updateCollapsed(): void {
    super.updateCollapsed();
    if (!this.sourceBlock.isCollapsed()) this.syncNotes();
  }

  // The bubble interface, for the base icon's sake: this
  // icon's "bubble" is its stack of notes, visible exactly
  // when the stack stands.
  bubbleIsVisible(): boolean {
    return this.notes.length > 0;
  }

  async setBubbleVisible(visible: boolean): Promise<void> {
    if (visible) {
      this.syncNotes();
    } else {
      this.clearNotes();
    }
  }

  getBubble() {
    return this.notes[0] ?? null;
  }

  // Bring the notes in line with the block's stored tags:
  // the stack is rebuilt when the count changes (a load, an
  // edit elsewhere), and only reworded when it does not, so
  // an open editor is never torn down by a report.
  syncNotes(): void {
    const block = this.sourceBlock as BlockSvg;
    const stored = readStoredTags(block);
    if (stored.kind === 'none') {
      this.clearNotes();
      return;
    }
    const count = stored.kind === 'unreadable' ? 1 : stored.tags.length;
    if (count !== this.notes.length) {
      this.clearNotes();
      for (let index = 0; index < count; index++) {
        this.notes.push(this.createNote(index));
      }
      if (this.editingIndex !== null && this.editingIndex >= count) {
        this.editingIndex = null;
      }
    }
    this.refreshFaces();
    this.restackNotes();
  }

  // Reword every note from the shell's latest report for
  // this block. A note being edited keeps its editor; its
  // face is reworded when the edit finishes.
  refreshFaces(): void {
    const states = tagStatesByBlock.get(this.sourceBlock.id);
    this.notes.forEach((note, index) => {
      if (index === this.editingIndex) return;
      const data = states?.[index];
      if (data !== undefined) {
        note.showFace(data.claim, data.verdict, data.state);
      } else {
        note.showFace('', '', 'blind');
      }
    });
    this.restackNotes();
  }

  // Open one note's editor, closing any other: one tag is
  // edited at a time, as one comment is in Scratch.
  openEditor(index: number): void {
    const note = this.notes[index];
    if (note === undefined) return;
    this.notes.forEach((other, otherIndex) => {
      if (otherIndex !== index && other.isEditing()) other.showView();
    });
    this.editingIndex = index;
    const stored = readStoredTags(this.sourceBlock as BlockSvg);
    const tag: StoredTag =
      stored.kind === 'tags'
        ? (stored.tags[index] ?? {expected: '', readable: false})
        : {expected: '', readable: false};
    note.showEditor(tag.given ?? '', tag.expected);
    this.restackNotes();
  }

  noteEditRequested(index: number): void {
    this.openEditor(index);
  }

  // An edit finished: the note's two blanks become the tag,
  // written into the block's data in the slot's place - or,
  // for an unreadable envelope, as the one tag that replaces
  // it, the learner's own words standing where the corrupt
  // ones were. The workspace is reported, so the shell
  // re-checks and the autosave keeps the tag with the program.
  noteEdited(index: number, given: string, expected: string): void {
    const block = this.sourceBlock as BlockSvg;
    const replacement: StoredTag =
      given === ''
        ? {expected, readable: true}
        : {given, expected, readable: true};
    const stored = readStoredTags(block);
    let tags: StoredTag[];
    if (stored.kind === 'tags') {
      tags = [...stored.tags];
      tags[index] = replacement;
    } else {
      tags = [replacement];
    }
    writeStoredTags(block, tags);
    this.editingIndex = null;
    this.notes[index]?.showView();
    tagReportChange?.();
    this.syncNotes();
  }

  // A tag removed from its note's header: the slot leaves
  // the list - or, for an unreadable envelope, the whole data
  // goes, that being the only slot it ever had. The block is
  // reported and resynced, so a block left with no tags loses
  // its icon with its last note.
  noteRemoved(index: number): void {
    const block = this.sourceBlock as BlockSvg;
    const stored = readStoredTags(block);
    if (stored.kind === 'tags') {
      writeStoredTags(
        block,
        stored.tags.filter((_, tagIndex) => tagIndex !== index),
      );
    } else {
      writeStoredTags(block, []);
    }
    if (this.editingIndex === index) this.editingIndex = null;
    tagReportChange?.();
    syncTagNotes(block.workspace);
  }

  noteResized(): void {
    this.restackNotes();
  }

  // Stack the notes downward beside the block: each note
  // under the one above it, a small gap between, the way the
  // comments stack in the reference the maintainer chose.
  // Each note is tied at its own point on the block's edge,
  // level with the note itself - not all at one anchor,
  // because a bubble's tail runs from the note to its anchor,
  // and a lower note tied at the top would wear its string
  // across the notes above it. Level and beside its block,
  // each string is short and crosses nothing.
  private restackNotes(): void {
    let top = 14;
    for (const note of this.notes) {
      note.setAnchorLocation(this.anchorLocation(top));
      note.setPositionRelativeToAnchor(14, 0);
      top += note.noteHeight() + 8;
    }
  }

  private createNote(index: number): TagNoteBubble {
    const block = this.sourceBlock as BlockSvg;
    return new TagNoteBubble(
      block.workspace,
      this.anchorLocation(14),
      this.ownerRect(),
      this,
      this,
      index,
      block.id,
    );
  }

  private clearNotes(): void {
    for (const note of this.notes) {
      note.dispose();
    }
    this.notes = [];
    this.editingIndex = null;
  }

  // The point a note is tied to: on the block's right edge,
  // at the note's own height in the stack - the rail the
  // tags hang from, each at its own point (see restackNotes).
  private anchorLocation(stackTop: number): Coordinate {
    const block = this.sourceBlock as BlockSvg;
    const size = block.getHeightWidth();
    return new Blockly.utils.Coordinate(
      this.workspaceLocation.x + size.width + 2,
      this.workspaceLocation.y + stackTop,
    );
  }

  // The rectangle the notes avoid when they first settle:
  // the block itself, as the warning icon computes it.
  private ownerRect(): Rect {
    const bbox = (this.sourceBlock as BlockSvg).getSvgRoot().getBBox();
    return new Blockly.utils.Rect(
      bbox.y,
      bbox.y + bbox.height,
      bbox.x,
      bbox.x + bbox.width,
    );
  }
}

// ----------------------------------------------------------------
// The menu, and keeping the workspace's icons in step.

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
// empty expected answer, written into the block's data, its
// note tied on and its editor open - the learner's next act
// is typing the answer they claim. A block whose data does
// not read gains the fresh tag in place of the unreadable
// envelope, as an edit of that note would.
function addTagToBlock(block: BlockSvg): void {
  const stored = readStoredTags(block);
  const tags: StoredTag[] =
    stored.kind === 'tags' ? [...stored.tags] : [];
  tags.push({expected: '', readable: true});
  writeStoredTags(block, tags);
  tagReportChange?.();
  syncTagNotes(block.workspace);
  const icon = block.getIcon(TagIcon.TYPE);
  icon?.openEditor(tags.length - 1);
}

// The one thing this file needs from the glue: the way to
// report a workspace change made here (a tag written or
// removed), which the glue owns - it serializes, autosaves,
// and hands the workspace to the shell. installTags is
// called when the glue injects the editor; the menu below
// can only be reached after that, so the callback is always
// standing when a tag changes.
let tagReportChange: (() => void) | null = null;

function installTags(reportChange: () => void): void {
  tagReportChange = reportChange;
}

// Keep every block's icon in step with its data: a block
// carrying tags has the icon (and its notes), a block left
// with none loses it. Called by the glue on every workspace
// report, which is every change - including the loads that
// bring tags in with a project.
function syncTagNotes(workspace: WorkspaceSvg): void {
  for (const block of workspace.getAllBlocks(false)) {
    const stored = readStoredTags(block);
    const icon = block.getIcon(TagIcon.TYPE);
    if (stored.kind === 'none') {
      if (icon !== undefined) block.removeIcon(TagIcon.TYPE);
    } else if (icon === undefined) {
      block.addIcon(new TagIcon(block)).syncNotes();
    } else {
      icon.syncNotes();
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
