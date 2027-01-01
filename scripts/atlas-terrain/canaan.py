"""Detailed W13 land plates. Height colour and projection are shared with Samaria.
Canaan keeps W13 base water. The two floodplains use ESA WorldCover 2021.
Run: python canaan.py CACHE EMPTY_OUTPUT [--plate NAME]
"""
import argparse
import hashlib
import io
import json
import math
import urllib.request
import tempfile
from zipfile import ZipFile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from worldcover import TILES, water_grid, shore_fields
from samaria import shape_for, blur, heights, light_field, render, digest, tile_xy

# One geographic index feeds both the builder and the published study.
BOUNDS = json.loads(Path(__file__).with_name('plates.json').read_bytes())
PLATES = {name: bounds for name,bounds in BOUNDS.items() if name != 'samaria'}
LOCK = Path(__file__).with_name('canaan-tiles.json')
WHEEL = ('https://files.pythonhosted.org/packages/2b/b0/'
         'b33ae36283180fea2baaeb19ef963685c0b01bb48a0a2350f7b72b0a6a36/'
         'basemap_data_hires-2.0.0-py3-none-any.whl')
ARCHIVE_SHA = 'd38c431e9ab348bfda72bc8cfef6b45814c1e5cec69f4aff0754ebb10fedcf43'
SHORES = {
    'gshhs_f.dat': 'ad4e7edd7ff820ccb5feee4ffeb66e781fbfacac002c3eafe12a605270585e45',
    'gshhsmeta_f.dat': '6bc0e4a9c02b8df51fe67077740cfae5493ddfb0a1a285c6d55237b82c4c500e',
}


def tile_names(bounds):
    w,n,e,s = bounds
    x,y = tile_xy(w,n)
    r,b = tile_xy(e,s)
    return {f'12-{i}-{j}.png' for i in range(int(x),int(r)+1) for j in range(int(y),int(b)+1)}


def coast_data(cache):
    cache.mkdir(parents=True, exist_ok=True)
    if not all((cache/name).exists() for name in SHORES):
        with urllib.request.urlopen(WHEEL, timeout=160) as source:
            data = source.read()
        if digest(data) != ARCHIVE_SHA:
            raise ValueError('Unexpected Basemap archive')
        with ZipFile(io.BytesIO(data)) as archive:
            for name in SHORES:
                entry, = [key for key in archive.namelist() if key.endswith('/'+name)]
                (cache/name).write_bytes(archive.read(entry))
    for name,checksum in SHORES.items():
        with (cache/name).open('rb') as stream:
            if hashlib.file_digest(stream,'sha256').hexdigest() != checksum:
                raise ValueError('Incorrect shoreline data: '+name)


def clip(poly, axis, edge, sign):
    # Sutherland-Hodgman. Keep distant continents out of the scan converter.
    if len(poly)<3:
        return poly
    inside = (poly[:,axis]-edge)*sign >= 0
    if not inside.any() or inside.all():
        return poly[inside]
    prev = np.roll(inside,1)
    changes, = np.nonzero(inside!=prev)
    p = poly[changes-1].astype(float)
    q = poly[changes].astype(float)
    points = p + (q-p)*((edge-p[:,axis])/(q[:,axis]-p[:,axis]))[:,None]
    keep, = np.nonzero(inside)
    return np.insert(poly[keep], np.searchsorted(keep, changes), points, axis=0)


def land_mask(cache, bounds, shape):
    w,n,e,s = bounds
    h,width = shape
    image = Image.new('L',(2*width,2*h))
    draw = ImageDraw.Draw(image)
    with (cache/'gshhs_f.dat').open('rb') as stream, (cache/'gshhsmeta_f.dat').open() as meta:
        for row in meta:
            level,_,_,bottom,top,start,size,_ = row.split()
            if float(top)<s or float(bottom)>n:
                continue
            stream.seek(int(start))
            poly=np.frombuffer(stream.read(int(size)),dtype='<f4').reshape(-1,2)
            if poly[:,0].max()<w or poly[:,0].min()>e:
                continue
            for axis,edge,sign in [(1,s-.01,1),(1,n+.01,-1),(0,w-.01,1),(0,e+.01,-1)]:
                poly=clip(poly,axis,edge,sign)
            if len(poly)>2:
                xx=(poly[:,0].astype(float)-w)*2*width/(e-w)
                yy=(n-poly[:,1].astype(float))*2*h/(n-s)
                draw.polygon(np.column_stack((xx,yy)).flatten().tolist(),fill=255 if int(level)%2 else 0)
    return np.asarray(image.resize((width,h),Image.Resampling.LANCZOS))


def validate(name,bounds,z,land):
    # Test both sides of the waterline and below-sea-level land in the rift.
    w,n,e,s=bounds
    samples=[(35.58,32.81,False),(35.49,32.80,True),(35.68,32.82,True),
             (35.50,31.54,False),(35.46,31.20,False),(35.30,31.52,True),
             (35.58,31.86,True),(35.10,31.53,True),(34.79,31.25,True),
             (34.77,31.10,True),(34.52,31.64,False),(35.65,31.27,True),
             (39.0328,36.8644,True),(38.7919,37.1578,True),(46.1044,30.9622,True),
             (34.4222,30.6483,True),(34.3333,30.6875,True),(31.39,29.89,True),
             (35.42,33.90,False),(35.65,33.25,True),(35.85,33.38,True),(36.30,33.51,True)]
    for x,y,dry in samples:
        if w<x<e and s<y<n:
            j=math.floor((x-w)*land.shape[1]/(e-w))
            i=math.floor((n-y)*land.shape[0]/(n-s))
            assert bool(land[i,j]>127)==dry, (x,y,int(land[i,j]))
            if (x,y)==(35.58,31.86):
                assert z[i,j]<0
    # Harran and Kadesh are inland. A river line does not imply a lake polygon.
    if land.max()!=255 or (land.min()==0) != (name not in ('harran','kadesh')):
        raise ValueError(f'Unexpected land and lake mask in {name}')


