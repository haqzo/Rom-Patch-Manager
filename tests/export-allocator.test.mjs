import test from 'node:test';
import assert from 'node:assert/strict';
import * as rom from '../app/core/rom.js';
import { assertNoFlyConflict } from '../app/regional/core.js';

function fixture({ dsi = true } = {}) {
  const b = new Uint8Array(0x4000).fill(255);
  b.fill(0, 0, 0x1700);
  b[0x12] = dsi ? 2 : 0;
  b.set(new TextEncoder().encode('IRBO'), 0x0c);
  if (dsi) {
    rom.w32(b, 0x1c0, 0x1a00);
    rom.w32(b, 0x1cc, 0x200);
    rom.w32(b, 0x210, 0x1c00);
    b.fill(255, 0x1a00, 0x1c00);
  }
  rom.w32(b, 0x40, 0x1100);
  rom.w32(b, 0x44, 13);
  rom.w32(b, 0x48, 0x1200);
  rom.w32(b, 0x4c, 16);
  b.set([8, 0, 0, 0, 0, 0, 1, 0, 1, 97, 1, 98, 0], 0x1100);
  [0x1400, 0x1440, 0x1600, 0x1640].forEach((value, i) => rom.w32(b, 0x1200 + i * 4, value));
  rom.w32(b, 0x80, 0x1700);
  rom.w32(b, 0x84, 0x1000);
  rom.w16(b, 0x15e, rom.crc16(b, 0, 0x15e));
  return b;
}

const write = (path, size, member = null) => ({ path, member, data: new Uint8Array(size).fill(0x91) });
const testBuild = (source, writes) => {
  const bytes = source.slice();
  const { rom: output } = rom.buildRom(source, writes);
  assert.deepEqual(source, bytes);
  assert.ok(rom.parseRom(output).headerOk);
  assert.deepEqual(rom.applyBps(rom.makeBps(source, output), source), output);
  return output;
};

test('exact-fit and shrinking files remain in place and preserve other allocations', () => {
  const src = fixture();
  const out = testBuild(src, [write('a', 0x40), write('b', 0x25)]);
  assert.deepEqual(rom.parseRom(out).files, [[0x1400, 0x1440], [0x1600, 0x1625]]);
  assert.ok(out.subarray(0x1625, 0x1640).every(b => b === 255));
  assert.deepEqual(out.subarray(0x1440, 0x1600), src.subarray(0x1440, 0x1600));
});

test('verified FF relocation preserves an all-FF protected range even without Fly', () => {
  const src = fixture();
  const out = testBuild(src, [write('a', 0x300)]);
  assert.deepEqual(rom.parseRom(out).files[0], [0x1c00, 0x1f00]);
  assert.deepEqual(out.subarray(0x1400, 0x1c00), src.subarray(0x1400, 0x1c00));
  assert.equal(rom.u32(out, 0x210), 0x1f00);
  assert.equal(out.length, src.length);
  assert.equal(out[0x14], src[0x14]);
});

test('non-FF bytes and multiple relocations preserve source padding and do not overlap', () => {
  const src = fixture();
  src[0x1851] = 0;
  src[0x1c01] = 0x82;
  const out = testBuild(src, [write('a', 0x243), write('b', 0x227)]);
  assert.deepEqual(rom.parseRom(out).files, [[0x1e00, 0x2043], [0x2200, 0x2427]]);
  assert.equal(out[0x1851], 0);
  assert.equal(out[0x1c01], 0x82);
  assert.ok(out.subarray(0x2043, 0x2200).every(b => b === 255));
  assert.deepEqual(out, rom.buildRom(src, [write('a', 0x243), write('b', 0x227)]).rom);
});

test('DSi image with no verified extent fails without source mutation', () => {
  const src = fixture();
  src.fill(0, 0x1700);
  const bytes = src.slice();
  assert.throws(() => rom.buildRom(src, [write('a', 0x300)]), { code: 'NO_SAFE_SPACE' });
  assert.deepEqual(src, bytes);
});

