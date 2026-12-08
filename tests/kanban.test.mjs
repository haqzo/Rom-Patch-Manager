/*
 * Sinnoh signboard ("kao_kanban") rebuild. The retail archive is not bundled, so the
 * fixture below is a synthetic BTX0/TEX0 built with the same dictionary order the real
 * map_tex_set.narc uses: two textures, two palettes, one block each.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as rom from '../app/core/rom.js';
import * as kanban from '../app/core/kanban.js';

const T0 = 20;
const AMT = 2;
const PAMOUNT = 2;
const TEX_A_OFF = 0, TEX_A_LEN = 2048, TEX_B_OFF = 2048, TEX_B_LEN = 64;
// palette offsets are in 8-byte units, exactly like the retail dictionary
const PAL_A_UNIT = 0, PAL_A_UNITS = 4, PAL_B_UNIT = 4, PAL_B_UNITS = 2;
const PAL_BYTES = (PAL_A_UNITS + PAL_B_UNITS) * 8;

function names(list) {
  const out = new Uint8Array(list.length * 16);
  list.forEach((name, i) => { for (let k = 0; k < Math.min(name.length, 16); k++) out[i * 16 + k] = name.charCodeAt(k); });
  return out;
}

/** A minimal but structurally faithful BTX0 with one TEX0 block. */
function fixture() {
  const info = T0 + 0x3c;
  const dinfo = info + 12 + AMT * 4;
  const doff = dinfo + 4;
  const noff = doff + AMT * 8;
  const palinfo = noff + AMT * 16;
  const pdi = palinfo + 12 + PAMOUNT * 4;
  const pdata = pdi + 4;
  const tda = pdata + PAMOUNT * 4 + PAMOUNT * 16;
  const pda = tda + TEX_A_LEN + TEX_B_LEN;
  const end = pda + PAL_BYTES;
  const item = new Uint8Array(end);
  for (let i = 0; i < item.length; i++) item[i] = i & 0xff;
  return { item, info, dinfo, doff, noff, palinfo, pdi, pdata, tda, pda, end };
}

function build({ shareTexture = false, paletteSecond = false, params } = {}) {
  const f = fixture();
  const { item } = f;
  item.set([0x42, 0x54, 0x58, 0x30], 0); // BTX0
  rom.w32(item, 8, item.length);
  item.set([0x54, 0x45, 0x58, 0x30], T0); // TEX0
  rom.w32(item, T0 + 4, item.length - T0);
  rom.w16(item, T0 + 0x30, PAL_A_UNITS + PAL_B_UNITS);
  rom.w32(item, T0 + 0x14, f.tda - T0);
  rom.w32(item, T0 + 0x34, f.palinfo - T0);
  rom.w32(item, T0 + 0x38, f.pda - T0);
  item[T0 + 0x3d] = AMT;
  rom.w16(item, f.dinfo, 8);
  const texParams = params ?? (3 << 10) | (4 << 4) | (4 << 7) | 0x2000;
  const records = [[TEX_A_OFF, 'kao_kanban'], [shareTexture ? TEX_A_OFF : TEX_B_OFF, 'other_tex']];
  records.forEach(([off], i) => {
    rom.w16(item, f.doff + i * 8, off >> 3);
    rom.w16(item, f.doff + i * 8 + 2, texParams);
    rom.w16(item, f.doff + i * 8 + 4, 63);
    rom.w16(item, f.doff + i * 8 + 6, 0x8002);
  });
  item.set(names(['kao_kanban', 'other_tex']), f.noff);
  item[f.palinfo + 1] = PAMOUNT;
  rom.w16(item, f.pdi, 4);
  // The signboard palette can sit behind another one; the offset is in 8-byte units.
  rom.w16(item, f.pdata, paletteSecond ? PAL_B_UNIT : PAL_A_UNIT);
  rom.w16(item, f.pdata + 4, paletteSecond ? PAL_A_UNIT : PAL_B_UNIT);
  item.set(names(['kao_kanban_pl', 'other_pl']), f.pdata + PAMOUNT * 4);
  rom.w16(item, f.pda, kanban.KEY_COLOUR);
  return item;
}

const rgbaOf = (colours) => {
  const rgba = new Uint8Array(256 * 256 * 4);
  colours.forEach(([r, g, b, a = 255], i) => {
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
  });
  return rgba;
};

test('the fixture reads as a 2048-byte 64 × 64 signboard with its own palette', () => {
  const item = build();
  const layout = kanban.readKanban(item);
  assert.equal(layout.texture.name, 'kao_kanban');
  assert.equal(layout.texture.index, 0);
  assert.equal(layout.palette.name, 'kao_kanban_pl');
  assert.equal(layout.texBlock, TEX_A_LEN);
  assert.equal(layout.palBlock, PAL_A_UNITS * 8);
  assert.equal(layout.texOffsets.length, 2);
  assert.equal(layout.palOffsets.length, 2);
});

