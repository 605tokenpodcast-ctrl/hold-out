"""Makes the ground's pictures (../src/art/litter.webp, moss.webp, turf.webp) from photographs of real forest floor, moss and grass.
Needs Pillow, numpy and scipy.

    python3 art/ground.py <folder of originals> [litter moss turf]

The folder holds what CREDITS.md lists: t/<texture>/Diffuse.jpg and Displacement.jpg at 1k, and m/<model>/textures/<model>_diff_2k.jpg
and _Alpha_2k.png. Each picture is seen from straight above, joins edge to edge, and has its height in alpha."""
import math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

SRC, ONLY = sys.argv[1], sys.argv[2:]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
N = 1280                                                        # what's laid out here; the game gets half
LIFT = np.array((0.2126, 0.7152, 0.0722), np.float32)


def soft(a, r): return ndimage.gaussian_filter(a, (r, r, 0) if a.ndim == 3 else r, mode='wrap')
def field(rng, waves):
    """Smooth unevenness that joins edge to edge, `waves` lumps across: spread 1 round 0."""
    a = soft(rng.normal(size=(256, 256)), 256 / waves / 4); a = np.asarray(Image.fromarray((np.pad(a, 8, mode='wrap') / a.std()).astype(np.float32)).resize((N * 272 // 256,) * 2, Image.BICUBIC)); m = N * 8 // 256; return a[m:m + N, m:m + N]
def photo(name):
    """A photographed ground: its light (not its picture values), and its height with spread 1 round 0."""
    c = Image.open(f'{SRC}/t/{name}/Diffuse.jpg').convert('RGB').resize((N, N), Image.LANCZOS); h = np.asarray(Image.open(f'{SRC}/t/{name}/Displacement.jpg').convert('L').resize((N, N), Image.LANCZOS)).astype(np.float32); h = h - soft(h, N / 10); return (np.asarray(c).astype(np.float32) / 255) ** 2.2, h / h.std()
def even(c, keep=0.4, r=N / 12):
    """Takes out most of a photograph's broad light and dark, which would show as squares when it's laid again and again."""
    low = soft(c, r); return c / (low / low.mean((0, 1))) ** (1 - keep)


class Bits:
    """Small things cut out of a photograph: each its light (times its cover) and its cover, foot down."""
    def __init__(self, model, boxes, size='2k'):
        p = f'{SRC}/m/{model}/textures/{model}'; c = np.asarray(Image.open(f'{p}_diff_{size}.jpg').convert('RGB')).astype(np.float32); a = np.asarray(Image.open(f'{p}_Alpha_{size}.png').convert('L').resize(c.shape[1::-1])).astype(np.float32) / 255; self.all = []
        for x0, y0, x1, y1 in boxes:
            q = a[y0:y1, x0:x1]; l, n = ndimage.label(q > 0.3); q = q * ndimage.binary_dilation(l == np.bincount(l.ravel())[1:].argmax() + 1, iterations=2)
            self.all.append(np.dstack([(c[y0:y1, x0:x1] / 255) ** 2.2 * q[..., None], q]))
    def at(self, k, size, turn, wide=1.0):
        """The k-th, `size` dots tall, turned about its middle. Its last layer runs from 0 at the foot to 1 at the tip."""
        s = self.all[k]; h, w = s.shape[:2]; z = size / h; ca, sa = math.cos(turn), math.sin(turn); n = int(math.hypot(w * z * wide, size)) + 4; g = np.mgrid[0:n, 0:n].astype(np.float32) - n / 2 + 0.5
        x, y = (g[1] * ca + g[0] * sa) / z / wide, (-g[1] * sa + g[0] * ca) / z; b = max(0.0, 0.45 / z - 0.35); src = ndimage.gaussian_filter(s, (b, b, 0)) if b else s
        q = np.stack([ndimage.map_coordinates(src[..., i], [y + h / 2, x + w / 2], order=1) for i in range(4)], -1); return q, np.clip(0.5 - y / h, 0, 1)


class Bed:
    """The ground as it's laid: light and height, piece upon piece, each with a soft shadow on what's under it."""
    def __init__(self, light, height, cover=1.0): self.c, self.h, self.a = light.copy(), height.copy(), np.full(height.shape, cover, np.float32)
    def lay(self, x, y, piece, high, tint=1.0, shade=0.45, reach=2.0):
        n = piece.shape[0]; X, Y = np.arange(int(x) - n // 2, int(x) - n // 2 + n) % N, np.arange(int(y) - n // 2, int(y) - n // 2 + n) % N; ix = np.ix_(Y, X); a = piece[..., 3]
        if shade: self.c[ix] *= (1 - shade * np.clip(ndimage.gaussian_filter(a, reach) * 1.2, 0, 1))[..., None]
        self.c[ix] = self.c[ix] * (1 - a[..., None]) + piece[..., :3] * tint; self.h[ix] = self.h[ix] * (1 - a) + (self.h[ix] * 0.6 + high) * a; self.a[ix] = 1 - (1 - self.a[ix]) * (1 - a)
    def along(self, P, w):
        """For the dots round a line through points P, w wide at each: where they are, how far along it (0..1), how far to the side, and its width there."""
        P = np.asarray(P, np.float32); w = np.broadcast_to(np.asarray(w, np.float32), (len(P),)); m = float(w.max()) / 2 + 3; lo, hi = np.floor(P.min(0) - m).astype(int), np.ceil(P.max(0) + m).astype(int); Y, X = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]].astype(np.float32); best = np.full(X.shape, 1e9, np.float32); wide, far, off = np.ones_like(best), np.zeros_like(best), np.zeros_like(best); run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        for i in range(len(P) - 1):
            a, d = P[i], P[i + 1] - P[i]; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / (d @ d + 1e-6), 0, 1); ww = w[i] + (w[i + 1] - w[i]) * t; r = np.hypot(X - a[0] - d[0] * t, Y - a[1] - d[1] * t); k = r - ww / 2 < best; best[k] = (r - ww / 2)[k]; wide[k] = ww[k]; far[k] = (run[i] + (run[i + 1] - run[i]) * t)[k]; off[k] = (r * np.sign((X - a[0]) * d[1] - (Y - a[1]) * d[0]))[k]
        return np.ix_(np.arange(lo[1], hi[1]) % N, np.arange(lo[0], hi[0]) % N), best, far / max(run[-1], 1e-6), off, wide
    def line(self, P, w, col, high, shade=0.3, skin=None):
        """A needle, twig, stalk or blade through points P (dots), w wide at each, lit along its back. `skin`: a strip of photograph (strip()) laid along it, whose own cover cuts it out."""
        ix, best, far, off, wide = self.along(P, w); a = np.clip(0.5 - best, 0, 1); col = np.asarray(col, np.float32) * (0.72 + 0.45 * np.clip(-best / (wide / 2 + 0.3), 0, 1))[..., None]
        if skin is not None:
            n = np.hypot(*np.diff(np.asarray(P, np.float32), axis=0).T).sum(); q = skin[min(range(len(skin)), key=lambda i: abs(math.log(skin[i].shape[0] / n)))]; at = [far * (q.shape[0] - 1), np.clip(off / wide + 0.5, 0, 1) * (q.shape[1] - 1)]; q = np.stack([ndimage.map_coordinates(q[..., i], at, order=1) for i in range(4)], -1); a = a * q[..., 3] * (far > 0) * (far < 1); col = q[..., :3] / np.maximum(q[..., 3:], 0.05) * col
        self.c[ix] *= (1 - shade * (np.clip(1 - best / 2.2, 0, 1) if skin is None else np.clip(ndimage.gaussian_filter(a, 2.5) * 1.3, 0, 1)))[..., None]; self.c[ix] = self.c[ix] * (1 - a[..., None]) + col * a[..., None]; self.h[ix] = self.h[ix] * (1 - a) + (self.h[ix] * 0.5 + high) * a; self.a[ix] = 1 - (1 - self.a[ix]) * (1 - a)


def rgb(s): return (np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255) ** 2.2
def needles(bed, rng, n, high, *cols, per=1.0):
    """Spruce needles, 12 to 20 mm long. `per`: metres a side."""
    k = N / per
    for i in range(n): a, l, b = rng.uniform(0, 6.283), rng.uniform(0.012, 0.021) * k, rng.normal(0, 0.12); p = rng.uniform(0, N, 2); d = np.array([math.cos(a), math.sin(a)]); s = np.array([-d[1], d[0]]); bed.line([p, p + d * l / 2 + s * l * b, p + d * l], (0.0013 * k, 0.0015 * k, 0.0006 * k), rgb(cols[rng.integers(len(cols))]) * rng.uniform(0.7, 1.35), high + rng.uniform(0, 0.4))
def twigs(bed, rng, n, long, high, *cols, per=1.0):
    k = N / per
    for i in range(n):
        a, l, p, P = rng.uniform(0, 6.283), rng.uniform(*long) * k, rng.uniform(0, N, 2), []; m = 9
        for j in range(m): P.append(p.copy()); a += rng.normal(0, 0.16); p = p + np.array([math.cos(a), math.sin(a)]) * l / (m - 1)
        w = rng.uniform(0.0028, 0.006) * k; c = rgb(cols[rng.integers(len(cols))]) * rng.uniform(0.75, 1.25)
        for j in range(rng.integers(0, 4)): q, b = P[rng.integers(2, 8)], a + rng.choice((-1, 1)) * rng.uniform(0.5, 1.0); e = q + np.array([math.cos(b), math.sin(b)]) * l * rng.uniform(0.15, 0.35); bed.line([q, (q + e) / 2 + rng.normal(0, l * 0.02, 2), e], (w * 0.5, w * 0.4, w * 0.2), c, high)
        bed.line(P, np.linspace(w, w * 0.45, m), c, high + 0.3, 0.4)


def leaf(bed, rng, x, y, size, col, high):
    """A birch leaf lying loose: toothed edge, pale midrib and side veins, one half turned to the light."""
    n = int(size * 1.3) + 4; a = rng.uniform(0, 6.283); g = (np.mgrid[0:n, 0:n] - n / 2 + 0.5) / size; u, v = g[1] * math.cos(a) + g[0] * math.sin(a) + 0.5, -g[1] * math.sin(a) + g[0] * math.cos(a); v = v + 0.12 * rng.normal() * (u - 0.5) ** 2 * 4
    half = 0.40 * np.sin(np.pi * np.clip(u, 0, 1) ** 0.62) ** 0.85 * (1 + 0.05 * np.sin(u * 60)); cover = np.clip((half - np.abs(v)) * size * 0.9, 0, 1) * (u > 0) * (u < 1); rib = np.clip(1 - np.abs(v) * size / 1.6, 0, 1); vein = np.clip(np.cos((u * 1.0 - np.abs(v) * 0.9) * 44) - 0.6, 0, 1) * 1.2
    light = (1 + rng.uniform(-0.3, 0.3) * np.sign(v)) * (1 + 0.3 * rib + 0.16 * vein) * (1 - 0.35 * np.clip(np.abs(v) / np.maximum(half, 1e-3), 0, 1) ** 3 * rng.random()); c = np.clip(np.asarray(col) * light[..., None], 0, 1); bed.lay(x, y, np.dstack([c * cover[..., None], cover]), high, shade=0.4, reach=2.0)
def cone(bed, rng, x, y, long, col, high):
    """A fallen spruce cone: rows of overlapping scales round it, each light at its free edge and dark where it goes under the next."""
    n = int(long * 1.15) + 4; a = rng.uniform(0, 6.283); g = (np.mgrid[0:n, 0:n] - n / 2 + 0.5) / long; u, v = g[1] * math.cos(a) + g[0] * math.sin(a) + 0.5, -g[1] * math.sin(a) + g[0] * math.cos(a); half = 0.145 * np.clip(np.sin(np.pi * (0.10 + 0.86 * np.clip(u, 0, 1))), 0, 1) ** 0.55
    across = np.arcsin(np.clip(v / np.maximum(half, 1e-3), -1, 1)); row = u * 17; col_ = across * 2.4; odd = np.floor(row) % 2; q = (col_ + 0.5 * odd) % 1 - 0.5; edge = row % 1 - 0.34 * (1 - 4 * q * q); s = edge % 1; round_ = np.sqrt(np.clip(1 - (v / np.maximum(half, 1e-3)) ** 2, 0, 1))
    light = (0.35 + 1.15 * s ** 1.5) * (0.45 + 0.65 * round_) * (1 - 0.3 * (np.abs(q) > 0.42)); cover = np.clip((half * (1 + 0.10 * np.sin(row * 6.283)) - np.abs(v)) * long * 0.8, 0, 1) * (u > 0) * (u < 1); bed.lay(x, y, np.dstack([np.asarray(col) * light[..., None] * cover[..., None], cover]), high + 0.8 * round_, shade=0.6, reach=3.0)


def save(name, bed, mean, height, size=640, sat=0.8, gamma=1.0, q=56, gap=0.12):
    """The land's shader squares a picture, so it's kept as a root: what's twice as light there comes out so here. Then it's brought to `mean`,
    the colour the seasons' colours in land.ts expect of it, whatever the photographs were. The heights go in a picture of their own (heights())."""
    c = np.maximum(bed.c, 1e-5); grey = (c * LIFT).sum(-1, keepdims=True); c = np.maximum(grey + (c - grey) * sat, 1e-4)
    small = lambda a, n: np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.LANCZOS))
    c = np.maximum(np.dstack([small(c[..., i], size) for i in range(3)]), 1e-4)
    # Where nothing covers the ground it isn't black, but dim old growth and soil: `gap` of what's usual there.
    g = c.mean(-1, keepdims=True); low = gap * g.mean(); c = c + np.clip(low - g, 0, None) * np.array((1.1, 1.0, 0.8), np.float32)
    c = (c / c.mean((0, 1))) ** (0.5 * gamma); c = c / c.mean((0, 1)) * np.array(mean, np.float32); f = os.path.join(OUT, name + '.webp')
    Image.fromarray(np.clip(c, 0, 255).round().astype(np.uint8)).save(f, quality=q, method=6); print(name, os.path.getsize(f), 'bytes', c.reshape(-1, 3).std(0).round(1))
    # The light works with slopes, dot against dot, so single blades and needles are eased away and the lumps they make stay.
    h = small(soft(bed.h, 2.0), HIGH); h = (h - h.mean()) / h.std(); np.save(f'{SRC}/{name}_high.npy', np.clip(height + h * 42, 30, 255))
