// Run after a local build. Exercise the real Product controls on both article layouts.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium, webkit } from 'playwright';

const sharedControlShapes = new Map();
const dist = resolve(process.argv[2] || 'dist');
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const site = 'https://gospod-bog.ru';
const browser = await engine.launch({ headless:true });
const pages = ['krajne-li-isporcheno-serdce', 'hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki'];
const goldArticle='/hard-texts/otstuplenie-ot-very-iuda-evreyam-6/';
const curated='podrostok-za-kadrom-dvoynaya-zhizn';
const lateRail='/articles/diotrefy-nashego-vremeni/';
// Only one of these publications owns the Genesis VI inscription.
const editionPages=new Map([
  [lateRail,false],
  ['/articles/dzhon-gill-chast-1-chelovek/',false],
  ['/articles/20-antisovetov-pastoru/',false],
  ['/hard-texts/angely-pod-mrakom-iuda-6-7-2-petra-2/',true]
]);
try {
  for (const slug of [...pages,curated,goldArticle,...editionPages.keys()]) {
    const page = await browser.newPage({
      viewport:{width:1440,height:840}, reducedMotion:'reduce', serviceWorkers:'block'
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    // Keep tests offline, including analytics and audio.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = resolve(dist, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
      if (url.origin !== site || !file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
      return route.fulfill({ path:file });
    });
    const route=slug.startsWith('/')?slug:'/articles/'+slug+'/';
    if(route===lateRail){
      await page.setViewportSize({width:1121,height:900});
      // Exercise a desktop rail with no measurable box at controller startup.
      await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
        document.querySelector('.gbs2-rmid').style.setProperty('display','none','important');
      },{once:true}));
    }
    await page.goto(site+route, { waitUntil:'domcontentloaded' });
    await page.waitForSelector('body.np-w57-ready');
    const deny = page.getByRole('button', {name:'Отклонить',exact:true}).first();
    if (await deny.isVisible()) await deny.click();
    if(route===lateRail)await checkLateRail(page);
    else await sharedFrame(page,engine,route);
    if(route===goldArticle){
      assert.deepEqual(errors,[]);
      await page.close();
      continue;
    }
    if(editionPages.has(slug)){
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      const info=await page.locator('[data-reader-integrated-rail=series]').evaluate(rail=>({
        inscription:getComputedStyle(rail,'::before').content,
        themed:document.body.hasAttribute('data-series-theme')||!!rail.closest('[data-reader-engine=series][data-series-theme]')||
          document.body.dataset.gbs2Series==='dzhon-gill',
        neutral:getComputedStyle(rail).getPropertyValue('--np-w57-edition-ink').trim(),
        size:parseFloat(getComputedStyle(rail.querySelector('#gbs2Toc a')).fontSize),
        titles:[...rail.querySelectorAll('.gbs-rail-card__info b')].filter(e=>e.clientWidth>0)
          .map(e=>e.scrollWidth-e.clientWidth)
      }));
      assert.equal(Boolean(info.neutral),!info.themed,slug+' palette');
      assert.equal(info.inscription.includes('Genesis VI'),editionPages.get(slug),slug);
      assert.ok(info.size>=14&&info.titles.length&&info.titles.every(x=>x<=1),slug+' '+JSON.stringify(info));
      assert.deepEqual(errors,[]);
      console.log('RAIL PASS',engine.name(),slug,info.inscription,info.size);
      await page.close();
      continue;
    }
    if(slug===curated){
      await checkCuratedOutline(page);
      assert.deepEqual(errors,[]);
      await page.close();
      continue;
    }
    const play = page.locator('.gb-ember:visible');
    const menu = page.locator('.gb-ember-expand.is-open:visible');
    const rate = page.locator('.gbs-rail-spdbadge:visible,.gb-ember-speed-echo:visible');
    for (const inline of [false,true]) {
      if (inline) await page.locator('#npUEdgeToggle:visible').click();
      await page.waitForSelector(inline ? 'body.np-u-inline-header-actions' : 'body.np-u-hide-right');
      for (const [width,height] of [[1121,300],[1280,720],[1359,768],[1121,640],[1199,600],[1200,650],[1366,768],[1440,840],[1440,300]]) {
        const label = [engine.name(),slug,inline?'header':'rail',width,height].join(' ');
        await page.setViewportSize({width,height});
        if(slug===pages[1]){
          const outline=await page.locator('#npUChapterList').evaluate(list=>{
            const rail=list.closest('#npUOutline').getBoundingClientRect();
            const row=list.querySelector('.np-u-group.is-current');
            const dot=getComputedStyle(row,'::before');
            const inset=row.getBoundingClientRect().left-rail.left+parseFloat(dot.left);
            const labels=[...list.querySelectorAll('.np-u-major-name,.np-u-major-link,.np-u-child')].filter(el=>el.clientWidth);
            return {inset,overflow:labels.some(el=>el.scrollWidth>el.clientWidth+1),count:labels.length};
          });
          assert.ok(outline.inset>=14&&outline.count>0&&!outline.overflow,label+' outline '+JSON.stringify(outline));
        }
        await page.mouse.move(8,10);
        await play.hover();
        await menu.waitFor();
        const facts = await menu.evaluate(panel => {
          const buttons = [...panel.querySelectorAll('[data-speed]')];
          const rects = buttons.map(b => b.getBoundingClientRect());
          const hits = rects.map((r,i) => buttons[i].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
          return {
            rates:buttons.map(b=>Number(b.dataset.speed)), hits,
            inside:rects.every(r => r.y >= 0 && r.bottom <= innerHeight && r.x >= 0 && r.right <= innerWidth),
            stacked:rects.every((r,i) => !i || rects[i-1].bottom <= r.top + .5)
          };
        });
        assert.deepEqual(facts.rates,[.75,1,1.25,1.5,1.75,2],label);
        assert.ok(facts.inside && facts.stacked && facts.hits.every(Boolean),label+' '+JSON.stringify(facts));
        if(inline){
          const title=await page.locator('.np-u-argon-right-heading:visible').boundingBox();
          const popup=await menu.boundingBox();
          assert.ok(title.x>=popup.x+popup.width||title.y+title.height<=popup.y,label+' menu covers heading');
        }
        const value = (await rate.textContent()).includes('1.25') ? '1' : '1.25';
        await menu.locator('[data-speed="'+value+'"]').click();
        await menu.waitFor({state:'hidden'});
        assert.equal((await rate.textContent()).trim(),value+'×',label);
        const box = await play.boundingBox(), badge = await rate.boundingBox();
        assert.ok(Math.abs((badge.x+badge.width/2)-(box.x+box.width/2)-6)<1.1,label+' detached badge');
        assert.ok(badge.y < box.y+box.height && badge.y > box.y+box.height/2,label+' vertical alignment');
        if (inline) {
          const title = await page.locator('.np-u-argon-right-heading:visible').boundingBox();
          assert.ok(title.x >= badge.x+badge.width || title.y >= badge.y+badge.height,label+' title');
        }
        console.log('PASS',label,value);
      }
      await page.mouse.move(8,10);
      await play.focus();
      await menu.waitFor();
      // Re-enter immediately after selection, before either close timer fires.
      // The next keyboard action must still belong to the same radiogroup.
      const active = await menu.locator('[aria-checked="true"][data-speed]').getAttribute('data-speed');
      await menu.locator('[data-speed="'+active+'"]').evaluate(button => {
        const opener = button.closest('.gb-ember-wrap').querySelector('.gb-ember');
        button.focus();
        button.click();
        opener.focus();
      });
      await page.waitForTimeout(330);
      assert.equal(await play.getAttribute('aria-expanded'),'true',slug+' stale close on focus re-entry');
      await page.keyboard.press('Tab');
      assert.ok(await menu.evaluate(panel => panel.contains(document.activeElement)),slug+' Tab');
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      assert.equal(await play.getAttribute('aria-expanded'),'false');
    }
    await page.setViewportSize({width:1440,height:900});
    await checkEdition(page,slug);
    await checkArticleContext(page,slug);
    await checkOutlineNavigation(page,slug);
    if(slug===pages[1]){
      await page.emulateMedia({reducedMotion:'reduce'});
      // A width change used to move the active subsection back by one.
      const id='sec-how-achieves';
      await page.evaluate(id=>document.getElementById(id).scrollIntoView({block:'start',behavior:'instant'}),id);
      await page.waitForFunction(id=>window.ReaderState.getSnapshot().sectionId===id,id);
      await page.waitForFunction(id=>document.querySelector('#npUChapterList .np-u-child[aria-current]')?.hash==='#'+id,id);
      // Wait out the preceding smooth navigation and its 200 ms history timer.
      await page.waitForTimeout(320);
      const ratio=await page.evaluate(()=>window.ReaderState.getSnapshot().sectionRatio);
      for(const width of [1121,1359,1360,1440]){
        await page.setViewportSize({width,height:840});
        await page.waitForFunction(w=>innerWidth===w,width);
        // WebKit can report the new viewport before it dispatches resize.
        await page.waitForFunction(({width,id,ratio})=>{
          const s=window.ReaderState.getSnapshot();
          return innerWidth===width&&s.sectionId===id&&Math.abs(s.sectionRatio-ratio)<.015&&
            Math.abs(s.scrollY-scrollY)<2;
        },{width,id,ratio},{timeout:3500});
        await page.waitForTimeout(350);
        const sample=await page.evaluate(()=>{
          const s=window.ReaderState.measure();
          return [s.sectionId,s.sectionRatio,document.querySelector('#npUChapterList .np-u-child[aria-current]')?.hash];
        });
        console.log('REFLOW',engine.name(),width,ratio,sample);
        assert.equal(sample[0],id,'reading section after resize to '+width);
        assert.equal(sample[2],'#'+id,'current child after resize to '+width);
        assert.ok(Math.abs(sample[1]-ratio)<.015,'position within subsection after resize to '+width);
      }
      await page.setViewportSize({width:1280,height:390});
      const toggle=page.locator('#npUOutline [data-reader-rail-toggle]');
      const measure=()=>page.locator('main article').evaluate(el=>el.getBoundingClientRect().width);
      const fullWidth=await measure();
      await toggle.click();
      assert.equal(await measure(),fullWidth,'fold must not rewrap the article');
      await page.locator('.np-u-spine-item').last().click();
      await page.waitForSelector('.np-u-spine-item:last-child[aria-current="location"]');
      await toggle.click();
      await page.waitForFunction(()=>{
        const last=document.querySelector('#npUChapterList .is-current .np-u-major-link');
        const box=document.querySelector('.np-u-left-full').getBoundingClientRect();
        const r=last.getBoundingClientRect();
        return last.hash==='#sec-conclusion'&&r.top>=box.top-1&&r.bottom<=box.bottom+1;
      },null,{timeout:3500});
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser.close();
}

// Exercise the same reading state, history, picker and library as the page.
// The browser context is disposable and the router above aborts external URLs.
async function checkArticleContext(page,slug) {
  await page.setViewportSize({width:1440,height:900});
  const chapter=page.locator('.np-u-reading-context').first();
  const id=await page.evaluate(()=>{
    const group=window.__NP_UNIVERSAL_PREVIEW__.groups[3];
    document.getElementById(group.id).scrollIntoView({block:'start',behavior:'instant'});
    return group.id;
  });
  await page.waitForFunction(target=>document.querySelector('.np-u-reading-context')?.dataset.npUGoto===target,id);
  if(slug===pages[0]){
    assert.equal(id,'serdce-istochnik-samoobmana');
    assert.match((await chapter.innerText()).trim(),/^IV\.\s+Иеремия 17:9/);
    await page.locator('#npUHistoryButton').click();
    assert.equal(await page.locator('#npUHistoryDrawer button').first().getAttribute('data-np-u-goto'),id);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#npUHistoryButton').getAttribute('aria-expanded'),'false');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'npUHistoryButton');
    const select=async(from,through,kind)=>{
      const p=page.locator('article p').filter({hasText:from}).first();
      await p.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready);
      // Let the scroll that precedes selection settle before dispatching mouseup.
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      await p.evaluate((el,[from,through])=>{
        const iter=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        let n;
        while((n=iter.nextNode())){
          const a=n.data.indexOf(from),b=n.data.indexOf(through,a);
          if(a<0||b<a)continue;
          const range=new Range();
          range.setStart(n,a);range.setEnd(n,b+through.length);
          const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
          el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
          return;
        }
        throw Error('Selection fixture moved');
      },[from,through]);
      await page.locator('[data-w57-action="'+kind+'"]').click();
    };
    await select('Кальвин, объясняя','расчётах,','marker');
    await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__.count()===1);
    await select('камень предельной','указывают на','underline');
    await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__.count()===2);
    const query=page.locator('.np-w57-find input');
    const storage=()=>page.evaluate(()=>localStorage.getItem('gb-highlights-v1'));
    const snapshot=await storage();
    await query.fill('расчетах');
    assert.equal(await page.locator('.np-w57-annotation-quote mark:visible').innerText(),'расчётах');
    await query.fill('');
    await page.locator('[data-order=text]').click();
    assert.match(await page.locator('.np-w57-annotation-quote').first().innerText(),/^Кальвин/);
    assert.equal(await storage(),snapshot,'search and order are view state only');
    await page.locator('#npW57NotesList [data-action=goto]').first().click();
    await page.waitForFunction(()=>{
      const range=CSS.highlights.get('np-w57-arrival')?.values().next().value;
      return range&&Math.abs(range.getClientRects()[0].top-window.ReaderState.getReadingLine())<2;
    });
    await select('Кальвин, объясняя','расчётах,','note');
    const draft=page.locator('#npW57NoteText');
    await draft.fill('Сохранить эту мысль');
    await select('камень предельной','указывают на','note');
    await page.waitForFunction(()=>document.querySelector('#npW57NotesStatus').textContent.includes('открытую заметку'));
    assert.equal(await draft.inputValue(),'Сохранить эту мысль');
    assert.match(await page.locator('.np-w57-origin').innerText(),/^Кальвин/);
    await page.locator('#npW57CancelNote').click();
    await page.locator('#npW57NotesList [data-action=delete]').first().click();
    await page.locator('#npW57Undo button').waitFor();
    await page.locator('#npW57Palette [data-color=blue]').click();
    await page.locator('#npW57Undo button').click();
    await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__.count()===2);
    await select('Кальвин, объясняя','расчётах,','note');
    await draft.fill('Перечитать позднее');
    await page.locator('#npW57SaveNote').click();
    await draft.waitFor({state:'hidden'});
    await query.fill('перечитать');
    const linked=page.locator('#npW57NotesList [data-action=note].is-match');
    await linked.click();
    assert.equal(await draft.inputValue(),'Перечитать позднее');
    await draft.fill('Продолжение правки');
    for(const width of [1120,1121]){
      await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.setViewportSize({width,height:800})]);
    }
    await draft.waitFor();
    assert.equal(await draft.inputValue(),'Продолжение правки');
    assert.equal(await draft.isEditable(),true);
    await page.evaluate(()=>{
      const key='gb-reader-notes-v1',notes=JSON.parse(localStorage.getItem(key));
      notes.find(n=>n.text==='Перечитать позднее').text='Новая версия из другой вкладки';
      localStorage.setItem(key,JSON.stringify(notes));
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await draft.waitFor();
    assert.equal(await draft.inputValue(),'Продолжение правки');
    assert.equal(await draft.isEditable(),false);
    assert.ok(await page.locator('#npW57SaveNote').isDisabled());
    await page.locator('#npW57CancelNote').click();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready);
    assert.equal(await draft.inputValue(),'');
    assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('gb:reader:note-draft:'))),false);
  }else{
    const refs=page.locator('main article button.bref[data-ref="2 Тимофею 2:15"]');
    assert.ok(await refs.count()>1);
    const last=refs.last();
    const answer=last.locator('xpath=ancestor::div[contains(@class,"faq-accordion__body") and @role="region"][1]');
    const question=page.locator('button.faq-accordion__q[aria-controls="'+await answer.getAttribute('id')+'"]');
    await question.click();
    await last.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.np-u-reading-context')?.dataset.npUGoto==='sec-conclusion');
    await last.click();
    const pick=page.locator('#npUScripturePick');
    assert.equal(await pick.inputValue(),'2 Тимофею 2:15');
    await page.locator('[data-np-u-pin=scripture]').click();
    await question.click();
    await page.waitForFunction(el=>el.getBoundingClientRect().height<1,await answer.elementHandle());
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>document.querySelector('.np-u-reading-context')?.dataset.npUGoto!=='sec-conclusion');
    assert.equal(await pick.inputValue(),'2 Тимофею 2:15');
    await page.locator('[data-np-u-scripture-source]').click();
    // A clipped element can report an on-screen box. Hit-test the actual verse.
    await page.waitForFunction(b=>{
      const r=b.getBoundingClientRect();
      return b.classList.contains('np-u-source-flash')&&r.top>=0&&r.bottom<=innerHeight&&
        b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    },await last.elementHandle());
    assert.equal(await question.getAttribute('aria-expanded'),'true');
  }
  console.log('CONTEXT PASS',engine.name(),slug);
}

