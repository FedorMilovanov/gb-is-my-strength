// Sensitivity of marker↔marker findings to the audit's MARKER_R constant.
import { auditGeometry } from '/home/user/gb-is-my-strength/scripts/atlas-label-audit.js';
import fs from 'node:fs';
const R='/home/user/gb-is-my-strength/';
const slugs=fs.readdirSync(R+'karty').filter(d=>!d.startsWith('_')&&fs.existsSync(R+'karty/'+d+'/route.json')).sort();
console.log('engine draws place dots with r in {6, 7, 4.5, 2.5} (map-engine.js setAttribute r)');
console.log('audit flags pairs closer than 2*MARKER_R = 16 units\n');
console.log('slug            pairs<16  pairs<13  pairs<12  (audit flags <16)');
let t16=0,t13=0,t12=0;
for(const s of slugs){
  const r=JSON.parse(fs.readFileSync(R+'karty/'+s+'/route.json','utf8'));
  const rep=auditGeometry(r,s);
  const p16=rep.markerPairs.length;
  const p13=rep.markerPairs.filter(x=>x.distance<13).length;
  const p12=rep.markerPairs.filter(x=>x.distance<12).length;
  t16+=p16;t13+=p13;t12+=p12;
  console.log(`${s.padEnd(15)} ${String(p16).padStart(8)} ${String(p13).padStart(9)} ${String(p12).padStart(9)}`);
}
console.log(''.padEnd(15,'-'));
console.log(`TOTAL           ${String(t16).padStart(8)} ${String(t13).padStart(9)} ${String(t12).padStart(9)}`);
console.log('\n=> pairs between 12 and 16 units are flagged by the audit but two r=6 dots');
console.log('   (touching at 12) do NOT actually overlap. The audit is conservative:');
console.log('   it is a false-red source, not a false-green one.');
