"""Disposable resource witness; never use the partial Pagefind index in production."""
from pathlib import Path
import subprocess,socket,time,os,json,urllib.request,shutil,re,sys,hashlib
from playwright.sync_api import sync_playwright
if len(sys.argv)!=5:raise SystemExit("Usage: verify-resource-diagnostics.py DISPOSABLE_MAIN EVIDENCE NODE PAGEFIND_CLI")
R,OUT,NODE,CLI=map(lambda x:Path(x).resolve(),sys.argv[1:])
assert R!=(Path(__file__).resolve().parents[2])
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=R,text=True).strip()=='e86fac109c7d6888d60c0e4c47925e387daf42ca'
assert (R/'src/pages/music-native-preview/iustin/index.astro').is_file()
assert (R/'astro.music-preview.config.mjs').is_file()
assert not (OUT==R or R in OUT.parents), 'Evidence must be outside the staged checkout'
OUT.mkdir(exist_ok=False)
public=R/'public';css=public/'nagornaya/tw.min.css';pf=public/'pagefind'
config=R/'astro.music-resource-diagnostic.config.mjs'
fallback=public/'404.html'
assert css.is_file() and fallback.is_file() and not pf.exists() and not config.exists()
blob=subprocess.check_output(['git','show','HEAD:nagornaya/tw.min.css'],cwd=R)
fallback_blob=subprocess.check_output(['git','show','HEAD:404.html'],cwd=R)
assert css.read_bytes()==blob and fallback.read_bytes()==fallback_blob
# These two files are owned by stage.py, not by the temporary index fixture.
# Instrument incoming HTTP only. Astro's internal rendering is deliberately not intercepted.
original=(R/'astro.music-preview.config.mjs').read_text(encoding='utf-8')
assert original.count('integrations:')==1
plugin="""vite:{plugins:[{name:'music-incoming-witness',configureServer(server){server.middlewares.use((req,res,next)=>{const u=req.url||'';if(/404|tw\\.min\\.css|pagefind/.test(u))console.log('W16_INCOMING '+JSON.stringify({url:u,method:req.method,referer:req.headers.referer||null}));next();});}}]},"""
config.write_text(original.replace('integrations:',plugin+'integrations:',1),encoding='utf-8')
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
url=f'http://127.0.0.1:{port}';route='/music-native-preview/iustin/'
control='/articles/dzhon-gill-chast-1-chelovek/'
env=os.environ.copy();env['ASTRO_TELEMETRY_DISABLED']='1';env['PATH']=str(NODE.parent)+os.pathsep+env['PATH']
results=[]
def record(check,ok,**kw):
 results.append({'check':check,'pass':bool(ok),**kw})
 # Persist each observation before browser shutdown; partial evidence is not a PASS certificate.
 (OUT/'partial-report.json').write_text(json.dumps(results,indent=2,ensure_ascii=True),encoding='utf-8')
 print('CHECK',len(results),check,ok,flush=True)
