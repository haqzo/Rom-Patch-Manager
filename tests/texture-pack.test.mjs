import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extractTextureBlock,applyTextureBlock} from '../app/core/nitro/texture-edit.js';
const get=path=>new Uint8Array(readFileSync(new URL('../app/'+path,import.meta.url)));
test('published Mantine texture block reconstructs the existing library model exactly',()=>{
 const base=get('library/files/e86720f58761a369.nsbmd'),variant=get('library/files/79aee12083c38216.nsbmd'),block=get('appearance/mantine-shiny.tex0');
 assert.deepEqual(extractTextureBlock(base,variant),block);
 assert.deepEqual(applyTextureBlock(base,block),variant);
 assert.ok(block.length<variant.length);
 assert.throws(()=>applyTextureBlock(base,block.slice(1)));
});
