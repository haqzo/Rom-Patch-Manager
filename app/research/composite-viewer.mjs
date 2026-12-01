import {ModelViewer,meshAt,robustBox} from '../viewer.js';
import {combineMeshes,namespaceParts,platformTransforms,meshBounds,faceCamera,fixedBillboardMesh,hmInspectionPose,flySubjectMesh,battlePreviewLayout,flyFramingBox} from './preview-plan.mjs';
// Renderer adapter only; upstream viewer, original parsers, and materials are reused.
export class CompositeViewer extends ModelViewer {
 showParts(parts,{kind='object',focusRole=null,flyMode=null}={}){
  if(!parts.length)throw Error('No preview components');this.pause();
  const namespaced=namespaceParts(parts);this.entries=namespaced.entries;this.totalFrames=Math.max(0,...parts.map(p=>p.loaded.anim?.frames||0));this.focusRole=focusRole;this.flyMode=flyMode;this.followSubject=!!flyMode;this.subjectBox=null;
  const first=parts.find(p=>p.role===focusRole)||parts[0];
  // Use the original texture upload and draw implementation, then namespace every component.
  super.show({...first.loaded,textures:new Map([...first.loaded.textures,...namespaced.textures])},kind);
  const firstBox=this.box;this.loaded={...first.loaded,model:{...first.loaded.model,materials:namespaced.materials},textures:namespaced.textures};
  // Body-only framing is computed from the current posed bird/trainer, never the giant effect polygons.
  this.setFrame(0);this.box=this.subjectBox||(focusRole?firstBox:robustBox(this.mesh));this.defaultKind=kind;this.defaultBox=this.box;this.resetCamera();this.draw();
 }
 get frames(){return this.totalFrames||0;}
 sourceMesh(loaded,f){const m=meshAt(loaded,f);if(this.flyMode==='subject'){const e=this.entries.find(p=>p.loaded===loaded);if(e?.role===this.focusRole)return flySubjectMesh(m,loaded.model.materials)||m;}return m;}
 setFrame(f){if(!this.entries?.length)return;const n=this.frames;this.frame=n?((Math.floor(f)%n)+n)%n:0;
  this.mesh=combineMeshes(this.entries,this.frame,(loaded,f)=>this.sourceMesh(loaded,f));
  if(this.flyMode){const e=this.entries.find(p=>p.role===this.focusRole);if(e){const body=flySubjectMesh(meshAt(e.loaded,this.frame%(e.loaded.anim?.frames||1)),e.loaded.model.materials);if(body){const box=flyFramingBox(body);if(Math.max(...box.max.map((x,i)=>x-box.min[i]))>1e-4){this.subjectBox=box;if(this.followSubject)this.box=this.subjectBox;}this.canvas.dataset.subjectMaterials='bird02_bird_a,hero1';}else delete this.canvas.dataset.subjectMaterials;}}
  this.draw();
 }
 fit(){this.followSubject=false;super.fit();}
 fitSubject(){if(this.flyMode&&this.subjectBox){this.followSubject=true;this.box=this.subjectBox;this.draw();return;}const x=this.entries?.find(p=>p.role===this.focusRole);if(x){this.box=robustBox(meshAt(x.loaded,this.frame%(x.loaded.anim?.frames||1)));this.draw();}else this.fit();}
 auditRolePixels(){const original=this.mesh,gl=this.gl;const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;const full=new Uint8Array(w*h*4),other=new Uint8Array(w*h*4),result={w,h};this.draw();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,full);if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return {...result,error:'WebGL pixel read failed'};
  try{for(const e of this.entries.filter(x=>['player','enemy'].includes(x.role))){this.mesh={...original,batches:original.batches.filter(b=>b.material<e.materialOffset||b.material>=e.materialOffset+e.materialCount)};this.draw();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,other);if(gl.getError()!==gl.NO_ERROR)return {...result,error:'WebGL role pixel read failed'};let count=0;for(let i=0;i<full.length;i+=4)if(Math.max(Math.abs(full[i]-other[i]),Math.abs(full[i+1]-other[i+1]),Math.abs(full[i+2]-other[i+2]))>10)count++;result[e.role]=count;}}
  finally{this.mesh=original;this.draw();}return result;
 }
}
export function arrangeBattle(background,platform,mode='arranged'){
 const parts=background?[{role:'background',loaded:background}]:[];
 if(mode==='native')parts.push({role:'platform',loaded:platform});
 else {const pm=meshAt(platform,0);let transforms=platformTransforms(pm);if(background){const plan=battlePreviewLayout(meshAt(background,0),background.model.materials,pm);parts[0].transform=plan.background;transforms=plan.platforms;}for(const [i,transform] of transforms.entries())parts.push({role:i?'enemy':'player',loaded:platform,transform});}
 return parts;
}
export function setView(v,mode){
 if(mode==='fit'){if(v.kind==='scene'){v.kind='object';v.resetCamera();}v.fit();return;}if(mode==='subject'){v.fitSubject?.();return;}
 if(mode==='reset'){if(v.defaultKind)v.kind=v.defaultKind;if(v.defaultBox)v.box=v.defaultBox;v.resetCamera();if(v.flyMode)v.fitSubject();else v.draw();return;}
 if(mode==='face'){const box=meshBounds(v.mesh);v.box=box;Object.assign(v.cam,faceCamera(box),{zoom:.9});}
 else if(mode==='reverse'){v.cam.yaw+=Math.PI;}
 else if(mode==='top'){v.cam.pitch=1.45;v.cam.yaw=0;}
 else if(mode==='front'){v.cam.pitch=0;v.cam.yaw=0;}
 else if(mode==='side'){v.cam.pitch=0;v.cam.yaw=Math.PI/2;}
 else return;v.draw();
}

