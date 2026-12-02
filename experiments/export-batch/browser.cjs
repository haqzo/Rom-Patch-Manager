const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.RPM_URL || 'http://127.0.0.1:18743';
const original = process.env.RPM_BASELINE_URL;
const evidence = process.env.RPM_EVIDENCE;
const ROM_BW = process.env.ROM_EN;
const ROM_FR = process.env.ROM_FR;
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const pngRoot = path.resolve(__dirname, '../surf-layer-research/png');
const catalog = JSON.parse(fs.readFileSync('app/library/library.json'));

function report(label, details = {}) {
  console.log(JSON.stringify({ label, status: 'PASS', ...details }));
}
async function shot(page, name) {
  if (evidence) {
    fs.mkdirSync(evidence, { recursive: true });
    await page.screenshot({ path: path.join(evidence, name + '.png') });
  }
}
async function fileOpen(page, path) {
  const opener = page.locator('#regionalOpen:visible, #romDrop:visible, #changeRom:visible, #rPick:visible').first();
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), opener.click()]);
  await picker.setFiles(path);
  await page.locator('#regionalClose:not(:disabled)').waitFor();
}
async function clickTab(page, id) { await page.locator(`#tabs [data-tab="${id}"]`).click(); }
async function openCatalogGroup(locator) {
  const group = locator.locator('xpath=ancestor::details[@data-catalog-group][1]');
  if (await group.count() && await group.getAttribute('open') === null) await group.locator(':scope > summary').click();
}
async function mockDeveloper(page, revoke = false) {
  let checks = 0;
  await page.route('https://api.github.com/**', route => {
    const target = new URL(route.request().url()).pathname;
    if (target === '/user') return route.fulfill({ json:{ login:'haqzo' } });
    if (target === '/repos/haqzo/Rom-Patch-Manager') return route.fulfill({ json:{ permissions:{ push: ++checks === 1 || !revoke } } });
    return route.abort();
  });
  await page.addInitScript(() => sessionStorage.setItem('rpm-gh-token','synthetic-test-token'));
}
async function enterDeveloper(page) {
  await page.goto(url + '/?maintainers=1');
  await page.locator('#devEntry').click();
  await page.locator('#tabs [data-tab=dev]').waitFor();
}

async function feature(page, tab, id) {
  await clickTab(page, tab);
  await page.locator(`#panel [data-id="${id}"] .meta`).first().click();
  await page.locator(`#changeList [data-key="item:${id}"]`).waitFor();
}
async function personal(page, family = 'bw') {
  if (family === 'bw') await clickTab(page, 'presets');
  else await page.locator('[data-r-tab=loadouts]').click();
  await page.locator('[data-load-tab=personal]:visible').click();
}
const card = (page, name) => page.locator('[data-loadout]').filter({ has: page.getByRole('heading', { name, exact: true }) });
const modal = page => page.locator('dialog.feature-dialog[open]');
const submit = page => modal(page).locator('button[type=submit]');
async function save(page, name) {
  await page.locator('.loadouts:visible [data-save]').click();
  await modal(page).locator('#loadName').fill(name);
  await submit(page).click();
  await card(page, name).waitFor();
}
async function review(page, name, { merge = false, approve = true } = {}) {
  await card(page, name).locator('[data-action=preview]').click();
  if (merge) await modal(page).locator('#loadMode').selectOption('merge');
  if (!approve) { await modal(page).locator('[data-dismiss]').click(); return; }
  const warning = modal(page).locator('[data-warning] input');
  await modal(page).locator('[data-review] ul, [data-review] p').first().waitFor();
  if (await warning.isVisible()) await warning.check();
  await submit(page).click();
  await modal(page).waitFor({ state: 'hidden' });
}
async function downloaded(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), action()]);
  const name = file.suggestedFilename();
  const bytes = fs.readFileSync(await file.path());
  await file.delete();
  return { name, bytes };
}
async function exportNamed(page, button, { name, expected, prefill, remember, reset, screenshot } = {}) {
  await page.locator(button).click();
  const input = modal(page).locator('#rpmExportStem');
  await input.waitFor();
  if (prefill !== undefined) assert.equal(await input.inputValue(), prefill);
  if (reset) await modal(page).locator('[data-reset]').click();
  if (name !== undefined) await input.fill(name);
  if (remember) await modal(page).locator('[name=remember]').check();
  if (screenshot) await shot(page, screenshot);
  const output = await downloaded(page, () => submit(page).click());
  assert.equal(output.name, expected);
  return output.bytes;
}
async function fireSprite(page, imported) {
  await page.locator(imported ? '[data-r-tab=import]' : '[data-r-tab=surf]').click();
  if (imported) {
    await page.locator('#rImport').setInputFiles(imported);
    await page.locator('#regionalPane').getByText(path.basename(imported), { exact: true }).waitFor();
  } else {
    await page.locator('[data-id=lapras-2d] .meta').click();
  }
}
let pinnedGba;
async function auditGba(page, source, gba, bps, png) {
  const regional = await import('../../app/regional/core.js');
  const rom = await import('../../app/core/rom.js');
  const profiles = JSON.parse(fs.readFileSync('app/regional/profiles.json'));
  pinnedGba ??= await regional.inspectGba(source, profiles);
  if (bps) assert.ok(rom.bytesEqual(rom.applyBps(bps, source), gba));
  const { offset, spec } = pinnedGba;
  const rgba = await page.evaluate(async png64 => {
    const blob = new Blob([Uint8Array.from(atob(png64), c => c.charCodeAt(0))], { type: 'image/png' });
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(64, 96), ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return Array.from(ctx.getImageData(0, 0, 64, 96).data);
  }, fs.readFileSync(png).toString('base64'));
  const indices = regional.spriteIndices(Uint8Array.from(rgba), spec.palette);
  const encoded = regional.encodeSprite(indices, spec.frames);
  assert.ok(encoded.some(byte => byte));
  assert.equal(gba.length, source.length);
  assert.ok(source.subarray(0, offset).equals(gba.subarray(0, offset)));
  assert.ok(source.subarray(offset + spec.size).equals(gba.subarray(offset + spec.size)));
  assert.ok(rom.bytesEqual(encoded, gba.subarray(offset, offset + spec.size)));
  assert.ok(rom.bytesEqual(gba, await regional.buildGba(source, pinnedGba, indices)));
  return { offset, size: spec.size, sha256: hash(gba), crc32: rom.hex8(rom.crc32(source)) };
}

