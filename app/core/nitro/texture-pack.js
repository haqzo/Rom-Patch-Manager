/* Texture packs: re-tint an existing model by replacing a few of its 8bpp
 * textures with palette-quantised PNG artwork.
 *
 * Geometry (MDL0), every other texture, and every palette not named in the pack
 * stay byte-identical. Anything ambiguous fails closed.
 *
 * Colour is stored on the DS as 5 bits per channel, so a PNG is quantised to
 * that grid on the way in; the pack therefore reproduces the artwork up to
 * 1/8th of the 8-bit range (max 7/255 per channel), which no eye can see.
 */
function requireThat(ok,msg){if(!ok)throw new Error(msg)}

const bitsFor = format => [0,8,2,4,8,0,8,16][format];
const rgb555 = (r,g,b) => ((r>>3)|((g>>3)<<5)|((b>>3)<<10));

/* Quantise RGBA pixels onto the DS 5-bit grid.
 * Index 0 is reserved for transparent pixels, so artwork may use up to 255
 * opaque colours. Returns {indices, palette} where palette is 256 BGR555 words. */
export function quantizePixels(rgba,width,height){
  requireThat(rgba&&rgba.length===width*height*4,"Pixel buffer size mismatch");
  requireThat(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height%8===0&&width%8===0,"Texture must be a multiple of 8 px");
  const lut=new Map(),colours=[],indices=new Uint8Array(width*height);
  for(let i=0;i<indices.length;i++){
    const o=i*4;
    if(rgba[o+3]<128){indices[i]=0;continue}
    const key=rgb555(rgba[o],rgba[o+1],rgba[o+2]);
    let slot=lut.get(key);
    if(slot===undefined){slot=colours.length+1;lut.set(key,slot);colours.push(key)}
    indices[i]=slot;
  }
  requireThat(colours.length>0,"Texture pack has no opaque pixels");
  requireThat(colours.length<=255,"Texture pack uses "+colours.length+" colours, 255 is the limit");
  const palette=new Uint16Array(256);
  colours.forEach((c,i)=>{palette[i+1]=c});
  return {indices,palette,colours:colours.length};
}

/* Which textures of this model the pack replaces, after checking that every
 * requested name exists, keeps its size, and does not share bytes with another
 * texture (shared ranges cannot be re-tinted independently). */
function planTargets(layout,pack){
  requireThat(pack&&Array.isArray(pack.textures)&&pack.textures.length>0,"Empty texture pack");
  const seen=new Set(),targets=[];
  for(const entry of pack.textures){
    const t=layout.textures.find(x=>x.name===entry.name);
    requireThat(t,"Model has no texture named "+entry.name);
    requireThat(!seen.has(entry.name),"Duplicate texture in pack: "+entry.name);
    seen.add(entry.name);
    requireThat(t.format===4,"Only verified 8-bit PNG texture targets are supported: "+entry.name);
    requireThat(entry.width===t.width&&entry.height===t.height,"Texture "+entry.name+" must be "+t.width+"x"+t.height);
    requireThat(t.bytes>0&&t.offset+t.bytes<=layout.physicalTextureSize,"Texture "+entry.name+" has an invalid range");
    const pal=layout.palettes.find(p=>p.name===entry.name);
    requireThat(pal,"Texture "+entry.name+" has no palette");
    requireThat(!layout.textures.some(x=>x.format===5),"Compressed texture layout requires separate validation");
    requireThat(layout.palData+pal.offset+512<=layout.texEnd,"Palette outside TEX0");
    // Palette allocations use the texture's actual depth, not 512 bytes for
    // every palette. Unresolved names retain the conservative maximum.
    const palBytes=p=>{
      const peer=layout.textures.find(x=>x.name===p.name);
      return peer?([0,64,8,32,512,0,16,0][peer.format]||512):512;
    };
    requireThat(!layout.palettes.some(p=>p!==pal&&p.offset<pal.offset+512&&pal.offset<p.offset+palBytes(p)),"Shared palette allocation: "+pal.name);
    requireThat(t.color0Transparent||!entry.rgba.some((v,i)=>i%4===3&&v<128),"Transparent PNG requires a transparent index-zero slot: "+t.name);
    targets.push({t,pal,entry});
  }
  for(const a of targets) for(const b of layout.textures)
    if(b!==a.t&&a.t.offset<b.offset+b.bytes&&b.offset<a.t.offset+a.t.bytes)
      throw new Error("Texture "+a.t.name+" shares bytes with "+b.name);
  return targets;
}

