/*
 * Rom Patch Manager — ROM core.
 * Works the same in Electron, a browser and Node: plain Uint8Arrays in and out.
 *
 * What it does:
 *  - reads any Nintendo DS ROM (clean or already modified — no restrictions)
 *  - finds internal files by path (a/0/7/5 …) through the ROM's own file name table,
 *    so it works on every language version and on already-patched ROMs
 *  - replaces single members inside NARC archives (or whole files) and rebuilds the ROM
 *  - makes / applies BPS patches
 *
 * Replacement strategy (same idea as MaToRiuKo's romtool): every other byte of the ROM
 * is copied unchanged. A rebuilt file is written back into its old place when it fits,
 * otherwise appended into the free space at the end of the ROM, and only its 8-byte FAT
 * entry is rewritten.
 */

// ---------------------------------------------------------------- bytes
export const u16 = (b, o) => b[o] | (b[o + 1] << 8);
export const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
export const w16 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; };
export const w32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
export const align = (v, a) => Math.ceil(v / a) * a;
export const ascii = (b, o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = b[o + i]; if (!c) break; s += String.fromCharCode(c); } return s; };

export class RomError extends Error {
  constructor(code, message, extra = {}) { super(message); this.code = code; Object.assign(this, extra); }
}
const fail = (code, msg, extra) => { throw new RomError(code, msg, extra); };

