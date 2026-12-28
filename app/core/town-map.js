/*
 * Town & Route Map (城镇路线图) core.
 *
 * Reads the 2D region maps of Black/White, Platinum and HeartGold/SoulSilver,
 * stacks their layers for preview, and turns edited 1:1 PNG pixels back into
 * the game's own tileset / tilemap / palette / sprite-cell files.
 *
 * Pure bytes + RGBA, no DOM. UI lives in town-map-ui.js.
 */
import * as rom from './rom.js';

const { u16, u32, w16, w32, ascii, align, bytesEqual } = rom;

export class TownMapError extends Error {
  constructor(code, extra = {}) {
    super(code);
    this.code = code;
    Object.assign(this, extra);
  }
}
const fail = (code, extra) => { throw new TownMapError(code, extra); };

// ---------------------------------------------------------------- colour helpers
export const rgb5 = (r, g, b) => [
  Math.max(0, Math.min(31, Math.round(r * 31 / 255))),
  Math.max(0, Math.min(31, Math.round(g * 31 / 255))),
  Math.max(0, Math.min(31, Math.round(b * 31 / 255))),
];
export const rgb8 = (r5, g5, b5) => [Math.round(r5 * 255 / 31), Math.round(g5 * 255 / 31), Math.round(b5 * 255 / 31)];
const pack555 = ([r, g, b]) => (r & 31) | ((g & 31) << 5) | ((b & 31) << 10);
const unpack555 = (v) => [(v & 31), ((v >> 5) & 31), ((v >> 10) & 31)];
const colorKey = (r, g, b) => pack555(rgb5(r, g, b));

function nclrOffset(m) {
  const plen = u32(m, 0x20), off = u32(m, 0x24);
  if (off < 8 || 0x18 + off + plen > m.length) fail('TOWN_BAD_PALETTE');
  return { data: 0x18 + off, plen, count: plen >> 1 };
}
function readNclr555(m, index) {
  const { data, count } = nclrOffset(m);
  if (index >= count) fail('TOWN_BAD_PALETTE');
  return u16(m, data + index * 2) & 0x7FFF;
}
function writeNclr555(m, index, value) {
  const { data, count } = nclrOffset(m);
  if (index >= count) fail('TOWN_BAD_PALETTE');
  w16(m, data + index * 2, value & 0x7FFF);
}
function nclrRgba555(m, index) {
  const [r, g, b] = unpack555(readNclr555(m, index));
  return [...rgb8(r, g, b), 255];
}

// ---------------------------------------------------------------- NCGR / NSCR / NCER
function ncgrInfo(m) {
  if (ascii(m, 0, 4) !== 'RGCN' && ascii(m, 0, 4) !== 'NCGR') fail('TOWN_BAD_TILE');
  const wx = u16(m, 0x1A), hy = u16(m, 0x18), depthCode = u32(m, 0x1C), tdsize = u32(m, 0x28);
  const tileSize = depthCode === 4 ? 64 : 32;
  const tileCount = tdsize / tileSize;
  if (!Number.isInteger(tileCount) || tileCount <= 0 || 0x30 + tdsize > m.length) fail('TOWN_BAD_TILE');
  const tail = m.subarray(0x30 + tdsize);
  return { wx, hy, depthCode, tileSize, tileCount, wxRaw: wx, hyRaw: hy, tail: new Uint8Array(tail) };
}
function readTile4(m, tileIndex) {
  const info = ncgrInfo(m);
  if (tileIndex < 0 || tileIndex >= info.tileCount) fail('TOWN_BAD_TILE', { tile: tileIndex });
  const base = 0x30 + tileIndex * 32;
  const out = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const b = m[base + y * 4 + (x >> 1)];
    out[y * 8 + x] = (x & 1) ? (b >> 4) : (b & 15);
  }
  return out;
}
function readTile8(m, tileIndex) {
  const info = ncgrInfo(m);
  if (tileIndex < 0 || tileIndex >= info.tileCount) fail('TOWN_BAD_TILE', { tile: tileIndex });
  const base = 0x30 + tileIndex * 64;
  return new Uint8Array(m.subarray(base, base + 64));
}
function encodeTile4(px) {
  const b = new Uint8Array(32);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = px[y * 8 + x] & 15;
    b[y * 4 + (x >> 1)] |= (x & 1) ? (v << 4) : v;
  }
  return b;
}
function encodeTile8(px) {
  return new Uint8Array(px);
}
function flipTilePx(px, h, v) {
  const out = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const sx = h ? 7 - x : x, sy = v ? 7 - y : y;
    out[y * 8 + x] = px[sy * 8 + sx];
  }
  return out;
}
/** Rebuild an NCGR with fresh tile bytes; keeps trailing SOPC checksum block in sync. */
function rebuildNcgr(orig, tilesBytes, { updateDims = true, wx, hy } = {}) {
  const info = ncgrInfo(orig);
  const tail = info.tail;
  const out = new Uint8Array(0x30 + tilesBytes.length + tail.length);
  out.set(orig.subarray(0, 0x30));
  out.set(tilesBytes, 0x30);
  out.set(tail, 0x30 + tilesBytes.length);
  const fileSize = out.length;
  w32(out, 0x08, fileSize);
  w32(out, 0x14, 0x20 + tilesBytes.length);
  w32(out, 0x28, tilesBytes.length);
  if (updateDims) {
    w16(out, 0x18, hy);
    w16(out, 0x1A, wx);
  }
  if (tail.length >= 16 && ascii(tail, 0, 4) === 'SOPC') {
    const base = 0x30 + tilesBytes.length;
    w16(out, base + 12, updateDims ? wx : info.wxRaw);
    w16(out, base + 14, updateDims ? hy : info.hyRaw);
  }
  return out;
}
function rebuildNcgrFromTiles(orig, tileArrays, opts = {}) {
  let total = 0; for (const t of tileArrays) total += t.length;
  const data = new Uint8Array(total); let p = 0;
  for (const t of tileArrays) { data.set(t, p); p += t.length; }
  return rebuildNcgr(orig, data, opts);
}

function nscrInfo(m) {
  if (ascii(m, 0, 4) !== 'RCSN' && ascii(m, 0, 4) !== 'NSCR') fail('TOWN_BAD_MAP');
  const w = u16(m, 0x18), h = u16(m, 0x1A);
  const tw = w / 8, th = h / 8;
  if (!Number.isInteger(tw) || !Number.isInteger(th) || 0x24 + tw * th * 2 > m.length) fail('TOWN_BAD_MAP');
  return { w, h, tw, th };
}
function readNscrEntries(m) {
  const { tw, th } = nscrInfo(m);
  const entries = new Uint16Array(tw * th);
  for (let i = 0; i < entries.length; i++) entries[i] = u16(m, 0x24 + i * 2);
  return entries;
}
function rebuildNscr(orig, entries) {
  const { tw, th } = nscrInfo(orig);
  if (entries.length !== tw * th) fail('TOWN_BAD_MAP');
  const out = new Uint8Array(orig);
  for (let i = 0; i < entries.length; i++) w16(out, 0x24 + i * 2, entries[i] & 0xFFFF);
  return out;
}

/** NCER (sprite cell) parser: 16-byte cell records at 0x30, OAMs start after the table. */
function parseNcerCells(m) {
  if (ascii(m, 0, 4) !== 'RECN' && ascii(m, 0, 4) !== 'NCER') fail('TOWN_BAD_SPRITE');
  const count = u16(m, 0x18);
  const table = 0x30;
  const oamBase = table + count * 16;
  if (oamBase > m.length) fail('TOWN_BAD_SPRITE');
  const cells = [];
  for (let i = 0; i < count; i++) {
    const rec = table + i * 16;
    const n = u16(m, rec);
    const off = u32(m, rec + 4);
    const pos = oamBase + off;
    if (pos + n * 6 > m.length) fail('TOWN_BAD_SPRITE');
    const oams = [];
    for (let j = 0; j < n; j++) {
      const p = pos + j * 6;
      oams.push({ p, o0: u16(m, p), o1: u16(m, p + 2), o2: u16(m, p + 4) });
    }
    cells.push({ index: i, oams });
  }
  return cells;
}
function writeOam(m, p, o0, o1, o2) { w16(m, p, o0); w16(m, p + 2, o1); w16(m, p + 4, o2); }

/** Rebuild an NCER with possibly different OAM counts per cell (cells carry {o0,o1,o2}). */
function serializeNcer(orig, cellOams) {
  const count = cellOams.length;
  const tableSize = count * 16;
  const oamBytes = cellOams.reduce((n, a) => n + a.length * 6, 0);
  const total = 0x30 + tableSize + oamBytes;
  const out = new Uint8Array(total);
  out.set(orig.subarray(0, 0x30));
  w32(out, 0x08, total);
  w32(out, 0x14, total - 0x10); // CEBK block size
  let oamOff = 0;
  for (let i = 0; i < count; i++) {
    const rec = 0x30 + i * 16;
    out.set(orig.subarray(rec, rec + 16), rec);
    w16(out, rec, cellOams[i].length);
    w32(out, rec + 4, oamOff);
    let p = 0x30 + tableSize + oamOff;
    for (const oam of cellOams[i]) {
      w16(out, p, oam.o0); w16(out, p + 2, oam.o1); w16(out, p + 4, oam.o2);
      p += 6;
    }
    oamOff += cellOams[i].length * 6;
  }
  return out;
}

