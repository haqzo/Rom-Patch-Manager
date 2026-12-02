#!/usr/bin/env python3
"""Original diagnostic art + transformations of Haqzo's existing Lapras. No ROM I/O."""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw

PALETTE = [(172,123,65),(255,197,148),(222,148,115),(123,65,65),(65,65,213),(57,57,123),(115,164,197),(106,41,41),(238,238,255),(180,180,213),(255,106,74),(197,57,57),(255,222,90),(189,156,57),(0,0,0)]
DIGITS = ('111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111')

def rgba(c): return (*c,255)
def sheet(): return Image.new('RGBA',(64,96))
def frames():
    for i in range(6):
        yield i, (i%2*32,i//2*32)
def diagnostic(kind):
    im=sheet()
    for i,(x,y) in frames():
        f=Image.new('RGBA',(32,32)); d=ImageDraw.Draw(f)
        ink=rgba(PALETTE[8]); accent=rgba(PALETTE[(i+4)%15]); dark=rgba(PALETTE[14])
        if kind=='numbered':
            d.rectangle((0,0,31,31),fill=accent,outline=ink)
            for k,v in enumerate(DIGITS[i+1]):
                if v=='1':
                    xx=10+k%3*4; yy=6+k//3*4
                    d.rectangle((xx,yy,xx+3,yy+3),fill=ink)
            d.rectangle((1,1,4,4),fill=dark)
        elif kind=='grid':
            d.rectangle((0,0,31,31),outline=ink)
            for p in (8,16,24):
                d.line((p,0,p,31),fill=accent); d.line((0,p,31,p),fill=accent)
            d.rectangle((1,1,4,4),fill=dark); d.point((31,31),fill=accent)
        else:
            # Nonempty PNG accepted by current importer; single-pixel control.
            d.point((0,31),fill=ink)
        im.paste(f,(x,y))
    return im

def lapras(src,kind):
    im=sheet()
    for i,(x,y) in frames():
        f=src.crop((x,y,x+32,y+32))
        if kind=='no-wake':
            # Only the source wake colour below the head. Eye highlights survive.
            for yy in range(20,32):
                for xx in range(32):
                    if f.getpixel((xx,yy))==(248,248,248,255): f.putpixel((xx,yy),(0,0,0,0))
        elif kind=='offset':
            # Conservative translation, preserve every nontransparent pixel.
            dx,dy=((-2,0) if i>=4 else (0,2))
            moved=Image.new('RGBA',(32,32)); moved.paste(f,(dx,dy));
            assert sum(p[3]>0 for p in moved.getdata())==sum(p[3]>0 for p in f.getdata())
            f=moved
        im.paste(f,(x,y))
    return im

def validate(im):
    assert im.size==(64,96) and im.mode=='RGBA'
    pixels=list(im.getdata()); assert {p[3] for p in pixels}<={0,255}
    colors={p[:3] for p in pixels if p[3]}; assert 0<len(colors)<=15
    # Mirror RPM's weighted nearest-palette match and 4bpp tile encoder.
    idx=[0 if not p[3] else min(range(1,16),key=lambda j:sum(w*(a-b)**2 for w,a,b in zip((2,4,3),p[:3],PALETTE[j-1]))) for p in pixels]
    encoded=bytearray()
    for d in range(3):
        for f in range(2):
            for ty in range(0,32,8):
                for tx in range(0,32,8):
                    for y in range(8):
                        for x in range(0,8,2):
                            p=(d*32+ty+y)*64+f*32+tx+x
                            encoded.append(idx[p]|idx[p+1]<<4)
    assert len(encoded)==3072
    return len(colors),len(encoded)

def main():
    p=argparse.ArgumentParser(); p.add_argument('--source',type=Path,default=Path(__file__).resolve().parents[2]/'app/regional/lapras-riderless.png');p.add_argument('--out',type=Path,default=Path('surf-test-output')); a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=True); src=Image.open(a.source).convert('RGBA'); validate(src)
    assets={'01-numbered':diagnostic('numbered'),'02-grid':diagnostic('grid'),'03-minimal':diagnostic('minimal'),'04-lapras-offset':lapras(src,'offset'),'05-lapras-no-wake':lapras(src,'no-wake')}
    for name,im in assets.items():
        colors,size=validate(im); im.save(a.out/(name+'.png')); print(f'{name}: {colors} visible colours, {size} encoded bytes')
if __name__=='__main__': main()
