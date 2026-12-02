import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { submissionHandoff, submissionIssues } from '../app/community-handoff.js';
import { requireMaintainer } from '../app/dev-library.js';

test('GitHub handoff embeds bounded preset data and keeps model data out of URLs', () => {
  const record = { name:'Surf & snow `雪`', family:'bw' };
  const packet = { creator:'Creator', record, permission:true };
  const small = submissionHandoff(packet, 'preset.json');
  assert.equal(small.attachment, false);
  const target = new URL(small.url);
  assert.equal(target.origin, 'https://github.com');
  assert.equal(target.searchParams.get('title'), '[RPM submission] ' + record.name);
  const review = submissionIssues([{ number:7, title:target.searchParams.get('title'), body:target.searchParams.get('body'),
    html_url:'https://example.test/untrusted' }])[0];
  assert.deepEqual(JSON.parse(review.inline), packet);
  assert.equal(review.url, 'https://github.com/haqzo/Rom-Patch-Manager/issues/7');
  assert.equal(submissionIssues([{number:8, title:review.title, body:'random text'}]).length,0);
  const asset = submissionHandoff({ title:'Asset', creator:'Creator', kind:'surf', model:'AAAA' }, 'asset.json');
  assert.equal(asset.attachment, true);
  assert.match(new URL(asset.url).searchParams.get('body'), /Attach `asset.json`/);
  assert.ok(!asset.url.includes('AAAA'));
  assert.equal(submissionHandoff({ ...packet, record:{ ...record, data:'漢'.repeat(8000) } },'preset.json').attachment,true);
});

test('GitHub developer entry requires an allowlisted login and repository write access', async () => {
  const fetchBefore = globalThis.fetch;
  try {
    let identity = 'fixture-other', push = true;
    globalThis.fetch = async (endpoint, options) => {
      assert.equal(options.headers.Authorization, 'Bearer fixture-token');
      return Response.json(endpoint.endsWith('/user') ? {login:identity} : { permissions:{push} });
    };
    await assert.rejects(requireMaintainer('fixture-token'), /limited/);
    identity = 'matoriuko-cmd'; push = false;
    await assert.rejects(requireMaintainer('fixture-token'), /write/);
    push = true;
    assert.equal((await requireMaintainer('fixture-token')).login, 'matoriuko-cmd');
  } finally { globalThis.fetch = fetchBefore; }
});

test('generated catalog credits all 219 Pixel Terrain entries to Haqzo', () => {
  const catalog = JSON.parse(fs.readFileSync('app/library/library.json','utf8'));
  const sets = catalog.items.filter(item => /^disc-terrain-expanded-[a-f]$/.test(item.id));
  const models = catalog.platforms.models.filter(item => item.id.startsWith('platform-terrain-p'));
  assert.equal(sets.length,6);
  assert.equal(models.length,213);
  assert.ok([...sets,...models].every(item=>item.by==='Haqzo'));
  assert.ok(catalog.battle.scenes.some(scene=>scene.by==='YOKA'));
});
