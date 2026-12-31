// The FFI surface between the Haskell shell and the TypeScript
// glue (ADR 0004, ADR 0011), declared once, here, so neither side
// reaches across the boundary with an untyped value.
//
// The shell installs strokeOnWorkspaceChanged from Haskell (a Miso
// subscription, apps/web/app/Main.hs); the glue calls it with the
// serialized workspace whenever the workspace changes. In return
// the glue publishes the live workspace as strokeWorkspace, which
// only the verification harness (apps/web/verify) reads - the
// canonical program remains the JSON the Haskell core parses,
// never the live object.
import type { WorkspaceSvg } from 'blockly';

declare global {
  // The Blockly global itself. At run time it is the compressed
  // distribution (blockly_compressed.js), which index.html loads
  // before the glue; this declaration binds that global to the
  // blockly package's own types, so every use in the glue is
  // checked against the real API. There is deliberately no value
  // import of 'blockly' in the glue: the site loads the global,
  // not a module.
  const Blockly: typeof import('blockly');

  interface Window {
    // Set by build-info.js, the generated script index.html
    // loads before the shell (ADR 0016): the version from the
    // VERSION file and the short hash of the checkout the site
    // was built in. The Haskell shell reads it when it starts
    // and words the toolbar's build stamp from it; the glue
    // never touches it. Absent when the generated script never
    // ran, which is why it is optional.
    strokeBuildInfo?: {version: string; hash: string};
    // Installed by the Haskell shell when it starts; absent until
    // then, which is why the glue polls for it instead of assuming.
    strokeOnWorkspaceChanged?: (workspaceJson: string) => void;
    // Installed by the glue when it loads; the Haskell shell
    // calls it with a sound value's performance as JSON text
    // and the tempo it is to sound at, in beats per minute,
    // when the learner presses the stage's Play control
    // (ADR 0020, as amended - the tempo is the shell's own
    // state, handed over with each playing). Optional because
    // the shell's call site runs on pages the glue may not
    // have reached; the call site checks for it before calling.
    strokePlaySound?: (eventsJson: string, tempoBeatsPerMinute: number) => void;
    // Installed by the glue when it loads (site/tags.ts); the
    // Haskell shell calls it with the workspace's tag reports
    // as JSON text - each tagged block's notes, claim and
    // verdict and state name, worded by the shell (ADR 0027) -
    // whenever the workspace is reported. The glue draws the
    // notes; the wording is never the glue's.
    strokeSetTagStates?: (statesJson: string) => void;
    // Installed by the Haskell shell when it starts; the glue
    // calls it with the contents of a project file the learner
    // picked, read as text (ADR 0021). The core parses the
    // text; the glue never interprets the format.
    strokeOnProjectFile?: (fileText: string) => void;
    // Installed by the Haskell shell when it starts; the glue
    // calls it at the activity clock's fixed step (ADR 0026),
    // from the page's one activity timer, whether or not a run
    // is live - the shell ignores the ticks no run is waiting
    // for. The timer itself is installed by the shell's FFI
    // import alongside this callback.
    strokeOnActivityTick?: () => void;
    // Installed by the Haskell shell when it starts; the glue
    // calls it with a stage click's coordinates, already
    // mapped into the picture's coordinate system (ADR 0026).
    strokeOnStageClick?: (x: number, y: number) => void;
    // Installed by the glue when it loads; the Haskell shell
    // calls it to open the file picker for the File menu's
    // Load from your computer (ADR 0021).
    strokePickProjectFile?: () => void;
    // Installed by the glue when it loads; the Haskell shell
    // calls it with a rendered project file's text, which the
    // glue downloads as project.stroke.json (ADR 0021).
    strokeDownloadProject?: (fileText: string) => void;
    // Installed by the glue when it loads; the Haskell shell
    // calls it with a workspace serialization to load into the
    // editor, and reads its boolean answer: false means the
    // editor could not build that workspace, in which case the
    // glue has restored the workspace it replaced (ADR 0021).
    strokeLoadWorkspace?: (stateJson: string) => boolean;
    // Installed by the glue when it loads (ADR 0030); the
    // Haskell shell calls it with the Color Mode the learner
    // picked in the Settings menu, and the glue stores, publishes
    // and applies it - the workspace theme and the chrome's root
    // class move together. Optional because the shell's call
    // site checks for it before calling, like the others.
    strokeSetColorMode?: (mode: 'default' | 'high-contrast') => void;
    // Published by the glue when it loads, from its storage
    // (ADR 0030): the Color Mode the page opened in. The Haskell
    // shell reads it when it starts, the way it reads the build
    // stamp, so the Settings menu can mark the current choice.
    strokeColorMode?: 'default' | 'high-contrast';
    // Installed by the glue when it loads (ADR 0032); the
    // Haskell shell calls it with the language code the learner
    // picked in the Settings menu's Language submenu, and the
    // glue stores, publishes and applies it - definitions,
    // toolbox and tag sheets move together. Optional because
    // the shell's call site checks for it before calling.
    strokeSetLanguage?: (code: string) => void;
    // Published by the glue when it loads, from its storage
    // (ADR 0032): the language code the page opened in ('en',
    // 'ja', 'ko', 'zh-Hans' or 'zh-Hant'). The Haskell shell
    // reads it when it starts, the way it reads the build
    // stamp, so the menu can mark the current choice and word
    // itself in it.
    strokeLanguage?: string;
    // Published by the glue after Blockly injection, for the
    // verification harness.
    strokeWorkspace?: WorkspaceSvg;
  }
}

export {};
