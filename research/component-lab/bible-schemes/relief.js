// Offline orthographic renderer. Mesh vertices carry (x, height, z, u, v).
// Both the ink on the rolled surface and the carved landscape use a depth buffer.
// A separate projection towards the light gives occlusion on the sunlit slopes.
function reliefView(host,scroll,getInk,temple=false,scene=''){
 const canvas=host.querySelector('canvas'),out=canvas.getContext('2d');
 if(!out){host.hidden=true;return ()=>{}}
 const {PI,cos,sin,abs,max,min,sqrt,exp,floor,hypot}=Math;
 let seed=81231,faces=[],vtx=[],texture,night,frame=0,stopped=false,pointer=null;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const clamp=(x,l,h)=>min(h,max(l,x));
 const mix=(l,r,t)=>l.map((x,i)=>x+(r[i]-x)*t);
 const rgb=n=>[n>>16,(n>>8)&255,n&255];
 const paint=(c,k)=>c.map(x=>min(255,x*k));
 function vertex(p){vtx.push(p);return vtx.length-1}
 function tri(a,b,c,material){
   const u=vtx[a],v=vtx[b],w=vtx[c];
   const p=v[0]-u[0],q=v[1]-u[1],r=v[2]-u[2],i=w[0]-u[0],j=w[1]-u[1],k=w[2]-u[2];
   const nx=q*k-r*j,ny=r*i-p*k,nz=p*j-q*i;
   // Double-sided sails and paper. Shape lighting is calculated in object space.
   let light=abs(-.62*nx+.96*ny+.35*nz)/max(.000001,hypot(nx,ny,nz)*1.195);
   if(ny<0&&abs(ny)>.6*hypot(nx,nz))light=clamp((.62*nx-.96*ny-.35*nz)/hypot(nx,ny,nz)/1.195,0,1);
   const tex=material===null,emits=material===-1;
   let color=tex?[255,255,255]:emits?[255,219,129]:Array.isArray(material)?material:rgb(material);
   let bright=emits?1:tex?.8+.23*light:.60+.51*light;
   if(night&&!emits)color=mix(color,scroll?[140,108,76]:[15,57,79],scroll?.15:.34);
   const shaded=paint(color,bright);
   if(night&&!emits&&['lamp','path','fire','shore'].includes(scene)){
     const lantern=scene==='lamp'||scene==='path';
     const heat=1/(1+2*hypot(u[0]-(lantern?3:scene==='fire'?0:-1),u[1]-(lantern?1.52:.34),u[2])**2);
     shaded[0]+=heat*145;shaded[1]+=heat*49;
   }
   faces.push([a,b,c,shaded,tex,emits]);
 }
 function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
 function grid(m,n,at,color){
   const start=vtx.length;
   for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
     const a=vertex(at(i/m,j/n,i,j));
     if(i&&j){
       const b=a-m-1,c=b-1,d=a-1;
       const mat=typeof color==='function'?color(vtx[c],i,j):color;
       quad(c,b,a,d,mat);
     }
   }
   return start;
 }
 function box(x,y,z,w,h,d,col){
   const a=vtx.length;
   for(const t of [0,h])for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])vertex([x+u*w*.5,y+t,z+v*d*.5]);
   for(let i=0;i<4;i++){const j=(i+1)%4;quad(a+i,a+j,a+4+j,a+4+i,col)}
   quad(a+4,a+5,a+6,a+7,col);
 }
 function bulb(x,y,z,r,h,d,c,n=7){
   const top=vertex([x,y+h,z]),bot=vertex([x,y-h,z]);
   const start=vtx.length;
   for(let i=0;i<n;i++){
     const t=i*PI*2/n;
     vertex([x+r*cos(t),y+(rand()-.5)*h*.38,z+d*sin(t)]);
   }
   for(let i=0;i<n;i++){
     const u=start+i,v=start+(i+1)%n;
     tri(u,v,top,c);tri(v,u,bot,c);
   }
 }
 // Interpretive miniature of a court, without a proposed location for the tables.
 function court(){
   const ivory=0xffe6bc,pale=0xeed6aa,ash=0xb59979,brass=0xe3aa42,oak=0x87512c,red=0x9b3735;
   function round(x,y,z,r,R,h,color,n=12){
     const f=vtx.length;
     for(let j=0;j<n;j++){
       const t=2*PI*j/n,u=cos(t),v=sin(t);
       vertex([x+r*u,y,z+r*v]);vertex([x+R*u,y+h,z+R*v]);
     }
     const cap=vertex([x,y+h,z]);
     for(let j=0;j<n;j++){
       const a=f+j*2,b=f+((j+1)%n)*2;
       quad(a,b,b+1,a+1,color);tri(cap,b+1,a+1,color);
     }
   }
   function column(x,y,z,h,r){
     box(x,y,z,r*2.7,.06,r*2.7,pale);
     round(x,y+.06,z,1.3*r,r,.075,ivory);
     round(x,y+.13,z,r,.81*r,h-.32,ivory,14);
     round(x,y+h-.2,z,r*.95,r*1.35,.1,pale);
     box(x,y+h-.11,z,2.85*r,.11,2.85*r,ivory);
   }
   function jar(x,y,z,r,col){
     round(x,y,z,r*.55,r,1.05*r,col);
     round(x,y+r,z,r,.45*r,r*.75,col);
     round(x,y+1.74*r,z,.44*r,.58*r,r*.32,col);
     round(x,y+2.06*r,z,.4*r,.45*r,.002,0x563928);
   }
   // Stepped base with inlaid gilding and individual limestone courses.
   for(const [w,h,y,d,c] of [[8.18,.16,-.63,5.25,0x694029],[8.24,.05,-.47,5.31,brass],[8.16,.06,-.42,5.23,0x805034],[8.06,.31,-.36,5.14,ash],[8.14,.055,-.05,5.2,ivory]])box(0,y,0,w,h,d,c);
   for(let j=0;j<2;j++)for(let i=0;i<20;i++)box((i-9.5)*.4,-.352+j*.155,2.566,.394,.149,.02,paint(rgb(pale),.76+rand()*.16));
   for(let i=0;i<26;i++)for(let j=0;j<18;j++){
     box((i-12.5)*.31,0,(j-8.5)*.284,.304,.035,.278,paint(rgb(pale),.88+.12*rand()));
   }
   function hall(x,z,w,d){
     const a=w>d,dx=a?.28:w-.18,dz=a?d-.18:.28;
     box(x,.04,z,w,.135,d,pale);
     for(const side of [-1,1])for(let i=0;i<(a?13:7);i++){
       const f=i/(a?12:6)-.5;
       column(x+(a?f*(w-dx):dx*.42*side),.175,z+(a?dz*.41*side:f*(d-dz)),1.03,.065);
     }
     box(x,1.2,z,w,.13,d,ivory);
     box(x,1.33,z,w+.06,.035,d+.05,brass);
     box(x,1.366,z,w+.1,.065,d+.09,pale);
     box(x,1.43,z,w-.025,.055,d-.04,0xc49068);
     for(let j=0;j<Math.floor((a?w:d)/.093);j++){
       const t=j*.093-(a?w:d)/2+.05;
       box(x+(a?t:0),1.48,z+(a?0:t),a?.018:w-.02,.015,a?d-.02:.018,0xdeac83);
     }
   }
   hall(0,-2.085,7.92,.8);hall(-3.55,.15,.82,3.7);hall(3.55,-.75,.82,1.86);
   // Portico, projecting side chambers, stairs and a recessed gate.
   box(0,.035,-1.02,4.7,.47,1.84,ash);
   for(let i=0;i<10;i++)box(0,.035+i*.047,.934-i*.111,3.6-i*.052,.05,.118,i%2?pale:ivory);
   box(0,.5,-1.04,4.79,.084,1.94,pale);
   for(const s of [-1,1]){
     box(1.71*s,.58,-1.04,1.03,1.44,1.26,pale);
     box(1.71*s,2,-1.04,1.14,.12,1.33,ivory);
     box(1.71*s,2.12,-1.04,1.06,.086,1.27,brass);
     for(let j=-1;j<2;j++){
       const x=1.71*s+j*.236;
       box(x,1.35,-.401,.136,.377,.055,ash);
       box(x,1.376,-.38,.093,.316,.024,night?-1:0x544636);
       box(x,1.747,-.38,.165,.03,.046,brass);
     }
   }
   box(0,.58,-1.04,2.42,2.32,1.28,ivory);
   for(let j=0;j<13;j++)box(0,.67+j*.169,-.397,2.4,.009,.012,0xcdb290);
   for(const [w,h,z,col] of [[1.38,1.99,-.358,brass],[1.22,1.87,-.329,ash],[1.08,1.8,-.292,0x39211c],[.89,1.7,-.26,red]])box(0,.585,z,w,h,.064,col);
   for(let j=-5;j<=5;j++)box(.077*j,.596,-.223,.031,1.67,.02,j===0?0x48232a:0xbf4843);
   for(const y of [.65,.73,2.12,2.195])box(0,y,-.211,.89,.02,.02,brass);
   for(let i=-1;i<=1;i+=2){
     column(i*.895,.58,-.195,2.21,.126);
     box(i*1.14,.58,-.352,.08,2.21,.086,pale);
     for(let j=0;j<6;j++)bulb(i*.607,.78+j*.289,-.286,.035,.042,.024,brass);
   }
   for(const [y,w,h,c] of [[2.77,2.52,.1,brass],[2.87,2.65,.094,pale],[2.97,2.72,.07,ivory],[3.04,2.56,.075,brass]])box(0,y,-.94,w,h,1.78,c);
   for(let j=-9;j<=9;j++)round(j*.135,3.11,-.129,.052,.007,.123,brass,6);
   // Coin trays, pottery, baskets and folded linen awnings.
   if(scene!=='prayer')for(const [x,z] of [[-2.52,.58],[-2.15,1.65],[1.34,1.84],[2.67,.78]]){
     for(const u of [-.33,.33])for(const v of [-.14,.14])box(x+u,.035,z+v,.05,.34,.05,oak);
     box(x,.36,z,.83,.052,.39,oak);
     box(x-.17,.414,z,.33,.015,.32,red);
     for(let i=0;i<4;i++)round(x-.28+.128*i,.43,z+.064*sin(i*7),.051,.051,.01+.053*rand(),brass,10);
     jar(x+.248,.41,z,.074,0xbd6e42);
     jar(x+.46,.04,z+.1,.098,0xc98855);
     if(abs(x)>2.38){
       for(const s of [-1,1])box(x+.5*s,.035,z-.23,.036,1.05,.036,oak);
       grid(12,6,(u,v)=>[x+u-.5,1.1-.2*v-.09*sin(u*PI),z-.26+.57*v],(t,i)=>i%3?0xffdda3:0xa74d39);
     }
   }
   for(const s of [-1,1]){
     const x=2.985*s,z=1.718;
     round(x,.05,z,.061,.038,1,0x725440);
     round(x,1.02,z,.06,.154,.14,brass);
     round(x,1.15,z,.17,.16,.05,0xb37932);
     for(let j=0;j<5;j++)bulb(x+rand()*.12-.06,1.23,z+.09*rand(),.049,.135*rand()+.04,.05,night?-1:0xffae33);
   }
   markers=[[1.35,.51,1.94],[0,2.38,-.16],[-3.6,1.55,.27]].map(vertex);
 }
 function country(){
   const tones=[0x707c46,0x758148,0x8b8b45,0x566833,0x576a3d,0x919453,0x506334];
   function level(x,z){
     const peak=(p,q,w,h)=>exp(-((x-p)**2/w+(z-q)**2/h));
     const h=2.06*peak(-1.72,-.63,3.8,2.2)+1.2*peak(.6,-2.0,3.4,1.3)+.88*peak(-3.85,.3,1.3,1.45)
       +.49*peak(2.84,-1.69,1.6,1.5)-.085*z-.105*x-.078;
     const noise=.06*sin(4*x-2*z)+.045*sin(3*x+3*z)+.023*sin(9*x+z*2)+.018*cos(5*x-12*z);
     return h+noise*(.7+min(.9,max(0,h)))+.045*sin(x*2+z);
   }
   const edge=(t,r=1)=>[4.42*cos(t)*r,2.76*sin(t)*r];
   const N=216;
   // Concentric contours sample the same surface as the houses and olive groves.
   grid(N,116,(u,v)=>{
     const [x,z]=edge(u*PI*2,v),y=level(x,z);
     return [x,max(y,0),z,y];
   },([x,y,z,h])=>{
     const stone=abs(level(x+.08,z)-y)+abs(level(x,z+.08)-y);
     if(h<0)return paint(mix(rgb(0x76c4b8),rgb(0x1e6585),min(1,-h*2.7)),.92+.10*rand()+.04*sin(58*z+2*x));
     const grass=mix(rgb(0xc9ae67),rgb(0x9eae61),min(y,1));
     let c=mix(grass,rgb(0xb9966f),clamp((stone-.051)*14,0,1));
     if(h<.05)c=rgb(0xe5cc90);
     else if((y*6)%1<.14)c=paint(c,.90);
     return paint(c,.87+.19*rand()+.09*cos(7*x+z*2)*sin(3*z));
   });
   const layers=[[-.69,0x654425],[-.65,0xa76526],[-.61,0xffc963],[-.56,0x644024],[-.52,0xe8c584],[-.48,0x825c40],[-.36,0x976e4b],[-.28,0x79553e],[-.24,0xa47449],[-.13,0xbb8651],[-.07,0xe3bb74],[0,0xd7ae76]];
   grid(N,layers.length-1,(u,v,i,j)=>{
     const [x,z]=edge(u*PI*2,j===0?.97:j<4?.993:1);
     return [x,layers[j][0]+(j>5&&v<1?.022*sin(u*55):0),z];
   },(p,i,j)=>paint(rgb(layers[j][1]),.93+rand()*.1));
   grid(N,4,(u,v)=>{
     const [x,z]=edge(u*PI*2);
     return [x,v*max(0,level(x,z)),z];
   },(p,i,j)=>paint(rgb([0,0x9a6944,0xb28152,0xbd9861,0xc3ac6f][j]),.90+rand()*.13));
   // Light on the water, paths and terraces.
   for(let i=0;i<480;i++){
     const [x,z]=edge(rand()*PI*2,sqrt(rand())*.964);
     if(level(x,z)>-.034)continue;
     const w=.018+rand()*.134;
     tri(vertex([x-w,.007,z]),vertex([x+w,.007,z]),vertex([x,.008,z+.007+rand()*.015]),rand()<.4?0x9dd5cd:0x5ca7af);
   }
   function trail(path,w){
     let prev;
     for(let i=0;i<=140;i++){
       const t=i/140,[x,z]=path(t),y=level(x,z);
       if(y<=.02)break;
       const [p,q]=path(t+.002),s=w/hypot(p-x,q-z);
       const line=[-s,s].map(f=>{
         const a=x+(q-z)*f,b=z-(p-x)*f;
         return vertex([a,level(a,b)+.019,b]);
       });
       if(prev)quad(...prev,line[1],line[0],0xf5d598);
       prev=line;
     }
   }
   trail(t=>[-1.85+1.97*t+.45*sin(t*16),-.97+2*t+.16*cos(t*16)],.033);
   trail(t=>[-3.73+t*5.7,1.01-.99*t+.19*sin(7*t)],.039);
   for(let i=0;i<290;i++){
     const [x,z]=edge(rand()*PI*2,sqrt(rand())*.955),y=level(x,z);
     if(y<.055||x>.28&&z<.7||y>1.91||x>-.48&&y<.56)continue;
     if(i%5===0){
       const h=.14+.25*rand();
       bulb(x,y+h*.38,z,.055,h*.72,.055,0x334d35,6);
     }else{
       const r=.055+rand()*.09;
       box(x,y-.05,z,.032,.16,.03,0x614121);
       bulb(x,y+.105,z,r,r*1.03,r,tones[i%tones.length]);
       if(i%3===0)bulb(x+.058,y+.13,z+.036,r*.78,r*.78,r*.68,0x96a35b);
     }
   }
   for(let i=0;i<310;i++){
     const [x,z]=edge(rand()*PI*2,sqrt(rand())*.985),y=level(x,z),r=.018+rand()*.068;
     if(y>0&&(y>.84||y<.09))bulb(x,y,z,r,r*.75,r*.8,i%2?0xc7ab83:0xe4c993,5);
   }
   function house(x,z,s){
     const y=level(x,z);
     if(y<.035)return;
     const w=.24*s,d=.20*s,h=.16*s,t=y+h;
     box(x,y-.12,z,w,h+.12,d,0xe2bf8e);
     box(x,t,z,w+.02,.028,d+.02,0xffe6ba);
     box(x,t+.028,z,w-.027,.011,d-.027,0xc3a17d);
     box(x-.04,t-h*.72,z+d*.5,.04,h*.72,.012,0x67452b);
     for(const i of [1,2])box(x+.035*i,t-.065,z+d*.5,.021,.036,.014,night?-1:0x503626);
     if(rand()>.74)bulb(x,t+.035,z,.082,.078,.082,0xf4d8b0,10);
   }
   for(let j=0;j<4;j++)for(let i=0;i<6;i++)if(rand()>.17)house(.53+i*.335+.08*(j%2),-.92+j*.28-.08*i,.80+.36*rand());
   for(let i=0;i<7;i++)house(-3+i*.255,1.52+.08*sin(i),.72);
   for(let i=0;i<60;i++){
     const x=.4+rand()*2.9,z=-1.52+2.35*rand(),y=level(x,z);
     if(y>.01&&(x>2.32||z< -1.32||z>-.02))bulb(x,y+.1,z,.05,.22,.05,0x35513a);
   }
   function boat(x,z,s){
     const at=(u,v,w)=>vertex([x+s*u,s*v,z+s*w]);
     const m=at(.02,.53,0),b=at(.02,.11,0),l=at(-.25,.13,0),r=at(.192,.128,0),f=at(-.095,.252,.058);
     tri(m,f,l,0xffefcf);tri(l,f,b,0xeace9d);tri(b,f,m,0xffe5b7);tri(m,b,r,0xf9e3b4);
     box(x+.015*s,0,z,.016*s,.575*s,.016*s,0x614121);
     const ends=[at(-.33,.102,0),at(0,.08,.107),at(.3,.11,0),at(0,.08,-.107)];
     const low=at(0,-.076,0);
     ends.forEach((v,i)=>tri(low,v,ends[(i+1)%4],0x773f24));
     tri(at(-.02,.022,0),at(-.58,.019,.14),at(-.58,.019,-.14),0xafd9cb);
   }
   boat(1.33,1.26,1.12);boat(2.92,-.021,.76);boat(.31,2.15,.54);
   markers=[[-1.8,level(-1.8,-.81),-.81],[1.26,level(1.26,-.73)+.25,-.73],[.31,.16,2.15]].map(vertex);
 }
 function scrollMesh(){
   // A continuous roll with gilded mouldings, wound edges and a textured vellum face.
   const brass=0xd8a54e,wood=0x613720;
   function roller(x,r,z0,z1,col){
     grid(64,1,(u,v)=>[x+r*cos(2*PI*u),.29+r*sin(2*PI*u),z0+(z1-z0)*v],col);
   }
   for(const side of [-1,1]){
     const x=3.13*side;
     roller(x,.36,-1.89,1.89,0xe4b970);
     for(let k=0;k<8;k++)roller(x,.363,-1.82+k*.51,-1.81+k*.51,0xd6ac69);
     for(const sign of [-1,1]){
       const rings=[[1.89,.36,0xddb675],[1.895,.335,0x9a6236],[1.9,.31,0xffdf9f],[1.906,.266,0xb67840],[1.91,.198,0xebca8a],[1.917,.148,wood],[2.015,.145,wood],[2.04,.245,brass],[2.09,.255,brass],[2.12,.165,wood],[2.18,.19,0x774020],[2.22,.195,brass],[2.26,.152,wood],[2.39,.10,wood],[2.41,.138,brass],[2.47,.115,brass],[2.52,0,0xffdb73]];
       grid(48,rings.length-1,(u,v,i,j)=>[x+rings[j][1]*cos(2*PI*u),.29+rings[j][1]*sin(2*PI*u),rings[j][0]*sign],(_,i,j)=>rings[j][2]);
     }
   }
   grid(100,30,(u,v)=>{
     const x=(u-.5)*6.13,z=(v-.5)*3.76;
     const h=.026*sin(2*x+z)+.018*sin(z*1.6+1)+.35*exp(-7*(3.08-abs(x)));
     return [x,h,z+.013*sin(9*x)+.011*rand(),u,v];
   },null);
 }
 function paper(){
   const a=document.createElement('canvas'),w=a.width=1152,h=a.height=700,c=a.getContext('2d');
   const [lang,title,text,label,phrase]=getInk();
   const g=c.createLinearGradient(0,0,w,0);
   for(const [t,col] of [[0,'#805033'],[.11,'#ebc789'],[.29,'#f8e2b3'],[.77,'#f3d9a8'],[.90,'#d7ad71'],[1,'#75401e']])g.addColorStop(t,col);
   c.fillStyle=g;c.fillRect(0,0,w,h);
   let p=41;
   const noise=()=>((p=Math.imul(p,16807)>>>0)/4294967296);
   for(let i=0;i<15000;i++){
     c.fillStyle=noise()<.65?'#98704612':'#fff4c818';
     c.fillRect(noise()*w,noise()*h,noise()*48+1,noise()*2);
   }
   for(let i=0;i<210;i++){
     c.beginPath();c.fillStyle='#8c49150c';c.arc(noise()*w,noise()*h,noise()*40,0,7);c.fill();
   }
   c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#96542c';
   for(const n of [0,10]){c.lineWidth=n?1.8:4;c.strokeRect(137+n,45+n,w-274-2*n,h-90-2*n)}
   for(const x of [165,w-165])for(const y of [74,h-74]){
     c.save();c.translate(x,y);c.fillStyle='#a65825';
     for(let i=0;i<8;i++){c.rotate(PI/4);c.fillRect(-3,4,6,20)}c.restore();
   }
   c.fillStyle='#853e1d';c.font='600 35px CormorantGaramond,serif';c.fillText(title,w/2,135,720);
   for(const y of [211,476]){
     c.lineWidth=2;c.beginPath();c.moveTo(295,y);c.lineTo(w-295,y);c.stroke();
     c.save();c.translate(w/2,y);c.rotate(PI/4);c.fillRect(-10,-10,20,20);c.restore();
   }
   c.fillStyle='#462315';c.direction=lang==='he'?'rtl':'ltr';
   c.font='bold '+(lang==='he'?118:86)+'px "Times New Roman","DejaVu Serif",serif';
   // Wrap at a word boundary. Keep the chosen phrase on one line, including in RTL.
   const width=t=>c.measureText(t).width;
   const start=phrase?text.indexOf(phrase):-1;
   let lines=[text],best=width(text);
   if(best>980)for(let k=1;k<text.length-1;k++){
     if(text[k]!==' '||start>=0&&k>start&&k<start+phrase.length)continue;
     const a=text.slice(0,k),b=text.slice(k+1),limit=max(width(a),width(b));
     if(limit<best){best=limit;lines=[a,b]}
   }
   const scale=min(1,758/best,lines.length===2?(lang==='he'?.83:1):1);
   lines.forEach((s,i)=>{
     c.save();
     c.translate(w/2,lines.length===1?343:288+i*111);c.scale(scale,scale);
     const ix=phrase?s.indexOf(phrase):-1;
     if(ix>=0){
       const left=width(s.slice(0,ix))-width(s)/2,len=width(phrase);
       const x=lang==='he'?-left-len:left;
       c.fillStyle='#be6e2340';c.fillRect(x-4,-46,len+8,95);
       c.fillStyle='#943722';c.fillRect(x-4,51,len+8,4);
     }
     c.fillStyle='#462315';c.fillText(s,0,0);
     c.restore();
   });

   c.fillStyle='#873719';c.direction='ltr';c.font='600 42px CormorantGaramond,serif';
   c.fillText(label,w/2,553,740);
   return c.getImageData(0,0,w,h);
 }
 let points,shadow,lightXY,markers=[];
 const labels=[...host.querySelectorAll('[data-landmark]')];
 function project(yaw,tilt,w,h,scale){
   const a=cos(yaw),b=sin(yaw),c=cos(tilt),d=sin(tilt);
   const arr=new Float32Array(vtx.length*3);
   let l=Infinity,r=-Infinity,t=Infinity,bt=-Infinity;
   for(let k=0,j=0;k<vtx.length;k++,j+=3){
     const v=vtx[k],z=b*v[0]+a*v[2];
     const x=arr[j]=a*v[0]-b*v[2],y=arr[j+1]=d*z-c*v[1];arr[j+2]=c*z+d*v[1];
     l=min(l,x);r=max(r,x);t=min(t,y);bt=max(bt,y);
   }
   const s=min((w-6)/(r-l),(h-6)/(bt-t))*scale;
   for(let j=0;j<arr.length;j+=3){
     arr[j]=(arr[j]-(l+r)*.5)*s+w*.5;
     arr[j+1]=(arr[j+1]-(t+bt)*.5)*s+h*.5;
   }
   return arr;
 }
 const sw=temple?1100:816;
 function raster(arr,w,h,depth,pixels){
   depth.fill(-1000);
   const image=texture?.data;
   for(let q=0;q<faces.length;q++){
     const f=faces[q],i=f[0]*3,j=f[1]*3,k=f[2]*3,mat=f[3];
     const x0=arr[i],y0=arr[i+1],x1=arr[j],y1=arr[j+1],x2=arr[k],y2=arr[k+1];
     const l=max(0,Math.ceil(min(x0,x1,x2))),r=min(w-1,floor(max(x0,x1,x2)));
     const top=max(0,Math.ceil(min(y0,y1,y2))),bot=min(h-1,floor(max(y0,y1,y2)));
     if(l>r||top>bot)continue;
     const X=x1-x0,Y=y1-y0,U=x2-x0,V=y2-y0,D=X*V-Y*U;
     if(abs(D)<.00001)continue;
     const dx=V/D,dy=-U/D,ex=-Y/D,ey=X/D;
     const u=vtx[f[0]],v=vtx[f[1]],z=vtx[f[2]],a=lightXY;
     for(let y=top;y<=bot;y++){
       let s=(l-x0)*dx+(y-y0)*dy,t=(l-x0)*ex+(y-y0)*ey;
       for(let x=l;x<=r;x++,s+=dx,t+=ex){
         const m=1-s-t;if(m<-.00001||s<-.00001||t<-.00001)continue;
         const at=y*w+x,dep=m*arr[i+2]+s*arr[j+2]+t*arr[k+2];
         if(depth[at]>=dep)continue;
         depth[at]=dep;if(!pixels)continue;
         const ox=floor(m*a[i]+s*a[j]+t*a[k]+.5),oy=floor(m*a[i+1]+s*a[j+1]+t*a[k+1]+.5);
         const test=.032+m*a[i+2]+s*a[j+2]+t*a[k+2],idx=oy*sw+ox;
         const shade=f[5]?0:((shadow[idx]>test)*2+(shadow[idx+1]>test)+(shadow[idx-1]>test)+(shadow[idx+sw]>test)+(shadow[idx-sw]>test));
         let lum=1-shade*.052,red=mat[0],green=mat[1],blue=mat[2];
         if(f[4]){
           const xx=clamp(floor((m*u[3]+s*v[3]+t*z[3])*texture.width),0,texture.width-1);
           const yy=clamp(floor((m*u[4]+s*v[4]+t*z[4])*texture.height),0,texture.height-1);
           const off=(yy*texture.width+xx)*4;
           red*=image[off]/255;green*=image[off+1]/255;blue*=image[off+2]/255;
         }
         const ix=at*4;pixels[ix]=red*lum;pixels[ix+1]=green*lum;pixels[ix+2]=blue*lum;pixels[ix+3]=255;
       }
     }
   }
 }
 const baseYaw=scene==='prayer'?.54:scene?-.24:scroll?-.13:temple?-.43:.23,baseTilt=scene?(['bread','seven','twelve','baskets','shore','fire'].includes(scene)?.76:scene==='storm'?.63:.46):scroll?1.01:temple?.42:.49;
 let yaw=baseYaw,tilt=baseTilt,zoom=1,dirty=true;
 function draw(){
   frame=0;if(stopped||!canvas.isConnected||!canvas.clientWidth)return;
   const dark=document.documentElement.dataset.theme==='dark';
   if(night!==dark){
     seed=81231;night=dark;faces=[];vtx=[];
     if(scene&&!temple)Object.assign(canvas.dataset,stillLife(scene,{box,bulb,grid,paint,rand,rgb,night}));
     else if(scroll)scrollMesh();else if(temple)court();else country();
     lightXY=project(-1.058,.932,sw,sw,.98);
     shadow=new Float32Array(sw*sw);
     raster(lightXY,sw,sw,shadow,null);
     canvas.dataset.triangles=faces.length;
   }
   if(scroll&&dirty){texture=paper();dirty=false}
   const w=clamp(Math.round(canvas.clientWidth*(pointer?.low?1:2.35)),340,pointer?.low?590:1690);
   const h=Math.round(w*canvas.clientHeight/canvas.clientWidth);
   if(h<=0)return;
   canvas.width=w;canvas.height=h;
   points=project(yaw,tilt,w,h,zoom*.958);
   const image=out.createImageData(w,h);
   raster(points,w,h,new Float32Array(w*h),image.data);
   out.putImageData(image,0,0);
   const shown=[];
   labels.forEach((element,i)=>{
     const j=markers[i]*3,x=points[j]/w,y=points[j+1]/h;
     element.style.left=(100*x)+'%';element.style.top=(100*y)+'%';
     const close=shown.some(([u,v])=>abs(u-x)*canvas.clientWidth<72&&abs(v-y)*canvas.clientHeight<48);
     element.hidden=close||x*canvas.clientWidth<28||(1-x)*canvas.clientWidth<28||y<0||y>.98;
     element.classList.toggle('low',y<.22);
     if(!element.hidden)shown.push([x,y]);
   });
 }
 function renderView(){if(!frame&&!stopped)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(renderView);observer.observe(canvas);
 const mode=new MutationObserver(renderView);mode.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 const orbit=(a,t)=>{
   yaw=scroll?clamp(a,-.88,.88):a;
   tilt=clamp(t,scroll?.32:.14,1.43);renderView();
 };
 const actions={
   left:()=>orbit(yaw-.22,tilt),right:()=>orbit(yaw+.22,tilt),
   top:()=>orbit(yaw,tilt>1.25?baseTilt:1.4),
   plus:()=>{zoom=min(1.6,zoom+.2);renderView()},
   minus:()=>{zoom=max(.65,zoom-.2);renderView()},
   reset:()=>{zoom=1;orbit(baseYaw,baseTilt)}
 };
 for(const b of host.querySelectorAll('[data-orbit]'))b.onclick=actions[b.dataset.orbit];
 canvas.onkeydown=ev=>{
   const fn={ArrowLeft:actions.left,ArrowRight:actions.right,ArrowUp:()=>orbit(yaw,tilt+.14),ArrowDown:()=>orbit(yaw,tilt-.14),Home:actions.reset,'+':actions.plus,'-':actions.minus}[ev.key];
   if(fn){ev.preventDefault();fn()}
 };
 canvas.onpointerdown=ev=>{
   if(ev.button!==0||pointer)return;
   pointer={id:ev.pointerId,x:ev.clientX,y:ev.clientY,yaw,tilt,low:true};
   canvas.setPointerCapture(ev.pointerId);
 };
 canvas.onpointermove=ev=>{
   if(pointer?.id!==ev.pointerId)return;
   orbit(pointer.yaw-(ev.clientX-pointer.x)*.007,pointer.tilt+(ev.clientY-pointer.y)*.006);
 };
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=ev=>{
   if(pointer?.id===ev.pointerId){pointer=null;renderView()}
 };
 document.fonts.ready.then(()=>{dirty=true;renderView()});
 renderView();
 return Object.assign(()=>{stopped=true;observer.disconnect();mode.disconnect();cancelAnimationFrame(frame)},{ink(){dirty=true;renderView()}});
}
