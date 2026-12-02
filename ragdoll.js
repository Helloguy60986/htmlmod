// Verlet ragdolls built from a model's skeleton: joint particles, distance constraints, world collision.
const Ragdoll=(()=>{
const STEP=1/66,GRAV=600;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],len=v=>Math.hypot(...v),dist=(a,b)=>len(sub(a,b));
const unit=v=>{const l=len(v)||1;return v.map(c=>c/l);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// model-space bone matrices of one animation frame, moved into the world
function pose(m,seq,at,pos,yaw){
 const f=seq.frames[Math.max(0,Math.min(seq.frames.length-1,Math.round(at)))],c=Math.cos(yaw),s=Math.sin(yaw),
  root=[c,-s,0,pos[0],s,c,0,pos[1],0,0,1,pos[2]],w=[];
 m.bones.forEach((b,k)=>{w[k]=Crowbar.mul(b.parent<0?root:w[b.parent],Crowbar.matrix(f[k].q,f[k].p));});
 return w;
}
// orthonormal basis (as columns) from one or two directions
function basis(a,b){const x=unit(a),z=unit(cross(x,b)),y=cross(z,x);return [x,y,z];}
// rotation taking direction a to direction b, row-major 3x3
function between(a,b){
 a=unit(a);b=unit(b);const v=cross(a,b),c=Math.max(-.9999,dot(a,b)),k=1/(1+c),[x,y,z]=v;
 return [c+k*x*x,k*x*y-z,k*x*z+y,k*x*y+z,c+k*y*y,k*y*z-x,k*x*z-y,k*y*z+x,c+k*z*z];
}
const basisRot=(p,q)=>{const r=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)r.push(q[0][i]*p[0][j]+q[1][i]*p[1][j]+q[2][i]*p[2][j]);return r;};
function create(m,seq,at,pos,yaw,vel){
 const world=pose(m,seq,at,pos,yaw),at3=k=>[world[k][3],world[k][7],world[k][11]];
 const nodeOf=[],nodes=[];
 // bones far enough from their ancestor get a particle; the rest follow it rigidly
 m.bones.forEach((b,k)=>{
  const p=at3(k),up=b.parent<0?-1:nodeOf[b.parent];
  if(up>=0&&dist(p,nodes[up].p)<4){nodeOf[k]=up;return;}
  const v=vel||[0,0,0];
  nodeOf[k]=nodes.length;
  nodes.push({bone:k,up,p:[...p],o:p.map((x,i)=>x-v[i]*STEP),rest:[...p],kids:[]});
  if(up>=0)nodes[up].kids.push(nodes.length-1);
 });
 const links=[],link=(a,b,min=1,max=1)=>{const d=dist(nodes[a].p,nodes[b].p);if(d>.5)links.push([a,b,d*min,d*max]);};
 nodes.forEach((n,i)=>{
  if(n.up>=0){link(i,n.up);const g=nodes[n.up].up;if(g>=0)link(i,g,.75,1.5);}
  // children of one joint stay rigid with each other (pelvis, chest)
  for(let a=0;a<n.kids.length;a++)for(let b=a+1;b<n.kids.length;b++)link(n.kids[a],n.kids[b],.92,1.08);
  if(n.up>=0&&n.kids.length>1)for(const k of n.kids)link(k,n.up,.9,1.1);
 });
 return {m,world,nodes,nodeOf,links,acc:0,still:0,age:0};
}
// push the joints near a point, e.g. where a bullet or crowbar struck
function impulse(r,point,vel,radius=24){
 for(const n of r.nodes){const k=Math.max(0,1-dist(n.p,point)/radius)+.15;n.o=n.o.map((v,i)=>v-vel[i]*k*STEP);}
 r.still=0;
}
function collide(n,from){
 const a=[from[0],from[1],from[2]-2],b=[n.p[0],n.p[1],n.p[2]-2],tr=Walk.sweep(a,b,4,2,2,'all');
 if(tr.solid){n.p=[from[0],from[1],from[2]+.5];n.o=[...n.p];return;}
 if(!tr.normal)return;
 const nm=tr.normal,end=[tr.end[0],tr.end[1],tr.end[2]+2],rest=sub(n.p,end),into=dot(rest,nm),v=sub(n.p,n.o),vn=dot(v,nm);
 // slide along the surface with friction, no bounce
 const slid=end.map((x,i)=>x+(rest[i]-nm[i]*into)*.4),s=Walk.sweep([end[0],end[1],end[2]-2],[slid[0],slid[1],slid[2]-2],4,2,2,'all');
 n.p=[s.end[0],s.end[1],s.end[2]+2];
 n.o=n.p.map((x,i)=>x-(v[i]-nm[i]*vn)*.7);
}
function step(r){
 const before=r.nodes.map(n=>[...n.p]);
 for(const n of r.nodes){
  const v=sub(n.p,n.o),l=len(v),cap=l>40?40/l:1;n.o=[...n.p];
  // in water: more drag and a slight upward pull, so bodies float
  const wet=Walk.inWater(n.p),keep=wet?.94:.995;
  n.p=n.p.map((x,i)=>x+v[i]*keep*cap);n.p[2]-=GRAV*STEP*STEP*(wet?-.15:1);
 }
 for(let it=0;it<10;it++)for(const [a,b,min,max] of r.links){
  const A=r.nodes[a].p,B=r.nodes[b].p,d=sub(B,A),l=len(d)||1e-6,want=l<min?min:l>max?max:l;if(want===l)continue;
  const k=(l-want)/l*.5;for(let i=0;i<3;i++){A[i]+=d[i]*k;B[i]-=d[i]*k;}
 }
 let moved=0;
 r.nodes.forEach((n,i)=>{collide(n,before[i]);moved=Math.max(moved,dist(n.p,before[i]));});
 r.still=moved<.12?r.still+STEP:0;
}
function update(r,dt){
 r.age+=dt;if(r.still>1)return;
 r.acc=Math.min(r.acc+dt,STEP*4);while(r.acc>=STEP){step(r);r.acc-=STEP;}
}
// skinning matrices for drawing (vertices come out in world space)
function matrices(r){
 const rot=r.nodes.map(()=>null);
 r.nodes.forEach((n,i)=>{
  const k=n.kids;let R=null;
  if(k.length>1){
   const d0=sub(r.nodes[k[0]].rest,n.rest);
   for(let j=1;j<k.length&&!R;j++){const d1=sub(r.nodes[k[j]].rest,n.rest);
    if(len(cross(unit(d0),unit(d1)))>.25)R=basisRot(basis(d0,d1),basis(sub(r.nodes[k[0]].p,n.p),sub(r.nodes[k[j]].p,n.p)));}
  }
  if(!R&&k.length)R=between(sub(r.nodes[k[0]].rest,n.rest),sub(r.nodes[k[0]].p,n.p));
  if(!R)R=n.up>=0?between(sub(n.rest,r.nodes[n.up].rest),sub(n.p,r.nodes[n.up].p)):[1,0,0,0,1,0,0,0,1];
  rot[i]=R;
 });
 return r.m.bones.map((b,k)=>{
  const i=r.nodeOf[k],n=r.nodes[i],R=rot[i],W=r.world[k],o=[W[3]-n.rest[0],W[7]-n.rest[1],W[11]-n.rest[2]],M=[];
  for(let row=0;row<3;row++){const a=R[row*3],c=R[row*3+1],d=R[row*3+2];
   for(let col=0;col<3;col++)M.push(a*W[col]+c*W[4+col]+d*W[8+col]);
   M.push(a*o[0]+c*o[1]+d*o[2]+n.p[row]);}
  return Crowbar.mul(M,b.bind);
 });
}
return {create,update,impulse,matrices};
})();
