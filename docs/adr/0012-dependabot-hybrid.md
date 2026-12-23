# ADR 0012: Dependency automation is a hybrid - Dependabot for Actions and JS, cabal-audit for Haskell

Status: accepted, 2026-12-24.

## Context

Stroke has two dependency surfaces (ADR 0008), and they are not
equally visible to automation:

- **GitHub Actions and the JavaScript dependencies** live in
  ecosystems GitHub's Dependabot understands natively:
  `github-actions`, and `npm` (which is also Dependabot's route
  for pnpm workspaces and their root lockfile).
- **The Haskell dependencies** live in cabal, which Dependabot
  does not support at all. GitHub's supported-ecosystems list for
  Dependabot has no Haskell/cabal entry, and the dependency graph
  - the data Dependabot alerts are built on - likewise does not
  cover Haskell packages. There is no configuration under which
  Dependabot sees a cabal freeze file.

Meanwhile cabal-audit (ADR 0010) is the slowest job in CI even
with its binary cache and its dependency-change gate, which
raised the obvious question: can it be retired in favour of
Dependabot? For the Haskell surface the answer is no - retiring
it would not move the advisory check to a cheaper tool, it would
delete the check. The Haskell Security Response Team's advisory
database is the only source, and cabal-audit is the tool that
reads it.

## Decision

Dependency automation is split by surface:

- **Dependabot owns version updates for GitHub Actions and the
  JavaScript dependencies**, configured in
  `.github/dependabot.yml`: weekly schedule, minor and patch
  updates grouped into one PR per ecosystem, majors ungrouped
  for individual review. For Actions, Dependabot updates a
  full-SHA pin to the new release's commit SHA, so ADR 0008's
  pinning discipline is preserved, not bypassed.
- **cabal-audit stays**, for Haskell advisories only, kept cheap
  by the binary cache and the dependency-change gate recorded in
  ADR 0010. Nothing else about ADR 0010 changes.
- **The three-day quarantine binds Dependabot too.** Each entry
  in `dependabot.yml` carries an explicit
  `cooldown: default-days: 3`, mirroring `minimumReleaseAge:
  4320` in `pnpm-workspace.yaml` (ADR 0008). Dependabot's own
  default cooldown is also three days today; the value is written
  out anyway, because a rule that matters is stated, not
  inherited silently. (Cooldown delays version updates only;
  security updates are never held back by it.)
- **ADR 0008 is not relaxed for automated PRs.** A Dependabot PR
  is an ordinary PR: it merges only with CI green, and on the JS
  side the frozen-lockfile install still runs through the Flatt
  registry and pnpm's supply-chain policy. Automation proposes;
  the existing gates dispose.
- **Dependabot alerts and security updates are repository
  settings, not configuration in this repo's files.** The
  maintainer enables them (Settings → Code security) for the
  Actions and npm surfaces; this ADR records that they belong on.
  They cannot cover Haskell - see above - which is precisely the
  gap cabal-audit fills.

## Consequences

- The recurring cost of cabal-audit is bounded to the PRs that
  touch the Haskell dependency surface, and its build is cached;
  the surfaces that update often (Actions, JS) move to grouped
  weekly PRs instead of manual pin maintenance.
- Haskell dependency *updates* remain manual, as before: a freeze
  change is a deliberate commit (ADR 0008), and cabal-audit is
  what checks the result against published advisories.
- If GitHub ever adds a Haskell ecosystem to Dependabot or the
  dependency graph, this split should be revisited; until then,
  any proposal to "just use Dependabot" is a proposal to run the
  Haskell surface with no advisory coverage at all.
