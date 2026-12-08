/* Experimental regional routing. No ROM assets bundled. */
import * as rom from '../core/rom.js';
import * as kanban from '../core/kanban.js';
import { paletteBytes } from './palette.js';
export const FAMILIES = Object.freeze(['bw','platinum','hgss','firered','emerald']);
const LANG={O:'en',E:'en',P:'en',D:'de',F:'fr',S:'es',I:'it',J:'ja'};
const PREFIX={IRB:['bw','Black'],IRA:['bw','White'],CPU:['platinum','Platinum'],IPK:['hgss','HeartGold'],IPG:['hgss','SoulSilver'],BPR:['firered','FireRed'],BPE:['emerald','Emerald']};
// PokeMMO compatibility policy, separate from native ROM research.
export function libraryMode(family){return family==='bw'?'full':family==='firered'?'experimental':'inspection';}
export function canPatchFamily(family){return ['full','experimental'].includes(libraryMode(family));}
export function regionalSurfEntries(family,lapras,extra=[]){return family==='firered'?[lapras,...extra]:[];}
export function requireFireRed(src,info){
  const id=classify(src);requireThat(id?.family==='firered'&&id.supportedLanguage&&(!info||info.id?.family==='firered'&&info.id.code===id.code&&info.id.revision===id.revision),'Only FireRed regional Surf export is enabled for PokeMMO');return id;
}
export function requireThat(ok,msg){if(!ok)throw new Error(msg);}
export const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export function classify(bytes){
  if(bytes.length<0x200)return null;
  const ds=rom.ascii(bytes,12,4),gba=rom.ascii(bytes,0xac,4);
  for(const [code,isGba] of [[ds,false],[gba,true]]){
    const p=PREFIX[code.slice(0,3)];if(!p)continue;
    if(isGba!==['firered','emerald'].includes(p[0]))continue;
    const lang=LANG[code[3]];
    return {family:p[0],game:p[1],code,lang:lang||null,revision:bytes[isGba?0xbc:0x1e],format:isGba?'gba':'nds',supportedLanguage:!!lang};
  }return null;
}
export function routeFor(family){return family==='platinum'?{path:'data/mmodel/fldeff.narc',member:81,count:201}:family==='hgss'?{path:'a/1/0/3',member:86,count:169}:null;}
export function surfItems(lib){return lib.items.filter(i=>i.cat==='surf'&&!i.archived&&i.writes?.length===1&&i.writes[0].path==='a/0/7/5'&&i.writes[0].member===49&&i.writes[0].file.endsWith('.nsbmd'));}
export function checkBmd(b){
  requireThat(b instanceof Uint8Array&&b.length>=24&&b.length<=64*1024*1024&&rom.magic(b)==='BMD0'&&rom.u32(b,8)===b.length,'Invalid BMD0 model');
  const n=rom.u16(b,14);requireThat(n>0&&n<=8&&16+n*4<=b.length,'Invalid model section count');let mdl=false;
  for(let i=0;i<n;i++){const o=rom.u32(b,16+i*4);requireThat(o>=16+n*4&&o+8<=b.length,'Invalid model section offset');const s=rom.u32(b,o+4);requireThat(s>=8&&o+s<=b.length,'Invalid model section size');if(rom.ascii(b,o,4)==='MDL0')mdl=true;}
  requireThat(mdl,'Missing MDL0');return b;
}
export async function inspectGen4(src,meta){
  const id=classify(src),route=id&&routeFor(id.family);requireThat(id?.supportedLanguage&&route,'Not a supported Generation IV ROM language');
  requireThat(src.length===134217728&&src[0x12]===0,'Unexpected Gen IV ROM size or unit');
  const sha=await sha256(src),profile=meta.gen4.find(p=>p.gameCode===id.code&&p.revision===id.revision&&p.romSize===src.length&&p.sha256===sha);
  requireThat(profile,'This exact Gen IV revision/dump is not verified. Open an audited clean ROM.');
  const R=rom.parseRom(src);requireThat(R.headerOk,'Invalid NDS header CRC');
  const old=rom.readFile(src,R,route.path),N=rom.parseNarc(old);requireThat(N&&N.members.length===route.count&&rom.u32(old,8)===old.length,'Unexpected native Surf archive');
  requireThat(await sha256(N.members[route.member])===profile.surf.stockSha256,'Stock Surf member mismatch');
  return {id,route,profile,R};
}
export async function buildGen4(){throw new Error('Native Gen IV Surf writes disabled: PokeMMO resource use is not verified');}
/* Platinum map texture editing. Only the wild-area self-portrait signboard face
   ("kao_kanban") is writable; every other map texture stays read-only. */
