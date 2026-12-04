import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const waitText=async(page,needle,want=true,timeout=30000)=>{
 const t0=Date.now();
 for(;;){
  const text=await page.locator('#changeList').textContent();
  if((text||'').includes(needle)===want) return;
  if(Date.now()-t0>timeout) throw new Error('changeList never '+(want?'showed ':'cleared ')+needle);
  await page.waitForTimeout(150);
 }
};
try {
 for(const viewport of [{width:1280,height:800},{width:412,height:850}]){
  const page=await browser.newPage({viewport,locale:'en-US'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/app/');
  await page.locator('[data-id="surf-mantine"]').waitFor({timeout:30000});
  assert.equal(await page.locator('[data-id="surf-mantine-shiny"]').count(),0);
  // Picking a form selects it right away; no second card click is needed.
  await page.locator('[data-appearance-form="surf-mantine-shiny"]').click();
  await page.locator('[data-id="surf-mantine-shiny"]').waitFor();
  await waitText(page,'Shiny Mantine');
  // Clicking the selected card clears it, and the form can select it back.
  await page.locator('[data-id="surf-mantine-shiny"]').click({position:{x:12,y:12}});
  await waitText(page,'Shiny Mantine',false);
  await page.locator('[data-appearance-form="surf-mantine-shiny"]').click();
  await waitText(page,'Shiny Mantine');
  await page.locator('[data-appearance-form="surf-kyogre-big"]').click();
  await page.locator('[data-id="surf-kyogre-big"]').waitFor();
  await page.evaluate(()=>document.querySelector('[data-tab="fly"]').click());
  await page.locator('#hideWind').check();
  await waitText(page,'Hide Wind Effect');
  assert.deepEqual(errors,[]);
  console.log('Owner UI smoke passed:',viewport.width,viewport.height);
  await page.close();
 }
} finally {await browser.close();}
