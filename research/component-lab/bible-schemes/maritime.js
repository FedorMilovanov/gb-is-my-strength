// Illustrative objects only. The counted catch lives in the separate, exact SVG.
function maritimeStudy(scene,{dais,lathe,grid,bulb,rand,rgb,paint,ring}){
 const {PI,sin,cos,hypot,abs,max,min}=Math,T=2*PI;
 const tone=(n,k)=>paint(rgb(n),k);
 const spar=0x9a4a24,rope=0xffce84,brass=0xf5b452,tar=0x512c23;
 if(scene==='stoneware'||scene==='brim'){
   const full=scene==='brim';
   dais(5.15,3.04,0xc08651);
   // Turned limestone, recessed mouth, rolled lip, two vertical handles.
   const profile=[[.01,0],[.65,0],[.69,.06],[.69,.14],[.73,.19],[.88,.5],[.98,1.26],[1,1.85],[.99,2.1],[.96,2.22],[.79,2.49],[.68,2.53],[.68,2.60],[.78,2.65],[.78,2.74],[.74,2.79],[.61,2.79],[.6,2.72],[.59,2.6],[.85,2.2],[.86,1.4],[.59,.18],[.002,.18]];
   for(let i=0;i<6;i++){
     const x=(i%3-1)*2.54+(i<3?.24:-.24),z=i<3?-1.08:1.04,y=0;
     const col=[0xffedc4,0xeed4b2,0xf5e2c6][i%3];
     lathe(x,y,z,.94,.94,profile,(_,k,j)=>tone(j>17?0x92725a:j===12||j===3?0xbc8f68:col,.925+.12*rand()),40);
     for(const h of [2.05,2.16])ring(x,h,z,.936,.936,.018,0xc6986c,36);
     for(const sign of [-1,1])grid(16,7,(u,v)=>{
       const a=T*v,t=PI*u;
       return [x+sign*(.88+.23*sin(t)+.083*cos(a)),1.92+.37*cos(t),z+.115*sin(a)];
     },col);
     if(full){
       lathe(x,2.755,z,.58,.58,[[.001,0],[.78,.008],[1,0]],[0x3e97a1,0x77c6b8],40);
       grid(22,1,(u,v)=>[x+(.36+.042*v)*cos(3+u*1.84),2.77,z+(.38+.03*v)*sin(3+u*1.84)],0xe5f9ec);
     }
   }
   return {jars:6,filled:full?6:0};
 }
 if(!['storm','nightsea','deep','net'].includes(scene))throw Error('Unknown study scene');
 const rough=scene==='storm',late=scene==='nightsea',two=scene==='deep',haul=scene==='net'||two;
 const W=5.55,D=3.08;
 dais(W,D,0x18546a);
 const wave=(x,z)=>sin(2.4*x+3*z)+.61*sin(4*z-3.1*x)+.27*cos(8.7*z+x);
 const sea=(x,z)=>.075+(.12+(rough?.184:late?.094:.026))*(1.9+wave(x,z))*min(1,max(0,3.6*(1-hypot(x/W,z/D))));
 const water=rough?0x135c78:late?0x13486a:0x1e8e9b;
 grid(108,34,(u,v)=>{
   const x=W*v*cos(T*u)*.99,z=D*v*sin(T*u)*.99;
   return [x,sea(x,z),z];
 },([x,y,z],i,j)=>{
   const t=wave(x,z);
   return tone(t>1.49&&rand()<.65?0xe0f3db:t>.96?late?0x528599:0x63c7c0:water,.95+.12*t+rand()*.12+(j>=30?.16:0));
 });
 for(let i=0;i<94;i++){
   const a=rand()*T,d=.2+.68*rand(),x=d*W*cos(a),z=d*D*sin(a),width=.07+rand()*.44;
   grid(4,1,(u,v)=>{
     const X=x+(u-.5)*width,Z=z-.24*u*width+v*sin(PI*u)*.049;
     return [X,sea(X,Z)+.029,Z];
   },i%4?0xadf1df:0xffe6a8);
 }
 function tube(a,b,r,color,r2=r,sides=6){
   const [x,y,z]=b.map((t,i)=>t-a[i]),l=hypot(x,y,z),k=hypot(x,z);
   if(l<1e-6)return;
   const C=k?x/k:1,S=k?z/k:0;
   grid(sides,1,(u,v)=>{
     const d=v?r2:r,cc=d*cos(u*T),ss=d*sin(u*T);
     return [a[0]+x*v-S*cc-C*ss*y/l,a[1]+y*v+ss*k/l,a[2]+z*v+C*cc-S*ss*y/l];
   },color);
 }
 function vessel(cx,cz,s,angle,sail,bed=false){
   const pitch=rough?.114:late?-.07:0;
   const p=(x,y,z)=>[cx+s*(cos(angle)*x-sin(angle)*z),.19+(rough?.3:late?.13:0)+s*(y+pitch*x),cz+s*(sin(angle)*x+cos(angle)*z)];
   const rod=(a,b,r,c,q=r)=>tube(p(...a),p(...b),s*r,c,s*q);
   const edge=(t,h,side)=>[t*(2.88+.38*h),.1+.92*h+(.21+.26*h)*t**4,side*(.56+.47*Math.sqrt(h))*(1-abs(t)**2.48)];
   for(const side of [-1,1]){
     for(let band=0;band<6;band++){
       const col=[0x6a2c20,0x904125,0xb06430,0xd38748,0xb25830,0xf6c574][band];
       grid(32,2,(u,v)=>p(...edge(2*u-1,(band+v*.94)/6,side)),(_,i,j)=>tone(j===1?col:band===5?0x994825:col,.86+rand()*.23));
     }
     grid(32,1,(u,v)=>p(...edge(2*u-1,1,side*(1-.13*v))),spar);
     for(const t of [-.85,-.65,-.42,-.19,.06,.29,.51,.71,.86]){
       rod(edge(t,0,side),edge(t,1.03,side*.95),.038,tar);
       bulb(...p(...edge(t,.83,side*1.012)),s*.032,s*.032,s*.031,brass,5);
     }
     rod([side*2.83,.18,0],[side*3.32,1.67,0],.115,spar,.071);
     rod([side*3.29,1.59,0],[side*3.33,1.71,0],.086,brass);
     if(!two){
       for(const x of [-1.23,.54]){
         rod([x,.96,.53*side],[x-.85,.08,side*1.95],.044,rope);
         rod([x-.85,.08,side*1.95],[x-.99,.014,side*2.18],.095,spar,.11);
       }
     }
   }
   grid(26,1,(u,v)=>p(...edge(u*2-1,.16,2*v-1)),0x693626);
   for(const x of [-.75,-.42,-.04,.36,.68]){
     grid(2,1,(u,v)=>p(...edge(x+(u-.5)*.117,.81,2*v-1)),(t,i)=>i===1?0xc87535:0xe69651);
   }
   if(bed){
     bulb(...p(-2.2,1.18,.04),.56,.3,.52,0xc2341e,12);
     for(const z of [-.26,.24])rod([-2.63,1.33,z],[-1.85,1.33,z],.024,rope);
   }
   for(let k=0;k<4;k++)ring(...p(1.48,.91+.041*k,.14),.3*s,.27*s,.023*s,rope,18);
   if(!sail)return;
   const mast=late?2.45:3.26;
   rod([0,.12,0],[0,mast+.18,0],.084,tar,.052);
   rod([-2.08,mast-.19,-.12],[2.08,mast+.14,-.12],.049,spar);
   for(const sign of [-1,1]){
     rod([0,mast+.1,0],[3.16*sign,1.52,0],.015,rope);
     rod([0,mast+.1,0],[.36,1.08,.94*sign],.015,rope);
     rod([1.98*sign,mast-.04+.16*sign,-.12],[2.46*sign,1.24,.42],.013,rope);
   }
   grid(38,17,(u,v)=>{
     const x=u*2-1;
     const drop=late?.27:rough?.83:1.49;
     return p(x*(1.95-.17*v),mast-.09+.16*x-v*(drop+.18*(1-x*x))+.06*sin(22*u)*v,
      .075+.36*sin(v*PI)*(1-.68*x*x)+.048*sin(40*u));
   },(_,i,j)=>j===1||j===16?0x9f351e:i===4||i===35?0xb54b26:i%4===0?0xe0b57c:0xffe8b3);
   for(const x of [-1.85,-1.03,-.23,.56,1.43,1.84])rod([x,mast+.06+x*.08,-.13],[x,mast-.23+x*.08,.17],.025,tar);
 }
 if(two){vessel(-1.88,-.84,.93,.13,true);vessel(2.09,.92,.86,-.46,false)}
 else vessel(late?-1.38:-.13,haul?-.57:0,late?1.03:1.21,rough?-.12:.12,true,rough);
 if(late){
   for(let i=0;i<25;i++){
     const x=2.88+rand()*2.02,z=(rand()-.5)*2.18;
     bulb(x,.24,z,.34+rand()*.42,.36+1.58*sin((x-2.85)*1.22)*rand(),.32+rand()*.31,i%3?0x916b53:0xcf9863,7);
   }
 }
 if(haul){
   const pos=(u,v)=>[(two?-.78:.12)+(u-.5)*(3.2+1.1*v),.58+.29*(1-v)+.23*sin(T*u)+.1*sin(PI*v),.23+1.94*v+.26*sin(PI*u)];
   for(let i=0;i<18;i++)for(let j=0;j<7;j++){
     if(two&&i>8&&i<12&&j>1&&j<5)continue;
     const a=pos(i/18,j/7),b=pos((i+1)/18,j/7),c=pos(i/18,(j+1)/7);
     tube(a,b,.012,rope,.012,4);tube(a,c,.012,rope,.012,4);
     if(j===6){
       tube(c,pos((i+1)/18,1),.027,rope);
       if(i%2===0)bulb(...c,.092,.074,.083,0xffac49,5);
     }
     if(i===17)tube(b,pos(1,(j+1)/7),.02,rope);
   }
 }
 return {boats:two?2:1};
}
