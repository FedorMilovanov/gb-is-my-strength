#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium, webkit } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const browserType = process.env.GLOSSARY_BROWSER === "webkit" ? webkit : chromium;
const browserName = process.env.GLOSSARY_BROWSER === "webkit" ? "WebKit" : "Chromium";

function fixtureHtml() {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Glossary recovery witness</title>
    <style>body{min-height:240vh;margin:0;padding-top:120px}article{min-height:180vh;padding:24px}p{margin:0 0 40px}</style>
    </head><body><article data-pagefind-body>
      <p id="first" class="reveal" tabindex="0">После сетевого сбоя диссентер должен получить подсказку.</p>
      <p id="second" class="reveal">Следующая статья сохраняет обычный контекст.</p>
    </article><script>
      window.__tooltipInitCalls=0;
      window.SiteUtils={initGlossaryTooltips(root){window.__tooltipInitCalls++;root.querySelectorAll('.gterm').forEach(term=>term.dataset.tooltipReady='1')}};
    </script><script src="/js/glossary.js"></script></body></html>`;
}

function idempotenceHtml() {
  const filler = (n, length = 5) => `<p class="reveal">${Array.from({length},(_,i)=>`слово${n}_${i}`).join(" ")}</p>`;
  let prose = `<p class="reveal" id="cadence-0">Диссентер 1 проверяет повторную гидратацию.</p>`;
  prose += Array.from({length:20},(_,i)=>filler(`short_${i}`)).join("");
  prose += `<p class="reveal" id="cadence-1">Диссентер 2 близко по словам, но достаточно далеко по блокам.</p>`;
  prose += filler("word-gap",1300);
  prose += `<p class="reveal" id="cadence-2">Диссентер 3 проходит оба порога.</p>`;
  prose += `<p class="reveal">${Array.from({length:1300},(_,i)=>`большое${i}`).join(" ")} Диссентер 4 близко по блокам.</p>`;
  prose += Array.from({length:20},(_,i)=>filler(`block_${i}`)).join("");
  prose += `<p class="reveal" id="cadence-4">Диссентер 5 проходит оба порога и исчерпывает лимит.</p>`;
  prose += Array.from({length:20},(_,i)=>filler(`limit_${i}`)).join("");
  prose += filler("limit-word-gap",1300);
  prose += `<p class="reveal" id="cadence-5">Диссентер 6 должен быть остановлен maxPerArticle.</p>`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Glossary cadence idempotence</title></head>
    <body><article data-pagefind-body>${prose}</article><script>
    window.__tooltipInitCalls=0;window.SiteUtils={initGlossaryTooltips(root){window.__tooltipInitCalls++;root.querySelectorAll('.gterm').forEach(term=>term.dataset.tooltipReady='1')}};
    </script><script src="/js/glossary.js"></script></body></html>`;
}

function contentType(file) {
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".json")) return "application/json; charset=utf-8";
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  return "application/octet-stream";
}

async function startServer() {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/fixture/" || url.pathname === "/reopened/") {
      response.writeHead(200, {"content-type":"text/html; charset=utf-8","cache-control":"no-store"});
      response.end(fixtureHtml());
      return;
    }
    if (url.pathname === "/idempotence/") {
      response.writeHead(200, {"content-type":"text/html; charset=utf-8","cache-control":"no-store"});
      response.end(idempotenceHtml());
      return;
    }
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const file = path.resolve(ROOT, relative);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404); response.end("Not found"); return;
    }
    response.writeHead(200, {"content-type":contentType(file),"cache-control":"no-store"});
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {server,origin:`http://127.0.0.1:${server.address().port}`};
}

function makeGate() {
  let release;
  const promise = new Promise((resolve) => { release = resolve; });
  return {promise,release};
}

