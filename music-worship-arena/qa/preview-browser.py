"""Independent, repeatable Arena browser QA; no production writes."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import json, sys, os, tempfile, subprocess

ROOT = Path(__file__).resolve().parents[2]
if not (ROOT / "music-worship-arena/music/history/iustin.html").is_file():
    raise SystemExit("Historical legacy-only proof retired in W17; reproduce at W16 0a0a0627, or use native-preview/verify.py and verify-navigation.py on current source.")
SHA = subprocess.check_output(["git","rev-parse","HEAD"], cwd=ROOT, text=True).strip()
OUT = Path(os.environ.get("GB_MUSIC_EVIDENCE", str(Path(tempfile.gettempdir())/("GBMusic_"+SHA[:8]+"_evidence"))))
OUT.mkdir(parents=True, exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
server = ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
BASE=f"http://127.0.0.1:{server.server_port}/music-worship-arena/music/"
PAGES={"home":"index.html","psalms":"psalms/index.html","ot":"ot/index.html","iustin":"history/iustin.html"}
results=[]
def record(name,passed,detail=None):
    item={"test":name,"pass":bool(passed)}
    if detail is not None:item["detail"]=detail
    results.append(item)
    if not passed: print(json.dumps(item,ensure_ascii=True),flush=True)
def page_context(browser,w,h=900,js=True,theme="light",motion="reduce"):
    context=browser.new_context(viewport={"width":w,"height":h},java_script_enabled=js,color_scheme=theme,reduced_motion=motion)
    page=context.new_page()
    errs=[];bad=[]
    page.on("pageerror",lambda e:errs.append(str(e)))
    page.on("console",lambda msg:errs.append("console: "+msg.text) if msg.type=="error" else None)
    page.on("response",lambda r:bad.append([r.status,r.url]) if r.status>=400 else None)
    return context,page,errs,bad
def goto(page,url):
    page.goto(url,wait_until="load",timeout=20000)
    if page.evaluate("!!document.fonts"): page.evaluate("document.fonts.ready")
def geometry(page):
    return page.evaluate("""() => ({vw:innerWidth, doc:document.documentElement.scrollWidth, body:document.body.scrollWidth, h1:document.querySelectorAll('h1').length, images:[...document.images].filter(i=>i.getAttribute('src')&&i.complete&&i.naturalWidth===0).map(i=>i.src)})""")
try:
 with sync_playwright() as pw:
    for engine in ["chromium","webkit"]:
        try: browser=getattr(pw,engine).launch(headless=True)
        except Exception as e:
            record(engine+"/launch",False,str(e));continue
        for w in [320,390,768,834,1024,1440,1920]:
            context,page,errors,bad=page_context(browser,w)
            for name,route in PAGES.items():
                errors.clear();bad.clear()
                try:
                    goto(page,BASE+route);g=geometry(page)
                    record(f"{engine}/{w}/{name}/layout",g["doc"]<=w+1 and g["body"]<=w+1 and g["h1"]==1 and not g["images"] and not errors and not bad,{"geometry":g,"errors":errors[:],"bad":bad[:]})
                    if engine=="chromium" and w in [320,390,1440]:
                        page.screenshot(path=str(OUT/f"{engine}-{w}-{name}-light.png"),animations="disabled")
                    if name=="iustin":
                        record(f"{engine}/{w}/{name}/editorial-cover",page.locator(".gbs2-hero figcaption").count()==1 and page.locator(".gbs2-hero-plate").count()==0 and page.locator("h1").evaluate("(el)=>el.getBoundingClientRect().top < document.querySelector('.gbs2-hero').getBoundingClientRect().top"))
                    if name=="psalms":
                        record(f"{engine}/{w}/{name}/edition-identity"," ".join(page.locator("h1").inner_text().split())=="Псалтирь и псалмопение")
                        record(f"{engine}/{w}/{name}/cadence",page.locator(".ornament-row .ornament-cadence").is_visible() and page.locator(".ornament-row svg").count()==0)
                    if name=="ot":
                        record(f"{engine}/{w}/{name}/art-ratio",page.locator(".o-hero__art img").evaluate("(el)=>{const r=el.getBoundingClientRect(); return Math.abs(r.width/r.height-4/3)<0.02}"))
                    skip=page.locator(".skip-link")
                    hidden=skip.evaluate("(el)=>el.getBoundingClientRect().bottom<=0")
                    page.keyboard.press("Tab")
                    shown=skip.evaluate("(el)=>{const r=el.getBoundingClientRect();return el===document.activeElement && r.top>=0 && r.bottom<=innerHeight}")
                    page.keyboard.press("Enter")
                    reached=page.locator("#main").evaluate("(el)=>el===document.activeElement && location.hash==='#main'")
                    record(f"{engine}/{w}/{name}/keyboard-bypass",hidden and shown and reached,{"hidden":hidden,"shown":shown,"reached":reached})
                except Exception as e: record(f"{engine}/{w}/{name}/layout",False,str(e))
            context.close()
        # W02: full dark/sepia geometry plus actual shared selector navigation.
        for mode in ["dark","sepia"]:
            for w in [320,390,768,834,1024,1440,1920]:
                context,page,errors,bad=page_context(browser,w)
                try:
                    goto(page,BASE+"index.html")
                    page.locator("#editionTheme").select_option(mode)
                    for name,route in PAGES.items():
                        errors.clear();bad.clear()
                        goto(page,BASE+route);g=geometry(page)
                        attr="data-music-theme" if name=="iustin" else "data-theme"
                        active=page.locator("html").get_attribute(attr)
                        record(f"{engine}/{mode}/{w}/{name}/theme-layout",active==mode and g["doc"]<=w+1 and g["body"]<=w+1 and not g["images"] and not errors and not bad,{"active":active,"geometry":g,"errors":errors[:],"bad":bad[:]})
                        if name!="iustin":
                            record(f"{engine}/{mode}/{w}/{name}/theme-selector",page.locator("#editionTheme").is_visible() and page.locator("#editionTheme").input_value()==mode)
                        if engine=="chromium" and w in [390,1440]:
                            page.screenshot(path=str(OUT/f"w02-{w}-{name}-{mode}.png"),animations="disabled")
                    goto(page,BASE+"psalms/index.html")
                    page.locator("#editionTheme").select_option("light")
                    goto(page,BASE+"ot/index.html")
                    record(f"{engine}/{mode}/{w}/psalms-to-ot-day",page.locator("html").get_attribute("data-theme")=="light")
                except Exception as e:record(f"{engine}/{mode}/{w}/theme-layout",False,str(e))
                context.close()
        for w in [320,390,1440]:
            context,page,errors,bad=page_context(browser,w)
            try:
                goto(page,BASE+"history/iustin.html")
                if w<1360:
                    page.locator("#mAa").click()
                else:
                    page.locator('.gbs-rail [data-open-settings]').click()
                for _ in range(6):page.locator('[data-size-set="+"]').click()
                record(f"{engine}/{w}/scale-160",page.locator("#rdsSizeOut").text_content()=="160%")
                page.keyboard.press("Escape")
                g=geometry(page)
                record(f"{engine}/{w}/scale-layout",g["doc"]<=w+1 and g["body"]<=w+1,g)
                if engine=="chromium":page.screenshot(path=str(OUT/f"w02-{w}-iustin-scale.png"),animations="disabled")
            except Exception as e:record(f"{engine}/{w}/scale",False,str(e))
            context.close()
        context,page,errors,bad=page_context(browser,1440)
        try:
            goto(page,BASE+"history/iustin.html")
            rail=page.locator("#gbsRail");fold=page.locator(".gbs-rail-fold");toc=page.locator("#gbsTocToggle")
            fold.click()
            record(f"{engine}/desktop/rail-fold",fold.get_attribute("aria-expanded")=="false" and "is-folded" in rail.get_attribute("class"))
            if engine=="chromium":page.screenshot(path=str(OUT/"w02-rail-folded.png"),animations="disabled")
            fold.click()
            record(f"{engine}/desktop/rail-unfold",fold.get_attribute("aria-expanded")=="true" and "is-folded" not in rail.get_attribute("class"))
            toc.click()
            record(f"{engine}/desktop/toc-fold",toc.get_attribute("aria-expanded")=="false" and not page.locator(".gbs2-tocscroll").is_visible())
            toc.click()
            record(f"{engine}/desktop/toc-unfold",toc.get_attribute("aria-expanded")=="true" and page.locator(".gbs2-tocscroll").is_visible())
            edge=page.locator("#gbsEdge");toggle=page.locator("#gbsEdgeToggle")
            record(f"{engine}/desktop/edge-initial",edge.get_attribute("aria-hidden")=="true" and not edge.is_visible())
            toggle.click()
            page.locator("#sunday").scroll_into_view_if_needed()
            page.wait_for_timeout(200)
            active=page.locator(".gbs2-toc a[aria-current=location]").inner_text().strip()
            record(f"{engine}/desktop/toc-counter",page.locator(".gbs2-count").inner_text().replace(" ","")==page.locator(".gbs2-toc").evaluate("(el)=>{const a=[...el.querySelectorAll('a[href^=\"#\"]')];return (a.findIndex(x=>x.getAttribute('aria-current')==='location')+1)+'/'+a.length}"))
            record(f"{engine}/desktop/edge-clearance",edge.evaluate("(el)=>el.getBoundingClientRect().left>=document.querySelector('.gbs2-hero').getBoundingClientRect().right+4"))
            record(f"{engine}/desktop/edge-progress",edge.is_visible() and edge.get_attribute("aria-hidden")=="false" and page.locator("#gbsEdgeSection").inner_text().strip()==active and page.locator("#gbsEdgeProgress").inner_text()=="Прочитано "+page.locator("#gbs2Pct").inner_text() and page.locator("#gbs2Pct").inner_text()!="0%")
            if engine=="chromium":page.screenshot(path=str(OUT/"w02-edge-open.png"),animations="disabled")
            toggle.click()
            record(f"{engine}/desktop/edge-close",not edge.is_visible() and edge.get_attribute("aria-hidden")=="true")
            page.set_viewport_size({"width":1360,"height":900})
            toggle.click()
            record(f"{engine}/desktop/edge-1360-clearance",edge.evaluate("(el)=>el.getBoundingClientRect().left>=document.querySelector('.gbs2-hero').getBoundingClientRect().right+4"))
            toggle.click()
            record(f"{engine}/desktop/errors",not errors and not bad,{"errors":errors,"bad":bad})
        except Exception as e:record(f"{engine}/desktop/reader",False,str(e))
        context.close()
        # W03 — real edition navigation and native disclosure (including no JS).
        for w in [320,390,1440]:
            for js in [True,False]:
                context,page,errors,bad=page_context(browser,w,js=js)
                try:
                    goto(page,BASE+"psalms/index.html")
                    rows=page.locator(".toc-table a.toc-row")
                    targets=rows.evaluate_all("(els)=>els.map(e=>e.getAttribute('href'))")
                    record(f"{engine}/{w}/{js}/edition-index",targets==["#tony","#knigi","#anatomiya","#hronika","#istochniki","#gimny","#russian-hymnody","#authors","#audio","#statya"])
                    for i,target in enumerate(targets):
                        rows.nth(i).click()
                        record(f"{engine}/{w}/{js}/index-{target}",page.evaluate("location.hash")==target and page.locator(target).evaluate("(el)=>{const r=el.getBoundingClientRect();return r.top>=-1 && r.top<innerHeight}"))
                    details=page.locator(".x-disclosure")
                    record(f"{engine}/{w}/{js}/disclosure-count",details.count()==8)
                    for i in [0,4]:
                        d=details.nth(i);summary=d.locator("summary")
                        summary.scroll_into_view_if_needed();summary.focus();page.keyboard.press("Enter")
                        record(f"{engine}/{w}/{js}/disclosure-{i}-open",d.evaluate("(el)=>el.open") and d.locator(".x-extra").is_visible())
                        page.keyboard.press("Space")
                        record(f"{engine}/{w}/{js}/disclosure-{i}-close",not d.evaluate("(el)=>el.open") and not d.locator(".x-extra").is_visible())
                    page.locator(".entry-link").click()
                    page.wait_for_url("**/music-native-preview/iustin/#sources",timeout=8000)
                    record(f"{engine}/{w}/{js}/source-link",page.evaluate("location.hash")=="#sources" and page.locator("#sources").count()==1)
                    goto(page,BASE+"index.html")
                    statuses=page.locator(".h-row__go")
                    record(f"{engine}/{w}/{js}/catalog-status",statuses.count()==11 and all(statuses.nth(i).is_visible() for i in range(11)) and page.locator("a.h-row__link").count()==7 and page.locator(".h-row--soon").count()==4)
                    record(f"{engine}/{w}/{js}/w03-errors",not errors and not bad,{"errors":errors,"bad":bad})
                except Exception as e: record(f"{engine}/{w}/{js}/w03",False,str(e))
                context.close()
        # W04: chronology is one semantic table, visually reflowed at narrow widths.
        for mode,js in [("light",True),("sepia",True),("dark",True),("light",False)]:
            for w in [320,390,768,834,1024,1440,1920]:
                context,page,errors,bad=page_context(browser,w,js=js)
                try:
                    goto(page,BASE+"psalms/index.html")
                    if js:page.locator("#editionTheme").select_option(mode)
                    data=page.locator(".chronicle").evaluate("""(table)=>{
                        const r=table.getBoundingClientRect();
                        const rows=[...table.querySelectorAll('tbody tr')];
                        const cells=[...table.querySelectorAll('tbody td')];
                        const box=e=>e.getBoundingClientRect();
                        const within=cells.every(e=>box(e).left>=r.left-1&&box(e).right<=r.right+1&&box(e).width>0);
                        const headers=cells.every(e=>document.getElementById(e.getAttribute('headers'))?.getAttribute('scope')==='col');
                        const mobile=rows.every(row=>{const [a,b,c]=[...row.cells].map(box);return a.bottom<=b.top+1&&b.bottom<=c.top+1});
                        const desktop=rows.every(row=>{const [a,b,c]=[...row.cells].map(box);return a.right<=b.left+1&&b.right<=c.left+1});
                        return {rows:rows.length,cells:cells.length,within,headers,mobile,desktop,role:table.getAttribute('role'),width:table.scrollWidth,client:table.clientWidth};
                    }""")
                    record(f"{engine}/{w}/{mode}/{js}/chronicle-semantics",data["rows"]==9 and data["cells"]==27 and data["headers"] and data["role"]=="table",data)
                    record(f"{engine}/{w}/{mode}/{js}/chronicle-reflow",data["within"] and data["width"]<=data["client"]+1 and (data["mobile"] if w<=720 else data["desktop"]),data)
                    contrast=page.evaluate("""()=>{
                        const lum=s=>{const c=s.match(/[0-9.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
                        const ratio=(fg,bg)=>{const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
                        const check=(sel,back)=>{const el=document.querySelector(sel);let b=back?document.querySelector(back):el;while(b&&getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)')b=b.parentElement;return ratio(getComputedStyle(el).color,getComputedStyle(b).backgroundColor)};
                        return {source:check('.chronicle .src'),event:check('.chronicle .what span'),date:check('.chronicle .year'),hymn:check('.song .era'),meter:check('.song .meter')};
                    }""")
                    record(f"{engine}/{w}/{mode}/{js}/editorial-contrast",min(contrast.values())>=4.5,contrast)
                    scan=page.locator(".plate--facsimile img")
                    scan.scroll_into_view_if_needed()
                    scan.evaluate("(img)=>img.decode()")
                    record(f"{engine}/{w}/{mode}/{js}/archive-scan",scan.evaluate("(im)=>im.naturalWidth===1000&&im.naturalHeight===1563&&getComputedStyle(im).objectFit==='contain'") and page.locator('.archive-links a[href="https://doi.org/10.3931/e-rara-5796"]').count()==1)
                    if js and w in [390,1440]:
                        scan.click()
                        record(f"{engine}/{w}/{mode}/archive-lightbox",page.locator(".lb").is_visible() and page.locator(".lb img").evaluate("(im)=>im.decode().then(()=>im.naturalWidth===1000&&im.naturalHeight===1563)") and "BGE Cth 2188" in page.locator(".lb figcaption").inner_text())
                        page.keyboard.press("Escape")
                        record(f"{engine}/{w}/{mode}/archive-close",not page.locator(".lb").is_visible() and scan.evaluate("(im)=>im===document.activeElement"))
                    record(f"{engine}/{w}/{mode}/{js}/chronicle-errors",not errors and not bad,{"errors":errors,"bad":bad})
                    if engine=="chromium" and js and w in [390,1440]:
                        page.locator("#hronika").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w04-{w}-{mode}-chronicle.png"),animations="disabled")
                        page.locator("#gimny").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w04-{w}-{mode}-hymns.png"),animations="disabled")
                except Exception as e:record(f"{engine}/{w}/{mode}/{js}/w04",False,str(e))
                context.close()
        # W05: sourced hymn cards and honest author/archival presentation.
        for mode,js in [("light",True),("sepia",True),("dark",True),("light",False)]:
            for w in [320,390,1440,1920]:
                context,page,errors,bad=page_context(browser,w,js=js)
                try:
                    goto(page,BASE+"psalms/index.html")
                    if js:page.locator("#editionTheme").select_option(mode)
                    songs=page.locator(".song")
                    record(f"{engine}/{w}/{mode}/{js}/hymn-language",songs.count()==4 and songs.locator(".frag [lang]").evaluate_all("(els)=>els.map(e=>e.lang)")==["la","de","en","en"])
                    for i in [1,2,3]:
                        d=songs.nth(i).locator("details");d.locator("summary").click()
                        record(f"{engine}/{w}/{mode}/{js}/hymn-reference-{i}",d.evaluate("(el)=>el.open") and d.locator(".src a").count()>0 and d.locator(".src a").first.is_visible())
                    record(f"{engine}/{w}/{mode}/{js}/author-signs",page.locator(".medallion .author-sign[aria-hidden=true]").count()==4 and page.locator(".medallion svg[role=img]").count()==0 and page.locator(".author-role").count()==4)
                    record(f"{engine}/{w}/{mode}/{js}/archive-link",page.locator('.archive-reference a[href="https://www.e-codices.unifr.ch/en/list/one/csg/0359"]').is_visible() and page.locator(".archive-reference img").count()==0)
                    g=geometry(page)
                    record(f"{engine}/{w}/{mode}/{js}/hymn-layout",g["doc"]<=w+1 and g["body"]<=w+1 and not g["images"] and not errors and not bad,g)
                    if engine=="chromium" and js and w in [390,1440]:
                        page.locator("#gimny").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w05-{w}-{mode}-hymns.png"),animations="disabled")
                        page.locator(".medallions").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w05-{w}-{mode}-authors.png"),animations="disabled")
                        page.locator(".archive-reference").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w05-{w}-{mode}-archive.png"),animations="disabled")
                except Exception as e:record(f"{engine}/{w}/{mode}/{js}/w05",False,str(e))
                context.close()
        # W06: sourced tone register and honest audio research programme.
        for mode,js in [("light",True),("sepia",True),("dark",True),("light",False)]:
            for w in [320,390,1440,1920]:
                context,page,errors,bad=page_context(browser,w,js=js)
                try:
                    goto(page,BASE+"psalms/index.html")
                    if js:page.locator("#editionTheme").select_option(mode)
                    register=page.locator(".tone-register .tone-entry")
                    record(f"{engine}/{w}/{mode}/{js}/tone-register",register.count()==8 and page.locator(".tone-structure > div").count()==5 and page.locator("#tony svg").count()==0)
                    record(f"{engine}/{w}/{mode}/{js}/tone-number-clearance",register.evaluate_all("""els=>els.every(e=>{const r=document.createRange(),n=e.querySelector('.tone-number'),t=e.querySelector('.tone-recitation');r.selectNodeContents(n);const a=r.getBoundingClientRect();r.selectNodeContents(t);const b=r.getBoundingClientRect();return b.left-a.right>=8})"""))
                    expected=["фа — соль — ля","до — ре — фа","соль — ля — до","ля — соль — ля","фа — ля — до","фа — соль — ля","до — си — до — ре","соль — ля — до"]
                    for i,notes in enumerate(expected):
                        d=register.nth(i);summary=d.locator("summary")
                        summary.scroll_into_view_if_needed();summary.focus();page.keyboard.press("Enter")
                        record(f"{engine}/{w}/{mode}/{js}/tone-{i+1}",d.evaluate("(el)=>el.open") and d.locator(".tone-notes").inner_text()==notes and d.locator(".tone-entry-body").is_visible())
                        page.keyboard.press("Space")
                        record(f"{engine}/{w}/{mode}/{js}/tone-{i+1}-close",not d.evaluate("(el)=>el.open") and not d.locator(".tone-entry-body").is_visible())
                    record(f"{engine}/{w}/{mode}/{js}/tone-sources",page.locator(".tone-source a").count()==2)
                    topics=page.locator(".audio-plan .audio-topic")
                    record(f"{engine}/{w}/{mode}/{js}/audio-honesty",topics.count()==3 and page.locator("#audio :is(audio,video,button,svg)").count()==0 and topics.locator("a[href]").count()==3)
                    g=geometry(page)
                    record(f"{engine}/{w}/{mode}/{js}/tone-audio-layout",g["doc"]<=w+1 and g["body"]<=w+1 and not g["images"] and not errors and not bad,g)
                    if engine=="chromium" and js and w in [390,1440]:
                        register.first.locator("summary").click()
                        page.locator("#tony").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w06-{w}-{mode}-tones.png"),animations="disabled")
                        page.locator(".tone-register").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w06-{w}-{mode}-register.png"),animations="disabled")
                        page.locator("#audio").evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w06-{w}-{mode}-audio.png"),animations="disabled")
                except Exception as e:record(f"{engine}/{w}/{mode}/{js}/w06",False,str(e))
                context.close()
        # W07: bibliography and real navigation, without changing the route registry.
        for mode,js in [("light",True),("sepia",True),("dark",True),("light",False)]:
            for w in [320,390,1440,1920]:
                context,page,errors,bad=page_context(browser,w,js=js)
                try:
                    goto(page,BASE+"index.html")
                    if js:page.locator("#editionTheme").select_option(mode)
                    record(f"{engine}/{w}/{mode}/{js}/gusli-home-date","«Гусли» (1902)" in page.locator("body").inner_text() and "«Гусли» (1883)" not in page.locator("body").inner_text())
                    page.locator(".h-research-note a").click()
                    page.wait_for_url("**/psalms/index.html#russian-hymnody",timeout=8000)
                    section=page.locator("#russian-hymnody")
                    record(f"{engine}/{w}/{mode}/{js}/russian-entry",section.is_visible() and page.evaluate("location.hash")=="#russian-hymnody")
                    records=section.locator(".russian-record")
                    record(f"{engine}/{w}/{mode}/{js}/russian-dates",records.count()==3 and records.locator(".russian-year").all_inner_texts()==["1902","1923","1928"])
                    record(f"{engine}/{w}/{mode}/{js}/russian-sources",records.locator("a[href]").evaluate_all("(a)=>a.map(e=>e.getAttribute('href'))")==["https://azbyka.org/otechnik/pravoslavnye-zhurnaly/missionerskoe-obozrenie-1903-g-1-polugodie/9_18","https://search.rsl.ru/ru/record/01009808197","https://search.rsl.ru/ru/record/01008995379"])
                    record(f"{engine}/{w}/{mode}/{js}/russian-shelfmarks",section.locator(".russian-shelfmark").all_inner_texts()==["Шифр РГБ: RZ С/А-4100","Шифр РГБ: MZ МЗ 189/1345"])
                    record(f"{engine}/{w}/{mode}/{js}/russian-honesty",section.locator("img,svg,button,audio,video").count()==0 and "не полный каталог" in section.inner_text())
                    record(f"{engine}/{w}/{mode}/{js}/russian-reflow",records.evaluate_all("(els)=>els.every(e=>{const r=e.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1})"))
                    record(f"{engine}/{w}/{mode}/{js}/gusli-chronology",page.locator(".chronicle tbody tr").last.locator(".year").inner_text()=="1902" and page.locator("#hronika .head-row").inner_text().find("II–XX")>=0 and page.locator("#hronika a[href='#russian-hymnody']").count()==1)
                    page.locator("#audio a[href='#russian-hymnody']").click()
                    record(f"{engine}/{w}/{mode}/{js}/russian-audio-link",page.evaluate("location.hash")=="#russian-hymnody" and section.is_visible())
                    g=geometry(page)
                    record(f"{engine}/{w}/{mode}/{js}/russian-layout",g["doc"]<=w+1 and g["body"]<=w+1 and not g["images"] and not errors and not bad,g)
                    if engine=="chromium" and js and w in [390,1440]:
                        section.evaluate("(e)=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)")
                        page.screenshot(path=str(OUT/f"w07-{w}-{mode}-russian.png"),animations="disabled")
                except Exception as e:record(f"{engine}/{w}/{mode}/{js}/w07",False,str(e))
                context.close()
        for theme in ["dark","light"]:
            context,page,errors,bad=page_context(browser,390,theme=theme)
            try:
                goto(page,BASE+"history/iustin.html")
                record(f"{engine}/{theme}/initial-theme",page.locator("html").get_attribute("data-music-theme")==theme)
                trigger=page.locator("#mToc"); trigger.click();dlg=page.locator("#gbsSheet")
                record(f"{engine}/{theme}/toc-open",dlg.is_visible() and dlg.get_attribute("aria-hidden")=="false" and trigger.get_attribute("aria-expanded")=="true")
                record(f"{engine}/{theme}/focus-in-modal",dlg.evaluate("(el)=>el.contains(document.activeElement)"))
                page.keyboard.press("Shift+Tab")
                record(f"{engine}/{theme}/trap-tab",dlg.evaluate("(el)=>el.contains(document.activeElement)"))
                page.keyboard.press("Escape")
                record(f"{engine}/{theme}/close-focus",not dlg.is_visible() and trigger.evaluate("(el)=>el===document.activeElement") and trigger.get_attribute("aria-expanded")=="false")
                page.locator("#mAa").click()
                page.locator('[data-theme-set="sepia"]').click();page.locator('[data-size-set="+"]').click();page.keyboard.press("Escape")
                record(f"{engine}/{theme}/sepia-scale",page.locator("html").get_attribute("data-music-theme")=="sepia" and page.locator("#rdsSizeOut").text_content()=="110%")
                goto(page,BASE+"psalms/index.html")
                record(f"{engine}/{theme}/cross-page-theme",page.locator("html").get_attribute("data-theme")=="sepia")
                im=page.locator(".plate img").first;im.scroll_into_view_if_needed();im.click()
                lb=page.locator(".lb")
                record(f"{engine}/{theme}/lightbox-open",lb.is_visible() and lb.evaluate("(el)=>el.contains(document.activeElement)"))
                record(f"{engine}/{theme}/lightbox-resource",lb.locator("img").evaluate("(el)=>el.complete&&el.naturalWidth>0"))
                page.keyboard.press("Tab")
                record(f"{engine}/{theme}/lightbox-trap",lb.evaluate("(el)=>el.contains(document.activeElement)"))
                page.keyboard.press("Escape")
                record(f"{engine}/{theme}/lightbox-close",not lb.is_visible() and im.evaluate("(el)=>el===document.activeElement"))
                record(f"{engine}/{theme}/mobile-source-visible",page.locator(".chronicle .src").first.is_visible())
                record(f"{engine}/{theme}/interaction-errors",not errors and not bad,{"errors":errors,"bad":bad})
            except Exception as e: record(f"{engine}/{theme}/interaction",False,str(e))
            context.close()
        for w in [320,390,768,834]:
            context,page,errors,bad=page_context(browser,w,js=False)
            try:
                for name,route in PAGES.items():
                    goto(page,BASE+route);g=geometry(page)
                    v=page.locator(".d-links").is_visible() or page.locator("#dPanel").is_visible()
                    record(f"{engine}/{w}/{name}/no-js-nav",v and g["doc"]<=w+1 and g["body"]<=w+1,g)
                    if name=="iustin":record(f"{engine}/{w}/iustin/no-js-toc",page.locator(".music-fallback-toc").is_visible())
                    if name=="psalms":record(f"{engine}/{w}/psalms/no-js-site-nav",page.locator(".m-links").is_visible() or page.locator("#mobilePanel").is_visible())
            except Exception as e:record(f"{engine}/{w}/no-js",False,str(e))
            context.close()
        context,page,errors,bad=page_context(browser,1440,motion="no-preference")
        try:
            goto(page,BASE+"index.html")
            rows=page.locator('a.h-row__link[data-img="img/ot-instruments.jpg"]')
            rows.nth(0).dispatch_event("mouseenter");rows.nth(1).dispatch_event("mouseenter")
            page.wait_for_timeout(250)
            expected=rows.nth(1).evaluate("(e)=>e.querySelector('.h-row__n').textContent+' · '+e.querySelector('.h-row__t').textContent")
            record(f"{engine}/motion/hover-race",page.locator("#hPreviewCap").text_content()==expected)
            record(f"{engine}/motion/errors",not errors and not bad,{"errors":errors,"bad":bad})
        except Exception as e:record(f"{engine}/motion",False,str(e))
        context.close()
        if engine=="chromium":
            for w in [320,390,1440]:
                context,page,errors,bad=page_context(browser,w,theme="dark")
                for name in ["iustin","psalms"]:
                    goto(page,BASE+PAGES[name])
                    page.screenshot(path=str(OUT/f"{engine}-{w}-{name}-dark.png"),animations="disabled")
                context.close()
        browser.close()
finally:
 server.shutdown()
report={"sha":SHA,"total":len(results),"passed":sum(x["pass"] for x in results),"failed":sum(not x["pass"] for x in results),"results":results}
(OUT/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print("REPORT "+json.dumps({k:v for k,v in report.items() if k!="results"}),flush=True)
print("EVIDENCE "+str(OUT),flush=True)
sys.exit(1 if report["failed"] else 0)
