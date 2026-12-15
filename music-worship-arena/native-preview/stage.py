"""Stage native Reader proof into an explicitly disposable, clean MAIN checkout.

Never run this against the production checkout or another agent's workspace.
The ordinary GB build and registry are not modified by the committed proof.
"""
from pathlib import Path
import argparse, re, shutil, subprocess, json

P=Path(__file__).resolve().parent
ARENA=P.parents[1]
MAIN_SHA="7de3dfafc06a7b47a8902dd52b565997db2fbcff"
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
config=target/"astro.music-preview.config.mjs"
if route.exists() or static.exists() or config.exists():
    raise SystemExit("Preview paths already exist")
source=P.parent/"music"
for name in ["css","js","data","images","fonts","icons"]:
    if not (target/name).is_dir(): raise SystemExit("Checkout missing "+name)
if not (target/"node_modules/astro/bin/astro.mjs").is_file():
    raise SystemExit("Install exact package-lock dependencies first")
article=(source/"history/iustin.html").read_text(encoding="utf-8")
match=re.search(r'<article class="rd-body">([\s\S]*?)</article>',article)
if not match: raise SystemExit("Demo article body boundary changed")
route.mkdir(parents=True)
for name in ["index.astro","series-cantus.css"]:
    shutil.copy2(P/name,route/name)
(route/"iustin-demo.html").write_text(match.group(1),encoding="utf-8")
shutil.copytree(source,static)
for name in ["css","js","data","images","fonts","icons"]:
    shutil.copytree(target/name,target/"public"/name,dirs_exist_ok=True)
for name in ["favicon.ico","favicon-48.png","favicon-120.png","apple-touch-icon.png","manifest.json"]:
    f=target/name
    if f.exists():shutil.copy2(f,target/"public"/name)
shutil.copy2(P/config.name,config)
print(json.dumps({"main":MAIN_SHA,"arena":git(ARENA,"rev-parse","HEAD"),"route":str(route)},ensure_ascii=False))
