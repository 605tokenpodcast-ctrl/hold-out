"""Makes the pictures of lake ice and wind-blown snow (../src/art/ice.webp, snow.webp) and the star list
(../src/art/stars.bin). Needs Pillow, numpy and scipy. (mountains.py makes the mountains.)

    python3 art/sky.py ice
    python3 art/sky.py snow <Poly Haven's snow_field_aerial_height_2k.png>
    python3 art/sky.py stars <stars.6.json from the npm package d3-celestial 0.7.35>

Ice and snow tile. ice.webp: white fractures (red), frozen-in bubbles and frost (green). snow.webp is two grey pictures
of heights, one above the other: long drifts with a steep lee side, the wind from the right, and the crust the wind has
carved on them, which is a real one, scanned from the air. They're apart because WebP smears sharp lines in one
colour into the others, and light falling on the snow shows it. paint.ts works out which way it all slopes.
stars.bin has six bytes a star, brightest first: right ascension (u16, a full turn), declination (i16, a
quarter turn either way), magnitude (u8, (v + 2) * 28) and colour (u8, (B-V + 0.5) * 90).
"""
import json, math, os, random, struct, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
N = 512


def noise(rng, sx, sy, n=N):
    """Smooth noise that tiles, blurred by so many pixels each way, spread to about 0..1."""
    a = ndimage.gaussian_filter(rng.standard_normal((n, n)), (sy, sx), mode='wrap')
    a = (a - a.mean()) / a.std()
    return np.clip(a * 0.22 + 0.5, 0, 1)


def cracks():
    """Straight, jagged fractures that branch and stop at one another, drawn twice as big and shrunk."""
    k = 2 * N
    im = Image.new('L', (k, k)); d = ImageDraw.Draw(im)
    r = random.Random(5)

    def run(x, y, a, length, w, v, depth):
        while length > 0:
            step = r.uniform(18, 60); a += r.gauss(0, 0.16)
            if r.random() < 0.07: a += r.choice((-1, 1)) * r.uniform(0.4, 0.9)
            nx, ny = x + math.cos(a) * step, y + math.sin(a) * step
            for ox in (-k, 0, k):
                for oy in (-k, 0, k): d.line((x + ox, y + oy, nx + ox, ny + oy), fill=int(v), width=max(1, round(w)))
            x, y, length = nx % k, ny % k, length - step
            if depth and r.random() < 0.16: run(x, y, a + r.choice((-1, 1)) * r.uniform(0.5, 1.3), length * r.uniform(0.2, 0.6), w * 0.55, v * 0.75, depth - 1)
            v *= 0.985

    for _ in range(4): run(r.random() * k, r.random() * k, r.random() * 6.3, 1500, 5, 255, 2)
    for _ in range(9): run(r.random() * k, r.random() * k, r.random() * 6.3, 620, 2, 170, 1)
    fine = np.asarray(im).astype(np.float32)
    # A fracture goes down into the ice at a slant: a faint white face beside each line.
    face = sum(np.roll(np.roll(fine, i * 2, 0), i, 1) * (1 - i / 9) for i in range(1, 9)) / 14
    a = np.maximum(fine, face)
    return a.reshape(N, 2, N, 2).mean((1, 3)) * 1.25


def bubbles(rng):
    """Methane and air frozen in: flat white discs in strings and clusters, and clouds of specks."""
    im = Image.new('L', (2 * N, 2 * N)); d = ImageDraw.Draw(im); r = random.Random(8); k = 2 * N
    for _ in range(46):
        x, y, big = r.random() * k, r.random() * k, r.uniform(2.5, 10)
        for _ in range(r.randint(3, 12)):
            s = big * r.uniform(0.25, 1); px, py = x + r.gauss(0, 26), y + r.gauss(0, 26); e = r.uniform(0.7, 1)
            v = r.randint(80, 190)
            for ox in (-k, 0, k):
                for oy in (-k, 0, k): d.ellipse((px - s + ox, py - s * e + oy, px + s + ox, py + s * e + oy), fill=v, outline=min(255, v + 60))
    a = np.asarray(im).astype(np.float32).reshape(N, 2, N, 2).mean((1, 3))
    frost = np.clip((noise(rng, 14, 14) - 0.55) * 3, 0, 1) * np.clip((noise(rng, 1.2, 1.2) - 0.45) * 3, 0, 1)
    return np.maximum(a, frost * 95)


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


def ice(scan=None):
    rng = np.random.default_rng(3); rng.standard_normal((3, N, N))  # (used up, so that what follows comes out as it always has)
    b, d = bubbles(rng), drifts(rng)
    f = os.path.join(OUT, 'snow.webp' if scan else 'ice.webp')
    a = np.vstack([d, crust(scan)]) if scan else np.dstack([cracks(), b, b * 0])
    Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).save(f, quality=80 if scan else 60, method=6)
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


if sys.argv[1] in ('ice', 'snow'): ice(*sys.argv[2:])
else: stars(sys.argv[2])
