import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { createRomWorkspace, MAX_WORKSPACE_ROMS } from '../app/core/workspace.js';
import { makeCreatorSubmission, parseCreatorSubmission } from '../app/core/creator-submission.js';
import { makeDraftBackup, parseDraftBackup } from '../app/core/draft-backup.js';
import { certificationRevision, currentCertifications } from '../app/core/experience.js';
import { effectiveAssetIds } from '../app/core/handoffs.js';
import * as rom from '../app/core/rom.js';

const lib = JSON.parse(fs.readFileSync('app/library/library.json'));
const model = new Uint8Array(fs.readFileSync('app/library/files/' + lib.items.find(item => item.id === 'surf-lapras').view.model));

test('workspace keeps entries and selections separate and bounds File references', () => {
  const workspace = createRomWorkspace();
  const first = workspace.remember(new File([], 'same.nds'), 'bw', 'first');
  first.queue = { items: { surf: 'surf-lapras' } };
  const second = workspace.remember(new File([], 'same.nds'), 'bw', 'second');
  assert.equal(second.queue, null);
  assert.notEqual(first.id, second.id);
  workspace.deactivate();
  assert.equal(workspace.current(), undefined);
  workspace.remember(first.file, first.family, first.identity, first);
  assert.strictEqual(workspace.current(), first);
  assert.equal(workspace.current().queue.items.surf, 'surf-lapras');
  for (let n = 2; n < MAX_WORKSPACE_ROMS; n++) workspace.remember(new File([], n + '.gba'), 'firered', n);
  assert.equal(workspace.hasRoom(), false);
  assert.throws(() => workspace.remember(new File([], 'over.nds'), 'bw', 'over'), /full/);
  workspace.remove(first.id);
  assert.equal(workspace.hasRoom(), true);
});

test('creator intake accepts three allowlisted model routes and blocks arbitrary destinations', async () => {
  const file = new File([model], 'owned.nsbmd');
  const fields = { creator: 'QA', title: 'Model', description: '', permission: true, testing: 'unreported' };
  const old = await makeCreatorSubmission(fields, file);
  assert.equal((await parseCreatorSubmission(JSON.stringify(old))).kind, 'surf');
  for (const kind of ['surf','platform','battle']) {
    const packet = await makeCreatorSubmission({ ...fields, kind }, file);
    assert.equal(packet.version, 2);
    assert.equal((await parseCreatorSubmission(JSON.stringify(packet))).kind, kind);
    await assert.rejects(parseCreatorSubmission(JSON.stringify({ ...packet, path: 'a/0/0/0' })));
  }
  await assert.rejects(makeCreatorSubmission({ ...fields, kind: 'animated' }, file));
});

test('full draft backup only restores referenced checked assets', async () => {
  const name = 'dev/' + createHash('sha256').update(model).digest('hex').slice(0,16) + '.nsbmd';
  const base = { version: 1 };
  const edits = { items: { qa: { writes: [{ file: name }] } }, version: 1 };
  const raw = await makeDraftBackup(base, edits, { [name]: model, 'local.nds': model });
  const result = await parseDraftBackup(raw);
  assert.deepEqual(result.edits, edits);
  assert.deepEqual(Object.keys(result.files), [name]);
  assert.deepEqual(result.files[name], model);
  const tampered = JSON.parse(raw);
  tampered.files[name] = 'TkFSQw==';
  await assert.rejects(parseDraftBackup(JSON.stringify(tampered)), /Nitro/);
  const legacy = await parseDraftBackup(JSON.stringify({ format: 'rpm-draft-metadata', version: 1, base, edits }));
  assert.deepEqual(Object.keys(legacy.files), []);
});

test('in-game certification automatically expires when the model or destination changes', async () => {
  const catalog = structuredClone(lib);
  const id = 'surf-lapras';
  const certification = { by: 'haqzo', scope: 'Synthetic unit fixture', date: '2026-12-02', revision: await certificationRevision(catalog,id) };
  catalog.experience = { version:1, metadata: { [id]: { source:'community', certification } } };
  assert.deepEqual(await currentCertifications(catalog), new Set([id]));
  catalog.items.find(item => item.id === id).writes[0].member++;
  assert.equal((await currentCertifications(catalog)).size, 0);
});

test('usage ignores replaced, private and unchanged writes and deduplicates changed catalog assets', () => {
  const source = rom.buildNarc({ hs:16, head:Uint8Array.of(78,65,82,67,254,255,0,1,0,0,0,0,16,0,3,0),
    btnf:Uint8Array.of(66,84,78,70,8,0,0,0) }, [1,2,3,4].map(byte => Uint8Array.of(byte)));
  const parsed = { paths: new Map([['a/0/7/5',0]]), files: [[0,source.length]] };
  const row = (id, members) => ({ ...(id ? { item: { id } } : {}), writes: members.map(([member, next]) =>
    ({ path:'a/0/7/5', member, data: member == null ? source : Uint8Array.of(next) })) });
  const changes = [row('superseded',[[0,99],[1,99]]), row(undefined,[[null]]),
    row('effective',[[0,99],[2,99],[3,12]]), row('unchanged',[[1,2]]), row(undefined,[[3,33]])];
  assert.deepEqual(effectiveAssetIds(changes,source,parsed), ['effective']);
});
