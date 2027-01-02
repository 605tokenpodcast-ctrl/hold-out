"""Makes the mountains round the lake (../src/art/range.webp): the view all the way round from the shore of Lake Clark, Alaska,
turned half about so the high peaks stand to the north, where the sun lights them. Needs numpy, scipy, Pillow, rasterio and numba.

    python3 art/mountains.py fetch <folder>     downloads what it needs there (2.2 GB): heights and satellite pictures, 10 m a point
    python3 art/mountains.py make <folder>

The shape of the land is the U.S. Geological Survey's (public domain); what grows and lies on it is from the Sentinel-2
satellites on two clear days, 12 September 2020 and 1 April 2018, with the light of those days taken out again.
Six grey bands, one above another, since WebP smears one colour's detail into the others:
  1 how light the ground is in late fall         4 how far each slope faces toward you
  2 how light it is under deep snow              5 how far off it is, and where the sky begins (white)
  3 how far each slope faces to the right        6 four small ones: spruce woods or not, when the sun reaches each spot and when it leaves
"""
import os, sys
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
# Degrees north and east of the viewer, how far the eye is above the shore, how much taller than life it all is, and how far off we look (metres).
LAT, LON, EYE, TALLER, NEAR, FAR = 60.195, -154.36, 6.0, 1.25, 1200, 46000
# The picture's size, the sine of the angle its top edge stands at (sky.ts has it too), and how many looks a point is made of.
W, H, TOP, SX, SY = 8192, 320, 0.21, 2, 2
# The heights: points a degree, and the corner they start from. The pictures: metres (UTM zone 5) of their corner.
K, NORTH, WEST, SOUTH, EAST = 10800, 60.67, -155.26, 59.72, -153.46
E0, N1, SIDE = 378750, 6719500, 9200
# Each picture's day: which satellite, which take, and how high and on what bearing the sun stood.
DAYS = {'20200912': ('S2A', 1, 33.63, 173.32), '20180401': ('S2B', 0, 34.54, 170.86)}
# The sun's way over the game's sky on a middling day: how far either side of south it rises and sets, and its height at noon.
SWEEP, NOON = 66, 22


