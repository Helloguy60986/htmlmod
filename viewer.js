// Rendering, controls and file loading.
const $=id=>document.getElementById(id),cv=$('c');
document.title=$('title').textContent=MAP+' fly-through';
const gl=cv.getContext('webgl',{antialias:true});
let map,bufs,pos=[0,0,0],yaw=0,pitch=0,speed=600,walking=true,keys={},last=0,prog,loc,skyP,waterP,quad;
// shared by the sky pass and the water reflection
const SKY=`uniform sampler2D k0,k1,k2,k3,k4,k5;uniform float cube,fade;uniform vec3 top,bottom,sun;uniform float half4;
vec3 sky(vec3 r){r=normalize(r);
 if(cube<.5){vec3 c=mix(top,bottom,pow(1.-max(r.z,0.),max(fade,.01)*2.));return c+vec3(1.,.9,.7)*(pow(max(dot(r,sun),0.),1500.)+.15*pow(max(dot(r,sun),0.),40.));}
 vec3 a=abs(r);vec2 q;float side=1.;int i;
 if(a.x>=a.y&&a.x>=a.z){i=r.x>0.?0:1;q=vec2(r.x>0.?-r.y:r.y,r.z)/a.x;}
 else if(a.y>=a.z){i=r.y>0.?2:3;q=vec2(r.y>0.?r.x:-r.x,r.z)/a.y;}
 else{i=r.z>0.?4:5;q=vec2(-r.y,r.z>0.?-r.x:r.x)/a.z;side=0.;}
 vec2 v=vec2(q.x*.5+.5,.5-q.y*.5);v=clamp(v,.001,.999);
 if(side>.5&&half4>.5)v.y=min(v.y*2.,.999);
 if(i==0)return texture2D(k0,v).rgb;if(i==1)return texture2D(k1,v).rgb;if(i==2)return texture2D(k2,v).rgb;
 if(i==3)return texture2D(k3,v).rgb;if(i==4)return texture2D(k4,v).rgb;return texture2D(k5,v).rgb;}
`;
function program(vs,fs,attrs,unis){
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;};
 const p=gl.createProgram();
 gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,'precision highp float;'+fs));
 attrs.forEach((a,i)=>gl.bindAttribLocation(p,i,a));gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const l={prg:p};attrs.forEach((a,i)=>l[a]=i);for(const n of unis)l[n]=gl.getUniformLocation(p,n);return l;
}
function init(){
 const skyU=['k0','k1','k2','k3','k4','k5','cube','fade','top','bottom','sun','half4'];
 loc=program('attribute vec3 p;attribute vec2 t,u;attribute vec3 c;attribute float b;uniform mat4 m;varying vec2 vt,vu;varying vec3 vc,vw;varying float vb;void main(){vt=t;vu=u;vc=c;vb=b;vw=p;gl_Position=m*vec4(p,1.);}',
  'uniform sampler2D s,d,e;uniform float alpha,has,two,test,useA,fOn;uniform vec3 fPos,fDir;varying vec2 vt,vu;varying vec3 vc,vw;varying float vb;void main(){vec4 x=texture2D(d,vu);if(two>.5)x=mix(x,texture2D(e,vu),vb);if(has<.5)x=vec4(vc,1.);if(test>.5&&x.a<.5)discard;vec3 lv=vw-fPos;float fd=length(lv)+.001;float fl=fOn*smoothstep(.9,.98,dot(lv/fd,fDir))*pow(clamp(1.-fd/2000.,0.,1.),1.5);gl_FragColor=vec4(x.rgb*(texture2D(s,vt).rgb*2.+vec3(1.,.95,.8)*fl*1.3),alpha*mix(1.,x.a,useA));}',
  ['p','t','u','c','b'],['m','s','d','e','alpha','has','two','test','useA','fOn','fPos','fDir']);
 prog=loc.prg;gl.useProgram(prog);gl.uniform1i(loc.s,0);gl.uniform1i(loc.d,1);gl.uniform1i(loc.e,2);
 skyP=program('attribute vec2 p;uniform vec3 F,R,U;varying vec3 ray;void main(){ray=F+R*p.x+U*p.y;gl_Position=vec4(p,0.,1.);}',
  SKY+'varying vec3 ray;void main(){gl_FragColor=vec4(sky(ray),1.);}',['p'],['F','R','U',...skyU]);
 waterP=program('attribute vec3 p;uniform mat4 m;varying vec3 w;void main(){w=p;gl_Position=m*vec4(p,1.);}',
  SKY+`uniform vec3 eye,fog;uniform float time,size;varying vec3 w;
  vec2 wave(vec2 d,float len,float spd,vec2 p){return d*cos(dot(d,p)*6.2832/len+time*spd);}
  void main(){vec2 p=w.xy*size;
   vec2 g=wave(vec2(.8,.6),190.,1.3,p)+wave(vec2(-.5,.866),113.,1.7,p)+.7*wave(vec2(.2,-.98),67.,2.3,p)+.5*wave(vec2(-.96,-.28),41.,2.9,p);
   vec3 v=eye-w;float dist=length(v)*size;v=normalize(v);
   g*=.045/(1.+dist*.0006);vec3 n=normalize(vec3(-g,1.));
   if(v.z<0.){gl_FragColor=vec4(fog+.15+.1*g.x,.55);return;}
   float fr=.03+.97*pow(1.-max(dot(v,n),0.),5.);
   vec3 r=reflect(-v,n);r.z=abs(r.z);
   gl_FragColor=vec4(mix(fog,sky(r),clamp(fr+.08,0.,1.)),mix(.65,.97,fr));}`,
  ['p'],['m','eye','fog','time','size',...skyU]);
 quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
}
function skyUniforms(l){
 const k=bufs.sky;
 for(let i=0;i<6;i++){gl.uniform1i(l['k'+i],i+1);gl.activeTexture(gl.TEXTURE1+i);gl.bindTexture(gl.TEXTURE_2D,k.faces?k.faces[i]:null);}
 gl.uniform1f(l.cube,k.faces?1:0);gl.uniform1f(l.half4,k.half?1:0);gl.uniform1f(l.fade,map.sky.fade);
 for(const n of ['top','bottom','sun'])gl.uniform3fv(l[n],map.sky[n]);
}
function texture(w,h,data,repeat){
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 const mip=repeat&&!(w&(w-1))&&!(h&(h-1));if(mip)gl.generateMipmap(gl.TEXTURE_2D);
 const wrap=mip?gl.REPEAT:gl.CLAMP_TO_EDGE;
 for(const [k,v] of [['MIN_FILTER',mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR],['MAG_FILTER',gl.LINEAR],['WRAP_S',wrap],['WRAP_T',wrap]])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],v);
 return t;
}
async function load(file,files){
 const say=t=>$('msg').textContent=t;
 try{
  say('Reading map...');
  if(!gl)throw Error('WebGL is not available in this browser.');
  const m=parseBSP(await file.arrayBuffer());
  if(m.AH>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Lightmaps are too large for this graphics card.');
  Walk.load(m);
  if(!prog)init();
  const light=texture(m.AW,m.AH,m.atlas);
  const index=await buildIndex(files||new Map(),m.pak,say),cache=new Map(),made=new Map(),missing=[],list=[];
  const upload=i=>{if(!i)return null;if(!made.has(i))made.set(i,texture(i.w,i.h,i.data,true));return made.get(i);};
  let n=0;
  for(const g of m.groups){
   say(`Loading textures ${++n}/${m.groups.length}`);
   let mat=null;try{mat=await loadMaterial(index,g.name,cache);}catch(e){console.warn(g.name,e);}
   const water=mat?.water||(!mat?.base&&g.name.includes('water'));
   if(water&&g.name.includes('beneath'))continue; // duplicate underside surface
   if(!mat?.base&&!water)missing.push(g.name);
   const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,g.data,gl.STATIC_DRAW);
   list.push({buf,n:g.data.length/11,far:g.far,water,fog:mat?.fog||[.1,.22,.22],d:upload(mat?.base),e:upload(mat?.base2),test:mat?.test,useA:mat?.blend,
    alpha:mat?.blend?mat.alpha:1,see:water||!!mat?.blend});
  }
  list.sort((a,b)=>a.see-b.see);
  say('Loading sky...');
  const sky={faces:null,half:false};
  if(!m.sky.painted)try{
   const imgs=[];
   for(const side of ['rt','lf','bk','ft','up','dn'])imgs.push((await loadMaterial(index,'skybox/'+m.sky.name+side,cache))?.base);
   if(imgs.every(Boolean)){sky.faces=imgs.map(i=>texture(i.w,i.h,i.data,false));sky.half=imgs[0].h*2<=imgs[0].w;}
  }catch(e){console.warn('sky',e);}
  console.log('Materials without a texture:',missing);
  say('Loading weapons...');await Weapons.load(index);
  document.title=$('title').textContent=MAP+' fly-through';
  const first=!map;map=m;bufs={light,list,sky,missing:missing.length};pos=[...m.spawn];yaw=m.yaw;pitch=0;walking=true;Walk.respawn();$('health').style.display='flex';
  $('menu').style.display='none';
  if(first)requestAnimationFrame(frame);
 }catch(e){say('Error: '+e.message);}
}
function frame(now){
 const dt=Math.min(.05,(now-last)/1000||0);last=now;
 const W=cv.clientWidth*devicePixelRatio|0,H=cv.clientHeight*devicePixelRatio|0;
 if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
 const pt=pitch+Weapons.punch(),cp=Math.cos(pt),F=[Math.cos(yaw)*cp,Math.sin(yaw)*cp,Math.sin(pt)],R=[Math.sin(yaw),-Math.cos(yaw),0];
 const U=[R[1]*F[2]-R[2]*F[1],R[2]*F[0]-R[0]*F[2],R[0]*F[1]-R[1]*F[0]];
 const k=c=>keys[c]?1:0,fw=k('KeyW')-k('KeyS'),rt=k('KeyD')-k('KeyA'),up=k('Space')-k('KeyC');
 const v=speed*dt*(keys.ShiftLeft||keys.ShiftRight?3:1);
 if(Vehicles.driving()&&Walk.health()<=0){Vehicles.leave();}
 if(Vehicles.driving()){const r=Vehicles.drive(dt,keys);pos=r.pos;yaw+=r.turn;}
 else if(walking)pos=Walk.update(dt,keys,yaw,pitch);
 else for(let i=0;i<3;i++)pos[i]+=(F[i]*fw+R[i]*rt+(i===2?up:0))*v;
 const t=1/Math.tan(Weapons.zoom()?.18:.65),ax=t*H/W;
 // projection * view, column-major
 const view=(eye,near,far)=>{const dot=a=>a[0]*eye[0]+a[1]*eye[1]+a[2]*eye[2],A=(far+near)/(far-near),B=-2*far*near/(far-near),m=[];
  for(let i=0;i<3;i++)m.push(R[i]*ax,U[i]*t,F[i]*A,F[i]);
  m.push(-dot(R)*ax,-dot(U)*t,-dot(F)*A+B,-dot(F));return m;};
 const attribs=n=>{for(let i=0;i<5;i++)i<n?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);};
 const bind=(i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);};
 gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 // background sky
 gl.disable(gl.DEPTH_TEST);gl.useProgram(skyP.prg);skyUniforms(skyP);
 gl.uniform3fv(skyP.F,F);gl.uniform3fv(skyP.R,R.map(v=>v/ax));gl.uniform3fv(skyP.U,U.map(v=>v/t));
 attribs(1);gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.DEPTH_TEST);
 const scene=(far,eye,m,size)=>{
  for(const g of bufs.list){
   if(g.far!==far)continue;
   if(g.see){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
   gl.bindBuffer(gl.ARRAY_BUFFER,g.buf);
   if(g.water){
    gl.useProgram(waterP.prg);skyUniforms(waterP);gl.uniformMatrix4fv(waterP.m,false,m);
    gl.uniform3fv(waterP.eye,eye);gl.uniform3fv(waterP.fog,g.fog);gl.uniform1f(waterP.time,now/1000%3600);gl.uniform1f(waterP.size,size);
    attribs(1);gl.vertexAttribPointer(0,3,gl.FLOAT,false,44,0);
   }else{
    gl.useProgram(prog);gl.uniformMatrix4fv(loc.m,false,m);gl.uniform1f(loc.fOn,Weapons.light()&&!far?1:0);gl.uniform3fv(loc.fPos,pos);gl.uniform3fv(loc.fDir,F);
    bind(0,bufs.light);bind(1,g.d);bind(2,g.e);
    for(const [k,v] of [['alpha',g.alpha],['has',g.d?1:0],['two',g.e?1:0],['test',g.test?1:0],['useA',g.useA?1:0]])gl.uniform1f(loc[k],+v);
    attribs(5);
    for(const [k,n,o] of [['p',3,0],['t',2,12],['u',2,20],['c',3,28],['b',1,40]])gl.vertexAttribPointer(loc[k],n,gl.FLOAT,false,44,o);
   }
   gl.drawArrays(gl.TRIANGLES,0,g.n);
   gl.disable(gl.BLEND);gl.depthMask(true);
  }
 };
 const s3=map.sky3d;
 if(s3){const eye=pos.map((v,i)=>s3.origin[i]+v/s3.scale);scene(true,eye,view(eye,4/s3.scale,60000),s3.scale);gl.clear(gl.DEPTH_BUFFER_BIT);}
 const main=view(pos,4,60000);scene(false,pos,main,1);
 Weapons.frame(dt,pos,F,R,U,main,W,H,Walk.health()>0);
 const hp=Walk.health();$('hp').textContent=hp;$('health').classList.toggle('low',hp<=20);
 $('dead').style.display=hp<=0?'block':'none';
 $('hud').textContent=`${walking?'walk':'noclip, speed '+Math.round(speed)} (V toggles)\npos ${pos.map(Math.round).join(' ')}`+(bufs.missing?`\nuntextured materials: ${bufs.missing}`:'')+(Weapons.error()?'\n'+Weapons.error():'');
 requestAnimationFrame(frame);
}
$('file').onchange=e=>e.target.files[0]&&load(e.target.files[0]);
$('dir').onchange=e=>{
 const files=new Map();for(const f of e.target.files)files.set((f.webkitRelativePath||f.name).toLowerCase(),f);
 const key=[...files.keys()].find(p=>('/'+p).endsWith('/maps/'+MAP.toLowerCase()+'.bsp'));
 if(!key){$('msg').textContent=`Error: maps/${MAP}.bsp is not in that folder. Pick the GarrysMod folder.`;return;}
 const names=[...files.keys()].map(p=>('/'+p).match(/\/maps\/([^/]+)\.bsp$/)?.[1]).filter(Boolean);
 const list=$('maps');list.replaceChildren(...[...new Set(names)].sort().map(n=>new Option(n,n)));
 list.value=MAP.toLowerCase();list.style.display='';
 list.onchange=()=>{MAP=list.value;list.blur();load([...files].find(([p])=>('/'+p).endsWith('/maps/'+MAP+'.bsp'))[1],files);};
 load(files.get(key),files);};