test('a texture block shared with another record is refused instead of corrupted', () => {
  assert.throws(() => kanban.readKanban(build({ shareTexture: true })), /shares its data block/);
});

test('quantize keeps transparency on index 0 and reports the real colour count', () => {
  const sheet = kanban.quantize(rgbaOf([[255, 0, 0], [0, 255, 0], [0, 0, 255], [9, 9, 9, 0]]));
  assert.equal(sheet.colours, 3);
  assert.equal(sheet.sourceColours, 3);
  assert.equal(sheet.reduced, false);
  assert.equal(sheet.pal[0] | (sheet.pal[1] << 8), kanban.KEY_COLOUR);
  assert.equal(sheet.stream[3], 0, 'alpha below the cutoff becomes the transparent index');
  for (let i = 0; i < 256; i++) assert.ok((rom.u16(sheet.pal, i * 2) & 0x8000) === 0, 'bit 15 stays clear');
});

test('more than 255 colours are reduced automatically instead of rejected', () => {
  const colours = [];
  for (let i = 0; i < 300; i++) colours.push([i % 256, Math.floor(i / 256) * 85, (i * 7) % 256]);
  const rgba = rgbaOf(colours);
  const sheet = kanban.quantize(rgba);
  assert.equal(sheet.reduced, true);
  assert.equal(sheet.sourceColours, 300);
  assert.ok(sheet.colours > 0 && sheet.colours <= 255);
  let max = 0;
  for (const index of sheet.stream) max = Math.max(max, index);
  assert.ok(max <= sheet.colours, 'every index points at a written palette entry');
});

test('rebuild swaps only the signboard blocks and writes the 256 × 256 8bpp header', () => {
  const item = build();
  const layout = kanban.readKanban(item);
  const sheet = kanban.quantize(rgbaOf([[255, 0, 0], [0, 255, 0], [0, 0, 255]]));
  const entry = kanban.rebuild(item, layout, sheet);
  assert.equal(entry.length, item.length - TEX_A_LEN - PAL_A_UNITS * 8 + 65536 + 512);
  assert.equal(rom.u32(entry, 8), entry.length);
  const next = kanban.readKanban(entry);
  assert.equal(next.texture.params, kanban.KANBAN_PARAMS);
  assert.equal(next.texBlock, 65536);
  assert.equal(next.palBlock, 512);
  assert.equal(next.texture.w0, 255);
  assert.equal(rom.u16(entry, next.pda + next.palette.offset), kanban.KEY_COLOUR);
  assert.equal(next.textures.length, AMT);
  assert.equal(next.textures[1].name, 'other_tex');
  assert.equal(next.palettes[1].name, 'other_pl');
  // the untouched texture and palette keep their bytes, only their offsets move
  const otherTex = next.textures[1];
  const otherPal = next.palettes[1];
  assert.deepEqual(
    [...entry.subarray(next.tda + otherTex.offset, next.tda + otherTex.offset + TEX_B_LEN)],
    [...item.subarray(layout.tda + TEX_B_OFF, layout.tda + TEX_B_OFF + TEX_B_LEN)],
  );
  assert.deepEqual(
    [...entry.subarray(next.pda + otherPal.offset * 8, next.pda + otherPal.offset * 8 + PAL_B_UNITS * 8)],
    [...item.subarray(layout.pda + PAL_B_UNIT * 8, layout.pda + PAL_B_UNIT * 8 + PAL_B_UNITS * 8)],
  );
  // the index stream is written verbatim
  assert.deepEqual([...entry.subarray(next.tda + next.texture.offset, next.tda + next.texture.offset + 65536)], [...sheet.stream]);
});

test('the transparency key survives when the palette block does not start at zero', () => {
  const item = build({ paletteSecond: true });
  const layout = kanban.readKanban(item);
  assert.equal(layout.palette.offset, PAL_B_UNIT, 'offsets are read in 8-byte units');
  const sheet = kanban.quantize(rgbaOf([[200, 10, 10], [10, 200, 10]]));
  const entry = kanban.rebuild(item, layout, sheet);
  const next = kanban.readKanban(entry);
  assert.equal(next.palette.offset, PAL_B_UNIT);
  assert.equal(rom.u16(entry, next.pda + next.palette.offset * 8), kanban.KEY_COLOUR);
  assert.equal(next.palBlock, 512);
});

