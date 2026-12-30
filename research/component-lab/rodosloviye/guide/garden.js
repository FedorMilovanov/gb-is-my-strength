// The guide shares the folio's GPU buffers, lighting, depth testing and Canvas fallback.
// The four arms are a commentary on Gen 35, separate from the admitted family graph.
function familyGrove(){
 const m={limbs:[], leaves:[], blossoms:[], rings:[[-2.03,1.3],[-2.07,1.36]], points:[]};
 const polar=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
 const bud=(name,p,mat,size,rank)=>m.points.push({name,p,mat,size,rank});
 let seed=903;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function bough(a,b,c,d,mat,width,end=.009,n=24){
   const arr=Array.from({length:n+1},(_,i)=>{
    const t=i/n,u=1-t;
    return a.map((v,j)=>u**3*v+3*t*u*u*b[j]+3*u*t*t*c[j]+t**3*d[j]);
   });
   m.limbs.push({arr,width,end,mat,detail:width>.06?12:6});
   return arr;
 }
 const foot=[0,-1.98,0],center=[0,-.8,0];
 for(let k=0;k<18;k++){
  const a=k*Math.PI/9;
  bough([0,-1.67,0],polar(a-.35,.4,-1.95),polar(a,.52,-1.91),polar(a+.05,.86+rand()*.4,-2),k%2,.095);
 }
 for(let k=0;k<7;k++){
  const a=k*2*Math.PI/7;
  bough(foot,polar(a,.28,-1.51),polar(a+1.62,.22,-1.22),center,k%2,.135,.066);
 }
 bud('jacob',center,1,.2,10);
 families.forEach(({name,ids,mat},g)=>{
  const a=g*Math.PI/2,neck=polar(a,1.55,.22);
  bough(center,polar(a-.33,.78,-1.17),polar(a+.16,1.23,-.52),neck,mat,.158,.092);
  bud(name,neck,mat,.143,8);
  ids.forEach((v,i)=>{
   const dx=i/(ids.length-1)-.5,b=a+dx*(ids.length>2?1.27:.66);
   const length=3.12+(i%2?.28:0);
   const tip=polar(b,length,1.4+.46*Math.cos(dx*4)+(i%2?.37:0));
   const stem=bough(neck,polar(b,2.24,.15),polar(b-.025,2.89,.94),tip,mat,.073,.025);
   bud(v,tip,mat,.109,5);
   for(let j=0;j<7;j++){
    const side=j%2?-1:1,base=stem[7+j*2],angle=b+side*(.66+rand()*.49),size=.47+rand()*.27;
    const add=(p,r,dy,t)=>[p[0]+Math.sin(t)*r,p[1]+dy,p[2]+Math.cos(t)*r];
    const end=add(base,size,.32+rand()*.35,angle);
    const twig=bough(base,add(base,.24,.02,angle),add(base,.4,.14,angle),end,mat,.021,.004,9);
    for(let n=1;n<9;n++){
     const az=angle+(n%2?1:-1)*(.5+rand()*.83),s=.16+rand()*.15;
     m.leaves.push({p:twig[n],delta:polar(az,s,.1+rand()*.17),scale:s,a:az,mat:rand()<.22?1:mat});
    }
    if(j%2)m.blossoms.push({p:end,a:angle,scale:.068,mat:j===3?6:8});
   }
  });
 });
 return m;
}
function asMesh(model){
 const [verts,indices,leafInst,sphereInst,leafCount,sphereCount,crownInst,crownCount,blossomInst,blossomCount,moteInst,moteCount]=tessellate(model);
 return {model,verts,indices,leafInst,sphereInst,leafCount,sphereCount,crownInst,crownCount,blossomInst,blossomCount,moteInst,moteCount};
}
function meridian(){
 const ticks=Array.from({length:144},(_,k)=>`<path transform="rotate(${k*2.5})" d="M0 -244v${k%12===0?10:k%3===0?5:2}"/>`).join('');
 return `<svg class="meridian" viewBox="-250 -250 500 500" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".58"><circle r="245"/><circle r="234"/><circle r="181" opacity=".48"/>${ticks}<path d="M-250 0H250M0-250V250" stroke-dasharray="1 5"/></g></svg>`;
}
function orbitMount(node,kind,position){
 const intro=kind==='book';
 const mesh=intro?getTessellatedCached(null,{chapter:0}):asMesh(familyGrove());
 const labels=intro?anchors:families.map(f=>f.name);
 const controls=labels.map((v,i)=>{
   const b=document.createElement('button');
   b.className='orbitNode';
   if(intro)b.dataset.enter=v;
   else b.dataset.group=i;
   b.innerHTML=intro?short(v):v+' <small>'+families[i].ids.length+'</small>';
   node.append(b);
   return [b,mesh.model.points.find(m=>m.name===v).p,i];
 });
 const beam=document.createElement('span');beam.className='beacon';node.append(beam);
 let w=0,h=0,gl,frame=0,drag=null,stopped=false,tilt=position.tilt,yaw=position.yaw;
 const dark=document.documentElement.dataset.theme==='dark';
 function paint(){
  const ca=Math.cos(yaw),sa=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
  const scale=intro?Math.min(w/10.25,h/7.96):Math.min(w/8.6,h/8.45);
  const ox=w/2,oy=intro?h*.544:h*.51;
  function project([x,y,z]){
    const depth=z*ca+x*sa, zz=depth*ct+y*st,k=scale/(1-zz/23);
    return {x:ox+(x*ca-z*sa)*k,y:oy-(y*ct-depth*st)*k,z:zz}
  }
  gl.draw({ca,sa,ct,st,scale,ox,oy,project});
  const focus=project(mesh.model.points.find(x=>x.name===(intro?'jesus':'jacob')).p);
  beam.style.left=focus.x+'px';beam.style.top=focus.y+'px';
  const boxes=[];
  for(const [b,p,i] of controls){
   const v=project(p);
   const sign=intro?([-1,1,-1,1,-1,1][i]):(v.x>=ox?1:-1);
   const tw=b.offsetWidth,th=b.offsetHeight;
   const near=intro?15:7;
   let x=clamp(v.x+(sign===1?near:-tw-near),3,w-tw-3),y=clamp(v.y-th/2,2,h-th-2);
   for(let tries=0; tries<5&&boxes.some(r=>r.x<x+tw&&x<r.x+r.w&&r.y<y+th&&y<r.y+r.h);tries++)
    y=clamp(y+(v.y>oy?1:-1)*(th+2),1,h-th-1);
   b.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
   b.style.zIndex=Math.round(12+v.z);
   if(!intro)b.setAttribute('aria-pressed',String(i===position.group));
   boxes.push({x,y,w:tw,h:th});
  }
 }
 function size(){
  if(stopped||!node.clientWidth||!node.clientHeight)return;
  if(gl&&w===node.clientWidth&&h===node.clientHeight){paint();return}
  if(gl){gl.destroy();node.querySelector('canvas')?.remove()}
  w=node.clientWidth;h=node.clientHeight;
  gl=renderer(node,mesh,w,h,dark,1);paint();
 }
 function fly(a,t){
   cancelAnimationFrame(frame);
   const old=yaw,start=performance.now(),delta=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw)),pitch=tilt;
   position.yaw=a;position.tilt=t;
   function step(now){
    if(stopped)return;
    const k=matchMedia('(prefers-reduced-motion: reduce)').matches?1:clamp((now-start)/650,0,1);
    const u=k*k*(3-2*k);
    yaw=old+delta*u;tilt=pitch+(t-pitch)*u;
    paint();if(k<1)frame=requestAnimationFrame(step);
   }
   step(start);
 }
 const observe=new ResizeObserver(size);
 observe.observe(node);size();document.fonts.ready.then(size);
 node.addEventListener('pointerdown',e=>{
   if(e.target.closest('button')||e.button!==0)return;
   cancelAnimationFrame(frame);drag=[e.clientX,e.clientY,yaw,tilt];node.setPointerCapture(e.pointerId);
 });
 node.addEventListener('pointermove',e=>{
   if(!drag||!node.hasPointerCapture(e.pointerId))return;
   yaw=position.yaw=drag[2]+(e.clientX-drag[0])*.009;
   tilt=position.tilt=clamp(drag[3]+(e.clientY-drag[1])*.006,intro?-.2:.28,intro?.35:1.55);
   paint();
 });
 node.addEventListener('lostpointercapture',()=>{drag=null;savePlace()});
 node.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.stopPropagation();e.preventDefault();
  const a=e.key,t=intro?.06:(a==='ArrowUp'?1.5:a==='ArrowDown'?.46:position.tilt);
  fly(position.yaw+(a==='ArrowLeft'?-.46:a==='ArrowRight'?.46:0),t);savePlace();
 });
 return {fly,destroy(){stopped=true;observe.disconnect();cancelAnimationFrame(frame);gl?.destroy()}};
}