export function visibleSamples(viewer){
 const gl=viewer.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;if(w<2||h<2||gl.isContextLost())return 0;
 const data=new Uint8Array(w*h*4),bg=viewer.bg.map(x=>Math.round(x*255));gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);if(gl.getError()!==gl.NO_ERROR)return 0;
 let count=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>0&&Math.max(Math.abs(data[i]-bg[0]),Math.abs(data[i+1]-bg[1]),Math.abs(data[i+2]-bg[2]))>10)count++;
 return count;
}
export function autoOrientFlat(v){
 // The native HM band uses an SBC billboard. If native projection fails, show the
 // original posed geometry as an explicitly labelled static diagnostic, never a fake texture/card.
 const source=v.hmSourceLoaded??v.loaded;v.hmSourceLoaded=source;
 const inspection=hmInspectionPose(source.model),pose=v.hmPoseMode==='original'?source.model:inspection.model;
 const model=v.hmTwoSided?{...pose,materials:pose.materials.map(m=>({...m,renderFront:true,renderBack:true}))}:pose;
 v.show({...source,model},'object');const original=v.mesh;
 v.canvas.dataset.hmPose=v.hmPoseMode==='original'?'original':inspection.changes.length?'inspection':'native';
 const options=[['native',original]];if(original.batches.some(b=>b.billboard))options.push(['fixed-geometry',fixedBillboardMesh(original)]);
 const attempts=[];let best=null;
 for(const [mode,mesh] of options){v.mesh=mesh;v.kind='object';v.box=meshBounds(mesh);
  const face=faceCamera(v.box),presets=[face,{yaw:0,pitch:0},{yaw:Math.PI,pitch:0},{yaw:Math.PI/2,pitch:0},{yaw:-Math.PI/2,pitch:0},{yaw:0,pitch:1.45},{yaw:0,pitch:-1.45}];
  for(const cam of presets){Object.assign(v.cam,cam,{zoom:.9});v.draw();const score=visibleSamples(v);attempts.push({mode,...cam,score});if(!best||score>best.score)best={mode,mesh,cam:{...v.cam},score};if(score>=Math.max(32,v.gl.drawingBufferWidth*v.gl.drawingBufferHeight*.001))break;}
  if(best?.score>=Math.max(32,v.gl.drawingBufferWidth*v.gl.drawingBufferHeight*.001))break;
 }
 if(!best)throw Error('No HM preview candidates');v.mesh=best.mesh;v.box=meshBounds(best.mesh);Object.assign(v.cam,best.cam);v.draw();
 const score=visibleSamples(v);v.canvas.dataset.hmProjection=best.mode;v.canvas.dataset.hmDiagnostics=JSON.stringify({attempts,triangles:original.triangles,billboardPolygons:original.billboardPolygons,hiddenSkipped:original.hiddenSkipped,textureCount:v.loaded.textures.size,materials:v.loaded.model.materials.map(m=>({name:m.name,alpha:m.alpha,front:m.renderFront,back:m.renderBack,texture:m.texture})),pose:v.canvas.dataset.hmPose,inspectionChanges:inspection.changes,originalScale:source.model.objects.map(o=>({name:o.name,s:o.s})),contextLost:v.gl.isContextLost()});
 return score;
}
