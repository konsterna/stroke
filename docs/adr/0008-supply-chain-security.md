# ADR 0008: Supply-chain security standard

Status: accepted, 2026-12-23.

## Context

Stroke has two dependency surfaces. The JavaScript surface is small
but real: Blockly, and whatever bundler or glue tooling ADR 0004
needs. The Haskell surface is the core's library dependencies. The
maintainer's standing standard, proven on the Kvadrat project,
applies to Stroke in full: a compromised dependency release is the
most likely attack on a static site, and the defences are cheap
exactly when they are in force before the first dependency lands.
Phase 1 has no JavaScript dependencies yet; this ADR, the AGENTS.md
iron rule, and the pnpm configuration files land first, on purpose.

## Decision

JavaScript side:

- **pnpm only.** npm and yarn are never used; the root `package.json`
  carries a `preinstall` guard that refuses other package managers.
- **Flatt Takumi Guard is the first layer.** All npm traffic goes
  through the Flatt registry proxy (`registry=https://npm.flatt.tech/`
  in `.npmrc`), which screens published packages for known malicious
  releases.
- **Three-day quarantine.** `minimumReleaseAge: 4320` (three days,
  in minutes) in `pnpm-workspace.yaml`: no package version can be
  installed until it is three days old. The registry screens at
  publication and blocks some malicious releases within minutes;
  the quarantine is the second layer, for the misses, and by 72
  hours compromised-release removals are essentially complete.
  (Not seven days: a longer cooldown mainly delays security fixes.)
- **A security patch younger than three days** bypasses the
  quarantine only through an explicit exclusion, documented in the
  change that needs it, naming the package, the version, and the
  advisory it fixes. Silent bypasses do not exist.
- **Exact pinned versions** (`save-exact`) and a **committed
  `pnpm-lock.yaml`**, installed frozen in CI. Dependency install
  scripts are blocked unless a package is explicitly allowlisted in
  `pnpm-workspace.yaml` with a justification.

Haskell side:

- Dependencies are pinned by the committed **cabal freeze file**
  (`cabal.project.freeze`) and the **`index-state`** recorded in
  `cabal.project`. A dependency change updates both, in the open,
  in the same commit.

Automation:

- **GitHub Actions are pinned to full commit SHAs**, never to tags
  or branches, in every workflow file. A SHA update is a reviewed
  change like any other dependency update.

## Consequences

- Installing a brand-new package version is deliberately impossible
  for three days; work plans around the quarantine instead of
  around its absence.
- The standard is checkable in review: registry, quarantine,
  exactness, lockfile, freeze file, and Action SHAs are all visible
  in the diff.
- When the first JavaScript dependency arrives (Blockly), it lands
  inside an already-enforced standard; there is no migration and
  no window in which Stroke's JS surface was unmanaged.