// Scope, metrics and colour are checked on actual routes. The two injected
// properties exercise the optional edition inputs, not an article-specific CSS file.
async function checkEdition(page,slug){
  const series=slug===pages[0];
  const sample=()=>page.evaluate(()=>{
    const rail=document.querySelector('[data-reader-integrated-rail=series]');
    const toc=rail?'#gbs2Toc a':'#npUChapterList .np-u-major-link';
    const items=[...document.querySelectorAll(toc)].filter(e=>e.getBoundingClientRect().height>0);
    const panel=document.querySelector('#npUResearch');
    const style=getComputedStyle(panel);
    return {
      series:!!rail,
      ink:style.getPropertyValue('--np-w57-edition-ink').trim(),
      panel:style.backgroundColor,
      size:Math.min(...items.map(e=>parseFloat(getComputedStyle(e).fontSize))),
      count:items.length,
      overflow:items.some(e=>e.scrollWidth>e.clientWidth+1),
      width:document.querySelector('main article').getBoundingClientRect().width
    };
  });
  const first=await sample();
  assert.equal(first.series,series,slug);
  assert.ok(first.ink&&first.count>0&&!first.overflow,slug+' '+JSON.stringify(first));
  assert.ok(first.size>=(series?15:14),slug+' '+first.size);
  await page.evaluate(()=>document.body.style.setProperty('--reader-edition-ink','#1b5053'));
  const custom=await sample();
  assert.equal(custom.ink,'#1b5053');
  assert.notEqual(custom.panel,first.panel);
  assert.equal(custom.width,first.width);
  await page.evaluate(()=>document.body.style.removeProperty('--reader-edition-ink'));
  assert.equal((await sample()).panel,first.panel);
  // A declared edition, whether on body or the series root, owns its colours.
  for(const host of series?['body','[data-reader-engine=series]']:['body']){
    await page.evaluate(s=>document.querySelector(s).setAttribute('data-series-theme','test-edition'),host);
    assert.equal((await sample()).ink,'',host);
    await page.evaluate(s=>document.querySelector(s).removeAttribute('data-series-theme'),host);
  }
  assert.equal((await sample()).ink,first.ink);
  // Test the fallback chain synchronously so the application's stored theme
  // is never changed by a simulated preference.
  const colours=await page.evaluate(()=>{
    const host=document.body,root=document.documentElement;
    const saved=host.getAttribute('style'),theme=root.getAttribute('data-reader-theme');
    const read=prop=>getComputedStyle(host).getPropertyValue(prop).trim();
    try{
      host.style.setProperty('--rail-surface','#203542');
      host.style.setProperty('--rail-action','#a9d8e6');
      const day=read('--np-u-red');
      root.dataset.readerTheme='dark';
      const night=read('--np-u-red');
      host.style.setProperty('--reader-edition-light','#c4f7d8');
      const custom=read('--np-u-red');
      root.dataset.readerTheme='sepia';
      return [day,night,custom,read('--np-w57-edition-ink')];
    }finally{
      if(saved===null)host.removeAttribute('style');else host.setAttribute('style',saved);
      if(theme===null)delete root.dataset.readerTheme;else root.dataset.readerTheme=theme;
    }
  });
  assert.deepEqual(colours,['#203542','#a9d8e6','#c4f7d8',''],slug);
  console.log('EDITION PASS',slug,first.size);
}

