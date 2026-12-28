import { categoryButtons } from '../category-nav.js';
import { labels as discoveryLabels, densityControl, overviewHtml, badges, activityMetadata, activityStatus } from '../catalog-discovery.js';
import { chooseExportName } from '../export-name.js';
import * as C from './core.js';
import * as rom from '../core/rom.js';
import {tr,localized} from './strings.js';
import * as K from '../core/kanban.js';
import * as TM from '../core/town-map.js';
import { mountTownMap } from '../core/town-map-ui.js';
import {authorName} from '../i18n.js';
import {experienceText} from '../experience-text.js';
import {buildPaletteLossy,waterReport,paletteCss,applyShinyMap} from './palette.js';
const META_URL=new URL('./profiles.json',import.meta.url),LAPRAS_URL=new URL('./lapras-riderless.png',import.meta.url),RIDER_URL=new URL('./rider-preview.png',import.meta.url),RIDER_ONLY_URL=new URL('./rider-only.png',import.meta.url),MODELS_URL=new URL('./models.json',import.meta.url),KANBAN_SAMPLE_URL=new URL('./kanban-sample.png',import.meta.url).href;
// Pristine signboard plus the two guide layers shipped with the build.
const KANBAN_ORIGIN_URL={64:new URL('./kanban-origin-64.png',import.meta.url).href,128:new URL('./kanban-origin-128.png',import.meta.url).href,256:new URL('./kanban-origin-256.png',import.meta.url).href};
const KANBAN_CHARACTER_URL=new URL('./kanban-character.png',import.meta.url).href,KANBAN_WIREFRAME_URL=new URL('./kanban-wireframe.png',import.meta.url).href;
// Ready-made boards: already 256 × 256 with their cut-outs baked in, so a pick is just a quantise.
// `shiny` is a second finished board with the characters recoloured in their shiny colours.
const pad=file=>({image:new URL('./'+file,import.meta.url).href});
const shinyPad=file=>new URL('./'+file,import.meta.url).href;
const KANBAN_PRESETS=[
  {id:'happy-tulong',name:{en:'Happy Tulong Didi',es:'Tulong Didi feliz',zh:'开心的土龙弟弟'},by:'MaToRiuKo',...pad('kanban-preset-tulong.png'),shiny:shinyPad('kanban-preset-tulong-shiny.png')},
  {id:'guillotine',name:{en:'Guillotine',es:'Guillotina',zh:'断头台'},by:'MaToRiuKo',...pad('kanban-preset-guillotine.png')},
  {id:'sinnoh-pals',name:{en:'Sinnoh pals',es:'Amigos de Sinnoh',zh:'神奥小伙伴'},by:'MaToRiuKo',...pad('kanban-preset-sinnoh-pals.png'),shiny:shinyPad('kanban-preset-sinnoh-pals-shiny.png')},
  {id:'unova-pals',name:{en:'Unova pals',es:'Amigos de Teselia',zh:'合众小伙伴'},by:'MaToRiuKo',...pad('kanban-preset-unova-pals.png'),shiny:shinyPad('kanban-preset-unova-pals-shiny.png')},
  {id:'kanto-pals',name:{en:'Kanto pals',es:'Amigos de Kanto',zh:'关都小伙伴'},by:'MaToRiuKo',...pad('kanban-preset-kanto-pals.png'),shiny:shinyPad('kanban-preset-kanto-pals-shiny.png')},
  {id:'hoenn-pals',name:{en:'Hoenn pals',es:'Amigos de Hoenn',zh:'丰缘小伙伴'},by:'MaToRiuKo',...pad('kanban-preset-hoenn-pals.png'),shiny:shinyPad('kanban-preset-hoenn-pals-shiny.png')},
  {id:'johto-pals',name:{en:'Johto pals',es:'Amigos de Johto',zh:'城都小伙伴'},by:'MaToRiuKo',...pad('kanban-preset-johto-pals.png'),shiny:shinyPad('kanban-preset-johto-pals-shiny.png')},
  {id:'lucario',name:{en:'Lucario',es:'Lucario',zh:'路卡利欧'},by:'MaToRiuKo',...pad('kanban-preset-lucario.png'),shiny:shinyPad('kanban-preset-lucario-shiny.png')},
];
const RIDER_ONLY_ID='rpm.regional.riderOnly';
const SHINY_ID='rpm.regional.shiny';
const shinyState=()=>{try{const raw=localStorage.getItem(SHINY_ID);const parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed==='object'?parsed:{};}catch{return {};}};
const shinyOn=id=>!!shinyState()[id];
const setShiny=(id,on)=>{try{const state=shinyState();if(on)state[id]=1;else delete state[id];localStorage.setItem(SHINY_ID,JSON.stringify(state));}catch{/* Private mode: the choice simply stays per-session. */}};
// The standee boards keep their own 闪光 choice so it cannot collide with a sprite id.
const KANBAN_SHINY_ID='rpm.regional.kanbanShiny';
const kanbanShinyState=()=>{try{const raw=localStorage.getItem(KANBAN_SHINY_ID);const parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed==='object'?parsed:{};}catch{return {};}};
const kanbanShinyOn=id=>!!kanbanShinyState()[id];
const setKanbanShiny=(id,on)=>{try{const state=kanbanShinyState();if(on)state[id]=1;else delete state[id];localStorage.setItem(KANBAN_SHINY_ID,JSON.stringify(state));}catch{/* Private mode: the choice simply stays per-session. */}};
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
  const t=k=>tr(k,getLang()),label=f=>tr(LABEL_KEYS[f]||f,getLang()),workspaceName=()=>experienceText(getLang(),'workspace');let family='bw',src=null,info=null,sourceName='',failure='',selection=null,tab='surf',query='',creator='',activity='',locked=false,operation=0,metaPromise=null,rgbaPromise=null,riderRgba=null,riderKeyWhite=false,showRider=readFlag(RIDER_ONLY_ID),catalog=[],catalogPromise=null,gen4Town=null,gen4TownSource=null;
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
  const nav = choices => `<nav class="tabs category-nav" aria-label="${esc(ctx.loadoutLabel())}">${categoryButtons([
    {id:'overview',label:L(discoveryLabels.overview),icon:'box'}, { id:'loadouts', label:ctx.loadoutLabel(), icon:'star', controlId:activeFR() ? '' : 'rLoadouts' }, ...choices
  ], tab, { esc, icon:ctx.icon, regional:true })}</nav>`;
  const kanbanItem = () => ({ id: 'kao-kanban', name: localized('kanbanCustom'), by: 'MaToRiuKo', writes: [] });
  const top=document.createElement('div');top.className='regional-top';
  const bar=document.querySelector('.top-right');bar.prepend(top);
  const pane=document.createElement('section');pane.id='regionalPane';pane.className='regional-pane';pane.hidden=true;document.querySelector('.app').append(pane);
  const dirtyBW=()=>S.picks.effects?.hideWind||Object.keys(S.picks.items).length||Object.keys(S.picks.battle).length||Object.keys(S.picks.platforms).length||S.picks.extras.length||S.picks.custom.length||!!(S.town&&TM.hasTownMapEdits(S.town));
  const dirtyGen4Town=()=>!!(gen4TownSource===src&&gen4Town&&TM.hasTownMapEdits(gen4Town));
  const confirmDiscard=()=>!((selection&&(family!=='platinum'||selection.sheet))||dirtyBW()||dirtyGen4Town())||window.confirm(t('discard'));
  const loaded=()=>!!(src||S.rom);
  function release(){++operation;src=null;info=null;sourceName='';failure='';selection=null;query='';creator='';tab='surf';gen4Town=null;gen4TownSource=null;clearBW();}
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
    const basePanel=`<aside class="regional-side" id="regionalSidebar" aria-label="${esc(workspaceName())}"><section class="panel"><h2>${esc(label(family))}</h2><p class="muted">${esc(src?sourceName:t('noRom'))}</p>${src?`<p>${esc(info?.id?.code||'')} · ${esc(info?.id?.lang||'')} · rev ${esc(info?.id?.revision??'—')}</p>`:''}<p class="${failure?'warn':'muted'}">${esc(status)}</p>${failure?`<p class="warn small">${esc(failure)}</p>`:''}<button class="primary" id="rPick" ${locked?'disabled':''}>${esc(src?t('add'):t('open'))}</button></section><section class="panel" id="regionalWorkspace" hidden></section>`;
    // Sinnoh keeps its native models read-only; the map-edit module is the only writable path.
    if(family==='platinum'||family==='hgss'){renderPlatinum();return;}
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
    for(const card of pane.querySelectorAll('.regional-card')){const item=entries.find(x=>x.id===card.dataset.id);const needRom=()=>!!ctx.needRom?.(card);const choose=()=>{if(locked||needRom()||!activeFR())return;if(selection?.id===item.id){selection=null;ctx.recordSession();render();return;}if(item.source){loadModel(item);return;}selection={id:item.id,name:L(item.name),item};ctx.recordSession();render();};card.onclick=e=>{if(e.target.closest('.peek')||e.target.closest('.shiny-chip'))return;choose();};card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose();}};card.querySelector('.rPreview').onclick=e=>{e.stopPropagation();preview({id:item.id,name:L(item.name),item});};const shinyChip=card.querySelector('.shiny-chip');if(shinyChip)shinyChip.onclick=e=>{e.stopPropagation();if(locked||needRom()||!activeFR())return;setShiny(item.id,!shinyOn(item.id));render();};}
    paintShinyThumbs(entries).catch(()=>{});
    if (tab === 'loadouts') ctx.renderLoadouts(pane.querySelector('#regionalBody'), family);
    const input=pane.querySelector('#rImport');if(input)input.onchange=()=>importAsset(input.files[0]);
    const toggle=pane.querySelector('#rWritePalette');if(toggle)toggle.onchange=()=>{if(locked||!selection)return;selection.writePalette=toggle.checked;ctx.recordSession();paintLive().catch(()=>{});};
    const riderBox=pane.querySelector('#rRider');if(riderBox)riderBox.onchange=()=>{if(locked)return;showRider=riderBox.checked;writeFlag(RIDER_ONLY_ID,showRider);paintLive().catch(()=>{});render();};
    const riderSurf=pane.querySelector('#rRiderSurf');if(riderSurf)riderSurf.onchange=()=>{if(locked)return;showRider=riderSurf.checked;writeFlag(RIDER_ONLY_ID,showRider);render();};
    if(selection?.sheet)paintLive().catch(()=>{});pane.querySelector('#regionalBody').scrollTop=priorScroll;
  }
  // ---------------------------------------------------------------- Sinnoh map edits
  // The signboard face is the only map texture this build writes. Imported artwork is
  // quantised here so the panel can report the exact colour count before exporting.
  const kanbanPatchable = () => !!src && !!info && !failure && !!selection?.sheet && !locked;
  // The pristine signboard ships with the build at 64/128/256, so the reference is still there
  // with no ROM open — and when the opened ROM already carries replaced artwork.
  const KANBAN_ORIGIN_SIZES=[64,128,256];
  const TEMPLATE_AUTHOR='MaToRiuKo';
  // Reference overlays: none / pristine board (50 % onion skin) / wireframe (solid). The person
  // is a separate switch and normally sits under the artwork, as if standing behind the board;
  // characterOnTop flips that so the person draws over the finished board instead.
  let overlayMode='none', showCharacter=false, characterOnTop=false;
  // The signboard card opens a fold-out panel (same pattern as the custom battle background):
  // an import only becomes a pending draft until 应用 is pressed, and the panel can always be closed.
  let kanbanOpen=false, kanbanDraft=null, kanbanSectionOpen=true;
  // Only a custom import lives in the workspace; a board applied from the cards is finished and never
  // re-enters the editor, so the preview and the PNG export below stay tied to the draft.
  const workingSheet=()=>kanbanDraft?.sheet||null;
  const originCache=new Map(), originReady=new Map();
  const characterCache={layer:null,promise:null}, wireCache={layer:null,promise:null};
  async function loadLayer(url){
    try{
      const image=await createImageBitmap(await (await fetch(url)).blob());
      const layer=document.createElement('canvas');
      layer.width=image.width;layer.height=image.height;
      layer.getContext('2d').drawImage(image,0,0);
      image.close();
      return layer;
    }catch{return null;}
  }
  async function originLayer(size){
    const key=KANBAN_ORIGIN_SIZES.includes(size)?size:K.KANBAN_SIZE;
    if(originReady.has(key))return originReady.get(key);
    if(!originCache.has(key))originCache.set(key,(async()=>{
      const layer=await loadLayer(KANBAN_ORIGIN_URL[key]);
      if(!layer)return null;
      originReady.set(key,layer);
      if(overlayMode==='original'&&tab==='map')render();
      return layer;
    })());
    return await originCache.get(key)||null;
  }
  async function extraLayer(cache,url){
    if(cache.layer)return cache.layer;
    if(!cache.promise)cache.promise=loadLayer(url).then(layer=>{
      cache.layer=layer;
      if(layer&&(showCharacter||overlayMode==='wire')&&tab==='map')render();
      return layer;
    });
    return await cache.promise||null;
  }
  const characterLayer=()=>extraLayer(characterCache,KANBAN_CHARACTER_URL);
  const wireLayer=()=>extraLayer(wireCache,KANBAN_WIREFRAME_URL);
  // Match the resolution the user imported so pixels line up with the reference.
  function originSizeFor(){
    const native=kanbanDraft?.native??selection?.sheet?.native;
    return KANBAN_ORIGIN_SIZES.includes(native)?native:K.KANBAN_SIZE;
  }
  // Frame mode paints the import over the pristine board, so its 256 px pixels are kept once.
  let baseRgba=null;
  async function baseBoard(){
    if(baseRgba)return baseRgba;
    const layer=await originLayer(K.KANBAN_SIZE);
    if(!layer)return null;
    const context=layer.getContext('2d',{willReadFrequently:true});
    baseRgba=new Uint8Array(context.getImageData(0,0,K.KANBAN_SIZE,K.KANBAN_SIZE).data.buffer.slice(0));
    return baseRgba;
  }
  /** Assembly mode (whole image / frame only) plus the head cut-outs, then quantise. */
  async function composeSheet(art,build,native){
    let board=new Uint8Array(art);
    if(build.mode==='frame'){
      const base=await baseBoard();
      C.requireThat(base,'Original signboard asset failed to load');
      board=K.frameBoard(art,base);
    }
    K.punchHoles(board,{positions:build.holes,diameter:build.diameter});
    return {rgba:board,sheet:K.quantize(board)};
  }
  const verdictHtml=(sheet)=>sheet?`${sheet.reduced?`<p class="warn small">${esc(t('kanbanReduced').replace('{n}',sheet.sourceColours).replace('{m}',sheet.colours))}</p>`:`<p class="ok small">${esc(t('kanbanExact').replace('{n}',sheet.sourceColours))}</p>`}<p class="fine">${esc(t('kanbanCounts').replace('{n}',sheet.colours))}</p>`:`<p class="fine">${esc(t('kanbanEmpty'))}</p>`;
  // Every parameter change repaints from the same pixels the ROM and the PNG exports use.
  let buildToken=0;
  async function rebuildBoard(){
    const owner=kanbanDraft?.build?kanbanDraft:(selection?.build?selection:null);
    if(!owner||!owner.art||locked)return;
    const token=++buildToken;
    try{
      const built=await composeSheet(owner.art,owner.build,owner.native);
      if(token!==buildToken)return;
      owner.rgba=built.rgba;owner.sheet=built.sheet;
      ctx.recordSession();
      const verdict=pane.querySelector('#rKanbanVerdict');
      if(verdict)verdict.innerHTML=verdictHtml(built.sheet);
      const live=pane.querySelector('#rKanbanLive');
      if(live)composePreview(live);
    }catch(error){
      if(token===buildToken)toast(errText(error.message),'bad');
    }
  }
  // Warm every reference once so the buttons answer instantly, ROM or not.
  for(const size of KANBAN_ORIGIN_SIZES)void originLayer(size);
  void characterLayer();void wireLayer();
  /** Deterministic nearest-neighbour resample; identical results from bitmaps and canvases. */
  function resample(source,size){
    const from=document.createElement('canvas');
    from.width=source.width;from.height=source.height;
    const src=from.getContext('2d',{willReadFrequently:true});
    src.drawImage(source,0,0);
    const sd=src.getImageData(0,0,source.width,source.height).data;
    const out=document.createElement('canvas');
    out.width=size;out.height=size;
    const dest=out.getContext('2d');
    const od=dest.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const sx=Math.floor(x*source.width/size), sy=Math.floor(y*source.height/size);
      const si=(sy*source.width+sx)*4, di=(y*size+x)*4;
      od.data[di]=sd[si];od.data[di+1]=sd[si+1];od.data[di+2]=sd[si+2];od.data[di+3]=sd[si+3];
    }
    dest.putImageData(od,0,0);
    return out;
  }
  /** Nearest-neighbour rescale through `size`, so a 64 px design keeps its 64 px pixel grid. */
  function drawBlocky(context, source, size){
    if(!source)return;
    context.imageSmoothingEnabled=false;
    context.drawImage(size===K.KANBAN_SIZE?source:resample(source,size),0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
  }
  /** One pass of the 256 × 256 preview: person, then artwork, then the reference overlay.
   *  With characterOnTop the person is held back and drawn last, over everything else. */
  function composePreview(cv){
    if(!cv)return;
    const context=cv.getContext('2d'), size=originSizeFor();
    context.clearRect(0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
    if(showCharacter&&!characterOnTop)drawBlocky(context,characterCache.layer,size);
    const art=workingSheet()?sheetLayer(workingSheet()):null;
    if(art)context.drawImage(art,0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
    if(overlayMode==='original'){
      const board=originReady.get(size)||originReady.get(K.KANBAN_SIZE);
      if(board){
        // Over an import the reference is an onion skin; with nothing else on screen it is the picture.
        context.globalAlpha=art?0.5:1;
        drawBlocky(context,board,size);
        context.globalAlpha=1;
      }
    }else if(overlayMode==='wire'&&wireCache.layer){
      context.drawImage(wireCache.layer,0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
    }
    if(showCharacter&&characterOnTop)drawBlocky(context,characterCache.layer,size);
    context.imageSmoothingEnabled=false;
  }
  /** Render the pending import (index stream + rebuilt palette) at full 256 — the export source. */
  function sheetLayer(sheet){
    const layer=document.createElement('canvas');
    layer.width=K.KANBAN_SIZE;layer.height=K.KANBAN_SIZE;
    const context=layer.getContext('2d'), im=context.createImageData(K.KANBAN_SIZE,K.KANBAN_SIZE);
    const to8=v=>Math.round(v*255/31), pal=[];
    for(let k=0;k<256;k++){const v=sheet.pal[k*2]|(sheet.pal[k*2+1]<<8);pal.push([to8(v&31),to8((v>>5)&31),to8((v>>10)&31)]);}
    for(let i=0;i<K.KANBAN_SIZE*K.KANBAN_SIZE;i++){
      const index=sheet.stream[i];if(!index)continue;
      const rgb=pal[index];im.data[i*4]=rgb[0];im.data[i*4+1]=rgb[1];im.data[i*4+2]=rgb[2];im.data[i*4+3]=255;
    }
    context.putImageData(im,0,0);
    return layer;
  }
  // Nearest neighbour keeps imported pixel art crisp; anything not 256 × 256 is rescaled.
  async function readKanbanPng(file){
    C.requireThat(file.type==='image/png'||/\.png$/i.test(file.name),'PNG required');
    C.requireThat(file.size<=8*1024*1024,'PNG too large');
    const image=await createImageBitmap(file);
    try{
      const canvas=document.createElement('canvas');
      canvas.width=K.KANBAN_SIZE;canvas.height=K.KANBAN_SIZE;
      const context=canvas.getContext('2d',{willReadFrequently:true});
      context.imageSmoothingEnabled=false;
      context.clearRect(0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
      context.drawImage(image,0,0,K.KANBAN_SIZE,K.KANBAN_SIZE);
      return {rgba:new Uint8Array(context.getImageData(0,0,K.KANBAN_SIZE,K.KANBAN_SIZE).data.buffer.slice(0)),native:image.width};
    }finally{image.close();}
  }
  /** The finished boards sit in the card grid; import-your-own gets its own fold-out bar below it. */
  function kanbanCards(){
    const item=kanbanItem(), applied=!!selection?.sheet, choice=kanbanDraft?.preset||selection?.choice||'custom', on=selection?.id===item.id;
    const card=(opt,name,by,thumb,badge,extra)=>`<div class="card regional-card${on&&choice===opt?' sel':''}" data-kanban-option="${esc(opt)}" role="button" tabindex="0" aria-pressed="${on&&choice===opt}" aria-expanded="${on&&choice===opt&&kanbanOpen}" aria-disabled="${locked}"><div class="thumb"><img src="${thumb}" alt="${esc(L(name))}"></div><div class="meta"><div class="name">${esc(L(name))}</div><div class="by">${esc(t('by'))} ${esc(authorName(by))}</div>${extra}${badge?`<span class="kanban-badge">${esc(t('kanbanAppliedBadge'))}</span>`:''}</div></div>`;
    const cards=KANBAN_PRESETS.map(p=>{
      const shiny=!!p.shiny&&kanbanShinyOn(p.id);
      const chip=p.shiny?`<button type="button" class="shiny-chip${shiny?' on':''}" data-kanban-shiny="${esc(p.id)}" title="${esc(t('shinyHint'))}" aria-pressed="${shiny?'true':'false'}" ${locked?'disabled':''}>${esc(t('shiny'))}</button>`:'';
      return card(p.id,p.name,p.by,shiny?p.shiny:p.image,on&&choice===p.id&&applied,chip);
    }).join('');
    // The bar names what is actually on the board: a preset keeps its own name, 自定义 covers the rest.
    const barName=kanbanDraft?.preset?kanbanDraft.name:(applied&&on&&selection?.choice&&selection.choice!=='custom'?selection?.name||t('kanbanCustom'):t('kanbanCustom'));
    const bar=`<button type="button" class="kanban-bar" id="rKanbanBar" aria-expanded="${kanbanOpen?'true':'false'}" aria-controls="rKanbanPanel" ${locked?'disabled':''}><span class="kanban-bar-label">${esc(t('kanbanBoardName').replace('{name}',barName))}</span><span class="kanban-bar-by">— ${esc(t('by'))} ${esc(authorName(kanbanItem().by))}</span><span class="kanban-bar-arrow" aria-hidden="true">${kanbanOpen?'▾':'▸'}</span></button>`;
    // The whole category folds away from this header, so the map page can drop to one line when needed.
    const head=`<button type="button" class="kanban-cat-toggle" id="rKanbanToggle" aria-expanded="${kanbanSectionOpen?'true':'false'}" aria-controls="rKanbanBody" ${locked?'disabled':''}><span class="kanban-cat-title">${esc(t('mapKanban'))}</span>${kanbanSectionOpen?'':`<span class="muted small kanban-cat-source">${esc(barName)}</span>`}<span class="kanban-bar-arrow" aria-hidden="true">${kanbanSectionOpen?'▾':'▸'}</span></button>`;
    return `<div class="kanban-block">${head}<div class="kanban-body" id="rKanbanBody" ${kanbanSectionOpen?'':'hidden'}><div class="grid regional-grid kanban-options">${cards}</div><div class="kanban-custom${kanbanOpen?' open':''}">${bar}${kanbanEditor()}</div></div></div>`;
  }
  /** Inline editor for a custom import only — a finished board from the cards never shows up here. */
  function kanbanEditor(){
    const sheet=kanbanDraft?.sheet||null, pending=!!sheet;
    const note=pending?t('kanbanPending'):'';
    const build=kanbanDraft?.build||null;
    const native=kanbanDraft?.native??K.KANBAN_SIZE;
    const holeMax=K.holeRange(native), holeShown=K.holeValue(native,build?build.diameter:K.HOLE_DEFAULT);
    const assembly=!sheet||!build?'':`<div class="kanban-build">
      <h4>${esc(t('kanbanModeTitle'))}</h4><div class="kanban-modes"><button class="ghost small" data-build-mode="frame" aria-pressed="${build.mode==='frame'}" ${locked?'disabled':''}>${esc(t('kanbanModeFrame'))}</button><button class="ghost small" data-build-mode="full" aria-pressed="${build.mode==='full'}" ${locked?'disabled':''}>${esc(t('kanbanModeFull'))}</button></div>
      <p class="fine">${esc(t('kanbanModeHint'))}</p>
      <h4>${esc(t('kanbanHolesTitle'))}</h4><p class="kanban-holes-sub">${esc(t('kanbanHolesPositions'))}</p><div class="kanban-holes">${K.HOLE_CENTRES.map(c=>`<button class="ghost small" data-hole="${c.position}" aria-pressed="${build.holes.includes(c.position)}" aria-label="${esc(t('kanbanHoleLabel').replace('{n}',String(c.position)))}" ${locked?'disabled':''}>${c.position}</button>`).join('')}</div>
      <div class="kanban-hole-size"><label for="rKanbanHole">${esc(t('kanbanHoleSize'))}</label><input type="range" id="rKanbanHole" min="0" max="${holeMax}" step="1" value="${holeShown}" ${locked?'disabled':''}><input type="number" id="rKanbanHoleNum" min="0" max="${holeMax}" step="1" value="${holeShown}" aria-label="${esc(t('kanbanHoleSize'))}" ${locked?'disabled':''}><span class="unit">px</span></div>
      <p class="fine">${esc(t('kanbanHoleHint').replace('{n}',String(holeMax)))}</p></div>`;
    return `<section class="panel kanban-panel regional-import" id="rKanbanPanel" ${kanbanOpen?'':'hidden'}>
    <p class="muted small">${esc(t('kanbanDesc'))}</p>
    <div class="import-grid"><div class="import-main">
      <input type="file" id="rKanban" accept=".png,image/png" aria-label="${esc(t('kanbanPick'))}" ${locked?'disabled':''}>
      ${assembly}
      ${sheet?`<button class="ghost small" id="rKanbanClear" ${locked?'disabled':''}>${esc(t('kanbanRemove'))}</button>`:''}
      </div><div class="import-live"><h4>${esc(t('liveTitle'))}</h4><div class="live-tools"><button class="ghost small live-chip" id="rKanbanBase" aria-pressed="${overlayMode==='original'}" ${failure||locked?'disabled':''}>${esc(t('kanbanOverlay'))}</button><button class="ghost small live-chip" id="rKanbanWire" aria-pressed="${overlayMode==='wire'}" ${failure||locked?'disabled':''}>${esc(t('kanbanWireframe'))}</button><button class="ghost small live-chip" id="rKanbanChar" aria-pressed="${showCharacter}" ${failure||locked?'disabled':''}>${esc(t('kanbanCharacter'))}</button><button class="ghost small live-chip" id="rKanbanCharOrder" aria-pressed="${characterOnTop}" ${failure||locked?'disabled':''}>${esc(t('kanbanCharacterTop'))}</button><button class="ghost small live-export" id="rKanbanExport" ${failure||locked?'disabled':''}>${esc(t('kanbanExport'))}</button></div><div class="live-frame kanban"><canvas id="rKanbanLive" width="${K.KANBAN_SIZE}" height="${K.KANBAN_SIZE}" aria-label="${esc(t('liveTitle'))}"></canvas></div><p class="fine kanban-note">${esc(t('kanbanPreviewNote'))}</p><p class="fine">${esc(t('liveHintKanban'))}</p></div></div>
      <div class="row kanban-apply"><button class="primary" id="rKanbanApply" ${pending&&!locked?'':'disabled'}>${esc(t('kanbanApply'))}</button><span class="muted small">${esc(note)}</span></div></section>`;
  }
  function renderPlatinum(){
    const isPt=family==='platinum',isHg=family==='hgss';
    const allTabs=isPt?['overview','townmap','map','loadouts']:['overview','townmap'];
    if(!allTabs.includes(tab))tab='townmap';
    const priorScroll=pane.querySelector('#regionalBody')?.scrollTop||0;
    const manage=tab==='loadouts', overview=tab==='overview', item=kanbanItem(), sheet=isPt?selection?.sheet||null:null;
    const townReady=()=>!!src&&gen4TownSource===src&&!!gen4Town&&TM.hasTownMapEdits(gen4Town);
    const gen4ExportReady=()=>!!src&&!!info&&!failure&&!locked&&((isPt&&kanbanPatchable())||townReady());
    const editedLayers=()=>gen4TownSource===src&&gen4Town?gen4Town.layers.filter(l=>l.edited).length:0;
    // The sidebar names the board that is actually in, the same wording the fold-out bar uses.
    const isCustomBoard=!selection?.choice||selection.choice==='custom';
    const boardName=isCustomBoard?t('kanbanCustom'):selection?.name||t('kanbanCustom');
    const active=sheet?t('kanbanBoardName').replace('{name}',boardName):'';
    const detail=sheet&&isCustomBoard?selection.name||'':'';
    const status=src?(failure?t('blocked'):t(isHg?'hgssReady':'platinumReady')):t('browse');
    const side=`<aside class="regional-side" id="regionalSidebar" aria-label="${esc(workspaceName())}">
      <section class="panel"><h2>${esc(label(family))}</h2><p class="muted">${esc(src?sourceName:t('noRom'))}</p>${src?`<p>${esc(info?.id?.code||'')} · ${esc(info?.id?.lang||'')} · rev ${esc(info?.id?.revision??'—')}</p>`:''}<p class="${failure?'warn':'muted'}">${esc(status)}</p>${failure?`<p class="warn small">${esc(failure)}</p>`:''}<button class="primary" id="rPick" ${locked?'disabled':''}>${esc(src?t('add'):t('open'))}</button></section>
      ${sheet?`<section class="panel"><h2>${esc(t('chosen'))}</h2><p>${esc(active)}</p>${detail?`<p class="muted small">${esc(detail)}</p>`:''}<button class="ghost small" id="rClear" ${locked?'disabled':''}>${esc(t('clear'))}</button></section>`:''}
      <section class="panel export"><button class="primary big" id="rSave" ${gen4ExportReady()?'':'disabled'}>${esc(t('saveRom'))}</button><button class="secondary" id="rBps" ${gen4ExportReady()?'':'disabled'}>${esc(t('saveBps'))}</button><p class="fine" id="rGen4Note">${esc(editedLayers()?`${t('townMapEdits')}: ${editedLayers()}`:'')}</p></section>
      <section class="panel" id="regionalWorkspace" hidden></section></aside>`;
    const body=overview?overviewHtml([{id:'townmap',name:t('townMapTitle'),hint:L(discoveryLabels.experimental),icon:'map',count:1},...(isPt?[{id:'map',name:t('mapEdits'),hint:L(discoveryLabels.experimental),icon:'mountain',count:1}]:[]),...(isPt?[{id:'loadouts',name:ctx.loadoutLabel(),icon:'star'}]:[])],L,esc,ctx.icon):manage?'':tab==='townmap'?'<div id="rTownMapHost"></div>':kanbanCards();
    const pageTitle=overview?L(discoveryLabels.overview):manage?ctx.loadoutLabel():tab==='townmap'?t('townMapTitle'):t('mapEdits');
    const pageHint=(!overview&&!manage&&tab==='map')?t('mapScope'):'';
    pane.innerHTML=side+`<main class="regional-content">${nav([{id:'townmap',label:t('townMapTitle'),icon:'map'},...(isPt?[{id:'map',label:t('mapEdits'),icon:'mountain'}]:[])])}<div class="cat-head"><div><h2>${esc(pageTitle)}</h2>${pageHint?`<p>${esc(pageHint)}</p>`:''}</div></div><div class="panel-body" id="regionalBody">${body}</div></main>`;
    ctx.renderWorkspace(pane.querySelector('#regionalWorkspace'));
    pane.querySelector('#rPick').onclick=pick;
    for(const b of pane.querySelectorAll('[data-r-tab]'))b.onclick=()=>{if(locked)return;tab=b.dataset.rTab;render();};
    for(const b of pane.querySelectorAll('[data-overview-tab]'))b.onclick=()=>{if(!locked){tab=b.dataset.overviewTab;render();}};
    const clear=pane.querySelector('#rClear');if(clear)clear.onclick=()=>{if(locked)return;selection=null;ctx.recordSession();render();};
    const refreshSide=()=>{
      const ok=gen4ExportReady();
      const save=pane.querySelector('#rSave'),bps=pane.querySelector('#rBps'),note=pane.querySelector('#rGen4Note');
      if(save)save.disabled=!ok;if(bps)bps.disabled=!ok;
      if(note)note.textContent=editedLayers()?`${t('townMapEdits')}: ${editedLayers()}`:'';
    };
    const save=pane.querySelector('#rSave');if(save)save.onclick=()=>exportPlatinum(false);
    const bps=pane.querySelector('#rBps');if(bps)bps.onclick=()=>exportPlatinum(true);
    if(manage)ctx.renderLoadouts(pane.querySelector('#regionalBody'),family);
    if(tab==='townmap'){
      const host=pane.querySelector('#rTownMapHost');
      mountTownMap(host,{
        state:gen4TownSource===src?gen4Town:null,
        getLang,toast,saveBytes,
        onChange:(next)=>{gen4Town=next;gen4TownSource=src;refreshSide();ctx.recordSession?.();},
      });
    }
    if(isPt && tab==='map'){
      // The category header folds the whole 拍照看板 block away and back.
      const catToggle=pane.querySelector('#rKanbanToggle');
      if(catToggle)catToggle.onclick=()=>{
        if(locked)return;
        kanbanSectionOpen=!kanbanSectionOpen;
        ctx.recordSession();render();
      };
      // The custom bar is the only way in and out of the editor, so it toggles open / closed.
      const barBtn=pane.querySelector('#rKanbanBar');
      if(barBtn)barBtn.onclick=()=>{
        if(locked)return;
        kanbanOpen=!kanbanOpen;
        ctx.recordSession();render();
      };
      for(const card of pane.querySelectorAll('[data-kanban-option]')){
        const opt=card.dataset.kanbanOption;
        const run=()=>loadPreset(opt);
        card.onclick=e=>{if(e.target.closest('.shiny-chip'))return;run();};
        card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();run();}};
        const shinyChip=card.querySelector('.shiny-chip');
        if(shinyChip)shinyChip.onclick=e=>{
          e.stopPropagation();
          if(locked)return;
          const next=!kanbanShinyOn(opt);
          setKanbanShiny(opt,next);
          // Flip the chip and drop that palette in straight away — no second click, no 应用 step.
          loadPreset(opt).catch(()=>{});
        };
      }
      const applyBtn=pane.querySelector('#rKanbanApply');
      if(applyBtn)applyBtn.onclick=()=>{
        if(locked||!kanbanDraft)return;
        const draft=kanbanDraft;
        kanbanDraft=null;kanbanOpen=false;
        selection={id:item.id,name:draft.name,item,rgba:draft.rgba,sheet:draft.sheet,native:draft.native,art:draft.art,build:draft.build,choice:draft.preset||'custom'};
        ctx.recordSession();toast(t('kanbanApplied'),'ok');render();
      };
      const input=pane.querySelector('#rKanban');if(input)input.onchange=()=>{const file=input.files[0];if(file)importKanban(file).catch(()=>{});};
      const remove=pane.querySelector('#rKanbanClear');if(remove)remove.onclick=()=>{if(locked)return;kanbanDraft=null;if(selection?.id===item.id)selection={...selection,rgba:null,sheet:null,native:null,art:null,build:null};ctx.recordSession();render();};
      const exportBtn=pane.querySelector('#rKanbanExport');
      if(exportBtn)exportBtn.onclick=()=>chooseKanbanPngSize();
      const baseToggle=pane.querySelector('#rKanbanBase'), wireToggle=pane.querySelector('#rKanbanWire'), charToggle=pane.querySelector('#rKanbanChar'), orderToggle=pane.querySelector('#rKanbanCharOrder');
      const repaint=()=>composePreview(pane.querySelector('#rKanbanLive'));
      const syncChips=()=>{
        if(baseToggle)baseToggle.setAttribute('aria-pressed',String(overlayMode==='original'));
        if(wireToggle)wireToggle.setAttribute('aria-pressed',String(overlayMode==='wire'));
        if(charToggle)charToggle.setAttribute('aria-pressed',String(showCharacter));
        if(orderToggle)orderToggle.setAttribute('aria-pressed',String(characterOnTop));
      };
      if(baseToggle)baseToggle.onclick=async()=>{
        if(locked)return;
        overlayMode=overlayMode==='original'?'none':'original';
        if(overlayMode==='original')await originLayer(originSizeFor());
        syncChips();repaint();
      };
      if(wireToggle)wireToggle.onclick=async()=>{
        if(locked)return;
        overlayMode=overlayMode==='wire'?'none':'wire';
        if(overlayMode==='wire'&&!await wireLayer()){overlayMode='none';toast(t('kanbanOverlayMissing'),'warn');}
        syncChips();repaint();
      };
      if(charToggle)charToggle.onclick=async()=>{
        if(locked)return;
        if(!showCharacter&&!await characterLayer()){toast(t('kanbanOverlayMissing'),'warn');return;}
        showCharacter=!showCharacter;
        syncChips();repaint();
      };
      // Same switch as 叠加人物, but it decides whether the person hides behind the board
      // (default) or is drawn over it. Turning the order on also turns the person on.
      if(orderToggle)orderToggle.onclick=async()=>{
        if(locked)return;
        if(!characterOnTop&&!await characterLayer()){toast(t('kanbanOverlayMissing'),'warn');return;}
        characterOnTop=!characterOnTop;
        if(characterOnTop)showCharacter=true;
        syncChips();repaint();
      };
      // Assembly mode and head cut-outs: each control edits the live build and repaints at once.
      const buildState=()=>kanbanDraft?.build||selection?.build||null;
      const buildNative=()=>kanbanDraft?.native??selection?.native??K.KANBAN_SIZE;
      for(const b of pane.querySelectorAll('[data-build-mode]'))b.onclick=()=>{
        const state=buildState();
        if(locked||!state||state.mode===b.dataset.buildMode)return;
        state.mode=b.dataset.buildMode;
        for(const x of pane.querySelectorAll('[data-build-mode]'))x.setAttribute('aria-pressed',String(x.dataset.buildMode===state.mode));
        void rebuildBoard();
      };
      for(const b of pane.querySelectorAll('[data-hole]'))b.onclick=()=>{
        const state=buildState();
        if(locked||!state)return;
        const n=Number(b.dataset.hole);
        state.holes=state.holes.includes(n)?state.holes.filter(v=>v!==n):[...state.holes,n].sort((a,c)=>a-c);
        b.setAttribute('aria-pressed',String(state.holes.includes(n)));
        void rebuildBoard();
      };
      const holeSlider=pane.querySelector('#rKanbanHole'), holeNumber=pane.querySelector('#rKanbanHoleNum');
      if(holeSlider)holeSlider.oninput=()=>{
        const state=buildState();
        if(locked||!state)return;
        state.diameter=K.holeBase(buildNative(),Number(holeSlider.value));
        if(holeNumber)holeNumber.value=String(holeSlider.value);
        void rebuildBoard();
      };
      if(holeNumber)holeNumber.onchange=()=>{
        const state=buildState();
        if(locked||!state)return;
        state.diameter=K.holeBase(buildNative(),Number(holeNumber.value));
        const shown=String(K.holeValue(buildNative(),state.diameter));
        holeNumber.value=shown;
        if(holeSlider)holeSlider.value=shown;
        void rebuildBoard();
      };
      // Re-rendering rebuilds this input, so the native field falls back to "No file chosen".
      // Put the imported file name back in it — a preset is not a file, so it leaves the field empty.
      const fileInput=pane.querySelector('#rKanban');
      const shownName=kanbanDraft?kanbanDraft.name:(selection?.sheet&&selection.choice==='custom'?selection.name:'');
      if(fileInput&&shownName&&!fileInput.files.length){
        try{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(0)],shownName,{type:'image/png'}));fileInput.files=dt.files;}
        catch{/* Older engines: the field simply stays empty. */}
      }
      composePreview(pane.querySelector('#rKanbanLive'));
    }
    pane.querySelector('#regionalBody').scrollTop=priorScroll;
  }
  async function importKanban(file){
    if(!file||family!=='platinum'||locked)return;
    await withLock(async()=>{
      C.requireThat(!!src&&!!info&&!failure,'Open a supported Platinum ROM first');
      const {rgba,native}=await readKanbanPng(file);
      // Keep the untouched import next to the composed result: changing the mode or a cut-out
      // re-composes from art, so a 40 px hole can still be widened back without loss.
      // A fresh picture goes into the picture area by default: the frame, the pins and the stand
      // stay the original board art, so an import only replaces what is inside the frame.
      // Mode and cut-outs are kept only for a running custom draft (or a custom pick), never
      // inherited from a finished board — those arrive whole and must not drag the default with them.
      const prior=kanbanDraft?.build||(selection?.choice==='custom'?selection.build:null);
      const build=prior?{mode:prior.mode,holes:[...prior.holes],diameter:prior.diameter}:{mode:'frame',holes:[],diameter:K.HOLE_DEFAULT};
      const built=await composeSheet(rgba,build,native);
      // A fresh import is a draft: the card and the ROM only change when 应用 is pressed.
      kanbanDraft={name:file.name,art:rgba,rgba:built.rgba,sheet:built.sheet,native,build};
      kanbanOpen=true;
      if(selection?.id!=='kao-kanban')selection={id:'kao-kanban',name:L(kanbanItem().name),item:kanbanItem(),rgba:null,sheet:null};
      ctx.recordSession();
      toast(t('kanbanPending'),'ok');
    });
    render();
  }
  /** Finished board picked from the category: no assembling, and one click puts it straight in. */
  async function loadPreset(id){
    const preset=KANBAN_PRESETS.find(p=>p.id===id);
    if(!preset||family!=='platinum'||locked)return;
    await withLock(async()=>{
      C.requireThat(!!src&&!!info&&!failure,'Open a supported Platinum ROM first');
      const shiny=!!preset.shiny&&kanbanShinyOn(preset.id);
      const blob=await (await fetch(shiny?preset.shiny:preset.image)).blob();
      const {rgba,native}=await readKanbanPng(new File([blob],`kanban-preset-${preset.id}${shiny?'-shiny':''}.png`,{type:'image/png'}));
      // The board arrives finished, so the whole image goes in untouched — no frame fit, no cut-outs.
      const build={mode:'full',holes:[],diameter:K.HOLE_DEFAULT};
      const built=await composeSheet(rgba,build,native);
      const item=kanbanItem(), name=shiny?`${L(preset.name)} · ${t('shiny')}`:L(preset.name);
      // Presets are one-click boards, so they skip the draft step; 应用 stays for custom imports only.
      kanbanDraft=null;
      selection={id:item.id,name,item,rgba:built.rgba,sheet:built.sheet,native,art:rgba,build,choice:preset.id};
      ctx.recordSession();
      toast(t('kanbanApplied'),'ok');
    });
    render();
  }
  /** Pick what to save and at which resolution, then write that layer as a PNG — ROM untouched. */
  function chooseKanbanPngSize(){
    if(locked)return;
    const hasSheet=!!workingSheet();
    const layers=[['board',t('kanbanLayerBoard')],['original',t('kanbanLayerOriginal')],['wire',t('kanbanLayerWire')],['character',t('kanbanLayerCharacter')]];
    const dialog=document.createElement('dialog');
    dialog.className='regional-preview kanban-export-dialog';
    dialog.innerHTML=`<h3>${esc(t('kanbanExport'))}</h3><p class="fine">${esc(t('kanbanExportLayer'))}</p><div class="kanban-layers">${layers.map(([key,label])=>`<button class="ghost small" data-layer="${key}" ${key==='board'&&!hasSheet?'disabled':''} aria-pressed="${key===(hasSheet?'board':'original')}">${esc(label)}</button>`).join('')}</div><p class="fine">${esc(t('kanbanExportSize'))}</p><div class="kanban-sizes">${K.KANBAN_SIZES.map(s=>`<button class="ghost" data-size="${s}">${s} × ${s}</button>`).join('')}</div><button class="ghost small" data-cancel>${esc(t('cancel'))}</button>`;
    let kind=hasSheet?'board':'original';
    dialog.onclick=e=>{
      const hit=e.target?.dataset||{};
      if(hit.layer){
        if(e.target.disabled)return;
        kind=hit.layer;
        for(const b of dialog.querySelectorAll('[data-layer]'))b.setAttribute('aria-pressed',String(b.dataset.layer===kind));
        return;
      }
      if(hit.size){dialog.close();exportBoardPng(Number(hit.size),kind);return;}
      if(hit.cancel!==undefined)dialog.close();
    };
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  async function exportBoardPng(size,kind='board'){
    if(locked)return;
    await withLock(async()=>{
      const canvas=document.createElement('canvas');
      canvas.width=size;canvas.height=size;
      const context=canvas.getContext('2d');
      context.imageSmoothingEnabled=false;
      context.clearRect(0,0,size,size);
      C.requireThat(K.KANBAN_SIZES.includes(size),'Unsupported export size');
      if(kind==='wire'||kind==='character'){
        const source=await (kind==='wire'?wireLayer():characterLayer());
        C.requireThat(source,`The ${kind} reference failed to load`);
        context.drawImage(size===K.KANBAN_SIZE?source:resample(source,size),0,0,size,size);
      }else if(kind==='original'||!workingSheet()){
        const layer=await originLayer(size);
        C.requireThat(layer,'Original signboard asset failed to load');
        context.drawImage(layer,0,0,size,size);
      }else{
        context.drawImage(size===K.KANBAN_SIZE?sheetLayer(workingSheet()):resample(sheetLayer(workingSheet()),size),0,0,size,size);
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      C.requireThat(blob,'PNG encoding failed');
      const base=(sourceName||'').replace(/\.nds$/i,'');
      const template={original:'templateOriginal',wire:'templateWire',character:'templateCharacter'}[kind];
      const name=template?`${t(template)}_${authorName(TEMPLATE_AUTHOR)}.png`
        :base?`${base}_kao_kanban_${size}.png`:`kao_kanban_${size}.png`;
      const result=await saveBytes(name,new Uint8Array(await blob.arrayBuffer()),'png');
      ctx.reportHandoff('png',result,()=>[]);
    });
  }
  async function exportPlatinum(asPatch=false){
    const isPt=family==='platinum';
    if(!src||!info||failure||locked)return;
    const kanbanReady=isPt&&!!selection?.sheet;
    const townReady=gen4TownSource===src&&!!gen4Town&&TM.hasTownMapEdits(gen4Town);
    if(!kanbanReady&&!townReady)return;
    const extension=asPatch?'bps':'nds';
    const job={source:src,info,selection,operation,family,name:sourceName,town:gen4Town};
    await withLock(async()=>{
      const named=await chooseExportName({lang:getLang(),family:job.family,source:job.name,extension,
        suggestion:ctx.exportSuggestion?.(job.family)});
      if(!named)return;
      C.requireThat(job.operation===operation&&job.source===src&&job.selection===selection,'Cancelled');
      const writes=[];
      let builtKanban=null;
      if(kanbanReady){ builtKanban=C.buildPlatinumKanban(job.source,job.selection.rgba,K.KANBAN_SIZE); writes.push(builtKanban.write); }
      if(townReady){ writes.push(...TM.townMapWrites(job.town)); }
      const {rom:out}=rom.buildRom(job.source,writes);
      const O=rom.parseRom(out);
      C.requireThat(O.headerOk,'Exported ROM header check failed');
      if(kanbanReady){
        const stock=rom.parseNarc(rom.readFile(job.source,rom.parseRom(job.source),K.KANBAN_PATH));
        const next=rom.parseNarc(rom.readFile(out,O,K.KANBAN_PATH));
        C.requireThat(next&&next.members.length===stock.members.length,'Exported archive changed its entry count');
        C.requireThat(rom.bytesEqual(next.members[K.KANBAN_MEMBER],builtKanban.entry),'Exported signboard entry does not read back');
        for(let i=0;i<stock.members.length;i++)if(i!==K.KANBAN_MEMBER)C.requireThat(rom.bytesEqual(stock.members[i],next.members[i]),`Export changed archive entry #${i}`);
      }
      const stockR=rom.parseRom(job.source);
      for(const path of [...new Set(writes.map(w=>w.path))]){
        const stock=rom.parseNarc(rom.readFile(job.source,stockR,path));
        const next=rom.parseNarc(rom.readFile(out,O,path));
        C.requireThat(next&&stock&&next.members.length===stock.members.length,'Exported archive changed its entry count');
        const changed=new Map(writes.filter(w=>w.path===path).map(w=>[w.member,w.data]));
        for(let i=0;i<stock.members.length;i++){
          if(changed.has(i))C.requireThat(rom.bytesEqual(next.members[i],changed.get(i)),'Exported town map entry does not read back');
          else C.requireThat(rom.bytesEqual(stock.members[i],next.members[i]),`Export changed archive entry #${i}`);
        }
      }
      let result;
      if(asPatch){
        const bps=rom.makeBps(job.source,out,'RPM Gen4 town map');
        C.requireThat(rom.bytesEqual(rom.applyBps(bps,job.source),out),'BPS roundtrip failed');
        result=await saveBytes(named.name,bps,extension,named.validPickerName);
      }else{
        result=await saveBytes(named.name,out,extension,named.validPickerName);
      }
      ctx.reportHandoff(extension,result,()=>[]);
    });
    pane.querySelector(asPatch?'#rBps':'#rSave')?.focus({preventScroll:true});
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
      let bytes = header, next = { id }, error = '', townNext = null;
      if (id.family === 'firered') {
        bytes = new Uint8Array(await file.arrayBuffer());
        const profiles = await meta();
        try { next = await C.inspectGba(bytes, profiles); } catch (caught) { error = caught.message; }
      } else if (id.family === 'platinum') {
        // Sinnoh exports rebuild texture archives, so the whole ROM has to be in memory.
        bytes = new Uint8Array(await file.arrayBuffer());
        let kanbanError='';
        try { next = C.inspectPlatinumKanban(bytes); } catch (caught) { kanbanError = caught.message; }
        try { townNext = TM.inspectTownMap(bytes,'platinum'); } catch (caught) { if(!kanbanError) error = caught.message; }
        if (kanbanError && townNext) error='';
        else if (kanbanError) error = kanbanError;
      } else if (id.family === 'hgss') {
        bytes = new Uint8Array(await file.arrayBuffer());
        try { townNext = TM.inspectTownMap(bytes,'hgss'); } catch (caught) { error = caught.message; }
      }
      const identity = [id.code, id.revision, ['firered','platinum','hgss'].includes(id.family) ? rom.hex8(rom.crc32(bytes)) : 'inspection'].join(':');
      if (existing && existing.identity !== identity) throw new Error(ctx.romChanged());
      release();
      src = bytes; info = next; sourceName = file.name; failure = error; family = id.family;
      gen4Town = townNext; gen4TownSource = townNext ? bytes : null;
      selection = keep; tab = keepTab ? 'loadouts' : id.family === 'platinum' || id.family === 'hgss' ? 'townmap' : 'surf';
      return { family, identity };
    } catch (error) {
      toast(errText(error.message), 'bad');
      return null;
    }
  }
  function captureWorkspaceQueue() { return { selection, tab }; }
  function restoreWorkspaceQueue(queue) {
    if (queue) { selection = queue.selection; tab = queue.tab; }
  }
  // The core modules raise English messages; every one a user can hit gets a trilingual text here.
  const ERR_RULES=[
    [/^Open a supported Platinum ROM first/,'errOpenRom'],
    [/^PNG required$/,'errPng'],
    [/^PNG too large$/,'errPngSize'],
    [/^Original signboard asset failed to load/,'errOriginMissing'],
    [/reference failed to load/,'errRefMissing'],
    [/^PNG encoding failed$/,'errEncode'],
    [/^Unsupported export size$/,'errExportSize'],
    [/^Exported ROM header check failed$/,'errHeader'],
    [/^Exported archive changed its entry count$/,'errArchiveCount'],
    [/^Exported signboard entry does not read back$/,'errReadback'],
    [/^Export changed archive entry #(\d+)$/,'errEntry'],
    [/^Cancelled$/,'errCancelled'],
    [/^Not a supported Platinum ROM language$/,'errLanguage'],
    [/^Unexpected Platinum ROM size or unit$/,'errRomSize'],
    [/^This ROM has no Sinnoh map texture archive/,'errNoArchive'],
    [/^Unexpected map texture archive$/,'errArchiveShape'],
    [/^This archive has no kao_kanban texture/,'errNoTexture'],
    [/^This archive has no kao_kanban_pl palette/,'errNoPalette'],
    [/^The image has no opaque pixels$/,'errNoOpaque'],
    [/^Unsupported board size (\d+)$/,'errBoardSize'],
    [/^No TEX0 block/,'errTex0'],
    [/^Exported town map entry does not read back$/,'errTownReadback'],
    [/^BPS roundtrip failed$/,'errBpsRoundtrip'],
    [/^TOWN_NO_ARCHIVE$/,'errTownNoArchive'],
    [/^TOWN_BAD_ARCHIVE/,'errTownArchive'],
  ];
  function errText(message){
    for(const [rule,key] of ERR_RULES){
      if(!key)continue;
      const hit=rule.exec(String(message||''));
      if(hit)return t(key).replace('{n}',hit[1]??'');
    }
    return message;
  }
  async function withLock(fn){if(locked)return;locked=true;render();try{await fn();}catch(e){toast(errText(e.message),'bad');}finally{locked=false;render();}}
  async function rgbaFor(sel){return sel.rgba||(sel.item?.source?readPng(sel.item.source):await lapras());}
  async function importAsset(file){if(!file||!activeFR()||ctx.needRom?.(pane))return;await withLock(async()=>{C.requireThat(activeFR(),'FireRed only');C.requireThat(file.type==='image/png'||/\.png$/i.test(file.name),'PNG required');const rgba=await readPng(file);const sheet=buildPaletteLossy(rgba);const warnings=waterReport(sheet.palette);selection={id:'custom',name:file.name,rgba,sheet,warnings,writePalette:true};ctx.recordSession();toast(t('chosen'),'ok');});}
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
  return {render,handleOpen,detachWorkspaceSource: release,captureWorkspaceQueue,restoreWorkspaceQueue,showFireRedLoadouts,renderFlyThumb,loadoutState,isLocked:()=>locked,hasRom:()=>!!src,finishBW:()=>{locked=false;render();},canBWExport:()=>!locked&&family==='bw'&&!!S.rom,flyChange,previewFly,flyItem,FLY_ID,assertFly:C.assertNoFlyConflict,verifyFlyExport:async(src,out,changes)=>{if(changes.some(c=>c.item?.id===FLY_ID||c.key==='item:'+FLY_ID))await C.verifyFlyExport(src,out,changes,await meta());},flyInstalled:()=>{if(!S.rom)return false;try{return ctx.flyFingerprints.every(([member,fp])=>rom.fingerprint(rom.readMember(S.rom.bytes,S.rom.R,'a/1/1/5',member))===fp);}catch{return false;}},family:()=>family};
}

