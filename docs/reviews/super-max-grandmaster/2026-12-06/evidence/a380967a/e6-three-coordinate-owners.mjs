import fs from 'node:fs';
const R='/home/user/gb-is-my-strength/';
const byLocal={};
for(const f of fs.readdirSync(R+'data/atlas/places')){ if(!f.endsWith('.json')||f.startsWith('_'))continue;
  const p=JSON.parse(fs.readFileSync(R+'data/atlas/places/'+f,'utf8'));
  for(const m of p.maps||[]) byLocal[m.slug+':'+m.localId]=p; }
const cen=d=>{const pts=[...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
 let A=0,cx=0,cy=0;for(let i=0;i<pts.length;i++){const[x0,y0]=pts[i],[x1,y1]=pts[(i+1)%pts.length];
 const a=x0*y1-x1*y0;A+=a;cx+=(x0+x1)*a;cy+=(y0+y1)*a;}A*=0.5;
 return{A:Math.abs(A),cx:cx/(6*A),cy:cy/(6*A)};};
const spaces=JSON.parse(fs.readFileSync(R+'data/atlas/coordinate-spaces.json','utf8')).spaces;
const famOf={}; for(const [k,v] of Object.entries(spaces)) for(const m of v.maps||[]) famOf[m]=k;
const rows=[];
for(const slug of fs.readdirSync(R+'karty')){ if(slug.startsWith('_'))continue;
  const f=R+'karty/'+slug+'/route.json'; if(!fs.existsSync(f))continue;
  const r=JSON.parse(fs.readFileSync(f,'utf8'));
  const regions=Object.fromEntries((r.regions||[]).map(x=>[x.id,x]));
  for(const p of r.places||[]){ if(typeof p.x!=='number')continue;
    const c=byLocal[slug+':'+p.id]; if(!c)continue;
    const fam=famOf[slug]; const pl=c.placements?.[fam]; if(!pl)continue;
    const reg=regions[p.id];
    const dr=Math.hypot(pl.x-p.x,pl.y-p.y);
    if(dr===0) continue;
    const row={slug,id:p.id,canon:c.id,asRegion:!!p.asRegion,route:[p.x,p.y],placement:[pl.x,pl.y],d:+dr.toFixed(1)};
    if(reg){ const g=cen(reg.d); row.polyCentroid=[Math.round(g.cx),Math.round(g.cy)]; row.labelPos=reg.labelPos;
      row.dPlacementCentroid=+Math.hypot(pl.x-g.cx,pl.y-g.cy).toFixed(1);
      row.dRouteCentroid=+Math.hypot(p.x-g.cx,p.y-g.cy).toFixed(1); }
    rows.push(row);
  }}
console.table(rows.map(r=>({map:r.slug,id:r.id,asRegion:r.asRegion,route:r.route.join(','),placement:r.placement.join(','),
  dUnits:r.d, polyC:r.polyCentroid?r.polyCentroid.join(','):'-', dPlace_C:r.dPlacementCentroid??'-', dRoute_C:r.dRouteCentroid??'-'})));
