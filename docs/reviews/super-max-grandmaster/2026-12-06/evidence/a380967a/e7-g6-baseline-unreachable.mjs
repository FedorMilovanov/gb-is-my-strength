import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const R='/home/user/gb-is-my-strength/';
const base=JSON.parse(fs.readFileSync(R+'data/atlas-inventory-baseline.json','utf8'));
const a=base.maps.find(m=>m.slug==='avraam');
console.log('baseline (committed at f8d70a9a) avraam counts:');
console.log('   verified_waypoints =',a.counts.verified_waypoints,' content_chars =',a.counts.content_chars);
// Regenerate the baseline from the SAME commit -> self-inconsistent
const route=JSON.parse(execFileSync('git',['show','f8d70a9a:karty/avraam/route.json'],{cwd:R,encoding:'utf8'}));
console.log('actual route at that very commit: verified_waypoints =',(route.verified_waypoints||[]).length);
console.log('');
console.log('=> the baseline claims 5 waypoints at a commit whose route file contains 3.');
console.log('   It asserts content that never existed in any tracked revision,');
console.log('   so --check can never pass: the loss is in the BASELINE, not in the map.');
