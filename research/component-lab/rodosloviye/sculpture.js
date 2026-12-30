/*
 * A freestanding tree, grown from routes and ordered occurrences.
 * Coordinates are editorial, not absolute dates. Decorative foliage never
 * creates people. Only the indexed joints are interactive.
 */
function grove(id,chapter){
 let seed=7621;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const points=[],limbs=[],leaves=[],rings=[],pi=Math.PI;
 const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
 function run(a,b,c,d,n=36){
  return Array.from({length:n+1},(_,i)=>{
   const t=i/n,u=1-t;
   return a.map((v,k)=>v*u*u*u+3*b[k]*t*u*u+3*c[k]*t*t*u+d[k]*t*t*t);
  });
 }
 function branch(arr,width,end=.009,mat=0,detail=8){
  limbs.push({arr,width,end,mat,detail});
  return arr;
 }
 function bud(name,p,mat=0,size=.06,rank=0,sub=''){
  if(!book[name])return;
  points.push({name,p,mat,size,rank,sub});
 }
 function beads(ids,path,mat=0,skip=2,rank=0){
  ids.forEach((v,i)=>{
   if(i===0&&skip>0||i===ids.length-1&&skip>1)return;
   bud(v,path[Math.round((path.length-1)*i/(ids.length-1))],mat,.055,rank);
  });
 }
 function foliage(pos,mat,volume=.6,number=7){
  // Separate arcing twigs with alternating folded leaf pairs.
  for(let k=0;k<number;k++){
   let angle=pi*2*(k/number+rand()*.1),len=volume*(.46+.63*rand());
   const dx=Math.cos(angle)*len,dz=Math.sin(angle)*len,dy=(.34+rand()*.72)*volume;
   const tip=[pos[0]+dx,pos[1]+dy,pos[2]+dz];
   const twig=run(pos,[pos[0]+dx*.12,pos[1]+dy*.73,pos[2]+dz*.13],
    [pos[0]+dx*.82,pos[1]+dy*.6,pos[2]+dz*.88],tip,8);
   branch(twig,.012,.002,0,4);
   for(let j=2;j<=8;j++){
    const a=angle+(j%2?1:-1)*(.35+rand()*.9);
    const l=volume*(.24+rand()*.25);
    leaves.push({p:twig[j],delta:[Math.cos(a)*l,l*(.14+rand()),Math.sin(a)*l],a,
      mat:rand()<.21?1:mat,scale:l});
   }
  }
 }
 function trunk(path,taper,n=7){
  branch(path,taper,taper*.48,0,12);
  for(let j=0;j<n;j++){
   const silk=path.map(([x,y,z],i)=>{
    const t=i/(path.length-1),a=2*pi*j/n+t*4.8;
    const r=(.94+.23*Math.cos(8*t+j))*(1-.5*t)*taper;
    return [x+Math.cos(a)*r,y,z+Math.sin(a)*r];
   });
   branch(silk,taper*.24,taper*.115,j%3===0?1:0,6);
  }
 }
 function arch(from,to,mat,bulk=.068,fol=.43,bend=.38){
  const [x,y,z]=from,[u,v,t]=to;
  const path=branch(run(from,[x+(u-x)*.15,y+(v-y)*.78,z+(t-z)*.3],
    [u-(u-x)*.14,v-bend,t],to,27),bulk,.018,mat);
  if(fol)foliage(to,mat===0?2:mat,fol);
  return path;
 }
 function rootSystem(pos){
  for(let j=0;j<20;j++){
   let a=j*pi/10,r=.94+rand()*1.14,x=r*Math.cos(a),z=r*Math.sin(a);
   let b=pos[1]-.52;
   branch(run(pos,[x*.09,b-.19,z*.07],[x*.67,b+.14,z*.71],[x,b,z],22),.088+rand()*.086,.008,j%5===0?1:0,7);
  }
  rings.push([pos[1]-.55,2.13],[pos[1]-.55,2.24]);
 }
 function gospels(start,finish,solo){
  const joint=[finish[0]-.05,finish[1]-.47,finish[2]-.16];
  sequences.forEach((l,i)=>{
   const ids=sequenceIds(l);
   if(i)ids.reverse();
   const list=ids.slice(ids.indexOf('david'));
   const dir=i?1:-1,mat=i?3:4;
   // Two independent textual sequences wind around the same axis.
   // Shared endpoints are literal. Equal heights do not assert contemporaneity.
   const path=branch(Array.from({length:181},(_,j)=>{
    const t=j/180;
    const a=solo? t*5.45-.67:t*2.85-1.42;
    const r=(solo?2.45:1.75)*Math.pow(Math.sin(pi*t),.56)*dir;
    return [r*Math.cos(a)+joint[0]*t,start[1]+(joint[1]-start[1])*t,r*Math.sin(a)+joint[2]*t];
   }),solo?.052:.047,.022,mat,9);
   for(let k=1;k<list.length-2;k++){
    const t=k/(list.length-2),at=path[Math.round(t*180)];
    const featured=solo&&(k===1||k%8===0);
    const v=list[k];
    bud(v,at,mat,solo?.078:.05,featured?5:0,l.sourceRef.split(':')[0]);
    if(k%3===1){
     let len=solo?.43:.28;
     let to=[at[0]*(solo?1.18:1.34)+dir*len,at[1]+.14,at[2]+Math.cos(k)*.35];
     arch(at,to,mat,.026,solo?.42:.43,.18);
    }
   }
  });
  branch(run(joint,[0,joint[1]+.19,.07],[.04,finish[1]-.2,.04],finish),.05,.038,1);
  bud('joseph_nt',joint,0,.094,solo?7:0,'Мф 1 · Лк 3');
  bud('jesus',finish,1,.167,16);
 }
 if(!id&&chapter===1){
  const david=[0,-2.62,0];rootSystem(david);bud('david',david,0,.18,12);
  gospels(david,[0,3.24,0],true);
 }else if(!id){
  const A=[0,-2.77,0],N=[-.19,-1.47,0],B=[.16,-.55,.13],J=[-.06,.24,.1],D=[0,1.08,-.12],H=[0,3.45,0];
  const stem=[A,N,B,J,D];
  rootSystem(A);
  const fork={};
  stem.forEach((p,i)=>{
   bud(anchors[i],p,1,i===0?.18:.157,15-i);
   if(i===4)return;
   const q=stem[i+1],dx=i%2?.28:-.24;
   const path=run(p,[p[0]-dx,p[1]+.36,p[2]+.08],[q[0]+dx,q[1]-.32,q[2]-.15],q,32);
   trunk(path,.183-i*.03);
   const lineage=downward(anchors[i],anchors[i+1]).map(t=>t.id);
   lineage.forEach((v,j)=>{
    fork[v]=path[Math.round((j+1)*32/lineage.length)];
    if(j!==lineage.length-1&&v!=='shem')bud(v,fork[v],1,.049);
   });
  });
  // Descendant groups occupy independent azimuths. There is deliberately
  // no marriage-to-parent inference when selecting these branches.
  function spray(key,start,tip,mat,width,span,children,rank){
   const path=arch(start,tip,mat,width,.70);
   foliage(path[15],mat,.67,5);
   bud(key,tip,mat,.102,rank);
   children.forEach((v,j)=>{
    let a=(j/(Math.max(1,children.length-1))-.5)*span+Math.sign(tip[0])*.63;
    let dist=.82+.48*rand();
    let end=[tip[0]+Math.sin(a)*dist,tip[1]+.39+(.48+rand()*.63)*Math.cos(a*.83),tip[2]+Math.cos(a)*dist];
    arch(path[23],end,mat,.042,.65);
    bud(v,end,mat,.068,['cush','gomer','aram'].includes(v)?3:0);
   });
  }
  for(const [v,x,z] of [['cain',-2.24,1.2],['abel',1.8,1.63]]){
   const end=[x,-1.52,z];arch(A,end,5,.069,.72);bud(v,end,5,.078,4);
  }
  spray('japheth',N,[-3.42,-.57,-1.48],3,.11,3.3,book.japheth.children,8);
  spray('ham',N,[3.55,-.56,-1.7],5,.11,2.8,book.ham.children,8);
  spray('shem',N,[-1.88,-.25,1.87],2,.104,2.7,book.shem.children.filter(x=>x!=='arphaxad'),8);
  for(const [v,x,z,mat] of [['esau',2.55,1.73,5],['nahor_haran',-2.57,-2.1,2]]){
   if(!book[v])continue;
   const origin=fork[v==='esau'?'isaac':'terah'];
   const end=[x,.51,z];arch(origin,end,mat,.068,.64);bud(v,end,mat,.078,3);
  }
  const lines=sons.filter(s=>s!=='judah');
  lines.forEach((v,k)=>{
   const a=k/lines.length*2*pi-.38;
   const to=[Math.cos(a)*3.42,.84+Math.cos(a*2)*.38+rand()*.42,Math.sin(a)*3.23];
   const mat=v==='levi'?4:k%3?2:3;
   const branchPath=arch(J,to,mat,.052,.75);
   for(let j=0;j<3;j++){
    const alt=branchPath[14+4*j],r=3.12+rand()*.95,b=a+(j-1)*.34;
    const tip=[r*Math.cos(b),to[1]+.03+rand()*.68,r*Math.sin(b)];
    arch(alt,tip,mat,.021,.69,.27);
   }
   bud(v,to,mat,.09,v==='levi'||v==='joseph'?7:2);
   if(v==='levi'){
    const end=[to[0]*1.17,2.12,to[2]*1.05];
    const walk=arch(to,end,4,.044,.48);
    beads(['levi',...downward('levi','moses').map(s=>s.id)],walk,4,2);
    bud('moses',end,4,.086,6);
   }
   foliage(branchPath[16],mat,.38,4);
  });
  gospels(D,H,false);
 }else{
  const P=[0,-.52,0];
  const rel=index.get(id).filter(t=>!conflict(t.e));
  const lower=rel.filter(t=>t.e.to===id&&t.e.kind!=='spouse');
  const upper=rel.filter(t=>t.e.from===id&&t.e.kind!=='spouse');
  const wives=rel.filter(t=>t.e.kind==='spouse');
  rootSystem([0,-2.69,0]);
  trunk(run([0,-2.74,0],[.67,-2.34,-.7],[-.65,-1.37,.68],P),.15);
  bud(id,P,1,.209,20,'');
  lower.forEach(({id:v,e},i)=>{
   const q=[(i?1:-1)*(lower.length===1?1.98:2.66),-2.18,(i?-1:1)*1.25];
   arch(P,q,3,.094,.61,-.94);bud(v,q,3,.112,10,interpretation(e)?'Толкование':label(e,v));
  });
  wives.forEach(({id:v,e},i)=>{
   const q=[(i?1:-1)*3.25,.04,1.8];
   arch(P,q,4,.063,.52);bud(v,q,4,.122,10,label(e,v));
  });
  // In the family view the second parent determines a shared plane.
  // Missing testimony stays in its own group and is never attributed.
  const groups=new Map();
  for(const t of upper){
   const child=book[t.id];
   const other=t.e.kind==='legal-parent'?null:[child.mother,child.father].find(v=>v&&v!==id);
   if(!groups.has(other))groups.set(other,[]);
   groups.get(other).push(t);
  }
  const clusters=[...groups].sort(([a],[b])=>a?b?a.localeCompare(b):1:-1);
  clusters.forEach(([other,children],g)=>{
   const mat=other?g%2?3:2:0;
   const t=clusters.length===1?0:g/(clusters.length-1)-.5;
   const base=[t*4,.72,t*5.5];
   arch(P,base,mat,.114,0);
   children.forEach(({id:v,e},j)=>{
    const dx=children.length===1?0:j/(children.length-1)-.5;
    const q=[base[0]+dx*(clusters.length>1?3.47:5.72),1.85+Math.cos(dx*3)*.5+t*1.07,base[2]+Math.sin(dx*3)*.62];
    const path=arch(base,q,mat,.065,children.length<5?.61:.45);
    foliage(path[13],mat,.40,5);
    bud(v,q,mat,.107,9,upper.length>5?'':label(e,v));
   });
  });
  if(!upper.length){
   // A decorative crown at a terminal, with no person markers.
   for(let k=-3;k<=3;k++){
    const q=[k*.74,1.1+Math.cos(k*.47),Math.sin(k*2)*1.4];
    arch(P,q,1,.057,.69);
   }
  }
 }
 return {points,limbs,leaves,rings};
}
// Sweep tapered tubes in a transported frame. Fold leaves down their veins.
// Mesh data is uploaded once per model. The same transform drives the type.
function tessellate(model){
 const pos=[],tri=[],tau=Math.PI*2;
 const plus=(p,n,s)=>p.map((x,i)=>x+n[i]*s);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=v=>{let m=Math.hypot(...v)||1;return v.map(x=>x/m)};
 function vert(p,n,mat){let ix=pos.length/7;pos.push(...p,...n,mat);return ix}
 function quad(a,b,c,d){tri.push(a,b,c,a,c,d)}
 function tube({arr,width,end,mat,detail:k}){
  let base=pos.length/7,u;
  for(let i=0;i<arr.length;i++){
   const dir=unit(plus(arr[Math.min(arr.length-1,i+1)],arr[Math.max(0,i-1)],-1));
   if(!u)u=Math.abs(dir[2])<.9?[0,0,1]:[0,1,0];
   const v=unit(cross(dir,u));u=cross(v,dir);
   let r=end+(width-end)*Math.pow(1-i/(arr.length-1),.85);
   for(let j=0;j<k;j++){
    const a=tau*j/k,n=u.map((x,q)=>x*Math.cos(a)+v[q]*Math.sin(a));
    const at=vert(plus(arr[i],n,r),n,mat);
    if(i){const next=base+i*k+(j+1)%k;quad(at-k,next-k,next,at)}
   }
  }
 }
 for(const l of model.limbs)tube(l);
 for(const [y,r] of model.rings){
  const arr=Array.from({length:145},(_,j)=>[r*Math.cos(tau*j/144),y,r*Math.sin(tau*j/144)]);
  tube({arr,width:.01,end:.01,mat:1,detail:4});
 }
 for(const {p,delta,a,mat,scale} of model.leaves){
  const axis=[-Math.sin(a),0,Math.cos(a)],normal=unit(cross(axis,delta));
  const mid=plus(p,delta,.42),tip=plus(p,delta,1);
  for(const s of [-1,1]){
   const n=unit(plus(normal,axis,s*.5));
   const e=plus(plus(mid,axis,s*scale*.16),normal,-scale*.076);
   quad(vert(p,n,mat),vert(e,n,mat),vert(tip,n,mat),vert(plus(mid,normal,scale*.039),n,mat));
  }
 }
 for(const {p,size,mat,rank} of model.points){
  const n=rank?16:8,base=pos.length/7;
  for(let i=0;i<=n/2;i++)for(let j=0;j<n;j++){
   let lat=i*tau/n,lon=j*tau/n;
   const v=[Math.cos(lon)*Math.sin(lat),Math.cos(lat),Math.sin(lon)*Math.sin(lat)];
   const at=vert(plus(p,v,size),v,rank?6:1);
   if(i){const next=base+i*n+(j+1)%n;quad(at-n,next-n,next,at)}
  }
 }
 return [new Float32Array(pos),new Uint32Array(tri)];
}
const forestVert=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float kind;
uniform vec4 orbit;
uniform vec4 frame;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 q=camera(position);
 depth=q.z;
 float d=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*d,-q.z*.088,d);
 N=camera(normal); worldPos=position; metal=kind;
}`;
const forestFrag=`#version 300 es
precision highp float;
in vec3 N;
in float metal;
in vec3 worldPos;
in float depth;
uniform float night;
out vec4 outColor;
void main(){
 vec3 n=normalize(N);
 if(n.z<0.)n=-n;
 vec3 L=normalize(vec3(-.44,.75,.53));
 vec3 Q=normalize(vec3(.89,.22,-.27));
 float d=dot(n,L);
 float rim=pow(1.-max(n.z,0.),2.3);
 vec3 bronze=vec3(.80,.535,.237);
 vec3 paint=bronze;
 if(metal>.5)paint=vec3(1.,.758,.314);
 if(metal>1.5)paint=vec3(.24,.56,.47);
 if(metal>2.5)paint=vec3(.22,.585,.635);
 if(metal>3.5)paint=vec3(.82,.505,.415);
 if(metal>4.5)paint=vec3(.7,.47,.23);
 if(metal>5.5)paint=vec3(1.,.744,.258);
 float spec=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+L))),25.);
 float bounce=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+Q))),16.);
 float vein=.94+.059*sin(dot(worldPos,vec3(87.,15.,-12.)));
 vec3 color=paint*vein*(.27+.79*max(0.,d)+.18*max(0.,dot(n,Q)))+vec3(1.,.9,.68)*(spec*.58+bounce*.34)+rim*paint*.41;
 if(metal>5.5)color+=vec3(.3,.21,.03)*night;
 color*=mix(.82,1.,night);
 float fog=smoothstep(.35,5.,-depth);
 color=mix(color,mix(vec3(.95,.91,.79),vec3(.05,.17,.22),night),fog*.63);
 outColor=vec4(color,1.);
}`;
function renderer(el,model,w,h,dark){
 const canvas=document.createElement('canvas');
 canvas.setAttribute('aria-hidden','true');
 el.append(canvas);
 const ratio=Math.min(2,Math.max(1.45,devicePixelRatio));
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:false});
 if(!gl){
  const ctx=canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const palette=['#ad7230','#d3a758','#47896e','#3d8eaf','#b7749f','#ba6932'];
  return {draw({project,scale}){
   ctx.clearRect(0,0,w,h);
   const sorted=model.limbs.map(l=>({...l,pts:l.arr.map(project)})).sort((a,b)=>a.pts[0].z-b.pts[0].z);
   for(const l of sorted){
    ctx.strokeStyle=palette[l.mat];ctx.beginPath();
    for(const v of l.pts)ctx.lineTo(v.x,v.y);
    ctx.lineWidth=Math.max(.6,l.width*scale);ctx.stroke();
   }
   for(const {p,delta,mat} of model.leaves){
    const a=project(p),b=project(p.map((q,i)=>q+delta[i]));
    ctx.fillStyle=palette[mat];ctx.beginPath();
    ctx.ellipse(a.x,a.y,Math.abs(b.x-a.x)*.54,scale*.025,Math.atan2(b.y-a.y,b.x-a.x),0,Math.PI*2);ctx.fill();
   }
   for(const {p,size} of model.points){const a=project(p);ctx.fillStyle=palette[1];ctx.beginPath();ctx.arc(a.x,a.y,size*scale,0,Math.PI*2);ctx.fill()}
  },destroy(){}};
 }
 const prog=gl.createProgram();
 function attach(type,source){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(prog,sh);gl.deleteShader(sh);
 }
 attach(gl.VERTEX_SHADER,forestVert);attach(gl.FRAGMENT_SHADER,forestFrag);
 gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);
 const [verts,indices]=tessellate(model);
 const buffers=[gl.ARRAY_BUFFER,gl.ELEMENT_ARRAY_BUFFER].map((target,i)=>{
  const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,i?indices:verts,gl.STATIC_DRAW);return b;
 });
 [3,3,1].forEach((size,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,28,i*12)});
 const uniform=n=>gl.getUniformLocation(prog,n),orbit=uniform('orbit'),box=uniform('frame');
 gl.uniform1f(uniform('night'),Number(dark));
 return {draw({ca,sa,ct,st,scale,ox,oy}){
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform4f(orbit,ca,sa,ct,st);
   gl.uniform4f(box,2*scale/w,2*scale/h,ox*2/w-1,1-oy*2/h);
   gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
  },destroy(){buffers.forEach(b=>gl.deleteBuffer(b));gl.deleteProgram(prog);gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
function sculpture(stage,w,h,id,c,theme){
 const dark=theme==='dark',model=grove(id,c.chapter),tiny=w<620;
 stage.replaceChildren();
 // Make the actual object taller in portrait, before meshing or projection.
 if(tiny){
  const stretch=Math.min(2.42,Math.max(1,(c.chapter?h-86:h)/w*(id?1.24:c.chapter?.89:1.31)));
  const touched=new Set();
  function lift(p){if(!touched.has(p)){p[1]*=stretch;touched.add(p)}}
  model.limbs.forEach(l=>l.arr.forEach(lift));
  model.points.forEach(m=>lift(m.p));
  model.leaves.forEach(l=>lift(l.p));
  model.rings.forEach(l=>l[0]*=stretch);
 }
 const gl=renderer(stage,model,w,h,dark);
 const overlay=document.createElement('div');overlay.className='callouts';stage.append(overlay);
 
 const sorted=model.points.slice().sort((a,b)=>b.rank-a.rank);
 const html=sorted.map((m,i)=>{
  const main=m.name===id||anchors.includes(m.name);
  return '<button data-person="'+m.name+'" class="joint '+(main?'primary':'')+'" aria-label="'+title(m.name)+'" hidden><span>'+short(m.name)+'</span>'+(m.sub?'<small>'+escapeHTML(m.sub)+'</small>':'')+'</button>';
 });
 overlay.innerHTML=html.join('');
 const nodes=[...overlay.children];
 const guides=document.createElementNS('http://www.w3.org/2000/svg','svg');
 guides.setAttribute('class','chart');guides.setAttribute('aria-hidden','true');
 overlay.prepend(guides);
 $('#legend').innerHTML=(!id?'<div class="sectionToggle"><button data-space="0" aria-pressed="'+(c.chapter===0)+'">Всё древо</button><button data-space="1" aria-pressed="'+(c.chapter===1)+'">Два перечня</button></div>':'')+
 '<button data-act="above" class="viewAbove">'+icon('turn',17)+' <span>Вид сверху</span></button>';
 if(id){
  const groups=new Map();
  for(const {e,id:k} of index.get(id)){
   if(e.from!==id||e.kind!=='parent')continue;
   const partner=[book[k].mother,book[k].father].find(v=>v&&v!==id);
   if(!groups.has(partner))groups.set(partner,[]);
   groups.get(partner).push(k);
  }
  if(groups.size>1)$('#legend').insertAdjacentHTML('afterbegin','<button data-act="layers" class="layerNote">По второму родителю '+icon('info',15)+'</button>');
 }
 const concept=id?'':c.chapter?'Читать от Давида':'Выберите ветвь';
 if(!id){
  const ids=c.chapter?['solomon','nathan_prince','joseph_nt']:['noah','jacob','david'];
  const names=c.chapter?['Матфей · Соломон','Лука · Нафан','Иосиф и Мария']:['Народы от Ноя','Двенадцать сыновей','Дом Давида'];
  stage.insertAdjacentHTML('beforeend','<div class="exhibit"><h3>'+concept+'</h3>'+ids.map((k,i)=>'<button data-person="'+k+'"><span>'+['I','II','III'][i]+'</span>'+names[i]+'</button>').join('')+'<p>'+(c.chapter?'Ветви показывают порядок имён в тексте. Обе сходятся у Иосифа.':'Поверните древо, чтобы увидеть ветви за стволом. Выберите имя для разбора семьи.')+'</p></div>');
 }
 const panel=stage.querySelector('.exhibit');
 const steps=sequences.map((l,i)=>{
   const ids=sequenceIds(l);
   if(i)ids.reverse();
   return ids.slice(ids.indexOf('david'));
 });
 let counter;
 if(c.chapter&&!id){
  if(panel)panel.remove();
  counter=document.createElement('div');counter.className='stepper';
  const markup=()=>steps.map((ids,i)=>{
    const k=Math.round((c.position??1)/42*(ids.length-1));
    const key=ids[k];
    const ref=occurrence(sequences[i],key).ref;
    return '<button data-person="'+key+'"><span>'+ref+' · '+(k+1)+' / '+ids.length+'</span>'+title(key)+'</button>';
  }).join('');
  counter.innerHTML='<div class="caps">От Давида до Христа</div><div class="comparison">'+markup()+'</div><input type="range" min="0" max="42" aria-label="Доля пройденного текста" value="'+(c.position??1)+'"><p>Сопоставление по доле прочитанного текста. У Луки порядок развёрнут. Высота не означает дату.</p>';
  stage.append(counter);
  counter.querySelector('input').addEventListener('input',e=>{
    c.position=+e.target.value;
    counter.querySelector('.comparison').innerHTML=markup();
    paint();writeState();
  });
 }
 const reserved=counter&&!tiny&&w>890?288:panel?.offsetWidth?panel.offsetWidth+w*.04:0;
 const stageWidth=w-reserved;
 const oX=reserved+stageWidth/2;
 function paintNow(){
  const ca=Math.cos(c.yaw),sa=Math.sin(c.yaw),ct=Math.cos(c.tilt),st=Math.sin(c.tilt);
  
  const usableH=counter&&w<=890?h-86:h;
  const scale=Math.min(stageWidth/(id?10.95:c.chapter?7.55:11.15),usableH/(tiny&&counter?11.2:8.31))*c.z;
  const ox=oX+c.x,oy=usableH*.495+c.y;
  function project([x,y,z]){
   const depth=z*ca+x*sa, qz=depth*ct+y*st;
   const k=scale/(1-qz/23);
   return {x:ox+(x*ca-z*sa)*k,y:oy-(y*ct-depth*st)*k,z:qz};
  }
  gl.draw({ca,sa,ct,st,scale,ox,oy,project});
  let marks='',count=0;
  const highlights=counter?steps.map(ids=>ids[Math.round((c.position??1)/42*(ids.length-1))]):[];
  if(counter)for(const m of sorted.filter(m=>highlights.includes(m.name))){
    const {x,y}=project(m.p);
    marks+='<circle cx="'+x+'" cy="'+y+'" r="14" fill="url(#halo)" stroke="var(--gold)" stroke-width="2"/>';
  }
  const blocked=[],joints=sorted.map(m=>project(m.p));
  for(let i=0;i<sorted.length;i++){
   const m=sorted[i],el=nodes[i],p=joints[i],big=el.classList.contains('primary');
   if(p.x<0||p.x>w||p.y<0||p.y>h){el.hidden=true;continue}
   if(m.rank>0){
    const glow=m.name==='jesus'&&!id?33:big?20:8;
    marks+='<circle cx="'+p.x+'" cy="'+p.y+'" r="'+glow+'" fill="url(#halo)"/>';
    if(m.name==='jesus'&&!id){
     for(let j=0;j<24;j++){
      const a=j*Math.PI/12,l=j%6===0?36:j%2?14:22,dx=Math.sin(a),dy=Math.cos(a);
      marks+=line('M'+(p.x+dx*4)+' '+(p.y+dy*4)+'l'+dx*l+' '+dy*l,'var(--gold)','twig');
     }
    }
   }
   if(!highlights.includes(m.name)&&((!m.rank&&c.z<1.38)||count>=(tiny?12:19)||(!id&&!c.chapter&&m.rank<(tiny?8:6)&&c.z<1.2))){el.hidden=true;continue}
   const bw=Math.max(tiny?56:64,book[m.name].name.ru.split(' (')[0].length*(tiny?7.8:big?11:9.6)+16,m.sub.length*(tiny?5.5:6.5)+10);
   const bh=(m.sub?42:tiny?29:34);
   const dir=p.x>ox?1:-1;
   let rect;
   const gap=(big?tiny?16:31:tiny?9:17)+scale*m.size;
   const left=reserved?reserved-12:0;
   const side=Math.abs(p.x-ox)<scale*.5?(i%2?1:-1):dir;
   for(const [d,dy] of [[side,0],[-side,0],[side,-1],[side,1],[-side,-1],[-side,1],[side,-2],[side,2],[0,-1],[0,1]]){
    const x=p.x+(bw*.5+gap)*d;
    const y=p.y+dy*(bh*.91);
    if(x-bw/2<left||x+bw/2>w-2||y-bh/2<1||y+bh/2>h-1)continue;
    if(blocked.some(r=>Math.abs(r.x-x)<(r.bw+bw)*.5+3&&Math.abs(r.y-y)<(r.bh+bh)*.5+3))continue;
    if(joints.some((q,k)=>k!==i&&sorted[k].rank>=m.rank&&Math.abs(q.x-x)<bw*.49&&Math.abs(q.y-y)<bh*.45))continue;
    rect={x,y,bw,bh,d};break;
   }
   if(!rect){el.hidden=true;continue}
   const {x,y,d}=rect;
   blocked.push(rect);count++;
   el.hidden=false;
   el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
   const ex=x-d*(bw*.48-3);
   marks+=line('M'+p.x+' '+p.y+'L'+ex+' '+y,big?'var(--gold)':'var(--muted)','twig');
   marks+='<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(big?4.5:2.7)+'" fill="'+(dark?'#fff7c5':'#ffefb0')+'" stroke="#b48136"/>';
  }
  guides.innerHTML='<defs><radialGradient id="halo"><stop stop-color="#fff5a8" stop-opacity=".85"/><stop offset="1" stop-color="#ffab31" stop-opacity="0"/></radialGradient></defs>'+marks;
  const b=$('.viewAbove span');if(b)b.textContent=c.tilt>.75?'Вид сбоку':'Вид сверху';
 }
 let drawId;
 function paint(){if(!drawId)drawId=requestAnimationFrame(()=>{drawId=0;paintNow()})}
 paintNow();
 return {paint,dispose(){cancelAnimationFrame(drawId);gl.destroy()}};
}
