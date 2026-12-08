/*
 * Sinnoh (Platinum) self-portrait signboard — "kao_kanban" face replacement.
 *
 * Target: fielddata/areadata/area_map_tex/map_tex_set.narc, entry 12 (a BTX0
 * texture archive). One texture ("kao_kanban") is the 256 × 256 board face and
 * one palette ("kao_kanban_pl") colours it. The native texture is 64 × 64 in
 * 16 colours, so a replacement changes size, format and the texdata/paldata
 * layout — which the equal-length editors in nitro/texture-edit.js and
 * nitro/texture-pack.js deliberately refuse to do. This module rebuilds the
 * TEX0 block instead: blocks are cut on the original offsets, only the target
 * block is replaced, every other block is copied byte for byte.
 *
 * Colour 0 stays the magenta key (0x7C1F) and is the only transparent palette
 * entry, matching the retail board's cut-out shape.
 */
import * as rom from './rom.js';

export const KANBAN_PATH = 'fielddata/areadata/area_map_tex/map_tex_set.narc';
export const KANBAN_MEMBER = 12;
export const KANBAN_TEXTURE = 'kao_kanban';
export const KANBAN_PALETTE = 'kao_kanban_pl';
export const KANBAN_SIZE = 256;
export const KANBAN_FORMAT = 4; // 256 colours, 8bpp
export const KANBAN_PARAMS = (KANBAN_FORMAT << 10) | (5 << 4) | (5 << 7) | 0x2000; // 0x32D0
/** Board sizes the engine samples correctly; the panel lets the user pick one at export. */
export const KANBAN_SIZES = Object.freeze([64, 128, 256]);
export const boardParams = (size) => {
  const log = Math.log2(size) - 3;
  if (!KANBAN_SIZES.includes(size) || log % 1) throw new Error('Unsupported board size ' + size);
  return (KANBAN_FORMAT << 10) | (log << 4) | (log << 7) | 0x2000;
};
export const KEY_COLOUR = 0x7c1f; // magenta transparency key
export const ALPHA_CUTOFF = 128;

const distance = (r, g, b, x, y, z) => (r - x) ** 2 * 2 + (g - y) ** 2 * 4 + (b - z) ** 2 * 3;
/** 8-bit channel → 5-bit, rounded so 90 stays 11 like the retail editor output. */
const to5 = (v) => Math.round((v * 31) / 255);
const pack555 = (r, g, b) => (to5(r) | (to5(g) << 5) | (to5(b) << 10)) & 0x7fff;
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

function join(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Median cut on the widest channel, weighted by pixel count. */
function medianCut(buckets, max) {
  const bounds = (list) => {
    const lo = [255, 255, 255];
    const hi = [0, 0, 0];
    for (const c of list) {
      if (c.r < lo[0]) lo[0] = c.r;
      if (c.r > hi[0]) hi[0] = c.r;
      if (c.g < lo[1]) lo[1] = c.g;
      if (c.g > hi[1]) hi[1] = c.g;
      if (c.b < lo[2]) lo[2] = c.b;
      if (c.b > hi[2]) hi[2] = c.b;
    }
    return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  };
  const boxes = [{ list: buckets, count: buckets.reduce((a, c) => a + c.count, 0) }];
  while (boxes.length < max) {
    let pick = -1;
    let best = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].list.length < 2) continue;
      const span = bounds(boxes[i].list);
      const score = Math.max(span[0], span[1], span[2]) * Math.sqrt(boxes[i].count);
      if (score > best) { best = score; pick = i; }
    }
    if (pick < 0) break;
    const box = boxes[pick];
    const span = bounds(box.list);
    const channel = span[0] >= span[1] && span[0] >= span[2] ? 'r' : span[1] >= span[2] ? 'g' : 'b';
    const sorted = box.list.slice().sort((a, b) => a[channel] - b[channel]);
    let half = 0;
    let cut = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      half += sorted[i].count;
      cut = i + 1;
      if (half * 2 >= box.count) break;
    }
    if (!cut || cut >= sorted.length) cut = Math.floor(sorted.length / 2) || 1;
    const left = sorted.slice(0, cut);
    const right = sorted.slice(cut);
    if (!left.length || !right.length) { box.list = sorted.slice(0, 1); continue; }
    boxes.splice(pick, 1,
      { list: left, count: left.reduce((a, c) => a + c.count, 0) },
      { list: right, count: right.reduce((a, c) => a + c.count, 0) });
  }
  return boxes.map(({ list, count }) => {
    let r = 0, g = 0, b = 0;
    for (const c of list) { r += c.r * c.count; g += c.g * c.count; b += c.b * c.count; }
    return [clamp(Math.round(r / count)), clamp(Math.round(g / count)), clamp(Math.round(b / count))];
  });
}

