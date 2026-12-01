import * as R from './reader.mjs';
import {textureMatches,rankPacks,textureNeeds} from './preview-plan.mjs';
// Read-only BTX0 index. Metadata is retained, not full archive/decoded textures.
export function textureSection(bytes){R.need(R.magic(bytes)==='BTX0'||R.magic(bytes)==='BMD0','Expected Nitro texture container');R.need(bytes.length>=20,'Truncated Nitro container');const n=R.u16(bytes,14);R.need(n>0&&n<=8&&16+4*n<=bytes.length,'Invalid Nitro sections');for(let i=0;i<n;i++){const o=R.u32(bytes,16+4*i);if(o+8<=bytes.length&&R.ascii(bytes,o,4)==='TEX0'){const end=o+R.u32(bytes,o+4);R.need(end<=bytes.length&&end>=o+0x40,'Invalid TEX0 size');return o;}}throw Error('Missing TEX0');}
export function textureMetadata(bytes){const off=textureSection(bytes),end=off+R.u32(bytes,off+4);function dictionary(d,min){R.need(d>=off&&d+12<=end,'Invalid texture dictionary');const count=bytes[d+1],hdr=d+12+4*count;R.need(hdr+4<=end,'Invalid texture entries');const stride=R.u16(bytes,hdr),first=hdr+4,names=first+stride*count;R.need(!count||stride>=min,'Invalid texture entry size');R.need(names+16*count<=end,'Invalid texture names');return Array.from({length:count},(_,i)=>({name:R.ascii(bytes,names+i*16,16).split('\0')[0],at:first+i*stride}));}
 const textures=dictionary(off+0x3c,4).map(x=>{const p=R.u16(bytes,x.at+2);return {name:x.name,format:(p>>10)&7,width:8<<((p>>4)&7),height:8<<((p>>7)&7)};});
 const palettes=dictionary(off+R.u32(bytes,off+0x34),2).map(x=>({name:x.name}));return {textures,palettes};}
const cache=new WeakMap();
export async function scanMapPacks(rom,{valid=()=>true,progress=()=>{}}={}){
 if(cache.has(rom))return cache.get(rom);const entry=rom.entries.find(e=>e.path==='a/0/1/4');R.need(entry,'Map texture archive missing');const rows=await R.archive(rom,entry),packs=[],warnings=[];for(let i=0;i<rows.length;i++){if(!valid())throw Error('Cancelled');const e=rows[i];try{const bytes=await R.read(rom.file,e.start,e.end,16*1024*1024);packs.push({member:e.member,...textureMetadata(bytes)});}catch(err){warnings.push({member:e.member,error:err.message});}if(i%8===0||i===rows.length-1)progress(i+1,rows.length);}
 const result={packs,warnings};if(valid())cache.set(rom,result);return result;
}
export async function candidatesFor(rom,loaded,options){const needs=textureNeeds(loaded),result=await scanMapPacks(rom,options);return {needs,ranked:rankPacks(needs,result.packs),warnings:result.warnings};}
export async function bindPack(rom,loaded,member){const entry=rom.entries.find(e=>e.path==='a/0/1/4'),rows=await R.archive(rom,entry),e=rows[member];R.need(e,'Texture member absent');const bytes=await R.read(rom.file,e.start,e.end,16*1024*1024),N=await import('../core/nitro/index.js'),rd=new N.Reader(bytes),pack=N.parseTex0(rd,textureSection(bytes)),{pairs,unresolved}=textureMatches(textureNeeds(loaded),pack),textures=new Map(loaded.textures),failed=[];
 for(const p of pairs){try{const d=N.decodeTexture(rd,pack,p.texture,p.palette);if(!d.rgba)throw Error(d.problem||'decode failed');textures.set(p.name,d);}catch(e){failed.push({name:p.name,error:e.message});}}
 return {loaded:{...loaded,textures},bound:pairs.length-failed.length,unresolved,failed};
}
