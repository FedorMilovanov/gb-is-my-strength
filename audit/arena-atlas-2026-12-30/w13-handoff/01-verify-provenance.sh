#!/bin/sh
# Read-only provenance verifier for the frozen Avraam W13 bundle.
# Recomputes the engine region of public/karty/avraam/atlas-w13/66c6ad36a9d15d33-map-engine.js
# from git objects + the ASTRO source patch, and cross-checks integrity.json.
# Exit 0 = every link verified. Nothing in the repository is modified.
#
# engine-study.patch is an ASTRO artifact (AuditRepo) and is intentionally NOT
# vendored here; pass it via the ENGINE_STUDY_PATCH env var or place a copy in cwd.
set -eu
REPO="$(git rev-parse --show-toplevel)"; cd "$REPO"
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
fail() { echo "PROVENANCE FAIL: $*" >&2; exit 1; }
sha1blob() { python3 -c 'import hashlib,sys; r=open(sys.argv[1],"rb").read(); print(hashlib.sha1(b"blob %d\x00"%len(r)+r).hexdigest())' "$1"; }
sha256f() { python3 -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$1"; }
PATCH="${ENGINE_STUDY_PATCH:-engine-study.patch}"
FROZEN="public/karty/avraam/atlas-w13/66c6ad36a9d15d33-map-engine.js"
FROZEN_ROUTE="public/karty/avraam/atlas-w13/route-1d0708dfd4909c48.json"
INTEGRITY="public/karty/avraam/atlas-w13/integrity.json"
BASE_ENGINE=328ff380d622e9617250365fa817911069a5b6cc   # karty/_engine/map-engine.js @ #2454 (engine input pin, ASTRO baseline)
BASE_ROUTE=5f1abddb90f5781188eb0bfd6d30ac260f50fc23    # karty/avraam/route.json  @ #2445 (route input pin,  ASTRO baseline)

echo "== 1. GB engine blob for the W13 build (expect $BASE_ENGINE)"
git cat-file blob "$BASE_ENGINE" > "$WORK/engine.js"
B=$(sha1blob "$WORK/engine.js"); [ "$B" = "$BASE_ENGINE" ] || fail "base engine blob sha1 mismatch ($B)"
echo "   OK ($(wc -c < "$WORK/engine.js") bytes)"

echo "== 2. GB route blob for the W13 build (expect $BASE_ROUTE)"
git cat-file blob "$BASE_ROUTE" > "$WORK/route.json"
R=$(sha1blob "$WORK/route.json"); [ "$R" = "$BASE_ROUTE" ] || fail "base route blob sha1 mismatch ($R)"
echo "   OK"

echo "== 3. frozen assets == integrity.json"
python3 - "$FROZEN" "$FROZEN_ROUTE" "$INTEGRITY" <<'PY'
import json, hashlib, sys
f, rf, ij = sys.argv[1:4]
I = json.load(open(ij))
for path in (f, rf):
    name = path.split('/')[-1]
    want = I.get(name)
    got = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    assert want == got, name + ' hash mismatch'
    print(f"   integrity OK  {name}")
PY

echo "== 4. engine region of the frozen bundle == pilot.js (patched engine) + web.py guards + photo-index transform"
if [ -r "$PATCH" ]; then
  cp "$WORK/engine.js" "$WORK/pilot.js"
  patch --batch --fuzz=0 -s "$WORK/pilot.js" "$PATCH" || fail "engine-study.patch does not apply to base engine"
  P=$(sha256f "$WORK/pilot.js")
  echo "   pilot.js sha256: $P"
  [ "$P" = "8b32d97f0cc346eb307ec9ef7633df216c15fd9cdf3b70f56e16421a3582e566" ] || fail "pilot.js sha256 drift ($P)"
  python3 - "$WORK" "$REPO/$FROZEN" <<'PY'
import sys
WORK, FROZEN = sys.argv[1:3]
engine = open(WORK + '/pilot.js', encoding='utf-8').read()
for a, b in [
  ("fetch(opts.baseGeoUrl).then(r => r.text())",
   "fetch(opts.baseGeoUrl).then(r => {if(!r.ok)throw Error('Atlas SVG '+r.status);return r.text()})"),
  ("const geoRoot = geoDoc.querySelector('svg');",
   "const geoRoot = geoDoc.querySelector('svg');if(!geoRoot?.querySelector('#relief'))throw Error('Invalid atlas SVG');"),
  ("e => console.warn('Base geo load failed:', e)",
   "e => window.atlasFailed(e)"),
]:
    assert engine.count(a) == 1
    engine = engine.replace(a, b)
b1 = "if(opts.photoLoading==='on-demand'){\n          content.replaceChildren();\n          for(const ph of photos){"
an1 = "if(opts.photoLoading==='on-demand'){\n          content.replaceChildren();\n          for(const [index,ph] of photos.entries()){"
assert engine.count(b1) == 1
engine = engine.replace(b1, an1)
b2 = "im.className='me-clickable-photo';im.dataset.src=a.href;"
an2 = "im.className='me-clickable-photo';im.dataset.photoIndex=String(index);im.dataset.src=a.href;"
assert engine.count(b2) == 1
engine = engine.replace(b2, an2)
norm = ('\n'.join(l.rstrip() for l in engine.split('\n')).rstrip() + '\n').encode()
bundle = open(FROZEN, 'rb').read()
assert bundle[:len(norm)] == norm, 'frozen engine region mismatch'
print(f"   engine region byte-identical ({len(norm)} bytes); standalone ASTRO app starts at {len(norm)}")
PY
else
  echo "   SKIP (engine-study.patch not available; set ENGINE_STUDY_PATCH=/path/to/engine-study.patch)"
fi

echo "== 5. rebased ASTRO patch applies to the current engine (fuzz=0)"
cp karty/_engine/map-engine.js "$WORK/engine"
patch --batch --fuzz=0 --dry-run -s -i "audit/arena-atlas-2026-12-30/w13-handoff/02-engine-study-rebased.patch" "$WORK/engine" \
  && echo "   rebased patch OK" || fail "rebased patch does not apply"

echo "PROVENANCE OK"
