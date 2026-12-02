// Reads game files: pak lump, VPK archives, VMT materials, VTF textures.
const norm=s=>s.toLowerCase().replace(/\\/g,'/').replace(/\/+/g,'/').replace(/^\//,'');
function readZip(u,index){
 const d=new DataView(u.buffer,u.byteOffset,u.byteLength);let e=u.length-22;
 while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;if(e<0)return;
 let o=d.getUint32(e+16,true);
 for(let i=d.getUint16(e+10,true);i>0;i--){
  const method=d.getUint16(o+10,true),size=d.getUint32(o+20,true),n=d.getUint16(o+28,true),local=d.getUint32(o+42,true);
  const name=norm(new TextDecoder().decode(u.subarray(o+46,o+46+n)));
  o+=46+n+d.getUint16(o+30,true)+d.getUint16(o+32,true);
  if(method!==0&&method!==8)continue;
  index.set(name,async()=>{const s=local+30+d.getUint16(local+26,true)+d.getUint16(local+28,true),raw=u.slice(s,s+size);
   return method?new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()):raw;});
 }
}
async function readVPK(file,path,files,index){
 const h=new DataView(await file.slice(0,28).arrayBuffer());
 if(h.getUint32(0,true)!==0x55aa1234)return;
 const hs=h.getUint32(4,true)===2?28:12,ts=h.getUint32(8,true);
 const u=new Uint8Array(await file.slice(hs,hs+ts).arrayBuffer()),d=new DataView(u.buffer),dec=new TextDecoder();
 let o=0;const str=()=>{const s=o;while(o<u.length&&u[o])o++;return dec.decode(u.subarray(s,o++));};
 for(let ext;(ext=str());)for(let dir;(dir=str());)for(let nm;(nm=str());){
  const pre=d.getUint16(o+4,true),arc=d.getUint16(o+6,true),off=d.getUint32(o+8,true),len=d.getUint32(o+12,true),ps=o+18;o=ps+pre;
  if(!['vmt','vtf','mdl','vvd','vtx','wav','ani'].includes(ext))continue;
  const key=norm((dir.trim()?dir+'/':'')+nm+'.'+ext);if(index.has(key))continue;
  const head=u.slice(ps,ps+pre);
  index.set(key,async()=>{
   if(!len)return head;
   const src=arc===0x7fff?file:files.get(path.replace(/_dir\.vpk$/,'_'+String(arc).padStart(3,'0')+'.vpk'));
   if(!src)throw Error('Missing VPK archive');
   const at=arc===0x7fff?hs+ts+off:off,body=new Uint8Array(await src.slice(at,at+len).arrayBuffer());
   const all=new Uint8Array(pre+body.length);all.set(head);all.set(body,pre);return all;});
 }
}
// files: Map of lowercase relative path -> File
async function buildIndex(files,pak,progress){
 const index=new Map();readZip(pak,index);
 for(const [p,f] of files){const m=p.match(/(?:^|\/)garrysmod\/(materials\/.*\.(?:vmt|vtf))$/);
  if(m&&!index.has(m[1]))index.set(m[1],async()=>new Uint8Array(await f.arrayBuffer()));}
 const rank=p=>/garrysmod\/[^/]*$/.test(p)&&!p.includes('sourceengine')?0:p.includes('sourceengine')?1:2;
 for(const p of [...files.keys()].filter(p=>p.endsWith('_dir.vpk')).sort((a,b)=>rank(a)-rank(b))){
  progress('Indexing '+p.split('/').pop());await readVPK(files.get(p),p,files,index);}
 return index;
}
async function readVMT(index,path,depth=0){
 const get=index.get(path);if(!get||depth>5)return null;
 const text=new TextDecoder().decode(await get()).replace(/\/\/.*$/gm,'');
 const kv={};
 for(const m of text.matchAll(/"?([$%]?\w+)"?[ \t]+(?:"([^"\r\n]*)"|([^\s"{}]+))/g)){const k=m[1].toLowerCase();if(!(k in kv))kv[k]=m[2]??m[3];}
 if(/^\s*"?patch"?/i.test(text)&&kv.include){const base=await readVMT(index,norm(kv.include),depth+1);delete kv.include;return base&&{...base,...kv};}
 kv.shader=(text.match(/^\s*"?(\w+)/)||[])[1]?.toLowerCase();
 return kv;
}
function decodeVTF(u){
 const d=new DataView(u.buffer,u.byteOffset,u.byteLength);
 if(d.getUint32(0,true)!==0x00465456)return null;
 const minor=d.getUint32(8,true),W=d.getUint16(16,true),H=d.getUint16(18,true),flags=d.getUint32(20,true),frames=d.getUint16(24,true)||1;
 const fmt=d.getInt32(52,true),mips=d.getUint8(56);
 const size=(f,w,h)=>f===13||f===20?Math.ceil(w/4)*Math.ceil(h/4)*8:f===14||f===15?Math.ceil(w/4)*Math.ceil(h/4)*16:w*h*({0:4,1:4,2:3,3:3,11:4,12:4,16:4}[f]||0);
 if(!size(fmt,4,4))return null;
 let start=0;
 if(minor>=3){for(let i=0,n=d.getUint32(68,true);i<n;i++)if(d.getUint8(80+i*8)===0x30)start=d.getUint32(84+i*8,true);}
 else start=d.getUint32(12,true)+(d.getInt32(57,true)===-1?0:size(13,d.getUint8(61),d.getUint8(62)));
 if(!start)return null;
 const faces=flags&0x4000?6:1;let level=0;
 while(level<mips-1&&Math.max(W>>level,H>>level)>1024)level++;
 for(let m=mips-1;m>level;m--)start+=size(fmt,Math.max(1,W>>m),Math.max(1,H>>m))*frames*faces;
 const w=Math.max(1,W>>level),h=Math.max(1,H>>level),out=new Uint8Array(w*h*4);
 if(start+size(fmt,w,h)>u.length)return null;
 const order={0:[0,1,2,3],1:[3,2,1,0],2:[0,1,2],3:[2,1,0],11:[1,2,3,0],12:[2,1,0,3],16:[2,1,0]}[fmt];
 if(order){const n=size(fmt,1,1);for(let i=0;i<w*h;i++)for(let c=0;c<4;c++)out[i*4+c]=c<order.length?u[start+i*n+order[c]]:255;return {w,h,data:out};}
 let o=start;
 const rgb=c=>[(c>>11)*255/31,(c>>5&63)*255/63,(c&31)*255/31];
 for(let by=0;by<h;by+=4)for(let bx=0;bx<w;bx+=4){
  let alpha=null;
  if(fmt===14){alpha=[];for(let i=0;i<16;i++)alpha.push((u[o+(i>>1)]>>(i&1)*4&15)*17);o+=8;}
  if(fmt===15){const a=u[o],b=u[o+1],t=[a,b];
   if(a>b)for(let i=1;i<7;i++)t.push(((7-i)*a+i*b)/7);else{for(let i=1;i<5;i++)t.push(((5-i)*a+i*b)/5);t.push(0,255);}
   alpha=[];for(let i=0;i<16;i++){const bit=i*3,at=o+2+(bit>>3);alpha.push(t[(u[at]|(i<14?u[at+1]<<8:0))>>(bit&7)&7]);}o+=8;}
  const a=u[o]|u[o+1]<<8,b=u[o+2]|u[o+3]<<8,p=rgb(a),q=rgb(b),four=a>b||fmt===14||fmt===15;
  const pal=[[...p,255],[...q,255],four?[...p.map((v,i)=>(2*v+q[i])/3),255]:[...p.map((v,i)=>(v+q[i])/2),255],four?[...p.map((v,i)=>(v+2*q[i])/3),255]:[0,0,0,fmt===20?0:255]];
  for(let i=0;i<16;i++){const x=bx+(i&3),y=by+(i>>2);if(x>=w||y>=h)continue;const k=(y*w+x)*4;
   out.set(pal[u[o+4+(i>>2)]>>(i&3)*2&3],k);if(alpha)out[k+3]=alpha[i];}
  o+=8;
 }
 return {w,h,data:out};
}
async function loadMaterial(index,name,cache){
 const kv=await readVMT(index,norm('materials/'+name+'.vmt'));if(!kv)return null;
 const tex=async v=>{if(!v)return null;const p=norm('materials/'+v.replace(/\\/g,'/').replace(/\.vtf$/i,'')+'.vtf');
  if(!cache.has(p)){const g=index.get(p);cache.set(p,g?decodeVTF(await g()):null);}return cache.get(p);};
 const on=k=>kv[k]!==undefined&&parseFloat(kv[k])!==0;
 const c=(kv.$fogcolor||'').match(/[\d.]+/g)?.map(Number);
 const fog=c&&c.length>=3?c.slice(0,3).map(v=>kv.$fogcolor.includes('{')?v/255:v):null;
 return {fog,base:await tex(kv.$basetexture),base2:await tex(kv.$basetexture2),water:kv.shader==='water',
  blend:on('$translucent'),test:on('$alphatest'),alpha:kv.$alpha!==undefined?parseFloat(kv.$alpha):1};
}
