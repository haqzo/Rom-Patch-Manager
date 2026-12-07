/*
 * Custom battle disc: the DIY template's texture is swapped for the user's picture and every
 * TEXCOORD is retargeted to the new size. These checks run on the real template that ships in
 * the library, so a broken template or a broken UV retarget fails here and not in game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as rom from '../app/core/rom.js';
import { checkModel } from '../app/core/check.js';
import { parseTemplate } from '../app/core/bgtemplate.js';
import { modelHeader, platformWrites, platformAssignments } from '../app/core/platforms.js';
import { DISC_SIZES, isDiscSize, discTemplateInfo, buildDisc, scaleTexcoords, bleedTransparent } from '../app/core/platform-template.js';

const LIB = JSON.parse(fs.readFileSync('app/library/library.json', 'utf8'));
const getFile = (n) => new Uint8Array(fs.readFileSync(path.join('app/library/files', n)));
const TPL = LIB.platforms.templates.find((t) => t.id === 'diy-disc');
const tplBytes = getFile(TPL.file);

/** Red disc on a transparent square — the shape a disc picture normally has. */
function discPicture(size, { colors = 16, full = false } = {}) {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const r = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const inside = full || (x - r + 0.5) ** 2 + (y - r + 0.5) ** 2 <= (r - 1) ** 2;
    rgba[i] = 220; rgba[i + 1] = 40; rgba[i + 2] = 40; rgba[i + 3] = inside ? 255 : 0;
  }
  return { width: size, height: size, rgba, colors };
}

test('disc template offers the sizes the game accepts', () => {
  assert.ok(TPL, 'library has a diy-disc template');
  assert.equal(TPL.by, 'MaToRiuKo');
  const info = discTemplateInfo(tplBytes);
  assert.equal(info.texture, 'tp512_png');
  assert.equal(info.width, 512);
  assert.equal(info.height, 512);
  assert.deepEqual(info.sizes, DISC_SIZES);
  assert.ok(isDiscSize(512) && isDiscSize(32) && isDiscSize(8));
  assert.ok(!isDiscSize(0) && !isDiscSize(100) && !isDiscSize(1024) && !isDiscSize(48));
});

test('every size produces a valid model with retargeted UVs', () => {
  for (const size of [512, 256, 128, 64, 32, 16, 8]) {
    for (const colors of [16, 256]) {
      const out = buildDisc(tplBytes, discPicture(size, { colors, full: true }));
      const { bytes } = out;
      assert.ok(modelHeader(bytes), `${size}/${colors}: BMD0 header`);
      assert.deepEqual(checkModel(bytes).errors, [], `${size}/${colors}: model errors`);
      const T = parseTemplate(bytes);
      assert.equal(T.textures.length, 1);
      assert.equal(T.textures[0].width, size);
      assert.equal(T.textures[0].height, size);
      assert.equal(T.textures[0].name, 'tp512_png');
      assert.equal(T.textures[0].fmt, colors === 16 ? 3 : 4);
      assert.equal(out.uvFactor, size / 512);
      if (size < 512) {
        assert.ok(out.texcoords > 0, `${size}: texcoords were found and scaled`);
        assert.ok(out.maxU <= size * 16 && out.maxV <= size * 16, `${size}: UVs stay inside the texture (max ${out.maxU}/${out.maxV})`);
      } else {
        assert.equal(out.texcoords, 0, '512 keeps the template UVs untouched');
      }
    }
  }
});

test('geometry and materials survive: only TEXCOORD payload bytes differ', () => {
  const big = buildDisc(tplBytes, discPicture(512, { full: true })).bytes;
  const small = buildDisc(tplBytes, discPicture(32, { full: true })).bytes;
  // MDL0 sits right after the 0x18 header in both files
  const tplMdl = rom.u32(tplBytes, 0x10);
  const bigMdl = rom.u32(big, 0x10), smallMdl = rom.u32(small, 0x10);
  assert.equal(bigMdl, tplMdl, 'MDL0 keeps its offset when the texture is untouched in size');
  assert.equal(rom.u32(small, 0x10), smallMdl);
  const len = rom.u32(tplBytes, 0x14) - 0x18; // MDL0 length = TEX0 offset − header/model offset
  assert.deepEqual(big.slice(bigMdl, bigMdl + len), tplBytes.slice(tplMdl, tplMdl + len), '512 output keeps MDL0 byte for byte');
  // 32 px: UV edits only, and never more than 4 bytes per texcoord command
  let diff = 0;
  for (let i = 0; i < len; i++) if (small[smallMdl + i] !== tplBytes[tplMdl + i]) diff++;
  const scaled = buildDisc(tplBytes, discPicture(32, { full: true })).texcoords;
  assert.ok(diff > 0 && diff <= scaled * 4, `only TEXCOORD payloads changed (${diff} bytes / ${scaled} commands)`);
});

test('transparent pixels switch the colour-0 transparency bit on', () => {
  const hole = buildDisc(tplBytes, discPicture(128)).bytes;
  assert.equal(parseTemplate(hole).textures[0].transparent, true, 'disc picture with transparent corners');
  const solid = buildDisc(tplBytes, discPicture(128, { full: true })).bytes;
  assert.equal(parseTemplate(solid).textures[0].transparent, false, 'fully opaque picture needs no transparency');
});

test('the build reports whether it kept transparency, for the UI', () => {
  const hole = buildDisc(tplBytes, discPicture(128));
  assert.equal(hole.transparent, true);
  assert.ok(hole.transparentPixels > 0, 'counts the pixels the game will drop');
  const solid = buildDisc(tplBytes, discPicture(128, { full: true }));
  assert.equal(solid.transparent, false);
  assert.equal(solid.transparentPixels, 0);
});

