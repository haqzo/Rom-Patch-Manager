/*
 * Battle-background template swap (MaToRiuKo's romtool 1.2.24, bgtemplate.py, ported).
 * A template .nsbmd already has correct geometry/materials/UVs. We only re-encode its TEX0:
 * the user's image becomes a paletted texture (16 or 256 colours, index 0 = transparent),
 * MDL0 is copied verbatim. Geometry is never touched.
 *
 * images: { [textureName]: { width, height, rgba: Uint8Array|Uint8ClampedArray } }
 */
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const w16 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; };
const w32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
const FMT_DEPTH = { 2: 2, 3: 4, 4: 8 };
const ascii = (b, o, n) => { let s = ''; for (let i = 0; i < n && b[o + i]; i++) s += String.fromCharCode(b[o + i]); return s; };

export function parseTemplate(data) {
  if (ascii(data, 0, 4) !== 'BMD0') throw new Error('Template is not a BMD0 model.');
  const nsect = u16(data, 0x0E);
  const sect = Array.from({ length: nsect }, (_, i) => u32(data, 0x10 + 4 * i));
  const mdl0 = sect[0], mdl0End = nsect > 1 ? sect[1] : data.length;
  let tex0 = -1;
  for (let o = mdl0End; o + 4 <= data.length; o += 4) if (ascii(data, o, 4) === 'TEX0') { tex0 = o; break; }
  if (tex0 < 0) throw new Error('Template has no TEX0 section.');
  const info = tex0 + 0x3C;
  const amt = data[info + 1];
  const dinfo = info + 12 + amt * 4;
  const es = Math.max(u16(data, dinfo), 8);
  const doff = dinfo + 4, noff = doff + amt * es;
  const tda = tex0 + u32(data, tex0 + 0x14);
  const pinfo = tex0 + u32(data, tex0 + 0x34);
  const pamt = data[pinfo + 1];
  const pdi = pinfo + 12 + pamt * 4;
  const pes = Math.max(u16(data, pdi), 4);
  const pdo = pdi + 4, pnoff = pdo + pamt * pes;
  const pda = tex0 + u32(data, tex0 + 0x38);
  const textures = [], extras = [], palettes = [];
  for (let i = 0; i < amt; i++) {
    const r = doff + i * es, pa = u16(data, r + 2);
    const fmt = (pa >> 10) & 7;
    textures.push({ name: ascii(data, noff + i * 16, 16), width: 8 << ((pa >> 4) & 7), height: 8 << ((pa >> 7) & 7), fmt, bpp: FMT_DEPTH[fmt], transparent: !!(pa & 8192), offset: u16(data, r) << 3 });
    extras.push(data.slice(r + 4, r + es));
  }
  for (let i = 0; i < pamt; i++) palettes.push({ name: ascii(data, pnoff + i * 16, 16), offset: u16(data, pdo + i * pes) << 3 });
  return {
    data, tex0, mdl0: data.subarray(mdl0, mdl0End), tda, pda, textures, extras, palettes,
    hdr: data.slice(tex0, tex0 + 0x3C), dictHdr: data.slice(info, dinfo + 4), palDictHdr: data.slice(pinfo, pdi + 4),
  };
}

/** Sizes allowed for a texture slot: template size / 1, 2, 4, 8, 16… (never bigger, never under 8 px).
 *  `maxShrink` caps the divisor; backgrounds keep 16, the disc template asks for 64 so 512 can go down to 8. */
export function legalSizes(w, h, maxShrink = 16) {
  const out = [];
  for (const k of [1, 2, 4, 8, 16, 32, 64]) { if (k > maxShrink) break; if (w % k || h % k || w / k < 8 || h / k < 8) break; out.push({ k, width: w / k, height: h / k }); }
  return out;
}
export function checkSize(w, h, iw, ih, maxShrink = 16) {
  if (legalSizes(w, h, maxShrink).some((s) => s.width === iw && s.height === ih)) return { ok: true };
  return { ok: false, reason: iw > w || ih > h ? 'tooBig' : 'badSize' };
}
/** Nearest legal size with the same aspect ratio, never upscaling. */
export function nearestLegal(w, h, iw, ih) {
  let best = null;
  for (const s of legalSizes(w, h)) {
    const r = s.width / s.height;
    if (Math.abs(r - iw / ih) / r > 0.05) continue;
    if (s.width > iw || s.height > ih) continue;
    const d = Math.abs(s.width - iw) + Math.abs(s.height - ih);
    if (!best || d < best.d) best = { d, ...s };
  }
  return best ? { width: best.width, height: best.height } : { width: w, height: h };
}

