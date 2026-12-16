"""Verify the staged CANTUS paper on the native Reader; no source mutations."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,subprocess,socket,time,urllib.request,json,sys
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv)!=4:
    raise SystemExit("Usage: python verify-paper.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXECUTABLE")
R=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
NODE=Path(sys.argv[3]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=R,text=True).strip()=="7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f"
assert (R/"src/pages/music-native-preview/iustin/series-cantus.css").is_file()
with socket.socket() as sock:sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
url=f"http://127.0.0.1:{port}/music-native-preview/iustin/"
env=os.environ.copy();env["ASTRO_TELEMETRY_DISABLED"]="1";env["PATH"]=str(NODE.parent)+os.pathsep+env["PATH"]
results=[]
with (OUT/"astro.log").open("w",encoding="utf-8") as f:
    server=subprocess.Popen([str(NODE),"node_modules/astro/bin/astro.mjs","dev","--config","astro.music-preview.config.mjs","--force","--host","127.0.0.1","--port",str(port)],cwd=R,env=env,stdout=f,stderr=subprocess.STDOUT)
    try:
        for i in range(45):
            if server.poll() is not None:raise RuntimeError("Astro exited")
            try:
                if urllib.request.urlopen(url,timeout=2).status==200:break
            except Exception:time.sleep(1)
        else:raise RuntimeError("no HTTP 200")
        print("HTTP 200",flush=True)
        with sync_playwright() as pw:
            for engine in ["chromium","webkit"]:
                b=getattr(pw,engine).launch()
                for w in [320,390,768,834,1024,1440,1920]:
                    c=b.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
                    p=c.new_page();err=[];bad=[]
                    p.on("pageerror",lambda e:err.append(str(e)))
                    p.on("response",lambda r:bad.append([r.status,r.url]) if r.status>=400 else None)
                    p.goto(url,wait_until="load")
                    p.evaluate("document.fonts.ready")
                    order=p.evaluate("""() => {let h=document.querySelector('h1'), f=document.querySelector('.cantus-cover'), i=f.querySelector('img');return !!(h.compareDocumentPosition(f)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!f.querySelector('figcaption')&&i.naturalWidth===Number(i.getAttribute('width'))&&i.naturalHeight===Number(i.getAttribute('height'))&&!f.querySelector('.cantus-cover-plate')}""")
                    results.append({"engine":engine,"width":w,"editorialOrder":True,"pass":order})
                    if not order:print("FAIL editorial order/intrinsic dimensions",engine,w,flush=True)
                    for theme_name in ["light","sepia","dark"]:
                        p.evaluate("(t)=>window.GBReaderPreferences.setTheme(t,{source:'paper-qa'})",theme_name)
                        p.wait_for_timeout(450)
                        s=p.evaluate("""() => {let e=document.querySelector('.gbs2-world > .page-wrap'), p=document.querySelector('#article-content p'), cs=getComputedStyle(e), pc=getComputedStyle(p), prose=document.querySelector('.cantus-prose'), b=getComputedStyle(document.body), world=e.parentElement, rect=prose.getBoundingClientRect();const flat=[world,e,document.querySelector('.article-main'),prose,document.querySelector('.gbs2-head')].every(x=>{let c=getComputedStyle(x);return c.boxShadow==='none'&&c.backgroundImage==='none'&&c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.borderLeftColor==='rgba(0, 0, 0, 0)'&&c.borderRightColor==='rgba(0, 0, 0, 0)'});return {scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.getAttribute('data-reader-theme'),paper:b.backgroundColor,ink:pc.color,image:b.backgroundImage,proseImage:getComputedStyle(prose).backgroundImage,flat,shield:rect.left>=innerWidth/2-500&&rect.right<=innerWidth/2+500,engine:document.querySelector('[data-reader-engine]').getAttribute('data-reader-engine'),preview:!!window.GBMusicPreview}}""")
                        def lum(color):
                            import re
                            vals=[float(x)/255 for x in re.findall(r"[\d.]+",color)[:3]]
                            vals=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in vals]
                            return sum(a*b for a,b in zip(vals,[.2126,.7152,.0722]))
                        # Nominal contrast on the solid, shielded center; small decorative grain is separate.
                        a,d=sorted([lum(s["ink"]),lum(s["paper"])])
                        contrast=(d+.05)/(a+.05)
                        staff="data:image/svg+xml" in s["image"]
                        ok=s["scrollWidth"]<=w+1 and s["theme"]==theme_name and contrast>=4.5 and staff==(w>=1360) and s["flat"] and (not staff or s["shield"]) and s["proseImage"]=="none" and s["engine"]=="series" and not s["preview"] and not err and not bad
                        item={"engine":engine,"width":w,"theme":theme_name,"contrast":round(contrast,2),"staff":staff,"flat":s["flat"],"shield":s["shield"],"overflow":s["scrollWidth"]-w,"errors":err[:],"bad":bad[:],"pass":ok}
                        results.append(item)
                        if not ok:print("FAIL",json.dumps(item,ensure_ascii=True),s["image"][:250],flush=True)
                        if engine=="chromium" and w in [390,1440]:
                            p.evaluate("window.scrollTo(0,0)")
                            p.screenshot(path=str(OUT/f"hero-{w}-{theme_name}.png"),animations="disabled")
                            p.locator("#singing").scroll_into_view_if_needed()
                            p.evaluate("window.scrollBy(0,-100)")
                            p.screenshot(path=str(OUT/f"edition-{w}-{theme_name}.png"),animations="disabled")
                    p.evaluate("window.GBReaderPreferences.set({fontScale:1.6},{source:'paper-qa'})")
                    p.wait_for_timeout(120)
                    zoom=p.evaluate("""() => ({scale:window.GBReaderPreferences.get().fontScale,overflow:document.documentElement.scrollWidth-innerWidth,staffInProse:getComputedStyle(document.querySelector('.cantus-prose')).backgroundImage.includes('data:image/svg+xml')})""")
                    zoom["pass"]=zoom["scale"]==1.25 and zoom["overflow"]<=1 and not zoom["staffInProse"]
                    results.append({"engine":engine,"width":w,"zoom":zoom, "pass":zoom["pass"]})
                    if not zoom["pass"]:print("FAIL zoom",engine,w,zoom,flush=True)
                    # Canonical preference clamps at 125%. Independently stress the actual
                    # CSS text scaling token at 160%; never persist this test-only override.
                    stress=p.evaluate("""() => {const root=document.documentElement, text=document.querySelector('.cantus-prose > p'), size=()=>parseFloat(getComputedStyle(text).fontSize), before=size(), prior=root.style.getPropertyValue('--gb-reader-font-scale');root.style.setProperty('--gb-reader-font-scale','1.6');let after=size(),overflow=root.scrollWidth-innerWidth,staff=getComputedStyle(document.querySelector('.cantus-prose')).backgroundImage.includes('data:image/svg+xml');root.style.setProperty('--gb-reader-font-scale',prior);return {before,after,overflow,staff,pass:after>=before*1.25&&overflow<=1&&!staff}}""")
                    results.append({"engine":engine,"width":w,"textStress160":stress,"pass":stress["pass"]})
                    if not stress["pass"]:print("FAIL text stress",engine,w,stress,flush=True)
                    p.emulate_media(media="print")
                    ok=p.locator("body").evaluate("(e)=>getComputedStyle(e).backgroundImage")=="none" and p.locator(".gbs2-world > .page-wrap").evaluate("(e)=>getComputedStyle(e).backgroundImage")=="none" and p.locator(".cantus-prose").evaluate("(e)=>getComputedStyle(e).backgroundImage")=="none"
                    results.append({"engine":engine,"width":w,"print":True,"pass":ok})
                    c.close()
                b.close()
        print("REPORT",sum(x["pass"] for x in results),len(results),str(OUT),flush=True)
        (OUT/"report.json").write_text(json.dumps(results,indent=2),encoding="utf-8")
        if not all(x["pass"] for x in results):sys.exit(1)
    finally:
        server.terminate()
        try:server.wait(timeout=10)
        except subprocess.TimeoutExpired:server.kill();server.wait()
