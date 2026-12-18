/* Hue-shift the paletted textures of a BMD0 surf model.
 *
 * Only the palette tables are touched: texel indices, texture sizes, MDL0 geometry,
 * UVs and animation bytes stay exactly as they were. This keeps the model layout
 * byte-compatible with the slot it will be written back to.
 */
import { inspectTextures } from './texture-edit.js';

function requireThat(ok, msg) { if (!ok) throw new Error(msg); }

/** Palette entry count per Nitro texture format. Format 7 is direct colour (no palette). */
const PALETTE_COLORS = { 1: 32, 2: 4, 3: 16, 4: 256, 6: 8 };
const isPaletted = (format) => Object.prototype.hasOwnProperty.call(PALETTE_COLORS, format);
// Eyes are protected by name. "iris" is the coloured part of the eye, so it
// belongs to the same protected group even though it does not contain "eye".
const isEyeName = (name) => /eye|iris/i.test(name);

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

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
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

function hueGap(a, b) {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

function normalizedRgb(value, label) {
  const rgb = Array.isArray(value) ? value : [value?.r, value?.g, value?.b];
  requireThat(rgb.length === 3 && rgb.every((v) => Number.isFinite(Number(v))), `Invalid ${label} colour`);
  return rgb.map((v) => Math.max(0, Math.min(255, Math.round(Number(v)))));
}

function rgb555Value(rgb) {
  const [r, g, b] = rgb;
  const r5 = Math.max(0, Math.min(31, Math.round(r / 255 * 31)));
  const g5 = Math.max(0, Math.min(31, Math.round(g / 255 * 31)));
  const b5 = Math.max(0, Math.min(31, Math.round(b / 255 * 31)));
  return r5 | (g5 << 5) | (b5 << 10);
}

function paletteTargets(modelBytes, info, scope) {
  const p = inspectTextures(modelBytes);
  const targets = [];
  for (let i = 0; i < p.textures.length; i++) {
    const t = p.textures[i];
    if (scope === 'body' && (!info.bodyPalettes || isEyeName(t.name))) continue;
    requireThat(isPaletted(t.format), `Unsupported texture format ${t.format} (${t.name})`);
    targets.push({ offset: p.palettes[i].offset, colors: PALETTE_COLORS[t.format], skip0: t.color0Transparent });
  }
  requireThat(targets.length > 0, scope === 'body' ? 'No body palette in this model' : 'No palette in this model');
  const unique = new Map();
  for (const t of targets) {
    const prev = unique.get(t.offset);
    if (prev) {
      requireThat(prev.colors === t.colors, 'Ambiguous shared palette size');
      prev.skip0 = prev.skip0 || t.skip0;
    } else unique.set(t.offset, { ...t });
  }
  return { p, unique };
}

function tonePalette(bytes, start, hue, colors, skip0) {
  for (let i = skip0 ? 1 : 0; i < colors; i++) {
    const at = start + i * 2;
    const v = bytes[at] | (bytes[at + 1] << 8);
    const alpha = v & 0x8000;
    const { h, s, l } = rgb555ToHsl(v);
    // A neutral colour has no meaningful hue; leave black/grey exactly as authored.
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

/** Inspect what this model exposes to the tone tool without modifying it. */
export function inspectTone(modelBytes) {
  const p = inspectTextures(modelBytes);
  requireThat(p.textures.length === p.palettes.length, 'Texture/palette count mismatch');
  const textures = p.textures.map((t, i) => ({ ...t, palette: p.palettes[i] }));
  // Without any eye texture there is nothing to protect, so the UI must fall
  // back to whole-model toning instead of offering a body-only scope.
  const hasEye = textures.some((t) => isEyeName(t.name));
  const body = hasEye ? textures.filter((t) => !isEyeName(t.name)) : [];

  // Shared palette offsets are fine, but the same offset may not be used with two palette sizes.
  const owners = new Map();
  for (const t of textures) {
    if (!isPaletted(t.format)) continue;
    const colors = PALETTE_COLORS[t.format];
    const prev = owners.get(t.palette.offset);
    if (prev && prev !== colors) throw new Error('Ambiguous shared palette size');
    owners.set(t.palette.offset, colors);
  }
  for (const [off, colors] of owners) {
    requireThat(off >= 0 && p.palData + off + colors * 2 <= p.texEnd, 'Palette table is too small');
  }
  const offsets = [...owners.keys()].sort((a, b) => a - b);
  for (let i = 1; i < offsets.length; i++) {
    const prev = offsets[i - 1];
    requireThat(offsets[i] >= prev + owners.get(prev) * 2, 'Overlapping palette tables');
  }

  const bodyOffsets = new Set(body.filter((t) => isPaletted(t.format)).map((t) => t.palette.offset));
  const bodyShared = bodyOffsets.size > 0 && textures.some((t) => isEyeName(t.name) && isPaletted(t.format) && bodyOffsets.has(t.palette.offset));
  const formats = [...new Set(textures.map((t) => t.format))].sort((a, b) => a - b);
  return {
    textures: textures.map(({ name, width, height, format, color0Transparent }) => ({ name, width, height, format, color0Transparent, body: hasEye && !isEyeName(name) })),
    palettes: offsets.length,
    bodyPalettes: bodyOffsets.size,
    bodyTextures: body.length,
    formats,
    palettedOnly: formats.every(isPaletted),
    bodyShared,
  };
}

/**
 * @param {Uint8Array} modelBytes
 * @param {number} hue degrees, -180..180
 * @param {'all'|'body'} scope
 */
export function recolorModelPalettes(modelBytes, hue, scope = 'all') {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const info = inspectTone(modelBytes);
  requireThat(Number.isFinite(hue), 'Invalid hue');
  const delta = Math.max(-180, Math.min(180, hue));
  if (delta === 0) return { bytes: new Uint8Array(modelBytes), info, changedPalettes: 0 };

  const p = inspectTextures(modelBytes);
  const targets = [];
  for (let i = 0; i < p.textures.length; i++) {
    const t = p.textures[i];
    if (scope === 'body' && (!info.bodyPalettes || isEyeName(t.name))) continue;
    requireThat(isPaletted(t.format), `Unsupported texture format ${t.format} (${t.name})`);
    targets.push({ offset: p.palettes[i].offset, colors: PALETTE_COLORS[t.format], skip0: t.color0Transparent });
  }
  requireThat(targets.length > 0, scope === 'body' ? 'No body palette in this model' : 'No palette in this model');

  const unique = new Map();
  for (const t of targets) {
    const prev = unique.get(t.offset);
    if (prev) {
      requireThat(prev.colors === t.colors, 'Ambiguous shared palette size');
      prev.skip0 = prev.skip0 || t.skip0;
    } else unique.set(t.offset, { ...t });
  }

  const out = new Uint8Array(modelBytes);
  for (const [off, t] of unique) tonePalette(out, p.palData + off, delta, t.colors, t.skip0);
  return { bytes: out, info, changedPalettes: unique.size };
}

/**
 * Hue-shift only the named texture palettes. Used by the multi-slot surfboard:
 * the deck, rail and logo can be swapped or tinted independently, while the
 * texel indices and every MDL0 byte stay untouched.
 * @param {Uint8Array} modelBytes
 * @param {Record<string, number>} hues texture name → degrees (-180..180)
 */
export function recolorModelTexturePalettes(modelBytes, hues = {}) {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const p = inspectTextures(modelBytes);
  requireThat(p.textures.length === p.palettes.length, 'Texture/palette count mismatch');
  const out = new Uint8Array(modelBytes);
  const seen = new Map();
  let changedPalettes = 0;
  for (let i = 0; i < p.textures.length; i++) {
    const t = p.textures[i];
    const raw = hues?.[t.name];
    if (raw == null) continue;
    const delta = Math.max(-180, Math.min(180, Number(raw)));
    if (!Number.isFinite(delta) || delta === 0) continue;
    requireThat(isPaletted(t.format), `Unsupported texture format ${t.format} (${t.name})`);
    const pj = p.palettes.findIndex((x) => x.name === t.name || x.name === `${t.name}_pl` || x.name.includes(t.name));
    const palette = p.palettes[pj >= 0 ? pj : i];
    requireThat(palette, `Missing palette for ${t.name}`);
    const prev = seen.get(palette.offset);
    if (prev) {
      requireThat(prev.delta === delta && prev.colors === PALETTE_COLORS[t.format], 'Conflicting hue for a shared palette');
      continue;
    }
    seen.set(palette.offset, { delta, colors: PALETTE_COLORS[t.format] });
    tonePalette(out, p.palData + palette.offset, delta, PALETTE_COLORS[t.format], t.color0Transparent);
    changedPalettes += 1;
  }
  return { bytes: out, changedPalettes };
}

/**
 * Apply one pick-and-replace operation to a single palette table.
 * Mirrors recolorModelPaletteFamily/Neutral/Exact, but restricted to the
 * palette owned by one named surfboard texture.
 */
export function applyToneOperationToPalette(bytes, start, colors, skip0, op) {
  const source = normalizedRgb(op?.source, 'source');
  const target = normalizedRgb(op?.target, 'target');
  const mode = op?.mode === 'exact' ? 'exact' : op?.mode === 'neutral' ? 'neutral' : 'hue';
  const tolerance = Math.max(0, Math.min(60, Number(op?.tolerance ?? 20)));
  const preserve = op?.preserve !== false;
  const src = rgbToHsl(...source);
  const dst = rgbToHsl(...target);
  requireThat(mode !== 'hue' || src.s >= 0.06, 'Source colour has no hue');
  const src555 = rgb555Value(source);
  let matched = 0, changed = false;
  for (let i = skip0 ? 1 : 0; i < colors; i++) {
    const at = start + i * 2;
    const v = bytes[at] | (bytes[at + 1] << 8);
    const alpha = v & 0x8000;
    const { h, s, l } = rgb555ToHsl(v);
    if (mode === 'exact') {
      if ((v & 0x7fff) !== src555) continue;
    } else if (mode === 'neutral') {
      if (s >= 0.08 || l < 0.03 || l > 0.97) continue;
      if (Math.abs(l - src.l) > tolerance / 100 + 1e-9) continue;
    } else {
      if (s < 0.08 || l < 0.03 || l > 0.97) continue;
      if (hueGap(h, src.h) > tolerance / 360) continue;
    }
    matched += 1;
    const nextL = preserve ? l : dst.l;
    const [r, g, b] = hslToRgb(dst.h, dst.s, nextL);
    const next = rgb555Value([r * 255, g * 255, b * 255]) | alpha;
    if (next !== v) {
      bytes[at] = next & 0xff;
      bytes[at + 1] = next >> 8;
      changed = true;
    }
  }
  return { matched, changed };
}

/**
 * Pick-and-replace operations scoped by texture name. Each key in `edits`
 * names one texture (deck/rail/logo) and holds the ordered operations for its
 * palette. Shared palettes must receive identical operations, otherwise the
 * call fails closed so one slot cannot silently recolour another slot.
 * @param {Uint8Array} modelBytes
 * @param {Record<string, Array<{source:{r:number,g:number,b:number},target:{r:number,g:number,b:number},tolerance?:number,preserve?:boolean,mode?:'hue'|'neutral'|'exact'}>>} edits
 */
export function recolorModelTexturePaletteEdits(modelBytes, edits = {}) {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const p = inspectTextures(modelBytes);
  requireThat(p.textures.length === p.palettes.length, 'Texture/palette count mismatch');
  const out = new Uint8Array(modelBytes);
  const groups = new Map();
  for (let i = 0; i < p.textures.length; i++) {
    const t = p.textures[i];
    const ops = edits?.[t.name];
    if (!ops || !ops.length) continue;
    requireThat(isPaletted(t.format), `Unsupported texture format ${t.format} (${t.name})`);
    const palette = p.palettes[i];
    requireThat(palette, `Missing palette for ${t.name}`);
    const key = palette.offset;
    let group = groups.get(key);
    if (!group) group = { colors: PALETTE_COLORS[t.format], skip0: false, names: [] };
    else requireThat(group.colors === PALETTE_COLORS[t.format], 'Ambiguous shared palette size');
    group.names.push(t.name);
    group.skip0 = group.skip0 || t.color0Transparent;
    groups.set(key, group);
  }
  let matched = 0, changedPalettes = 0;
  const matchedByTexture = Object.create(null);
  for (const [off, group] of groups) {
    // If a palette is shared, every texture using it must carry the same edits.
    const namesWithOps = group.names.filter((name) => Array.isArray(edits?.[name]) && edits[name].length);
    const owners = p.textures
      .map((t, i) => ({ name: t.name, off: p.palettes[i]?.offset }))
      .filter((t) => t.off === off)
      .map((t) => t.name);
    requireThat(namesWithOps.length === owners.length, 'Conflicting edits for a shared palette');
    const first = edits[namesWithOps[0]];
    const signature = JSON.stringify(first);
    for (const name of namesWithOps.slice(1)) requireThat(JSON.stringify(edits[name]) === signature, 'Conflicting edits for a shared palette');
    let paletteChanged = false;
    let groupMatched = 0;
    for (const op of first) {
      const result = applyToneOperationToPalette(out, p.palData + off, group.colors, group.skip0, op);
      matched += result.matched;
      groupMatched += result.matched;
      paletteChanged = paletteChanged || result.changed;
    }
    for (const name of namesWithOps) matchedByTexture[name] = (matchedByTexture[name] || 0) + groupMatched;
    if (paletteChanged) changedPalettes += 1;
  }
  return { bytes: out, matched, changedPalettes, matchedByTexture };
}

/**
 * Replace one hue family with a target colour while keeping the authored
 * light-to-dark ramp. The lookup is palette-only: texel indices, geometry and
 * animation bytes are untouched.
 * @param {Uint8Array} modelBytes
 * @param {{source:{r:number,g:number,b:number},target:{r:number,g:number,b:number},tolerance?:number,preserveShade?:boolean,scope?:'all'|'body'}} options
 */
export function recolorModelPaletteFamily(modelBytes, options = {}) {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const info = inspectTone(modelBytes);
  const source = normalizedRgb(options.source, 'source');
  const target = normalizedRgb(options.target, 'target');
  const src = rgbToHsl(...source);
  requireThat(src.s >= 0.06, 'Source colour has no hue');
  const dst = rgbToHsl(...target);
  const tolerance = Math.max(0, Math.min(60, Number(options.tolerance ?? 20))) / 360;
  const preserveShade = options.preserveShade !== false;
  const scope = options.scope === 'body' ? 'body' : 'all';

  const p = inspectTextures(modelBytes);
  const targets = [];
  for (let i = 0; i < p.textures.length; i++) {
    const t = p.textures[i];
    if (scope === 'body' && (!info.bodyPalettes || isEyeName(t.name))) continue;
    requireThat(isPaletted(t.format), `Unsupported texture format ${t.format} (${t.name})`);
    targets.push({ offset: p.palettes[i].offset, colors: PALETTE_COLORS[t.format], skip0: t.color0Transparent });
  }
  requireThat(targets.length > 0, scope === 'body' ? 'No body palette in this model' : 'No palette in this model');

  const unique = new Map();
  for (const t of targets) {
    const prev = unique.get(t.offset);
    if (prev) {
      requireThat(prev.colors === t.colors, 'Ambiguous shared palette size');
      prev.skip0 = prev.skip0 || t.skip0;
    } else unique.set(t.offset, { ...t });
  }

  const out = new Uint8Array(modelBytes);
  let matched = 0;
  let changedPalettes = 0;
  for (const [off, t] of unique) {
    let paletteChanged = false;
    for (let i = t.skip0 ? 1 : 0; i < t.colors; i++) {
      const at = p.palData + off + i * 2;
      const v = out[at] | (out[at + 1] << 8);
      const alpha = v & 0x8000;
      const { h, s, l } = rgb555ToHsl(v);
      // Keep outlines, specular highlights and neutrals out of the family.
      if (s < 0.08 || l < 0.03 || l > 0.97) continue;
      if (hueGap(h, src.h) > tolerance) continue;
      matched += 1;
      const nextH = dst.h;
      const nextS = dst.s;
      const nextL = preserveShade ? l : dst.l;
      const [r, g, b] = hslToRgb(nextH, nextS, nextL);
      const r5 = Math.max(0, Math.min(31, Math.round(r * 31)));
      const g5 = Math.max(0, Math.min(31, Math.round(g * 31)));
      const b5 = Math.max(0, Math.min(31, Math.round(b * 31)));
      const next = r5 | (g5 << 5) | (b5 << 10) | alpha;
      if (next !== v) {
        out[at] = next & 0xff;
        out[at + 1] = next >> 8;
        paletteChanged = true;
      }
    }
    if (paletteChanged) changedPalettes += 1;
  }
  return { bytes: out, info, matched, changedPalettes };
}

/**
 * Recolour neutral greys within a luminance band around the sampled colour.
 * The band makes dark and light grey ramps keep their authored shading; only
 * the hue/saturation comes from the target colour.
 */
export function recolorModelPaletteNeutral(modelBytes, options = {}) {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const info = inspectTone(modelBytes);
  const source = normalizedRgb(options.source, 'source');
  const target = normalizedRgb(options.target, 'target');
  const src = rgbToHsl(...source);
  const dst = rgbToHsl(...target);
  const band = Math.max(0, Math.min(60, Number(options.tolerance ?? 20))) / 100;
  const preserveShade = options.preserveShade !== false;
  const scope = options.scope === 'body' ? 'body' : 'all';
  const { p, unique } = paletteTargets(modelBytes, info, scope);

  const out = new Uint8Array(modelBytes);
  let matched = 0;
  let changedPalettes = 0;
  for (const [off, t] of unique) {
    let paletteChanged = false;
    for (let i = t.skip0 ? 1 : 0; i < t.colors; i++) {
      const at = p.palData + off + i * 2;
      const v = out[at] | (out[at + 1] << 8);
      const alpha = v & 0x8000;
      const { s, l } = rgb555ToHsl(v);
      if (s >= 0.08 || l < 0.03 || l > 0.97) continue;
      if (Math.abs(l - src.l) > band + 1e-9) continue;
      matched += 1;
      const nextL = preserveShade ? l : dst.l;
      const [r, g, b] = hslToRgb(dst.h, dst.s, nextL);
      const next = rgb555Value([r * 255, g * 255, b * 255]) | alpha;
      if (next !== v) {
        out[at] = next & 0xff;
        out[at + 1] = next >> 8;
        paletteChanged = true;
      }
    }
    if (paletteChanged) changedPalettes += 1;
  }
  return { bytes: out, info, matched, changedPalettes };
}

/**
 * Replace only palette entries whose RGB555 value is exactly the sampled
 * colour. This is the literal "what you click is what changes" path.
 */
export function recolorModelPaletteExact(modelBytes, options = {}) {
  requireThat(modelBytes instanceof Uint8Array, 'Invalid model');
  const info = inspectTone(modelBytes);
  const source = normalizedRgb(options.source, 'source');
  const target = normalizedRgb(options.target, 'target');
  const dst = rgbToHsl(...target);
  const preserveShade = options.preserveShade !== false;
  const scope = options.scope === 'body' ? 'body' : 'all';
  const src555 = rgb555Value(source);
  const { p, unique } = paletteTargets(modelBytes, info, scope);

  const out = new Uint8Array(modelBytes);
  let matched = 0;
  let changedPalettes = 0;
  for (const [off, t] of unique) {
    let paletteChanged = false;
    for (let i = t.skip0 ? 1 : 0; i < t.colors; i++) {
      const at = p.palData + off + i * 2;
      const v = out[at] | (out[at + 1] << 8);
      if ((v & 0x7fff) !== src555) continue;
      const alpha = v & 0x8000;
      matched += 1;
      const nextL = preserveShade ? rgb555ToHsl(v).l : dst.l;
      const [r, g, b] = hslToRgb(dst.h, dst.s, nextL);
      const next = rgb555Value([r * 255, g * 255, b * 255]) | alpha;
      if (next !== v) {
        out[at] = next & 0xff;
        out[at + 1] = next >> 8;
        paletteChanged = true;
      }
    }
    if (paletteChanged) changedPalettes += 1;
  }
  return { bytes: out, info, matched, changedPalettes };
}
