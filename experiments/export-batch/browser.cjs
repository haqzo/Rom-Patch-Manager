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
async function feature(page, tab, id) {
  await page.locator(`#tabs [data-tab="${tab}"]`).click();
  await page.locator(`#panel [data-id="${id}"] .meta`).first().click();
  await page.locator(`#changeList [data-key="item:${id}"]`).waitFor();
}
async function personal(page, family = 'bw') {
  await page.locator(family === 'bw' ? '#tabs [data-tab=presets]' : '[data-r-tab=loadouts]').click();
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
      await page.goto(url + '/?dev');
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
      await page.locator('#tabs [data-tab=platforms]').click();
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
      await page.goto(url + '/?dev');
      await feature(page, 'surf', 'surf-transparent');
      await page.locator('#tabs [data-tab=presets]').click();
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
        await page.locator('#tabs [data-tab=platforms]').click();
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
      await page.route('https://api.github.com/**', route => route.abort());
      await page.goto(url + '/?dev');
      await fileOpen(page, ROM_BW);
      for (const group of catalog.categories) {
        const tab = page.locator(`#tabs [data-tab="${group.id}"]`);
        await tab.click();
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
      await page.locator('#tabs [data-tab=surf]').click();
      await page.locator('#panel [data-id=surf-transparent] .peek').click();
      await page.locator('#viewerStage canvas').waitFor();
      await page.locator('#vClose').click();
      await page.locator('#tabs [data-tab=dev]').click();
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
      await page.locator('#tabs [data-tab=presets]').click();
      await page.locator('[data-preset=preset-qa-local-preset]').waitFor();
      await page.locator('#tabs [data-tab=import]').click();
      assert.ok(await page.locator('#panel select').count() > 0);
      await page.locator('a[href^="research/explorer.html"]').click();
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

  await browser.close();
  console.log(JSON.stringify({ summaries }));
}
beginBrowser().catch(error => { console.error(error); process.exitCode = 1; });
