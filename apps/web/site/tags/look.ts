// Tags: the sheet's colours and measures (ADR 0027).
//
// One part of the tags family of companion scripts - the
// parts under tags/, entered by tags.ts. This part is the
// look the row and the sheet share: the paper's colours,
// the states' colours and glyphs, and the sizes both lay
// out by, kept in one place so the two never drift apart.

// The unreadable state's warning triangle (issue #95) wears
// the same yellow in both palettes: the palette's own Yellow
// filled, a deeper amber at its edge, and a dark amber mark
// and label - the mark reads at 4.5:1 or better on either
// paper, and yellow is the warning's colour in both modes
// alike, so the fields stand in both records with one value.

// The sheet's colours, in the two Color Modes (ADR 0030).
// The look is one record the row and the sheet read at draw
// time, so a mode switch is a field swap plus a redraw - the
// sheets are companion drawings, repainted on every workspace
// report anyway. The default palette is the shipped look. The
// high-contrast palette stands the sheet on white and deepens
// every colour that carries words or a glyph until it reads
// at 4.5:1 or better on its ground: the verdict green and the
// state chips' fills are the ones that moved; the ink, the
// faded grey and the miss red already stood past the floor.
// The harness recomputes the high-contrast pairs from here.
interface SheetLook {
  paper: string;
  band: string;
  border: string;
  text: string;
  faded: string;
  rope: string;
  stateColours: Record<TagNoteStateName, string>;
  verdictColours: Record<TagNoteStateName, string>;
  actual: string;
  warningFill: string;
  warningEdge: string;
  warningText: string;
}

const SHEET_LOOK_DEFAULT: SheetLook = {
  paper: '#F2F7E3',
  band: '#DCEBC2',
  border: '#B9C8A8',
  text: '#263238',
  faded: '#5D6D7E',
  rope: '#7C8B6A',
  stateColours: {
    holds: '#27AE60',
    misses: '#E74C3C',
    blind: '#95A5A6',
    unreadable: '#F1C40F',
  },
  verdictColours: {
    holds: '#1E8449',
    misses: '#C0392B',
    blind: '#5D6D7E',
    unreadable: '#7D6608',
  },
  actual: '#C0392B',
  warningFill: '#F1C40F',
  warningEdge: '#B7950B',
  warningText: '#7D6608',
};

const SHEET_LOOK_HIGH_CONTRAST: SheetLook = {
  paper: '#FFFFFF',
  band: '#C4DE9F',
  border: '#4A5D3A',
  text: '#263238',
  faded: '#5D6D7E',
  rope: '#4A5D3A',
  stateColours: {
    holds: '#1A7A3C',
    misses: '#C0392B',
    blind: '#5D6D7E',
    unreadable: '#F1C40F',
  },
  verdictColours: {
    holds: '#17693A',
    misses: '#C0392B',
    blind: '#5D6D7E',
    unreadable: '#7D6608',
  },
  actual: '#C0392B',
  warningFill: '#F1C40F',
  warningEdge: '#B7950B',
  warningText: '#7D6608',
};

// The look the row and the sheet read: a copy of the standing
// mode's palette, swapped whole by setSheetColorMode.
const SHEET_LOOK: SheetLook = {...SHEET_LOOK_DEFAULT};

// Stand the sheets in a Color Mode's colours. The caller (the
// glue's mode application, through tags.ts) follows with the
// redraw every workspace report already takes.
function setSheetColorMode(mode: StrokeColorMode): void {
  const source =
    mode === 'high-contrast' ? SHEET_LOOK_HIGH_CONTRAST : SHEET_LOOK_DEFAULT;
  SHEET_LOOK.paper = source.paper;
  SHEET_LOOK.band = source.band;
  SHEET_LOOK.border = source.border;
  SHEET_LOOK.text = source.text;
  SHEET_LOOK.faded = source.faded;
  SHEET_LOOK.rope = source.rope;
  SHEET_LOOK.stateColours = source.stateColours;
  SHEET_LOOK.verdictColours = source.verdictColours;
  SHEET_LOOK.actual = source.actual;
  SHEET_LOOK.warningFill = source.warningFill;
  SHEET_LOOK.warningEdge = source.warningEdge;
  SHEET_LOOK.warningText = source.warningText;
}

const STATE_GLYPHS: Record<TagNoteStateName, string> = {
  holds: '✓',
  misses: '✗',
  blind: '?',
  unreadable: '!',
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
// given's name and value side by side. Its height is the
// measured height of what it holds (the row measures its
// form and stands that tall, so no platform's taller words
// can clip the form's tail); the base and row heights here
// are only the estimate a page without measurements - a
// headless DOM - falls back to: a base for the lead word,
// the answer line, the hint, and the button, and one line
// per claim row (a given, an event) above them.
const EDITOR_WIDTH = 264;
const EDITOR_BASE_HEIGHT = 150;
const EDITOR_ROW_HEIGHT = 30;

// The arrow drawn between a claim's bindings and its
// answer: a short shaft with a small head, in the sheet's
// faded colour - a mark, not the two characters "->", and
// kept small, the sheet being a side note that must never
// out-shout the blocks (ADR 0027).
const ARROW_LENGTH = 11;
const ARROW_PATH = `M 0 0 L ${ARROW_LENGTH} 0 M 7 -3.5 L ${ARROW_LENGTH} 0 L 7 3.5`;