def fetch(folder):
    import rasterio
    from rasterio.windows import Window
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_NUM_THREADS='4', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='1', CPL_VSIL_CURL_CHUNK_SIZE='1048576')
    os.makedirs(folder, exist_ok=True)
    land = np.zeros((round((NORTH - SOUTH) * K), round((EAST - WEST) * K)), np.float32)
    def lay(into, url, k, top, left):
        """Copies the part of a map square that lies in ours. k: metres or points a cell; top, left: our corner."""
        with rasterio.open('/vsicurl/https://' + url) as d:
            r, c = round((d.bounds.top - top) / d.res[1]), round((left - d.bounds.left) / d.res[0])
            a, b, e, f = max(r, 0), min(r + into.shape[0] // k, d.height), max(c, 0), min(c + into.shape[1] // k, d.width)
            if a >= b or e >= f: return
        for y in range(a, b, 1024):  # a strip at a time, and again if the line drops
            for go in range(6):
                try:
                    with rasterio.open('/vsicurl/https://' + url) as d: m = d.read(1, window=Window(e, y, f - e, min(1024, b - y)))
                    break
                except rasterio.errors.RasterioIOError:
                    if go == 5: raise
            m = np.kron(m, np.ones((k, k), np.uint8)) if k > 1 else m
            o = into[(y - r) * k:(y - r) * k + len(m), (e - c) * k:(f - c) * k]; o[m > 0] = m[m > 0]
    if not os.path.exists(os.path.join(folder, 'land.npy')):
      for t in ('n61w156', 'n61w155', 'n61w154', 'n60w156', 'n60w155', 'n60w154'):
          lay(land, f'prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{t}/USGS_13_{t}.tif', 1, NORTH, WEST); print(t, flush=True)
      np.save(os.path.join(folder, 'land.npy'), land)
    for day, (sat, take, _, _) in DAYS.items():
        for band in ('B04', 'B03', 'B02', 'B08'):
            if os.path.exists(os.path.join(folder, f'{day}_{band}.npy')): continue
            m = np.zeros((SIDE, SIDE), np.uint16)
            for s in ('LG', 'LH', 'MH', 'MG'):
                lay(m, f'sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/5/V/{s}/{day[:4]}/{int(day[4:6])}/{sat}_5V{s}_{day}_{take}_L2A/{band}.tif', 1, N1, E0)
            np.save(os.path.join(folder, f'{day}_{band}.npy'), m); print(day, band, flush=True)


def make(folder):
    import numba as nb
    from rasterio.warp import transform
    from scipy import ndimage as nd
    my, mx = 111420.0, 111554.0 * np.cos(np.radians(LAT))  # metres in a degree, here
    dy, dx = my / K, mx / K
    cy, cx = (NORTH - LAT) * K, (LON - WEST) * K
    Z = np.load(os.path.join(folder, 'land.npy')); eye0 = Z[int(cy), int(cx)]

    @nb.njit(parallel=True, fastmath=True)
    def look(Z):
        """How far off the land is along each line of sight; NaN for sky."""
        out = np.full((H * SY, W * SX), np.nan, np.float32)
        for c in nb.prange(W * SX):
            a = 2 * np.pi * (c + 0.5) / (W * SX) + np.pi; sx, sy = np.cos(a) / dx, np.sin(a) / dy; row = 0; d = float(NEAR)
            while d < FAR and row < H * SY:
                y, x = cy + sy * d, cx + sx * d; i, j = int(y), int(x)
                if i < 0 or j < 0 or i >= Z.shape[0] - 1 or j >= Z.shape[1] - 1: break
                v, u = y - i, x - j; z = (Z[i, j] * (1 - u) + Z[i, j + 1] * u) * (1 - v) + (Z[i + 1, j] * (1 - u) + Z[i + 1, j + 1] * u) * v
                rise = ((z - eye0) * TALLER - EYE - d * d / 14.8e6) / d; r = min(int(np.ceil(rise / np.sqrt(1 + rise * rise) / TOP * H * SY - 0.5)), H * SY)  # the earth curves away
                while row < r: out[row, c] = d; row += 1
                d += max(4.0, d * 0.0006)
        return out

    @nb.njit(parallel=True, fastmath=True)
    def horizon(Z, py, px, a):
        """The steepest rise from each spot toward a bearing (from north, by east)."""
        out = np.zeros(len(px), np.float32); sx, sy = np.sin(a) / dx, -np.cos(a) / dy
        for k in nb.prange(len(px)):
            y, x = py[k], px[k]; i, j = int(y), int(x); v, u = y - i, x - j; z0 = (Z[i, j] * (1 - u) + Z[i, j + 1] * u) * (1 - v) + (Z[i + 1, j] * (1 - u) + Z[i + 1, j + 1] * u) * v
            best = 0.0; d = 14.0
            while d < 15000 and z0 + best * d < 2600:
                y, x = py[k] + sy * d, px[k] + sx * d; i, j = int(y), int(x)
                if i < 0 or j < 0 or i >= Z.shape[0] - 1 or j >= Z.shape[1] - 1: break
                v, u = y - i, x - j; best = max(best, ((Z[i, j] * (1 - u) + Z[i, j + 1] * u) * (1 - v) + (Z[i + 1, j] * (1 - u) + Z[i + 1, j + 1] * u) * v - z0) / d); d *= 1.045
            out[k] = best
        return out

    @nb.njit(inline='always')
    def grain(y, x, s):
        """Soft noise, -1 to 1, its spots one apart."""
        def at(i, j):
            h = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1103515245) & 0xffffffff
            return ((h ^ (h >> 16)) & 0xffff) / 32767.5 - 1.0
        i, j = int(np.floor(y)), int(np.floor(x)); v, u = y - i, x - j
        return (at(i, j) * (1 - u) + at(i, j + 1) * u) * (1 - v) + (at(i + 1, j) * (1 - u) + at(i + 1, j + 1) * u) * v

    @nb.njit(parallel=True, fastmath=True)
    def rills(GY, GX, py, px, d):
        """Ribs (above 0) and gullies finer than the survey, and how steeply they rise to the side: grain drawn out along the way water runs, at five widths, each where it's wide enough to be seen."""
        out = np.zeros((2, len(px)), np.float32)
        for k in nb.prange(len(px)):
            for o in range(5):
                wide = 7.0 * 2 ** o; see = min(max(wide * 1.3 / (d[k] * 0.0011) - 1, 0.0), 1.0) * 0.42; tot = side = 0.0
                if see <= 0: continue
                for way in (-1.0, 1.0):
                    y, x = py[k], px[k]
                    for n in range(9):
                        i, j = min(max(int(y), 0), GY.shape[0] - 2), min(max(int(x), 0), GY.shape[1] - 2); v, u = y - i, x - j
                        sy = (GY[i, j] * (1 - u) + GY[i, j + 1] * u) * (1 - v) + (GY[i + 1, j] * (1 - u) + GY[i + 1, j + 1] * u) * v
                        sx = (GX[i, j] * (1 - u) + GX[i, j + 1] * u) * (1 - v) + (GX[i + 1, j] * (1 - u) + GX[i + 1, j + 1] * u) * v
                        g = np.sqrt(sx * sx + sy * sy) + 1e-5; f = 1 - n / 9
                        if n > 0 or way > 0:
                            Y, X, a, b = y * dy / wide, x * dx / wide, 0.5 * sx / g, 0.5 * sy / g; tot += f * grain(Y, X, o); side += f * (grain(Y + a, X - b, o) - grain(Y - a, X + b, o))
                        y += way * sy / g * wide * 0.8 / dy; x += way * sx / g * wide * 0.8 / dx
                out[0, k] += tot * see; out[1, k] += side * see
        return out

    dist = look(Z); hit = np.isfinite(dist); r, c = np.nonzero(hit); d = dist[r, c]
    a = 2 * np.pi * (c + 0.5) / (W * SX) + np.pi; east, south = np.cos(a) * d, np.sin(a) * d; py, px = cy + south / dy, cx + east / dx
    at = lambda m, y, x: nd.map_coordinates(m, [y, x], order=1, output=np.float32, mode='nearest')
    y0, y1, x0, x1 = int(py.min()) - 3, int(py.max()) + 3, max(int(px.min()) - 3, 0), int(px.max()) + 3
    gy, gx = np.gradient(Z[y0:y1, x0:x1], dy, dx); gx, gy = at(gx, py - y0, px - x0), at(gy, py - y0, px - x0); high = at(Z[y0:y1, x0:x1], py - y0, px - x0); print('seen', hit.mean().round(3))

    # Where each spot lies in the satellite pictures: a cubic for the map's bend is right to a hand's breadth.
    la, lo = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(-1, 1, 25)); E, N = map(np.array, transform('EPSG:4326', 'EPSG:32605', (LON + lo.ravel() * 0.84).tolist(), (LAT + la.ravel() * 0.42).tolist()))
    terms = lambda v, u: np.stack([v ** i * u ** j for i in range(4) for j in range(4 - i)], -1); T = terms(la.ravel(), lo.ravel()); v, u = -south / my / 0.42, east / mx / 0.84
    col, row = (terms(v, u) @ np.linalg.lstsq(T, E, rcond=None)[0] - E0) / 10 - 0.5, (N1 - terms(v, u) @ np.linalg.lstsq(T, N, rcond=None)[0]) / 10 - 0.5
    pic = {(day, b): at(np.load(os.path.join(folder, f'{day}_{b}.npy'), mmap_mode='r'), row, col) / 10000 for day in DAYS for b in ('B04', 'B03', 'B02', 'B08')}; print('pictures')

    def light(day):
        """How much of the sun fell on each spot that day, beside level ground (0 in shadow)."""
        _, _, up, b = DAYS[day]; up, b = np.radians(up), np.radians(b); k = 1 / np.sqrt(1 + gx * gx + gy * gy)
        return np.where(horizon(Z, py, px, b) < np.tan(up), np.clip(((-gx * np.sin(b) + gy * np.cos(b)) * np.cos(up) + np.sin(up)) * k, 0, None) / np.sin(up), 0)
    sep, apr = DAYS; green = lambda day: (pic[day, 'B08'] - pic[day, 'B04']) / (pic[day, 'B08'] + pic[day, 'B04'] + 1e-6)
    # Fall: September's picture comes with the slopes' light evened out, all but the shadows. Those are lifted by as much as each colour lost there.
    dim = np.clip(1 - light(sep) / 0.18, 0, 1) ** 1.6; lift = lambda b, add, k: pic[sep, b] * (1 - dim) + (pic[sep, b] + add) * k * dim
    bare = np.clip(0.3 * lift('B04', 0.004, 3.9) + 0.55 * lift('B03', 0, 2.75) + 0.15 * lift('B02', 0.004, 2.45), 0.004, 0.24)
    evergreen = np.clip((green(apr) - 0.08) / 0.18, 0, 1) * np.clip((650 - high) / 250, 0, 1); leafy = np.clip((green(sep) - 0.55) / 0.2, 0, 1) * (1 - evergreen)
    bare *= 1 - 0.22 * leafy  # the leaves are down by October
    # Winter: April's picture as it was taken, so the light on each slope has to go.
    deep = np.clip((pic[apr, 'B04'] + pic[apr, 'B03']) / 2 / (0.15 + 0.88 * light(apr)), 0.02, 1.05); print('ground')

    # What 10 m a point leaves out: on steep ground dark ribs of rock stand clear of the snow, which lies in the gullies between.
    p0, q0 = max(y0 - 60, 0), max(x0 - 60, 0); z = nd.gaussian_filter(Z[p0:y1 + 60, q0:x1 + 60], (0.7, 1.4)); bend = -sum(np.gradient(np.gradient(z, s, axis=i), s, axis=i) for i, s in enumerate((dy, dx)))
    GY, GX = (m.astype(np.float32) for m in np.gradient(nd.gaussian_filter(z, (1.2, 2.4)), dy, dx)); rib, rises = rills(GY, GX, py - p0, px - q0, d); ease = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    hard = ease(0.38, 0.85, at(np.hypot(GY, GX), py - p0, px - q0)); rib = 0.85 * rib + 0.5 * np.clip(at(bend, py - p0, px - q0) / 0.012, -1.5, 1.0); clear = hard * ease(0.1, 1.5, rib)
    bare = np.clip(bare * (1 + 0.42 * hard * np.clip(rib, -1.6, 1.8)), 0.003, 0.24); deep = deep * (1 - 0.84 * clear) * (1 + 0.4 * hard * ease(0, 1.5, -rib)) + 0.05 * clear
    g = np.hypot(gx, gy) + 1e-5; tilt = 0.27 * hard * rises / g; gx, gy = gx - gy * tilt, gy + gx * tilt; print('rills')

    # Open sky seen from each spot (it lights the hollows less), and the hours the sun shines there.
    ring = np.stack([horizon(Z, py, px, 2 * np.pi * k / 12) for k in range(12)]) * TALLER; open_ = (1 / (1 + ring ** 2)).mean(0); print('sky')
    steps = np.linspace(-1, 1, 25); lit = []; tx, ty = gx * TALLER, gy * TALLER; k = 1 / np.sqrt(1 + tx * tx + ty * ty)
    for s in steps:
        b, up = np.radians(s * SWEEP), np.radians(max(NOON * np.cos(s * np.pi / 2), 1.0)); f = ((-tx * np.sin(b) + ty * np.cos(b)) * np.cos(up) + np.sin(up)) * k
        lit.append((horizon(Z, py, px, b) * TALLER < np.tan(up)) & (f > 0))
    lit = np.stack(lit); run = np.zeros(lit.shape, np.int16); run[0] = lit[0]
    for i in range(1, len(steps)): run[i] = (run[i - 1] + 1) * lit[i]
    last = run.argmax(0); long = run.max(0); rise = np.where(long > 0, (last - long + 1 - 0.5) / 24, 1.0); leave = np.where(long > 0, (last + 0.5) / 24, 0.0); print('sun')

    aside, toward = (tx * np.sin(a) - ty * np.cos(a)) * k, (tx * np.cos(a) + ty * np.sin(a)) * k  # of the slope's normal: turned half about, east and south change sign, and so does the way we look
    cover = hit.astype(np.float32); share = lambda m: m.reshape(H, SY, W, SX).mean((1, 3)); much = share(cover)
    def shrink(v):
        m = np.zeros(hit.shape, np.float32); m[r, c] = v; return share(m) / np.maximum(much, 1e-6)
    out = {n: shrink(v) for n, v in dict(bare=bare * (0.35 + 0.65 * open_), deep=deep * (0.35 + 0.65 * open_), aside=aside, toward=toward, d=np.sqrt(d / FAR), evergreen=evergreen, rise=rise, leave=leave, high=high - eye0).items()}
    np.savez(os.path.join(folder, 'range.npz'), much=much, **out); print({n: (float(v[much > 0.5].min().round(3)), float(np.median(v[much > 0.5]).round(3)), float(v[much > 0.5].max().round(3))) for n, v in out.items()})


