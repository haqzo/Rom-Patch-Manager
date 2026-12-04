import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectTextures,hideWindTextures,reconstructSameLayout,composeWind,verifyWind,FLY_MODELS,FLY_PATH} from '../app/core/nitro/texture-edit.js';
import {validateLoadout,mergePicks,emptyPicks,selectionSignature} from '../app/core/loadouts.js';
const get=id=>new Uint8Array(readFileSync(new URL('../app/library/files/'+id+'.nsbmd',import.meta.url)));
test('Mantine texture reconstruction matches published Shiny binary',()=>{
 const normal=get('e86720f58761a369'),shiny=get('79aee12083c38216');
 assert.deepEqual(reconstructSameLayout(normal,shiny),shiny);
 assert.throws(()=>reconstructSameLayout(normal,get('4fd5e8a51de8e6f8')));
});
test('five Fly binaries preserve every byte outside exact effect texture ranges',()=>{
 for(const id of ['97982c8c00287548','d9d6fc5187c9720b','c7c401248fdf7bf8','2981d8d222a55867','7a1fc302d1d33e78']){
  const b=get(id),p=inspectTextures(b),r=hideWindTextures(b);
  assert.equal(r.targets.length,2);
  assert.equal(r.changed,548);
  assert.deepEqual(hideWindTextures(r.out).out,r.out);
  assert.deepEqual(b.slice(p.m,p.mdlEnd),r.out.slice(p.m,p.mdlEnd));
 }
 assert.throws(()=>hideWindTextures(get('a9306785ca53888f')),/Shared texture ranges/);
 assert.throws(()=>hideWindTextures(new Uint8Array(24)));
});
test('compose with final Fly models, not animations or source',()=>{
 const stock=get('97982c8c00287548'),custom=get('c7c401248fdf7bf8'),anim=new Uint8Array([1,2,3]);
 const changes=[{key:'item:custom',kind:'item',item:{id:'custom'},writes:[{path:FLY_PATH,member:58,data:custom},{path:FLY_PATH,member:60,data:anim}]}];
 const out=composeWind(changes,()=>stock);
 assert.equal(out[1].writes.length,4);assert.equal(out[1].expected.length,5);
 assert.equal(out[0].writes[1].data,anim);assert.equal(changes[0].writes[0].data,custom);
 assert.deepEqual(out[0].writes[0].data,hideWindTextures(custom).out);
 const writes=new Map(out.flatMap(c=>c.writes).map(w=>[w.member,w.data]));
 verifyWind(out,(_,m)=>writes.get(m));
 assert.throws(()=>verifyWind(out,()=>stock));
 assert.throws(()=>composeWind([{writes:[{path:FLY_PATH,member:null,data:stock}]}],()=>stock),/whole Fly archive/);
});
test('optional wind selection preserves old loadout structure',()=>{
 const picks=emptyPicks(),stamp='2026-12-03T00:00:00.000Z';
 const record={schema:'rpm-loadout',schemaVersion:1,id:'a',name:'test',family:'bw',description:'',createdAt:stamp,updatedAt:stamp,picks};
 assert.deepEqual(validateLoadout(record),record);
 const withWind={...picks,effects:{hideWind:true}};
 assert.deepEqual(validateLoadout({...record,picks:withWind}).picks,withWind);
 assert.equal(mergePicks(picks,withWind).effects.hideWind,true);
 assert.notEqual(selectionSignature({family:'bw',picks}),selectionSignature({family:'bw',picks:withWind}));
 assert.throws(()=>validateLoadout({...record,family:'firered',picks:withWind}));
});