// A real series has a short editorial outline beside a longer document.
// A link must still target the precise heading, even when it isn't in that outline.
async function checkCuratedOutline(page){
  await page.locator('#npUEdgeToggle:visible').click();
  await page.waitForSelector('body.np-u-inline-header-actions');
  const links=page.locator('#gbs2Toc > li:not(.gbs2-sub) > a[href^="#"]');
  const id=(await links.nth(1).getAttribute('href')).slice(1);
  const groups=await page.evaluate(()=>window.__NP_UNIVERSAL_PREVIEW__.groups);
  const group=groups.find(g=>g.id===id);
  assert.ok(group&&groups.indexOf(group)>1,'expected omitted introductory headings');
  assert.equal(group.displayNumber,'');
  assert.ok(group.roman,'full outline keeps its numbering');
  await links.nth(1).click();
  await page.waitForFunction(target=>document.querySelector('.np-u-reading-context')?.dataset.npUGoto===target,id);
  const context=page.locator('.np-u-reading-context').first();
  assert.equal((await context.innerText()).trim(),group.title);
  await page.locator('#npUHistoryButton').click();
  const recent=page.locator('#npUHistoryDrawer button').first();
  assert.equal(await recent.getAttribute('data-np-u-goto'),id);
  assert.equal((await recent.innerText()).trim(),group.title);
  console.log('CURATED PASS',engine.name(),id,await links.count(),groups.length);
}

