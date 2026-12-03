/* Surf palette builder: image colours → BGR555 palette + 15 index colours.
   Weights match core.spriteIndices so mapping and quantisation agree. */
export const WEIGHT = Object.freeze([2, 4, 3]);
export const WATER = Object.freeze([71, 119, 222]); // FireRed field water reference
export const WATER_WARN = 32;                        // close to water ⇒ fills vanish
export const WATER_FATAL = 40;

const clamp255 = v => v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function bgr555([r, g, b]) {
  return (r * 31 / 255 + 0.5 | 0) | ((g * 31 / 255 + 0.5 | 0) << 5) | ((b * 31 / 255 + 0.5 | 0) << 10);
}
export function fromBgr555(value) {
  const v = value & 0x7FFF;
  return [clamp255((v & 31) * 255 / 31), clamp255(((v >> 5) & 31) * 255 / 31), clamp255(((v >> 10) & 31) * 255 / 31)];
}
export function colorDistance(a, b) {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}
function weighted(a, b) {
  return (a[0] - b[0]) ** 2 * WEIGHT[0] + (a[1] - b[1]) ** 2 * WEIGHT[1] + (a[2] - b[2]) ** 2 * WEIGHT[2];
}
export function nearest(color, palette) {
  let best = 1, dist = Infinity;
  for (let k = 1; k < 16; k++) {
    const entry = palette[k]; if (!entry) continue;
    const d = weighted(color, entry);
    if (d < dist) { best = k; dist = d; }
  }
  return best;
}

/* Weighted median cut. Colours arrive as {rgb,count}; we split the bucket with the
   widest channel range until we have `limit` buckets. */
function medianCut(colors, limit) {
  let buckets = [colors];
  while (buckets.length < limit) {
    let pick = -1, score = -1;
    buckets.forEach((bucket, i) => {
      if (bucket.length < 2) return;
      let range = 0;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const { rgb } of bucket) { if (rgb[c] < lo) lo = rgb[c]; if (rgb[c] > hi) hi = rgb[c]; }
        range = Math.max(range, (hi - lo) * WEIGHT[c]);
      }
      if (range > score) { score = range; pick = i; }
    });
    if (pick < 0) break;
    const bucket = buckets[pick];
    let axis = 0, spread = -1;
    for (let c = 0; c < 3; c++) {
      let lo = 255, hi = 0;
      for (const { rgb } of bucket) { if (rgb[c] < lo) lo = rgb[c]; if (rgb[c] > hi) hi = rgb[c]; }
      if ((hi - lo) * WEIGHT[c] > spread) { spread = (hi - lo) * WEIGHT[c]; axis = c; }
    }
    const sorted = [...bucket].sort((a, b) => a.rgb[axis] - b.rgb[axis]);
    const total = sorted.reduce((sum, c) => sum + c.count, 0);
    let running = 0, cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      running += sorted[i].count;
      cut = i + 1;
      if (running >= total / 2) break;
    }
    buckets.splice(pick, 1, sorted.slice(0, cut), sorted.slice(cut));
  }
  return buckets.filter(b => b.length).map(bucket => {
    const count = bucket.reduce((sum, c) => sum + c.count, 0) || 1;
    const rgb = [0, 0, 0].map((_, c) => clamp255(bucket.reduce((sum, x) => sum + x.rgb[c] * x.count, 0) / count));
    return rgb;
  });
}

/* Read a native 64 × 96 sheet and produce a 16-entry palette (index 0 unused)
   plus 4bpp-ready indices. Throws the same way core.spriteIndices does. */
