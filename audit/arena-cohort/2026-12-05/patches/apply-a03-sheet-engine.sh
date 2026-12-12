#!/usr/bin/env bash
# A03 handoff helper for #2448's owner — routes the sheet renderer's stop filter through
# the resolver's single isRenderableStop predicate (no second copy of the rule).
# It refuses to touch any file that is not the exact base version recorded by A03.
set -euo pipefail

ROOT="${1:-.}"
TARGET="$ROOT/scripts/lib/sheet-engine.js"
PATCHED="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/atlas-sheet-engine.patched.js"
BASE_BLOB=f435ce7191f2d1c4c8eb7ad5545b7120be837037

[ -f "$TARGET" ] || { echo "missing $TARGET" >&2; exit 1; }
[ -f "$PATCHED" ] || { echo "missing $PATCHED" >&2; exit 1; }

actual=$(git -C "$ROOT" hash-object "$TARGET")
if [ "$actual" != "$BASE_BLOB" ]; then
  echo "refusing: $TARGET is not the investigated base blob" >&2
  echo "  expected $BASE_BLOB" >&2
  echo "  actual   $actual" >&2
  exit 1
fi

node --check "$PATCHED"
cp "$PATCHED" "$TARGET"
node --check "$TARGET"
echo "applied A03 shared render-stop predicate to $TARGET"
echo "apply apply-a03-corridor-gate.sh first: this file imports isRenderableStop from it"
echo "now run: node scripts/atlas-data-check.js && node scripts/atlas-build-sheet.js"
