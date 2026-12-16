"""Verify W11's real staged routes, then build a small actual Pagefind index.
This is isolated native preview evidence, not a production publication test.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os,subprocess,socket,time,urllib.request,json,sys,hashlib,threading,http.server
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv)!=5:raise SystemExit("Usage: verify-navigation.py MAIN_CHECKOUT EVIDENCE_DIR NODE_EXE PAGEFIND_CLI")
R,OUT,NODE,CLI=map(lambda x:Path(x).resolve(),sys.argv[1:])
OUT.mkdir(parents=True,exist_ok=True)
MAIN="7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f"
assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=R,text=True).strip()==MAIN
HUB="/music-worship-arena/music/"
ARTICLE="/music-native-preview/iustin/"
paths=[HUB+"index.html",HUB+"psalms/index.html",HUB+"ot/index.html"]
old=HUB+"history/iustin.html"
LEGACY_KEY="gb:arena:music:preferences:v1"
report={"main":MAIN,"source_sha256":{},"results":[]}
def save():
    report["total"]=len(report["results"]);report["passed"]=sum(x["pass"] for x in report["results"])
    (OUT/"report.json").write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding="utf-8")
def record(check,ok,**kw):
    d=dict(check=check,**kw);d["pass"]=bool(ok);report["results"].append(d);save()
    if not ok:print("FAIL",json.dumps(d,ensure_ascii=True),flush=True)
for path in ["src/pages/music-native-preview/iustin/index.astro","src/pages/music-native-preview/iustin/series-cantus.css","src/components/music-native-preview/iustin-demo.html","astro.music-preview.config.mjs"]+["public"+x for x in paths]:
    report["source_sha256"][path]=hashlib.sha256((R/path).read_bytes()).hexdigest()
record("no raw body route",not (R/"src/pages/music-native-preview/iustin/iustin-demo.html").exists())
record("legacy article omitted",not (R/"public"/old.lstrip("/")).exists())
record("legacy engine omitted",all(not (R/"public"/(HUB+x).lstrip("/")).exists() for x in ["css/gbs-engine.css","js/gbs-engine.js"]))
with socket.socket() as sock:sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
base=f"http://127.0.0.1:{port}"
env=os.environ.copy();env["ASTRO_TELEMETRY_DISABLED"]="1";env["PATH"]=str(NODE.parent)+os.pathsep+env["PATH"]
snapshot=OUT/"index-fixture";snapshot.mkdir(exist_ok=True)
with (OUT/"astro.log").open("w",encoding="utf-8") as log:
    server=subprocess.Popen([str(NODE),"node_modules/astro/bin/astro.mjs","dev","--config","astro.music-preview.config.mjs","--host","127.0.0.1","--port",str(port)],cwd=R,env=env,stdout=log,stderr=subprocess.STDOUT)
    try:
        for i in range(60):
            if server.poll() is not None:raise RuntimeError("Astro exited")
            try:
                if urllib.request.urlopen(base+ARTICLE,timeout=2).status==200:break
            except Exception:time.sleep(1)
        else:raise RuntimeError("No HTTP 200")
        print("HTTP 200",flush=True)
        for route in paths+[ARTICLE]:
            target=snapshot/(route.lstrip("/") + ("index.html" if route.endswith("/") else ""))
            target.parent.mkdir(parents=True,exist_ok=True)
            with urllib.request.urlopen(base+route,timeout=15) as res:target.write_bytes(res.read())
        with sync_playwright() as pw:
            for engine in ["chromium","webkit"]:
                b=getattr(pw,engine).launch()
                for w in [390,1440]:
                    for js in [True,False]:
                        c=b.new_context(viewport={"width":w,"height":900},java_script_enabled=js,reduced_motion="reduce")
                        for route in paths:
                            p=c.new_page();case={"engine":engine,"width":w,"javascript":js,"route":route}
                            try:
                                p.goto(base+route,wait_until="load")
                                nav=p.locator('a[href="'+ARTICLE+'"]')
                                info=p.evaluate("""() => ({noindex:document.querySelector('meta[name=robots]')?.content.includes('noindex'),ignore:document.body.getAttribute('data-pagefind-ignore'),old:[...document.querySelectorAll('a[href]')].filter(a=>new URL(a.href).pathname.endsWith('/history/iustin.html')).length})""")
                                record("overview routing",nav.count()>0 and info["noindex"] and info["ignore"]=="all" and info["old"]==0,**case,links=nav.count(),markers=info)
                                visible=p.locator('a[href="'+ARTICLE+'"]:visible').first
                                visible.click(timeout=7000);p.wait_for_url(base+ARTICLE,timeout=10000)
                                state=p.evaluate("""() => ({title:document.querySelectorAll('h1').length,engine:document.querySelector('[data-reader-engine]')?.getAttribute('data-reader-engine'),noindex:document.querySelector('meta[name=robots]')?.content.includes('noindex'),ignore:document.body.getAttribute('data-pagefind-ignore'),sources:!!document.getElementById('sources'),reader:!!window.GBReaderPreferences,preview:!!window.GBMusicPreview,oldRuntime:[...document.scripts].some(s=>s.src.includes('gbs-engine.js'))})""")
                                record("native article reached",state["title"]==1 and state["engine"]=="series" and state["noindex"] and state["ignore"]=="all" and state["sources"] and (state["reader"] if js else True) and not state["preview"] and not state["oldRuntime"],**case,state=state)
                                p.go_back(wait_until="load");record("back to origin",urlsplit(p.url).path==route,**case,actual=p.url)
                            except Exception as exc:record("navigation exception",False,**case,error=str(exc))
                            finally:p.close()
                        c.close()
                # Actual SeriesReaderChrome, not the CANTUS minimal fixture.
                for w in [390,1440]:
                    for initial in ["light","sepia","dark"]:
                        c=b.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
                        p=c.new_page();other=None;case={"engine":engine,"width":w,"initial":initial}
                        try:
                            p.goto(base+paths[0],wait_until="load")
                            p.evaluate("""()=>{localStorage.setItem('gb:arena:music:preferences:v1',JSON.stringify({theme:'dark',fontScale:1.6}));GBReaderPreferences.set({fontScale:1.15,lineHeight:'relaxed'});}""")
                            p.locator("#editionTheme").select_option(initial)
                            def state():
                                return p.evaluate("""()=>({theme:GBReaderPreferences.get().theme,attr:document.documentElement.dataset.readerTheme,legacy:JSON.parse(localStorage.getItem('gb:arena:music:preferences:v1')),scale:GBReaderPreferences.get().fontScale,line:GBReaderPreferences.get().lineHeight,oldAttr:document.documentElement.hasAttribute('data-theme'),selector:document.querySelector('#editionTheme')?.value})""")
                            def matches(s,t,overview=True):
                                return s["theme"]==t and s["attr"]==t and s["scale"]==1.15 and s["line"]=="relaxed" and s["legacy"]=={"theme":"dark","fontScale":1.6} and (not overview or (not s["oldAttr"] and s["selector"]==t))
                            for route in paths:
                                p.goto(base+route,wait_until="load")
                                s=state()
                                record("overview canonical theme",matches(s,initial),**case,route=route,state=s)
                            p.locator('a[href="'+ARTICLE+'"]:visible').first.click()
                            p.wait_for_url(base+ARTICLE)
                            s=state()
                            record("overview to real Reader",matches(s,initial,False),**case,state=s)
                            target="sepia" if initial!="sepia" else "light"
                            p.evaluate("(t)=>GBReaderPreferences.setTheme(t,{source:'w13-qa'})",target)
                            p.go_back(wait_until="load")
                            p.wait_for_function("(t)=>document.querySelector('#editionTheme')?.value===t",arg=target,timeout=5000)
                            s=state();record("real Reader to overview back",matches(s,target),**case,state=s)
                            p.reload(wait_until="load");s=state();record("overview reload",matches(s,target),**case,state=s)
                            other=c.new_page();other.goto(base+ARTICLE,wait_until="load")
                            other.evaluate("GBReaderPreferences.setTheme('dark',{source:'w13-qa'})")
                            p.wait_for_function("document.querySelector('#editionTheme')?.value==='dark'",timeout=5000)
                            s=state();record("cross-tab real Reader to overview",matches(s,"dark"),**case,state=s)
                            p.locator("#editionTheme").select_option("light")
                            other.wait_for_function("GBReaderPreferences.get().theme==='light'",timeout=5000)
                            record("cross-tab overview to real Reader",other.evaluate("document.documentElement.dataset.readerTheme==='light'"),**case)
                            p.goto(base+paths[1],wait_until="load")
                            links=p.locator('a[href="'+ARTICLE+'#sources"]')
                            record("preserve source fragments",links.count()==2,**case,links=links.count())
                            p.locator('a[href="'+ARTICLE+'#sources"]:visible').first.click(timeout=7000)
                            p.wait_for_url(base+ARTICLE+"#sources")
                            record("native source anchor reached",p.locator("#sources").count()==1,**case)
                        except Exception as exc:
                            record("preference interaction exception",False,**case,error=str(exc))
                        finally:c.close()
                b.close()
    finally:
        server.terminate()
        try:server.wait(timeout=10)
        except subprocess.TimeoutExpired:server.kill();server.wait()
# A positive control without data-pagefind-body tests exclusion even when
# Pagefind scans whole pages, not only explicit body-marked pages.
control=snapshot/"control/index.html";control.parent.mkdir(exist_ok=True)
control.write_text('<!doctype html><html lang="ru"><head><title>Контрольный документ</title></head><body>квазипсалмоконтроль проверяемый документ</body></html>',encoding="utf-8")
version=subprocess.check_output([str(NODE),str(CLI),"--version"],env=env,text=True,stderr=subprocess.STDOUT).strip()
record("pinned Pagefind CLI","1.5.2" in version,version=version)
proc=subprocess.run([str(NODE),str(CLI),"--site",str(snapshot),"--output-path",str(snapshot/"pagefind")],env=env,text=True,encoding="utf-8",errors="replace",capture_output=True,timeout=90)
(OUT/"pagefind.log").write_text(proc.stdout+"\n"+proc.stderr,encoding="utf-8")
record("real index build",proc.returncode==0 and (snapshot/"pagefind/pagefind.js").exists(),exit=proc.returncode)
if proc.returncode==0:
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self,*args,**kw):super().__init__(*args,directory=str(snapshot),**kw)
        def log_message(self,*args):pass
    with http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler) as httpd:
        th=threading.Thread(target=httpd.serve_forever,daemon=True);th.start()
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch()
                p=b.new_page()
                p.goto(f"http://127.0.0.1:{httpd.server_port}/control/")
                found=p.evaluate("""async()=>{const pf=await import('/pagefind/pagefind.js');let out={};for(const q of ['квазипсалмоконтроль','Иустин','Псалтирь','богослужение']){const r=await pf.search(q);out[q]=await Promise.all(r.results.map(async x=>(await x.data()).url))}return out}""")
                record("positive control indexed",any("/control/" in u for u in found["квазипсалмоконтроль"]),results=found)
                record("preview search exclusion",not any("/music-" in u or "/music-worship-arena/" in u for urls in found.values() for u in urls),results=found)
                b.close()
        finally:httpd.shutdown();th.join()
save();print("REPORT",report["passed"],report["total"],flush=True)
sys.exit(0 if report["total"] and report["passed"]==report["total"] else 1)
