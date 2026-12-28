/*
 * Pixel-level hue shift and pick-and-replace for RGBA images (town map layers).
 *
 * Mirrors the model palette tone tool's matching rules, but works directly on
 * 8-bit RGBA pixels so a layer PNG can be recoloured without leaving the app.
 */

export const TONE_DEFAULT_TARGET = Object.freeze({ r: 255, g: 102, b: 204 });
export const TONE_DEFAULT_TOLERANCE = 20;

export function toneColorCopy(value) {
  if (!value) return null;
  const rgb = [value.r, value.g, value.b].map(Number);
  if (!rgb.every((v) => Number.isFinite(v))) return null;
  return {
    r: Math.max(0, Math.min(255, Math.round(rgb[0]))),
    g: Math.max(0, Math.min(255, Math.round(rgb[1]))),
    b: Math.max(0, Math.min(255, Math.round(rgb[2]))),
  };
}

export function toneSaturation(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  if (max === min) return 0;
  const l = (max + min) / 2, d = max - min;
  return l > 0.5 ? d / (2 - max - min) : d / (max + min);
}

export function toneHex(c) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}

export function toneRgbFromHex(value) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(value ?? '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function toneEditCopy(edit) {
  const source = toneColorCopy(edit?.source);
  const target = toneColorCopy(edit?.target);
  if (!source || !target) return null;
  const neutral = toneSaturation(source.r, source.g, source.b) < 0.06;
  const mode = edit?.mode === 'exact' || edit?.mode === 'neutral' || edit?.mode === 'hue'
    ? edit.mode
    : (neutral ? 'neutral' : 'hue');
  return {
    source,
    target,
    tolerance: Math.max(0, Math.min(60, Math.round(Number(edit?.tolerance ?? TONE_DEFAULT_TOLERANCE)))),
    preserve: edit?.preserve !== false,
    mode,
  };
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

function hueGap(a, b) {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

export function toneHueShiftRgba(rgba, degrees) {
  const out = new Uint8ClampedArray(rgba);
  const delta = Math.max(-180, Math.min(180, Number(degrees) || 0));
  if (!delta) return out;
  const shift = delta / 360;
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const { h, s, l } = rgbToHsl(out[i], out[i + 1], out[i + 2]);
    if (s === 0) continue;
    const [r, g, b] = hslToRgb((h + shift % 1 + 1) % 1, s, l);
    out[i] = Math.round(r * 255);
    out[i + 1] = Math.round(g * 255);
    out[i + 2] = Math.round(b * 255);
  }
  return out;
}

function applyPickOp(data, op) {
  const edit = toneEditCopy(op);
  if (!edit) return 0;
  const src = rgbToHsl(edit.source.r, edit.source.g, edit.source.b);
  const dst = rgbToHsl(edit.target.r, edit.target.g, edit.target.b);
  const tolerance = edit.tolerance;
  const band = tolerance / 100;
  const hueTol = tolerance / 360;
  let matched = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    let l, s, h;
    if (edit.mode === 'exact') {
      if (r !== edit.source.r || g !== edit.source.g || b !== edit.source.b) continue;
      ({ s, l } = rgbToHsl(r, g, b));
      h = 0;
    } else {
      ({ h, s, l } = rgbToHsl(r, g, b));
      if (edit.mode === 'neutral') {
        if (s >= 0.08 || l < 0.03 || l > 0.97) continue;
        if (Math.abs(l - src.l) > band + 1e-9) continue;
      } else {
        if (s < 0.08 || l < 0.03 || l > 0.97) continue;
        if (hueGap(h, src.h) > hueTol) continue;
      }
    }
    matched += 1;
    const nextL = edit.preserve ? l : dst.l;
    const [nr, ng, nb] = hslToRgb(dst.h, dst.s, nextL);
    data[i] = Math.round(nr * 255);
    data[i + 1] = Math.round(ng * 255);
    data[i + 2] = Math.round(nb * 255);
  }
  return matched;
}

export function tonePickOpsRgba(rgba, ops = []) {
  const out = new Uint8ClampedArray(rgba);
  let matched = 0;
  for (const op of ops) matched = applyPickOp(out, op);
  return { rgba: out, matched };
}

export function toneApplyRgba(rgba, options = {}) {
  if (options.mode === 'pick') return tonePickOpsRgba(rgba, options.ops || []);
  return { rgba: toneHueShiftRgba(rgba, options.hue || 0), matched: null };
}

export function toneRgbaSame(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}