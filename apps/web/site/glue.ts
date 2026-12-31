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
import type { IToolbox, WorkspaceSvg } from 'blockly';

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
  ...picturesBlocks,
  ...soundBlocks,
  ...arithmeticBlocks,
  ...choiceBlocks,
  ...bindingBlocks,
  ...functionsBlocks,
  ...listsBlocks,
];

// ----------------------------------------------------------------
// The language (ADR 0032): a shell setting with its own storage
// key, kept the way the Color Mode is - the glue owns the whole
// mechanism. The words themselves live in site/labels.ts, one
// table per language, keyed by the English source string; this
// section is only the setting's plumbing: read the stored
// language before the blocks are defined (their labels are
// resolved through the active table at definition time, and
// the programmatic blocks resolve theirs when they are built),
// publish it as window.strokeLanguage for the shell to read at
// startup, and apply a change whole - definitions re-registered,
// the workspace reloaded from its own serialization (which
// names no word, so nothing about the program changes), the
// toolbox renamed. The language never enters the project file.

// The local storage key the language lives under.
const LANGUAGE_STORAGE_KEY = 'stroke.language';

// The stored language, read defensively: anything that is not
// one of the known codes - a missing key, an unreadable store,
// a value from another Stroke - is the source language.
function strokeStoredLanguage(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return stored !== null && isLanguageCode(stored) ? stored : 'en';
  } catch {
    return 'en';
  }
}

// One dropdown argument in the active language: the visible
// labels translated, the values - which the core parser reads -
// untouched. Image labels are not words and pass through.
function translateDropdown(argument: BlockArgument): BlockArgument {
  if (argument.type !== 'field_dropdown') return argument;
  return {
    ...argument,
    options: argument.options.map(([label, value]) =>
      [typeof label === 'string' ? tr(label) : label, value] as const,
    ),
  };
}

// One block definition in the active language: its messages and
// tooltip translated, its dropdowns by the helper above, and
// everything else - types, checks, styles, the shapes of the
// inputs - exactly as written in the category modules.
function translateDefinition(
  definition: JsonBlockDefinition,
): JsonBlockDefinition {
  return {
    ...definition,
    message0: tr(definition.message0),
    ...(definition.message1 !== undefined
      ? {message1: tr(definition.message1)}
      : {}),
    ...(definition.message2 !== undefined
      ? {message2: tr(definition.message2)}
      : {}),
    ...(definition.message3 !== undefined
      ? {message3: tr(definition.message3)}
      : {}),
    ...(definition.message4 !== undefined
      ? {message4: tr(definition.message4)}
      : {}),
    args0: definition.args0.map(translateDropdown),
    ...(definition.args1 !== undefined
      ? {args1: definition.args1.map(translateDropdown)}
      : {}),
    ...(definition.args2 !== undefined
      ? {args2: definition.args2.map(translateDropdown)}
      : {}),
    ...(definition.args3 !== undefined
      ? {args3: definition.args3.map(translateDropdown)}
      : {}),
    ...(definition.args4 !== undefined
      ? {args4: definition.args4.map(translateDropdown)}
      : {}),
    tooltip: tr(definition.tooltip),
  };
}

// The block definitions in the active language, registered
// with Blockly: at startup, and again on every language change.
function registerBlockDefinitions(): void {
  Blockly.common.defineBlocksWithJsonArray(
    blockDefinitions.map(translateDefinition),
  );
}

// The toolbox in the active language: the categories are the
// category modules' own, with their names translated.
function toolboxDefinition(): {
  kind: string;
  contents: ToolboxCategory[];
} {
  return {
    kind: 'categoryToolbox',
    contents: toolboxContents.map((category) => ({
      ...category,
      name: tr(category.name),
    })),
  };
}

const toolboxContents: ToolboxCategory[] = [
  valuesToolbox,
  picturesToolbox,
  soundToolbox,
  arithmeticToolbox,
  choiceToolbox,
  bindingToolbox,
  functionsToolbox,
  listsToolbox,
];

setActiveLanguage(strokeStoredLanguage());
registerBlockDefinitions();

