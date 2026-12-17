"""Check actual archive navigation and link hit targets against sticky/floating chrome."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import hashlib,json,sys
root,out=map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=False)
path=root/'public/music-worship-arena/music/psalms/index.html'
ids=('archive-bay-1640','archive-olney-1779')
rows=[]
def record(**kw):
    rows.append(kw)
    (out/'report.json').write_text(json.dumps({'html_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'css_sha256':hashlib.sha256((path.parent/'css/main.css').read_bytes()).hexdigest(),'total':len(rows),'passed':sum(x['passed'] for x in rows),'results':rows},indent=2)+'\n',encoding='utf-8')
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'public'))) as server:
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    base=f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            for engine in ('chromium','webkit'):
                browser=getattr(pw,engine).launch()
                for w,h in ((320,568),(390,844),(1440,900)):
                    c=browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
                    p=c.new_page()
                    p.goto(base+'/music-worship-arena/music/psalms/index.html',wait_until='load')
                    for theme in ('light','dark','sepia'):
                        p.locator('#editionTheme').select_option(theme)
                        expect(p.locator('html')).to_have_attribute('data-reader-theme',theme)
                        for ident in ids:
                            card=p.locator('#'+ident);link=card.locator('a')
                            card.evaluate("(e)=>e.scrollIntoView({block:'start',behavior:'instant'})")
                            p.wait_for_timeout(100)
                            top=card.evaluate("""e=>({card:e.getBoundingClientRect().top,nav:document.querySelector('.m-nav').getBoundingClientRect().bottom})""")
                            record(engine=engine,width=w,theme=theme,id=ident,check='heading not obscured after anchor navigation',passed=top['card']>=top['nav']-1,geometry=top)
                            link.focus()
                            link.evaluate("(e)=>e.scrollIntoView({block:'end',behavior:'instant'})")
                            p.wait_for_timeout(100)
                            hit=link.evaluate("""e=>{const rs=Array.from(e.getClientRects());let samples=[];for(const r of rs){for(const x of [r.left+2,(r.left+r.right)/2,r.right-2]){let y=(r.top+r.bottom)/2;let n=document.elementFromPoint(x,y);samples.push({x,y,hit:!!n&&e.contains(n),tag:n?.className||n?.tagName||null});}}return {samples,focus:document.activeElement===e};}""")
                            record(engine=engine,width=w,theme=theme,id=ident,check='focused link unobstructed at end of viewport',passed=hit['focus'] and all(x['hit'] for x in hit['samples']),geometry=hit)
                            if engine=='chromium' and (w,theme) in ((320,'light'),(390,'dark'),(1440,'sepia')):
                                p.screenshot(path=str(out/f'{w}-{theme}-{ident}.png'))
                    c.close()
                browser.close()
    finally:server.shutdown();thread.join(timeout=5)
print('REPORT',sum(x['passed'] for x in rows),len(rows),flush=True)
sys.exit(0 if len(rows)==72 and all(x['passed'] for x in rows) else 1)