/**
 * Slot size to draw a picture at. An explicit request (the resolution the user picked) wins,
 * then an exact match, then the closest legal size — upscaling included, so a 1000px picture
 * lands on 512 and a 20px one on 16 instead of being blown up to the full slot.
 */
export function pickSize(legal, iw, ih, forcedWidth) {
  const forced = forcedWidth == null || forcedWidth === '' ? null : legal.find((z) => z.width === Number(forcedWidth));
  if (forced) return forced;
  const exact = legal.find((z) => z.width === iw && z.height === ih);
  if (exact) return exact;
  let best = null;
  for (const z of legal) { const d = Math.abs(z.width - iw) + Math.abs(z.height - ih); if (!best || d < best.d) best = { d, z }; }
  return best ? best.z : legal[legal.length - 1];
}

// ---------------------------------------------------------------- quantization
/** Median cut on 15-bit colours (weighted by pixel count). Returns up to k [r,g,b] (0..255). */
function medianCut(hist, k) {
  const cols = [...hist.entries()].map(([c, n]) => ({ r: (c >> 10) & 31, g: (c >> 5) & 31, b: c & 31, n }));
  let boxes = [cols];
  const range = (bx) => { const m = { r: [31, 0], g: [31, 0], b: [31, 0] }; for (const c of bx) for (const ch of 'rgb') { m[ch][0] = Math.min(m[ch][0], c[ch]); m[ch][1] = Math.max(m[ch][1], c[ch]); } return m; };
  while (boxes.length < k) {
    let bi = -1, best = -1, axis = 'r';
    boxes.forEach((bx, i) => {
      if (bx.length < 2) return;
      const m = range(bx);
      for (const ch of 'rgb') { const span = (m[ch][1] - m[ch][0]) * Math.sqrt(bx.reduce((a, c) => a + c.n, 0)); if (span > best) { best = span; bi = i; axis = ch; } }
    });
    if (bi < 0 || best <= 0) break;
    const bx = boxes[bi].sort((a, b) => a[axis] - b[axis]);
    const total = bx.reduce((a, c) => a + c.n, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < bx.length - 1; i++) { acc += bx[i].n; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(bi, 1, bx.slice(0, cut), bx.slice(cut));
  }
  return boxes.map((bx) => {
    const n = bx.reduce((a, c) => a + c.n, 0) || 1;
    return ['r', 'g', 'b'].map((ch) => Math.round((bx.reduce((a, c) => a + c[ch] * c.n, 0) / n) * 255 / 31));
  });
}

/**
 * Image → palette indices. Index 0 is always transparent on the DS, so colours start at 1:
 * 16 → 15 usable colours, 256 → 255. Few colours: exact; many: median cut, then optionally
 * Floyd–Steinberg. Dithering is what makes photos* look close on a 16-colour palette, but it
 * throws its residue into whatever palette entry sits nearest, so pictures made of a few flat
 * colours (a disc) get stray specks of the wrong colour — pass dither:false for those.
 */
const BAYER8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64 - 0.5);
const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