/**
 * RGBA → 8bpp index stream + 512-byte palette. Index 0 is reserved for the
 * transparency key, opaque colours start at 1. Images above 255 opaque colours
 * are reduced, never rejected.
 */
export function quantize(rgba, { width = KANBAN_SIZE, height = KANBAN_SIZE } = {}) {
  const total = width * height;
  if (!(rgba instanceof Uint8Array) || rgba.length !== total * 4) throw new Error('Expected 256 × 256 RGBA pixels');
  const counts = new Map();
  for (let i = 0; i < total; i++) {
    if (rgba[i * 4 + 3] < ALPHA_CUTOFF) continue;
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (!counts.size) throw new Error('The image has no opaque pixels');
  const source = [...counts].map(([key, count]) => ({ key, count, r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255 }));
  const reduced = source.length > 255;
  const raw = reduced ? medianCut(source, 255) : source.map((c) => [c.r, c.g, c.b]);
  const palette = [];
  const seen = new Set();
  for (const [r, g, b] of raw) {
    const v = pack555(r, g, b);
    if (seen.has(v)) continue;
    seen.add(v);
    palette.push([r, g, b]);
    if (palette.length === 255) break;
  }
  const slots = new Map();
  const stream = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const a = rgba[i * 4 + 3];
    if (a < ALPHA_CUTOFF) { stream[i] = 0; continue; }
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    let slot = slots.get(key);
    if (slot === undefined) {
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      let best = 0;
      let bestDistance = Infinity;
      for (let k = 0; k < palette.length; k++) {
        const d = distance(r, g, b, palette[k][0], palette[k][1], palette[k][2]);
        if (d < bestDistance) { bestDistance = d; best = k; }
      }
      slot = best + 1;
      slots.set(key, slot);
    }
    stream[i] = slot;
  }
  const pal = new Uint8Array(512);
  const put = (i, v) => { pal[i * 2] = v & 255; pal[i * 2 + 1] = (v >>> 8) & 255; };
  put(0, KEY_COLOUR);
  palette.forEach(([r, g, b], i) => put(i + 1, pack555(r, g, b)));
  return { stream, pal, sourceColours: source.length, colours: palette.length, reduced };
}

/** Locate the TEX0 block inside a BTX0 texture entry. */
export function tex0Offset(item) {
  if (rom.ascii(item, 0, 4) === 'BTX0' && rom.ascii(item, 20, 4) === 'TEX0') return 20;
  const limit = Math.min(item.length - 4, 0x400);
  for (let i = 4; i <= limit; i++) if (rom.ascii(item, i, 4) === 'TEX0') return i;
  throw new Error('No TEX0 block in this map texture entry');
}

