// Tags: the sheet's colours and measures (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is the
// look the row and the sheet share: the paper's colours,
// the states' colours and glyphs, and the sizes both lay
// out by, kept in one place so the two never drift apart.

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
