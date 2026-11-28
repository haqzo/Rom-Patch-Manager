#!/usr/bin/env python3
"""V6 batch runner. Requires Python 3 and a JDK; no pip packages. Does not edit ROMs or Git."""
import argparse, hashlib, json, os, re, shutil, struct, subprocess, sys, tempfile, zipfile, zlib
from pathlib import Path
import xml.etree.ElementTree as ET

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
NS='http://www.collada.org/2005/11/COLLADASchema'
ET.register_namespace('', NS)
CONFIG=HERE/'local-config.json'
SAMPLE=['P00B']
REPRESENTATIVE=['P00B','P04C','P05D','P12D','P19D','P22B','P25D','P28D']

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def need(ok,msg):
    if not ok: raise ValueError(msg)
def read_json(p): return json.loads(p.read_text(encoding='utf-8'))
def write_json(p,v):
    temp=p.with_name(p.name+'.tmp');temp.write_text(json.dumps(v,indent=2)+'\n',encoding='utf-8');os.replace(temp,p)
def local(rel):
    p=(ROOT/rel).resolve();need(ROOT in p.parents and p.is_file(),f'Missing/unsafe source: {rel}');return p

def check_png(p):
    b=p.read_bytes();need(b[:8]==b'\x89PNG\r\n\x1a\n',f'{p.name}: invalid PNG');i=8;palette=False;end=False
    while i+12<=len(b):
        n=struct.unpack_from('>I',b,i)[0];k=b[i+4:i+8];need(i+12+n<=len(b),'Truncated PNG chunk');d=b[i+8:i+8+n]
        need((zlib.crc32(k+d)&0xffffffff)==struct.unpack_from('>I',b,i+8+n)[0],f'{p.name}: PNG CRC mismatch')
        if k==b'IHDR':
            need(len(d)==13 and struct.unpack_from('>II',d)==(128,128) and d[9]==3,f'{p.name}: expected indexed 128x128 PNG')
        elif k==b'PLTE': need(0<len(d)<=768 and len(d)%3==0,'Invalid palette');palette=True
        elif k==b'tRNS': need(all(x==255 for x in d),f'{p.name}: transparency not supported in this pack')
        elif k==b'IEND': end=True;break
        i+=12+n
    need(palette and end,f'{p.name}: missing palette or IEND')

def source(row):
    ident=row['model'];d=local(row['dae']);p=local(row['texture']);need(d.name==ident+'.dae' and p.name==ident+'_tex.png' and d.parent==p.parent,'Unexpected source names')
    root=ET.parse(d).getroot();need(root.tag=='{'+NS+'}COLLADA',f'{ident}: invalid COLLADA root'); imgs=root.findall('.//{'+NS+'}library_images/{'+NS+'}image')
    need(len(imgs)==1 and imgs[0].findtext('{'+NS+'}init_from')==p.name,f'{ident}: texture reference mismatch')
    need(len(root.findall('.//{'+NS+'}triangles'))==1,f'{ident}: expected one triangle mesh')
    check_png(p);return d,p,root

def manifest():
    rows=read_json(ROOT/'manifest.json');expected={f'P{i:02d}{o}' for i in range(34) for o in 'ABCD'};need(len(rows)==136 and {r['model'] for r in rows}==expected,'Unexpected V6 manifest IDs');need(all(r['export_name']==r['model']+'.nsbmd' for r in rows),'Unexpected export names');return sorted(rows,key=lambda r:r['model'])

def jarpath(v):
    p=Path(v.strip().strip('"').strip("'")).expanduser().resolve();need(p.is_file() and zipfile.is_zipfile(p),f'Invalid JAR: {p}');return p

def configure(args):
    if args.setup or args.ctrmap or args.plugin or args.extra_jar:
        old=read_json(CONFIG) if CONFIG.exists() else {}
        ce=args.ctrmap or old.get('ctrmap');gv=args.plugin or old.get('plugin')
        if not ce: ce=input('Full path to CTRMap.jar: ')
        if not gv: gv=input('Full path to CTRMapV.jar: ')
        extras=args.extra_jar or old.get('extra_jars',[])
        config={'ctrmap':str(jarpath(ce)),'plugin':str(jarpath(gv)),'extra_jars':[str(jarpath(x)) for x in extras]}
        write_json(CONFIG,config)
    else:
        need(CONFIG.exists(),'Run --setup first, or supply --ctrmap and --plugin.');config=read_json(CONFIG)
    jars=[jarpath(config['ctrmap']),jarpath(config['plugin'])]+[jarpath(x) for x in config['extra_jars']]
    for exe in ('java','javac'):need(shutil.which(exe),f'{exe} not found; install a JDK (not just JRE).')
    return jars

def command(cmd,log):
    result=subprocess.run([str(x) for x in cmd],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,errors='replace')
    log.write_text(result.stdout,encoding='utf-8')
    if result.returncode: print(result.stdout[-7000:],file=sys.stderr);raise RuntimeError(f'Command failed ({result.returncode}); see {log}')
    return result.stdout

