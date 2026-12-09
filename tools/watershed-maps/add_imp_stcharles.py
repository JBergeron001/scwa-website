"""Add NLCD 2021 impervious surface ('imp') to the St. Charles County map: the county grid embedded in index.html
(its bounds are the county's bounds plus 0.01 degree) and each watershed file in watersheds/."""
import sys, os, json, re, glob, base64, numpy as np, rasterio
sys.path.insert(0, '/home/claude/pipe')
from build_county import read_shp_zip, RAW
from add_impervious import fetch
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
root = '/home/claude/scwa-website/watershed-maps/st-charles'
c = [g for p, g in read_shp_zip(os.path.join(RAW, 'cb_2023_us_county_500k.zip')) if p['GEOID'] == '29183'][0]
b = c.bounds; cbb = [b[0] - .01, b[2] + .01, b[1] - .01, b[3] + .01]
src = rasterio.open(fetch('29183', -91.3, -89.9, 38.4, 39.1, 0.5)); a = src.read(1).astype(np.float32); a[a > 100] = 0
def imp(bb, nx, ny):
    W, E, S, N = bb; d = np.zeros((ny, nx), np.float32)
    reproject(a, d, src_transform=src.transform, src_crs=src.crs, dst_transform=from_bounds(W, S, E, N, nx, ny), dst_crs='EPSG:4326', resampling=Resampling.average, src_nodata=None, dst_nodata=None)
    return base64.b64encode(np.clip(np.round(d), 0, 100).astype(np.uint8).tobytes()).decode(), d
s = open(root + '/index.html').read()
m = re.search(r'(<script type="application/json" id="terrain">)(.*?)(</script>)', s, re.S)
D = json.loads(m.group(2)); D['imp'], d = imp(cbb, D['nx'], D['ny']); D['bb'] = [round(v, 6) for v in cbb]
print('county mean paved %.1f%%' % d.mean())
s = s[:m.start(2)] + json.dumps(D, separators=(',', ':')) + s[m.end(2):]
open(root + '/index.html', 'w').write(s)
for f in sorted(glob.glob(root + '/watersheds/*.json')):
    W = json.load(open(f))
    if 'bb' not in W or 'nx' not in W: print('skip', os.path.basename(f)); continue
    W['imp'], d = imp(W['bb'], W['nx'], W['ny']); json.dump(W, open(f, 'w'), separators=(',', ':'))
    print(os.path.basename(f), W.get('name'), '%.0f%% paved' % d.mean())
