"""Independent browser coverage for the study path, the references and the quiz."""
from pathlib import Path
import os,sys
from playwright.sync_api import sync_playwright

url=Path(sys.argv[1]).resolve().as_uri()+'#'
fail=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,
      args=['--disable-gpu','--disable-dev-shm-usage','--renderer-process-limit=1','--no-zygote','--disable-software-rasterizer'])
    p=browser.new_page(viewport={'width':1366,'height':920},has_touch=True,reduced_motion='reduce')
    p.on('pageerror',lambda e:fail.append(str(e)))
    p.on('request',lambda r:fail.append(r.url) if r.url.startswith('http') else None)
    p.set_default_timeout(6800)
    def go(t):
        p.goto(url+t)
        p.evaluate('document.fonts.ready')
    def opened(ref):
        p.wait_for_selector('dialog[open]')
        assert p.inner_text('#dialog-title')==ref,(ref,p.inner_text('#dialog-title'))
        p.click('#close')
        p.wait_for_selector('dialog',state='hidden')
    def rendered():
        p.wait_for_selector('canvas[data-triangles]')
        return p.evaluate("""()=>{
          const c=document.querySelector('canvas'),pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          if(+c.dataset.triangles<900)throw Error('Missing model');
          return c.toDataURL().slice(-8000)
        }""")
    go('home')
    rendered()
    p.tap('.open-actions .cta')
    assert p.locator('.memo-head').is_visible()
    model=p.evaluate("JSON.parse(document.querySelector('#source').textContent).memory")
    assert len(model)==9
    refs=set()
    n=0
    for item in model:
        title=item['key']
        go('memory?story='+title)
        before=None
        for index,(key,name,addr,hit,note,links,*rest) in enumerate(item['steps']):
            n+=1
            if index:p.click('.memo-copy .cta')
            state=rendered()
            assert state!=before,(title,key)
            if title=='jars':
                assert p.eval_on_selector('canvas','e=>[+e.dataset.jars,+e.dataset.filled]')==[6,6*index]
            if title in ('catch','waves'):
                assert p.get_attribute('canvas','data-boats')==('2' if key=='deep' else '1')
            if title=='bread':
                counts=p.eval_on_selector('canvas','e=>[+e.dataset.loaves,+e.dataset.fish,+e.dataset.baskets]')
                assert counts==[[5,2,0],[0,0,12],[7,0,0],[0,0,7]][index],counts
            before=state
            assert p.inner_text('.memo-copy h2')==name
            assert p.inner_text('.memory-verse mark')==hit
            line=p.text_content('.memory-verse')
            p.click('#recall-cue')
            assert hit not in p.text_content('.memory-verse')
            p.click('#recall-cue')
            assert p.text_content('.memory-verse')==line
            for b in p.locator('.memo-copy [data-book-open]').all():
                ref=b.get_attribute('data-book-open')
                refs.add(ref)
                b.click()
                if ref==addr:assert line in p.text_content('#passage')
                opened(ref)
        p.click('#scene-read')
        assert p.locator('.paired section:has(.emphasis)').count()==2
        p.click('#close')
        p.wait_for_selector('dialog',state='hidden')
        if title=='catch':
            for levels,mode in [(9,'rows'),(17,'triangle')]:
                p.click('[data-pack="'+mode+'"]')
                assert p.locator('[data-fish]').count()==153
                assert p.eval_on_selector_all('[data-fish]','els=>new Set(els.map(e=>e.style.transform)).size')==153
                for rows in range(1,levels+1):
                    p.eval_on_selector('#fish-rows',"(e,num)=>{e.value=num;e.dispatchEvent(new Event('input'))}",rows)
                    expected=rows*17 if levels==9 else rows*(rows+1)//2
                    assert p.eval_on_selector_all('[data-fish]','els=>els.filter(e=>e.style.opacity==="1").length')==expected
                    assert '= '+str(expected)+' ' in p.inner_text('#fish-result')
            p.click('.net-study .desk-ref')
            opened('Ин 21:11')
        assert p.locator('.memory-contrast [data-book-open]').count()==6
        for b in p.locator('.memory-contrast [data-book-open]').all():
            ref=b.get_attribute('data-book-open')
            refs.add(ref)
            b.click()
            opened(ref)
        p.click('.memo-copy .cta')
        assert not p.locator('.memo-bar').is_visible()
        assert not p.locator('.net-study').is_visible()
        assert p.locator('canvas').count()==0
        for i,(_,choices,correct,ref,explain) in enumerate(item['tests']):
            refs.add(ref)
            p.click('[data-answer="'+str((correct+1)%3 if not i else correct)+'"]')
            assert p.locator('.answer-row .right-answer').get_attribute('data-answer')==str(correct)
            assert p.inner_text('.memo-solution p').startswith(explain)
            p.click('.memo-solution [data-book-open]')
            opened(ref)
            if not i:p.click('#next-question')
        assert p.evaluate("key=>JSON.parse(localStorage.getItem('gb.memory.1.'+key)).streak",title)==0
        p.click('#again')
        for i,(_,choices,correct,ref,_) in enumerate(item['tests']):
            p.click('[data-answer="'+str(correct)+'"]')
            if not i:p.click('#next-question')
        assert p.evaluate("key=>JSON.parse(localStorage.getItem('gb.memory.1.'+key)).streak",title)==1
        p.click('.memo-test>.memo-minor')
        assert p.inner_text('.memo-copy h2')==name
        print(title,'ok',flush=True)
    assert n==20
    print(n,'scenes and',len(refs),'distinct references checked',flush=True)
    p.set_viewport_size(dict(width=390,height=844))
    go('memory?story=waves&step=2')
    p.tap('#scene-read')
    for tab,start in [('1','45'),('0','35'),('1','45')]:
        p.tap('.pair-switch [data-side="'+tab+'"]')
        col=p.locator('.paired [data-column="'+tab+'"]')
        assert col.locator('.emphasis').first.get_attribute('data-v')==start
        assert col.evaluate('e=>e.scrollTop')>50
    p.click('#close')
    p.wait_for_selector('dialog',state='hidden')
    go('memory?story=catch&step=2')
    p.tap('#go-net')
    assert p.evaluate("document.activeElement.dataset.pack")=='rows'
    p.tap('.memo-tail a[href*="case=nets"]')
    assert p.inner_text('.desk-row h2')=='Сеть или сети?'
    p.set_viewport_size(dict(width=1366,height=920))
    go('memory?story=fire&step=2')
    p.click('.chapter-evidence .desk-ref')
    p.click('.read-tools a[href^="#books"]')
    p.click('.return-link')
    assert 'Утром' in p.inner_text('.memo-copy h2')
    p.click('.memo-tail a')
    assert p.get_attribute('.thread-verse.chosen','data-key')=='3.21.9'
    go('memory?story=lamp&step=2')
    p.tap('.memo-tail a')
    assert p.input_value('#ps-verse')=='105'
    go('memory?story=xxx&step=-1&review=7')
    assert p.inner_text('.memo-copy h2')=='Пять хлебов и две рыбы'
    go('synopsis?mode=dates&case=temple')
    assert p.locator('.temple-authors dt').count()==10
    p.click('[data-when="0"]')
    p.reload()
    p.wait_for_selector('.path-stage')
    assert p.locator('.path-stage').count()==13
    for route in ['home','memory?story=catch&step=2','memory?story=jars&step=2','memory?story=waves&step=1','memory?story=bread&step=4','memory?story=temple&step=2','memory?story=lamp&step=2','memory?story=house&review=1','synopsis?mode=dates&case=temple']:
        go(route)
        if 'dates' in route:p.evaluate("document.querySelectorAll('.sanctuary details').forEach(e=>e.open=true)")
        if 'review' in route:p.click('[data-answer="1"]')
        for i,w in enumerate([320,345,360,375,390,419,420,426,505,590,591,680,750,751,775,830,831,901,992,1051,1161,1281,1331,1400,1600]):
            p.set_viewport_size(dict(width=w,height=810))
            errors=p.evaluate("""d=>{
              document.documentElement.dataset.theme=d?'dark':'light';
              const list=[...document.querySelectorAll('nav a,.net-options,.net-sheet,.net-explain,.utilities,.brand,.memo-art,.memory h1,.memo-go,.memory-route,.answer-row button,.memory-contrast button,.memo-copy,.memory-verse,.memo-bar a,.ask-list a,.sanctuary summary,.temple-authors>div,.sanctuary blockquote,.sanctuary .date-ribbon,.invitation h1')];
              const bad=list.filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>3).map(e=>[e.className,e.innerText.slice(0,18),e.clientWidth,e.scrollWidth]);
              if(document.body.scrollWidth>innerWidth+1)bad.push('page');
              if(innerWidth>750){
                const nav=document.querySelector('nav').getBoundingClientRect();
                if(Math.abs(nav.x+nav.width/2-innerWidth/2)>1||nav.right>document.querySelector('.utilities').getBoundingClientRect().left||nav.left<document.querySelector('.brand').getBoundingClientRect().right)bad.push('mast');
              }
              return bad;
            }""",bool(i%2))
            if errors:fail.append([route,w,errors])
    print('225 responsive views, dark and light, return to scene, verse link, malformed state, reload',flush=True)
    print('errors',fail[:20])
    assert not fail
    browser.close()
