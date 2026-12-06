#!/usr/bin/env bash
# A03 handoff helper for #2448's owner — adds the published-geometry visibility witness.
# Applies ON TOP of the A03 transactional export patch: it refuses to touch any file that
# is not the exact transaction-patched version recorded by A03.
set -euo pipefail

ROOT="${1:-.}"
TARGET="$ROOT/scripts/atlas-export-sheet.js"
PATCHED="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/atlas-export-visibility.patched.js"
BASE_BLOB=02d507b6219313ada4ab50f14a8dc6f2769d38f2

[ -f "$TARGET" ] || { echo "missing $TARGET" >&2; exit 1; }
[ -f "$PATCHED" ] || { echo "missing $PATCHED" >&2; exit 1; }

actual=$(git -C "$ROOT" hash-object "$TARGET")
if [ "$actual" != "$BASE_BLOB" ]; then
  echo "refusing: $TARGET is not the A03 transaction-patched version" >&2
  echo "  expected $BASE_BLOB" >&2
  echo "  actual   $actual" >&2
  echo "  apply patches/apply-a03-export-transaction.sh first" >&2
  exit 1
fi

node --check "$PATCHED"
cp "$PATCHED" "$TARGET"
node --check "$TARGET"
echo "applied A03 published-geometry visibility witness to $TARGET"
echo "now run: node scripts/atlas-export-sheet.js ishod  (valid authority must pass, hidden geometry must fail)"
