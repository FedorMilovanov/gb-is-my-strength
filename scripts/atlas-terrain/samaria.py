"""Build the Samaria plate and provide the common W13 terrain projection, light and palettes.
Uses the palettes and lighting of AuditRepo #759 relief.py and cedar.py.
The input directory is a cache, the output directory must be empty.
"""
import argparse
import concurrent.futures
import hashlib
import io
import json
import math
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, map_coordinates

WEST, NORTH, EAST, SOUTH = 34.96, 32.58, 35.92, 31.90
ZOOM = 12
LOCK = Path(__file__).with_name('samaria-tiles.json')
SOURCE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'
U = 1900 / 23
V = U / math.cos(math.radians(33))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def tile_xy(lng, lat, zoom=ZOOM):
    x = (lng + 180) * 2**zoom / 360
    y = (1 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) * 2**(zoom-1)
    return x, y


def shape_for(bounds):
    west, north, east, south = bounds
    w = round((tile_xy(east, south)[0]-tile_xy(west, north)[0])*256)
    return round(w * (north-south)*V / ((east-west)*U)), w


def heights(cache, bounds=(WEST, NORTH, EAST, SOUTH), lock=LOCK, land=None, *, zoom=ZOOM, shape=None, mask_bathymetry=False):
    west, north, east, south = bounds
    cache.mkdir(parents=True, exist_ok=True)
    hashes = json.loads(lock.read_bytes())
    x0, y0 = tile_xy(west, north, zoom)
    x1, y1 = tile_xy(east, south, zoom)
    cols, rows = range(int(x0), int(x1)+1), range(int(y0), int(y1)+1)

    def decode(pair):
        x, y = pair
        name = f'{zoom}-{x}-{y}.png'
        path = cache / name
        if not path.exists():
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(f'{SOURCE}{zoom}/{x}/{y}.png', timeout=30) as r:
                        data = r.read()
                    break
                except OSError:
                    if attempt == 2:
                        raise
                    time.sleep(2**attempt)
            if digest(data) != hashes[name]:
                raise ValueError(f'Unexpected tile bytes: {name}')
            path.write_bytes(data)
        data = path.read_bytes()
        if digest(data) != hashes[name]:
            raise ValueError(f'Changed tile: {name}')
        with Image.open(io.BytesIO(data)) as im:
            if im.mode != 'RGB' or im.size != (256, 256):
                raise ValueError(name)
            a = np.asarray(im, dtype='f')
        return a[:, :, 0]*256 + a[:, :, 1] + a[:, :, 2]/256 - 32768

    grid = np.empty((len(rows)*256, len(cols)*256), dtype='f')
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for j, y in enumerate(rows):
            for i, tile in enumerate(pool.map(decode, [(x, y) for x in cols])):
                grid[j*256:(j+1)*256, i*256:(i+1)*256] = tile
    h, w = shape or shape_for(bounds)
    # Sample source and destination at pixel centres. Heights may be negative on dry land.
    px, py = tile_xy(west + (np.arange(w)+.5)*(east-west)/w,
                     north - (np.arange(h)+.5)*(north-south)/h, zoom)
    xx = (px-cols.start)*256-.5
    yy = (py-rows.start)*256-.5
    z = np.empty((h, w), dtype='f')
    for start in range(0, h, 256):
        block = yy[start:start+256, None]
        z[start:start+256] = map_coordinates(grid, np.broadcast_arrays(block, xx), order=1, cval=np.nan)
    if mask_bathymetry:
        # Regional tiles include deep sea. Extend adjacent dry samples only
        # for the slope kernel, behind the transparent water mask. An extreme
        # shoreline sample can be mixed by resampling two different grids.
        from scipy.ndimage import binary_dilation, distance_transform_edt
        wet = land<128
        invalid = (z < -500) | (z > 3100)
        if not np.isfinite(z).all() or (invalid & ~binary_dilation(wet)).any():
            raise ValueError('Check dry elevations against the source')
        if wet.any():
            masked = wet | invalid
            indices = distance_transform_edt(masked, return_distances=False, return_indices=True)
            z[masked] = z[indices[0][masked], indices[1][masked]]
    if land is not None and (z.min() < -500 or z.max() > 3100):
        # Only invalid samples wholly inside masked water can be excluded.
        # Reject any implausible value on dry ground, including the shoreline.
        for i,j in zip(*np.where((z < -500) | (z > 3100))):
            if land[i,j] != 0:
                raise ValueError(f'Implausible land elevation at pixel {j},{i}')
            # The neighbouring samples can be affected by the same spike.
            patch = np.s_[max(i-3,0):i+4, max(j-3,0):j+4]
            water = land[patch] == 0
            values = z[patch]
            values[water] = np.median(values[water])
    if not np.isfinite(z).all() or z.min() < -500 or z.max() > 3100:
        raise ValueError('Missing or implausible elevation in W13')
    return z


