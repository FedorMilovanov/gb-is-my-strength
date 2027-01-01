// Mesh studies for observation and recall. Object counts are tied to the selected passage.
// Local coordinates are shared with the relief renderer, including lighting and shadows.
function stillLife(scene,{box,bulb,grid,paint,rand,rgb,night}){
 const {PI,cos,sin,abs,pow,max,sqrt}=Math,tau=2*PI;
 const counts={loaves:0,fish:0,baskets:0};
 const wood=0xb27645,gold=0xf0b95c,sand=0xe6ca96,brick=0xa23824,olive=0x5c7844,teal=0x247070;
 const mul=(c,k)=>paint(rgb(c),k);
 const ring=(x,y,z,rx,rz,r,c,n=52)=>grid(n,6,(u,v)=>{
   const a=tau*u,b=tau*v;return [x+cos(a)*(rx+r*cos(b)),y+r*sin(b),z+sin(a)*(rz+r*cos(b))];
 },c);
 function lathe(x,y,z,rx,rz,profile,col,n=48){
   grid(n,profile.length-1,(u,v,i,j)=>{
     const [w,h]=profile[j];return [x+rx*w*cos(u*tau),y+h,z+rz*w*sin(u*tau)];
   },typeof col==='function'?col:(_,i,j)=>Array.isArray(col)?col[j-1]:col);
 }
 function dais(w,d,top=0xdda966){
   lathe(0,0,0,w,d,[[.001,-.39],[.97,-.39],[1,-.33],[1,-.28],[.98,-.23],[.98,-.14],[1,-.11],[1,-.04],[.99,0],[.001,0]],
    [wood,0x6a3d25,gold,0x754427,wood,0x884620,gold,0xf1c277,top],88);
   ring(0,0,0,w-.17,d-.17,.018,0x9e6d3e,86);
 }
 function loaf(x,y,z,r,angle){
   counts.loaves++;
   const f=.82,co=cos(angle),si=sin(angle);
   const p=(a,b,h)=>[x+r*(a*co-b*si),y+r*h,z+r*(b*co+a*si)];
   const top=(a,b)=>.19+.23*sqrt(max(0,1-a*a-b*b/(f*f)));
   grid(44,14,(u,v)=>{
     const a=tau*u,t=v*PI-PI/2,s=cos(t)*(1+.018*cos(7*a)+.02*sin(5*a));
     return p(s*cos(a),f*s*sin(a),.19+.23*sin(t)+.01*cos(6*a)*s);
   },(_,i,j)=>mul(j<8?0xb0612d:j<10?0xe48a36:j<13?0xf9b34e:0xf0a149,.91+.16*rand()));
   for(const a of [-.47,-.02,.43]){
     grid(15,4,(u,v)=>{
       const b=(u-.5)*1.12,h=sin(PI*u),s=a+b*.24+h*(v-.5)*.136;
       return p(s,b,top(s,b)+.013+h*(v<.5?.046:.025));
     },(_,i,j)=>[0xffd998,0xa04d22,0xc96b2c,0xffd483][j-1]);
   }
   for(let j=0;j<39;j++){
     let a=(rand()-.5)*1.7,b=(rand()-.5)*1.29;
     if(a*a+b*b/(f*f)<.74)bulb(...p(a,b,top(a,b)+.009),.021*r,.011*r,.034*r,j%4?0xffde90:0xbd622b,4);
   }
 }
 function fish(x,y,z,s,angle){
   counts.fish++;
   const co=cos(angle),si=sin(angle);
   const pt=(a,b,c)=>[x+s*(a*co-c*si),y+b*s,z+s*(c*co+a*si)];
   function size(u){return pow(max(0,sin(u*PI)),.66)*(1.23-.63*u)+.09}
   grid(40,26,(u,v)=>{
     const h=size(u);
     return pt(u*2.7-1.42,.235+.205*sin(v*tau)*h,.404*h*cos(v*tau));
   },(_,i,j)=>{
     const shade=cos((j-.5)/26*tau);
     return mul(i===10||j===7?0xcca466:shade<-.65?0x236074:shade<-.1?0x4b94a1:shade<.54?0xb4d8d2:0xffe6be,1+((i%3+j%2)%3)*.035-.05*rand());
   });
   for(const m of [-1,1]){
     grid(10,8,(u,v)=>pt(1.17+u*(.42+.37*v),.24+.05*u*sin(v*PI),m*(.044+.45*u)*v),(_,i,j)=>j%2?0xa35032:0xdb8140);
     grid(6,5,(u,v)=>pt(-.33+.65*u+.18*v,.30-.16*v,m*(.33+.31*v*u)),(_,i,j)=>j%2?0xdd8847:0x9e5534);
   }
   for(let j=0;j<5;j++)for(let i=0;i<13;i++){
     const a=.31+i*.041+j%2*.02,b=1+(j-2)*.34;
     const h=size(a);
     bulb(...pt(a*2.7-1.42,.235+.209*sin(b)*h,.405*h*cos(b)),.023*s,.009*s,.015*s,0xfbf7ca,4);
   }
   for(const [a,b,c] of [[.408,.101,0xfabb45],[.429,.072,0x132732],[.453,.029,0xfffed3]])bulb(...pt(-1.045,a,-.095),b*s,.026*s,b*s,c,12);
 }
 function cloth(){
   const p=(u,v)=>[-3.72+7.3*u,.038+.015*sin(v*29+u*5)+.01*cos(u*26),-1.85+v*3.76];
   grid(31,40,p,(_,i,j)=>[2,4,5,36,37,39].includes(j)?brick:[3,38].includes(j)?0xffc14b:mul(0xf7deab,.98+.04*rand()));
   for(let i=0;i<39;i++)for(const x of [-3.8,3.66])box(x,.017,-1.8+i*.095,.18,.019,.027,i%3?0xffeac3:brick);
 }
 function basket(x,z,r){
   counts.baskets++;
   const n=32;
   grid(n,13,(u,v,i,j)=>{
     const a=u*tau,w=r*(.66+.34*pow(v,.64)+.031*sin((i+j)*PI/2));
     return [x+cos(a)*w,v*r*1.14,z+sin(a)*w];
   },(_,i,j)=>mul(j===5||j===6?brick:(i+2*j)%4<2?0xcb8436:0xfbc573,.9+.14*rand()));
   lathe(x,0,z,r,r,[[1,1.14*r],[.01,1.08*r]],0x754728,n);
   ring(x,1.14*r,z,r,r,.062*r,0xffc965,28);
   for(let j=0;j<6;j++){
     const a=j*2.4,h=j<5?.53:.1;
     bulb(x+h*cos(a)*r,(j<5?1.19:1.4)*r,z+h*sin(a)*r,.39*r,.25*r,.34*r,j%2?0xffcd6a:0xe8933a,6);
   }
 }
 function meal(){
   const twelve=scene==='twelve',seven=scene==='seven';
   dais(5.35,3.14);if(!twelve)cloth();
   if(twelve||scene==='baskets'){
     [twelve?4:3,twelve?4:4,twelve?4:0].forEach((n,j)=>{
       for(let i=0;i<n;i++)basket((i-(n-1)/2)*(twelve?1.98:2.08)+(j===1?.37:-.18),twelve?(j-1)*1.62:(j-.5)*1.96,twelve?.71:.89);
     });
   }else if(seven){
     for(let i=0;i<7;i++)loaf((i<4?i-1.5:i-5)*1.91,.067,i<4?-.85:.83,.928,.3*sin(i));
   }else{
     for(let i=0;i<5;i++)loaf((i<3?i-1:i-3.5)*1.7-1.03,.095,i<3?-.79:.72,.86,i*.65-.23);
     fish(1.72,.1,.18,1.1,-1.34);fish(2.96,.1,-.04,1.06,-1.4);
   }
 }
 function fire(){
   const shore=scene==='shore';
   dais(4.6,2.85,shore?0xd4ad79:0x897c70);
   if(!shore){
     for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
       if(Math.hypot(i/2.5,j/2.5)>.96)continue;
       box(i*1.42,.001,j*.87,1.39,.06,.837,mul(0xa58f7c,.89+.18*rand()));
     }
   }
   const x=shore?-.97:0;
   lathe(x,0,0,1.98,1.69,[[1,.12],[.001,.13]],0x512d23);
   for(let j=0;j<19;j++){
     const a=j*tau/19;
     bulb(x+2.29*cos(a),.27,1.88*sin(a),.47,.36+rand()*.19,.43,mul(shore?0xc1ac8d:0x85705e,.75+.33*rand()),8);
   }
   for(let j=0;j<123;j++){
     const a=j*2.4,h=sqrt(rand());
     const xx=x+1.83*cos(a)*h,zz=1.48*sin(a)*h,yy=.23+.28*(1-h)+rand()*.24;
     bulb(xx,yy,zz,.23,.2,.24,[0x251d1b,0x311e20,0x601f11,0xdf4114,0xff7c1d][j%5],7);
     if(j%3===0)bulb(xx,yy+.15,zz,.14,.08,.08,-1,6);
   }
   if(shore){
     fish(x-.07,.77,0,1.14,-.27);
     loaf(2.49,.082,.14,1.13,-.34);
   }else for(let j=0;j<16;j++){
     const x0=rand()*2.2-1.1,z0=rand()*1.7-.85,h=.46+rand()*.67;
     grid(9,8,(u,v)=>[x0+.2*sin(v*4)+.27*(1-v)*cos(tau*u),.6+v*h,z0+.24*(1-v)*sin(tau*u)],(_,i,j)=>j>6?-1:j>3?0xffac20:0xe7440b);
   }
 }

 function lamp(){
   dais(4.2,2.1,0x965827);
   if(scene==='path'){
     for(let j=0;j<7;j++){
       const x=3.59+.87*j,z=.46+1.01*sin(j*.92),c=mul(0xffdf8b,1.12-j*.082);
       lathe(x,-.29,z,.72,.57,[[.8,0],[1,.15],[.94,.27],[.001,.3]],[wood,0xb88b60,c],8);
     }
   }
   const v=0xb45527;
   lathe(0,.01,0,2.05,1.52,[[.5,0],[.7,.14],[.99,.53],[1,.68],[.93,.89],[.72,1.07],[.46,1.13],[.38,1.22],[.31,1.21],[.29,.93],[.001,.9]],
     [v,0xe38343,0x9c461d,0xf5a458,0xfcc078,0xdd7337,0xffb05f,0x923c1d,0x6a2b17,0x402c16],72);
   for(const a of [.51,.65,.79]){
     ring(0,a<.6?1.13:a<.7?1.1:1,0,2.05*a,1.52*a,.036,0x923d1a);
   }
   for(let j=0;j<52;j++){
     let a=tau*j/52;
     bulb(1.76*cos(a),.966,1.305*sin(a),.08,.085,.081,0xffca77,8);
   }
   grid(44,14,(u,t)=>{
     const a=tau*u,b=tau*t;
     return [-2.27+(.61+.156*cos(b))*cos(a),.91+(.61+.15*cos(b))*sin(a),.18*sin(b)];
   },0xd6743a);
   grid(26,20,(u,t)=>[1.21+1.97*t,.64+.35*t+(.49-t*.21)*sin(tau*u),(.93-.52*t)*cos(tau*u)],0xe38542);
   lathe(3.12,.66,0,.446,.423,[[1,0],[.98,.49],[.68,.7],[.42,.71],[.36,.44],[0,.44]],[v,0xe7833a,0xffbc66,0x85341d,0x241413]);
   bulb(3.11,1.38,0,.125,.23,.118,0x45201b,12);
   grid(24,18,(u,t)=>{
     const w=pow(sin(PI*t),.55)*(.42-.32*t);
     return [3.1+w*cos(u*tau)-.48*t*t,1.49+1.66*t,w*sin(u*tau)];
   },(_,i,j)=>j>13?0xeb6a16:j<4?0xff9016:-1);
 }
 function tree(){
   const dry=scene==='worm';
   dais(4.8,2.55,0xd1a265);
   for(let i=0;i<34;i++){
     const a=i*2.4,r=sqrt(rand());
     bulb(3.9*r*cos(a),.044,2*r*sin(a),.15+rand()*.32,.075,.22,mul(sand,.76+rand()*.33),7);
   }
   for(let i=0;i<7;i++){
     const tx=-3.43+i*.51,tz=-.8+rand()*.53,ty=.42+rand()*.52;
     box(tx,0,tz,.49,ty,.57,sand);
     box(tx,ty,tz,.52,.06,.6,wood);
     box(tx,.018,tz+.29,.11,.29,.02,0x5e493a);
   }
   for(let j=0;j<2;j++)box(-3.64+3.45*j,0,-.8,.56,1.32,.68,wood);
   grid(18,18,(u,t)=>[1+.32*sin(t*4)+(.16-.1*t)*cos(u*tau),3.1*t,(.16-.1*t)*sin(u*tau)],dry?wood:olive);
   for(let i=0;i<29;i++){
     let a=i*2.4,r=1.16+rand()*1.14,b=cos(a),c=sin(a);
     let x=.79+r*b,z=r*c,h=3.12-.2*r+rand()*.46;
     const drop=dry?1.05:0;
     grid(7,6,(u,t)=>[.82+t*(x-.82)+.051*cos(u*tau),2.85+t*(h-2.85)+.21*sin(t*PI)-t*t*drop,z*t+.051*sin(u*tau)],olive);
     grid(9,8,(u,t)=>{
       let w=(t-.5)*sin(u*PI)*(dry?.38:1.04);
       return [x+b*u*.88-c*w,h+.27*sin(PI*u)-u*u*.33-abs(w)*.36-drop*(1+u*.48),z+c*u*.88+b*w];
     },(_,j,k)=>mul(dry?0xb57b34:(k<5?0x719437:0x9fa83c),.79+i%6*.056));
   }
   if(dry)for(let i=0;i<15;i++)bulb(1.26+i*.125,.124+.06*sin(i*.49),.42+.18*cos(i*.53),.11,.107,.099,brick,9);
 }
 function houses(){
   const flood=scene==='flood';
   dais(5.3,2.9,0x4c929a);
   for(let k=0;k<2;k++){
     const x=k?2.36:-2.36;
     const c=k?0xeabe78:0x82766c;
     lathe(x,.04,0,2.16,1.95,[[1,0],[.92,.55],[.75,.95],[.001,.95]],c);
     for(let j=0;j<24;j++){
       const a=tau*j/24;
       bulb(x+1.92*cos(a),.44,1.71*sin(a),.37,.37+.22*rand(),.35,mul(c,.91+.19*rand()),7);
     }
     if(flood&&k){
       for(let j=0;j<28;j++)box(x+(rand()-.5)*2.53,1,rand()*1.9-.94,.46,.24+rand()*.45,.45,j%3?sand:wood);
       continue;
     }
     box(x,.98,0,2.06,1.71,1.72,sand);
     box(x,2.67,0,2.29,.15,1.97,wood);
     box(x,2.82,0,2.23,.14,1.95,0xffe6bc);
     for(let i=0;i<10;i++)box(x-1+i*.22,2.57,.96,.095,.113,.2,0x6b391c);
     box(x-.36,1,.87,.64,1.16,.02,0x4d3023);
     box(x-.36,2.16,.93,.8,.14,.16,wood);
     box(x+.49,1.72,.87,.43,.48,.06,teal);
     box(x+.49,1.7,.93,.59,.07,.17,0xffedc4);
     for(let m of [-1,1])box(x+m*1.03,1.74,0,.05,.54,.49,teal);
   }
   if(flood)lathe(0,.01,0,5.08,2.77,[[1,0],[.96,.68],[.001,.68]],0x27819a,96);
   if(flood)for(let j=0;j<16;j++){
     const v=j/15;
     grid(40,5,(u,t)=>{
       const z=(v-.5)*4.84+.32*t,x=(u-.5)*8.55*sqrt(max(.01,1-z*z/8.1));
       return [x,.686+.04*sin(x*3+v)+.072*t,z];
     },(_,i,k)=>k===5&&i%8<5?0xc2ece9:0x329bad);
   }
 }
 if(['bread','seven','twelve','baskets'].includes(scene))meal();
 else if(['fire','shore'].includes(scene))fire();
 else if(scene==='lamp'||scene==='path')lamp();
 else if(['tree','worm'].includes(scene))tree();
 else if(['rock','flood'].includes(scene))houses();
 else return maritimeStudy(scene,{dais,lathe,grid,box,bulb,rand,rgb,paint,ring,night});
 return counts;
}