const OBJ_SIZES = {
  0: [[8, 8], [16, 16], [32, 32], [64, 64]],
  1: [[16, 8], [32, 16], [32, 32], [64, 32]],
  2: [[8, 16], [8, 32], [16, 32], [32, 64]],
};
function oamGeometry(o0, o1) {
  const shape = (o0 >> 14) & 3, size = (o1 >> 14) & 3;
  const dims = OBJ_SIZES[shape]?.[size];
  if (!dims) fail('TOWN_BAD_SPRITE');
  let x = o1 & 0x1FF, y = o0 & 0xFF;
  if (x >= 256) x -= 512;
  if (y >= 128) y -= 256;
  return { x, y, w: dims[0], h: dims[1] };
}
const signedOam = (o0, o1) => {
  const shape = (o0 >> 14) & 3, size = (o1 >> 14) & 3;
  const dims = OBJ_SIZES[shape]?.[size];
  let x = o1 & 0x1FF, y = o0 & 0xFF;
  if (x >= 256) x -= 512;
  if (y >= 128) y -= 256;
  return { x, y, w: dims?.[0] || 0, h: dims?.[1] || 0 };
};
function cellBounds(oams) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const oam of oams) {
    const g = signedOam(oam.o0, oam.o1);
    if (!g.w || !g.h) fail('TOWN_BAD_SPRITE');
    x0 = Math.min(x0, g.x); y0 = Math.min(y0, g.y);
    x1 = Math.max(x1, g.x + g.w); y1 = Math.max(y1, g.y + g.h);
  }
  if (!Number.isFinite(x0)) fail('TOWN_BAD_SPRITE');
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** Split a square cursor image into the 64x64 / 32x32 OAM tiles the DS can draw. */
function pointerOamLayout(w, h) {
  const axis = (len) => {
    const out = [];
    let p = 0;
    while (len - p > 64) { out.push({ start: p, len: 64 }); p += 64; }
    if (len - p > 0) out.push({ start: p, len: len - p });
    return out;
  };
  const cols = axis(w), rows = axis(h);
  const blocks = [];
  for (const r of rows) for (const c of cols) {
    let shape, size;
    if (c.len === r.len) {
      shape = 0;
      size = c.len === 16 ? 1 : (c.len === 32 ? 2 : 3);
    } else if (c.len === 64 && r.len === 32) {
      shape = 1; size = 3;
    } else if (c.len === 32 && r.len === 64) {
      shape = 2; size = 3;
    } else {
      fail('TOWN_BAD_SIZE', { width: 16, height: 16, gotW: w, gotH: h });
    }
    blocks.push({ x: c.start, y: r.start, w: c.len, h: r.len, shape, size });
  }
  return blocks;
}

/**
 * Render one or more NCER cells into RGBA frame canvases.
 * tileUnit: physical tiles per OAM tile number (BW 4bpp cells use 4, Platinum uses 1).
 * worldLeft/Top: world coordinates of the frame canvas top-left.
 * paletteFn(localIdx, palIndex) -> [r,g,b] or null (transparent).
 */
function renderCells(m, cells, ncgr, tileUnit, frameW, frameH, worldLeft, worldTop, paletteFn) {
  const out = [];
  for (const cell of cells) {
    const rgba = new Uint8ClampedArray(frameW * frameH * 4);
    for (const oam of cell.oams) {
      const { x, y, shape, size } = (() => {
        const sh = (oam.o0 >> 14) & 3, sz = (oam.o1 >> 14) & 3;
        const dims = OBJ_SIZES[sh]?.[sz];
        if (!dims) fail('TOWN_BAD_SPRITE');
        let ox = oam.o1 & 0x1FF, oy = oam.o0 & 0xFF;
        if (ox >= 256) ox -= 512;
        if (oy >= 128) oy -= 256;
        return { x: ox, y: oy, w: dims[0], h: dims[1], shape: sh, size: sz };
      })();
      const { w, h } = { w: OBJ_SIZES[shape]?.[size]?.[0], h: OBJ_SIZES[shape]?.[size]?.[1] };
      const gw = w / 8, gh = h / 8;
      const baseTile = (oam.o2 & 0x3FF) * tileUnit;
      const pal = (oam.o2 >> 12) & 15;
      const tmp = new Uint8Array(w * h);
      for (let ty = 0; ty < gh; ty++) for (let tx = 0; tx < gw; tx++) {
        const tile = readTile4(ncgr, baseTile + ty * gw + tx);
        for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
          tmp[(ty * 8 + py) * w + (tx * 8 + px)] = tile[py * 8 + px];
        }
      }
      const hflip = (oam.o1 >> 12) & 1, vflip = (oam.o1 >> 13) & 1;
      const left = x - worldLeft, top = y - worldTop;
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const sx = hflip ? w - 1 - px : px, sy = vflip ? h - 1 - py : py;
        const li = tmp[sy * w + sx];
        if (!li) continue; // OBJ index 0 is transparent
        const rgb = paletteFn(li, pal);
        if (!rgb) continue;
        const dx = left + px, dy = top + py;
        if (dx < 0 || dy < 0 || dx >= frameW || dy >= frameH) continue;
        const at = (dy * frameW + dx) * 4;
        rgba[at] = rgb[0]; rgba[at + 1] = rgb[1]; rgba[at + 2] = rgb[2]; rgba[at + 3] = 255;
      }
    }
    out.push({ rgba, w: frameW, h: frameH });
  }
  return out;
}

// ---------------------------------------------------------------- background renderers
function renderBg8(nscrM, ncgrM, nclrM, transparentIndexZero = false) {
  const { w, h, tw, th } = nscrInfo(nscrM);
  const entries = readNscrEntries(nscrM);
  const rgba = new Uint8ClampedArray(w * h * 4);
  const indices = new Uint16Array(w * h);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const entry = entries[ty * tw + tx];
    const tile = readTile8(ncgrM, entry & 0x3FF);
    const hflip = (entry >> 10) & 1, vflip = (entry >> 11) & 1, pal = (entry >> 12) & 15;
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
      const sx = hflip ? 7 - px : px, sy = vflip ? 7 - py : py;
      const li = tile[sy * 8 + sx];
      const gi = pal * 256 + li;
      const x = tx * 8 + px, y = ty * 8 + py, at = (y * w + x) * 4;
      indices[y * w + x] = gi;
      if (transparentIndexZero && li === 0) { rgba[at + 3] = 0; continue; }
      const c = nclrRgba555(nclrM, gi);
      rgba[at] = c[0]; rgba[at + 1] = c[1]; rgba[at + 2] = c[2]; rgba[at + 3] = 255;
    }
  }
  return { rgba, indices, w, h };
}

function renderBg4(nscrM, ncgrM, nclrM, transparentLocalZero) {
  const { w, h, tw, th } = nscrInfo(nscrM);
  const entries = readNscrEntries(nscrM);
  const rgba = new Uint8ClampedArray(w * h * 4);
  const indices = new Uint8Array(w * h); // local 0..15
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const entry = entries[ty * tw + tx];
    const tile = readTile4(ncgrM, entry & 0x3FF);
    const hflip = (entry >> 10) & 1, vflip = (entry >> 11) & 1, pal = (entry >> 12) & 15;
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
      const sx = hflip ? 7 - px : px, sy = vflip ? 7 - py : py;
      const li = tile[sy * 8 + sx];
      const x = tx * 8 + px, y = ty * 8 + py, at = (y * w + x) * 4;
      indices[y * w + x] = li;
      if (transparentLocalZero && li === 0) { rgba[at + 3] = 0; continue; }
      const c = nclrRgba555(nclrM, pal * 16 + li);
      rgba[at] = c[0]; rgba[at + 1] = c[1]; rgba[at + 2] = c[2]; rgba[at + 3] = 255;
    }
  }
  return { rgba, indices, w, h };
}

