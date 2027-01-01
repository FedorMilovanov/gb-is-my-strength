"""Usage: python verify.py preview.html /tmp/proofs. Requires Playwright and a Chromium binary."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, sys
file, dest = map(lambda x: Path(x).resolve(),sys.argv[1:3])
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--disable-dev-shm-usage','--disable-gpu'])
    page=browser.new_page(viewport={'width':1366,'height':930}, reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url[:70]) if r.url.startswith('http') else None)
    # A private copy makes module locals visible for geometry and paper tests.
    local=dest/'verify.html'
    local.write_text(file.read_text().replace('\nrender();\n','\nrender();\nwindow.qa={sheets,render,diagram,sheetBody,paperIndex,library,statistics,selectSpot};\n'))
    page.goto(local.as_uri());page.wait_for_function('window.qa !== undefined')
    page.evaluate('document.fonts.ready')
    print(page.title(),flush=True)
    slugs=page.evaluate('qa.sheets.map(p=>p.slug)')
    assert len(set(slugs))==27
    problems=[]
    for width,height in [(320,568),(390,844),(844,390),(1366,930)]:
        page.set_viewport_size(dict(width=width,height=height))
        for mode in ('light','dark'):
            page.goto(local.as_uri());page.reload();page.wait_for_function('window.qa !== undefined')
            page.evaluate("theme=>document.documentElement.dataset.theme=theme",mode)
            for slug in ['home','library','books']+slugs:
                page.evaluate("s=>{history.replaceState(null,'','#'+s);qa.render()}",slug)
                page.evaluate('document.fonts.ready')
                if page.evaluate('document.documentElement.scrollWidth>innerWidth+1'):problems.append((slug,width,'overflow'))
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
                    assert page.locator('[href="#josephs"]').count()==1
                    page.click('#clear')
                    assert page.locator('.tile').count()==27
            print(width,mode,'tested',flush=True)
    print('geometry:',problems,'errors:',errors,flush=True)
    (dest/'observations.json').write_text(json.dumps(dict(issues=problems,errors=errors),ensure_ascii=False))
    page.goto(local.as_uri());page.reload();page.wait_for_function('window.qa !== undefined')
    page.set_viewport_size({'width':1366,'height':930})
    page.evaluate("""()=>{document.documentElement.dataset.theme='light';history.replaceState(null,'','#home');qa.render();document.querySelector('main').innerHTML=qa.paperIndex()+qa.sheets.map((p,i)=>qa.sheetBody(p,false).replace('class="kicker">','class="kicker">Библия в схемах и числах   /   '+(i+1)+'   ·   ')).join('')}""")
    page.emulate_media(media='print');page.evaluate('document.fonts.ready')
    page.pdf(path=dest/'GB-Bible-Plates.pdf',print_background=True,prefer_css_page_size=True)
    browser.close()
    assert not errors and not problems
