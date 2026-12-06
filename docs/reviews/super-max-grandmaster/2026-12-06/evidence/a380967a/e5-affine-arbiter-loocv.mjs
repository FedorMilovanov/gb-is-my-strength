import fs from 'node:fs';
const R='/home/user/gb-is-my-strength/';
const spaces=JSON.parse(fs.readFileSync(R+'data/atlas/coordinate-spaces.json','utf8')).spaces;
const famOf={}; for(const [k,v] of Object.entries(spaces)) for(const m of v.maps||[]) famOf[m]=k;
const places={};
for(const f of fs.readdirSync(R+'data/atlas/places')){ if(!f.endsWith('.json')||f.startsWith('_'))continue;
  const p=JSON.parse(fs.readFileSync(R+'data/atlas/places/'+f,'utf8')); places[p.id]=p; }
const byLocal={}; for(const p of Object.values(places)) for(const m of p.maps||[]) byLocal[m.slug+':'+m.localId]=p;
const hav=(a,b)=>{const R=6371.0088,rad=x=>x*Math.PI/180;const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
 const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const disputed=new Set();
for(const slug of Object.keys(famOf)){ const f=R+'karty/'+slug+'/route.json'; if(!fs.existsSync(f))continue;
  for(const p of JSON.parse(fs.readFileSync(f,'utf8')).places||[]){ if(typeof p.x!=='number')continue;
    const c=byLocal[slug+':'+p.id]; const pl=c?.placements?.[famOf[slug]]; if(pl&&(pl.x!==p.x||pl.y!==p.y)) disputed.add(slug+':'+p.id); } }
function solve(pts,axis){ const N=[[0,0,0],[0,0,0],[0,0,0]],v=[0,0,0];
  for(const p of pts){const row=[1,p.x,p.y],t=p.g[axis];
    for(let r=0;r<3;r++){v[r]+=row[r]*t;for(let c=0;c<3;c++)N[r][c]+=row[r]*row[c];}}
  for(let i=0;i<3;i++){for(let j=i+1;j<3;j++){const f=N[j][i]/N[i][i];for(let k=i;k<3;k++)N[j][k]-=f*N[i][k];v[j]-=f*v[i];}}
  const x=[0,0,0];for(let i=2;i>=0;i--){let s=v[i];for(let k=i+1;k<3;k++)s-=N[i][k]*x[k];x[i]=s/N[i][i];} return x; }
function collect(fam,skip){ const pts=[];
  for(const slug of Object.keys(famOf)){ if(famOf[slug]!==fam)continue;
    const f=R+'karty/'+slug+'/route.json'; if(!fs.existsSync(f))continue;
    for(const p of JSON.parse(fs.readFileSync(f,'utf8')).places||[]){ if(typeof p.x!=='number')continue;
      if(disputed.has(slug+':'+p.id))continue; if(skip===slug+':'+p.id)continue;
      const c=byLocal[slug+':'+p.id]; if(!c?.geo)continue; pts.push({key:slug+':'+p.id,x:p.x,y:p.y,g:c.geo}); } } return pts; }

// LOOCV: model's own predictive error on known-good points
for(const fam of ['levant','mediterranean']){
  const all=collect(fam,null);
  const errs=[];
  for(const p of all){ const sub=all.filter(q=>q.key!==p.key);
    const lat=solve(sub,'lat'), lng=solve(sub,'lng');
    errs.push(hav({lat:lat[0]+lat[1]*p.x+lat[2]*p.y, lng:lng[0]+lng[1]*p.x+lng[2]*p.y}, p.g)); }
  errs.sort((a,b)=>a-b);
  console.log(`${fam}: LOOCV n=${errs.length} median=${errs[Math.floor(errs.length/2)].toFixed(1)}km p90=${errs[Math.floor(errs.length*0.9)].toFixed(1)}km`);
}
console.log('');
for(const fam of Object.keys(spaces)){
  const all=collect(fam,null); if(all.length<6) continue;
  const lat=solve(all,'lat'), lng=solve(all,'lng');
  const toGeo=(x,y)=>({lat:lat[0]+lat[1]*x+lat[2]*y,lng:lng[0]+lng[1]*x+lng[2]*y});
  for(const slug of Object.keys(famOf)){ if(famOf[slug]!==fam)continue;
    const f=R+'karty/'+slug+'/route.json'; if(!fs.existsSync(f))continue;
    for(const p of JSON.parse(fs.readFileSync(f,'utf8')).places||[]){ if(typeof p.x!=='number')continue;
      if(!disputed.has(slug+':'+p.id))continue;
      const c=byLocal[slug+':'+p.id]; if(!c.geo){ continue; }
      const pl=c.placements[fam];
      const er=hav(toGeo(p.x,p.y),c.geo), ec=hav(toGeo(pl.x,pl.y),c.geo);
      const drawn = p.asRegion ? 'NOT-DRAWN' : 'DRAWN';
      console.log(`${drawn.padEnd(10)} ${slug}/${p.id}: route ${er.toFixed(1)}km | canonical ${ec.toFixed(1)}km | delta ${Math.abs(er-ec).toFixed(1)}km`);
    } } }