// ----------------------------------------------------------------
// Sound playback: the audio half of the shell's rendering of a
// sound value (ADR 0020).
//
// The Haskell shell renders a picture value by drawing it and a
// sound value by handing its performance - the flattened note
// events, as JSON - to window.strokePlaySound, which this
// section installs. Playing is rendering, not language: the
// performance is already decided by the core, and everything
// here is the boundary work of sounding it - beats become
// seconds at the tempo the shell hands over with the
// performance, MIDI note numbers become frequencies, and each
// event becomes one oscillator of the event's own waveform,
// with a short attack and a decay, so notes begin cleanly and
// end without a click.
//
// The tempo is the shell's, not the program's (ADR 0020, as
// amended): a sound value states how many beats it lasts and
// never how fast they go, so the stage's tempo control - the
// shell's own state, kept on the Haskell side - sets the
// speed of every playing, and the current tempo arrives with
// each performance it is to sound. A program that wants a
// different speed for one of its sounds cannot say so; tempo
// as a program input would put two clocks inside one chord,
// and the amendment records the refusal.
//
// Pressing Play again restarts cleanly: the notes still
// sounding are stopped before the new performance is
// scheduled, so two pressings never overlap into a chord the
// program did not write. A page with no Web Audio - the
// verification harness's DOM, above all - still receives the
// performance at this boundary; it simply cannot sound it,
// which is why the harness asserts here, at the data, and not
// at the speakers.

// The tempo a playing falls back to, in beats per minute:
// the tempo the shell starts at, used when a call arrives
// without a usable one - a caller from before the tempo
// control existed, above all. The shell's own calls always
// carry the current tempo.
const SOUND_DEFAULT_TEMPO_BEATS_PER_MINUTE = 120;

// One note event of a performance, as the shell's JSON states
// it: the beat it starts on, its pitch as a MIDI note number,
// its length in beats, and the waveform it sounds in - one of
// the three the core names, spelled as Web Audio spells its
// oscillator types.
interface SoundEventData {
  readonly start: number;
  readonly pitch: number;
  readonly beats: number;
  readonly wave: OscillatorType;
}

// The audio context is the page's one instrument, created at
// the first playing (a browser will only start one inside a
// learner's gesture, and pressing Play is that gesture) and
// reused by every playing after it.
let audioContext: AudioContext | null = null;

// The oscillators of the performance currently sounding, kept
// so a new pressing of Play can silence them before it starts.
let soundingOscillators: OscillatorNode[] = [];

function stopSoundingNotes(): void {
  for (const oscillator of soundingOscillators) {
    try {
      oscillator.stop();
    } catch {
      // A note that already ended on its own is the one thing
      // stopping can meet here, and it is already silent.
    }
  }
  soundingOscillators = [];
}

// Read a performance's JSON into its events, or null when the
// text is not the shape the shell writes. The shell is the
// only caller and it writes this shape; the check is the
// boundary discipline of ADR 0011 - untrusted text becomes a
// domain value here, or is refused - not a doubt about the
// shell.
function readSoundEvents(eventsJson: string): SoundEventData[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(eventsJson);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const events: SoundEventData[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) return null;
    const fields = new Map<string, unknown>(Object.entries(item));
    const start = fields.get('start');
    const pitch = fields.get('pitch');
    const beats = fields.get('beats');
    const wave = fields.get('wave');
    if (
      typeof start !== 'number' ||
      typeof pitch !== 'number' ||
      typeof beats !== 'number' ||
      (wave !== 'sine' && wave !== 'triangle' && wave !== 'square')
    ) {
      return null;
    }
    events.push({start, pitch, beats, wave});
  }
  return events;
}