export const KANBAN_TARGET = Object.freeze({path:kanban.KANBAN_PATH,member:kanban.KANBAN_MEMBER,texture:kanban.KANBAN_TEXTURE,palette:kanban.KANBAN_PALETTE,size:kanban.KANBAN_SIZE});
export function inspectPlatinumKanban(src){
  const id=classify(src);requireThat(id?.family==='platinum'&&id.supportedLanguage,'Not a supported Platinum ROM language');
  requireThat(src.length===134217728&&src[0x12]===0,'Unexpected Platinum ROM size or unit');
  // A stale header CRC is normal on a ROM another tool already patched; the export rewrites it.
  const R=rom.parseRom(src);
  requireThat(R.paths.has(kanban.KANBAN_PATH),'This ROM has no Sinnoh map texture archive');
  const N=rom.parseNarc(rom.readFile(src,R,kanban.KANBAN_PATH));
  requireThat(N&&N.members.length>kanban.KANBAN_MEMBER,'Unexpected map texture archive');
  const layout=kanban.readKanban(N.members[kanban.KANBAN_MEMBER]);
  return {id,R,layout,headerOk:R.headerOk};
}
/* Quantise the imported image and rebuild entry 12 with the same untouched blocks.
   Returns the write record plus what the UI reports before exporting. */
export function buildPlatinumKanban(src,rgba,size){
  inspectPlatinumKanban(src);
  return kanban.buildEntry(src,rgba,{size});
}
export async function inspectGba(src,meta){
  const id=classify(src),spec=id&&meta.gba[id.family];requireThat(id?.supportedLanguage&&id.format==='gba'&&spec,'Unsupported GBA game/language');
  requireThat(src.length===16*1024*1024&&src[0xb2]===0x96,'Unexpected GBA ROM size or fixed header byte');let check=0;for(let i=0xa0;i<=0xbc;i++)check=(check-src[i])&255;requireThat(((check-0x19)&255)===src[0xbd],'Invalid GBA header checksum');
  const anchor=Uint8Array.from(spec.anchor),matches=[];let pos=-1;
  while((pos=src.indexOf(anchor[0],pos+1))>=0){if(pos+anchor.length>src.length)break;let same=true;for(let i=1;i<anchor.length;i++)if(src[pos+i]!==anchor[i]){same=false;break;}if(!same)continue;const start=pos-spec.anchorOffset;if(start<0||start+spec.size>src.length||start%4)continue;if(await sha256(src.subarray(start,start+spec.size))===spec.stockSha256)matches.push(start);}
  requireThat(matches.length===1,`Expected exactly one stock Surf sprite block, found ${matches.length}. No changes made.`);
  const offset=matches[0];let paletteOffsets=[],paletteStock=false;
  try{paletteOffsets=paletteTargets(src,spec,{blockStart:offset});paletteStock=true;}catch{/* Palette already custom; export stays blocked until a stock palette is present. */}
  return {id,spec,offset,paletteOffsets,paletteStock};
}
/* Surf palettes live next to the sprite data and are only referenced by this sprite.
   FireRed 1.0 and 1.1 use the same layout but sit 0x70 bytes apart, and the sprite block
   is located by anchor search, so the palette is pinned to the found block instead of an
   absolute address. blockOffset is the baseline (1.1) block start that paletteOffset was
   measured against. */
export function paletteBase(spec,blockStart){
  const anchor=Number.isInteger(spec.blockOffset)?spec.blockOffset:null;
  if(anchor===null||!Number.isInteger(blockStart)||blockStart===anchor)return spec.paletteOffset;
  return spec.paletteOffset+(blockStart-anchor);
}
export function paletteTargets(src,spec,{allowCustom=false,blockStart}={}){
  const base=paletteBase(spec,blockStart);
  requireThat(Number.isInteger(base)&&base>=0x200&&base+32<=src.length,'Missing Surf palette profile');
  const derived=base!==spec.paletteOffset,stock=paletteBytes(spec.palette),current=src.subarray(base+2,base+32);
  requireThat(!(derived&&rom.bytesEqual(current,new Uint8Array(30))),'Surf palette missing at the offset for this ROM revision; open a clean ROM');
  const stockOk=rom.bytesEqual(current,stock);
  // A ROM that is already patched (or a revision whose baseline differs) keeps its own
  // copies in sync, so mirrors are matched against whatever the primary slot holds.
  requireThat(stockOk||allowCustom,'Surf palette is no longer stock; open a clean ROM');
  const ref=stockOk?stock:current;
  const span=Number.isInteger(spec.paletteWindow)?spec.paletteWindow:64,mirrors=[];
  for(let p=Math.max(0,base-span);p<=Math.min(base+span,src.length-32);p++){
    if(p===base)continue;
    if(rom.bytesEqual(src.subarray(p+2,p+32),ref))mirrors.push(p);
  }
  requireThat(mirrors.length<=4,'Too many Surf palette copies; refusing to guess');
  return [base,...mirrors];
}
export function checkSpritePngHeader(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  requireThat(bytes.length >= 24 && signature.every((byte, i) => bytes[i] === byte) &&
    rom.ascii(bytes, 12, 4) === 'IHDR' && bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 0 && bytes[11] === 13,
    'PNG required');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  requireThat(view.getUint32(16) === 64 && view.getUint32(20) === 96, 'Expected transparent 64 × 96 PNG');
}

