# Toolchain record

What is actually installed and verified on the maintainer's
development machine, and what is still open. This file is the
authority for toolchain claims: if a step is not recorded here as
run, it has not been run. Last updated 2026-12-23 (phase 1;
static-analysis section added the same day).

## Native Haskell (verified)

- GHC **9.10.3** and cabal **3.16.1.0**, installed with GHCup under
  `~/.ghcup`; put `~/.ghcup/bin` on `PATH` before building.
- Verified 2026-12-23: `cabal build all` completes warning-free
  under `-Wall -Werror`, and `cabal test` passes the whole suite
  (36 examples, 0 failures).
- Dependency versions are pinned by `cabal.project.freeze` and the
  `index-state` in `cabal.project` (ADR 0008).

Environment note: this machine's Hackage mirror does not carry the
`hspec-quickcheck` package, so the test suite runs QuickCheck
properties through a small hand-written helper in `test/Main.hs`
instead of that glue package. The suite depends only on `hspec`
and `QuickCheck`; this is a deliberate, recorded deviation, not an
accident.

Environment note: this machine ships only the GMP runtime library
(`libgmp.so.10`), not the `libgmp.so` development symlink the
linker asks for, so a fresh native build in a clean checkout
fails at link time with `cannot find -lgmp`. A machine-local
symlink passed with `--extra-lib-dirs` is the workaround used
here; with it, `cabal build all` and `cabal test` pass in a clean
checkout (36 examples, 0 failures, verified 2026-12-23). CI
runners are unaffected: the setup action installs the system
development libraries.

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

## JavaScript dependency tooling (in force, no dependencies yet)

- Node **26.15.1** and pnpm **12.29.0** (user-space install under
  `~/workspace/tools`). pnpm only, under ADR 0008: Flatt Takumi
  Guard registry, three-day `minimumReleaseAge`, exact versions,
  committed `pnpm-lock.yaml` (currently carrying no project
  dependencies, because there are none yet).

## Static analysis (ADR 0010)

- **HLint 3.10, run locally 2026-12-23** (the official release
  binary): `hlint src test` reports **No hints** and exits 0.
  Hint count before: 0; after: 0. No code changes and no
  suppressions were needed. In CI the HLint job uses
  `haskell-actions/hlint-setup` pinned to its v2.4.9 commit with
  HLint version 3.10 exactly.
  Note: `cabal install hlint` inside this project cannot work -
  `cabal.project.freeze` pins the project's own dependencies
  (QuickCheck ==2.19.0.0), which conflict with HLint's bounds.
  Tool installs are never governed by the project's freeze file;
  that is deliberate, not a bug.
- **cabal-audit: CI job added; local run NOT verified.** Building
  MangoIV's cabal-audit 1.0.0.0 from its pinned commit
  (`075deb5dff271725276cc928642b377694ec6ea0`) at this project's
  index-state was attempted twice on this machine. The solver
  resolves a full plan (roughly 180 units - `hsec-tools` pulls in
  pandoc), but the build did not complete in reasonable time
  here: shared CPU and proxy-throttled package downloads left it
  a handful of units in after repeated attempts, and it was
  stopped. The audit has therefore never been run locally, and
  no local "clean audit" is claimed. The CI job in
  `.github/workflows/ci.yml` is the execution route; its first
  real run happens on GitHub, through the maintainer's `gh` flow
  for workflow files (ADR 0010's delivery note).

## Open items

- **Miso is not yet built against the JS backend.** The framework
  (ADR 0003) has not been compiled or run in this project; the
  first Miso build is a phase 2 spike, not a done thing.
- **No Stroke code has been compiled to JavaScript yet.** Only the
  hello world above has. `stroke-core` is currently built and
  tested natively only.
- **Browser execution is unverified.** The hello world ran under
  Node, not in a browser, and nothing has been served as a page.
- The GHC WebAssembly backend remains deferred (ADR 0002).
