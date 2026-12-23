# ADR 0003: Miso as the front-end framework

Status: accepted, 2026-12-23.

## Context

The Haskell front end needs a framework for building an interactive
single-page application in the browser. Stroke teaches one
architecture above all others:

```haskell
init   :: Model
update :: Event -> Model -> Model
view   :: Model -> Picture
```

Miso is a production-ready Haskell front-end framework built on
exactly this Model-View-Update shape (Elm-style): a virtual DOM,
SVG and Canvas support, and heavy use of GHC's JavaScript FFI with
minimal dependencies. It compiles to both JavaScript and
WebAssembly through GHC, which keeps the deferred WebAssembly
switch of ADR 0002 open from a single codebase.

## Decision

Use **Miso** for the front end (the imperative shell around the
pure `stroke-core`). The application is an instance of its own
curriculum: the architecture learners are taught in stage 4 of the
curriculum is the architecture the tool itself is built with, and
that fact is part of the teaching material at the Haskell-text
stage.

## Consequences

- One framework, one language, both current (JavaScript) and
  deferred (WebAssembly) targets.
- The shell stays thin by construction: Model, Event, update, and
  view are the framework's own vocabulary, so domain logic has no
  excuse to leak into components.
- Framework risk is accepted knowingly: Miso is a smaller community
  than the JavaScript frameworks. The pure core does not depend on
  Miso, so replacing the shell would not touch the language.