export function spriteIndices(rgba,palette){
  requireThat(rgba.length===64*96*4,'Expected native 64 × 96 riderless sprite sheet');
  const out=new Uint8Array(64*96),used=new Set();for(let i=0;i<out.length;i++){
    const j=i*4,a=rgba[j+3];requireThat(a===0||a===255,'Sprite transparency must be fully opaque or transparent');if(a===0)continue;
    const [r,g,b]=rgba.subarray(j,j+3);used.add(`${r},${g},${b}`);let best=1,dist=Infinity;
    for(let k=1;k<16;k++){const [x,y,z]=palette[k],d=(r-x)**2*2+(g-y)**2*4+(b-z)**2*3;if(d<dist){best=k;dist=d;}}out[i]=best;
  }requireThat(used.size<=15,'Sprite sheet exceeds 15 visible colours');requireThat(used.size>0,'Sprite sheet is empty');return out;
}
export function encodeSprite(indices,frames){
  requireThat(indices instanceof Uint8Array&&indices.length===64*96&&indices.every(x=>x<16)&&(frames===3||frames===6),'Invalid sprite indices, dimensions or frame count');const out=new Uint8Array(frames*512);let o=0;
  for(let d=0;d<3;d++)for(let f=0;f<(frames===6?2:1);f++)for(let ty=0;ty<32;ty+=8)for(let tx=0;tx<32;tx+=8)for(let y=0;y<8;y++)for(let x=0;x<8;x+=2){const p=(d*32+ty+y)*64+f*32+tx+x;out[o++]=indices[p]|(indices[p+1]<<4);}
  return out;
}
export async function buildGba(src,info,indices,options={}){
  requireFireRed(src,info);
  requireThat(src.length===16*1024*1024&&src[0xb2]===0x96,'Unexpected FireRed ROM size or fixed header byte');
  let check=0;for(let i=0xa0;i<=0xbc;i++)check=(check-src[i])&255;requireThat(((check-0x19)&255)===src[0xbd],'Invalid GBA header checksum');
  const {offset,spec}=info;requireThat(spec.frames===6&&spec.size===3072&&Number.isInteger(offset)&&offset%4===0&&offset>=0x200&&offset+spec.size<=src.length,'Expected FireRed sprite profile');requireThat(await sha256(src.subarray(offset,offset+spec.size))===spec.stockSha256,'Stock sprite block changed');const sprite=encodeSprite(indices,spec.frames);requireThat(sprite.length===spec.size,'Unexpected sprite data size');
  const writes=[{offset,bytes:sprite}];
  if(options.palette){
    requireThat(Array.isArray(options.palette)&&options.palette.length===16&&options.palette.every(c=>Array.isArray(c)&&c.length===3),'Invalid custom palette');
    const bytes=paletteBytes(options.palette);
    for(const target of paletteTargets(src,spec,{allowCustom:options.allowCustom===true,blockStart:offset}))writes.push({offset:target+2,bytes});
  }
  const out=new Uint8Array(src);
  for(const w of writes)out.set(w.bytes,w.offset);
  // Everything outside the reported writes must stay byte-identical.
  const ranges=writes.map(w=>[w.offset,w.offset+w.bytes.length]).sort((a,b)=>a[0]-b[0]);
  let cursor=0;
  for(const [start,end] of ranges){
    requireThat(start>=cursor,'Overlapping Surf export writes');
    requireThat(rom.bytesEqual(out.subarray(cursor,start),src.subarray(cursor,start)),'GBA preservation check failed');
    cursor=end;
  }
  requireThat(rom.bytesEqual(out.subarray(cursor),src.subarray(cursor)),'GBA preservation check failed');
  for(const w of writes)requireThat(rom.bytesEqual(out.subarray(w.offset,w.offset+w.bytes.length),w.bytes),'GBA write verification failed');
  return out;
}
export async function flyWithoutEffects(src,meta){
  const id=classify(src);requireThat(id?.family==='bw'&&id.supportedLanguage,'No Fly Effects supports non-Korean Black/White only');const R=rom.parseRom(src);requireThat(R.headerOk,'Invalid DS header CRC');const path='a/1/1/5',A=rom.parseNarc(rom.readFile(src,R,path));requireThat(A?.members.length===183,'Unexpected Fly archive');
  for(const s of meta.fly.sidecars)requireThat(await sha256(A.members[s.member])===s.sha256,'Stock Fly animation required; restore original compatible Fly bundle first');
  const writes=[];for(const m of meta.fly.models){const stock=A.members[m.member],digest=await sha256(stock);requireThat(digest===m.stockSha256||digest===m.modifiedSha256,'Stock Fly model required; use original compatible ROM');const data=new Uint8Array(stock);if(digest===m.stockSha256)for(const {offset,before} of m.offsets){requireThat(data[offset]===before[0]&&data[offset+1]===before[1],'Stock Fly draw mismatch');data[offset]=0;data[offset+1]=0;}
    requireThat(await sha256(data)===m.modifiedSha256,'No Fly Effects output fingerprint mismatch');writes.push({path,member:m.member,data});}
  return writes;
}
export function assertNoFlyConflict(changes,id='fly-no-effects'){
  const chosen=changes.find(c=>c.item?.id===id||c.key==='item:'+id);if(!chosen)return;const protectedMembers=new Set([58,60,61,62,66,67,68,69,103,104,105,106,107,108,109,110,111,112,113,114]);
  for(const c of changes)if(c!==chosen)for(const w of c.writes)requireThat(w.path!=='a/1/1/5'||(w.member!=null&&Number.isInteger(Number(w.member))&&!protectedMembers.has(Number(w.member))),'No Fly Effects conflicts with another Fly model or animation change');
}