function routeQueue(page, responses, policyResponse) {
  let dictionaryRequests = 0;
  const gates = new Map();
  const waiters = new Map();
  const notify = (n) => {
    const wait = waiters.get(n);
    if (wait) { waiters.delete(n); wait(); }
  };
  page.route("**/data/glossary.json", async (route) => {
    const n = ++dictionaryRequests;
    notify(n);
    const response = responses[n - 1] || {type:"ok"};
    if (response.gate) {
      gates.set(n, response.gate);
      await response.gate.promise;
    }
    if (response.type === "abort") return route.abort("failed").catch(() => {});
    if (response.type === "http") return route.fulfill({status:503,contentType:"application/json",body:"temporary"});
    if (response.type === "json") return route.fulfill({status:200,contentType:"application/json",body:response.body});
    return route.continue();
  });
  if (policyResponse) {
    page.route("**/data/glossary-policy.json", async (route) => {
      if (policyResponse === "abort") return route.abort("failed").catch(() => {});
      if (policyResponse === "http") return route.fulfill({status:503,contentType:"application/json",body:"temporary"});
      return route.continue();
    });
  }
  return {
    get count() { return dictionaryRequests; },
    release(n) { gates.get(n)?.release(); },
    async waitFor(n, timeout = 8000) {
      if (dictionaryRequests >= n) return;
      await new Promise((resolve,reject) => {
        const timer=setTimeout(()=>{waiters.delete(n);reject(new Error(`glossary request ${n} did not start; saw ${dictionaryRequests}`))},timeout);
        waiters.set(n,()=>{clearTimeout(timer);resolve()});
      });
    }
  };
}

async function assertHydrated(page, message) {
  await page.waitForFunction(() => {
    const term=document.querySelector("#first .gterm");
    return term && term.dataset.tooltipReady === "1";
  }, undefined, {timeout:10000});
  assert.equal(await page.locator("#first .gterm").count(),1,`${message}: exactly one prose term`);
}