// ---------------------------------------------------------------- quantisation
function medianCutPalette(pixels, maxColors) {
  // pixels: array of [r5,g5,b5]. Returns at most maxColors representatives.
  if (pixels.length === 0) return [];
  const box = (list) => {
    const mn = [31, 31, 31], mx = [0, 0, 0];
    for (const p of list) for (let c = 0; c < 3; c++) { if (p[c] < mn[c]) mn[c] = p[c]; if (p[c] > mx[c]) mx[c] = p[c]; }
    let axis = 0, span = -1;
    for (let c = 0; c < 3; c++) if (mx[c] - mn[c] > span) { span = mx[c] - mn[c]; axis = c; }
    return { list, mn, mx, axis, span };
  };
  const boxes = [box(pixels)];
  while (boxes.length < maxColors) {
    let best = -1, bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.list.length <= 1) continue;
      const score = b.span * Math.sqrt(b.list.length);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) break;
    const b = boxes[best];
    b.list.sort((a, c) => a[b.axis] - c[b.axis]);
    const mid = Math.floor(b.list.length / 2);
    boxes.splice(best, 1, box(b.list.slice(0, mid)), box(b.list.slice(mid)));
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const p of b.list) { r += p[0]; g += p[1]; bl += p[2]; }
    const n = b.list.length;
    return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
  });
}
function nearestColorIndex(rgb, palette, maxIndex = palette.length - 1) {
  let best = 0, bestD = Infinity;
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const last = Math.min(maxIndex, palette.length - 1);
  for (let i = 0; i <= last; i++) {
    if (!palette[i]) continue;
    const c = palette[i];
    const d = (c[0] - r) * (c[0] - r) * 3 + (c[1] - g) * (c[1] - g) * 4 + (c[2] - b) * (c[2] - b) * 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Turn an RGBA image into local palette indices 0..maxColors using alpha<128 as index 0.
 * Returns { indices, colors: Map(index -> [r5,g5,b5]), palette: Array<[r,g,b]|null> (1-indexed), distinct }.
 */
function quantizeTransparentImage(rgba, maxColors = 15) {
  const n = rgba.length / 4;
  const pixels = [];
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3];
    if (a < 128) { pixels.push(-1); continue; }
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const key = colorKey(r, g, b);
    pixels.push(key);
    if (!seen.has(key)) seen.set(key, [r, g, b]);
  }
  const uniqueKeys = [...seen.keys()];
  const chosen5 = [];
  if (uniqueKeys.length <= maxColors) {
    for (const k of uniqueKeys) chosen5.push(unpack555(k));
  } else {
    // median cut over quantised 5-bit colours (frequency is preserved by repeated samples)
    const samples = [];
    for (const k of pixels) if (k >= 0) samples.push(unpack555(k));
    chosen5.push(...medianCutPalette(samples, maxColors));
  }
  // dedupe chosen reps
  const reps = [];
  const repKeys = new Set();
  for (const c of chosen5) {
    const k = pack555(c);
    if (!repKeys.has(k)) { repKeys.add(k); reps.push(c); }
  }
  const palette = [null]; // 1-indexed
  for (const c of reps) palette.push(rgb8(...c).map((v) => v)); // 8-bit display colour
  const palette5 = [null, ...reps.map((c) => unpack555(pack555(c)))];
  const palette8 = [null, ...reps.map((c) => rgb8(...unpack555(pack555(c))))];
  const indices = new Uint8Array(n);
  let distinct = 0;
  if (uniqueKeys.length <= maxColors) {
    const keyToIndex = new Map();
    uniqueKeys.forEach((k, i) => keyToIndex.set(k, i + 1));
    for (let i = 0; i < n; i++) {
      if (pixels[i] < 0) continue;
      indices[i] = keyToIndex.get(pixels[i]);
    }
    distinct = uniqueKeys.length;
  } else {
    for (let i = 0; i < n; i++) {
      if (pixels[i] < 0) continue;
      const rgb = rgb8(...unpack555(pixels[i]));
      // nearest among palette8 (null at 0 is ignored)
      let best = 1, bestD = Infinity;
      for (let j = 1; j < palette8.length; j++) {
        const c = palette8[j];
        const d = (c[0] - rgb[0]) ** 2 * 3 + (c[1] - rgb[1]) ** 2 * 4 + (c[2] - rgb[2]) ** 2 * 2;
        if (d < bestD) { bestD = d; best = j; }
      }
      indices[i] = best;
    }
    distinct = palette8.length - 1;
  }
  return { indices, palette: palette8, palette5, distinct, reduced: uniqueKeys.length > maxColors };
}
function writeSpritePalette(nclr, board, palette8) {
  // board *16 .. board*16+15; index 0 is transparent/black, 1..15 colours
  for (let i = 0; i < 16; i++) {
    const c = palette8[i];
    const v = c ? pack555(rgb5(c[0], c[1], c[2])) : 0;
    writeNclr555(nclr, board * 16 + i, v);
  }
}
function spriteRgbaFromIndices(indices, palette8, w, h) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const idx = indices[i];
    if (!idx) continue;
    const c = palette8[idx];
    rgba[i * 4] = c[0]; rgba[i * 4 + 1] = c[1]; rgba[i * 4 + 2] = c[2]; rgba[i * 4 + 3] = 255;
  }
  return rgba;
}
function makeRgbaFromIndices(indices, palette, w, h, transparentIndex = -1) {
  // palette: array of [r,g,b] already 8-bit, indexed by palette index
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const idx = indices[i];
    if (idx === transparentIndex) continue;
    const c = palette[idx];
    if (!c) { rgba[i * 4 + 3] = 0; continue; }
    rgba[i * 4] = c[0]; rgba[i * 4 + 1] = c[1]; rgba[i * 4 + 2] = c[2]; rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function resampleRgbaNearest(src, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return src;
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const sx = Math.min(sw - 1, Math.floor((x + 0.5) * sw / dw));
    const sy = Math.min(sh - 1, Math.floor((y + 0.5) * sh / dh));
    const s = (sy * sw + sx) * 4, t = (y * dw + x) * 4;
    out[t] = src[s]; out[t + 1] = src[s + 1]; out[t + 2] = src[s + 2]; out[t + 3] = src[s + 3];
  }
  return out;
}
function layerNativeRgba(layer, nw, nh) {
  return resampleRgbaNearest(layer.rgba, layer.width, layer.height, nw, nh);
}
/** Allowed replacement image sizes: native 1:1, or an even integer multiple of the native size, max 512 per side. */
export function townMapSizeAllowed(nw, nh, w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) return false;
  if (w === nw && h === nh) return true;
  if (w > 512 || h > 512) return false;
  if (w % nw !== 0 || h % nh !== 0) return false;
  const k = w / nw;
  return k === h / nh && k >= 2 && k % 2 === 0;
}
/** Closest legal replacement resolution (native or even multiple, max 512 per side). */
export function townMapFitSize(nw, nh, w, h) {
  if (townMapSizeAllowed(nw, nh, w, h)) return { width: w, height: h, resized: false };
  const maxK = Math.floor(Math.min(512 / nw, 512 / nh));
  const candidates = [1];
  for (let k = 2; k <= maxK; k += 2) candidates.push(k);
  let best = candidates[0], bestD = Infinity;
  for (const k of candidates) {
    const cw = k * nw, ch = k * nh;
    const d = Math.abs(cw - w) + Math.abs(ch - h);
    if (d < bestD) { bestD = d; best = k; }
  }
  return { width: best * nw, height: best * nh, resized: true };
}

// ---------------------------------------------------------------- tile builder (sharing + flips)
/** Build a tileset dictionary that matches exact tiles and 3 flipped variants. */
class TileSet {
  constructor(depth, initialTiles = []) {
    this.depth = depth; // 4 | 8
    this.tiles = []; // encoded tile bytes
    this.map = new Map(); // key -> { tile, flip } where flip = h?1:0 | v?2:0
    for (const t of initialTiles) this.addRaw(t);
  }
  static pxKey(px) { return String.fromCharCode(...px); }
  encode(px) { return this.depth === 4 ? encodeTile4(px) : encodeTile8(px); }
  addRaw(tileBytes) {
    const idx = this.tiles.length;
    this.tiles.push(tileBytes);
    const px = new Uint8Array(64);
    if (this.depth === 4) {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const b = tileBytes[y * 4 + (x >> 1)];
        px[y * 8 + x] = (x & 1) ? (b >> 4) : (b & 15);
      }
    } else px.set(tileBytes);
    // register canonical and mirrored lookups
    for (const [h, v, bits] of [[0, 0, 0], [1, 0, 1], [0, 1, 2], [1, 1, 3]]) {
      const q = flipTilePx(px, h, v);
      const key = TileSet.pxKey(q);
      if (!this.map.has(key)) this.map.set(key, { tile: idx, flip: bits });
    }
    return idx;
  }
  find(px) {
    const hit = this.map.get(TileSet.pxKey(px));
    if (!hit) return null;
    // flip bits mean "this candidate tile is already flipped" -> to display px we need the inverse flip (same bits)
    return hit;
  }
  addPx(px) {
    const hit = this.find(px);
    if (hit) return hit;
    const idx = this.tiles.length;
    this.addRaw(this.encode(px));
    return { tile: idx, flip: 0 };
  }
  bytes() {
    let total = 0; for (const t of this.tiles) total += t.length;
    const out = new Uint8Array(total); let p = 0;
    for (const t of this.tiles) { out.set(t, p); p += t.length; }
    return out;
  }
}

/** Extract an 8x8 tile of palette indices from a full grid. */
function gridTile(grid, w, tx, ty) {
  const px = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const gx = tx * 8 + x, gy = ty * 8 + y;
    px[y * 8 + x] = grid[gy * w + gx] || 0;
  }
  return px;
}