def suppress_impulses(z):
    """Filter isolated spikes for illumination only. Never impose a sea-level floor.
    A large residual must also be surrounded on a ring by nearly level terrain.
    A broad depression or a steep valley side must retain its elevation.
    """
    r = 5
    residual = np.abs(z - blur(z, 3))
    y,x = np.nonzero(residual[r:-r,r:-r] > 15)
    x += r
    y += r
    offsets = [(i,j) for i in (-5,-3,0,3,5) for j in (-5,-3,0,3,5) if max(abs(i),abs(j))==r]
    ring = np.stack([z[y+j,x+i] for i,j in offsets])
    median = np.median(ring,axis=0)
    delta = np.abs(z[y,x]-median)
    agree = np.sum(np.abs(ring-median)<=delta*0.28,axis=0)
    spikes = (agree>=12) & (delta>32) & (median<60)
    cleaned = z.copy()
    cleaned[y[spikes],x[spikes]] = median[spikes]
    return cleaned


def make(name,cache,dest):
    bounds=PLATES[name]
    h,w=shape_for(bounds)
    wet=water_grid(cache,name,bounds) if name in TILES else None
    if wet is None:
        land=land_mask(cache,bounds,(h,w))
        z=heights(cache,bounds,LOCK,land)
        validate(name,bounds,z,land)
    else:
        validate(name,bounds,None,(~wet).astype('uint8')*255)
        z=heights(cache,bounds,LOCK)
        shaded = suppress_impulses(z)
        print(name,'isolated samples suppressed for shading',np.count_nonzero(z!=shaded),flush=True)
        z = shaded
        del shaded
    print(name,w,h,round(float(z.min()),2),round(float(z.max()),2),flush=True)
    # Process bands with a halo wider than the largest Gaussian kernel.
    # This avoids keeping an entire stack of high resolution arrays in memory.
    spool=tempfile.TemporaryFile()
    x=np.arange(w)
    margin=np.minimum(x,w-x-1)
    for begin in range(0,h,192):
        end=min(h,begin+192)
        lo,hi=max(0,begin-192),min(h,end+192)
        take=slice(begin-lo,end-lo)
        fields=np.empty((3,end-begin,w),dtype='f')
        for start in range(0,w,704):
            finish=min(w,start+704)
            cols=slice(max(0,start-192),min(w,finish+192))
            for k,field in enumerate(light_field(z,bounds,slice(lo,hi),cols,plain=name=='ur')):
                fields[k,:,start:finish]=field[take,start-cols.start:finish-cols.start]
            del field
        y=np.arange(begin,end)[:,None]
        fade=np.minimum(margin,np.minimum(y,h-y-1)).astype('f')
        fade=np.clip(fade/240,0,1)
        fade *= fade*(3-2*fade)
        if wet is None:
            # The original atlas supplies Canaan lakes and coastal colour.
            surface=land[lo:hi].astype('f')/255
            cover=surface[take]*np.clip(2*blur(surface,5)[take]-.81,0,1)
            alpha=np.rint(255*fade*cover).astype('uint8')
            assert not np.any(alpha[land[begin:end]==0])
        else:
            # A single opaque surface over both old river and old water tint.
            # Only the outer border of the sheet fades into the overview.
            alpha=np.rint(255*fade).astype('uint8')
            np.save(spool,shore_fields(wet,(h,w),begin,end),allow_pickle=False)
        np.save(spool,fields,allow_pickle=False)
        np.save(spool,alpha,allow_pickle=False)
        del fields,alpha
    del z,fade
    measured=wet is not None
    if not measured:
        del land,surface,cover
    del wet
    files={}
    for i in [7,5,0,1,2,3,4,6]:
        image=Image.new('RGBA',(w,h))
        spool.seek(0)
        for lo in range(0,h,192):
            shore=np.load(spool,allow_pickle=False) if measured else None
            fields=np.load(spool,allow_pickle=False)
            alpha=np.load(spool,allow_pickle=False)
            image.paste(render(i,*fields,alpha,shore=shore),(0,lo))
            del fields,alpha,shore
        out=io.BytesIO()
        image.save(out,format='WEBP',quality=89,method=5)
        image.close()
        data=out.getvalue()
        checksum=digest(data)
        key=f'{name}{i}-{checksum[:16]}.webp'
        (dest/key).write_bytes(data)
        files[key]=checksum
        print(key,len(data),flush=True)
    spool.close()
    (dest/(name+'.json')).write_text(json.dumps(files,indent=2,sort_keys=True)+'\n',encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('dest',type=Path)
    parser.add_argument('--plate',choices=PLATES)
    args=parser.parse_args()
    if args.dest.exists() and any(args.dest.iterdir()):
        raise ValueError('Use an empty output directory')
    args.dest.mkdir(parents=True,exist_ok=True)
    selected=[args.plate] if args.plate else PLATES
    if any(key not in TILES for key in selected):
        coast_data(args.cache)
    for key in selected:
        make(key,args.cache,args.dest)