test('legacy NTR append starts at or after EOF and preserves occupied tail', () => {
  const src = fixture({ dsi: false });
  src.fill(0, 0x1700);
  const out = testBuild(src, [write('a', 0x300)]);
  assert.deepEqual(rom.parseRom(out).files[0], [0x4000, 0x4300]);
  assert.ok(out.subarray(0x1700, src.length).every(b => b === 0));
  assert.ok(out.subarray(0x4300).every(b => b === 255));
});

test('file allocations may not alias another file or a protected executable region', () => {
  for (const [start, end] of [[0x1600, 0x1640], [0x1a00, 0x1a40], [0x80, 0x100]]) {
    const src = fixture();
    rom.w32(src, 0x1200, start);
    rom.w32(src, 0x1204, end);
    assert.throws(() => rom.buildRom(src, [write('a', 16)]), { code: 'FILE_OVERLAP' });
  }
});
test('malformed protected ranges and FAT are rejected', () => {
  const range = fixture(), fat = fixture();
  rom.w32(range, 0x1c0, 0xfffffff0);
  rom.w32(fat, 0x1204, 0xfffffff0);
  assert.throws(() => rom.buildRom(range, [write('a', 16)]), { code: 'BAD_ROM_RANGE' });
  assert.throws(() => rom.buildRom(fat, [write('a', 16)]), { code: 'FAT_DAMAGED' });
});
test('whole archive and protected animation conflicts remain rejected by Fly guard', () => {
  const fly = { key: 'item:fly-no-effects', writes: [] };
  for (const member of [null, 60, 104]) {
    assert.throws(() => assertNoFlyConflict([fly, { writes: [{ path: 'a/1/1/5', member }] }]), /conflicts/);
  }
  assert.doesNotThrow(() => assertNoFlyConflict([fly, { writes: [{ path: 'a/1/1/5', member: 25 }] }]));
});

test('DSi relocation can use a verified unused interior gap outside the NTR digest', () => {
  const src = fixture();
  src.fill(0, 0x1700);
  src.fill(255, 0x1640, 0x1900);
  rom.w32(src, 0x80, 0x1900);
  src.fill(255, 0x1000, 0x1100);
  rom.w32(src, 0x1e0, 0x1000);
  rom.w32(src, 0x1e4, 0x100);
  const out = testBuild(src, [write('a', 0x88)]);
  assert.deepEqual(rom.parseRom(out).files[0], [0x1800, 0x1888]);
  assert.deepEqual(out.subarray(0x1000, 0x1100), src.subarray(0x1000, 0x1100));
  assert.equal(out.length, src.length);
});

test('valid DSi BW appends after EOF, increments capacity only as needed and preserves both processor regions', () => {
  const src = new Uint8Array(0x20000).fill(0x72);
  src.set(fixture());
  src.fill(0x72, 0x1700);
  for (const [field, sizeField, offset, size] of [
    [0x20, 0x2c, 0x4000, 0x1000], [0x30, 0x3c, 0x6000, 0x1000],
    [0x1c0, 0x1cc, 0x8000, 0x1000], [0x1d0, 0x1dc, 0x9000, 0x1000],
  ]) {
    rom.w32(src, field, offset);
    rom.w32(src, sizeField, size);
  }
  rom.w32(src, 0x210, 0xa000);
  rom.w16(src, 0x15e, rom.crc16(src, 0, 0x15e));
  const out = testBuild(src, [write('a', 0x241), write('b', 0x279)]);
  const R = rom.parseRom(out);
  assert.deepEqual(R.files, [[0x20000, 0x20241], [0x20400, 0x20679]]);
  assert.equal(out.length, 0x20800);
  assert.equal(R.h.cap, 1);
  assert.equal(R.h.used, 0x20679);
  assert.equal(rom.u32(out, 0x210), 0x20679);
  assert.deepEqual(out.subarray(0x1210, src.length), src.subarray(0x1210));
  assert.ok(out.subarray(0x20241, 0x20400).every(byte => byte === 255));
  assert.ok(out.subarray(0x20679).every(byte => byte === 255));
});