def main():
    ap=argparse.ArgumentParser(description=__doc__);mode=ap.add_mutually_exclusive_group(required=True)
    for m in ['setup','preflight','sample','representative','all']:mode.add_argument('--'+m,action='store_true')
    mode.add_argument('--models',nargs='+',metavar='MODEL');mode.add_argument('--inspect',type=Path,metavar='NSBMD')
    ap.add_argument('--ctrmap');ap.add_argument('--plugin');ap.add_argument('--extra-jar',action='append');ap.add_argument('--out',type=Path,default=ROOT/'exports-v6');args=ap.parse_args()
    rows=manifest();byid={r['model']:r for r in rows}
    if args.preflight:
        for r in rows:source(r)
        print('136/136 source DAE/PNG pairs passed manifest, reference, PNG dimensions, palette and CRC checks. No CTRMap run.');return
    jars=configure(args);out=args.out.resolve();need(out!=ROOT and (ROOT/'models').resolve() not in [out,*out.parents], 'Refusing to write into source models')
    out.mkdir(parents=True,exist_ok=True);logs=out/'logs';logs.mkdir(exist_ok=True)
    key=hashlib.sha256((''.join(sha(j) for j in jars)+sha(HERE/'CTRMapBatch.java')).encode()).hexdigest()
    with tempfile.TemporaryDirectory(prefix='rpm-ctrmap-') as tmp:
        tmp=Path(tmp);classes=tmp/'classes';classes.mkdir();cp=os.pathsep.join(map(str,jars));runtime=os.pathsep.join([str(classes),cp]);
        command(['javac','-encoding','UTF-8','-cp',cp,'-d',classes,HERE/'CTRMapBatch.java'],logs/'compile.log')
        java=['java','-Djava.awt.headless=true','-cp',runtime,'CTRMapBatch']
        if args.setup:print('Setup saved; Java helper compiled against your actual CTRMap JARs. Run --sample next.');return
        if args.inspect:
            print(command(java+['--inspect',args.inspect.resolve()],logs/'inspect.log'));return
        ids=sorted(byid) if args.all else REPRESENTATIVE if args.representative else SAMPLE if args.sample else [x.upper() for x in args.models]
        need(len(ids)==len(set(ids)) and set(ids)<=set(byid),'Unknown or repeated model ID')
        receipts_path=out/'receipts.json';receipts=read_json(receipts_path) if receipts_path.exists() else {};failures=[];done=0
        for i,ident in enumerate(ids,1):
            try:
                d,p,xml=source(byid[ident]);dest=out/byid[ident]['export_name'];record={'source_dae':sha(d),'source_png':sha(p),'exporter':key}
                if dest.exists():
                    old=receipts.get(ident,{});need(all(old.get(k)==v for k,v in record.items()) and old.get('nsbmd')==sha(dest),f'{dest.name} exists but has no matching receipt. Move it out first; never overwritten.')
                    command(java+['--inspect',dest],logs/(ident+'.log'));print(f'[{i}/{len(ids)}] {ident}: already verified');done+=1;continue
                with tempfile.TemporaryDirectory(dir=tmp,prefix=ident+'-') as wd:
                    wd=Path(wd);nd=wd/d.name;np=wd/p.name;nb=wd/dest.name
                    # Default namespace for CTRMap DOM lookups. No geometry, UV, or texture changes.
                    ET.ElementTree(xml).write(nd,encoding='utf-8',xml_declaration=True);shutil.copy2(p,np)
                    msg=command(java+[nd,np,nb],logs/(ident+'.log'));need(nb.is_file() and 'VALIDATED:' in msg,'Missing validated output')
                    # No overwrites, even if an external program created the destination mid-run.
                    with dest.open('xb') as f:f.write(nb.read_bytes())
                record['nsbmd']=sha(dest);receipts[ident]=record;write_json(receipts_path,receipts)
                done+=1;print(f'[{i}/{len(ids)}] {ident}: exported and reopened',flush=True)
            except Exception as e:
                failures.append({'model':ident,'error':str(e)});print(f'[{i}/{len(ids)}] FAILED {ident}: {e}',file=sys.stderr,flush=True)
                # Stop immediately: avoid repeating an incompatible exporter 136 times.
                break
        write_json(out/'last-run.json',{'requested':len(ids),'passed':done,'failures':failures,'not_attempted':len(ids)-done-len(failures),'game_test':'not performed'})
        print(f'{done}/{len(ids)} passed. Output: {out}');return 1 if failures else 0

if __name__=='__main__':
    try: sys.exit(main() or 0)
    except (ValueError,RuntimeError,OSError,zipfile.BadZipFile) as e: print('ERROR:',e,file=sys.stderr);sys.exit(1)