/* Map an 8bpp index buffer down to the texture's real depth. */
function packIndices(indices,format){
  if(format===4)return indices.slice();
  if(format===3){const out=new Uint8Array(Math.ceil(indices.length/2));
    for(let i=0;i<indices.length;i+=2)out[i>>1]=(indices[i]&15)|((indices[i+1]&15)<<4);
    return out}
  if(format===2){const out=new Uint8Array(Math.ceil(indices.length/4));
    for(let i=0;i<indices.length;i+=4)out[i>>2]=(indices[i]&3)|((indices[i+1]&3)<<2)|((indices[i+2]&3)<<4)|((indices[i+3]&3)<<6);
    return out}
  throw new Error("Unsupported texture format "+format);
}

/* Apply a pack to model bytes. pack.textures entries are
 * {name,width,height,rgba}. Returns a new Uint8Array identical in length. */
export function applyTexturePack(base,pack,inspect){
  requireThat(base instanceof Uint8Array,"Invalid model");
  const layout=inspect(base);
  const targets=planTargets(layout,pack);
  const out=base.slice();
  const written=[];

  for(const {t,pal,entry} of targets){
    const {indices,palette,colours}=quantizePixels(entry.rgba,entry.width,entry.height);
    const texel=packIndices(indices,t.format);
    requireThat(texel.length===t.bytes,"Texture "+t.name+" encoded to "+texel.length+" B, expected "+t.bytes);
    const start=layout.texData+t.offset;
    out.set(texel,start);
    written.push([start,start+t.bytes]);
    const pstart=layout.palData+pal.offset;
    requireThat(pstart+512<=layout.texEnd,"Palette "+pal.name+" has an invalid range");
    const bytes=new Uint8Array(512);
    for(let i=0;i<256;i++){bytes[i*2]=palette[i]&255;bytes[i*2+1]=palette[i]>>8}
    out.set(bytes,pstart);
    written.push([pstart,pstart+512]);
    t.colours=colours;
  }

  /* Fail closed: nothing outside the declared ranges may move. */
  for(let i=0;i<base.length;i++){
    if(out[i]===base[i])continue;
    requireThat(written.some(([s,e])=>i>=s&&i<e),"Texture pack would change byte "+i+" outside its textures");
  }
  requireThat(out.length===base.length,"Texture pack changed model length");
  requireThat(base.subarray(layout.m,layout.mdlEnd).every((v,i)=>v===out[layout.m+i]),"Texture pack would modify geometry");
  return out;
}

/* Read back a texture as RGBA so the UI can show what was actually written. */
export function readTexture(base,name,inspect){
  const layout=inspect(base);
  const t=layout.textures.find(x=>x.name===name);
  requireThat(t,"Model has no texture named "+name);
  const pal=layout.palettes.find(p=>p.name===name);
  requireThat(pal,"No palette for "+name);
  const depth=bitsFor(t.format);
  requireThat(t.format===4||t.format===3||t.format===2,"Unsupported texture format "+t.format);
  const rgba=new Uint8ClampedArray(t.width*t.height*4);
  const texel=base.subarray(layout.texData+t.offset,layout.texData+t.offset+t.bytes);
  const at=i=>depth===8?texel[i]:depth===4?((i&1)?texel[i>>1]>>4:texel[i>>1]&15):((i&3)?(texel[i>>2]>>((i&3)*2))&3:texel[i>>2]&3);
  for(let i=0;i<t.width*t.height;i++){
    const c=at(i),o=i*4;
    if(c===0&&t.color0Transparent){rgba[o+3]=0;continue}
    const lo=base[layout.palData+pal.offset+c*2],hi=base[layout.palData+pal.offset+c*2+1],v=lo|(hi<<8);
    rgba[o]=(v&31)<<3;rgba[o+1]=((v>>5)&31)<<3;rgba[o+2]=((v>>10)&31)<<3;rgba[o+3]=255;
  }
  return {width:t.width,height:t.height,rgba};
}
