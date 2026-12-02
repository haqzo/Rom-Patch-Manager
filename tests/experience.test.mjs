import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyEdits, EMPTY_EDITS, validateEdits } from '../app/core/edits.js';
import { makeLoadout, emptyPicks } from '../app/core/loadouts.js';
import { assertPresetRevisions, parsePresetSubmission, presetRevision } from '../app/core/experience.js';
import { assertPublishHead, assertPublishPermission, gh, mergeEdits } from '../app/dev-library.js';

const lib = JSON.parse(fs.readFileSync(new URL('../app/library/library.json', import.meta.url)));
const make = (extra = {}) => makeLoadout({ family: 'bw', picks: { ...emptyPicks(), items: { surf: 'surf-lapras' } }, ...extra },
  { name: 'Synthetic QA preset' });
const submission = record => ({ schema: 'rpm-preset-submission', version: 1, permission: true, creator: 'QA Contributor', tags: ['Surf'], record });

test('public preset accepts catalog IDs and rejects private, stale and unsafe selections', () => {
  const valid = submission(make());
  assert.deepEqual(parsePresetSubmission(JSON.stringify(valid), lib), valid);
  for (const bad of [
    { ...valid, permission: false }, { ...valid, creator: '<script>' }, { ...valid, featured: true },
    { ...valid, path: '../../rom.nds' }, { ...valid, record: make({ profile: { code: 'IRBO', revision: 0 } }) },
    { ...valid, record: make({ customCount: 1 }) },
    { ...valid, record: make({ picks: { ...emptyPicks(), items: { surf: 'stale-item' } } }) },
    { ...valid, record: make({ picks: { ...emptyPicks(), items: { fly: 'fly-no-effects' } } }) },
    { ...valid, record: make({ picks: { ...emptyPicks(), platforms: { 0: { kind: 'stock' } } } }) },
  ]) assert.throws(() => parsePresetSubmission(JSON.stringify(bad), lib));
  assert.throws(() => parsePresetSubmission(' '.repeat(65537), lib), /large/);
});

test('experience config applies through the build and blocks missing dependencies and modified revisions', async () => {
  const record = make();
  const entry = { id: 'qa', creator: 'QA', tags: [], record, featured: true, revision: await presetRevision(record) };
  const edits = { ...EMPTY_EDITS(), experience: { version: 1, presets: [entry],
    groups: [{ key: 'world', name: { en: 'World' }, ids: ['surf', 'world'] }],
    announcements: [{ en: 'QA announcement' }] } };
  assert.deepEqual(validateEdits(lib, edits, () => true), []);
  await assertPresetRevisions(edits.experience);
  assert.deepEqual(applyEdits(structuredClone(lib), edits, ref => ref).experience, edits.experience);
  const dependency = structuredClone(edits);
  dependency.remove.push('surf-lapras');
  assert.match(validateEdits(lib, dependency, () => true)[0].msg, /Unavailable catalog item/);
  const revised = structuredClone(edits.experience);
  revised.presets[0].record.name = 'Edited';
  await assert.rejects(assertPresetRevisions(revised), /changed/);
});

test('draft merge keeps independent fields and rejects same-field, order and deletion conflicts', () => {
  const base = { items: { x: { by: 'A', desc: { en: 'Initial' } } } };
  const mine = { items: { x: { by: 'B', desc: { en: 'Initial' } } } };
  const remote = { items: { x: { by: 'A', desc: { en: 'Updated' } } } };
  assert.deepEqual(mergeEdits(base, mine, remote).items.x, { by: 'B', desc: { en: 'Updated' } });
  assert.throws(() => mergeEdits(base, mine, { items: { x: { by: 'C' } } }), /items\/x\/by/);
  assert.throws(() => mergeEdits(base, {}, remote), /items\/x/);
  assert.throws(() => mergeEdits({}, { categoryOrder: ['a'] }, { categoryOrder: ['b'] }), /categoryOrder/);
});

test('GitHub API restricts the intended origin and refuses stale head or missing write access', async () => {
  const original = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.github.com/repos/haqzo/Rom-Patch-Manager');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, undefined);
      return Response.json({ permissions: { push: true } });
    };
    await assert.rejects(gh('https://example.test/'), /Unsupported/);
    await assert.rejects(gh('../../user/repos'), /Unsupported/);
    await assert.rejects(gh('https://api.github.com/repos/other/repo'), /Unsupported/);
    await assertPublishPermission();
    assert.equal(calls, 1);
    await assert.rejects(assertPublishPermission(async () => ({ permissions: { push: false } })), /write access/);
    await assert.rejects(assertPublishHead('main', 'expected', async () => ({ object: { sha: 'advanced' } })), /advanced/);
  } finally { globalThis.fetch = original; }
});

test('creator intake accepts one validated NSBMD and rejects private containers and spoofed destinations', async () => {
  const { makeCreatorSubmission, parseCreatorSubmission } = await import('../app/core/creator-submission.js');
  const spec = lib.items.find(item => item.id === 'surf-lapras');
  const sample = fs.readFileSync(new URL('../app/library/files/' + spec.view.model, import.meta.url));
  const fixture = new File([sample], 'qa.nsbmd');
  const meta = { creator: 'QA fixture', title: 'Synthetic Surf fixture', description: '', permission: true, testing: 'author-reported' };
  const submission = await makeCreatorSubmission(meta, fixture);
  const reviewed = await parseCreatorSubmission(JSON.stringify(submission));
  assert.deepEqual(Buffer.from(reviewed.bytes), sample);
  assert.match(reviewed.revision, /^[a-f0-9]{64}$/);
  for (const bad of [{ ...submission, path: 'a/0/0/0' }, { ...submission, featured: true },
    { ...submission, testing: 'team-tested' }, { ...submission, model: Buffer.from('NARC fixture data').toString('base64') }])
    await assert.rejects(parseCreatorSubmission(JSON.stringify(bad)));
  await assert.rejects(makeCreatorSubmission(meta, new File([sample], 'private.nds')), /\.nsbmd/);
});

test('direct item publishing validates file size, magic, stock equality and catalog destinations', async () => {
  const { validateItemPublication } = await import('../app/dev.js');
  const spec = lib.items.find(item => item.id === 'surf-lapras');
  const modelWrite = spec.writes.find(write => write.file === spec.view.model);
  const sample = new Uint8Array(fs.readFileSync(new URL('../app/library/files/' + modelWrite.file, import.meta.url)));
  const form = { cat: 'surf', name: 'QA', by: 'QA', desc: '', permission: true };
  const write = { path: modelWrite.path, member: modelWrite.member, data: sample };
  assert.doesNotThrow(() => validateItemPublication({ writes: [write] }, form, lib));
  assert.throws(() => validateItemPublication({ writes: [{ ...write, path: 'a/0/0/0' }] }, form, lib), /unsupported/);
  assert.throws(() => validateItemPublication({ writes: [write] }, { ...form, permission: false }, lib), /permission/);
  const source = { bytes: new Uint8Array(), R: {} };
  const rom = { readMember: () => sample, bytesEqual: (a, b) => Buffer.from(a).equals(Buffer.from(b)) };
  assert.throws(() => validateItemPublication({ writes: [write] }, form, lib, source, rom), /loaded ROM/);
});
