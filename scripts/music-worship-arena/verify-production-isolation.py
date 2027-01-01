"""Prove the music design/native preview does not leak into production dist."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
import json, sys, subprocess, re, hashlib
from playwright.sync_api import sync_playwright

if len(sys.argv)!=3: raise SystemExit('Usage: verify-production-isolation.py CHECKOUT NEW_EVIDENCE_DIRECTORY')
root,out=map(lambda x:Path(x).resolve(),sys.argv[1:])
assert root!=out and root not in out.parents
dist=root/'dist'
assert (dist/'index.html').is_file() and (dist/'pagefind/pagefind.js').is_file()
out.mkdir(exist_ok=False)
results=[]
def record(check,ok,**kw): results.append({'check':check,'pass':bool(ok),**kw})
def is_music(url):
    u=urlsplit(url)
    if u.netloc and u.netloc not in ('gospod-bog.ru','www.gospod-bog.ru'): return False
    return bool(re.search(r'(?:^|/)(?:music-native-preview|music-worship-arena)(?:/|$)',unquote(u.path)))
class Links(HTMLParser):
    def __init__(self):super().__init__(convert_charrefs=True);self.urls=[]
    def handle_starttag(self,tag,attrs):
        self.urls.extend(v for k,v in attrs if k in ('href','src','action','poster') and v)
    handle_startendtag=handle_starttag
ownership=json.loads((root/'migration/page-ownership.json').read_text(encoding='utf-8'))['routes']
routes={k:v for k,v in ownership.items() if is_music(k)}
expected = {
    '/music-worship-arena/', '/music-worship-arena/music/',
    '/music-worship-arena/music/ot/', '/music-worship-arena/music/psalms/',
    '/music-native-preview/iustin/', '/music-native-preview/veni-emmanuel/',
    '/music-native-preview/golos-obshchiny/',
}
record('seven explicit build-only routes',set(routes)==expected and all(v['status']=='build-only' for v in routes.values()),routes=routes)
leaks=[str(p.relative_to(dist)) for p in dist.rglob('*') if is_music(p.relative_to(dist).as_posix()) or p.name in ('iustin-legacy.html','walter-1524-frame-0013.jpg')]
record('no preview files or archived fixture in dist',not leaks,leaks=leaks)
links=[]; files=list(dist.rglob('*.html'))
for p in files:
    parser=Links(); parser.feed(p.read_text(encoding='utf-8',errors='strict'))
    links.extend({'file':p.relative_to(dist).as_posix(),'url':u} for u in parser.urls if is_music(u))
record('no preview navigation from public HTML',not links,htmlFiles=len(files),leaks=links)
public_meta=[p for p in dist.glob('*.xml')]+[p for p in [dist/'robots.txt',dist/'llms.txt'] if p.is_file()]
hits=[p.name for p in public_meta if re.search(r'(?:music-native-preview|music-worship-arena)(?:/|&|<|\b)',p.read_text(encoding='utf-8'))]
record('no preview references in public discovery metadata',not hits,files=[p.name for p in public_meta],leaks=hits)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(dist)))
thread=Thread(target=server.serve_forever,daemon=True);thread.start()
url=f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as pw:
        for engine in ('chromium','webkit'):
            b=getattr(pw,engine).launch()
            ctx=b.new_context(service_workers='block')
            p=ctx.new_page()
            p.goto(url+'/',wait_until='domcontentloaded')
            queries=p.evaluate("""async()=>{const pf=await import('/pagefind/pagefind.js');let out={};for(const q of ['Гилл','Иустин Мученик','Эммануил','Еводий','Когда поёт вся церковь','PSALMVS','богослужение и гимны II века']){const r=await pf.search(q);out[q]={count:r.results.length,urls:await Promise.all(r.results.map(async x=>(await x.data()).url))};}return out}""")
            positive=queries['Гилл']['count']>0 and any('/articles/' in u for u in queries['Гилл']['urls'])
            leaks=[u for q in queries.values() for u in q['urls'] if is_music(u)]
            record('full Pagefind positive control and exclusion',positive and not leaks,engine=engine,counts={q:v['count'] for q,v in queries.items()},leaks=leaks)
            ctx.close();b.close()
finally:
    server.shutdown();server.server_close();thread.join(timeout=5)
report={'source':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'total':len(results),'passed':sum(x['pass'] for x in results),'results':results}
(out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8',newline='\n')
print(json.dumps(report,ensure_ascii=True))
assert report['total']==report['passed']==6
