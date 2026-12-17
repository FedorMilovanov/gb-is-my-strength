"""Verify institutional credit, visible DOI and keyboard restoration on the real facsimile."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json, sys

root,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=False)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
rows=[]
def record(engine,w,theme,check,ok,**kw):
    rows.append(dict(engine=engine,width=w,theme=theme,check=check,passed=bool(ok),**kw))
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'public'))) as server:
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as pw:
            for engine in ('chromium','webkit'):
                b=getattr(pw,engine).launch()
                for w,h in ((320,568),(390,844),(1440,900)):
                    c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
                    p=c.new_page();errors=[];bad=[]
                    p.on('pageerror',lambda e:errors.append(str(e)))
                    p.on('response',lambda r:bad.append(r.url) if r.status>=400 else None)
                    p.goto(f'http://127.0.0.1:{server.server_port}/music-worship-arena/music/psalms/index.html',wait_until='load')
                    for theme in ('light','dark','sepia'):
                        try:
                            p.locator('#editionTheme').select_option(theme)
                            expect(p.locator('html')).to_have_attribute('data-reader-theme',theme,timeout=5000)
                            img=p.locator('#archive-geneva-1562 .plate--facsimile img');img.scroll_into_view_if_needed();img.focus()
                            img.press('Enter')
                            lb=p.locator('.lb');expect(lb).to_be_visible(timeout=5000)
                            p.wait_for_function("document.querySelector('.lb img').naturalWidth===1000")
                            expect(p.locator('.lb-close')).to_be_focused(timeout=5000)
                            state=p.evaluate("""()=>{let q=s=>document.querySelector(s),box=e=>{let r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};let i=q('.lb img'),c=q('.lb figcaption'),a=q('.lb-source'),b=q('.lb-close'),credit=q('#archive-geneva-1562 .imprint').textContent;return {credit:q('.lb-credit').textContent,expected:credit,source:a.href,sourceVisible:!a.hidden,theme:document.documentElement.dataset.readerTheme,image:box(i),caption:box(c),button:box(b),link:box(a),natural:[i.naturalWidth,i.naturalHeight],viewport:[innerWidth,innerHeight],focus:document.activeElement.className}}""")
                            record(engine,w,theme,'complete institutional credit and canonical DOI',state['expected'].strip() == state['credit'] and state['credit'].count('BGE Cth 2188 BGE Bb 1940') == 1 and 'Public Domain Mark' in state['credit'] and 'BGE Cth 2188 BGE Bb 1940' in state['credit'] and state['source']=='https://doi.org/10.3931/e-rara-5796' and state['sourceVisible'],state=state)
                            W,H=state['viewport'];inside=lambda r:r['x']>=-1 and r['y']>=-1 and r['right']<=W+1 and r['bottom']<=H+1 and r['width']>0 and r['height']>0
                            record(engine,w,theme,'image credit source and close button fit viewport',all(inside(state[k]) for k in ('image','caption','button','link')) and state['image']['bottom']<=state['caption']['y']+1 and state['natural']==[1000,1563] and state['image']['height'] > state['caption']['height'] and (w != 320 or state['image']['height'] >= 260),state=state)
                            p.keyboard.press('Tab')
                            record(engine,w,theme,'source link reachable and focus trapped',p.evaluate("document.activeElement.className==='lb-source'"),actualFocus=p.evaluate("document.activeElement.outerHTML.slice(0,200)"))
                            p.screenshot(path=str(out/f'{engine}-{w}-{theme}-archive.png'))
                            p.keyboard.press('Escape');expect(lb).to_be_hidden()
                            expect(img).to_be_focused(timeout=5000)
                            record(engine,w,theme,'focus restored to real facsimile',p.evaluate("document.activeElement===document.querySelector('#archive-geneva-1562 .plate--facsimile img') && OverlayRuntime.size()===0"))
                            illustrative=p.locator('.plate img').first;illustrative.scroll_into_view_if_needed();illustrative.focus();illustrative.press('Enter');expect(lb).to_be_visible()
                            record(engine,w,theme,'no stale institutional credit on illustration',p.evaluate("document.querySelector('.lb-source').hidden && !document.querySelector('.lb-source').hasAttribute('href') && !document.querySelector('.lb-credit').textContent.includes('BGE Cth 2188')"))
                            p.keyboard.press('Escape');expect(lb).to_be_hidden()
                        except Exception as e:
                            record(engine,w,theme,'interaction exception',False,error=str(e))
                            p.screenshot(path=str(out/f'{engine}-{w}-{theme}-failure.png'))
                            break
                    record(engine,w,'all','runtime resources',not errors and not bad,errors=errors,bad=bad)
                    c.close()
                b.close()
    finally:server.shutdown();thread.join()
(out/'report.json').write_text(json.dumps(rows,indent=2,ensure_ascii=True)+'\n',encoding='utf-8')
print('REPORT',sum(x['passed'] for x in rows),len(rows))
for row in rows:
    if not row['passed']:print(json.dumps(row,ensure_ascii=True))
sys.exit(0 if len(rows)==96 and all(x['passed'] for x in rows) else 1)
