/* Battle-background texture tone tools.
 *
 * Unlike the surf/fly models, battle background BMD0 files do not keep the
 * texture and palette lists in one-to-one order: a material picks the palette
 * for its texture by name. This module resolves that binding through the
 * material table, lets the caller hue-shift only the textures it names, and
 * can convert a 4x4 compressed texture to a plain 256-colour indexed texture
 * so it can be recoloured like the rest.
 */
import { parseBmd0 } from './bmd0.js';
import { choosePalette, decodeTexture } from './tex0.js';
import { Reader } from './reader.js';
import { applyToneOperationToPalette } from './palette-tone.js';

const PALETTE_COLORS = { 1: 32, 2: 4, 3: 16, 4: 256, 6: 8 };
const isPaletted = (format) => Object.prototype.hasOwnProperty.call(PALETTE_COLORS, format);

function rgb555ToHsl(v) {
  const r = (v & 31) / 31, g = ((v >> 5) & 31) / 31, b = ((v >> 10) & 31) / 31;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hueToRgb(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

function huePalette(bytes, start, hue, colors, skip0) {
  for (let i = skip0 ? 1 : 0; i < colors; i++) {
    const at = start + i * 2;
    const v = bytes[at] | (bytes[at + 1] << 8);
    const alpha = v & 0x8000;
    const { h, s, l } = rgb555ToHsl(v);
    if (s === 0) continue;
    const [r, g, b] = hslToRgb((h + hue / 360 % 1 + 1) % 1, s, l);
    const r5 = Math.max(0, Math.min(31, Math.round(r * 31)));
    const g5 = Math.max(0, Math.min(31, Math.round(g * 31)));
    const b5 = Math.max(0, Math.min(31, Math.round(b * 31)));
    const out = r5 | (g5 << 5) | (b5 << 10) | alpha;
    bytes[at] = out & 0xff;
    bytes[at + 1] = out >> 8;
  }
}

function resolveTexture(model, tex) {
  const mats = model.models?.[0]?.materials || [];
  const palByName = new Map();
  for (const p of model.palettes || []) if (!palByName.has(p.name)) palByName.set(p.name, p);
  const lower = tex.name.toLowerCase();
  const palNames = new Set();
  for (const mt of mats) {
    if ((mt.texture || '').toLowerCase() === lower && mt.palette) palNames.add(mt.palette);
  }
  let offset = -1, paletteName = null;
  for (const nm of palNames) {
    const p = palByName.get(nm);
    if (p) { offset = p.offset; paletteName = p.name; break; }
  }
  if (offset < 0) {
    const picked = choosePalette(model.palettes || [], tex.name, palNames.size ? [...palNames][0] : null);
    if (picked?.pal) { offset = picked.pal.offset; paletteName = picked.pal.name; }
  }
  return { offset, paletteName };
}

/* Battle-background models pack palettes tightly: a 256-colour texture only
 * stores as many entries as it really uses, and the next palette starts right
 * after. Each palette may only touch the entries before the next one. */
function paletteLimit(model, palData, totalBytes, offset) {
  const starts = [...new Set((model.palettes || []).map((p) => p.offset))].sort((a, b) => a - b);
  const i = starts.indexOf(offset);
  const end = i >= 0 && i + 1 < starts.length ? starts[i + 1] : totalBytes - palData;
  return Math.max(0, Math.floor((end - offset) / 2));
}

export function inspectBgTone(modelBytes) {
  const model = parseBmd0(modelBytes);
  const palData = model.tex0.palData;
  const raw = model.textures.map((t) => {
    const paletted = isPaletted(t.format);
    const { offset, paletteName } = paletted ? resolveTexture(model, t) : { offset: -1, paletteName: null };
    return {
      name: t.name,
      width: t.width,
      height: t.height,
      format: t.format,
      paletted,
      paletteOffset: offset,
      paletteName,
      colors: paletted ? PALETTE_COLORS[t.format] : 0,
      color0Transparent: !!t.color0Transparent,
    };
  });
  const byOffset = new Map();
  for (const t of raw) {
    if (!t.paletted || t.paletteOffset < 0) continue;
    if (!byOffset.has(t.paletteOffset)) byOffset.set(t.paletteOffset, []);
    byOffset.get(t.paletteOffset).push(t.name);
  }
  for (const t of raw) {
    t.sharedWith = t.paletted && t.paletteOffset >= 0
      ? byOffset.get(t.paletteOffset).filter((n) => n !== t.name)
      : [];
    if (t.paletted && t.paletteOffset >= 0) {
      const avail = paletteLimit(model, palData, modelBytes.length, t.paletteOffset);
      if (t.paletteOffset >= modelBytes.length - palData || avail <= 0) {
        t.paletted = false;
        t.paletteOffset = -1;
        t.sharedWith = [];
      } else {
        t.colors = Math.min(t.colors, avail);
      }
    }
  }
  return { textures: raw, compressed4x4: raw.filter((t) => t.format === 5).map((t) => t.name) };
}

/** Hue-shift only the named textures. hues = { textureName: degrees (-180..180) }. */
export function recolorBgTextures(modelBytes, hues = {}) {
  const want = new Map();
  for (const [name, deg] of Object.entries(hues || {})) {
    const h = Number(deg);
    if (Number.isFinite(h) && Math.round(h) % 360 !== 0) want.set(name.toLowerCase(), h);
  }
  if (!want.size) return { bytes: modelBytes.slice(), applied: [], groups: [] };
  const model = parseBmd0(modelBytes);
  const out = modelBytes.slice();
  const palData = model.tex0.palData;
  const byOffset = new Map();
  for (const t of model.textures) {
    const hue = want.get(t.name.toLowerCase());
    if (hue == null) continue;
    if (t.format === 5) throw new Error('4x4 compressed texture must be converted first: ' + t.name);
    if (!isPaletted(t.format)) throw new Error('Texture is not paletted: ' + t.name);
    const { offset } = resolveTexture(model, t);
    if (offset < 0) throw new Error('No palette bound for texture: ' + t.name);
    const colors = Math.min(PALETTE_COLORS[t.format], paletteLimit(model, palData, out.length, offset));
    if (colors <= 0) throw new Error('Palette out of range: ' + t.name);
    if (!byOffset.has(offset)) byOffset.set(offset, { hue, colors, skip0: t.color0Transparent ? 1 : 0, names: [] });
    const g = byOffset.get(offset);
    if (Math.round(g.hue) !== Math.round(hue) || g.colors !== colors) throw new Error('Shared palette needs the same hue for every texture using it');
    g.names.push(t.name);
  }
  for (const [offset, g] of byOffset) huePalette(out, palData + offset, g.hue, g.colors, g.skip0);
  return { bytes: out, applied: [...want.keys()], groups: [...byOffset.values()] };
}

/** Apply pick-and-replace operations to the named textures' palettes.
 * edits = { textureName: [op, ...] } where op = { source:{r,g,b}, target:{r,g,b},
 * tolerance, preserve, mode:'hue'|'neutral'|'exact' }. Shared palettes must carry
 * the same operations for every texture that uses them. */
export function applyBgPaletteEdits(modelBytes, edits = {}) {
  const want = new Map();
  for (const [name, ops] of Object.entries(edits || {})) {
    if (Array.isArray(ops) && ops.length) want.set(name.toLowerCase(), ops);
  }
  if (!want.size) return { bytes: modelBytes.slice(), matched: 0, applied: [] };
  const model = parseBmd0(modelBytes);
  const out = modelBytes.slice();
  const palData = model.tex0.palData;
  const groups = new Map();
  for (const t of model.textures) {
    const ops = want.get(t.name.toLowerCase());
    if (!ops) continue;
    if (t.format === 5) throw new Error('4x4 compressed texture must be converted first: ' + t.name);
    if (!isPaletted(t.format)) throw new Error('Texture is not paletted: ' + t.name);
    const { offset } = resolveTexture(model, t);
    if (offset < 0) throw new Error('No palette bound for texture: ' + t.name);
    const colors = Math.min(PALETTE_COLORS[t.format], paletteLimit(model, palData, out.length, offset));
    if (colors <= 0) throw new Error('Palette out of range: ' + t.name);
    const sig = JSON.stringify(ops);
    const g = groups.get(offset);
    if (g) {
      if (g.sig !== sig || g.colors !== colors) throw new Error('Shared palette needs the same replace rules for every texture using it');
      g.skip0 = g.skip0 || (t.color0Transparent ? 1 : 0);
      g.names.push(t.name);
    } else groups.set(offset, { colors, skip0: t.color0Transparent ? 1 : 0, ops, sig, names: [t.name] });
  }
  let matched = 0;
  for (const [offset, g] of groups) {
    for (const op of g.ops) matched += applyToneOperationToPalette(out, palData + offset, g.colors, g.skip0, op).matched;
  }
  return { bytes: out, matched, applied: [...groups.values()].flatMap((g) => g.names) };
}

const expand5 = (v) => ((v * 255) / 31) | 0;
function to5(c8) {
  for (let v = 0; v < 32; v++) if (expand5(v) === c8) return v;
  throw new Error('Colour cannot be represented in RGB555: ' + c8);
}

/**
 * Rewrite one 4x4 compressed texture as a regular 256-colour indexed texture.
 * The new pixel data is inserted before the old 4x4 block and the new 256-entry
 * palette is appended at the end of the palette area; the file gets larger.
 */
export function convertBg4x4To256(modelBytes, textureName) {
  const src = modelBytes;
  const ro = new Reader(src);
  const model = parseBmd0(src);
  const lower = textureName.toLowerCase();
  const T = model.textures.find((x) => x.name.toLowerCase() === lower);
  if (!T) throw new Error('Texture not found: ' + textureName);
  if (T.format !== 5) return src.slice();
  const mat = model.models?.[0]?.materials?.find((x) => (x.texture || '').toLowerCase() === lower);
  const { pal } = choosePalette(model.palettes, T.name, mat?.palette || null);
  const dec = decodeTexture(ro, model.tex0, T, pal, 'spec');
  if (!dec.rgba) throw new Error('Cannot decode 4x4 texture: ' + (dec.problem || 'unknown'));
  const w = T.width, h = T.height, n = w * h;
  const cnt = new Map();
  for (let i = 0; i < n; i++) {
    if (dec.rgba[i * 4 + 3] !== 255) throw new Error('Transparent 4x4 pixels are not supported');
    const k = (dec.rgba[i * 4] << 16) | (dec.rgba[i * 4 + 1] << 8) | dec.rgba[i * 4 + 2];
    cnt.set(k, (cnt.get(k) || 0) + 1);
  }
  if (cnt.size > 256) throw new Error('Too many colours for a 256-colour palette: ' + cnt.size);
  const colors = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const idxOf = new Map(colors.map((k, i) => [k, i]));
  const pixels = new Uint8Array(n);
  for (let i = 0; i < n; i++) pixels[i] = idxOf.get((dec.rgba[i * 4] << 16) | (dec.rgba[i * 4 + 1] << 8) | dec.rgba[i * 4 + 2]);
  const newPal = new Uint8Array(512);
  const dvPal = new DataView(newPal.buffer);
  for (let i = 0; i < colors.length; i++) {
    const k = colors[i];
    dvPal.setUint16(i * 2, to5((k >> 16) & 255) | (to5((k >> 8) & 255) << 5) | (to5(k & 255) << 10), true);
  }
  const nsec = ro.u16(0x0e); const secs = [];
  for (let i = 0; i < nsec; i++) secs.push(ro.u32(0x10 + 4 * i));
  const tex0 = secs.find((o) => ro.ascii(o, 4) === 'TEX0');
  if (tex0 == null) throw new Error('TEX0 section not found');
  const texDataRel = ro.u32(tex0 + 0x14), texDataSize = ro.u16(tex0 + 0x0c) * 8;
  const t4Rel = ro.u32(tex0 + 0x24), idxRel = ro.u32(tex0 + 0x28), palRel = ro.u32(tex0 + 0x38);
  const palSize = ro.u16(tex0 + 0x30) * 8;
  const blockSize = ro.u32(tex0 + 4);
  if (texDataRel + texDataSize !== t4Rel) throw new Error('Unexpected TEX0 layout: texData does not end at tex4x4');
  if (palRel + palSize !== src.length - tex0) throw new Error('Unexpected TEX0 layout: palette is not at the end of the file');
  if (tex0 + blockSize !== src.length) throw new Error('Unexpected TEX0 layout: TEX0 is not the last section');
  if (texDataSize % 8 !== 0 || palSize % 8 !== 0) throw new Error('Unexpected TEX0 alignment');
  const newTexOffUnits = texDataSize / 8;
  const newPalOffUnits = palSize / 8;
  if (newTexOffUnits > 0xffff || newPalOffUnits > 0xffff) throw new Error('Texture offset table overflow');
  const insPos = tex0 + t4Rel;
  const out = new Uint8Array(src.length + pixels.length + newPal.length);
  out.set(src.subarray(0, insPos), 0);
  out.set(pixels, insPos);
  out.set(src.subarray(insPos), insPos + pixels.length);
  out.set(newPal, src.length + pixels.length);
  const dv = new DataView(out.buffer);
  const ADD = pixels.length + newPal.length;
  dv.setUint32(0x08, out.length, true);
  dv.setUint32(tex0 + 0x04, blockSize + ADD, true);
  dv.setUint16(tex0 + 0x0c, newTexOffUnits + pixels.length / 8, true);
  dv.setUint32(tex0 + 0x24, t4Rel + pixels.length, true);
  dv.setUint32(tex0 + 0x28, idxRel + pixels.length, true);
  dv.setUint32(tex0 + 0x38, palRel + pixels.length, true);
  dv.setUint16(tex0 + 0x30, newPalOffUnits + newPal.length / 8, true);
  const name16 = (at) => {
    let s = '';
    for (let i = 0; i < 16; i++) { const c = out[at + i]; if (!c) break; s += String.fromCharCode(c); }
    return s;
  };
  const texDictOff = tex0 + 0x3c;
  const tCount = out[texDictOff + 1];
  const tDataHdr = texDictOff + 4 + 8 + tCount * 4;
  const tEntry = dv.getUint16(tDataHdr, true);
  const tFirst = tDataHdr + 4;
  let touchedTex = false;
  for (let i = 0; i < tCount; i++) {
    const nm = name16(tFirst + tCount * tEntry + i * 16);
    if (nm.toLowerCase() !== lower) continue;
    const e = tFirst + i * tEntry;
    const oldP = dv.getUint16(e + 2, true);
    const newP = (oldP & ~(7 << 10)) | (4 << 10);
    dv.setUint16(e, newTexOffUnits, true);
    dv.setUint16(e + 2, newP, true);
    touchedTex = true;
  }
  const palDictOff = tex0 + ro.u32(tex0 + 0x34);
  const pCount = out[palDictOff + 1];
  const pDataHdr = palDictOff + 4 + 8 + pCount * 4;
  const pEntry = dv.getUint16(pDataHdr, true);
  const pFirst = pDataHdr + 4;
  let touchedPal = false;
  for (let i = 0; i < pCount; i++) {
    const nm = name16(pFirst + pCount * pEntry + i * 16);
    if (nm.toLowerCase() !== lower) continue;
    const e = pFirst + i * pEntry;
    dv.setUint16(e, newPalOffUnits, true);
    touchedPal = true;
  }
  if (!touchedTex || !touchedPal) throw new Error('Texture or palette entry missing in dictionary');
  return out;
}