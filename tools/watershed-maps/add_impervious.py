#!/usr/bin/env python3
"""Add the National Land Cover Database 2021 impervious-surface layer (percent paved/roofed, 0-100)
to every grid file of the county maps as 'imp' (uint8, base64), averaged to each grid cell.
Usage: python3 add_impervious.py <data dir> [GEOID ...]"""
import sys, os, json, glob, base64, time, urllib.request
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
COV = 'mrlc_download__NLCD_2021_Impervious_L48'
URL = ('https://www.mrlc.gov/geoserver/ows?service=WCS&version=2.0.1&request=GetCoverage&coverageId=' + COV +
       '&subset=Long({w},{e})&subsettingCRS=http://www.opengis.net/def/crs/EPSG/0/4326&subset=Lat({s},{n})&format=image/geotiff&SCALEFACTOR={f}')
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raw', 'nlcd')
os.makedirs(CACHE, exist_ok=True)

def fetch(gid, w, e, s, n, f):
    path = os.path.join(CACHE, f'imp_{gid}.tif')
    if os.path.exists(path): return path
    for a in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL.format(w=w, e=e, s=s, n=n, f=f), headers={'User-Agent': 'MAWA-map-builder'}), timeout=300) as r: b = r.read()
            if not b.startswith((b'II', b'MM')): raise ValueError('not a GeoTIFF: ' + b[:120].decode('latin1'))
            open(path, 'wb').write(b); return path
        except Exception as ex:
            print('  retry', a + 1, ex); time.sleep(10 + 10 * a)
    raise SystemExit('land cover service unavailable for ' + gid)

if __name__ == '__main__':
    root = sys.argv[1]
    ids = sys.argv[2:] or sorted(os.path.basename(d) for d in glob.glob(os.path.join(root, '[0-9]*')))
    for gid in ids:
        files = [f for f in sorted(glob.glob(os.path.join(root, gid, '*.json'))) if not f.endswith(('notes.json', 'info.json'))]
        Ds = [(f, json.load(open(f))) for f in files]
        w = min(D['bb'][0] for f, D in Ds) - .01; e = max(D['bb'][1] for f, D in Ds) + .01
        s = min(D['bb'][2] for f, D in Ds) - .01; n = max(D['bb'][3] for f, D in Ds) + .01
        cell = min(D['cellkm'] for f, D in Ds)
        fac = 0.5 if cell >= 0.06 else 1.0           # about 60 m source pixels; grid cells are 80 m and larger
        if (e - w) * (n - s) > 6: fac = 0.33           # very large watershed views
        src = rasterio.open(fetch(gid, round(w, 4), round(e, 4), round(s, 4), round(n, 4), fac))
        a = src.read(1).astype(np.float32); a[a > 100] = 0
        out = []
        for f, D in Ds:
            W, E, S, N = D['bb']; nx, ny = D['nx'], D['ny']
            dst = np.zeros((ny, nx), np.float32)
            reproject(a, dst, src_transform=src.transform, src_crs=src.crs, dst_transform=from_bounds(W, S, E, N, nx, ny), dst_crs='EPSG:4326',
                      resampling=Resampling.average, src_nodata=None, dst_nodata=None)
            D['imp'] = base64.b64encode(np.clip(np.round(dst), 0, 100).astype(np.uint8).tobytes()).decode()
            json.dump(D, open(f, 'w'), separators=(',', ':'))
            out.append(float(dst.mean()))
        print(gid, len(Ds), 'grids, county mean paved %.1f%%' % out[[os.path.basename(f) for f, D in Ds].index('county.json')], flush=True)
