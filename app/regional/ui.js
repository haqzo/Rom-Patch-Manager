import { categoryButtons } from '../category-nav.js';
import { labels as discoveryLabels, densityControl, overviewHtml, badges, activityMetadata, activityStatus } from '../catalog-discovery.js';
import { chooseExportName } from '../export-name.js';
import * as C from './core.js';
import * as rom from '../core/rom.js';
import {tr,localized} from './strings.js';
import {authorName} from '../i18n.js';
import {buildPaletteLossy,waterReport,paletteCss,applyShinyMap} from './palette.js';
const META_URL=new URL('./profiles.json',import.meta.url),LAPRAS_URL=new URL('./lapras-riderless.png',import.meta.url),RIDER_URL=new URL('./rider-preview.png',import.meta.url),RIDER_ONLY_URL=new URL('./rider-only.png',import.meta.url),MODELS_URL=new URL('./models.json',import.meta.url);
const RIDER_ONLY_ID='rpm.regional.riderOnly';
const SHINY_ID='rpm.regional.shiny';
const shinyState=()=>{try{const raw=localStorage.getItem(SHINY_ID);const parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed==='object'?parsed:{};}catch{return {};}};
const shinyOn=id=>!!shinyState()[id];
const setShiny=(id,on)=>{try{const state=shinyState();if(on)state[id]=1;else delete state[id];localStorage.setItem(SHINY_ID,JSON.stringify(state));}catch{/* Private mode: the choice simply stays per-session. */}};
const readFlag=key=>{try{return localStorage.getItem(key)==='1';}catch{return false;}};
const writeFlag=(key,on)=>{try{if(on)localStorage.setItem(key,'1');else localStorage.removeItem(key);}catch{/* Private mode: the toggle simply stays per-session. */}};
const LABEL_KEYS={bw:'libBw',platinum:'libPlatinum',hgss:'libHgss',firered:'libFirered',emerald:'libEmerald'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FLY_ID='fly-no-effects';
const flyItem=()=>({id:FLY_ID,cat:'fly',name:localized('fly'),desc:localized('flyDesc'),by:'Haqzo & MaToRiuKo',view:{kind:'object'},writes:[]});
async function readPng(source) {
  const blob = source instanceof Blob ? source : await (await fetch(source)).blob();
  C.requireThat(blob.size < 2 * 1024 * 1024, 'PNG too large');
  C.checkSpritePngHeader(new Uint8Array(await blob.slice(0, 24).arrayBuffer()));
  const image = await createImageBitmap(blob);
  try {
    C.requireThat(image.width === 64 && image.height === 96, 'Expected transparent 64 × 96 PNG');
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 96;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, 64, 96).data;
  } finally { image.close(); }
}
function drawSprite(canvas,indices,palette){canvas.width=64;canvas.height=96;const ctx=canvas.getContext('2d'),im=ctx.createImageData(64,96);for(let i=0;i<indices.length;i++)if(indices[i]){im.data.set([...palette[indices[i]],255],i*4);}ctx.putImageData(im,0,0);}
// Rider sheet is a composition aid only. Alpha 0 is skipped; red guide lines are kept on purpose so cell edges stay visible.
function overlayRider(canvas,rgba,keyWhite){if(!rgba)return;const ctx=canvas.getContext('2d',{willReadFrequently:true}),im=ctx.getImageData(0,0,64,96),d=im.data;for(let i=0;i<d.length;i+=4){const a=rgba[i+3];if(!a)continue;const r=rgba[i],g=rgba[i+1],b=rgba[i+2];if(keyWhite&&r>250&&g>250&&b>250)continue;d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=255;}ctx.putImageData(im,0,0);}
export function initRegional(ctx){
  const {S,getLang,L,renderBW,clearBW,openFile,loadFile,saveBytes,openViewer,toast,checkModel}=ctx;
  const t=k=>tr(k,getLang()),label=f=>tr(LABEL_KEYS[f]||f,getLang());let family='bw',src=null,info=null,sourceName='',failure='',selection=null,tab='surf',query='',creator='',activity='',locked=false,operation=0,metaPromise=null,rgbaPromise=null,riderRgba=null,riderKeyWhite=false,showRider=readFlag(RIDER_ONLY_ID),catalog=[],catalogPromise=null;
  const laprasItem = () => ({ id: 'lapras-2d', name: localized('lapras'), by: 'Haqzo', image: LAPRAS_URL.href });
  const activeFR=()=>C.libraryMode(family)==='experimental';
  const flyPictures=new WeakMap();
  // Shiny is a palette swap, so a card only needs its own index map plus the swapped 15 colours.
  const sheetCache=new Map();
  const sheetFor=item=>{let pending=sheetCache.get(item.id);if(!pending){pending=readPng(item.source).then(rgba=>buildPaletteLossy(rgba)).catch(error=>{sheetCache.delete(item.id);throw error;});sheetCache.set(item.id,pending);}return pending;};
  const shinyPalette=(palette,item)=>applyShinyMap(palette,(item&&item.shiny)||[]);
  async function paintShinyThumbs(entries){
    for(const card of pane.querySelectorAll('.regional-card[data-shiny="1"]')){
      const item=entries.find(x=>x.id===card.dataset.id),img=card.querySelector('.thumb img.sprite');
      if(!item?.shiny||!img)continue;
      try{
        const sheet=await sheetFor(item);
        if(!card.isConnected)continue;
        const canvas=document.createElement('canvas');
        drawSprite(canvas,sheet.indices,shinyPalette(sheet.palette,item));
        img.src=canvas.toDataURL('image/png');
      }catch{/* Fall back to the stock colours rather than blocking the list. */}
    }
  }
  const meta=()=>metaPromise??=(fetch(META_URL).then(r=>{if(!r.ok)throw Error('Missing regional profiles');return r.json();}).catch(e=>{metaPromise=null;throw e;}));
  const lapras=()=>rgbaPromise??=readPng(LAPRAS_URL).catch(error=>{rgbaPromise=null;throw error;});
  const models=()=>catalogPromise??=fetch(MODELS_URL).then(r=>{if(!r.ok)throw Error('Missing regional models');return r.json();}).then(json=>{
    catalog=(json.models||[]).map(m=>{const url=new URL('./'+m.sprite,MODELS_URL);return {id:m.id,name:m.name,by:m.by||'MaToRiuKo',image:url.href,source:url,shiny:Array.isArray(m.shiny?.map)?m.shiny.map:null};});
    return catalog;
  }).catch(()=>{catalog=[];return catalog;});
  const rider=()=>riderRgba?Promise.resolve(riderRgba):fetch(RIDER_URL).then(r=>{if(!r.ok)throw Error('Missing rider preview');return r.blob();}).then(blob=>createImageBitmap(blob)).then(image=>{try{const canvas=document.createElement('canvas');canvas.width=64;canvas.height=96;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);riderRgba=context.getImageData(0,0,64,96).data;riderKeyWhite=!riderRgba.some((v,i)=>i%4===3&&!v);return riderRgba;}finally{image.close();}});
  // The 64x96 rider sheet, downloadable so other artists can draw a surf sprite on top of it.
  async function exportRiderTemplate(){
    try{
      const response=await fetch(RIDER_URL,{cache:'no-store'});
      if(!response.ok)throw Error(`HTTP ${response.status}`);
      const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download=t('riderTemplateName');a.rel='noopener';
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),5000);
    }catch(error){toast(`${t('riderTemplateFail')} ${error.message}`,'bad');}
  }
  const top=document.createElement('div');top.className='regional-top';
  const bar=document.querySelector('.top-right');bar.prepend(top);
  const pane=document.createElement('section');pane.id='regionalPane';pane.className='regional-pane';pane.hidden=true;document.querySelector('.app').append(pane);
  const dirtyBW=()=>S.picks.effects?.hideWind||Object.keys(S.picks.items).length||Object.keys(S.picks.battle).length||Object.keys(S.picks.platforms).length||S.picks.extras.length||S.picks.custom.length;
  const confirmDiscard=()=>!(selection||dirtyBW())||window.confirm(t('discard'));
  const loaded=()=>!!(src||S.rom);
  function release(){++operation;src=null;info=null;sourceName='';failure='';selection=null;query='';creator='';tab='surf';clearBW();}
  async function pick(){if(locked)return;const [file]=await ctx.pickFiles({accept:'.nds,.gba'});if(file)await openFile(file);}
  function switchFamily(f){if(locked||loaded()||!C.FAMILIES.includes(f)||f===family)return;if(!confirmDiscard()){render();return;}release();family=f;renderBW();render();}
  function renderTop(){
    top.innerHTML=`<label><span>${esc(t('library'))}</span><select id="regionalLibrary" aria-label="${esc(t('library'))}" ${loaded()||locked?'disabled':''}>${C.FAMILIES.map(f=>`<option value="${f}" ${f===family?'selected':''}>${esc(label(f))}</option>`).join('')}</select></label><button class="ghost small" id="regionalOpen" ${locked?'disabled':''}>${esc(loaded()?t('add'):t('open'))}</button>${loaded()?`<button class="ghost small" id="regionalClose" ${locked?'disabled':''}>${esc(t('close'))}</button>`:''}`;
    top.querySelector('select').onchange=e=>switchFamily(e.target.value);top.querySelector('#regionalOpen').onclick=pick;
    const close=top.querySelector('#regionalClose');if(close)close.onclick=()=>{if(locked||!confirmDiscard())return;ctx.closeWorkspace();release();renderBW();render();};
  }
  function swatches(palette,report,used){
    const risk=new Map((report||[]).map(w=>[w.index,w]));
    let html='<div class="swatches">';
    for(let k=1;k<=Math.min(used||15,15);k++){
      const rgb=palette[k]||[0,0,0],flag=risk.get(k);
      html+=`<span class="swatch${flag?' risk':''}" title="index ${k} · rgb(${rgb.join(',')})${flag?` · Δ${flag.distance}`:''}"><i style="background:${paletteCss(rgb)}"></i><b>${k}</b></span>`;
    }
    return `${html}</div>`;
  }
  function importPanel(){
    const sheet=selection?.sheet,report=selection?.warnings||[];
    const picker=`<input type="file" id="rImport" accept=".png" ${locked?'disabled':''}>`;
    const live=`<div class="import-live"><h4>${esc(t('liveTitle'))}</h4>${sheet?`<div class="live-frame"><canvas id="rLive" width="64" height="96" aria-label="${esc(t('liveTitle'))}"></canvas></div><p class="fine">${esc(t('liveHint'))}</p>`:`<p class="fine">${esc(t('liveEmpty'))}</p>`}</div>`;
    if(!sheet)return `<section class="panel regional-import"><h3>${esc(t('import'))} · ${esc(t('experimental'))}</h3><div class="import-grid"><div class="import-main"><p>${esc(t('import2d'))}</p>${picker}</div>${live}</div></section>`;
    const risks=report.map(w=>`<p class="warn small">index ${w.index} · rgb(${w.rgb.join(',')}) · Δ${w.distance}${w.suggestion?` → rgb(${w.suggestion.join(',')})`:''}</p>`).join('');
    return `<section class="panel regional-import"><h3>${esc(t('import'))} · ${esc(t('experimental'))}</h3><div class="import-grid"><div class="import-main">
      <p>${esc(t('import2d'))}</p>${picker}
      <h4>${esc(t('paletteSheet'))} · ${sheet.colors}${sheet.merged?' → 15':''}</h4>
      ${swatches(sheet.palette,report,sheet.colors)}
      <label class="regional-toggle"><input type="checkbox" id="rWritePalette" ${selection.writePalette!==false?'checked':''} ${locked?'disabled':''}> <span>${esc(t('writePalette'))}</span></label>
      <p class="fine">${esc(t('writePaletteHint'))}</p>
      <label class="regional-toggle"><input type="checkbox" id="rRider" ${showRider?'checked':''} ${locked?'disabled':''}> <span>${esc(t('riderToggle'))}</span></label>
      <p class="fine">${esc(t('riderHint'))}</p>
      ${report.length?`<p class="warn small">${esc(t('waterWarn'))}</p>${risks}`:`<p class="ok small">${esc(t('waterSafe'))}</p>`}
    </div>${live}</div></section>`;
  }
  async function paintLive(){
    const cv=pane.querySelector('#rLive');if(!cv||!selection?.sheet)return;
    const sel=selection,custom=sel.writePalette!==false;
    let indices=sel.sheet.indices,palette=sel.sheet.palette;
    if(!custom){const spec=(await meta()).gba.firered;palette=spec.palette;indices=C.spriteIndices(sel.rgba||await lapras(),palette);}
    else if(sel.item?.shiny&&shinyOn(sel.item.id))palette=shinyPalette(palette,sel.item);
    if(selection!==sel||!cv.isConnected)return;
    drawSprite(cv,indices,palette);
    if(showRider){await rider();if(selection===sel&&cv.isConnected)overlayRider(cv,riderRgba,riderKeyWhite);}
  }
  function render(){
    renderTop();const regional=family!=='bw';document.body.classList.toggle('rpm-regional',regional);pane.hidden=!regional;if(!regional)return;
    const priorScroll=pane.querySelector('#regionalBody')?.scrollTop||0;
    const active=selection?.item?L(selection.item.name):selection?.name||'';
    const patchable=activeFR()&&!!src&&!!info&&!failure&&!!selection&&!locked;
    const entries=C.regionalSurfEntries(family,laprasItem(),catalog);
    const status=src?(failure?t('blocked'):activeFR()?t('spriteCheck'):t('inspectionHeader')):t('browse');
    const basePanel=`<aside class="regional-side" id="regionalSidebar" aria-label="ROM workspace"><section class="panel"><h2>${esc(label(family))}</h2><p class="muted">${esc(src?sourceName:t('noRom'))}</p>${src?`<p>${esc(info?.id?.code||'')} · ${esc(info?.id?.lang||'')} · rev ${esc(info?.id?.revision??'—')}</p>`:''}<p class="${failure?'warn':'muted'}">${esc(status)}</p>${failure?`<p class="warn small">${esc(failure)}</p>`:''}<button class="primary" id="rPick" ${locked?'disabled':''}>${esc(src?t('add'):t('open'))}</button></section><section class="panel" id="regionalWorkspace" hidden></section>`;
    const nav = choices => `<nav class="tabs category-nav" aria-label="${esc(ctx.loadoutLabel())}">${categoryButtons([
      {id:'overview',label:L(discoveryLabels.overview),icon:'box'}, { id:'loadouts', label:ctx.loadoutLabel(), icon:'star', controlId:activeFR() ? '' : 'rLoadouts' }, ...choices
    ], tab, { esc, icon:ctx.icon, regional:true })}</nav>`;
    if(!activeFR()){
      // Do not create model cards, import controls or export buttons at all in inactive libraries.
      const manage = tab === 'loadouts', overview=tab==='overview';
      pane.innerHTML = basePanel + `</aside><main class="regional-content">
        ${nav([{ id:'surf', label:t('inspectionTitle'), icon:'eye', controlId:'rInspection' }])}
        <div class="cat-head"><div><h2>${esc(overview ? L(discoveryLabels.overview) : manage ? ctx.loadoutLabel() : t('inspectionTitle'))}</h2>${manage ? '' : `<p>${esc(t('inspectionDesc'))}</p>`}</div></div>
        <div class="panel-body" id="regionalBody">${overview?overviewHtml([{id:'surf',name:t('inspectionTitle'),hint:L(discoveryLabels.inspection),icon:'eye'},{id:'loadouts',name:ctx.loadoutLabel(),icon:'star'}],L,esc,ctx.icon):manage ? '' : `<section class="panel regional-notice"><h3>${esc(label(family))}</h3>
        <p>${esc(t(family === 'emerald' ? 'emUnavailable' : 'gen4Unavailable'))}</p><p class="muted">${esc(t('shared'))}</p>
        <button id="rReturnBW" class="primary" ${locked ? 'disabled' : ''}>${esc(t('bwLibrary'))}</button></section>`}</div></main>`;
      ctx.renderWorkspace(pane.querySelector('#regionalWorkspace'));
      pane.querySelector('#rPick').onclick = pick;
      const selectTab = selected => { if (!locked) { tab = selected; render(); } };
      pane.querySelector('[data-r-tab="overview"]').onclick=()=>selectTab('overview');
      for(const b of pane.querySelectorAll('[data-overview-tab]'))b.onclick=()=>selectTab(b.dataset.overviewTab);
      pane.querySelector('#rInspection').onclick = () => selectTab('surf');
      pane.querySelector('#rLoadouts').onclick = () => selectTab('loadouts');
      if (manage) ctx.renderLoadouts(pane.querySelector('#regionalBody'), family);
      else if(!overview) pane.querySelector('#rReturnBW').onclick = () => {
        if (locked || !confirmDiscard()) return;
        release(); family = 'bw'; renderBW(); render();
      };
      return;
    }
    const creators=[...new Set(entries.map(i=>i.by))];if(creator&&!creators.includes(creator))creator='';
    const cards=entries.map(i=>{const sel=selection?.id===i.id;const shiny=i.shiny?shinyOn(i.id):false;return `<div class="card regional-card ${sel?'sel':''}" data-id="${esc(i.id)}" data-by="${esc(i.by)}" data-shiny="${shiny?'1':'0'}" data-search="${esc([L(i.name),...Object.values(i.name||{}),i.by].join(' ').toLowerCase())}" role="button" tabindex="0" aria-pressed="${sel}" aria-disabled="${locked}"><div class="thumb"><img class="sprite" src="${esc(i.image)}" alt="${esc(L(i.name))}">${showRider?`<img class="rider" src="${esc(RIDER_ONLY_URL.href)}" alt="">`:''}<div class="flag">${sel?`<span class="pill sel">✓ ${esc(t('chosen'))}</span>`:''}</div><button type="button" class="peek rPreview" title="${esc(t('preview'))}" aria-label="${esc(t('preview'))}" ${locked?'disabled':''}>${ctx.icon('eye')}</button></div><div class="meta"><div class="name">${esc(L(i.name))}</div><div class="by">${esc(t('by'))} ${esc(authorName(i.by))}</div>${i.shiny?`<button type="button" class="shiny-chip${shiny?' on':''}" data-shiny-for="${esc(i.id)}" title="${esc(t('shinyHint'))}" aria-pressed="${shiny?'true':'false'}" ${locked?'disabled':''}>${esc(t('shiny'))}</button>`:''}${i.id==='lapras-2d'?`<span class="regional-experimental">${esc(t('experimental'))}</span>`:''}</div></div>`;}).join('');
    const browse=`<div class="filter-bar"><input type="search" id="rSearch" aria-label="${esc(t('search'))}" placeholder="${esc(t('search'))}" value="${esc(query)}"><div class="seg" id="rCreators"><button data-by="" class="${creator?'':'on'}">${esc(t('everyone'))}</button>${creators.map(c=>`<button data-by="${esc(c)}" class="${creator===c?'on':''}">${esc(authorName(c))}</button>`).join('')}</div><label class="regional-toggle rider-toggle"><input type="checkbox" id="rRiderSurf" ${showRider?'checked':''} ${locked?'disabled':''}> <span>${esc(t('riderToggle'))}</span></label><label class="catalog-filter">${esc(L(discoveryLabels.whatsNew))} <select id="rActivity"><option value="">${esc(t('everyone'))}</option>${['new','updated'].map(s=>`<option value="${s}" ${activity===s?'selected':''}>${esc(L(discoveryLabels[s]))}</option>`).join('')}</select></label>${densityControl(L,esc)}<span class="muted" id="rCount"></span></div><div class="grid regional-grid">${cards}</div><p class="muted" id="rEmpty" hidden>${esc(t('noMatch'))}</p>`;
    pane.innerHTML=basePanel+`<section class="panel"><h2>${esc(t('chosen'))}</h2><p>${esc(active||'—')}</p><button class="ghost small" id="rSelectedPreview" ${!selection||locked?'disabled':''}>${esc(t('preview'))}</button> <button class="ghost small" id="rClear" ${!selection||locked?'disabled':''}>${esc(t('clear'))}</button></section><section class="panel export"><button class="primary big" id="rSave" ${patchable?'':'disabled'}>${esc(t('saveRom'))}</button><button class="secondary" id="rBps" ${patchable?'':'disabled'}>${esc(t('saveBps'))}</button><p class="fine">${esc(t('warning'))}</p></section></aside><main class="regional-content"><div class="regional-tabbar">${nav([{ id:'surf', label:t('surf'), icon:'wave' }, { id:'import', label:t('importTab'), icon:'upload' }])}<button type="button" class="ghost small regional-template-btn" id="rRiderTemplate" title="${esc(t('riderTemplateName'))}">${ctx.icon('download')}<span>${esc(t('exportRiderTemplate'))}</span></button></div><div class="cat-head"><div><h2>${esc(tab==='overview'?L(discoveryLabels.overview):tab==='loadouts'?ctx.loadoutLabel():t('info'))}</h2>${tab==='loadouts'?'':`<p>${esc(t('frObserved'))}</p><p class="muted small">${esc(t('palette'))}</p>`}</div></div><div class="panel-body" id="regionalBody">${tab==='overview'?overviewHtml([{id:'surf',name:t('surf'),hint:L(discoveryLabels.experimental),icon:'wave',count:entries.length},{id:'import',name:t('importTab'),hint:L(discoveryLabels.experimental),icon:'upload'},{id:'loadouts',name:ctx.loadoutLabel(),icon:'star'}],L,esc,ctx.icon):tab==='surf'?browse:tab==='loadouts'?'':importPanel()}</div></main>`;
    ctx.renderWorkspace(pane.querySelector('#regionalWorkspace'));
    pane.querySelector('#rPick').onclick=pick;pane.querySelector('#rSelectedPreview').onclick=()=>selection&&preview({...selection,name:active});pane.querySelector('#rClear').onclick=()=>{if(locked)return;selection=null;ctx.recordSession();render();};pane.querySelector('#rSave').onclick=()=>exportRegional(false);pane.querySelector('#rBps').onclick=()=>exportRegional(true);pane.querySelector('#rRiderTemplate').onclick=()=>exportRiderTemplate();
    for(const b of pane.querySelectorAll('[data-r-tab]'))b.onclick=()=>{if(locked)return;tab=b.dataset.rTab;render();pane.querySelector(`[data-r-tab=${tab}]`)?.focus({ preventScroll:true });};
    for(const b of pane.querySelectorAll('[data-overview-tab]'))b.onclick=()=>{if(!locked){tab=b.dataset.overviewTab;render();}};
    for(const c of pane.querySelectorAll('.regional-card')){const meta=activityMetadata(ctx.S.lib,'fr:'+c.dataset.id);c.dataset.activity=activityStatus(meta);const b=badges(c.dataset.id,meta,L,esc);if(b){const el=document.createElement('div');el.className='discovery-meta';el.innerHTML=b;c.querySelector('.meta').append(el);}}
    const search=pane.querySelector('#rSearch');if(search){const filter=()=>{let visible=0;const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);for(const card of pane.querySelectorAll('.regional-card')){card.hidden=!( (!creator||card.dataset.by===creator)&&(!activity||card.dataset.activity===activity)&&words.every(w=>card.dataset.search.includes(w)));if(!card.hidden)visible++;}pane.querySelector('#rEmpty').hidden=visible>0;pane.querySelector('#rCount').textContent=visible===entries.length?'':`${visible} / ${entries.length}`;};search.oninput=()=>{query=search.value;filter();};pane.querySelector('#rActivity').onchange=e=>{activity=e.target.value;filter();};for(const b of pane.querySelectorAll('#rCreators button'))b.onclick=()=>{creator=b.dataset.by;for(const x of pane.querySelectorAll('#rCreators button'))x.classList.toggle('on',x===b);filter();};filter();}
    for(const card of pane.querySelectorAll('.regional-card')){const item=entries.find(x=>x.id===card.dataset.id);const choose=()=>{if(locked||!activeFR())return;if(selection?.id===item.id){selection=null;ctx.recordSession();render();return;}if(item.source){loadModel(item);return;}selection={id:item.id,name:L(item.name),item};ctx.recordSession();render();};card.onclick=e=>{if(e.target.closest('.peek')||e.target.closest('.shiny-chip'))return;choose();};card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose();}};card.querySelector('.rPreview').onclick=e=>{e.stopPropagation();preview({id:item.id,name:L(item.name),item});};const shinyChip=card.querySelector('.shiny-chip');if(shinyChip)shinyChip.onclick=e=>{e.stopPropagation();if(locked||!activeFR())return;setShiny(item.id,!shinyOn(item.id));render();};}
    paintShinyThumbs(entries).catch(()=>{});
    if (tab === 'loadouts') ctx.renderLoadouts(pane.querySelector('#regionalBody'), family);
    const input=pane.querySelector('#rImport');if(input)input.onchange=()=>importAsset(input.files[0]);
    const toggle=pane.querySelector('#rWritePalette');if(toggle)toggle.onchange=()=>{if(locked||!selection)return;selection.writePalette=toggle.checked;ctx.recordSession();paintLive().catch(()=>{});};
    const riderBox=pane.querySelector('#rRider');if(riderBox)riderBox.onchange=()=>{if(locked)return;showRider=riderBox.checked;writeFlag(RIDER_ONLY_ID,showRider);paintLive().catch(()=>{});render();};
    const riderSurf=pane.querySelector('#rRiderSurf');if(riderSurf)riderSurf.onchange=()=>{if(locked)return;showRider=riderSurf.checked;writeFlag(RIDER_ONLY_ID,showRider);render();};
    if(selection?.sheet)paintLive().catch(()=>{});pane.querySelector('#regionalBody').scrollTop=priorScroll;
  }
  async function handleOpen(file, { existing, onHeader }) {
    locked = true;
    render();
    try {
      const header = new Uint8Array(await file.slice(0, 0x200).arrayBuffer());
      const id = C.classify(header);
      if (!id?.supportedLanguage || file.size > rom.MAX_ROM_BYTES) throw new Error(t('invalid'));
      if (existing && existing.family !== id.family) throw new Error(ctx.romChanged());
      if (!existing && !loaded() && family !== id.family && !confirmDiscard()) return null;
      const keep = !loaded() && family === id.family && id.family === 'firered' ? selection : null;
      const keepTab = family === id.family && tab === 'loadouts';
      onHeader();
      if (id.family === 'bw') {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const prepared = ctx.prepareBW(bytes, file.name);
        return { prepared, commit() { if (loaded() || family !== 'bw') release(); family = 'bw'; } };
      }
      let bytes = header, next = { id }, error = '';
      if (id.family === 'firered') {
        bytes = new Uint8Array(await file.arrayBuffer());
        const profiles = await meta();
        try { next = await C.inspectGba(bytes, profiles); } catch (caught) { error = caught.message; }
      }
      const identity = [id.code, id.revision, id.family === 'firered' ? rom.hex8(rom.crc32(bytes)) : 'inspection'].join(':');
      if (existing && existing.identity !== identity) throw new Error(ctx.romChanged());
      release();
      src = bytes; info = next; sourceName = file.name; failure = error; family = id.family;
      selection = keep; tab = keepTab ? 'loadouts' : 'surf';
      return { family, identity };
    } catch (error) {
      toast(error.message, 'bad');
      return null;
    }
  }
  function captureWorkspaceQueue() { return { selection, tab }; }
  function restoreWorkspaceQueue(queue) {
    if (queue) { selection = queue.selection; tab = queue.tab; }
  }
  async function withLock(fn){if(locked)return;locked=true;render();try{await fn();}catch(e){toast(e.message,'bad');}finally{locked=false;render();}}
  async function rgbaFor(sel){return sel.rgba||(sel.item?.source?readPng(sel.item.source):await lapras());}
  async function importAsset(file){if(!file||!activeFR())return;await withLock(async()=>{C.requireThat(activeFR(),'FireRed only');C.requireThat(file.type==='image/png'||/\.png$/i.test(file.name),'PNG required');const rgba=await readPng(file);const sheet=buildPaletteLossy(rgba);const warnings=waterReport(sheet.palette);selection={id:'custom',name:file.name,rgba,sheet,warnings,writePalette:true};ctx.recordSession();toast(t('chosen'),'ok');});}
  async function loadModel(item){await withLock(async()=>{const rgba=await readPng(item.source);const sheet=buildPaletteLossy(rgba);selection={id:item.id,name:L(item.name),item,rgba,sheet,warnings:waterReport(sheet.palette),writePalette:true};ctx.recordSession();});}
  async function preview(sel){if(!activeFR())return;await withLock(async()=>{const m=await meta(),spec=m.gba.firered;const custom=sel.sheet&&sel.writePalette!==false?sel.sheet:null;const wantShiny=!!sel.item?.shiny&&shinyOn(sel.item.id);const palette=custom?custom.palette:spec.palette;const rgba=await rgbaFor(sel);let idx=custom?custom.indices:C.spriteIndices(rgba,palette);let swatched=palette;if(wantShiny){if(custom){swatched=shinyPalette(custom.palette,sel.item);}else{const sheet=buildPaletteLossy(rgba);idx=sheet.indices;swatched=shinyPalette(sheet.palette,sel.item);}}const d=document.createElement('dialog');d.className='regional-preview';const title=document.createElement('h3');title.textContent=wantShiny?`${sel.name} · ${t('shiny')}`:sel.name;d.append(title);const cv=document.createElement('canvas');drawSprite(cv,idx,swatched);if(showRider){await rider();overlayRider(cv,riderRgba,riderKeyWhite);}d.append(cv);const p=document.createElement('p');p.textContent=t('palette');d.append(p);const b=document.createElement('button');b.textContent=t('closePreview');b.onclick=()=>d.close();d.append(b);d.onclose=()=>d.remove();document.body.append(d);d.showModal();});}
  async function exportRegional(asPatch) {
    if (!activeFR() || !src || !info || failure || !selection) return;
    const job = { source: src, info, selection, operation, name: sourceName };
    const extension = asPatch ? 'bps' : 'gba';
    await withLock(async () => {
      // Surf is a single sprite: replacing the model always replaces its colours, so a
      // palette that no longer matches the baseline (rev 0, or a previous edit) is simply
      // overwritten — the twin copies are located from the ROM's own slot.
      const named = await chooseExportName({ lang: getLang(), family: 'firered', source: job.name, extension,
        suggestion: ctx.exportSuggestion?.('firered') });
      if (!named) return;
      C.requireThat(job.operation === operation && job.source === src && job.selection === selection, 'Cancelled');
      C.requireFireRed(job.source, job.info);
      const custom = job.selection.sheet && job.selection.writePalette !== false ? job.selection.sheet : null;
      const indices = custom ? custom.indices : C.spriteIndices(await rgbaFor(job.selection), job.info.spec.palette);
      const palette = custom && job.selection.item?.shiny && shinyOn(job.selection.item.id) ? shinyPalette(custom.palette, job.selection.item) : custom?.palette;
      const out = await C.buildGba(job.source, job.info, indices, custom ? { palette, allowCustom: true } : {});
      let result;
      if (asPatch) {
        const bps = rom.makeBps(job.source, out, 'RPM FireRed Surf experimental');
        C.requireThat(rom.bytesEqual(rom.applyBps(bps, job.source), out), 'BPS roundtrip failed');
        result = await saveBytes(named.name, bps, extension, named.validPickerName);
      } else {
        result = await saveBytes(named.name, out, extension, named.validPickerName);
      }
      ctx.reportHandoff(extension, result, () => job.selection.item?.id === job.selection.id && !rom.bytesEqual(job.source, out) ? [job.selection.id] : []);
    });
    pane.querySelector(asPatch ? '#rBps' : '#rSave')?.focus({ preventScroll: true });
  }
  // Generate only from a loaded, validated stock Fly bundle. No ROM-derived image is published or cached to disk.
  async function renderFlyThumb(body){const picture=body.querySelector('[data-id="fly-no-effects"] .thumb');if(!picture)return;const source=S.rom;if(!source){picture.title=t('flyPreviewNeedsRom');return;}try{let pending=flyPictures.get(source);if(!pending){pending=(async()=>{const writes=await C.flyWithoutEffects(source.bytes,await meta()),m=writes.find(w=>w.member===58).data,a=rom.readMember(source.bytes,source.R,'a/1/1/5',60);return ctx.modelPhoto(m,a);})();flyPictures.set(source,pending);}const url=await pending;if(url&&S.rom===source&&picture.isConnected){const old=picture.querySelector('.glyph');const img=document.createElement('img');img.src=url;img.alt=t('fly');if(old)old.replaceWith(img);else picture.prepend(img);}}catch{/* Keep the original icon on unsupported or modified stock. */}}
  async function flyChange(picks, source) {
    if (picks.items.fly !== FLY_ID) return null;
    return { key: 'item:' + FLY_ID, kind: 'item', cat: 'fly', item: flyItem(),
      writes: source ? await C.flyWithoutEffects(source.bytes, await meta()) : [] };
  }
  function loadoutState() {
    const previous = selection, source = src, epoch = operation;
    return {
      blocked: failure || (locked ? t('working') : ''),
      snapshot: {
        regional: selection?.id === 'lapras-2d' ? 'lapras-2d' : undefined,
        customCount: selection?.id === 'custom' ? 1 : 0,
        profile: info?.id && { code: info.id.code, revision: info.id.revision },
      },
      apply(sprite, keepCustom) {
        if (!activeFR() || locked || failure || epoch !== operation || src !== source || selection !== previous) {
          throw new Error('loadStale');
        }
        const item = laprasItem();
        selection = sprite ? { id: item.id, name: L(item.name), item } : keepCustom ? previous : null;
        render();
      },
    };
  }
  async function previewFly(){if(!S.rom){toast(t('open'),'warn');return;}try{const writes=await C.flyWithoutEffects(S.rom.bytes,await meta()),m=writes.find(w=>w.member===58).data,a=rom.readMember(S.rom.bytes,S.rom.R,'a/1/1/5',60);openViewer({title:t('fly'),model:m,anim:a,kind:'object',original:{model:rom.readMember(S.rom.bytes,S.rom.R,'a/1/1/5',58),anim:a},fileBase:'fly-no-effects'});}catch(e){toast(e.message,'bad');}}
  const showFireRedLoadouts = () => { switchFamily('firered'); if (family === 'firered') { tab = 'loadouts'; render(); } };
  models().then(()=>{if(family==='firered')render();});
  return {render,handleOpen,detachWorkspaceSource: release,captureWorkspaceQueue,restoreWorkspaceQueue,showFireRedLoadouts,renderFlyThumb,loadoutState,isLocked:()=>locked,finishBW:()=>{locked=false;render();},canBWExport:()=>!locked&&family==='bw'&&!!S.rom,flyChange,previewFly,flyItem,FLY_ID,assertFly:C.assertNoFlyConflict,verifyFlyExport:async(src,out,changes)=>{if(changes.some(c=>c.item?.id===FLY_ID||c.key==='item:'+FLY_ID))await C.verifyFlyExport(src,out,changes,await meta());},flyInstalled:()=>{if(!S.rom)return false;try{return ctx.flyFingerprints.every(([member,fp])=>rom.fingerprint(rom.readMember(S.rom.bytes,S.rom.R,'a/1/1/5',member))===fp);}catch{return false;}},family:()=>family};
}

