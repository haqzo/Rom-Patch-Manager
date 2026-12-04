import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.goto('http://127.0.0.1:8765/app/');
 await page.locator('[data-appearance-form="surf-kyogre-shiny"]').click();
 const card=page.locator('[data-id="surf-kyogre-shiny"]');
 await card.locator('.thumb img').waitFor({timeout:30000});
 await card.click({position:{x:12,y:12}});
 await page.waitForFunction(()=>window.__studio?.changes.some(c=>c.item?.id==='surf-kyogre-shiny'),null,{timeout:30000});
 await page.locator('[data-tab="fly"]').click();
 await page.locator('[data-appearance-form="fly-legendary-shiny"]').click();
 await page.locator('[data-id="fly-legendary-shiny"] .thumb img').waitFor({timeout:30000});
 await page.locator('[data-id="fly-legendary-shiny"]').click({position:{x:12,y:12}});
 await page.waitForFunction(()=>window.__studio?.changes.some(c=>c.item?.id==='fly-legendary-shiny'),null,{timeout:30000});
 // Regression: once a group is selected, the appearance strip alone must
 // replace the queued item (not simply update the thumbnail or clear the pick).
 for (const [tab, normal, shiny] of [
  ['fly','fly-legendary','fly-legendary-shiny'],
  ['surf','surf-kyogre','surf-kyogre-shiny']
 ]) {
  await page.locator('[data-tab="'+tab+'"]').click();
  for (const [wanted, previous] of [[normal,shiny],[shiny,normal]]) {
   await page.locator('[data-appearance-form="'+wanted+'"]').click();
   await page.locator('[data-id="'+wanted+'"]').waitFor();
   await page.waitForFunction(({wanted,previous,tab})=>{
    const studio=window.__studio;
    return studio?.picks.items[tab]===wanted &&
      studio.changes.some(c=>c.item?.id===wanted) &&
      !studio.changes.some(c=>c.item?.id===previous);
   },{wanted,previous,tab},{timeout:30000});
  }
 }
 console.log('Appearance strip selection regression passed for Surf and Fly');
 // Exercise actual PNGs for both scene bindings using the same browser decoder.
 const result=await page.evaluate(async()=>{
  const {applyTexturePack}=await import('/app/core/nitro/texture-pack.js');
  const {inspectTextures}=await import('/app/core/nitro/texture-edit.js');
  const reg=await (await fetch('/app/appearance/textures.json')).json();
  const lib=window.__studio.lib,results=[];
  for(const b of reg.bindings){
   const item=lib.items.find(x=>x.id===b.of),scene=lib.battle.scenes.find(x=>x.id===b.of);
   const models=item?[...new Set(item.writes.filter(w=>w.file.endsWith('.nsbmd')).map(w=>w.file))]:[scene.model];
   const textures=[];
   for(const [name,asset] of Object.entries(b.map)){
    const bmp=await createImageBitmap(await(await fetch('/app/'+reg.sets[b.set].files[asset])).blob());
    const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const g=c.getContext('2d');g.drawImage(bmp,0,0);bmp.close();
    textures.push({name,width:c.width,height:c.height,rgba:g.getImageData(0,0,c.width,c.height).data});
   }
   for(const file of models){
    const base=new Uint8Array(await(await fetch('/app/library/files/'+file)).arrayBuffer());
    const next=applyTexturePack(base,{textures},inspectTextures);
    results.push({file,changed:next.some((v,i)=>v!==base[i]),size:next.length});
   }
  }
  return results;
 });
 assert.equal(result.length,6);assert.ok(result.every(x=>x.changed));console.log('Real PNG pack checks',result);
} finally {await browser.close();}
