// Synthetic contract fixtures only; no real rights grants or publication.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareReaderPdfBundle } from './lib/reader-pdf-bundle.mjs';
import { makePdf } from './lib/reader-pdf-test-fixture.mjs';
const hash = b => createHash('sha256').update(b).digest('hex');
const root = mkdtempSync(join(tmpdir(), 'gb-pdf-bundle-test-'));
const route = '/articles/synthetic/';
const revision = 'a'.repeat(40);
const textHash = hash('syntheticreviewedtext');
const html = '<article>synthetic</article>';
const pdf = makePdf('synthetic reviewed text');
const sourceDist = join(root, 'dist');
const stage = join(root, 'stage');
mkdirSync(join(sourceDist, route), { recursive: true });
mkdirSync(stage);
writeFileSync(join(sourceDist, route, 'index.html'), html);
for (const w of [390,1440]) writeFileSync(join(stage, w+'.pdf'), pdf);
const receipt = { scope:'private-qa-only', revision, route, rendererProfile:'reader-native-a4-v1', sourceHash:hash(html), results:[390,1440].map(width=>({width,pages:1,bytes:pdf.length,sha256:hash(pdf),textHash})) };
const writeReceipt = r => writeFileSync(join(stage,'receipt.json'),JSON.stringify(r));
writeReceipt(receipt);
const args = { stages:[stage], revision, sourceDist, registry:{errors:[],entries:[{route,routeRole:'reading',owner:'astro',status:'production-dist'}]}, approvals:[{route,scope:'standalone-pdf-distribution',status:'approved',evidence:'synthetic fixture only'}], reviews:[{route,textHash,evidence:'synthetic fixture only'}] };
let passed=0;
function positive(overrides, count, expectedPdf = pdf) { const out=prepareReaderPdfBundle({...args,...overrides}); try { assert.equal(out.result.artifacts,count); if(count) assert.deepEqual(readFileSync(join(out.dir,out.manifest.entries[0].url)),expectedPdf); passed++; } finally {rmSync(out.dir,{recursive:true,force:true});} }
function negative(overrides, mutate, pattern) {writeReceipt(receipt); if(mutate) writeReceipt(mutate(structuredClone(receipt))); assert.throws(()=>{const out=prepareReaderPdfBundle({...args,...overrides});rmSync(out.dir,{recursive:true,force:true});},pattern); passed++;}
try {
 positive({},1); positive({stages:[],approvals:[],reviews:[]},0);
 negative({approvals:[]},null,/no explicit PDF approval/);
 negative({reviews:[]},null,/independent text review/);
 negative({revision:'b'.repeat(40)},null,/stale staged revision/);
 negative({},r=>({...r,sourceHash:'f'.repeat(64)}),/stale staged HTML/);
 negative({},r=>({...r,results:r.results.slice(0,1)}),/viewport pair/);
 negative({},r=>{r.results[1].pages=2;return r;},/page parity/);
 negative({},r=>{r.results[0].textHash='f'.repeat(64);return r;},/reviewed text hash/);
 negative({},r=>{r.results[1].sha256='f'.repeat(64);return r;},/staged digest/);
 negative({},r=>{r.results[1].bytes++;return r;},/staged byte/);
 negative({registry:{errors:[],entries:[]}},null,/not a public reading route/);
 negative({stages:[stage,stage]},null,/EEXIST|duplicate/);
 // A replacement may carry a truthful byte digest and size but a stale reviewed-text claim.
 const changed = makePdf('different text not reviewed');
 const replacementReceipt = structuredClone(receipt);
 replacementReceipt.results[1].bytes=changed.length;
 replacementReceipt.results[1].sha256=hash(changed);
 writeFileSync(join(stage,'1440.pdf'),changed);
 try { negative({},()=>replacementReceipt,/actual PDF text differs from independent review/); }
 finally { writeFileSync(join(stage,'1440.pdf'),pdf); writeReceipt(receipt); }
 // A text-identical PDF can still acquire an additional physical sheet.
 for (const stream of ['', '0 0 0 rg 50 50 100 100 re f\n']) {
   const expanded = makePdf('synthetic reviewed text', stream);
   const altered = structuredClone(receipt);
   altered.results[1].bytes=expanded.length;
   altered.results[1].sha256=hash(expanded);
   writeFileSync(join(stage,'1440.pdf'),expanded);
   try { negative({},()=>altered,/actual PDF physical page count differs from receipt/); }
   finally { writeFileSync(join(stage,'1440.pdf'),pdf); writeReceipt(receipt); }
 }
 // An image-only second sheet is not itself a count mismatch when both receipts are truthful.
 const expanded = makePdf('synthetic reviewed text', '0 0 0 rg 50 50 100 100 re f\n');
 const twoSheets = structuredClone(receipt);
 for (const r of twoSheets.results) {
   r.pages=2;r.bytes=expanded.length;r.sha256=hash(expanded);
   writeFileSync(join(stage,r.width+'.pdf'),expanded);
 }
 writeReceipt(twoSheets);
 try { positive({},1,expanded); }
 finally { for (const w of [390,1440]) writeFileSync(join(stage,w+'.pdf'),pdf); writeReceipt(receipt); }
 negative({},r=>{r.results.forEach(x=>x.pages=2);return r;},/actual PDF physical page count differs from receipt/);
 console.log('PDF bundle contract: '+passed+'/18 PASS (valid synthetic PDFs)');

} finally {rmSync(root,{recursive:true,force:true});}
