import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildFromTemplate} from '../app/core/bgtemplate.js';
import {inspectTextures} from '../app/core/nitro/texture-edit.js';
import {imageFit} from '../app/core/image-fit.js';
const get=id=>new Uint8Array(readFileSync(new URL('../app/library/files/'+id+'.nsbmd',import.meta.url)));
test('crop / contain / stretch preserve chosen geometry',()=>{
 assert.deepEqual(imageFit(200,100,100,100),{x:-50,y:0,w:200,h:100});
 assert.deepEqual(imageFit(200,100,100,100,{mode:'contain'}),{x:0,y:25,w:100,h:50});
 assert.deepEqual(imageFit(200,100,100,100,{mode:'stretch'}),{x:0,y:0,w:100,h:100});
 assert.throws(()=>imageFit(0,100,100,100));
});
test('partial With Floor edit preserves original 2bpp floor pixels and palette',()=>{
 const base=get('cb0f4a913ceb145f'),p=inspectTextures(base);
 const rgba=new Uint8Array(64*32*4).fill(255);
 const next=buildFromTemplate(base,{'_024_png':{width:64,height:32,rgba,colors:16}}),q=inspectTextures(next);
 const a=p.textures.find(t=>t.name==='cs1_png'),b=q.textures.find(t=>t.name==='cs1_png');
 assert.equal(b.format,2);assert.equal(b.bytes,a.bytes);
 assert.deepEqual(next.slice(q.texData+b.offset,q.texData+b.offset+b.bytes),base.slice(p.texData+a.offset,p.texData+a.offset+a.bytes));
 const ap=p.palettes.find(t=>t.name==='cs1_png'),bp=q.palettes.find(t=>t.name==='cs1_png');
 assert.deepEqual(next.slice(q.palData+bp.offset,q.palData+bp.offset+8),base.slice(p.palData+ap.offset,p.palData+ap.offset+8));
 assert.deepEqual(next.slice(q.m,q.mdlEnd),base.slice(p.m,p.mdlEnd));
});
test('full-size floorless 1MiB physical texture convention preserved',()=>{
 const base=get('526a6091ddc59498');
 const rgba=new Uint8Array(1024*1024*4).fill(255);
 const next=buildFromTemplate(base,{'_11_png':{width:1024,height:1024,rgba,colors:256}}),q=inspectTextures(next);
 assert.equal(q.declaredTextureSize,0);assert.equal(q.physicalTextureSize,1048576);
});