async function checkLateRail(page){
  const mid=page.locator('.gbs2-rmid');
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const top=await page.evaluate(()=>scrollY);
  await mid.evaluate(el=>el.style.removeProperty('display'));
  await page.waitForFunction(()=>{
    const mid=document.querySelector('.gbs2-rmid'),bounds=mid.getBoundingClientRect();
    const toc=document.getElementById('gbsTocToggle').getBoundingClientRect();
    return mid.scrollTop>0&&toc.width>0&&toc.top>=bounds.top-1&&toc.bottom<=bounds.bottom+1;
  },null,{timeout:5000});
  assert.equal(await page.evaluate(()=>scrollY),top,'rail moved the page');
  await mid.evaluate(el=>{
    el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-300}));
    el.scrollTop=0;
  });
  await page.setViewportSize({width:1440,height:840});
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))));
  assert.equal(await mid.evaluate(el=>el.scrollTop),0,'manual rail position lost');
  console.log('LATE RAIL PASS',engine.name());
}

// Recheck a real jump with normal motion. Reading position can cross several
// headings, but neither visible column should visit them during a TOC click.
async function checkOutlineNavigation(page,slug){
  await page.setViewportSize({width:1440,height:840});
  await page.goto(site+'/articles/'+slug+'/?paper=book',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('body.np-w57-ready');
  await page.evaluate(async()=>{await document.fonts.ready;scrollTo({top:0,behavior:'instant'})});
  if(slug===pages[0]){
    const pane=page.locator('.gbs2-tocscroll');
    await page.waitForFunction(()=>document.querySelector('#gbs2Toc .gbs2-active')?.hash==='#istoricheskiy-fon');
    const before=await pane.evaluate(el=>{
      el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:360}));
      el.scrollTop=360;
      return el.scrollTop;
    });
    assert.ok(before>100);
    await page.evaluate(()=>scrollBy({top:60,behavior:'instant'}));
    await page.waitForTimeout(720);
    assert.equal(await pane.evaluate(el=>el.scrollTop),before,'manual browsing lost inside the same chapter');
    await page.evaluate(()=>document.getElementById('serdce-istochnik-samoobmana').scrollIntoView({behavior:'instant'}));
    await page.waitForFunction(()=>{
      const a=document.querySelector('#gbs2Toc .gbs2-active');
      const r=a?.getBoundingClientRect(),box=a?.closest('.gbs2-tocscroll').getBoundingClientRect();
      return a?.hash==='#serdce-istochnik-samoobmana'&&r.top>=box.top-1&&r.bottom<=box.bottom+1;
    });
  }else{
    if(!await page.locator('#npUFollowToggle').isVisible())await page.locator('#npUEdgeToggle:visible').click();
    await page.waitForSelector('#npUFollowToggle:visible');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const links=page.locator('#npUChapterList .np-u-major-link');
    const target=await links.last().getAttribute('data-np-u-goto');
    const sample=await page.evaluateHandle(()=>{
      const seen=new Set();
      const observer=new MutationObserver(()=>{
        const left=document.querySelector('#npUChapterList .is-current .np-u-major-link')?.dataset.npUGoto;
        const right=document.querySelector('.np-u-reading-context')?.dataset.npUGoto;
        seen.add(left+'|'+right);
      });
      observer.observe(document.querySelector('#npUChapterList'),{subtree:true,attributes:true,attributeFilter:['aria-current']});
      return {observer,seen};
    });
    await links.last().click();
    await page.waitForFunction(id=>document.querySelector('#npUHistoryDrawer button')?.dataset.npUGoto===id,target);
    const visited=await sample.evaluate(({observer,seen})=>{observer.disconnect();return [...seen]});
    await sample.dispose();
    assert.deepEqual(visited,[target+'|'+target]);
    assert.equal(new URL(page.url()).hash,'#'+target);
    await page.locator('#npUFollowToggle').click();
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>document.querySelector('#npUChapterList .is-current .np-u-major-link')?.hash==='#sec-definitions');
    assert.equal(await page.locator('.np-u-reading-context').first().getAttribute('data-np-u-goto'),target);
    await page.locator('#npUFollowToggle').click();
    assert.equal(await page.locator('.np-u-reading-context').first().getAttribute('data-np-u-goto'),'sec-definitions');
  }
  console.log('NAVIGATION PASS',engine.name(),slug);
}

