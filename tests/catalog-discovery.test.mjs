import test from 'node:test';
import assert from 'node:assert/strict';
import {recentDate,normalizeCounts,recordExports,usage} from '../app/catalog-discovery.js';
test('recent dates require a valid recorded date and are limited to 30 days',()=>{
 const now=Date.parse('2026-12-03T12:00:00Z');
 assert.equal(recentDate('2026-12-01',now),true);
 assert.equal(recentDate('2026-10-01',now),false);
 assert.equal(recentDate('2026-12-04',now),false);
 assert.equal(recentDate(undefined,now),false);
});
test('local counts are validated and deduplicated per export',()=>{
 assert.deepEqual({...normalizeCounts({abc:3,bad:-1,invalid:0})},{abc:3});
 recordExports(['surf-test','surf-test']);assert.equal(usage('surf-test'),1);
 recordExports(['surf-test']);assert.equal(usage('surf-test'),2);
});
