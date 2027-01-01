"""Witness W25 original image, provenance, independent lightbox source and focus."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import hashlib,json,sys
root,out=map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=False)
path=root/'public/music-worship-arena/music/psalms/index.html'
asset=path.parent/'img/walter-1524-frame-0013.jpg'
expected='9236546bd4af1dc3581cc334ca609b1e54282187df20a3b415abc7f535de4e97'
url='https://api.digitale-sammlungen.de/iiif/image/v2/bsb00027050_00013/full/1400,/0/default.jpg'
assert hashlib.sha256(asset.read_bytes()).hexdigest()==expected
rows=[]
def record(**kw):
    rows.append(kw)
    (out/'report.json').write_text(json.dumps({'html_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'js_sha256':hashlib.sha256((path.parent/'js/main.js').read_bytes()).hexdigest(),'image_sha256':expected,'total':len(rows),'passed':sum(x['passed'] for x in rows),'results':rows},indent=2,ensure_ascii=True)+'\n',encoding='utf-8')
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
                    p=c.new_page();bad=[];errors=[];remote=[]
                    p.on('response',lambda r:bad.append(r.url) if r.status>=400 else None)
                    p.on('pageerror',lambda e:errors.append(str(e)))
                    p.on('request',lambda r:remote.append(r.url) if 'digitale-sammlungen.de' in r.url else None)
                    p.goto(base+'/music-worship-arena/music/psalms/index.html',wait_until='load')
                    for theme in ('light','dark','sepia'):
                        k=dict(engine=engine,width=w,theme=theme)
                        p.locator('#editionTheme').select_option(theme)
                        expect(p.locator('html')).to_have_attribute('data-reader-theme',theme)
                        card=p.locator('#archive-walter-1524');img=card.locator('img')
                        img.scroll_into_view_if_needed()
                        p.wait_for_function("document.querySelector('#archive-walter-1524 img').naturalWidth===1400")
                        src=card.locator('a[data-archive-source]')
                        credit=card.locator('.imprint').inner_text().strip()
                        record(**k,check='exact original and attribution',passed=src.get_attribute('href')==url and 'Rar. 6 g' in credit and 'A iiij' in credit and 'Public Domain Mark 1.0' in credit and 'urn:nbn:de:bvb:12-bsb00027050-6' in credit and img.get_attribute('width')=='1400' and img.get_attribute('height')=='1177' and p.locator('#istochniki .catalog > .entry').count()==7)
                        img.focus();img.press('Enter')
                        lb=p.locator('.lb');expect(lb).to_be_visible(timeout=5000)
                        p.wait_for_function("document.querySelector('.lb img').naturalWidth===1400")
                        expect(p.locator('.lb-close')).to_be_focused()
                        source=p.locator('.lb-source')
                        record(**k,check='IIIF source and nonduplicated institutional credit',passed=p.locator('.lb-credit').inner_text()==credit and source.get_attribute('href')==url and source.is_visible() and '(IIIF)' in source.inner_text())
                        geom=p.evaluate("""()=>{let q=s=>document.querySelector(s),box=e=>{let r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};let i=q('.lb img');return {image:box(i),caption:box(q('.lb figcaption')),button:box(q('.lb-close')),source:box(q('.lb-source')),natural:[i.naturalWidth,i.naturalHeight],viewport:[innerWidth,innerHeight]}}""")
                        W,H=geom['viewport']
                        inside=lambda r:r['x']>=-1 and r['y']>=-1 and r['right']<=W+1 and r['bottom']<=H+1 and r['width']>0 and r['height']>0
                        record(**k,check='landscape scan and complete credit fit viewport',passed=all(inside(geom[x]) for x in ('image','caption','button','source')) and geom['natural']==[1400,1177] and geom['image']['bottom']<=geom['caption']['y']+1 and geom['image']['height']>=140,geometry=geom)
                        p.keyboard.press('Tab');expect(source).to_be_focused()
                        p.keyboard.press('Escape');expect(lb).to_be_hidden();expect(img).to_be_focused()
                        record(**k,check='keyboard source and focus restoration',passed=p.evaluate("document.activeElement===document.querySelector('#archive-walter-1524 img') && OverlayRuntime.size()===0"))
                        geneva=p.locator('#archive-geneva-1562 img');geneva.scroll_into_view_if_needed();geneva.focus();geneva.press('Enter');expect(lb).to_be_visible()
                        record(**k,check='switch to Geneva DOI without stale Walter credit',passed=source.get_attribute('href')=='https://doi.org/10.3931/e-rara-5796' and '(DOI)' in source.inner_text() and 'Rar. 6 g' not in p.locator('.lb-credit').inner_text())
                        p.keyboard.press('Escape');expect(lb).to_be_hidden()
                        img.scroll_into_view_if_needed();img.focus();img.press('Enter');expect(lb).to_be_visible()
                        record(**k,check='switch back to Walter without stale Geneva DOI',passed=source.get_attribute('href')==url and p.locator('.lb-credit').inner_text()==credit)
                        if engine=='chromium' and (w,theme) in ((320,'light'),(390,'dark'),(1440,'sepia')):
                            p.screenshot(path=str(out/f'{w}-{theme}-walter.png'))
                        p.keyboard.press('Escape');expect(lb).to_be_hidden()
                        first=p.locator('.catalog .plate img').first;first.scroll_into_view_if_needed();first.focus();first.press('Enter');expect(lb).to_be_visible()
                        record(**k,check='illustration does not inherit rights or archive link',passed=not source.is_visible() and source.get_attribute('href') is None and 'Rar. 6 g' not in p.locator('.lb-credit').inner_text())
                        p.keyboard.press('Escape');expect(lb).to_be_hidden()
                    record(engine=engine,width=w,theme='all',check='no resource errors or external scan requests',passed=not bad and not errors and not remote,bad=bad,errors=errors,remote=remote)
                    c.close()
                browser.close()
    finally:server.shutdown();thread.join(timeout=5)
print('REPORT',sum(x['passed'] for x in rows),len(rows),flush=True)
for row in rows:
    if not row['passed']:print(json.dumps(row,ensure_ascii=True),flush=True)
assert len(rows)==132 and all(x['passed'] for x in rows)