// ---------------------------------------------------------------- shared palette builder for BW 2-layer map
function buildSharedPalette(origNclr, layers) {
  // layers: [{ edited, rgba, indices, transparent, reserved:bool }]
  // Start from the original 4096-colour table and only touch the first 256 slots.
  const colors555 = new Uint16Array(256);
  for (let i = 0; i < 256; i++) colors555[i] = readNclr555(origNclr, i);
  const palette8 = new Array(256);
  for (let i = 0; i < 256; i++) palette8[i] = rgb8(...unpack555(colors555[i]));
  const reserved = new Set();
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    if (!L.edited) {
      // every opaque pixel keeps its exact original index + colour
      for (let i = 0; i < L.indices.length; i++) {
        const idx = L.indices[i];
        if (L.transparent && idx === 0) continue;
        reserved.add(idx);
      }
    }
  }
  // Collect colours used by edited layers, with frequency.
  const freq = new Map();
  for (const L of layers) {
    if (!L.edited) continue;
    for (let i = 0; i < L.rgba.length; i += 4) {
      const a = L.rgba[i + 3];
      if (L.transparent && a < 128) continue;
      const r = L.rgba[i], g = L.rgba[i + 1], b = L.rgba[i + 2];
      const k = colorKey(r, g, b);
      freq.set(k, (freq.get(k) || 0) + 1);
    }
  }
  const usedReserved = new Set(reserved);
  const assign = new Map(); // packed555 -> palette index
  const lockedColor = new Map(); // idx -> packed colour for reserved
  for (const idx of reserved) {
    const v = colors555[idx] & 0x7FFF;
    lockedColor.set(idx, v);
    if (!assign.has(v)) assign.set(v, idx);
  }
  const freeSlots = [];
  for (let i = 0; i < 256; i++) if (!reserved.has(i)) freeSlots.push(i);
  // Allocate the most frequent new colours to free slots; if a colour already exists, reuse.
  const ordered = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const unresolved = [];
  for (const [k] of ordered) {
    if (assign.has(k)) continue;
    if (freeSlots.length) {
      // prefer a slot whose original colour is already exactly this colour
      let slot = -1;
      for (let j = 0; j < freeSlots.length; j++) if ((colors555[freeSlots[j]] & 0x7FFF) === k) { slot = freeSlots.splice(j, 1)[0]; break; }
      if (slot < 0) slot = freeSlots.shift();
      palette8[slot] = rgb8(...unpack555(k));
      colors555[slot] = k;
      assign.set(k, slot);
    } else unresolved.push(k);
  }
  // Colors that could not get a slot map to the nearest palette colour.
  for (const k of unresolved) {
    const rgb = rgb8(...unpack555(k));
    assign.set(k, nearestColorIndex(rgb, palette8));
  }
  // Build index grids for edited layers
  const outLayers = [];
  for (const L of layers) {
    const idx = new Uint8Array(L.indices.length);
    if (!L.edited) {
      idx.set(L.indices);
      outLayers.push({ indices: idx, palette: palette8, reduced: false });
      continue;
    }
    for (let i = 0, p = 0; i < idx.length; i++, p += 4) {
      const a = L.rgba[p + 3];
      if (L.transparent && a < 128) { idx[i] = 0; continue; }
      const k = colorKey(L.rgba[p], L.rgba[p + 1], L.rgba[p + 2]);
      idx[i] = assign.get(k) ?? 0;
    }
    outLayers.push({ indices: idx, palette: palette8, reduced: unresolved.length > 0 });
  }
  const nclr = new Uint8Array(origNclr);
  for (let i = 0; i < 256; i++) writeNclr555(nclr, i, colors555[i]);
  return { nclr, layers: outLayers, palette: palette8 };
}

function rebuildBg8Layer(origNcgr, origNscr, indicesGrid, w, h, transparent) {
  const ts = new TileSet(8);
  const tw = w / 8, th = h / 8;
  const entries = new Uint16Array(tw * th);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const px = gridTile(indicesGrid, w, tx, ty);
    const hit = ts.addPx(px);
    if (hit.tile > 1023) fail('TOWN_TOO_MANY_TILES');
    entries[ty * tw + tx] = hit.tile | ((hit.flip & 1) << 10) | (((hit.flip >> 1) & 1) << 11); // pal 0
  }
  return {
    ncgr: rebuildNcgr(origNcgr, ts.bytes(), { updateDims: true, wx: tw, hy: th }),
    nscr: rebuildNscr(origNscr, entries),
  };
}

// ---------------------------------------------------------------- BW family
function inspectBw(items) {
  const nclrBg = items[0], ncgrB1 = items[7], nscrB1 = items[16], ncgrB2 = items[5], nscrB2 = items[17];
  const ncgrSpr = items[8], ncer = items[12], nclrSpr = items[2];
  const b1 = renderBg8(nscrB1, ncgrB1, nclrBg, false);
  const b2 = renderBg8(nscrB2, ncgrB2, nclrBg, true);
  const cells = parseNcerCells(ncer);
  const paletteSpr = (li, pal) => rgb8(...unpack555(readNclr555(nclrSpr, pal * 16 + li)));
  const pointerCell = cells[7];
  const pgeo = cellBounds(pointerCell.oams);
  const pointerFrame = renderCells(ncer, [pointerCell], ncgrSpr, 4, pgeo.w, pgeo.h, pgeo.x, pgeo.y, paletteSpr)[0];
  const ringCells = [9, 10, 11, 12, 13, 14];
  const ringFrames = renderCells(ncer, ringCells.map((i) => cells[i]), ncgrSpr, 4, 48, 48, -24, -24, paletteSpr);
  const ringRgba = new Uint8ClampedArray(288 * 48 * 4);
  ringFrames.forEach((f, fi) => {
    for (let y = 0; y < 48; y++) {
      const src = (y * 48) * 4, dst = (y * 288 + fi * 48) * 4;
      ringRgba.set(f.rgba.subarray(src, src + 48 * 4), dst);
    }
  });
  const mk = (id, data, transparent, extra = {}) => ({
    id, width: data.w, height: data.h, transparent, edited: false,
    baseIndices: new Uint16Array(data.indices), indices: new Uint16Array(data.indices),
    baseRgba: data.rgba, rgba: new Uint8ClampedArray(data.rgba), ...extra,
  });
  return {
    family: 'bw', path: 'a/0/8/5', width: 256, height: 256,
    items, built: items.slice(),
    layers: [
      mk('base', b1, false, { sizeLabel: '256×256' }),
      mk('road', b2, true, { sizeLabel: '256×256' }),
      {
        id: 'pointer', width: pgeo.w, height: pgeo.h, transparent: true, edited: false,
        baseRgba: pointerFrame.rgba, rgba: new Uint8ClampedArray(pointerFrame.rgba),
        sizeLabel: `${pgeo.w}×${pgeo.h}`,
        baseWidth: pgeo.w, baseHeight: pgeo.h, baseSizeLabel: `${pgeo.w}×${pgeo.h}`, oamY: pgeo.y, baseOamY: pgeo.y,
      },
      { id: 'ring', width: 288, height: 48, transparent: true, edited: false, baseRgba: ringRgba, rgba: new Uint8ClampedArray(ringRgba), sizeLabel: '288×48 (6×48×48)' },
    ],
  };
}