async function sharedFrame(page, engine, route) {
  const snapshot = await page.evaluate(() => {
    const rail = document.querySelector('[data-reader-integrated-rail="article"],[data-reader-integrated-rail="series"]');
    const nodes = [...rail.querySelectorAll('[data-reader-rail-bar] > :is(button,a)')].filter(el => el.offsetWidth);
    const count = selector => rail.querySelectorAll(selector).length;
    const signatures = nodes.map(el => [...el.querySelectorAll('svg :is(path,circle,line,rect,polyline)')].map(shape =>
      ['d','x','y','x1','y1','x2','y2','cx','cy','r','points'].map(key => shape.getAttribute(key)).join(':')).join('|'));
    return {
      signatures,
      controls: nodes.map(el => [el.getAttribute('aria-label'), el.offsetWidth, el.offsetHeight]),
      counts: ['[data-reader-rail-settings]', '#hMobileMenuBtn', '[data-action="print"]', '[data-action="share"]'].map(count),
      ready: rail.dataset.readerRailFoldReady,
      paper: rail.dataset.readerIntegratedRail === 'article' &&
        getComputedStyle(rail).backgroundColor !== getComputedStyle(document.body).backgroundColor,
      duplicate: !!document.querySelector('.np-u-legacy-utility-actions,.np-u-type-open,.np-u-type-compact,.np-u-left-foot,.np-u-left-head') ||
        (rail.dataset.readerIntegratedRail === 'series' && !!document.querySelector('#npUChapterList')),
    };
  });
  assert.equal(snapshot.controls.length, 7, route);
  assert.deepEqual(snapshot.counts, [1,1,1,1], route);
  assert.ok(snapshot.controls.every(([label,w,h]) => label && w >= 44 && h >= 44), JSON.stringify(snapshot.controls));
  assert.ok(snapshot.signatures.every(Boolean), route);
  if (!sharedControlShapes.has(engine)) sharedControlShapes.set(engine, snapshot.signatures);
  assert.deepEqual(snapshot.signatures, sharedControlShapes.get(engine), 'Shared SVG control paths on ' + route);
  assert.equal(snapshot.ready,'1',route);
  assert.equal(snapshot.duplicate,false,route);
  assert.equal(snapshot.paper,false,route+' article paper');
  const rail=page.locator('[data-reader-integrated-rail]:visible');
  const toggle=rail.locator('[data-reader-rail-toggle]');
  for(const expanded of ['false','true']){
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),expanded,route);
    if(expanded==='false')await checkShortcuts(page,rail,route);
    assert.equal(await rail.locator('#npUNativeResearchActions:empty:visible').count(),0,route+' empty toolbar');
  }
  const settings=rail.locator('[data-reader-rail-settings]');
  await settings.click();
  await page.waitForSelector('#npUFontPanel:visible',{timeout:3000});
  await page.keyboard.press('Escape');
  await page.waitForSelector('#npUFontPanel',{state:'hidden',timeout:3000});
  assert.ok(await settings.evaluate(el=>document.activeElement===el),route+' restore focus');
  const play=page.locator('.gb-ember:visible');
  await play.hover();
  const menu=page.locator('.gb-ember-expand.is-open:visible');
  await menu.waitFor({timeout:3000});
  const badge=page.locator('.gbs-rail-spdbadge:visible,.gb-ember-speed-echo:visible');
  const ink=await badge.evaluate(el=>getComputedStyle(el).backgroundColor);
  const active=await menu.locator('[data-speed][aria-checked=true]').evaluate(el=>getComputedStyle(el).backgroundColor);
  const ring=await play.locator('.gb-ember__ring-track').evaluate(el=>getComputedStyle(el).strokeWidth);
  const glyph=await play.locator('.gb-ember__glyph path').first().evaluate(el=>getComputedStyle(el).fill);
  assert.equal(ink,active,route+' badge and speed');
  assert.equal(ink,glyph,route+' badge and play');
  assert.equal(ring,'1.2px',route+' ring');
  if(route===goldArticle)assert.equal(ink,'rgb(116, 81, 22)',route);
  if(route.includes('dzhon-gill-'))assert.equal(ink,'rgb(119, 83, 47)',route);
  if(route.includes('hermenevticheskaya-'))assert.equal(ink,'rgb(37, 86, 119)',route);
  await page.mouse.move(8,10);
  await menu.waitFor({state:'hidden',timeout:3000});
  console.log('FRAME PASS', engine.name(),route,ink);
}