// Verify the actual exported bytes, not just the preflight write list.
export async function verifyFlyExport(src,out,changes,meta){
  const chosen=changes.find(c=>c.item?.id==='fly-no-effects'||c.key==='item:fly-no-effects');
  if(!chosen)return;
  assertNoFlyConflict(changes);
  const path='a/1/1/5',expected=await flyWithoutEffects(src,meta),R=rom.parseRom(src),O=rom.parseRom(out);
  requireThat(O.headerOk&&R.h.code===O.h.code&&R.files.length===O.files.length,'Fly export header/filesystem mismatch');
  const old=rom.readFile(src,R,path),next=rom.readFile(out,O,path),A=rom.parseNarc(old),B=rom.parseNarc(next);
  requireThat(A?.members.length===183&&B?.members.length===183&&rom.bytesEqual(A.btnf,B.btnf),'Fly export archive mismatch');
  const allowed=new Set(changes.filter(c=>c!==chosen).flatMap(c=>c.writes).filter(w=>w.path===path).map(w=>Number(w.member)));
  const wanted=new Map(expected.map(w=>[w.member,w.data]));
  for(let i=0;i<A.members.length;i++){
    if(wanted.has(i))requireThat(rom.bytesEqual(B.members[i],wanted.get(i)),`Fly model #${i} failed export verification`);
    else if(!allowed.has(i))requireThat(rom.bytesEqual(A.members[i],B.members[i]),`Unexpected Fly archive change #${i}`);
  }
  // Refuse a combined export if another archive was relocated over occupied ROM data.
  for(let i=0;i<R.files.length;i++){
    const [a,z]=R.files[i],[b,e]=O.files[i];
    if(a!==b)for(let k=b;k<Math.min(e,src.length);k++)requireThat(src[k]===255,'Combined Fly export would overwrite non-padding ROM bytes; export No Fly Effects separately');
  }
  if(changes.filter(c=>c.writes.length).length===1){
    requireThat(src.length===out.length&&old.byteOffset-src.byteOffset===next.byteOffset-out.byteOffset,'Standalone Fly export changed ROM size or archive position');
    const ranges=expected.map(w=>{const m=A.members[w.member];const start=m.byteOffset-src.byteOffset;return [start,start+m.length];}).sort((a,b)=>a[0]-b[0]);
    let p=0;for(const [a,z] of ranges){requireThat(p<=a&&rom.bytesEqual(src.subarray(p,a),out.subarray(p,a)),'Standalone Fly export changed unrelated ROM bytes');p=z;}
    requireThat(rom.bytesEqual(src.subarray(p),out.subarray(p)),'Standalone Fly export changed unrelated ROM tail');
  }
}