// M reopens the menu to change map
addEventListener('keydown',e=>{if(!map||e.repeat||e.code!=='KeyM'||e.target.tagName==='INPUT')return;
 const open=$('menu').style.display==='none';$('menu').style.display=open?'flex':'none';
 if(open){document.exitPointerLock();$('msg').textContent='Pick a map, or press M to go back.';}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();e.dataTransfer.files[0]&&load(e.dataTransfer.files[0]);});
cv.onclick=()=>cv.requestPointerLock();
addEventListener('mousedown',e=>{if(document.pointerLockElement===cv)Weapons.mouse(e.button,true);});
addEventListener('mouseup',e=>Weapons.mouse(e.button,false));
addEventListener('blur',()=>Weapons.mouse(0,false));
addEventListener('contextmenu',e=>{if(map)e.preventDefault();});
addEventListener('keydown',e=>{if(map&&!e.repeat&&!e.ctrlKey)Weapons.key(e.code);});
addEventListener('mousemove',e=>{if(document.pointerLockElement!==cv)return;const s=Weapons.zoom()?.0006:.0022;yaw-=e.movementX*s;pitch=Math.max(-1.55,Math.min(1.55,pitch-e.movementY*s));});
addEventListener('keydown',e=>{keys[e.code]=true;
 if(map&&e.code==='KeyE'&&!e.repeat&&e.target.tagName!=='INPUT'&&Walk.health()>0){
  const r=Vehicles.use(pos);if(r){walking=true;pos=r.pos;if(r.left)Walk.enter(r.pos);else yaw=r.yaw;}}
 if(map&&e.code==='KeyV'&&!e.repeat&&Walk.health()>0&&!Vehicles.driving()){walking=!walking;if(walking)Walk.enter(pos);else pos=[...pos];}
 if(map&&e.code==='AltLeft')e.preventDefault();if(map&&e.code==='Space')e.preventDefault();});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',()=>keys={});
addEventListener('wheel',e=>{if(!Weapons.wheel(Math.sign(e.deltaY),walking))speed=Math.max(50,Math.min(5000,speed*(e.deltaY<0?1.2:1/1.2)));});