test('decodeKanban reads the native 64 × 64 16-colour board for the overlay', () => {
  const item = build({ params: (3 << 10) | (3 << 4) | (3 << 7) });
  const layout = kanban.readKanban(item);
  const board = kanban.decodeKanban(item, layout);
  assert.equal(board.width, 64);
  assert.equal(board.height, 64);
  assert.equal(board.format, 3);
  const base = layout.tda + layout.texture.offset, palBase = layout.pda + layout.palette.offset * 8;
  const to8 = (v) => Math.round((v * 255) / 31);
  let opaque = 0;
  for (let p = 0; p < 64 * 64; p++) {
    const byte = item[base + (p >> 1)];
    const index = p & 1 ? byte >> 4 : byte & 15;
    if (!index) {
      assert.equal(board.rgba[p * 4 + 3], 0, 'the key index stays transparent');
      continue;
    }
    const colour = rom.u16(item, palBase + index * 2);
    assert.deepEqual(
      [board.rgba[p * 4], board.rgba[p * 4 + 1], board.rgba[p * 4 + 2], board.rgba[p * 4 + 3]],
      [to8(colour & 31), to8((colour >> 5) & 31), to8((colour >> 10) & 31), 255],
    );
    opaque++;
  }
  assert.ok(opaque > 64 * 64 / 2, 'a real board is mostly opaque');
});

test('decodeKanban reads back the rebuilt 256 × 256 8bpp board', () => {
  const item = build();
  const layout = kanban.readKanban(item);
  const sheet = kanban.quantize(rgbaOf([[255, 0, 0], [0, 128, 255], [12, 200, 40]]));
  const entry = kanban.rebuild(item, layout, sheet);
  const board = kanban.decodeKanban(entry, kanban.readKanban(entry));
  assert.equal(board.width, 256);
  assert.equal(board.height, 256);
  assert.equal(board.format, 4);
  const to8 = (v) => Math.round((v * 255) / 31);
  let mismatched = 0;
  for (let p = 0; p < 256 * 256; p++) {
    const index = sheet.stream[p];
    if (!index) {
      if (board.rgba[p * 4 + 3] !== 0) mismatched++;
      continue;
    }
    const colour = rom.u16(sheet.pal, index * 2);
    if (board.rgba[p * 4] !== to8(colour & 31) || board.rgba[p * 4 + 1] !== to8((colour >> 5) & 31) ||
        board.rgba[p * 4 + 2] !== to8((colour >> 10) & 31) || board.rgba[p * 4 + 3] !== 255) mismatched++;
  }
  assert.equal(mismatched, 0);
});

test('a chosen export size drives the header, the block length and sheet dimensions', () => {
  const item = build();
  const colours = [[255, 0, 0], [0, 128, 255], [12, 200, 40]];
  for (const size of [64, 128, 256]) {
    const art = kanban.fitBoard(rgbaOf(colours), size);
    const sheet = kanban.quantize(art, { width: size, height: size });
    const entry = kanban.rebuild(item, kanban.readKanban(item), { ...sheet, size });
    const next = kanban.readKanban(entry);
    assert.equal(next.texture.params, kanban.boardParams(size), `params for ${size}`);
    assert.equal(next.texBlock, size * size, `block for ${size}`);
    assert.equal(next.texture.w0, size - 1);
    assert.equal(next.palBlock, 512);
  }
  assert.throws(() => kanban.boardParams(48), /Unsupported board size/);
});

test('fitBoard box-averages the 256 art down without inventing transparency', () => {
  const rgba = new Uint8Array(256 * 256 * 4);
  for (let p = 0; p < 256 * 256; p++) {
    rgba[p * 4] = 40; rgba[p * 4 + 1] = 80; rgba[p * 4 + 2] = 120; rgba[p * 4 + 3] = 255;
  }
  const small = kanban.fitBoard(rgba, 64);
  assert.equal(small.length, 64 * 64 * 4);
  assert.deepEqual([small[0], small[1], small[2], small[3]], [40, 80, 120, 255]);
  const half = kanban.fitBoard(rgba, 128);
  assert.equal(half.length, 128 * 128 * 4);
  assert.throws(() => kanban.fitBoard(rgba, 32), /Unsupported board size/);
});

test('a rebuilt entry feeds buildRom: the archive round-trips through a real NDS header', () => {
  const item = build();
  const layout = kanban.readKanban(item);
  const sheet = kanban.quantize(rgbaOf([[10, 20, 30]]));
  const entry = kanban.rebuild(item, layout, sheet);
  // the smallest BTNF block parseNarc accepts
  const btnf = new Uint8Array([0x42, 0x54, 0x4e, 0x46, 8, 0, 0, 0]);
  const head = new Uint8Array(0x10);
  head.set([0x4e, 0x41, 0x52, 0x43], 0); // NARC
  rom.w16(head, 4, 0xfffe);
  rom.w16(head, 6, 0x0100);
  rom.w16(head, 0x0c, 0x10);
  rom.w16(head, 0x0e, 3);
  const narc = rom.buildNarc({ hs: 0x10, head, btnf }, [entry]);
  const parsed = rom.parseNarc(narc);
  assert.ok(parsed, 'the rebuilt entry packs into a readable NARC');
  assert.equal(parsed.members.length, 1);
  assert.deepEqual([...parsed.members[0]], [...entry]);
});

