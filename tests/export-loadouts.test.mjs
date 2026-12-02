import test from 'node:test';
import assert from 'node:assert/strict';
import { exportDefault, exportFilename, validPickerName } from '../app/export-name.js';
import { emptyPicks, loadoutStore, makeLoadout, MAX_LOADOUT_BYTES, mergePicks, parseLoadout, selectionSignature } from '../app/core/loadouts.js';

test('export names preserve Unicode and select exactly one correct suffix', () => {
  for (const [family, extension] of [['bw', 'nds'], ['bw', 'bps'], ['firered', 'gba'], ['firered', 'bps']]) {
    const source = family === 'bw' ? 'Clean.nds' : 'Clean.gba';
    const options = { extension, source, defaultStem: exportDefault(source, family) };
    assert.deepEqual(exportFilename('Español 黑白.BPS.nds.gba', options), { name: 'Español 黑白.' + extension, stem: 'Español 黑白' });
    assert.equal(exportFilename('', options).name, options.defaultStem + '.' + extension);
    assert.equal(exportFilename('   ', options).name, options.defaultStem + '.' + extension);
    assert.equal(validPickerName('chosen.exe', options), false);
    assert.equal(validPickerName('chosen.' + extension, options), true);
  }
});
test('unsafe stems, filename aliases and UTF-8 length overflow are rejected', () => {
  const options = { extension: 'nds', source: 'Café.nds', defaultStem: 'Café (modded)' };
  for (const invalid of ['../x', 'a\\b', 'a?b', 'a\n', '\u0000', 'x\u202e', 'CON', 'NUL.old', 'COM¹', 'x..nds', 'x .nds']) {
    assert.equal(exportFilename(invalid, options).error, 'nameInvalid', JSON.stringify(invalid));
  }
  assert.equal(exportFilename('CAFE\u0301.nds', options).error, 'nameSource');
  assert.equal(exportFilename('黑'.repeat(79), options).error, 'nameTooLong');
  assert.equal(exportFilename('黑'.repeat(78), options).name, '黑'.repeat(78) + '.nds');
  assert.equal(exportDefault('x:?.nds', 'bw'), 'ROM (modded)');
  assert.equal(validPickerName(options.source, options), false);
});
const full = {
  family: 'bw',
  profile: { code: 'IRBO', revision: 0, crc32: '4F6E5580' },
  picks: { items: { surf: 'surf-transparent', fly: 'fly-no-effects' }, battle: { 58: { scene: 'draft-example', mode: 'both' } },
    platforms: { 1: { kind: 'stock' }, 2: { kind: 'keep' }, 3: { kind: 'model', id: 'platform-pixel-wood' } }, extras: ['set-example'] },
  customCount: 2,
};
const named = (snapshot = full) => makeLoadout(snapshot, { name: '负载 Café <title>', description: 'Owner picks' });

