/* Catalog groups retain existing item IDs for legacy presets, loadouts and previews.
 * A texture variant must land on exactly the same slots as its base, so the
 * geometry, animations and every other file travel unchanged. Being a single
 * Surf model is not required: Fly models repeat one model across several
 * members and are just as safe. */
export const DEFAULT_APPEARANCES = [
 {base:'surf-mantine',variants:[{id:'surf-mantine-shiny',kind:'texture',name:{en:'Shiny',es:'Variocolor',zh:'异色'}}]},
 {base:'surf-kyogre',variants:[{id:'surf-kyogre-big',kind:'model',name:{en:'Big',es:'Grande',zh:'大型'}}]}
];
const own=(x,k)=>Object.hasOwn(x,k);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const label=x=>plain(x)&&Object.keys(x).length===3&&['en','es','zh'].every(k=>typeof x[k]==='string'&&x[k].trim()&&x[k].length<=64);
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,95}$/.test(x);
const sameSlots=(a,b)=>!!a?.writes?.length&&a.writes.length===b.writes.length&&
 a.writes.every((w,i)=>w.path===b.writes[i].path&&Number(w.member)===Number(b.writes[i].member));
export function validateAppearanceGroups(lib,groups){
 if(!Array.isArray(groups)||groups.length>100)throw Error('Invalid appearance groups');
 const seen=new Set(),items=new Map(lib.items.filter(x=>!x.archived).map(x=>[x.id,x]));
 for(const g of groups){
  if(!plain(g)||Object.keys(g).some(k=>!['base','variants'].includes(k))||!slug(g.base)||!items.has(g.base)||seen.has(g.base)||!Array.isArray(g.variants)||!g.variants.length||g.variants.length>20)throw Error('Invalid appearance group base');
  seen.add(g.base);
  const base=items.get(g.base);
  for(const v of g.variants){
   if(!plain(v)||Object.keys(v).some(k=>!['id','kind','name'].includes(k))||!slug(v.id)||seen.has(v.id)||!items.has(v.id)||!['texture','model'].includes(v.kind)||!label(v.name))throw Error('Invalid appearance variant: '+v?.id);
   const variant=items.get(v.id);
   if(variant.cat!==base.cat)throw Error('Appearance variant changes category: '+v.id);
   if(v.kind==='texture'&&!sameSlots(base,variant))throw Error('Texture variants must replace the same slots as their base: '+v.id);
   seen.add(v.id);
  }
 }
 return groups;
}
export function appearanceGroups(lib){
 const configured=lib.appearanceGroups??DEFAULT_APPEARANCES;
 const out=[];
 for(const g of configured){try{validateAppearanceGroups(lib,[...out,g]);out.push(g);}catch{/* Unavailable groups leave standalone cards visible. */}}
 return out;
}
export function groupFor(lib,id){return appearanceGroups(lib).find(g=>g.base===id||g.variants.some(v=>v.id===id));}
export function textureBase(lib,id){
 const g=groupFor(lib,id);return g?.variants.some(v=>v.id===id&&v.kind==='texture')?lib.items.find(x=>x.id===g.base):null;
}
export function groupedSurfItems(lib,items,selected,drafts){
 const groups=appearanceGroups(lib),byId=new Map(items.map(x=>[x.id,x]));
 const output=[];
 for(const item of items){
  const g=groups.find(g=>g.base===item.id||g.variants.some(v=>v.id===item.id));
  if(!g||!byId.has(g.base)){output.push(item);continue;}
  if(item.id!==g.base)continue;
  const members=[g.base,...g.variants.map(v=>v.id)];
  const chosen=members.includes(selected)?selected:drafts[g.base];
  output.push(byId.get(members.includes(chosen)?chosen:g.base)||item);
 }
 return output;
}
