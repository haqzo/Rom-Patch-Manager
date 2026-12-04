/*
 * Dev mode (Haqzo & MaToRiuKo). Turn on with ?dev, off with ?dev=off. Loaded only when on.
 * - Library, categories, presets and publishing: dev-library.js (edits.json draft → GitHub).
 * - My items: private items kept in this browser (IndexedDB), never uploaded.
 * - Save the current changes as one item; add an item back to the changes.
 * - Packs (.rpmpack): share items as one file (Discord etc.), import them on another PC.
 * - Battle platform slot builder: a different model for each of the 34 slots.
 * Not secret: anyone can add ?dev. It only adds tools; nothing private is on the site.
 */
import { t } from './i18n.js';
import { checkModel } from './core/check.js';
import {inspectTextures,reconstructSameLayout,extractTextureBlock} from './core/nitro/texture-edit.js';
import { MEMBERS, PLATFORM_PATH, validMember } from './core/platforms.js';
import { platformName } from './battle-platforms.js';
import { initLibraryDev, gh, token, REPO, requireMaintainer, assertPublishHead } from './dev-library.js';

const DB = 'rpm-dev', STORE = 'items';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' }); if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });
}
const allItems = async () => (await tx('readonly', (s) => s.getAll())) || [];
const putItem = (it) => tx('readwrite', (s) => s.put(it));
const delItem = (id) => tx('readwrite', (s) => s.delete(id));

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

// Black/White platform slots (a/0/1/1 #0-33) and what kind of place each one is (see tools/model-pipeline/make-grounds.py)
const GROUND_FOR_SLOT = { 0: 'Light_Path', 1: 'Green_Grass', 2: 'Green_Grass', 3: 'Autumn_Grass', 4: 'Snowy_Grass', 5: 'Rocks_Brown', 6: 'Paved', 7: 'Cave_Pool', 8: 'Pale_Grass',
  9: 'Forest', 10: 'Forest', 11: 'Autumn_Grass', 12: 'Snowy_Grass', 13: 'Dirt_Path', 14: 'River', 15: 'Cave_Pool', 16: 'Light_Path', 17: 'Light_Path', 18: 'River', 19: 'Snow',
  20: 'Paved', 21: 'Rocks_Grey', 22: 'Ice', 23: 'Paved', 24: 'Wood', 25: 'Paved', 26: 'Paved', 27: 'Dirt_Path', 28: 'Forest', 29: 'Forest', 30: 'Autumn_Grass', 31: 'Snowy_Grass', 32: 'Green_Grass', 33: 'Paved' };

// ---- publish one of My items to the public library (items.json; the site rebuilds itself in ~2-3 minutes)
const BRANCH = 'main', COMMUNITY = 'library-src/community';
const ghToken = () => token.get();
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40) || 'item';
const MAGIC_EXT = { BMD0: 'nsbmd', BCA0: 'nsbca', BTX0: 'nsbtx' };
const magicOf = (u8) => String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);

export function validateItemPublication(it, form, lib, source, rom) {
  if (!form.name || !form.by || !form.permission || form.name.length > 100 || form.by.length > 100 ||
      form.desc.length > 400 || /[<>\p{Cc}\p{Cf}]/u.test(form.name + form.by + form.desc))
    throw new Error('Review the creator, redistribution permission and plain-text metadata.');
  if (!it?.writes?.length || it.writes.length > 64) throw new Error('This item needs 1–64 Nitro files.');
  const known = lib.items.filter(item => item.cat === form.cat).flatMap(item => item.writes);
  const sceneDestinations = new Map(lib.battle.slots.flatMap(slot => [[slot.model, 'BMD0'], ...(slot.anim == null ? [] : [[slot.anim, 'BCA0']])]));
  const seen = new Set();
  for (const w of it.writes) {
    const data = new Uint8Array(w.data), magic = magicOf(data);
    const key = `${w.path}#${w.member}`;
    const allowed = form.cat === 'scene' ? w.path === 'a/0/1/1' && sceneDestinations.get(w.member) === magic
      : known.some(target => target.path === w.path && target.member === w.member &&
        target.file.endsWith('.' + MAGIC_EXT[magic]));
    if (!allowed || seen.has(key) || !MAGIC_EXT[magic] || data.length < 20 || data.length > 16 * 1024 * 1024 ||
        new DataView(data.buffer).getUint32(8, true) !== data.length)
      throw new Error(`Invalid file or unsupported catalog destination: ${key}`);
    seen.add(key);
    if (magic === 'BMD0' && checkModel(data).errors.length) throw new Error('The model failed structural validation.');
    if (source) {
      let current;
      try { current = rom.readMember(source.bytes, source.R, w.path, w.member); } catch { /* unavailable */ }
      if (current && rom.bytesEqual(current, data)) throw new Error('This file matches data in the currently loaded ROM.');
    }
  }
  if (form.cat === 'scene' && (it.writes.length > 2 || it.writes.filter(w => magicOf(new Uint8Array(w.data)) === 'BMD0').length !== 1))
    throw new Error('Select one scene model and at most one animation.');
}