test('bad pictures are rejected, not silently resized', () => {
  const img = discPicture(64);
  assert.throws(() => buildDisc(tplBytes, { ...img, width: 100, height: 100, rgba: new Uint8ClampedArray(100 * 100 * 4) }), /square power of two/);
  assert.throws(() => buildDisc(tplBytes, { ...img, width: 64, height: 32, rgba: new Uint8ClampedArray(64 * 32 * 4) }), /square power of two/);
  assert.throws(() => buildDisc(tplBytes, { ...img, width: 1024, height: 1024, rgba: new Uint8ClampedArray(1024 * 1024 * 4) }), /square power of two|larger than the template/);
  assert.throws(() => buildDisc(tplBytes, { width: 32, height: 32, rgba: new Uint8ClampedArray(32) }), /do not match/);
});

test('edge bleed keeps colour out of the transparent border', () => {
  const rgba = new Uint8ClampedArray([255, 255, 255, 0, 255, 255, 255, 0, 10, 20, 30, 255, 40, 50, 60, 255]);
  const out = bleedTransparent(rgba, 2, 2);
  assert.equal(out[3], 0, 'alpha is untouched');
  assert.ok(out[0] < 60 && out[0] >= 10, 'transparent pixel borrows the nearby opaque colour');
  assert.deepEqual([...out.slice(8)], [10, 20, 30, 255, 40, 50, 60, 255], 'opaque pixels never change');
  assert.deepEqual([...rgba.slice(0, 3)], [255, 255, 255], 'input is not mutated');
});

/** Decode a built disc's 4bpp texture: index grid + palette, exactly as the game reads it. */
function decodeDisc(bytes) {
  const T = parseTemplate(bytes);
  const t = T.textures[0];
  const base = T.tda + t.offset, palAt = T.pda + T.palettes[0].offset;
  const w = t.width, h = t.height, rowBytes = Math.ceil(w / 8) * 4;
  const pal = [];
  for (let k = 0; k < 16; k++) {
    const v = bytes[palAt + k * 2] | (bytes[palAt + k * 2 + 1] << 8);
    pal.push([Math.round((v & 31) * 255 / 31), Math.round((((v >> 5) & 31)) * 255 / 31), Math.round((((v >> 10) & 31)) * 255 / 31)]);
  }
  const idx = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const byte = bytes[base + y * rowBytes + (x >> 1)];
    idx[y * w + x] = x & 1 ? byte >> 4 : byte & 15;
  }
  return { w, h, idx, pal };
}

/** Cyan disc, white ring, small red dot — the usual hand-made disc drawing, at 512. */
function drawnDisc(size) {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const d = Math.hypot(x - c, y - c) / (size / 2);
    if (d > 0.95) continue;
    const rgb = d < 0.09 ? [220, 40, 40] : d < 0.55 ? [245, 245, 240] : [60, 220, 220];
    rgba[i] = rgb[0]; rgba[i + 1] = rgb[1]; rgba[i + 2] = rgb[2]; rgba[i + 3] = 255;
  }
  return rgba;
}

/** Box-filter a 512 drawing down to `size`, which is what the browser canvas does and what
 *  creates the many in-between colours that send the quantiser down the median-cut path. */
function shrink(rgba512, size) {
  const k = 512 / size, out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const i = ((y * k + dy) * 512 + x * k + dx) * 4;
      r += rgba512[i]; g += rgba512[i + 1]; b += rgba512[i + 2]; a += rgba512[i + 3]; n++;
    }
    const o = (y * size + x) * 4;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
  }
  return out;
}

test('a flat-colour drawing keeps its colours: no dithered specks', () => {
  const src = drawnDisc(512);
  for (const size of [128, 64]) {
    const built = buildDisc(tplBytes, { width: size, height: size, rgba: shrink(src, size), colors: 16 });
    const { w, h, idx, pal } = decodeDisc(built.bytes);
    const c = (w - 1) / 2;
    let stray = 0, red = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = idx[y * w + x];
      if (!i) continue;
      const [r, g, b] = pal[i];
      const isRed = r > 150 && g < 140 && b < 140;
      if (!isRed) continue;
      red++;
      if (Math.hypot(x - c, y - c) / (w / 2) > 0.2) stray++;
    }
    assert.ok(red > 0, `${size}×${size} keeps the red centre`);
    assert.ok(stray <= 2, `${size}×${size} must not scatter red specks over the disc (got ${stray})`);
  }
});

test('a custom disc reaches the ROM plan as one write per member', () => {  const built = buildDisc(tplBytes, discPicture(64));
  const picks = { items: {}, battle: {}, platforms: { 3: { kind: 'custom', id: 'c1' }, 4: { kind: 'custom', id: 'c1' } }, extras: [], custom: [],
    platformCustoms: { c1: { id: 'c1', name: '自定义圆盘 64×64', width: 64, colors: 16, bytes: built.bytes } } };
  const a = platformAssignments(picks, LIB);
  assert.equal(a.get(3).kind, 'custom');
  assert.equal(a.get(3).custom.width, 64);
  const stock = { models: {}, valid: [] };
  const writes = platformWrites(picks, LIB, getFile, { target: null, stock });
  assert.equal(writes.length, 1, 'both members of the same custom disc share one file');
  const group = writes[0];
  assert.equal(group.members.length, 2);
  assert.deepEqual([...group.members].sort(), [3, 4]);
  assert.equal(group.custom.id, 'c1');
  assert.ok(group.writes.every((w) => w.path === 'a/0/1/1' && rom.bytesEqual(w.data, built.bytes)), 'each member gets the custom bytes');
  assert.deepEqual(group.writes.map((w) => w.member).sort(), [3, 4]);
});