test('editing one aliased NARC member rebuilds the archive and keeps the other member intact', () => {
  const src = fixture();
  const head = new Uint8Array(16);
  head.set([0x4e, 0x41, 0x52, 0x43, 0xfe, 0xff]);
  rom.w16(head, 0x0c, 16);
  const btnf = new Uint8Array([0x42, 0x54, 0x4e, 0x46, 8, 0, 0, 0]);
  const stock = new Uint8Array([1, 2, 3, 4]);
  const arc = rom.buildNarc({ head, hs: 16, btnf }, [stock, stock]);
  rom.w32(arc, 16 + 20, 0);
  rom.w32(arc, 16 + 24, 4);
  src.set(arc, 0x1400);
  const result = testBuild(src, [write('a', 4, 0)]);
  assert.deepEqual(rom.readMember(result, rom.parseRom(result), 'a', 1), stock);
});

test('FireRed importer checks PNG signature and dimensions before image decoding', async () => {
  const { checkSpritePngHeader } = await import('../app/regional/core.js');
  const header = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,64,0,0,0,96]);
  assert.doesNotThrow(() => checkSpritePngHeader(header));
  header[16] = 0xff;
  assert.throws(() => checkSpritePngHeader(header), /64 × 96/);
  assert.throws(() => checkSpritePngHeader(header.subarray(0, 20)), /PNG required/);
  header[0] = 2;
  assert.throws(() => checkSpritePngHeader(header), /PNG required/);
});

test('legacy BW archive parked inside a header-declared DSi range is moved, not refused', () => {
  const src = fixture();
  const head = new Uint8Array(16);
  head.set([0x4e, 0x41, 0x52, 0x43, 0xfe, 0xff]);
  rom.w16(head, 0x0c, 16);
  const btnf = new Uint8Array([0x42, 0x54, 0x4e, 0x46, 8, 0, 0, 0]);
  const stock = new Uint8Array([1, 2, 3, 4]);
  const archive = rom.buildNarc({ head, hs: 16, btnf }, [stock, stock]);
  src.set(archive, 0x1a00);
  rom.w32(src, 0x1200, 0x1a00);
  rom.w32(src, 0x1204, 0x1a00 + archive.length);
  rom.w32(src, 0x1c0, 0);
  rom.w32(src, 0x1cc, 0);
  rom.w32(src, 0x1f0, 0x1a00);
  rom.w32(src, 0x1f4, 0x100);
  rom.w32(src, 0x80, 0x1a00 + archive.length);
  rom.w16(src, 0x15e, rom.crc16(src, 0, 0x15e));
  const output = testBuild(src, [write('a', 2, 0)]);
  const parsed = rom.parseRom(output);
  assert.ok(parsed.files[0][0] >= 0x1b00, 'archive must leave the declared range');
  assert.deepEqual(rom.readMember(output, parsed, 'a', 1), stock);
  assert.deepEqual(output.subarray(0x1a00, 0x1a00 + archive.length), src.subarray(0x1a00, 0x1a00 + archive.length));
  assert.equal(rom.u32(output, 0x1f0), 0x1a00, 'header declaration stays untouched');
  const again = rom.buildRom(output, [write('a', 2, 0)]).rom;
  assert.equal(rom.parseRom(again).files[0][0], parsed.files[0][0]);
});

test('legacy BW archive crossing TWL is moved as a complete NARC without modifying its occupied source range', () => {
  const src = fixture();
  const head = new Uint8Array(16);
  head.set([0x4e, 0x41, 0x52, 0x43, 0xfe, 0xff]);
  rom.w16(head, 0x0c, 16);
  const btnf = new Uint8Array([0x42, 0x54, 0x4e, 0x46, 8, 0, 0, 0]);
  const stock = new Uint8Array([1, 2, 3, 4]);
  const archive = rom.buildNarc({ head, hs: 16, btnf }, [stock, stock]);
  src.set(archive, 0x1400);
  rom.w32(src, 0x1204, 0x1400 + archive.length);
  rom.w32(src, 0x1c0, 0x1430);
  rom.w32(src, 0x1cc, 0x40);
  rom.w16(src, 0x15e, rom.crc16(src, 0, 0x15e));
  const output = testBuild(src, [write('a', 2, 0)]);
  const parsed = rom.parseRom(output);
  assert.notEqual(parsed.files[0][0], 0x1400);
  assert.deepEqual(rom.readMember(output, parsed, 'a', 1), stock);
  assert.deepEqual(output.subarray(0x1400, 0x1470), src.subarray(0x1400, 0x1470));
});
