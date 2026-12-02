// Drivable vehicles: simple arcade handling on a box hull. E enters and leaves.
const Vehicles=(()=>{
const D=[
 {id:'jeep',name:'Jeep',model:'models/buggy',w:48,h:56,max:650,accel:380,turn:1.7,seat:[-14,-30,66]},
 {id:'airboat',name:'Airboat',model:'models/airboat',w:48,h:56,max:750,accel:320,turn:1.5,seat:[0,-20,88],boat:true}];
let list=[],car=null,prg,buf;
const E=()=>Weapons.env;
function makeBox(v){const {w,h}=v.d,b={owner:v,dyn:true,tri:false,stamp:0,ghost:false,min:[0,0,0],max:[0,0,0],planes:[[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0],[0,0,1,0],[0,0,-1,0]]};v.box=b;sync(v);}
function sync(v){const b=v.box,{w,h}=v.d,[x,y,z]=v.p;b.min=[x-w,y-w,z];b.max=[x+w,y+w,z+h];
 [x+w,w-x,y+w,w-y,z+h,-z].forEach((d,i)=>b.planes[i][3]=d);}
async function spawn(id){
 const d=D.find(x=>x.id===id),e=E();
 try{if(!d.m){const m=await e.model(d.model);if(!m.seqs.length||!m.meshes.length)throw Error('empty model');d.m=m;}}
 catch(x){console.warn(x);e.fail(d.name+' did not load: '+x.message);return;}
 const eye=[...e.eye],F=[...e.F],tr=Walk.ray(eye,eye.map((v,k)=>v+F[k]*300)),p=tr.end.map((v,k)=>v-F[k]*(k<2?d.w:0));
 p[2]+=4;
 const free=()=>!Walk.sweep(p,p,d.h,d.w,d.w,{}).solid;for(let i=0;i<40&&!free();i++)p[2]+=4;
 if(!free())return;
 const v={d,p,heading:Math.atan2(F[1],F[0])+Math.PI/2,speed:0,vz:0};makeBox(v);list.push(v);
 if(list.length>6){const old=list.find(x=>x!==car);list.splice(list.indexOf(old),1);}
}
const forward=v=>[Math.cos(v.heading),Math.sin(v.heading),0];
function step(v,dt){
 const {w,h,boat}=v.d,sweep=(a,b)=>Walk.sweep(a,b,h,w,w,v);
 const wet=Walk.inWater([v.p[0],v.p[1],v.p[2]+8]);
 // gravity, or the airboat rising to the water surface
 if(boat&&wet){v.vz=0;const up=sweep(v.p,[v.p[0],v.p[1],v.p[2]+Math.min(6,120*dt)]);if(!up.solid)v.p=up.end;}
 else if(!(boat&&Walk.inWater([v.p[0],v.p[1],v.p[2]+4]))){
  v.vz-=600*dt;const tr=sweep(v.p,[v.p[0],v.p[1],v.p[2]+v.vz*dt]);
  if(tr.solid){v.p=[v.p[0],v.p[1],v.p[2]+1];v.vz=0;}else{v.p=tr.end;if(tr.normal)v.vz=0;}}
 if(Math.abs(v.speed)<1)return;
 const dir=forward(v),to=[v.p[0]+dir[0]*v.speed*dt,v.p[1]+dir[1]*v.speed*dt,v.p[2]];
 const tr=sweep(v.p,to);
 if(!tr.solid&&!tr.normal){v.p=tr.end;return;}
 // climb steps and slopes
 const up=sweep(v.p,[v.p[0],v.p[1],v.p[2]+20]).end,over=sweep(up,[to[0],to[1],up[2]]);
 if(!over.solid&&over.frac>tr.frac+.05){v.p=sweep(over.end,[over.end[0],over.end[1],over.end[2]-20]).end;return;}
 if(!tr.solid)v.p=tr.end;v.speed*=-.2;
}
const seat=v=>{const [side,back,up]=v.d.seat,f=forward(v);return [v.p[0]+f[0]*back-f[1]*side,v.p[1]+f[1]*back+f[0]*side,v.p[2]+up];};
// moves the driven vehicle; returns the camera position and how far the view turned
function drive(dt,keys){
 const v=car,d=v.d,k=c=>keys[c]?1:0,gas=k('KeyW')-k('KeyS');
 const wet=Walk.inWater([v.p[0],v.p[1],v.p[2]+4]),max=d.boat?(wet?d.max:220):(wet?150:d.max);
 v.speed+=gas*d.accel*dt;
 v.speed*=Math.max(0,1-(keys.Space?4:gas?.1:.8)*dt);
 v.speed=Math.max(-max*.4,Math.min(max,v.speed));
 const turn=(k('KeyA')-k('KeyD'))*d.turn*Math.max(-1,Math.min(1,v.speed/200))*dt;
 v.heading+=turn;
 if(Math.abs(v.speed)>150){const s=Math.sign(v.speed);NPCs.ram(v.p,forward(v).map(x=>x*s),Math.abs(v.speed));}
 step(v,dt);sync(v);
 const pos=seat(v);Walk.place([v.p[0],v.p[1],v.p[2]+8]);
 return {pos,turn};
}
// E key: leave the vehicle, or enter the one nearby. Returns the new camera position and yaw.
function use(eye){
 if(car){
  const v=car,f=forward(v),side=[-f[1],f[0]];
  for(const [x,y,z] of [[side[0],side[1],8],[-side[0],-side[1],8],[-f[0],-f[1],8],[0,0,v.d.h+4]]){
   const p=[v.p[0]+x*90,v.p[1]+y*90,v.p[2]+z];
   if(!Walk.sweep(p,p,72,16,16,{}).solid&&!Walk.ray(seat(v),[p[0],p[1],p[2]+36]).normal){car=null;v.speed=0;return {pos:[p[0],p[1],p[2]+64],left:true};}
  }
  return null;
 }
 const v=list.find(v=>Math.hypot(v.p[0]-eye[0],v.p[1]-eye[1],v.p[2]+40-eye[2])<150);
 if(!v)return null;
 car=v;return {pos:seat(v),yaw:v.heading};
}
const VS='attribute vec3 p,n;attribute vec2 u;uniform mat4 m;uniform vec3 o;uniform vec2 r;varying vec2 vu;varying float l;void main(){vec3 q=vec3(p.x*r.x-p.y*r.y,p.x*r.y+p.y*r.x,p.z),k=vec3(n.x*r.x-n.y*r.y,n.x*r.y+n.y*r.x,n.z);vu=u;l=.55+.6*max(dot(normalize(k),normalize(vec3(-.4,.3,.85))),0.);gl_Position=m*vec4(q+o,1.);}';
const FS='uniform sampler2D d;uniform float test;varying vec2 vu;varying float l;void main(){vec4 c=texture2D(d,vu);if(test>.5&&c.a<.5)discard;gl_FragColor=vec4(c.rgb*l,1.);}';
function frame(dt,m){
 if(!list.length)return;
 if(!prg){prg=program(VS,FS,['p','n','u'],['m','o','r','d','test']);buf=gl.createBuffer();}
 for(const v of list)if(v!==car){v.speed*=Math.max(0,1-2*dt);step(v,dt);sync(v);}
 gl.useProgram(prg.prg);gl.uniformMatrix4fv(prg.m,false,m);gl.uniform1i(prg.d,0);gl.activeTexture(gl.TEXTURE0);
 for(let i=0;i<5;i++)i<3?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 for(const v of list){
  const model=v.d.m,mats=E().skin(model,model.seqs[0],0),a=v.heading-Math.PI/2; // models face +Y
  gl.uniform3fv(prg.o,v.p);gl.uniform2f(prg.r,Math.cos(a),Math.sin(a));
  for(const mesh of model.meshes){
   gl.bufferData(gl.ARRAY_BUFFER,E().vertices(mesh,mats),gl.STREAM_DRAW);
   gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);
   gl.bindTexture(gl.TEXTURE_2D,mesh.tex);gl.uniform1f(prg.test,mesh.test?1:0);
   gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);}
 }
}
return {list:()=>D.map(({id,name})=>({id,name})),spawn,frame,drive,use,driving:()=>!!car,leave:()=>{car=null;},boxes:()=>list.map(v=>v.box),clear:()=>{list=[];car=null;for(const d of D)d.m=null;}};
})();
