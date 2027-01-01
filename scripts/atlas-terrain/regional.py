"""Regional W13 relief between the overview and local z12 sheets.

Use the same terrain source, projection, land mask, lighting and colours as
the close views. All neighbouring sheets sample one global lon/lat grid.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from canaan import coast_data, land_mask
from samaria import blur, digest, heights, light_field, render, tile_xy

REGIONS = json.loads(Path(__file__).with_name('regional.json').read_bytes())
LOCK = Path(__file__).with_name('regional-tiles.json')
ZOOM = 10
# Divisible by 20, so .05 degrees always starts on a cell boundary.
X, Y = 720, 840
MARGIN = .10  # blur halo, at least 72 cells for the 46-cell kernel radius
FEATHER = .30


def padded(box):
    w,n,e,s = box
    return tuple(round(v, 2) for v in (w-MARGIN, n+MARGIN, e+MARGIN, s-MARGIN))


def inputs(box):
    w,n,e,s = padded(box)
    x,y = tile_xy(w,n,ZOOM)
    r,b = tile_xy(e,s,ZOOM)
    return {f'{ZOOM}-{i}-{j}.png' for i in range(int(x),int(r)+1) for j in range(int(y),int(b)+1)}


def fields(cache, box, lock=LOCK):
    west,north,east,south = padded(box)
    h,w = round((north-south)*Y),round((east-west)*X)
    assert all(abs(q*20-round(q*20))<1e-8 for q in box)
    land = land_mask(cache, padded(box), (h,w))
    z = heights(cache, padded(box), lock, land, zoom=ZOOM, shape=(h,w), mask_bathymetry=True)
    hy,hx = round(MARGIN*Y),round(MARGIN*X)
    cut = np.s_[hy:-hy,hx:-hx]
    mid,light,crest = light_field(z,padded(box),regional=True)
    mask = land.astype('f')/255
    mask[land<128] = 0
    coast = (mask*np.clip(2*blur(mask,2)-.81,0,1))[cut]
    # Let adjoining sheets meet at full opacity. Distances are angular so
    # the same transition width applies to all sheets, regardless of size.
    rows,cols = coast.shape
    y,x = np.ogrid[:rows,:cols]
    edge = np.minimum(np.minimum(x,cols-x-1)/X, np.minimum(y,rows-y-1)/Y)
    t = np.clip(edge/FEATHER,0,1)
    alpha = np.rint(255*t*t*(3-2*t)*coast).astype('uint8')
    assert not np.any(alpha[land[cut]==0])
    assert alpha.max()==255
    return mid[cut],light[cut],crest[cut],alpha


def make(key,cache,dest,lock=LOCK):
    result = fields(cache,REGIONS[key],lock)
    print(key,result[0].shape,'range',round(float(result[0].min())),round(float(result[0].max())),flush=True)
    for i in (5,7,0,1,2,3,4,6):
        out = io.BytesIO()
        with render(i,*result) as image:
            image.save(out,format='WEBP',quality=90,method=5)
        data = out.getvalue()
        file = dest/f'region-{key}{i}-{digest(data)[:16]}.webp'
        if file.exists() and file.read_bytes()!=data:
            raise ValueError(f'Unexpected file {file}')
        file.write_bytes(data)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--region',choices=REGIONS)
    args = parser.parse_args()
    if args.output.exists() and any(args.output.iterdir()):
        parser.error('Use an empty output directory')
    args.output.mkdir(parents=True,exist_ok=True)
    coast_data(args.cache)
    assert set(json.loads(LOCK.read_bytes()))==set().union(*(inputs(box) for box in REGIONS.values()))
    for region in [args.region] if args.region else REGIONS:
        make(region,args.cache,args.output)
