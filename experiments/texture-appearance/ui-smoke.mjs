import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
 for(const viewport of [{width:1280,height:800},{width:412,height:850}]){
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/app/');
  await page.locator('[data-id="surf-mantine"]').waitFor({timeout:30000});
  assert.equal(await page.locator('[data-id="surf-mantine-shiny"]').count(),0);
  await page.locator('[data-appearance-form="surf-mantine-shiny"]').click();
  await page.locator('[data-id="surf-mantine-shiny"]').waitFor();
  await page.locator('[data-id="surf-mantine-shiny"]').click({position:{x:12,y:12}});
  await page.waitForFunction(()=>document.querySelector('#changeList')?.textContent.includes('Shiny Mantine'),null,{timeout:30000});
  await page.locator('[data-appearance-form="surf-kyogre-big"]').click();
  await page.locator('[data-id="surf-kyogre-big"]').waitFor();
  await page.evaluate(()=>document.querySelector('[data-tab="fly"]').click());
  await page.locator('#hideWind').check();
  await page.waitForFunction(()=>document.querySelector('#changeList')?.textContent.includes('Hide Wind Effect'));
  assert.deepEqual(errors,[]);
  console.log('Owner UI smoke passed:',viewport.width,viewport.height);
  await page.close();
 }
} finally {await browser.close();}