/** Read the signboard texture/palette and the layout needed to rebuild the block. */
export function readKanban(item) {
  if (!(item instanceof Uint8Array) || item.length < 0x100) throw new Error('Empty map texture entry');
  const t0 = tex0Offset(item);
  const amt = item[t0 + 0x3d];
  const info = t0 + 0x3c;
  const dinfo = info + 12 + amt * 4;
  const es = rom.u16(item, dinfo);
  const doff = dinfo + 4;
  const noff = doff + amt * es;
  const tda = t0 + rom.u32(item, t0 + 0x14);
  const pda = t0 + rom.u32(item, t0 + 0x38);
  const palinfo = t0 + rom.u32(item, t0 + 0x34);
  const pamount = item[palinfo + 1];
  const pdi = palinfo + 12 + pamount * 4;
  const pes = rom.u16(item, pdi);
  const pdata = pdi + 4;
  const end = t0 + rom.u32(item, t0 + 4);
  if (!(amt > 0 && pamount > 0 && es >= 8 && pes >= 4)) throw new Error('Unexpected TEX0 dictionaries');
  // texdata starts where the palette dictionary ends; paldata right after texdata.
  if (!(info < dinfo && dinfo < palinfo && palinfo < tda && tda <= pda && pda < end && end <= item.length)) throw new Error('Unexpected TEX0 layout');
  if (!(noff + amt * 16 <= palinfo && pdata + pamount * pes + pamount * 16 === tda)) throw new Error('Unexpected TEX0 dictionary layout');
  const textures = [];
  for (let i = 0; i < amt; i++) {
    const at = doff + i * es;
    textures.push({
      index: i,
      offset: rom.u16(item, at) << 3,
      params: rom.u16(item, at + 2),
      w0: rom.u16(item, at + 4),
      w1: rom.u16(item, at + 6),
      name: rom.ascii(item, noff + i * 16, 16),
    });
  }
  const palettes = [];
  const palNames = pdata + pamount * pes;
  for (let i = 0; i < pamount; i++) {
    palettes.push({ index: i, offset: rom.u16(item, pdi + 4 + i * pes) & 0x1fff, name: rom.ascii(item, palNames + i * 16, 16) });
  }
  const texture = textures.find((x) => x.name === KANBAN_TEXTURE);
  if (!texture) throw new Error('This archive has no ' + KANBAN_TEXTURE + ' texture');
  const palette = palettes.find((p) => p.name === KANBAN_PALETTE) || palettes.find((p) => p.name === KANBAN_TEXTURE);
  if (!palette) throw new Error('This archive has no ' + KANBAN_PALETTE + ' palette');
  const texOffsets = [...new Set(textures.map((t) => t.offset))].sort((a, b) => a - b);
  const palOffsets = [...new Set(palettes.map((p) => p.offset))].sort((a, b) => a - b);
  const nextOf = (list, value, endValue) => list[list.indexOf(value) + 1] ?? endValue;
  const texBlock = nextOf(texOffsets, texture.offset, pda - tda) - texture.offset;
  const palBlock = (nextOf(palOffsets, palette.offset, (end - pda) / 8) - palette.offset) * 8;
  // A block shared with another record would corrupt that record once it grows.
  if (textures.filter((t) => t.offset === texture.offset).length !== 1) throw new Error('The signboard texture shares its data block with another texture');
  if (palettes.filter((p) => p.offset === palette.offset).length !== 1) throw new Error('The signboard palette is shared with another texture');
  return {
    t0, amt, info, dinfo, es, doff, noff, tda, pda, palinfo, pamount, pdi, pes, pdata, end,
    textures, palettes, texture, palette, texOffsets, palOffsets, texBlock, palBlock,
  };
}

