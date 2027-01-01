"""Music reader controls on the disposable preview. Test actual panel lifecycle and record failures.
Run only after stage.py in a disposable exact-MAIN checkout.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import hashlib, json, os, socket, subprocess, sys, time, urllib.request, traceback

if len(sys.argv) != 4:
    raise SystemExit("Usage: python verify-chrome.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXECUTABLE")
R, OUT, NODE = map(lambda x: Path(x).resolve(), sys.argv[1:])
OUT.mkdir(parents=True, exist_ok=True)
MAIN = "432063d607300a99597cfe74584b48e1426ab8ce"
assert subprocess.check_output(["git","rev-parse","HEAD"], cwd=R, text=True).strip() == MAIN
css = R/"src/pages/music-native-preview/iustin/series-cantus.css"
repo_root = Path(__file__).resolve().parents[2]
assert css.read_bytes() == (repo_root/"src/pages/music-native-preview/iustin/series-cantus.css").read_bytes(), "Staged CSS differs from canonical branch source"
report = {"main":MAIN,"css_sha256":hashlib.sha256(css.read_bytes()).hexdigest(),"results":[]}
def save():
    report["total"] = len(report["results"])
    report["passed"] = sum(x["pass"] for x in report["results"])
    path = OUT/"report.json"
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding="utf-8")
    tmp.replace(path)
def record(case, check, ok, detail=None):
    item={**case,"check":check,"pass":bool(ok),"detail":detail}
    report["results"].append(item)
    save()
    if not ok: print("FAIL",json.dumps(item,ensure_ascii=True),flush=True)
def panel_paint(sheet):
    return sheet.evaluate("""e=>{let s=getComputedStyle(e),p=document.createElement('i');p.style.cssText='color:var(--color-text);background-color:var(--color-surface)';e.append(p);let c=getComputedStyle(p),r=e.getBoundingClientRect(),out={bg:s.backgroundColor,ink:s.color,expectedBg:c.backgroundColor,expectedInk:c.color,within:r.width<=innerWidth+1&&r.left>=-1&&r.right<=innerWidth+1};p.remove();return out}""")
def same(paint):
    return paint["bg"]==paint["expectedBg"] and paint["ink"]==paint["expectedInk"] and paint["within"]
def open_panel(p, trigger, overlay):
    trigger.click(timeout=5000)
    expect(overlay).to_have_attribute("aria-hidden","false",timeout=5000)
    expect(overlay.locator(".toc-sheet")).to_be_visible(timeout=5000)
    p.wait_for_timeout(250)
def close_panel(p, overlay, selector):
    overlay.locator(selector).click(timeout=5000)
    expect(overlay).to_have_attribute("aria-hidden","true",timeout=5000)
    p.wait_for_timeout(250)

def wait_mobile_part_toc_ready(p):
    """Wait for the real Gill/WebKit activation boundary, never force a click."""
    p.wait_for_function("""() => {
      const trigger = document.getElementById('mobPartTocBtn');
      const overlay = document.getElementById('partTocOverlay');
      return trigger && overlay && trigger.isConnected && overlay.isConnected &&
        trigger.dataset.gbActivationBoundary === '1' &&
        trigger.getAttribute('aria-controls') === overlay.id &&
        trigger.getAttribute('aria-expanded') === 'false' &&
        overlay.getAttribute('aria-hidden') === 'true' &&
        !overlay.classList.contains('is-open') && !trigger.disabled &&
        trigger.getClientRects().length > 0 &&
        !trigger.closest('[inert],[hidden],[aria-hidden="true"]') &&
        getComputedStyle(trigger).visibility === 'visible';
    }""", timeout=5000)
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    port=sock.getsockname()[1]
url=f"http://127.0.0.1:{port}/music-native-preview/iustin/"
env=os.environ.copy()
env["ASTRO_TELEMETRY_DISABLED"]="1"
env["PATH"]=str(NODE.parent)+os.pathsep+env["PATH"]
with (OUT/"astro.log").open("w",encoding="utf-8") as log:
    server=subprocess.Popen([str(NODE),"node_modules/astro/bin/astro.mjs","dev","--config","astro.music-preview.config.mjs","--force","--host","127.0.0.1","--port",str(port)],cwd=R,env=env,stdout=log,stderr=subprocess.STDOUT)
    try:
        for i in range(45):
            if server.poll() is not None: raise RuntimeError("Astro exited")
            try:
                if urllib.request.urlopen(url,timeout=2).status==200: break
            except Exception: time.sleep(1)
        else: raise RuntimeError("No HTTP 200")
        with sync_playwright() as pw:
            for engine in ("chromium","webkit"):
                b=getattr(pw,engine).launch()
                try:
                    for w in (390,1440,1920):
                        for theme in ("light","sepia","dark"):
                            case={"engine":engine,"width":w,"theme":theme}
                            c=b.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
                            p=c.new_page()
                            p.set_default_timeout(5000)
                            errors=[]; bad=[]
                            p.on("pageerror",lambda e: errors.append(str(e)))
                            p.on("response",lambda r: bad.append({"status":r.status,"url":r.url}) if r.status>=400 else None)
                            try:
                                p.goto(url,wait_until="load")
                                p.evaluate("document.fonts.ready")
                                p.evaluate("(t)=>window.GBReaderPreferences.setTheme(t,{source:'chrome-qa'})",theme)
                                p.wait_for_timeout(450)
                                trigger=p.locator('[data-gill-settings-open]:visible').first
                                if not trigger.count():
                                    trigger=p.locator('.mobile-top-bar button[aria-label*="Настройки"]:visible').first
                                overlay=p.locator("#gillSettingsOverlay")
                                open_panel(p,trigger,overlay)
                                paint=panel_paint(overlay.locator(".toc-sheet"))
                                selected=overlay.locator("[data-gill-theme-btn][aria-pressed=true]").get_attribute("data-theme")
                                record(case,"settingsPaint",same(paint) and selected==theme,{**paint,"selected":selected})
                                if engine=="chromium" and w in (390,1440):
                                    p.screenshot(path=str(OUT/f"settings-{w}-{theme}.png"),animations="disabled")
                                close_panel(p,overlay,".toc-sheet__head [data-overlay-close]")
                                record(case,"settingsClose",True)
                                if w<1440:
                                    wait_mobile_part_toc_ready(p)
                                    overlay=p.locator("#partTocOverlay")
                                    trigger=p.locator("#mobPartTocBtn")
                                    open_panel(p,trigger,overlay)
                                    expect(trigger).to_have_attribute("aria-expanded","true",timeout=5000)
                                    paint=panel_paint(overlay.locator(".toc-sheet"))
                                    record(case,"partTocPaint",same(paint),paint)
                                    if engine=="chromium":
                                        p.screenshot(path=str(OUT/f"toc-{w}-{theme}.png"),animations="disabled")
                                    p.locator("#backToSeries").click()
                                    series=p.locator("#seriesTocOverlay")
                                    expect(series).to_have_attribute("aria-hidden","false",timeout=5000)
                                    p.wait_for_timeout(250)
                                    paint=panel_paint(series.locator(".toc-sheet"))
                                    record(case,"seriesTocPaint",same(paint),paint)
                                    close_panel(p,series,".toc-sheet__handle")
                                    expect(trigger).to_have_attribute("aria-expanded","false",timeout=5000)
                                    record(case,"seriesTocClose",True)
                                else:
                                    rail=p.locator(".gbs-rail")
                                    active=rail.locator(".gbs2-toc a.gbs2-active").first
                                    paint=active.evaluate("""e=>{let s=getComputedStyle(e),p=document.createElement('i');p.style.backgroundColor='var(--cantus-rail-active)';e.append(p);let bg=getComputedStyle(p).backgroundColor;p.remove();return {bg:s.backgroundColor,expected:bg,shadow:s.boxShadow}}""")
                                    record(case,"railPaint",paint["bg"]==paint["expected"] and paint["shadow"]=="none" and rail.evaluate("e=>getComputedStyle(e).boxShadow")=="none",paint)
                                    fold=p.locator("[data-reader-rail-toggle]:visible").first
                                    expect(fold).to_have_attribute("aria-expanded","true")
                                    fold.click()
                                    expect(fold).to_have_attribute("aria-expanded","false")
                                    fold.click()
                                    expect(fold).to_have_attribute("aria-expanded","true")
                                    record(case,"railToggle",p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
                                record(case,"flatCentralPlane",p.locator(".page-wrap").evaluate("""e=>{let s=getComputedStyle(e);return s.boxShadow==='none'&&s.backgroundImage==='none'&&s.backgroundColor==='rgba(0, 0, 0, 0)'}"""))
                            except Exception as exc:
                                record(case,"interactionException",False,str(exc))
                                try: p.screenshot(path=str(OUT/f"failure-{engine}-{w}-{theme}.png"),animations="disabled")
                                except Exception: pass
                            finally:
                                # Keep missing production-only resources visible. They do
                                # not disappear from the report or turn into a PASS.
                                record(case,"runtimeResources",not errors and not bad,{"errors":errors,"bad":bad})
                                c.close()
                finally:
                    b.close()
    except Exception:
        report["fatal"]=traceback.format_exc()
        raise
    finally:
        server.terminate()
        try:server.wait(timeout=10)
        except subprocess.TimeoutExpired:server.kill();server.wait()
        save()
print("REPORT",report["passed"],report["total"],str(OUT),flush=True)
sys.exit(1 if report.get("fatal") or report["passed"] != report["total"] or not report["total"] else 0)
