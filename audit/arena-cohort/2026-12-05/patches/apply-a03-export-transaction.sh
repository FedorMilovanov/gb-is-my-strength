#!/usr/bin/env bash
# A03 handoff helper for #2448's owner — transactional promotion of the three export artifacts.
# It refuses to touch any file that is not the exact base version recorded by A03.
set -euo pipefail

ROOT="${1:-.}"
TARGET="$ROOT/scripts/atlas-export-sheet.js"
PATCHED="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/atlas-export-sheet.patched.js"
BASE_BLOB=fa66af6192524fb537662388916c20cce4ea25ac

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
echo "applied A03 transactional export promotion to $TARGET"
echo "requires the corridor-geometry gate patch as well (patches/apply-a03-corridor-gate.sh)"
echo "then run the exporter with valid and negative authority fixtures and inject raster failures"
