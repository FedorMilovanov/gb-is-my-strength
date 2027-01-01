"""Usage: python verify.py preview.html /tmp/proofs. Requires Playwright and a Chromium binary."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, sys
file, dest = map(lambda x: Path(x).resolve(),sys.argv[1:3])
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=1','--no-zygote','--js-flags=--optimize-for-size','--disable-software-rasterizer'])
    page=browser.new_page(viewport={'width':1366,'height':930}, reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url[:70]) if r.url.startswith('http') else None)
    # A private copy makes module locals visible for geometry and paper tests.
    local=dest/'verify.html'
    local.write_text(file.read_text().replace('\nrender();\n','\nrender();\nwindow.qa={sheets,render,diagram,sheetBody,paperIndex,library,statistics,selectSpot,locateVerse};\n'))
    page.goto(local.as_uri());page.wait_for_function('window.qa !== undefined')
    page.evaluate('document.fonts.ready')
    print(page.title(),flush=True)
    slugs=page.evaluate('qa.sheets.map(p=>p.slug)')
    assert len(set(slugs))==27
    problems=[]
    for width,height in [(320,568),(390,844),(844,390),(1366,930)]:
        page.set_viewport_size(dict(width=width,height=height))
        for mode in ('light','dark'):
            page.evaluate("history.replaceState(null,'','#home');qa.render()")
            page.evaluate("theme=>document.documentElement.dataset.theme=theme",mode)
            for slug in ['home','library','books']+slugs:
                page.evaluate("s=>{history.replaceState(null,'','#'+s);qa.render()}",slug)
                page.evaluate('document.fonts.ready')
                if page.evaluate('document.documentElement.scrollWidth>innerWidth+1'):problems.append((slug,width,'overflow'))
                if slug=='library':
                    bad=page.evaluate("""()=>{
                      const failed=[];
                      for(const svg of document.querySelectorAll('.cover')){
                        const b=svg.getBoundingClientRect();
                        for(const t of svg.querySelectorAll('text')){
                          const a=t.getBoundingClientRect();
                          if(a.left<b.left-1||a.right>b.right+1||a.top<b.top-1||a.bottom>b.bottom+1)failed.push(t.textContent);
                        }
                      }
                      return failed;
                    }""")
                    if bad:problems.append(('covers',width,bad))
                if slug=='books' and mode=='light' and width==320:
                    # Check all book options, all plotted heights and both ends of each slider.
                    result=page.evaluate("""()=>{
                      const data=JSON.parse(document.querySelector('#source').textContent);
                      const sel=document.querySelector('#book0'),chart=document.querySelector('#chart0');
                      let n=0;
                      for(const book of data.books){
                        sel.value=book.code;
                        sel.dispatchEvent(new Event('change'));
                        const bars=chart.querySelectorAll('.bars i'),range=chart.querySelector('.scrub');
                        if(bars.length!==book.chapters.length||range.disabled!==(bars.length===1))return book.code;
                        const height=chart.querySelector('.bars').getBoundingClientRect().height;
                        const scale=+chart.querySelector('.guides span').textContent;
                        for(const [i,bar] of bars.entries()){
                          const px=parseFloat(getComputedStyle(bar,'::after').height);
                          if(!Number.isFinite(px)||Math.abs(px-height*book.chapters[i]/scale)>.1)return [book.code,i,px,scale];
                          n++;
                        }
                        for(const at of [1,bars.length]){
                          range.value=at;
                          range.dispatchEvent(new Event('input'));
                          if(!bars[at-1].classList.contains('hot'))return [book.code,at];
                        }
                        if(document.documentElement.scrollWidth>innerWidth+1)return 'overflow '+book.code;
                      }
                      return n;
                    }""")
                    assert result==1189,result
                if slug in slugs:
                    issues=page.evaluate("""()=>{
                      const svg=document.querySelector('.canvas > svg'),box=svg.getBoundingClientRect(),labels=[...svg.querySelectorAll('text')],seen=[],bad=[];
                      for(const l of labels){
                        const a=l.getBoundingClientRect();
                        if(a.left<box.left-1||a.right>box.right+1||a.top<box.top-2||a.bottom>box.bottom+2)bad.push([l.textContent,'edge',Math.round(a.left-box.left),Math.round(a.right-box.right)]);
                        for(const [t,b] of seen)if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2)bad.push([t,l.textContent,'overlap']);
                        seen.push([l.textContent,a]);
                      }
                      const cap=document.querySelector('.caption');
                      for(const b of document.querySelectorAll('[data-choice]')){
                         b.click();if(!cap.textContent||b.getAttribute('aria-pressed')!=='true')bad.push('spot')
                      }
                      document.querySelector('[data-choice="-1"]').click();
                      for(const b of document.querySelectorAll('[data-ref]')){
                        b.click();if(!document.querySelector('dialog').open||!document.querySelector('#passage sup'))bad.push('passage');
                        document.querySelector('#close').click()
                      }
                      return bad;
                    }""")
                    if issues:problems.append((slug,width,issues))
                    if os.getenv('FRAMES') and mode=='light' and width in [390,1366]:page.locator('.canvas').screenshot(path=dest/(str(width)+'-'+slug+'.png'))
                if mode=='light' and width==1366 and slug=='books':
                    page.select_option('#book0','PSA');page.select_option('#book1','JON')
                    page.locator('#chart0 .scrub').fill('118')
                    assert '176' in page.locator('#chart0 .chosen').inner_text()
                    page.select_option('#scope',index=2)
                    assert page.locator('.ranking button').count()==27
                    assert '7955' in ''.join(page.locator('.result').inner_text().split())
                    page.select_option('#measure','chapters')
                    assert '260' in page.locator('.result').inner_text()
                    page.fill('.booksearch','Иоанна')
                    assert page.locator('.ranking button').count()==4
                if width==320 and slug=='library':
                    page.fill('input','Иосиф')
                    assert page.locator('[data-sheet="josephs"]').count()==1
                    page.click('#clear')
                    assert page.locator('.tile').count()==27
            print(width,mode,'tested',flush=True)
    # Independent sequential enumeration checks the inverse lookup, including book boundaries.
    assert page.evaluate("""()=>{
      const books=JSON.parse(document.querySelector('#source').textContent).books;
      let end=0;
      const spans=books.map((book,id)=>{
        const start=end+1;
        for(const count of book.chapters)end+=count;
        return {id,book,start,end};
      });
      let pos=0;
      for(const {id,book} of spans)for(const [ch,n] of book.chapters.entries())for(let v=1;v<=n;v++){
        const result=qa.locateVerse(spans,++pos);
        if(result.id!==id||result.ch!==ch+1||result.v!==v)return false;
      }
      return pos===31169;
    }""")
    # Use the deliverable (no test hooks) for a touch flow, including browser history.
    touch=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce')
    touch.set_default_timeout(4500)
    touch.on('pageerror',lambda e: errors.append(str(e)))
    touch.on('request',lambda r: errors.append(r.url[:70]) if r.url.startswith('http') else None)
    touch.goto(file.as_uri())
    touch.evaluate('document.fonts.ready')
    tap=touch.tap
    tap('.metrics a:nth-child(3)')
    assert touch.text_content('#locator')=='Псалом 100:6'
    tap('#ord-text')
    assert touch.locator('.emphasis[data-v="6"]').is_visible()
    tap('#close')
    for num,name in [(1,'Бытие 1:1'),(23215,'От Матфея 1:1'),(31169,'Откровение 22:21')]:
        tap(f'[data-ordinal="{num}"]')
        assert touch.text_content('#locator')==name
    touch.fill('#number','23214')
    tap('#jump')
    assert touch.text_content('#locator')=='Малахия 4:6'
    assert touch.locator('#ord-text').is_hidden()
    tap('nav a[href="#library"]')
    touch.fill('input','Быт 4')
    assert touch.locator('.tile').count()==1 and touch.locator('[data-sheet=names]').count()==1
    touch.fill('input','Быт 48:6')
    assert touch.locator('.tile').count()==0
    touch.fill('input','Быт 48:14')
    tap('[data-sheet=blessing]')
    assert touch.locator('.arrows a').count()==0
    tap('[data-choice="0"]')
    assert touch.locator('.lit').is_visible()
    assert touch.evaluate("""()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const a=box('.explanation'),b=box('.dismiss'),c=box('.canvas');
        return a.top<=b.top&&b.right<=a.right&&(a.bottom<=c.top||a.top>=c.bottom)
    }""")
    tap('[data-ref="1"]')
    assert touch.locator('#passage p[data-v]').count()==9
    tap('#context')
    assert touch.locator('#passage p[data-v]').count()==22
    assert touch.locator('#passage .emphasis').count()==9
    tap('.read-tools a')
    assert touch.locator('#book0').input_value()=='GEN'
    assert '48' in touch.inner_text('#chart0 .chosen')
    tap('.return-link')
    assert touch.locator('.lit strong').inner_text()=='Правая рука'
    tap('.topline [data-return]')
    assert touch.input_value('.toolbar input')=='Быт 48:14'
    tap('#clear')
    touch.select_option('#book-filter','LUK')
    tap('[data-layout=list]')
    found=touch.locator('.tile').evaluate_all('xs=>xs.map(el=>el.dataset.sheet)')
    assert len(found)==5
    tap('.tile')
    tap('[rel=next]')
    assert touch.evaluate('location.hash.split("?")[0]')=='#'+found[1]
    touch.keyboard.press('ArrowLeft')
    assert touch.evaluate('location.hash.split("?")[0]')=='#'+found[0]
    tap('[data-return]')
    assert touch.locator('.grid.list .tile').count()==5
    assert touch.evaluate("document.activeElement.dataset.sheet")==found[0]
    tap('[data-sheet=josephs]')
    touch.go_back()
    touch.wait_for_selector('.grid.list')
    assert touch.input_value('#book-filter')=='LUK'
    tap('nav a[href="#books"]')
    tap('[data-pair="1"]')
    assert '174' in touch.inner_text('.gaps') and '88' in touch.inner_text('.gaps')
    tap('#swap')
    tap('#chart0 .read-book')
    assert touch.locator('#passage [data-v]').count()==176
    touch.keyboard.press('Escape')
    tap('#chart0 [data-step="1"]')
    tap('#theme')
    touch.reload()
    touch.wait_for_selector('#chart0')
    assert touch.get_attribute('html','data-theme')=='dark'
    assert '119' in touch.inner_text('#chart0 .chosen') and '116' in touch.inner_text('#chart1 .chosen')
    touch.select_option('#assign',index=1)
    touch.fill('.booksearch','Иона')
    tap('.ranking [data-book=JON]')
    assert touch.input_value('#book0')=='PSA' and touch.input_value('#book1')=='JON'
    tap('#chart1 .bars i:nth-child(4)')
    assert '11 стихов' in touch.inner_text('#chart1 .chosen')
    tap('#chart1 .extremes [data-no="3"]')
    assert '10 стихов' in touch.inner_text('#chart1 .chosen')
    tap('#chart1 .extremes a')
    assert touch.locator('[data-sheet=jonah]').count()==1
    tap('[data-sheet=jonah]')
    tap('.canvas [data-spot="0"] text:first-child')
    assert touch.inner_text('.lit strong')=='Бегство'
    tap('.dismiss')
    assert touch.locator('.lit').count()==0
    tap('nav a[href="#home"]')
    tap('[data-sheet=camp]')
    tap('[rel=next]')
    assert touch.inner_text('h1')=='Дети Иакова'
    touch.keyboard.press('ArrowRight')
    assert touch.inner_text('h1')=='Два насыщения'
    touch.close()
    print('All verse positions and touch paths tested',flush=True)
    print('geometry:',problems,'errors:',errors,flush=True)
    (dest/'observations.json').write_text(json.dumps(dict(issues=problems,errors=errors),ensure_ascii=False))
    page.evaluate("history.replaceState(null,'','#home');qa.render()")
    page.set_viewport_size({'width':1366,'height':930})
    page.evaluate("""()=>{document.documentElement.dataset.theme='light';history.replaceState(null,'','#home');qa.render();document.querySelector('main').innerHTML=qa.paperIndex()+qa.sheets.map((p,i)=>qa.sheetBody(p,false).replace('class="kicker">','class="kicker">Библия в схемах и числах   /   '+(i+1)+'   ·   ')).join('')}""")
    page.emulate_media(media='print');page.evaluate('document.fonts.ready')
    page.pdf(path=dest/'GB-Bible-Plates.pdf',print_background=True,prefer_css_page_size=True)
    browser.close()
    assert not errors and not problems