HIGH, ORDER = 512, ('litter', 'moss', 'turf')
def heights():
    """All three's heights, one under another. Not the pictures' own alphas: small enough to send, those have seven steps, and the light shows every one."""
    f = os.path.join(OUT, 'lumps.webp'); more = [np.asarray(Image.open(f).convert('L'))[len(ORDER) * HIGH:]] if os.path.exists(f) else [] # the shore's (shore.py) stays under them
    Image.fromarray(np.vstack([np.load(f'{SRC}/{n}_high.npy') for n in ORDER] + more).round().astype(np.uint8)).save(f, quality=60, method=6); print('lumps', os.path.getsize(f), 'bytes')


def moss(per=1.33):
    """A carpet of feather moss: thousands of scanned sprigs, each stepping out over the last, the tips light and the gaps between them dim."""
    rng = np.random.default_rng(41); k = N / per
    s = Bits('moss_01', [(1293, 328, 1606, 700), (1442, 1321, 1779, 1660), (539, 1334, 875, 1670), (998, 1278, 1244, 1570), (114, 1318, 421, 1540), (100, 181, 322, 529), (1696, 352, 1918, 700)])
    lump = 0.7 * field(rng, 5) + 0.45 * field(rng, 11); warm = field(rng, 6); bed = Bed(np.tile(rgb('#1f2110'), (N, N, 1)), lump * 0.6)
    for layer, (n, lo, hi, tone) in enumerate(((2600, 0.05, 0.085, 0.42), (3000, 0.045, 0.085, 0.7), (2600, 0.04, 0.08, 1.0), (900, 0.04, 0.075, 1.2))):
        for i in range(n):
            x, y = rng.uniform(0, N, 2); up = lump[int(y), int(x)]
            if layer > 1 and up + rng.normal(0, 0.5) < (-0.5, 0.3)[layer - 2]: continue        # the last ones grow on the humps
            j = rng.integers(len(s.all)); q, tip = s.at(j, rng.uniform(lo, hi) * k, rng.uniform(0, 6.283), rng.uniform(0.85, 1.15)); t = tone * rng.uniform(0.72, 1.3) * (0.93 + 0.09 * up); g = warm[int(y), int(x)] * 0.05 + rng.normal(0, 0.06)
            bed.lay(x, y, q, 0.35 * layer + up * 0.6 + 0.8 * tip, t * (0.5 + 0.8 * tip[..., None]) * np.array((1.06 + g, 1.0, 0.95 - g), np.float32), 0.5, 2.6)
    needles(bed, rng, 520, 1.6, '#8a643e', '#6f5138', '#a58760', per=per); twigs(bed, rng, 9, (0.05, 0.16), 1.6, '#6f5f50', '#4b3a2d', '#8a7c6c', per=per); bed.c = even(bed.c, 0.45)
    return bed