export function indexImage(img, colors, { dither = true, mode, amount = 1 } = {}) {
  const { width: w, height: h, rgba } = img;
  // 'none' keeps flat areas perfectly clean, 'ordered' throws a regular 8x8 grid of
  // sub-step offsets (no stray specks, mild), 'diffuse' is Floyd–Steinberg.
  const dmode = mode || (dither === false ? 'none' : 'diffuse');
  const amt = Math.max(0, Math.min(1, Number.isFinite(Number(amount)) ? Number(amount) : 1));
  const k = colors - 1, n = w * h;
  const idx = new Uint8Array(n);
  const hist = new Map();
  let transparent = 0;
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] < 128) { transparent++; continue; }
    const c = ((rgba[i * 4] >> 3) << 10) | ((rgba[i * 4 + 1] >> 3) << 5) | (rgba[i * 4 + 2] >> 3);
    hist.set(c, (hist.get(c) || 0) + 1);
  }
  let pal;
  if (hist.size <= k) {
    const keys = [...hist.keys()];
    pal = keys.map((c) => [((c >> 10) & 31) * 255 / 31, ((c >> 5) & 31) * 255 / 31, (c & 31) * 255 / 31].map(Math.round));
    const lut = new Map(keys.map((c, i) => [c, i + 1]));
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] < 128) continue;
      idx[i] = lut.get(((rgba[i * 4] >> 3) << 10) | ((rgba[i * 4 + 1] >> 3) << 5) | (rgba[i * 4 + 2] >> 3)) || 1;
    }
  } else {
    pal = medianCut(hist, k);
    const cache = new Map();
    const nearest = (r, g, b) => {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      const hit = cache.get(key); if (hit !== undefined) return hit;
      let bi = 0, bd = Infinity;
      for (let j = 0; j < pal.length; j++) { const p = pal[j], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; bi = j; } }
      cache.set(key, bi); return bi;
    };
    const err = new Float32Array(n * 3);
    if (dmode === 'none' || amt <= 0) {
      for (let i = 0; i < n; i++) {
        if (rgba[i * 4 + 3] < 128) continue;
        idx[i] = nearest(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) + 1;
      }
      const palette = [[0, 0, 0], ...pal];
      while (palette.length < colors) palette.push([0, 0, 0]);
      return { idx, palette: palette.slice(0, colors), transparent };
    }
    if (dmode === 'ordered') {
      const step = 8 * amt;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (rgba[i * 4 + 3] < 128) continue;
        const o = BAYER8[(y & 7) * 8 + (x & 7)] * step;
        idx[i] = nearest(clamp8(rgba[i * 4] + o), clamp8(rgba[i * 4 + 1] + o), clamp8(rgba[i * 4 + 2] + o)) + 1;
      }
      const palette = [[0, 0, 0], ...pal];
      while (palette.length < colors) palette.push([0, 0, 0]);
      return { idx, palette: palette.slice(0, colors), transparent };
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (rgba[i * 4 + 3] < 128) continue;
      const r = Math.max(0, Math.min(255, rgba[i * 4] + err[i * 3])), g = Math.max(0, Math.min(255, rgba[i * 4 + 1] + err[i * 3 + 1])), b = Math.max(0, Math.min(255, rgba[i * 4 + 2] + err[i * 3 + 2]));
      const j = nearest(r | 0, g | 0, b | 0); idx[i] = j + 1;
      const e = [r - pal[j][0], g - pal[j][1], b - pal[j][2]];
      const spread = (dx, dy, f) => { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= w || yy >= h) return; const t = yy * w + xx; for (let c = 0; c < 3; c++) err[t * 3 + c] += e[c] * f * amt; };
      spread(1, 0, 7 / 16); spread(-1, 1, 3 / 16); spread(0, 1, 5 / 16); spread(1, 1, 1 / 16);
    }
  }
  const palette = [[0, 0, 0], ...pal];
  while (palette.length < colors) palette.push([0, 0, 0]);
  return { idx, palette: palette.slice(0, colors), transparent };
}
const rgb555 = (c) => (c[0] >> 3) | ((c[1] >> 3) << 5) | ((c[2] >> 3) << 10);

function encodePixels(idx, w, h, bpp) {
  if (bpp === 8) return Uint8Array.from(idx);
  const out = new Uint8Array((w * h) >> 1);
  for (let i = 0; i < w * h; i += 2) out[i >> 1] = (idx[i] & 15) | ((idx[i + 1] & 15) << 4);
  return out;
}

