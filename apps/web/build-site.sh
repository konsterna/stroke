#!/bin/sh
# Assemble the static Stroke site into apps/web/out/ (ADR 0005:
# the whole product is a static directory; any static host can
# serve it). The pieces, each copied from its one source:
#
#   site/index.html, site/style.css, site/glue.js
#       The page, its layout, and the Blockly glue (ADR 0004),
#       hand-written in this repository.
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

OUT=out
rm -rf "$OUT"
mkdir -p "$OUT/blockly/msg"
cp site/index.html site/style.css site/glue.js "$OUT/"
cp "$JSEXE_DIR/all.js" "$OUT/all.js"
cp "$BLOCKLY_DIR/blockly_compressed.js" "$OUT/blockly/"
cp "$BLOCKLY_DIR/msg/en.js" "$OUT/blockly/msg/en.js"
cp -R "$BLOCKLY_DIR/media" "$OUT/blockly/media"

echo "build-site: assembled $OUT/ ($(du -sh "$OUT" | cut -f1))"
