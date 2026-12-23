# ADR 0010: Static analysis is GHC first, then HLint and cabal-audit

Status: accepted, 2026-12-23.

## Context

Haskell's compiler already does much of what other ecosystems buy
separate static-analysis tooling for: the type checker, exhaustive
pattern matching enforced as errors, and a codebase rule against
partial functions together catch whole classes of defects before
any test runs. The question for Stroke is not "which analyser
replaces the compiler" but "what is left over that the compiler
cannot see". Two things are left over:

- **Idiom and anti-patterns.** Code can type-check and still be
  written against the grain of the language - and Stroke's code is
  teaching material (the mission's second surface), so idiom is a
  correctness property here, not a taste preference.
- **Dependency advisories.** Whether a pinned dependency version
  is the subject of a published security advisory is a fact about
  the outside world. No type system sees it; ADR 0008's pins make
  the dependency set exact, but exactness is not the same as
  safety.

CodeQL does not support Haskell, so the usual default is not even
available. That settles nothing by itself - the decision below is
made on coverage, not on availability.

## Decision

Static analysis for Stroke is three layers, in this order:

1. **GHC is the primary static analyser.** `-Wall -Werror` on
   every component (already in force via the `warnings` stanza in
   `stroke-core.cabal`), exhaustive matching as a build error, no
   partial functions, expected failures as `Either` values. This
   layer is not optional and never gets weaker.
2. **HLint** runs in CI over `src/` and `test/`. It covers the
   idiom layer: redundant or non-idiomatic constructions the
   compiler accepts. A hint is fixed in the code; a hint that is
   wrong for a specific site is suppressed only at that site, with
   a written reason next to the suppression - never globally.
   HLint itself is installed in the workflow as the official
   release binary at an exact pinned version, verified by a
   pinned sha256 checksum before it runs, under the same pinning
   discipline as any other dependency (ADR 0008). It is not
   installed via the `haskell-actions/hlint-setup` action: that
   action's newest release still targets the deprecated Node 20
   runtime (see "Action runtimes" below).
3. **cabal-audit** runs in CI against the Haskell Security
   Response Team's advisory database
   (`haskell/security-advisories`), checking the project's exact
   dependency set - the set ADR 0008 pins - for known
   vulnerabilities. The tool is MangoIV's `cabal-audit`, built
   from an exact pinned commit of its repository. (The Hackage
   package that shares the name is a different, unmaintained tool
   and is never used.) A clean audit is part of "CI is green".

Not adopted:

- **CodeQL.** It has no Haskell support. It is also not adopted
  for the minimal plain-JavaScript glue (ADR 0004): the glue is a
  few hundred lines at most, generated-output scanning is noise,
  and the Haskell side is where this codebase's logic lives.
  Revisit only if the glue grows into real application code.
- **Stan.** A capable Haskell analyser, but its findings overlap
  HLint's for this codebase's size, and its maintenance cadence
  is slower. Two idiom checkers would mostly duplicate each
  other; one, run always, beats two run occasionally.

## CI caching

CI caches dependency artefacts, never project artefacts, and
every cache key names everything the cached content is a function
of:

- **cabal job:** the cabal store (prebuilt dependencies) is keyed
  by OS, GHC version, cabal version, and a hash of the resolved
  build plan (`dist-newstyle/cache/plan.json`, produced by a
  configure + dry-run step before the restore). A prefix
  `restore-keys` fallback restores the nearest older store when
  the plan changed; cabal then rebuilds only what the new plan
  needs. Dependencies are installed and the cache is saved only
  on a non-exact hit, and the save is placed *before* the project
  build and test steps: the dependencies are complete at that
  point, so a run whose tests fail still leaves a warm cache.
- **cabal-audit job:** building the tool from its pinned commit
  is the expensive part, so both the installed binary and the
  cabal store it was built with are cached, keyed by the pinned
  cabal-audit commit, the index-state, and the GHC/cabal
  versions. The binary is installed under the workspace
  (`.ci-tools/bin`) because `$RUNNER_TEMP` does not survive a run
  and cannot be cached. On an exact binary hit the clone, build,
  and install steps are skipped entirely; the audit itself always
  runs. Saves again happen before the audit step.
- **HLint job:** no cache. Its setup is a single
  checksum-verified binary download; there is nothing worth
  restoring.

## Action runtimes

An Action pin freezes more than the action's code: it also
freezes the Node.js runtime the action targets, and GitHub
force-migrates deprecated runtimes. A pin update therefore
reviews the target runtime as well as the version. Current state,
checked 2026-12-23: `actions/checkout` is pinned on the v5 line
(Node 24 native); `haskell-actions/setup`'s existing pin is
already a Node 24 release (v2.13.1); `haskell-actions/hlint-setup`
has no Node 24 release (newest, v2.4.9, is still Node 20), which
is why HLint is installed as a checksum-verified binary instead
of through that action.

## Gating the cabal-audit job on dependency changes

Building cabal-audit from source is the slowest setup in CI
(`cabal install` of its dependency tree), and the audit's result
is a function of the project's dependency surface alone. The
job therefore opens with a gate step: a `git diff` between the
pull request's base SHA (or, on a push, the event's before-SHA)
and HEAD, over exactly that surface - `cabal.project`,
`cabal.project.freeze`, every `*.cabal` file, and
`apps/web/cabal.project*`. If the diff is empty, every later
step in the job is skipped; the audit has nothing new to find.
The gate is conservative by construction: an unavailable base
(a push whose before-SHA is missing or the zero SHA), a failed
diff, or any other doubt leaves the gate open and the audit
runs. It uses no third-party action - git and the event payload
only - and the job's checkout takes full history
(`fetch-depth: 0`) so the base is present to diff against. The
cabal build-and-test job is **not** gated: it always runs, and
its speed comes from the store cache above.

