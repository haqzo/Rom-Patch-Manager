const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.RPM_LOCAL_QA_URL || 'http://127.0.0.1:8766';

async function main() {
  assert.ok(process.env.RPM_QA_INVITE && process.env.ROM_EN && process.env.ROM_FR);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    page.setDefaultTimeout(30000);
    await page.route('https://api.github.com/**', route => {
      const target = new URL(route.request().url()).pathname;
      if (target === '/user') return route.fulfill({ json:{ login:'haqzo' } });
      if (target === '/repos/haqzo/Rom-Patch-Manager') return route.fulfill({ json:{ permissions:{ push:true } } });
      return route.abort();
    });
    await page.addInitScript(() => sessionStorage.setItem('rpm-gh-token','synthetic-test-token'));
    const status = async () => (await page.request.get(url + '/__rpm/status')).json();
    const open = async file => {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#regionalOpen:visible, #romDrop:visible, #changeRom:visible, #rPick:visible').first().click()]);
      await picker.setFiles(file);
      await page.locator('#regionalClose:not(:disabled)').waitFor();
    };
    const exportTo = async (id, cancel = false) => {
      await page.locator('#' + id).click();
      const dialog = page.locator('dialog.feature-dialog[open]');
      if (cancel) await dialog.locator('[data-cancel]').click();
      else {
        const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), dialog.locator('[type=submit]').click()]);
        await file.delete();
      }
    };
    const waitCount = async (format, expected) => {
      await page.waitForFunction(async ([format, expected]) => {
        const json = await (await fetch('/__rpm/status')).json();
        return json.verified?.formats[format]?.download === expected;
      }, [format, expected]);
    };
    await page.goto(url + '/?local-service-test');
    assert.equal(await page.locator('#devEntry').isVisible(), false);
    assert.equal((await page.request.get(url + '/research/explorer.html')).status(), 403);
    const form = page.locator('#localService');
    await form.locator('[name=invite]').fill('invalid');
    await form.locator('[type=submit]').click();
    await form.getByText('The local invite is invalid or expired.').waitFor();
    await form.locator('[name=invite]').fill(process.env.RPM_QA_INVITE);
    await form.locator('[type=submit]').click();
    await page.locator('#localHandoff').waitFor();
    await page.locator('[data-simulate=bps]').click();
    await form.getByText(/Synthetic: BPS 1/).waitFor();
    assert.equal((await status()).verified.formats.bps.download, 0);
    await page.locator('#aboutClose').click();
    await open(process.env.ROM_EN);
    await page.locator('[data-id=surf-transparent] .meta').click();
    await exportTo('saveNds');
    assert.equal((await status()).verified.formats.nds.download, 0);
    await page.locator('#aboutBtn').click();
    await page.locator('#localHandoff').check();
    await page.locator('#aboutClose').click();
    await exportTo('saveNds', true);
    assert.equal((await status()).verified.formats.nds.download, 0);
    await exportTo('saveNds');
    await waitCount('nds', 1);
    await exportTo('saveBps');
    await waitCount('bps', 1);
    await open(process.env.ROM_FR);
    await page.locator('[data-id=lapras-2d] .meta').click();
    await exportTo('rSave');
    await waitCount('gba', 1);
    const actual = await status();
    assert.deepEqual(actual.verified.assets, { 'surf-transparent': 2, 'lapras-2d': 1 });
    assert.equal(actual.totals.bps, 1);
    await page.locator('#aboutBtn').click();
    await page.locator('#localUsage summary').click();
    if (process.env.RPM_EVIDENCE) await page.screenshot({ path: process.env.RPM_EVIDENCE + '/actual-export-handoffs.png' });
    await page.goto(url + '/?local-service-test&maintainers=1');
    await page.locator('#aboutClose').click();
    await page.locator('#devEntry').click();
    assert.equal((await page.request.get(url + '/research/explorer.html')).status(), 200);
    await page.locator('#aboutBtn').click();
    await page.locator('#localLock').click();
    await page.locator('#localService').waitFor();
    assert.equal(await page.locator('#devEntry').isVisible(), false);
    assert.equal((await page.request.get(url + '/research/explorer.html')).status(), 403);
    console.log(JSON.stringify({ status: 'PASS', verified: actual.verified, synthetic: actual.totals, optOutAndCancel: 'PASS' }));
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
