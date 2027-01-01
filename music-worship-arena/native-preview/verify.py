from pathlib import Path
from stage_music import editorial_word_count
from playwright.sync_api import sync_playwright
import subprocess, os, time, socket, urllib.request, json, sys
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv)!=4:
    raise SystemExit("Usage: python verify.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXECUTABLE")
ROOT=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
NODE=Path(sys.argv[3]).resolve()
assert (ROOT/"src/pages/music-native-preview/iustin/index.astro").is_file()
assert (ROOT/"astro.music-preview.config.mjs").is_file()
assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()=="432063d607300a99597cfe74584b48e1426ab8ce"
articles = [
    ("iustin", "Iustin", 12, "Иустин Мученик: богослужение и гимны II века"),
    ("veni-emmanuel", "Veni", 10, "Приди, приди, Эммануил"),
    ("golos-obshchiny", "Congregation", 14, "Когда поёт вся церковь"),
]
minutes_by_slug = {}
for slug, stem, _, _ in articles:
    body = ROOT / "src/components/music-native-preview" / f"{stem}ArticleBody.astro"
    minutes_by_slug[slug] = (editorial_word_count(body.read_text(encoding="utf-8")) + 179) // 180
total_minutes = str(sum(minutes_by_slug.values()))
with socket.socket() as s:
    s.bind(("127.0.0.1",0));port=s.getsockname()[1]
