// Tags: the stored form (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts, which carries the
// family's account of itself. This part is the carrier: a
// block's tags in its data string, read and written here
// and judged by the core, never here.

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
