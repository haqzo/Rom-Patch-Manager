/*
 * Custom battle disc ("your own picture") — built on the same template principle as the
 * battle-background swap: the template .nsbmd already has the right shape, material and
 * texture (one 512×512 texture). We only re-encode that texture for the user's picture.
 *
 * The one thing the background swap may not do: this template's UVs are TEXEL coordinates
 * (0…512·16 in 4-bit fixed point). Shrinking the texture without shrinking the UVs makes the
 * DS sample past the image and wrap it, so every TEXCOORD command in every display list is
 * multiplied by (newSize / templateSize).
 *
 * image: { width, height, rgba, colors?, bleed? } — width === height, a power of two ≤ 512.
 */
import { parseTemplate, buildFromTemplate } from './bgtemplate.js';
import { parseBmd0 } from './nitro/index.js';

/** Sizes the game can show for a disc texture (power of two, ≥ 8 — the DS texture minimum). */
export const DISC_SIZES = [512, 256, 128, 64, 32, 16, 8];
export const DISC_DEFAULT_SIZE = 256;

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const w16 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; };
const ascii = (b, o, n) => { let s = ''; for (let i = 0; i < n && b[o + i]; i++) s += String.fromCharCode(b[o + i]); return s; };

/** Command → parameter dwords, for walking a GE display list. */
const CMDSIZE = {
  0x00: 0, 0x10: 1, 0x11: 1, 0x12: 1, 0x13: 1, 0x14: 1, 0x15: 1, 0x16: 1, 0x17: 1, 0x18: 1, 0x19: 1, 0x1a: 1, 0x1b: 3, 0x1c: 1,
  0x20: 1, 0x21: 1, 0x22: 1, 0x23: 2, 0x24: 1, 0x25: 1, 0x26: 1, 0x27: 1, 0x28: 1, 0x29: 1, 0x2a: 1, 0x2b: 1,
  0x30: 1, 0x31: 1, 0x32: 1, 0x33: 1, 0x34: 32, 0x40: 1, 0x41: 0, 0x50: 1, 0x60: 1, 0x70: 3, 0x71: 2, 0x72: 1,
};

export function isDiscSize(n) {
  return Number.isInteger(n) && n >= 8 && n <= 512 && (n & (n - 1)) === 0;
}

/** What a disc template offers: its texture name and native size. */
export function discTemplateInfo(templateBytes) {
  if (ascii(templateBytes, 0, 4) !== 'BMD0') throw new Error('Template is not a BMD0 model.');
  const T = parseTemplate(templateBytes);
  if (T.textures.length !== 1) throw new Error('Disc template must have exactly one texture.');
  const t = T.textures[0];
  return { texture: t.name, width: t.width, height: t.height, sizes: DISC_SIZES.filter((n) => n <= Math.min(t.width, t.height)) };
}

/**
 * Replace fully transparent pixels' RGB with their nearest opaque neighbour, so that scaling
 * the picture down does not blend a black/coloured halo into the visible edge.
 */
export function bleedTransparent(rgba, w, h) {
  const out = new Uint8ClampedArray(rgba);
  const done = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) done[i] = out[i * 4 + 3] >= 8 ? 1 : 0;
  const near = (x, y) => {
    for (let r = 1; r <= 6; r++) {
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
        const k = yy * w + xx;
        if (!done[k]) continue;
        sr += out[k * 4]; sg += out[k * 4 + 1]; sb += out[k * 4 + 2]; n++;
      }
      if (n) return [sr / n, sg / n, sb / n];
    }
    return null;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (done[k]) continue;
    const c = near(x, y);
    if (c) { out[k * 4] = c[0]; out[k * 4 + 1] = c[1]; out[k * 4 + 2] = c[2]; }
  }
  return out;
}

/** Multiply every TEXCOORD command (0x22) of every display list by f, in place. */
export function scaleTexcoords(bytes, f) {
  const bmd = parseBmd0(bytes);
  let hit = 0, maxU = 0, maxV = 0;
  for (const model of bmd.models) for (const poly of model.polygons) {
    const dl = poly.displayList;
    if (!dl?.size) continue;
    let l = dl.at;
    const end = Math.min(dl.at + dl.size, bytes.length);
    while (l + 4 <= end) {
      const ids = [bytes[l], bytes[l + 1], bytes[l + 2], bytes[l + 3]];
      l += 4;
      for (const c of ids) {
        const sz = CMDSIZE[c];
        if (sz === undefined) { l = end; break; }
        if (l + sz * 4 > end) { l = end; break; }
        if (c === 0x22) {
          const u = u16(bytes, l), v = u16(bytes, l + 2);
          const nu = Math.min(0xffff, Math.round(u * f)), nv = Math.min(0xffff, Math.round(v * f));
          w16(bytes, l, nu); w16(bytes, l + 2, nv);
          hit++; if (nu > maxU) maxU = nu; if (nv > maxV) maxV = nv;
        }
        l += sz * 4;
      }
    }
  }
  return { texcoords: hit, maxU, maxV };
}

/**
 * Build a disc model from the template and the user's picture.
 * The picture must already be cropped to a square and scaled to `width` (the UI does that on a canvas).
 */
export function buildDisc(templateBytes, image) {
  const T = parseTemplate(templateBytes);
  const tex = T.textures[0];
  const w = image?.width | 0, h = image?.height | 0;
  if (!isDiscSize(w) || w !== h) throw new Error(`Disc picture must be a square power of two from 8 to 512 (got ${w}×${h}).`);
  if (w > Math.min(tex.width, tex.height)) throw new Error(`Disc picture cannot be larger than the template texture (${tex.width}×${tex.height}).`);
  const rgba = image.rgba;
  if (!rgba || rgba.length !== w * h * 4) throw new Error('Disc picture pixels do not match its size.');
  const colors = image.colors === 256 ? 256 : 16;
  const pixels = image.bleed === false ? rgba : bleedTransparent(rgba, w, h);
  let transparentPixels = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 128) transparentPixels++;
  const bytes = buildFromTemplate(templateBytes, { [tex.name]: { width: w, height: h, rgba: pixels, colors, dither: false } }, { maxShrink: 64 });
  const f = w / tex.width;
  const uv = f === 1 ? { texcoords: 0, maxU: 0, maxV: 0 } : scaleTexcoords(bytes, f);
  return { bytes, width: w, height: h, colors, texture: tex.name, uvFactor: f, transparent: transparentPixels > 0, transparentPixels, ...uv };
}