# Elevation intervals in metres for the W13 palettes.
PALETTES = [
    [(-400,(169,173,136)),(0,(174,179,128)),(200,(204,191,136)),(570,(215,186,134)),(1000,(186,155,111)),(2000,(168,144,122)),(3200,(222,209,187))],
    [(-400,(188,196,155)),(0,(207,209,163)),(170,(233,218,168)),(600,(238,211,162)),(1250,(218,183,141)),(2000,(208,171,139)),(3400,(248,233,208))],
    [(-400,(228,218,189)),(0,(246,234,201)),(700,(240,222,183)),(2200,(232,211,175))],
    [(-440,(137,163,138)),(0,(178,194,149)),(110,(202,202,151)),(255,(230,211,162)),(610,(241,214,164)),(1000,(223,184,136)),(1650,(201,153,111)),(2400,(192,148,121)),(3500,(241,225,199))],
    [(-440,(85,133,126)),(0,(126,163,145)),(200,(180,184,143)),(540,(213,190,141)),(1060,(219,159,99)),(1900,(184,122,89)),(2800,(219,162,119))],
    [(-440,(89,148,132)),(0,(130,167,135)),(75,(174,190,139)),(210,(222,210,153)),(500,(246,218,162)),(800,(238,192,132)),(1350,(207,145,98)),(2050,(180,116,85))],
    [(-440,(25,74,79)),(0,(30,85,89)),(90,(58,94,96)),(250,(82,86,94)),(570,(114,88,83)),(950,(102,77,75)),(1550,(124,88,74)),(2450,(163,120,87))],
    [(-440,(36,57,65)),(0,(42,52,61)),(120,(47,55,64)),(500,(56,62,70)),(1150,(45,49,56)),(2200,(58,63,70))],
]


def light_field(z, bounds=(WEST, NORTH, EAST, SOUTH), rows=None, cols=None, *, plain=False, regional=False):
    west, north, east, south = bounds
    h, w = z.shape
    dy = (north-south)*111195/h
    dx = (east-west)*111195/w * np.cos(np.deg2rad(np.linspace(north,south,h,dtype='f')[:,None]))
    if rows is not None:
        z, dx = z[rows], dx[rows]

    if cols is not None:
        z = z[:, cols]

    def shade(field, gain):
        y, x = np.gradient(field)
        x *= gain/dx
        y *= gain/dy
        normal = 1/np.sqrt(1 + x*x + y*y)
        return .83*((.66*x+.50*y+.62)*normal-.62) + .17*((-.60*x+.42*y+.70)*normal-.70)

    # Keep both the long slopes of W13 and the tributaries resolved by zoom 12.
    # The intermediate grid has roughly four times the cell spacing.
    # Preserve the physical span of long slopes and resolve local valleys.
    scales = (.65, 1.35, 4, 11.5) if regional else (1.15, 4, 16, 46)
    fine, mid, broad, ridge = (blur(z, width) for width in scales)
    light = (.29*shade(fine,3.8) + .33*shade(mid,5.6) + .25*shade(broad,10)
             + .13*shade(ridge,16))
    light += .058*np.tanh((fine-mid)/12) + .07*np.tanh((mid-broad)/40)
    crest = np.tanh((fine-broad)/64)
    if plain:
        # The lower Euphrates is almost flat. Weight long slopes above
        # cell-scale noise. Do not stretch the elevation ramp.
        slope = .55*shade(broad,46) + .45*shade(ridge,92)
        light = .80*light + .52*slope
    return mid, light, crest


def render(index, mid, light, crest, alpha, *, shore=None):
    levels, colors = zip(*PALETTES[index])
    pixels = np.empty((*mid.shape, 4), dtype=np.uint8)
    for channel, ramp in enumerate(zip(*colors)):
        value = np.interp(mid, levels, ramp).astype('f')
        if index == 7:
            value += np.maximum(0,light+.105*crest)*[174,183,193][channel]
            value += np.minimum(0,light+.06*crest)*[44,45,46][channel]
            value += np.maximum(0,crest)*[17,20,24][channel]
        elif index in (5,6):
            value += np.maximum(0,light)*([158,190,224] if index==5 else [226,188,119])[channel]
            value += np.minimum(0,light)*([186,142,99] if index==5 else [133,93,42])[channel]
        else:
            value += np.clip(light,-.83,.38)*[161,138,90,153,186][index]
            if index in (3,4):
                value += crest*6 + np.maximum(0,-light)*[-12,8,35][channel]
        pixels[:,:,channel] = np.clip(value,0,255)
    if shore is not None:
        from worldcover import pigment
        pigment(pixels,index,shore)
    pixels[:,:,3] = alpha
    return Image.fromarray(pixels)


def build(cache, dest):
    if dest.exists() and any(dest.iterdir()):
        raise ValueError('Use a clean output directory')
    dest.mkdir(parents=True, exist_ok=True)
    z = heights(cache)
    h, w = z.shape
    print(w,h,float(z.min()),float(z.max()),flush=True)
    y,x = np.ogrid[:h,:w]
    edge = np.minimum(np.minimum(x,w-x-1),np.minimum(y,h-y-1))
    fade = np.clip(edge.astype('f')/240,0,1)
    alpha = np.rint(255*fade*fade*(3-2*fade)).astype('uint8')
    mid, light, crest = light_field(z)
    files = {}
    for i in [7,5,0,1,2,3,4,6]:
        out = io.BytesIO()
        render(i,mid,light,crest,alpha).save(out,format='WEBP',quality=89,method=5)
        data = out.getvalue()
        checksum = digest(data)
        name = f'samaria{i}-{checksum[:16]}.webp'
        (dest/name).write_bytes(data)
        files[name] = checksum
        print(name,len(data),flush=True)
    (dest/'hashes.json').write_text(json.dumps(files,indent=2,sort_keys=True)+'\n',encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('dest',type=Path)
    args = parser.parse_args()
    build(args.cache, args.dest)