function playSoundEvents(
  eventsJson: string,
  tempoBeatsPerMinute: number,
): void {
  const events = readSoundEvents(eventsJson);
  if (events === null) return;
  stopSoundingNotes();
  if (typeof window.AudioContext !== 'function') return;
  if (audioContext === null) {
    audioContext = new window.AudioContext();
  }
  const context = audioContext;
  void context.resume();
  // The tempo the performance sounds at: the one the shell
  // handed over, or the starting tempo when the call carried
  // none a player can use - the shell's calls always carry
  // one, so the fallback serves callers from before the
  // tempo control, and nothing else.
  const tempo =
    typeof tempoBeatsPerMinute === 'number' &&
    Number.isFinite(tempoBeatsPerMinute) &&
    tempoBeatsPerMinute > 0
      ? tempoBeatsPerMinute
      : SOUND_DEFAULT_TEMPO_BEATS_PER_MINUTE;
  const secondsPerBeat = 60 / tempo;
  // A breath between the press and the first note, so the
  // scheduling below starts from a settled clock.
  const beginsAt = context.currentTime + 0.05;
  for (const event of events) {
    const oscillator = context.createOscillator();
    // The event's own waveform: timbre is part of the
    // performance the core decided, so each note sounds in
    // the shape its program gave it.
    oscillator.type = event.wave;
    // The MIDI numbering, turned into a frequency: note 69 is
    // the A above middle C, 440 Hz, and each semitone is a
    // twelfth of an octave.
    oscillator.frequency.value =
      440 * Math.pow(2, (event.pitch - 69) / 12);
    const gain = context.createGain();
    const noteBegins = beginsAt + event.start * secondsPerBeat;
    // A note sounds for its beats, and at least a twentieth of
    // a second, so the envelope below always has room to rise
    // and fall; a shorter written length still schedules, it
    // just does not clip.
    const noteEnds = Math.max(
      noteBegins + 0.05,
      noteBegins + event.beats * secondsPerBeat,
    );
    // The envelope: a quick rise to the peak, a hold, and a
    // fall to nothing at the note's end - the shape that keeps
    // a bare oscillator from clicking at its edges.
    const peak = 0.22;
    gain.gain.setValueAtTime(0, noteBegins);
    gain.gain.linearRampToValueAtTime(peak, noteBegins + 0.02);
    gain.gain.setValueAtTime(
      peak,
      Math.max(noteBegins + 0.02, noteEnds - 0.1),
    );
    gain.gain.linearRampToValueAtTime(0.0001, noteEnds);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(noteBegins);
    oscillator.stop(noteEnds + 0.05);
    soundingOscillators.push(oscillator);
  }
}

window.strokePlaySound = playSoundEvents;

// ----------------------------------------------------------------
// Project files and storage (ADR 0021).
//
// The File menu's work is split the way the whole shell is:
// the Haskell side decides (the core parses and renders the
// project file format; the shell words the refusals), and this
// section does the browser's parts - keeping the autosave,
// downloading a file, picking one, and loading a workspace
// serialization into the editor. The glue never interprets
// the project format: a picked file's text travels to Haskell
// untouched, and a downloaded file's text arrives from Haskell
// complete.
//
// The storage model is one key. Every workspace report (see
// reportWorkspace below) also writes the workspace
// serialization itself to local storage as the autosave, and
// injection restores it, so a reload - or a browser closed and
// reopened - never loses the program on the canvas. The
// autosave is storage, not the interchange format: it holds
// the bare serialization because nothing but this page reads
// it, and the core validates the restored workspace when it is
// reported, exactly as it validates every workspace. Storage
// can be unavailable - a browser that refuses it, an origin
// that has none - and both helpers below treat that as "no
// autosave", never as an error: the editor must work without
// it.

// The local storage key the autosave lives under.
const AUTOSAVE_STORAGE_KEY = 'stroke.autosave';

// ----------------------------------------------------------------
// The Color Mode (ADR 0030): a shell setting with its own key,
// stored the way the autosave is - unavailable storage reads as
// the default mode, never as an error. The glue owns the whole
// mechanism: it publishes the stored mode as window.strokeColorMode
// before the shell starts (the shell reads it at startup, the way
// it reads the build stamp), and window.strokeSetColorMode is the
// shell's one call to change it - storage, the page root's class
// (the chrome's half of the mode, styled in the Clay package) and
// the workspace's theme move together here, so no caller can move
// one without the others. The mode never enters the project file:
// the format is the workspace serialization, and this is not in it.

