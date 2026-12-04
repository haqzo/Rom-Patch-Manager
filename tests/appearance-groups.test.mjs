import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appearanceGroups,groupedSurfItems,textureBase,validateAppearanceGroups,DEFAULT_APPEARANCES} from '../app/core/appearance-groups.js';
const lib=JSON.parse(readFileSync(new URL('../app/library/library.json',import.meta.url)));
test('grouped appearances keep existing IDs and distinguish geometry variants',()=>{
 const items=lib.items.filter(x=>x.cat==='surf');
 assert.equal(appearanceGroups(lib).length,2);
 const cards=groupedSurfItems(lib,items,'surf-mantine-shiny',{'surf-kyogre':'surf-kyogre-big'});
 assert.equal(cards.length,items.length-2);
 assert.ok(cards.some(x=>x.id==='surf-mantine-shiny'));
 assert.ok(cards.some(x=>x.id==='surf-kyogre-big'));
 assert.equal(textureBase(lib,'surf-mantine-shiny').id,'surf-mantine');
 assert.equal(textureBase(lib,'surf-kyogre-big'),null);
 assert.throws(()=>validateAppearanceGroups(lib,[...DEFAULT_APPEARANCES,DEFAULT_APPEARANCES[0]]));
});
