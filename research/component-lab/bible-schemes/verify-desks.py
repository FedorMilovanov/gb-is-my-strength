"""Usage: python verify-desks.py preview.html. Browser checks for both reading desks."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url = Path(sys.argv[1]).resolve().as_uri()
widths = [320,340,355,360,375,379,380,384,385,386,390,412,448,499,500,531,580,591,
          655,750,751,761,768,820,845,940,995,1070,1071,1120,1150,1161,1266,1370,1800]
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,
      args=['--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=1',
            '--no-zygote','--disable-software-rasterizer'])
    page = browser.new_page(viewport={'width':1366,'height':930}, reduced_motion='reduce', has_touch=True)
    page.set_default_timeout(6000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url[:70]) if r.url.startswith('http') else None)
    def go(path):
        page.goto(url+'#'+path)
        page.wait_for_selector('.desk canvas[data-triangles]')
        page.evaluate('document.fonts.ready')
    def close():
        page.click('#close')
        page.wait_for_selector('dialog', state='hidden')
    go('synopsis')
    page.evaluate("""()=>{
      window.one=s=>document.querySelector(s);
      window.many=s=>Array.from(document.querySelectorAll(s));
      window.corpus=JSON.parse(one('#source').textContent);
      window.textOf=s=>JSON.parse(one('#text-'+corpus.books[s.id-1].code).textContent)[s.c-1][s.v-1];
    }""")
    # Open a reading via a projected pin. Rotate with a keyboard and reproject.
    assert page.locator('[data-landmark]:visible').count()==3
    page.locator('[data-landmark]').first.tap()
    assert page.inner_text('#dialog-title')=='Мф 5:1–2'
    close()
    def pixels():
        return page.evaluate("""()=>{
          const c=one('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let n=0,s=0;
          for(let i=0;i<p.length;i+=28)if(p[i+3]){n++;s+=p[i]+p[i+1]*3+p[i+2]*7}
          return [n,s]
        }""")
    a=pixels()
    assert a[0]>3000
    page.press('canvas','ArrowLeft')
    page.wait_for_timeout(210)
    assert a!=pixels()
    page.click('[data-orbit=reset]')
    page.wait_for_timeout(210)
    assert pixels()==a
    page.click('#theme')
    page.wait_for_timeout(210)
    assert pixels()!=a
    print('Projected pins, raster, rotation, theme and reset verified',flush=True)
    result=page.evaluate("""()=>{
      let count=0;const story=corpus.synopsis.pages;
      for(const [i,p] of story.entries()){
        one('.syn-dots [data-select="'+i+'"]').click();
        const sel=one('#desk-index');
        if(sel.value!==p.key)throw Error(p.key);
        const cards=many('.syn-cards article'),positions=p.cells.filter(Boolean);
        if(positions.length!==cards.length)throw Error(p.title);
        for(const [j,s] of positions.entries()){
          const t=cards[j];
          if(t.querySelector('blockquote').textContent!==textOf(s))throw Error(s.at[2]);
          if(t.querySelector('.syn-context button').dataset.bookOpen!==s.r[2])throw Error(s.r[2]);
          count++;
        }
        if(positions.length>=2){
          one('#dual-open').click();
          const sizes=many('.paired section').map(el=>el.querySelectorAll('[data-v].emphasis').length);
          if(![0,1].every(n=>sizes[n]===positions[n].b-positions[n].a+1))throw Error(p.key+' paired');
          one('dialog').close();
          history.replaceState(null,'');
        }
      }
      return [story.length,count]
    }""")
    assert result==[42,100],result
    page.select_option('#desk-index','temple1')
    page.click('#syn-contrast')
    assert page.locator('.paired [data-v].emphasis').count()==10+5  # Ин 2:13–22 and Мк 11:15–19
    close()
    page.select_option('#desk-index','garden')
    page.select_option('#dual-0','3')
    page.select_option('#dual-1','2')
    page.click('#dual-chart')
    page.wait_for_selector('.return-link')
    assert page.input_value('#book0')=='JHN' and page.input_value('#book1')=='LUK'
    page.click('.return-link')
    assert page.input_value('#dual-0')=='3' and page.input_value('#dual-1')=='2'
    page.click('.desk-tabs a[href*="mode=read"]')
    assert page.locator('.account').count()==42
    assert page.evaluate("""()=>corpus.synopsis.pages.every((p,i)=>{
      const s=p.cells[p.lead],leaf=one('#leaf-'+i),nums=leaf.querySelectorAll('[data-v]');
      return nums.length===s.b-s.a+1 && Array.from(nums).every((v,k)=>
        +v.dataset.v===s.a+k && v.textContent.endsWith(textOf({...s,v:s.a+k})))
    })""")
    page.select_option('#desk-index','mount')
    assert page.locator('#leaf-16').bounding_box()['y']<150
    print('42 unique readings, 100 passages, source verses, pair reading and statistics verified',flush=True)
    go('synopsis?mode=mount')
    result=page.evaluate("""()=>{
      let paths=0,proofs=0;
      for(const t of corpus.synopsis.themes){
        one('[data-join="'+t.key+'"]').click();
        const list=many('.syn-cards blockquote');
        if(![t.m,t.l].filter(Boolean).every((s,i)=>list[i].textContent===textOf(s)))throw Error(t.key);
        const mark=one('.sermon-paths path.now');
        if(!t.m){if(mark)throw Error(t.key);continue}
        const labels=many('[data-join="'+t.key+'"]');
        const b=one('.sermon-paths svg').getBoundingClientRect();
        const loc=labels.slice(0,2).map(x=>x.getBoundingClientRect().top+16-b.top);
        if(Math.abs(mark.getPointAtLength(0).y-loc[0])>1||Math.abs(mark.getPointAtLength(mark.getTotalLength()).y-loc[1])>1)throw Error('diagram '+t.key);
        paths++;
      }
      for(const b of [0,1,2]){
        one('[data-model="'+b+'"]').click();
        proofs+=many('#sermon-model [data-book-open]').length;
      }
      return [paths,proofs]
    }""")
    assert result==[16,12],result
    page.select_option('#desk-index','poor')
    page.click('.mount-layout a[href^="#texts"]')
    assert page.input_value('#desk-index')=='poor'
    assert page.locator('.edition [lang=el]').nth(1).text_content()=='Μακάριοι οἱ πτωχοί, ὅτι'
    print('17 themes, both endpoints of all 16 links, three readings and 12 checks verified',flush=True)
    result=page.evaluate("""()=>{
      let publicRefs=0,total=0;
      for(const [i,p] of corpus.parallel.pairs.entries()){
        one('[data-case="'+i+'"]').click();
        if(one('.desk-row h2').textContent!==p.question)throw Error(p.key);
        for(const [l,set] of p.focus.entries()){
          one('[data-word-lens="'+(l+1)+'"]').click();
          const words=set.slice(1).flat();
          if(many('.edition mark').length!==words.filter(Boolean).length||many('.missing-word').length!==words.filter(x=>!x).length)throw Error('highlight '+p.key);
          for(const [k,s] of p.spots.entries())for(const [j,v] of s.versions.entries()){
            const t=one('[data-version="'+v.lang+'"][data-side="'+k+'"] bdi');
            if(t.textContent!==v.text||(t.querySelector('mark')?.textContent||null)!==set[k+1][j])throw Error('selection '+p.key);
          }
        }
        one('[data-word-lens="0"]').click();
        if(one('.edition mark'))throw Error('reset');
        for(const [k,s] of p.spots.entries())for(const v of s.versions){
          const b=one('[data-version="'+v.lang+'"][data-side="'+k+'"]');b.click();
          if(one('#ink-caption bdi').textContent!==v.text||one('#ink-side').textContent!==v.label+' ⇄'||b.getAttribute('aria-pressed')!=='true')throw Error(p.key+v.name);
          if(v.link){
            const a=b.parentElement.querySelector('a');
            if(a.href!==v.link||!v.link.startsWith('https://biblehub.com/'))throw Error(v.link);
            publicRefs++;
          }
          total++;
        }
      }
      return [total,publicRefs]
    }""")
    assert result==[108,76],result
    go('texts?case=light&lang=he')
    assert page.get_attribute('#ink-caption bdi','dir')=='rtl'
    page.click('#ink-side')
    assert page.get_attribute('#ink-caption bdi','dir')=='ltr'
    page.click('#text-read')
    assert page.locator('.parallel-text blockquote').count()==2
    close()
    page.click('#text-chart')
    page.click('.return-link')
    assert page.input_value('#desk-index')=='light'
    assert page.inner_text('#ink-side').startswith('2 Кор')
    print('108 language excerpts, Hebrew direction, paired reading and return paths verified',flush=True)
    for axis in (0,1):
        go('texts?mode=psalms&axis='+str(axis))
        result=page.evaluate("""axis=>{
          const edges=[];
          for(let n=1;n<=150;n++){
            const t=one('#ps-go'); t.value=String(n);t.dispatchEvent(new Event('change'));
            if(one('#ps-number').value!==String(n))throw Error(n);
            const first=many('.ps-weave [data-sidejump="0"]'),second=many('.ps-weave [data-sidejump="1"]');
            first.forEach((v,i)=>{
              const a=+v.dataset.num,b=+second[i].dataset.num;
              if([a,b][axis]===n)edges.push([a,b]);
            });
          }
          return edges;
        }""",axis)
        groups=[(range(1,9),range(1,9)),([9,10],[9,9]),(range(11,114),range(10,113)),
                ([114,115,116,116],[113,113,114,115]),(range(117,147),range(116,146)),
                ([147,147,148,149,150],[146,147,148,149,150])]
        assert result==[[a,b] for x,y in groups for a,b in zip(x,y)]
    print('150 psalms in both directions, including all four joins and splits',flush=True)
    page.set_viewport_size(dict(width=390,height=844))
    go('texts?mode=psalms&ps=113')
    page.tap('.ps-samples section:nth-child(2) button')
    assert 'Не нам' in page.inner_text('#passage')
    close()
    page.tap('nav a[href="#synopsis"]')
    page.tap('.desk-tabs a[href*="mode=mount"]')
    page.tap('[data-join="pray"]')
    page.tap('#mount-both')
    assert 'Отче' in page.inner_text('#passage')
    close()
    page.reload()
    assert page.input_value('#desk-index')=='pray'
    go('synopsis?event=unknown&duo=99')
    assert page.input_value('#desk-index')=='mount'
    go('texts?case=bad&lang=oops&side=-4')
    assert page.input_value('#desk-index')=='light'
    for view in ('synopsis','synopsis?mode=mount&theme=enemy','texts?case=love','texts?case=sign',
                 'texts?case=poor','texts?mode=psalms&ps=113','synopsis?mode=read'):
        go(view)
        if view=='synopsis': page.click('#syn-table')
        for w in widths:
            page.set_viewport_size(dict(width=w,height=880))
            issues=page.evaluate("""()=>{
              const nodes=document.querySelectorAll('.desk button,nav a,.desk table td,.desk table th,.syn-threads,.desk .syn-cards,.parallel-lines,.ed-row,.sermon-paths,.edition,.ps-weave,.ink-address,.desk-hero h1,.desk-hero .lead,.desk-scene,.desk .syn-cards article,.desk .desk-meta,.desk .syn-comment p,.desk .kicker,.desk h2,.desk .syn-key,.desk .syn-leaf p,.desk .syn-authors,.desk .syn-source');
              const bad=Array.from(nodes).filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.textContent.slice(0,23));
              if(document.body.scrollWidth>innerWidth)bad.push('overflow');
              const nav=document.querySelector('nav').getBoundingClientRect();
              if(Math.abs((nav.left+nav.right)/2-innerWidth/2)>1)bad.push('nav');
              return bad;
            }""")
            assert not issues,(view,w,issues)
    assert not errors,errors
    print('Touch, malformed routes, reload and seven views at 35 widths verified offline',flush=True)
    browser.close()
