// Fail-closed containment prototype for the main sheet-input boundary.
// This does not implement #2448's authoritative corridor projection.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {buildSheetHtml}=require('../scripts/lib/sheet-engine');
const fixed=process.argv.includes('--fixed');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const authority=read('karty/ishod/pihahiroth-authority.json');
const base=fs.readFileSync('karty/_engine/base-geo.svg','utf8');
const render=(slug,route,auth)=>{
  if (fixed && auth && auth.exactCoordinateStatus==='UNRESOLVED' && auth.renderSinglePoint===false) {
    throw new Error('Unresolved authority requires effective corridor projection; raw sheet blocked');
  }
  return buildSheetHtml(route,{family:'levant',baseSvg:base,slug,sheetNo:route.meta.sheet_no,spine:[]});
};
const ishod=read('karty/ishod/route.json');
if(!fixed){
 const html=render('ishod',ishod,authority);
 assert(!/data-pid="pihahiroth"><circle\s+cx="360"\s+cy="970"/.test(html),'unresolved Pihahiroth must not be rendered as a point');
}else{
 assert.throws(()=>render('ishod',ishod,authority),/raw sheet blocked/);
 const other=render('shoftim',read('karty/shoftim/route.json'),null);
 assert(other.includes('sheet-svg'),'unrelated sheet remains renderable');
 console.log('PASS: unsafe raw Ishod blocked; ordinary sheet remains renderable');
}
