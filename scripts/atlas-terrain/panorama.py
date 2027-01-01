"""Orthographic cross sections of W13 terrain. Longitudes increase to the right.
Run with: python panorama.py TILES > panoramas.json
The first strip lies farthest north. No routes, point labels or claims about a viewpoint.
"""
from pathlib import Path
import base64, json, sys
import numpy as np
from scipy.ndimage import gaussian_filter
from samaria import heights
from regional import LOCK,REGIONS
cache=Path(sys.argv[1])
# name, regional source, centre, span in longitude and latitude
sheets=[
 ('ur','sumer',46.11,30.97,1.30,.66),
 ('view-middle','anbar',42.65,33.78,1.20,.69),
 ('harran','upper',38.975,36.963,1.50,1.04),
 ('view-bekaa','lebanon',36.09,34.21,.61,.42),
 ('samaria','jordan',35.435,32.21,.88,.57),
 ('negev','jordan',34.89,31.215,1.02,.64),
 ('view-sinai','sinai',33.15,30.52,1.30,.85),
 ('nile','delta',31.235,30.028,1.32,.82)]
out=[]
for key,ref,x,y,w,h in sheets:
    bounds=tuple(round(q,6) for q in (x-w/2,y+h/2,x+w/2,y-h/2))
    west,north,east,south=REGIONS[ref]
    assert bounds[0]>=west and bounds[1]<=north and bounds[2]<=east and bounds[3]>=south
    z=heights(cache,bounds,LOCK,zoom=10,shape=(384,768))
    assert np.isfinite(z).all() and -500<=z.min()<=z.max()<=3100
    # Anti-alias before reducing north-south tessellation. Keep the Dead Sea depression.
    z=gaussian_filter(z,sigma=(1.68,.7)).reshape(96,4,768).mean(1)
    lo,hi=int(np.floor(z.min())),int(np.ceil(z.max()))
    grid=np.uint8(np.rint(255*(z-lo)/(hi-lo)))
    out.append(dict(id=key,bounds=bounds,size=grid.shape[::-1],source=ref,lo=lo,hi=hi,
      levels=base64.b64encode(grid.tobytes()).decode('ascii')))
    print(key,lo,hi,'median by band',np.round(np.median(z.reshape(4,-1),axis=1)),file=sys.stderr)
print(json.dumps(out,separators=(',',':')))
