#!/usr/bin/env bash
# A03 handoff helper for #2448's owner — applies the verified bounded corridor-geometry gate.
# It refuses to touch any file that is not the exact base version recorded by A03.
set -euo pipefail

ROOT="${1:-.}"
TARGET="$ROOT/scripts/lib/atlas-effective-route.js"
PATCHED="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/atlas-effective-route.patched.js"
BASE_BLOB=e33915e55dc1a2c131420ac2802bfa87d60e0741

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
echo "applied A03 corridor-geometry gate to $TARGET"
echo "now run: node scripts/atlas-data-check.js && node scripts/atlas-build-sheet.js"
echo "and the exporter for ishod with valid + negative authority fixtures"