export function bytesEqual(a, b) {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ---------------------------------------------------------------- checksums
let CRC_T = null;
export function crc32(b, start = 0, end = b.length) {
  if (!CRC_T) {
    CRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
export const hex8 = (n) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

export function crc16(b, start, end) {
  let c = 0xFFFF;
  for (let i = start; i < end; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c & 1) ? (c >>> 1) ^ 0xA001 : c >>> 1; }
  return c;
}

/** Small fast fingerprint for library matching: size + CRC32. */
export const fingerprint = (b) => `${b.length}:${hex8(crc32(b))}`;

// ---------------------------------------------------------------- game identity
export const GAMES = {
  IRB: { name: 'Pokémon Black', short: 'Black', family: 'bw' },
  IRA: { name: 'Pokémon White', short: 'White', family: 'bw' },
  IRE: { name: 'Pokémon Black 2', short: 'Black 2', family: 'bw2' },
  IRD: { name: 'Pokémon White 2', short: 'White 2', family: 'bw2' },
};
export const REGIONS = { O: 'en', E: 'en', P: 'en', S: 'es', F: 'fr', D: 'de', I: 'it', J: 'ja', K: 'ko' };

/** Clean dump CRC32s we know of (from the No-Intro sets the PokeMMO community uses). Only used for an info badge. */
export const KNOWN_CLEAN = {
  '4F6E5580': 'IRBO', 'B552501C': 'IRAO',
  '2CA88FAA': 'IRBS', '32657121': 'IRAS',
  '308F9D56': 'IRBF', '8B4CBA44': 'IRAF',
  'E59E6F87': 'IRBD', '95CF004D': 'IRAD',
  '52A5634D': 'IRBI', '2F025937': 'IRAI',
  '33AF46D5': 'IRBJ', 'CAA820CB': 'IRAJ',
  '436C1606': 'IRBK',
};

// ---------------------------------------------------------------- NDS
export function looksLikeNds(b) {
  if (!b || b.length < 0x200) return false;
  const fnt = u32(b, 0x40), fat = u32(b, 0x48), fatSize = u32(b, 0x4C);
  return fnt > 0 && fnt < b.length && fat > 0 && fat + fatSize <= b.length && fatSize % 8 === 0;
}

export function parseRom(b) {
  if (!looksLikeNds(b)) fail('NOT_NDS', 'This is not a Nintendo DS ROM (.nds).');
  const h = {
    title: ascii(b, 0, 12), code: ascii(b, 0x0C, 4), cap: b[0x14],
    fnt: [u32(b, 0x40), u32(b, 0x44)], fat: [u32(b, 0x48), u32(b, 0x4C)],
    used: u32(b, 0x80), hcrc: u16(b, 0x15E),
  };
  const count = h.fat[1] / 8;
  const files = new Array(count);
  for (let i = 0; i < count; i++) {
    const s = u32(b, h.fat[0] + i * 8), e = u32(b, h.fat[0] + i * 8 + 4);
    if (e < s || e > b.length) fail('FAT_DAMAGED', `The ROM's file table is damaged (file ${i}).`);
    files[i] = [s, e];
  }
  const paths = new Map(); // 'a/0/7/5' -> file id
  const base = h.fnt[0];
  try {
    const walk = (dirId, path, depth) => {
      if (depth > 32) return;
      const e = base + (dirId & 0xFFF) * 8;
      let p = base + u32(b, e);
      let id = u16(b, e + 4);
      for (let guard = 0; guard < 70000; guard++) {
        const len = b[p++];
        if (!len) break;
        const name = ascii(b, p, len & 0x7F); p += len & 0x7F;
        if (len & 0x80) { const sub = u16(b, p); p += 2; walk(sub, path + name + '/', depth + 1); }
        else paths.set(path + name, id++);
      }
    };
    walk(0xF000, '', 0);
  } catch { /* names only help lookups; a broken FNT just means fewer paths */ }
  const prefix = h.code.slice(0, 3);
  return {
    h, files, count, paths,
    game: GAMES[prefix] || null,
    lang: REGIONS[h.code[3]] || null,
    headerOk: crc16(b, 0, 0x15E) === h.hcrc,
    size: b.length,
  };
}

export function fileId(R, path) {
  const id = R.paths.get(path);
  if (id === undefined) fail('NO_FILE', `This ROM has no file "${path}".`, { path });
  return id;
}
export function readFile(b, R, path) {
  const [s, e] = R.files[fileId(R, path)];
  return b.subarray(s, e);
}

// ---------------------------------------------------------------- NARC
export function parseNarc(b) {
  if (!b || b.length < 0x1C || ascii(b, 0, 4) !== 'NARC' || u16(b, 4) !== 0xFFFE) return null;
  const hs = u16(b, 0x0C);
  let p = hs;
  if (hs < 16 || p + 12 > b.length || ascii(b, p, 4) !== 'BTAF') return null;
  const btafSize = u32(b, p + 4), count = u16(b, p + 8), ent = p + 12;
  if (btafSize < 12 + count * 8) return null;
  p += btafSize;
  if (p + 8 > b.length || ascii(b, p, 4) !== 'BTNF') return null;
  const namesSize = u32(b, p + 4);
  if (namesSize < 8 || p + namesSize + 8 > b.length) return null;
  const btnf = b.subarray(p, p + namesSize);
  p += btnf.length;
  if (p + 8 > b.length || ascii(b, p, 4) !== 'GMIF') return null;
  const img = p + 8, imgEnd = p + u32(b, p + 4);
  const members = [];
  for (let i = 0; i < count; i++) {
    const s = img + u32(b, ent + i * 8), e = img + u32(b, ent + i * 8 + 4);
    // some tools (e.g. MaToRiuKo's romtool) write a GMIF size without its 8-byte header: only the file end is a hard limit
    if (e < s || e > b.length || e > imgEnd + 11) return null;
    members.push(b.subarray(s, e));
  }
  return { hs, head: b.subarray(0, hs), btnf, members };
}

export function buildNarc(N, members) {
  const btafSize = 12 + 8 * members.length;
  let imgLen = 0; const offs = [];
  for (const m of members) { offs.push(imgLen); imgLen = align(imgLen + m.length, 4); }
  const total = N.hs + btafSize + N.btnf.length + 8 + imgLen;
  const o = new Uint8Array(total);
  o.set(N.head); w32(o, 8, total);
  let p = N.hs;
  o.set([0x42, 0x54, 0x41, 0x46], p); w32(o, p + 4, btafSize); w16(o, p + 8, members.length); w16(o, p + 10, 0);
  members.forEach((m, i) => { w32(o, p + 12 + i * 8, offs[i]); w32(o, p + 16 + i * 8, offs[i] + m.length); });
  p += btafSize;
  o.set(N.btnf, p); p += N.btnf.length;
  o.set([0x47, 0x4D, 0x49, 0x46], p); w32(o, p + 4, 8 + imgLen); p += 8;
  o.fill(0xFF, p);
  members.forEach((m, i) => o.set(m, p + offs[i]));
  return o;
}

export function readMember(b, R, path, index) {
  const N = parseNarc(readFile(b, R, path));
  if (!N) fail('NOT_NARC', `"${path}" is not an archive in this ROM.`, { path });
  if (index < 0 || index >= N.members.length) fail('NO_MEMBER', `"${path}" has no entry ${index} in this ROM.`, { path, index });
  return N.members[index];
}

/** Four-letter magic of a Nitro file ('BMD0', 'BCA0', 'NARC' …) or ''. */
export function magic(b) {
  if (!b || b.length < 4) return '';
  const s = ascii(b, 0, 4);
  return /^[A-Z0-9]{4}$/.test(s) ? s : '';
}

// ---------------------------------------------------------------- build
// Nintendo DS header ranges (including the DSi extension when present).
// Treat structural ranges as occupied even where their bytes are all 0xFF.
function protectedRomRanges(src, R, dsi) {
  const headerEnd = Math.max(dsi ? 0x1000 : 0x200, u32(src, 0x84));
  const banner = u32(src, 0x68);
  // 0x208 only holds a banner length on a ROM that really fills in the DSi area. A ROM that
  // merely carries the NDSi-enhanced unit flag leaves digests there, and reading them as a
  // length produced a 3.2 GB range that walked straight past EOF. Trust the field only
  // inside the plausible band, otherwise fall back to the banner version table.
  const bannerDeclared = dsi ? u32(src, 0x208) : 0;
  const bannerSize = (bannerDeclared >= 0x840 && bannerDeclared <= 0x8000 ? bannerDeclared : 0)
    || ({2: 0x940, 3: 0xa40, 0x103: 0x23c0}[banner ? u16(src, banner) : 0] || 0x840);
  const bounds = ([start, length]) => {
    if (start >= src.length) fail('BAD_ROM_RANGE', 'A ROM header range starts outside the input.');
    // A field whose length runs past EOF is treated as ending at EOF: those bytes cannot
    // exist, so exporting should not be refused for an unused trailer alone.
    return [start, Math.min(start + length, src.length)];
  };
  const declared = fields => fields.map(([offset, size]) => [u32(src, offset), u32(src, size)])
    .filter(([, length]) => length).map(bounds);
  const fixed = [[0, headerEnd], R.h.fnt, R.h.fat, ...(banner ? [[banner, bannerSize]] : [])].map(bounds);
  fixed.push(...declared([[0x20, 0x2c], [0x30, 0x3c], [0x50, 0x54], [0x58, 0x5c], [0x160, 0x164]]));
  // A dump can advertise NDSi support in the unit code while the extension area holds
  // digests instead of ranges (common on re-dumps). A DSi field only means something when
  // it points past the header, and a field left at 0/1 must not drag a 16 MB "range" over
  // the FAT, so unusable fields are dropped rather than trusted.
  const dsiExt = dsi && [0x1c0, 0x1d0, 0x1f0, 0x1f8, 0x220, 0x228].some((o) => u32(src, o) >= 0x1000);
  const dsiDeclared = fields => fields.map(([offset, size]) => [u32(src, offset), u32(src, size)])
    .filter(([off, length]) => length && off >= 0x1000).map(bounds);
  if (dsiExt) fixed.push(...dsiDeclared([[0x1f0, 0x1f4], [0x1f8, 0x1fc]]));
  const twl = dsiExt ? dsiDeclared([[0x1c0, 0x1cc], [0x1d0, 0x1dc], [0x1e8, 0x1ec],
    [0x220, 0x224], [0x228, 0x22c]]) : [];
  const ntrDigest = dsiExt ? dsiDeclared([[0x1e0, 0x1e4]]) : [];
  return { fixed, twl, ntrDigest, headerEnd };
}

const ROM_ALIGNMENT = 0x200;
export const MAX_ROM_BYTES = 512 * 1024 * 1024;

function ffOffset(src, first, last, size) {
  let candidate = align(first, ROM_ALIGNMENT);
  while (candidate + size <= last) {
    let end = candidate;
    while (end < candidate + size && src[end] === 0xff) end++;
    if (end === candidate + size) return candidate;
    candidate = align(end + 1, ROM_ALIGNMENT);
  }
  return -1;
}

function freeOffset(src, first, last, size, occupied) {
  const ranges = occupied.filter(([a, b]) => a < b && a < last && first < b).sort(([a], [b]) => a - b);
  for (const [a, b] of ranges) {
    const offset = ffOffset(src, first, a, size);
    if (offset >= 0) return offset;
    first = Math.max(first, b);
  }
  return ffOffset(src, first, last, size);
}

function canAppendDsi(src, R) {
  const capacity = 0x20000 * 2 ** R.h.cap;
  const total = u32(src, 0x210);
  return src[0x12] === 2 && R.headerOk && R.game?.family === 'bw' && R.lang && R.lang !== 'ko' &&
    u32(src, 0x84) >= 0x1000 && src.length >= 0x8000 && src.length <= capacity && capacity <= MAX_ROM_BYTES && total <= src.length &&
    [[0x20, 0x2c], [0x30, 0x3c], [0x1c0, 0x1cc], [0x1d0, 0x1dc]].every(([offset, size]) =>
      u32(src, offset) >= u32(src, 0x84) && u32(src, offset) > 0 && u32(src, size) > 0);
}

/**
 * writes: [{ path: 'a/0/7/5', member: 49, data: Uint8Array, label? }]
 *         member === null/undefined replaces the whole file.
 * Later writes to the same (path, member) win.
 * Returns { rom, report }. The source buffer is never modified.
 */
export function buildRom(src, writes, { onProgress } = {}) {
  const R = parseRom(src);
  const dsi = (src[0x12] & 2) !== 0;
  const { fixed, twl, ntrDigest, headerEnd } = protectedRomRanges(src, R, dsi);
  const allocationRanges = fixed.concat(twl, ntrDigest);
  if (R.h.used > src.length) fail('BAD_ROM_RANGE', 'The ROM used size exceeds the input.');
  const [fatStart, fatSize] = R.h.fat;
  const fatEnd = fatStart + fatSize;
  const intersectsFat = ([a, b]) => a < b && fatStart < b && a < fatEnd;
  if (fixed.some((range, i) => i !== 2 && intersectsFat(range)) || twl.some(intersectsFat) || R.files.some(intersectsFat)) {
    fail('FAT_DAMAGED', 'The ROM file table overlaps another ROM range.');
  }
  // group by file
  const byPath = new Map();
  for (const w of writes) {
    if (!(w.data instanceof Uint8Array)) fail('BAD_DATA', `No data for ${w.path}.`);
    if (!byPath.has(w.path)) byPath.set(w.path, { whole: null, members: new Map() });
    const g = byPath.get(w.path);
    if (w.member === null || w.member === undefined) { g.whole = w.data; g.members.clear(); }
    else g.members.set(w.member, w.data);
  }

  const newFiles = new Map(); // fileId -> bytes
  const report = [];
  for (const [path, g] of byPath) {
    const id = fileId(R, path);
    const previous = R.files[id];
    if (!previous) fail('FAT_DAMAGED', `No file allocation for "${path}".`, { path });
    const [s, e] = previous;
    const intersects = ([a, b]) => a < b && s < e && s < b && a < e;
    const sourceFile = src.subarray(s, e);
    const overlapsTwl = twl.some(intersects);
    const overlapsFixed = fixed.some(intersects);
    // Two recoverable kinds of overlap, both produced by earlier builds of this tool:
    // a BW archive parked in the TWL region, and an archive dropped into the blank tail of a
    // range the header declares (0x1F0/0x1F8). Both are intact NARCs, so write the new data
    // somewhere safe and leave the old extent untouched — the ROM comes out self-consistent
    // instead of being refused forever.
    const recoverable = (overlapsTwl || overlapsFixed) && s >= headerEnd && R.headerOk &&
      R.game?.family === 'bw' && R.lang && R.lang !== 'ko' &&
      parseNarc(sourceFile) && (!g.whole || parseNarc(g.whole));
    if (R.files.some((range, other) => id !== other && intersects(range)) ||
        (overlapsTwl || overlapsFixed) && !recoverable) {
      fail('FILE_OVERLAP', `The ROM allocation for "${path}" overlaps another ROM range.`, { path });
    }
    let data = g.whole || sourceFile;
    if (g.members.size) {
      const N = parseNarc(data);
      if (!N) fail('NOT_NARC', `"${path}" is not an archive in this ROM.`, { path });
      for (const [i] of g.members) if (!Number.isInteger(i) || i < 0 || i >= N.members.length) fail('NO_MEMBER', `"${path}" has no entry ${i} in this ROM (it has ${N.members.length}).`, { path, index: i });
      // entries that are the same size or smaller are written in place (only their end offset changes),
      // so a patch only carries the bytes that really differ; anything bigger rebuilds the archive
      if ([...g.members].every(([i, d]) => {
        const member = N.members[i];
        const start = member.byteOffset, end = start + member.length;
        return d.length <= member.length && (!member.length || !N.members.some((other, index) =>
          i !== index && other.length && start < other.byteOffset + other.length && other.byteOffset < end));
      })) {
        // A Node Buffer is a Uint8Array, but Buffer.slice() shares the source memory.
        const out = new Uint8Array(data);
        const ent = N.hs + 12;
        const base = data.byteOffset;
        for (const [i, d] of g.members) {
          const at = N.members[i].byteOffset - base;
          out.set(d, at);
          if (d.length < N.members[i].length) out.fill(0xFF, at + d.length, at + N.members[i].length);
          w32(out, ent + i * 8 + 4, u32(out, ent + i * 8) + d.length);
        }
        data = out;
      } else {
        const members = N.members.slice();
        for (const [i, d] of g.members) members[i] = d;
        data = buildNarc(N, members);
      }
    }
    newFiles.set(id, data);
    report.push({ path, id, oldSize: e - s, newSize: data.length, members: [...g.members.keys()], whole: !!g.whole,
      ...(overlapsTwl || overlapsFixed ? { preserveOldRange: true, movedFrom: s } : {}) });
  }

  // The recorded filesystem tail is only a search hint, especially in DSi-enhanced ROMs.
  let tail = Math.max(R.h.used, ...fixed.slice(0, 3).map(([, end]) => end));
  for (const [, end] of R.files) tail = Math.max(tail, end);
  let next = tail;
  let interiorRanges;
  const placements = [];
  for (const { id, path, preserveOldRange } of report) {
    const data = newFiles.get(id);
    const [s, e] = R.files[id];
    if (!preserveOldRange && data.length <= e - s) {
      placements.push({ id, at: s, data, oldEnd: e });
    } else {
      let at = freeOffset(src, next, src.length, data.length, allocationRanges);
      if (at < 0) {
        // A FAT gap is only a candidate after excluding all owned and authenticated ranges.
        interiorRanges ??= allocationRanges.concat(R.files);
        at = freeOffset(src, 0, tail, data.length, interiorRanges);
        if (at >= 0) interiorRanges.push([at, at + data.length]);
      }
      if (at < 0) {
        // Append wholly after EOF. Keep all existing DSi bytes, even on dumps with a
        // non-FF tail. A larger BW image is a trimmed file with the next capacity.
        at = align(Math.max(src.length, next), ROM_ALIGNMENT);
        if (align(at + data.length, ROM_ALIGNMENT) > MAX_ROM_BYTES || (dsi && !canAppendDsi(src, R))) {
          fail('NO_SAFE_SPACE', `No verified free space for "${path}". Try exporting fewer changes or use a less modified ROM.`, { path, size: data.length });
        }
      }
      placements.push({ id, at, data, oldEnd: e, appended: true });
      next = Math.max(next, at + data.length);
    }
  }
  const size = next > src.length ? align(next, ROM_ALIGNMENT) : src.length;
  const out = new Uint8Array(size);
  out.set(src);
  if (size > src.length) out.fill(0xff, src.length);
  let usedEnd = R.h.used;
  for (const p of placements) {
    out.set(p.data, p.at);
    if (!p.appended && p.at + p.data.length < p.oldEnd) out.fill(0xFF, p.at + p.data.length, p.oldEnd);
    w32(out, R.h.fat[0] + p.id * 8, p.at);
    w32(out, R.h.fat[0] + p.id * 8 + 4, p.at + p.data.length);
    usedEnd = Math.max(usedEnd, p.at + p.data.length);
  }
  w32(out, 0x80, usedEnd);
  if (dsi && usedEnd > R.h.used && usedEnd > u32(out, 0x210)) {
    // The full NTR+TWL size also covers relocated FAT files past the original TWL end.
    w32(out, 0x210, usedEnd);
  }
  if (out.length > src.length) {
    while (0x20000 * 2 ** out[0x14] < out.length) out[0x14]++;
  }
  w16(out, 0x15E, crc16(out, 0, 0x15E));

  // verify: every written member reads back
  const O = parseRom(out);
  for (const [path, g] of byPath) {
    const f = readFile(out, O, path);
    if (g.whole && !g.members.size && !bytesEqual(f, g.whole)) fail('VERIFY', `Check failed for ${path}.`);
    if (g.members.size) {
      const N = parseNarc(f);
      for (const [i, d] of g.members) if (!N || !bytesEqual(N.members[i], d)) fail('VERIFY', `Check failed for ${path} entry ${i}.`);
    }
  }
  const added = placements.filter((p) => p.appended).reduce((a, p) => a + p.data.length, 0);
  const growth = report.reduce((a, r) => a + Math.max(0, r.newSize - r.oldSize), 0);
  return { rom: out, report, added, growth };
}

// ---------------------------------------------------------------- BPS
function bpsNum(n) {
  const o = [];
  for (;;) { const x = n % 128; n = Math.floor(n / 128); if (n === 0) { o.push(0x80 | x); break; } o.push(x); n--; }
  return o;
}

/** Linear BPS (SourceRead + TargetRead). Fine for ROM edits, which are local. */
export function makeBps(source, target, metadata = '') {
  const chunks = [];
  let cur = []; let curLen = 0;
  const pushBytes = (arr) => { cur.push(Uint8Array.from(arr)); curLen += arr.length; };
  const pushView = (v) => { cur.push(v); curLen += v.length; };
  pushBytes([0x42, 0x50, 0x53, 0x31]);
  pushBytes(bpsNum(source.length)); pushBytes(bpsNum(target.length));
  const meta = new TextEncoder().encode(metadata);
  pushBytes(bpsNum(meta.length)); if (meta.length) pushView(meta);
  const n = target.length, m = source.length;
  let o = 0, litStart = -1;
  const flush = (to) => {
    if (litStart < 0) return;
    pushBytes(bpsNum((to - litStart - 1) * 4 + 1));
    pushView(target.subarray(litStart, to));
    litStart = -1;
  };
  while (o < n) {
    if (o < m && source[o] === target[o]) {
      let r = o + 1;
      while (r < n && r < m && source[r] === target[r]) r++;
      if (r - o >= 8 || r === n) {
        flush(o);
        // a SourceRead may be very long; split to keep numbers safe
        let a = o;
        while (a < r) { const len = Math.min(r - a, 1 << 28); pushBytes(bpsNum((len - 1) * 4)); a += len; }
        o = r; continue;
      }
      if (litStart < 0) litStart = o;
      o = r; continue;
    }
    if (litStart < 0) litStart = o;
    o++;
  }
  flush(n);
  const le = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  pushBytes(le(crc32(source))); pushBytes(le(crc32(target)));
  const body = new Uint8Array(curLen + 4);
  let k = 0; for (const c of cur) { body.set(c, k); k += c.length; }
  body.set(le(crc32(body, 0, curLen)), curLen);
  chunks.length = 0;
  return body;
}

export function applyBps(patch, source) {
  if (ascii(patch, 0, 4) !== 'BPS1') fail('NOT_BPS', 'Not a BPS patch.');
  let p = 4;
  const num = () => { let d = 0, s = 1; for (;;) { const x = patch[p++]; d += (x & 0x7f) * s; if (x & 0x80) break; s *= 128; d += s; } return d; };
  const srcSize = num(), tgtSize = num(), meta = num(); p += meta;
  const end = patch.length - 12;
  const srcCrc = u32(patch, end), tgtCrc = u32(patch, end + 4);
  if (source.length !== srcSize || crc32(source) !== srcCrc) fail('BPS_WRONG_SOURCE', 'This patch was made for a different ROM.');
  const out = new Uint8Array(tgtSize);
  let o = 0, sr = 0, tr = 0;
  while (p < end) {
    const d = num(), cmd = d % 4, len = Math.floor(d / 4) + 1;
    if (cmd === 0) { out.set(source.subarray(o, o + len), o); o += len; }
    else if (cmd === 1) { out.set(patch.subarray(p, p + len), o); p += len; o += len; }
    else if (cmd === 2) { const x = num(); sr += (x % 2 ? -1 : 1) * Math.floor(x / 2); out.set(source.subarray(sr, sr + len), o); sr += len; o += len; }
    else { const x = num(); tr += (x % 2 ? -1 : 1) * Math.floor(x / 2); for (let i = 0; i < len; i++) out[o++] = out[tr++]; }
  }
  if (crc32(out) !== tgtCrc) fail('BPS_BAD_RESULT', 'The patched result has the wrong checksum.');
  return out;
}

// ---------------------------------------------------------------- ROM summary for the UI
export function describeRom(b, R = parseRom(b)) {
  const crc = hex8(crc32(b));
  const known = KNOWN_CLEAN[crc];
  return {
    title: R.h.title, code: R.h.code, game: R.game, lang: R.lang, crc,
    size: b.length, files: R.count, headerOk: R.headerOk,
    clean: known === R.h.code,
    supported: !!R.game && R.game.family === 'bw',
  };
}
