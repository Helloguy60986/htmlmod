// GMod-style walking: brush + displacement collision, Source player movement, health.
const Walk=(()=>{
const TICK=1/66,EPS=1/32,CELL=256,MASK=0x1400B,WATER=0x20,GRAV=600,STEP=18;
let grid,water,spawnFeet,stamp=0;const dyn=[];
let waterJump=0,jumpOut=[0,0];
let p=[0,0,0],vel=[0,0,0],prev=[0,0,0],ground=false,ducked=false,eyeH=64,health=100,acc=0,jumpHeld=false,deadTime=0;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cells=(min,max,fn)=>{for(let x=Math.floor(min[0]/CELL);x<=Math.floor(max[0]/CELL);x++)for(let y=Math.floor(min[1]/CELL);y<=Math.floor(max[1]/CELL);y++)fn(x*4096+y);};
function add(s){cells(s.min,s.max,k=>{if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);});}
function load(m){
 const d=new DataView(m.buf),lump=i=>({o:d.getInt32(8+i*16,true),n:d.getInt32(12+i*16,true)});
 const i32=o=>d.getInt32(o,true),u16=o=>d.getUint16(o,true),f=o=>d.getFloat32(o,true);
 const PL=lump(1),N=lump(5),LF=lump(10),M=lump(14),LB=lump(17),BR=lump(18),BS=lump(19);
 const size=i32(8+10*16+8)===0?56:32;
 grid=new Map();water=[];
 const model=(id,off,isWater)=>{
  const found=new Set(),stack=[i32(M.o+id*48+36)];
  while(stack.length){const n=stack.pop();
   if(n<0){const o=LF.o+(-1-n)*size,first=u16(o+24),num=u16(o+26);for(let k=0;k<num;k++)found.add(u16(LB.o+(first+k)*2));}
   else stack.push(i32(N.o+n*32+4),i32(N.o+n*32+8));}
  for(const b of found){
   const o=BR.o+b*12,first=i32(o),num=i32(o+4),c=i32(o+8),planes=[],min=[-16384,-16384,-16384],max=[16384,16384,16384];
   const wet=isWater||!!(c&WATER);
   if(!wet&&!(c&MASK))continue;
   for(let k=0;k<num;k++){const q=PL.o+u16(BS.o+(first+k)*8)*20,n=[f(q),f(q+4),f(q+8)],dist=f(q+12)+dot(n,off);
    planes.push([n[0],n[1],n[2],dist]);
    for(let a=0;a<3;a++){if(n[a]>.999)max[a]=dist;if(n[a]<-.999)min[a]=-dist;}}
   const s={planes,min,max,tri:false,stamp:0};
   if(wet)water.push(s);else add(s);}
 };
 model(0,[0,0,0],false);
 for(const e of m.ents){
  const c=e.classname||'';
  if(!e.model||e.model[0]!=='*'||!c.startsWith('func_'))continue;
  if(/illusionary|dust|precipitation|smokevolume|areaportal|occluder|buyzone|bomb|ladder/.test(c)||(c==='func_brush'&&e.Solidity==='1'))continue;
  model(+e.model.slice(1),(e.origin||'0 0 0').trim().split(/\s+/).map(Number),c.startsWith('func_water'));
 }
 // displacement terrain: each triangle becomes a thin convex solid
 const axes=[[1,0,0],[0,1,0],[0,0,1]];
 for(const [a,b,c] of m.dispTris){
  let n=cross(sub(b,a),sub(c,a));const len=Math.hypot(...n);if(len<1e-4)continue;
  n=n.map(v=>v/len*(n[2]<0?-1:1));
  const verts=[a,b,c,...[a,b,c].map(v=>sub(v,[n[0]*2,n[1]*2,n[2]*2]))];
  const edges=[sub(b,a),sub(c,b),sub(a,c),n],normals=[n,...axes];
  for(const e of edges){for(const x of axes)normals.push(cross(e,x));if(e!==n)normals.push(cross(e,n));}
  const planes=[];
  for(const raw of normals){const l=Math.hypot(...raw);if(l<1e-4)continue;
   for(const s of [1,-1]){const q=raw.map(v=>v/l*s);planes.push([q[0],q[1],q[2],Math.max(...verts.map(v=>dot(q,v)))]);}}
  add({planes,tri:true,stamp:0,min:[0,1,2].map(k=>Math.min(...verts.map(v=>v[k]))),max:[0,1,2].map(k=>Math.max(...verts.map(v=>v[k])))});
 }
 spawnFeet=[m.spawn[0],m.spawn[1],m.spawn[2]-64+1];
}
const height=()=>ducked?36:72;
// sweep the player box from feet position a to b
function trace(a,b,h=height(),w=16,wy=w,skip){
 const ext=[w,wy,h/2],s=[a[0],a[1],a[2]+h/2],e=[b[0],b[1],b[2]+h/2];
 const min=[0,1,2].map(k=>Math.min(s[k],e[k])-ext[k]-1),max=[0,1,2].map(k=>Math.max(s[k],e[k])+ext[k]+1);
 let frac=1,normal=null,solid=false;stamp++;
 let once=true;const dl=skip==='all'?[]:dyn.filter(d=>d.owner!==skip&&!(skip===undefined&&d.ghost)&&!skip?.nocollide?.has(d.owner));
 cells(min,max,key=>{const lst=once?(once=false,(grid.get(key)||[]).concat(dl)):grid.get(key)||[];for(const br of lst){
  if(br.stamp===stamp)continue;br.stamp=stamp;
  if(br.min[0]>max[0]||br.max[0]<min[0]||br.min[1]>max[1]||br.max[1]<min[1]||br.min[2]>max[2]||br.max[2]<min[2])continue;
  let enter=-1,leave=1,out=false,hit=null,miss=false;
  for(const q of br.planes){
   const dist=q[3]+Math.abs(q[0])*ext[0]+Math.abs(q[1])*ext[1]+Math.abs(q[2])*ext[2];
   const d1=dot(q,s)-dist,d2=dot(q,e)-dist;
   if(d1>0){out=true;if(d2>=EPS||d2>=d1){miss=true;break;}}
   if(d1<=0&&d2<=0)continue;
   if(d1>d2){const t=(d1-EPS)/(d1-d2);if(t>enter){enter=t;hit=q;}}
   else leave=Math.min(leave,(d1+EPS)/(d1-d2));
  }
  if(miss)continue;
  if(!out){if(!br.tri&&!(br.dyn&&skip===undefined)){solid=true;frac=0;}continue;}
  if(hit&&enter<leave&&enter<frac){frac=Math.max(0,enter);normal=hit;}
 }});
 return {frac,normal,solid,end:a.map((v,k)=>v+(b[k]-v)*frac)};
}
function slide(dt){
 const primal=[...vel];let base=[...vel],planes=[],t=dt;
 for(let bump=0;bump<4&&Math.hypot(...vel)>0;bump++){
  const tr=trace(p,p.map((v,k)=>v+vel[k]*t));
  if(tr.solid){vel=[0,0,0];return;}
  p=tr.end;
  if(tr.frac===1||!tr.normal)return;
  t*=1-tr.frac;
  if(tr.frac>0){planes=[];base=[...vel];}
  planes.push(tr.normal);
  let next=null;
  for(const n of planes){const into=dot(base,n),c=base.map((v,k)=>v-n[k]*into);
   if(planes.every(o=>o===n||dot(c,o)>=-1e-4)){next=c;break;}}
  if(!next&&planes.length===2){const c=cross(planes[0],planes[1]),l=Math.hypot(...c)||1,u=c.map(v=>v/l),s=dot(u,vel);next=u.map(v=>v*s);}
  vel=next&&dot(next,primal)>0?next:[0,0,0];
 }
}
function walkMove(dt){
 vel[2]=0;if(!vel[0]&&!vel[1])return;
 const start=[...p],v0=[...vel];
 slide(dt);const lowP=p,lowV=vel;
 p=trace(start,[start[0],start[1],start[2]+STEP+EPS]).end;vel=[...v0];slide(dt);
 const down=trace(p,[p[0],p[1],p[2]-STEP-EPS]);p=down.end;
 const far=q=>(q[0]-start[0])**2+(q[1]-start[1])**2;
 if(down.solid||(down.normal&&down.normal[2]<.7)||far(lowP)>=far(p)){p=lowP;vel=lowV;}
 // stay on ground when walking down stairs and slopes
 const snap=trace(p,[p[0],p[1],p[2]-STEP]);
 if(!snap.solid&&snap.frac<1&&snap.normal[2]>=.7)p=snap.end;
}
function accelerate(dir,wish,cap,dt){
 const add=Math.min(wish,cap)-dot(vel,dir);if(add<=0)return;
 const a=Math.min(add,10*wish*dt);for(let k=0;k<3;k++)vel[k]+=dir[k]*a;
}
function categorize(){
 if(vel[2]>140){ground=false;return;}
 const tr=trace(p,[p[0],p[1],p[2]-2]);
 ground=!!tr.normal&&tr.normal[2]>=.7;
 if(ground&&!tr.solid&&waterLevel()<2)p=tr.end;
 if(ground)waterJump=0;
}
// Source water levels: 0 dry, 1 feet, 2 waist, 3 eyes
function waterLevel(){return !inWater(p[2]+1)?0:!inWater(p[2]+height()/2)?1:!inWater(p[2]+eyeH)?2:3;}
// CGameMovement::CheckWaterJump: hop out when facing a ledge at the surface
function checkWaterJump(yaw){
 if(waterJump||vel[2]<-180)return;
 const f=[Math.cos(yaw),Math.sin(yaw)];
 if(vel[0]*f[0]+vel[1]*f[1]<0)return;
 const a=[p[0],p[1],p[2]+height()/2],wall=trace(a,[a[0]+f[0]*24,a[1]+f[1]*24,a[2]]);
 if(!wall.normal)return;
 const b=[p[0],p[1],p[2]+eyeH+8],c=[b[0]+f[0]*24,b[1]+f[1]*24,b[2]],open=trace(b,c);
 if(open.solid||open.frac<1)return;
 const floor=trace(c,[c[0],c[1],c[2]-1024]);
 if(floor.normal&&floor.normal[2]>=.7){vel[2]=256;jumpOut=[-50*wall.normal[0],-50*wall.normal[1]];waterJump=2;ground=false;}
}
// CGameMovement::WaterMove (sv_friction 8, sv_accelerate 10)
function waterMove(dt,fw,rt,yaw,pitch,max,jump){
 const m=fw||rt?max/Math.hypot(fw,rt):0,f=fw*m,r=rt*m,c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),fz=Math.sin(pitch);
 const w=[c*cp*f+s*r,s*cp*f-c*r,fz*f];
 if(jump)w[2]+=max;
 else if(!fw&&!rt)w[2]-=60;
 else w[2]+=Math.max(0,Math.min(max,f*fz*2));
 const len=Math.hypot(...w),wish=Math.min(len,max)*.8,speed=Math.hypot(...vel);
 let left=speed-dt*speed*8;if(left<.1)left=0;
 if(speed)vel=vel.map(v=>v*left/speed);
 const add=wish-left;
 if(wish>=.1&&add>0){const a=Math.min(add,10*wish*dt);for(let k=0;k<3;k++)vel[k]+=w[k]/len*a;}
 const dest=p.map((v,k)=>v+vel[k]*dt),tr=trace(p,dest);
 if(!tr.solid&&tr.frac===1){
  const step=trace([dest[0],dest[1],dest[2]+STEP+1],dest);p=step.solid?dest:step.end;
 }else if(ground&&vel[2]<=0)walkMove(dt);
 else slide(dt);
}
const inWater=z=>water.some(s=>s.planes.every(q=>q[0]*p[0]+q[1]*p[1]+q[2]*z<=q[3]));
const eye=()=>[p[0],p[1],p[2]+eyeH];
function respawn(){waterJump=0;p=[...spawnFeet];vel=[0,0,0];health=100;ducked=false;eyeH=64;acc=0;ground=false;prev=eye();}
// switch from noclip to walking at the camera position
function enter(cam){
 waterJump=0;ducked=false;eyeH=64;vel=[0,0,0];acc=0;ground=false;p=[cam[0],cam[1],cam[2]-64];
 for(let up=0;up<=96&&trace(p,p).solid;up+=4)p[2]=cam[2]-64+up;
 prev=eye();
}
function tick(keys,yaw,pitch){
 const dt=TICK,k=c=>keys[c]?1:0;
 if(health<=0){deadTime+=dt;eyeH=Math.max(12,eyeH-120*dt);if(deadTime>1&&keys.Space)respawn();return;}
 categorize();
 if(keys.KeyC&&!ducked){ducked=true;if(!ground){p[2]+=36;eyeH=28;}}
 else if(!keys.KeyC&&ducked){const q=[p[0],p[1],p[2]-(ground?0:36)];
  if(!trace(q,q,72).solid){p=q;ducked=false;if(!ground)eyeH=64;}}
 const target=ducked?28:64;eyeH+=Math.max(-180*dt,Math.min(180*dt,target-eyeH));
 const fw=k('KeyW')-k('KeyS'),rt=k('KeyD')-k('KeyA'),c=Math.cos(yaw),s=Math.sin(yaw);
 let dir=[c*fw+s*rt,s*fw-c*rt,0];const l=Math.hypot(...dir);if(l)dir=dir.map(v=>v/l);
 let max=keys.AltLeft?100:(keys.ShiftLeft||keys.ShiftRight)?400:200;if(ducked&&ground)max*=.3;
 const wish=l?max:0,jump=!!keys.Space,pressed=jump&&!jumpHeld;jumpHeld=jump;
 const level=waterLevel();
 if(waterJump){
  if(level<2)vel[2]-=GRAV*dt/2;
  waterJump=Math.max(0,waterJump-dt);if(!level)waterJump=0;
  vel[0]=jumpOut[0];vel[1]=jumpOut[1];ground=false;slide(dt);return;
 }
 if(level>=2){
  if(level===2)checkWaterJump(yaw);
  if(jump&&!waterJump){vel[2]=100;ground=false;}
  waterMove(dt,fw,rt,yaw,pitch,max,jump);categorize();
  if(ground)vel[2]=0;
  return;
 }
 if(pressed&&ground){vel[2]=200;ground=false;}
 if(ground){
  vel[2]=0;const sp=Math.hypot(...vel);
  if(sp>0){const left=Math.max(0,sp-Math.max(sp,10)*8*dt)/sp;vel=vel.map(v=>v*left);}
  accelerate(dir,wish,wish,dt);walkMove(dt);categorize();
 }else{
  vel[2]-=GRAV*dt/2;accelerate(dir,wish,30,dt);
  const fall=-vel[2];slide(dt);vel[2]-=GRAV*dt/2;categorize();
  if(ground){if(fall>526.5&&!inWater(p[2]+1)){health=Math.max(0,health-10);if(!health)deadTime=0;}vel[2]=0;}
 }
 if(p[2]<-16384)respawn();
}
function update(dt,keys,yaw,pitch=0){
 acc+=dt;
 while(acc>=TICK){prev=eye();tick(keys,yaw,pitch);acc-=TICK;}
 const now=eye();
 if(Math.hypot(...sub(now,prev))>100)return now;
 return prev.map((v,k)=>v+(now[k]-v)*acc/TICK);
}
// weapon traces: a thin ray, and a small box centred on the line
const ray=(a,b)=>trace(a,b,0,0,0,'all');
const box=(a,b)=>trace([a[0],a[1],a[2]-8],[b[0],b[1],b[2]-8],16,8,8,'all');
const place=q=>{waterJump=0;p=[...q];vel=[0,0,0];prev=eye();};
const wetAt=q=>water.some(s=>s.planes.every(n=>dot(n,q)<=n[3]));
// how much of an upright object of height h is below the surface, 0..1
function submerged(q,h){
 if(!wetAt([q[0],q[1],q[2]+.5]))return 0;
 if(wetAt([q[0],q[1],q[2]+h]))return 1;
 let lo=0,hi=h;for(let i=0;i<8;i++){const z=(lo+hi)/2;if(wetAt([q[0],q[1],q[2]+z]))lo=z;else hi=z;}
 return lo/h;
}
return {submerged,place,inWater:wetAt,load,respawn,enter,update,ray,box,dyn,sweep:trace,health:()=>health,feet:()=>p,heal:n=>{if(health>0)health=Math.min(100,health+n);},hurt:n=>{if(health>0){health=Math.max(0,health-n);if(!health)deadTime=0;}}};
})();