def pack(folder, q=60, name='range.webp', quiet=False):
    """The bands, squeezed into one grey picture. Sky is filled in softly from the land's edge, so it costs little and nothing shines through."""
    from PIL import Image
    from scipy import ndimage as nd
    b = np.load(os.path.join(folder, 'range.npz')); much = b['much']
    def fill(v):
        done = much > 0.5; o, w = v * done, done.astype(np.float32); out = np.where(done, v, 0)
        for s in (1, 2, 4, 8, 16, 32, 64):
            f = lambda q: nd.gaussian_filter(q, (s, s), mode=('constant', 'wrap')); ww = f(w); near = (ww > 0.02) & ~done; out = np.where(near, f(o) / np.maximum(ww, 1e-6), out); done |= near
        return np.where(done, out, np.median(v[much > 0.5]))
    crisp = lambda v, k=0.55: v + k * (v - nd.gaussian_filter(v, 1.1, mode=('nearest', 'wrap')))  # WebP and the screen both soften it
    small = lambda v: fill(v).reshape(H // 2, 2, W // 2, 2).mean((1, 3))[::-1]
    bands = [v[::-1] for v in (crisp(np.sqrt(fill(b['bare']) / 0.24)), crisp(np.sqrt(fill(b['deep']))), 0.5 + 0.5 * crisp(fill(b['aside'])), crisp(fill(b['toward'])), fill(b['d']) * 0.8 * much + 1 - much)]
    bands.append(np.vstack([np.hstack([small(b['evergreen']), small(b['rise'])]), np.hstack([small(b['leave']), np.zeros((H // 2, W // 2))])]))
    im = np.clip(np.vstack(bands) * 255 + 0.5, 0, 255).astype(np.uint8); f = os.path.join(OUT if name == 'range.webp' else folder, name); Image.fromarray(im).save(f, quality=q, method=6)
    if not quiet: print(f, im.shape, os.path.getsize(f) // 1024, 'KB')
    return bands


if __name__ == '__main__':
    if sys.argv[1] == 'fetch': fetch(sys.argv[2])
    else:
        if sys.argv[1] == 'make': make(sys.argv[2])
        pack(sys.argv[2], *([int(sys.argv[3]), sys.argv[4]] if len(sys.argv) > 4 else []))
