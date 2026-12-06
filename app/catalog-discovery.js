/* Local discovery data: export handoffs, never unique players or global downloads. */
export const labels={
 overview:{en:'Overview',es:'Resumen',zh:'概览'},
 overviewHint:{en:'Everything available for this ROM library. Open a category to customize it.',es:'Todo lo disponible para esta biblioteca de ROM.',zh:'此 ROM 库的全部可用功能。'},
 filters:{en:'Filters & sort',es:'Filtros y orden',zh:'筛选与排序'},
 grid:{en:'Columns',es:'Columnas',zh:'列数'}, auto:{en:'Auto',es:'Automático',zh:'自动'},
 assets:{en:'catalog entries',es:'elementos del catálogo',zh:'目录项目'},
 new:{en:'New',es:'Nuevo',zh:'新增'}, updated:{en:'Updated',es:'Actualizado',zh:'最近更新'},
 recent:{en:'New in last 14 days',es:'Nuevo en los últimos 14 días',zh:'最近14天新增'}, whatsNew:{en:"What's new",es:'Novedades',zh:'最新动态'}, newVariant:{en:'New variant',es:'Nueva variante',zh:'新增变体'},
 local:{en:'Local exports',es:'Exportaciones locales',zh:'本地导出'},
 most:{en:'Most exported on this device',es:'Más exportados en este dispositivo',zh:'本设备导出最多'},
 used:{en:'Previously exported here',es:'Exportados aquí anteriormente',zh:'此前在本设备导出'},
 discovery:{en:'Discover',es:'Descubrir',zh:'发现'},
 appearance:{en:'Appearance',es:'Apariencia',zh:'外观'}, variants:{en:'Has variants',es:'Con variantes',zh:'有其他形态'},
 verification:{en:'Verification',es:'Verificación',zh:'验证'}, certified:{en:'Team tested',es:'Probado por el equipo',zh:'团队已测试'},
 unverified:{en:'Not team-certified',es:'Sin certificación del equipo',zh:'未获团队认证'},
 info:{en:'Counts are local export handoffs, not community downloads or unique players. New and Updated badges expire after 14 days.',es:'Las cifras son exportaciones locales, no descargas comunitarias. Las etiquetas de novedades caducan a los 14 días.',zh:'统计为本地导出次数，并非社区下载量。新增和更新标签14天后消失。'},
 experimental:{en:'Experimental',es:'Experimental',zh:'实验性'}, inspection:{en:'Inspection only',es:'Solo inspección',zh:'仅检查'}
};
const STORAGE='rpm.discovery.exports.v1', DENSITY='rpm.discovery.columns.v1';
export function recentDate(date,now=Date.now(),days=30){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const ms=Date.parse(date);return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date&&ms<=now&&now-ms<days*86400000;
}
export function normalizeCounts(raw){
 const out=Object.create(null);
 if(raw&&typeof raw==='object'&&!Array.isArray(raw))for(const [id,n] of Object.entries(raw).slice(0,10000))
  if(/^[a-z0-9][a-z0-9-]{0,95}$/.test(id)&&Number.isSafeInteger(n)&&n>0)out[id]=n;
 return out;
}
let counts=Object.create(null);try{counts=normalizeCounts(JSON.parse(localStorage.getItem(STORAGE)||'{}'));}catch{}
export const usage=id=>counts[id]||0;
export function recordExports(ids){
 for(const id of new Set(ids||[]))if(typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,95}$/.test(id))counts[id]=Math.min(Number.MAX_SAFE_INTEGER,usage(id)+1);
 try{localStorage.setItem(STORAGE,JSON.stringify(counts));}catch{}
}
const allowed=['auto','1','2','3','4','5','6'];
let density='auto';try{const v=localStorage.getItem(DENSITY);if(allowed.includes(v))density=v;}catch{}
export function densityControl(L,esc){
 return '<label class="catalog-filter density-control">'+esc(L(labels.grid))+' <select data-grid-density aria-label="'+esc(L(labels.grid))+'">'+allowed.map(v=>'<option value="'+v+'" '+(v===density?'selected':'')+'>'+esc(v==='auto'?L(labels.auto):v)+'</option>').join('')+'</select></label>';
}
export function initDensity(){
 document.body.dataset.catalogDensity=density;
 document.addEventListener('change',e=>{
  if(!e.target.matches('[data-grid-density]')||!allowed.includes(e.target.value))return;
  density=e.target.value;document.body.dataset.catalogDensity=density;
  for(const s of document.querySelectorAll('[data-grid-density]'))s.value=density;
  try{localStorage.setItem(DENSITY,density);}catch{}
 });
}
export function activityStatus(metadata,now=Date.now()){
 if(recentDate(metadata?.added,now,14))return 'new';
 if(recentDate(metadata?.updated,now,14))return 'updated';
 return '';
}
export function activityMetadata(lib,id){
 return {...lib?.experience?.metadata?.[id],...lib?.activity?.[id]};
}
export function badges(id,metadata,L,esc){
 const b=[];
 const status=activityStatus(metadata);
 if(status)b.push('<span class="discovery-badge discovery-'+status+'">'+esc(L(labels[status]))+'</span>');
 const n=usage(id);
 if(n)b.push('<span class="discovery-count">'+esc(L(labels.local))+': '+n+'</span>');
 return b.join('');
}
export function overviewHtml(entries,L,esc,icon){
 return '<div class="overview-grid">'+entries.map(e=>'<button type="button" class="overview-card" data-overview-tab="'+esc(e.id)+'">'+icon(e.icon)+'<span><b>'+esc(e.name)+'</b><small>'+esc(e.hint||'')+'</small>'+(Number.isInteger(e.count)?'<small class="overview-count">'+e.count+' '+esc(L(labels.assets))+'</small>':'')+(e.activity?'<small>'+esc(e.activity)+'</small>':'')+'</span><span aria-hidden="true">›</span></button>').join('')+'</div>';
}
