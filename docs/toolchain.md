# Toolchain record

What is actually installed and verified on the maintainer's
development machine, and what is still open. This file is the
authority for toolchain claims: if a step is not recorded here as
run, it has not been run. Last updated 2026-12-24 (deployment
workflow added; its cache layout amended the same day).

## Native Haskell (verified)

- GHC **9.10.3** and cabal **3.16.1.0**, installed with GHCup under
  `~/.ghcup`; put `~/.ghcup/bin` on `PATH` before building.
- Verified 2026-12-23: `cabal build all` completes warning-free
  under `-Wall -Werror`, and `cabal test` passes the whole suite
  (56 examples, 0 failures, as of phase 2 step 3).
- Dependency versions are pinned by `cabal.project.freeze` and the
  `index-state` in `cabal.project` (ADR 0008).

Environment note: this machine's Hackage mirror does not carry the
`hspec-quickcheck` package, so the test suite runs QuickCheck
properties through a small hand-written helper in `test/Main.hs`
instead of that glue package. The suite depends only on `hspec`
and `QuickCheck`; this is a deliberate, recorded deviation, not an
accident.

## JavaScript target (verified end to end)

The browser target is GHC's built-in JavaScript backend (ADR 0002).
All three pieces below were installed and exercised on this machine
on 2026-12-23:

1. **Emscripten 3.1.74**, installed with the official `emsdk` into
   `~/.emsdk` (with its bundled Node 24.19.0):

   ```sh
   git clone https://github.com/emscripten-core/emsdk.git ~/.emsdk
   cd ~/.emsdk && ./emsdk install 3.1.74 && ./emsdk activate 3.1.74
   ```

   Machine-specific wrinkle, recorded honestly: this machine's
   egress proxy truncates long Python `urllib` downloads at roughly
   26 MB, which makes the stock emsdk downloader fail with a size
   mismatch. The install above was completed by routing emsdk's
   downloads through a resumable `curl` shim. On an unproxied
   machine the stock commands are expected to work as written; the
   shim is a local workaround, not part of the project.

2. **The cross compiler**, `javascript-unknown-ghcjs-9.12.2`, via
   GHCup's cross release channel. The channel must be added first,
   and the install must run under `emconfigure`:

   ```sh
   ghcup config add-release-channel cross
   source ~/.emsdk/emsdk_env.sh
   emconfigure ghcup install ghc --set javascript-unknown-ghcjs-9.12.2
   ghcup set ghc 9.10.3   # restore the native compiler as default
   ```

3. **Hello world, compiled and run.** With the cross compiler:

   ```sh
   cat > hello.hs <<'EOF'
   main :: IO ()
   main = putStrLn "hello from Haskell"
   EOF
   javascript-unknown-ghcjs-ghc -fforce-recomp hello.hs
   node hello.jsexe/all.js   # prints: hello from Haskell
   ```

   Output verified under Node 26.15.1: `hello from Haskell`.

## JavaScript dependency tooling (in force, dependencies landed)

- Node **26.15.1** and pnpm **12.29.0** (user-space install under
  `~/workspace/tools`). pnpm only, under ADR 0008: Flatt Takumi
  Guard registry, three-day `minimumReleaseAge`, exact versions,
  committed `pnpm-lock.yaml`.
- The first JavaScript dependencies landed in phase 2 (2026-12-23),
  inside the standard above: **Blockly 13.5.1** (a dependency of
  the `stroke-web` workspace package in `apps/web`) and
  **jsdom 31.3.0** (its devDependency, used only by the headless
  verification harness). Blockly's declared peer range
  (jsdom >=27.4 <32) is satisfied by that devDependency in the
  same workspace package, which `strictPeerDependencies` required
  to be made explicit. Since 2026-12-30 the harness runs in a
  real browser instead (Playwright, ADR 0028 below); the jsdom
  pin stays, unused, because the peer requirement stands -
  removing it would fail installs.

