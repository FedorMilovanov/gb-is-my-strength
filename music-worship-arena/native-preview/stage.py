"""Stage both CANTUS articles into a disposable checkout of exact current MAIN.

Never run against the production checkout or another agent's workspace.
No production route registry, shared Reader runtime, or deployment is changed.
"""
from pathlib import Path
import argparse
import json
import shutil
import subprocess
from stage_music import LEGACY_REFERENCE, stage_music

P = Path(__file__).resolve().parent
ARENA = P.parent
REPO = ARENA.parent
MAIN_SHA = "e86fac109c7d6888d60c0e4c47925e387daf42ca"
CANTUS_SOURCE_SHA = "1a59a8c7b52c97062da8120e8ed788970cefd038"
ROUTE = "/music-native-preview/iustin/"
ROUTE_SOURCE = "src/pages/music-native-preview/iustin/index.astro"
VENI = "/music-native-preview/veni-emmanuel/"
VENI_SOURCE = "src/pages/music-native-preview/veni-emmanuel/index.astro"
VENI_PROFILE = Path("data/route-profiles/music-native-preview-veni-emmanuel.json")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--disposable-checkout", required=True, type=Path)
args = parser.parse_args()
target = args.disposable_checkout.resolve()


def git(root, *cmd):
    return subprocess.check_output(["git", *cmd], cwd=root, text=True).strip()


if target == REPO or not (target / ".git").exists():
    raise SystemExit("A separate disposable Git checkout is required")
if git(target, "rev-parse", "HEAD") != MAIN_SHA:
    raise SystemExit("MAIN SHA mismatch; update the proof deliberately before running on a new base")
if git(target, "status", "--porcelain"):
    raise SystemExit("Target checkout must be clean")
source_check = subprocess.run(
    ["git", "diff", "--quiet", CANTUS_SOURCE_SHA, "HEAD", "--", "music-worship-arena/music", "music-worship-arena/index.html", LEGACY_REFERENCE],
    cwd=REPO,
)
if source_check.returncode == 1:
    raise SystemExit("CANTUS source tree differs from the pinned CANTUS source")
if source_check.returncode != 0:
    raise SystemExit("Could not verify the pinned CANTUS source tree")

route_source = REPO / "src/pages/music-native-preview/iustin"
component_source = REPO / "src/components/music-native-preview/IustinArticleBody.astro"
manifest_source = REPO / "migration/page-ownership.json"
profile_rel = Path("data/route-profiles/music-native-preview-iustin.json")
series_rel = Path("src/components/music-native-preview/series/musicSeriesConfig.ts")
if not (REPO / profile_rel).is_file() or not (REPO / series_rel).is_file():
    raise SystemExit("Native route profile or series config missing")
route = target / "src/pages/music-native-preview/iustin"
static = target / "public/music-worship-arena/music"
body_file = target / "src/components/music-native-preview/IustinArticleBody.astro"
config = target / "astro.music-preview.config.mjs"
manifest_target = target / "migration/page-ownership.json"
if (target / VENI_SOURCE).parent.exists() or (target / VENI_PROFILE).exists() or route.exists() or static.exists() or config.exists() or body_file.parent.exists():
    raise SystemExit("Preview paths already exist")
if not route_source.is_dir() or not (route_source / "index.astro").is_file():
    raise SystemExit("Canonical native Astro route source is missing")
if not component_source.is_file():
    raise SystemExit("Canonical native article body component is missing")
if not manifest_source.is_file() or not manifest_target.parent.is_dir():
    raise SystemExit("Page ownership manifest is missing from branch or disposable checkout")
ownership = json.loads(manifest_source.read_text(encoding="utf-8"))
meta = ownership.get("routes", {}).get(ROUTE, {})
if meta.get("owner") != "astro-noindex" or meta.get("status") != "build-only" or meta.get("source") != ROUTE_SOURCE:
    raise SystemExit("Native preview route must be registered as astro-noindex/build-only")

veni_meta = ownership["routes"].get(VENI, {})
veni_profile = json.loads((REPO / VENI_PROFILE).read_text(encoding="utf-8"))
if (veni_meta.get("owner") != "astro-noindex" or veni_meta.get("status") != "build-only"
        or veni_meta.get("source") != VENI_SOURCE or veni_profile.get("route") != VENI
        or veni_profile.get("currentStatus") != "build-only" or veni_profile.get("source") != VENI_SOURCE
        or veni_profile.get("publicationContract", {}).get("participatesIn") != []):
    raise SystemExit("Veni Emmanuel must be an isolated build-only article")

for name in ["css", "js", "data", "fonts", "icons"]:
    if not (target / name).is_dir():
        raise SystemExit("Checkout missing " + name)
for name in ["reader-preferences-head.js", "reader-preferences.js"]:
    if not (target / "js" / name).is_file():
        raise SystemExit("Checkout missing canonical preference owner: " + name)
if not (target / "node_modules/astro/bin/astro.mjs").is_file():
    raise SystemExit("Install exact package-lock dependencies first")

editorial_contract = P / "iustin-editorial-contract.json"
counts = stage_music(ARENA / "music", static, body_file, component_source, REPO / LEGACY_REFERENCE, editorial_contract)
shutil.copytree(route_source, route)
shutil.copytree((REPO / VENI_SOURCE).parent, (target / VENI_SOURCE).parent)
for component in ("MusicArticle.astro", "VeniArticleBody.astro"):
    shutil.copy2(component_source.parent / component, body_file.parent / component)
shutil.copy2(REPO / VENI_PROFILE, target / VENI_PROFILE)
# The disposable MAIN checkout receives only the two staged native routes. The
# four design-source registrations belong to the full Arena, not this checkout.
target_ownership = json.loads(manifest_target.read_text(encoding="utf-8"))
if ROUTE in target_ownership["routes"] or VENI in target_ownership["routes"]:
    raise SystemExit("Preview route already registered in disposable MAIN")
target_ownership["routes"][ROUTE] = meta
target_ownership["routes"][VENI] = veni_meta
manifest_target.write_text(json.dumps(target_ownership, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
shutil.copy2(REPO / profile_rel, target / profile_rel)
(target / series_rel).parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(REPO / series_rel, target / series_rel)
for name in ["css", "js", "data", "fonts", "icons"]:
    shutil.copytree(target / name, target / "public" / name, dirs_exist_ok=True)
for name in ["favicon.ico", "favicon-48.png", "favicon-120.png", "apple-touch-icon.png", "manifest.json"]:
    f = target / name
    if f.exists():
        shutil.copy2(f, target / "public" / name)
shutil.copy2(P / "astro.music-preview.config.mjs", config)

print(json.dumps({
    "main": MAIN_SHA,
    "cantusSource": CANTUS_SOURCE_SHA,
    "arena": git(REPO, "rev-parse", "HEAD"),
    "route": str(route),
    "secondArticle": VENI,
    "routeOwnership": {"owner": meta["owner"], "status": meta["status"]},
    "rewrittenLinks": counts,
    "canonicalThemeOwner": True,
    "sourceMirroredWithoutThemeRewrite": True,
    "legacyReaderRuntimeExcluded": True,
    "editorialContract": json.loads(editorial_contract.read_text(encoding="utf-8")),
}, ensure_ascii=False))
