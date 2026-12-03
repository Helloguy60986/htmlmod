// weapons + spawnable props, model parsing is in crowbar.js
const Weapons=(()=>{
const LIST=[
 {name:'Crowbar',model:'v_crowbar',type:'melee',delay:.4,auto:true},
 {name:'Physics Gun',model:'v_superphyscannon',alt:'v_physcannon',type:'phys',pick:'weapons/physcannon/physcannon_pickup',drop:'weapons/physcannon/physcannon_drop'},
 {name:'Gravity Gun',model:'v_physcannon',type:'grav',pick:'weapons/physcannon/physcannon_pickup',drop:'weapons/physcannon/physcannon_drop',fire:'weapons/physcannon/superphys_launch1',empty:'weapons/physcannon/physcannon_dryfire'},
 {name:'Pistol',model:'v_pistol',type:'gun',clip:18,reserve:150,delay:.1,spread:.01,punch:.012,force:200,fire:'weapons/pistol/pistol_fire2',reload:'weapons/pistol/pistol_reload1',empty:'weapons/pistol/pistol_empty'},
 {name:'.357 Magnum',model:'v_357',type:'gun',clip:6,reserve:12,delay:.75,spread:0,punch:.1,force:700,fire:'weapons/357/357_fire2',reload:'weapons/357/357_reload1',empty:'weapons/pistol/pistol_empty'},
 {name:'SMG',model:'v_smg1',type:'gun',second:'smg',clip:45,reserve:225,delay:.075,auto:true,spread:.045,punch:.01,force:150,fire:'weapons/smg1/smg1_fire1',reload:'weapons/smg1/smg1_reload',empty:'weapons/pistol/pistol_empty'},
 {name:'Pulse Rifle',model:'v_irifle',type:'gun',second:'ball',clip:30,reserve:60,delay:.1,auto:true,spread:.026,punch:.018,force:300,fire:'weapons/ar2/fire1',reload:'weapons/ar2/npc_ar2_reload',empty:'weapons/ar2/ar2_empty'},
 {name:'Crossbow',model:'v_crossbow',type:'gun',bolt:true,clip:1,reserve:10,delay:.8,spread:0,punch:.04,fire:'weapons/crossbow/fire1',reload:'weapons/crossbow/reload1',empty:'weapons/pistol/pistol_empty'},
 {name:'Tool Gun',model:'v_toolgun',type:'tool',delay:.25,fire:'weapons/airboat/airboat_gun_lastshot1'},
 {name:'Stunstick',model:'v_stunbaton',type:'melee',delay:.8,auto:true,dmg:40,swing:'weapons/stunstick/stunstick_swing1',hits:['weapons/stunstick/stunstick_impact1','weapons/stunstick/stunstick_impact2']},
 {name:'Shotgun',model:'v_shotgun',type:'gun',second:'double',shell:true,pellets:7,clip:6,reserve:30,delay:.9,spread:.09,punch:.07,force:100,fire:'weapons/shotgun/shotgun_fire6',reload:'weapons/shotgun/shotgun_reload1',empty:'weapons/shotgun/shotgun_empty'},
 {name:'Grenade',model:'v_grenade',type:'gun',frag:true,clip:1,reserve:4,delay:1,spread:0,punch:.02},
 {name:'RPG',model:'v_rpg',type:'gun',rocket:true,clip:1,reserve:3,delay:1,spread:0,punch:.06,fire:'weapons/rpg/rocketfire1',empty:'weapons/pistol/pistol_empty'}];
const MODES=['Remover','Duplicator','No Gravity','Weld','Rope','Elastic','Color'];
const COLORS=[[1,.25,.25],[.3,1,.3],[.35,.5,1],[1,.9,.2],[1,.4,1],[.3,1,1]];
let links=[],pending=null,shots=[],booms=[],puffs=[],tracers=[],fragDef=null,rocketDef=null,shake=0;
let mode=0,clip=null,beam=null,bolts=[],zoomed=false,screenTex;
// tool gun screen, current mode
function screen(){
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
 g.fillStyle='#123';g.fillRect(0,0,256,256);g.fillStyle='#fff';g.textAlign='center';g.font='bold 34px sans-serif';g.fillText(MODES[mode],128,138);
 const d=new Uint8Array(g.getImageData(0,0,256,256).data.buffer);
 if(!screenTex)screenTex=texture(256,256,d,false);
 else{gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,screenTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,d);}
 return screenTex;
}
function useTool(button){
 const {tr,hit}=target(8192),c=hit?.crate;
 cool=cur.delay;play('ACT_VM_PRIMARYATTACK');sound(cur.fire,.6);punch+=.01;
 beam={to:add(eye,F,hit?hit.dist:tr.frac*8192),t:.12};
 if(mode===0){
  if(button!==0)return;
  if(!NPCs.remove(eye,F,hit?hit.dist:tr.frac*8192)&&c){crates.splice(crates.indexOf(c),1);syncDyn();}
 }else if(mode===1){
  if(button===2){if(c)clip=c.path;}else if(clip)spawn(clip,8192);
 }else if(mode===2){if(c){c.float=button===0;c.frozen=false;if(c.float)c.v=[0,0,40];}
 }else if(mode===6){if(c)c.color=button===0?pickOne(COLORS.filter(x=>x!==c.color)):null;
 }else{ // constraints: left click two things, right click removes them from a prop
  if(button===2){pending=null;if(c)links=links.filter(l=>l.a.c!==c&&l.b.c!==c);return;}
  if(!c&&!tr.normal)return;
  const at=[...beam.to],end={c:c||null,o:c?sub(at,c.p):at};
  if(!pending){pending=end;return;}
  const a=pending;pending=null;if(a.c===end.c)return;
  const d=sub(point(end),point(a));
  links.push({type:MODES[mode],a,b:end,rest:d,len:Math.hypot(...d)});
  for(const x of [a.c,end.c])if(x)x.v=[0,0,0];
 }
}
const point=e=>e.c?add(e.c.p,e.o):e.o;
// welds move together, no self collision
function groups(){
 links=links.filter(l=>[l.a.c,l.b.c].every(c=>!c||crates.includes(c)));
 for(const c of crates)c.nocollide=null;
 for(const {type,a,b} of links){if(type!=='Weld'||!a.c||!b.c)continue;
  const set=new Set([a.c,b.c,...(a.c.nocollide||[]),...(b.c.nocollide||[])]);for(const c of set)c.nocollide=set;}
}
function move(c,d){const tr=Walk.sweep(c.p,add(c.p,d),c.def.h,c.def.wx,c.def.wy,c);if(!tr.solid)c.p=tr.end;}
function solve(dt){
 const free=e=>e.c&&!e.c.frozen&&e.c!==held?1:0;
 for(let it=0;it<6;it++)for(const l of links){
  const wa=free(l.a),wb=free(l.b),w=wa+wb;if(!w)continue;
  const d=sub(point(l.b),point(l.a)),n=unit(d),stretch=Math.hypot(...d)-l.len,va=l.a.c?l.a.c.v:[0,0,0],vb=l.b.c?l.b.c.v:[0,0,0];
  if(l.type==='Elastic'){
   if(!it){const f=(stretch*40+dot(sub(vb,va),n)*3)*dt;if(wa)l.a.c.v=add(va,n,f);if(wb)l.b.c.v=add(vb,n,-f);}
   continue;}
  if(l.type==='Rope'&&stretch<=0)continue;
  const err=l.type==='Weld'?sub(d,l.rest):n.map(v=>v*stretch);
  if(wa)move(l.a.c,err.map(v=>v*wa/w));if(wb)move(l.b.c,err.map(v=>-v*wb/w));
  if(l.type==='Weld'){const v=wa&&wb?add(va,vb).map(x=>x/2):wa?vb:va;if(wa)l.a.c.v=[...v];if(wb)l.b.c.v=[...v];}
  else{const apart=dot(sub(vb,va),n);if(apart>0){if(wa)l.a.c.v=add(va,n,apart*wa/w);if(wb)l.b.c.v=add(vb,n,-apart*wb/w);}}
 }
}
// grenades, rockets, combine balls
function launch(type,speed){
 const v=F.map(x=>x*speed);if(type==='frag')v[2]+=100;
 const s={type,p:[...eye],v,life:type==='frag'?3:type==='ball'?4:6};
 if(type==='frag'){s.ax=Math.abs(F[2])<.9?unit(cross(F,[0,0,1])):[1,0,0];s.a=0;}
 shots.push(s);
}
function explode(p,dmg,radius){
 sound('weapons/explode'+pickOne([3,4,5]));
 const me=sub(eye,p),l=Math.hypot(...me);
 if(l<radius&&!Walk.ray(p,eye).normal)Walk.hurt(Math.round(dmg*(1-l/radius)));
 for(const c of crates){const v=sub(centre(c),p),d=Math.hypot(...v);if(d<radius&&!c.frozen)c.v=add(c.v,unit(v),700*(1-d/radius));}
 NPCs.blast(p,dmg,radius);
 const down=Walk.ray(p,add(p,[0,0,-60]));if(down.normal)mark(down,30);
 // env_explosion: white core, fireball, smoke, dust ring
 const rnd=()=>Math.random()-.5,parts=[];
 parts.push({p:[...p],v:[0,0,20],s:18,g:340,t:0,life:.18,c:[1,.95,.75],a:1,add:1,tex:2,drag:3});
 for(let i=0;i<6;i++){const d=unit([rnd(),rnd(),Math.random()*.5]);
  parts.push({p:add(p,d,8),v:add([0,0,55],d,70+Math.random()*120),s:60+Math.random()*40,g:180+Math.random()*100,t:0,life:.4+Math.random()*.3,c:[1,.4+Math.random()*.25,.06],a:.8,add:1,tex:0,drag:1.8});}
 for(let i=0;i<5;i++){const d=unit([rnd(),rnd(),Math.random()*.5]);
  parts.push({p:add(p,d,10),v:add([0,0,80],d,60+Math.random()*110),s:50+Math.random()*30,g:170+Math.random()*80,t:0,life:.45+Math.random()*.3,c:[1,.42,.1],a:.75,add:0,tex:1,drag:1.7});}
 for(let i=0;i<9;i++){const d=unit([rnd(),rnd(),Math.random()*.8]);
  parts.push({p:add(p,d,16),v:add([0,0,50+Math.random()*60],d,40+Math.random()*110),s:60+Math.random()*40,g:180+Math.random()*120,t:0,life:1.2+Math.random()*1.1,c:[.22,.2,.18],a:.5,add:0,tex:1,drag:1.1});}
 if(down.normal)for(let i=0;i<12;i++){const a=i/12*Math.PI*2,d=[Math.cos(a),Math.sin(a),.1];
  parts.push({p:add(down.end,d,6),v:add([0,0,25],d,220+Math.random()*90),s:30,g:110+Math.random()*70,t:0,life:.6+Math.random()*.5,c:[.46,.42,.36],a:.4,add:0,tex:1,drag:2.2});}
 booms.push({p:[...p],t:0,parts});
 shake=Math.min(.09,shake+.075*Math.max(0,1-l/450));
}
// explosion sprites, all from the game files
let fxPrg,fxBuf,fxTex=[];
async function fxLoad(){
 for(const n of ['sprites/orangeglow1','particles/smokey','sprites/hotglow']){
  try{const m=await loadMaterial(index,n,texCache),i=m?.base;fxTex.push(i?texture(i.w,i.h,i.data,false):null);}catch(e){fxTex.push(null);}
 }
}
function drawFx(m,R,U,dt){
 if(!fxPrg||!fxTex.some(Boolean))return;
 gl.useProgram(fxPrg.prg);gl.uniformMatrix4fv(fxPrg.m,false,m);gl.uniform3fv(fxPrg.R,R);gl.uniform3fv(fxPrg.U,U);gl.uniform1i(fxPrg.d,0);
 attribs(1);gl.bindBuffer(gl.ARRAY_BUFFER,fxBuf);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.enable(gl.BLEND);gl.depthMask(false);
 const one=q=>{
  q.t+=dt;if(q.t>=q.life)return;
  q.p=add(q.p,q.v,dt);q.v=q.v.map(v=>v*Math.max(0,1-(q.drag||1.2)*dt));
  const tex=fxTex[q.tex],k=q.t/q.life;if(!tex)return;
  const a=q.a*(1-k)*(1-k);if(a<=.003)return;
  const s=q.s+(q.g-q.s)*(1-Math.pow(1-k,2));
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.blendFunc(gl.SRC_ALPHA,q.add?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform3fv(fxPrg.o,q.p);gl.uniform1f(fxPrg.s,s);gl.uniform4fv(fxPrg.c,[q.c[0],q.c[1],q.c[2],a]);
  gl.drawArrays(gl.TRIANGLES,0,6);
 };
 for(const b of booms)for(const q of b.parts)one(q);
 for(const q of puffs)one(q);
 booms=booms.filter(b=>b.parts.some(q=>q.t<q.life));puffs=puffs.filter(q=>q.t<q.life);
 gl.disable(gl.BLEND);gl.depthMask(true);
}
// first bounce sound this install actually has
let bounceName;
function bounceSnd(){
 if(bounceName===undefined)bounceName=['weapons/grenade_impact1','physics/metal/metal_grenade_impact_hard1','physics/concrete/concrete_impact_hard1','physics/plastic/plastic_box_impact_hard1','weapons/crowbar/crowbar_impact1'].find(n=>index.get('sound/'+n+'.wav'))||'';
 return bounceName;
}
// frag: small box, bounce and roll, clank on hard hits
const NR=3;
function flyFrag(s,dt){
 s.life-=dt;
 if(s.life<=0){explode(add(s.p,[0,0,NR]),125,250);return;}
 // same puff trail as the rocket
 s.tr=(s.tr||0)+dt;
 if(s.tr>.03&&Math.hypot(...s.v)>80){s.tr=0;
  puffs.push({p:[...s.p],v:[(Math.random()-.5)*20,(Math.random()-.5)*20,15+Math.random()*25],s:10,g:55,t:0,life:.6,c:[.6,.58,.55],a:.28,add:0,tex:1,drag:1.4});
  if(puffs.length>240)puffs.shift();}
 s.v[2]-=600*dt;
 if(Walk.inWater(s.p))s.v=s.v.map(v=>v*Math.max(0,1-3*dt));
 s.a=(s.a||0)+Math.hypot(...s.v)*dt/(NR*2);
 let t=dt;
 for(let i=0;i<4&&t>0;i++){
  const tr=Walk.sweep(s.p,add(s.p,s.v,t),NR*2,NR,NR,s);
  if(tr.solid){s.p[2]+=1;s.v=[0,0,0];break;}
  s.p=tr.end;if(!tr.normal)break;
  t*=1-tr.frac;
  const n=tr.normal,into=dot(s.v,n),b=into<-60?1.45:1;
  s.v=s.v.map((v,k)=>v-n[k]*into*b);
  if(n[2]>.7){const f=Math.max(0,1-1.5*dt);s.v[0]*=f;s.v[1]*=f;if(Math.abs(s.v[2])<30)s.v[2]=0;}
  if(-into>90&&bounceSnd())sound(bounceSnd(),.5);
  // shove whatever it clanged off
  for(const c of crates){const v=sub(s.p,centre(c));if(Math.hypot(...v)<rad(c)+NR+6&&!c.frozen)c.v=add(c.v,unit(v),Math.min(400,-into)*.5);}
 }
 // roll to a stop, only once it is actually resting
 const gr=Walk.sweep(s.p,add(s.p,[0,0,-3]),NR*2,NR,NR,s);
 if(gr.normal&&gr.normal[2]>.7&&Math.abs(s.v[2])<20){s.v[2]=0;const f=Math.max(0,1-.5*dt);s.v[0]*=f;s.v[1]*=f;}
}
function flyShots(dt){
 for(const s of shots){
  s.life-=dt;
  if(s.type==='frag'){flyFrag(s,dt);continue;}
  if(s.type==='smg')s.v[2]-=400*dt;
  if(s.type==='rocket'&&cur?.rocket){ // laser guided while the RPG is out
   const aim=Walk.ray(eye,add(eye,F,8192)).end;s.v=unit(add(unit(s.v),unit(sub(aim,s.p)),Math.min(1,6*dt))).map(x=>x*1500);}
  if(s.type==='rocket'){
   const d=unit(s.v);s.a=Math.acos(Math.max(-1,Math.min(1,d[1])));s.ax=Math.abs(d[1])>.999?[1,0,0]:unit(cross([0,1,0],d));
   s.tr=(s.tr||0)+dt;
   if(s.tr>.02&&s.life>0){s.tr=0;puffs.push({p:add(s.p,unit(s.v),-45),v:[(Math.random()-.5)*25,(Math.random()-.5)*25,20+Math.random()*35],s:12,g:70,t:0,life:.7,c:[.55,.52,.48],a:.3,add:0,tex:1,drag:1.5});if(puffs.length>240)puffs.shift();}
  }
  const to=add(s.p,s.v,dt);
  if(s.type==='ball'&&NPCs.shoot(s.p,unit(s.v),Math.hypot(...sub(to,s.p))+16,1000))sound('weapons/physcannon/energy_disintegrate4',.6);
  const tr=Walk.sweep(add(s.p,[0,0,-2]),add(to,[0,0,-2]),4,2,2,s),contact=s.type==='rocket'||s.type==='smg';
  if(!tr.solid&&!tr.normal)s.p=to;
  else{
   if(!tr.solid)s.p=add(tr.end,[0,0,2]);
   if(contact)s.life=0;
   else if(tr.solid)s.v=s.v.map(x=>s.type==='ball'?-x:0);
   else{const n=tr.normal,into=dot(s.v,n);s.v=s.v.map((x,k)=>(x-n[k]*into*(s.type==='ball'?2:1.5))*(s.type==='ball'?1:.7));}
  }
  if(s.life<=0&&s.type!=='ball')explode(add(s.p,[0,0,2]),s.type==='frag'?125:100,250);
 }
 shots=shots.filter(s=>s.life>0);
}
function secondary(){
 if(cur.second==='double'){
  if(cur.ammo<2){attack();return;}
  cur.ammo-=2;cool=1.2;play('ACT_VM_SECONDARYATTACK');sound('weapons/shotgun/shotgun_dbl_fire');punch+=.14;bullets(12);return;
 }
 if(!cur.nades){cool=.3;sound(cur.empty);return;}
 cur.nades--;cool=1;play('ACT_VM_SECONDARYATTACK');punch+=.08;
 sound(cur.second==='smg'?'weapons/grenade_launcher1':'weapons/irifle/irifle_fire2');
 launch(cur.second,1000);
}
function bullets(count){
 const aim=F;
 for(let i=0;i<count;i++){
  F=unit(aim.map(v=>v+(Math.random()-Math.random())*cur.spread));
  const {tr,hit}=target(8192);
  NPCs.shoot(eye,F,tr.normal?tr.frac*8192:8192,DMG[cur.name]||5);
  if(hit){if(!hit.crate.frozen)hit.crate.v=add(hit.crate.v,F,cur.force);}else if(tr.normal)mark(tr,2);
 }
 F=aim;
}
// bolts: fast, stick in walls
function flyBolts(dt){
 for(const b of bolts){
  if(b.stuck)continue;
  b.v[2]-=40*dt;b.life-=dt;
  const step=b.v.map(v=>v*dt),len=Math.hypot(...step);if(!len)continue;
  const d=unit(step),end=add(b.p,step),tr=Walk.ray(b.p,end),wall=len*(tr.normal?tr.frac:1);
  let best=null,at=wall;
  for(const c of crates){let near=0,far=at;const {wx,wy,h}=c.def;
   for(let k=0;k<3;k++){const e=k?wy:wx,lo=c.p[k]-(k<2?e:0),hi=c.p[k]+(k<2?e:h),dk=d[k]||1e-9;let i=(lo-b.p[k])/dk,j=(hi-b.p[k])/dk;if(i>j)[i,j]=[j,i];near=Math.max(near,i);far=Math.min(far,j);}
   if(near<=far&&near<at){at=near;best=c;}}
  // range >100 = bullet for the npc code
  if(NPCs.shoot(b.p,d,best||tr.normal?at:Math.max(len,101),100)){b.life=0;sound('weapons/crossbow/hitbod1',.7);continue;}
  if(best){if(!best.frozen)best.v=add(best.v,d,500);b.life=0;sound('weapons/crossbow/hit1',.7);continue;}
  if(tr.normal){b.p=tr.end;b.dir=d;b.stuck=true;sound('weapons/crossbow/hit1',.7);continue;}
  b.p=end;b.dir=d;
 }
 bolts=bolts.filter(b=>b.stuck||b.life>0).slice(-32);
}
const {parse,matrix,mul,euler}=Crowbar;
// bob (CalcViewModelBob), from horiz speed
let bobTime=0,bobSpeed=0;
function bob(mats){
 const wave=period=>bobSpeed*.005*(.3+.7*Math.sin(bobTime/period*2*Math.PI));
 const v=wave(.45),l=wave(.9),rad=Math.PI/180,up=F[2];
 const B=matrix(euler(v*.5*rad,-v*.4*rad,-l*.3*rad),[v*.1*(1+up),-l*.8,v*.1*Math.sqrt(Math.max(0,1-up*up))]);
 return mats.map(M=>mul(B,M));
}
const DMG={'Pistol':5,'.357 Magnum':75,'SMG':4,'Pulse Rifle':8,'Shotgun':8};let tab='props';
let ready=false,errors=[],cur=LIST[0],anim,time=0,cool=0,punch=0,left=false,clicked=false,reloading=0,wasAlive=true;
let prg,propPrg,linePrg,markPrg,dyn,audio,crates=[],marks=[],held=null,dist=100,eye=[0,0,0],F=[1,0,0],index;
let flash=false,lastEye=[0,0,0],props=[],defs=new Map(),texCache=new Map(),menu,shown=false,cat='all',query='';
const sounds=new Map(),pickOne=a=>a[Math.random()*a.length|0];
const add=(a,b,s=1)=>a.map((v,i)=>v+b[i]*s),sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l);},cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
async function sound(name,vol=1){
 if(!name||!audio)return;audio.resume();
 if(!sounds.has(name))sounds.set(name,(async()=>{try{const get=index.get('sound/'+name+'.wav');if(!get)throw Error('missing sound/'+name+'.wav');const u=await get();return await audio.decodeAudioData(u.slice().buffer);}catch(e){console.warn('sound',name,e);return null;}})());
 const b=await sounds.get(name);if(!b)return;const s=audio.createBufferSource(),g=audio.createGain();g.gain.value=vol;s.buffer=b;s.connect(g);g.connect(audio.destination);s.start();
}
// pull seqs from $includemodel, match bones by name
async function include(m,paths,want,seen){
 for(const path of paths){
  const name=norm(path).replace(/\.mdl$/,''),get=index.get(name+'.mdl');if(!get||seen.has(name))continue;seen.add(name);
  try{
   const a=parse(await get(),null,null,index.get(name+'.ani')?await index.get(name+'.ani')():null,want);
   const map=m.bones.map(b=>a.bones.findIndex(x=>x.name===b.name));
   for(const s of a.seqs)m.seqs.push({...s,frames:s.frames.map(f=>map.map((j,k)=>j<0?{q:m.bones[k].quat,p:m.bones[k].pos}:f[j]))});
   await include(m,a.includes,want,seen);
  }catch(e){console.warn('animations',name,e);}
 }
}
async function model(name,cache,display,want){
 const file=async ext=>{const g=index.get(name+ext);if(!g)throw Error('missing '+name+ext);return g();};
 const m=parse(await file('.mdl'),await file('.vvd'),await file('.dx90.vtx'),index.get(name+'.ani')?await file('.ani'):null);
 if(want)await include(m,m.includes,want,new Set());
 for(const mesh of m.meshes){
  let mat=null;for(const dir of mesh.dirs){mat=await loadMaterial(index,norm(dir+'/'+mesh.name),cache);if(mat)break;}
  const i=mat?.base;mesh.tex=i?texture(i.w,i.h,i.data,true):null;mesh.test=mat?.test;mesh.blend=mat?.blend;
  if(display&&/screen/i.test(mesh.name)){mesh.tex=display;mesh.test=mesh.blend=false;}
 }
 m.meshes=m.meshes.filter(x=>x.tex);return m;
}
// frames are fractional here
function skin(m,seq,at){
 const end=seq.frames.length-1,i=Math.min(end,Math.floor(at)),j=Math.min(end,i+1),w=at-i,world=[];
 return m.bones.map((b,k)=>{
  const A=seq.frames[i][k],B=seq.frames[j][k],s=A.q.reduce((n,v,c)=>n+v*B.q[c],0)<0?-1:1;
  const q=A.q.map((v,c)=>v+(B.q[c]*s-v)*w),l=Math.hypot(...q);
  const local=matrix(q.map(v=>v/l),A.p.map((v,c)=>v+(B.p[c]-v)*w));
  world[k]=b.parent<0?local:mul(world[b.parent],local);return mul(world[k],b.bind);});
}
function vertices(mesh,mats){
 let o=0;const data=mesh.data;
 for(const v of mesh.verts){
  const r=[0,0,0,0,0,0],[x,y,z]=v.p,[a,b,c]=v.nm;
  for(let k=0;k<v.n;k++){const M=mats[v.b[k]],g=v.w[k];
   for(let q=0;q<3;q++){const i=q*4;r[q]+=g*(M[i]*x+M[i+1]*y+M[i+2]*z+M[i+3]);r[q+3]+=g*(M[i]*a+M[i+1]*b+M[i+2]*c);}}
  for(let q=0;q<6;q++)data[o++]=r[q];data[o++]=v.uv[0];data[o++]=v.uv[1];
 }
 return data;
}
function shaders(){
 const light='l=.55+.6*max(dot(normalize(n),normalize(vec3(-.4,.3,.85))),0.);';
 const fs='uniform sampler2D d;uniform float test;varying vec2 vu;varying float l;void main(){vec4 c=texture2D(d,vu);if(test>.5&&c.a<.5)discard;gl_FragColor=vec4(c.rgb*l,c.a);}';
 const pfs='uniform sampler2D d;uniform float test,fOn;uniform vec3 fPos,fDir,tint;varying vec2 vu;varying float l;varying vec3 vw;void main(){vec4 c=texture2D(d,vu);if(test>.5&&c.a<.5)discard;vec3 lv=vw-fPos;float fd=length(lv)+.001;float fl=fOn*smoothstep(.9,.98,dot(lv/fd,fDir))*pow(clamp(1.-fd/2000.,0.,1.),1.5);gl_FragColor=vec4(c.rgb*tint*(l+vec3(1.,.95,.8)*fl*1.3),c.a);}';
 prg=program('attribute vec3 p,n;attribute vec2 u;uniform vec2 f;varying vec2 vu;varying float l;void main(){vu=u;'+light+'gl_Position=vec4(-p.y/f.x,p.z/f.y,p.x*1.01005-2.01005,p.x);}',fs,['p','n','u'],['f','d','test']);
 propPrg=program('attribute vec3 p,n;attribute vec2 u;uniform mat4 m;uniform vec3 o;uniform mat3 r;varying vec2 vu;varying float l;varying vec3 vw;void main(){vu=u;vec3 q=r*p;vw=q+o;'+light+'gl_Position=m*vec4(q+o,1.);}',pfs,['p','n','u'],['m','o','d','test','fOn','fPos','fDir','tint','r']);
 markPrg=program('attribute vec3 p;attribute vec2 u;uniform mat4 m;varying vec2 vu;void main(){vu=u;gl_Position=m*vec4(p,1.);}',
  'varying vec2 vu;void main(){float r=length(vu);if(r>1.)discard;gl_FragColor=vec4(.05,.04,.03,.8*(1.-r*r));}',['p','u'],['m']);
 linePrg=program('attribute vec3 p;uniform mat4 m;void main(){gl_Position=m*vec4(p,1.);}','uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}',['p'],['m','c']);
 fxPrg=program('attribute vec2 p;uniform mat4 m;uniform vec3 o,R,U;uniform float s;varying vec2 vu;void main(){vu=p*.5+.5;gl_Position=m*vec4(o+(R*p.x+U*p.y)*s,1.);}',
  'uniform sampler2D d;uniform vec4 c;varying vec2 vu;void main(){vec4 t=texture2D(d,vu);gl_FragColor=vec4(t.rgb*c.rgb,c.a*t.a);}',['p'],['m','d','o','R','U','s','c']);
 dyn=gl.createBuffer();
 fxBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,fxBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,-1,1,1,-1,1]),gl.STATIC_DRAW);
}
// densities guessed from surface material
function buoyancy(surface='',path){
 const s=surface+' '+path;
 const density=/barrel|drum|canister|gascan|propane/.test(s)?500:/cardboard|paper|foam/.test(s)?300:/wood|plastic/.test(s)?600:
  /watermelon|flesh/.test(s)?900:/metal|concrete|rock|stone|brick|glass|porcelain|tile|engine|vehicle/.test(s)?2500:900;
 return Math.min(3,1000/density);
}
// load + cache a prop, eg models/props_junk/wood_crate001a
async function loadProp(path,still){
 if(defs.has(path))return defs.get(path);
 const m=await model(path,texCache);
 if((!m.seqs.length&&!still)||!m.meshes.length)throw Error('empty model '+path);
 const I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 const mats=m.seqs.length?skin(m,m.seqs[0],0):m.bones.map(()=>I),min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9];
 for(const mesh of m.meshes){const d=vertices(mesh,mats);for(let i=0;i<d.length;i+=8)for(let k=0;k<3;k++){min[k]=Math.min(min[k],d[i+k]);max[k]=Math.max(max[k],d[i+k]);}}
 for(const mesh of m.meshes){const d=mesh.data;
  for(let i=0;i<d.length;i+=8){d[i]-=(min[0]+max[0])/2;d[i+1]-=(min[1]+max[1])/2;d[i+2]-=min[2];}
  mesh.buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buf);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);}
 const def={buoy:buoyancy(m.surface,path),meshes:m.meshes,wx:Math.max(1,(max[0]-min[0])/2),wy:Math.max(1,(max[1]-min[1])/2),h:Math.max(1,max[2]-min[2])};
 defs.set(path,def);return def;
}
// gmod style spawn tabs, name first then folder
const CATS=[
 ['Explosives',/explos|bomb|grenade|propane|oxygen|oxygentank|gas_?can|canister|_mine|mine0|dynamite|\btnt|warhead|fuel|rocket|missile|ammo|flare/],
 ['Vehicles',/wheel|tyre|tire|engine|seat|chassis|\bcar|truck|airboat|jeep|\bapc|bicycle|motorbike/],
 ['Doors',/door|gate|hatch|elevator/],
 ['Food',/melon|pumpkin|orange|banana|apple|food|bread|milk|hotdog|burger/],
 ['Furniture',/chair|table|desk|sofa|couch|shelf|cabinet|\bbed|stool|bench|drawer|fridge|oven|sink|toilet|bathtub|lamp/],
 ['Nature',/tree|bush|plant|flower|grass|\blog|stump|coral|fern|\brock(?!et)|cliff|stone|dirt|sand/],
 ['Devices',/computer|console|terminal|monitor|screen|radio|phone|button|switch|generator|battery|antenna|satellite|robot|machine|camera/],
 ['Mechanical',/gear|pinion|bevel|robotic|servo|motor|piston|hydraulic|cog/],
 ['Industrial',/pipe|valve|pump|girder|truss|beam|conveyor|boiler|\btank|silo|chimney|scaffold|crane|steel|i_beam/],
 ['Building',/crate|plank|wood|block|brick|concrete|wall|floor|ceiling|roof|stairs|ladder|window|frame|barrel|drum|pallet|sheet|metalbox|column|pillar|rail|fence|plate|tube|cube|triangle|panel/],
 ['Fun & Games',/ball|toy|dice|card|balloon|bumper|slide|swing|track|coaster|jet|propeller|wing/]];
