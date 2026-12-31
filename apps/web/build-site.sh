#!/bin/sh
# Assemble the static Stroke site into apps/web/out/ (ADR 0005:
# the whole product is a static directory; any static host can
# serve it). The pieces, each copied from its one source:
#
#   site/index.html, site/style.css, site/logo.svg
#       The page, the overrides for Blockly's own DOM, and the
#       logo (ADR 0016): the toolbar's ring and the favicon.
#   build-info.js
#       The build stamp (ADR 0016): the version from the VERSION
#       file at the repository root and the short hash of the
#       git checkout this build runs in (dev outside one),
#       generated below; the shell reads it for the toolbar.
#   shell.css
#       Stroke's own layout, generated from the Clay stylesheet
#       in style/ (ADR 0014) by the stroke-css generator below;
#       a build artefact, never edited by hand and never
#       committed. index.html loads it before style.css.
#   glue.js, blocks/
#       The Blockly glue, compiled by tsc from site/glue.ts and
#       the block-definition modules under site/blocks/
#       (ADR 0011); the emitted files are build artefacts and are
#       never edited by hand.
#   all.js
#       The compiled Haskell shell: the stroke-web executable built
#       by GHC's JavaScript backend (ADR 0002), located in cabal's
#       build tree. Its sibling files in the .jsexe directory are
#       not needed at runtime; all.js is self-contained.
#   blockly/
#       Blockly's own distribution files, copied out of the pnpm
#       install (ADR 0008): the compressed core, the English
#       messages, and the media folder the core references.
#
# Building the Haskell executable needs the Emscripten environment
# and the cross compiler (docs/toolchain.md); this script sources
# the environment itself when emsdk is in its usual place, and
# expects to be run from anywhere.
set -eu

cd "$(dirname "$0")"
SITE_DIR=$(pwd)

if [ -f "$HOME/.emsdk/emsdk_env.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.emsdk/emsdk_env.sh" >/dev/null 2>&1
fi

cabal build exe:stroke-web

JSEXE_DIR=$(find dist-newstyle -type d -name 'stroke-web.jsexe' | head -n 1)
if [ -z "$JSEXE_DIR" ]; then
  echo "build-site: could not find stroke-web.jsexe under dist-newstyle" >&2
  exit 1
fi

BLOCKLY_DIR="node_modules/blockly"
if [ ! -f "$BLOCKLY_DIR/blockly_compressed.js" ]; then
  echo "build-site: Blockly is not installed; run pnpm install first" >&2
  exit 1
fi

# Compile the glue from its TypeScript source (ADR 0011). The
# site tsconfig emits into .build/, a scratch directory; only the
# emitted files are copied into the site below.
pnpm exec tsc -p site/tsconfig.json

OUT=out
rm -rf "$OUT"
mkdir -p "$OUT/blockly/msg" "$OUT/blocks" "$OUT/tags"
cp site/index.html site/style.css site/logo.svg "$OUT/"

# The build stamp (ADR 0016). The VERSION file at the repository
# root is the version's one source; the hash is the checkout's
# HEAD, so a deployed page names the exact build it serves (the
# deploy workflow runs this script in a checkout). Outside a
# checkout the hash is dev: the stamp never invents a commit.
VERSION_VALUE=$(tr -d '[:space:]' < ../../VERSION)
BUILD_HASH=$(git -C ../.. rev-parse --short HEAD 2>/dev/null || true)
if [ -z "$BUILD_HASH" ]; then
  BUILD_HASH=dev
fi
printf 'window.strokeBuildInfo = {version: "%s", hash: "%s"};\n' \
  "$VERSION_VALUE" "$BUILD_HASH" > "$OUT/build-info.js"

# Render the Clay stylesheet (ADR 0014). The generator is a
# native executable named by the root project, not this one:
# this project is the JavaScript cross build and cannot run its
# own tools. The root project is entered by directory because
# cabal resolves a project file's package paths from the
# working directory, not from the project file's home.
(cd ../.. && cabal run -v0 exe:stroke-css -- "$SITE_DIR/$OUT/shell.css")
cp .build/glue.js "$OUT/glue.js"
cp .build/labels.js "$OUT/labels.js"
cp .build/tags.js "$OUT/tags.js"
cp .build/tags/*.js "$OUT/tags/"
cp .build/blocks/*.js "$OUT/blocks/"
cp "$JSEXE_DIR/all.js" "$OUT/all.js"
cp "$BLOCKLY_DIR/blockly_compressed.js" "$OUT/blockly/"
cp "$BLOCKLY_DIR/msg/en.js" "$OUT/blockly/msg/en.js"
cp -R "$BLOCKLY_DIR/media" "$OUT/blockly/media"

echo "build-site: assembled $OUT/ ($(du -sh "$OUT" | cut -f1))"