// The local storage key the Color Mode lives under.
const COLOR_MODE_STORAGE_KEY = 'stroke.color-mode';

// The page root class the chrome's high-contrast styles hang from.
const HIGH_CONTRAST_ROOT_CLASS = 'stroke-high-contrast';

// The stored Color Mode, read defensively: anything that is not
// the high-contrast word - a missing key, an unreadable store, a
// value from another Stroke - is the default mode.
function strokeStoredColorMode(): StrokeColorMode {
  try {
    return window.localStorage.getItem(COLOR_MODE_STORAGE_KEY) ===
      'high-contrast'
      ? 'high-contrast'
      : 'default';
  } catch {
    return 'default';
  }
}

// Apply a Color Mode to the page: the root class the chrome
// reads, and the workspace's theme, which repaints the blocks,
// the flyout and the toolbox in one call.
function applyColorMode(mode: StrokeColorMode): void {
  document.documentElement.classList.toggle(
    HIGH_CONTRAST_ROOT_CLASS,
    mode === 'high-contrast',
  );
  if (workspace !== null) {
    workspace.setTheme(strokeThemeForMode(mode));
    refreshCategoryCircles();
    applyTagColorMode(mode, workspace);
  }
}

// The toolbox circles after a theme change: Blockly's theme
// machinery updates each category's colour, but the circle's
// ground is an inline style the category class set when the
// icon was built (blocks/category.ts), so the circles would
// keep the old palette's colours. Restand each circle on its
// category's current colour - the same act the class
// performed at build time, repeated after the theme moved.
function refreshCategoryCircles(): void {
  const toolbox = currentToolbox();
  if (toolbox === null) return;
  for (const item of toolbox.getToolboxItems()) {
    const category = item as unknown as {
      colour_?: string;
      getDiv?: () => Element | null;
    };
    const div = category.getDiv?.() ?? null;
    const circle = div?.querySelector<HTMLElement>('.stroke-category-circle');
    if (circle !== null && circle !== undefined && category.colour_ !== undefined) {
      circle.style.backgroundColor = category.colour_;
    }
  }
}

// The shell's call to change the Color Mode: store it, publish
// it, and apply it, in that order, so a reload mid-change still
// opens in a mode the page agrees with itself about.
function strokeSetColorMode(mode: StrokeColorMode): void {
  try {
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Unavailable storage is a page that forgets the mode on
    // reload, not a broken editor; the mode still applies now.
  }
  window.strokeColorMode = mode;
  applyColorMode(mode);
}

window.strokeSetColorMode = strokeSetColorMode;
window.strokeColorMode = strokeStoredColorMode();

// The shell's call to change the language: store it, publish
// it, and apply it whole, in that order. Applying re-registers
// the block definitions under the new table, reloads the
// workspace from its own serialization - the blocks are built
// again and read the new table as they are built, the
// programmatic ones in their init, the defined ones from the
// new definitions - renames the toolbox's categories, and
// re-selects the standing category so the flyout is rebuilt
// from the new toolbox too (issue #92). The
// reload reports the same serialization the shell already
// holds, which the shell passes over (ADR 0026, as amended):
// no run stops, nothing is re-evaluated, only the words move.
// The narrow layout's palette button is reworded for its
// standing state, and the tag sheets are redrawn by the report
// the reload causes, like any workspace report.
function strokeSetLanguage(code: string): void {
  if (!isLanguageCode(code)) return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Unavailable storage is a page that forgets the language
    // on reload, not a broken editor; the language still
    // applies now.
  }
  window.strokeLanguage = code;
  setActiveLanguage(code);
  registerBlockDefinitions();
  if (workspace !== null) {
    // The standing selection's position, remembered before
    // the toolbox is replaced: afterwards the selection is a
    // detached item of the old toolbox, and only its position
    // still says where the learner was.
    const toolboxBefore = currentToolbox();
    const hadSelection =
      toolboxBefore !== null && toolboxBefore.getSelectedItem() !== null;
    if (toolboxBefore !== null) rememberCategoryPosition(toolboxBefore);
    const saved = Blockly.serialization.workspaces.save(workspace);
    workspace.clear();
    Blockly.serialization.workspaces.load(saved, workspace);
    workspace.updateToolbox(toolboxDefinition());
    // Re-selecting the category is what rebuilds the flyout:
    // updateToolbox replaces the categories but does not
    // re-show the standing one's blocks, so without this the
    // palette kept the previous language's blocks until a
    // category was clicked (issue #92). With no selection -
    // the narrow layout's closed sheet - there is no flyout
    // standing to rebuild, and the sheet reopens on the
    // remembered position in the new language as it is.
    if (hadSelection) {
      currentToolbox()?.selectItemByPosition(lastCategoryPosition);
    }
  }
  const paletteButton = document.getElementById('blocks-button');
  if (paletteButton !== null) {
    paletteButton.textContent =
      paletteButton.getAttribute('aria-expanded') === 'true'
        ? tr('Close')
        : tr('Blocks');
  }
}