/** Rebuild the whole TEX0 block with one texture/palette pair replaced. */
export function rebuild(item, layout, { stream, pal, size = KANBAN_SIZE }) {
  const L = layout;
  const params = boardParams(size);
  const total = size * size;
  if (!(stream instanceof Uint8Array) || stream.length !== total) throw new Error('Expected a ' + total + '-byte index stream');
  if (!(pal instanceof Uint8Array) || pal.length !== 512) throw new Error('Expected a 512-byte palette');
  if (L.texBlock % 8 || L.palBlock % 8) throw new Error('Target blocks are not 8-byte aligned');

  const texMap = new Map();
  const texParts = [];
  let acc = 0;
  for (const off of L.texOffsets) {
    const length = (L.texOffsets[L.texOffsets.indexOf(off) + 1] ?? (L.pda - L.tda)) - off;
    texMap.set(off, acc);
    if (off === L.texture.offset) texParts.push(stream);
    else texParts.push(item.subarray(L.tda + off, L.tda + off + length));
    acc += off === L.texture.offset ? total : length;
  }
  const padLen = (L.end - L.pda) / 8;
  const palMap = new Map();
  const palParts = [];
  let palAcc = 0;
  for (const off of L.palOffsets) {
    const length = ((L.palOffsets[L.palOffsets.indexOf(off) + 1] ?? padLen) - off) * 8;
    palMap.set(off, palAcc / 8);
    if (off === L.palette.offset) palParts.push(pal);
    else palParts.push(item.subarray(L.pda + off * 8, L.pda + off * 8 + length));
    palAcc += off === L.palette.offset ? 512 : length;
  }

  const texHead = new Uint8Array(item.subarray(L.info, L.doff));
  texHead[L.dinfo + 2 - L.info] = 0;
  texHead[L.dinfo + 3 - L.info] = 0;
  const texRecords = new Uint8Array(L.amt * L.es);
  for (const x of L.textures) {
    const at = x.index * L.es;
    rom.w16(texRecords, at, (texMap.get(x.offset) >> 3) & 0xffff);
    const replaced = x.index === L.texture.index;
    rom.w16(texRecords, at + 2, replaced ? params : x.params);
    rom.w16(texRecords, at + 4, replaced ? size - 1 : x.w0);
    rom.w16(texRecords, at + 6, x.w1);
  }
  const texinfo = join([texHead, texRecords, item.subarray(L.noff, L.noff + L.amt * 16)]);

  const palHead = new Uint8Array(item.subarray(L.palinfo, L.pdi + 4));
  palHead[L.pdi + 2 - L.palinfo] = 0;
  palHead[L.pdi + 3 - L.palinfo] = 0;
  const palRecords = new Uint8Array(L.pamount * L.pes);
  for (const p of L.palettes) {
    const at = p.index * L.pes;
    rom.w16(palRecords, at, palMap.get(p.offset) & 0x1fff);
    if (L.pes > 2) rom.w16(palRecords, at + 2, 0);
  }
  const palNames = item.subarray(L.pdata + L.pamount * L.pes, L.pdata + L.pamount * L.pes + L.pamount * 16);
  const palinfo = join([palHead, palRecords, palNames]);

  const texData = join(texParts);
  const palData = join(palParts);
  const body = join([item.subarray(0, L.info), texinfo, palinfo, texData, palData]);
  const texdataOff = L.info - L.t0 + texinfo.length + palinfo.length;
  rom.w32(body, L.t0 + 0x14, texdataOff);
  rom.w32(body, L.t0 + 0x34, L.info - L.t0 + texinfo.length);
  rom.w32(body, L.t0 + 0x38, texdataOff + texData.length);
  rom.w16(body, L.t0 + 0x30, Math.floor(palData.length / 8));
  rom.w32(body, 8, body.length);
  rom.w32(body, L.t0 + 4, body.length - L.t0);
  return body;
}

/** Decode the board that is currently inside an entry — the "original" layer for the
 *  overlay preview. Native resolution is derived from the record, so a stock 64 × 64
 *  16-colour board and an already replaced 256 × 256 board both decode correctly. */
export function decodeKanban(item, layout = readKanban(item)) {
  const params = layout.texture.params;
  const format = (params >> 10) & 7;
  const width = 8 << ((params >> 4) & 7);
  const height = 8 << ((params >> 7) & 7);
  const bpp = format === 4 ? 8 : format === 3 ? 4 : 0;
  if (!bpp) throw new Error('Unsupported board format ' + format);
  const base = layout.tda + layout.texture.offset;
  const size = ((width * bpp) / 8) * height;
  if (base + size > item.length) throw new Error('Board pixels run past the entry');
  const palBase = layout.pda + layout.palette.offset * 8;
  const palette = Array.from({ length: 1 << bpp }, (_, i) => rom.u16(item, palBase + i * 2));
  const to8 = (v) => Math.round((v * 255) / 31);
  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    const index = bpp === 8 ? item[base + p] : p & 1 ? item[base + (p >> 1)] >> 4 : item[base + (p >> 1)] & 15;
    if (!index) continue; // palette index 0 is the transparency key
    const colour = palette[index];
    rgba[p * 4] = to8(colour & 31);
    rgba[p * 4 + 1] = to8((colour >> 5) & 31);
    rgba[p * 4 + 2] = to8((colour >> 10) & 31);
    rgba[p * 4 + 3] = 255;
  }
  return { width, height, format, rgba };
}