def litter(per=1.92):
    """What spruces and a few birches drop: a photographed floor of leaves, twigs and bark, needles photographed on another over the low half of it,
    and on top cones, loose needles, twigs and birch leaves."""
    rng = np.random.default_rng(42); k = N / per; (c, h), (n, m) = photo('forest_leaves_04'), photo('forrest_ground_03'); c, n = even(c, 0.35), even(n, 0.3)
    lum = lambda a: (a * LIFT).sum(-1, keepdims=True); c = lum(c) * (c / lum(c)) ** 0.75 * 1.0
    n = (lum(n) / lum(n).mean()) ** 1.5 * c.mean((0, 1)) * np.array((0.78, 0.74, 0.66), np.float32) * (1 + 0.15 * np.clip(field(rng, 9), -1, 1))[..., None]   # as brown as the leaves, and darker: that mat was a dry one
    edge = field(rng, 6) * 0.6 + field(rng, 17) * 0.45; over = np.clip((edge - 0.1 - 0.75 * h + 0.25 * m) * 1.6, 0, 1); bed = Bed(c * (1 - over[..., None]) + n * over[..., None], h * (1 - over) + (0.5 * m - 0.3) * over + 0.5 * field(rng, 6))
    bed.c *= (1 + 0.22 * np.clip(soft(bed.h, 1.5) - soft(bed.h, 14), -2, 2))[..., None]
    needles(bed, rng, 3800, 0.6, '#7c5636', '#93704a', '#6a4a32', '#a58760', '#54402f', per=per); twigs(bed, rng, 40, (0.06, 0.28), 1.2, '#8d8172', '#4b3a2d', '#a09482', '#5d4a3a', per=per)
    for i in range(60): leaf(bed, rng, *rng.uniform(0, N, 2), rng.uniform(0.036, 0.058) * k, rgb(('#9a6c3a', '#b98f45', '#7a5232', '#c39c55', '#8a6a48')[rng.integers(5)]) * rng.uniform(0.8, 1.25), 1.2)
    for i in range(12): cone(bed, rng, *rng.uniform(0, N, 2), rng.uniform(0.09, 0.13) * k, rgb(('#a3703f', '#8a5733', '#a88058')[i % 3]) * rng.uniform(0.85, 1.2), 1.8)
    needles(bed, rng, 1200, 1.6, '#8f6a45', '#b39268', '#6f5138', per=per); return bed