window.strokeSetLanguage = strokeSetLanguage;
window.strokeLanguage = strokeStoredLanguage();

// The one name a downloaded project file is saved under: the
// menu's projects are untitled in this phase (ADR 0021), so
// the format's name is the file's.
const PROJECT_FILE_NAME = 'project.stroke.json';

function saveAutosave(stateJson: string): void {
  try {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, stateJson);
  } catch {
    // Unavailable storage is a page without an autosave, not
    // a broken editor; see the section note above.
  }
}

function readAutosave(): string | null {
  try {
    return window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    return null;
  }
}

// Load a workspace serialization into the editor, and answer
// whether it loaded. This is the one destructive-looking act
// the glue performs on the program, so it is careful: the
// current state is snapshotted first, events are disabled
// while the load runs (a load is not a learner's edit, and the
// change listener below must not report half-loaded states),
// and a load the editor refuses - a block type it does not
// know, a shape its deserializer rejects - restores the
// snapshot before answering false. A refused file therefore
// leaves the workspace exactly as it was, which the shell's
// refusal message relies on. A successful load is reported
// like any other change.
// Read a workspace serialization's text into the state object
// Blockly's loader takes, or null when the text is not a JSON
// object at all. The check is the boundary discipline of
// ADR 0011, as in readSoundEvents above: what the loader makes
// of the object's contents is the loader's business, answered
// by loadWorkspaceState's boolean.
function readWorkspaceState(
  stateJson: string,
): {[key: string]: unknown} | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stateJson);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  return parsed as {[key: string]: unknown};
}

function loadWorkspaceState(stateJson: string): boolean {
  if (workspace === null) return false;
  const state = readWorkspaceState(stateJson);
  if (state === null) return false;
  const before = Blockly.serialization.workspaces.save(workspace);
  try {
    Blockly.Events.disable();
    Blockly.serialization.workspaces.load(state, workspace);
  } catch {
    try {
      Blockly.serialization.workspaces.load(before, workspace);
    } catch {
      // The snapshot came from save() on this very workspace a
      // moment ago; if even that cannot load, the editor is
      // broken past what this function can repair, and the
      // honest answer is still false.
    }
    return false;
  } finally {
    Blockly.Events.enable();
  }
  reportWorkspace();
  return true;
}

window.strokeLoadWorkspace = loadWorkspaceState;