/*
 * Frame mode and head cut-outs.
 *
 * The board face is authored on a 256 px canvas, so the frame rectangle and the four cut-out
 * centres are measured there once. The slider only shows them in the resolution the user
 * imported (64 → 0–12, 128 → 0–25, 256 → 0–50); everything is composed back at 256.
 */
export const BOARD_STAGE = KANBAN_SIZE;
/** Picture area inside the printed frame: between the top rule and the last grid line. */
export const FRAME = Object.freeze({ x: 16, y: 20, w: 224, h: 144 });
/** Head positions marked by the four rings on the wireframe sheet. */
export const HOLE_CENTRES = Object.freeze([
  Object.freeze({ position: 1, x: 33.5, y: 91.5 }),
  Object.freeze({ position: 2, x: 95.5, y: 91.5 }),
  Object.freeze({ position: 3, x: 160.5, y: 91.5 }),
  Object.freeze({ position: 4, x: 222.5, y: 91.5 }),
]);
export const HOLE_MAX = 50;
/** 256-space default diameter; the slider shows 34 / 17 / 9 at 256 / 128 / 64. */
export const HOLE_DEFAULT = 34;

const stageOf = (native) => (KANBAN_SIZES.includes(native) ? native : BOARD_STAGE);
/** Slider maximum for the imported resolution: 256 → 50, 128 → 25, 64 → 12. */
export const holeRange = (native = BOARD_STAGE) => Math.floor((HOLE_MAX * stageOf(native)) / BOARD_STAGE);
/** 256-space diameter → the number shown in the slider (rounded, so 64 px gets 9 rather than 8). */
export const holeValue = (native, base = HOLE_DEFAULT) => Math.round((base * stageOf(native)) / BOARD_STAGE);
/** Slider number → 256-space diameter, clamped to the range for this resolution. */
export const holeBase = (native, value) => {
  const stage = stageOf(native);
  const clamped = Math.max(0, Math.min(holeRange(stage), Math.round(value) || 0));
  return Math.round((clamped * BOARD_STAGE) / stage);
};

/**
 * Stretch the artwork over the pristine board, filling FRAME only. Every pixel outside the
 * frame keeps the retail board bytes — including its transparency — so the printed frame,
 * the stand and the rest of the canvas look exactly like the original signboard.
 * Nearest neighbour on purpose: the art is pixel work, and an area filter would blend its
 * edges into thousands of extra colours before the palette is cut back to 255.
 */
export function frameBoard(art, base, rect = FRAME) {
  if (!(art instanceof Uint8Array) || art.length !== BOARD_STAGE * BOARD_STAGE * 4) throw new Error('Expected a 256 × 256 artwork');
  if (!(base instanceof Uint8Array) || base.length !== BOARD_STAGE * BOARD_STAGE * 4) throw new Error('Expected a 256 × 256 original board');
  const out = new Uint8Array(base);
  for (let y = 0; y < rect.h; y++) {
    const sy = Math.min(BOARD_STAGE - 1, Math.floor((y * BOARD_STAGE) / rect.h));
    for (let x = 0; x < rect.w; x++) {
      const sx = Math.min(BOARD_STAGE - 1, Math.floor((x * BOARD_STAGE) / rect.w));
      const si = (sy * BOARD_STAGE + sx) * 4;
      const di = ((rect.y + y) * BOARD_STAGE + rect.x + x) * 4;
      out[di] = art[si];
      out[di + 1] = art[si + 1];
      out[di + 2] = art[si + 2];
      out[di + 3] = art[si + 3] < ALPHA_CUTOFF ? 0 : 255;
    }
  }
  return out;
}

/**
 * Punch the selected head holes straight through the board: pixels whose centre lies inside
 * the circle become transparent (alpha 0 → palette index 0, the magenta key). Hard edges only,
 * because the DS has no partial transparency and an anti-aliased rim would quantise to specks.
 */