## Miso on the JavaScript backend (verified 2026-12-23, phase 2)

- **Miso 1.15.0.0 builds against `javascript-unknown-ghcjs-9.12.2`.**
  The spike application in `apps/web` (a counter written as
  init/update/view, per ADR 0003) compiles end to end:
  `stroke-web.jsexe/all.js`, about 4.4 MB unminified. Dependency
  versions for the web project are pinned by
  `apps/web/cabal.project.freeze` and the `index-state` in
  `apps/web/cabal.project` (ADR 0008). The first full dependency
  build took about 21 minutes on this machine; later builds are
  incremental.
- **Build command.** From `apps/web`, with the Emscripten
  environment sourced, a plain build works:

  ```sh
  source ~/.emsdk/emsdk_env.sh
  cabal build exe:stroke-web
  ```

  One non-obvious requirement, recorded because it cost a failed
  build to find: cabal does not derive the cross compiler's
  `ghc-pkg` from the compiler name here - it finds the native
  `ghc-pkg` on `PATH` and refuses the version mismatch.
  `apps/web/cabal.project` therefore carries a
  `program-locations` stanza naming
  `javascript-unknown-ghcjs-ghc-pkg` (resolved on `PATH`, so the
  file stays machine-independent). Passing
  `--with-compiler=javascript-unknown-ghcjs-ghc
  --with-hc-pkg=javascript-unknown-ghcjs-ghc-pkg` explicitly is
  equivalent.
- **Run, verified headlessly.** The compiled counter was executed
  under Node 26.15.1 with jsdom 31.3.0 as the DOM (a throwaway
  verification harness in `/tmp`, not a project dependency): the
  app mounted, rendered the counter at 0, and responded to click
  events on its + and - buttons, moving the displayed count to 1
  and back to 0. That is a full Model-View-Update round trip of
  real compiled output, not a load check.
- **Browser execution is still unverified.** jsdom is a DOM
  implementation, not a browser; nothing has yet been served as a
  page and opened in Chrome, Firefox, or Safari.

## Web shell, Blockly, and site assembly (verified 2026-12-23, phase 2 step 3)

- **The shell is complete and wired end to end.** `apps/web` now
  builds the three-pane shell (palette / workspace / stage) with
  `stroke-core` as a dependency: workspace JSON arrives through the
  FFI callback, is parsed by `Stroke.Blockly`, evaluated by
  `Stroke.Eval`, and the console in the stage shows the value or
  the named refusal. The web freeze file already pinned every
  package the enlarged plan needs (verified by comparing the plan
  against `apps/web/cabal.project.freeze`; no freeze change was
  required).
- **FFI convention, learned from a run-time failure.** GHC's
  JavaScript backend applies a `foreign import javascript` string
  to the Haskell arguments as a function call; the string must be
  a JavaScript function expression, e.g.
  `((callback) => { window.strokeOnWorkspaceChanged = callback; })`.
  GHCJS's `$1` template style is emitted verbatim and fails at run
  time with `ReferenceError: $1 is not defined`. The shell's one
  foreign import (`app/Main.hs`) uses the function-expression form
  and says why, in its Haddock.
- **Blockly's empty-workspace serialization is `{}`.** Blockly
  omits empty sections when saving, so an empty workspace has no
  `blocks` entry at all. The core parser now reads an absent
  `blocks` entry as `EmptyWorkspace` (a `blocks` entry of the
  wrong shape is still `MalformedWorkspace`); the correction is
  pinned by tests in `test/Main.hs`, written after observing the
  real serializer output.
- **Site assembly.** `apps/web/build-site.sh` builds the
  executable, compiles the glue from its TypeScript source
  (below), and assembles a self-contained static directory in
  `apps/web/out/` (about 6.1 MB): `index.html`, `style.css`,
  `shell.css` (Stroke's own layout, generated from the Clay
  stylesheet in `apps/web/style` by the `stroke-css` generator
  the script runs through the root cabal project, ADR 0014),
  `glue.js`, the compiled `all.js`, and Blockly's compressed core,
  English messages, and media copied from the pnpm install. Any
  static host can serve that directory (ADR 0005).
