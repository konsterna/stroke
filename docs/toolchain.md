# Toolchain record

What is actually installed and verified on the maintainer's
development machine, and what is still open. This file is the
authority for toolchain claims: if a step is not recorded here as
run, it has not been run. Last updated 2026-12-23 (phase 1).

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
