// Read-only bounded file/Blob reader; does not import the patch engine.
export const need=(v,m)=>{if(!v)throw new Error(m);};
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
export const u16=(b,o)=>dv(b).getUint16(o,true),u32=(b,o)=>dv(b).getUint32(o,true);
export const ascii=(b,o=0,n=b.length-o)=>String.fromCharCode(...b.subarray(o,o+n));
export const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
export const sha=async b=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',b)));
export function crc16(b){let c=65535;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xa001:0);}return c;}
export function magic(b){const s=ascii(b,0,Math.min(4,b.length));return /^[\x20-\x7e]{4}$/.test(s)?s:'0x'+hex(b.subarray(0,4));}
export const KNOWN=new Set(['BMD0','BCA0','BTX0','BTA0','BTP0','BMA0','BVA0','RGCN','RLCN','RCSN','RECN','RNAN','RTFN','NARC','SDAT']);
const NDS=new Set(['IRB','IRA','IRE','IRD','CPU','IPK','IPG']);
const GBA=new Set(['BPR','BPE']);
const LANG={O:'en',E:'en',P:'en',D:'de',F:'fr',S:'es',I:'it',J:'ja',K:'ko'};
const MAX=64*1024*1024;
export async function read(file,start,end,limit=MAX){need(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>=start&&end<=file.size&&end-start<=limit,'Invalid or oversized read');const b=new Uint8Array(await file.slice(start,end).arrayBuffer());need(b.length===end-start,'Short read');return b;}
export async function openROM(file){
 need(file.size>=512&&file.size<=1024*1024*1024,'Expected extracted GBA or NDS ROM (maximum 1 GiB)');const h=await read(file,0,512);const d=ascii(h,12,4),g=ascii(h,172,4);
 if(GBA.has(g.slice(0,3))&&h[178]===0x96){let c=0;for(let i=160;i<=188;i++)c=(c-h[i])&255;need(((c-25)&255)===h[189],'GBA header checksum invalid');return {file,code:g,lang:LANG[g[3]]||'?',revision:h[188],format:'gba',entries:[],mode:'native-header-only'};}
 need(NDS.has(d.slice(0,3)),'Unrecognized Nintendo DS game code');need(crc16(h.subarray(0,350))===u16(h,350),'NDS header CRC invalid');
 const fo=u32(h,64),fs=u32(h,68),ao=u32(h,72),as=u32(h,76);need(fo>=512&&ao>=512&&fs>=8&&as%8===0&&as>0&&fs<=16*1024*1024&&as<=8*1024*1024,'Invalid filesystem table dimensions');need(fo+fs<=file.size&&ao+as<=file.size&&(fo+fs<=ao||ao+as<=fo),'Filesystem tables overlap or exceed file');
 const [fnt,fat]=await Promise.all([read(file,fo,fo+fs),read(file,ao,ao+as)]);const count=as/8,dirs=u16(fnt,6);need(dirs>=1&&dirs<=4096&&dirs*8<=fnt.length,'Invalid FNT directory count');const entries=[],seenDirs=new Set(),seenIds=new Set(),paths=new Set();
 function walk(id,prefix,depth){need(depth<=32&&id>=0xf000&&id<0xf000+dirs&&!seenDirs.has(id),'Invalid/cyclic FNT directory');seenDirs.add(id);const o=(id-0xf000)*8;let p=u32(fnt,o),fid=u16(fnt,o+4);need(p>=dirs*8&&p<fnt.length,'Invalid FNT string offset');while(true){need(p<fnt.length,'Unterminated FNT');const t=fnt[p++];if(!t)break;const n=t&127;need(n>0&&p+n<=fnt.length,'Invalid FNT name');const name=ascii(fnt,p,n);need(!/[\\/\x00-\x1f]/.test(name)&&name!=='.'&&name!=='..','Invalid FNT path');p+=n;const path=prefix+name;if(t&128){need(p+2<=fnt.length,'Truncated FNT directory');const child=u16(fnt,p);p+=2;walk(child,path+'/',depth+1);}else{need(fid<count&&!seenIds.has(fid)&&!paths.has(path),'Duplicate or invalid FAT entry');seenIds.add(fid);paths.add(path);const start=u32(fat,fid*8),end=u32(fat,fid*8+4);need(start<=end&&end<=file.size,'FAT entry outside ROM');entries.push({path,id:fid++,start,end,size:end-start});}}}
 walk(0xf000,'',0);return {file,code:d,lang:LANG[d[3]]||'?',revision:h[30],format:'nds',mode:'native-read-only',entries:entries.sort((a,b)=>a.id-b.id),fatCount:count};
}
export async function archive(R,entry){
 const f=R.file,{start,end,size}=entry;need(size>=16,'File too small');const h=await read(f,start,start+16);need(ascii(h,0,4)==='NARC'&&u16(h,4)===0xfffe,'Not a supported NARC');const hs=u16(h,12),num=u16(h,14);need(hs>=16&&hs<=size&&num===3,'Invalid NARC header');let p=start+hs,table=null,img=null,tail=0;const declared=u32(h,8);need(declared<=size&&declared>=hs,'Invalid NARC declared size');
 for(let k=0;k<num;k++){need(p+8<=end,'Truncated NARC chunk');const sh=await read(f,p,p+8),type=ascii(sh,0,4),len=u32(sh,4);need(len>=8&&p+len<=end,'Invalid NARC chunk length');if(type==='BTAF'){need(!table&&len>=12&&len<=1024*1024,'Invalid BTAF');table=await read(f,p+8,p+len);}else if(type==='GMIF'){need(!img&&k===num-1,'Invalid GMIF');img=[p+8,p+len];tail=end-(p+len);need(tail<=8,'Unexpected NARC trailing bytes');}else need(type==='BTNF','Unknown NARC chunk');p+=len;}
 need(table&&img,'Missing NARC table or image');const n=u16(table,0);need(4+n*8<=table.length,'Truncated NARC table');const members=[];for(let i=0;i<n;i++){const a=u32(table,4+i*8),z=u32(table,8+i*8);need(a<=z&&img[0]+z<=end&&img[0]+z<=img[1]+tail,'NARC member outside data');members.push({path:entry.path,member:i,start:img[0]+a,end:img[0]+z,size:z-a});}return members;
}
export async function classifyEntry(R,e){return magic(await read(R.file,e.start,Math.min(e.end,e.start+4)));}
export async function details(R,e){const b=await read(R.file,e.start,e.end);return {path:e.path,member:e.member??null,size:b.length,magic:magic(b),sha256:await sha(b)};}
export async function listArchives(R,progress=()=>{}){const list=[];for(let i=0;i<R.entries.length;i+=48){const batch=R.entries.slice(i,i+48);const values=await Promise.all(batch.map(async e=>({...e,magic:await classifyEntry(R,e)})));list.push(...values);progress(list.length,R.entries.length);}return list;}
export function routeHint(code,path,member){const p=code.slice(0,3);if(['IRB','IRA'].includes(p)){if(path==='a/0/1/1')return 'BW shared battle resources';if(path==='a/0/7/5'&&member===49)return 'BW Surf mount';if(path==='a/1/1/5')return 'BW field animation / HM resources';}return 'Native resource — PokeMMO use unverified';}
// Search exactly one comparison archive, filtering by length before hashing. Never guesses a runtime role.
export async function findArchiveMatches(src,e,target,targetPath){const path=targetPath||e.path,entry=target.entries.find(x=>x.path===path);need(entry,'Comparison path not present');const wanted=await details(src,e),candidates=await archive(target,entry),matches=[];for(const m of candidates){if(m.size!==wanted.size)continue;if(await classifyEntry(target,m)!==wanted.magic)continue;const d=await details(target,m);if(d.sha256===wanted.sha256)matches.push(d);}return matches;}