def turf(per=1.24):
    """A meadow's dead grass after the first storms: tussocks fallen over and combed one way by wind and wet, straw over bleached over rotting
    brown, with gaps down to the thatch (a photograph) and a little moss and green."""
    rng = np.random.default_rng(43); k = N / per; c, h = photo('withered_grass'); c = even(c, 0.5); low = field(rng, 5); damp = np.clip(field(rng, 7) * 0.8 + 0.05, 0, 1)
    c = c * np.array((0.50, 0.45, 0.39), np.float32) * (1 + 0.3 * h[..., None]); c = c * (1 - 0.6 * damp[..., None]) + rgb('#4d5327') * (0.7 + 0.3 * h[..., None]) * 0.6 * damp[..., None]; bed = Bed(np.maximum(c, 0), 0.3 * h + 0.5 * low)
    way = 1.0 * field(rng, 2) + 0.5 * field(rng, 5)
    for i in range(520):
        x, y = rng.uniform(0, N, 2); f = i / 520; ix = int(y), int(x); flow = way[ix] + rng.normal(0, 0.35); up = low[ix]
        if rng.random() < 0.08 + 0.25 * damp[ix]: continue
        tone = rgb(('#9c8358', '#ad966a', '#8a7450', '#bfa980', '#7d6b4a', '#87804c', '#a8946c', '#94876a')[rng.integers(8)]) * rng.uniform(0.8, 1.15) * (0.5 + 0.6 * f); fan, long = rng.uniform(0.25, 0.8), rng.uniform(0.10, 0.26); bow = rng.normal(0, 0.35)
        for j in range(rng.integers(14, 34)):
            a = flow + rng.normal(0, fan); to = flow + bow + rng.normal(0, 0.22); l = long * rng.uniform(0.45, 1.25) * k; q = np.array((x, y)) + rng.normal(0, 0.012 * k, 2); P = [q]; m = 7; curl = rng.normal(0, 0.5)
            for t in np.linspace(0, 1, m - 1): b = a + (to - a) * min(1, t * 1.6) + curl * t * t; q = q + np.array((math.cos(b), math.sin(b))) * l / (m - 1); P.append(q)
            w = rng.uniform(0.0016, 0.0034) * k; bed.line(P, w * np.array((0.8, 1, 1, 0.92, 0.75, 0.5, 0.2)), tone * rng.uniform(0.6, 1.4) * np.array((1, 1, rng.uniform(0.85, 1.1))), 0.5 + 1.2 * f + 0.4 * up, 0.22)
    for i in range(30):                                                # bleached stalks, long and thin
        a = way[tuple(rng.integers(0, N, 2))] + rng.normal(0, 0.6); p, l = rng.uniform(0, N, 2), rng.uniform(0.2, 0.42) * k; P = []
        for j in range(8): P.append(p.copy()); a += rng.normal(0, 0.07); p = p + np.array((math.cos(a), math.sin(a))) * l / 7
        bed.line(P, np.linspace(0.0026, 0.0012, 8) * k, rgb('#cdb98c') * rng.uniform(0.7, 1.1), 2.0)
    for i in range(9): leaf(bed, rng, *rng.uniform(0, N, 2), rng.uniform(0.034, 0.05) * k, rgb(('#8a6236', '#a5803c', '#6e4c30')[i % 3]), 1.6)
    bed.c = even(bed.c, 0.5); return bed


JOBS = {'litter': lambda: save('litter', litter(), (107, 103, 96), 85, gamma=0.8), 'turf': lambda: save('turf', turf(), (120, 117, 94), 100), 'moss': lambda: save('moss', moss(), (112, 114, 88), 110, gap=0.27)}
if __name__ == '__main__':
    for k in ONLY or JOBS: JOBS[k]()
    heights()
