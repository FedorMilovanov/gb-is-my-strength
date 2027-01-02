// The first heading is offset by its parent. Progress must still start at zero.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require('node:path').resolve(__dirname, '../js/floating-cluster-controller.js'), 'utf8');
const read = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const geometry = read('function computeRailFill() {','function railKick(');
const select = read("var readingLine = document.body.classList.contains('np-u-native-series-rail')", 'represented.forEach(');
const evaluate = Function('window','document','getComputedStyle','qs','qsa','phase','reader','represented','railDistances',`
 ${geometry}
 var scrollY = reader.scrollY;
 ${select}
 represented.forEach((row,i)=>row.a.active=i===activeIdx);
 computeRailFill();
 return activeIdx;
`);
const fill={style:{}},track={style:{setProperty:(k,v)=>track[k]=v}};
const toc={getBoundingClientRect:()=>({top:50})};
const qs=(key,root)=>({'.gbs2-toc':toc,'.gbs2-track':track,i:fill,'.gbs2-dot':root?.dot})[key];
const run=(scrollY,phase='active-section',hidden=false)=>{
 const window={scrollY},reader={scrollY,readingLine:300};
 const create=(top,i)=>{const a={
   dot:{getBoundingClientRect:()=>({top:62+i*40,height:8})},
   closest:()=>hidden&&i===1,
   getAttribute:()=> '#h'+i
 };a.classList={contains:()=>a.active};
 return {a,target:{offsetTop:top-700,getBoundingClientRect:()=>({top:top-scrollY})}}};
 const represented=[1000,2000,3000].map(create);
 const document={body:{classList:{contains:()=>true}},getElementById:id=>represented[Number(id.slice(1))].target};
 const index=evaluate(window,document,()=>({scrollPaddingTop:'20px',scrollMarginTop:'80px'}),qs,()=>represented.map(row=>row.a),phase,reader,represented,new Map());
 assert.equal(track['--gbs2-track-top'],'16px');
 assert.equal(track['--gbs2-track-height'],'80px');
 return [index,Math.round(parseFloat(fill.style.height)*100)/100];
};
assert.deepEqual(run(0,'before-content'),[0,0]);
assert.deepEqual(run(698),[0,0]);
assert.deepEqual(run(1198),[0,20]);
assert.deepEqual(run(1697),[0,39.96]);
assert.deepEqual(run(1698),[1,40]);
assert.deepEqual(run(2198),[1,60]);
assert.deepEqual(run(1198,'active-section',true),[0,20]);
assert.deepEqual(run(2698),[2,80]);
assert.deepEqual(run(3000,'after-content'),[2,80]);
console.log('TOC geometry: 9 checks passed.');
