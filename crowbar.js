// HL2 crowbar viewmodel from the game files: model, animations, swinging, sounds, hit marks.
const Crowbar=(()=>{
const RANGE=75,REFIRE=.4;
let meshes,bones,seqs,prg,markPrg,markBuf,vbuf,ready=false,out=true,held=false,cur,time=0,cool=0,punch=0,audio,sounds={},marks=[],error='';
// ---- maths (3x4 row-major matrices)
function matrix([x,y,z,w],p){return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),p[0],2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),p[1],2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y),p[2]];}
function mul(a,b){const m=[];for(let r=0;r<3;r++)for(let c=0;c<4;c++)m.push(a[r*4]*b[c]+a[r*4+1]*b[4+c]+a[r*4+2]*b[8+c]+(c===3?a[r*4+3]:0));return m;}
function euler(x,y,z){const sr=Math.sin(x/2),cr=Math.cos(x/2),sp=Math.sin(y/2),cp=Math.cos(y/2),sy=Math.sin(z/2),cy=Math.cos(z/2);
 return [sr*cp*cy-cr*sp*sy,cr*sp*cy+sr*cp*sy,cr*cp*sy-sr*sp*cy,cr*cp*cy+sr*sp*sy];}
// ---- model parsing
const view=u=>new DataView(u.buffer,u.byteOffset,u.byteLength);
// want(act,name): only decode matching sequences (used for shared animation models)
function parse(mdl,vvd,vtx,ani,want){
 const d=view(mdl),i32=o=>d.getInt32(o,true),i16=o=>d.getInt16(o,true),u16=o=>d.getUint16(o,true),f=o=>d.getFloat32(o,true),v3=o=>[f(o),f(o+4),f(o+8)];
 const str=o=>{let s='';while(mdl[o])s+=String.fromCharCode(mdl[o++]);return s;};
 const version=i32(4);if(i32(0)!==0x54534449||version<44||version>48)throw Error('Unsupported model version '+version);
 const MDL=mdl,D=d;
 const bones=[];
 for(let i=0;i<i32(156);i++){const o=i32(160)+i*216;
  bones.push({name:str(o+i32(o)).toLowerCase(),parent:i32(o+4),pos:v3(o+32),quat:[f(o+44),f(o+48),f(o+52),f(o+56)],rot:v3(o+60),ps:v3(o+72),rs:v3(o+84),bind:Array.from({length:12},(_,k)=>f(o+96+k*4))});}
 const half=o=>{const h=u16(o),s=h&0x8000?-1:1,e=h>>10&31,m=h&1023;return s*(e?e===31?65504:(1+m/1024)*2**(e-15):m/1024*2**-14);};
 const sample=(ptr,axis,frame,b,v)=>{const off=v.getInt16(ptr+axis*2,true);if(!off)return 0;let o=ptr+off,k=frame;
  for(;;){const valid=b[o],total=b[o+1];if(!total)return 0;if(total>k)return v.getInt16(o+2*(k<valid?k+1:valid),true);k-=total;o+=2*(valid+1);}};
 function pose(a,frame){
  const result=bones.map(b=>({q:b.quat,p:b.pos}));
  let block=i32(a+52),index=i32(a+56),local=frame;const per=i32(a+84),count=i32(a+16);
  if(per){let s=Math.floor(frame/per);if(count>per&&frame===count-1){s=Math.floor(count/per)+1;local=0;}else local=frame-s*per;
   const at=a+i32(a+80)+s*8;block=i32(at);index=i32(at+4);}
  let mdl=MDL,d=D,base=a+index;
  if(block){if(!ani)throw Error('Model uses external animation blocks (.ani missing).');mdl=ani;d=view(ani);base=D.getInt32(i32(356)+block*8,true)+index;}
  const i16=o=>d.getInt16(o,true),u16=o=>d.getUint16(o,true);
  const half=o=>{const h=u16(o),s=h&0x8000?-1:1,e=h>>10&31,m=h&1023;return s*(e?e===31?65504:(1+m/1024)*2**(e-15):m/1024*2**-14);};
  for(let o=base;;){
   const id=mdl[o],flags=mdl[o+1],next=i16(o+2),b=bones[id];if(!b)break;
   const delta=flags&16;let data=o+4,q=delta?[0,0,0,1]:b.quat,p=delta?[0,0,0]:b.pos;
   if(flags&2){const x=(u16(data)-32768)/32768,y=(u16(data+2)-32768)/32768,zw=u16(data+4),z=((zw&32767)-16384)/16384;
    q=[x,y,z,Math.sqrt(Math.max(0,1-x*x-y*y-z*z))*(zw&32768?-1:1)];data+=6;}
   if(flags&32){const n=d.getBigUint64(data,true),part=s=>(Number(n>>BigInt(s)&0x1fffffn)-1048576)/1048576.5;
    const x=part(0),y=part(21),z=part(42);q=[x,y,z,Math.sqrt(Math.max(0,1-x*x-y*y-z*z))*(n>>63n?-1:1)];data+=8;}
   if(flags&1){p=[half(data),half(data+2),half(data+4)];data+=6;}
   if(flags&8){const r=[0,1,2].map(k=>sample(data,k,local,mdl,d)*b.rs[k]+(delta?0:b.rot[k]));q=euler(...r);data+=6;}
   if(flags&4)p=[0,1,2].map(k=>sample(data,k,local,mdl,d)*b.ps[k]+(delta?0:b.pos[k]));
   result[id]={q,p};
   if(!next)break;o+=next;
  }
  return result;
 }
 const seqs=[];
 for(let i=0;i<i32(188);i++){const o=i32(192)+i*212;
  if(want&&!want(str(o+i32(o+8)),str(o+i32(o+4)).toLowerCase()))continue;
  // blended sequences (walk directions, aim grids): use the middle one
  const g=i32(o+68),mid=want?(g>>1)+(i32(o+72)>>1)*g:0,a=i32(184)+i16(o+i32(o+60)+mid*2)*100,n=i32(a+16);
  // animation events (cycle + name) and the ground speed built into the animation
  const events=Array.from({length:i32(o+24)},(_,k)=>{const e=o+i32(o+28)+k*80;return {cycle:f(e),name:i32(e+76)?str(e+i32(e+76)):''};});
  const moves=i32(a+20),speed=moves&&n>1?Math.hypot(...v3(a+i32(a+24)+(moves-1)*44+32).slice(0,2))/((n-1)/(f(a+8)||30)):0;
  seqs.push({name:str(o+i32(o+4)).toLowerCase(),act:str(o+i32(o+8)),fps:f(a+8)||30,events,speed,frames:Array.from({length:n},(_,k)=>pose(a,k))});}
 const includes=Array.from({length:i32(336)},(_,i)=>{const o=i32(340)+i*8;return str(o+i32(o+4));});
 if(!vvd)return {bones,seqs,includes,meshes:[]};
 // vertices
 const vd=view(vvd),start=vd.getInt32(56,true),fixups=vd.getInt32(48,true),order=[];
 if(fixups)for(let i=0,t=vd.getInt32(52,true);i<fixups;i++){const first=vd.getInt32(t+i*12+4,true),n=vd.getInt32(t+i*12+8,true);for(let k=0;k<n;k++)order.push(first+k);}
 else for(let i=0;i<vd.getInt32(16,true);i++)order.push(i);
 const vert=i=>{const o=start+order[i]*48,g=k=>vd.getFloat32(o+k,true);
  return {w:[g(0),g(4),g(8)],b:[vvd[o+12],vvd[o+13],vvd[o+14]],n:vvd[o+15],p:[g(16),g(20),g(24)],nm:[g(28),g(32),g(36)],uv:[g(40),g(44)]};};
 // triangles
 const x=view(vtx),xi=o=>x.getInt32(o,true),meshes=[];
 const dirs=Array.from({length:i32(212)},(_,i)=>str(i32(i32(216)+i*4)));
 const texture=ref=>{const id=i16(i32(228)+ref*2),o=i32(208)+id*64;return str(o+i32(o));};
 for(let bp=0;bp<i32(232);bp++){
  const part=i32(236)+bp*16,model=part+i32(part+12); // first model of each body part
  const xp=xi(32)+bp*8,xm=xp+xi(xp+4),lod=xm+xi(xm+4);
  for(let m=0;m<i32(model+72);m++){
   const mesh=model+i32(model+76)+m*116,base=i32(model+84)/48+i32(mesh+12),xmesh=lod+xi(lod+4)+m*9,verts=[];
   for(let g=0;g<xi(xmesh);g++){const sg=xmesh+xi(xmesh+4)+g*25,vo=sg+xi(sg+4),io=sg+xi(sg+12);
    for(let k=0;k<xi(sg+8);k++)verts.push(vert(base+x.getUint16(vo+x.getUint16(io+k*2,true)*9+4,true)));}
   meshes.push({verts,name:texture(i32(mesh)),dirs,data:new Float32Array(verts.length*8)});
  }
 }
 return {bones,seqs,includes,meshes,surface:i32(308)?str(i32(308)).toLowerCase():''};
}
async function load(index){
 ready=false;error='';marks=[];
 try{
  const file=async p=>{const g=index.get(p);if(!g)throw Error('missing '+p);return g();};
  const base='models/weapons/v_crowbar';
  const m=parse(await file(base+'.mdl'),await file(base+'.vvd'),await file(base+'.dx90.vtx'));
  const cache=new Map();
  for(const mesh of m.meshes){
   let mat=null;for(const dir of mesh.dirs){mat=await loadMaterial(index,norm(dir+'/'+mesh.name),cache);if(mat)break;}
   const i=mat?.base;mesh.tex=i?texture(i.w,i.h,i.data,true):texture(1,1,new Uint8Array([140,60,50,255]),false);
  }
  ({meshes,bones,seqs}=m);
  prg=program('attribute vec3 p,n;attribute vec2 u;uniform vec2 f;varying vec2 vu;varying float l;void main(){vu=u;l=.55+.6*max(dot(normalize(n),normalize(vec3(-.4,.3,.85))),0.);gl_Position=vec4(-p.y/f.x,p.z/f.y,p.x*1.01005-2.01005,p.x);}',
   'uniform sampler2D d;varying vec2 vu;varying float l;void main(){gl_FragColor=vec4(texture2D(d,vu).rgb*l,1.);}',['p','n','u'],['f','d']);
  markPrg=program('attribute vec3 p;attribute vec2 u;uniform mat4 m;varying vec2 vu;void main(){vu=u;gl_Position=m*vec4(p,1.);}',
   'varying vec2 vu;void main(){float r=length(vu);if(r>1.)discard;gl_FragColor=vec4(.05,.04,.03,.75*(1.-r*r));}',['p','u'],['m']);
  vbuf=gl.createBuffer();markBuf=gl.createBuffer();
  audio=audio||new AudioContext();
  for(const [key,names] of [['swing',['weapons/iceaxe/iceaxe_swing1']],['hit',['weapons/crowbar/crowbar_impact1','weapons/crowbar/crowbar_impact2']]]){
   sounds[key]=[];
   for(const n of names)try{const u=await file('sound/'+n+'.wav');sounds[key].push(await audio.decodeAudioData(u.slice().buffer));}catch(e){console.warn(n,e);}
  }
  ready=true;deploy();
 }catch(e){console.warn(e);error='crowbar: '+e.message;}
}
const pick=a=>a[Math.random()*a.length|0];
function play(act){const list=seqs.filter(s=>s.act===act);cur=list.length?pick(list):seqs[0];time=0;}
function sound(key){const b=sounds[key]&&pick(sounds[key]);if(!b)return;audio.resume();const s=audio.createBufferSource();s.buffer=b;s.connect(audio.destination);s.start();}
function deploy(){if(!ready)return;play('ACT_VM_DRAW');cool=.5;}
function toggle(){out=!out;if(out)deploy();}
function swing(eye,F){
 const end=eye.map((v,i)=>v+F[i]*RANGE);
 let tr=Walk.ray(eye,end);
 if(!tr.normal)tr=Walk.box(eye,end);
 const hit=!!tr.normal;
 play(hit?'ACT_VM_HITCENTER':'ACT_VM_MISSCENTER');cool=REFIRE;punch=1;sound('swing');
 if(!hit)return;
 sound('hit');
 const r=Walk.ray(eye,end);if(!r.normal)return;
 const n=r.normal.slice(0,3),a=Math.abs(n[2])<.9?[0,0,1]:[1,0,0];
 const unit=v=>{const l=Math.hypot(...v);return v.map(c=>c/l);},cr=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
 const s=unit(cr(n,a)),t=cr(n,s),data=[];
 for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])data.push(...r.end.map((v,k)=>v+n[k]*.3+s[k]*i*5+t[k]*j*1.5),i,j);
 marks.push(data);if(marks.length>64)marks.shift();
}
// called once per frame, after the world is drawn
function frame(dt,eye,F,m,W,H,alive){
 if(!ready)return;
 if(marks.length){
  gl.useProgram(markPrg.prg);gl.uniformMatrix4fv(markPrg.m,false,m);
  gl.bindBuffer(gl.ARRAY_BUFFER,markBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(marks.flat()),gl.STREAM_DRAW);
  for(let i=0;i<5;i++)i<2?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLES,0,marks.length*6);gl.disable(gl.BLEND);gl.depthMask(true);
 }
 if(!alive){held=false;return;}
 if(!out)return;
 cool-=dt;time+=dt;punch=Math.max(0,punch-dt*6);
 if(held&&cool<=0)swing(eye,F);
 let at=time*cur.fps;const last=cur.frames.length-1;
 if(at>=last&&cur.act!=='ACT_VM_IDLE'){play('ACT_VM_IDLE');at=0;}
 const end=cur.frames.length-1;if(end>0)at%=end;else at=0;
 const i=Math.floor(at),j=Math.min(end,i+1),w=at-i,world=[];
 const skin=bones.map((b,k)=>{
  const A=cur.frames[i][k],B=cur.frames[j][k],sign=A.q.reduce((s,v,c)=>s+v*B.q[c],0)<0?-1:1;
  let q=A.q.map((v,c)=>v+(B.q[c]*sign-v)*w);const l=Math.hypot(...q);q=q.map(v=>v/l);
  const local=matrix(q,A.p.map((v,c)=>v+(B.p[c]-v)*w));
  world[k]=b.parent<0?local:mul(world[b.parent],local);return mul(world[k],b.bind);});
 gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(prg.prg);
 const ty=Math.tan(27*Math.PI/180)*.75;gl.uniform2f(prg.f,ty*W/H,ty);gl.uniform1i(prg.d,0);
 for(let k=0;k<5;k++)k<3?gl.enableVertexAttribArray(k):gl.disableVertexAttribArray(k);
 gl.bindBuffer(gl.ARRAY_BUFFER,vbuf);gl.activeTexture(gl.TEXTURE0);
 for(const mesh of meshes){
  let o=0;const data=mesh.data;
  for(const v of mesh.verts){
   let x=0,y=0,z=0,a=0,b=0,c=0;const [px,py,pz]=v.p,[nx,ny,nz]=v.nm;
   for(let k=0;k<v.n;k++){const M=skin[v.b[k]],g=v.w[k];
    x+=g*(M[0]*px+M[1]*py+M[2]*pz+M[3]);y+=g*(M[4]*px+M[5]*py+M[6]*pz+M[7]);z+=g*(M[8]*px+M[9]*py+M[10]*pz+M[11]);
    a+=g*(M[0]*nx+M[1]*ny+M[2]*nz);b+=g*(M[4]*nx+M[5]*ny+M[6]*nz);c+=g*(M[8]*nx+M[9]*ny+M[10]*nz);}
   data[o++]=x;data[o++]=y;data[o++]=z;data[o++]=a;data[o++]=b;data[o++]=c;data[o++]=v.uv[0];data[o++]=v.uv[1];
  }
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);gl.bindTexture(gl.TEXTURE_2D,mesh.tex);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(2,2,gl.FLOAT,false,32,24);
  gl.drawArrays(gl.TRIANGLES,0,mesh.verts.length);
 }
}
return {parse,matrix,mul,euler};
})();
