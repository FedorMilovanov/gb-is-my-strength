'use strict';
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync } = require('node:fs');
const { createServer } = require('node:http');
const { chromium } = require('C:/Users/Fedor/Projects/gb-is-my-strength/node_modules/playwright');
const root = 'H:/MAX-Reader-W57-20261121';
const source = readFileSync(root + '/js/highlights.js','utf8');
const mark = { id:'alpha',kind:'marker',color:'amber',text:'Бог благ',url:'/articles/a/',before:'Начало',after:'конец.' };
const mark2 = { ...mark,id:'beta',before:'Далее',after:'снова.' };
const cases = [
  {name:'two_distinct_contexts',route:'/articles/a/',marks:[mark,mark2],expected:2},
  {name:'wrong_article',route:'/articles/b/',marks:[mark],expected:0},
  {name:'ambiguous_no_context',route:'/articles/a/',marks:[{...mark,before:'',after:''}],expected:0},
  {name:'edited_source',route:'/articles/a/',marks:[mark],expected:0,edited:true},
  {name:'w57_owned_anchor',route:'/articles/a/',marks:[{...mark,annotation:{version:1,kind:'marker',color:'amber',anchor:{blockIndex:0,start:7,end:15,exact:'Бог благ'}}}],expected:0},
];
const server=createServer((_req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  res.end('<!doctype html><html lang="ru"><head><title>Тест</title><style>::highlight(gb-hl-amber){background:#ffd166}</style></head><body><main><article class="article-body"><p id="p1">Начало Бог благ конец.</p><p id="p2">Далее Бог благ снова.</p></article></main></body></html>');
});
(async()=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try {
    mkdirSync(root+'/max-qa-output',{recursive:true});
    for(const c of cases){
      const page=await browser.newPage({viewport:{width:390,height:844}});
      const exceptions=[];
      page.on('pageerror',e=>exceptions.push(e.message));
      await page.goto(base+c.route,{waitUntil:'domcontentloaded'});
      await page.evaluate(m=>localStorage.setItem('gb-highlights-v1',JSON.stringify(m)),c.marks);
      if(c.edited) await page.locator('#p1').evaluate(el=>{el.textContent='Изменено Бог благ конец.'});
      await page.addScriptTag({content:source});
      const evidence=await page.evaluate(()=>{
        const result=window.GBHighlights.paintMarks();
        const highlight=CSS.highlights.get('gb-hl-amber');
        return {supported:result.supported,painted:result.painted,fragments:highlight?[...highlight].map(r=>r.toString()):[]};
      });
      assert.equal(evidence.supported,true,c.name+': Custom Highlight API');
      assert.equal(evidence.painted,c.expected,c.name+': paint count '+JSON.stringify(evidence));
      assert.ok(evidence.fragments.every(x=>x==='Бог благ'),c.name+': only selected phrase is painted');
      assert.deepEqual(exceptions,[],c.name+': page errors');
      if(['two_distinct_contexts','wrong_article'].includes(c.name)) {
        await page.screenshot({path:root+'/max-qa-output/'+c.name+'.png'});
      }
      console.log('PASS '+c.name+' '+JSON.stringify(evidence));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e.stack||e);server.close();process.exitCode=1;});
