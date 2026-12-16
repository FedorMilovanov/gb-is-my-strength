from pathlib import Path
from tempfile import TemporaryDirectory
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import re, json, shutil, runpy, subprocess, argparse, hashlib
repo=Path(__file__).resolve().parents[2]
MAIN='7de3dfafc06a7b47a8902dd52b565997db2fbcff'
NATIVE='0f55c15f736209ce23dd3ab6e1f162fe3b4d1e1d'
SOURCE='93e94456c6bd8e5e6df9ee414b51060f183b52d9'
parser=argparse.ArgumentParser(description="Disposable preference-owner proof, not production build.")
parser.add_argument("evidence_dir",type=Path)
args=parser.parse_args()
out=args.evidence_dir.resolve()
if out.exists():raise SystemExit("Use a fresh evidence directory")
subprocess.run(['git','diff','--quiet',SOURCE,'--','music-worship-arena/music','fonts'],cwd=repo,check=True)
out.mkdir(parents=True)
def blob(ref,path):
 return subprocess.check_output(['git','show',ref+':'+path],cwd=repo)
inputs={}
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with TemporaryDirectory(prefix='cantus-w08-') as tmp:
 root=Path(tmp); music=root/'music-worship-arena'/'music'
 stage_file=root/'stage_music.py'
 stage_file.write_bytes(blob(NATIVE,'music-worship-arena/native-preview/stage_music.py'))
 inputs['stage_music.py']=hashlib.sha256(stage_file.read_bytes()).hexdigest()
 stage=runpy.run_path(str(stage_file))
 stage['stage_music'](repo/'music-worship-arena'/'music',music,root/'components'/'body.html')
 (root/'js').mkdir()
 for name in ('reader-preferences-head.js','reader-preferences.js'):
  target=root/'js'/name
  target.write_bytes(blob(MAIN,'js/'+name))
  inputs[name]=hashlib.sha256(target.read_bytes()).hexdigest()
 shutil.copytree(repo/'fonts',root/'fonts')
 # No parallel theme attribute: use the actual canonical attribute in the CSS.
 for p in (music/'css/dept.css',music/'psalms/css/main.css'):
  s=p.read_text(encoding='utf-8');assert 'data-theme=' in s
  p.write_text(s.replace('data-theme=','data-reader-theme='),encoding='utf-8')
 for rel in ('index.html','ot/index.html','psalms/index.html'):
  p=music/rel;s=p.read_text(encoding='utf-8')
  s,n=re.subn(r'<script>\s*try \{\s*var a=JSON\.parse\(localStorage\.getItem\(.*?</script>','',s,flags=re.S);assert n==1
  s=s.replace('<link rel="stylesheet" href="/fonts/fonts.css">','<script src="/js/reader-preferences-head.js"></script>\n<link rel="stylesheet" href="/fonts/fonts.css">',1)
  s,n=re.subn(r'(<script src="[^"]*preview-ui\.js[^"]*"></script>)',r'<script src="/js/reader-preferences.js"></script>\n\1',s);assert n==1
  p.write_text(s,encoding='utf-8')
 p=music/'js/preview-ui.js';s=p.read_text(encoding='utf-8')
 a=s.index("  var PREFS =");b=s.index('  // The same disclosure controller',a)
 s=s[:a]+'''  // Canonical owner only, on the disposable native staging surface.
  var editionTheme = document.getElementById('editionTheme');
  var owner = window.GBReaderPreferences;
  if (editionTheme && owner) {
    function sync(prefs) { editionTheme.value = prefs.theme; }
    sync(owner.get());
    owner.subscribe(sync);
    editionTheme.addEventListener('change', function () {
      owner.setTheme(editionTheme.value, {source:'music-edition'});
    });
    window.addEventListener('pageshow', function () { sync(owner.get()); });
  }

'''+s[b:]
 s=s.replace('preferences:preferences,setPreferences:setPreferences,getBookmark:getBookmark,setBookmark:setBookmark,','')
 assert 'gb:arena:music:preferences:v1' not in s
 p.write_text(s,encoding='utf-8')
 # Minimal harness for exact canonical owner, NOT a rendered SeriesReaderChrome.
 fixture=root/'canonical-fixture.html'
 fixture.write_text('<!doctype html><html><head><script src="/js/reader-preferences-head.js"></script></head><body><button id="sepia" onclick="GBReaderPreferences.setTheme(\'sepia\')">Sepia</button><script src="/js/reader-preferences.js"></script></body></html>',encoding='utf-8')
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
 Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}'
 overview=url+'/music-worship-arena/music/'
 results=[]
 def record(name,ok,detail=None):results.append({'test':name,'pass':bool(ok),'detail':detail})
 try:
  with sync_playwright() as pw:
   for engine in ('chromium','webkit'):
    b=getattr(pw,engine).launch()
    for w in (390,1440):
     for initial in ('light','sepia','dark'):
      context=b.new_context(viewport={'width':w,'height':900})
      page=context.new_page()
      page.goto(overview+'index.html')
      page.evaluate("""()=>{localStorage.setItem('gb:arena:music:preferences:v1',JSON.stringify({theme:'dark'}));GBReaderPreferences.set({fontScale:1.15,lineHeight:'relaxed'});}""")
      page.locator('#editionTheme').select_option(initial)
      prefix=f'{engine}/{w}/{initial}'
      for rel in ('index.html','psalms/index.html','ot/index.html'):
       page.goto(overview+rel)
       state=page.evaluate("""()=>({theme:GBReaderPreferences.get().theme,attribute:document.documentElement.dataset.readerTheme,oldAttr:document.documentElement.dataset.theme,ink:getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),scale:GBReaderPreferences.get().fontScale,line:GBReaderPreferences.get().lineHeight,legacy:JSON.parse(localStorage.getItem('gb:arena:music:preferences:v1')).theme})""")
       record(prefix+'/'+rel,state['theme']==initial and state['attribute']==initial and state.get('oldAttr') is None and state['scale']==1.15 and state['line']=='relaxed' and state['legacy']=='dark' and page.locator('#editionTheme').input_value()==initial,state)
       if engine=='chromium':
        page.screenshot(path=str(out/f'{w}-{initial}-{rel.replace("/","-")}.png'),animations='disabled')
      # Canonical-to-overview via actual navigation/back.
      page.goto(url+'/canonical-fixture.html')
      target='sepia' if initial!='sepia' else 'light'
      page.evaluate('(theme)=>GBReaderPreferences.setTheme(theme)',target)
      page.go_back()
      page.wait_for_load_state('domcontentloaded')
      record(prefix+'/back',page.locator('#editionTheme').input_value()==target, page.locator('#editionTheme').input_value())
      page.reload()
      record(prefix+'/reload',page.locator('#editionTheme').input_value()==target)
      # Canonical storage event in an already open edition.
      other=context.new_page();other.goto(url+'/canonical-fixture.html')
      other.evaluate("GBReaderPreferences.setTheme('dark')")
      try:page.wait_for_function("document.querySelector('#editionTheme').value==='dark'",timeout=2500); synced=True
      except Exception:synced=False
      record(prefix+'/cross-tab',synced)
      # Edition selection persists via exact canonical runtime.
      page.locator('#editionTheme').select_option('light')
      other.reload()
      record(prefix+'/edition-to-canonical',other.evaluate('GBReaderPreferences.get().theme')=='light')
      context.close()
    b.close()
 finally:server.shutdown()
 (out/'inputs.json').write_text(json.dumps({'main':MAIN,'native':NATIVE,'source':SOURCE,'hashes':inputs},indent=2),encoding='utf-8')
 (out/'report.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
 print(json.dumps({'total':len(results),'passed':sum(x['pass'] for x in results),'failed':[x for x in results if not x['pass']]},ensure_ascii=False),flush=True)
 assert all(x['pass'] for x in results)