async function beginBrowser() {
  assert.ok(ROM_BW && ROM_FR, 'Set ROM_EN and ROM_FR to local files');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN || undefined });
  console.log(JSON.stringify({ browser: browser.version() }));
  const summaries = {};
  const run = async (label, action) => {
    if (process.env.RPM_BROWSER_ONLY && !process.env.RPM_BROWSER_ONLY.split(',').includes(label)) return;
    try { await action(); summaries[label] = 'PASS'; }
    catch (error) { summaries[label] = 'FAIL'; process.exitCode = 1; console.error(label, error); }
  };
  const pageFor = async (mobile = false) => {
    const page = await browser.newPage(mobile ? devices['Pixel 7'] : { viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(16000);
    page.on('pageerror', error => console.error('PAGE ERROR:', error));
    page.on('dialog', dialog => dialog.accept());
    return page;
  };

  let baselineBW, baselineFR;
  if (original) await run('baseline-exports', async () => {
    const page = await pageFor();
    try {
      await page.goto(original);
      await fileOpen(page, ROM_BW);
      await feature(page, 'hmbg', 'hm-clean');
      baselineBW = {
        nds: hash((await downloaded(page, () => page.locator('#saveNds').click())).bytes),
        bps: hash((await downloaded(page, () => page.locator('#saveBps').click())).bytes),
      };
      await fileOpen(page, ROM_FR);
      await fireSprite(page);
      baselineFR = {
        gba: hash((await downloaded(page, () => page.locator('#rSave').click())).bytes),
        bps: hash((await downloaded(page, () => page.locator('#rBps').click())).bytes),
      };
      report('baseline-exports', { baselineBW, baselineFR });
    } finally { await page.context().close(); }
  });

  for (const mobile of [false, true]) await run('bw-' + (mobile ? 'mobile' : 'desktop'), async () => {
    const page = await pageFor(mobile);
    try {
      await mockDeveloper(page);
      await enterDeveloper(page);
      await fileOpen(page, ROM_BW);
      await feature(page, 'hmbg', 'hm-clean');
      if (!mobile) {
        const name = path.basename(ROM_BW, '.nds');
        await page.locator('#saveNds').click();
        const field = modal(page).locator('#rpmExportStem');
        await field.fill(name);
        assert.equal(await submit(page).isDisabled(), true);
        await field.fill('CON.bps');
        assert.equal(await submit(page).isDisabled(), true);
        await page.keyboard.press('Escape');
        await modal(page).waitFor({ state: 'hidden' });
        await page.locator('#saveNds').click();
        await field.fill('Race check');
        await page.evaluate(() => document.getElementById('clearAll').click());
        await submit(page).click();
        await page.locator('.toast').getByText(/cancel/i).waitFor();
        await feature(page, 'hmbg', 'hm-clean');
        for (const [button, extension] of [['#saveNds', 'nds'], ['#saveBps', 'bps']]) {
          const output = await exportNamed(page, button, { name: 'Café 黑白.nds.bps', expected: 'Café 黑白.' + extension });
          if (baselineBW) assert.equal(hash(output), baselineBW[extension]);
        }
      }
      await feature(page, 'surf', 'surf-transparent');
      await clickTab(page, 'platforms');
      await openCatalogGroup(page.locator('[data-bp=set-disc-transparent]'));
      await page.locator('[data-bp=set-disc-transparent]').click();
      await page.locator('#changeList [data-key="item:disc-transparent"]').waitFor();
      await feature(page, 'fly', 'fly-no-effects');
      assert.equal(await page.locator('#changeList .chg').count(), 4);
      await personal(page);
      const name = mobile ? 'Prueba móvil' : 'Black 四项';
      await save(page, name);
      await page.locator('[data-recovery]:visible').check();
      await shot(page, mobile ? 'loadouts-mobile' : 'loadouts-desktop');
      const exported = await downloaded(page, () => card(page, name).locator('[data-action=export]').click());
      const record = JSON.parse(exported.bytes);
      assert.deepEqual(record.picks.items, { hmbg: 'hm-clean', surf: 'surf-transparent', platforms: 'disc-transparent', fly: 'fly-no-effects' });
      await page.reload();
      await fileOpen(page, ROM_BW);
      await personal(page);
      assert.equal(await page.locator('#changeList .chg').count(), 0);
      await page.locator('[data-recover]:visible').click();
      await submit(page).click();
      await modal(page).waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#changeList .chg').count(), 4);
      await page.locator('#clearAll').click();
      await review(page, name, { approve: false });
      assert.equal(await page.locator('#changeList .chg').count(), 0);
      await review(page, name, { merge: mobile });
      assert.equal(await page.locator('#changeList .chg').count(), 4);
      const bps = await exportNamed(page, '#saveBps', { prefill: name, name: name + '.gba.bps', expected: name + '.bps',
        screenshot: mobile ? 'export-mobile' : 'export-desktop' });
      const direct = await exportNamed(page, '#saveNds', { prefill: name, expected: name + '.nds' });
      const rom = await import('../../app/core/rom.js');
      const source = fs.readFileSync(ROM_BW);
      assert.ok(rom.bytesEqual(direct, rom.applyBps(bps, source)));
      assert.equal(rom.parseRom(direct).files[253][0], 0xc45d400);
      assert.equal(direct.length, source.length);
      report(mobile ? 'four-mod-mobile' : 'four-mod-desktop', { sha256: hash(direct), bpsBytes: bps.length });
      if (!mobile) {
        await card(page, name).locator('[data-action=rename]').click();
        await modal(page).locator('#loadName').fill('<Black & White>');
        await submit(page).click();
        await card(page, '<Black & White>').waitFor();
        await card(page, '<Black & White>').locator('[data-action=duplicate]').click();
        await card(page, '<Black & White> · Copy').waitFor();
        await card(page, '<Black & White> · Copy').locator('[data-action=delete]').click();
        await submit(page).click();
        await card(page, '<Black & White> · Copy').waitFor({ state: 'hidden' });
        await card(page, '<Black & White>').locator('[data-action=update]').click();
        await submit(page).click();
        await modal(page).waitFor({ state: 'hidden' });
        const fresh = await pageFor();
        try {
          const extras = 'qa-extras';
          const sample = catalog.items.find(item => item.id === 'hm-clean').writes[0];
          await fresh.route('**/library/library.json', route => route.fulfill({ json: {
            ...catalog, battle: { ...catalog.battle, sets: [...catalog.battle.sets,
              { id: extras, name: { en: 'QA Extra' }, assign: {}, extras: [sample] }] },
          } }));
          await fresh.goto(url);
          await personal(fresh);
          await fresh.locator('.loadouts:visible input[type=file]').setInputFiles({ name: exported.name, mimeType: 'application/json', buffer: exported.bytes });
          await card(fresh, name).waitFor();
          await review(fresh, name);
          assert.equal(await fresh.locator('#changeList .chg').count(), 4);
          const foreign = { ...record, id: 'foreign-bw', name: 'Foreign refs', picks: { ...record.picks,
            battle: { 98: { scene: 'bg-lugia-temple', mode: 'model' } }, items: { surf: 'removed-asset' } }, customCount: 2 };
          await fresh.locator('.loadouts:visible input[type=file]').setInputFiles({ name: 'foreign.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(foreign)) });
          await card(fresh, 'Foreign refs').locator('[data-action=preview]').click();
          await modal(fresh).getByText(/removed-asset/).waitFor();
          await modal(fresh).getByText(/Reimport/).waitFor();
          assert.equal(await submit(fresh).isDisabled(), true);
          await modal(fresh).locator('[data-dismiss]').click();
          assert.equal(await fresh.locator('#changeList .chg').count(), 4);
          const advanced = { ...record, id: 'advanced-bw', name: 'Advanced picks', picks: {
            items: {},
            battle: { 58: { scene: 'bg-lugia-temple', mode: 'both' }, 60: { scene: 'bg-lugia-temple', mode: 'model' } },
            platforms: { 1: { kind: 'stock' }, 2: { kind: 'keep' }, 3: { kind: 'model', id: 'platform-pixel-wood' } },
            extras: [extras],
          } };
          await fresh.locator('.loadouts:visible input[type=file]').setInputFiles({ name: 'advanced.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(advanced)) });
          await card(fresh, 'Advanced picks').locator('[data-action=preview]').click();
          await modal(fresh).getByText(/stock|donor/i).last().waitFor();
          assert.equal(await submit(fresh).isDisabled(), true);
          await modal(fresh).locator('[data-dismiss]').click();
          await fileOpen(fresh, ROM_BW);
          await card(fresh, 'Advanced picks').locator('[data-action=preview]').click();
          await modal(fresh).getByText(/has no working animation/).waitFor();
          assert.equal(await submit(fresh).isDisabled(), true);
          await modal(fresh).locator('[name=reviewed]').check();
          await submit(fresh).click();
          await modal(fresh).waitFor({ state: 'hidden' });
          await save(fresh, 'Advanced roundtrip');
          const roundtrip = await downloaded(fresh, () => card(fresh, 'Advanced roundtrip').locator('[data-action=export]').click());
          assert.deepEqual(JSON.parse(roundtrip.bytes).picks, advanced.picks);
          report('platform-battle-extras-stock-and-protected-preview');
        } finally { await fresh.context().close(); }
        report('loadout-crud-portability-recovery');
      }
    } finally { await page.context().close(); }
  });

  for (const mobile of [false, true]) await run('firered-' + (mobile ? 'mobile' : 'desktop'), async () => {
    const page = await pageFor(mobile);
    try {
      await page.goto(url);
      await fileOpen(page, ROM_FR);
      await fireSprite(page);
      const gba = await exportNamed(page, '#rSave', { name: 'Fuego 火红.gba', expected: 'Fuego 火红.gba', remember: true });
      const bps = await exportNamed(page, '#rBps', { name: 'Fuego 火红.gba.gba', expected: 'Fuego 火红.bps' });
      if (baselineFR) {
        assert.equal(hash(gba), baselineFR.gba);
        assert.equal(hash(bps), baselineFR.bps);
      }
      await page.locator('#rSave').click();
      assert.equal(await modal(page).locator('#rpmExportStem').inputValue(), 'Fuego 火红');
      await modal(page).locator('[data-reset]').click();
      assert.match(await modal(page).locator('#rpmExportStem').inputValue(), /-regional-surf-TEST$/);
      await modal(page).locator('[data-cancel]').click();
      await personal(page, 'firered');
      const source = fs.readFileSync(ROM_FR);
      report(mobile ? 'firered-mobile' : 'firered-desktop', await auditGba(page, source, gba, bps, 'app/regional/lapras-riderless.png'));
      await save(page, 'Lapras base');
      await page.locator('#rClear').click();
      await review(page, 'Lapras base');
      await page.locator('#rSave').click();
      assert.equal(await modal(page).locator('#rpmExportStem').inputValue(), 'Lapras base');
      await page.keyboard.press('Escape');
      if (!mobile) {
        await page.locator('[data-r-tab=import]').click();
        const invalid = { name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not a PNG') };
        await page.locator('#rImport').setInputFiles(invalid);
        await page.locator('.toast.bad').last().waitFor();
        assert.equal(await page.locator('#rSave').isEnabled(), true);
        for (const asset of fs.readdirSync(pngRoot).filter(name => name.endsWith('.png')).sort()) {
          const file = path.join(pngRoot, asset), name = asset.replace('.png', '');
          await fireSprite(page, file);
          await page.locator('#rSelectedPreview').click();
          await page.locator('dialog.regional-preview canvas').waitFor();
          await shot(page, name + '-palette');
          await page.locator('dialog.regional-preview button').click();
          const gba = await exportNamed(page, '#rSave', { name, expected: name + '.gba' });
          const bps = await exportNamed(page, '#rBps', { name, expected: name + '.bps' });
          report(name, await auditGba(page, source, gba, bps, file));
        }
      }
    } finally { await page.context().close(); }
  });

  await run('locales-and-official', async () => {
    const page = await pageFor(true);
    try {
      await page.route('**/library/library.json', route => route.fulfill({ json: { ...catalog, presets: [
        { id: 'test-official', name: { en: 'QA official' }, items: { hmbg: 'hm-clean' } },
      ] } }));
      await mockDeveloper(page);
      await enterDeveloper(page);
      await feature(page, 'surf', 'surf-transparent');
      await clickTab(page, 'presets');
      await page.locator('[data-apply=test-official]').click();
      await page.locator('#changeList [data-key="item:hm-clean"]').waitFor();
      assert.equal(await page.locator('#changeList .chg').count(), 2);
      assert.equal(await page.locator('.dev-ctx').count(), 1);
      await personal(page);
      for (const [lang, heading] of [['es', 'Preajustes y configuraciones'], ['zh', '预设与个人配置'], ['en', 'Presets & Loadouts']]) {
        await page.locator('#lang').selectOption(lang);
        assert.equal(await page.locator('#catHead h2').textContent(), heading);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      await page.locator('#regionalLibrary').selectOption('platinum');
      await page.locator('#rLoadouts').click();
      assert.equal(await page.locator('.loadouts:visible [data-save]').isDisabled(), true);
      assert.equal(await page.locator('#rSave').count(), 0);
      report('official-overlay-and-all-locales');
    } finally { await page.context().close(); }
  });
  await run('picker-and-storage', async () => {
    const page = await pageFor();
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        window.pickerMode = 'native';
        window.writeSizes = [];
        window.abortedWrites = 0;
        window.showSaveFilePicker = async options => {
          window.suggested = options.suggestedName;
          if (window.pickerMode === 'fallback') throw new DOMException('Activation expired', 'SecurityError');
          if (window.pickerMode === 'cancel') throw new DOMException('Cancelled', 'AbortError');
          return {
            name: window.pickerMode === 'unsafe' ? window.sourceBasename : options.suggestedName,
            createWritable: async () => ({
              write: async bytes => {
                if (window.pickerMode === 'write-error') throw new Error('Simulated disk write failure');
                window.writeSizes.push(bytes.byteLength);
              },
              close: async () => {},
              abort: async () => window.abortedWrites++,
            }),
          };
        };
      });
      await page.goto(url);
      await fileOpen(page, ROM_FR);
      await fireSprite(page);
      await page.evaluate(source => { window.sourceBasename = source; window.pickerMode = 'unsafe'; }, path.basename(ROM_FR));
      await page.locator('#rSave').click();
      await submit(page).click();
      await page.getByText(/may overwrite the source/).waitFor();
      assert.deepEqual(await page.evaluate(() => window.writeSizes), []);
      await page.evaluate(() => { window.pickerMode = 'native'; });
      await page.locator('#rSave').click();
      await modal(page).locator('#rpmExportStem').fill('FireRed picker');
      await submit(page).click();
      await page.waitForFunction(() => window.writeSizes.length === 1);
      assert.equal(await page.evaluate(() => window.suggested), 'FireRed picker.gba');
      assert.deepEqual(await page.evaluate(() => window.writeSizes), [16 * 1024 * 1024]);
      await page.evaluate(() => { window.pickerMode = 'write-error'; });
      const unexpectedDownload = page.waitForEvent('download', { timeout: 2500 }).catch(() => null);
      await page.locator('#rSave').click();
      await submit(page).click();
      await page.getByText('Simulated disk write failure').waitFor();
      assert.equal(await page.evaluate(() => window.abortedWrites), 1);
      assert.equal(await unexpectedDownload, null);
      await page.evaluate(() => { window.pickerMode = 'cancel'; });
      await page.locator('#rBps').click();
      await submit(page).click();
      await page.getByText(/Cancelled/).waitFor();
      await page.evaluate(() => {
        window.pickerMode = 'fallback';
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith('rpm-export-name') || key === 'rpm-loadouts-v1') throw new DOMException('Storage quota', 'QuotaExceededError');
          return set.call(this, key, value);
        };
      });
      await page.locator('#rBps').click();
      await modal(page).locator('#rpmExportStem').fill('Storage fallback');
      await modal(page).locator('[name=remember]').check();
      await submit(page).click();
      await modal(page).getByText(/could not save your preference/).waitFor();
      const output = await downloaded(page, () => submit(page).click());
      assert.equal(output.name, 'Storage fallback.bps');
      await personal(page, 'firered');
      await page.locator('.loadouts:visible [data-save]').click();
      await modal(page).locator('#loadName').fill('Quota');
      await submit(page).click();
      await page.getByText(/could not save the change/).first().waitFor();
      await modal(page).locator('[data-dismiss]').click();
      assert.equal(await card(page, 'Quota').count(), 0);
      report('native-picker-contract-and-storage-quota');
    } finally { await page.context().close(); }
  });

  await run('cross-tab-loadout', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const mirror = await context.newPage();
    try {
      await page.goto(url);
      await mirror.goto(url);
      await personal(page);
      await personal(mirror);
      await save(page, 'Shared queue');
      await card(mirror, 'Shared queue').waitFor();
      await card(page, 'Shared queue').locator('[data-action=rename]').click();
      await modal(page).locator('#loadName').fill('Older rename');
      await card(mirror, 'Shared queue').locator('[data-action=rename]').click();
      await modal(mirror).locator('#loadName').fill('Newer rename');
      await submit(mirror).click();
      await card(mirror, 'Newer rename').waitFor();
      await page.waitForFunction(() => localStorage.getItem('rpm-loadouts-v1').includes('Newer rename'));
      await submit(page).click();
      await modal(page).getByText(/changed in another tab/).waitFor();
      await modal(page).locator('[data-dismiss]').click();
      await card(page, 'Newer rename').waitFor();
      assert.equal(await card(page, 'Older rename').count(), 0);
      report('cross-tab-conflict-preserves-newer-record');
    } finally { await page.context().close(); }
  });

  for (const [code, fixture, mobile] of [['IRBD', process.env.ROM_GERMAN, false], ['IRBI', process.env.ROM_ITALIAN, true]]) {
    if (!fixture) continue;
    await run('expanded-' + code, async () => {
      const page = await pageFor(mobile);
      try {
        await page.goto(url);
        await fileOpen(page, fixture);
        await feature(page, 'hmbg', 'hm-clean');
        await feature(page, 'surf', 'surf-transparent');
        await clickTab(page, 'platforms');
        await openCatalogGroup(page.locator('[data-bp=set-disc-transparent]'));
      await page.locator('[data-bp=set-disc-transparent]').click();
        await page.locator('#changeList [data-key="item:disc-transparent"]').waitFor();
        await feature(page, 'fly', 'fly-no-effects');
        const bps = await exportNamed(page, '#saveBps', { name: code, expected: code + '.bps' });
        await page.getByText(/patched ROM uses/).first().waitFor();
        const direct = await exportNamed(page, '#saveNds', { name: code, expected: code + '.nds' });
        const rom = await import('../../app/core/rom.js');
        const source = fs.readFileSync(fixture);
        const R = rom.parseRom(direct);
        assert.equal(R.h.code, code);
        assert.equal(R.files[253][0], source.length);
        assert.ok(direct.length > source.length);
        assert.equal(R.h.cap, 12);
        assert.ok(rom.bytesEqual(direct, rom.applyBps(bps, source)));
        report('expanded-download-' + code, { sha256: hash(direct), bytes: direct.length, bpsBytes: bps.length });
      } finally { await page.context().close(); }
    });
  }

  await run('original-feature-parity', async () => {
    const page = await pageFor();
    try {
      await mockDeveloper(page, true);
      await enterDeveloper(page);
      await fileOpen(page, ROM_BW);
      for (const group of catalog.categories) {
        await clickTab(page, group.id);
        if (group.id === 'platforms') {
          const cards = page.locator('#panel [data-platform-model]');
          assert.equal(await cards.count(), catalog.platforms.models.filter(model => !model.archived).length);
          assert.equal(await page.locator('[data-platform-slot]').count(), 34);
          await page.locator('[data-bp=groups]').click();
          assert.equal(await page.locator('[data-platform-slot]').count(), 25);
          await page.locator('[data-bp=members]').click();
          assert.equal(await page.locator('[data-platform-slot]').count(), 34);
          const filter = page.locator('#bpFamily');
          const val = await filter.locator('option').nth(1).getAttribute('value');
          await filter.selectOption(val);
          assert.ok(await cards.count() < catalog.platforms.models.filter(model => !model.archived).length);
          await filter.selectOption('');
          assert.equal(await cards.count(), catalog.platforms.models.filter(model => !model.archived).length);
          for (const set of catalog.items.filter(item => item.cat === 'platforms' && !item.archived)) {
            assert.equal(await page.locator(`[data-bp="set-${set.id}"]`).count(), 1);
          }
        } else if (group.id === 'battle') {
          for (const scene of catalog.battle.scenes.filter(item => !item.archived)) {
            assert.equal(await page.locator(`#panel .card[data-id="${scene.id}"]`).count(), 1);
          }
        } else {
          for (const item of catalog.items.filter(item => item.cat === group.id && !item.archived)) {
            assert.equal(await page.locator(`#panel .card[data-id="${item.id}"]`).count(), 1);
          }
        }
      }
      await clickTab(page, 'surf');
      await page.locator('#panel [data-id=surf-transparent] .peek').click();
      await page.locator('#viewerStage canvas').waitFor();
      await page.locator('#vClose').click();
      await clickTab(page, 'dev');
      for (const id of ['#dlNew', '#bpDevNew', '#dpNew', '#dvPlatDrop', '#dvImport', '#dvExport', '#dvTok']) {
        assert.equal(await page.locator(id).count(), 1, id);
      }
      await page.locator('details').filter({ has: page.locator('#dpNew') }).locator('summary').click();
      await page.locator('#dpNew').click();
      await page.locator('#devModal [name=name-en]').fill('QA local preset');
      await page.locator('#dpItems [data-cat=surf]').selectOption('surf-transparent');
      await page.locator('#deSave').click();
      await page.locator('#dvPrev').waitFor();
      assert.equal(await page.locator('#dvPR').isDisabled(), true);
      await clickTab(page, 'presets');
      await page.locator('[data-preset=preset-qa-local-preset]').waitFor();
      await clickTab(page, 'import');
      assert.ok(await page.locator('#panel select').count() > 0);
      await page.locator('#devExplorer').click();
      await page.locator('#groupMode[aria-pressed=true]').waitFor();
      await page.locator('#source').setInputFiles(ROM_BW);
      try {
        await page.locator('#groupList button').first().waitFor({ timeout: 45000 });
      } catch (error) {
        throw new Error(`Asset Explorer: ${await page.locator('#status').textContent()} · ${await page.locator('#groupStatus').textContent()}`,
          { cause: error });
      }
      await page.locator('#groupKind').selectOption('surf');
      await page.locator('#groupList button').first().click();
      assert.equal(await page.locator('#groupPreview').isEnabled(), true);
      assert.equal(await page.locator('#groupManifest').isEnabled(), true);
      await page.locator('#groupCards article').first().waitFor();
      await shot(page, 'grouped-surf-explorer');
      report('catalog-variants-previews-and-grouped-dev-preservation');
    } finally { await page.context().close(); }
  });

  await run('responsive-catalog-and-sets', async () => {
    const page = await pageFor();
    try {
      await page.goto(url);
      await fileOpen(page, ROM_BW);
      await feature(page, 'surf', 'surf-transparent');
      for (const [width, height] of [[1440,1000],[760,900],[360,800],[412,915],[800,360],[915,412],[1024,768]]) {
        await page.setViewportSize({ width, height });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}×${height}`);
        assert.equal(await page.locator('#regionalClose').isEnabled(), true);
        assert.equal(await page.locator('#saveNds').isEnabled(), true);
        assert.equal(await page.locator('#changeList .chg').count(), 1);
        await clickTab(page, 'platforms');
        const cards = page.locator('[data-platform-model]');
        const all = await cards.count();
        assert.ok(all >= 286);
        const filter = page.locator('[data-filter=number]');
        await filter.selectOption('1');
        assert.ok(await page.locator('[data-platform-model]:visible').count() < all);
        const subset = page.locator('[data-platform-model]:visible');
        const beforeVariant = await subset.count();
        assert.ok(beforeVariant > 1);
        await page.locator('[data-filter=variant]').selectOption('A');
        assert.ok(await subset.count() > 0 && await subset.count() < beforeVariant);
        await page.locator('#freset').click();
        await page.locator('[data-group-bulk=expand]').click();
        assert.equal(await subset.count(), all);
        await shot(page, 'experience-' + width + 'x' + height);
      }
      const set = page.locator('[data-platform-set=disc-terrain-expanded-a]');
      assert.match(await set.textContent(), /34\/34/);
      await set.locator('summary').click();
      const assignments = set.locator('[data-set-member] option');
      assert.equal(await assignments.count(), 34);
      await set.locator('[data-set-member]').selectOption('33');
      await set.locator('[data-bp=preview-set-member-disc-terrain-expanded-a]').click();
      await page.locator('#viewerStage canvas').waitFor();
      await page.locator('#vClose').click();
      await shot(page, 'experience-sets');
      report('responsive-viewport-rotation-coverage', { models: await page.locator('[data-platform-model]').count(), viewports: 7 });
    } finally { await page.context().close(); }
  });

  await run('reviewed-community-and-mock-publish', async () => {
    const page = await pageFor();
    try {
      const { makeLoadout, emptyPicks } = await import('../../app/core/loadouts.js');
      const { presetRevision } = await import('../../app/core/experience.js');
      const record = makeLoadout({ family: 'bw', picks: { ...emptyPicks(), items: { surf: 'surf-transparent' } } },
        { name: 'Synthetic featured preset', description: 'QA evidence only' });
      const entry = { id: 'synthetic-featured', creator: 'QA Contributor', featured: true, tags: ['Surf'], record, revision: await presetRevision(record) };
      await page.route('**/library/library.json', route => route.fulfill({ json: {
        ...catalog, experience: { ...catalog.experience, presets: [entry] },
      } }));
      await page.addInitScript(() => sessionStorage.setItem('rpm-gh-token', 'synthetic-test-token'));
      let checkoutSha = 'head-1';
      let edits = { version: 1 };
      let patches = 0, pulls = 0;
      const writes = [], requests = [];
      let issueFixture;
      await page.route('https://api.github.com/**', async route => {
        const request = route.request(), target = new URL(request.url());
        const payload = request.postData() ? request.postDataJSON() : undefined;
        const relative = target.pathname.replace('/repos/haqzo/Rom-Patch-Manager', '');
        if (relative === '/issues') {
          assert.equal(request.headers().authorization, undefined);
          return route.fulfill({ json:[issueFixture] });
        }
        assert.equal(request.headers().authorization, 'Bearer synthetic-test-token');
        requests.push([request.method(), relative, target.search]);
        let result;
        if (relative === '/user') result = { login: 'haqzo' };
        else if (relative === '') result = { permissions: { push: true } };
        else if (relative.startsWith('/contents/')) result = { content: Buffer.from(JSON.stringify(edits)).toString('base64') };
        else if (relative === '/git/ref/heads/main') result = { object: { sha: checkoutSha } };
        else if (relative.startsWith('/git/commits/')) result = { tree: { sha: 'tree-base' } };
        else if (relative === '/git/blobs') { writes.push(payload); result = { sha: 'blob-' + writes.length }; }
        else if (relative === '/git/trees') result = { sha: 'tree-1' };
        else if (relative === '/git/commits') { assert.deepEqual(payload.parents, [checkoutSha]); result = { sha: 'commit-1' }; }
        else if (relative === '/git/refs') result = { object: { sha: 'commit-1' } };
        else if (relative === '/pulls') { pulls++; result = { html_url: 'https://github.com/haqzo/Rom-Patch-Manager/pull/999' }; }
        else if (relative === '/git/refs/heads/main') {
          assert.deepEqual(payload, { sha: 'commit-1', force: false });
          patches++;
          result = { object: { sha: 'commit-1' } };
        }
        if (!result) throw new Error('Unexpected mocked endpoint: ' + request.url());
        await route.fulfill({ json: result });
      });
      // Read requests have no request body.
      await page.goto(url + '/?preset=synthetic-featured');
      const publicCard = page.locator('[data-community-preset=synthetic-featured]');
      await publicCard.waitFor();
      assert.equal(await publicCard.evaluate(node => node === document.activeElement), true);
      await publicCard.locator('[data-copy]').click();
      await personal(page);
      await card(page, record.name).waitFor();
      await card(page, record.name).locator('[data-action=submit]').click();
      const savedSubmission = page.locator('dialog.feature-dialog[open]');
      await savedSubmission.locator('[name=creator]').fill('QA Creator');
      await savedSubmission.locator('[name=permission]').check();
      await savedSubmission.getByRole('button', { name:'Submit to community' }).click();
      const savedIssue = new URL(await savedSubmission.locator('[data-submission-link]').getAttribute('href'));
      assert.ok(savedIssue.searchParams.get('body').includes(record.name));
      await savedSubmission.locator('[data-close]').click();
      await clickTab(page, 'presets');
      await page.locator('[data-load-tab=official]').click();
      await shot(page, 'experience-community');
      await fileOpen(page, ROM_BW);
      await feature(page, 'surf', 'surf-transparent');
      await clickTab(page, 'presets');
      const form = page.locator('.contribution-form');
      await form.locator('xpath=..').locator('summary').click();
      await form.locator('[name=creator]').fill('QA Creator');
      await form.locator('[name=title]').fill('QA submission');
      await form.locator('[name=permission]').check();
      const output = await downloaded(page, () => form.getByRole('button', { name: 'Export submission' }).click());
      const artifact = JSON.parse(output.bytes);
      assert.equal(artifact.record.profile, undefined);
      assert.equal(artifact.record.picks.items.surf, 'surf-transparent');
      assert.equal(writes.length, 0);
      await form.getByRole('button', { name:'Submit to community' }).click();
      const handoff = new URL(await form.locator('[data-submission-link]').getAttribute('href'));
      assert.equal(handoff.origin,'https://github.com');
      issueFixture = { number:48, title:handoff.searchParams.get('title'), body:handoff.searchParams.get('body') };
      await enterDeveloper(page);
      const config = page.locator('details').filter({ has: page.locator('#dxSubmission') });
      await config.locator(':scope > summary').click();
      await page.locator('#dxInbox').click();
      await page.locator('[data-review-issue="48"]').click();
      await page.locator('[data-approve]').click();
      await page.getByText('Complete the review first.').waitFor();
      await page.locator('[data-verified]').check();
      await shot(page, 'experience-moderation');
      await page.locator('[data-approve]').click();
      await page.locator('#dvPR:not(:disabled)').waitFor();
      await shot(page, 'experience-publish-review');
      await page.locator('#dvPR').click();
      await page.getByText(/Last submitted for review/).waitFor();
      assert.equal(pulls, 1);
      assert.equal(patches, 0);
      assert.equal(await page.locator('#dvPub').count(), 1);
      assert.ok(requests.some(([method, path, search]) => method === 'GET' && path.endsWith('edits.json') && search === '?ref=head-1'));
      await page.locator('#dvPub').click();
      await page.getByText(/No unpublished changes/).waitFor({ state: 'attached' });
      assert.equal(patches, 1);
      await clickTab(page, 'import');
      const creator = page.locator('#creatorSubmission');
      await creator.locator('xpath=..').locator('summary').click();
      await creator.locator('[name=creator]').fill('QA Creator');
      await creator.locator('[name=title]').fill('Synthetic Surf model');
      await creator.locator('[name=testing]').selectOption('author-reported');
      await creator.locator('[name=permission]').check();
      const surf = catalog.items.find(item => item.id === 'surf-lapras');
      await creator.locator('[name=model]').setInputFiles({ name: 'qa.nsbmd', mimeType: 'application/octet-stream',
        buffer: fs.readFileSync(path.join('app/library/files', surf.view.model)) });
      const asset = await downloaded(page, () => creator.getByRole('button', { name: 'Export submission' }).click());
      assert.equal(JSON.parse(asset.bytes).schema, 'rpm-creator-submission');
      await clickTab(page, 'dev');
      await config.locator(':scope > summary').click();
      await page.locator('#dxSubmission').setInputFiles({ name: 'qa-asset.json', mimeType: 'application/json', buffer: asset.bytes });
      await page.locator('[data-inspect]').click();
      await page.locator('#viewerStage canvas').waitFor();
      await page.locator('#vClose').click();
      await page.locator('[data-verified]').check();
      await page.locator('[data-approve]').click();
      await clickTab(page, 'surf');
      const staged = page.locator('[data-id^="surf-submission-"]');
      await staged.waitFor();
      assert.match(await staged.textContent(), /Author reports in-game testing/);
      assert.equal(patches, 1);
      const assetPacket = JSON.parse(asset.bytes);
      for (const [kind, tab, idPrefix] of [['platform', 'platforms', 'platform-submission-'], ['battle', 'battle', 'bg-submission-']]) {
        await clickTab(page, 'dev');
        await config.locator(':scope > summary').click();
        await page.locator('#dxSubmission').setInputFiles({ name: 'qa-' + kind + '.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify({ ...assetPacket, kind, version: 2 })) });
        await page.locator('[data-verified]').check();
        await page.locator('[data-approve]').click();
        await clickTab(page, tab);
        const selector = kind === 'platform' ? '[data-platform-model^="' + idPrefix + '"]' : '[data-id^="' + idPrefix + '"]';
        const stagedModel = page.locator(selector);
        await openCatalogGroup(stagedModel);
        await stagedModel.waitFor();
        assert.match(await stagedModel.textContent(), /Author reports in-game testing/);
        if (kind === 'battle') assert.equal(await stagedModel.getAttribute('data-motion'), 'static');
      }
      report('mocked-review-and-direct-publish', { pr: pulls, direct: patches, creatorFlow: 'PASS' });
    } finally { await page.context().close(); }
  });

  await run('collapsed-catalog-and-rom-workspace', async () => {
    const page = await pageFor();
    try {
      await page.goto(url);
      await clickTab(page, 'presets');
      await page.locator('[data-preset=official-haqzo-wailmer]').waitFor();
      await page.locator('[data-preset=official-matoriuko-transparent-surf]').waitFor();
      await fileOpen(page, ROM_BW);
      await feature(page, 'surf', 'surf-transparent');
      await clickTab(page, 'platforms');
      await page.locator('[data-group-bulk=collapse]').click();
      const sets = page.locator('[data-catalog-group="platform:sets"]');
      const path = page.locator('[data-catalog-group="platform:seasonal-path"]');
      assert.equal(await sets.getAttribute('open'), null);
      assert.equal(await path.getAttribute('open'), null);
      await page.locator('#fq').fill('#01a');
      assert.notEqual(await path.getAttribute('open'), null);
      await page.locator('#freset').click();
      assert.equal(await path.getAttribute('open'), null);
      assert.equal(await page.locator('#changeList .chg').count(), 1);
      await page.locator('[data-group-bulk=expand]').click();
      const set = page.locator('[data-platform-set=disc-terrain-expanded-a]');
      await set.locator('summary').click();
      await set.locator('[data-set-member]').selectOption('33');
      await set.locator('[data-compare-set]').selectOption('disc-terrain-expanded-b');
      await set.locator('[data-bp=preview-set-member-disc-terrain-expanded-a]').click();
      await page.locator('#viewerStage canvas').first().waitFor();
      assert.equal(await page.locator('#viewerStage canvas').count(), 2);
      await shot(page, 'platform-set-comparison');
      await page.locator('#vClose').click();
      await set.locator('[data-bp=set-disc-terrain-expanded-a]').click();
      await page.locator('#changeList [data-key="item:disc-terrain-expanded-a"]').waitFor();
      await page.locator('[data-group-bulk=collapse]').click();
      await page.locator('#changeList [data-key="item:disc-terrain-expanded-a"]').waitFor();
      await clickTab(page, 'battle');
      await page.locator('[data-filter=motion]').selectOption('static');
      assert.ok(await page.locator('[data-motion=static]:visible').count() > 0);
      assert.equal(await page.locator('[data-motion=animated]:visible').count(), 0);
      await page.locator('#freset').click();
      await page.locator('[data-group-bulk=collapse]').click();
      const firstGroup = page.locator('#panel [data-catalog-group]').first();
      await firstGroup.locator('summary').focus();
      await page.keyboard.press('Enter');
      assert.notEqual(await firstGroup.getAttribute('open'), null);
      await page.keyboard.press('Enter');
      assert.equal(await firstGroup.getAttribute('open'), null);
      assert.equal(await page.locator('#changeList .chg').count(), 2);
      const chooser = page.locator('#regionalOpen:visible, #changeRom:visible').first();
      const [badPicker] = await Promise.all([page.waitForEvent('filechooser'), chooser.click()]);
      await badPicker.setFiles({ name: 'invalid.nds', mimeType:'application/octet-stream', buffer:Buffer.alloc(512) });
      await page.locator('#toasts .bad').waitFor();
      await page.locator('#changeList [data-key="item:disc-terrain-expanded-a"]').waitFor();
      await fileOpen(page, ROM_FR);
      await page.locator('[data-id=lapras-2d] .meta').click();
      await page.locator('#rSave:not(:disabled)').waitFor();
      await shot(page, 'workspace-firered');
      const active = page.locator('#regionalWorkspace [data-rom-use][aria-current=true]');
      assert.match(await active.textContent(), /FireRed/);
      await page.locator('#regionalWorkspace [data-rom-use][aria-current=false]').click();
      await page.locator('#changeList [data-key="item:surf-transparent"]').waitFor();
      assert.equal(await page.locator('#romWorkspace [data-rom-use]').count(), 2);
      assert.equal(await firstGroup.getAttribute('open'), null);
      await page.locator('#toasts .bad').waitFor({ state:'hidden', timeout:12000 });
      for (const [width,height] of [[360,800],[800,360]]) {
        await page.setViewportSize({ width, height });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await shot(page, 'workspace-' + width + 'x' + height);
      }
      await page.locator('#romWorkspace [data-rom-use][aria-current=false]').click();
      await page.locator('#rSave:not(:disabled)').waitFor();
      assert.match(await page.locator('#regionalWorkspace [data-rom-use][aria-current=true]').textContent(), /FireRed/);
      if (process.env.ROM_GERMAN) {
        await fileOpen(page, process.env.ROM_GERMAN);
        await feature(page, 'surf', 'surf-wailmer');
        assert.equal(await page.locator('#changeList [data-key="item:surf-transparent"]').count(), 0);
        const firstRom = page.locator('#romWorkspace [data-rom-use="1"]');
        await firstRom.click();
        await page.locator('#changeList [data-key="item:surf-transparent"]').waitFor();
        assert.equal(await page.locator('#changeList [data-key="item:surf-wailmer"]').count(), 0);
        await page.locator('#romWorkspace [data-rom-use="3"]').click();
        await page.locator('#changeList [data-key="item:surf-wailmer"]').waitFor();
      }
      await page.reload();
      assert.equal(await page.locator('[data-rom-use]').count(), 0);
      await clickTab(page, 'battle');
      assert.equal(await firstGroup.getAttribute('open'), null);
      await shot(page, 'collapsed-battle-library');
      report('collapsed-groups-and-independent-rom-queues');
    } finally { await page.context().close(); }
  });

  await run('structured-admin', async () => {
    const page = await pageFor();
    try {
      let login = 'haqzo';
      await page.addInitScript(() => sessionStorage.setItem('rpm-gh-token', 'synthetic-test-token'));
      await page.route('https://api.github.com/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/user') return route.fulfill({ json: { login } });
        if (path === '/repos/haqzo/Rom-Patch-Manager') return route.fulfill({ json: { permissions: { push: true } } });
        return route.abort();
      });
      await enterDeveloper(page);
      await page.locator('details > summary').filter({ hasText: /^Categories$/ }).click();
      await page.locator('#dnEdit').click();
      await page.locator('[name=navname-en]').fill('QA navigation');
      await page.locator('#devModal [name=category][value=world]').check();
      await page.locator('#dnSave').click();
      await page.locator('#tabs [data-tab=world]').waitFor();
      assert.equal(await page.locator('#tabs summary').count(), 0);
      await page.locator('#daEdit').click();
      await page.locator('[name=announcement0-en]').fill('QA draft announcement');
      await page.locator('#daSave').click();
      await page.locator('#catalogAnnouncements').getByText('QA draft announcement').waitFor();
      await page.locator('#dlCat').selectOption('surf');
      await page.locator('[data-bulk-id=surf-lapras]').check();
      await page.locator('#dlBulk').selectOption('community');
      await page.locator('#dlApply').click();
      await page.getByText('Updated 1 drafts.').waitFor();
      await page.locator('details > summary').filter({ hasText: /^Website and community$/ }).click();
      await page.locator('#dxUndo').click();
      await page.locator('#dxRedo').click();
      const backup = await downloaded(page, () => page.locator('#dxDraftExport').click());
      const packet = JSON.parse(backup.bytes);
      assert.equal(packet.version, 2);
      assert.equal(packet.edits.experience.metadata['surf-lapras'].source, 'community');
      assert.equal(packet.edits.experience.announcements[0].en, 'QA draft announcement');
      assert.equal(packet.edits.experience.groups.at(-1).name.en, 'QA navigation');
      await shot(page, 'structured-admin');
      const meta = page.locator('.dev-lib [data-metadata=surf-lapras]');
      const certify = async () => {
        await meta.click();
        await page.locator('#devModal [name=scope]').fill('Synthetic certification test only');
        await page.locator('#devModal [name=certify]').check();
        await page.locator('#dmSave').click();
      };
      login = 'fixture-reviewer';
      await certify();
      await page.getByText('Certification is limited to Haqzo and MaToRiuKo.').waitFor();
      await page.locator('#devModal [data-x]').click();
      login = 'matoriuko-cmd';
      await certify();
      await page.locator('#devModal').waitFor({ state: 'hidden' });
      await clickTab(page, 'surf');
      await page.locator('[data-id=surf-lapras] .certified').waitFor();

      report('structured-navigation-announcements-bulk-history-backup');
    } finally { await page.context().close(); }
  });

  await run('final-polish-navigation-and-access', async () => {
    const page = await pageFor();
    try {
      await page.addInitScript(() => {
        localStorage.setItem('rpm-dev','1');
        localStorage.setItem('rpm-collapsed-catalog-v1', JSON.stringify(['platform:sets']));
      });
      await page.goto(url + '/?dev');
      await page.locator('#tabs [data-tab=surf]').waitFor();
      assert.equal(await page.locator('#tabs [data-tab=dev]').count(),0);
      assert.equal(await page.locator('#devEntry').isVisible(),false);
      const order = ['presets','surf','fly','battle','platforms','hmbg','title','world','import'];
      for (const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,768],[800,900],[412,915],[915,412],[360,800]]) {
        await page.setViewportSize({width,height});
        assert.deepEqual(await page.locator('#tabs button').evaluateAll(nodes=>nodes.map(node=>node.dataset.tab)),order);
        assert.equal(await page.locator('#tabs summary').count(),0);
        const overflow = await page.locator('#tabs').evaluate(nav =>
          [...nav.querySelectorAll('button')].some(item => item.getBoundingClientRect().right > nav.getBoundingClientRect().right + 1));
        assert.equal(overflow,false,`${width}×${height}`);
      }
      await page.setViewportSize({width:1280,height:900});
      for (const zoom of ['1.25','1.5']) {
        await page.evaluate(value => document.documentElement.style.zoom=value, zoom);
        assert.equal(await page.locator('#tabs').evaluate(nav => nav.scrollWidth <= nav.clientWidth + 1),true);
      }
      await page.evaluate(()=>document.documentElement.style.zoom='');
      await clickTab(page,'platforms');
      assert.equal(await page.locator('[data-catalog-group][open]').count(),0);
      assert.ok(await page.locator('[data-catalog-group] .group-previews img:visible').count()>5);
      await page.locator('#bpLibrary').evaluate(node => node.scrollIntoView({block:'start'}));
      await shot(page,'polish-platform-previews');
      await clickTab(page,'battle');
      assert.equal(await page.locator('[data-catalog-group][open]').count(),0);
      assert.ok(await page.locator('[data-catalog-group] .group-previews img:visible').count()>0);
      await page.locator('#battleLibrary').evaluate(node => node.scrollIntoView({block:'start'}));
      await shot(page,'polish-background-previews');
      await page.locator('#regionalLibrary').selectOption('firered');
      assert.deepEqual(await page.locator('[data-r-tab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.rTab)),['loadouts','surf','import']);
      await page.locator('[data-r-tab=loadouts]').click();
      assert.equal(await page.locator('.regional-content .cat-head p').count(),0);
      await page.locator('#regionalLibrary').selectOption('platinum');
      assert.deepEqual(await page.locator('[data-r-tab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.rTab)),['loadouts','surf']);
      assert.equal(await page.locator('#rSave').count(),0);
      await page.route('https://api.github.com/user', route => route.fulfill({json:{login:'other-fixture'}}));
      await page.goto(url + '/?maintainers=1');
      await page.locator('[name=credential]').fill('fixture-token');
      await page.locator('#devEntry').click();
      await page.getByText('Developer access is limited to Haqzo and MaToRiuKo.').waitFor();
      assert.equal(await page.locator('#tabs [data-tab=dev]').count(),0);
      report('flat-navigation-zoom-collapsed-thumbnails-and-denied-account');
    } finally { await page.context().close(); }
  });

  await browser.close();
  console.log(JSON.stringify({ summaries }));
}
beginBrowser().catch(error => { console.error(error); process.exitCode = 1; });