function buildBw(state) {
  const orig = state.items;
  const built = orig.slice();
  const layers = state.layers.map((l) => ({ ...l }));
  const byId = Object.fromEntries(layers.map((l) => [l.id, l]));
  const base = byId.base, road = byId.road, pointer = byId.pointer, ring = byId.ring;

  // 1) shared background palette + tiles
  if (base.edited || road.edited) {
    const pal = buildSharedPalette(orig[0], [
      { edited: base.edited, rgba: layerNativeRgba(base, 256, 256), indices: base.indices, transparent: false },
      { edited: road.edited, rgba: layerNativeRgba(road, 256, 256), indices: road.indices, transparent: true },
    ]);
    built[0] = pal.nclr;
    const nb1 = rebuildBg8Layer(orig[7], orig[16], pal.layers[0].indices, 256, 256, false);
    const nb2 = rebuildBg8Layer(orig[5], orig[17], pal.layers[1].indices, 256, 256, true);
    if (base.edited) { built[7] = nb1.ncgr; built[16] = nb1.nscr; }
    if (road.edited) { built[5] = nb2.ncgr; built[17] = nb2.nscr; }
    base.indices = new Uint16Array(pal.layers[0].indices);
    road.indices = new Uint16Array(pal.layers[1].indices);
    // Native-size edits show the exact colours the game will show; larger
    // working images keep their own pixels for preview/export and are only
    // shrunk while writing the ROM.
    if (base.width === 256 && base.height === 256) {
      base.rgba = makeRgbaFromIndices(pal.layers[0].indices, pal.palette, 256, 256, -1);
    }
    if (road.width === 256 && road.height === 256) {
      const roadIdx = new Uint16Array(256 * 256);
      for (let i = 0; i < roadIdx.length; i++) roadIdx[i] = pal.layers[1].indices[i];
      road.rgba = makeRgbaFromIndices(roadIdx, pal.palette, 256, 256, 0);
    }
  }

  // 2) sprite tiles / cells / palettes (only when pointer or ring edited)
  if (pointer.edited || ring.edited) {
    const nclrSpr = new Uint8Array(orig[2]);
    const ncgrInfoOrig = ncgrInfo(orig[8]);
    const ts = new TileSet(4);
    for (let i = 0; i < ncgrInfoOrig.tileCount; i++) ts.addRaw(readTileBytes4(orig[8], i));
    const cells = parseNcerCells(orig[12]);
    const cellOams = cells.map((c) => c.oams.map((o) => ({ o0: o.o0, o1: o.o1, o2: o.o2, p: o.p })));
    const appendTilesAtAligned = (tileArrays) => {
      while (ts.tiles.length % 4 !== 0) ts.tiles.push(new Uint8Array(32));
      const start = ts.tiles.length;
      for (const t of tileArrays) ts.tiles.push(t);
      return start;
    };
    const encodeRectTiles = (indices, fw, x0, y0, w, h) => {
      const out = [];
      for (let ty = 0; ty < h / 8; ty++) for (let tx = 0; tx < w / 8; tx++) {
        const px = new Uint8Array(64);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
          const sx = x0 + tx * 8 + x, sy = y0 + ty * 8 + y;
          px[y * 8 + x] = (sx >= 0 && sy >= 0 && sx < fw && sy < indices.length / fw) ? indices[sy * fw + sx] : 0;
        }
        out.push(encodeTile4(px));
      }
      return out;
    };
    // pointer: preview shows it fitted into the original 16x16 reference box,
    // but the ROM keeps the imported image at its real size (16/32/64/... up to
    // 512, even multiples of 16). 16/32/64 use one OAM; larger sizes are split
    // into 64x64 / 32x32 OAM tiles anchored at the same bottom-left point.
    if (pointer.edited) {
      if (!townMapSizeAllowed(16, 16, pointer.width, pointer.height)) {
        fail('TOWN_BAD_SIZE', { width: 16, height: 16, gotW: pointer.width, gotH: pointer.height });
      }
      const pw = pointer.width, ph = pointer.height;
      const q = quantizeTransparentImage(pointer.rgba, 15);
      writeSpritePalette(nclrSpr, 10, q.palette);
      const prio = (cellOams[7]?.[0]?.o2 || 0) & 0x0C00;
      const oams = [];
      for (const block of pointerOamLayout(pw, ph)) {
        const tiles = encodeRectTiles(q.indices, pw, block.x, block.y, block.w, block.h);
        const start = appendTilesAtAligned(tiles);
        const tileField = start / 4;
        if (tileField > 1023 || ts.tiles.length > 4096) fail('TOWN_TOO_MANY_TILES');
        const wy = (block.y - ph) & 0xFF;
        const wx = block.x & 0x1FF;
        oams.push({
          o0: wy | (block.shape << 14),
          o1: wx | (block.size << 14),
          o2: prio | (tileField & 0x3FF) | (10 << 12),
        });
      }
      cellOams[7] = oams;
      if (pointer.width === 16 && pointer.height === 16) {
        pointer.rgba = spriteRgbaFromIndices(q.indices, q.palette, 16, 16);
      }
      pointer.reduced = q.reduced;
    }
    // ring: six 48x48 frames in one 288x48 strip.
    // Each frame is given a full 3x3 grid of 16x16 OAMs so every pixel of the
    // exported 48x48 frame is editable (the original small frames only covered
    // their own centre, which would silently clip a larger redraw).
    if (ring.edited) {
      if (!townMapSizeAllowed(288, 48, ring.width, ring.height)) {
        fail('TOWN_BAD_SIZE', { width: 288, height: 48, gotW: ring.width, gotH: ring.height });
      }
      const q = quantizeTransparentImage(layerNativeRgba(ring, 288, 48), 15);
      writeSpritePalette(nclrSpr, 11, q.palette);
      const ringCells = [9, 10, 11, 12, 13, 14];
      ringCells.forEach((ci, fi) => {
        const frame = new Uint8Array(48 * 48);
        for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) frame[y * 48 + x] = q.indices[y * 288 + fi * 48 + x];
        const prio = (cellOams[ci][0]?.o2 || 0) & 0x0C00;
        const rebuilt = [];
        for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
          const wx = -24 + gx * 16, wy = -24 + gy * 16;
          const tiles = encodeRectTiles(frame, 48, wx + 24, wy + 24, 16, 16);
          const start = appendTilesAtAligned(tiles);
          const tileField = start / 4;
          const o0 = (wy & 0xFF) | (0 << 14);            // shape 0 = square
          const o1 = (wx & 0x1FF) | (1 << 14);           // size 1 = 16x16
          const o2 = prio | (tileField & 0x3FF) | (11 << 12);
          rebuilt.push({ o0, o1, o2 });
        }
        cellOams[ci] = rebuilt;
      });
      if (ring.width === 288 && ring.height === 48) {
        ring.rgba = spriteRgbaFromIndices(q.indices, q.palette, 288, 48);
      }
      ring.reduced = q.reduced;
    }
    built[8] = rebuildNcgr(orig[8], ts.bytes(), { updateDims: false });
    built[12] = serializeNcer(orig[12], cellOams);
    built[2] = nclrSpr;
  }

  state.built = built;
  state.layers = layers;
}
function readTileBytes4(m, tileIndex) {
  const base = 0x30 + tileIndex * 32;
  return new Uint8Array(m.subarray(base, base + 32));
}

// ---------------------------------------------------------------- Platinum family
// The seven 16x16 cells are seven node SHAPES, not frames. The game overlays
// them at fixed map positions (one per fly location). PokeMMO renders every
// unlocked town node with the red/green palette 7 (the original DS blue palette 6
// is not used there), so the preview uses palette 7 for all 20 markers.
// Coordinates follow the game's town-map grid:
// sprite x = 7 * gridX + offset + 25, y = 7 * gridY + offset - 34,
// and the 16x16 cell is centred on the sprite position.
const PT_NODE_MARKERS = [
  // { shape, cx, cy } (cx/cy = screen position of the 16x16 sprite centre)
  { shape: 0, cx: 3 * 7 + 25, cy: 27 * 7 - 34 },        // Twinleaf Town
  { shape: 0, cx: 5 * 7 + 25, cy: 26 * 7 - 34 },        // Sandgem Town
  { shape: 1, cx: 5 * 7 + 25, cy: 19 * 7 + 3 - 34 },    // Floaroma Town
  { shape: 5, cx: 17 * 7 + 3 + 25, cy: 20 * 7 - 34 },   // Solaceon Town
  { shape: 0, cx: 14 * 7 + 25, cy: 16 * 7 - 34 },       // Celestic Town
  { shape: 0, cx: 20 * 7 + 25, cy: 10 * 7 - 34 },       // Survival Area
  { shape: 0, cx: 25 * 7 + 25, cy: 14 * 7 - 34 },       // Resort Area
  { shape: 2, cx: 4 * 7 + 3 + 25, cy: 23 * 7 + 3 - 34 },  // Jubilife City
  { shape: 1, cx: 1 * 7 + 25, cy: 22 * 7 + 3 - 34 },      // Canalave City
  { shape: 4, cx: 8 * 7 + 4 + 25, cy: 23 * 7 + 3 - 34 },  // Oreburgh City
  { shape: 3, cx: 9 * 7 + 3 + 25, cy: 16 * 7 + 3 - 34 },  // Eterna City
  { shape: 2, cx: 14 * 7 + 3 + 25, cy: 21 * 7 + 3 - 34 }, // Hearthome City
  { shape: 2, cx: 18 * 7 + 3 + 25, cy: 25 * 7 + 3 - 34 }, // Pastoria City
  { shape: 2, cx: 21 * 7 + 3 + 25, cy: 18 * 7 + 3 - 34 }, // Veilstone City
  { shape: 2, cx: 26 * 7 + 3 + 25, cy: 23 * 7 + 3 - 34 }, // Sunyshore City
  { shape: 1, cx: 11 * 7 + 25, cy: 6 * 7 + 3 - 34 },      // Snowpoint City
  { shape: 5, cx: 19 * 7 + 4 + 25, cy: 13 * 7 - 34 },     // Fight Area
  { shape: 6, cx: 9 * 7 + 25, cy: 28 * 7 - 34 },          // Pal Park gate (Route 221)
  { shape: 6, cx: 26 * 7 + 25, cy: 18 * 7 - 34 },         // Victory Road gate
  { shape: 0, cx: 26 * 7 + 25, cy: 17 * 7 - 34 },         // Pokémon League
];
const PT_NODE_SLOTS_A = [1, 3, 4, 6, 7];       // shapes 0-5: shared with blue palette 6
const PT_NODE_SLOTS_B = [1, 7, 11, 12, 14];    // shape 6 (small rectangle): red/green only

function ptNodeIndexMap(ncgr, ncer) {
  const map = new Uint8Array(112 * 16);
  const cells = parseNcerCells(ncer);
  for (let fi = 0; fi < 7; fi++) {
    const cell = cells[fi];
    if (!cell) continue;
    for (const oam of cell.oams) {
      const baseTile = oam.o2 & 0x3FF;
      for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
        const tile = readTile4(ncgr, baseTile + ty * 2 + tx);
        for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
          map[(ty * 8 + py) * 112 + fi * 16 + tx * 8 + px] = tile[py * 8 + px];
        }
      }
    }
  }
  return map;
}

function buildPtNodeOverlay(built) {
  const cells = parseNcerCells(built[17]);
  const renderPal = (board) => {
    const fn = (li) => {
      if (!li) return null;
      const rgb = rgb8(...unpack555(readNclr555(built[2], board * 16 + li)));
      return rgb;
    };
    return renderCells(built[17], cells.slice(0, 7), built[16], 1, 16, 16, -8, -8, fn);
  };
  const redCells = renderPal(7);
  const overlay = new Uint8ClampedArray(256 * 192 * 4);
  for (const m of PT_NODE_MARKERS) {
    const cell = redCells[m.shape];
    if (!cell) continue;
    const dx = m.cx - 8, dy = m.cy - 8;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const tx = dx + x, ty = dy + y;
      if (tx < 0 || ty < 0 || tx >= 256 || ty >= 192) continue;
      const s = (y * 16 + x) * 4, d = (ty * 256 + tx) * 4;
      if (!cell.rgba[s + 3]) continue;
      overlay[d] = cell.rgba[s]; overlay[d + 1] = cell.rgba[s + 1]; overlay[d + 2] = cell.rgba[s + 2]; overlay[d + 3] = 255;
    }
  }
  return overlay;
}