with open(OUT/'astro.log','w',encoding='utf-8') as log:
 server=subprocess.Popen([str(NODE),'node_modules/astro/bin/astro.mjs','dev','--config',config.name,'--host','127.0.0.1','--port',str(port)],cwd=R,env=env,stdout=log,stderr=subprocess.STDOUT)
 try:
  for _ in range(90):
   if server.poll() is not None:raise RuntimeError('Astro exited')
   try:
    if urllib.request.urlopen(url+route,timeout=2).status==200:break
   except Exception:time.sleep(1)
  else:raise RuntimeError('no HTTP 200')
  snap=OUT/'snapshot';snap.mkdir()
  for rel in (route,control,'/music-worship-arena/music/index.html','/music-worship-arena/music/ot/index.html','/music-worship-arena/music/psalms/index.html'):
   path=snap/rel.strip('/')
   if not path.suffix:path=path/'index.html'
   path.parent.mkdir(parents=True,exist_ok=True)
   path.write_bytes(urllib.request.urlopen(url+rel,timeout=30).read())
  version=subprocess.check_output([str(NODE),str(CLI),'--version'],text=True,env=env).strip()
  assert '1.5.2' in version,version
  build=subprocess.run([str(NODE),str(CLI),'--site',str(snap),'--output-path',str(pf)],env=env,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=90)
  (OUT/'pagefind.log').write_text(build.stdout+build.stderr,encoding='utf-8')
  assert build.returncode==0 and (pf/'pagefind.js').is_file(),build.stdout+build.stderr
  record('exact legacy css',urllib.request.urlopen(url+'/nagornaya/tw.min.css').read()==blob,sha256=hashlib.sha256(blob).hexdigest())
  record('exact offline fallback',urllib.request.urlopen(url+'/404.html').read()==fallback_blob,sha256=hashlib.sha256(fallback_blob).hexdigest())
  with sync_playwright() as pw:
   for engine in ('chromium','webkit'):
    b=getattr(pw,engine).launch()
    for w in (390,1440):
     c=b.new_context(viewport={'width':w,'height':900})
     p=c.new_page();bad=[];pf_requests=[];errors=[]
     def response(r):
      if r.status>=400:bad.append([r.status,r.url])
      if '/pagefind/' in r.url:pf_requests.append([r.status,r.url])
     p.on('response',response);p.on('pageerror',lambda e:errors.append(str(e)))
     p.goto(url+route,wait_until='load')
     # Cold search: no direct module import or warming before the real user interaction.
     p.keyboard.press('Control+k');inp=p.locator('input[placeholder*="Поиск"]:visible').first
     inp.wait_for(state='visible',timeout=5000);inp.fill('Гилл')
     p.wait_for_function("""()=>window.__pagefind__ && Array.from(document.querySelectorAll('[role=option]')).some(e=>e.textContent.includes('Гилл'))""",timeout=12000)
     p.wait_for_function("""async()=>{const r=await navigator.serviceWorker.getRegistration();return r?.active?.state==='activated' && !!navigator.serviceWorker.controller}""",timeout=15000)
     cached=p.evaluate("""async()=>{let out={};for(const path of ['/404.html','/nagornaya/tw.min.css?v=bee34e73','/pagefind/pagefind.js']){const r=await caches.match(path);out[path]=r?.status??null}return out}""")
     record('service worker activated and precache complete',all(x==200 for x in cached.values()),engine=engine,w=w,cached=cached)
     record('cold global search UI',not bad and not errors and any(s==200 for s,u in pf_requests if 'pagefind.js' in u) and bool(p.evaluate('window.__pagefind__')),engine=engine,w=w,bad=bad,errors=errors,requests=pf_requests)
     direct=p.evaluate("""async()=>{let out={};for(const q of ['Гилл','Иустин','PSALMVS']){const r=await window.__pagefind__.search(q);out[q]=await Promise.all(r.results.map(async x=>(await x.data()).url));}return out}""")
     record('real index exclusion',any(control in u for u in direct['Гилл']) and not any('music-' in u for v in direct.values() for u in v),engine=engine,w=w,results=direct)
     p.screenshot(path=str(OUT/f'{engine}-{w}-search.png'))
     c.close()
    b.close()
 finally:
  server.terminate()
  try:server.wait(timeout=10)
  except subprocess.TimeoutExpired:server.kill();server.wait()
  if pf.exists():shutil.rmtree(pf)
  config.unlink()
  (OUT/'report.json').write_text(json.dumps(results,indent=2,ensure_ascii=True),encoding='utf-8')
raw=(OUT/'astro.log').read_text(encoding='utf-8',errors='replace')
incoming=[json.loads(line.split('W16_INCOMING ',1)[1]) for line in raw.splitlines() if 'W16_INCOMING ' in line]
record('server resource errors absent',not re.search(r'\[404\].*?(?:/404/|/nagornaya/tw.min.css/|/pagefind/pagefind.js/)',raw),incoming404=[e for e in incoming if '/404' in e['url']],server404Count=len(re.findall(r'\[404\]',raw)))
(OUT/'report.json').write_text(json.dumps(results,indent=2,ensure_ascii=True),encoding='utf-8')
print(json.dumps({'total':len(results),'passed':sum(x['pass'] for x in results),'failed':[x for x in results if not x['pass']]},ensure_ascii=True),flush=True)
assert len(results)==15 and all(x['pass'] for x in results)