/** One commit with the files + the updated items.json. */
export async function publishItem(it, form, onStep, lib, source, rom) {
  validateItemPublication(it, form, lib, source, rom);
  const id = `${form.cat === 'scene' ? 'bg' : form.cat}-${slug(form.name)}-${Date.now().toString(36).slice(-4)}`;
  const dir = `dev/${id}`;
  // unique files
  const files = [];
  const fileOf = (data) => { const u = new Uint8Array(data); let f = files.find((x) => x.data.length === u.length && x.data.every((v, i) => v === u[i])); if (!f) { f = { data: u, name: `${dir}/${files.length}.${MAGIC_EXT[magicOf(u)]}` }; files.push(f); } return f.name; };
  const name = { en: form.name }, desc = form.desc ? { en: form.desc } : undefined;
  let def;
  if (form.cat === 'scene') {
    const m = it.writes.find((w) => magicOf(new Uint8Array(w.data)) === 'BMD0'), a = it.writes.find((w) => magicOf(new Uint8Array(w.data)) === 'BCA0');
    if (!m) throw new Error('This item has no model (.nsbmd) for a battle background.');
    def = { scene: true, id, name, by: form.by, model: fileOf(m.data), ...(a ? { anim: fileOf(a.data) } : { modelOnly: true }) };
  } else {
    const writes = it.writes.map((w) => ({ path: w.path, member: w.member, file: fileOf(w.data) }));
    const vm = writes.find((w) => w.file.endsWith('.nsbmd')), va = writes.find((w) => w.file.endsWith('.nsbca'));
    def = { id, cat: form.cat, name, by: form.by, ...(desc ? { desc } : {}), writes, ...(vm ? { view: { model: vm.file, kind: 'object', ...(form.cat === 'fly' && va ? { anim: va.file } : {}) } } : {}) };
  }
  await requireMaintainer();
  onStep('Reading the library…');
  const ref = await gh(`git/ref/heads/${BRANCH}`);
  const head = await gh(`git/commits/${ref.object.sha}`);
  const cur = await gh(`contents/${COMMUNITY}/items.json?ref=${ref.object.sha}`);
  const defs = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(cur.content.replace(/\n/g, '')), (c) => c.charCodeAt(0))));
  if (defs.some(existing => existing.id === id)) throw new Error('An existing catalog item uses that ID. Retry with a new name.');
  defs.push(def);
  await assertPublishHead(BRANCH, ref.object.sha);
  onStep(`Uploading ${files.length} file(s)…`);
  const tree = [];
  for (const f of files) { const bl = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: b64(f.data), encoding: 'base64' }) }); tree.push({ path: `${COMMUNITY}/${f.name}`, mode: '100644', type: 'blob', sha: bl.sha }); }
  const json = JSON.stringify(defs, null, 2) + '\n';
  const jb = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: json, encoding: 'utf-8' }) });
  tree.push({ path: `${COMMUNITY}/items.json`, mode: '100644', type: 'blob', sha: jb.sha });
  onStep('Committing…');
  const t = await gh('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
  const c = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message: `Library: ${form.name} by ${form.by} (published from dev mode)`, tree: t.sha, parents: [ref.object.sha] }) });
  await assertPublishHead(BRANCH, ref.object.sha);
  await gh(`git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
  return { id, commit: c.sha };
}

function packsPanel(D,esc){
  const reg=D.packs.reg, sets=Object.entries(reg?.sets||{}), bindings=reg?.bindings||[];
  const usesOf=(id)=>bindings.filter(b=>b.set===id).map(b=>b.id);
  const setRows=sets.length?sets.map(([id,s])=>{const uses=usesOf(id);return `<li><b>${esc(id)}</b> <span class="muted small">${Object.keys(s.files||{}).length} PNG · ${uses.length?'used by '+esc(uses.join(', ')):'not bound'}</span></li>`;}).join(''):'<li class="muted">No sets yet.</li>';
  const bindRows=bindings.length?bindings.map(b=>`<li><b>${esc(b.id)}</b> <span class="muted small">${esc(b.of)} · ${esc(Object.entries(b.map||{}).map(([k,v])=>k+' ← '+v).join(', '))}</span></li>`).join(''):'<li class="muted">No bindings yet.</li>';
  const reuse=sets.find(([id])=>id===D.packs.setId);
  return `<details class="panel"><summary><h2>PNG texture packs <span class="pill info">reusable</span></h2></summary>
    <p class="fine">One set of PNGs re-tints every model that carries the same texture names, so a set is stored once and bound to as many models as it applies to. Geometry and the eye textures are never touched; colours are quantised to the DS 5-bit grid (≤7/255 per channel).</p>
    <p class="muted small" style="margin:0">Sets</p><ul class="devlist">${setRows}</ul>
    <p class="muted small" style="margin:0">Bindings</p><ul class="devlist">${bindRows}</ul>
    <hr>
    <label class="field"><span>Set</span><select id="pkSet"><option value="">New set — pick 3 PNGs</option>${sets.map(([id])=>`<option value="${esc(id)}" ${D.packs.setId===id?'selected':''}>Reuse ${esc(id)}</option>`).join('')}</select></label>
    <label class="field"><span>Apply to</span><select id="pkTarget"><option value="">— choose an entry —</option>${(D.packs.targets||[]).map(([v,l])=>`<option value="${esc(v)}" ${D.packs.target===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
    ${reuse?`<p class="muted small" style="margin:0">Reusing <b>${esc(reuse[0])}</b>: ${esc(Object.keys(reuse[1].files||{}).join(', '))} — no upload needed.</p>`
      :`<div class="row"><button class="secondary" id="pkPick">Choose PNGs (st1 / st2 / st3)</button><span class="muted small" id="pkFiles">${D.packs.files.st1?`st1 ${esc(D.packs.files.st1.name)}, st2 ${esc(D.packs.files.st2?.name||'—')}, st3 ${esc(D.packs.files.st3?.name||'—')}`:'No PNGs yet'}</span></div>`}
    ${D.packs.textures?`<p class="muted small" style="margin:0">Textures in this model: ${D.packs.textures.map(x=>esc(x.name)+' '+x.width+'×'+x.height+' fmt'+x.format).join(' · ')}</p>`:''}
    <div class="row">${['st1','st2','st3'].map(k=>`<label class="field" style="flex:1"><span>${k} → texture</span><select id="pkMap-${k}">${(D.packs.textures||[]).map(x=>`<option value="${esc(x.name)}" ${D.packs.map[k]===x.name?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`).join('')}</div>
    <label class="field"><span>Name on the card</span><input id="pkName" maxlength="24" value="${esc(D.packs.name)}"></label>
    <div class="row"><button class="primary" id="pkTest" ${D.packs.target&&(reuse||D.packs.files.st1)?'':'disabled'}>Verify</button><button class="secondary" id="pkAdd" ${D.packs.result?'':'disabled'}>Add to this session</button></div>
    <p class="${D.packs.result?'ok':'muted'} small" style="margin:0" id="pkMsg">${esc(D.packs.msg||'Verify checks every texture name, size and format before anything is registered.')}</p>
    <div class="row"><button class="ghost" id="pkExport" ${sets.length?'':'disabled'}>Export textures.json</button></div>
  </details>`;
}
function wirePacksPanel(D,C,platform,renderPanel,toast,$){
  const PK=D.packs, TP=C.texturePacks;
  if(!TP)return;
  const decode=async(file)=>{const bmp=await createImageBitmap(file);const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bmp,0,0);bmp.close?.();const d=g.getImageData(0,0,c.width,c.height);return {width:d.width,height:d.height,rgba:d.data};};
  const modelOf=async()=>{
    const [kind,id]=String(PK.target||'').split(':');
    const it=kind==='item'?C.S.lib.items.find(x=>x.id===id):null;
    const sc=kind==='scene'?C.S.lib.battle.scenes.find(x=>x.id===id):null;
    const name=it?(it.view?.model||it.writes?.find(w=>/\.nsbmd$/i.test(w.file))?.file):sc?.model;
    return name?{name,bytes:await C.loadFile(name)}:null;
  };
  const loadTextures=async()=>{
    PK.textures=null;PK.map={};PK.result=null;PK.msg='';
    if(!PK.target)return;
    try{
      const m=await modelOf(); if(!m)throw Error('That entry has no model.');
      PK.model=m;
      const layout=TP.inspect(m.bytes);
      PK.textures=layout.textures;
      for(const k of ['st1','st2','st3']){
        const hit=layout.textures.filter(x=>new RegExp('^'+k+'(?![0-9])','i').test(x.name)).sort((a,b)=>a.name.length-b.name.length)[0];
        if(hit)PK.map[k]=hit.name;
      }
    }catch(e){PK.msg=e.message||String(e);toast(PK.msg,'bad');}
  };
  const setImages=async()=>{
    const textures=[];
    const set=PK.setId?PK.reg?.sets?.[PK.setId]:null;
    for(const k of ['st1','st2','st3']){
      const name=PK.map[k];
      if(!name)throw Error('Pick a texture for '+k+'.');
      if(set){
        const url=set.files?.[k];
        if(!url)throw Error(`Set ${PK.setId} has no ${k}.png`);
        textures.push({name,...await TP.image(url)});
      }else{
        const file=PK.files[k];
        if(!file)throw Error('Need a PNG for '+k+'.');
        textures.push({name,...await decode(file)});
      }
    }
    return textures;
  };
  if($('pkSet'))$('pkSet').onchange=()=>{PK.setId=$('pkSet').value;PK.result=null;PK.msg='';renderPanel();};
  if($('pkTarget'))$('pkTarget').onchange=async()=>{PK.target=$('pkTarget').value;await loadTextures();renderPanel();};
  for(const k of ['st1','st2','st3'])if($('pkMap-'+k))$('pkMap-'+k).onchange=()=>{PK.map[k]=$('pkMap-'+k).value;PK.result=null;};
  if($('pkName'))$('pkName').oninput=()=>{PK.name=$('pkName').value;};
  if($('pkPick'))$('pkPick').onclick=async()=>{
    const files=await platform.pickFiles({accept:'image/png',multiple:true});
    if(!files?.length)return;
    for(const f of files){const m=/^st([123])(\D|$)/i.exec(f.name.replace(/\.[a-z0-9]+$/i,''));if(m)PK.files['st'+m[1]]=f;}
    PK.result=null;PK.msg='';
    if(!PK.textures&&PK.target)await loadTextures();
    renderPanel();
  };
  if($('pkTest'))$('pkTest').onclick=async()=>{
    try{
      if(!PK.model)throw Error('Choose a target first.');
      const textures=await setImages();
      const out=TP.apply(PK.model.bytes,textures);
      PK.result={out,textures};
      PK.msg=`OK · ${textures.length} textures replaced · model stays ${out.length} B · ready to add.`;
      toast('Texture pack verified.','ok');
    }catch(e){PK.result=null;PK.msg=e.message||String(e);toast(PK.msg,'bad');}
    renderPanel();
  };
  if($('pkAdd'))$('pkAdd').onclick=async()=>{
    try{
      if(!PK.result)throw Error('Verify first.');
      const reg=PK.reg||{sets:{},bindings:[]};
      const baseId=String(PK.target).split(':')[1];
      if((reg.bindings||[]).some(b=>b.of===baseId&&b.set===PK.setId&&PK.setId))throw Error('That set is already bound to this entry.');
      const n=(reg.bindings||[]).length+1;
      let label=PK.name||'Shiny';
      if((reg.bindings||[]).some(b=>b.name?.en===label))label=`${label}·${baseId.split('-').pop()}`;
      let setId=PK.setId, setDef=reg.sets?.[setId], uploads={};
      if(!setId){
        setId='set-'+n; setDef={id:setId,name:{en:setId,zh:setId,es:setId},files:{}};
        for(const k of ['st1','st2','st3']){const url=`appearance/textures/${setId}/${k}.png`;setDef.files[k]=url;uploads[url]=PK.files[k];}
      }
      const binding={id:`${baseId}-pack${n}`,of:baseId,set:setId,map:Object.fromEntries(Object.entries(PK.map).map(([k,v])=>[v,k])),name:{en:label,zh:label,es:label}};
      await TP.register(binding,setDef,uploads);
      PK.reg=await TP.registry();PK.result=null;
      PK.files={};
      PK.msg=`Added ${binding.id} → ${setId}. Shapes now include it; export textures.json to keep it after a reload.`;
      toast('Texture pack added to this session.','ok');
    }catch(e){PK.msg=e.message||String(e);toast(PK.msg,'bad');}
    renderPanel();
  };
  if($('pkExport'))$('pkExport').onclick=async()=>{
    try{const reg=await TP.registry();await C.saveBytes('textures.json',new TextEncoder().encode(JSON.stringify(reg,null,2)+'\n'),'json');}
    catch(e){toast(e.message||String(e),'bad');}
  };
}
function texturePanel(D,esc){
 return `<details class="panel" ${D.texture.base?'open':''}><summary><h2>Texture inspector (owner-test)</h2></summary><p class="fine">Compare creator-owned NSBMD assets. Matching layout and geometry are required. No ROMs or publishing.</p><div class="row"><button class="secondary" id="txBase">Choose base NSBMD</button><button class="secondary" id="txVariant">Choose alternate NSBMD</button><button class="ghost" id="txClear">Clear</button></div>${D.texture.base?`<p>${esc(D.texture.base.name)}</p><ul>${D.texture.base.info.textures.map(t=>`<li>${esc(t.name)} · ${t.width}×${t.height} · format ${t.format}</li>`).join('')}</ul>`:''}${D.texture.variant?`<p>Alternate: ${esc(D.texture.variant.name)}</p>`:''}${D.texture.result?`<p class="${D.texture.result.ok?'ok':'warn'}">${esc(D.texture.result.message)}</p>`:''}<div class="row"><button class="primary" id="txCompare" ${D.texture.base&&D.texture.variant?'':'disabled'}>Compare texture variant</button><button class="ghost" id="txPreview" ${D.texture.result?.ok?'':'disabled'}>Preview result</button><button class="ghost" id="txSave" ${D.texture.result?.ok?'':'disabled'}>Export texture block</button></div></details>`;
}
function wireTexturePanel(D,C,platform,renderPanel,toast,$){
 const take=async key=>{
   const [f]=await platform.pickFiles({accept:'.nsbmd'});if(!f)return;
   try{if(f.size>2*1024*1024)throw Error('Model exceeds 2 MiB.');const bytes=new Uint8Array(await f.arrayBuffer());D.texture[key]={name:f.name,bytes,info:inspectTextures(bytes)};D.texture.result=null;renderPanel();}catch(e){toast(e.message,'bad');}
 };
 $('txBase').onclick=()=>take('base');
 $('txVariant').onclick=()=>take('variant');
 $('txClear').onclick=()=>{D.texture={base:null,variant:null,result:null};renderPanel();};
 $('txCompare').onclick=()=>{try{const bytes=reconstructSameLayout(D.texture.base.bytes,D.texture.variant.bytes),block=extractTextureBlock(D.texture.base.bytes,bytes);D.texture.result={ok:true,bytes,block,message:`Exact reconstruction: geometry and texture layout unchanged. Texture block ${block.length} bytes.`};}catch(e){D.texture.result={ok:false,message:'Separate model or unsupported layout: '+e.message};}renderPanel();};
 $('txPreview').onclick=()=>{if(D.texture.result?.ok)C.openViewer({title:D.texture.variant.name,model:D.texture.result.bytes,anim:null,kind:'object',original:{model:D.texture.base.bytes,anim:null},fileBase:'texture-variant'});};
 $('txSave').onclick=async()=>{if(D.texture.result?.ok)await C.saveBytes('rpm-texture-variant.tex0',D.texture.result.block,'tex0');};
}
export function initDev(C) {
  const { S, esc, icon, toast, renderPanel, refreshChanges, platform, rom, mb, dropTarget, readDropped } = C;
  const D = { items: [], sel: new Set(), plat: { files: [], map: {} }, pub: null, pubMsg: '', texture:{base:null,variant:null,result:null}, packs:{reg:null,target:'',setId:'',files:{},map:{},result:null,name:'Shiny',msg:'',textures:null,targets:[]} };
  const LD = initLibraryDev(C);
  const load = async () => { D.items = (await allItems()).sort((a, b) => b.created - a.created); };

  async function saveChanges() {
    if (S.changes.some(c => c.item?.id === 'fly-no-effects' || c.kind==='effect')) { toast('ROM-derived Fly changes cannot be saved or published as creator assets.', 'warn'); return; }
    if (S.changes.some(c => c.assignment === 'stock' && c.writes.length)) { toast(t('bpDevStockPack'), 'warn'); return; }
    const writes = S.changes.flatMap((c) => c.writes);
    if (!writes.length) { toast('Nothing in Your changes to save.', 'warn'); return; }
    const name = prompt('Name for this item:', S.changes.map((c) => C.changeTitle(c)).join(' + ').slice(0, 80));
    if (!name) return;
    await putItem({ id: 'my-' + Date.now().toString(36), name, by: 'Haqzo', created: Date.now(), writes: writes.map((w) => ({ path: w.path, member: w.member ?? null, data: w.data })) });
    await load(); toast('Saved to My items.', 'ok'); renderPanel();
  }
  async function addToChanges(it) {
    S.picks.custom.push({ id: Date.now().toString(36), name: it.name, sub: `My item · ${C.nFiles(it.writes.length)}`, writes: it.writes.map((w) => ({ ...w, data: new Uint8Array(w.data) })) });
    await refreshChanges(); toast('Added to Your changes.', 'ok');
  }
  async function exportPack(items) {
    if (!items.length) return;
    const pack = { format: 'rpmpack', version: 1, made: new Date().toISOString(), items: items.map((it) => ({ name: it.name, by: it.by, writes: it.writes.map((w) => ({ path: w.path, member: w.member, data: b64(new Uint8Array(w.data)) })) })) };
    const bytes = new TextEncoder().encode(JSON.stringify(pack));
    const base = items.length === 1 ? items[0].name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'item' : `${items.length}-items`;
    await C.saveBytes(`${base}.rpmpack`, bytes, 'rpmpack');
  }
  async function importPack(file) {
    try {
      const pack = JSON.parse(await file.text());
      if (pack.format !== 'rpmpack') throw new Error('Not a .rpmpack file.');
      for (const it of pack.items) await putItem({ id: 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: it.name, by: it.by || '?', created: Date.now(), writes: it.writes.map((w) => ({ path: w.path, member: w.member, data: unb64(w.data) })) });
      await load(); toast(`Imported ${pack.items.length} item(s).`, 'ok'); renderPanel();
    } catch (e) { toast(`Pack error: ${e.message || e}`, 'bad'); }
  }

  function platWrites() {
    return Object.entries(D.plat.map).filter(([m, f]) => validMember(+m) && f !== '').map(([m, f]) => ({ path: PLATFORM_PATH, member: +m, data: D.plat.files[+f].bytes }));
  }
  function guessPlat() {
    D.plat.map = {};
    for (const m of MEMBERS) {
      const want = GROUND_FOR_SLOT[m].toLowerCase();
      const i = D.plat.files.findIndex((f) => f.name.toLowerCase().replace(/\.nsbmd$/, '').endsWith(want));
      D.plat.map[m] = i >= 0 ? String(i) : (D.plat.files.length === 1 ? '0' : '');
    }
  }

  function render(head, body) {
    D.packs.targets = [
      ...S.lib.items.filter((x) => !x.virtualOf).map((x) => ['item:' + x.id, `${x.cat} · ${x.name?.en || x.id}`]),
      ...S.lib.battle.scenes.filter((x) => !x.virtualOf).map((x) => ['scene:' + x.id, `scene · ${x.name?.en || x.id}`]),
    ];
    const openPanels = new Set([...body.querySelectorAll('.dev > details[open] > summary')].map(summary => summary.textContent.trim()));
    head.innerHTML = `<div><h2>Dev tools <span class="pill info">DEV</span></h2><p>Manage the library, categories and presets, then publish. Drafts stay in this browser until you publish. Close the tools from About.</p></div>`;
    const sizeOf = (it) => it.writes.reduce((a, w) => a + w.data.byteLength, 0);
    const pf = D.plat.files, used = platWrites();
    body.innerHTML = `<div class="dev">${LD.sections()}${packsPanel(D,esc)}${texturePanel(D,esc)}
      <details class="panel"><summary><h2>My items &amp; packs</h2></summary>
        <div class="row"><button class="primary" id="dvSave" ${S.changes.length ? '' : 'disabled'}>Save current changes as an item</button>
          <button class="secondary" id="dvImport">Import .rpmpack</button>
          <button class="ghost" id="dvExport" ${D.sel.size ? '' : 'disabled'}>Export selected as pack (${D.sel.size})</button></div>
        ${D.items.length ? `<ul class="devlist">${D.items.map((it) => `<li><label><input type="checkbox" data-sel="${esc(it.id)}" ${D.sel.has(it.id) ? 'checked' : ''}> <b>${esc(it.name)}</b></label>
          <span class="muted small">${esc(it.by)} · ${it.writes.length} files · ${mb(sizeOf(it))} · ${esc([...new Set(it.writes.map((w) => w.path))].join(', '))}</span>
          <span class="row"><button class="secondary small" data-add="${esc(it.id)}">Add to changes</button><button class="ghost small" data-pack="${esc(it.id)}">Pack</button><button class="secondary small" data-pub="${esc(it.id)}">Publish</button><button class="ghost small" data-del="${esc(it.id)}">Delete</button></span></li>`).join('')}</ul>`
          : '<p class="muted">Nothing saved yet. Pick things (library, Your files, template backgrounds…), then “Save current changes”.</p>'}
        <p class="muted small">Press <b>Publish</b> on one of My items to put it straight into the public library (sign in under <b>Publish</b> above first).</p>
        ${D.pub ? (() => { const it = D.items.find((x) => x.id === D.pub); const cats = [['surf', 'Surf'], ['fly', 'Fly (complete set)'], ['scene', 'Battle background (model + animation)'], ['platforms', 'Battle platforms'], ['hmbg', 'TM / HM / Fly backgrounds'], ['title', 'Title screen'], ['world', 'Overworld']];
          const guess = it.writes.some((w) => w.path === 'a/0/7/5') ? 'surf' : it.writes.some((w) => w.path === 'a/1/1/5') ? 'fly' : it.writes.some((w) => w.path === 'a/0/1/1' && w.member >= 34) ? 'scene' : it.writes.some((w) => w.path === 'a/0/1/1') ? 'platforms' : it.writes.some((w) => w.path === 'a/1/6/0') ? 'title' : 'surf';
          return `<div class="pubform"><b>Publish “${esc(it.name)}”</b>
          <div class="row"><label class="field" style="flex:1"><span>Name</span><input id="pbName" value="${esc(it.name)}"></label><label class="field"><span>By</span><input id="pbBy" value="${esc(it.by || '')}"></label></div>
          <label class="field"><span>Category</span><select id="pbCat">${cats.map(([v, l]) => `<option value="${v}" ${v === guess ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          <label class="field"><span>Description (optional)</span><input id="pbDesc" maxlength="400"></label>
          <p class="muted small" style="margin:0">Files: ${esc([...new Set(it.writes.map((w) => `${w.path} #${w.member ?? 'all'}`))].slice(0, 6).join(', '))}${it.writes.length > 6 ? ' …' : ''}. For a battle background the model goes on the battle types people pick; the slots in the item don't matter.</p>
          <label><input id="pbPermission" type="checkbox"> I reviewed the creator attribution and have permission to publish these files.</label><div class="row"><button class="primary" id="pbGo" ${ghToken() ? '' : 'disabled'}>Publish for everyone</button><button class="ghost" id="pbCancel">Cancel</button><span class="muted small" id="pbMsg">${esc(D.pubMsg)}</span></div></div>`; })() : (D.pubMsg ? `<p class="small">${D.pubMsg}</p>` : '')}
      </details>
      <details class="panel"><summary><h2>${esc(t('bpDevBuilder'))}</h2></summary>
        <p class="muted small" style="margin:0">${esc(t('bpDevBuilderHint'))}</p>
        <div class="drop" id="dvPlatDrop" tabindex="0" role="button">${icon('upload', 'cart')}<b>Drop platform models</b><p>.nsbmd</p></div>
        ${pf.length ? `<ul class="filelist">${pf.map((f) => `<li><div><div>${esc(f.name)}</div><div class="kind">${(f.bytes.length / 1024).toFixed(1)} KB${f.fixed ? ' · counts fixed' : ''}</div>${(f.errors || []).map((e) => `<div class="err">${esc(e.code)} ${esc(e.detail || '')}</div>`).join('')}</div></li>`).join('')}</ul>
        <div class="platgrid">${MEMBERS.map(m => `<label><span>#${m} ${esc(platformName(S.lib, m))}</span><select data-slot="${m}"><option value="">— keep —</option>${pf.map((f, i) => `<option value="${i}" ${D.plat.map[m] === String(i) ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="row"><button class="primary" id="dvPlatAdd" ${used.length && !pf.some((f) => f.errors?.length) ? '' : 'disabled'}>Add to changes (${used.length} slots)</button><button class="ghost" id="dvPlatClear">Clear</button></div>` : ''}
      </details></div>`;
    for (const summary of body.querySelectorAll('.dev > details > summary'))
      if (openPanels.has(summary.textContent.trim())) summary.parentElement.open = true;
    LD.wire(body);
    wirePacksPanel(D,C,platform,renderPanel,toast,$);
    wireTexturePanel(D,C,platform,renderPanel,toast,$);
    $('dvSave').onclick = saveChanges;
    $('dvImport').onclick = async () => { const [f] = await platform.pickFiles({ accept: '.rpmpack,application/json' }); if (f) importPack(f); };
    $('dvExport').onclick = () => exportPack(D.items.filter((x) => D.sel.has(x.id)));
    for (const c of body.querySelectorAll('[data-sel]')) c.onchange = () => { c.checked ? D.sel.add(c.dataset.sel) : D.sel.delete(c.dataset.sel); renderPanel(); };
    for (const b of body.querySelectorAll('[data-add]')) b.onclick = () => addToChanges(D.items.find((x) => x.id === b.dataset.add));
    for (const b of body.querySelectorAll('[data-pack]')) b.onclick = () => exportPack([D.items.find((x) => x.id === b.dataset.pack)]);
    for (const b of body.querySelectorAll('[data-del]')) b.onclick = async () => { const it = D.items.find((x) => x.id === b.dataset.del); if (!confirm(`Delete “${it.name}” from My items?`)) return; await delItem(it.id); D.sel.delete(it.id); await load(); renderPanel(); };
    for (const b of body.querySelectorAll('[data-pub]')) b.onclick = () => { D.pub = b.dataset.pub; D.pubMsg = ''; renderPanel(); const f = $('pbName'); f?.closest('details')?.setAttribute('open', ''); f?.scrollIntoView({ block: 'center' }); };
    if ($('pbCancel')) $('pbCancel').onclick = () => { D.pub = null; D.pubMsg = ''; renderPanel(); };
    if ($('pbGo')) $('pbGo').onclick = async () => {
      const form = { name: $('pbName').value.trim(), by: $('pbBy').value.trim(), permission: $('pbPermission').checked, cat: $('pbCat').value, desc: $('pbDesc').value.trim() };
      if (!form.name) { toast('Give it a name.', 'warn'); return; }
      const it = D.items.find((x) => x.id === D.pub);
      try { validateItemPublication(it, form, S.lib, S.rom, rom); }
      catch (error) { toast(error.message, 'bad'); return; }
      if (!confirm(`Publish “${form.name}” by ${form.by} to the public library? Everyone will see it in about 2–3 minutes.`)) return;
      $('pbGo').disabled = true;
      try {
        const r = await publishItem(it, form, (m) => { const el = $('pbMsg'); if (el) el.textContent = m; }, S.lib, S.rom, rom);
        D.pub = null; D.pubMsg = `✅ Published “${esc(form.name)}”. It shows up for everyone in about 2–3 minutes (then reload). <a href="https://github.com/${REPO}/actions" target="_blank" rel="noopener">Watch the build</a>`;
        toast('Published!', 'ok'); renderPanel();
      } catch (e) { const el = $('pbMsg'); if (el) el.textContent = e.message || String(e); toast(`Publish failed: ${e.message || e}`, 'bad'); if ($('pbGo')) $('pbGo').disabled = false; }
    };
    const pd = $('dvPlatDrop');
    const take = async (files) => { const got = (await readDropped(files)).filter((f) => f.magic === 'BMD0'); if (!got.length) { toast('No .nsbmd models in that drop.', 'warn'); return; } D.plat.files = got; guessPlat(); renderPanel(); };
    pd.onclick = async () => take(await platform.pickFiles({ accept: '.nsbmd', multiple: true }));
    dropTarget(pd, take);
    for (const s of body.querySelectorAll('[data-slot]')) s.onchange = () => { D.plat.map[s.dataset.slot] = s.value; renderPanel(); };
    if ($('dvPlatAdd')) $('dvPlatAdd').onclick = async () => {
      const w = platWrites();
      S.picks.custom.push({ id: Date.now().toString(36), name: `Platforms per slot (${new Set(Object.values(D.plat.map).filter(Boolean)).size} models)`, sub: `a/0/1/1 · ${w.length} slots`, writes: w });
      await refreshChanges(); toast('Added to Your changes.', 'ok');
    };
    if ($('dvPlatClear')) $('dvPlatClear').onclick = () => { D.plat = { files: [], map: {} }; renderPanel(); };
  }
  const $ = (id) => document.getElementById(id);
  load().then(() => { if (S.tab === 'dev') renderPanel(); });
  C.texturePacks?.registry?.().then((reg) => { D.packs.reg = reg; if (S.tab === 'dev') renderPanel(); }).catch(() => {});
  return { render, decorate: LD.decorate, draftFile: LD.draftFile, thumbUrl: LD.thumbUrl, onLibrary: LD.onLibrary, previewing: LD.previewing };
}
