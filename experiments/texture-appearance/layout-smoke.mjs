import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const screenshots='owner-layout-screenshots';fs.mkdirSync(screenshots,{recursive:true});
try {
 for(const [width,height] of [[1440,900],[1280,720],[1024,768],[412,850],[360,740],[891,411],[740,360],[640,360]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<950,isMobile:width<950});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/app/');
  await page.locator('[data-id="surf-mantine"]').waitFor({timeout:30000});
  const compact=width<=900||height<=540&&width>height;
  async function checkLayout(regional=false){
   const metrics=await page.evaluate(regional=>{
    const rect=sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,scroll:el.scrollHeight,client:el.clientHeight};};
    const content=rect(regional?'.regional-content':'.content'),panel=rect(regional?'#regionalBody':'#panel');
    return {content,panel,win:{w:innerWidth,h:innerHeight},doc:document.documentElement.scrollWidth,top:rect('.top')};
   },regional);
   assert.ok(metrics.doc<=width+2,JSON.stringify(metrics));
   assert.ok(metrics.content.y>=0&&metrics.content.y+metrics.content.h<=height+2,JSON.stringify(metrics));
   assert.ok(metrics.panel.h>=Math.min(110,height*.28),JSON.stringify(metrics));
   if(compact)assert.ok(metrics.content.w>=width*.95,JSON.stringify(metrics));
   console.log('layout',width,height,regional?'regional':'BW',JSON.stringify(metrics));
  }
  await page.screenshot({path:screenshots+'/'+width+'x'+height+'-surf.png'});
  await checkLayout();
  if(compact){
   await page.locator('#workspaceToggle').click();
   await page.locator('#romSidebar').waitFor({state:'visible'});
   assert.equal(await page.locator('#workspaceToggle').getAttribute('aria-expanded'),'true');
   await page.screenshot({path:screenshots+'/'+width+'x'+height+'-workspace.png'});
   await page.locator('#workspaceToggle').click();
   await page.locator('#romSidebar').waitFor({state:'hidden'});
   assert.equal(await page.locator('.app>.content').evaluate(el=>el.inert),false);
  }
  await page.locator('[data-tab="overview"]').click();
  await page.locator('[data-overview-tab="surf"]').click();
  await page.locator('[data-grid-density]').selectOption('2');
  assert.equal(await page.locator('#panel .grid').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  await page.locator('[data-grid-density]').selectOption('auto');
  await page.locator('.advanced-filters summary').click();
  await page.locator('[data-filter="activity"]').waitFor({state:'visible'});
  await page.locator('.advanced-filters summary').click();
  await page.locator('[data-tab="battle"]').click();
  await page.locator('#panel').waitFor({state:'visible'});await checkLayout();
  await page.screenshot({path:screenshots+'/'+width+'x'+height+'-battle.png'});
  const family=page.locator('#regionalLibrary');
  const value=await family.locator('option').evaluateAll(options=>options.find(o=>o.value==='firered')?.value);
  if(value){
   await family.selectOption(value);
   await page.locator('#regionalBody').waitFor({state:'visible'});
   await checkLayout(true);
   if(compact){await page.locator('#workspaceToggle').click();await page.locator('#regionalSidebar').waitFor({state:'visible'});await page.locator('#workspaceToggle').click();await page.locator('#regionalSidebar').waitFor({state:'hidden'});}
   await page.screenshot({path:screenshots+'/'+width+'x'+height+'-regional.png'});
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 // Rotation, in the same page, must never reset the current category or queue.
 const page=await browser.newPage({viewport:{width:412,height:850}});
 await page.goto('http://127.0.0.1:8765/app/');
 await page.locator('[data-id="surf-mantine"]').waitFor();
 await page.locator('[data-id="surf-mantine"]').click({position:{x:12,y:12}});
 await page.waitForFunction(()=>window.__studio?.picks.items.surf==='surf-mantine');
 await page.setViewportSize({width:891,height:411});
 assert.equal(await page.evaluate(()=>window.__studio.picks.items.surf),'surf-mantine');
 assert.ok((await page.locator('.content').boundingBox()).width>850);
 await page.setViewportSize({width:412,height:850});
 assert.equal(await page.evaluate(()=>window.__studio.picks.items.surf),'surf-mantine');
 await page.close();
}finally{await browser.close();}
