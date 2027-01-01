"""Music combined-source navigation, canonical-theme and real Pagefind proof.

Run only after stage.py against a clean disposable exact-MAIN checkout.
This proves preview integration, not production publication or deployment.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os, subprocess, socket, time, urllib.request, json, sys, hashlib, threading, http.server

sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv) != 5:
    raise SystemExit("Usage: verify-navigation.py MAIN_CHECKOUT EVIDENCE_DIR NODE_EXE PAGEFIND_CLI")
R, OUT, NODE, CLI = map(lambda x: Path(x).resolve(), sys.argv[1:])
OUT.mkdir(parents=True, exist_ok=True)
MAIN = "432063d607300a99597cfe74584b48e1426ab8ce"
CANTUS_SOURCE = "2cd0eaf93088774a0dfbb61fcf7d5aa93a9d1bad"
HUB = "/music-worship-arena/music/"
ARTICLE = "/music-native-preview/iustin/"
VENI = "/music-native-preview/veni-emmanuel/"
VOICE = "/music-native-preview/golos-obshchiny/"
CHAPTERS = ("novyi-zavet", "milan", "ustav", "segodnya")
OLD_KEY = "gb:arena:music:preferences:v1"
CANONICAL_KEY = "gb:reader-preferences:v1"
OLD_VALUE = '{"theme":"dark","fontScale":1.6,"w13":"must-not-change"}'
paths = [HUB + "index.html", HUB + "psalms/index.html", HUB + "ot/index.html"]
report = {"main": MAIN, "cantusSource": CANTUS_SOURCE, "source_sha256": {}, "results": []}


def save():
    report["total"] = len(report["results"])
    report["passed"] = sum(x["pass"] for x in report["results"])
    path = OUT / "report.json"
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")


def record(check, ok, **kw):
    d = dict(check=check, **kw)
    d["pass"] = bool(ok)
    report["results"].append(d)
    save()
    if not ok:
        print("FAIL", json.dumps(d, ensure_ascii=True), flush=True)


assert subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=R, text=True).strip() == MAIN
for path in [
    "src/pages/music-native-preview/iustin/index.astro",
    "src/pages/music-native-preview/veni-emmanuel/index.astro",
    "src/pages/music-native-preview/golos-obshchiny/index.astro",
    "src/components/music-native-preview/CongregationArticleBody.astro",
    "data/route-profiles/music-native-preview-golos-obshchiny.json",
    "src/components/music-native-preview/MusicArticle.astro",
    "src/components/music-native-preview/VeniArticleBody.astro",
    "data/route-profiles/music-native-preview-veni-emmanuel.json",
    "src/pages/music-native-preview/iustin/series-cantus.css",
    "src/components/music-native-preview/IustinArticleBody.astro",
    "src/components/music-native-preview/series/musicSeriesConfig.ts",
    "data/route-profiles/music-native-preview-iustin.json",
    "astro.music-preview.config.mjs",
    "public/js/reader-preferences-head.js",
    "public/js/reader-preferences.js",
    "public/css/reader-preferences.css",
    "public/js/site-utils.js",
    "migration/page-ownership.json",
    "public/music-worship-arena/music/css/dept.css",
    "public/music-worship-arena/music/css/music-home.css",
    "public/music-worship-arena/music/psalms/css/main.css",
    "public/music-worship-arena/music/js/preview-ui.js",
] + ["public" + x for x in paths]:
    report["source_sha256"][path] = hashlib.sha256((R / path).read_bytes()).hexdigest()

manifest = json.loads((R / "migration/page-ownership.json").read_text(encoding="utf-8"))
route_meta = manifest.get("routes", {}).get("/music-native-preview/iustin/", {})
record("native route registered as noindex build-only",
       route_meta.get("owner") == "astro-noindex"
       and route_meta.get("status") == "build-only"
       and route_meta.get("source") == "src/pages/music-native-preview/iustin/index.astro")
record("no raw body route", not any((R / "src/pages/music-native-preview/iustin" / name).exists() for name in ["iustin-demo.html", "IustinArticleBody.astro"]))
record("legacy article omitted", not (R / "public" / (HUB + "history/iustin.html").lstrip("/")).exists())
record("legacy engine omitted", all(
    not (R / "public" / (HUB + x).lstrip("/")).exists()
    for x in ["css/gbs-engine.css", "js/gbs-engine.js"]
))
preview_runtime = (R / "public/music-worship-arena/music/js/preview-ui.js").read_text(encoding="utf-8")
record("preview runtime has no parallel preference owner",
       OLD_KEY not in preview_runtime
       and "function preferences(" not in preview_runtime
       and "setPreferences" not in preview_runtime
       and "window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};" in preview_runtime)
for css in ["public/music-worship-arena/music/css/dept.css",
            "public/music-worship-arena/music/psalms/css/main.css"]:
    text = (R / css).read_text(encoding="utf-8")
    record("canonical CSS selector " + css,
           "data-reader-theme=" in text and "data-theme=" not in text)

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
base = f"http://127.0.0.1:{port}"
env = os.environ.copy()
env["ASTRO_TELEMETRY_DISABLED"] = "1"
env["PATH"] = str(NODE.parent) + os.pathsep + env["PATH"]
snapshot = OUT / "index-fixture"
snapshot.mkdir(exist_ok=True)
with (OUT / "astro.log").open("w", encoding="utf-8") as log:
    server = subprocess.Popen(
        [str(NODE), "node_modules/astro/bin/astro.mjs", "dev",
         "--config", "astro.music-preview.config.mjs", "--force",
         "--host", "127.0.0.1", "--port", str(port)],
        cwd=R, env=env, stdout=log, stderr=subprocess.STDOUT
    )
    try:
        for i in range(60):
            if server.poll() is not None:
                raise RuntimeError("Astro exited")
            try:
                if urllib.request.urlopen(base + ARTICLE, timeout=2).status == 200:
                    break
            except Exception:
                time.sleep(1)
        else:
            raise RuntimeError("No HTTP 200")
        print("HTTP 200", flush=True)

        for route in paths + [ARTICLE, VENI, VOICE]:
            target = snapshot / (route.lstrip("/") + ("index.html" if route.endswith("/") else ""))
            target.parent.mkdir(parents=True, exist_ok=True)
            with urllib.request.urlopen(base + route, timeout=15) as res:
                target.write_bytes(res.read())

        with sync_playwright() as pw:
            for engine in ["chromium", "webkit"]:
                browser = getattr(pw, engine).launch()
                for width in [390, 1440]:
                    for js in [True, False]:
                        context = browser.new_context(
                            viewport={"width": width, "height": 900},
                            java_script_enabled=js,
                            reduced_motion="reduce",
                        )
                        for route in paths:
                            page = context.new_page()
                            case = {"engine": engine, "width": width, "javascript": js, "route": route}
                            errors, bad = [], []
                            page.on("pageerror", lambda e: errors.append(str(e)))
                            page.on("response", lambda r: bad.append([r.status, r.url]) if r.status >= 400 else None)
                            try:
                                page.goto(base + route, wait_until="load")
                                if js:
                                    page.evaluate(f"""() => {{
                                      localStorage.setItem('{OLD_KEY}', {json.dumps(OLD_VALUE)});
                                      localStorage.setItem('{CANONICAL_KEY}', JSON.stringify({{
                                        version:1,theme:'light',fontScale:1.1,fontFamily:'lora',
                                        lineHeight:'relaxed',measure:'normal',textMode:'rich',motion:'system'
                                      }}));
                                    }}""")
                                    page.reload(wait_until="load")
                                page.evaluate("document.fonts.ready")
                                record("overview fits viewport", page.evaluate(
                                    "document.documentElement.scrollWidth <= innerWidth + 1"), **case)
                                if route == paths[0]:
                                    active = page.locator('a.h-row__link')
                                    record("eleven working directions",
                                           active.count() == 11 and page.locator('.h-row--soon,[aria-disabled=true]').count() == 0,
                                           **case)
                                    record("three article cards", page.locator('.h-article__card').evaluate_all(
                                        "(els)=>els.map(e=>e.getAttribute('href'))") == [ARTICLE, VENI, VOICE], **case)
                                    record("eight chronology links", page.locator('.h-epoch a[href]').count()==8, **case)
                                    linked = active.evaluate_all("(els)=>els.map(e=>e.getAttribute('href'))")
                                    record("four distinct chapter destinations",
                                           [linked[i] for i in (3,5,6,10)] == [VOICE+'#'+k for k in CHAPTERS], **case)
                                    collection_links = ["psalms/index.html#" + anchor for anchor in
                                                   ("gimny", "authors", "russian-hymnody")]
                                    record("catalogue destinations",
                                           all(active.evaluate_all("(els, target) => els.some(a=>a.getAttribute('href')===target)", href)
                                               for href in collection_links), **case)
                                elif route == paths[1]:
                                    targets = page.locator('.toc-table a.toc-row').evaluate_all(
                                        "(els) => els.map(a => a.getAttribute('href'))")
                                    record("edition index", targets == [
                                        "#tony", "#knigi", "#anatomiya", "#hronika", "#istochniki",
                                        "#gimny", "#russian-hymnody", "#authors", "#audio", "#statya"
                                    ], **case)
                                    if js and width == 390:
                                        for button, label in (("#dBurger", "меню отдела"), ("#burger", "меню проекта")):
                                            control = page.locator(button)
                                            control.click(timeout=5000)
                                            opened = control.get_attribute("aria-label") == "Закрыть " + label
                                            page.keyboard.press("Escape")
                                            record("menu closes with focus and distinct label", opened
                                                   and control.get_attribute("aria-label") == "Открыть " + label
                                                   and control.evaluate("el=>el===document.activeElement"), **case, button=button)
                                        page.locator("#authors").evaluate("el=>el.scrollIntoView()")
                                        page.wait_for_function("window.scrollY > innerHeight")
                                        page.locator("#burger").click(timeout=5000)
                                        panel = page.locator("#mobilePanel")
                                        accessible = panel.evaluate("""el => {
                                            const r = el.getBoundingClientRect();
                                            const first = el.querySelector('a').getBoundingClientRect();
                                            const hit = document.elementFromPoint(first.x + first.width/2, first.y + first.height/2);
                                            return r.top >= 0 && r.bottom <= innerHeight && !!hit && el.contains(hit);
                                        }""")
                                        record("project menu reachable after deep scroll", accessible, **case)
                                        page.keyboard.press("Escape")
                                        page.evaluate("window.scrollTo(0,0)")
                                nav = page.locator('a[href="' + ARTICLE + '"]')
                                info = page.evaluate("""() => ({
                                  noindex:document.querySelector('meta[name=robots]')?.content.includes('noindex'),
                                  ignore:document.body.getAttribute('data-pagefind-ignore'),
                                  old:[...document.querySelectorAll('a[href]')].filter(a=>new URL(a.href).pathname.endsWith('/history/iustin.html')).length,
                                  h1:document.querySelectorAll('h1').length
                                })""")
                                record("overview routing", nav.count() > 0 and info["noindex"]
                                       and info["ignore"] == "all" and info["old"] == 0
                                       and info["h1"] == 1, **case, links=nav.count(), markers=info)

                                if js:
                                    state = page.evaluate("""() => ({
                                      owner:!!window.GBReaderPreferences,
                                      dialogOnly:!!window.GBMusicPreview &&
                                        typeof window.GBMusicPreview.openDialog==='function' &&
                                        typeof window.GBMusicPreview.closeDialog==='function' &&
                                        !('preferences' in window.GBMusicPreview) &&
                                        !('setPreferences' in window.GBMusicPreview) &&
                                        !('getBookmark' in window.GBMusicPreview),
                                      theme:document.documentElement.getAttribute('data-reader-theme'),
                                      oldTheme:document.documentElement.getAttribute('data-theme'),
                                      selected:document.querySelector('#editionTheme')?.value,
                                      oldKey:localStorage.getItem('gb:arena:music:preferences:v1'),
                                      canonical:window.GBReaderPreferences?.get().theme
                                    })""")
                                    record("canonical first paint and isolated legacy key",
                                           state["owner"] and state["dialogOnly"]
                                           and state["theme"] == "light" and state["oldTheme"] is None
                                           and state["selected"] == "light" and state["canonical"] == "light"
                                           and state["oldKey"] == OLD_VALUE,
                                           **case, state=state)

                                    page.locator("#editionTheme").select_option("sepia")
                                    page.wait_for_function("""() =>
                                      window.GBReaderPreferences?.get().theme==='sepia' &&
                                      document.documentElement.dataset.readerTheme==='sepia'""")
                                    state = page.evaluate("""() => ({
                                      theme:document.documentElement.dataset.readerTheme,
                                      selected:document.querySelector('#editionTheme').value,
                                      canonical:GBReaderPreferences.get().theme,
                                      oldKey:localStorage.getItem('gb:arena:music:preferences:v1')
                                    })""")
                                    record("overview selector writes canonical owner",
                                           state["theme"] == "sepia" and state["selected"] == "sepia"
                                           and state["canonical"] == "sepia" and state["oldKey"] == OLD_VALUE,
                                           **case, state=state)

                                    page.evaluate("GBReaderPreferences.setTheme('dark',{source:'w13-canonical-api'})")
                                    page.wait_for_function("document.querySelector('#editionTheme').value==='dark'")
                                    state = page.evaluate("""() => ({
                                      theme:document.documentElement.dataset.readerTheme,
                                      selected:document.querySelector('#editionTheme').value,
                                      canonical:GBReaderPreferences.get().theme,
                                      oldKey:localStorage.getItem('gb:arena:music:preferences:v1')
                                    })""")
                                    record("canonical owner updates overview selector",
                                           state["theme"] == "dark" and state["selected"] == "dark"
                                           and state["canonical"] == "dark" and state["oldKey"] == OLD_VALUE,
                                           **case, state=state)

                                    other = context.new_page()
                                    other.goto(base + route, wait_until="load")
                                    other.evaluate("GBReaderPreferences.setTheme('light',{source:'w13-second-tab'})")
                                    page.wait_for_function("document.querySelector('#editionTheme').value==='light'", timeout=5000)
                                    record("cross-tab canonical sync",
                                           page.locator("#editionTheme").input_value() == "light",
                                           **case)
                                    other.close()

                                    page.reload(wait_until="load")
                                    record("canonical theme survives reload",
                                           page.locator("#editionTheme").input_value() == "light"
                                           and page.locator("html").get_attribute("data-reader-theme") == "light",
                                           **case)

                                visible = page.locator('a[href="' + ARTICLE + '"]:visible').first
                                visible.click(timeout=7000)
                                page.wait_for_url(base + ARTICLE, timeout=10000)
                                article = page.evaluate("""() => ({
                                  title:document.querySelectorAll('h1').length,
                                  engine:document.querySelector('[data-reader-engine]')?.getAttribute('data-reader-engine'),
                                  noindex:document.querySelector('meta[name=robots]')?.content.includes('noindex'),
                                  private:document.body.dataset.musicPreview==='private' && !document.querySelector('[data-pagefind-body]'),
                                  sources:!!document.getElementById('sources'),
                                  reader:!!window.GBReaderPreferences,
                                  preview:!!window.GBMusicPreview,
                                  oldRuntime:[...document.scripts].some(s=>s.src.includes('gbs-engine.js')),
                                  theme:document.documentElement.getAttribute('data-reader-theme')
                                })""")
                                record("native article reached", article["title"] == 1
                                       and article["engine"] == "series" and article["noindex"]
                                       and article["private"] and article["sources"]
                                       and (article["reader"] if js else True)
                                       and not article["preview"] and not article["oldRuntime"],
                                       **case, state=article)

                                if js:
                                    page.evaluate("GBReaderPreferences.setTheme('sepia',{source:'w13-native-article'})")
                                page.go_back(wait_until="load")
                                back = urlsplit(page.url).path == route
                                if js:
                                    page.wait_for_function("document.querySelector('#editionTheme').value==='sepia'", timeout=5000)
                                    back = back and page.locator("#editionTheme").input_value() == "sepia"
                                record("back to overview and theme continuity", back, **case, actual=page.url)
                                if route in paths[:2]:
                                    page.locator(f'a[href="{VENI}"]:visible').first.click(timeout=8000)
                                    page.wait_for_url(base + VENI, timeout=10000)
                                    record("Veni reached from the edition", page.locator("h1").inner_text().strip()
                                           == "Приди, приди, Эммануил" and page.locator("#article-content h2[id]").count() == 10,
                                           **case)
                                    if js and route == paths[0]:
                                        for destination in (VOICE, ARTICLE, VENI):
                                            if width == 390:
                                                page.locator("#mobPartTocBtn").click(timeout=7000)
                                                page.locator("#backToSeries").click(timeout=7000)
                                                menu = "#seriesTocOverlay"
                                            else:
                                                menu = ".gbs-rail"
                                            page.locator(f'{menu} a[href="{destination}"]:visible').first.click(timeout=7000)
                                            page.wait_for_url(base + destination, timeout=10000)
                                            record("Reader switches article", page.locator("#article-content").count() == 1
                                                   and page.locator("#sources").count() == 1, **case, destination=destination)
                            except Exception as exc:
                                record("navigation exception", False, **case, url=page.url, error=str(exc))
                            finally:
                                record("overview runtime resources", not errors and not bad,
                                       **case, errors=errors, bad=bad)
                                page.close()
                        # Follow real links. A correct fragment URL alone does not prove that the
                        # reader did not restore another position or cover the heading with its bar.
                        voice_title = "Когда поёт вся церковь"
                        links = [(paths[0], "a.h-row__link", VOICE, key, voice_title) for key in CHAPTERS]
                        links.extend([
                            (paths[1], "#audio a", ARTICLE, "sunday", "Иустин Мученик: богослужение и гимны II века"),
                            (paths[1], "#audio a", VOICE, "psalm-118", voice_title),
                            (paths[1], "#audio a", VENI, "israel", "Приди, приди, Эммануил"),
                        ])
                        for source, selector, target, key, title in links:
                            page = context.new_page()
                            case = {"engine": engine, "width": width, "javascript": js, "chapter": key}
                            try:
                                page.goto(base + source, wait_until="load")
                                dest = target + "#" + key
                                page.locator(f'{selector}[href="{dest}"]').click(timeout=8000)
                                page.wait_for_url(base + dest, timeout=10000)
                                page.evaluate("document.fonts.ready")
                                page.wait_for_function("""key => {
                                    const node = document.getElementById(key);
                                    if (!node) return false;
                                    const r = node.getBoundingClientRect();
                                    const x = r.left + Math.min(20, r.width/2);
                                    const hit = document.elementFromPoint(x, r.top + Math.min(14, r.height/2));
                                    return r.top >= 0 && r.bottom <= innerHeight && !!hit && node.contains(hit);
                                }""", arg=key, timeout=5000)
                                record("chapter in view", page.locator("h1").inner_text().strip() == title,
                                       **case, target=dest)
                            except Exception as exc:
                                record("chapter navigation exception", False, **case, url=page.url, error=str(exc))
                            finally:
                                page.close()
                        context.close()
                browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()

# Positive control without data-pagefind-body proves that Pagefind actually indexed.
control = snapshot / "control/index.html"
control.parent.mkdir(exist_ok=True)
control.write_text(
    '<!doctype html><html lang="ru"><head><title>Контрольный документ</title></head>'
    '<body>квазипсалмоконтроль проверяемый документ</body></html>',
    encoding="utf-8"
)
version = subprocess.check_output([str(NODE), str(CLI), "--version"], env=env,
                                  text=True, stderr=subprocess.STDOUT).strip()
record("pinned Pagefind CLI", "pagefind 1.5.2" in version, version=version)
proc = subprocess.run(
    [str(NODE), str(CLI), "--site", str(snapshot), "--output-path", str(snapshot / "pagefind")],
    cwd=R, env=env, text=True, encoding="utf-8", errors="replace", capture_output=True, timeout=90
)
(OUT / "pagefind.log").write_text(proc.stdout + "\n" + proc.stderr, encoding="utf-8")
record("real index build", proc.returncode == 0 and (snapshot / "pagefind/pagefind.js").exists(),
       exit=proc.returncode)
if proc.returncode == 0:
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kw):
            super().__init__(*args, directory=str(snapshot), **kw)
        def log_message(self, *args):
            pass
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler) as httpd:
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                page = browser.new_page()
                page.goto(f"http://127.0.0.1:{httpd.server_port}/control/")
                found = page.evaluate("""async()=> {
                  const pf=await import('/pagefind/pagefind.js');
                  let out={};
                  for(const q of ['квазипсалмоконтроль','Иустин','Эммануил','Еводий','Псалтирь','богослужение']) {
                    const r=await pf.search(q);
                    out[q]=await Promise.all(r.results.map(async x=>(await x.data()).url));
                  }
                  return out;
                }""")
                record("positive control indexed",
                       any("/control/" in u for u in found["квазипсалмоконтроль"]),
                       results=found)
                record("preview search exclusion",
                       not any("/music-" in u or "/music-worship-arena/" in u
                               for urls in found.values() for u in urls),
                       results=found)
                browser.close()
        finally:
            httpd.shutdown()
            thread.join()

save()
print("REPORT", report["passed"], report["total"], str(OUT), flush=True)
sys.exit(0 if report["total"] and report["passed"] == report["total"] else 1)
