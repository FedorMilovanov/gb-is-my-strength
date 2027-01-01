"""Usage: python verify.py preview.html /tmp/proofs. Requires Playwright and a Chromium binary."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, sys
file, dest = map(lambda x: Path(x).resolve(),sys.argv[1:3])
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    def launch():
        return pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=1','--no-zygote','--js-flags=--optimize-for-size --expose-gc','--disable-software-rasterizer'])
    browser=launch()
    page=browser.new_page(viewport={'width':1366,'height':930}, reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url[:70]) if r.url.startswith('http') else None)
    # A private copy makes module locals visible for geometry and paper tests.
    local=dest/'verify.html'
    local.write_bytes(file.read_bytes().replace(b'\nrender();\n',b'\nrender();\nwindow.qa={sheets,render,diagram,sheetBody,paperIndex,library,statistics,selectSpot,locateVerse,chapterText,parseReference};\n'))
    page.goto(local.as_uri());page.wait_for_function('window.qa !== undefined')
    page.evaluate('document.fonts.ready')
    print(page.title(),flush=True)
    slugs=page.evaluate('qa.sheets.map(p=>p.slug)')
    assert len(set(slugs))==29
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
                      const slug=location.hash.slice(1).split('?')[0];
                      const bookData=JSON.parse(document.querySelector('#source').textContent);
                      const sourceText=(id,ch,v)=>qa.chapterText(bookData.books[id-1],ch)[v-1];
                      const rows=[...document.querySelectorAll('.letter-row')];
                      const limits=[[2,1,7],[2,8,11],[2,12,17],[2,18,29],[3,1,6],[3,7,13],[3,14,22]];
                      if(slug==='churches'&&rows.length!==7)bad.push('church rows');
                      for(const b of document.querySelectorAll('[data-choice]')){
                         const k=+b.dataset.choice;
                         if(k<0)continue;
                         b.click();
                         const panel=document.querySelector('.explanation.lit');
                         if(!panel?.querySelector('.caption').textContent||b.getAttribute('aria-pressed')!=='true')bad.push('spot');
                         if(!panel)continue;
                         if(panel.scrollWidth>panel.clientWidth+1)bad.push(['evidence overflow',k]);
                         if(rows.length){
                           const [ch,start,end]=limits[k];
                           if(b.querySelectorAll('.units i').length!==end-start+1||b.clientHeight<44)bad.push(['church size',k]);
                           if(panel.querySelector('.read-address').dataset.rev!==[ch,start,end].join('.'))bad.push(['address',k]);
                           const claims=[...panel.querySelectorAll('.citation')];
                           if(claims.length!==2)bad.push('missing quotations');
                           for(const div of claims){
                             const [chapter,v]=div.querySelector('button').dataset.rev.split('.').map(Number);
                             const quote=div.querySelector('q').textContent.replaceAll('…','');
                             if(chapter!==ch||v<start||v>end||!sourceText(66,ch,v).includes(quote))bad.push(['quote',k,v]);
                           }
                           const closing=[...panel.querySelectorAll('.last-words li')];
                           const order=closing.map(el=>el.className).join();
                           const text=closing.map(el=>el.querySelector('p').textContent).join(' ');
                           const first=[7,11,17,26,5,12,21][k];
                           const expected=qa.chapterText(bookData.books[65],ch).slice(first-1,end).join(' ');
                           if(order!==(k<3?'call,gift':'gift,call')||text!==expected)bad.push(['ending',k]);
                           const comparison=document.querySelector('#compare-sources').hash;
                           if(!comparison.includes('a=REV.'+ch+'&b=REV.'+(ch===2?3:2)))bad.push(['pair',k]);
                         }else{
                           const {verse:[id,ch,label],links}=bookData.witnesses[slug][k];
                           const key=panel.querySelector('[data-witness="key"]');
                           const v=+label.split(':')[1];
                           if(key?.textContent!==label||key?.nextElementSibling?.textContent!==sourceText(id,ch,v))bad.push(['source',k]);
                           const texts=[...panel.querySelectorAll('[data-witness]')].map(t=>t.textContent);
                           if(!links.every(r=>texts.includes(r[2])))bad.push(['context',k]);
                         }
                      }
                      if(slug==='loaves'){
                        if(document.querySelectorAll('.meal-fact').length!==4||document.querySelectorAll('.meal-text mark').length!==2)bad.push('missing meal proof');
                      }else if(slug==='harmony'){
                        if(document.querySelectorAll('.four-bars i').length!==89||document.querySelectorAll('.four-verse').length!==4)bad.push('gospel charts');
                      }else if(slug==='echoes'){
                        if(document.querySelectorAll('.echo-proof blockquote mark').length!==2)bad.push('echo map');
                      }else if(slug==='psalms'){
                        if(document.querySelectorAll('[data-ps-v]').length!==176||document.querySelectorAll('[data-ps-short]').length!==2)bad.push('psalm map');
                      }else document.querySelector('[data-choice="-1"]').click();
                      for(const b of document.querySelectorAll('[data-ref]')){
                        b.click();if(!document.querySelector('dialog').open||!document.querySelector('#passage sup'))bad.push('passage');
                      }
                      // Test browser history separately from this synchronous geometry loop.
                      document.querySelector('dialog').close();
                      history.replaceState(null,'');
                      return bad;
                    }""")
                    if issues:problems.append((slug,width,issues))
                    if os.getenv('FRAMES') and mode=='light' and width in [390,1366]:page.locator({'gospels':'#name-study','loaves':'#meal-study','psalms':'#ps-study','echoes':'#echo-study','harmony':'#four-study'}.get(slug,'.canvas')).screenshot(path=dest/(str(width)+'-'+slug+'.png'))
                if mode=='light' and width==1366 and slug=='books':
                    page.select_option('#book0','PSA');page.select_option('#book1','JON')
                    page.locator('#chart0 .scrub').fill('118')
                    assert '176' in page.locator('#chart0 .chosen b').inner_text()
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
                    assert page.locator('.tile').count()==29
            page.evaluate('window.gc?.()')
            print(width,mode,'tested',flush=True)
    # Book names, content, native selectors and layout near the header breakpoints.
    page.evaluate("history.replaceState(null,'','#books?a=2TH.3&b=PSA.118');qa.render()")
    page.evaluate('document.fonts.ready')
    for w in [320,360,375,390,412,520,560,750,751,768,820,850,851,925,926,970,994,1024,1366,1920]:
        page.set_viewport_size(dict(width=w,height=870))
        problems_here=page.evaluate("""()=>{
          const rect=q=>document.querySelector(q).getBoundingClientRect(), bad=[];
          const center=rect('nav');
          if(Math.abs(center.x+center.width/2-innerWidth/2)>1)bad.push('nav');
          if(document.documentElement.scrollWidth>innerWidth+1)bad.push('overflow');
          if(innerWidth>750){
            if(rect('.brand').right>center.left||rect('.utilities').left<center.right)bad.push('mast');
            for(const metric of ['top','bottom']){
              if(Math.abs(rect('#chart0 .bars')[metric]-rect('#chart1 .bars')[metric])>1)bad.push('axis');
            }
          }
          for(const node of document.querySelectorAll('.volume,.chapter-grid,.navigator,.preset-list,.difference,.gaps,.parallel,.chosen,.book-picker,.chart-actions')){
            if(node.scrollWidth>node.clientWidth+1&&node.clientWidth)bad.push(node.className);
          }
          if(rect('#chart1 .read-book').right+2>rect('#chart1 summary').left)bad.push('read actions');
          return bad;
        }""")
        if problems_here:problems.append((w,problems_here))
    page.set_viewport_size(dict(width=1366,height=930))
    page.click('[data-pair="0"]')
    page.hover('#chart0 .bars i:nth-child(2)')
    assert 'Глава 2' in page.inner_text('#chart0 .chart-tip')
    page.click('#read-pair')
    page.click('#pair-jump')
    assert page.locator('.paired [data-column="1"] .emphasis').first.get_attribute('data-v')=='23'
    assert page.locator('.paired [data-column="0"] .emphasis').count()==17
    page.click('#close')
    page.select_option('#chart0 .chosen select','2')
    page.click('#chart0 .read-book')
    assert page.locator('#passage p[data-v]').count()==23
    page.keyboard.press('Escape')
    page.click('nav a[href="#home"]')
    page.click('nav a[href="#books"]')
    page.select_option('#chart0 .chosen select','2')
    page.go_back()
    page.wait_for_selector('.front')
    page.click('nav a[href="#books"]')
    assert page.input_value('#chart0 .chosen select')=='2'
    page.click('nav a[href="#library"]')
    page.click('nav a[href="#books"]')
    assert page.input_value('#chart0 .chosen select')=='2'
    page.keyboard.press('/')
    page.fill('#find','1 Кор 13:4–7')
    page.locator('.hit').first.click()
    assert page.locator('.emphasis').count()==4
    page.click('#back-hits')
    page.fill('#find','блаженны миротворцы')
    page.wait_for_function("document.querySelector('.hit')?.textContent.includes('Матфея 5:9')")
    page.locator('.hit').first.click()
    assert page.locator('.emphasis[data-v="9"]').is_visible()
    page.click('#back-hits')
    page.fill('#find','Ин 3:90')
    page.wait_for_function("document.querySelector('.find-status').textContent.includes('Проверьте')")
    assert page.locator('.hit').count()==0
    page.fill('#find','Ин 3:16')
    page.press('#find','Enter')
    assert page.locator('.emphasis[data-v="16"]').is_visible()
    page.click('#close')
    assert page.evaluate("""()=>{
        let verses=0,chapters=0;
        for(const book of JSON.parse(document.querySelector('#source').textContent).books){
          const ref=qa.parseReference(book.short+' 1:1');
          if(ref?.book?.code!==book.code)return book.code;
          for(const [k,n] of book.chapters.entries()){
            const lines=qa.chapterText(book,k+1);
            if(lines.length!==n||lines.some(v=>!v.trim()))return [book.code,k+1];
            verses+=n;chapters++;
          }
        }
        return verses===31169&&chapters===1189;
    }""") is True
    print('Lookup, book names, dual reading and 20 widths tested',flush=True)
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
    # A pointer reveals an underline on the label only. Current section has no permanent underline.
    page.evaluate("history.replaceState(null,'','#churches');qa.render()")
    page.mouse.move(1,1)
    assert page.evaluate("""()=>{
      const active=document.querySelector('nav [aria-current]');
      return getComputedStyle(active,'::before').content==='none'&&getComputedStyle(active,'::after').content==='none'&&
        getComputedStyle(active.querySelector('span'),'::after').transform.startsWith('matrix(0,')&&
        getComputedStyle(active).color!==getComputedStyle(document.querySelector('nav a')).color;
    }""")
    page.hover('nav a[href="#books"]')
    assert page.evaluate("""()=>{
      const bar=getComputedStyle(document.querySelector('nav [href="#books"] span'),'::after');
      return bar.transform.startsWith('matrix(1,')&&bar.height==='1px'&&bar.bottom==='-3px';
    }""")
    page.mouse.move(1,1)
    assert page.evaluate("getComputedStyle(document.querySelector('nav [href=\"#books\"] span'),'::after').transform.startsWith('matrix(0,')")
    for mode in ('light','dark'):
        page.evaluate("m=>document.documentElement.dataset.theme=m",mode)
        assert page.evaluate("""m=>{
           const control=document.querySelector('#theme'),box=control.getBoundingClientRect();
           const moon=control.querySelector('.icon-moon'),sun=control.querySelector('.icon-sun');
           const glyph=m==='dark'?sun:moon,rect=glyph.getBoundingClientRect();
           return Math.abs(rect.x+rect.width/2-box.x-box.width/2)<.5&&Math.abs(rect.y+rect.height/2-box.y-box.height/2)<.5&&
             rect.width===20&&rect.height===20&&box.height===44&&box.width===44&&getComputedStyle(control).borderTopWidth==='0px'&&
             getComputedStyle(glyph).opacity==='1'&&getComputedStyle(m==='dark'?moon:sun).opacity==='0'&&getComputedStyle(sun).color==='rgb(245, 197, 66)';
        }""",mode)
    for w in [320,360,375,390,412,480,505,506,600,750,751,844,920,921,960,1024,1100,1101,1280,1366,1920]:
        page.set_viewport_size(dict(width=w,height=810))
        bad=page.evaluate("""()=>{
          const bad=[];
          const boxes=sel=>[...document.querySelectorAll(sel)];
          const overflowing=n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1;
          const rows=boxes('.letter-row');
          for(const [k,row] of rows.entries()){
            row.click();
            if(innerWidth<document.documentElement.scrollWidth-1||
               boxes('.letter-row,.units,.letter-name,.letter-range,.selected-heading,.citation,.letter-step,.phase,.order-label,#letter-proof').some(overflowing))bad.push(k);
            const marks=[...row.querySelectorAll('i')].map(el=>el.getBoundingClientRect());
            if(marks.some((r,i)=>i>0&&marks[i-1].right>r.left+.01))bad.push(['diamonds',k]);
          }
          document.querySelector('[data-choice="-1"]').click();
          if(boxes('.order-pair span').some(overflowing))bad.push('intro');
          return bad;
        }""")
        if bad:problems.append(('churches',w,bad))
    page.set_viewport_size(dict(width=1366,height=930))
    page.focus('.letter-row[data-choice="2"]')
    page.keyboard.press('Enter')
    assert page.text_content('.selected-heading strong')=='Пергам'
    page.click('.compare-letters')
    assert page.evaluate("""()=>{
      const boxes=[...document.querySelectorAll('.end-pair select')];
      const data=JSON.parse(document.querySelector('#source').textContent);
      const rev=data.books[65];
      const verses=[[2,7,7],[2,11,11],[2,17,17],[2,26,29],[3,5,6],[3,12,13],[3,21,22]];
      let total=0;
      for(let i=0;i<7;i++)for(let j=i+1;j<7;j++){
        for(const [k,idx] of [i,j].entries()){
          boxes[k].value=String(idx);boxes[k].dispatchEvent(new Event('change'));
        }
        for(const [k,idx] of [i,j].entries()){
          const [ch,start,last]=verses[idx];
          const text=[...boxes[k].nextElementSibling.querySelectorAll('li p')].map(n=>n.textContent).join(' ');
          if(text!==qa.chapterText(rev,ch).slice(start-1,last).join(' '))return false;
        }
        total++;
      }
      return total===21;
    }""")
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog',state='hidden')
    assert page.text_content('.selected-heading strong')=='Пергам'
    print('GB header, 72 selections, 7 church readings, 21 layouts and 21 closing pairs tested',flush=True)
    # Each stop must highlight precisely the supplied source form in its verse.
    page.evaluate("history.replaceState(null,'','#gospels?line=99.0');qa.render()")
    assert page.get_attribute('#name-study','data-line')=='14.43'
    assert page.evaluate("""()=>{
      const {sequences,books}=JSON.parse(document.querySelector('#source').textContent);
      const panes=[...document.querySelectorAll('.name-pane')];
      const addresses=new Set();
      for(const [i,pane] of panes.entries()){
        const seq=sequences[i].occurrences;
        const slider=pane.querySelector('input'),select=pane.querySelector('select');
        const book=books[i?41:39],no=i?3:1;
        if(+slider.max!==seq.length||select.length!==seq.length)return 'steps';
        for(const [k,item] of seq.entries()){
          const v=+item.ref.split(':')[1];
          const target=k%2?slider:select;
          target.value=k+1;
          target.dispatchEvent(new Event(k%2?'input':'change'));
          const verse=pane.querySelector('blockquote');
          if(verse.textContent!==qa.chapterText(book,no)[v-1]||
             verse.querySelectorAll('mark').length!==1||verse.querySelector('mark').textContent!==item.sourceForm||
             pane.querySelector('.name-source button').textContent!==item.ref)return item.ref;
          if(+slider.value!==k+1||select.value!==slider.value||
             pane.querySelector('.name-track i.here')!==pane.querySelectorAll('.name-track i')[k]||
             pane.querySelector('strong').textContent!==item.name)return item.name;
          if(pane.querySelector('[data-step="-1"]').disabled!==(k===0)||
             pane.querySelector('[data-step="1"]').disabled!==(k===seq.length-1))return 'limits';
          if(pane.querySelectorAll('.namesakes button').length!==seq.filter(o=>o.name===item.name).length-1)return 'same';
          if(new URLSearchParams(location.hash.split('?')[1]).get('line').split('.')[i]!==slider.value)return 'url';
          addresses.add(item.occurrenceId);
        }
      }
      return addresses.size;
    }""")==118
    for w in [320,360,361,375,390,412,465,466,520,560,680,750,751,760,761,844,920,921,960,1020,1021,1100,1366,1920]:
        page.set_viewport_size(dict(width=w,height=810))
        bad=page.evaluate("""()=>{
          const issues=[];
          for(const stop of document.querySelectorAll('[data-stop]')){
            stop.click();
            for(const node of document.querySelectorAll('.name-steps,.name-steps button,.name-pane,.name-head,.name-tools,.name-source,.name-track,.name-limits,.name-steps label')){
              if(node.scrollWidth>node.clientWidth+1)issues.push([node.className,node.scrollWidth,node.clientWidth]);
            }
            if(document.documentElement.scrollWidth>innerWidth+1)issues.push('window');
          }
          return issues;
        }""")
        if bad:problems.append(('names',w,bad))
    page.set_viewport_size(dict(width=1366,height=930))
    page.fill('#name-query','Иосифов')
    assert page.locator('#name-hits button').count()==4
    page.fill('#name-query','несуществующее')
    assert page.locator('#name-hits button').count()==0
    page.press('#name-query','Escape')
    page.focus('.name-pane:last-child input')
    page.keyboard.press('End')
    assert page.inner_text('.name-pane:last-child strong')=='Адам'
    page.keyboard.press('ArrowLeft')
    assert page.inner_text('.name-pane:last-child strong')=='Сиф'
    page.click('[data-stop="15.42"]')
    page.click('#names-together')
    assert page.locator('.parallel-text mark').all_text_contents()==['Соломона','Нафанов']
    page.click('#pair-full')
    assert page.locator('.paired .emphasis mark').all_text_contents()==['Соломона','Нафанов']
    page.click('#pair-jump')
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog',state='hidden')
    page.click('#compare-sources')
    page.click('#swap')
    assert page.get_attribute('#related a','href')==page.get_attribute('.return-link','href')
    for query,code in [('Матфей','MAT'),('Мф.','MAT'),('Лука','LUK'),('Лк','LUK'),('Мк','MRK'),('Псалом','PSA'),('Апокалипсис','REV')]:
        page.fill('.booksearch',query)
        assert page.locator('.ranking button').count()==1,query
        assert page.get_attribute('.ranking button','data-book')==code
    page.click('#related a')
    assert page.get_attribute('#name-study','data-line')=='15.42'
    page.reload()
    page.wait_for_selector('#name-study')
    assert page.get_attribute('#name-study','data-line')=='15.42'
    print('118 names with original readings, 24 widths, shared comparison links and book aliases tested',flush=True)
    # Reconstruct the population directly from the verse arrays rather than the chart model.
    page.evaluate("history.replaceState(null,'','#books?panel=lengths&pin=XYZ.5&size=100&part=9&leaf=999');qa.render()")
    assert page.input_value('#size-chooser')=='22'
    assert page.locator('#drop-pin').count()==0
    assert page.evaluate("""()=>{
      const data=JSON.parse(document.querySelector('#source').textContent);
      const groups=new Map(),totals=[0,0],bands=Array.from({length:9},()=>[0,0]);
      for(const [index,b] of data.books.entries()){
        const side=index>=39?1:0;
        const text=JSON.parse(document.querySelector('#text-'+b.code).textContent);
        for(const [ch,verses] of text.entries()){
          const n=verses.length;
          if(!groups.has(n))groups.set(n,[]);
          groups.get(n).push(b.code+'.'+(ch+1));
          totals[side]++;bands[Math.min(Math.ceil(n/10),9)-1][side]++;
        }
      }
      if(totals.join('/')!=='929/260'||groups.get(22).length!==55||groups.get(176).join()!=='PSA.118'||groups.get(2).join()!=='PSA.116')return 'counts';
      for(const share of [0,1]){
        document.querySelectorAll('[data-share]')[share].click();
        const value=(n,side)=>share?n/totals[side]:n;
        const top=Math.max(...bands.flatMap(pair=>pair.map(value)));
        for(const [i,row] of document.querySelectorAll('[data-band]').entries()){
          for(const [side,cell] of row.querySelectorAll('span').entries()){
            const n=bands[i][side],v=value(n,side);
            const el=row.querySelectorAll('i')[side],actual=parseFloat(getComputedStyle(el,':before').width)||0;
            if(Math.abs(actual-v/top*el.getBoundingClientRect().width)>.2)return ['scale',share,i,side];
            if(Math.abs(parseFloat(cell.textContent.replace(',','.'))-(share?100*v:v))>.051)return ['label',share,i,side];
          }
        }
      }
      document.querySelector('[data-share="0"]').click();
      const pick=document.querySelector('#size-chooser');
      if(pick.length!==groups.size)return 'missing length';
      const seen=new Set();
      for(const option of pick.options){
        const n=+option.value;
        pick.value=n;pick.dispatchEvent(new Event('change'));
        const bars=[...document.querySelectorAll('[data-size]')];
        const max=Math.max(...bars.map(b=>groups.get(+b.dataset.size)?.length||0));
        for(const bar of bars){
          const at=+bar.dataset.size,num=groups.get(at)?.length||0;
          if(+bar.querySelector('span').textContent!==num||bar.disabled!==!num||
             bar.getAttribute('aria-pressed')!==String(n===at)||
             Math.abs(parseFloat(bar.querySelector('i').style.height)-100*num/max)>.002)return ['column',n,at];
        }
        const found=[],more=document.querySelector('[data-leaf="1"]');
        for(let i=0;i<20;i++){
          for(const button of document.querySelectorAll('[data-open-chapter]')){
            const id=button.dataset.openChapter;
            if(seen.has(id))return ['duplicate',id];
            seen.add(id);found.push(id);
          }
          if(more.disabled)break;
          more.click();
        }
        if(found.join()!==groups.get(n).join())return ['results',n];
      }
      return seen.size;
    }""")==1189
    # Open a fresh document for layout and keyboard checks after enumerating every page.
    page.reload()
    page.wait_for_selector('#size-chooser')
    for w in [320,340,360,375,390,412,480,520,560,610,720,750,751,800,844,900,901,920,970,1024,1130,1131,1366,1920]:
        page.set_viewport_size(dict(width=w,height=810))
        bad=page.evaluate("""()=>{
          const bad=[];
          for(const [share,n] of [[0,22],[1,176],[1,2]]){
            document.documentElement.dataset.theme=share?'dark':'light';
            document.querySelectorAll('[data-share]')[share].click();
            document.querySelector('[data-jump="'+n+'"]').click();
            const check='.length-chart,.length-detail,.length-tools,.length-heading,.length-layout,.length-mode,.band-head,.length-entry,.size-controls,.length-study .examples,.length-study .preset-list,#size-bars,[data-size],[data-band],.length-proof';
            for(const node of document.querySelectorAll(check)){
              if(node.clientWidth&&node.scrollWidth>node.clientWidth+1)bad.push([n,node.className,node.scrollWidth,node.clientWidth]);
            }
            for(const cell of document.querySelectorAll('[data-size]')){
              const a=cell.querySelector('span').getBoundingClientRect(),b=cell.getBoundingClientRect();
              if(a.top<b.top-1||a.left<b.left||a.right>b.right||b.width<24)bad.push('bar');
            }
            for(const row of document.querySelectorAll('[data-band]')){
              if(row.clientHeight<43||row.getBoundingClientRect().height<44)bad.push('row');
              for(const label of row.querySelectorAll('span'))if(label.scrollWidth>label.clientWidth+1)bad.push(label.textContent);
            }
            if(document.documentElement.scrollWidth>innerWidth+1)bad.push('window');
          }
          return bad;
        }""")
        if bad:problems.append(('lengths',w,bad))
    page.set_viewport_size(dict(width=1366,height=930))
    page.press('[data-band="0"]','ArrowDown')
    page.keyboard.press('Enter')
    assert page.get_attribute('[data-band="1"]','aria-pressed')=='true'
    page.press('[data-size="12"]','ArrowLeft')
    assert page.input_value('#size-chooser')=='11'
    page.click('#comparison-link')
    page.fill('.booksearch','Ин')
    assert page.locator('.ranking button').count()==1 and page.get_attribute('.ranking button','data-book')=='JHN'
    page.fill('.booksearch','Пс 151')
    assert page.locator('.ranking button').count()==0 and '150' in page.inner_text('.result')
    page.fill('.booksearch','Пс 118:176')
    assert '176 стихов' in page.inner_text('.ranking .rank-chapter')
    page.press('.booksearch','Enter')
    assert page.input_value('#book0')=='PSA' and page.input_value('#chart0 .chosen select')=='118'
    page.select_option('#book0','LAM')
    for expected in [2,4,5,1]:
        page.click('#chart0 .extremes [data-ties]:first-child')
        assert page.input_value('#chart0 .chosen select')==str(expected)
    page.select_option('#book0','PHP')
    for expected in [2,1,2]:
        page.click('#chart0 .extremes [data-ties]:nth-child(2)')
        assert page.input_value('#chart0 .chosen select')==str(expected)
    print('Chapter distribution, percentages, all 1189 results, 24 layouts, aliases and tied extrema tested',flush=True)
    # Rebuild the inverse map from the original ranges without calling the app's index.
    page.evaluate("history.replaceState(null,'','#library?view=verses');qa.render()")
    mapping=page.evaluate("""()=>{
      const $=s=>document.querySelector(s),data=JSON.parse($('#source').textContent),byChapter=new Map();
      for(const p of qa.sheets){
        const witnesses=data.witnesses[p.slug]||[];
        for(const [id,ch,label] of [...p.refs,...witnesses.flatMap(w=>w.links)]){
          const book=data.books[id-1],key=book.code+'.'+ch;
          if(!byChapter.has(key))byChapter.set(key,Array.from({length:book.chapters[ch-1]},()=>new Map()));
          for(const piece of label.split(':')[1].split(',')){
            const [a,b=a]=piece.split('–').map(Number);
            for(let v=a;v<=b;v++){
              const ref=book.short+' '+ch+':'+v;
              let direct=witnesses.some(w=>w.verse[2]===ref);
              if(['psalms','echoes','harmony'].includes(p.slug))direct=true;
              if(p.slug==='loaves')direct=id===40&&ch===16?[9,10].includes(v):id===41&&ch===8&&v>=14?[19,20].includes(v):true;
              if(p.slug==='gospels')direct=data.sequences.some(s=>s.occurrences.some(o=>o.ref===ref));
              if(p.slug==='churches')direct=p.spots.some(([,,,r])=>ch===r.ch&&
                 (r.quotes.some(([n])=>n===v)||(v>=r.promiseStart&&v<=r.last)));
              byChapter.get(key)[v-1].set(p.slug,direct);
            }
          }
        }
      }
      const jump=$('#guide-jump'),slider=$('#guide-slider');
      if(jump.options.length!==byChapter.size+1)throw Error('wrong chapter list');
      let total=0,links=0,quotes=0,slots=0,extras=0;
      const drawings=new Set();
      for(const [key,rows] of byChapter){
        const [code,ch]=key.split('.'),book=data.books.find(b=>b.code===code);
        jump.value=key;jump.dispatchEvent(new Event('change'));
        if($('#guide-book').value!==code||$('#guide-ch').value!==ch||+slider.max!==rows.length)throw Error(key);
        const bars=[...document.querySelectorAll('#guide-bars i')],top=Math.max(...rows.map(r=>r.size));
        for(const [i,row] of rows.entries()){
          const ref=book.short+' '+ch+':'+(i+1),direct=[...row.values()].filter(Boolean).length;
          slots++;links+=row.size;quotes+=direct;if(row.size)total++;
          if(+bars[i].dataset.count!==row.size||+bars[i].dataset.direct!==direct||
             Math.abs(parseFloat(bars[i].style.getPropertyValue('--height'))-100*row.size/top)>0.001)throw Error('bar '+ref);
          slider.value=i+1;slider.dispatchEvent(new Event('input'));
          if($('#guide-quote').textContent!==qa.chapterText(book,+ch)[i]||$('#guide-ref').textContent!==ref||
             !bars[i].classList.contains('current'))throw Error('verse '+ref);
          const targets=[...document.querySelectorAll('.source-link')];
          if(targets.length!==row.size||new Set(targets.map(a=>a.dataset.sheet)).size!==row.size)throw Error('count '+ref);
          for(const a of targets){
            const slug=a.dataset.sheet,params=new URL(a.href).hash.split('?'),args=new URLSearchParams(params[1]);
            if(!row.has(slug)||params[0]!=='#'+slug||args.get('q')!==ref||args.get('view')!=='verses')throw Error('link '+ref);
            const quoted=a.querySelector('.source-meta').textContent.startsWith('Цитата');
            if(quoted!==row.get(slug))throw Error('key '+ref+' '+slug);
            drawings.add(slug);
            const pick=+args.get('pick');
            if(slug==='churches'&&+ch!==1){
              const letter=qa.sheets.find(p=>p.slug===slug).spots[pick-1][3];
              if(letter.ch!==+ch||i+1<letter.first||i+1>letter.last)throw Error('church '+ref);
            }else if(!['gospels','loaves','psalms','echoes','harmony'].includes(slug)&&quoted&&data.witnesses[slug]?.[pick-1]?.verse[2]!==ref)throw Error('target '+ref);
          }
          for(const a of document.querySelectorAll('.alternative')){
            const [slug,q]=a.hash.slice(1).split('?'),args=new URLSearchParams(q);
            const spot=data.witnesses[slug][+args.get('pick')-1];
            if(args.get('q')!==ref||!spot.links.some(([id,no,label])=>{
              const [start,end=start]=label.split(':')[1].split('–').map(Number);
              return data.books[id-1].code===code&&no===+ch&&i+1>=start&&i+1<=end;
            }))throw Error('alternative '+ref);
            extras++;
          }
        }
      }
      return {total,slots,links,quotes,extras,chapters:byChapter.size,drawings:drawings.size};
    }""")
    print('Independent concordance of drawings',mapping,flush=True)
    assert mapping['chapters']==95 and mapping['total']==779 and mapping['drawings']==29 and mapping['extras']==30
    assert mapping['quotes']==488 and mapping['links']==921 and mapping['slots']==3332
    assert page.evaluate("""()=>{
      const original=window.print;
      let calls=0;
      try{
        window.print=()=>calls++;
        for(const p of qa.sheets){
          history.replaceState(null,'','#'+p.slug);qa.render();
          document.querySelector('#print').click();
        }
      }finally{window.print=original}
      return calls;
    }""")==29
    page.evaluate("history.replaceState(null,'','#library?view=verses');qa.render()")
    page.set_viewport_size(dict(width=1366,height=940))
    for sample in ['Мф 1:6','Быт 10:7','Лк 3:30','Мк 8:19','Откр 2:17']:
        page.click('[data-sample="'+sample+'"]')
        assert page.text_content('#guide-ref')==sample
    page.click('[data-sample="Мф 1:6"]')
    page.focus('#guide-slider')
    page.keyboard.press('ArrowLeft')
    assert page.input_value('#guide-v')=='5'
    page.keyboard.press('End')
    assert page.input_value('#guide-v')=='25'
    page.keyboard.press('Home')
    page.keyboard.press('Enter')
    assert page.locator('.emphasis[data-v="1"]').count()==1
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog',state='hidden')
    for num in (2,7,13,22,25,1):
        width=page.locator('#guide-slider').bounding_box()['width']
        page.locator('#guide-slider').click(position={'x':width*(num-.5)/25,'y':35})
        assert page.input_value('#guide-v')==str(num),(num,page.input_value('#guide-v'))
    guide_widths=[320,345,360,361,375,390,412,440,470,471,520,560,630,631,700,750,751,800,860,900,901,970,1024,1050,1280,1920]
    for code,ch,v in [('MAT',1,6),('PSA',118,176),('1CH',3,5),('GEN',48,14),('JHN',3,16),('REV',2,17)]:
        page.select_option('#guide-book',code)
        page.select_option('#guide-ch',str(ch))
        page.select_option('#guide-v',str(v))
        for width in guide_widths:
            page.set_viewport_size(dict(width=width,height=930))
            bad=page.evaluate("""()=>{
              const $=s=>document.querySelector(s),ctx=document.createElement('canvas').getContext('2d');
              const all=[...document.querySelectorAll('.guide-tools,.plot-title,.plot-foot,.source-link,.guide-line,.guide-actions,.guide-body,.guide-examples,.other-spots')];
              const bad=all.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className);
              if(document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
              for(const el of document.querySelectorAll('.guide-tools select')){
                const style=getComputedStyle(el);
                ctx.font=style.fontSize+' '+style.fontFamily;
                if(ctx.measureText(el.selectedOptions[0].textContent).width+parseFloat(style.paddingLeft)+18>el.clientWidth)bad.push(el.id);
              }
              const bars=$('#guide-bars').getBoundingClientRect();
              if(!$('.plot-zone.no-citations'))for(const label of document.querySelectorAll('#guide-levels span')){
                const r=document.createRange();r.selectNodeContents(label);
                if(r.getBoundingClientRect().right>bars.left)bad.push('y axis');
              }
              const link=$('#back-catalog').getBoundingClientRect(),h=$('h1').getBoundingClientRect();
              if(link.bottom>h.top&&link.top<h.bottom&&link.left<h.right&&link.right>h.left)bad.push('heading');
              return bad;
            }""")
            if bad:problems.append(('guide',code,width,bad))
    print('Guide navigation, 26 layouts and 29 print triggers tested',flush=True)
    # Each source can be read on either side. Check every ordered pair and every topic.
    page.evaluate("history.replaceState(null,'','#loaves');qa.render()")
    pairs=page.evaluate("""()=>{
      const $=s=>document.querySelector(s),data=JSON.parse($('#source').textContent);
      const stories=data.meals.filter(r=>r.episode!==2);
      const set=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))};
      const refs={mt14:[14,17,17,19,21,20],mk6:[34,38,38,41,44,43],lk9:[11,13,13,16,14,17],
        jn6:[5,9,9,11,10,13],mt15:[32,36,34,36,38,37],mk8:[2,6,7,6,9,8]};
      let cases=0;
      const restore=history.replaceState;
      try{
        // Exercise the data matrix without flooding history. Test real URLs in the touch flow.
        history.replaceState=()=>{};
        for(const a of stories)for(const b of stories){
          if(a===b)continue;
          if($('#meal-book-1').value===a.key)$('#meal-swap').click();
          set($('#meal-book-0'),a.key);set($('#meal-book-1'),b.key);
          const pair=a.key+'.'+b.key;
          if($('#meal-study').dataset.pair!==pair)throw Error(pair);
          for(const [i,s] of [a,b].entries()){
            const disabled=$('#meal-book-'+i+' option:disabled');
            if(disabled?.value!==[b,a][i].key)throw Error('duplicate '+pair);
            const counts=s.episode?[7,0,0,7]:[5,2,0,12];
            for(const [k,row] of document.querySelectorAll('.meal-fact').entries()){
              const n=row.children[2*i].querySelectorAll('svg>g').length;
              if(n!==counts[k])throw Error('symbols '+pair+' '+i+' '+k);
            }
          }
          for(const [k,topic] of ['start','bread','fish','share','crowd','rest'].entries()){
            set($('#meal-topic'),topic);
            for(const [i,s] of [a,b].entries()){
              const box=$('#meal-verse-'+i),passage=box.closest('.meal-text').querySelector('blockquote');
              const book=data.books.find(x=>x.code===s.code),v=refs[s.key][k];
              if(+box.value!==v||passage.textContent!==qa.chapterText(book,s.ch)[v-1]||
                !Array.from(passage.querySelectorAll('mark')).some(m=>m.textContent===s.facts[topic].phrase))throw Error(pair+' '+topic+' '+i);
            }
            cases++;
          }
        }
      }finally{history.replaceState=restore}
      return cases;
    }""")
    assert pairs==180
    page.emulate_media(media='print')
    assert page.locator('#meal-study').is_visible() and page.locator('.loaves-sheet .canvas').is_hidden()
    assert page.locator('.meal-source strong').all_text_contents()==['Мк 8:1–9','Мф 15:32–39']
    page.emulate_media(media='screen')
    # Open every direct citation from the six narratives and the two conversations.
    reached=page.evaluate("""()=>{
      const $=s=>document.querySelector(s),data=JSON.parse($('#source').textContent);
      let count=0;
      for(const row of data.meals){
        const book=data.books.find(b=>b.code===row.code);
        for(let i=row.first;i<=row.last;i++){
          if(row.episode===2&&!Object.values(row.facts).some(f=>f.v===i))continue;
          const ref=book.short+' '+row.ch+':'+i;
          history.replaceState(null,'','#loaves?view=verses&q='+encodeURIComponent(ref));qa.render();
          const selector=row.episode===2?'.memory-pair span':'.meal-text blockquote';
          const txt=qa.chapterText(book,row.ch)[i-1];
          if(!Array.from(document.querySelectorAll(selector)).some(n=>n.textContent===txt))throw Error('missing '+ref);
          count++;
        }
      }
      return count;
    }""")
    assert reached==68
    for theme in ['light','dark']:
        page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
        for width in guide_widths:
            page.set_viewport_size(dict(width=width,height=920))
            bad=page.evaluate("""()=>{
              const $=s=>document.querySelector(s),bad=[];
              for(const pair of ['mk6.mk8','mt14.mt15','mk6.jn6','mt15.mk8']){
                $('[data-meal-preset="'+pair+'"]').click();
                for(const n of document.querySelectorAll('.meal-fact,.meal-fact>span,.meal-source,.meal-ref,.meal-text,.meal-presets,.meal-compare,.memory-end,.memory-pair')){
                  if(n.scrollWidth>n.clientWidth+1)bad.push([pair,n.className,n.scrollWidth-n.clientWidth]);
                }
                for(const n of document.querySelectorAll('.meal-icons svg')){
                  const unit=n.getBoundingClientRect().width/n.children.length;
                  if(unit<12)bad.push(['small symbols',pair,unit]);
                }
                if(document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
              }
              return bad;
            }""")
            if bad:problems.append(('loaves',width,bad))
    print('Six accounts, 180 comparisons, 68 exact quotations, 26 widths in both themes tested',flush=True)
    # Reconstruct word hits from the scripture text, independently of psalm-data.mjs.
    import re
    psalms=page.evaluate("JSON.parse(document.querySelector('#text-PSA').textContent)")
    patterns={'word':'слов(о|а|у|е)?','law':'закон(е|а|ом|у)?','heart':'сердц(е|а|ем)',
              'path':'пут(ь|и|ями|ем|ях)','command':'заповед(ь|и|ей|ях|ями|ям|ью)'}
    expected={key:[i for i,line in enumerate(psalms[117],1) if any(re.fullmatch(pattern,w) for w in re.findall('[а-я]+',line.lower().replace('ё','е')))] for key,pattern in patterns.items()}
    assert [len(v) for v in expected.values()]==[42,25,15,18,23]
    page.evaluate("history.replaceState(null,'','#home');qa.render()")
    assert page.evaluate("""terms=>{
      const $=s=>document.querySelector(s);
      for(const [key,verses] of Object.entries(terms)){
        $('[data-ps-preview="'+key+'"]').click();
        const bins=[...document.querySelectorAll('.ps-hist a')];
        if(bins.length!==22)throw Error('histogram');
        const counts=bins.map((_,n)=>verses.filter(v=>Math.floor((v-1)/8)===n).length);
        const peaks=bins.filter((_,i)=>counts[i]===Math.max(...counts));
        if(peaks.map(a=>a.hash).join()!==[...document.querySelectorAll('#ps-peak a')].map(a=>a.hash).join())throw Error('peak links');
        if(bins.some((a,i)=>a.classList.contains('ps-maximum')!==peaks.includes(a)))throw Error('peaks');
        for(const [n,bar] of bins.entries()){
          const a=1+n*8,hits=verses.filter(v=>v>=a&&v<a+8);
          const target=new URLSearchParams(bar.hash.split('?')[1]);
          if(+bar.querySelector('b').textContent!==hits.length||+target.get('psv')!==(hits[0]||a)||
            target.get('mask')!==(hits.length?key:null)||+bar.querySelector('small').textContent!==n+1)throw Error(key+' '+n);
        }
      }
      return true;
    }""",expected)
    page.evaluate("history.replaceState(null,'','#psalms');qa.render()")
    assert page.evaluate("""terms=>{
      const $=s=>document.querySelector(s),lines=JSON.parse($('#text-PSA').textContent)[117];
      const cells=[...document.querySelectorAll('[data-ps-v]')],letters=[...'אבגדהוזחטיכלמנסעפצקרשת'];
      if(cells.length!==176||document.querySelectorAll('.ps-column').length!==22)throw Error('psalm dimensions');
      const replace=history.replaceState;
      try{
        history.replaceState=()=>{};
        for(const [i,cell] of cells.entries()){
          const v=i+1,index=Math.floor(i/8),start=index*8+1;
          cell.click();
          if($('#ps-line').textContent!==lines[i]||+$('#ps-verse').value!==v||+$('#ps-group').value!==index||
            !cell.closest('.ps-selected')||cell.getAttribute('aria-pressed')!=='true'||cell.tabIndex!==0||
            $('.ps-letter').textContent!==letters[index]||$('#ps-example bdi').textContent[0]!==letters[index]||
            !$('#ps-eight').textContent.includes('118:'+start+'–'+(start+7)))throw Error('verse '+v);
        }
        for(const [key,verses] of Object.entries(terms)){
          $('[data-ps-term="'+key+'"]').click();
          const lit=cells.filter(c=>!c.classList.contains('ps-muted')).map(c=>+c.dataset.psV);
          if(lit.join()!==verses.join())throw Error('mask '+key);
          for(const [i,v] of verses.entries()){
            cells[v-1].click();
            if($('#ps-line').textContent!==lines[v-1]||!$('#ps-line mark')||$('#ps-study').dataset.mask!==key||
             $('[data-ps-step="-1"]').disabled!==(i===0)||$('[data-ps-step="1"]').disabled!==(i===verses.length-1))throw Error(key+' '+v);
            if(i<verses.length-1){
              $('[data-ps-step="1"]').click();
              if(+$('#ps-verse').value!==verses[i+1])throw Error('next '+v);
            }
          }
        }
      }finally{history.replaceState=replace}
      return true;
    }""",expected)
    page.click('[data-ps-term=""]')
    page.focus('[data-ps-v="176"]')
    for key,n in [('Home',1),('ArrowRight',9),('ArrowDown',10),('ArrowLeft',2),('ArrowUp',1),('End',176)]:
        page.keyboard.press(key)
        assert page.input_value('#ps-verse')==str(n) and page.evaluate('document.activeElement.dataset.psV')==str(n)
    page.click('#ps-how')
    assert page.locator('.ps-method li').count()==5
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog',state='hidden')
    for route in ['home?psword=command','psalms?psv=176&mask=command','books?name=Пс+118:105']:
        page.evaluate("r=>{history.replaceState(null,'','#'+r);qa.render()}",route)
        for theme in ['light','dark']:
            page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
            for width in guide_widths+[645,646,985,986,1060,1061]:
                page.set_viewport_size(dict(width=width,height=820))
                bad=page.evaluate("""()=>{
                  const all=[...document.querySelectorAll('#ps-preview,.ps-plot,.ps-hist,.ps-board,.ps-map,.ps-column,.ps-long,.ps-brief,.ps-stanza,.ps-reads,.ps-nav,#catalog-passage,.rank-chapter')];
                  const bad=all.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.id);
                  if(document.documentElement.scrollWidth>innerWidth+1)bad.push('document');
                  const cell=document.querySelector('[data-ps-v]');
                  if(cell&&(cell.getBoundingClientRect().width<24||cell.clientHeight<24))bad.push('cell');
                  return bad;
                }""")
                if bad:problems.append(('psalm',route,width,theme,bad))
    print('178 verse positions, 123 word hits, 110 stanza totals, navigation and 32 widths in both themes tested',flush=True)
    # Walk every pair, each group and both layouts, including multiple links under one curve.
    page.evaluate("history.replaceState(null,'','#echoes');qa.render()")
    page.set_viewport_size(dict(width=1366,height=930))
    assert page.evaluate("""()=>{
      const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
      const {echoes,books}=JSON.parse($('#source').textContent);
      const verify=pair=>{
        const text=all('.echo-verse blockquote');
        if(text.length!==2||all('.echo-l2').length!==1)throw Error('missing pair');
        [pair.left,pair.right].forEach(({ref:[id,ch,label],verse,phrase},k)=>{
          const mark=text[k].querySelector('mark');
          const normalized=mark?.textContent.toLowerCase().replaceAll('ё','е').replace(/[^а-я]+/g,' ').trim();
          if(text[k].textContent!==qa.chapterText(books[id-1],ch)[verse-1]||normalized!==phrase||
             !text[k].previousElementSibling.textContent.includes(label))throw Error(label);
        });
      };
      if(echoes.length!==27||all('[data-echo-ps]').length!==13||all('[data-echo-book]').length!==8)throw Error('counts');
      for(const row of all('[data-echo-row]')){
        $('[data-echo-layout=list]').click();row.click();$('[data-echo-layout=map]').click();
        const pair=echoes[+row.dataset.echoRow];
        verify(pair);
        const url=new URL($('#compare-sources').href),q=new URLSearchParams(url.hash.split('?')[1]);
        if(q.get('link')!==pair.key||q.get('a')!=='PSA.'+pair.left.ref[1]||q.get('b')!==pair.key.split('.').slice(0,2).join('.'))throw Error(pair.key);
      }
      for(const el of all('[data-echo-ps],[data-echo-book]')){
        el.click();
        const pair=echoes.find(r=>r.key===JSON.parse($('#echo-study').dataset.mode).link);
        const expected=echoes.filter(r=>el.dataset.echoBook!=null?r.right.ref[0]===pair.right.ref[0]:r.left.ref[2]===pair.left.ref[2]);
        if(el.getAttribute('aria-pressed')!=='true'||(all('[data-echo-link]').length||1)!==expected.length)throw Error('group '+el.textContent);
        verify(pair);
      }
      return true;
    }""")
    for theme in ['light','dark']:
        page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
        for width in guide_widths+[949,950,951,968,1140,1160]:
            page.set_viewport_size(dict(width=width,height=820))
            bad=page.evaluate("""()=>{
              const nodes=[...document.querySelectorAll('.echo-map,.echo-ps,.echo-nt,.echo-net button,.echo-proof,.echo-head,.echo-frame,.echo-choices')];
              const bad=nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.textContent);
              if(document.documentElement.scrollWidth>innerWidth+1)bad.push('document');
              const path=document.querySelector('.echo-l2'),matrix=path.getScreenCTM();
              for(const [i,s] of ['ps','nt'].entries()){
                const p=path.getPointAtLength(i*path.getTotalLength()).matrixTransform(matrix);
                const r=document.querySelector('.echo-'+s+' [aria-pressed=true]').getBoundingClientRect();
                if(Math.abs(p.y-r.top-r.height/2)>2||Math.abs(p.x-(i?r.left+8:r.right-8))>2)bad.push('path '+i);
              }
              return bad;
            }""")
            if bad:problems.append(('echoes',width,theme,bad))
    page.focus('[data-echo-ps="0"]')
    page.keyboard.press('End')
    page.keyboard.press('Enter')
    assert page.get_attribute('[data-echo-ps="12"]','aria-pressed')=='true'
    page.focus('[data-echo-go="1"]')
    page.keyboard.press('ArrowRight')
    assert page.is_visible('.echo-proof')
    page.emulate_media(media='print')
    page.set_viewport_size(dict(width=1024,height=718))
    assert page.evaluate("""()=>{
      const $=s=>document.querySelector(s);
      for(const row of document.querySelectorAll('[data-echo-row]')){
        row.click();
        if($('.echo-sheet').getBoundingClientRect().height>716||$('.echo-proof').offsetHeight===0||$('.echo-map').offsetHeight)throw Error('paper '+row.textContent);
      }
      return true;
    }""")
    page.emulate_media(media='screen')
    print('All 27 pairs, 54 marked excerpts and 21 groups tested, including curve alignment at 32 widths',flush=True)
    # Each source is an exact verse, or the complete passage with an explicit omission.
    page.evaluate("history.replaceState(null,'','#harmony');qa.render()")
    page.set_viewport_size(dict(width=1366,height=930))
    assert page.evaluate("""()=>{
      const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
      const {books,harmony}=JSON.parse($('#source').textContent),volumes=books.slice(39,43);
      const max=Math.max(...volumes.flatMap(b=>b.chapters));
      let proofs=0,absent=0,steps=0,columns=0;
      const save=history.replaceState;
      try{
        history.replaceState=()=>{};
        for(const [i,scene] of harmony.entries()){
          all('[data-scene]')[i].click();
          if($('.four-scenes [aria-pressed=true]').dataset.scene!==scene.key)throw Error('scene');
          for(const [j,row] of scene.rows.entries()){
            all('[data-part]')[j].click();steps++;
            if($('.four-title h2').textContent!==row.question)throw Error('question');
            all('.four-grid section').forEach((el,k)=>{
              const hit=row.hits[k],b=volumes[k],ch=scene.refs[k][1];
              if(!el.querySelector('.four-range').textContent.includes(scene.refs[k][2]))throw Error('range');
              const text=el.querySelector('blockquote');
              if(!hit){
                if(text||!el.querySelector('.four-missing')||el.querySelector('.four-verse'))throw Error('silence');
                absent++;
              }else{
                const verse=qa.chapterText(b,ch)[hit.v-1];
                if(text.textContent!==verse||!Array.from(text.querySelectorAll('mark')).some(m=>m.textContent===hit.phrase)||
                 !el.querySelector('.four-verse').textContent.includes(b.short+' '+ch+':'+hit.v))throw Error(hit.ref[2]);
                proofs++;
              }
              const bars=el.querySelectorAll('.four-bars i');
              if(bars.length!==b.chapters.length||!bars[ch-1].classList.contains('four-marker'))throw Error('markers');
              bars.forEach((bar,n)=>{
                if(Math.abs(parseFloat(bar.style.height)-100*b.chapters[n]/max)>.001)throw Error('height');
                columns++;
              });
            });
          }
        }
        for(const el of all('[data-four-range]')){
          const col=el.closest('section'),b=volumes[+el.dataset.fourRange];
          for(let n=1;n<=b.chapters.length;n++){
            el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));
            if(!col.querySelectorAll('i')[n-1].classList.contains('four-hot')||
              !col.querySelector('.four-chapter').textContent.includes('Глава '+n+' · '+b.chapters[n-1]+' '))throw Error(b.code+' '+n);
          }
        }
      }finally{history.replaceState=save}
      return [proofs,absent,steps,columns];
    }""")==[91,9,25,2225]
    page.click('#four-reset')
    page.focus('[data-scene="tomb"]')
    page.keyboard.press('Home')
    page.keyboard.press('Enter')
    assert page.get_attribute('[data-scene=bread]','aria-pressed')=='true'
    page.focus('[data-part=food]')
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    assert page.locator('.four-missing').count()==3
    page.focus('[data-four-range="3"]')
    page.keyboard.press('End')
    page.keyboard.press('Enter')
    assert page.locator('#passage [data-v]').count()==25
    page.keyboard.press('Escape')
    page.wait_for_selector('dialog',state='hidden')
    for theme in ['light','dark']:
        page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
        for width in guide_widths+[469,470,471,620,621,950,951,1140,1141]:
            page.set_viewport_size(dict(width=width,height=920))
            bad=page.evaluate("""()=>{
              const nodes=[...document.querySelectorAll('.four-grid section,.four-scenes,.four-scenes button,.four-steps,.four-name,.four-body,.four-tools,.four-chart,.four-jump')];
              const bad=nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.textContent);
              if(document.documentElement.scrollWidth>innerWidth+1)bad.push('document');
              const bars=[...document.querySelectorAll('.four-bars i')].map(x=>x.getBoundingClientRect().width);
              if(Math.max(...bars)-Math.min(...bars)>.15)bad.push('unequal chapter widths');
              return bad;
            }""")
            if bad:problems.append(('harmony',width,theme,bad))
    page.set_viewport_size(dict(width=1024,height=718))
    page.emulate_media(media='print')
    assert page.evaluate("""()=>{
      const state=history.replaceState;
      try{
        history.replaceState=()=>{};
        for(const scene of document.querySelectorAll('[data-scene]')){
          scene.click();
          for(const step of document.querySelectorAll('[data-part]')){
            step.click();
            if(document.querySelector('.four-sheet').offsetHeight>716||document.querySelector('.four-grid').offsetHeight===0)throw Error('paper '+step.dataset.part);
          }
        }
      }finally{history.replaceState=state}
      return true;
    }""")
    page.emulate_media(media='screen')
    print('Gospel comparison: 25 questions, 91 verbatim highlights, 9 absences, 89 chapters, 35 widths and all 25 print layouts tested',flush=True)
    browser.close()
    browser=launch()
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
    assert touch.locator('#ord-text').is_visible()
    tap('#ord-text')
    assert touch.locator('.emphasis[data-v="6"]').is_visible()
    tap('#close')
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
    assert '48' in touch.inner_text('#chart0 .chosen label span')
    tap('.return-link')
    assert touch.locator('.lit strong').inner_text()=='Правая рука'
    tap('.topline [data-return]')
    assert touch.input_value('.toolbar input')=='Быт 48:14'
    tap('#clear')
    touch.select_option('#book-filter','LUK')
    tap('[data-layout=list]')
    found=touch.locator('.tile').evaluate_all('xs=>xs.map(el=>el.dataset.sheet)')
    assert len(found)==8 and 'loaves' in found
    tap('.tile')
    tap('[rel=next]')
    assert touch.evaluate('location.hash.split("?")[0]')=='#'+found[1]
    touch.keyboard.press('ArrowLeft')
    assert touch.evaluate('location.hash.split("?")[0]')=='#'+found[0]
    tap('[data-return]')
    assert touch.locator('.grid.list .tile').count()==8
    assert touch.evaluate("document.activeElement.dataset.sheet")==found[0]
    tap('[data-sheet=josephs]')
    touch.go_back()
    touch.wait_for_selector('.grid.list')
    assert touch.input_value('#book-filter')=='LUK'
    tap('nav a[href="#books"]')
    tap('[data-pair="0"]')
    tap('#read-pair')
    tap('#pair-jump')
    tap('[data-side="1"]')
    assert touch.locator('.paired [data-column="1"] .emphasis').first.get_attribute('data-v')=='23'
    pos=touch.locator('.paired [data-column="1"]').evaluate('el=>el.scrollTop')
    assert pos>50
    tap('[data-side="0"]')
    tap('[data-side="1"]')
    assert touch.locator('.paired [data-column="1"]').evaluate('el=>el.scrollTop')==pos
    tap('#close')
    tap('[data-pair="2"]')
    tap('#read-pair')
    tap('#pair-jump')
    assert touch.locator('.paired [data-column="0"] .emphasis').first.get_attribute('data-v')=='30'
    assert touch.locator('.paired [data-column="1"] .emphasis').first.get_attribute('data-v')=='1'
    tap('#close')
    tap('#lookup')
    touch.fill('#find','Пс 118:176')
    tap('.hit')
    assert touch.locator('.emphasis[data-v="176"]').is_visible()
    tap('#close')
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
    assert '119' in touch.inner_text('#chart0 .chosen label span') and '116' in touch.inner_text('#chart1 .chosen label span')
    touch.select_option('#assign',index=1)
    touch.fill('.booksearch','Иона')
    tap('.ranking [data-book=JON]')
    assert touch.input_value('#book0')=='PSA' and touch.input_value('#book1')=='JON'
    tap('#chart1 .bars i:nth-child(4)')
    assert '11 стихов' in touch.inner_text('#chart1 .chosen b')
    tap('#chart1 .extremes [data-no="3"]')
    assert '10 стихов' in touch.inner_text('#chart1 .chosen b')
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
    # Count with independent token boundaries in Python. Compare every book, including zeros.
    import re
    def volumes():
        # Keep one book at a time in memory, even on a full offline edition.
        with file.open('rb') as html:
            for line in html:
                m=re.match(rb'<script type="application/json" id="text-([A-Z0-9]+)">(.*?)</script>',line)
                if m:yield m[1].decode('ascii'),m[2]
    def references():
        patterns={}
        for phrase in ['любовь','свят','свят свят','Иона','милость','не бойся','всё','и']:
            terms=phrase.lower().replace('ё','е').split()
            expr=r'[^а-яa-z0-9]+'.join(terms)
            patterns[phrase]=re.compile(r'(?=(?<![а-яa-z0-9])'+expr+r'(?![а-яa-z0-9]))')
        out={q:{} for q in patterns}
        for code,content in volumes():
            verses=[t.lower().replace('ё','е') for ch in json.loads(content) for t in ch]
            for q,pattern in patterns.items():
                mentions=[len(pattern.findall(v)) for v in verses]
                out[q][code]=(sum(mentions),sum(n>0 for n in mentions))
        assert all(len(counts)==66 for counts in out.values())
        return out
    def counts():
        return [int(''.join(n.split())) for n in touch.locator('#word-totals b').all_text_contents()]
    tap('nav a[href="#words"]')
    assert counts()==[64,58,25]
    for query,book_counts in references().items():
        touch.fill('#phrase',query)
        touch.press('#phrase','Enter')
        by_code=touch.locator('.matrix button').evaluate_all("""xs=>Object.fromEntries(xs.map(x=>[x.dataset.limit,
          Number(x.querySelector('b').textContent.replace(/[^0-9]/g,''))]))""")
        assert by_code=={k:n for k,(n,m) in book_counts.items()},query
        numbers=[sum(x) for x in zip(*book_counts.values())]
        assert counts()==numbers+[sum(x>0 for x in by_code.values())],query
    # The densest common term tests the width of five-digit totals and four-digit cells.
    if touch.locator('#hide-empty').count():touch.uncheck('#hide-empty')
    for mode in ('total','share'):
        tap('[data-mode="'+mode+'"]')
        for w in [320,360,371,372,390,412,440,441,480,481,555,556,630,750,751,925,990,991,1024,1060,1061,1120,1240,1241,1366,1920]:
            touch.set_viewport_size(dict(width=w,height=844))
            bad=touch.evaluate("""()=>{
              const list=[...document.querySelectorAll('nav a,.word-entry,.map-mode,.matrix button,#word-totals,.line-tools,.word-pager,.book-map')];
              const bad=list.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.dataset.limit||n.id||n.textContent.slice(0,20));
              if(document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
              const form=document.querySelector('#phrase-form').getBoundingClientRect();
              if(form.right>innerWidth||form.left<0)bad.push('form');
              return bad;
            }""")
            if bad:problems.append(('words',mode,w,bad))
    touch.set_viewport_size(dict(width=390,height=844))
    tap('[data-term="любовь"]')
    assert touch.inner_text('.matrix [data-limit="1JN"] b')=='12,4'
    tap('[data-mode="total"]')
    tap('[data-turn="1"]')
    assert touch.input_value('#word-page')=='2'
    tap('.matrix [data-limit="1JN"]')
    assert touch.inner_text('[data-portion="4"] b')=='9'
    tap('[data-portion="4"]')
    assert touch.locator('.verse-card').count()==8
    tap('#repeated')
    assert touch.locator('.verse-card mark').count()==2
    tap('.verse-card')
    assert touch.locator('.emphasis[data-v="16"] mark').count()==2
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    assert touch.input_value('#word-ch')=='4'
    touch.go_forward()
    touch.wait_for_selector('dialog[open]')
    touch.keyboard.press('Escape')
    touch.wait_for_selector('dialog',state='hidden')
    touch.reload()
    assert touch.input_value('#word-book')=='1JN' and touch.input_value('#word-ch')=='4'
    assert touch.locator('#repeated').get_attribute('aria-pressed')=='true'
    tap('#lookup')
    touch.fill('#find','Иона')
    touch.wait_for_selector('.hit mark')
    assert touch.locator('.find-chapters button').count()==4 and touch.locator('.hit').count()==11
    tap('.word-route')
    assert counts()==[11,11,3]
    touch.go_back()
    assert touch.input_value('#word-book')=='1JN'
    tap('[data-term="свят"]')
    tap('.matrix [data-limit="ISA"]')
    tap('[data-result="0"]')
    assert touch.locator('.emphasis[data-v="3"] mark').count()==3
    tap('#context')
    assert touch.locator('#passage mark').count()==3
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('nav a[href="#library"]')
    for invalid in ['Быт 48:14-300','Быт 48:0','Быт 48:14–1','Быт 51']:
        touch.fill('.toolbar input',invalid)
        assert touch.locator('.tile').count()==0 and 'Проверьте' in touch.inner_text('.empty')
    touch.fill('.toolbar input','Быт 48:14')
    tap('[data-sheet=blessing]')
    tap('[data-choice="0"]')
    tap('[data-ref="1"]')
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    assert touch.locator('.lit strong').inner_text()=='Правая рука'
    touch.go_back()
    touch.wait_for_selector('.toolbar input')
    assert touch.input_value('.toolbar input')=='Быт 48:14'
    print('Concordance totals by book, 26 widths, phrase highlighting, invalid references, Back and Forward tested',flush=True)
    touch.fill('.toolbar input','Откр 2:17')
    tap('[data-sheet=churches]')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    assert touch.locator('.selected-heading').bounding_box()['y']<150
    assert touch.evaluate("""()=>getComputedStyle(document.querySelector('nav [aria-current] span'),'::after').transform.startsWith('matrix(0,')""")
    tap('.citation [data-rev="2.13.13"]')
    assert 'содержишь имя Мое' in touch.inner_text('#passage mark')
    tap('#context')
    assert touch.locator('#passage .emphasis[data-v="13"] mark').count()==1
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    tap('.read-address')
    assert touch.locator('#passage p[data-v]').count()==6
    tap('#context')
    assert touch.locator('#passage .emphasis').count()==6
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('[data-next-letter="3"]')
    assert touch.inner_text('.selected-heading strong')=='Фиатира'
    tap('.last-words [data-rev="2.26.28"]')
    assert touch.locator('#passage p[data-v]').count()==3
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('.compare-letters')
    assert touch.input_value('[data-letter-side="0"]')=='3'
    touch.select_option('[data-letter-side="1"]','6')
    assert 'В обоих' in touch.inner_text('.order-note')
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('.dismiss')
    tap('.letter-row[data-choice="6"]')
    tap('#compare-sources')
    assert touch.input_value('#book0')=='REV' and touch.input_value('#book1')=='REV'
    assert touch.input_value('#chart0 .chosen select')=='3' and touch.input_value('#chart1 .chosen select')=='2'
    tap('.return-link')
    assert touch.inner_text('.selected-heading strong')=='Лаодикия'
    tap('.topline [data-return]')
    touch.fill('.toolbar input','Быт 25:9')
    tap('[data-sheet=abraham]')
    assert touch.inner_text('.lit strong')=='Сарра'
    tap('[data-witness="1"]')
    assert 'Исаак и Измаил' in touch.inner_text('#passage p')
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    print('Touch flow from reference to church, chapter, comparison and back tested',flush=True)
    tap('[data-return]')
    touch.fill('.toolbar input','Ианнай')
    tap('[data-sheet=gospels]')
    assert touch.inner_text('.name-pane:last-child strong')=='Ианнай'
    assert touch.inner_text('.name-pane:last-child mark')=='Ианнаев'
    tap('.name-pane:last-child [data-step="1"]')
    assert touch.inner_text('.name-pane:last-child strong')=='Иосиф'
    tap('.namesakes [data-occurrence="1.36"]')
    tap('.name-pane:last-child .name-source button')
    assert touch.locator('.emphasis[data-v="30"] mark').text_content()=='Иосифов'
    assert touch.locator('#passage mark').count()==1
    tap('.read-tools a:not(.to-sheets)')
    tap('#swap')
    tap('#related a')
    assert touch.get_attribute('#name-study','data-line')=='14.36'
    tap('[data-stop="41.2"]')
    tap('#names-together')
    assert touch.locator('.parallel-text mark').all_text_contents()==['Иосифа','Иосифов']
    tap('#pair-full')
    tap('[data-side="1"]')
    assert touch.locator('.paired .emphasis[data-v="23"] mark').is_visible()
    assert touch.evaluate("""()=>{
        const c=document.querySelector('[data-column="1"]');
        const y=c.querySelector('.emphasis').getBoundingClientRect().top;
        return y>=c.querySelector('.column-title').getBoundingClientRect().bottom&&y<c.getBoundingClientRect().bottom
    }""")
    tap('#pair-jump')
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('.name-observation a')
    assert touch.get_attribute('[data-choice="0"]','aria-pressed')=='true'
    tap('[data-choice="3"]')
    tap('.open-name-list')
    assert touch.get_attribute('#name-study','data-line')=='41.36'
    tap('[data-return]')
    touch.fill('.toolbar input','Лк 3:30')
    assert 'Иосифов' in touch.inner_text('#catalog-passage blockquote')
    tap('[data-sheet=gospels]')
    assert touch.get_attribute('.name-pane:last-child .name-source button','aria-label').startswith('Лк 3:30')
    assert touch.locator('#name-hits button').count()==5
    assert touch.locator('#name-hits').evaluate('el=>el.scrollHeight===el.clientHeight')
    tap('[data-return]')
    touch.fill('.toolbar input','Быт 48:6')
    assert touch.locator('.tile').count()==0
    tap('#catalog-passage button')
    assert touch.locator('#passage .emphasis[data-v="6"]').is_visible()
    tap('.read-tools a')
    tap('.return-link')
    assert touch.input_value('.toolbar input')=='Быт 48:6'
    touch.fill('.toolbar input','Ин 3:999')
    assert touch.locator('#catalog-passage').is_hidden()
    tap('#lookup')
    touch.fill('#find','Откр 2:17')
    tap('.hit')
    tap('.to-sheets')
    assert touch.evaluate("location.hash.startsWith('#churches?')")
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    tap('#compare-sources')
    tap('#swap')
    tap('#related a')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    print('Touch flow for names, chapter context, reading without a diagram and reverse links tested',flush=True)
    tap('#compare-sources')
    tap('#length-link')
    assert touch.input_value('#size-chooser')=='22'
    tap('[data-share="1"]')
    tap('[data-band="2"]')
    assert touch.locator('.length-heading').bounding_box()['y']<150
    touch.select_option('#length-part','2')
    assert touch.locator('[data-open-chapter]').count()==5
    tap('#back-bands')
    tap('[data-jump="2"]')
    assert touch.input_value('#length-part')=='0'
    tap('[data-pin="PSA.116"]')
    tap('[data-jump="176"]')
    assert touch.locator('#length-choice b').inner_text()=='Пс 116'
    tap('[data-ending="PSA.118"]')
    assert touch.locator('#passage .emphasis[data-v="176"]').is_visible()
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('.length-entry a')
    assert touch.input_value('#chart0 .chosen select')=='116' and touch.input_value('#chart1 .chosen select')=='118'
    assert '174' in touch.inner_text('.gaps') and '88' in touch.inner_text('.gaps')
    tap('#length-link')
    assert touch.input_value('#size-chooser')=='176'
    assert touch.get_attribute('[data-share="1"]','aria-pressed')=='true'
    assert touch.locator('#length-choice b').inner_text()=='Пс 116'
    tap('#drop-pin')
    tap('[data-jump="22"]')
    tap('[data-leaf="1"]')
    group=touch.locator('[data-open-chapter]').evaluate_all('xs=>xs.map(b=>b.dataset.openChapter)')
    touch.reload()
    touch.wait_for_selector('#size-chooser')
    assert touch.locator('[data-open-chapter]').evaluate_all('xs=>xs.map(b=>b.dataset.openChapter)')==group
    tap('[data-open-chapter]')
    assert touch.locator('#passage p[data-v]').count()==22
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    tap('#comparison-link')
    tap('.return-link')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    tap('nav a[href="#home"]')
    tap('.metrics a:nth-child(2)')
    tap('#comparison-link')
    tap('#chart0 .same-length')
    assert touch.input_value('#size-chooser')=='25'
    assert touch.get_attribute('[data-pin="MAT.1"]','aria-pressed')=='true'
    print('Touch selection from distribution to comparison, reading, reload and original church tested',flush=True)
    # Rebuild the comparison from raw text. Match boundaries independently, including shared tokens.
    from urllib.parse import urlencode
    pairs=[('любовь','вера'),('милость','истина'),('небо','земля'),('Авраам','Исаак'),('благодать','мир'),
           ('свят свят','свят'),('Адам','Ева'),('свят','Евфрат'),('и','в'),('не бойся','с тобою'),('всё','вера')]
    def pair_refs():
        patterns={}
        for terms in pairs:
            for term in terms:
                expr=r'[^а-яa-z0-9]+'.join(term.lower().replace('ё','е').split())
                patterns[term]=re.compile(r'(?=(?<![а-яa-z0-9])'+expr+r'(?![а-яa-z0-9]))')
        refs={t:{} for t in patterns}
        for code,content in volumes():
            for ch,lines in enumerate(json.loads(content),1):
                for v,text in enumerate(lines,1):
                    line=text.lower().replace('ё','е')
                    for t,rx in patterns.items():
                        n=len(rx.findall(line))
                        if n:refs[t][f'{code}.{ch}.{v}']=n
        return refs
    def pairs_page(a,b,**options):
        dest_hash='#words?'+urlencode({'q':a,'with':b,**options})
        touch.goto(file.as_uri()+dest_hash)
        touch.wait_for_function('t=>document.querySelector("#term-0")?.value===t[0]&&document.querySelector("#term-1")?.value===t[1]',arg=[a,b])
    def numlist(selector):
        return [int(''.join(n.split())) for n in touch.locator(selector).all_text_contents()]
    def page_ids():
        return touch.locator('[data-verse]').evaluate_all('xs=>xs.map(el=>el.dataset.verse)')
    def close_dialog():
        tap('#close')
        touch.wait_for_selector('dialog',state='hidden')
    def reader_chart():
        tap('.read-tools a[href^="#books"]')
        touch.wait_for_selector('.return-link[data-word-result]')
    touch.goto(file.as_uri()+'#words?q=любовь&in=1JN&ch=4&double=1')
    touch.wait_for_selector('#repeated')
    tap('.book-detail a[href^="#books"]')
    tap('.return-link')
    assert page_ids()==['1JN.4.16'] and touch.input_value('#word-ch')=='4'
    touch.fill('#phrase','вера')
    touch.press('#phrase','Enter')
    assert touch.locator('#ties option').count()==2
    touch.select_option('#ties','JAS')
    assert touch.input_value('#word-book')=='JAS'
    tap('.book-detail a[href^="#books"]')
    tap('.return-link')
    assert touch.input_value('#word-book')=='JAS'
    tap('[data-term="любовь"]')
    tap('#open-pair')
    assert numlist('.pair-number')==[55,3,32]
    assert page_ids()==['1CO.13.13','GAL.5.22','2TH.1.3']
    tap('[data-result="0"]')
    assert touch.locator('.emphasis mark[data-mark="1"]').count()==2
    assert touch.locator('.emphasis mark[data-mark="2"]').count()==1
    tap('#context')
    assert touch.locator('#passage mark').count()==3
    reader_chart()
    tap('#swap')
    tap('#length-link')
    tap('#comparison-link')
    touch.reload()
    tap('.return-link')
    assert touch.evaluate('document.activeElement.dataset.verse')=='1CO.13.13'
    tap('[data-group="left"]')
    tap('[data-turn="1"]')
    second=page_ids()
    assert len(second)==10
    tap('#reverse-terms')
    assert page_ids()==second and touch.get_attribute('[data-group="right"]','aria-pressed')=='true'
    touch.reload()
    assert page_ids()==second and touch.input_value('#word-page')=='2'
    tap('[data-result="4"]')
    reader_chart()
    tap('.return-link')
    assert page_ids()==second and touch.evaluate('document.activeElement.dataset.verse')==second[4]
    touch.select_option('#word-book','1JN')
    touch.select_option('#word-ch','4')
    assert len(page_ids())==8
    touch.reload()
    assert touch.input_value('#word-ch')=='4'
    tap('[data-result="0"]')
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    assert touch.input_value('#word-book')=='1JN'
    touch.select_option('#example-menu','3')
    assert numlist('.pair-number')==[90,7,41]
    refs=pair_refs()
    for a,b in pairs:
        pairs_page(a,b)
        left,right=set(refs[a]),set(refs[b])
        partitions=[left-right,left&right,right-left]
        assert numlist('.pair-number')==list(map(len,partitions)),(a,b)
        info=touch.locator('.pair-total>span').all_text_contents()
        for term,line in zip((a,b),info):
            assert [int(''.join(num.split())) for num in re.findall(r'[\d\s]+',line) if num.strip()]==[len(refs[term]),sum(refs[term].values())],(term,line)
        assert int(touch.get_attribute('.pair-strip','aria-valuemax'))==len(left|right)
        for group,expected in zip(['left','both','right','all'],partitions+[left|right]):
            touch.locator('[data-group="'+group+'"]').evaluate('el=>el.click()')
            if not expected:
                assert touch.locator('.pair-empty').count()==1
                continue
            assert set(page_ids()).issubset(expected)
            assert int(''.join(touch.inner_text('#lines-title span').lstrip('·').split()))==len(expected)
            if len(expected)<=450:
                actual=page_ids()
                while touch.locator('[data-turn="1"]:enabled').count():
                    touch.locator('[data-turn="1"]').evaluate('el=>el.click()')
                    actual+=page_ids()
                assert len(actual)==len(set(actual)) and set(actual)==expected,(a,b,group)
    pairs_page('свят свят','свят')
    tap('[data-verse="ISA.6.3"]')
    assert touch.locator('.emphasis mark[data-mark="3"]').count()==1
    assert touch.locator('.emphasis mark').inner_text().lower().count('свят')==3
    close_dialog()
    pairs_page('всё','ВСЕ!')
    assert 'совпадают' in touch.inner_text('#pair-status') and not page_ids()
    pairs_page('любовь','ничегоздесьнет')
    assert touch.locator('.pair-empty').count()
    tap('[data-reset]')
    assert numlist('.pair-number')==[58,0,0]
    pairs_page('и','в')
    touch.fill('#term-1','')
    assert not touch.is_visible('#pair-view') and not touch.is_visible('#evidence')
    touch.press('#term-1','Enter')
    touch.reload()
    assert touch.input_value('#term-1')=='' and 'Введите' in touch.inner_text('#pair-status')
    touch.fill('#term-1','в')
    touch.press('#term-1','Enter')
    assert touch.is_visible('#pair-view')
    touch.set_viewport_size(dict(width=320,height=844))
    def filter_widths():
        return touch.evaluate('''()=>{
          const ctx=document.createElement('canvas').getContext('2d');
          return [...document.querySelectorAll('.line-tools select')].every(node=>{
            const style=getComputedStyle(node);
            ctx.font=style.fontSize+' '+style.fontFamily;
            return ctx.measureText(node.selectedOptions[0].textContent).width+parseFloat(style.paddingLeft)+24<=node.clientWidth;
          })
        }''')
    assert filter_widths()
    touch.select_option('#word-book','PSA')
    touch.select_option('#word-ch','118')
    assert filter_widths() and 'Псалом 118:' in touch.inner_text('[data-result="0"]')
    touch.select_option('#word-book','ACT')
    assert filter_widths()
    touch.set_viewport_size(dict(width=390,height=844))
    pairs_page('любовь','вера')
    keys=touch.locator('.pair-strip')
    keys.focus()
    assert keys.get_attribute('aria-valuenow')=='56'
    keys.press('ArrowRight')
    keys.press('Enter')
    assert touch.locator('.emphasis[data-v="22"]').count()==1 and 'Галатам' in touch.inner_text('.dialogbar')
    close_dialog()
    keys.press('End')
    keys.press('Space')
    assert touch.locator('.emphasis mark[data-mark="2"]').count()>0
    close_dialog()
    assert touch.input_value('#word-page')=='4'
    keys.tap(position=dict(x=1,y=15))
    assert touch.locator('.emphasis mark[data-mark="1"]').count()>0
    close_dialog()
    assert touch.get_attribute('[data-group="left"]','aria-pressed')=='true'
    pairs_page('<img src=x onerror=alert(1)>','вера')
    assert touch.locator('main img').count()==0 and 'img' in touch.inner_text('.pair-total:first-child')
    widths=[320,345,360,374,375,390,412,440,445,446,480,555,556,640,750,751,800,860,861,920,990,1061,1120,1240,1366,1920]
    for a,b in [('и','в'),('и'*100,'в'),('милость','истина')]:
        pairs_page(a,b)
        for width in widths:
            touch.set_viewport_size(dict(width=width,height=844))
            bad=touch.evaluate("""()=>{
              const list=[...document.querySelectorAll('.intro,#pair-form,.pair-seeds,.pair-total,.pair-panel,.pair-cells button,.line-tools,.word-pager,.verse-card,.pair-empty')];
              const bad=list.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className||n.dataset.group);
              if(document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
              return bad;
            }""")
            if bad:problems.append(('pair layout',a[:4],width,bad))
    print('11 comparisons with independent verse sets, 26 widths, overlapping phrases, touch, keyboard and chapter return tested',flush=True)
    # Use real section navigation and the raw delivered HTML for restoration checks.
    touch.set_viewport_size(dict(width=390,height=844))
    touch.goto(file.as_uri()+'#library')
    touch.wait_for_selector('#verse-link')
    def find_tiles(text):
        touch.fill('.toolbar input',text)
        return touch.locator('.tile').evaluate_all('xs=>xs.map(el=>el.dataset.sheet)')
    assert find_tiles('Семь церквей')==['churches']
    assert find_tiles('Иона')==['jonah']
    assert len(find_tiles('генеалогия'))==20
    noah=find_tiles('Ной')
    assert {'noah','lifetimes','nations'}.issubset(noah) and not {'moses','david','rebecca'}.intersection(noah)
    assert len(find_tiles('Мф 1:6'))==4
    touch.press('.toolbar input','Enter')
    assert touch.evaluate('document.activeElement.matches(".tile")')
    find_tiles('Пергам')
    touch.press('.toolbar input','Enter')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    tap('[data-return]')
    tap('[data-layout=list]')
    tap('#verse-link')
    assert touch.inner_text('#guide-ref')=='Откр 2:13'
    touch.select_option('#guide-v','17')
    tap('[data-sheet=churches]')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    tap('#compare-sources')
    tap('#swap')
    tap('.return-link')
    tap('[data-return]')
    assert touch.inner_text('#guide-ref')=='Откр 2:17'
    tap('#back-catalog')
    assert touch.input_value('.toolbar input')=='Пергам' and touch.locator('.grid.list').count()==1
    tap('#clear')
    find_tiles('Быт 48:14')
    tap('#verse-link')
    assert touch.locator('.source-link').count()==1 and touch.locator('.alternative').count()==1
    tap('.source-link')
    assert touch.inner_text('.lit strong')=='Правая рука'
    tap('[data-return]')
    tap('.alternative')
    assert touch.get_attribute('[data-choice="1"]','aria-pressed')=='true'
    touch.go_back()
    touch.wait_for_selector('#guide-ref')
    tap('[data-sample="Лк 3:30"]')
    tap('[data-sheet=gospels]')
    assert touch.get_attribute('.name-pane:last-child .name-source button','aria-label').startswith('Лк 3:30')
    tap('[data-return]')
    assert touch.inner_text('#guide-ref')=='Лк 3:30'
    tap('#guide-stats')
    tap('#length-link')
    tap('#comparison-link')
    tap('.return-link')
    assert touch.inner_text('#guide-ref')=='Лк 3:30'
    tap('[data-sample="Мф 1:6"]')
    touch.locator('#guide-slider').tap(position=dict(x=touch.locator('#guide-slider').bounding_box()['width']*4.5/25,y=30))
    assert touch.input_value('#guide-v')=='5'
    touch.reload()
    assert touch.inner_text('#guide-ref')=='Мф 1:5'
    touch.select_option('#guide-jump','PSA.118')
    touch.select_option('#guide-v','176')
    assert touch.is_disabled('[data-advance="1"]')
    tap('#guide-open')
    assert touch.locator('.emphasis[data-v="176"]').count()==1
    touch.go_back()
    touch.wait_for_selector('dialog',state='hidden')
    assert touch.input_value('#guide-v')=='176'
    tap('#back-catalog')
    find_tiles('Ин 3:16')
    touch.press('.toolbar input','Enter')
    assert touch.locator('.emphasis[data-v="16"]').is_visible()
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('#verse-link')
    assert touch.inner_text('#guide-ref')=='Ин 3:16' and not touch.locator('.source-link').count()
    tap('.guide-missing button:first-of-type')
    assert touch.inner_text('#guide-ref')=='Ин 2:17'
    tap('#lookup')
    touch.fill('#find','Мф 1:6')
    tap('.hit')
    tap('.to-sheets')
    assert touch.inner_text('#guide-ref')=='Мф 1:6'
    print('Name search, shared witnesses, all guide return paths, church evidence, touch and reload tested',flush=True)
    # Start with a verse which used to be absent in the index.
    touch.goto(file.as_uri()+'#library?view=verses&q=Ин+6:9')
    tap('.source-link[data-sheet="loaves"]')
    assert touch.input_value('#meal-book-0')=='jn6' and touch.input_value('#meal-verse-0')=='9'
    assert touch.locator('.meal-text mark').first.inner_text()=='пять хлебов ячменных'
    tap('#to-board')
    tap('.meal-fact[data-fact="fish"]')
    assert touch.locator('.meal-text mark').all_text_contents()==['две рыбки','немного рыбок']
    tap('[data-meal-open="1"]')
    assert touch.locator('#passage .emphasis[data-v="7"] mark').inner_text()=='немного рыбок'
    tap('#close')
    tap('#meal-together')
    assert touch.locator('.parallel-text blockquote').all_text_contents()==touch.locator('.meal-text blockquote').all_text_contents()
    tap('#pair-full')
    tap('.pair-switch [data-side="1"]')
    assert touch.locator('.paired [data-column="1"] .emphasis[data-v="7"]').is_visible()
    tap('#pair-jump')
    tap('#close')
    touch.select_option('#meal-verse-0','15')
    assert touch.input_value('#meal-topic')=='custom'
    tap('#meal-swap')
    assert touch.input_value('#meal-verse-1')=='15'
    tap('[data-recall="mt16"]')
    tap('[data-question="four"]')
    assert touch.locator('#passage .emphasis[data-v="10"] mark').inner_text()=='сколько корзин'
    tap('#close')
    tap('#read-dialogue')
    assert touch.locator('#passage [data-v]').count()==8
    tap('#close')
    touch.reload()
    touch.wait_for_selector('#meal-study')
    for test in range(2):
        assert touch.get_attribute('#meal-study','data-pair')=='mk8.jn6'
        assert touch.input_value('#meal-topic')=='custom' and touch.input_value('#meal-verse-1')=='15'
        assert touch.get_attribute('[data-recall="mt16"]','aria-pressed')=='true'
        if test==0:
            tap('#compare-sources')
            assert touch.input_value('#book0')=='MRK' and touch.input_value('#book1')=='JHN'
            tap('#read-pair')
            tap('#pair-jump')
            assert touch.locator('.paired [data-column="0"] .emphasis').count()==9
            assert touch.locator('.paired [data-column="1"] .emphasis').count()==15
            tap('#close')
            assert touch.get_attribute('#related a','href')==touch.get_attribute('.return-link','href')
            tap('#swap')
            assert 'pair=jn6.mk8' in touch.get_attribute('#related a','href') and 'verses=15.7' in touch.get_attribute('#related a','href')
            tap('.return-link')
    tap('[data-return]')
    assert touch.inner_text('#guide-ref')=='Ин 6:9'
    touch.goto(file.as_uri()+'#loaves?pair=mk8.mk8&fact=constructor&verses=0.999&q=Мк+8:19')
    assert touch.get_attribute('#meal-study','data-pair')=='mk6.mk8'
    assert touch.get_attribute('.memory-pair .reading-now','data-question')=='five'
    tap('#to-meals')
    touch.select_option('#meal-book-0','lk9')
    touch.select_option('#meal-book-1','mt14')
    tap('.meal-fact[data-fact="crowd"]')
    assert touch.locator('.meal-ref b').all_text_contents()==['Лк 9:14','Мф 14:21']
    print('Meal evidence, custom verse, swap, reading, return from statistics, malformed URL and reload tested',flush=True)
    touch.goto(file.as_uri()+'#books?a=LUK.9&b=JHN.6')
    tap('#related a')
    assert touch.get_attribute('#meal-study','data-pair')=='lk9.jn6'
    tap('[data-meal-preset="mt14.mt15"]')
    assert touch.get_attribute('[data-recall="mt16"]','aria-pressed')=='true'
    for term,topic in [('рыбок','fish'),('12 коробов','rest'),('женщин','crowd')]:
        touch.goto(file.as_uri()+'#library?q='+term)
        tap('.tile[data-sheet=loaves]')
        assert touch.input_value('#meal-topic')==topic
    touch.goto(file.as_uri()+'#home')
    tap('[data-ps-preview="path"]')
    tap('.ps-hist a:nth-child(4)')
    assert touch.input_value('#ps-group')=='3' and touch.get_attribute('#ps-study','data-mask')=='path'
    tap('#ps-eight')
    assert touch.locator('#passage [data-v]').count()==8
    assert touch.locator('#passage [data-v]').first.get_attribute('data-v')=='25'
    tap('#close')
    tap('[data-ps-term="word"]')
    tap('[data-ps-v="105"]')
    assert touch.inner_text('#ps-line mark')=='Слово'
    tap('#ps-evidence')
    assert touch.inner_text('.emphasis[data-v="105"] mark')=='Слово'
    tap('#close')
    tap('[data-ps-short="2"]')
    assert touch.locator('.emphasis[data-v="2"]').is_visible()
    tap('#close')
    tap('#ps-pair')
    assert touch.locator('.parallel-text h3').all_text_contents()==['Пс 116:2','Пс 118:105']
    tap('#pair-full')
    tap('.pair-switch [data-side="1"]')
    assert touch.locator('.paired [data-column="1"] .emphasis[data-v="105"] mark').is_visible()
    tap('#close')
    tap('#compare-sources')
    tap('#swap')
    tap('#related a')
    touch.reload()
    touch.wait_for_selector('#ps-line')
    assert touch.input_value('#ps-verse')=='105' and touch.get_attribute('#ps-study','data-mask')=='word'
    assert touch.get_attribute('[data-ps-short="2"]','aria-pressed')=='true'
    tap('#ps-return')
    tap('[data-ps-v="106"]')
    assert touch.get_attribute('#ps-study','data-mask')==''
    touch.goto(file.as_uri()+'#library?view=verses&q=Пс+118:73')
    tap('.source-link[data-sheet="psalms"]')
    assert touch.input_value('#ps-verse')=='73' and touch.input_value('#ps-group')=='9'
    tap('[data-return]')
    assert touch.inner_text('#guide-ref')=='Пс 118:73'
    touch.goto(file.as_uri()+'#books')
    touch.fill('.booksearch','Пс 118:105–107')
    assert 'Слово Твое' in touch.inner_text('#catalog-passage blockquote')
    tap('#catalog-passage button')
    assert touch.locator('#passage .emphasis').count()==3
    tap('#close')
    touch.press('.booksearch','Enter')
    tap('#chart0 .read-book')
    assert touch.locator('#passage .emphasis').count()==3
    tap('#close')
    touch.fill('.booksearch','Пс 118:105')
    tap('#catalog-passage a')
    assert touch.input_value('#ps-verse')=='105'
    touch.go_back()
    touch.wait_for_selector('.booksearch')
    assert touch.input_value('.booksearch')=='Пс 118:105'
    touch.fill('.booksearch','Пс 118:177')
    assert touch.is_hidden('#catalog-passage') and not touch.locator('.ranking button').count()
    touch.fill('.booksearch','Откр 2:17')
    tap('#catalog-passage a')
    assert touch.inner_text('.selected-heading strong')=='Пергам'
    touch.goto(file.as_uri()+'#psalms?pss=-2&psv=500&mask=unknown')
    assert touch.input_value('#ps-verse')=='1' and touch.get_attribute('#ps-study','data-mask')==''
    print('Psalm filtering, reading a stanza, verse comparison, guide, statistics and range searches tested',flush=True)
    touch.goto(file.as_uri()+'#echoes?link=bad&axis=bad&q=Пс+68:10')
    assert touch.inner_text('.echo-verse mark')=='ревность по доме Твоем снедает меня'
    tap('.echo-choices button:last-child')
    assert touch.inner_text('.echo-verse mark')=='злословия злословящих Тебя падают на меня'
    tap('#echo-pair')
    assert touch.locator('.parallel-text mark').count()==2
    tap('#pair-full')
    assert touch.locator('.paired .emphasis mark').count()==2
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('#echo-return')
    tap('[data-echo-layout=list]')
    tap('[data-echo-row="26"]')
    chosen=touch.url
    touch.reload()
    assert touch.is_visible('.echo-list') and touch.url==chosen
    tap('#compare-sources')
    assert touch.input_value('#book0')=='PSA' and touch.input_value('#book1')=='1PE'
    tap('.return-link')
    assert touch.url==chosen and '1 Пет 2:7' in touch.inner_text('.echo-head')
    tap('[data-echo-read="1"]')
    assert touch.locator('#passage .emphasis[data-v="7"] mark').count()==1
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    touch.goto(file.as_uri()+'#words?q=свят')
    touch.fill('#phrase','<em>слово</em>')
    assert not touch.locator('#word-totals em').count() and 'Нажмите' in touch.inner_text('#word-totals')
    touch.fill('#phrase','')
    assert 'Введите' in touch.inner_text('#word-totals')
    print('Cross references, context, reload, return from statistics and search prompts tested',flush=True)
    touch.goto(file.as_uri()+'#harmony?scene=bread&part=boy')
    tap('[data-four-jump="3"]')
    assert touch.evaluate('document.activeElement.dataset.fourRead')=='3'
    tap('[data-four-read="3"]')
    assert touch.locator('.emphasis[data-v="9"] mark').inner_text()=='у одного мальчика'
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('#four-open')
    assert touch.locator('.paired [data-column="0"] .emphasis').count()==9
    assert touch.locator('.paired [data-column="1"] .emphasis').count()==15
    tap('#pair-jump')
    assert not touch.locator('.paired .emphasis').count()
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    tap('[data-scene=cross]')
    tap('[data-part=title]')
    touch.select_option('#four-book-1','2')
    tap('#four-open')
    assert touch.locator('.parallel-text mark').all_text_contents()==['Сей есть Иисус, Царь Иудейский','Сей есть Царь Иудейский']
    tap('#pair-full')
    assert touch.locator('.paired .emphasis mark').count()==2
    tap('#close')
    touch.wait_for_selector('dialog',state='hidden')
    touch.locator('[data-four-range="0"]').fill('1')
    chosen=touch.url
    touch.reload()
    assert touch.input_value('[data-four-range="0"]')=='1'
    tap('#four-stats')
    assert touch.input_value('#book0')=='MAT' and touch.input_value('#book1')=='LUK'
    assert touch.locator('#chart0 .scrub').input_value()=='1' and touch.locator('#chart1 .scrub').input_value()=='23'
    tap('.return-link')
    assert touch.url==chosen
    tap('#four-reset')
    assert touch.input_value('[data-four-range="0"]')=='27'
    tap('#four-stats')
    tap('#swap')
    tap('#related a')
    assert touch.input_value('#four-book-0')=='2' and touch.input_value('#four-book-1')=='0'
    assert touch.get_attribute('[data-part=title]','aria-pressed')=='true'
    touch.goto(file.as_uri()+'#books?a=MAT.14&b=JHN.19')
    assert not touch.locator('#related a').count()
    touch.goto(file.as_uri()+'#library?view=verses&q=Ин+18:10')
    tap('[data-sheet=harmony]')
    assert touch.locator('[data-four-card="3"] mark').inner_text()=='Имя рабу было Малх'
    tap('[data-return=harmony]')
    assert touch.inner_text('#guide-ref')=='Ин 18:10'
    touch.goto(file.as_uri()+'#harmony?scene=constructor&part=bad&duo=11&bars=0.999.3.invalid')
    assert touch.locator('.four-bars i').count()==89 and touch.input_value('#four-book-1')=='3'
    touch.goto(file.as_uri()+'#library')
    for term,ref in [('Малх','Ин 18:10'),('мальчик','Ин 6:9'),('воскресение','Мф 28:6'),('надпись','Мф 27:37'),('Краеугольный камень','Пс 117:22')]:
        touch.fill('.toolbar input',term)
        assert touch.get_attribute('#verse-link','title').endswith(ref),term
        tap('#verse-link')
        assert touch.inner_text('#guide-ref')==ref
        if term=='мальчик':
            tap('[data-sheet=harmony]')
            assert touch.get_attribute('[data-part=boy]','aria-pressed')=='true'
            tap('[data-return=harmony]')
        tap('#back-catalog')
    touch.fill('.toolbar input','воскресение')
    tap('[data-sheet=harmony]')
    assert touch.get_attribute('[data-scene=tomb]','aria-pressed')=='true' and touch.get_attribute('[data-part=news]','aria-pressed')=='true'
    print('Gospel selection, pair reading, passage boundaries, statistics, reload, malformed addresses and touch tested',flush=True)
    browser.close()
    print('All verse positions and touch paths tested',flush=True)
    print('geometry:',problems,'errors:',errors,flush=True)
    (dest/'observations.json').write_text(json.dumps(dict(issues=problems,errors=errors),ensure_ascii=False))
    browser=launch()
    page=browser.new_page()
    page.goto(local.as_uri());page.wait_for_function('window.qa !== undefined')
    page.set_viewport_size({'width':1366,'height':930})
    page.evaluate("""()=>{document.documentElement.dataset.theme='light';history.replaceState(null,'','#home');qa.render();document.querySelector('main').innerHTML=qa.paperIndex()+qa.sheets.map((p,i)=>qa.sheetBody(p,false).replace('class="kicker">','class="kicker">Библия в схемах и числах   /   '+(i+1)+'   ·   ')).join('')}""")
    page.emulate_media(media='print');page.evaluate('document.fonts.ready')
    assert page.locator('#name-study').is_hidden() and page.locator('.gospel-sheet .canvas svg').is_visible()
    assert page.locator('#meal-study').is_hidden() and page.locator('.loaves-sheet .canvas svg').is_visible()
    assert page.locator('#ps-study').is_hidden() and page.locator('.ps-sheet .canvas svg').is_visible()
    assert page.locator('#echo-study').is_hidden() and page.locator('.echo-sheet .canvas svg').is_visible()
    assert page.locator('.four-sheet .canvas svg').is_visible() and not page.locator('.four-grid').count()
    assert page.locator('.letter-work').is_hidden()
    assert page.locator('.letters .canvas svg').is_visible()
    assert page.locator('.letters .print-caption').is_visible()
    page.pdf(path=dest/'GB-Bible-Plates.pdf',print_background=True,prefer_css_page_size=True)
    browser.close()
    assert not errors and not problems