// Save a rendered project file to the learner's computer,
// under the format's one file name. The download is an anchor
// with a blob URL, the ordinary static-page mechanism: the
// site has no server to hand the file out (ADR 0005).
function downloadProjectFile(fileText: string): void {
  if (typeof window.URL.createObjectURL !== 'function') return;
  const blob = new window.Blob([fileText], {type: 'application/json'});
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = PROJECT_FILE_NAME;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

window.strokeDownloadProject = downloadProjectFile;

// The file picker for Load from your computer: one hidden file
// input, created on first use, whose chosen file is read as
// text and handed to the Haskell shell through
// window.strokeOnProjectFile. The input accepts the project
// extension (and JSON generally, for files a learner renamed);
// what the file *is* is the core parser's decision, not the
// picker's.
let projectFileInput: HTMLInputElement | null = null;

function pickProjectFile(): void {
  if (projectFileInput === null) {
    projectFileInput = document.createElement('input');
    projectFileInput.type = 'file';
    projectFileInput.accept = '.stroke.json,application/json';
    projectFileInput.hidden = true;
    projectFileInput.addEventListener('change', () => {
      void readPickedProjectFile();
    });
    document.body.appendChild(projectFileInput);
  }
  // Clearing the value first is what lets the same file be
  // picked twice in a row: a file input only reports a change
  // when the pick differs from the value it already holds.
  projectFileInput.value = '';
  projectFileInput.click();
}

async function readPickedProjectFile(): Promise<void> {
  const file = projectFileInput?.files?.[0];
  if (file === undefined) return;
  const fileText = await file.text();
  const callback = window.strokeOnProjectFile;
  if (callback !== undefined) callback(fileText);
}

window.strokePickProjectFile = pickProjectFile;

// ----------------------------------------------------------------
// Stage clicks (ADR 0026).
//
// A running activity receives the stage's clicks as events,
// and an event's coordinates are in the picture's own system:
// the stage renders the view's picture as an SVG with viewBox
// -100 -75 200 150, y up (the core's canvas, ADR 0017), so a
// click's place on that SVG maps linearly onto the same box -
// across from the left edge is x from -100, and down from the
// top edge is y from 75 downward, because the SVG's own y
// grows down while the picture's grows up. The mapping is
// geometry, and it is the glue's: the Haskell shell receives
// the two numbers through window.strokeOnStageClick and keeps
// them exactly from there.
//
// The listener stands on the document, not on the stage
// element, because the shell re-renders the stage's contents
// as a run proceeds; the document is the one node that is
// always there. A click counts when it lands on the picture
// the stage is showing - the SVG the shell draws with the
// picture class (the class constant is the style package's
// pictureClass, held here as the string, the one duplication
// this boundary cannot remove). Clicks elsewhere - on Memo's
// portrait, on the console, on a control - are the page's own
// business, not the program's.

function reportStageClick(event: MouseEvent): void {
  const callback = window.strokeOnStageClick;
  if (callback === undefined) return;
  const target = event.target;
  if (!(target instanceof window.Element)) return;
  const svg = target.closest('svg.picture');
  if (svg === null) return;
  const box = svg.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const x = -100 + ((event.clientX - box.left) / box.width) * 200;
  const y = 75 - ((event.clientY - box.top) / box.height) * 150;
  callback(x, y);
}

document.addEventListener('click', reportStageClick);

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
  const stateJson = JSON.stringify(
    Blockly.serialization.workspaces.save(workspace),
  );
  // Every report is also the autosave (ADR 0021): the program
  // on the canvas is kept in the browser as it changes, so a
  // reload restores it. The write is the glue's own storage
  // business, done whether or not the shell is listening yet.
  saveAutosave(stateJson);
  // The tag notes stand or fall with the blocks' data on every
  // report (ADR 0027, site/tags.ts): a report is every change,
  // including the loads that bring tags in with a project, so
  // this is the one place the icons are kept in step. It runs
  // before the hand-over below, so the notes stand ready when
  // the shell's tag states come back for them.
  syncTagNotes(workspace);
  const callback = window.strokeOnWorkspaceChanged;
  if (callback === undefined) return;
  callback(stateJson);
}

