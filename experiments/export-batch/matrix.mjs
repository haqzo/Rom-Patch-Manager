import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as rom from '../../app/core/rom.js';
import { changesFor } from '../../app/core/plan.js';
import { inspectPlatforms, platformProblems } from '../../app/core/platforms.js';
import { classify, flyWithoutEffects, verifyFlyExport } from '../../app/regional/core.js';

const lib = JSON.parse(fs.readFileSync('app/library/library.json'));
const meta = JSON.parse(fs.readFileSync('app/regional/profiles.json'));
const getFile = name => fs.readFileSync(new URL('../../app/library/files/' + name, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = value => '0x' + value.toString(16);
const [mode, ...files] = process.argv.slice(2);
assert.ok(mode === 'baseline' || mode === 'verify', 'Usage: node matrix.mjs baseline|verify <local ROM paths>');
assert.ok(files.length, 'Supply at least one local ROM');
for (const filename of files) {
  const src = fs.readFileSync(filename);
  const identity = classify(src);
  const R = rom.parseRom(src);
  assert.ok(identity?.family === 'bw' && identity.supportedLanguage && R.headerOk);
  const sourceHash = sha(src);
  const crc32 = rom.hex8(rom.crc32(src));
  console.log(JSON.stringify({ fixture: identity, crc32, sha256: sourceHash, size: src.length, files: R.count,
    used: hex(R.h.used), twlEnd: hex(rom.u32(src, 0x210)), cap: R.h.cap }));
  const target = inspectPlatforms(src, R);
  const fly = { key: 'item:fly-no-effects', writes: await flyWithoutEffects(src, meta) };
  const masks = Array.from({ length: 15 }, (_, i) => i + 1);
  for (const mask of masks) {
    const ids = [['surf', 'surf-transparent'], ['platforms', 'disc-transparent'], ['hmbg', 'hm-clean']];
    const picks = { items: Object.fromEntries(ids.filter((_, i) => mask & (1 << i))),
      battle: {}, platforms: {}, extras: [], custom: [] };
    const changes = changesFor(picks, lib, getFile, { target });
    if (mask & 8) changes.push(fly);
    const writes = changes.flatMap(c => c.writes);
    let locations = [], growth, bpsBytes, stage = 'nds';
    const start = performance.now();
    try {
      assert.deepEqual(platformProblems(picks, lib, target), []);
      if (mask & 2) assert.equal(writes.filter(w => w.path === 'a/0/1/1').length, 34);
      const built = rom.buildRom(src, writes);
      const out = built.rom;
      growth = built.growth;
      const O = rom.parseRom(out);
      const allowed = [[0x80, 0x84], [0x15e, 0x160], [0x210, 0x214]];
      const destinations = [];
      for (const { id, path } of built.report) {
        const [before, oldEnd] = R.files[id];
        const [after, end] = O.files[id];
        allowed.push([after, after === before ? oldEnd : end]);
        allowed.push([R.h.fat[0] + id * 8, R.h.fat[0] + id * 8 + 8]);
        destinations.push([after, end]);
        if (before !== after) {
          let count = 0, first = null;
          for (let k = after; k < Math.min(end, src.length); k++) if (src[k] !== 255) {
            first ??= { offset: hex(k), byte: hex(src[k]) };
            count++;
          }
          locations.push({ path, id, old: [before, oldEnd].map(hex), next: [after, end].map(hex), first, nonFF: count });
        }
        const original = rom.parseNarc(rom.readFile(src, R, path));
        const result = rom.parseNarc(rom.readFile(out, O, path));
        assert.equal(original.members.length, result.members.length);
        assert.ok(rom.bytesEqual(original.btnf, result.btnf));
        const expected = new Map(writes.filter(w => w.path === path).map(w => [w.member, w.data]));
        for (const [member, old] of original.members.entries()) {
          assert.ok(rom.bytesEqual(expected.get(member) || old, result.members[member]), path + '#' + member);
        }
      }
      await verifyFlyExport(src, out, changes, meta);
      assert.ok(locations.every(p => p.nonFF === 0), 'Relocation overwrote occupied source bytes');
      assert.ok(O.headerOk && O.count === R.count && O.h.code === R.h.code);
      assert.ok(out.length >= src.length && out.length <= rom.MAX_ROM_BYTES);
      if (out.length === src.length) assert.equal(O.h.cap, R.h.cap);
      else {
        const appended = destinations.filter(([a]) => a >= src.length).sort(([a], [b]) => a - b);
        assert.ok(appended.length);
        const alignment = 0x200;
        assert.equal(out.length, rom.align(appended.at(-1)[1], alignment));
        assert.equal(O.h.cap, Math.max(R.h.cap, Math.ceil(Math.log2(out.length / 0x20000))));
        let cursor = src.length;
        for (const [a, b] of appended) {
          assert.equal(a % alignment, 0);
          assert.ok(a >= cursor && out.subarray(cursor, a).every(byte => byte === 0xff));
          cursor = b;
        }
        assert.ok(out.subarray(cursor).every(byte => byte === 0xff));
        allowed.push([0x14, 0x15]);
      }
      const declaredTotal = rom.u32(out, 0x210);
      assert.ok(O.h.used <= out.length && declaredTotal <= out.length);
      if (O.h.used > R.h.used) assert.ok(declaredTotal >= O.h.used);
      else assert.equal(declaredTotal, rom.u32(src, 0x210));
      for (const [id, [first, end]] of R.files.entries()) {
        if (built.report.some(p => p.id === id)) continue;
        assert.deepEqual(O.files[id], [first, end]);
        assert.ok(rom.bytesEqual(src.subarray(first, end), out.subarray(first, end)));
      }
      destinations.sort(([a], [b]) => a - b).forEach(([a, b], i) => {
        assert.ok(a <= b && b <= out.length && (!i || destinations[i - 1][1] <= a));
      });
      let previousEnd = 0;
      const diffRanges = [];
      for (const [a, b] of allowed.sort(([a], [b]) => a - b)) {
        let first = -1, last = -1, bytes = 0;
        for (let i = a; i < b; i++) if (src[i] !== out[i]) {
          if (first < 0) first = i;
          last = i;
          bytes++;
        }
        if (bytes) diffRanges.push({ allowed: [a, b].map(hex), diff: [first, last + 1].map(hex), bytes });
        if (a > previousEnd && previousEnd < src.length) {
          const until = Math.min(a, src.length);
          assert.ok(rom.bytesEqual(src.subarray(previousEnd, until), out.subarray(previousEnd, until)));
        }
        previousEnd = Math.max(previousEnd, b);
      }
      assert.ok(rom.bytesEqual(src.subarray(previousEnd), out.subarray(previousEnd, src.length)));
      assert.equal(sha(src), sourceHash);
      const digest = sha(out);
      if (mask === 15 && mode === 'verify') assert.equal(sha(rom.buildRom(src, writes).rom), digest);
      console.log(JSON.stringify({ code: identity.code, crc32, mask, format: 'nds', status: 'PASS', locations, diffRanges, growth, digest,
        outputSize: out.length, cap: O.h.cap, used: hex(O.h.used), twlEnd: hex(rom.u32(out, 0x210)), elapsedMs: Math.round(performance.now() - start) }));
      stage = 'bps';
      const bps = rom.makeBps(src, out, 'ROM Patch Manager regression');
      bpsBytes = bps.length;
      assert.ok(rom.bytesEqual(rom.applyBps(bps, src), out));
      console.log(JSON.stringify({ code: identity.code, crc32, mask, format: 'bps', status: 'PASS', bpsBytes,
        elapsedMs: Math.round(performance.now() - start) }));
    } catch (error) {
      for (const format of stage === 'nds' ? ['nds', 'bps'] : ['bps']) {
        console.log(JSON.stringify({ code: identity.code, crc32, mask, format, status: 'FAIL', error: error.message, locations, growth, bpsBytes }));
      }
      if (mode === 'verify') process.exitCode = 1;
    }
  }
  assert.equal(sha(src), sourceHash);
  assert.equal(sha(fs.readFileSync(filename)), sourceHash);
}