async function newScenario(browser, origin, name, options = {}) {
  const context = await browser.newContext({
    viewport: options.mobile ? {width:390,height:844} : {width:1280,height:900},
    isMobile: !!options.mobile,
    hasTouch: !!options.mobile
  });
  const page = await context.newPage();
  const errors=[];
  let documentNavigations=0;
  page.on("pageerror",error=>errors.push(error.message));
  page.on("framenavigated",frame=>{if(frame===page.mainFrame())documentNavigations++});
  const queue=routeQueue(page,options.responses||[{type:"abort"},{type:"ok"}],options.policyResponse);
  try {
    await page.goto(`${origin}${options.path||"/fixture/"}`,{waitUntil:options.holdInitial?"domcontentloaded":"networkidle"});
    await queue.waitFor(1);
    if (!options.holdInitial) {
      assert.equal(queue.count,1,`${name}: first load is the only initial dictionary request`);
      if (!options.expectedSuccess) {
        assert.equal(await page.locator("#first .gterm").count(),0,`${name}: failed data must not partially mark article prose`);
        assert.equal(await page.evaluate(()=>Boolean(window.__gbGlossaryRuntime.dict)),false,`${name}: failed dictionary is not cached`);
      }
    }
    return {context,page,queue,errors,navigationCount:()=>documentNavigations};
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function instrumentAutomaticRecovery(page) {
  await page.evaluate(() => {
    const original=window.SiteUtils&&window.SiteUtils.hydrateGlossaryTerms;
    if(typeof original!=="function")throw new Error("glossary hydration API was not installed by the runtime");
    window.__gbManualHydrationCalls=0;
    window.SiteUtils.hydrateGlossaryTerms=function(...args){
      window.__gbManualHydrationCalls++;
      return original.apply(this,args);
    };
  });
}

async function assertAutomaticRecovery(page,navigationCount,name) {
  assert.equal(await page.evaluate(()=>window.__gbManualHydrationCalls),0,
    `${name}: recovery must not be triggered through the public hydration API`);
  assert.equal(navigationCount(),1,
    `${name}: recovery must happen in the original document without a page reload`);
}

async function recoverBy(browser,origin,name,options={}) {
  const {context,page,queue,errors,navigationCount}=await newScenario(browser,origin,name,options);
  try {
    await instrumentAutomaticRecovery(page);
    if (options.trigger === "online") {
      await context.setOffline(true);
      await context.setOffline(false);
    } else if (options.trigger === "touch") {
      const box=await page.locator("#first").boundingBox();
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    } else if (options.trigger === "scroll") {
      await page.keyboard.press("PageDown");
      await page.waitForFunction(()=>window.scrollY>0);
    } else if (options.trigger === "focus") {
      await page.keyboard.press("Tab");
      await page.locator("#first").focus();
    } else {
      await page.locator("#first").hover();
    }
    await queue.waitFor(2);
    await assertHydrated(page,`${name}: user signal must restore the visible tooltip`);
    assert.equal(queue.count,2,`${name}: recovery must issue one shared request`);
    await assertAutomaticRecovery(page,navigationCount,name);
    assert.deepEqual(errors,[],`${name}: browser page errors`);
    console.log(`${browserName} glossary recovery: ${name} passed`);
  } finally { await context.close(); }
}

async function concurrentHydration(browser,origin) {
  const {context,page,queue}=await newScenario(browser,origin,"concurrent API coalescing",{
    responses:[{type:"abort"},{type:"ok",gate:makeGate()}]
  });
  try {
    await page.locator("#first").hover();
    await queue.waitFor(2);
    await page.evaluate(() => {
      const root=document.querySelector("article");
      window.__concurrentHydrations=Promise.all([
        window.SiteUtils.hydrateGlossaryTerms(root),
        window.SiteUtils.hydrateGlossaryTerms(root),
        window.SiteUtils.hydrateGlossaryTerms(root)
      ]);
    });
    assert.equal(queue.count,2,"concurrent API callers must not fan out dictionary requests");
    queue.release(2);
    await assertHydrated(page,"concurrent API coalescing");
    await page.evaluate(()=>window.__concurrentHydrations);
    assert.equal(await page.locator("#first .gterm").count(),1,"concurrent DOM hydration must not duplicate markup");
    console.log(`${browserName} glossary recovery: concurrent API calls share one held retry`);
  } finally { queue.release(2); await context.close(); }
}

async function inFlightRecovery(browser,origin,{online=false,slowSuccess=false}={}) {
  const gate=makeGate();
  const name=online?"network returns during pending failed request":slowSuccess?"slow successful response with user activity":"interaction during pending abort";
  const {context,page,queue,navigationCount}=await newScenario(browser,origin,name,{
    holdInitial:true,
    responses:[{type:slowSuccess?"ok":"abort",gate},{type:"ok"}]
  });
  try {
    await instrumentAutomaticRecovery(page);
    if (online) {
      await context.setOffline(true);
      await context.setOffline(false);
    } else {
      await page.locator("#first").hover();
    }
    await page.waitForTimeout(slowSuccess?700:100);
    assert.equal(queue.count,1,`${name}: do not duplicate an unfinished request`);
    gate.release();
    if (slowSuccess) {
      await assertHydrated(page,name);
      assert.equal(queue.count,1,`${name}: a slow successful request satisfies the queued signal`);
    } else {
      await queue.waitFor(2);
      await assertHydrated(page,name);
      assert.equal(queue.count,2,`${name}: one queued recovery follows the failed in-flight request`);
    }
    await assertAutomaticRecovery(page,navigationCount,name);
    console.log(`${browserName} glossary recovery: ${name} passed`);
  } finally { gate.release(); await context.close(); }
}

async function outageBackoff(browser,origin) {
  const name="persistent 503 during scrolling";
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const queue=routeQueue(page,[{type:"http"},{type:"http"},{type:"ok"}]);
  try {
    // Use the page clock for deadlines and count fetch calls synchronously, before
    // request interception. A frozen clock must not hide another network attempt.
    await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
    await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
    await page.addInitScript(()=>{
      const fetch=window.fetch.bind(window);
      window.__glossaryRequests=[0,0];
      window.fetch=(url,options)=>{
        const i=["/data/glossary.json","/data/glossary-policy.json"].indexOf(url);
        if(i>=0)window.__glossaryRequests[i]++;
        return fetch(url,options);
      };
    });
    const counts=()=>page.evaluate(()=>window.__glossaryRequests);
    const burst=()=>page.evaluate(()=>{
      for(let i=0;i<60;i++)window.dispatchEvent(new Event("scroll"));
      document.querySelector("#first").dispatchEvent(new Event("pointerover",{bubbles:true}));
    });
    const failed=async n=>{
      await queue.waitFor(n);
      const deadline=Date.now()+8000;
      while(await page.evaluate(()=>Boolean(window.__gbGlossaryRuntime.promise))){
        assert.ok(Date.now()<deadline,"failed request did not settle");
        await new Promise(resolve=>setTimeout(resolve,20));
      }
    };
    await page.goto(origin+"/fixture/",{waitUntil:"domcontentloaded"});
    await failed(1);
    await burst();
    await page.clock.runFor(499);
    assert.deepEqual(await counts(),[1,1],"scroll and pointer activity must respect the first cooldown");
    await page.clock.runFor(1);
    await failed(2);
    await burst();
    await page.clock.runFor(999);
    assert.deepEqual(await counts(),[2,2],"next failure must double the cooldown");
    await context.setOffline(true);
    await context.setOffline(false);
    await queue.waitFor(3);
    await page.clock.resume();
    await assertHydrated(page,name);
    await burst();
    assert.deepEqual(await counts(),[3,3],"online recovers once and cancels pending retries");
    console.log(browserName+" glossary recovery: "+name+" passed");
  } finally { await context.close(); }
}

async function repeatedFailure(browser,origin) {
  const {context,page,queue,navigationCount}=await newScenario(browser,origin,"repeated transient failures",{
    responses:[{type:"abort"},{type:"http"},{type:"ok"}]
  });
  try {
    await instrumentAutomaticRecovery(page);
    await page.locator("#first").hover();
    await queue.waitFor(2);
    await page.waitForFunction(()=>!window.__gbGlossaryRuntime.dict && !window.__gbGlossaryRuntime.promise,{timeout:8000});
    assert.equal(await page.locator("#first .gterm").count(),0,"second failure must leave the article unmodified");
    await page.mouse.move(1,1);
    await page.locator("#first").hover();
    await queue.waitFor(3);
    await assertHydrated(page,"repeated transient failures");
    assert.equal(queue.count,3,"success follows two distinct failures without reload or API call");
    await assertAutomaticRecovery(page,navigationCount,"repeated transient failures");
    console.log(`${browserName} glossary recovery: repeated failures with delayed recovery passed`);
  } finally { await context.close(); }
}

async function recoveryWhileSlow(browser,origin) {
  const gate=makeGate();
  const {context,page,queue,navigationCount}=await newScenario(browser,origin,"slow request timeout remains recoverable",{
    holdInitial:true,
    responses:[{type:"abort",gate},{type:"ok"}]
  });
  try {
    await instrumentAutomaticRecovery(page);
    // The runtime aborts stalled fetches at 15 seconds; after that, ordinary
    // user intent must start another request rather than remain trapped.
    await page.waitForTimeout(15500);
    gate.release();
    await page.waitForFunction(()=>!window.__gbGlossaryRuntime.promise,{timeout:5000});
    await page.locator("#first").hover();
    await queue.waitFor(2);
    await assertHydrated(page,"slow request timeout remains recoverable");
    assert.equal(queue.count,2,"timed-out request is replaced by one user-requested retry");
    await assertAutomaticRecovery(page,navigationCount,"slow request timeout remains recoverable");
    console.log(`${browserName} glossary recovery: stalled fetch timeout passed`);
  } finally { gate.release(); await context.close(); }
}

async function lateResponseAfterTimeout(browser,origin) {
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.addInitScript(()=>{
    const nativeFetch=window.fetch.bind(window);
    window.__glossaryFetchCalls=0;
    window.fetch=(input,options)=>{
      const url=new URL(typeof input==="string"?input:input.url,location.href);
      if(url.pathname==="/data/glossary.json"){
        window.__glossaryFetchCalls+=1;
        if(window.__glossaryFetchCalls===1)return new Promise(resolve=>{
          window.__releaseStaleGlossary=()=>resolve(new Response(JSON.stringify({
            "диссентер":{definition:"Устаревший ответ после истечения запроса."}
          }),{status:200,headers:{"content-type":"application/json"}}));
        });
      }
      return nativeFetch(input,options);
    };
  });
  try {
    await page.goto(`${origin}/fixture/`,{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>typeof window.__releaseStaleGlossary==="function");
    await page.waitForTimeout(15500);
    await page.waitForFunction(()=>!window.__gbGlossaryRuntime.promise,{timeout:5000});
    assert.equal(await page.evaluate(()=>Boolean(window.__gbGlossaryRuntime.dict)),false,
      "timed-out request must not commit glossary state when its fetch implementation ignores AbortSignal");
    await page.locator("#first").hover();
    await page.waitForFunction(()=>Boolean(window.__gbGlossaryRuntime.dict),undefined,{timeout:10000});
    await assertHydrated(page,"late timed-out response");
    const liveDefinition=await page.evaluate(()=>window.__gbGlossaryRuntime.dict["диссентер"].definition);
    assert.equal(await page.evaluate(()=>window.__glossaryFetchCalls),2,"fresh user retry must finish independently of the abandoned fetch");
    await page.evaluate(()=>window.__releaseStaleGlossary());
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>window.__gbGlossaryRuntime.dict["диссентер"].definition),liveDefinition,
      "a late response from the expired attempt must never overwrite the recovered dictionary");
    console.log(`${browserName} glossary recovery: late timed-out response is discarded`);
  } finally { await context.close(); }
}

async function policyFallback(browser,origin) {
  const {context,page,queue}=await newScenario(browser,origin,"policy fetch failure fallback",{
    responses:[{type:"ok"}],policyResponse:"abort",expectedSuccess:true
  });
  try {
    await assertHydrated(page,"policy fetch failure fallback");
    assert.equal(queue.count,1,"optional policy failure must not cause dictionary retry");
    assert.equal(await page.evaluate(()=>window.__gbGlossaryRuntime.policy.cadence.maxPerArticle),3,
      "failed policy load uses the safe built-in policy");
    console.log(`${browserName} glossary recovery: policy fetch fallback passed`);
  } finally { await context.close(); }
}

async function reopenedArticle(browser,origin) {
  const {context,page,queue}=await newScenario(browser,origin,"reopening article retries automatically",{
    responses:[{type:"abort"},{type:"ok"}]
  });
  try {
    await page.goto(`${origin}/reopened/`,{waitUntil:"networkidle"});
    await queue.waitFor(2);
    await assertHydrated(page,"reopening article");
    assert.equal(queue.count,2,"opening the article again should hydrate on its own");
    console.log(`${browserName} glossary recovery: reopening article passed`);
  } finally { await context.close(); }
}

async function focusReturn(browser,origin) {
  const {context,page,queue,navigationCount}=await newScenario(browser,origin,"returning from background restores retry",{
    responses:[{type:"abort"},{type:"ok"}]
  });
  try {
    await instrumentAutomaticRecovery(page);
    const other=await context.newPage();
    await other.goto(`${origin}/fixture/`,{waitUntil:"domcontentloaded"});
    await other.bringToFront();
    await page.bringToFront();
    await page.waitForTimeout(150);
    if (queue.count < 2) {
      // Headless contexts do not expose tab visibility transitions; deliver
      // the platform lifecycle event itself (never call the hydration API).
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    }
    await queue.waitFor(2);
    await assertHydrated(page,"returning from background");
    assert.equal(queue.count,2,"foregrounding the article triggers exactly one retry");
    await assertAutomaticRecovery(page,navigationCount,"returning from background");
    console.log(`${browserName} glossary recovery: focus return passed`);
  } finally { await context.close(); }
}

async function idempotence(browser,origin) {
  const context=await browser.newContext();
  const page=await context.newPage();
  let requests=0;
  await page.route("**/data/glossary.json",async route=>{requests++;await route.continue()});
  await page.goto(`${origin}/idempotence/`,{waitUntil:"networkidle"});
  try {
    await page.waitForFunction(()=>document.querySelectorAll("article .gterm[data-glossary-auto='1']").length===3);
    assert.equal(await page.locator("article .gterm[data-glossary-auto='1']").count(),3,
      "initial scan respects maxPerArticle after satisfying word and block gaps");
    const accepted=()=>page.locator("article .gterm[data-glossary-auto='1']").evaluateAll(nodes=>nodes.map(node=>node.closest("[id]")?.id));
    assert.deepEqual(await accepted(),["cadence-0","cadence-2","cadence-4"],
      "minimum word gap, minimum block gap and max-per-article each reject their dedicated adversarial occurrence");
    await page.evaluate(()=>{
      const root=document.querySelector("article");
      return Promise.all(Array.from({length:5},()=>window.SiteUtils.hydrateGlossaryTerms(root)));
    });
    assert.equal(await page.locator("article .gterm[data-glossary-auto='1']").count(),3,
      "repeated and concurrent hydration preserves maxPerArticle, minWordGap, and minBlockGap");
    assert.deepEqual(await accepted(),["cadence-0","cadence-2","cadence-4"],
      "repeated scans retain the same cadence-eligible terms");
    assert.equal(requests,1,"successful hydration is cached across repeated calls");
    console.log(`${browserName} glossary idempotence: cadence and max-per-article preserved`);
  } finally { await context.close(); }
}

(async () => {
  const {server,origin}=await startServer();
  const browser=await browserType.launch({headless:true});
  try {
    await recoverBy(browser,origin,"abort -> pointer interaction");
    await recoverBy(browser,origin,"HTTP 503 -> online event",{responses:[{type:"http"},{type:"ok"}],trigger:"online"});
    await recoverBy(browser,origin,"empty object -> touch tap",{responses:[{type:"json",body:"{}"},{type:"ok"}],trigger:"touch",mobile:true});
    await recoverBy(browser,origin,"array payload -> scroll",{responses:[{type:"json",body:"[]"},{type:"ok"}],trigger:"scroll",mobile:true});
    await recoverBy(browser,origin,"malformed JSON -> focus",{responses:[{type:"json",body:"{"},{type:"ok"}],trigger:"focus"});
    await recoverBy(browser,origin,"malformed term definition",{responses:[{type:"json",body:JSON.stringify({"диссентер":{"definition":42}})},{type:"ok"}]});
    await recoverBy(browser,origin,"malformed aliases structure",{responses:[{type:"json",body:JSON.stringify({"диссентер":{"definition":"bad","aliases":"not-an-array"}})},{type:"ok"}]});
    await recoverBy(browser,origin,"malformed nested aliases and detail",{responses:[{type:"json",body:JSON.stringify({"диссентер":{"definition":{"definition":"bad","aliases":[42]},"detail":{}}})},{type:"ok"}]});
    await inFlightRecovery(browser,origin);
    await inFlightRecovery(browser,origin,{online:true});
    await inFlightRecovery(browser,origin,{slowSuccess:true});
    await repeatedFailure(browser,origin);
    await outageBackoff(browser,origin);
    await recoveryWhileSlow(browser,origin);
    await lateResponseAfterTimeout(browser,origin);
    await policyFallback(browser,origin);
    await reopenedArticle(browser,origin);
    await focusReturn(browser,origin);
    await concurrentHydration(browser,origin);
    await idempotence(browser,origin);
    console.log(`${browserName} glossary recovery contract passed: user-only retry, mobile signals, timeout, malformed data, policy fallback, concurrency, and cadence.`);
  } finally {
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{
  const detail=String(error.stack||error.message||error);
  console.error(detail);
  if(process.env.GITHUB_ACTIONS){
    const annotation=detail.slice(0,3000).replace(/%/g,"%25").replace(/\r/g,"%0D").replace(/\n/g,"%0A");
    console.error(`::error title=${browserName} glossary recovery witness::${annotation}`);
  }
  process.exit(1);
});
