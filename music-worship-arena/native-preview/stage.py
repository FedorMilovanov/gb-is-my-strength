"""Stage three CANTUS articles into a disposable checkout of exact current MAIN.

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
MAIN_SHA = "432063d607300a99597cfe74584b48e1426ab8ce"
CANTUS_SOURCE_SHA = "4b80f32da965bc82a3472fb7e115fa9c0b0c9cbc"
ARTICLES = {
    "iustin": "IustinArticleBody.astro",
    "veni-emmanuel": "VeniArticleBody.astro",
    "golos-obshchiny": "CongregationArticleBody.astro",
}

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

components = Path("src/components/music-native-preview")
series_rel = components / "series/musicSeriesConfig.ts"
component_source = REPO / components / ARTICLES["iustin"]
body_file = target / components / ARTICLES["iustin"]
route = target / "src/pages/music-native-preview/iustin"
static = target / "public/music-worship-arena/music"
config = target / "astro.music-preview.config.mjs"
manifest_source = REPO / "migration/page-ownership.json"
manifest_target = target / "migration/page-ownership.json"
if (target / "pagefind.yml").exists() or static.exists() or config.exists() or body_file.parent.exists():
    raise SystemExit("Preview paths already exist")
if not (REPO / series_rel).is_file() or not (REPO / components / "MusicArticle.astro").is_file():
    raise SystemExit("Native reader template or series config missing")
ownership = json.loads(manifest_source.read_text(encoding="utf-8"))
target_ownership = json.loads(manifest_target.read_text(encoding="utf-8"))
entries = {}
# Validate the complete set before creating any files in the disposable checkout.
for slug, component in ARTICLES.items():
    url = f"/music-native-preview/{slug}/"
    source = f"src/pages/music-native-preview/{slug}/index.astro"
    profile_rel = Path(f"data/route-profiles/music-native-preview-{slug}.json")
    if url in target_ownership["routes"] or (target / source).parent.exists() or (target / profile_rel).exists():
        raise SystemExit(f"Preview already present: {slug}")
    if not (REPO / source).is_file() or not (REPO / components / component).is_file():
        raise SystemExit(f"Missing native page or body: {slug}")
    meta = ownership["routes"].get(url, {})
    profile = json.loads((REPO / profile_rel).read_text(encoding="utf-8"))
    if (meta.get("owner") != "astro-noindex" or meta.get("status") != "build-only"
            or meta.get("source") != source or profile.get("route") != url
            or profile.get("currentStatus") != "build-only" or profile.get("source") != source
            or profile.get("publicationContract", {}).get("participatesIn") != []):
        raise SystemExit(f"Unisolated music preview: {slug}")
    entries[url] = (Path(source).parent, profile_rel, component, meta)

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
shutil.copytree(P / "plates", static / "plates")
shutil.copy2(REPO / components / "MusicArticle.astro", target / components / "MusicArticle.astro")
for url, (article_dir, profile_rel, component, meta) in entries.items():
    shutil.copytree(REPO / article_dir, target / article_dir)
    shutil.copy2(REPO / profile_rel, target / profile_rel)
    if component != ARTICLES["iustin"]:  # stage_music validated and copied the pinned draft.
        shutil.copy2(REPO / components / component, target / components / component)
    target_ownership["routes"][url] = meta
manifest_target.write_text(json.dumps(target_ownership, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(target / series_rel).parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(REPO / series_rel, target / series_rel)
covers = series_rel.parent / "covers.json"
shutil.copy2(REPO / covers, target / covers)
for name in ["css", "js", "data", "fonts", "icons"]:
    shutil.copytree(target / name, target / "public" / name, dirs_exist_ok=True)
for name in ["favicon.ico", "favicon-48.png", "favicon-120.png", "apple-touch-icon.png", "manifest.json"]:
    f = target / name
    if f.exists():
        shutil.copy2(f, target / "public" / name)
# The Reader excludes data-pagefind-ignore ancestors from speech and annotations.
# Set the exclusion in the private indexer's config, not on the reading root.
shutil.copy2(P / "pagefind.music.yml", target / "pagefind.yml")
shutil.copy2(P / "astro.music-preview.config.mjs", config)
shutil.copy2(P / "build-music-preview.mjs", target / "build-music-preview.mjs")

print(json.dumps({
    "main": MAIN_SHA,
    "cantusSource": CANTUS_SOURCE_SHA,
    "arena": git(REPO, "rev-parse", "HEAD"),
    "route": str(route),
    "secondArticle": "/music-native-preview/veni-emmanuel/",
    "nativeRoutes": list(entries),
    "routeOwnership": {url: entry[3] for url, entry in entries.items()},
    "rewrittenLinks": counts,
    "canonicalThemeOwner": True,
    "sourceMirroredWithoutThemeRewrite": True,
    "legacyReaderRuntimeExcluded": True,
    "editorialContract": json.loads(editorial_contract.read_text(encoding="utf-8")),
}, ensure_ascii=False))