## Report-only findings, filed as issues (amendment, 2026-12-24)

The audit's first live finding forced a change to how findings
are handled. HSEC-2023-0007 (`Numeric.readFloat`: memory
exhaustion with a large exponent) applies to `base` itself -
every version since 3.0.3.1, with **no fixed version available**
- and Stroke never calls `readFloat` (numbers arrive as JSON and
are converted from `Scientific` to `Rational` exactly). There
was nothing to fix and nothing to upgrade, yet
`--fail-on-warning` made the job permanently red. A permanently
red job trains everyone to ignore red, which is worse than no
signal: the next advisory, possibly a fixable one in a real
dependency, would land in the same ignored job.

So the cabal-audit job is **report-only**: it runs without
`--fail-on-warning`, prints its findings to the log, and always
stays green. Visibility moves to a surface that is built for
tracking: after the human-readable run, the job runs
cabal-audit again with `--json` and files **one GitHub issue
per advisory ID** (label `security-advisory`, created by the
job if missing; the job's token is granted `issues: write`,
scoped to this job only). The issue body names the advisory,
its URL, whether a fix version exists, and the affected
package(s) in the current plan with their versions where the
report recorded them.

Deduplication is by exact advisory ID in the issue title,
searched across open *and* closed issues. If an issue already
exists, nothing is filed and nothing is reopened: a closed
issue is the record of a decision - fixed, accepted risk, or
not applicable, with the rationale in its comments - and the
finding is not raised again even while it still applies. A
*new* advisory still surfaces immediately, as a new issue, on
the first gated run whose dependency surface it belongs to.
The filing step itself is fail-soft: its own errors are logged
and swallowed, so a filing failure can never turn the job red
either.

This amendment supersedes two statements above, for
cabal-audit findings only: decision item 3's "a clean audit is
part of CI is green" and the Consequences bullet that an
advisory hit fails CI. HLint is unchanged: a new hint still
fails its job, because a hint always has a fix or a site-local
suppression available - the asymmetry is the point.

## Delivery note

The two new CI jobs live in `.github/workflows/ci.yml`, and
workflow files are special: the Muse GitHub App has no Workflows
permission, so changes to that file cannot be pushed through the
App at all. Workflow changes reach GitHub through the maintainer's
own `gh` flow, exactly as the initial `ci.yml` did. A commit that
touches `ci.yml` is therefore not "on GitHub" until that step has
happened, and reports must say so.

## Consequences

- CI has three jobs: the existing cabal build-and-test job, the
  HLint job, and the cabal-audit job. All Actions in them remain
  pinned to full commit SHAs (ADR 0008); cabal-audit is set up
  with the same already-pinned GHC/cabal setup action and an
  exact commit pin, and HLint with an exact version pin plus a
  sha256 checksum, not new tag-based actions.
- Building cabal-audit from its pinned commit makes its CI job
  slower than a binary download would on a cold cache. That is
  accepted: the pin is the point, the cache (above) means the
  build is paid once per pin/toolchain combination, and the job
  is small next to the main build.
- An advisory hit or a new HLint hint fails CI like a failing
  test: it is fixed, or suppressed at one site with a written
  reason, in the open.
