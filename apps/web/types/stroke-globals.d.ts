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
    // when the learner presses the stage's Play control
    // (ADR 0020). Optional because the shell's call site runs
    // on pages the glue may not have reached; the call site
    // checks for it before calling.
    strokePlaySound?: (eventsJson: string) => void;
    // Published by the glue after Blockly injection, for the
    // verification harness.
    strokeWorkspace?: WorkspaceSvg;
  }
}

export {};
