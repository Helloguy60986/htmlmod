// Reads Source BSP maps: geometry, lightmaps, entities, sky settings.
function parseBSP(buf){
 const d=new DataView(buf), str=(o,n)=>String.fromCharCode(...new Uint8Array(buf,o,n));
 if(buf.byteLength<1036||str(0,4)!=='VBSP') throw Error('Not a Source BSP file.');
 const lump=i=>{const o=d.getInt32(8+i*16,true),n=d.getInt32(12+i*16,true);
  if(n>=4&&str(o,4)==='LZMA') throw Error('This BSP has compressed lumps, which this viewer cannot read.');
  return {o,n};};
 const i16=o=>d.getInt16(o,true),u16=o=>d.getUint16(o,true),i32=o=>d.getInt32(o,true),f=o=>d.getFloat32(o,true);
 const v3=o=>[f(o),f(o+4),f(o+8)];
 const V=lump(3),E=lump(12),SE=lump(13),TI=lump(6),TD=lump(2),SD=lump(43),ST=lump(44),M=lump(14),DI=lump(26),DV=lump(33),EN=lump(0);
 let F=lump(7),L=lump(8);
 if(!L.n||!F.n){L=lump(53);if(lump(58).n)F=lump(58);}
 // entities
 const text=new TextDecoder().decode(new Uint8Array(buf,EN.o,EN.n));
 const ents=(text.match(/\{[^{}]*\}/g)||[]).map(b=>{const e={};for(const m of b.matchAll(/"([^"]*)"\s+"([^"]*)"/g))e[m[1]]=m[2];return e;});
 const vec=s=>(s||'0 0 0').trim().split(/\s+/).map(Number);
 const origin={};
 for(const e of ents) if(e.model&&e.model[0]==='*') origin[+e.model.slice(1)]=vec(e.origin);
 const faceOffset=new Map();
 for(let m=0;m<M.n/48;m++){const o=M.o+m*48,first=i32(o+40),num=i32(o+44);
  for(let k=0;k<num;k++)faceOffset.set(first+k,origin[m]||[0,0,0]);}
 const texName=id=>{let o=SD.o+i32(ST.o+id*4),s='';while(d.getUint8(o))s+=String.fromCharCode(d.getUint8(o++));return s.toLowerCase();};
 // lightmap atlas
 const AW=2048, rects=[];
 for(let i=0;i<F.n/56;i++){const o=F.o+i*56,lo=i32(o+20),w=i32(o+36)+1,h=i32(o+40)+1;
  if(lo>=0&&L.n&&w>0&&h>0&&w<256&&h<256)rects.push({i,lo,w,h});}
 rects.sort((a,b)=>b.h-a.h);
 let x=4,y=0,row=4;
 for(const r of rects){if(x+r.w+2>AW){x=0;y+=row;row=0;}r.x=x+1;r.y=y+1;x+=r.w+2;row=Math.max(row,r.h+2);}
 let AH=4;while(AH<y+row)AH*=2;
 const atlas=new Uint8Array(AW*AH*4);
 for(let py=0;py<4;py++)for(let px=0;px<4;px++)atlas.set([180,180,180,255],(py*AW+px)*4);
 const byFace=new Map();
 for(const r of rects){byFace.set(r.i,r);
  for(let py=-1;py<=r.h;py++)for(let px=-1;px<=r.w;px++){
   const s=L.o+r.lo+4*(Math.min(r.h-1,Math.max(0,py))*r.w+Math.min(r.w-1,Math.max(0,px)));
   const m=Math.pow(2,d.getInt8(s+3))/255,t=((r.y+py)*AW+r.x+px)*4;
   // stored at half brightness so the shader can overbright
   // engine: linear -> gamma 2.2 -> /2 overbright, hue-preserving clamp
   const g=[0,1,2].map(c=>Math.pow(d.getUint8(s+c)*m,1/2.2)*0.5),mx=Math.max(g[0],g[1],g[2],1);
   for(let c=0;c<3;c++)atlas[t+c]=Math.round(255*g[c]/mx);
   atlas[t+3]=255;}}
 // 3D skybox: bounds of the BSP area that holds sky_camera
 const cam=ents.find(e=>e.classname==='sky_camera');let sky3d=null;
 if(cam){const N=lump(5),PL=lump(1),LF=lump(10),size=d.getInt32(8+10*16+8,true)===0?56:32,o0=vec(cam.origin);
  const area=l=>u16(LF.o+l*size+6)&0x1ff;
  const leafAt=p=>{let n=i32(M.o+36);while(n>=0){const o=N.o+n*32,q=PL.o+i32(o)*20;n=i32(o+(p[0]*f(q)+p[1]*f(q+4)+p[2]*f(q+8)>=f(q+12)?4:8));}return -1-n;};
  const a=area(leafAt(o0)),start=ents.find(e=>e.classname==='info_player_start');
  const home=start?vec(start.origin):null;if(home)home[2]+=64;
  if(a&&!(home&&area(leafAt(home))===a)){const min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9];
   for(let l=0;l<LF.n/size;l++)if(area(l)===a)for(let k=0;k<3;k++){const o=LF.o+l*size;min[k]=Math.min(min[k],i16(o+8+k*2));max[k]=Math.max(max[k],i16(o+14+k*2));}
   sky3d={origin:o0,scale:+cam.scale||16,min,max};}}
 const groups=new Map(),dispTris=[];
 for(let i=0;i<F.n/56;i++){
  const o=F.o+i*56,first=i32(o+4),num=i16(o+8),ti=i16(o+10),di=i16(o+12);
  if(ti<0||num<3)continue;
  const t=TI.o+ti*72,flags=i32(t+64),td=TD.o+i32(t+68)*32;
  if(flags&(0x2|0x4|0x40|0x80|0x100|0x200))continue; // sky, trigger, nodraw, hint, skip
  const name=texName(i32(td+12));
  if(name.startsWith('tools/'))continue;
  const col=v3(td).map(c=>Math.pow(Math.max(0,Math.min(1,c)),1/2.2));
  const tw=i32(td+16)||1,th=i32(td+20)||1;
  const texUV=p=>[0,16].map((a,k)=>(f(t+a)*p[0]+f(t+a+4)*p[1]+f(t+a+8)*p[2]+f(t+a+12))/(k?th:tw));
  const off=faceOffset.get(i)||[0,0,0], r=byFace.get(i);
  let pts=[];
  for(let k=0;k<num;k++){const se=i32(SE.o+(first+k)*4),vi=u16(E.o+Math.abs(se)*4+(se<0?2:0));pts.push(v3(V.o+vi*12));}
  const uv=(lu,lv)=>r?[(r.x+lu+0.5)/AW,(r.y+lv+0.5)/AH]:[2/AW,2/AH];
  const flatUV=p=>{if(!r)return uv(0,0);const a=t+32,b=t+48;
   return uv(f(a)*p[0]+f(a+4)*p[1]+f(a+8)*p[2]+f(a+12)-i32(o+28), f(b)*p[0]+f(b+4)*p[1]+f(b+8)*p[2]+f(b+12)-i32(o+32));};
  const far=!!sky3d&&pts.every(p=>p.every((v,k)=>v+off[k]>=sky3d.min[k]-2&&v+off[k]<=sky3d.max[k]+2));
  const key=(far?'1':'0')+name;
  if(!groups.has(key))groups.set(key,[]);const out=groups.get(key);
  const emit=v=>out.push(v.p[0]+off[0],v.p[1]+off[1],v.p[2]+off[2],v.t[0],v.t[1],v.u[0],v.u[1],col[0],col[1],col[2],v.a||0);
  if(di>=0){
   if(num!==4)continue;
   const q=DI.o+di*176,start=v3(q),vs=i32(q+12),n=(1<<i32(q+20))+1;
   const dist=p=>Math.hypot(p[0]-start[0],p[1]-start[1],p[2]-start[2]);
   let s=0;for(let k=1;k<4;k++)if(dist(pts[k])<dist(pts[s]))s=k;
   const c=[0,1,2,3].map(k=>pts[(s+k)%4]);
   const mix=(a,b,u)=>a.map((v,k)=>v+(b[k]-v)*u),g=[];
   for(let a=0;a<n;a++){const u=a/(n-1),left=mix(c[0],c[1],u),right=mix(c[3],c[2],u);
    for(let b=0;b<n;b++){const w=b/(n-1),base=mix(left,right,w),z=DV.o+(vs+a*n+b)*20,len=f(z+12);
     g.push({p:base.map((v,k)=>v+f(z+k*4)*len),u:texUV(base),a:Math.max(0,Math.min(1,f(z+16)/255)),t:r?uv(w*(r.w-1),u*(r.h-1)):uv(0,0)});}}
   for(let a=0;a<n-1;a++)for(let b=0;b<n-1;b++){const A=a*n+b,B=A+1,C=A+n,D=C+1;
    const ids=(A&1)?[A,C,B,B,C,D]:[A,C,D,A,D,B];
    for(const k of ids)emit(g[k]);
    if(!far)for(let j=0;j<6;j+=3)dispTris.push(ids.slice(j,j+3).map(k=>g[k].p.map((v,x)=>v+off[x])));}
  }else{
   const vs=pts.map(p=>({p,t:flatUV(p),u:texUV(p)}));
   for(let k=1;k<num-1;k++){emit(vs[0]);emit(vs[k]);emit(vs[k+1]);}
  }
 }
 const sp=ents.find(e=>e.classname==='info_player_start');
 const spawn=sp?vec(sp.origin):[0,0,0];spawn[2]+=64;
 const pk=lump(40);
 const find=c=>ents.find(e=>e.classname===c)||{};
 const paint=find('env_skypaint'),sun=find('light_environment'),world=find('worldspawn');
 const num=(s,def)=>s?vec(s):def;
 const a=vec(sun.angles)[1]*Math.PI/180,b=(+sun.pitch||-50)*Math.PI/180;
 const sky={name:(world.skyname||'painted').toLowerCase(),painted:!!paint.classname,
  top:num(paint.topcolor,[.2,.5,1]),bottom:num(paint.bottomcolor,[.8,1,1]),fade:+paint.fadebias||1,
  sun:[-Math.cos(b)*Math.cos(a),-Math.cos(b)*Math.sin(a),-Math.sin(b)]};
 return {buf,ents,dispTris,sky,sky3d,groups:[...groups].map(([key,a])=>({name:key.slice(1),far:key[0]==='1',data:new Float32Array(a)})),pak:new Uint8Array(buf,pk.o,pk.n),atlas,AW,AH,spawn,yaw:sp?vec(sp.angles)[1]*Math.PI/180:0};
}
