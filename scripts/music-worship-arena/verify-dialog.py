"""Browser proof of the canonical lightbox lifecycle on disposable staged MAIN."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import json, sys

root, out = map(Path, sys.argv[1:])
out.mkdir(parents=True, exist_ok=False)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
rows = []
def record(engine, width, check, ok, **details):
    rows.append(dict(engine=engine, width=width, check=check, **details, passed=bool(ok)))
with ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet,directory=str(root/"public"))) as server:
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as pw:
            for engine in ("chromium","webkit"):
                b=getattr(pw,engine).launch()
                for w in (390,1440):
                    c=b.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
                    page=c.new_page();errors=[];bad=[]
                    page.on("pageerror",lambda e: errors.append(str(e)))
                    page.on("response",lambda r: bad.append(r.url) if r.status>=400 else None)
                    page.goto(f"http://127.0.0.1:{server.server_port}/music-worship-arena/music/psalms/index.html")
                    trigger=page.locator(".plate img, .song-card img, .medallion img").first
                    trigger.scroll_into_view_if_needed();trigger.focus()
                    before=page.evaluate("window.scrollY")
                    trigger.press("Enter")
                    page.wait_for_timeout(250)
                    state=page.evaluate("""()=>({open:OverlayRuntime.isOpen('music-preview-dialog'), size:OverlayRuntime.size(), focus:document.activeElement?.className, inert:document.querySelectorAll('body > [inert]').length, locked:document.documentElement.hasAttribute('data-scroll-locked')})""")
                    record(engine,w,"single canonical owner and focus",state["open"] and state["size"]==1 and state["focus"]=="lb-close" and state["inert"]>0,state=state)
                    page.keyboard.press("Tab")
                    record(engine,w,"tab remains in dialog",page.evaluate("!!document.activeElement.closest('.lb')"))
                    page.screenshot(path=str(out/f"{engine}-{w}-open.png"))
                    page.keyboard.press("Escape");page.wait_for_timeout(250)
                    state=page.evaluate("""()=>({size:OverlayRuntime.size(), hidden:document.querySelector('.lb').hidden,focus:document.activeElement?.tagName,scroll:window.scrollY,inert:[...document.querySelectorAll('body > [inert]')].map(x=>x.className),locked:document.documentElement.hasAttribute('data-scroll-locked')})""")
                    record(engine,w,"escape releases owner and restores opener",state["size"]==0 and state["hidden"] and state["focus"]=="IMG" and not state["locked"] and abs(state["scroll"]-before)<=2,state=state)
                    trigger.press("Enter");page.wait_for_timeout(100)
                    page.locator(".lb-close").click();page.wait_for_timeout(150)
                    record(engine,w,"close button releases owner",page.evaluate("OverlayRuntime.size()===0 && document.querySelector('.lb').hidden"))
                    trigger.press("Enter");page.wait_for_timeout(100)
                    page.evaluate("OverlayRuntime.forceRecover('pagehide')")
                    record(engine,w,"recovery clears visual state",page.evaluate("OverlayRuntime.size()===0 && document.querySelector('.lb').hidden"))
                    record(engine,w,"runtime resources",not errors and not bad,errors=errors,bad=bad)
                    c.close()
                b.close()
    finally: server.shutdown();thread.join()
(out/"report.json").write_text(json.dumps(rows,indent=2),encoding="utf-8")
print("REPORT",sum(x["passed"] for x in rows),len(rows))
for row in rows:
    if not row["passed"]: print(json.dumps(row))
sys.exit(0 if rows and all(x["passed"] for x in rows) else 1)
