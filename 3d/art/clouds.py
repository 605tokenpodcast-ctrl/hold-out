"""Makes what the clouds are shaped out of (../src/clouds.ts). Needs Pillow, numpy and scipy; takes about a minute.

    python3 art/clouds.py            both
    python3 art/clouds.py cloud      the noises of the low clouds
    python3 art/clouds.py cirrus     the high ice clouds

cloud.webp: two noises that fill a cube of 128 dots a side and repeat every way, cut in slices, sixteen in a row. The upper eight rows are soft lumps, which say where
there are clouds; the lower eight are heads of cauliflower, each of smaller ones, which give them their shape. (After Schneider and Vos, "The Real-time Volumetric
Cloudscapes of Horizon Zero Dawn", 2015.) cirrus.webp: ice clouds seen from under, how thick they are. Ice falls from small heads high up and is drawn out along a wind that
wavers: bright grains, in patches, smeared along the lines it blows in (Cabral and Leedom, "Imaging Vector Fields Using Line Integral Convolution", 1993). It repeats too.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
ALL = [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1)]


def spread(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)


def worley(rng, cells, n):
    """1 at each of many scattered points and less the further from the nearest."""
    pts = rng.random((cells, cells, cells, 3)); g = (np.arange(n) + 0.5) / n * cells; i = np.floor(g).astype(int); f = g - i; out = np.full((n, n, n), 9.0, np.float32)
    for a, b, c in ALL:
        p = pts[np.ix_((i + a) % cells, (i + b) % cells, (i + c) % cells)]
        d = (p[..., 0] + a - f[:, None, None]) ** 2 + (p[..., 1] + b - f[None, :, None]) ** 2 + (p[..., 2] + c - f[None, None, :]) ** 2
        np.minimum(out, d.astype(np.float32), out=out)
    return 1 - np.minimum(np.sqrt(out), 1)


def perlin(rng, cells, n):
    way = rng.normal(size=(cells, cells, cells, 3)); way /= np.linalg.norm(way, axis=-1, keepdims=True)
    g = (np.arange(n) + 0.5) / n * cells; i = np.floor(g).astype(int); f = g - i; s = f ** 3 * (f * (f * 6 - 15) + 10); out = 0
    for a, b, c in ((a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)):
        q = way[np.ix_((i + a) % cells, (i + b) % cells, (i + c) % cells)]
        d = q[..., 0] * (f - a)[:, None, None] + q[..., 1] * (f - b)[None, :, None] + q[..., 2] * (f - c)[None, None, :]
        out = out + d * (s if a else 1 - s)[:, None, None] * (s if b else 1 - s)[None, :, None] * (s if c else 1 - s)[None, None, :]
    return out.astype(np.float32)


def cloud(n=128):
    rng = np.random.default_rng(7)
    soft = spread(sum(perlin(rng, 4 * 2 ** k, n) * 0.5 ** k for k in range(5)))
    lumps = spread(soft * 0.55 + (worley(rng, 4, n) * 0.625 + worley(rng, 8, n) * 0.25 + worley(rng, 16, n) * 0.125) * 0.62)
    heads = spread(worley(rng, 6, n) * 0.52 + worley(rng, 12, n) * 0.27 + worley(rng, 24, n) * 0.14 + worley(rng, 48, n) * 0.07)
    slices = lambda a: np.concatenate([np.concatenate(list(a[r * 16:(r + 1) * 16]), 1) for r in range(8)], 0)
    save('cloud', np.concatenate([slices(lumps), slices(heads)], 0), 60)


def cirrus(n=1024):
    rng = np.random.default_rng(4)

    def rough(cells, layers):
        a = np.zeros((n, n))
        for k in range(layers):
            m = cells * 2 ** k; g = np.pad(rng.random((m, m)), ((2, 3), (2, 3)), mode='wrap'); x = np.arange(n) / n * m + 2
            a += ndimage.map_coordinates(g, np.meshgrid(x, x, indexing='ij'), order=3) * 0.5 ** k
        return (a - a.mean()) / a.std()

    wy = rough(2, 4) * 0.42; wx = 0.9 + rough(3, 3) * 0.3; l = np.hypot(wx, wy); wx /= l; wy /= l  # which way it blows, mostly along the picture

    def drawn(src, steps, step):
        at = lambda a, y, x: ndimage.map_coordinates(a, [y % n, x % n], order=1, mode='grid-wrap')
        rows, cols = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); out = src.copy(); total = 1.0
        for way, much in ((1, 1.0), (-1, 0.35)):  # a long tail behind, a short one before
            y, x = rows.astype(float), cols.astype(float)
            for i in range(steps):
                u, v = at(wx, y, x), at(wy, y, x); y = y + way * step * v; x = x + way * step * u
                w = np.exp(-(i / steps * 1.6) ** 2) * much; out = out + w * at(src, y, x); total += w
        return out / total

    grains = lambda size: np.clip(ndimage.gaussian_filter(rng.random((n, n)), size, mode='wrap') - 0.5, 0, 1)
    patch = np.clip(rough(3, 5) * 0.42 + 0.24, 0, 1) ** 1.2
    long = drawn(grains(1.1) * np.clip(rough(14, 3) * 0.6 + 0.1, 0, 1.6) * patch, 70, 1.7)
    short = drawn(grains(1.6) * np.clip(rough(9, 3) * 0.7, 0, 2) * patch, 26, 1.9)
    veil = ndimage.gaussian_filter(patch, 14, mode='wrap') * np.clip(0.5 + 0.25 * rough(6, 5), 0, 1); uneven = rough(5, 6)
    full = lambda a: np.clip(a / np.percentile(a, 99.3), 0, 1)
    save('cirrus', np.clip((0.50 * full(long) + 0.40 * full(short)) * (1 + 0.35 * uneven) + 0.30 * full(veil) * (1 + 0.3 * uneven), 0, 1), 60)


def save(name, a, quality):
    f = os.path.join(OUT, name + '.webp'); Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(f, quality=quality, method=6); print(name, os.path.getsize(f))


for make in (cloud, cirrus):
    if len(sys.argv) < 2 or make.__name__ in sys.argv[1:]: make()
