/* Build public discovery dates from first-parent Git history, never from visits or file mtimes.
 * Catalog IDs are stable; compare patch payloads, not names, descriptions, previews or order.
 * Community source overlays catch Dev Mode publications before library.json is rebuilt.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DAY=86400000;
export const WINDOW_DAYS=14;
const LIB='app/library/library.json', SRC='library-src/community/';
const paths=['app/library/library.json','app/library/files','library-src/community','app/regional/models.json','app/regional/models','app/regional/lapras-riderless.png','app/appearance'];
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024});
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const signature=v=>JSON.stringify(canonical(v));
const rows=v=>Array.isArray(v)?v:[];

export function assetSnapshot({lib={},items=[],battle={},platforms={},edits={},regional={},textures={},blobs=new Map()}={}){
 const result=new Map(), defs=new Map();
 const ref=(value,source=false)=>{
  if(typeof value!=='string'||!value)return null;
  const local=value.startsWith('lib:')?'app/library/files/'+value.slice(4):source?SRC+value:'app/library/files/'+value;
  return blobs.get(local)||('ref:'+value.replace(/^lib:/,''));
 };
 const writes=(value,source)=>rows(value).map(w=>[w.path,Number(w.member),ref(w.file,source)]).sort((a,b)=>signature(a).localeCompare(signature(b),'en'));
 const put=(kind,entry,source=false)=>{if(entry?.id)defs.set(entry.id,{kind,entry,source});};
 for(const a of rows(lib.items))put('item',a);
 for(const a of rows(lib.battle?.scenes))put('scene',a);
 for(const a of rows(lib.platforms?.models))put('platform',a);
 for(const a of rows(items))put(a.scene?'scene':'item',a,true);
 for(const a of rows(battle.scenes))put('scene',a,true);
 for(const a of rows(platforms.models))put('platform',a,true);
 // Apply payload-changing edits; descriptions, credits, preview replacements and archive flags are not revisions.
 for(const field of ['items','scenes']){
  for(const [id,patch] of Object.entries(edits[field]||{})){
   const d=defs.get(id);if(!d||!patch)continue;
   const a=d.entry;
   if(d.kind==='item'&&Array.isArray(patch.writes)){
    defs.set(id,{...d,entry:{...a,writes:patch.writes},source:true});
   }else if(d.kind==='scene'&&('model' in patch||'anim' in patch||'modelOnly' in patch)){
    defs.set(id,{...d,entry:{...a,...patch},source:d.source||'model' in patch||'anim' in patch});
   }
  }
 }
 for(const [id,{kind,entry:a,source}] of defs){
  let payload;
  if(kind==='item')payload=[kind,writes(a.writes,source)];
  else if(kind==='scene')payload=[kind,ref(a.model,source),ref(a.anim,source),!!a.modelOnly];
  else payload=[kind,ref(a.file,source),a.set||null,a.members||null,a.files||null,!!a.empty];
  result.set(id,signature(payload));
 }
 // Virtual appearances depend on both their base and their texture bytes.
 for(const binding of rows(textures.bindings)){
  if(!result.has(binding.of)||!binding.id||result.has(binding.id))continue;
  const files=textures.sets?.[binding.set]?.files||{};
  result.set(binding.id,signature(['texture',result.get(binding.of),binding.map,Object.fromEntries(Object.entries(files).map(([k,p])=>[k,blobs.get('app/'+p)||p]))]));
 }
 // Regional IDs are namespaced because some also exist in the BW library.
 for(const a of rows(regional.models)){
  if(a.id&&a.sprite)result.set('fr:'+a.id,signature(['regional',blobs.get('app/regional/'+a.sprite)||a.sprite,a.shiny?.map||null]));
 }
 const lapras=blobs.get('app/regional/lapras-riderless.png');
 if(lapras)result.set('fr:lapras-2d',signature(['regional',lapras]));
 return result;
}

export function recordChanges(previous,next,dates,day){
 for(const [id,value] of next){
  if(!previous.has(id)){
   if(!dates.has(id))dates.set(id,{added:day});
  }else if(previous.get(id)!==value){
   dates.set(id,{...dates.get(id),updated:day});
  }
 }
}

function snapshot(ref){
 const blobs=new Map();
 for(const line of git('ls-tree','-r','-z','--full-tree',ref,'--',...paths).split('\0')){
  const match=/^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(line);
  if(match)blobs.set(match[2],match[1]);
 }
 const read=(path,fallback)=>blobs.has(path)?JSON.parse(git('show',ref+':'+path)):fallback;
 return assetSnapshot({blobs,lib:read(LIB,{}),items:read(SRC+'items.json',[]),battle:read(SRC+'battle.json',{}),
  platforms:read(SRC+'platforms.json',{}),edits:read(SRC+'edits.json',{}),regional:read('app/regional/models.json',{}),textures:read('app/appearance/textures.json',{})});
}

export function generateCatalogActivity(now=Date.now()){
 if(git('rev-parse','--is-shallow-repository').trim()==='true'){
  // Pages uses a shallow checkout. Read-only fetch; no CI workflow/credential changes.
  git('fetch','--unshallow','--no-tags','origin');
 }
 const cutoff=new Date(now-WINDOW_DAYS*DAY).toISOString();
 const base=git('rev-list','--first-parent','--before='+cutoff,'-1','HEAD').trim();
 const revisions=git('log','--first-parent','--reverse','--since-as-filter='+cutoff,'--format=%H%x09%cI','HEAD','--',...paths).trim().split('\n').filter(Boolean);
 let previous=base?snapshot(base):null;
 const dates=new Map();
 // Existing IDs are remembered even if temporarily removed, so restoring one isn't a new asset.
 const seen=new Set(previous?.keys()||[]);
 for(const row of revisions){
  const [sha,time]=row.split('\t');
  const next=snapshot(sha),day=new Date(time).toISOString().slice(0,10);
  if(previous){
   const comparable=new Map(previous);
   for(const id of next.keys())if(!comparable.has(id)&&seen.has(id))comparable.set(id,next.get(id));
   recordChanges(comparable,next,dates,day);
  }
  for(const id of next.keys())seen.add(id);
  previous=next;
 }
 const current=snapshot('HEAD');
 return Object.fromEntries([...dates].filter(([id])=>current.has(id)).sort(([a],[b])=>a.localeCompare(b,'en')));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const lib=JSON.parse(fs.readFileSync(LIB,'utf8'));
 lib.activity=generateCatalogActivity();
 fs.writeFileSync(LIB,JSON.stringify(lib,null,1));
 console.log('Catalog activity: '+Object.keys(lib.activity).length+' recently changed assets');
}