- **End-to-end run, headless.** `apps/web/verify/run.mts` (run as
  `pnpm verify` from `apps/web`, after `build-site.sh`) loads the
  assembled site into jsdom 31.3.0, waits for the shell and the
  injected editor, and builds programs from real blocks in the
  rendered workspace. The runner is small: the shared plumbing
  (the page, its faked browser APIs, the check primitives, the
  block builders) lives in `verify/harness.mts`, and the checks
  live in per-area modules beside it - `shell.mts`, `blocks.mts`,
  `pictures.mts`, `sound.mts`, `projects.mts` - which the runner
  calls in the order the checks have always run. All six checks passed on 2026-12-23:
  the empty workspace reports "The workspace is empty - there is
  no program yet."; `1 + 2` shows `= 3`; `1 ÷ 3` shows `= 1/3`
  (exact, as designed); `let x = 1 ÷ 3 in 42` shows `= 42`;
  an `if` whose condition is a number is refused with
  "Expected a KindBool but found a KindNumber."; and an
  unsupported block type sent through the same callback is refused
  by name ("The block \"stroke_teleport\" is not part of Stroke
  yet."). jsdom's unimplemented canvas `getContext` produced
  informational errors only (Blockly asks a canvas for text
  metrics; the harness's SVG stubs cover the measurements the
  logic depends on, and no check asserts pixels).
- **Browser execution is still unverified.** Everything above ran
  under Node + jsdom. No real browser has loaded the assembled
  site yet. (Resolved for the harness path on 2026-12-30: the
  assembled site now runs in Chromium under the verify harness
  on every run - the next section. Other browsers remain
  unverified.)

## Verify harness in a real browser (verified 2026-12-30, ADR 0028)

- **Playwright 1.66.1** (exact-pinned devDependency, ADR 0008;
  published 2026-12-17, so the three-day quarantine did not
  bind) drives its pinned Chromium. `pnpm verify` from
  `apps/web` (after `build-site.sh`, and a one-time
  `pnpm exec playwright install chromium`) runs the driver in
  `apps/web/verify/run.mts`: it serves `apps/web/out/` and the
  type-stripped suite from one origin on 127.0.0.1, opens the
  site, injects `verify/suite.mts`, and exits with the suite's
  verdict. The checks - all 328, coverage carried over one for
  one from the jsdom harness - run in the page against its own
  window and document; the recorders, the second page, and
  the narrow-viewport resize are the driver's, as ADR 0028
  records. At landing the harness ran five times: four full
  passes of 328 of 328, and one run failing only the
  timing-based drifting-ball check, which passed on the
  re-run - the flake survives the migration and is reported,
  as before, whenever it appears. The deploy workflow runs
  the same verify after
  assembling the site, so the deployed build is the verified
  build.

## TypeScript surface (verified 2026-12-23, ADR 0011)

- **The glue and the harness are TypeScript now.** `site/glue.ts`
  and `verify/run.mts` replace the plain-JavaScript files of
  phase 2 step 3, under the strictest configuration in
  `apps/web/tsconfig.json` (provenance and per-target adaptations:
  ADR 0011). typescript 7.1.2, @types/node 26.6.12 and
  @types/jsdom 30.0.0 are exact-pinned devDependencies
  (ADR 0008).
- **Typecheck.** `pnpm typecheck` from `apps/web` (what CI's
  `typescript` job runs) is `tsc --noEmit` over both targets and
  passes clean. `skipLibCheck: false` was tried and reverted:
  Blockly 13.5.1's own declarations fail it (TS2415 in
  `core/field_variable.d.ts`); the flag stays at the canonical
  `true` (ADR 0011).
