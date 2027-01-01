"""Water for W13 large-scale maps, derived from ESA WorldCover 2021 v200.
Zanaga et al. (2022), doi:10.5281/zenodo.7254221, CC BY 4.0.
Classification, spatial aggregation, selection and colours are atlas adaptations.
"""
import hashlib
from pathlib import Path
import urllib.request
import numpy as np
from scipy import ndimage as nd

TILES = {'nile': ('N27E030', 'N30E030'), 'ur': ('N30E045',)}
DIGEST = {
    'N27E030': 'b6a62c721ffdfe8a02b81f33f604f16412f0d045060f00d6eaa1c14db388a67a',
    'N30E030': '7109008952637b4f7ecd17e03e25d28c0df14f741d5b9d7b553072cf8de616ee',
    'N30E045': '27bbb131d2c9936c263fee4ae6e9be8df8ac82040a721c589b5aecee33ed45c5',
}
SOURCE='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
SCALE = 4000  # one intermediate cell represents 3 × 3 source classifications


def source(cache, key):
    cache.mkdir(parents=True, exist_ok=True)
    file=cache/(key+'.tif')
    def check(path):
        with path.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=DIGEST[key]:
                raise ValueError(f'Unexpected WorldCover file {key}')
    if not file.exists():
        url=SOURCE+'ESA_WorldCover_10m_2021_v200_'+key+'_Map.tif'
        temp=file.with_suffix('.part')
        with urllib.request.urlopen(url,timeout=180) as src,temp.open('wb') as out:
            while chunk:=src.read(1024*1024):
                out.write(chunk)
        check(temp)
        temp.replace(file)
    else:
        check(file)
    return file


def votes(cache, name, bounds):
    import rasterio
    from rasterio.windows import Window
    west,north,east,south=bounds
    width=round((east-west)*SCALE)
    grid=np.full((round((north-south)*SCALE),width),255,'uint8')
    with rasterio.Env(GDAL_CACHEMAX=64*1024*1024):
        for key in TILES[name]:
            with rasterio.open(source(cache,key)) as src:
                left,top=src.bounds.left,src.bounds.top
                assert src.crs.to_epsg()==4326 and src.shape==(36000,36000)
                assert abs(src.res[0]*12000-1)<1e-8 and abs(src.res[1]*12000-1)<1e-8
                y0=round((north-min(north,top))*SCALE)
                y1=round((north-max(south,src.bounds.bottom))*SCALE)
                assert left<=west<east<=src.bounds.right and y1>y0
                x=round((west-left)*12000)
                for j in range(y0,y1,128):
                    h=min(y1-j,128)
                    y=round((top-north)*12000)+3*j
                    raw=src.read(1,window=Window(x,y,width*3,h*3))
                    if (raw==0).any():
                        raise ValueError(f'Unclassified observations at row {j} of {name}')
                    grid[j:j+h]=(raw==80).reshape(h,3,width,3).sum(axis=(1,3))
    if grid.max()>9:
        raise ValueError('Gap in the WorldCover mosaic')
    return grid


def water_grid(cache, name, bounds):
    counts=votes(cache,name,bounds)
    # A majority of observations must indicate permanent water. Bridge small
    # gaps at display scale and omit isolated flecks, without closing islands.
    wet=counts>=5
    k=np.ones((3,3),bool)
    closed=nd.binary_closing(wet,structure=k)
    closed |= wet
    groups,_=nd.label(closed,structure=k)
    areas=np.bincount(groups.ravel())
    keep=areas>=160
    keep[0]=False
    water=keep[groups]
    print(name,'cells: majority / retained / joined',wet.sum(),water.sum(),(water&~wet).sum(),flush=True)
    return water


# Bank, open water and fine waterline, in the order of the eight W13 palettes.
# Colour depends on distance from shore for readability, never on water depth.
INK=(
    ((93,156,164),(77,137,156),(37,91,104)),
    ((121,172,181),(91,146,164),(52,101,119)),
    ((159,185,187),(133,164,170),(74,115,128)),
    ((103,170,174),(73,141,157),(42,102,105)),
    ((89,158,179),(54,129,161),(25,91,127)),
    ((100,171,184),(52,132,161),(23,86,102)),
    ((70,148,160),(37,109,137),(88,163,173)),
    ((81,152,188),(49,103,141),(106,181,209)),
)


def shore_fields(water, shape, start, stop):
    """Project cell centres once. Keep the two distance transforms band-local."""
    h,w=shape
    sy,sx=water.shape
    x=(np.arange(w,dtype='f')+.5)*(sx/w)-.5
    y=(np.arange(start,stop,dtype='f')+.5)*(sy/h)-.5
    lo=max(0,int(y[0])-36)
    hi=min(sy,int(y[-1])+38)
    patch=water[lo:hi]
    if not patch.any():
        return np.zeros((3,stop-start,w),'f')
    inside=nd.distance_transform_edt(patch).astype('f')
    outside=nd.distance_transform_edt(~patch).astype('f')
    d=np.where(patch,inside-.5,.5-outside).astype('f')
    field=nd.map_coordinates(d,np.broadcast_arrays(y[:,None]-lo,x),order=1,mode='nearest')
    coverage=np.clip(.5+field/1.26,0,1)
    line=np.clip(1.05-np.abs(field+.18)/1.44,0,1)
    centre=1-np.exp(-np.maximum(0,field)/10)
    return np.stack((coverage,line,centre))


def pigment(pixels, theme, shore):
    wet,line,centre=shore
    bank,channel,edge=INK[theme]
    for i in range(3):
        dye=bank[i]+centre*(channel[i]-bank[i])
        rgb=pixels[:,:,i]*(1-wet)+dye*wet
        rim=.84*line
        pixels[:,:,i]=np.clip(rgb*(1-rim)+edge[i]*rim,0,255)
