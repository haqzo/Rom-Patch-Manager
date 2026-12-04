// Read-only experiment: no ROM access and no binary output files.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
function requireThat(ok,msg){if(!ok)throw new Error(msg)}

function inspect(b){
  requireThat(b instanceof Uint8Array && b.length>=24,"Invalid model");
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const need=(o,n)=>requireThat(Number.isSafeInteger(o)&&Number.isSafeInteger(n)&&o>=0&&n>=0&&o+n<=b.length,"Truncated model");
  const u16=o=>{need(o,2);return d.getUint16(o,true)},u32=o=>{need(o,4);return d.getUint32(o,true)};
  const name=(o,n)=>{need(o,n);return String.fromCharCode(...b.subarray(o,o+n)).split("\0")[0]};
  requireThat(name(0,4)==="BMD0","Expected BMD0");
  const count=u16(14);requireThat(count>=2&&count<=16,"Unexpected section count");
  const sections=Array.from({length:count},(_,i)=>u32(16+i*4));
  const m=sections.find(o=>name(o,4)==="MDL0"),t=sections.find(o=>name(o,4)==="TEX0");
  requireThat(m!==undefined&&t!==undefined,"MDL0 or TEX0 missing");
  const mdlEnd=m+u32(m+4),texEnd=t+u32(t+4);need(m,mdlEnd-m);need(t,texEnd-t);
  requireThat(mdlEnd<=t||texEnd<=m,"Overlapping model sections");
  const texData=t+u32(t+20),palData=t+u32(t+56);
  requireThat(texData>=t+60&&texData<=palData&&palData<=texEnd,"Invalid texture data bounds");
  function dict(o,min){
    requireThat(o>=t&&o+12<=texEnd,"Invalid dictionary");
    const n=b[o+1],h=o+12+n*4,e=u16(h),start=h+4;
    requireThat(e>=min&&start+n*e+n*16<=texEnd,"Invalid dictionary entries");
    const entries=Array.from({length:n},(_,i)=>({name:name(start+n*e+i*16,16),o:start+i*e}));
    requireThat(new Set(entries.map(x=>x.name)).size===n,"Ambiguous resource names");
    return entries;
  }
  const textures=dict(t+60,8).map(x=>{
    const p=u16(x.o+2),width=8<<((p>>4)&7),height=8<<((p>>7)&7),format=(p>>10)&7,offset=u16(x.o)*8;
    const bits=[0,8,2,4,8,0,8,16][format];
    return {name:x.name,width,height,format,offset,bytes:width*height*bits/8,color0Transparent:!!(p&8192)};
  });
  const palettes=dict(t+u32(t+52),4).map(x=>({name:x.name,offset:u16(x.o)*8}));
  return {m,mdlEnd,t,texEnd,texData,palData,declaredTextureSize:u16(t+12)*8,physicalTextureSize:palData-texData,textures,palettes};
}

function rangesOverlap(a,b){return a.offset<b.offset+b.bytes&&b.offset<a.offset+a.bytes}

function simulateWind(bytes){
  const p=inspect(bytes),targets=p.textures.filter(t=>t.name.startsWith("fly_effect"));
  requireThat(targets.length>0,"No matching wind textures");
  requireThat(p.textures.every(t=>t.format!==5&&t.bytes>0&&t.offset+t.bytes<=p.physicalTextureSize),"Unsupported or invalid texture range");
  requireThat(targets.every(t=>t.format===1||t.format===6||t.format===7||([2,3,4].includes(t.format)&&t.color0Transparent)),"Unsupported transparency encoding");
  const conflicts=targets.flatMap(a=>p.textures.filter(b=>a!==b&&rangesOverlap(a,b)).map(b=>[a.name,b.name]));
  requireThat(!conflicts.length,"Shared texture ranges: "+JSON.stringify(conflicts));
  const out=bytes.slice();
  for(const t of targets){
    const start=p.texData+t.offset,end=start+t.bytes;
    if(t.format===1||t.format===6){const mask=t.format===1?31:7;for(let i=start;i<end;i++)out[i]&=mask;}
    else if(t.format===7){for(let i=start+1;i<end;i+=2)out[i]&=127;}
    else out.fill(0,start,end);
  }
  let changed=0;
  for(let i=0;i<bytes.length;i++)if(out[i]!==bytes[i]){
    requireThat(targets.some(t=>i>=p.texData+t.offset&&i<p.texData+t.offset+t.bytes),"Unexpected mutation");changed++;
  }
  for(const t of targets){const start=p.texData+t.offset,end=start+t.bytes;
    if(t.format===1||t.format===6){const bits=t.format===1?5:3;for(let i=start;i<end;i++)requireThat((out[i]>>bits)===0,"Nontransparent texel");}
    else if(t.format===7){for(let i=start+1;i<end;i+=2)requireThat((out[i]&128)===0,"Nontransparent texel");}
    else for(let i=start;i<end;i++)requireThat(out[i]===0,"Nontransparent texel");
  }
  return {out,changed,targets:targets.map(({name,width,height,format})=>({name,width,height,format}))};
}