function inspectPlatinum(items) {
  const nclr0 = items[0], nclr2 = items[2], ncgr19 = items[19], nscr22 = items[22], nscr24 = items[24];
  const ncgrSpr = items[16], ncer = items[17];
  const base = renderBg4(nscr22, ncgr19, nclr0, false);
  const route = renderBg4(nscr24, ncgr19, nclr0, true);
  const cells = parseNcerCells(ncer);
  const paletteSpr = (li, pal) => rgb8(...unpack555(readNclr555(nclr2, pal * 16 + li)));
  const nodeFrames = renderCells(ncer, cells.slice(0, 7), ncgrSpr, 1, 16, 16, -8, -8, paletteSpr);
  const nodeRgba = new Uint8ClampedArray(112 * 16 * 4);
  nodeFrames.forEach((f, fi) => {
    for (let y = 0; y < 16; y++) nodeRgba.set(f.rgba.subarray(y * 16 * 4, (y + 1) * 16 * 4), (y * 112 + fi * 16) * 4);
  });
  const nodeIndices = ptNodeIndexMap(ncgrSpr, ncer);
  const state = {
    family: 'platinum', path: 'graphic/tmap_gra.narc', width: 256, height: 192,
    items, built: items.slice(),
    layers: [
      { id: 'base', width: 256, height: 192, transparent: false, edited: false,
        baseIndices: new Uint8Array(base.indices), indices: new Uint8Array(base.indices),
        baseRgba: base.rgba, rgba: new Uint8ClampedArray(base.rgba), sizeLabel: '256×192' },
      { id: 'route', width: 256, height: 192, transparent: true, edited: false,
        baseIndices: new Uint8Array(route.indices), indices: new Uint8Array(route.indices),
        baseRgba: route.rgba, rgba: new Uint8ClampedArray(route.rgba), sizeLabel: '256×192' },
      { id: 'nodes', width: 112, height: 16, transparent: true, edited: false,
        baseIndices: nodeIndices, indices: new Uint8Array(nodeIndices),
        baseRgba: nodeRgba, rgba: new Uint8ClampedArray(nodeRgba), sizeLabel: '112×16 (7×16×16)' },
    ],
  };
  state.nodeOverlay = buildPtNodeOverlay(items);
  return state;
}

function buildPtBoardPalette(origNclr, board, rgba, transparent, n = 15) {
  // quantise RGBA to at most 15 colours; update board (0 or 1) in NCLR0; return indices + palette8
  const q = quantizeTransparentImage(rgba, n);
  const palette8 = [];
  for (let i = 0; i < 16; i++) palette8.push(q.palette[i] || null);
  palette8[0] = null; // index 0 stays transparent / unused
  const out = new Uint8Array(origNclr);
  for (let i = 0; i < 16; i++) {
    const c = palette8[i];
    writeNclr555(out, board * 16 + i, c ? pack555(rgb5(c[0], c[1], c[2])) : 0);
  }
  return { indices: q.indices, palette8, palette5: q.palette5, nclr: out, reduced: q.reduced };
}

function buildPt(state) {
  const orig = state.items;
  const built = orig.slice();
  const layers = state.layers.map((l) => ({ ...l }));
  const byId = Object.fromEntries(layers.map((l) => [l.id, l]));
  const base = byId.base, route = byId.route, nodes = byId.nodes;

  if (base.edited || route.edited) {
    let nclr = new Uint8Array(orig[0]);
    let baseIdx, routeIdx, basePal, routePal;
    if (base.edited) {
      const r = buildPtBoardPalette(orig[0], 0, layerNativeRgba(base, 256, 192), false, 15);
      nclr = r.nclr; baseIdx = r.indices; basePal = r.palette8; base.reduced = r.reduced;
    } else {
      baseIdx = new Uint8Array(base.indices);
      basePal = [];
      for (let i = 0; i < 16; i++) basePal.push(rgb8(...unpack555(readNclr555(orig[0], i))));
      basePal[0] = null;
    }
    if (route.edited) {
      const r = buildPtBoardPalette(nclr, 1, layerNativeRgba(route, 256, 192), true, 15);
      nclr = r.nclr; routeIdx = r.indices; routePal = r.palette8; route.reduced = r.reduced;
    } else {
      routeIdx = new Uint8Array(route.indices);
      routePal = [];
      for (let i = 0; i < 16; i++) routePal.push(rgb8(...unpack555(readNclr555(orig[0], 16 + i))));
      routePal[0] = null;
    }
    // Shared tile set across base + route (4bpp local indices)
    const ts = new TileSet(4);
    const buildLayer = (indices, palBit, origNscr) => {
      const entries = new Uint16Array(32 * 24);
      for (let ty = 0; ty < 24; ty++) for (let tx = 0; tx < 32; tx++) {
        const px = gridTile(indices, 256, tx, ty);
        const hit = ts.addPx(px);
        if (hit.tile > 1023) fail('TOWN_TOO_MANY_TILES');
        entries[ty * 32 + tx] = hit.tile | ((hit.flip & 1) << 10) | (((hit.flip >> 1) & 1) << 11) | (palBit << 12);
      }
      return rebuildNscr(origNscr, entries);
    };
    const nscr22 = buildLayer(baseIdx, 0, orig[22]);
    const nscr24 = buildLayer(routeIdx, 1, orig[24]);
    built[0] = nclr;
    built[19] = rebuildNcgr(orig[19], ts.bytes(), { updateDims: true, wx: 64, hy: Math.ceil(ts.tiles.length / 64) });
    built[22] = nscr22;
    built[24] = nscr24;
    base.indices = new Uint8Array(baseIdx);
    route.indices = new Uint8Array(routeIdx);
    const baseOut = makeRgbaFromIndices(baseIdx, basePal, 256, 192, -1);
    const routeOut = makeRgbaFromIndices(routeIdx, routePal, 256, 192, 0);
    if (base.width === 256 && base.height === 192) base.rgba = baseOut;
    if (route.width === 256 && route.height === 192) route.rgba = routeOut;
  }

  if (nodes.edited) {
    const native = layerNativeRgba(nodes, 112, 16);
    const nclr2 = new Uint8Array(orig[2]);
    const origPal7 = new Array(16).fill(null);
    for (let i = 1; i < 16; i++) origPal7[i] = rgb8(...unpack555(readNclr555(orig[2], 7 * 16 + i)));
    const prevMap = (nodes.indices && nodes.indices.length === 112 * 16)
      ? nodes.indices : ptNodeIndexMap(orig[16], orig[17]);
    const sums = Array.from({ length: 16 }, () => [0, 0, 0, 0]);
    const outIdx = new Uint8Array(112 * 16);
    for (let fi = 0; fi < 7; fi++) {
      const allowed = fi === 6 ? PT_NODE_SLOTS_B : PT_NODE_SLOTS_A;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const pos = y * 112 + fi * 16 + x;
        if (native[pos * 4 + 3] < 128) continue;
        const r = native[pos * 4], g = native[pos * 4 + 1], b = native[pos * 4 + 2];
        let li = prevMap[pos];
        if (!allowed.includes(li)) {
          let bestD = Infinity;
          for (const k of allowed) {
            const c = origPal7[k];
            const d = (c[0] - r) ** 2 * 3 + (c[1] - g) ** 2 * 4 + (c[2] - b) ** 2 * 2;
            if (d < bestD) { bestD = d; li = k; }
          }
        }
        outIdx[pos] = li;
        sums[li][0] += r; sums[li][1] += g; sums[li][2] += b; sums[li][3]++;
      }
    }
    const pal7 = [null];
    for (let i = 1; i < 16; i++) {
      pal7.push(sums[i][3] ? [Math.round(sums[i][0] / sums[i][3]), Math.round(sums[i][1] / sums[i][3]), Math.round(sums[i][2] / sums[i][3])] : origPal7[i]);
    }
    // PokeMMO draws each 16x16 marker quad at a non-integer scale and its
    // bottom edge samples one extra pixel row, wrapping back to row 0. For a
    // frame that uses row 0 but has an empty bottom row, move its pixels down
    // one row: wrapped row 0 is then transparent, so no 1px line (a copy of
    // row 0) shows under those markers.
    for (let fi = 0; fi < 7; fi++) {
      let row0Used = false, row15Used = false;
      for (let x = 0; x < 16; x++) {
        if (outIdx[fi * 16 + x]) row0Used = true;
        if (outIdx[15 * 112 + fi * 16 + x]) row15Used = true;
      }
      if (row0Used && !row15Used) {
        for (let y = 15; y >= 1; y--) for (let x = 0; x < 16; x++) {
          outIdx[y * 112 + fi * 16 + x] = outIdx[(y - 1) * 112 + fi * 16 + x];
        }
        for (let x = 0; x < 16; x++) outIdx[fi * 16 + x] = 0;
      }
    }
    // Only board 7 changes: blue towns keep using palette 6 with the same tile
    // indices (1/3/4/6/7) and therefore stay blue and intact.
    writeSpritePalette(nclr2, 7, pal7);
    const tiles = [];
    for (let fi = 0; fi < 7; fi++) {
      for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
        const px = new Uint8Array(64);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[y * 8 + x] = outIdx[(ty * 8 + y) * 112 + fi * 16 + tx * 8 + x];
        tiles.push(encodeTile4(px));
      }
    }
    built[16] = rebuildNcgr(orig[16], concatTiles(tiles), { updateDims: false });
    built[2] = nclr2;
    const ncer = new Uint8Array(orig[17]);
    const cells = parseNcerCells(ncer);
    for (let fi = 0; fi < 7; fi++) {
      const cell = cells[fi];
      for (const oam of cell.oams) {
        const o1 = oam.o1 & ~0x3000;
        const o2 = (oam.o2 & 0x0C00) | ((fi * 4) & 0x3FF) | (7 << 12);
        writeOam(ncer, oam.p, oam.o0, o1, o2);
      }
    }
    built[17] = ncer;
    nodes.indices = new Uint8Array(outIdx);
    if (nodes.width === 112 && nodes.height === 16) {
      nodes.rgba = spriteRgbaFromIndices(outIdx, pal7, 112, 16);
    }
    const distinct = new Set();
    for (let i = 0; i < 112 * 16; i++) if (outIdx[i]) distinct.add(((native[i * 4] << 16) | (native[i * 4 + 1] << 8) | native[i * 4 + 2]));
    nodes.reduced = distinct.size > 15;
  }
  state.built = built;
  state.layers = layers;
  state.nodeOverlay = buildPtNodeOverlay(built);
}
function concatTiles(tiles) {
  let total = 0; for (const t of tiles) total += t.length;
  const out = new Uint8Array(total); let p = 0;
  for (const t of tiles) { out.set(t, p); p += t.length; }
  return out;
}

