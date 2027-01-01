"""Verify the assembled verses, the inverse index, the time line and the 3D study views."""
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

url = Path(sys.argv[1]).resolve().as_uri() + '#'
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None, args=[
        '--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=1',
        '--no-zygote','--disable-software-rasterizer'])
    p = browser.new_page(viewport={'width':1366,'height':930},has_touch=True,reduced_motion='reduce')
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda r: errors.append(r.url) if r.url.startswith('http') else None)
    p.set_default_timeout(7000)
    def go(hash):
        p.goto(url+hash)
        p.wait_for_selector('canvas[data-triangles]')
        p.evaluate('document.fonts.ready')
    def close():
        p.click('#close')
        p.wait_for_selector('dialog',state='hidden')
    go('synopsis?mode=full')
    p.evaluate("""()=>{
      window.one=s=>document.querySelector(s);
      window.many=s=>[...document.querySelectorAll(s)];
      window.data=JSON.parse(one('#source').textContent);
      window.vol=data.books.slice(39,43).map(b=>JSON.parse(one('#text-'+b.code).textContent));
    }""")
    for mode in ('short','all'):
        totals=p.evaluate("""mode=>{
          let maps=0,parallels=0;
          const seen=new Set(),counts=[0,0,0,0],titles=[];
          one('[data-issue="'+mode+'"]').click();
          if(!one('#thread-long').checked)one('#thread-long').click();
          for(const part of data.weave.parts){
            let sel=one('#thread-part');
            sel.value=part.start;sel.dispatchEvent(new Event('change'));
            for(const article of many('.woven')){
              const row=data.weave.rows[titles.length];
              if(article.querySelector('h2').textContent!==row.title)throw Error(row.title);
              titles.push(row.title);
              if(mode==='short'){
                const map=article.querySelector('.weave-map');
                const ids=spans=>new Set(spans.flatMap(([i,c,a,b])=>Array.from({length:b-a+1},(_,x)=>[i,c,x+a].join('.'))));
                const complete=ids(row.all),chosen=ids(row.selected);
                if(!!map!==(complete.size!==chosen.size))throw Error('map visibility '+row.title);
                if(map){
                  maps++;
                  const marked=new Set();
                  for(const [ord,group] of [...map.querySelectorAll('.weave-sources')].entries()){
                    for(const b of group.querySelectorAll('[data-book-open]')){
                      const [bk,addr]=b.dataset.bookOpen.split(' ');
                      const book=data.books.slice(39,43).findIndex(t=>t.short===bk);
                      const [ch,a,last]=addr.split(/[:–]/).map(Number);
                      for(let v=a;v<=(last||a);v++){
                        const id=[book,ch,v].join('.');
                        if(marked.has(id)||!complete.has(id)||chosen.has(id)!==(ord===0))throw Error('bad span '+id);
                        marked.add(id);if(ord)parallels++;
                      }
                    }
                  }
                  if(marked.size!==complete.size)throw Error('incomplete map '+row.title);
                }
              }
              const spans=mode==='short'?row.selected:row.all;
              const blocks=article.querySelectorAll('.thread-run');
              if(blocks.length!==spans.length)throw Error('missing span');
              for(const [k,[i,c,a,b]] of spans.entries()){
                const block=blocks[k];
                if(block.querySelector('.thread-label').textContent!==data.books[39+i].name)throw Error('byline');
                const vs=block.querySelectorAll('.thread-verse');
                if(vs.length!==b-a+1)throw Error('length');
                for(let j=a;j<=b;j++){
                  const el=vs[j-a],id=[i,c,j].join('.');
                  if(!el||seen.has(id)||el.dataset.key!==id||el.textContent!==j+' '+vol[i][c-1][j-1])
                    throw Error('mismatch '+id);
                  seen.add(id);counts[i]++;
                }
              }
            }
          }
          if(mode==='short'&&(maps!==92||parallels!==1037))throw Error('coverage '+[maps,parallels]);
          return [titles.length,seen.size,counts];
        }""",mode)
        assert totals[:2]==[213,2742 if mode=='short' else 3779],totals
        if mode=='all':
            assert totals[2]==[1071,678,1151,879]
        print(mode,totals,flush=True)
    p.click('#thread-long')
    count=p.evaluate("""()=>{
      const f=one('#thread-filter');
      let checked=0;
      for(const [i,book] of vol.entries())for(const [ch,verses] of book.entries()){
        for(const v of [1,verses.length]){
          f.value=data.books[39+i].short+' '+(ch+1)+':'+v;f.dispatchEvent(new Event('input'));
          const b=one('[data-spot-key]');
          if(!b||b.dataset.spotKey!==[i,ch+1,v].join('.'))throw Error(f.value);
          if(!data.weave.rows[+b.dataset.unit-1].all.some(([j,c,a,z])=>i===j&&ch+1===c&&a<=v&&z>=v))throw Error('unit');
          checked++;
        }
      }
      return checked;
    }""")
    assert count==178
    p.fill('#thread-filter','не прорвалась сеть')
    assert p.inner_text('.weave-excerpt mark')=='не прорвалась сеть'
    p.press('#thread-filter','Enter')
    assert p.get_attribute('.chosen','data-key')=='3.21.11'
    p.click('#weave-return')
    assert p.input_value('#thread-filter')=='не прорвалась сеть'
    p.fill('#thread-filter','возглавии')
    p.click('[data-spot-key="1.4.38"]')
    assert p.get_attribute('.chosen','data-key')=='1.4.38'
    assert p.inner_text('.thread-verse.chosen mark')=='возглавии'
    assert p.eval_on_selector('.thread-verse.chosen', 'e=>getComputedStyle(e).display==="inline" && getComputedStyle(e).fontSize===getComputedStyle(e.parentElement).fontSize')
    p.click('[data-weave-mark="67"]')
    go('home')
    assert p.locator('.ask-list a').first.inner_text().startswith('Продолжить чтение')
    p.reload()
    p.click('.ask-list a:first-child')
    assert p.get_attribute('.chosen','data-key')=='1.4.38'
    assert p.input_value('#thread-filter')==''
    p.click('[data-weave-mark="67"]')
    assert p.evaluate("localStorage.getItem('gb.weave.mark.1')")==None
    go('synopsis?mode=full&unit=67')
    p.fill('#thread-filter','Он')
    assert p.locator('#thread-list [data-unit]').count()==20
    p.click('#weave-more')
    assert p.locator('#thread-list [data-unit]').count()==40
    hits=p.locator('#thread-list [data-spot-key]')
    first,second=[hits.nth(i).get_attribute('data-spot-key') for i in [0,1]]
    hits.first.click()
    assert p.locator('[data-match="-1"]').is_disabled()
    p.click('[data-match="1"]')
    assert p.get_attribute('.chosen','data-key')==second
    p.click('[data-match="-1"]')
    assert p.get_attribute('.chosen','data-key')==first
    p.fill('#thread-filter','')
    assert not p.locator('.verse-stepper').count()
    go('synopsis?mode=full&unit=75')
    p.click('.weave-map summary')
    p.click('.weave-map [data-book-open="Мк 6:35–38"]')
    assert p.locator('#passage [data-v]').count()==4
    close()
    p.fill('#thread-filter','Ин 2:15')
    p.press('#thread-filter','Enter')
    assert p.locator('.chosen').get_attribute('data-key')=='3.2.15'
    p.click('.chosen button')
    assert p.inner_text('#dialog-title')=='Ин 2:15'
    close()
    p.reload()
    assert p.locator('.chosen').get_attribute('data-key')=='3.2.15'
    p.click('.thread-why a[href*="mode=dates"]')
    p.wait_for_function("[...document.querySelectorAll('[data-landmark]')].filter(el=>el.offsetWidth).length===3")
    assert p.locator('[data-landmark]:visible').count()==3
    p.tap('[data-landmark]:visible >> nth=0')
    assert 'Ин 2' in p.inner_text('#dialog-title')
    close()
    assert not p.locator('#other-reading').evaluate('e=>e.open')
    p.click('#other-reading summary')
    p.wait_for_function("location.hash.includes('viewpoint=1')")
    assert 'Фрэнса' in p.inner_text('.time-page')
    p.reload()
    assert p.locator('#other-reading').evaluate('e=>e.open')
    p.click('#both-temples')
    assert p.locator('.paired [data-v].emphasis').count()==19
    close()
    print('All chapter endpoints, reading, search, pins and both accounts verified',flush=True)
    p.evaluate("()=>{window.one=s=>document.querySelector(s); window.many=s=>[...document.querySelectorAll(s)]; window.data=JSON.parse(one('#source').textContent)}")
    refs=p.evaluate("""()=>{
      const ids=new Map();
      const seq=many('[data-when]').length;
      for(let j=0;j<seq;j++){
        one('[data-when="'+j+'"]').click();
        if(j===0&&many('.path-stage').length!==13)throw Error('overview');
        for(const b of many('.time-page [data-book-open]'))ids.set(b.dataset.bookOpen,j);
        for(const a of many('.time-page a[href*="mode=full"]')){
          const q=new URLSearchParams(a.hash.split('?')[1]),id=+q.get('unit');
          if(!data.weave.rows[id-1])throw Error(a.hash);
        }
      }
      return [...ids];
    }""")
    assert len(refs)>=69
    # Exercise the actual navigation, labels, focus and handlers of each source link.
    for ref,section in refs:
        tab=p.locator(f'[data-when="{section}"]')
        if tab.get_attribute('aria-pressed')!='true':
            tab.click()
        while p.locator('.time-page details:not([open])').count():
            p.locator('.time-page details:not([open]) summary').first.click()
        p.locator(f'.time-page [data-book-open="{ref}"]').first.click()
        assert p.locator('dialog').is_visible(),ref
        assert p.inner_text('#dialog-title')==ref,(ref,p.inner_text('#dialog-title'))
        close()
    print(len(refs),'distinct timeline references verified',flush=True)
    go('synopsis?mode=dates&case=year')
    p.click('[data-theory="1"]')
    assert '3 апреля 33' in p.inner_text('.time-page')
    go('synopsis?mode=full&unit=999&spot=3.0.88')
    assert p.locator('#unit-1').count()==1
    assert not p.locator('.chosen').count()
    p.set_viewport_size(dict(width=390,height=844))
    go('texts?case=speech')
    p.tap('.syn-comment a[href*="mode=full"]')
    assert p.get_attribute('.chosen','data-key')=='2.4.4'
    p.tap('[data-flip="16"]')
    assert p.get_attribute('[data-issue="short"]','aria-pressed')=='true'
    p.tap('#unit-16 .thread-end button:last-child')
    assert p.locator('#unit-17').count()==1
    for view in ('synopsis?mode=full&unit=75','synopsis?mode=full&all=1&unit=150',
                 'synopsis?mode=dates','synopsis?mode=dates&case=path','synopsis?mode=dates&case=feasts',
                 'texts?case=angels','texts?case=garments','texts?case=cry','texts?case=bread','texts?case=voice'):
        go(view)
        if p.locator('.weave-map').count():
            p.click('.weave-map summary')
        for w in [320,360,375,390,430,480,520,560,650,740,750,751,800,860,879,880,920,980,981,1024,1160,1366,1800]:
            p.set_viewport_size(dict(width=w,height=880))
            overflow=p.evaluate("""()=>{
              const els=many('.desk button, .time-page, .path-stage, .thread-grid, .thread-run p, .woven h2, .edition, .ink-address, .desk-tabs a');
              const bad=els.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.textContent.slice(0,35));
              if(document.body.scrollWidth>innerWidth)bad.push('body');
              return bad;
            }""")
            assert not overflow,(view,w,overflow)
        p.click('#theme')
    assert not errors,errors
    print('Mobile, alternate dating, invalid addresses and 230 layout checks passed offline')
    browser.close()
