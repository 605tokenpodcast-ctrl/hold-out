"""Makes the picture of wind-blown snow (../src/art/snow.webp) and the star list (../src/art/stars.bin).
Needs Pillow, numpy and scipy. (mountains.py makes the mountains, blender/lakeice/11_lakeice.py the lake's ice.)

    python3 art/sky.py snow <Poly Haven's snow_field_aerial_height_2k.png>
    python3 art/sky.py stars <stars.6.json from the npm package d3-celestial 0.7.35>

The snow tiles. snow.webp is two grey pictures of heights, one above the other: long drifts with a steep lee
side, the wind from the right, and the crust the wind has carved on them, which is a real one, scanned from
the air. They're apart because WebP smears sharp lines in one colour into the others, and light falling on the snow shows it. paint.ts works out which way it all slopes.
stars.bin has six bytes a star, brightest first: right ascension (u16, a full turn), declination (i16, a
quarter turn either way), magnitude (u8, (v + 2) * 28) and colour (u8, (B-V + 0.5) * 90).
"""
import json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
N = 512


def noise(rng, sx, sy, n=N):
    """Smooth noise that tiles, blurred by so many pixels each way, spread to about 0..1."""
    a = ndimage.gaussian_filter(rng.standard_normal((n, n)), (sy, sx), mode='wrap')
    a = (a - a.mean()) / a.std()
    return np.clip(a * 0.22 + 0.5, 0, 1)


def drifts(rng):
    """Snow the wind has laid in long tongues, steep on the lee (left) side, with small ripples across them."""
    a = 0.55 * noise(rng, 46, 17) + 0.3 * noise(rng, 20, 8) + 0.15 * noise(rng, 7, 4)
    # Lean the tops downwind: each point takes the height from a little upwind of it, more so where it's high.
    yy, xx = np.mgrid[0:N, 0:N]
    a = ndimage.map_coordinates(a, [yy, xx + (a - 0.5) * 70], order=1, mode='grid-wrap')
    a = (a - np.percentile(a, 1)) / (np.percentile(a, 99) - np.percentile(a, 1))
    return np.clip(a, 0, 1) * 255


def crust(path):
    """Ripples and scoured patches in real wind-packed snow (80 m of it, shrunk here to a few), without its own hills."""
    a = np.asarray(Image.open(path)).astype(np.float64); a = a if a.ndim == 2 else a[..., 0]
    a = (a - ndimage.gaussian_filter(a, a.shape[0] / 29, mode='wrap')).reshape(N, a.shape[0] // N, N, -1).mean((1, 3))
    return np.tanh(a / a.std() / 2.6) * 2.6 * 42 + 128


def snow(scan):
    rng = np.random.default_rng(3); rng.standard_normal((5, N, N))  # (used up, so that what follows comes out as it always has)
    f = os.path.join(OUT, 'snow.webp')
    Image.fromarray(np.clip(np.vstack([drifts(rng), crust(scan)]) + 0.5, 0, 255).astype(np.uint8)).save(f, quality=80, method=6)
    print(f, os.path.getsize(f) // 1024, 'KB')


def stars(path):
    rows = []
    for s in json.load(open(path))['features']:
        ra, dec = s['geometry']['coordinates']
        if dec < -33: continue  # never up this far north
        mag = float(s['properties']['mag']); bv = float(s['properties']['bv'] or 0.6)
        rows.append((mag, struct.pack('<HhBB', int(ra % 360 / 360 * 65535.99), round(dec / 90 * 32767), min(255, max(0, round((mag + 2) * 28))), min(255, max(0, round((bv + 0.5) * 90))))))
    rows.sort(key=lambda r: r[0])
    f = os.path.join(OUT, 'stars.bin')
    open(f, 'wb').write(b''.join(r[1] for r in rows))
    print(f, len(rows), 'stars')


if sys.argv[1] == 'snow': snow(sys.argv[2])
else: stars(sys.argv[2])