// ---------------------------------------------------------------- HGSS family
// a/1/4/4 item 11 is a 512x512 sheet. The top row holds a 376x160 Johto map
// (x 0..375) plus a 72x160 empty map piece (x 384..455). PokeMMO only opens
// the left half of Johto: its 256x160 screen is 232 px of the main map
// (x 0..231) with the rightmost 24 px of the empty piece (x 432..455) stitched
// on the right. Preview/import/edit expose that composed 256x160 screen.
// PokeMMO also colours the map from the shared 0..63 palette range that is
// mirrored in NCLR 20/21/22/24/63 (item 23 alone is not what it reads).
const HGSS_VIEW_W = 256;
const HGSS_VIEW_H = 160;
const HGSS_MAIN_W = 232;
const HGSS_FILL_X = 432;
const HGSS_SHARED_MAX = 63;

function hgssSourceX(x) {
  return x < HGSS_MAIN_W ? x : HGSS_FILL_X + (x - HGSS_MAIN_W);
}
function hgssIsVisibleSource(x, y, w, h) {
  if (y >= h) return false;
  if (x < HGSS_MAIN_W) return true;
  return x >= HGSS_FILL_X && x < HGSS_FILL_X + (HGSS_VIEW_W - HGSS_MAIN_W);
}

function inspectHgss(items) {
  const nscr = items[11], ncgr = items[10], nclr = items[23];
  const { w, h, tw, th } = nscrInfo(nscr);
  const entries = readNscrEntries(nscr);
  const sheet = new Uint8Array(w * h);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const entry = entries[ty * tw + tx];
    const tile = readTile8(ncgr, entry & 0x3FF);
    const hflip = (entry >> 10) & 1, vflip = (entry >> 11) & 1;
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
      const sx = hflip ? 7 - px : px, sy = vflip ? 7 - py : py;
      sheet[(ty * 8 + py) * w + (tx * 8 + px)] = tile[sy * 8 + sx];
    }
  }
  const palette = [];
  for (let i = 0; i < 240; i++) palette.push(rgb8(...unpack555(readNclr555(nclr, i))));
  const vw = Math.min(HGSS_VIEW_W, w), vh = Math.min(HGSS_VIEW_H, h);
  const indices = new Uint8Array(vw * vh);
  const rgba = new Uint8ClampedArray(vw * vh * 4);
  for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
    const sx = hgssSourceX(x);
    const li = sx < w ? sheet[y * w + sx] : 0;
    indices[y * vw + x] = li;
    if (!li) continue;
    const c = palette[li];
    if (!c) continue;
    const at = (y * vw + x) * 4;
    rgba[at] = c[0]; rgba[at + 1] = c[1]; rgba[at + 2] = c[2]; rgba[at + 3] = 255;
  }
  // Palette slots used outside the two visible source regions must stay
  // untouched when the visible map body is recoloured or replaced.
  const restUsed = new Uint8Array(240);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (hgssIsVisibleSource(x, y, vw, vh)) continue;
    const li = sheet[y * w + x];
    if (li) restUsed[li] = 1;
  }
  const baseRgba = rgba;
  return {
    family: 'hgss', path: 'a/1/4/4', width: vw, height: vh,
    items, built: items.slice(), hgssRestUsed: restUsed, hgssSheetIndices: sheet,
    layers: [{
      id: 'full', width: vw, height: vh, transparent: true, edited: false,
      baseIndices: new Uint8Array(indices), indices: new Uint8Array(indices),
      baseRgba, rgba: new Uint8ClampedArray(baseRgba), sizeLabel: `${vw}×${vh}`,
    }],
  };
}

function buildHgss(state) {
  const orig = state.items;
  const built = orig.slice();
  const layer = { ...state.layers[0] };
  if (!layer.edited) {
    layer.rgba = new Uint8ClampedArray(layer.baseRgba);
    layer.indices = new Uint8Array(layer.baseIndices);
    state.built = built; state.layers = [layer];
    return;
  }
  const nclrOrig = orig[23];
  // PokeMMO renders the Johto map through the shared 0..63 colour range that
  // NCLR 20/21/22/24/63 mirror from item 23. Keep every new/edited colour
  // inside that shared range and mirror the updated slots to all copies.
  const palette = [null];
  for (let i = 1; i < 240; i++) {
    palette.push(i <= HGSS_SHARED_MAX ? rgb8(...unpack555(readNclr555(nclrOrig, i))) : null);
  }
  const w = layer.baseWidth ?? HGSS_VIEW_W, h = layer.baseHeight ?? HGSS_VIEW_H;
  const cur = (layer.indices && layer.indices.length === w * h)
    ? new Uint8Array(layer.indices) : new Uint8Array(layer.baseIndices);
  const next = new Uint8Array(cur);
  const sourceRgba = layerNativeRgba(layer, w, h);
  const restUsed = state.hgssRestUsed || new Uint8Array(240);
  // First pass: for every used original palette slot, pick the colour most of
  // its pixels now want. Hue/pick edits give every slot exactly one new
  // colour, so indices (and therefore every existing tile) stay untouched
  // while the NCLR palette is updated in place. Slots also used by the other
  // sheet regions stay original and get separate safe slots instead.
  const votes = Array.from({ length: HGSS_SHARED_MAX + 1 }, () => new Map());
  const usedOld = new Uint8Array(HGSS_SHARED_MAX + 1);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4, a = sourceRgba[p + 3];
    if (a < 128) { next[i] = 0; continue; }
    const old = cur[i];
    if (old && old <= HGSS_SHARED_MAX) {
      usedOld[old] = 1;
      const k = colorKey(sourceRgba[p], sourceRgba[p + 1], sourceRgba[p + 2]);
      const m = votes[old];
      m.set(k, (m.get(k) || 0) + 1);
    }
  }
  for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
    const m = votes[i];
    if (!m.size || restUsed[i]) continue;
    let bestKey = 0, bestN = -1;
    for (const [k, n] of m) if (n > bestN) { bestN = n; bestKey = k; }
    palette[i] = rgb8(...unpack555(bestKey));
  }
  const lookup = new Map();
  for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
    if (!palette[i] || restUsed[i]) continue;
    const k = colorKey(palette[i][0], palette[i][1], palette[i][2]);
    if (!lookup.has(k)) lookup.set(k, i);
  }
  for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
    if (!palette[i] || !restUsed[i]) continue;
    const k = colorKey(palette[i][0], palette[i][1], palette[i][2]);
    if (!lookup.has(k)) lookup.set(k, i);
  }
  const free = [];
  for (let i = 1; i <= HGSS_SHARED_MAX; i++) if (!usedOld[i] && !restUsed[i]) free.push(i);
  // Second pass: keep the original slot wherever its updated colour already
  // matches (tile-preserving), reuse another matching slot, then take a free
  // slot for a genuinely new colour, and only fall back to nearest when the
  // shared 64-colour table is full.
  for (let i = 0; i < w * h; i++) {
    const p = i * 4, a = sourceRgba[p + 3];
    if (a < 128) { next[i] = 0; continue; }
    const r = sourceRgba[p], g = sourceRgba[p + 1], b = sourceRgba[p + 2];
    const k = colorKey(r, g, b);
    const old = cur[i];
    if (old && palette[old] && colorKey(palette[old][0], palette[old][1], palette[old][2]) === k) {
      next[i] = old;
      continue;
    }
    if (lookup.has(k)) { next[i] = lookup.get(k); continue; }
    if (free.length) {
      const slot = free.shift();
      for (const [oldK, oldSlot] of lookup) if (oldSlot === slot) lookup.delete(oldK);
      palette[slot] = rgb8(...unpack555(k));
      lookup.set(k, slot);
      next[i] = slot;
      continue;
    }
    const ni = nearestColorIndex([r, g, b], palette, HGSS_SHARED_MAX);
    lookup.set(k, ni);
    next[i] = ni;
  }
  const nclr = new Uint8Array(nclrOrig);
  for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
    if (!palette[i] || restUsed[i]) continue;
    writeNclr555(nclr, i, pack555(rgb5(palette[i][0], palette[i][1], palette[i][2])));
  }
  built[23] = nclr;
  // Mirror the updated shared slots into every NCLR member that originally
  // copied item 23's 1..63 colours (20/21/22/24/63 in HGSS), leaving their
  // index 0 and 64+ UI colours untouched.
  for (let k = 0; k < orig.length; k++) {
    if (k === 23) continue;
    const src = orig[k];
    if (!src || src.length < 0x28 || src[0] !== 0x52 || src[1] !== 0x4C || src[2] !== 0x43 || src[3] !== 0x4E) continue;
    let same = true;
    try {
      for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
        if (readNclr555(src, i) !== readNclr555(nclrOrig, i)) { same = false; break; }
      }
    } catch { same = false; }
    if (!same) continue;
    const mirror = new Uint8Array(src);
    let changed = false;
    for (let i = 1; i <= HGSS_SHARED_MAX; i++) {
      const v = readNclr555(nclr, i);
      if (readNclr555(mirror, i) !== v) { writeNclr555(mirror, i, v); changed = true; }
    }
    if (changed) built[k] = mirror;
  }
  // Rebuild the full sheet tilemap from the original sheet indices with only
  // the visible source regions replaced: main map x 0..231 and the rightmost
  // 24 px of the empty map piece x 432..455. Everything else stays identical.
  const sheetInfo = nscrInfo(orig[11]);
  const sheet = state.hgssSheetIndices
    ? new Uint8Array(state.hgssSheetIndices)
    : new Uint8Array(sheetInfo.w * sheetInfo.h);
  if (!state.hgssSheetIndices) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = hgssSourceX(x);
      if (sx < sheetInfo.w && y < sheetInfo.h) sheet[y * sheetInfo.w + sx] = cur[y * w + x];
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = hgssSourceX(x);
      if (sx < sheetInfo.w && y < sheetInfo.h) sheet[y * sheetInfo.w + sx] = next[y * w + x];
    }
    // PokeMMO's right-hand 24 px quad samples one sheet column to the left
    // (x 431) for the single pixel on the seam. Keep that guard column equal
    // to the first visible column of the replaced piece (x 432) so no old
    // colour or vertical line shows through at the join.
    if (HGSS_FILL_X > 0 && w > HGSS_MAIN_W && y < sheetInfo.h) {
      sheet[y * sheetInfo.w + (HGSS_FILL_X - 1)] = next[y * w + HGSS_MAIN_W];
    }
  }
  const ts = new TileSet(8);
  const entries = new Uint16Array(sheetInfo.tw * sheetInfo.th);
  for (let ty = 0; ty < sheetInfo.th; ty++) for (let tx = 0; tx < sheetInfo.tw; tx++) {
    const px = gridTile(sheet, sheetInfo.w, tx, ty);
    const hit = ts.addPx(px);
    if (hit.tile > 1023) fail('TOWN_TOO_MANY_TILES');
    entries[ty * sheetInfo.tw + tx] = hit.tile | ((hit.flip & 1) << 10) | (((hit.flip >> 1) & 1) << 11);
  }
  built[10] = rebuildNcgr(orig[10], ts.bytes(), { updateDims: true, wx: 64, hy: Math.ceil(ts.tiles.length / 64) });
  built[11] = rebuildNscr(orig[11], entries);
  layer.indices = next;
  if (layer.width === w && layer.height === h) {
    layer.rgba = makeRgbaFromIndices(next, palette, w, h, 0);
  }
  state.built = built;
  state.layers = [layer];
}
function readTileBytes8(m, tileIndex) {
  const base = 0x30 + tileIndex * 64;
  return new Uint8Array(m.subarray(base, base + 64));
}

