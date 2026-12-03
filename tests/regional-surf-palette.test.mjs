/*
 * FireRed Surf: dedicated palette export.
 *   ROM_FIRERED=path/to/firered.gba node --test tests/regional-surf-palette.test.mjs
 * The ROM is never shipped; without it every test skips.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as C from '../app/regional/core.js';
import * as rom from '../app/core/rom.js';
import { buildPaletteLossy, paletteBytes, bgr555, fromBgr555, waterReport, WATER } from '../app/regional/palette.js';

const META = JSON.parse(fs.readFileSync(path.join('app/regional/profiles.json'), 'utf8'));
const FIRERED = process.env.ROM_FIRERED && fs.existsSync(process.env.ROM_FIRERED)
  ? new Uint8Array(fs.readFileSync(process.env.ROM_FIRERED)) : null;
const skip = FIRERED ? false : 'ROM_FIRERED not set';

// A 64 × 96 sheet with transparent gutters and a 15-colour checker, so every
// palette slot is exercised without shipping any art.
const COLORS = [
  [16, 16, 16], [33, 66, 99], [49, 107, 165], [66, 132, 198], [82, 66, 33],
  [99, 115, 123], [140, 123, 74], [140, 156, 173], [173, 156, 99], [189, 206, 222],
  [198, 189, 123], [232, 232, 248], [41, 99, 140], [66, 74, 82], [107, 165, 231],
];
function sheet() {
  const rgba = new Uint8Array(64 * 96 * 4);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 64; x++) {
    if (x < 2 || y < 2 || x > 61 || y > 93) continue;           // transparent gutter
    const rgb = COLORS[(x + y * 3) % COLORS.length];
    rgba.set([...rgb, 255], (y * 64 + x) * 4);
  }
  return rgba;
}

test('surf palette profile locates one primary slot and byte-identical mirrors', { skip }, async () => {
  const info = await C.inspectGba(FIRERED, META);
  assert.ok(info.paletteStock, 'stock palette detected');
  assert.equal(info.paletteOffsets[0], C.paletteBase(META.gba.firered, info.offset));
  assert.ok(info.paletteOffsets.length >= 2, 'mirror copy adopted');
  for (const base of info.paletteOffsets) {
    const stock = paletteBytes(META.gba.firered.palette);
    assert.ok(rom.bytesEqual(FIRERED.subarray(base + 2, base + 32), stock), 'slot starts as the stock palette');
  }
});

test('palette offset follows the located sprite block across FireRed revisions', () => {
  const spec = META.gba.firered;
  // Same block as the baseline (FireRed 1.1): the absolute offset is used unchanged.
  assert.equal(C.paletteBase(spec, spec.blockOffset), spec.paletteOffset);
  // FireRed 1.0 sits 0x70 bytes earlier; the palette has to move with it, otherwise the
  // scan lands in zero padding and every zero run becomes a "mirror".
  assert.equal(C.paletteBase(spec, spec.blockOffset - 0x70), spec.paletteOffset - 0x70);
  // No block information at all: fall back to the profile address.
  assert.equal(C.paletteBase(spec, undefined), spec.paletteOffset);
});

test('BGR555 round trip stays inside five bits per channel', () => {
  for (const rgb of COLORS) {
    const back = fromBgr555(bgr555(rgb));
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(back[c] - rgb[c]) <= 9, `${rgb} → ${back}`);
  }
});

test('export writes the sheet, the palette and nothing else', { skip }, async () => {
  const info = await C.inspectGba(FIRERED, META);
  const rgba = sheet();
  const built = buildPaletteLossy(rgba);
  assert.equal(built.colors, COLORS.length);
  assert.equal(built.merged, false);
  const indices = C.spriteIndices(rgba, built.palette);
  const out = await C.buildGba(FIRERED, info, indices, { palette: built.palette });

  assert.deepEqual(C.encodeSprite(indices, 6), out.subarray(info.offset, info.offset + 3072));

  const expected = paletteBytes(built.palette);
  for (const base of info.paletteOffsets) {
    assert.ok(rom.bytesEqual(out.subarray(base + 2, base + 32), expected), `palette written at 0x${base.toString(16)}`);
  }

  const ranges = [[info.offset, info.offset + 3072], ...info.paletteOffsets.map(b => [b + 2, b + 32])]
    .sort((a, b) => a[0] - b[0]);
  let cursor = 0, changed = 0;
  for (const [start, end] of ranges) {
    for (let i = cursor; i < start; i++) if (out[i] !== FIRERED[i]) changed++;
    cursor = end;
  }
  for (let i = cursor; i < FIRERED.length; i++) if (out[i] !== FIRERED[i]) changed++;
  assert.equal(changed, 0, 'no byte outside the reported writes changed');
  assert.equal(out[0xbd], FIRERED[0xbd], 'header checksum untouched');
  assert.equal(out.length, FIRERED.length);
});

test('stock-mode export leaves the palette alone', { skip }, async () => {
  const info = await C.inspectGba(FIRERED, META);
  const rgba = sheet();
  const indices = C.spriteIndices(rgba, META.gba.firered.palette);
  const out = await C.buildGba(FIRERED, info, indices);
  for (const base of info.paletteOffsets) {
    assert.ok(rom.bytesEqual(out.subarray(base, base + 32), FIRERED.subarray(base, base + 32)), 'palette untouched');
  }
});

test('a patched ROM cannot be patched twice', { skip }, async () => {
  const info = await C.inspectGba(FIRERED, META);
  const rgba = sheet();
  const built = buildPaletteLossy(rgba);
  const out = await C.buildGba(FIRERED, info, C.spriteIndices(rgba, built.palette), { palette: built.palette });
  await assert.rejects(() => C.inspectGba(out, META), /stock Surf sprite block/);
});

test('a non-stock palette blocks by default and is overwritten only on request', { skip }, async () => {
  const info = await C.inspectGba(FIRERED, META);
  const base = C.paletteBase(META.gba.firered, info.offset);
  // Simulate a ROM whose Surf palette already differs from the baseline: every copy is
  // shifted by one 5-bit step, exactly what a foreign colour edit would look like.
  const foreign = new Uint8Array(FIRERED);
  for (const slot of info.paletteOffsets) {
    for (let i = slot + 2; i < slot + 32; i += 2) {
      const value = foreign[i] | (foreign[i + 1] << 8);
      const shifted = value + 0x0421;
      foreign[i] = shifted & 0xff;
      foreign[i + 1] = (shifted >> 8) & 0xff;
    }
  }
  const meta = await C.inspectGba(foreign, META);
  assert.equal(meta.paletteStock, false, 'non-stock palette reported, sprite still stock');
  const slots = C.paletteTargets(foreign, META.gba.firered, { allowCustom: true, blockStart: info.offset });
  assert.equal(slots[0], base);
  assert.ok(slots.length >= 2, 'mirrors adopted from the ROM itself, not the baseline');

  const built = buildPaletteLossy(sheet());
  const indices = C.spriteIndices(sheet(), built.palette);
  await assert.rejects(() => C.buildGba(foreign, meta, indices, { palette: built.palette }),
    /no longer stock/, 'export refuses to clobber without an explicit override');

  const out = await C.buildGba(foreign, meta, indices, { palette: built.palette, allowCustom: true });
  const expected = paletteBytes(built.palette);
  for (const slot of slots) {
    assert.ok(rom.bytesEqual(out.subarray(slot + 2, slot + 32), expected), `overridden slot 0x${slot.toString(16)}`);
  }
  const ranges = [[meta.offset, meta.offset + 3072], ...slots.map(b => [b + 2, b + 32])]
    .sort((a, b) => a[0] - b[0]);
  let cursor = 0, changed = 0;
  for (const [start, end] of ranges) {
    for (let i = cursor; i < start; i++) if (out[i] !== foreign[i]) changed++;
    cursor = end;
  }
  for (let i = cursor; i < foreign.length; i++) if (out[i] !== foreign[i]) changed++;
  assert.equal(changed, 0, 'override touched nothing outside the Surf writes');
  assert.equal(out[0xbd], foreign[0xbd], 'header checksum untouched');
});

test('water-coloured fills are reported before export', () => {
  const palette = [[0, 0, 0], [71, 119, 222], [71, 119, 232], [32, 48, 80], ...Array(11).fill([0, 0, 0])];
  const report = waterReport(palette);
  assert.equal(report.length, 2, 'the two near-water entries are flagged');
  assert.ok(report.every(w => w.distance < 32));
  assert.ok(report[0].fatal && report[0].suggestion, 'near-identical colour is fatal and offers a fix');
  for (const w of report) {
    const fixed = w.suggestion;
    if (!fixed) continue;
    const distance = Math.hypot(fixed[0] - WATER[0], fixed[1] - WATER[1], fixed[2] - WATER[2]);
    assert.ok(distance >= 32, 'suggestion clears the threshold');
  }
  assert.equal(waterReport([[0, 0, 0], [16, 16, 16], ...Array(13).fill([0, 0, 0])]).length, 0, 'dark colours are safe');
});