// ----------------------------------------------------------------
// The two layouts: wide and narrow.
//
// The shell arranges the same pieces two ways
// (docs/spec/homage.md), and this file and the Clay stylesheet
// (style/src/Stroke/Web/Styles.hs, ADR 0014) switch together at
// one width: NARROW_MAX_WIDTH_PX, which the stylesheet uses in
// its media query and the glue uses for the matchMedia query in
// initEditor below. If one moves, the other must move with it.
//
// Wide: the palette stands open on the left, Scratch-style. The
// flyout does not auto-close, so choosing a category swaps what
// the flyout shows and dragging a block out leaves it standing.
//
// Narrow: the stage becomes a strip across the top (the
// stylesheet's half of the switch) and the palette stops
// standing. It becomes a sheet over the workspace - the toolbox,
// category strip and flyout together, shown and hidden through
// the toolbox's own visibility switch and selection methods -
// which the Blocks button created in initEditor opens. The sheet
// closes when a block is dragged out of it (the block-create
// event the drag ends in), when the backdrop behind it is
// tapped, or when the button is pressed again. While the sheet
// is open the flyout auto-closes, so it is out of the way the
// moment a drag leaves it, and closing the sheet proper is the
// create event's work in the change listener below.
//
// The workspace itself is never re-injected for a switch, so the
// program in it survives untouched: the same object keeps
// evaluating. The verification harness proves exactly that.
const NARROW_MAX_WIDTH_PX = 720;

let narrowLayout = false;
let paletteSheetOpen = false;
let paletteButton: HTMLButtonElement | null = null;
let paletteBackdrop: HTMLDivElement | null = null;

// The category the sheet reopens on, remembered by position:
// hiding the palette clears its selection, so afterwards there
// is no selection left to ask where the learner was.
let lastCategoryPosition = 0;

function currentToolbox(): IToolbox | null {
  return workspace === null ? null : workspace.getToolbox();
}

// Remember the selected category's position, against the
// palette being hidden before it is shown again.
function rememberCategoryPosition(toolbox: IToolbox): void {
  const selected = toolbox.getSelectedItem();
  if (selected === null) return;
  const position = toolbox.getToolboxItems().indexOf(selected);
  if (position >= 0) lastCategoryPosition = position;
}

// The sheet's furniture back to its closed state: backdrop
// hidden, button offering to open again.
function closeSheetChrome(): void {
  paletteSheetOpen = false;
  if (paletteBackdrop !== null) paletteBackdrop.hidden = true;
  if (paletteButton !== null) {
    paletteButton.textContent = tr('Blocks');
    paletteButton.setAttribute('aria-expanded', 'false');
  }
}

// Open the palette as the narrow layout's sheet, on the category
// the learner last used. Selecting a category is what shows the
// flyout; the toolbox's visibility switch shows the strip.
function showPaletteSheet(): void {
  const toolbox = currentToolbox();
  if (toolbox === null) return;
  toolbox.setVisible(true);
  toolbox.selectItemByPosition(lastCategoryPosition);
  paletteSheetOpen = true;
  if (paletteBackdrop !== null) paletteBackdrop.hidden = false;
  if (paletteButton !== null) {
    paletteButton.textContent = tr('Close');
    paletteButton.setAttribute('aria-expanded', 'true');
  }
}

// Hide the palette entirely: clearing the selection hides the
// flyout, the visibility switch hides the strip.
function hidePalette(): void {
  const toolbox = currentToolbox();
  if (toolbox !== null) {
    rememberCategoryPosition(toolbox);
    toolbox.clearSelection();
    toolbox.setVisible(false);
  }
  closeSheetChrome();
}

// Put the palette into the current layout's arrangement: the
// sheet, closed, in the narrow layout; standing open in the wide
// one, on the category the learner last used if a switch cleared
// the selection. The flyout's autoClose is each layout's own
// answer to what a drag out of the palette should do to it.
function applyLayout(): void {
  if (workspace === null) return;
  const flyout = workspace.getFlyout();
  if (flyout !== null) {
    flyout.autoClose = narrowLayout;
  }
  const toolbox = currentToolbox();
  if (toolbox === null) return;
  if (narrowLayout) {
    hidePalette();
  } else {
    toolbox.setVisible(true);
    if (toolbox.getSelectedItem() === null) {
      toolbox.selectItemByPosition(lastCategoryPosition);
    }
    closeSheetChrome();
  }
  Blockly.svgResize(workspace);
}