function equal(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i])}

function reconstructSameLayout(base,variant){
  const a=inspect(base),b=inspect(variant);
  requireThat(base.length===variant.length&&a.m===b.m&&a.mdlEnd===b.mdlEnd&&a.t===b.t&&a.texEnd===b.texEnd&&a.texData===b.texData&&a.palData===b.palData,"Different model layout");
  requireThat(equal(base.subarray(a.m,a.mdlEnd),variant.subarray(b.m,b.mdlEnd)),"Different MDL0");
  requireThat(JSON.stringify(a.textures)===JSON.stringify(b.textures)&&JSON.stringify(a.palettes)===JSON.stringify(b.palettes),"Different texture layout");
  requireThat(a.textures.every(t=>t.format!==5&&t.bytes>0&&t.offset+t.bytes<=a.physicalTextureSize),"Unsupported or invalid texture range");
  requireThat(a.textures.every((t,i)=>a.textures.every((u,j)=>i===j||!rangesOverlap(t,u))),"Shared texture ranges");
  const out=base.slice();
  for(const t of a.textures)out.set(variant.subarray(b.texData+t.offset,b.texData+t.offset+t.bytes),a.texData+t.offset);
  const offsets=[...new Set(a.palettes.map(p=>p.offset))].sort((x,y)=>x-y);
  requireThat(offsets.every(o=>o>=0&&a.palData+o<a.texEnd),"Invalid palette range");
  for(let i=0;i<offsets.length;i++){const o=offsets[i],end=offsets[i+1]??(a.texEnd-a.palData);out.set(variant.subarray(b.palData+o,b.palData+end),a.palData+o);}
  requireThat(equal(out,variant),"Changes outside supported texture/palette ranges");
  return out;
}
const fly = [["Charizard take-off","97982c8c00287548"],["Charizard landing","d9d6fc5187c9720b"],["Rayquaza take-off","c7c401248fdf7bf8"],["Rayquaza landing","2981d8d222a55867"],["Rayquaza extra","7a1fc302d1d33e78"],["Flying Sword","a9306785ca53888f"]];
function audit(get){
  const results=[];
  for(const [label,id] of fly){try{const bytes=get(id),r=simulateWind(bytes);requireThat(equal(simulateWind(r.out).out,r.out),"Not idempotent");requireThat(label!=="Flying Sword","Expected overlap to block Sword");results.push({label,pass:true,changed:r.changed,targets:r.targets});}catch(e){if(label!=="Flying Sword"||!String(e.message).startsWith("Shared texture ranges"))throw e;results.push({label,pass:false,expectedBlock:true,reason:e.message});}}
  const normal=get("e86720f58761a369"),shiny=get("79aee12083c38216");
  requireThat(equal(reconstructSameLayout(normal,shiny),shiny),"Mantine reconstruction failed");
  const floor=inspect(get("cb0f4a913ceb145f")),screen=inspect(get("526a6091ddc59498"));
  requireThat(floor.textures.some(t=>t.name==="cs1_png"&&t.format===2),"Floor baseline changed");
  requireThat(screen.physicalTextureSize===1048576&&screen.declaredTextureSize===0,"Floorless baseline changed");
  return {fly:results,mantine:"exact byte-for-byte reconstruction",templates:{floor:floor.textures,screen:{declared:screen.declaredTextureSize,physical:screen.physicalTextureSize}}};
}
const result = audit(id => new Uint8Array(readFileSync(fileURLToPath(new URL('../../app/library/files/'+id+'.nsbmd',import.meta.url)))));
console.log(JSON.stringify(result,null,2));