export function punchHoles(rgba, { positions = [], diameter = HOLE_DEFAULT } = {}) {
  if (!(rgba instanceof Uint8Array) || rgba.length !== BOARD_STAGE * BOARD_STAGE * 4) throw new Error('Expected a 256 × 256 board');
  const centres = positions.map((p) => HOLE_CENTRES[p - 1]).filter(Boolean);
  const radius = Math.max(0, diameter) / 2;
  if (!centres.length || radius < 0.5) return rgba;
  for (const c of centres) {
    const from = Math.floor(c.x - radius);
    const to = Math.ceil(c.x + radius);
    const top = Math.floor(c.y - radius);
    const bottom = Math.ceil(c.y + radius);
    for (let y = Math.max(0, top); y <= Math.min(BOARD_STAGE - 1, bottom); y++) {
      for (let x = Math.max(0, from); x <= Math.min(BOARD_STAGE - 1, to); x++) {
        const dx = x + 0.5 - c.x;
        const dy = y + 0.5 - c.y;
        if (dx * dx + dy * dy > radius * radius) continue;
        const at = (y * BOARD_STAGE + x) * 4;
        rgba[at] = rgba[at + 1] = rgba[at + 2] = rgba[at + 3] = 0;
      }
    }
  }
  return rgba;
}

/** Box filter from the imported 256 × 256 artwork down to the chosen export size. */
export function fitBoard(rgba, size, from = KANBAN_SIZE) {
  if (size === from) return rgba;
  const k = from / size;
  if (!KANBAN_SIZES.includes(size) || k % 1) throw new Error('Unsupported board size ' + size);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          const p = ((y * k + dy) * from + x * k + dx) * 4;
          const alpha = rgba[p + 3];
          if (alpha < ALPHA_CUTOFF) continue;
          r += rgba[p]; g += rgba[p + 1]; b += rgba[p + 2]; a++;
        }
      }
      const at = (y * size + x) * 4;
      if (!a) continue;
      out[at] = Math.round(r / a); out[at + 1] = Math.round(g / a); out[at + 2] = Math.round(b / a); out[at + 3] = 255;
    }
  }
  return out;
}

/** Everything the UI needs: the rebuilt entry, its write record and product stats. */
export function buildEntry(src, rgba, { size = KANBAN_SIZE } = {}) {
  const R = rom.parseRom(src);
  if (!R.paths.has(KANBAN_PATH)) throw new Error('This ROM has no Sinnoh map texture archive (' + KANBAN_PATH + ')');
  const narcBytes = rom.readFile(src, R, KANBAN_PATH);
  const narc = rom.parseNarc(narcBytes);
  if (!narc || narc.members.length <= KANBAN_MEMBER) throw new Error('Unexpected map texture archive');
  const item = narc.members[KANBAN_MEMBER];
  const layout = readKanban(item);
  const board = fitBoard(rgba, size);
  const sheet = quantize(board, { width: size, height: size });
  const entry = rebuild(item, layout, { ...sheet, size });
  const check = readKanban(entry);
  if (!(check.texture.params === boardParams(size) && check.texBlock === size * size)) throw new Error('Rebuilt texture header did not read back');
  const at = check.pda + check.palette.offset * 8;
  if (check.palBlock !== 512) throw new Error('Rebuilt palette block is not 512 bytes');
  if (!rom.bytesEqual(entry.subarray(at, at + 512), sheet.pal)) throw new Error('Rebuilt palette does not read back');
  if (rom.u16(entry, at) !== KEY_COLOUR) throw new Error('Rebuilt palette lost its transparency key');
  return {
    entry,
    write: { path: KANBAN_PATH, member: KANBAN_MEMBER, data: entry },
    stats: {
      width: size,
      height: size,
      format: KANBAN_FORMAT,
      params: boardParams(size),
      colours: sheet.colours,
      sourceColours: sheet.sourceColours,
      reduced: sheet.reduced,
      native: { width: 64, height: 64, format: 3, block: layout.texBlock },
      delta: entry.length - item.length,
      entryBytes: entry.length,
    },
  };
}