export function buildPalette(rgba, limit = 15) {
  if (!(rgba?.length === 64 * 96 * 4)) throw new Error('Expected native 64 × 96 riderless sprite sheet');
  const counts = new Map();
  for (let i = 0; i < 64 * 96; i++) {
    const j = i * 4, alpha = rgba[j + 3];
    if (alpha !== 0 && alpha !== 255) throw new Error('Sprite transparency must be fully opaque or transparent');
    if (alpha === 0) continue;
    const key = (rgba[j] << 16) | (rgba[j + 1] << 8) | rgba[j + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (!counts.size) throw new Error('Sprite sheet is empty');
  const colors = [...counts.entries()].map(([key, count]) => ({ rgb: [(key >> 16) & 255, (key >> 8) & 255, key & 255], count }));
  if (colors.length > limit) throw new Error(`Sprite sheet exceeds ${limit} visible colours`);
  colors.sort((a, b) => luma(a.rgb) - luma(b.rgb));
  const palette = [[0, 0, 0]];
  for (const color of colors) palette.push(color.rgb);
  while (palette.length < 16) palette.push([0, 0, 0]);
  const indices = new Uint8Array(64 * 96);
  for (let i = 0; i < 64 * 96; i++) {
    const j = i * 4;
    if (rgba[j + 3] === 0) continue;
    indices[i] = nearest([rgba[j], rgba[j + 1], rgba[j + 2]], palette);
  }
  return { palette, indices, colors: colors.length, merged: false };
}

/* Same builder, but tolerant: over-limit sheets are reduced instead of rejected. */
export function buildPaletteLossy(rgba, limit = 15) {
  try { return buildPalette(rgba, limit); }
  catch (error) {
    if (!/exceeds/.test(error.message)) throw error;
  }
  const counts = new Map();
  for (let i = 0; i < 64 * 96; i++) {
    const j = i * 4;
    if (rgba[j + 3] === 0) continue;
    const key = (rgba[j] << 16) | (rgba[j + 1] << 8) | rgba[j + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const colors = [...counts.entries()].map(([key, count]) => ({ rgb: [(key >> 16) & 255, (key >> 8) & 255, key & 255], count }));
  const reduced = medianCut(colors, limit).sort((a, b) => luma(a) - luma(b));
  const palette = [[0, 0, 0], ...reduced];
  while (palette.length < 16) palette.push([0, 0, 0]);
  const indices = new Uint8Array(64 * 96);
  for (let i = 0; i < 64 * 96; i++) {
    const j = i * 4;
    if (rgba[j + 3] === 0) continue;
    indices[i] = nearest([rgba[j], rgba[j + 1], rgba[j + 2]], palette);
  }
  return { palette, indices, colors: colors.length, merged: true };
}

/* Shiny is a palette swap only: the index map of the normal sheet is reused verbatim,
   so the exported sprite block stays byte-identical and just the 30-byte palette moves.
   `map` is a list of [fromRgb, toRgb] pairs taken from the shiny artwork dump. */
export function applyShinyMap(palette, map) {
  if (!Array.isArray(palette) || palette.length !== 16) throw new Error('Invalid palette');
  const pairs = map || [];
  if (!Array.isArray(pairs)) throw new Error('Invalid shiny map');
  const lookup = new Map();
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length !== 2) throw new Error('Invalid shiny map entry');
    const [from, to] = pair;
    if (![from, to].every(c => Array.isArray(c) && c.length === 3 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255))) {
      throw new Error('Invalid shiny colour');
    }
    lookup.set(from.join(','), to);
  }
  const out = [[0, 0, 0]];
  for (let k = 1; k < 16; k++) {
    const rgb = palette[k] || [0, 0, 0];
    const hit = lookup.get(rgb.join(','));
    out.push(hit ? [...hit] : [...rgb]);
  }
  return out;
}

/* Distance to the field water colour. Anything under WATER_WARN will read as a
   hole in-game, so we offer a darker stand-in that keeps the hue. */
export function waterReport(palette) {
  const report = [];
  for (let k = 1; k < 16; k++) {
    const rgb = palette[k];
    if (!rgb) continue;
    const distance = colorDistance(rgb, WATER);
    if (distance >= WATER_WARN) continue;
    let suggestion = null;
    for (let t = 1; t >= 0.3; t -= 0.04) {
      const darker = rgb.map(v => clamp255(v * t));
      if (colorDistance(darker, WATER) >= WATER_WARN) { suggestion = darker; break; }
    }
    report.push({ index: k, rgb, distance: Math.round(distance * 10) / 10, suggestion, fatal: distance < WATER_FATAL });
  }
  return report;
}

export function paletteBytes(palette) {
  const bytes = new Uint8Array(30);
  for (let k = 1; k < 16; k++) {
    const value = bgr555(palette[k] || [0, 0, 0]);
    bytes[(k - 1) * 2] = value & 0xFF;
    bytes[(k - 1) * 2 + 1] = value >> 8;
  }
  return bytes;
}

export function paletteCss(rgb) { return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; }