function initEditor(): boolean {
  const host = document.getElementById('blockly-workspace');
  if (host === null) return false;
  if (window.strokeOnWorkspaceChanged === undefined) return false;

  const injected = Blockly.inject(host, {
    toolbox: toolboxDefinition(),
    renderer: 'zelos',
    theme: strokeThemeForMode(strokeStoredColorMode()),
    sounds: false,
    // Stroke has no comments (ADR 0027): where Scratch's notes
    // of free prose would stand, Stroke has tags - claims the
    // editor checks. Blockly's comments are off here, at the
    // workspace's root, and the block menu's comment item is
    // unregistered in site/tags.ts, which holds the Add Tag
    // item in its seat.
    comments: false,
    trashcan: true,
    zoom: {controls: true, wheel: true, startScale: 0.9},
    grid: {spacing: 24, length: 2, colour: '#d8dee9', snap: true},
  });
  workspace = injected;

  // The stored Color Mode (ADR 0030) applies from the start:
  // the root class the chrome reads, with the theme the editor
  // was injected under.
  applyColorMode(strokeStoredColorMode());

  // The tags' half of the glue (site/tags.ts) reports the
  // changes it makes itself - a tag written or removed in a
  // note - through the same report every other change takes.
  installTags(() => reportWorkspace());

  // The verification harness (apps/web/verify) and curious readers
  // can reach the workspace here; it is Blockly's surface, and the
  // canonical program remains the JSON the core parses.
  window.strokeWorkspace = injected;

  // The narrow layout's furniture, created here because the sheet
  // is the glue's behaviour: a Blocks button that opens the
  // palette sheet (and closes it again), and a backdrop behind
  // the sheet that a tap on it closes. Both live beside the
  // workspace in the shell's main element; the stylesheet shows
  // them only in the narrow layout and dresses them there.
  const mainElement = host.parentElement;
  if (mainElement !== null) {
    paletteButton = document.createElement('button');
    paletteButton.id = 'blocks-button';
    paletteButton.type = 'button';
    paletteButton.textContent = tr('Blocks');
    paletteButton.setAttribute('aria-expanded', 'false');
    paletteButton.addEventListener('click', () => {
      if (!narrowLayout) return;
      if (paletteSheetOpen) {
        hidePalette();
      } else {
        showPaletteSheet();
      }
    });
    mainElement.appendChild(paletteButton);

    paletteBackdrop = document.createElement('div');
    paletteBackdrop.id = 'palette-backdrop';
    paletteBackdrop.hidden = true;
    paletteBackdrop.addEventListener('click', () => {
      hidePalette();
    });
    mainElement.appendChild(paletteBackdrop);
  }

  // The layout switch itself: the media query is the one width
  // both halves of the shell switch at (see the layout section
  // above), and its change event is what a resize or a rotation
  // arrives as.
  const narrowQuery = window.matchMedia(
    `(max-width: ${NARROW_MAX_WIDTH_PX}px)`,
  );
  narrowLayout = narrowQuery.matches;
  narrowQuery.addEventListener('change', (event) => {
    narrowLayout = event.matches;
    applyLayout();
  });
  applyLayout();

  injected.addChangeListener((event) => {
    if (event.isUiEvent) return;
    // A block arriving in the workspace while the sheet is open
    // is a block dragged out of it: the sheet has done its job
    // and closes. In the wide layout the palette stands, and
    // this does nothing.
    if (
      narrowLayout &&
      paletteSheetOpen &&
      event.type === Blockly.Events.BLOCK_CREATE
    ) {
      hidePalette();
    }
    reportWorkspace();
  });
  window.addEventListener('resize', () => {
    Blockly.svgResize(injected);
  });

  // Restore the autosave, if there is one (ADR 0021): the
  // program that was on the canvas when the page was last open
  // comes back before anything is reported, and the load
  // reports it like any other change. An autosave that cannot
  // be loaded - a hand-edited or corrupted store - falls
  // through to reporting the empty workspace the editor
  // started with; the store is a convenience, never a gate.
  const autosaved = readAutosave();
  if (autosaved === null || !loadWorkspaceState(autosaved)) {
    // Report the starting state too, so the console describes
    // the empty workspace honestly instead of waiting for a
    // first edit.
    reportWorkspace();
  }
  return true;
}

const initTimer = window.setInterval(() => {
  if (initEditor()) window.clearInterval(initTimer);
}, 50);