/**
 * Offsets inside MDL0 (relative) of the material TEXIMAGE width/height pair holding the given
 * texture size. The engine samples a texture against this pair, not against the TEX0 record,
 * so it has to follow the picture whenever the texture block is rebuilt at another size.
 */
export function materialTexSizePositions(mdl, width, height) {
  const hits = [];
  for (let p = 0; p + 4 <= mdl.length; p += 2) if (u16(mdl, p) === width && u16(mdl, p + 2) === height) hits.push(p);
  return hits;
}

// ---------------------------------------------------------------- rebuild
/**
 * Build a new model from the template. images: { textureName: {width,height,rgba, colors?} }.
 * Textures without an image keep their original pixels and palette.
 */
/**
 * Named dither presets for the import UI. `dither: false` still wins for callers that
 * only pass the legacy boolean (the disc/platform templates do exactly that).
 */
export const DITHER_PROFILES = {
  none: { mode: 'none', amount: 0 },
  light: { mode: 'ordered', amount: 0.45 },
  standard: { mode: 'diffuse', amount: 0.6 },
  strong: { mode: 'diffuse', amount: 1 },
};
export function ditherProfile(img) {
  // The import panel keeps the choice inside img.options; buildFromTemplate spreads the entry
  // ({...im, colors}), so both spots have to be read or every picture silently falls back.
  const preset = DITHER_PROFILES[img?.ditherMode] || DITHER_PROFILES[img?.options?.ditherMode];
  if (preset) return preset;
  if (img?.dither === false || img?.options?.dither === false) return DITHER_PROFILES.none;
  return DITHER_PROFILES.strong;
}

