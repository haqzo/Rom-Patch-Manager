// View-only geometry transforms. No ROM/member bytes are modified.
// A native group relationship does NOT establish original camera/placement.
const requireThat=(ok,message)=>{if(!ok)throw new Error(message);};
export function meshBounds(mesh){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let n=0;
 for(const b of mesh.batches){requireThat(b.positions.length%3===0,'Invalid positions');for(let i=0;i<b.positions.length;i+=3){for(let k=0;k<3;k++){const x=b.positions[i+k];requireThat(Number.isFinite(x),'Non-finite vertex');min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x);}n++;}}
 requireThat(n>0,'No drawable geometry');return {min,max};
}
export function faceCamera(box){
 const d=box.max.map((x,k)=>Math.max(0,x-box.min[k]));
 // For an almost planar model, look along the thin axis. Otherwise use orbit.
 const i=d.indexOf(Math.min(...d)),span=Math.max(...d);
 return span>0&&d[i]<span*.12?i===0?{yaw:Math.PI/2,pitch:0}:i===1?{yaw:0,pitch:1.45}:{yaw:0,pitch:0}:{yaw:.6,pitch:.3};
}
export function platformTransforms(mesh,{diameter=44,player=[-23,.15,-43],enemy=[23,.15,-112]}={}){
 const {min,max}=meshBounds(mesh),width=Math.max(max[0]-min[0],max[2]-min[2]);requireThat(width>1e-6&&Number.isFinite(diameter)&&diameter>0,'Invalid horizontal platform extent');
 const scale=diameter/width,origin=[(min[0]+max[0])/2,min[1],(min[2]+max[2])/2];
 return [player,enemy].map(target=>({scale,offset:target.map((x,k)=>x-origin[k]*scale)}));
}
export function transformBatch(batch,offsetMaterial,transform){
 requireThat(Number.isInteger(batch.material)&&batch.material>=0,'Invalid material index');
 const next={...batch,material:batch.material+offsetMaterial};
 if(!transform)return next;
 const {scale,offset}=transform;requireThat(scale>0&&Number.isFinite(scale)&&offset.length===3&&offset.every(Number.isFinite),'Invalid preview transform');
 const pos=new Float32Array(batch.positions.length);for(let i=0;i<pos.length;i++)pos[i]=batch.positions[i]*scale+offset[i%3];next.positions=pos;
 if(batch.billboard){requireThat(batch.billboard.length===pos.length/3*10,'Invalid billboard stride');const bb=new Float32Array(batch.billboard);for(let i=0;i<bb.length;i+=10)if(bb[i]>.5){for(let k=0;k<3;k++){bb[i+1+k]=bb[i+1+k]*scale+offset[k];bb[i+4+k]*=scale;}}next.billboard=bb;}
 return next;
}
// Namespacing avoids texture-name collisions when two native models use the same local name.
export function namespaceParts(parts){
 const materials=[],textures=new Map(),entries=[];
 for(const [i,p] of parts.entries()){
  const start=materials.length,prefix=`${i}:`;
  for(const [name,value] of p.loaded.textures)textures.set(prefix+name,value);
  for(const m of p.loaded.model.materials)materials.push({...m,texture:m.texture?prefix+m.texture:m.texture});
  entries.push({...p,materialOffset:start,materialCount:p.loaded.model.materials.length});
 }
 return {materials,textures,entries};
}
export function combineMeshes(entries,frame,meshAt){
 const batches=[];let triangles=0,hiddenSkipped=0,billboardPolygons=0,vertices=0;
 for(const e of entries){const f=e.loaded.anim?.frames||0,m=meshAt(e.loaded,f?((frame%f)+f)%f:0);for(const b of m.batches){requireThat(b.material<e.materialCount,'Material outside source model');vertices+=b.positions.length/3;requireThat(vertices<=1500000,'Combined preview too large');batches.push(transformBatch(b,e.materialOffset,e.transform));}triangles+=m.triangles||0;hiddenSkipped+=m.hiddenSkipped||0;billboardPolygons+=m.billboardPolygons||0;}
 const bounds=meshBounds({batches});return {batches,...bounds,triangles,hiddenSkipped,billboardPolygons};
}
export function textureNeeds(loaded){
 const by=new Map();for(const m of loaded.model.materials){if(!m.texture||loaded.textures.has(m.texture))continue;if(!by.has(m.texture))by.set(m.texture,new Set());by.get(m.texture).add(m.palette||'');}
 return [...by].map(([name,palettes])=>({name,palettes:[...palettes]}));
}
export function textureMatches(needs,pack){
 const pairs=[],unresolved=[];
 for(const n of needs){const tx=pack.textures.find(x=>x.name===n.name);if(!tx){unresolved.push({name:n.name,reason:'texture'});continue;}
  if(tx.format===7){pairs.push({name:n.name,texture:tx,palette:null});continue;}
  // An exact material binding is required. Never pick an arbitrary palette.
  const pal=n.palettes.length===1&&n.palettes[0]?pack.palettes.find(x=>x.name===n.palettes[0]):null;
  if(!pal){unresolved.push({name:n.name,reason:'palette'});continue;}
  pairs.push({name:n.name,texture:tx,palette:pal});
 }
 return {pairs,unresolved};
}
export function rankPacks(needs,packs){return packs.map(p=>({member:p.member,...textureMatches(needs,p)})).filter(p=>p.pairs.length>0).sort((a,b)=>b.pairs.length-a.pairs.length||a.member-b.member);}

/** Static posed geometry for billboard debugging. Original vertices, UVs and materials stay intact. */
export function fixedBillboardMesh(mesh){return {...mesh,batches:mesh.batches.map(b=>b.billboard?{...b,billboard:null}:b)};}

