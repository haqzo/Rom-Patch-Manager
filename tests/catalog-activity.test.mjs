import test from 'node:test';
import assert from 'node:assert/strict';
import {assetSnapshot,recordChanges} from '../scripts/catalog-activity.mjs';
import {activityStatus,activityMetadata} from '../app/catalog-discovery.js';
const item=(id,file,extra={})=>({id,cat:'surf',writes:[{path:'a/0/7/5',member:49,file}],...extra});
const source='library-src/community/';
const make=(items,blobs={})=>assetSnapshot({items,blobs:new Map(Object.entries(blobs))});
const changes=(a,b)=>{const out=new Map();recordChanges(a,b,out,'2026-12-06');return Object.fromEntries(out);};
test('new asset and actual replacement have different activity',()=>{
 const a=make([item('old','a.nsbmd')],{[source+'a.nsbmd']:'hash1'});
 const b=make([item('old','a.nsbmd'),item('new','b.nsbmd')],{[source+'a.nsbmd']:'hash2',[source+'b.nsbmd']:'hash3'});
 assert.deepEqual(changes(a,b),{old:{updated:'2026-12-06'},new:{added:'2026-12-06'}});
});
test('reordering, renamed files with identical bytes, changed labels and previews do not count',()=>{
 const a=make([item('old','a.nsbmd',{name:{en:'Old'},desc:{en:'First'}}),item('other','b.nsbmd')],{[source+'a.nsbmd']:'hash1',[source+'b.nsbmd']:'hash2'});
 const b=make([item('other','b.nsbmd'),item('old','renamed.nsbmd',{name:{en:'Renamed'},preview:'other.jpg'})],{[source+'renamed.nsbmd']:'hash1',[source+'b.nsbmd']:'hash2'});
 assert.deepEqual(changes(a,b),{});
});
test('source-only changes are detected without a rebuilt library',()=>{
 const lib={items:[item('old','hash.nsbmd')]};
 const blobs=new Map([['app/library/files/hash.nsbmd','hash1'],[source+'a.nsbmd','hash2']]);
 const a=assetSnapshot({lib,blobs});
 const b=assetSnapshot({lib,items:[item('old','a.nsbmd')],blobs});
 assert.deepEqual(changes(a,b),{old:{updated:'2026-12-06'}});
});
test('FireRed sprites with same BW ID are distinct; shiny map changes count',()=>{
 const regional={models:[{id:'surf-kyogre',sprite:'models/kyogre.png',shiny:{map:[[[1,2,3],[4,5,6]]]}}]};
 const blobs=new Map([['app/regional/models/kyogre.png','one']]);
 const lib={items:[item('surf-kyogre','model.nsbmd')]};
 const a=assetSnapshot({lib,regional,blobs});
 const b=assetSnapshot({lib,regional,blobs:new Map([['app/regional/models/kyogre.png','two']])});
 assert.deepEqual(changes(a,b),{'fr:surf-kyogre':{updated:'2026-12-06'}});
});
test('badges expire after 14 days; new takes precedence; generated dates preserve provenance',()=>{
 const now=Date.parse('2026-12-07T00:00:00Z');
 assert.equal(activityStatus({added:'2026-12-06',updated:'2026-12-07'},now),'new');
 assert.equal(activityStatus({added:'2026-11-23',updated:'2026-12-06'},now),'updated');
 assert.equal(activityStatus({added:'2026-11-23'},now),'');
 assert.equal(activityStatus({added:'2026-12-08'},now),'');
 assert.deepEqual(activityMetadata({experience:{metadata:{x:{source:'community',added:'2026-11-01'}}},activity:{x:{updated:'2026-12-06'}}},'x'),{source:'community',added:'2026-11-01',updated:'2026-12-06'});
});

test('Git history backfill finds source-only additions and updates, not description-only changes',async()=>{
 const fs=await import('node:fs');
 const os=await import('node:os');
 const path=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {generateCatalogActivity}=await import('../scripts/catalog-activity.mjs');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rpm-activity-'));
 const old=process.cwd();
 try{
  process.chdir(root);
  const git=(...args)=>execFileSync('git',args,{stdio:'pipe'});
  git('init','-q');
  fs.mkdirSync('library-src/community',{recursive:true});
  const base=item('old','a.nsbmd');
  const write=items=>fs.writeFileSync('library-src/community/items.json',JSON.stringify(items));
  const commit=(day,message)=>{
   git('add','.');
   const date=day+'T12:00:00Z';
   execFileSync('git',['-c','user.name=RPM Test','-c','user.email=rpm-test@example.invalid','commit','-qm',message],{env:{...process.env,GIT_AUTHOR_DATE:date,GIT_COMMITTER_DATE:date},stdio:'pipe'});
  };
  write([base]);fs.writeFileSync('library-src/community/a.nsbmd','original bytes');
  commit('2026-11-18','baseline');
  write([{...base,desc:{en:'new text'}}]);commit('2026-11-29','description only');
  write([base,item('added','b.nsbmd')]);fs.writeFileSync('library-src/community/b.nsbmd','new bytes');commit('2026-12-01','new model');
  fs.writeFileSync('library-src/community/a.nsbmd','replacement bytes');commit('2026-12-06','replacement');
  assert.deepEqual(generateCatalogActivity(Date.parse('2026-12-07T00:00:00Z')),{added:{added:'2026-12-01'},old:{updated:'2026-12-06'}});
 }finally{process.chdir(old);fs.rmSync(root,{recursive:true,force:true});}
});
