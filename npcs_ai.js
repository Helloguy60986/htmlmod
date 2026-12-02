// GMod NPCs. Zombie and headcrab logic ported from Valve's Source SDK 2013
// (npc_BaseZombie, npc_zombie, npc_fastzombie, npc_PoisonZombie, npc_headcrab). Dead NPCs ragdoll.
const NPCs=(()=>{
const S=(p,n,s=1)=>Array.from({length:n},(_,i)=>p+(i+s));
const pick=a=>a&&a.length?a[Math.random()*a.length|0]:null;
const rnd=(a,b)=>a+Math.random()*(b-a);
const CAT='Zombies + Enemy Aliens';
const hitp=S('npc/zombie/claw_strike',3);
// yaw: MaxYawSpeed()*10 = degrees per second [standing, moving, attacking]
const D=[
 {id:'npc_antlion',name:'Antlion',kind:'melee',model:'models/antlion',hp:30,w:18,h:40,speed:250,reach:60,dmg:5,fov:-.2,yaw:[300,300,300],
  snd:{pain:S('npc/antlion/pain',2),atk:S('npc/antlion/attack_single',3),idle:S('npc/antlion/idle',5),die:S('npc/antlion/pain',2),hitp}},
 {id:'npc_antlionguard',name:'Antlion Guard',kind:'melee',model:'models/antlion_guard',hp:500,w:36,h:90,speed:300,reach:110,dmg:20,fov:-.2,yaw:[200,200,200],
  snd:{pain:S('npc/antlion_guard/angry',3),atk:S('npc/antlion_guard/angry',3),idle:['npc/antlion_guard/growl_idle'],die:['npc/antlion_guard/antlion_guard_die1'],hitp}},
 {id:'npc_fastzombie',name:'Fast Zombie',kind:'fast',zombie:true,model:'models/zombie/fast',hp:50,w:13,h:72,speed:285,reach:55,dmg:3,fov:.2,yaw:[250,1600,200],crab:'npc_headcrab_fast',
  snd:{pain:['npc/fast_zombie/wake1'],atk:['npc/fast_zombie/fz_frenzy1'],idle:S('npc/fast_zombie/idle',3),die:['npc/fast_zombie/wake1'],alert:['npc/fast_zombie/fz_alert_close1'],scream:['npc/fast_zombie/fz_scream1'],hitp:S('npc/fast_zombie/claw_strike',3)}},
 {id:'npc_headcrab_fast',name:'Fast Headcrab',kind:'crab',model:'models/headcrab',hp:10,w:12,h:24,speed:300,dmg:5,fov:.5,yaw:[300,300,300],
  snd:{pain:S('npc/headcrab_fast/pain',3),atk:S('npc/headcrab_fast/attack',3),idle:S('npc/headcrab_fast/idle',3),die:['npc/headcrab_fast/die1']}},
 {id:'npc_headcrab',name:'Headcrab',kind:'crab',model:'models/headcrabclassic',hp:10,w:12,h:24,speed:60,dmg:5,fov:.5,yaw:[300,300,300],
  snd:{pain:S('npc/headcrab/pain',3),atk:S('npc/headcrab/attack',3),idle:S('npc/headcrab/idle',3),die:['npc/headcrab/die1'],alert:['npc/headcrab/alert1']}},
 {id:'npc_headcrab_poison',name:'Poison Headcrab',kind:'crab',poison:true,model:'models/headcrabblack',hp:35,w:12,h:24,speed:60,dmg:5,fov:.5,yaw:[300,300,300],
  snd:{pain:S('npc/headcrab_poison/ph_pain',3),atk:S('npc/headcrab_poison/ph_jump',3),idle:S('npc/headcrab_poison/ph_idle',3),die:S('npc/headcrab_poison/ph_pain',3)}},
 {id:'npc_poisonzombie',name:'Poison Zombie',kind:'poison',zombie:true,model:'models/zombie/poison',hp:175,w:13,h:72,speed:55,reach:70,dmg:20,fov:.2,yaw:[250,150,1200],
  snd:{pain:S('npc/zombie_poison/pz_pain',3),atk:S('npc/zombie_poison/pz_warn',2),idle:S('npc/zombie_poison/pz_idle',3,2),die:S('npc/zombie_poison/pz_die',2),alert:['npc/zombie_poison/pz_alert_close1'],throw:S('npc/zombie_poison/pz_throw',2,2),hitp}},
 {id:'npc_zombie',name:'Zombie',kind:'melee',zombie:true,model:'models/zombie/classic',hp:50,w:13,h:72,speed:50,reach:55,dmg:10,fov:.2,yaw:[250,150,1200],crab:'npc_headcrab',swat:true,
  snd:{pain:S('npc/zombie/zombie_pain',6),atk:S('npc/zombie/zo_attack',2),idle:S('npc/zombie/zombie_voice_idle',14),die:S('npc/zombie/zombie_die',3),alert:S('npc/zombie/zombie_alert',3),hitp,miss:S('npc/zombie/claw_miss',2),step:S('npc/zombie/foot',3)}},
 {id:'npc_zombine',name:'Zombine',kind:'melee',zombie:true,model:'models/zombie/zombie_soldier',hp:100,w:13,h:72,speed:70,reach:55,dmg:10,fov:.2,yaw:[250,150,1200],crab:'npc_headcrab',swat:true,charge:true,
  snd:{pain:S('npc/zombine/zombine_pain',4),atk:S('npc/zombine/zombine_charge',2),idle:S('npc/zombine/zombine_idle',4),die:S('npc/zombine/zombine_die',2),alert:S('npc/zombine/zombine_alert',6),hitp}}
];
// humans: dmg per shot, delay between shots (no dmg = unarmed)
const human=(id,name,team,model,hp,dmg,delay,fire,snd)=>D.push({id,name,team,model,hp,dmg,delay,kind:'human',charge:true,w:13,h:72,speed:140,fov:0,yaw:[300,300,300],snd:{...snd,fire:fire?[fire]:[]}});
const soldier={pain:S('npc/combine_soldier/pain',3),die:S('npc/combine_soldier/die',3)},cop={pain:S('npc/metropolice/pain',4),die:S('npc/metropolice/die',4)};
const man={pain:S('vo/npc/male01/pain0',9),die:S('vo/npc/male01/pain0',9)},woman={pain:S('vo/npc/female01/pain0',9),die:S('vo/npc/female01/pain0',9)};
human('npc_combine_s','Combine Soldier','combine','models/combine_soldier',50,4,.25,'weapons/smg1/smg1_fire1',soldier);
human('npc_combine_elite','Combine Elite','combine','models/combine_super_soldier',70,6,.2,'weapons/ar2/fire1',soldier);
human('npc_metropolice','Metro Police','combine','models/police',40,3,.4,'weapons/pistol/pistol_fire2',cop);
human('npc_citizen','Citizen (male)','rebel','models/humans/group03/male_07',40,4,.25,'weapons/smg1/smg1_fire1',man);
human('npc_citizen_f','Citizen (female)','rebel','models/humans/group03/female_01',40,3,.4,'weapons/pistol/pistol_fire2',woman);
human('npc_barney','Barney','rebel','models/barney',100,5,.4,'weapons/pistol/pistol_fire2',man);
human('npc_alyx','Alyx','rebel','models/alyx',100,5,.25,'weapons/pistol/pistol_fire2',woman);
human('npc_kleiner','Dr. Kleiner','rebel','models/kleiner',60,0,1,null,man);
human('npc_vortigaunt','Vortigaunt','rebel','models/vortigaunt',100,25,1.5,'npc/vort/attack_shoot',{pain:[],die:[]});
// humans pick the nearest visible enemy, close in, then shoot
function fight(n,dt,alive){
 const d=n.d,q=d.q,f=Walk.feet(),eye=[n.p[0],n.p[1],n.p[2]+64];
 n.senseT-=dt;
 if(n.senseT<=0){n.senseT=.25;
  const foes=list.filter(o=>o!==n&&o.d.team!==d.team).map(o=>({o,p:o.p,h:o.d.h*.6}));
  if(d.team==='combine'&&alive)foes.push({o:null,p:f,h:48});
  n.foe=null;let best=2048;
  for(const t of foes){const l=Math.hypot(t.p[0]-n.p[0],t.p[1]-n.p[1]);
   if(l<best&&!Walk.ray(eye,[t.p[0],t.p[1],t.p[2]+t.h]).normal){best=l;n.foe=t;}}
 }
 const t=n.foe;
 if(!t||(t.o?t.o.dead:!alive)){
  n.foe=null;const l=Math.hypot(f[0]-n.p[0],f[1]-n.p[1]);
  if(d.team==='combine')wander(n,dt);
  else if(l>150&&l<900){n.charging=l>350;moveTo(n,f,dt);}else setAnim(n,q.idle[0],true);
  return;}
 const p=t.o?t.o.p:f,l=Math.hypot(p[0]-n.p[0],p[1]-n.p[1]);
 if(!d.dmg){setAnim(n,q.idle[0],true);return;}
 if(l>700){n.charging=true;moveTo(n,p,dt);return;}
 turn(n,yawTo(n,p),300,dt);setAnim(n,q.aim[0]||q.idle[0],true);
 if(n.clock<n.nextRange||facing(n,p)<.9)return;
 n.nextRange=n.clock+d.delay*rnd(.8,1.6);say(n,'fire');
 const from=[n.p[0]+Math.cos(n.yaw)*24,n.p[1]+Math.sin(n.yaw)*24,n.p[2]+52],to=[p[0],p[1],p[2]+t.h],hit=Math.random()<.6;
 if(!hit)to[2]+=rnd(20,50);
 if(Walk.ray(from,to).normal)return;
 E().tracer(from,to);
 if(!hit)return;
 if(!t.o)Walk.hurt(d.dmg);
 else{t.o.hitPoint=centre(t.o);const v=to.map((x,k)=>x-from[k]),m=Math.hypot(...v)||1;hurt(t.o,d.dmg,v.map(x=>x/m),false);}
}
// vehicles run over whatever they hit at speed
function ram(p,dir,speed){
 for(const n of [...list])if(Math.hypot(n.p[0]-p[0],n.p[1]-p[1])<n.d.w+70&&Math.abs(n.p[2]-p[2])<70&&(n.p[0]-p[0])*dir[0]+(n.p[1]-p[1])*dir[1]>0){
  n.hitPoint=centre(n);hurt(n,speed*.3,dir,false);}
}
let list=[],dolls=[],prg,buf,poison=0,poisonT=0;
const E=()=>Weapons.env;
const find=(m,act,re)=>{const l=m.seqs.filter(s=>s.act===act);return l.length?l:re?m.seqs.filter(s=>re.test(s.name)):[];};
const len=s=>Math.max(.1,(s.frames.length-1)/s.fps);
const centre=n=>[n.p[0],n.p[1],n.p[2]+n.d.h/2];
function say(n,k){
 const f=Walk.feet(),d=Math.hypot(f[0]-n.p[0],f[1]-n.p[1],f[2]-n.p[2]),v=Math.max(0,1-d/1800),s=pick(n.d.snd[k]);
 if(s&&v>0)E().sound(s,v);
}
function setAnim(n,s,loop){if(!s)return false;if(n.seq!==s||!loop){n.seq=s;n.time=0;}n.loop=loop;return true;}
function makeBox(n){return {owner:n,dyn:true,tri:false,stamp:0,ghost:false,min:[0,0,0],max:[0,0,0],planes:[[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0],[0,0,1,0],[0,0,-1,0]]};}
function boxSync(n){const b=n.box,{w,h}=n.d,[x,y,z]=n.p;b.min=[x-w,y-w,z];b.max=[x+w,y+w,z+h];
 b.planes[0][3]=x+w;b.planes[1][3]=w-x;b.planes[2][3]=y+w;b.planes[3][3]=w-y;b.planes[4][3]=z+h;b.planes[5][3]=-z;}
// ---- movement
function walkTo(n,vx,vy,dt){
 const {w,h}=n.d,p=n.p,to=[p[0]+vx*dt,p[1]+vy*dt,p[2]],tr=Walk.sweep(p,to,h,w,w,n);
 if(tr.solid)return;
 if(!tr.normal){n.p=tr.end;return;}
 const up=Walk.sweep(p,[p[0],p[1],p[2]+18],h,w,w,n).end,f=Walk.sweep(up,[to[0],to[1],up[2]],h,w,w,n);
 if(!f.solid&&f.frac>tr.frac+.05){n.p=f.end;return;}
 const nm=tr.normal,into=vx*nm[0]+vy*nm[1],r=1-tr.frac,e=tr.end;
 n.p=Walk.sweep(e,[e[0]+(vx-nm[0]*into)*dt*r,e[1]+(vy-nm[1]*into)*dt*r,e[2]],h,w,w,n).end;
}
function fall(n,dt){
 const {w,h}=n.d,p=n.p;n.vz-=600*dt;
 const tr=Walk.sweep(p,[p[0],p[1],p[2]+n.vz*dt],h,w,w,n);
 if(tr.solid){n.p=[p[0],p[1],p[2]+1];n.vz=0;return;}
 n.p=tr.end;
 if(tr.normal){n.ground=n.vz<=0&&tr.normal[2]>.7;n.vz=0;}else n.ground=false;
}
const yawTo=(n,t)=>Math.atan2(t[1]-n.p[1],t[0]-n.p[0]);
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function turn(n,yaw,degrees,dt){const r=degrees*Math.PI/180*dt;n.yaw+=Math.max(-r,Math.min(r,angle(yaw-n.yaw)));}
const facing=(n,t)=>Math.cos(angle(yawTo(n,t)-n.yaw));
// is the straight path in a direction open (allowing a step up)?
function open(n,yaw,reach){
 const {w,h}=n.d,a=[n.p[0],n.p[1],n.p[2]+18];
 const tr=Walk.sweep(a,[a[0]+Math.cos(yaw)*reach,a[1]+Math.sin(yaw)*reach,a[2]],h-18,w,w,n);
 return !tr.solid&&!tr.normal;
}
// move toward a goal, steering around obstacles (stands in for the engine's node graph)
function moveTo(n,goal,dt){
 const d=n.d,dx=goal[0]-n.p[0],dy=goal[1]-n.p[1],dist=Math.hypot(dx,dy);
 if(dist<24)return true;
 const q=d.q,run=d.kind==='fast'||d.speed>150||(d.charge&&n.charging);
 const seq=run?q.run[0]||q.walk[0]:q.walk[n.gait%(q.walk.length||1)]||q.run[0];
 setAnim(n,seq,true);
 // speed comes from the animation's own movement, as in Source
 const speed=seq&&seq.speed>5?seq.speed:d.speed;
 let yaw=Math.atan2(dy,dx);const reach=Math.min(dist,d.w+36);
 n.steerT-=dt;
 if(n.steerT>0&&open(n,n.steer,reach))yaw=n.steer;
 else if(!open(n,yaw,reach)){
  for(const off of [.5,-.5,1,-1,1.57,-1.57,2.2,-2.2]){const y=yaw+off*n.side;if(open(n,y,reach)){n.steer=y;n.steerT=.5;yaw=y;break;}}
 }
 turn(n,yaw,d.yaw[1],dt);
 const k=Math.max(0,Math.cos(angle(yaw-n.yaw))),old=n.p;
 walkTo(n,Math.cos(n.yaw)*speed*k,Math.sin(n.yaw)*speed*k,dt);
 n.stuck=Math.hypot(n.p[0]-old[0],n.p[1]-old[1])<speed*dt*.2?n.stuck+dt:0;
 if(n.stuck>1){n.side*=-1;n.stuck=0;n.steerT=0;return n.state!=='combat';}
 return false;
}
// ---- damage to the player
function bite(n,dmg){
 const hp=Walk.health();if(hp<=0)return;
 if(n.d.poison){ // takes the player down to 1 health, which then heals back
  const first=Math.min(dmg,hp-1);Walk.hurt(first);if(hp-first>1)Walk.hurt(hp-first-1);poison+=hp-1;poisonT=3;
 }else Walk.hurt(dmg);
}
// ClawAttack(): a hull the size of the zombie swept forward by the claw range
function claw(n,dmg,range){
 const f=Walk.feet(),dist=Math.hypot(f[0]-n.p[0],f[1]-n.p[1]),dz=Math.abs(f[2]-n.p[2]);
 const hit=Walk.health()>0&&dist<range+n.d.w+16&&dz<70&&facing(n,f)>.5&&!Walk.ray(centre(n),[f[0],f[1],f[2]+36]).normal;
 if(hit){bite(n,dmg);say(n,'hitp');}else say(n,'miss');
 return hit;
}
// velocity needed to jump at a point (CBaseHeadcrab::JumpAttack / CFastZombie::LeapAttack)
function jumpVel(from,to,maxSpeed,extra){
 let h=Math.max(16,Math.min(120,to[2]-from[2]));const add=extra&&h<32?8:0;h+=add;
 const vz=Math.sqrt(1200*h),t=vz/600+Math.sqrt(2*add/600),v=[(to[0]-from[0])/t,(to[1]-from[1])/t,vz];
 const l=Math.hypot(...v);return l>maxSpeed?v.map(c=>c*maxSpeed/l):v;
}
function leap(n,v){n.p=[n.p[0],n.p[1],n.p[2]+1];[n.vx,n.vy,n.vz]=v;n.air=true;n.ground=false;n.touched=false;n.airT=0;}
function flying(n,dt,alive){
 n.airT+=dt;walkTo(n,n.vx,n.vy,dt);fall(n,dt);
 const f=Walk.feet(),d=n.d;
 if(alive&&!n.touched&&Math.hypot(f[0]-n.p[0],f[1]-n.p[1])<d.w+20&&n.p[2]<f[2]+72&&n.p[2]+d.h>f[2]){
  n.touched=true;n.vx=n.vy=0;
  if(d.kind==='fast')claw(n,5,d.reach);else{bite(n,d.dmg);say(n,'atk');}
 }
 if(n.ground&&n.airT>.1){n.air=false;n.vx=n.vy=0;n.task=null;if(d.kind==='crab')n.nextRange=n.clock+(n.touched?1:1.2);}
}
// ---- attacks played from an animation; hits fire on the model's own animation events
function startTask(n,kind,seq,fallback){
 if(!setAnim(n,seq,false))return false;
 n.task={kind,dur:len(seq),fallback:fallback.map(([c,e])=>({cycle:c,name:e})),fired:new Set()};return true;
}
function animEvents(n,cycle,fn){
 const own=(n.seq.events||[]).filter(e=>/ATTACK|SWATITEM|THROW_CRAB|THROW_WARN|POISON_SPIT|JUMPATTACK|LEAP/.test(e.name)&&!/SCREAM|BROADCAST/.test(e.name));
 const ev=own.length?own:n.task.fallback;
 ev.forEach((e,i)=>{if(cycle>=e.cycle&&!n.task.fired.has(i)){n.task.fired.add(i);fn(e.name);}});
}
function onEvent(n,name){
 const d=n.d,f=Walk.feet(),k=n.task.kind;
 if(k==='swat'){const c=n.prop;n.prop=null;n.nextSwat=n.clock+rnd(2,4);
  if(c&&Math.hypot(c.p[0]-n.p[0],c.p[1]-n.p[1])<d.w+Math.max(c.def.wx,c.def.wy)+80){
   const from=[c.p[0],c.p[1],c.p[2]+c.def.h/2],v=[f[0]-from[0],f[1]-from[1],f[2]+36-from[2]],l=Math.hypot(...v)||1;
   c.frozen=false;c.v=v.map(x=>x/l*800);c.v[2]+=200;c.thrown={by:n,until:n.clock+1.5};say(n,'hitp');}
  return;}
 if(/THROW_WARN/.test(name)){say(n,'atk');return;}
 if(/THROW_CRAB/.test(name)){say(n,'throw');if(n.crabs>0){n.crabs--;const eye=[n.p[0],n.p[1],n.p[2]+d.h-8];
   create('npc_headcrab_poison',eye,n.yaw).then(c=>{if(c){leap(c,jumpVel(eye,[f[0],f[1],f[2]+64],1000,true));c.state='combat';setAnim(c,c.d.q.leap[0],false);}});}
  return;}
 if(k==='crabjump'){const eye=[f[0],f[1],f[2]+64];say(n,'atk');leap(n,jumpVel(n.p,eye,650,true));return;}
 if(k==='leap')return;
 if(/ATTACK|SPIT/.test(name))claw(n,d.dmg,d.reach);
}
function runTask(n,dt,alive){
 const t=n.task,cycle=Math.min(1,n.time/t.dur),f=Walk.feet();
 if(alive&&t.kind!=='flinch')turn(n,yawTo(n,f),n.d.yaw[2],dt);
 animEvents(n,cycle,e=>onEvent(n,e));
 if(n.task!==t||cycle<1)return;
 n.task=null;
 if(t.kind==='leap'){ // the crouch is over: launch
  say(n,'atk');const v=jumpVel(n.p,[f[0],f[1],f[2]+36],1000,false);leap(n,v);n.nextRange=n.clock+2;
  setAnim(n,n.d.q.strike[0]||n.d.q.leap[0],true);return;
 }
 // fast zombie melee: swipe, swipe, frenzy, then a big slash if still in reach
 if(n.combo.length){const next=n.combo.shift();
  if(next==='slash'&&!canMelee(n,f))return;
  startTask(n,'melee',n.d.q[next][0]||pick(n.d.q.atk),next==='frenzy'?[[2,'none']]:[[.4,'AE_ZOMBIE_ATTACK_RIGHT']]);}
}
const canMelee=(n,f)=>Math.hypot(f[0]-n.p[0],f[1]-n.p[1])<=n.d.reach+n.d.w&&Math.abs(f[2]-n.p[2])<70&&facing(n,f)>=.7;
// FindNearestPhysicsObject(): a light, resting prop between the zombie and the player
function findProp(n,f){
 const dist=Math.hypot(f[0]-n.p[0],f[1]-n.p[1]);if(dist>1000)return null;
 let best=null,at=Math.min(dist,240);
 for(const c of E().crates){
  const dx=c.p[0]-n.p[0],dy=c.p[1]-n.p[1],d=Math.hypot(dx,dy),vol=c.def.wx*c.def.wy*c.def.h*4;
  if(d>=at||c.frozen||Math.hypot(...c.v)>5||vol>30000||c.p[2]>n.p[2]+n.d.h*.8||c.p[2]+c.def.h<n.p[2]+n.d.h*.25)continue;
  if((dx*(f[0]-n.p[0])+dy*(f[1]-n.p[1]))/(d*dist||1)<.8||d>=Math.hypot(f[0]-c.p[0],f[1]-c.p[1]))continue;
  if(Walk.ray(centre(n),[c.p[0],c.p[1],c.p[2]+c.def.h/2]).normal)continue;
  best=c;at=d;
 }
 return best;
}
function wander(n,dt){
 if(n.pause>0){n.pause-=dt;setAnim(n,n.d.q.idle[0],true);return;}
 if(!n.goal){ // TASK_WANDER 480384: 48 to 384 units
  for(let i=0;i<6&&!n.goal;i++){const a=rnd(0,Math.PI*2),r=rnd(48,384);if(open(n,a,Math.min(r,96)))n.goal=[n.p[0]+Math.cos(a)*r,n.p[1]+Math.sin(a)*r,n.p[2]];}
  if(!n.goal){n.pause=1;return;}
  n.goalT=12;
 }
 n.goalT-=dt;if(moveTo(n,n.goal,dt)||n.goalT<=0){n.goal=null;n.pause=.2;}
}
function think(n,dt,alive){
 const d=n.d,q=d.q;
 if(n.dead)return;
 n.clock+=dt;n.time+=dt;
 if(n.air){flying(n,dt,alive);return;}
 fall(n,dt);
 if(d.team){fight(n,dt,alive);return;}
 const f=Walk.feet(),dist=Math.hypot(f[0]-n.p[0],f[1]-n.p[1]),dz=Math.abs(f[2]-n.p[2]);
 // senses: view cone and line of sight, checked ten times a second
 n.senseT-=dt;
 if(n.senseT<=0){n.senseT=.1;
  n.see=alive&&dist<2048&&(facing(n,f)>d.fov||(n.state==='combat'&&dist<512))&&!Walk.ray([n.p[0],n.p[1],n.p[2]+d.h*.85],[f[0],f[1],f[2]+64]).normal;}
 if(n.see&&alive){n.lkp=[...f];n.lostT=0;if(n.state!=='combat'){n.state='combat';n.goal=null;say(n,'alert');n.nextMoan+=rnd(2,4);if(d.kind==='poison')n.nextRange=n.clock+rnd(1,2);}}
 else if(n.state==='combat'){n.lostT+=dt;if(!alive){n.state='alert';n.goal=null;n.scream=false;}}
 if(n.clock>n.nextMoan){say(n,'idle');n.nextMoan=n.clock+rnd(2,5);}
 if(n.task){runTask(n,dt,alive);return;}
 if(n.state!=='combat'){
  if(n.state==='alert'&&d.kind!=='crab')wander(n,dt);else setAnim(n,q.idle[0],true);
  return;
 }
 const flat=facing(n,f);
 if(d.kind==='crab'){
  if(n.see&&n.ground&&n.clock>=n.nextRange&&dist>=48&&dist<=256&&flat>=.65&&startTask(n,'crabjump',q.leap[0],[[.4,'AE_HEADCRAB_JUMPATTACK']]))return;
  if(n.see&&dist<48&&n.clock>=n.nextRange){ // too close: back away
   const a=yawTo(n,f)+Math.PI;if(open(n,a,48)){setAnim(n,q.run[0]||q.walk[0],true);turn(n,a+Math.PI,300,dt);walkTo(n,Math.cos(a)*d.speed,Math.sin(a)*d.speed,dt);return;}}
  if(n.see&&dist<=256&&n.ground){turn(n,yawTo(n,f),d.yaw[0],dt);setAnim(n,q.idle[0],true);return;}
 }else{
  if(alive&&d.kind==='fast'&&n.moving&&n.see&&n.ground&&n.clock>=n.nextRange&&dist>=200&&dist<=300&&dz<=128&&flat>=.8){
   const F=E().F,toMe=(n.p[0]-f[0])*F[0]+(n.p[1]-f[1])*F[1];
   if(toMe>0){say(n,n.scream?'atk':'scream');n.scream=true;n.moving=false;if(startTask(n,'leap',q.leap[0],[]))return;}
  }
  if(alive&&d.kind==='poison'&&n.see&&n.crabs>0&&n.clock>=n.nextRange&&dist>=250&&dist<=800&&flat>=.6&&startTask(n,'throw',q.throw[0],[[.3,'THROW_WARN'],[.65,'THROW_CRAB']])){n.nextRange=n.clock+rnd(4,10);return;}
  if(alive&&n.ground&&canMelee(n,f)){
   n.combo=d.kind==='fast'?['atk','frenzy','slash']:[];say(n,'atk');n.moving=false;
   if(startTask(n,'melee',pick(q.atk),[[.45,'AE_ZOMBIE_ATTACK_RIGHT']]))return;
  }
  if(d.swat){
   if(n.clock>=n.scanT){n.scanT=n.clock+2;if(!n.prop)n.prop=findProp(n,f);}
   if(n.prop&&!E().crates.includes(n.prop))n.prop=null;
   if(n.prop&&n.see&&n.clock>=n.nextSwat){
    const c=n.prop;
    if(Math.hypot(c.p[0]-n.p[0],c.p[1]-n.p[1])>d.w+Math.max(c.def.wx,c.def.wy)+40){if(moveTo(n,c.p,dt)||n.stuck>.7){n.prop=null;n.nextSwat=n.clock+3;}return;}
    if(startTask(n,'swat',q.swat.length?pick(q.swat):pick(q.atk),[[.5,'AE_ZOMBIE_SWATITEM']])){n.nextSwat=n.clock+3;return;}
   }
  }
 }
 if(d.charge&&!n.charging&&n.see&&dist<400&&Math.random()<dt*.15){n.charging=true;say(n,'atk');}
 // chase; after losing sight, go to the last known position, then wander
 const goal=n.see||n.lostT<1.5?f:n.lkp;
 if(dist>d.w+20||!n.see){
  n.moving=true;
  if(moveTo(n,goal,dt)&&!n.see){n.state='alert';n.goal=null;n.charging=false;}
  if(n.lostT>15){n.state='alert';n.goal=null;n.charging=false;}
 }else{n.moving=false;turn(n,yawTo(n,f),d.yaw[0],dt);setAnim(n,q.idle[0],true);}
}
// ---- damage and death
function die(n,dir,force){
 const i=list.indexOf(n);if(i<0)return;list.splice(i,1);n.dead=true;say(n,'die');
 const s=n.seq||n.d.q.idle[0]||n.d.m.seqs[0],last=s.frames.length-1;
 let at=last>0?n.time*s.fps:0;at=n.loop&&last>0?at%last:Math.min(at,last);
 const r=Ragdoll.create(n.d.m,s,at,n.p,n.yaw,[n.vx,n.vy,n.air?n.vz:0]);
 Ragdoll.impulse(r,n.hitPoint||centre(n),dir.map((v,k)=>v*force+(k===2?force*.25:0)));
 r.d=n.d;dolls.push(r);if(dolls.length>16)dolls.shift();
}
function hurt(n,dmg,dir,bullet){
 if(n.dead)return;
 const d=n.d,head=d.zombie&&bullet&&n.hitPoint[2]>n.p[2]+d.h*.82;
 if(d.zombie&&bullet)dmg*=head?3:.5; // sk_npc_head, ZOMBIE_BULLET_DAMAGE_SCALE
 n.hp-=dmg;
 if(n.state!=='combat'){n.state='combat';n.lkp=[...Walk.feet()];n.lostT=0;n.goal=null;}
 if(n.hp<=0){
  // ShouldReleaseHeadcrab(): a body shot frees the crab alive, a hard head shot kills it
  const spot=[n.p[0],n.p[1],n.p[2]+d.h-16];
  if(d.crab&&bullet&&(!head||dmg/d.hp>.25))create(d.crab,spot,n.yaw).then(c=>{
   if(!c)return;c.nextRange=c.clock+1;c.state='combat';c.lkp=[...Walk.feet()];
   if(head){list.splice(list.indexOf(c),1);dolls.push(Object.assign(Ragdoll.create(c.d.m,c.d.q.idle[0]||c.d.m.seqs[0],0,c.p,c.yaw),{d:c.d}));}});
  die(n,dir,Math.min(500,120+dmg*6));return;
 }
 if(n.clock>=n.nextPain){say(n,'pain');n.nextPain=n.clock+.5;}
 const heavy=dmg>=Math.min(20,d.hp*.4);
 if(heavy&&d.kind!=='fast'&&!n.air&&n.clock>=n.nextFlinch&&(!n.task||n.task.kind!=='melee')){
  if(startTask(n,'flinch',pick(d.q.flinch),[])){n.nextFlinch=n.clock+3;n.combo=[];}}
}
const VS='attribute vec3 p,n;attribute vec2 u;uniform mat4 m;uniform vec3 o;uniform vec2 r;varying vec2 vu;varying float l;void main(){vec3 q=vec3(p.x*r.x-p.y*r.y,p.x*r.y+p.y*r.x,p.z),k=vec3(n.x*r.x-n.y*r.y,n.x*r.y+n.y*r.x,n.z);vu=u;l=.55+.6*max(dot(normalize(k),normalize(vec3(-.4,.3,.85))),0.);gl_Position=m*vec4(q+o,1.);}';
const FS='uniform sampler2D d;uniform float test;varying vec2 vu;varying float l;void main(){vec4 c=texture2D(d,vu);if(test>.5&&c.a<.5)discard;gl_FragColor=vec4(c.rgb*l,1.);}';
// swatted props hurt on impact
function thrown(){
 const f=Walk.feet();
 for(const c of E().crates){const t=c.thrown;if(!t)continue;
  if(t.by.clock>t.until||Math.hypot(...c.v)<250){c.thrown=null;continue;}
  if(Math.hypot(c.p[0]-f[0],c.p[1]-f[1])<c.def.wx+22&&c.p[2]<f[2]+72&&c.p[2]+c.def.h>f[2]){Walk.hurt(15);c.thrown=null;}}
}
function draw(def,mats,o,yaw){
 gl.uniform3fv(prg.o,o);gl.uniform2f(prg.r,Math.cos(yaw),Math.sin(yaw));
 for(const mesh of def.m.meshes){
  gl.bufferData(gl.ARRAY_BUFFER,E().vertices(mesh,mats),gl.STREAM_DRAW);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);
  gl.bindTexture(gl.TEXTURE_2D,mesh.tex);gl.uniform1f(prg.test,mesh.test?1:0);
  gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);}
}
function frame(dt,m,alive){
 if(!alive)poison=0;
 else if(poison>0){poisonT-=dt;if(poisonT<=0){const n=Math.min(10,poison);Walk.heal(n);poison-=n;poisonT=3;}}
 if(!list.length&&!dolls.length)return;
 if(!prg){prg=program(VS,FS,['p','n','u'],['m','o','r','d','test']);buf=gl.createBuffer();}
 for(const n of [...list]){think(n,dt,alive);boxSync(n);}
 thrown();
 for(const r of dolls)Ragdoll.update(r,dt);
 gl.useProgram(prg.prg);gl.uniformMatrix4fv(prg.m,false,m);gl.uniform1i(prg.d,0);gl.activeTexture(gl.TEXTURE0);
 for(let i=0;i<5;i++)i<3?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 for(const n of list){
  const s=n.seq||n.d.q.idle[0]||n.d.m.seqs[0],last=s.frames.length-1;
  let at=last>0?n.time*s.fps:0;at=n.loop&&last>0?at%last:Math.min(at,last);
  draw(n.d,E().skin(n.d.m,s,at),n.p,n.yaw);
 }
 for(const r of dolls)draw(r.d,Ragdoll.matrices(r),[0,0,0],0);
}
// ray against every living NPC (and ragdoll); returns true on a hit
function shoot(eye,dir,max,dmg){
 let best=null,at=max;
 for(const n of list){const w=n.d.w*1.1;let near=0,far=at;
  for(let k=0;k<3;k++){const lo=n.p[k]-(k<2?w:0),hi=n.p[k]+(k<2?w:n.d.h),dk=dir[k]||1e-9;let a=(lo-eye[k])/dk,b=(hi-eye[k])/dk;if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);}
  if(near<=far&&near<at){at=near;best=n;}}
 const bullet=max>100;
 if(best){best.hitPoint=eye.map((v,k)=>v+dir[k]*(at+best.d.w*.5));hurt(best,dmg,dir,bullet);return true;}
 for(const r of dolls)for(const j of r.nodes){
  const v=j.p.map((x,k)=>x-eye[k]),t=v[0]*dir[0]+v[1]*dir[1]+v[2]*dir[2];
  if(t>0&&t<max&&Math.hypot(...v.map((x,k)=>x-dir[k]*t))<10){Ragdoll.impulse(r,j.p,dir.map(x=>x*250),16);return true;}}
 return false;
}
// explosion: damage falls off with distance, walls block it
function blast(p,dmg,radius){
 for(const r of dolls){const v=r.nodes[0].p.map((x,k)=>x-p[k]),l=Math.hypot(...v)||1;if(l<radius)Ragdoll.impulse(r,p,v.map(x=>x/l*400),radius);}
 for(const n of [...list]){const c=centre(n),v=c.map((x,k)=>x-p[k]),l=Math.hypot(...v)||1;
  if(l>=radius||Walk.ray(p,c).normal)continue;
  n.hitPoint=c;hurt(n,dmg*(1-l/radius),v.map(x=>x/l),false);}
}
// tool gun remover: deletes the nearest NPC along a ray
function remove(eye,dir,max){
 let best=-1,at=max;
 list.forEach((n,i)=>{const w=n.d.w*1.1;let near=0,far=at;
  for(let k=0;k<3;k++){const lo=n.p[k]-(k<2?w:0),hi=n.p[k]+(k<2?w:n.d.h),dk=dir[k]||1e-9;let a=(lo-eye[k])/dk,b=(hi-eye[k])/dk;if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);}
  if(near<=far&&near<at){at=near;best=i;}});
 if(best>=0)list.splice(best,1);return best>=0;
}
async function load(d){
 if(!d.loading)d.loading=(async()=>{
  const wanted=(act,name)=>/^ACT_(IDLE|WALK|RUN)(_(ANGRY|RIFLE|PISTOL|SMG1|ANGRY_SMG1|ANGRY_PISTOL))?$/.test(act)||/^(idle_subtle|walk_all|run_all)$/.test(name);
  const m=await E().model(d.model,d.team?wanted:null);if(!m.seqs.length||!m.meshes.length)throw Error('empty model');
  d.m=m;d.q={idle:find(m,'ACT_IDLE',/idle/),walk:find(m,'ACT_WALK',/walk/),run:find(m,'ACT_RUN',/run/),atk:find(m,'ACT_MELEE_ATTACK1',/attack/),
   leap:find(m,'ACT_RANGE_ATTACK1',/jump|leap/),throw:find(m,'ACT_RANGE_ATTACK2',/throw/),strike:find(m,'ACT_FASTZOMBIE_LEAP_STRIKE',/leapstrike|leap_strike/),
   frenzy:find(m,'ACT_FASTZOMBIE_FRENZY',/frenzy/),slash:find(m,'ACT_FASTZOMBIE_BIG_SLASH',/bigslash|big_slash/),swat:m.seqs.filter(s=>/^ACT_ZOM_SWAT/.test(s.act)),
   flinch:m.seqs.filter(s=>/^ACT_(SMALL|BIG)_FLINCH|^ACT_FLINCH_(CHEST|STOMACH|HEAD)/.test(s.act))};
  if(d.team){const first=(...acts)=>acts.map(a=>m.seqs.filter(s=>s.act===a)).find(l=>l.length);
   d.q.aim=first('ACT_IDLE_ANGRY_SMG1','ACT_IDLE_ANGRY_PISTOL','ACT_IDLE_ANGRY')||[];
   d.q.idle=first('ACT_IDLE')||d.q.idle;
   d.q.walk=first('ACT_WALK','ACT_WALK_RIFLE','ACT_WALK_PISTOL')||d.q.walk;
   d.q.run=first('ACT_RUN','ACT_RUN_RIFLE','ACT_RUN_PISTOL')||d.q.run;}
 })().catch(x=>{d.loading=null;throw x;});
 return d.loading;
}
async function create(id,p,yaw){
 const d=D.find(x=>x.id===id);
 try{await load(d);}catch(x){console.warn(x);E().fail(d.name+' did not load: '+x.message);return null;}
 const n={d,p:[...p],yaw,vz:0,vx:0,vy:0,hp:d.hp,state:'idle',see:false,senseT:0,lostT:0,lkp:[...p],clock:0,nextMoan:rnd(1,4),nextPain:0,nextFlinch:0,nextRange:0,nextSwat:0,scanT:0,
  prop:null,task:null,combo:[],crabs:3,scream:false,charging:false,moving:false,goal:null,goalT:0,pause:0,gait:Math.random()*8|0,side:Math.random()<.5?1:-1,steer:0,steerT:0,stuck:0,
  time:0,seq:null,loop:true,ground:false,air:false,airT:0,touched:false,dead:false,hitPoint:null,foe:null};
 n.box=makeBox(n);boxSync(n);list.push(n);if(list.length>24)list.shift();return n;
}
async function spawn(id){
 const d=D.find(x=>x.id===id),e=E();
 const eye=[...e.eye],F=[...e.F],tr=Walk.ray(eye,eye.map((v,k)=>v+F[k]*300)),p=[...tr.end];
 p[2]+=2;
 const free=()=>!Walk.sweep(p,p,d.h,d.w,d.w,{}).solid;for(let i=0;i<40&&!free();i++)p[2]+=4;
 if(free())await create(id,p,Math.atan2(-F[1],-F[0]));
}
return {list:()=>D.map(({id,name})=>({id,name,cat:CAT})),spawn,frame,shoot,blast,ram,remove,boxes:()=>list.map(n=>n.box),clear:()=>{list=[];dolls=[];poison=0;for(const d of D){d.m=null;d.loading=null;}}};
})();