/** View-only inspection pose for the verified BW HM band. Keep original rest state available. */
export function hmInspectionPose(model){
 const changes=[];
 if(model.name!=='poke_ci2')return {model,changes};
 const objects=model.objects.map((o,i)=>{
  if(o.name!=='obi_pCube1'||o.s?.length!==3||o.s[1]!==0||!o.s.every(Number.isFinite)||o.s[0]===0||o.s[2]===0)return o;
  const s=o.s.slice();s[1]=1;changes.push({node:i,name:o.name,axis:'Y',before:0,after:1});
  return {...o,s};
 });
 return {model:changes.length?{...model,objects}:model,changes};
}
/** Only bird body and trainer; effect geometry remains available in all-components mode. */
export function flySubjectMesh(mesh,materials){
 const bodies=new Set(materials.flatMap((m,i)=>/^(bird02_bird_a|hero1)$/.test(m.name||'')?[i]:[]));
 if(!bodies.size)return null;
 const batches=mesh.batches.filter(b=>bodies.has(b.material)&&b.positions.length);
 if(!batches.length)return null;
 const triangles=batches.reduce((n,b)=>n+b.positions.length/9,0);
 return {...mesh,batches,...meshBounds({batches}),triangles};
}
/** Horizontal support height under a point (view-only). Reject near-vertical faces. */
export function groundHeightAt(batches,x,z){
 let best=-Infinity;
 for(const b of batches)for(let i=0;i+8<b.positions.length;i+=9){
  const p=b.positions,ax=p[i],ay=p[i+1],az=p[i+2],bx=p[i+3]-ax,by=p[i+4]-ay,bz=p[i+5]-az,cx=p[i+6]-ax,cy=p[i+7]-ay,cz=p[i+8]-az;
  const den=bx*cz-bz*cx,nx=by*cz-bz*cy,nz=bx*cy-by*cx;
  if(Math.abs(den)<1e-8||Math.abs(den)<Math.hypot(nx,den,nz)*.55)continue;
  const dx=x-ax,dz=z-az,u=(dx*cz-dz*cx)/den,v=(bx*dz-bz*dx)/den;
  if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)best=Math.max(best,ay+u*by+v*cy);
 }
 return Number.isFinite(best)?best:null;
}
/** Normalize the actual background footprint into the existing scene camera's coordinate space. */
export function battlePreviewLayout(backgroundMesh,materials,platformMesh){
 const bb=meshBounds(backgroundMesh),sx=bb.max[0]-bb.min[0],sz=bb.max[2]-bb.min[2];
 const cx=(bb.min[0]+bb.max[0])/2,cz=(bb.min[2]+bb.max[2])/2;
 requireThat(sx>1e-4&&sz>1e-4,'Battle background has no horizontal footprint');
 const scale=152/Math.max(sx,sz);
 const floorIds=new Set(materials.flatMap((m,i)=>/batt_(field|floor|ground)/i.test(m.name||'')?[i]:[]));
 const preferred=backgroundMesh.batches.filter(b=>floorIds.has(b.material));
 const floor=preferred.length?preferred:backgroundMesh.batches;
 const baseY=groundHeightAt(floor,cx,cz)??bb.min[1];
 const background={scale,offset:[-cx*scale,-baseY*scale,-74-cz*scale]};
 const width=sx*scale,depth=sz*scale,diameter=Math.min(40,width*.29,depth*.29);
 const dx=Math.min(23,width*.17),dz=Math.min(31,depth*.20);
 const targets=[[-dx,.20,-74+dz],[dx,.20,-74-dz]];
 for(const p of targets){
  const heights=[];for(const [ox,oz] of [[0,0],[.38,0],[-.38,0],[0,.38],[0,-.38]]){
   const x=(p[0]+ox*diameter-background.offset[0])/scale,z=(p[2]+oz*diameter-background.offset[2])/scale;
   const y=groundHeightAt(floor,x,z);if(y!==null)heights.push(y*scale+background.offset[1]);
  }
  if(heights.length)p[1]=Math.max(...heights)+.20;
 }
 return {background,platforms:platformTransforms(platformMesh,{diameter,player:targets[0],enemy:targets[1]}),targets,diameter};
}

/** Conservative object-view framing for animated subjects. The upstream viewer
 * uses a 0.6-radian vertical FOV and distance = 1.45 * box span / zoom.
 * Bound camera-facing billboards by their anchor/local-radius, then fit a
 * sphere to all subject vertices with 20% angular padding. The native pose,
 * materials, texture data and geometry are never changed. */
export function flyFramingBox(mesh){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 const points=[];
 for(const b of mesh.batches)for(let i=0;i<b.positions.length;i+=3){
  const j=i/3*10,bb=b.billboard;
  const billboard=bb&&bb[j]>.5;
  const p=billboard?[bb[j+1],bb[j+2],bb[j+3]]:[b.positions[i],b.positions[i+1],b.positions[i+2]];
  const r=billboard?Math.hypot(bb[j+4],bb[j+5],bb[j+6]):0;
  requireThat(p.every(Number.isFinite)&&Number.isFinite(r),'Non-finite subject vertex');
  points.push([p,r]);for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]-r);max[k]=Math.max(max[k],p[k]+r);}
 }
 requireThat(points.length>0,'No subject geometry');
 const center=min.map((x,k)=>(x+max[k])/2);
 const radius=points.reduce((best,[p,r])=>Math.max(best,Math.hypot(...p.map((x,k)=>x-center[k]))+r),0);
 const half=Math.max(1e-3,radius/(2*1.45*Math.sin(.24)));
 return {min:center.map(x=>x-half),max:center.map(x=>x+half)};
}