// ---------------------------------------------------------------- public API
export function inspectTownMap(bytes, family) {
  let N, path;
  if (family === 'bw') path = 'a/0/8/5';
  else if (family === 'platinum') path = 'graphic/tmap_gra.narc';
  else if (family === 'hgss') path = 'a/1/4/4';
  else fail('TOWN_UNSUPPORTED');
  const R = rom.parseRom(bytes);
  let file;
  try { file = rom.readFile(bytes, R, path); } catch { fail('TOWN_NO_ARCHIVE'); }
  N = rom.parseNarc(file);
  if (!N) fail('TOWN_NO_ARCHIVE');
  const items = N.members.map((m) => new Uint8Array(m));
  let expected;
  if (family === 'bw') expected = 21;
  else if (family === 'platinum') expected = 30;
  else expected = 70;
  if (items.length !== expected) fail('TOWN_BAD_ARCHIVE', { got: items.length, expected });
  let state;
  if (family === 'bw') state = inspectBw(items);
  else if (family === 'platinum') state = inspectPlatinum(items);
  else state = inspectHgss(items);
  for (const l of state.layers) {
    if (l.baseWidth === undefined) l.baseWidth = l.width;
    if (l.baseHeight === undefined) l.baseHeight = l.height;
    if (l.baseSizeLabel === undefined) l.baseSizeLabel = l.sizeLabel || `${l.width}×${l.height}`;
  }
  return state;
}

function rebuildState(state) {
  if (state.family === 'bw') buildBw(state);
  else if (state.family === 'platinum') buildPt(state);
  else buildHgss(state);
}

export function layerInfo(state, layerId) {
  return state.layers.find((l) => l.id === layerId) || fail('TOWN_NO_LAYER');
}

/** Replace one layer's pixels with a native-size RGBA image. Returns a new state. */
export function editTownMapLayer(state, layerId, image) {
  const layer = state.layers.find((l) => l.id === layerId) || fail('TOWN_NO_LAYER');
  const nw = layer.baseWidth ?? layer.width;
  const nh = layer.baseHeight ?? layer.height;
  if (!image || !townMapSizeAllowed(nw, nh, image.width, image.height)) {
    fail('TOWN_BAD_SIZE', { width: nw, height: nh, gotW: image?.width, gotH: image?.height });
  }
  const rgba = image.data instanceof Uint8ClampedArray ? new Uint8ClampedArray(image.data) : new Uint8ClampedArray(image.data);
  const next = {
    ...state,
    built: state.built.slice(),
    layers: state.layers.map((l) => ({ ...l })),
  };
  const target = next.layers.find((l) => l.id === layerId);
  target.width = image.width;
  target.height = image.height;
  target.sizeLabel = (image.width === nw && image.height === nh)
    ? (layer.baseSizeLabel || `${nw}×${nh}`)
    : `${image.width}×${image.height}`;
  target.rgba = rgba;
  target.edited = true;
  rebuildState(next);
  return next;
}

/** Put one layer back to the pristine ROM pixels. Returns a new state. */
export function resetTownMapLayer(state, layerId) {
  const layer = state.layers.find((l) => l.id === layerId) || fail('TOWN_NO_LAYER');
  if (!layer.edited) return state;
  const next = {
    ...state,
    built: state.built.slice(),
    layers: state.layers.map((l) => ({ ...l })),
  };
  const target = next.layers.find((l) => l.id === layerId);
  target.edited = false;
  target.width = target.baseWidth ?? target.width;
  target.height = target.baseHeight ?? target.height;
  target.sizeLabel = target.baseSizeLabel ?? target.sizeLabel;
  target.oamY = target.baseOamY ?? target.oamY;
  target.rgba = new Uint8ClampedArray(target.baseRgba);
  if (target.baseIndices) target.indices = new Uint8Array(target.baseIndices);
  rebuildState(next);
  return next;
}

export function resetAllTownMap(state) {
  if (!state.layers.some((l) => l.edited)) return state;
  const next = {
    ...state,
    built: state.items.slice(),
    layers: state.layers.map((l) => ({
      ...l, edited: false,
      width: l.baseWidth ?? l.width,
      height: l.baseHeight ?? l.height,
      sizeLabel: l.baseSizeLabel ?? l.sizeLabel,
      oamY: l.baseOamY ?? l.oamY,
      rgba: new Uint8ClampedArray(l.baseRgba),
      indices: l.baseIndices ? new Uint8Array(l.baseIndices) : undefined,
    })),
  };
  rebuildState(next);
  return next;
}

/** Writes for every changed NARC member, ready for rom.buildRom. */
export function townMapWrites(state) {
  const writes = [];
  for (let i = 0; i < state.items.length; i++) {
    if (!bytesEqual(state.built[i], state.items[i])) {
      writes.push({ path: state.path, member: i, data: state.built[i] });
    }
  }
  return writes;
}

export function hasTownMapEdits(state) {
  return !!state && state.layers.some((l) => l.edited);
}

/**
 * A change object for the main (BW) tool's plan/changes pipeline, or null.
 */
export function townMapChange(state, familyLabel) {
  if (!state || !hasTownMapEdits(state)) return null;
  const writes = townMapWrites(state);
  if (!writes.length) return null;
  return {
    key: 'townmap:' + state.family,
    kind: 'townmap',
    family: state.family,
    name: { en: 'Town & Route Map', es: 'Mapa de rutas', zh: '城镇路线图' },
    sub: familyLabel || '',
    writes,
  };
}

/** Apply all current writes to a ROM in memory (used by tests and previews). */
export function buildTownMapRom(state, sourceBytes) {
  return rom.buildRom(sourceBytes, townMapWrites(state));
}