test('versioned schema roundtrips exact picks and retains unresolved IDs, but never includes custom bytes', () => {
  const loadout = named({ ...full, bytes: 'not portable', path: '/private', custom: [] });
  assert.deepEqual(parseLoadout(JSON.stringify(loadout)), loadout);
  assert.deepEqual(loadout.picks, full.picks);
  assert.equal(loadout.customCount, 2);
  assert.equal(Object.hasOwn(loadout, 'bytes'), false);
  assert.equal(Object.hasOwn(loadout, 'path'), false);
  assert.equal(Object.hasOwn(loadout, 'custom'), false);
  const update = makeLoadout({ ...full, picks: emptyPicks() }, { name: 'Empty', previous: loadout });
  assert.equal(update.id, loadout.id);
  assert.equal(update.createdAt, loadout.createdAt);
  assert.deepEqual(update.picks, emptyPicks());
});
test('FireRed accepts only an isolated built-in reference or custom import marker', () => {
  assert.equal(named({ family: 'firered', picks: emptyPicks(), regional: 'lapras-2d' }).regional, 'lapras-2d');
  assert.equal(named({ family: 'firered', picks: emptyPicks(), customCount: 1 }).customCount, 1);
  assert.throws(() => named({ ...full, family: 'firered', regional: 'lapras-2d' }), /loadInvalid/);
  assert.throws(() => named({ family: 'firered', picks: emptyPicks(), regional: 'sprite-key', customCount: 1 }), /loadInvalid/);
});
test('schema rejects hostile keys, unsupported versions, wrong shape and bounded inputs', () => {
  const record = named();
  const mutate = changes => JSON.stringify({ ...record, ...changes });
  assert.throws(() => parseLoadout(mutate({ schemaVersion: 2 })), /loadVersion/);
  assert.throws(() => parseLoadout(' '.repeat(MAX_LOADOUT_BYTES + 1)), /loadTooLarge/);
  for (const bad of [mutate({ name: '  padded  ' }), mutate({ createdAt: '2026-02-31T08:01:00.000Z' }),
    mutate({ picks: { ...full.picks, items: { constructor: 'asset' } } }), mutate({ payload: [] }),
    mutate({ picks: { ...full.picks, platforms: { 3: { kind: 'model', id: 'asset', url: 'https://x.test' } } } }),
    '{"__proto__":{}}', '{']) {
    assert.throws(() => parseLoadout(bad), /loadInvalid/);
  }
});
test('merge precedence only replaces the same item, slot or platform member, preserving extras order', () => {
  const other = { ...full.picks, items: { surf: 'next' }, battle: {}, platforms: { 2: { kind: 'stock' } }, extras: ['a', 'set-example'] };
  const merged = mergePicks(full.picks, other);
  assert.equal(merged.items.fly, 'fly-no-effects');
  assert.equal(merged.items.surf, 'next');
  assert.equal(merged.platforms[2].kind, 'stock');
  assert.deepEqual(merged.battle, full.picks.battle);
  assert.deepEqual(merged.extras, ['set-example', 'a']);
  assert.notEqual(selectionSignature(full), selectionSignature({ ...full, picks: merged }));
});
test('storage supports CRUD and recovery and preserves corrupt or unwritable data', () => {
  const storage = {
    raw: null,
    getItem() { return this.raw; },
    setItem(key, value) { if (this.fail) throw new Error('quota'); this.raw = value; },
  };
  const store = loadoutStore(storage);
  const record = named();
  assert.equal(store.change(state => ({ ...state, records: [record], recovery: true, sessions: { bw: record } })), '');
  assert.deepEqual(loadoutStore(storage).state, store.state);
  const duplicate = named(), updated = { ...record, name: 'Updated' };
  const otherTab = loadoutStore(storage);
  assert.equal(store.change(state => ({ ...state, records: [updated, duplicate] })), '');
  assert.equal(otherTab.change(state => ({ ...state, records: [] })), 'loadStorageConflict');
  assert.equal(otherTab.state.records[0].name, 'Updated');
  assert.equal(store.change(state => ({ ...state, records: [updated] })), '');
  storage.fail = true;
  const previous = storage.raw;
  assert.equal(store.change(state => ({ ...state, records: [] })), 'loadStorageWrite');
  assert.equal(storage.raw, previous);
  storage.raw = '{broken';
  const corrupt = loadoutStore(storage);
  assert.equal(corrupt.status, 'loadStorageRead');
  assert.equal(corrupt.change(state => ({ ...state, records: [record] })), 'loadStorageRead');
  assert.equal(storage.raw, '{broken');
  const denied = loadoutStore({ getItem() { throw new Error('denied'); } });
  assert.equal(denied.status, 'loadStorageRead');
  assert.equal(denied.change(state => state), 'loadStorageWrite');
});

test('picker accepts decomposed Unicode and an uppercase matching extension without dropping overwrite checks', () => {
  const options = { extension: 'nds', source: 'Café.nds', defaultStem: 'Café (modded)' };
  assert.equal(validPickerName('Re\u0301sultat.NDS', options), true);
  assert.equal(validPickerName('Cafe\u0301.NDS', options), false);
  assert.equal(validPickerName('Result.bps.NDS', options), false);
  assert.equal(exportFilename('x\uD800', options).error, 'nameInvalid');
});

test('a saved record can be edited with a lagging clock and stale edits cannot replace another tab’s changes', () => {
  const timestamp = '2080-01-01T00:00:00.000Z';
  const record = makeLoadout(full, { name: 'Future clock', timestamp });
  const corrected = makeLoadout(full, { name: 'Rename today', previous: record });
  assert.equal(corrected.createdAt, timestamp);
  assert.equal(corrected.updatedAt, timestamp);
  assert.throws(() => parseLoadout(JSON.stringify({ ...record, profile: { ...record.profile, code: ['IRBO'] } })), /loadInvalid/);
  const storage = {
    raw: null,
    getItem() { return this.raw; },
    setItem(key, value) { this.raw = value; },
  };
  const writer = loadoutStore(storage);
  assert.equal(writer.change(state => ({ ...state, records: [record] })), '');
  const reader = loadoutStore(storage), expected = reader.state.records[0];
  assert.equal(writer.change(state => ({ ...state, records: [corrected] }), record), '');
  reader.reload();
  assert.equal(reader.change(state => ({ ...state, records: [] }), expected), 'loadRecordStale');
  assert.equal(reader.state.records[0].name, corrected.name);
  assert.equal(reader.change(state => ({ ...state, records: [] }), corrected), '');
});
