# ADR 0005: Fully static web; sharing by user-exported files only

Status: accepted, 2026-12-23.

## Context

Stroke is for ages 8-16. Accounts, uploads, and a public sharing
gallery would create child-safety, moderation, and privacy
obligations that are not the product. They are also unnecessary:
the compiled Haskell application is static files by nature, and a
project is a single canonical JSON document (SPEC).

## Decision

- Stroke is a **fully static web site. There is no backend**: no
  server code, no database, no accounts, no analytics endpoints of
  our own. Everything runs client-side.
- Projects live in browser storage and in **project files** that
  the user exports and imports.
- **Sharing stance, stated plainly to users: if you want to share
  a project, export its file and share it yourself.** The platform
  provides no sharing infrastructure - no gallery, no links, no
  cloud copies - and will not grow any. This is a product position,
  not a missing feature.
- Deployment follows the static pattern: CI builds the static
  bundle and publishes it to static hosting (Cloudflare Pages, as
  with the maintainer's other static projects).

## Consequences

- Nothing about a learner's work leaves their machine unless they
  export and send the file themselves. There is nothing to breach,
  moderate, or shut down.
- Collaboration, remixing culture, and teacher dashboards are out
  of scope by decision; a file passed hand to hand covers the
  classroom cases Stroke targets.
- Browser storage is per-origin: the site's final address matters,
  and the README's caution about keeping exported copies applies
  until 1.0.