const FOLDERS=[[/props_phx|phxtended|xqm/,'Fun & Games'],[/hunter|props_wasteland|props_junk/,'Building'],[/mechanics/,'Mechanical'],
 [/props_c17|props_docks|props_industrial/,'Industrial'],[/props_foliage/,'Nature'],[/props_doors/,'Doors'],
 [/props_combine|props_lab|citizen_tech|props_office/,'Devices'],[/food/,'Food']];
const ORDER=['Building','Explosives','Fun & Games','Furniture','Doors','Devices','Mechanical','Industrial','Vehicles','Nature','Food','Other'];
function catOf(path,name){
 const s=path+' '+name.toLowerCase();
 for(const [c,r] of CATS)if(r.test(s))return c;
 for(const [r,c] of FOLDERS)if(r.test(path))return c;
 return 'Other';
}
// props with all 3 model files
function buildProps(){
 props=[];
 for(const k of index.keys()){
  const m=k.match(/^(models\/((?:props[^/]*|items|hunter|phxtended|xqm|mechanics|nature|food|cranes))\/(.+))\.mdl$/);
  if(!m||m[3].includes('gib'))continue;
  if(!index.has(m[1]+'.vvd')||!index.has(m[1]+'.dx90.vtx'))continue;
  props.push({path:m[1],cat:catOf(m[1],m[3]),name:m[3]});
 }
 props.sort((a,b)=>a.cat<b.cat?-1:a.cat>b.cat?1:a.name<b.name?-1:a.name>b.name?1:0);
}
const CSS=`#pm{position:fixed;inset:5% 7%;display:none;flex-direction:column;background:#000d;border:1px solid #666;border-radius:8px;z-index:9;color:#eee;font:13px system-ui,sans-serif}
#pm header{display:flex;gap:10px;align-items:center;padding:8px 12px;border-bottom:1px solid #444}
#pm input{flex:1;padding:5px 8px;background:#222;color:#eee;border:1px solid #555;border-radius:4px}
#pm .b{display:flex;flex:1;min-height:0}
#pm .c{width:190px;overflow:auto;border-right:1px solid #444}
#pm .c div{padding:4px 10px;cursor:pointer}
#pm .c div:hover,#pm .c .on{background:#345}
#pm .g{flex:1;overflow:auto;padding:8px;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start}
#pm .g button{padding:6px 10px;background:#223;color:#eee;border:1px solid #556;border-radius:4px;cursor:pointer}
#pm .g button:hover{background:#46a}
#pm .t{padding:5px 12px;background:#223;color:#eee;border:1px solid #556;border-radius:4px;cursor:pointer}
#pm .t.on{background:#46a}`;
function render(){
 const c=menu.querySelector('.c'),g=menu.querySelector('.g'),cats=new Map();
 menu.querySelectorAll('.t').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
 if(tab==='veh'){
  c.replaceChildren();
  g.replaceChildren(...Vehicles.list().filter(n=>n.name.toLowerCase().includes(query)).map(n=>{const b=document.createElement('button');b.textContent=n.name;b.onclick=()=>{toggleMenu(false);Vehicles.spawn(n.id);};return b;}));
  return;}
 if(tab==='npc'){
  const h=document.createElement('div');h.className='on';h.textContent='All NPCs';c.replaceChildren(h);
  g.replaceChildren(...NPCs.list().filter(n=>n.name.toLowerCase().includes(query)).map(n=>{const b=document.createElement('button');b.textContent=n.name;b.title=n.id;b.onclick=()=>{toggleMenu(false);NPCs.spawn(n.id);};return b;}));
  return;}
 for(const p of props)cats.set(p.cat,(cats.get(p.cat)||0)+1);
 const rank=k=>{const i=ORDER.indexOf(k);return i<0?ORDER.length:i;};
 c.replaceChildren(...[['all',props.length],...cats].sort((a,b)=>rank(a[0])-rank(b[0])).map(([k,n])=>{const d=document.createElement('div');d.textContent=k+' ('+n+')';if(k===cat)d.className='on';d.onclick=()=>{cat=k;render();};return d;}));
 const list=props.filter(p=>(cat==='all'||p.cat===cat)&&p.path.includes(query)).slice(0,800);
 if(!list.length){g.textContent=props.length?'No matches.':'No props found. Load the GarrysMod folder.';return;}
 g.replaceChildren(...list.map(p=>{const b=document.createElement('button');b.textContent=p.name;b.title=p.path;b.onclick=()=>{toggleMenu(false);spawn(p.path);};return b;}));
}
function ui(){
 if(menu)return;
 const st=document.createElement('style');st.textContent=CSS;document.head.append(st);
 menu=document.createElement('div');menu.id='pm';
 menu.innerHTML='<header><button class="t" data-t="props">Props</button><button class="t" data-t="npc">NPCS</button><button class="t" data-t="veh">Vehicles</button><span>(Q / Esc to close)</span><input placeholder="Search..."></header><div class="b"><div class="c"></div><div class="g"></div></div>';
 document.body.append(menu);
 menu.querySelectorAll('.t').forEach(b=>b.onclick=()=>{tab=b.dataset.t;render();});
 const inp=menu.querySelector('input');
 inp.oninput=()=>{query=inp.value.toLowerCase();render();};
 inp.onkeydown=e=>{e.stopPropagation();if(e.code==='Escape')toggleMenu(false);};
 document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement&&shown)toggleMenu(false);});
}
function toggleMenu(on=!shown){
 ui();shown=on;menu.style.display=on?'flex':'none';left=clicked=false;
 if(on){held=null;document.exitPointerLock();render();menu.querySelector('input').focus();}
 else{menu.querySelector('input').blur();try{document.getElementById('c').requestPointerLock();}catch(e){}}
}
async function load(ix){
 index=ix;ready=false;errors=[];crates=[];marks=[];bolts=[];links=[];shots=[];booms=[];puffs=[];tracers=[];pending=null;beam=clip=null;held=null;defs.clear();texCache=new Map();sounds.clear();NPCs.clear();Vehicles.clear();
 if(!prg)shaders();audio=audio||new AudioContext();
 if(!fxTex.length)await fxLoad();
 const cache=new Map();
 for(const w of LIST){w.m=null;
  for(const n of [w.model,w.alt].filter(Boolean))try{w.m=await model('models/weapons/'+n,cache,w.type==='tool'?screen():null);break;}catch(e){console.warn(e);}
  if(!w.m)errors.push(w.name+' did not load');}
 buildProps();
 try{fragDef=await loadProp('models/weapons/w_grenade');}catch(e){fragDef=null;console.warn(e);}
 rocketDef=null;
 for(const n of ['models/props_phx/ww2bomb','models/weapons/w_missile','models/weapons/w_missile_closed'])try{rocketDef=await loadProp(n,true);break;}catch(e){}
 if(!rocketDef)console.warn('no rocket model');
 ready=true;refill();select(0,true);
}
function refill(){for(const w of LIST)if(w.type==='gun'){w.ammo=w.clip;w.spare=w.reserve;if(w.second==='smg'||w.second==='ball')w.nades=3;}}
function play(act){if(!cur.m)return;const list=cur.m.seqs.filter(s=>s.act===act);anim=list.length?pickOne(list):cur.m.seqs.find(s=>s.act==='ACT_VM_IDLE')||cur.m.seqs[0];time=0;}
const length=()=>anim?(anim.frames.length-1)/anim.fps:0;
let bar,barT;
function hotbar(){
 if(!bar){const st=document.createElement('style');
  st.textContent='#hb{position:fixed;right:24px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:4px;opacity:0;transition:opacity .4s;pointer-events:none;z-index:5;font:15px "Trebuchet MS",sans-serif}#hb div{min-width:150px;padding:6px 12px;background:#0006;border-radius:6px;color:#ffec0c99}#hb i{font-style:normal;margin-right:10px;opacity:.7}#hb .on{background:#ffec0c33;color:#ffec0c;box-shadow:0 0 8px #ffec0c66}';
  document.head.append(st);bar=document.createElement('div');bar.id='hb';document.body.append(bar);}
 bar.innerHTML=LIST.map((w,i)=>`<div class="${w===cur?'on':''}"><i>${i+1}</i>${w.name}</div>`).join('');
 bar.style.opacity=1;clearTimeout(barT);barT=setTimeout(()=>bar.style.opacity=0,2000);
}
function select(i,force){
 zoomed=false;
 if(i===null){cur=null;held=null;reloading=0;hotbar();return;}
 if(!LIST[i]||(!force&&cur===LIST[i]))return;
 cur=LIST[i];held=null;reloading=0;left=clicked=false;anim=null;play('ACT_VM_DRAW');cool=.4;hotbar();
}
// nearest prop along a ray
function pickCrate(range){
 let best=null,at=range;
 for(const c of crates){let near=0,far=at;const {wx,wy,h}=c.def;
  for(let k=0;k<3;k++){const e=k?wy:wx,lo=c.p[k]-(k<2?e:0),hi=c.p[k]+(k<2?e:h),d=F[k]||1e-9;let a=(lo-eye[k])/d,b=(hi-eye[k])/d;if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);}
  if(near<=far&&near<at){at=near;best=c;}}
 return best&&{crate:best,dist:at};
}
const centre=c=>[c.p[0],c.p[1],c.p[2]+c.def.h/2],rad=c=>Math.max(c.def.wx,c.def.wy);
// props collide as boxes (Walk.dyn)
function makeBox(c){return {owner:c,dyn:true,tri:false,stamp:0,ghost:false,min:[0,0,0],max:[0,0,0],planes:[[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0],[0,0,1,0],[0,0,-1,0]]};}
function boxSync(c){const b=c.box,{wx,wy,h}=c.def,[x,y,z]=c.p;b.min=[x-wx,y-wy,z];b.max=[x+wx,y+wy,z+h];
 b.planes[0][3]=x+wx;b.planes[1][3]=wx-x;b.planes[2][3]=y+wy;b.planes[3][3]=wy-y;b.planes[4][3]=z+h;b.planes[5][3]=-z;b.ghost=c===held;}
