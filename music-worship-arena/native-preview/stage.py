"""Stage native Reader proof into an explicitly disposable, clean MAIN checkout.

Never run this against the production checkout or another agent's workspace.
The ordinary GB build and registry are not modified by the committed proof.
"""
from pathlib import Path
import argparse, shutil, subprocess, json
from stage_music import stage_music
from stage_theme import stage_theme

P=Path(__file__).resolve().parent
ARENA=P.parents[1]
MAIN_SHA="7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f"
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--disposable-checkout",required=True,type=Path)
args=parser.parse_args()
target=args.disposable_checkout.resolve()
def git(root,*cmd):
    return subprocess.check_output(["git",*cmd],cwd=root,text=True).strip()
if target==ARENA or not (target/".git").exists():
    raise SystemExit("A separate disposable Git checkout is required")
if git(target,"rev-parse","HEAD")!=MAIN_SHA:
    raise SystemExit("MAIN SHA mismatch; update the proof deliberately before running on a new base")
if git(target,"status","--porcelain"):
    raise SystemExit("Target checkout must be clean")
route=target/"src/pages/music-native-preview/iustin"
static=target/"public/music-worship-arena/music"
body_file=target/"src/components/music-native-preview/iustin-demo.html"
config=target/"astro.music-preview.config.mjs"
if route.exists() or static.exists() or config.exists() or body_file.parent.exists():
    raise SystemExit("Preview paths already exist")
source=P.parent/"music"
for name in ["css","js","data","images","fonts","icons"]:
    if not (target/name).is_dir(): raise SystemExit("Checkout missing "+name)
if not (target/"node_modules/astro/bin/astro.mjs").is_file():
    raise SystemExit("Install exact package-lock dependencies first")
counts=stage_music(source,static,body_file)
revisions=stage_theme(static,target/'js')
route.mkdir(parents=True)
for name in ["index.astro","series-cantus.css"]:
    shutil.copy2(P/name,route/name)
for name in ["css","js","data","images","fonts","icons"]:
    shutil.copytree(target/name,target/"public"/name,dirs_exist_ok=True)
for name in ["favicon.ico","favicon-48.png","favicon-120.png","apple-touch-icon.png","manifest.json"]:
    f=target/name
    if f.exists():shutil.copy2(f,target/"public"/name)
shutil.copy2(P/config.name,config)
print(json.dumps({"main":MAIN_SHA,"arena":git(ARENA,"rev-parse","HEAD"),"route":str(route),"rewrittenLinks":counts,"stagedRevisions":revisions},ensure_ascii=False))
