# ADR 0013: Deployment is an Actions-built direct upload to Cloudflare Pages

Status: accepted, 2026-12-24.

## Context

ADR 0005 decided the shape of the product - a fully static site,
published to static hosting (Cloudflare Pages, as with the
maintainer's other static projects) - but not the mechanism that
gets the bundle there. The bundle is `apps/web/out/`, assembled by
`apps/web/build-site.sh` (docs/toolchain.md), and assembling it
needs the full Haskell-to-JavaScript toolchain: the
`javascript-unknown-ghcjs-9.12.2` cross compiler installed through
GHCup's cross channel under `emconfigure`, Emscripten 3.1.74, and
pnpm for the Blockly distribution files and the TypeScript glue.

Cloudflare Pages offers two ways in:

- **Pages Git integration**: Cloudflare clones the repository and
  builds it in Pages' own build image. That image is a general
  Linux environment with common language toolchains; it does not
  carry GHCup's cross channel or Emscripten, and there is no
  supported way to install a GHC cross bindist into it. The build
  Stroke needs cannot run there.
- **Direct upload**: a prebuilt directory of static files is
  uploaded with Wrangler, Cloudflare's CLI. The build can run
  anywhere - including GitHub Actions, where the toolchain steps
  are the ones already recorded as working in docs/toolchain.md.

## Decision

- **GitHub Actions builds, Wrangler uploads.** A dedicated
  workflow, `.github/workflows/deploy.yml`, assembles
  `apps/web/out/` and deploys it with
  `wrangler pages deploy apps/web/out --project-name stroke`.
  The Pages project's Git integration is not connected; the
  project is a direct-upload project named **`stroke`**.
- **Triggers**: every push to `main`, and `workflow_dispatch`
  for manual redeploys. Deployments are serialized with a
  concurrency group that queues rather than cancels. The
  workflow's own permissions are `contents: read`; the
  Cloudflare credentials are the only write power it holds.
- **The project is created by the workflow** on first run
  (`wrangler pages project create stroke --production-branch
  main`, in a step that tolerates failure), so the repository
  carries the whole setup. Once the project exists the create
  step fails harmlessly on every run and the deploy step is what
  surfaces real problems.
- **Secrets are the maintainer's one manual step.** Two
  secrets in the GitHub Environment named **`production`**
  (repository Settings → Environments → production), created by
  the maintainer and never recorded in this repository:
  - `CLOUDFLARE_API_TOKEN` - a Cloudflare API token scoped to
    the account with **Pages: Edit** permission (a custom token;
    not the global API key).
  - `CLOUDFLARE_ACCOUNT_ID` - the Cloudflare account ID the
    Pages project lives in.

  The deploy job declares `environment: production`, which is
  what makes those secrets visible to it; they are deliberately
  not repository-level secrets, so no other workflow in this
  repository can read them.
- **The deployment gate is policy, not machinery, until
  1.0.0.** The `production` environment has **no required
  reviewers** until version 1.0.0: a merge to `main` deploys
  straight through, with no approval step. Adding required
  reviewers to the environment is a deliberate post-1.0.0 step,
  to be taken when the site has real users whose projects live
  in its browser storage; it needs no workflow change when it
  happens, because the job already declares the environment.
- **Wrangler is a pinned package, not an action and not a
  workspace dependency.** It runs as
  `pnpm dlx wrangler@4.176.0`, exact-pinned in the workflow
  file. Cloudflare's `wrangler-action` was rejected on
  supply-chain grounds, not runtime grounds: its current v4
  line (v4.1.3, checked 2026-12-24) is Node 24-native, but the
  action installs wrangler itself, through its own
  package-manager call, so the fetch would bypass the Flatt
  registry and the quarantine that ADR 0008 puts around every
  other JavaScript tool in this project. (The older v3.9.0
  additionally still targets Node 20.) Adding wrangler to the
  workspace lockfile was also rejected: its dependency tree
  carries esbuild and workerd,
  whose install scripts ADR 0008 keeps blocked - a frozen
  install fails on them (`ERR_PNPM_IGNORED_BUILDS`, verified
  locally) - and a Pages deploy of finished static files runs
  neither script's product (verified locally: `wrangler
  --version`, `pages deploy --help`, and `pages project create
  --help` all run with the scripts blocked). Version 4.176.0
  (published 2026-12-17) is the newest release that had passed
  ADR 0008's three-day quarantine when adopted; 4.177.0
  (2026-12-22) had not.
- **The toolchain is cached, keyed on what it is a function
  of.** Three caches, all following CI's restore/save pattern
  (ADR 0010): the Emscripten tree under its version; the cross
  compiler tree together with the `~/.ghcup/bin` wrappers (the
  unversioned compiler names cabal resolves are install-time
  wrappers with baked-in paths, so the tree alone is not
  runnable), keyed on the cross compiler, Emscripten, and the
  native GHC/cabal versions; and the web cabal store, keyed on
  the hash of the resolved build plan, as in CI's cabal job. A
  cold run pays the full toolchain cost once (the first local
  dependency build took about 21 minutes, docs/toolchain.md);
  repeat deploys restore instead of rebuilding.

## Consequences

- The deployed site is exactly the `apps/web/out/` that
  `build-site.sh` assembles locally - one assembly path for
  local verification and production, no second build definition
  to drift.
- The wrangler pin is a manual maintenance item: Dependabot
  (ADR 0012) tracks Actions and workspace dependencies, not a
  `pnpm dlx` pin in a workflow file, so wrangler bumps land as
  reviewed changes to `deploy.yml`, subject to the same
  quarantine arithmetic as any other version choice.
- The caches are large (the cross compiler tree alone is about
  2.7 GB locally) and live under GitHub's per-repository cache
  limit, shared with CI's caches; eviction costs a cold rebuild,
  never a failed deploy, because every cache here is an
  optimization with a working miss path.
- **The address is the `pages.dev` subdomain for now**
  (`stroke.pages.dev`, if the name is available in the account).
  A custom domain is a later, separate decision: browser
  storage is per-origin (ADR 0005), so moving origins later
  strands locally saved projects, and the domain choice deserves
  its own ADR before 1.0 rather than being smuggled into this
  one.
- What this ADR cannot settle from the repository: whether the
  account already has a project named `stroke`, whether the
  token's scope is sufficient, and the exact behaviour of the
  first authenticated run. Those are confirmed by the first real
  deployment, and docs/toolchain.md records deployment as
  unverified until that run has happened.

## Amendment, 2026-12-24: the caches, audited and hardened

The workflow has since run for real (the site is deployed; the
first run's failure was the `build-site.sh` executable bit,
fixed in PR #9, not a cache). The maintainer then asked whether
the caches actually work. Auditing the workflow as merged
found them correct in their keys but fragile in their failure
paths, and one claim in this ADR was wrong:

- **The cross compiler cache could be orphaned.** Its save
  step sat behind the `haskell-actions/setup` step and the
  cross install: if the setup step failed, the job ended
  before any save ran, and every subsequent run paid the cold
  cost again. A cache that only saves on a fully green path
  trains exactly the permanent-miss behaviour it exists to
  prevent.
- **The web cabal store had the same defect one step later.**
  Its save sits after the `--only-dependencies` build, so a
  failed dependency build (the moment the cache is worth
  most) left nothing cached. CI's cabal job does not have
  this problem - its save precedes the steps that can fail -
  but in the deploy job the save can only be reached through
  the build.
- **The native toolchain was never cached at all.** The setup
  action reinstalled GHC 9.10.3 and cabal 3.16.1.0 on every
  deploy; only the cross tree beside it was cached.
- **The pnpm store was cached nowhere** - not in the deploy
  job and not in CI's typescript job, whose setup-node step
  carries no cache input either. Every run resolved every
  package from the network.
- **A correction to the record above**: the `~/.ghcup/bin`
  entries are not wrappers with baked-in absolute paths. They
  are relative symlinks into the ghc and cabal trees
  (`ghc -> ../ghc/9.10.3/bin/ghc-9.10.3`; verified on the
  development machine, 2026-12-24). The conclusion drawn from
  the wrong claim - cache the bin directory together with the
  trees - still holds, for the better reason that the three
  directories are one coherent whole at a single `$HOME`.

The amended design:

- **One GHCup cache, and the setup action only on its miss.**
  `~/.ghcup/bin`, `~/.ghcup/ghc` and `~/.ghcup/cabal` are
  restored together under a key naming every version
  literally (native GHC, cabal, the cross compiler,
  Emscripten). On a hit, `haskell-actions/setup` is skipped:
  a small step puts `~/.ghcup/bin` on PATH and smoke-checks
  that the restored `ghc` and `cabal` run. On a miss, the
  action installs as before, the cross install follows, and
  the cache is saved immediately - before the plan
  resolution, the dependency build, or anything else that can
  fail. There are no restore-keys, deliberately: a prefix
  restore could only return a different version set.
- **The setup action's outputs are no longer consumed.** The
  deploy job was its only consumer of `ghc-version`,
  `cabal-version` and `cabal-store` outputs in a caching
  position; the versions are now literals recorded by a
  dedicated step, and the store path is asked of cabal itself
  (`cabal path`), because cabal's default layout differs
  between a machine with a legacy `~/.cabal` and a fresh
  runner. The store directory is also created before the
  store cache steps run, so a cold run cannot trip the cache
  actions' missing-path behaviour (the Emscripten install
  step creates `~/.emsdk` the same way, which is why that
  cache never had the exposure).
- **The dependency build tolerates failure; the save does
  not move.** `--only-dependencies` now runs with
  `continue-on-error`, so the store save runs whether or not
  it finished, caching whatever did build. A real failure
  still fails the run - at the site build, which rebuilds in
  full - so no failure is hidden, only re-ordered behind the
  save.
- **The pnpm store is cached in the deploy job** through
  setup-node's `cache: pnpm`, keyed on the root lockfile.
  CI's typescript job still lacks it; giving CI the same
  treatment is a noted follow-up, not part of this amendment.
- **Size**: the unified GHCup cache is the two compiler trees
  (about 5.4 GB uncompressed on the development machine)
  under the same per-repository cache limit discussed above.
  Eviction still costs only a cold rebuild.

What only real runs can confirm: that the first cold run
saves the unified cache and the first warm run restores it
with the setup step skipped and the smoke check green; that
`cabal path` on the runner reports the store the builds
actually use; and the warm run's end-to-end time. Until a warm
run has been observed, the hardened layout is a reviewed
design, not a measured fact.
