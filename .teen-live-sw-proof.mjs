import { chromium } from "playwright";

async function digest(page, url) {
  return page.evaluate(async (target) => {
    const response = await fetch(target, { cache: "no-store" });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return {
      status: response.status,
      length: bytes.length,
      sha256: [...hash].map((b) => b.toString(16).padStart(2, "0")).join(""),
      type: response.headers.get("content-type") || "",
    };
  }, url);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ serviceWorkers: "allow" });
const page = await context.newPage();
const url = "https://gospod-bog.ru/images/teen-series/series-cover.webp";

try {
  await page.goto("https://gospod-bog.ru/podrostok-za-kadrom/", { waitUntil: "networkidle", timeout: 60000 });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timer=setTimeout(()=>reject(new Error("controllerchange timeout")),15000);
        navigator.serviceWorker.addEventListener("controllerchange",()=>{clearTimeout(timer);resolve();},{once:true});
      });
    }
  }).catch(async () => {
    await page.reload({ waitUntil: "networkidle", timeout: 60000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
  });

  const before = await digest(page, url);
  const cacheName = await page.evaluate(async () => {
    const names = await caches.keys();
    return names.find((name) => name.endsWith("-images")) || "";
  });
  if (!cacheName) throw new Error("image cache not found");

  const staleBody = "STALE_TEEN_IMAGE_SENTINEL";
  await page.evaluate(async ({ cacheName, url, staleBody }) => {
    const cache = await caches.open(cacheName);
    await cache.put(url, new Response(staleBody, {
      status: 200,
      headers: { "content-type": "image/webp", "cache-control": "max-age=31536000" },
    }));
  }, { cacheName, url, staleBody });

  const stale = await page.evaluate(async ({ cacheName, url }) => {
    const r = await (await caches.open(cacheName)).match(url);
    return r ? { text: await r.clone().text(), length: Number(r.headers.get("content-length")) || null } : null;
  }, { cacheName, url });

  const refreshed = await digest(page, url);
  const cacheAfter = await page.evaluate(async ({ cacheName, url }) => {
    const r = await (await caches.open(cacheName)).match(url);
    if (!r) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return { length: bytes.length, sha256: [...hash].map((b) => b.toString(16).padStart(2,"0")).join("") };
  }, { cacheName, url });

  await context.setOffline(true);
  const offline = await digest(page, url);
  await context.setOffline(false);

  const ok =
    before.status === 200 &&
    stale?.text === staleBody &&
    refreshed.status === 200 &&
    refreshed.sha256 === before.sha256 &&
    refreshed.length === before.length &&
    cacheAfter?.sha256 === before.sha256 &&
    cacheAfter?.length === before.length &&
    offline.sha256 === before.sha256 &&
    offline.length === before.length;

  console.log(JSON.stringify({
    controller: await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL || ""),
    cacheName,
    before,
    stale,
    refreshed,
    cacheAfter,
    offline,
    ok,
  }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await context.setOffline(false).catch(()=>{});
  await browser.close();
}