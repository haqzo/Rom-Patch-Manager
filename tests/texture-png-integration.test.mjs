import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectTextures,hideWindTextures} from '../app/core/nitro/texture-edit.js';
import {applyTexturePack} from '../app/core/nitro/texture-pack.js';
const get=id=>new Uint8Array(readFileSync(new URL('../app/library/files/'+id+'.nsbmd',import.meta.url)));
test('all six pack model binaries accept exact-sized opaque indexed texture writes',()=>{
 for(const id of ['ea65f1d0e9d2b973','c7c401248fdf7bf8','2981d8d222a55867','7a1fc302d1d33e78','a31b3327f03000fe','08ba3192054a26a7']){
  const base=get(id),layout=inspectTextures(base);
  const textures=layout.textures.filter(t=>/^st[123]_png/.test(t.name)).map(t=>({...t,rgba:new Uint8Array(t.width*t.height*4).fill(255)}));
  assert.equal(textures.length,3);
  const next=applyTexturePack(base,{textures},inspectTextures);
  assert.equal(next.length,base.length);assert.deepEqual(next.slice(layout.m,layout.mdlEnd),base.slice(layout.m,layout.mdlEnd));
  if(id==='c7c401248fdf7bf8')assert.equal(hideWindTextures(next).targets.length,2);
  assert.throws(()=>applyTexturePack(base,{textures:[{...textures[0],width:8}]},inspectTextures));
 }
});
