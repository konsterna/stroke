// Tags: the states the shell hands over (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is the
// shell's reports of the tag checks: the outcomes arrive
// worded and ready through window.strokeSetTagStates, and
// the standing maps here are what the sheets reword from.

// ----------------------------------------------------------------
// The states the shell hands over.
//
// One report per workspace change, whole: a map from block id
// to that block's rows, each with its claim in parts - the
// lead word or null, the bindings, the claimed answer - the
// real answer or null when the claim missed, the words
// under the claim (a cannot-check reason, or empty), and
// its state's name, all worded by the shell
// (ADR 0027: the wording is Format's, the drawing is this
// file's), and, for the row's editor, the kind of the answer
// the check met and the target function's parameter names.
// The map is replaced with every report, never edited in
// place, so a block whose tags were removed simply stops
// appearing.

type TagNoteStateName = 'holds' | 'misses' | 'blind' | 'unreadable';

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
  readonly actual: string | null;
  readonly below: string;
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
      const actual = noteFields.get('actual');
      const below = noteFields.get('below');
      const state = noteFields.get('state');
      const answerKind = noteFields.get('answerKind');
      const params = noteFields.get('params');
      if (
        (lead !== null && typeof lead !== 'string') ||
        typeof bindings !== 'string' ||
        typeof answer !== 'string' ||
        (actual !== null && typeof actual !== 'string') ||
        typeof below !== 'string' ||
        (state !== 'holds' &&
          state !== 'misses' &&
          state !== 'blind' &&
          state !== 'unreadable') ||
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
        actual: actual as string | null,
        below,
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