export function buildFromTemplate(templateBytes, images = {}, { maxShrink = 16 } = {}) {
  const T = parseTemplate(templateBytes);
  const data = T.data;
  if(!Object.keys(images).length) return templateBytes.slice();
  if(T.textures.some(x=>!x.bpp && !images[x.name])) throw new Error('Unsupported template texture encoding');
  const texs = T.textures.map((x, i) => {
    const img = images[x.name];
    if (img) {
      const c = checkSize(x.width, x.height, img.width, img.height, maxShrink);
      if (!c.ok) throw Object.assign(new Error(`${x.name}: ${img.width}×${img.height} is not allowed (template ${x.width}×${x.height}).`), { code: c.reason });
      const colors = img.colors || (x.bpp === 8 ? 256 : 16);
      const bpp = colors <= 16 ? 4 : 8;
      const q = indexImage(img, colors, ditherProfile(img));
      return { name: x.name, width: img.width, height: img.height, fmt: bpp === 4 ? 3 : 4, transparent: q.transparent > 0, pixels: encodePixels(q.idx, img.width, img.height, bpp), pal: q.palette.map(rgb555), extra: T.extras[i] };
    }
    if (!x.bpp) throw new Error(`${x.name}: unsupported template texture encoding (keep the original pixels is only possible for 2/4/8 bpp)`);
    const need = (x.width * x.height * x.bpp) >> 3;
    const pixels = data.slice(T.tda + x.offset, T.tda + x.offset + need);
    let pj = T.palettes.findIndex((p) => p.name === x.name || p.name === x.name + '_pl' || p.name.includes(x.name));
    if (pj < 0) pj = Math.min(i, T.palettes.length - 1);
    const po = T.pda + T.palettes[pj].offset;
    const pal = Array.from({ length: 1 << x.bpp }, (_, c) => u16(data, po + 2 * c));
    return { name: x.name, width: x.width, height: x.height, fmt: x.fmt, transparent:x.transparent, pixels, pal, extra: T.extras[i] };
  });

  const parts = [];
  let len = 0;
  const push = (b) => { parts.push(b); len += b.length; };
  const pad8 = () => { if (len % 8) push(new Uint8Array(8 - (len % 8))); };
  const name16 = (s) => { const b = new Uint8Array(16); for (let i = 0; i < Math.min(16, s.length); i++) b[i] = s.charCodeAt(i) & 255; return b; };
  push(T.hdr.slice());
  push(T.dictHdr.slice());
  const entriesAt = len; push(new Uint8Array(8 * texs.length));
  texs.forEach((x) => push(name16(x.name)));
  push(T.palDictHdr.slice());
  const palEntriesAt = len; push(new Uint8Array(4 * texs.length));
  texs.forEach((x) => push(name16(x.name)));
  pad8();
  const tda = len;
  for (const x of texs) { x.off = len - tda; push(x.pixels); pad8(); }
  const texSize = len - tda;
  const pda = len;
  for (const x of texs) { x.palOff = len - pda; const b = new Uint8Array(x.pal.length * 2); x.pal.forEach((c, i) => w16(b, i * 2, c)); push(b); pad8(); }
  const palSize = len - pda;
  const out = new Uint8Array(len);
  let p = 0; for (const b of parts) { out.set(b, p); p += b.length; }
  texs.forEach((x, i) => {
    const we = Math.round(Math.log2(x.width / 8)), he = Math.round(Math.log2(x.height / 8));
    w16(out, entriesAt + 8 * i, x.off >> 3);
    w16(out, entriesAt + 8 * i + 2, (we << 4) | (he << 7) | (x.fmt << 10) | (x.transparent ? 8192 : 0));
    // The 4 bytes after the texture parameter hold a second copy of the texture's pixel
    // size: u16 = size | size<<11, u16 = 0x8000 | size>>5. Copying them from the template
    // leaves a 512-sized hint behind, so the game keeps normalising UVs against 512 and the
    // shrunken picture is sampled as the top-left quarter (256) or sixteenth (128).
    if (x.width === x.height) {
      w16(out, entriesAt + 8 * i + 4, (x.width | ((x.width << 11) & 0xffff)) & 0xffff);
      w16(out, entriesAt + 8 * i + 6, (0x8000 | ((x.height >> 5) & 0x7fff)) & 0xffff);
    } else {
      out.set(x.extra.subarray(0, 4), entriesAt + 8 * i + 4);
    }
    w16(out, palEntriesAt + 4 * i, x.palOff >> 3);
  });
  w32(out, 0x04, len);
  // The original 1024x1024 template encodes 1 MiB as zero in this 16-bit field.
  // Retain that observed convention only for the existing full-picture template.
  if (texSize > 0x7fff8 && !(texs.length===1 && [524288,1048576].includes(texSize) && texs[0].name==='_11_png')) throw new Error('Texture block exceeds verified size range');
  w16(out, 0x0C, texSize >> 3);
  w32(out, 0x14, tda);
  for (const o of [0x24, 0x28, 0x38]) w32(out, o, pda);
  w32(out, 0x30, palSize >> 3);          // palette data size (likewise)

  // The material inside MDL0 carries its own TEXIMAGE width/height pair (two consecutive
  // u16s). That pair is what the game samples against, the TEX0 record only describes the
  // stored block: leaving the template's 512 there makes the engine normalise UVs against 512,
  // so a 256 picture shows as its top-left half, a 128 one as a quarter, and at 64 it samples
  // straight past the end of the pixel block and the whole disc turns invisible.
  const mdl = T.mdl0.slice();
  texs.forEach((x, i) => {
    const o = T.textures[i];
    if (!images[x.name] || (o.width === x.width && o.height === x.height)) return;
    const hits = materialTexSizePositions(mdl, o.width, o.height);
    if (hits.length !== 1) return;
    w16(mdl, hits[0], x.width);
    w16(mdl, hits[0] + 2, x.height);
  });
  w32(mdl, 4, mdl.length);
  const total = 0x10 + 8 + mdl.length + out.length;
  const res = new Uint8Array(total);
  res.set(data.subarray(0, 0x10));
  w32(res, 0x08, total); w16(res, 0x0E, 2);
  w32(res, 0x10, 0x18); w32(res, 0x14, 0x18 + mdl.length);
  res.set(mdl, 0x18); res.set(out, 0x18 + mdl.length);
  return res;
}
