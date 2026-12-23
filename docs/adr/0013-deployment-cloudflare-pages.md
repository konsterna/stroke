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