async function checkShortcuts(page,rail,route){
  const prior=page.viewportSize();
  await page.setViewportSize({width:prior.width,height:300});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  const info=await rail.evaluate(r=>{
    const series=r.dataset.readerIntegratedRail==='series';
    const panel=r.querySelector(series?'.np-u-native-roman-compact':'.np-u-rail-spine');
    const items=[...panel.querySelectorAll('.np-u-roman-shortcut,.np-u-spine-item')];
    const source=[...r.querySelectorAll(series?'#gbsRailMid [data-reader-mark]':'#npUChapterList .np-u-major-link')];
    const active=items.filter(a=>a.hasAttribute('aria-current'));
    const rect=panel.getBoundingClientRect();
    const top=r.querySelector('[data-reader-rail-bar=navigation]').getBoundingClientRect().bottom;
    const bottom=r.querySelector('[data-reader-rail-bar=actions]').getBoundingClientRect().top;
    const visible=active[0]?.getBoundingClientRect();
    return {
      total:items.length,expected:source.length,active:active.length,
      order:source.every((el,i)=>series?(el.matches('.gbs2-current')?
        items[i]===active[0]:items[i]?.href===el.href):items[i]?.dataset.npUGoto===el.dataset.npUGoto),
      top,bottom,start:rect.top,end:rect.bottom,
      visible:!!visible&&visible.top>=rect.top-1&&visible.bottom<=rect.bottom+1
    };
  });
  const label=route+' '+JSON.stringify(info);
  assert.ok(info.total>0&&info.total===info.expected&&info.active===1&&info.order,label);
  assert.ok(info.start>=info.top-1&&info.end<=info.bottom+1&&info.visible,label);
  await page.setViewportSize(prior);
  console.log('COMPACT PASS',route,info.total);
}