url=f"http://127.0.0.1:{port}/music-native-preview/iustin/"
env=os.environ.copy();env["ASTRO_TELEMETRY_DISABLED"]="1";env["PATH"]=str(NODE.parent)+os.pathsep+env["PATH"]
log=OUT/"astro.log"
with log.open("w",encoding="utf-8") as f:
    server=subprocess.Popen([str(NODE),"node_modules/astro/bin/astro.mjs","dev","--config","astro.music-preview.config.mjs","--force","--host","127.0.0.1","--port",str(port)],cwd=ROOT,env=env,stdout=f,stderr=subprocess.STDOUT)
    results=[]
    try:
        for i in range(90):
            if server.poll() is not None: raise RuntimeError("Astro exited")
            try:
                with urllib.request.urlopen(url,timeout=2) as res:
                    if res.status==200:break
            except Exception as e:
                if i%10==0:print("STARTUP",i,str(e),flush=True)
            time.sleep(1)
        else: raise RuntimeError("Native page did not return 200")
        print("NATIVE_ROUTE_HTTP_200",flush=True)
        with sync_playwright() as pw:
            for engine in ["chromium","webkit"]:
                browser=getattr(pw,engine).launch(headless=True)
                for w in [320,390,834,1440]:
                    elapsed = 0
                    for slug, _, headings, headline in articles:
                        minutes, done = str(minutes_by_slug[slug]), str(elapsed)
                        elapsed += minutes_by_slug[slug]
                        c=browser.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
                        p=c.new_page();err=[];bad=[]
                        p.on("pageerror",lambda e:err.append(str(e)))
                        p.on("response",lambda r:bad.append([r.status,r.url.split(str(port))[-1]]) if r.status>=400 else None)
                        p.goto(url.replace("/iustin/", f"/{slug}/"),wait_until="load",timeout=30000)
                        p.evaluate("document.fonts.ready")
                        p.wait_for_timeout(600)
                        state=p.evaluate("""() => ({
                          width:innerWidth, scrollWidth:document.documentElement.scrollWidth,
                          readingMinutes:document.body.dataset.gbs2PartMin,
                          totalMinutes:document.body.dataset.gbs2TotalMin,
                          readingCaption:document.querySelector('.article-byline')?.textContent.includes(document.body.dataset.gbs2PartMin+' мин чтения'),
                          headline:document.querySelector("h1")?.textContent.trim(),
                          private:document.querySelector('meta[name=robots]')?.content.includes("noindex") && document.body.dataset.musicPreview==="private" && !document.body.hasAttribute("data-pagefind-ignore"),
                          done:document.body.dataset.gbs2DoneMin,
                          h1:document.querySelectorAll('h1').length, engine:document.querySelector('[data-reader-engine]')?.getAttribute('data-reader-engine'),
                          theme:document.documentElement.getAttribute('data-reader-theme'),
                          prefs:!!window.GBReaderPreferences,state:!!window.GBReaderState,favorite:!!window.GBFavoriteStore,
                          preview:!!window.GBMusicPreview,
                          heads:[...document.querySelectorAll('#article-content h2[id],#article-content h3[id]')].map(e=>e.id),
                          railPaint:getComputedStyle(document.querySelector(".gbs-rail")).backgroundImage, rail:!!document.querySelector('[data-reader-integrated-rail="series"]'),
                          toc:[...document.querySelectorAll('#gbs2Toc a[href^="#"]')].map(e=>[e.getAttribute('href'),!!document.getElementById(e.getAttribute('href').slice(1))]),
                          brokenImages:[...document.images].filter(e=>e.src&&e.complete&&e.naturalWidth===0).map(e=>e.src),
                          controls:[...document.querySelectorAll('[data-fc-action],#railSettingsBtn')].map(e=>e.getAttribute('aria-label')).filter(Boolean).slice(0,20),
                        })""")
                        p.screenshot(path=str(OUT/f"{slug}-{engine}-{w}-light.png"),animations="disabled")
                        item={"slug":slug,"engine":engine,"width":w,"state":state,"errors":err[:],"bad":bad[:]}
                        item["pass"]=state["engine"]=="series" and state["h1"]==1 and state["scrollWidth"]<=w+1 and state["prefs"] and state["state"] and state["favorite"] and not state["preview"] and len(state["heads"])==headings and state["rail"] and "rgb(19, 27, 46)" in state["railPaint"] and all(x[1] for x in state["toc"]) and not err and not bad and not state["brokenImages"] and state["readingMinutes"]==minutes and state["totalMinutes"]==total_minutes and state["done"]==done and state["private"] and state["headline"]==headline and [row[0] for row in state["toc"]]==["#"+h for h in state["heads"]] and state["readingCaption"]
                        print(json.dumps(item,ensure_ascii=True),flush=True);results.append(item)
                        if state["prefs"]:
                            p.evaluate("window.GBReaderPreferences.setTheme('dark',{source:'native-music-qa'})")
                            p.wait_for_timeout(250)
                            p.screenshot(path=str(OUT/f"{slug}-{engine}-{w}-dark.png"),animations="disabled")
                            theme=p.evaluate("document.documentElement.getAttribute('data-reader-theme')")
                            paint=p.locator(".gbs-rail").evaluate("(el)=>getComputedStyle(el).backgroundImage")
                            item["darkOverflow"]=p.evaluate("document.documentElement.scrollWidth - innerWidth")
                            item["darkTheme"]=theme
                            item["darkRailPaint"]=paint
                            item["pass"]=item["pass"] and theme=="dark" and "rgb(10, 16, 29)" in paint
                            p.evaluate("window.GBReaderPreferences.setTheme('sepia',{source:'native-music-qa'})")
                            p.wait_for_timeout(200)
                            sepia=p.evaluate("document.documentElement.getAttribute('data-reader-theme')")
                            item["sepiaOverflow"]=p.evaluate("document.documentElement.scrollWidth - innerWidth")
                            item["pass"]=item["pass"] and max(item["sepiaOverflow"], item["darkOverflow"]) <= 1
                            item["sepiaTheme"]=sepia
                            item["pass"]=item["pass"] and sepia=="sepia"
                            print("THEMES",engine,w,theme,paint,sepia,"PASS",item["pass"],flush=True)
                        c.close()
                browser.close()
        (OUT/"report.json").write_text(json.dumps(results,indent=2,ensure_ascii=False),encoding="utf-8")
        print("REPORT",sum(x["pass"] for x in results),len(results),str(OUT),flush=True)
        if len(results)!=24 or not all(x["pass"] for x in results): raise SystemExit(1)
    finally:
        server.terminate()
        try:server.wait(timeout=10)
        except subprocess.TimeoutExpired:server.kill();server.wait()
