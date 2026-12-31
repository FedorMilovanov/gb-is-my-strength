"""Check external archival records without embedding or fetching remote facsimiles."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import hashlib, json, sys

root, out = map(Path, sys.argv[1:])
out.mkdir(parents=True, exist_ok=False)
path = root / 'public/music-worship-arena/music/psalms/index.html'
records = {
    'archive-bay-1640': ('https://www.loc.gov/item/71002405/', 'BS1440 .B4 1640', '1698'),
    'archive-olney-1779': ('https://www.loc.gov/item/2006700069/', 'BV370 .N4 1779', 'XLI'),
}
rows = []
def record(engine, width, theme, js, check, ok, **details):
    rows.append(dict(engine=engine, width=width, theme=theme, javascript=js,
                     check=check, passed=bool(ok), **details))
    (out/'report.json').write_text(json.dumps({'html_sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'total':len(rows), 'passed':sum(x['passed'] for x in rows), 'results':rows},indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'public'))) as server:
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    base=f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            for engine in ('chromium','webkit'):
                browser=getattr(pw,engine).launch()
                for w,h in ((320,568),(390,844),(1440,900)):
                    for js in (True,False):
                        c=browser.new_context(viewport={'width':w,'height':h},java_script_enabled=js,reduced_motion='reduce')
                        p=c.new_page();errors=[];bad=[];external=[]
                        p.on('pageerror',lambda e: errors.append(str(e)))
                        p.on('response',lambda r: bad.append(r.url) if r.status>=400 else None)
                        p.on('request',lambda r: external.append(r.url) if r.url.startswith('https://www.loc.gov/') else None)
                        p.goto(base+'/music-worship-arena/music/psalms/index.html',wait_until='load')
                        for theme in (('light','dark','sepia') if js else ('default',)):
                            if js:
                                p.locator('#editionTheme').select_option(theme)
                                expect(p.locator('html')).to_have_attribute('data-reader-theme',theme)
                            for ident,(url,callno,marker) in records.items():
                                item=p.locator('#'+ident);link=item.locator('a')
                                item.scroll_into_view_if_needed()
                                text=item.inner_text()
                                rect=item.bounding_box();a=link.bounding_box()
                                ok=item.count()==1 and link.count()==1 and link.get_attribute('href')==url and callno in text and marker in text and item.locator('img,iframe,object,embed,video').count()==0
                                record(engine,w,theme,js,ident+' provenance and link-only',ok)
                                ok=bool(rect and a and rect['x']>=-1 and rect['x']+rect['width']<=w+1 and a['x']>=-1 and a['x']+a['width']<=w+1 and a['height']>0 and link.is_visible())
                                record(engine,w,theme,js,ident+' fits viewport width',ok,card=rect,link=a)
                                if js:
                                    link.focus()
                                    record(engine,w,theme,js,ident+' keyboard focus target',link.evaluate('(e)=>document.activeElement===e'))
                            record(engine,w,theme,js,'no remote facsimile request or resource error',not external and not bad and not errors,external=external,bad=bad,errors=errors)
                            if engine=='chromium' and js and (w,theme) in ((320,'light'),(390,'dark'),(1440,'sepia')):
                                p.locator('#archive-bay-1640').screenshot(path=str(out/f'{w}-{theme}-bay.png'))
                                p.locator('#archive-olney-1779').screenshot(path=str(out/f'{w}-{theme}-olney.png'))
                        c.close()
                browser.close()
    finally:server.shutdown();thread.join(timeout=5)
print('REPORT',sum(x['passed'] for x in rows),len(rows),flush=True)
assert len(rows)==156 and all(x['passed'] for x in rows)