test('frame mode stretches the artwork into the frame and leaves the rest of the board alone', () => {
  const at = (x, y) => (y * 256 + x) * 4;
  const base = new Uint8Array(256 * 256 * 4);
  for (let p = 0; p < 256 * 256; p++) { base[p * 4] = 200; base[p * 4 + 1] = 0; base[p * 4 + 2] = 0; base[p * 4 + 3] = 255; }
  base[at(5, 250) + 3] = 0; // a transparent corner has to survive as well
  const art = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const p = at(x, y), left = x < 128;
    art[p] = left ? 0 : 9; art[p + 1] = left ? 255 : 0; art[p + 2] = left ? 0 : 255; art[p + 3] = 255;
  }
  const out = kanban.frameBoard(art, base);
  assert.deepEqual([...out.subarray(at(16, 20), at(16, 20) + 4)], [0, 255, 0, 255]);
  assert.deepEqual([...out.subarray(at(239, 163), at(239, 163) + 4)], [9, 0, 255, 255]);
  for (const [x, y] of [[15, 20], [240, 20], [100, 19], [100, 164], [16, 164], [239, 19]]) {
    assert.deepEqual([...out.subarray(at(x, y), at(x, y) + 4)], [200, 0, 0, 255], `frame pixel ${x},${y} should keep the retail board`);
  }
  assert.equal(out[at(5, 250) + 3], 0);
});

test('head holes cut a hard circle the size the slider asks for', () => {
  const board = () => new Uint8Array(256 * 256 * 4).fill(255);
  const rowHoles = (rgba, y) => {
    let n = 0;
    for (let x = 0; x < 256; x++) if (rgba[(y * 256 + x) * 4 + 3] === 0) n++;
    return n;
  };
  const one = kanban.punchHoles(board(), { positions: [3], diameter: 40 });
  assert.equal(one[(91 * 256 + 160) * 4 + 3], 0, 'the centre of hole 3 is cut');
  assert.equal(one[(91 * 256 + 181) * 4 + 3], 255, 'one pixel past the radius stays opaque');
  assert.equal(rowHoles(one, 91), 41, 'a 40 px diameter covers 41 pixel centres across the middle row');
  assert.equal(rowHoles(one, 71), 1, 'the circle tapers to a single pixel at the pole');
  assert.equal(rowHoles(one, 70), 0, 'nothing above the circle is touched');
  assert.equal(rowHoles(one, 20), 0, 'the frame line above the hole is untouched');
  const none = kanban.punchHoles(board(), { positions: [], diameter: 40 });
  assert.equal(rowHoles(none, 91), 0);
  const zero = kanban.punchHoles(board(), { positions: [1, 2, 3, 4], diameter: 0 });
  assert.equal(rowHoles(zero, 91), 0, 'diameter 0 punches nothing');
  const two = kanban.punchHoles(board(), { positions: [1, 4], diameter: 40 });
  assert.equal(rowHoles(two, 91), 82, 'two holes at the same height cut two 41 px bands');
  // transparent pixels written by a hole must not keep their colour behind the alpha
  assert.deepEqual([...one.subarray((91 * 256 + 160) * 4, (91 * 256 + 160) * 4 + 4)], [0, 0, 0, 0]);
});

test('the hole slider speaks in the imported resolution', () => {
  assert.equal(kanban.holeRange(256), 50);
  assert.equal(kanban.holeRange(128), 25);
  assert.equal(kanban.holeRange(64), 12);
  assert.equal(kanban.holeValue(64, kanban.HOLE_DEFAULT), 9);
  assert.equal(kanban.holeValue(128, kanban.HOLE_DEFAULT), 17);
  assert.equal(kanban.holeValue(256, kanban.HOLE_DEFAULT), 34);
  assert.equal(kanban.holeBase(64, 9), 36);
  assert.equal(kanban.holeBase(64, 12), 48);
  assert.equal(kanban.holeBase(64, 99), 48, 'the slider cannot exceed the range for 64 px');
  assert.equal(kanban.holeBase(64, -3), 0);
  assert.deepEqual(kanban.FRAME, { x: 16, y: 20, w: 224, h: 144 });
  assert.equal(kanban.HOLE_CENTRES.length, 4);
  assert.deepEqual(kanban.HOLE_CENTRES.map((c) => c.x), [33.5, 95.5, 160.5, 222.5]);
});