- **Emission.** `build-site.sh` compiles the glue with the site
  tsconfig into `apps/web/.build/` (git-ignored) and copies the
  one emitted file into the site. The site target's
  `module: Preserve` matters: NodeNext emit appends `export {};`,
  which the classic-script page cannot parse - the first
  assembled run of the converted glue failed exactly there
  (SyntaxError in the harness), and Preserve is the fix.
- **Behaviour unchanged.** After the conversion, the six
  end-to-end checks above were re-run against the assembled site
  and all passed; the core suite is untouched and still passes
  (56 examples, 0 failures).

## Deployment (ADR 0013; cache layout amended 2026-12-24)

- **Model**: GitHub Actions builds, Wrangler uploads.
  `.github/workflows/deploy.yml` runs on every push to `main`
  (and `workflow_dispatch`), assembles `apps/web/out/` with the
  same toolchain recorded above, and deploys it to the
  Cloudflare Pages project **`stroke`** by direct upload
  (`wrangler pages deploy`). The Pages Git integration is not
  used: Pages' build image has no GHC cross toolchain or
  Emscripten. ADR 0013 is the decision record.
- **Toolchain in CI** mirrors this file exactly: Emscripten
  3.1.74 from an emsdk clone at the release tag (commit
  `3d6d8ee910466516a53e665b86458faa81dae9ba`, verified with
  `git ls-remote`), the cross compiler installed by the recorded
  `ghcup config add-release-channel cross` +
  `emconfigure ghcup install ghc --set
  javascript-unknown-ghcjs-9.12.2` procedure, Node 26.15.1,
  pnpm 12.29.0. The Emscripten tree is cached under its
  version. The whole GHCup installation - `~/.ghcup/bin`,
  `~/.ghcup/ghc`, `~/.ghcup/cabal`, so the native and cross
  compilers together - is one cache under a key naming every
  version literally, and `haskell-actions/setup` runs only on
  its miss; a hit puts the cached `~/.ghcup/bin` on PATH
  instead (the bin entries are relative symlinks into the
  trees, so the restore is coherent at the same `$HOME`). The
  web cabal store is cached under the build plan's hash, as in
  CI's cabal job, and the pnpm store through setup-node's
  cache. No cache save in the workflow can be orphaned by an
  earlier step's failure; the audit and the reasoning are in
  ADR 0013's 2026-12-24 amendment.
- **Wrangler 4.176.0**, exact-pinned, run as
  `pnpm dlx wrangler@4.176.0` - not a workspace dependency and
  not the wrangler-action; the reasons and the quarantine
  arithmetic (4.177.0 was still inside ADR 0008's three days
  when this was written) are in ADR 0013. Verified locally
  2026-12-24: the pinned version runs with its dependency
  install scripts blocked, and its `pages deploy` / `pages
  project create` command surfaces are as the workflow uses
  them.
- **Secrets**: `CLOUDFLARE_API_TOKEN` (Pages: Edit) and
  `CLOUDFLARE_ACCOUNT_ID` live in the GitHub Environment named
  **`production`**, which the deploy job declares. The
  environment has no required reviewers until 1.0.0
  (ADR 0013).
- **Run status**: the workflow has run and the site is
  deployed (the first run failed on the `build-site.sh`
  executable bit - a snapshot-push mode loss, fixed in PR #9 -
  not on anything in this section). What remains unverified
  is the amended cache layout: the first cold run under it
  must save the unified GHCup cache, and the first warm run
  must restore it with the setup step skipped, before the
  hardening counts as observed rather than designed
  (ADR 0013, amendment).

## Open items

- **Browser execution beyond the harness is unverified** (see
  above): the assembled site runs in Chromium under the verify
  harness (ADR 0028), but no other browser has loaded it, and
  the hello world and the Miso spike were verified under Node
  (with jsdom as the DOM), not in a browser.
- The GHC WebAssembly backend remains deferred (ADR 0002).
