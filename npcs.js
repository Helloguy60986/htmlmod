// GMod NPCs (Zombies + Enemy Aliens): real models/animations from the game files, simple AI, damage.
const NPCs=(()=>{
const S=(p,n,s=1)=>Array.from({length:n},(_,i)=>p+(i+s));
const pick=a=>a&&a.length?a[Math.random()*a.length|0]:null;
const CAT='Zombies + Enemy Aliens';
const zs={hitp:S('zombie/claw_strike',3)};
const D=[
 {id:'npc_antlion',name:'Antlion',model:'models/antlion',hp:30,w:18,h:40,speed:250,reach:60,dmg:5,delay:1,hit:.4,
  snd:{pain:S('npc/antlion/pain',2),atk:S('npc/antlion/attack_single',3),idle:S('npc/antlion/idle',5),die:S('npc/antlion/pain',2),hitp:zs.hitp}},
 {id:'npc_antlionguard',name:'Antlion Guard',model:'models/antlion_guard',hp:500,w:36,h:90,speed:300,reach:110,dmg:20,delay:1.5,hit:.45,
  snd:{pain:S('npc/antlion_guard/angry',3),atk:S('npc/antlion_guard/angry',3),idle:['npc/antlion_guard/growl_idle'],die:['npc/antlion_guard/antlion_guard_die1'],hitp:zs.hitp}},
 {id:'npc_fastzombie',name:'Fast Zombie',model:'models/zombie/fast',hp:50,w:13,h:72,speed:285,reach:55,dmg:5,delay:.6,hit:.4,
  snd:{pain:S('npc/fast_zombie/wake',1),atk:S('npc/fast_zombie/fz_frenzy',1),idle:S('npc/fast_zombie/idle',3),die:S('npc/fast_zombie/wake',1),alert:['npc/fast_zombie/fz_alert_close1'],hitp:S('npc/fast_zombie/claw_strike',3)}},
 {id:'npc_headcrab_fast',name:'Fast Headcrab',model:'models/headcrab',hp:10,w:12,h:24,speed:300,reach:0,dmg:5,delay:1.2,crab:true,
  snd:{pain:S('npc/headcrab_fast/pain',3),atk:S('npc/headcrab_fast/attack',3),idle:S('npc/headcrab_fast/idle',3),die:['npc/headcrab_fast/die1']}},
 {id:'npc_headcrab',name:'Headcrab',model:'models/headcrabclassic',hp:10,w:12,h:24,speed:200,reach:0,dmg:5,delay:1.5,crab:true,
  snd:{pain:S('npc/headcrab/pain',3),atk:S('npc/headcrab/attack',3),idle:S('npc/headcrab/idle',3),die:['npc/headcrab/die1'],alert:['npc/headcrab/alert1']}},
 {id:'npc_headcrab_poison',name:'Poison Headcrab',model:'models/headcrabblack',hp:35,w:12,h:24,speed:200,reach:0,dmg:20,poison:true,delay:1.5,crab:true,
  snd:{pain:S('npc/headcrab_poison/ph_pain',3),atk:S('npc/headcrab_poison/ph_jump',3),idle:S('npc/headcrab_poison/ph_idle',3),die:S('npc/headcrab_poison/ph_pain',3)}},
 {id:'npc_poisonzombie',name:'Poison Zombie',model:'models/zombie/poison',hp:175,w:13,h:72,speed:55,reach:55,dmg:15,delay:1.3,hit:.5,
  snd:{pain:S('npc/zombie_poison/pz_pain',3),atk:S('npc/zombie_poison/pz_warn',2),idle:S('npc/zombie_poison/pz_idle',3,2),die:S('npc/zombie_poison/pz_die',2),alert:['npc/zombie_poison/pz_alert_close1'],hitp:zs.hitp}},
 {id:'npc_zombie',name:'Zombie',model:'models/zombie/classic',hp:50,w:13,h:72,speed:60,reach:55,dmg:10,delay:1.2,hit:.5,
  snd:{pain:S('zombie/zombie_pain',6),atk:S('zombie/zo_attack',2),idle:S('zombie/zombie_voice_idle',14),die:S('zombie/zombie_die',3),alert:S('zombie/zombie_alert',3),hitp:zs.hitp}},
 {id:'npc_zombine',name:'Zombine',model:'models/zombie/zombie_soldier',hp:100,w:13,h:72,speed:70,reach:55,dmg:20,delay:1.2,hit:.5,
  snd:{pain:S('npc/zombine/zombine_pain',4),atk:S('npc/zombine/zombine_charge',2),idle:S('npc/zombine/zombine_idle',4),die:S('npc/zombine/zombine_die',2),alert:S('npc/zombine/zombine_alert',6),hitp:zs.hitp}}
];
let list=[],prg,buf,att=[0,0,0];
const E=()=>Weapons.env;
const find=(m,act,re)=>{const l=m.seqs.filter(s=>s.act===act);return l.length?l:re?m.seqs.filter(s=>re.test(s.name)):[];};
const len=s=>(s.frames.length-1)/s.fps;
function say(n,k){
 const f=Walk.feet(),d=Math.hypot(f[0]-n.p[0],f[1]-n.p[1],f[2]-n.p[2]),v=Math.max(0,1-d/1800),s=pick(n.d.snd[k]);
 if(s&&v>0)E().sound(s,v);
}
function setAnim(n,s,loop){if(!s)return;if(n.seq!==s){n.seq=s;n.time=0;n.loop=loop;n.hitDone=false;}}
function makeBox(n){return {owner:n,dyn:true,tri:false,stamp:0,ghost:false,min:[0,0,0],max:[0,0,0],planes:[[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0],[0,0,1,0],[0,0,-1,0]]};}
function boxSync(n){const b=n.box,{w,h}=n.d,[x,y,z]=n.p;b.min=[x-w,y-w,z];b.max=[x+w,y+w,z+h];
 b.planes[0][3]=x+w;b.planes[1][3]=w-x;b.planes[2][3]=y+w;b.planes[3][3]=w-y;b.planes[4][3]=z+h;b.planes[5][3]=-z;}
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
function hurt(n,dmg){
 if(n.dead)return;n.hp-=dmg;n.alert=10;
 if(n.hp<=0){n.dead=true;n.air=false;const s=pick(n.d.q.die);if(s)setAnim(n,s,false);say(n,'die');return;}
 if(Math.random()<.5)say(n,'pain');
}
function think(n,dt,alive){
 const d=n.d,q=d.q;
 n.cool-=dt;n.time+=dt;
 if(!n.air)fall(n,dt);
 if(n.dead)return;
 const pf=Walk.feet(),tc=[pf[0],pf[1],pf[2]+36],c=[n.p[0],n.p[1],n.p[2]+d.h*.8];
 const dx=pf[0]-n.p[0],dy=pf[1]-n.p[1],dist=Math.hypot(dx,dy),dz=Math.abs(pf[2]-n.p[2]);
 const see=alive&&dist<2048&&!Walk.ray(c,tc).normal;
 if(see){if(n.alert<=0)say(n,'alert');n.alert=6;}else n.alert-=dt;
 const turn=(rate)=>{let a=Math.atan2(dy,dx)-n.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));n.yaw+=Math.max(-rate*dt,Math.min(rate*dt,a));};
 if(n.air){
  walkTo(n,n.vx,n.vy,dt);fall(n,dt);
  const pc=pf[2]+36,cc=n.p[2]+d.h/2;
  if(alive&&!n.hitDone&&Math.hypot(dx,dy,pc-cc)<d.w+22){
   n.hitDone=true;const hp=Walk.health();Walk.hurt(d.poison?Math.max(0,Math.min(d.dmg,hp-1)):d.dmg);say(n,'atk');}
  if(n.ground&&n.time>.15){n.air=false;n.cool=d.delay;}
  return;
 }
 if(n.leapT>0){turn(600);n.leapT-=dt;
  if(n.leapT<=0){const sp=Math.min(d.speed*1.6,Math.max(260,dist*1.3));n.vx=dx/(dist||1)*sp;n.vy=dy/(dist||1)*sp;n.vz=250;n.air=true;n.ground=false;n.time=0;n.hitDone=false;n.p=[n.p[0],n.p[1],n.p[2]+2];}
  return;}
 if(n.seq&&q.atk.includes(n.seq)){
  const l=len(n.seq);
  if(!n.hitDone&&n.time>=l*(d.hit||.5)){n.hitDone=true;
   if(alive&&dist<d.reach+d.w+16&&dz<70){Walk.hurt(d.dmg);say(n,'hitp');}else say(n,'atk');}
  if(n.time>=l)n.seq=null;else return;
 }
 const chase=alive&&n.alert>0;
 if(chase){
  turn(d.crab?500:d.speed>200?420:180);
  if(d.crab){
   if(see&&dist<320&&dist>50&&n.cool<=0&&n.ground){const s=pick(q.leap);if(s){setAnim(n,s,false);n.leapT=.35;say(n,'atk');return;}}
  }else if(dist<d.reach+d.w&&dz<70&&n.cool<=0){
   setAnim(n,pick(q.atk),false);n.cool=d.delay;say(n,'atk');return;}
  if(dist>d.w+8){
   const s=pick(d.speed>150?q.run.length?q.run:q.walk:q.walk.length?q.walk:q.run);setAnim(n,s,true);
   walkTo(n,dx/dist*d.speed,dy/dist*d.speed,dt);
  }else setAnim(n,pick(q.idle),true);
 }else{
  setAnim(n,pick(q.idle),true);
  n.idleT-=dt;if(n.idleT<=0){n.idleT=4+Math.random()*8;if(dist<1200)say(n,'idle');}
 }
}
const VS='attribute vec3 p,n;attribute vec2 u;uniform mat4 m;uniform vec3 o;uniform vec2 r;varying vec2 vu;varying float l;void main(){vec3 q=vec3(p.x*r.x-p.y*r.y,p.x*r.y+p.y*r.x,p.z),k=vec3(n.x*r.x-n.y*r.y,n.x*r.y+n.y*r.x,n.z);vu=u;l=.55+.6*max(dot(normalize(k),normalize(vec3(-.4,.3,.85))),0.);gl_Position=m*vec4(q+o,1.);}';
const FS='uniform sampler2D d;uniform float test;varying vec2 vu;varying float l;void main(){vec4 c=texture2D(d,vu);if(test>.5&&c.a<.5)discard;gl_FragColor=vec4(c.rgb*l,1.);}';
function frame(dt,m,alive){
 if(!list.length)return;
 if(!prg){prg=program(VS,FS,['p','n','u'],['m','o','r','d','test']);buf=gl.createBuffer();}
 for(const n of list){think(n,dt,alive);boxSync(n);}
 gl.useProgram(prg.prg);gl.uniformMatrix4fv(prg.m,false,m);gl.uniform1i(prg.d,0);gl.activeTexture(gl.TEXTURE0);
 for(let i=0;i<5;i++)i<3?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 for(const n of list){
  const s=n.seq||n.d.q.idle[0]||n.d.m.seqs[0],last=s.frames.length-1;
  let at=last>0?n.time*s.fps:0;at=n.loop&&last>0?at%last:Math.min(at,last);
  const mats=E().skin(n.d.m,s,at);
  gl.uniform3fv(prg.o,n.p);gl.uniform2f(prg.r,Math.cos(n.yaw),Math.sin(n.yaw));
  for(const mesh of n.d.m.meshes){
   gl.bufferData(gl.ARRAY_BUFFER,E().vertices(mesh,mats),gl.STREAM_DRAW);
   gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);
   gl.bindTexture(gl.TEXTURE_2D,mesh.tex);gl.uniform1f(prg.test,mesh.test?1:0);
   gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);}
 }
}
// ray against every living NPC; returns true on a hit
function shoot(eye,dir,max,dmg){
 let best=null,at=max;
 for(const n of list){if(n.dead)continue;const w=n.d.w*1.1;let near=0,far=at;
  for(let k=0;k<3;k++){const lo=n.p[k]-(k<2?w:0),hi=n.p[k]+(k<2?w:n.d.h),dk=dir[k]||1e-9;let a=(lo-eye[k])/dk,b=(hi-eye[k])/dk;if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);}
  if(near<=far&&near<at){at=near;best=n;}}
 if(best)hurt(best,dmg);return !!best;
}
async function spawn(id){
 const d=D.find(x=>x.id===id),e=E();
 try{
  if(!d.m){const m=await e.model(d.model);if(!m.seqs.length||!m.meshes.length)throw Error('empty model');
   d.m=m;d.q={idle:find(m,'ACT_IDLE',/idle/),walk:find(m,'ACT_WALK',/walk/),run:find(m,'ACT_RUN',/run/),atk:find(m,'ACT_MELEE_ATTACK1',/attack/),leap:find(m,'ACT_RANGE_ATTACK1',/jump|leap/),die:find(m,'ACT_DIESIMPLE',/die|death/)};}
 }catch(x){console.warn(x);e.fail(d.name+' did not load: '+x.message);return;}
 const eye=e.eye,F=e.F,tr=Walk.ray(eye,eye.map((v,k)=>v+F[k]*300)),p=[...tr.end];
 p[2]+=2;
 const free=()=>!Walk.sweep(p,p,d.h,d.w,d.w,{}).solid;for(let i=0;i<40&&!free();i++)p[2]+=4;
 if(!free())return;
 const n={d,p,yaw:Math.atan2(-F[1],-F[0]),vz:0,vx:0,vy:0,hp:d.hp,alert:0,cool:0,idleT:2+Math.random()*4,time:0,seq:null,loop:true,hitDone:false,ground:false,air:false,leapT:0,dead:false};
 n.box=makeBox(n);list.push(n);if(list.length>24)list.shift();
}
return {list:()=>D.map(({id,name})=>({id,name,cat:CAT})),spawn,frame,shoot,boxes:()=>list.filter(n=>!n.dead).map(n=>n.box),clear:()=>{list=[];for(const d of D)d.m=null;}};
})();
