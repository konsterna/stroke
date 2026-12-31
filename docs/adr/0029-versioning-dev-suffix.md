# ADR 0029: Versions carry a -dev suffix during development

Status: accepted, 2026-12-31. Issue #82.

## Context

Until now the `VERSION` file named the last released version for the whole of the next version's development, and the release bump landed in a single pull request at the very end. The build stamp reads the `VERSION` file (ADR 0016), so every in-development build - the deployed site between releases, local builds, screenshots - stamped itself as the release it was not. A reader meeting a bug had no way to tell a settled build from a work-in-progress one by its stamp.

## Decision

- **Development opens with the bump.** At the start of a version's development, `VERSION` becomes that version with a development suffix: developing 0.7.0 carries `0.7.0-dev`. The opening bump is its own small pull request, like the release bumps before it.
- **Settling drops the suffix.** When the version is finalised, at release time, `VERSION` becomes `0.7.0` in its own pull request, and the release is cut from that state as before. Release tags stay `v<version>` on the settled version, unchanged.
- **The stamp follows the file.** Nothing in the stamp's machinery changes: a build stamped with the suffix is a work in progress, and a build stamped without it is a settled version. That is the whole of the reader-facing meaning of the suffix.

## Consequences

- The first pull request of 0.7.0 is this ADR and the opening bump to `0.7.0-dev`, so the rhythm starts with the version it describes.
- A release now takes two version pull requests across its life instead of one - the opening bump and the finalising one. Each is a one-line change; the cost is deliberate, and it buys a stamp that never lies about whether a build is settled.