function syncDyn(){Walk.dyn.length=0;for(const c of crates){boxSync(c);Walk.dyn.push(c.box);}for(const b of NPCs.boxes())Walk.dyn.push(b);for(const b of Vehicles.boxes())Walk.dyn.push(b);}
function target(range){const tr=Walk.ray(eye,add(eye,F,range)),c=crates.length&&pickCrate(range*tr.frac);return {tr,hit:c||null};}
async function spawn(path,reach=200){
 let def;try{def=await loadProp(path);}catch(e){console.warn(e);errors.push(path.split('/').pop()+' did not load');return;}
 const tr=Walk.ray(eye,add(eye,F,reach+Math.max(def.wx,def.wy)));
 let p=add(tr.end,F,-Math.max(def.wx,def.wy)*1.8);p[2]-=def.h/2;
 const free=()=>!Walk.sweep(p,p,def.h,def.wx,def.wy,{}).solid;for(let i=0;i<80&&!free();i++)p[2]+=4;
 if(!free())return;
 const c={p,v:[0,0,0],frozen:false,def,path};c.box=makeBox(c);crates.push(c);if(crates.length>40)crates.shift();syncDyn();
}
function mark(r,size){
 const n=r.normal.slice(0,3),s=unit(cross(n,Math.abs(n[2])<.9?[0,0,1]:[1,0,0])),t=cross(n,s),data=[];
 for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])data.push(...r.end.map((v,k)=>v+n[k]*.3+(s[k]*i+t[k]*j)*size),i,j);
 marks.push(data);if(marks.length>128)marks.shift();
}
function reload(){
 if(!cur||cur.type!=='gun'||reloading>0||cur.ammo>=cur.clip||!cur.spare)return;
 play(cur.frag?'ACT_VM_DRAW':'ACT_VM_RELOAD');reloading=Math.max(cur.shell?.4:1,length());sound(cur.reload);
}
function attack(){
 if(cur.type==='melee'){
  const {tr,hit}=target(75),box=Walk.box(eye,add(eye,F,75)),any=hit||tr.normal||box.normal;
  play(any?'ACT_VM_HITCENTER':'ACT_VM_MISSCENTER');cool=cur.delay;sound(cur.swing||'weapons/iceaxe/iceaxe_swing1');
  if(any)sound(pickOne(cur.hits||['weapons/crowbar/crowbar_impact1','weapons/crowbar/crowbar_impact2']));
  NPCs.shoot(eye,F,75,cur.dmg||25);
  if(hit){hit.crate.v=add(hit.crate.v,F,250);}else if(tr.normal)mark(tr,3);
  return;
 }
 if(!cur.ammo){cool=.3;if(cur.spare)reload();else sound(cur.empty);return;}
 cur.ammo--;cool=cur.delay;play(cur.frag?'ACT_VM_THROW':'ACT_VM_PRIMARYATTACK');sound(cur.fire);punch+=cur.punch;
 if(cur.frag||cur.rocket){launch(cur.frag?'frag':'rocket',cur.frag?1200:1500);return;}
 if(cur.bolt){bolts.push({p:[...eye],v:F.map(v=>v*3500),dir:[...F],life:5,stuck:false});return;}
 bullets(cur.pellets||1);
}
function grab(c,d){held=c;dist=d;c.frozen=false;sound(cur.pick);}
function release(){if(held){held=null;sound(cur.drop);}}
function mouse(button,down){
 if(!ready||!cur||!wasAlive||shown||Vehicles.driving()){left=false;return;}
 if(button===0){left=down;if(down)clicked=true;
  if(cur.type==='phys'){
   if(!down)release();else{const {hit}=target(8192);play('ACT_VM_PRIMARYATTACK');if(hit)grab(hit.crate,hit.dist+rad(hit.crate));}
  }else if(cur.type==='grav'&&down&&cool<=0){
   const c=held||target(250).hit?.crate;cool=.5;
   if(c){held=null;c.frozen=false;c.v=add([0,0,0],F,1500);play('ACT_VM_PRIMARYATTACK');sound(cur.fire);punch+=.05;}else sound(cur.empty);
  }
 }
 if(cur.type==='tool'&&down&&cool<=0&&(button===0||button===2))useTool(button);
 if(button===2&&down){
  if(cur.second){if(cool<=0){reloading=0;secondary();}}
  else if(cur.frag){if(cool<=0&&cur.ammo){cur.ammo--;cool=cur.delay;play('ACT_VM_SECONDARYATTACK');launch('frag',350);}}
  else if(cur.bolt)zoomed=!zoomed;
  else if(cur.type==='phys'&&held){held.frozen=true;held.v=[0,0,0];held=null;left=false;sound(cur.drop);}
  else if(cur.type==='grav'){if(held)release();else{const {hit}=target(250);if(hit)grab(hit.crate,60+rad(hit.crate));}}
 }
}
function key(code){
 if(!ready||!wasAlive)return;
 if(code==='KeyQ'){toggleMenu();return;}
 if(shown){if(code==='Escape')toggleMenu(false);return;}
 if(/^Digit[1-9]$/.test(code))select(+code[5]-1);
 else if(code==='Digit0')select(null);
 else if(code==='Minus')select(9);
 else if(code==='Equal')select(10);
 else if(code==='KeyG')select(11);
 else if(code==='KeyT')select(12);
 else if(code==='KeyF'){flash=!flash;sound('items/flashlight1');}
 else if(code==='KeyR'){if(cur?.type==='tool'){mode=(mode+1)%MODES.length;pending=null;screen();}else if(cur?.type==='phys')for(const c of crates)c.frozen=false;else reload();}
}
// true if a weapon ate the wheel
function wheel(step,walking){
 if(shown)return true;
 if(held&&cur.type==='phys'){dist=Math.max(60,dist-step*40);return true;}
 if(!walking||!ready)return false;
 select(((cur?LIST.indexOf(cur):0)+(step<0?-1:1)+LIST.length)%LIST.length);return true;
}
function physics(dt){groups();syncDyn();
 for(const c of crates){
  if(c.frozen)continue;
  const {wx,wy,h}=c.def;
  if(c===held){const goal=add(eye,F,dist);goal[2]-=h/2;c.v=sub(goal,c.p).map(v=>v*12);}else if(c.float)c.v=c.v.map(v=>v*Math.max(0,1-.5*dt));else{
   c.v[2]-=600*dt;const wet=Walk.submerged(c.p,Math.max(8,h));
   if(wet){c.v[2]+=600*c.def.buoy*wet*dt;const drag=Math.max(0,1-4*wet*dt);c.v=c.v.map(v=>v*drag);}
  }
  let t=dt;
  for(let i=0;i<3&&t>0;i++){
   const tr=Walk.sweep(c.p,add(c.p,c.v,t),h,wx,wy,c);
   if(tr.solid){c.p[2]+=1;c.v=[0,0,0];break;}
   c.p=tr.end;if(!tr.normal)break;t*=1-tr.frac;
   const n=tr.normal,into=dot(c.v,n),bounce=into<-150?1.3:1;c.v=c.v.map((v,k)=>v-n[k]*into*bounce);
   if(n[2]>.7){const f=Math.max(0,1-5*dt);c.v[0]*=f;c.v[1]*=f;}
  }
 }
}
function attribs(n){for(let i=0;i<5;i++)i<n?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);}
const layout=()=>{gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);};
function frame(dt,at,dir,right,up,m,W,H,alive){
 if(!ready)return;
 eye=at;F=dir;
 if(alive&&!wasAlive){refill();select(0,true);}
 wasAlive=alive;if(!alive){held=null;left=clicked=zoomed=false;}
 punch*=Math.max(0,1-9*dt);shake*=Math.max(0,1-4*dt);cool-=dt;time+=dt;
 if(alive&&cur&&!shown&&!Vehicles.driving()){
  if(cur.shell&&reloading>0&&clicked&&cur.ammo)reloading=0; // firing interrupts shell reload
  if(reloading>0){reloading-=dt;if(reloading<=0){const n=Math.min(cur.shell?1:cur.clip,cur.clip-cur.ammo,cur.spare);cur.ammo+=n;cur.spare-=n;if(cur.shell)reload();}}
  else if((cur.type==='gun'||cur.type==='melee')&&cool<=0&&(clicked||(left&&cur.auto))){clicked=false;attack();}
  else if((cur.bolt||cur.rocket||cur.frag)&&!cur.ammo&&cur.spare&&cool<=0){zoomed=false;reload();}
 }
 // push props by walking, heavier = slower
 if(alive&&dt>0&&!Vehicles.driving())for(const c of crates){
  if(c.frozen||c===held)continue;
  const {wx,wy,h}=c.def,dx=c.p[0]-at[0],dy=c.p[1]-at[1],ox=wx+19-Math.abs(dx),oy=wy+19-Math.abs(dy);
  if(ox>0&&oy>0&&at[2]-60<c.p[2]+h&&at[2]+8>c.p[2]){
   const k=ox<oy?0:1,d=k?dy:dx,s=Math.max(8,Math.min(160,4e6/(wx*wy*h)));
   if((at[k]-lastEye[k])*d>0&&Math.abs(c.v[k])<s)c.v[k]=(d<0?-1:1)*s;}}
 if(dt>0){bobSpeed=alive?Math.min(320,Math.hypot(at[0]-lastEye[0],at[1]-lastEye[1])/dt):0;bobTime+=dt*bobSpeed/320;}
 lastEye=[...at];
 physics(dt);solve(dt);flyBolts(dt);flyShots(dt);
 gl.activeTexture(gl.TEXTURE0);
 const nades=fragDef?shots.filter(s=>s.type==='frag'):[],rockets=rocketDef?shots.filter(s=>s.type==='rocket'):[];
 if(crates.length||nades.length||rockets.length){
  gl.useProgram(propPrg.prg);gl.uniformMatrix4fv(propPrg.m,false,m);gl.uniform1i(propPrg.d,0);gl.uniform1f(propPrg.fOn,flash?1:0);gl.uniform3fv(propPrg.fPos,eye);gl.uniform3fv(propPrg.fDir,F);attribs(3);
  const items=[...crates,...nades.map(s=>({def:fragDef,p:s.p,ang:s.a,ax:s.ax})),...rockets.map(s=>{const M=spinMat(s.ax||[0,0,1],s.a||0),h=rocketDef.h/2;return {def:rocketDef,p:add(s.p,[M[6]*h,M[7]*h,M[8]*h],-1),ang:s.a,ax:s.ax};})];
  for(const d of new Set(items.map(c=>c.def)))for(const mesh of d.meshes){
   gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buf);layout();gl.bindTexture(gl.TEXTURE_2D,mesh.tex);gl.uniform1f(propPrg.test,mesh.test?1:0);
   for(const c of items)if(c.def===d){gl.uniform3fv(propPrg.o,c.p);gl.uniform3fv(propPrg.tint,c.color||[1,1,1]);gl.uniformMatrix3fv(propPrg.r,false,c.ang?spinMat(c.ax,c.ang):I3);gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);}}
 }
 NPCs.frame(dt,m,alive);
 Vehicles.frame(dt,m);
 if(marks.length){
  gl.useProgram(markPrg.prg);gl.uniformMatrix4fv(markPrg.m,false,m);attribs(2);
  gl.bindBuffer(gl.ARRAY_BUFFER,dyn);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(marks.flat()),gl.STREAM_DRAW);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLES,0,marks.length*6);gl.disable(gl.BLEND);gl.depthMask(true);
 }
 if(held&&cur.type==='phys'){
  const from=eye.map((v,k)=>v+F[k]*30+right[k]*9-up[k]*7);
  drawLines(m,[...from,...centre(held)],[.4,.8,1]);
 }
 drawLines(m,links.filter(l=>l.type!=='Weld').flatMap(l=>[...point(l.a),...point(l.b)]),[.55,.4,.2]);
 drawLines(m,shots.filter(s=>(s.type!=='frag'||!fragDef)&&(s.type!=='rocket'||!rocketDef)).flatMap(s=>[...add(s.p,unit(s.v),s.type==='ball'?-60:-30),...s.p]),[1,.9,.5]);
 for(const b of booms)b.t+=dt;
 booms=booms.filter(b=>b.t<3&&b.parts.some(q=>q.t<q.life));
 drawFx(m,right,up,dt);
 drawLines(m,tracers.flatMap(t=>[...t.a,...t.b]),[1,.85,.4]);
 for(const t of tracers)t.t-=dt;tracers=tracers.filter(t=>t.t>0);
 const lines=bolts.flatMap(b=>[...add(b.p,b.dir,-24),...b.p]);
 if(beam){beam.t-=dt;lines.push(...eye.map((v,k)=>v+F[k]*30+right[k]*9-up[k]*7),...beam.to);if(beam.t<=0)beam=null;}
 drawLines(m,lines,[.4,.8,1]);
 const ammo=document.getElementById('ammo');
 ammo.style.display=alive&&cur?'block':'none';
 if(cur)ammo.textContent=cur.name+(cur.type==='gun'?`  ${cur.ammo} | ${cur.spare}`+(cur.nades!==undefined?`  alt ${cur.nades}`:''):cur.type==='tool'?`  ${MODES[mode]} (R)`:'');
 if(!alive||!cur||!cur.m||!anim||zoomed||Vehicles.driving())return;
 let f=time*anim.fps;const end=anim.frames.length-1;
 if(f>=end&&anim.act!=='ACT_VM_IDLE'){
  if(cur.pellets&&/ACT_VM_(PRIMARY|SECONDARY)ATTACK/.test(anim.act)){play('ACT_SHOTGUN_PUMP');sound('weapons/shotgun/shotgun_cock');}else play('ACT_VM_IDLE');
  f=0;}
 const last=anim.frames.length-1,mats=bob(skin(cur.m,anim,last>0?f%last:0));
 gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(prg.prg);
 const ty=Math.tan(27*Math.PI/180)*.75;gl.uniform2f(prg.f,ty*W/H,ty);gl.uniform1i(prg.d,0);attribs(3);
 gl.bindBuffer(gl.ARRAY_BUFFER,dyn);
 for(const mesh of cur.m.meshes){
  gl.bufferData(gl.ARRAY_BUFFER,vertices(mesh,mats),gl.STREAM_DRAW);layout();gl.bindTexture(gl.TEXTURE_2D,mesh.tex);gl.uniform1f(prg.test,mesh.test?1:0);
  if(mesh.blend){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
  gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);gl.disable(gl.BLEND);
 }
}
// nade tumble, column-major because webgl1 takes no transpose
const I3=new Float32Array([1,0,0,0,1,0,0,0,1]);
function spinMat(ax,a){
 const [x,y,z]=ax,c=Math.cos(a),s=Math.sin(a),t=1-c;
 return new Float32Array([t*x*x+c,t*x*y+s*z,t*x*z-s*y,t*x*y-s*z,t*y*y+c,t*y*z+s*x,t*x*z+s*y,t*y*z-s*x,t*z*z+c]);
}
function drawLines(m,data,color){
 if(!data.length)return;
 gl.useProgram(linePrg.prg);gl.uniformMatrix4fv(linePrg.m,false,m);gl.uniform3fv(linePrg.c,color);attribs(1);
 gl.bindBuffer(gl.ARRAY_BUFFER,dyn);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STREAM_DRAW);
 gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.drawArrays(gl.LINES,0,data.length/3);
}
return {load,frame,mouse,key,wheel,zoom:()=>zoomed,light:()=>flash,punch:()=>punch+shake*(Math.sin(time*97)*.65+Math.sin(time*53)*.35),error:()=>errors.join('\n'),
 env:{model:(n,want)=>model(n,texCache,null,want),tracer:(a,b)=>tracers.push({a:[...a],b:[...b],t:.06}),skin,vertices,sound,fail:m=>errors.push(m),get crates(){return crates;},get eye(){return eye;},get F(){return F;}}};
})();
