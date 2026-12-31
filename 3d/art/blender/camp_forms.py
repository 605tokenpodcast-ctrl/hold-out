"""What lies about a camp, as solids and their colours, in game space (metres, y up): see PARTS at the foot. Places match ../../src/camp.ts and ../../src/room.ts."""
from sculpt import *
from scipy.spatial import cKDTree
A = lambda *v: np.array(v[0] if len(v) == 1 else v, float)
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
mix = lambda a, b, t: a + (b - a) * (np.asarray(t)[..., None] if np.ndim(t) and np.ndim(a) + np.ndim(b) else t)
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
_T = np.random.default_rng(3).random((32, 32, 32)).astype(np.float32)
def noise(p, f=1.0, seed=0):
    q = p * f + seed * 7.13; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): out = out + _T[(i[:, 0] + dx) & 31, (i[:, 1] + dy) & 31, (i[:, 2] + dz) & 31] * np.where(dx, t[:, 0], 1 - t[:, 0]) * np.where(dy, t[:, 1], 1 - t[:, 1]) * np.where(dz, t[:, 2], 1 - t[:, 2])
    return out * 2 - 1
def fbm(p, f, n=4, seed=0): return sum(noise(p, f * 2 ** k, seed + k) * 0.5 ** k for k in range(n)) / (2 - 0.5 ** (n - 1))
def oval(p, c, r): q = (p - A(c)) / A(r); l = np.linalg.norm(q, axis=1); return (l - 1) * min(r) * np.clip(l, 0.4, 1) ** 0  # close enough near the skin
def box(p, c, r, e=0.02): q = np.abs(p - A(c)) - A(r) + e; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - e
def rod(p, a, b, r, r2=None): a, b = A(a), A(b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (r if r2 is None else r + (r2 - r) * t)
def turn(p, a): c, s = np.cos(a), np.sin(a); return np.stack([p[:, 0] * c - p[:, 2] * s, p[:, 1], p[:, 0] * s + p[:, 2] * c], 1)

class Cells:
    """Cells of uneven size filling a box, for laid stones, cracked char and shovel marks."""
    def __init__(s, lo, hi, size, seed, jitter=0.36, brick=False):
        r = np.random.default_rng(seed); s.size = A(size); lo, hi = A(lo) / s.size - 1, A(hi) / s.size + 2
        g = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        if brick: g[:, 0] += 0.5 * (np.round(g[:, 1] - lo[1]).astype(int) % 2); g[:, 2] += 0.5 * (np.round(g[:, 1] - lo[1]).astype(int) % 2)
        s.p = g + r.uniform(-jitter, jitter, g.shape); s.t = cKDTree(s.p); s.v = r.random((len(g), 4))
    def __call__(s, p): d, i = s.t.query(p / s.size, 2); return d[:, 1] - d[:, 0], d[:, 0], s.v[i[:, 0]]

# ---- stones --------------------------------------------------------------------------------------------------------------------------
def boulder(seed):
    r = np.random.default_rng(seed); n = r.normal(size=(15, 3)); n /= np.linalg.norm(n, axis=1)[:, None]; o = r.uniform(0.74, 1.0, 15)
    def f(q): d = q @ n.T - o; return np.log(np.exp(d * 13).sum(1)) / 13
    return f
RING = [(i / 12 * 6.283 + 0.09 * np.sin(i * 5.1), 0.545 + 0.022 * np.sin(i * 3.7), A(0.155 + 0.02 * np.sin(i * 7), 0.105 + 0.026 * np.cos(i * 2.9), 0.118 + 0.016 * np.sin(i * 4.3)), boulder(40 + i), i) for i in range(12)]
def ringstones(p):
    out = np.full(len(p), 9.0); who = np.zeros(len(p), int)
    for a, rad, s, f, i in RING:
        c = A(np.cos(a) * rad, s[1] * 0.62, np.sin(a) * rad); q = p - c; near = (q ** 2).sum(1) < 0.3 ** 2
        if near.any(): u = q[near]; t = np.stack([-u[:, 0] * np.sin(a) + u[:, 2] * np.cos(a), u[:, 1], u[:, 0] * np.cos(a) + u[:, 2] * np.sin(a)], 1); d = f(t / s) * s.min(); o = out[near]; w = who[near]; who[near] = np.where(d < o, i, w); out[near] = np.minimum(o, d)
        far = ~near; out[far] = np.minimum(out[far], np.sqrt((q[far] ** 2).sum(1)) - 0.16)
    return out, who
CHIPS = Cells((-0.6, 0, -0.6), (0.6, 0.1, 0.6), (0.052, 9, 0.052), 8, 0.45)
def ashbed(p):
    d = np.hypot(p[:, 0], p[:, 2]); e, c, v = CHIPS(p * [1, 0, 1]); chip = (v[:, 0] < 0.02 + 0.17 * step(0.18, 0.42, d)) * step(0.02, 0.3, e) * 0.022 * (0.5 + v[:, 1])
    return d, chip, 0.052 * (1 - (d / 0.5) ** 2) + 0.012 * fbm(p * [1, 0, 1], 9) + 0.004 * noise(p * [1, 0, 1], 60) + chip
def ring(p): s = ringstones(p)[0] + 0.007 * fbm(p, 16) + 0.002 * noise(p, 90); return np.minimum(s, np.maximum(p[:, 1] - ashbed(p)[2], np.hypot(p[:, 0], p[:, 2]) - 0.56) * 0.7)
GREYS = np.array([rgb(c) for c in ('#77736b', '#8a847a', '#686660', '#93897c', '#7d7468')])
def rock_paint(p, tint, k=1.0): c = tint * (1 + 0.26 * fbm(p, 14, 4, 2))[:, None]; c = mix(c, rgb('#b9b3a4'), 0.5 * step(0.28, 0.5, noise(p, 21, 5))); return mix(c, rgb('#54524c'), 0.55 * step(0.3, 0.6, noise(p, 70, 9))) * k
def col_ring(p, n):
    s, who = ringstones(p); d, chip, h = ashbed(p); r = np.hypot(p[:, 0], p[:, 2]); c = rock_paint(p, GREYS[who % 5]); face = -(n[:, 0] * p[:, 0] + n[:, 2] * p[:, 2]) / np.maximum(r, 0.05)
    c = mix(c, rgb('#17130f'), np.clip(step(-0.1, 0.7, face + 0.35 * fbm(p, 11)) * step(0.6, 0.46, r) * 1.05, 0, 0.93))
    a = mix(rgb('#8b867e'), rgb('#26221f'), np.clip(step(0.16, 0.46, d + 0.12 * fbm(p, 8)), 0, 1)); a = a * (1 + 0.2 * noise(p, 55))[:, None]; a = mix(a, rgb('#0a0908'), np.clip(chip * 160, 0, 1))
    return np.where((s < 0.014)[:, None], c, a)
CHAR = Cells((-0.1, -0.3, -0.1), (0.1, 0.3, 0.1), (0.021, 0.034, 0.021), 5, 0.3)
def brand(p):
    """A log burnt through, checked across and along like an alligator's back, lying up the y axis; the fire still in its deepest cracks is painted orange."""
    t = np.clip(p[:, 1] / 0.24, -1, 1); q = p.copy(); q[:, 0] -= 0.012 * np.sin(t * 2.4); a = np.arctan2(q[:, 2], q[:, 0]); e, _, v = CHAR(p + 0.004 * noise(p, 30)[:, None])
    r = 0.052 * (1 - 0.3 * step(0.45, 1, t) - 0.06 * t) * (1 + 0.09 * np.sin(a * 2 + 1) + 0.05 * np.sin(a * 5 + t * 6)) - 0.004 * step(0.4, 0.9, v[:, 0])  # some blocks have fallen away
    return np.maximum(np.hypot(q[:, 0], q[:, 2]) - r, np.abs(p[:, 1]) - 0.24 + 0.05 * v[:, 0] * step(0.1, 0.24, np.abs(p[:, 1]))) * 0.8 + 0.0062 * (np.exp(-np.clip(e, 0, 1) * 9) - 0.25) + 0.0012 * noise(p * [1, 0.25, 1], 160)
def embers(e, p, f, bias): return step(0.1, 0.02, e) * step(0.0, 0.3, fbm(p, f, 3, 17) + bias)
def col_brand(p, n):
    e, _, v = CHAR(p + 0.004 * noise(p, 30)[:, None]); c = mix(rgb('#15120f'), rgb('#2c2826'), step(-0.5, 0.6, noise(p * [1, 0.2, 1], 130) + 0.6 * v[:, 2] - 0.3)); ash = step(0.1, 0.75, fbm(p, 13, 4, 6) + 0.55 * n[:, 2] + 0.3 * (v[:, 1] - 0.5))  # ash lies in films over the side that's burnt longest
    c = mix(c, rgb('#8d877f') * (1 + 0.2 * noise(p, 150))[:, None], 0.62 * ash * step(0.03, 0.2, e)); return mix(c, rgb('#a83c08'), embers(e, p, 9, 0.16 - 0.25 * n[:, 2]))
LUMP = [(A(np.cos(i * 2.4) * d, 0.022 + 0.045 * (1 - d / 0.27) * (i % 3) / 2, np.sin(i * 2.4) * d), 0.017 + 0.021 * ((i * 7) % 11) / 10, boulder(90 + i)) for i in range(64) for d in [0.265 * np.sqrt((i + 0.5) / 64)]]
COALC = Cells((-0.3, 0, -0.3), (0.3, 0.12, 0.3), (0.017, 0.021, 0.017), 6, 0.36)
def coals(p):
    out = np.full(len(p), 9.0)
    for c, s, f in LUMP: q = p - c; l = np.sqrt((q ** 2).sum(1)); near = l < s * 2; d = l - s * 1.15; d[near] = f(q[near] / s) * s; out = np.minimum(out, d)
    bed = p[:, 1] - 0.016 * step(0.3, 0.2, np.hypot(p[:, 0], p[:, 2])) - 0.004 * noise(p, 70)
    return np.minimum(out, np.maximum(bed, np.hypot(p[:, 0], p[:, 2]) - 0.3) * 0.7) + 0.0035 * (np.exp(-np.clip(COALC(p)[0], 0, 1) * 8) - 0.3)
def col_coals(p, n):
    e, _, v = COALC(p); d = np.hypot(p[:, 0], p[:, 2]); low = step(0.05, 0.012, p[:, 1]); c = mix(rgb('#14110f'), rgb('#312c29'), step(-0.5, 0.6, noise(p, 120))); c = mix(c, rgb('#9a938a') * (1 + 0.2 * noise(p, 140))[:, None], np.clip(0.75 * step(0.45, 1, n[:, 1]) * step(0.0, 0.5, fbm(p, 15, 4, 3) + 0.35 * v[:, 0]) + 0.4 * low * step(0.12, 0.28, d), 0, 0.9))
    return mix(c, rgb('#b8440a'), np.clip(embers(e, p, 11, 0.12 + 0.3 * low - 1.6 * np.maximum(d - 0.14, 0)) + 0.9 * step(0.35, -0.3, n[:, 1]) * step(0.3, 0.12, d), 0, 1))
CLAY = rgb('#6a5a45')
def onto(p, base):
    """Each place moved on to the wall's face, so a stone is the same stone all the way through and leaves no caves behind it."""
    d = base(p); e = 0.012; G = np.stack([base(p + e * a) - base(p - e * a) for a in np.eye(3)], 1); return p - G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-6) * d[:, None], d
# River stones, as they're laid in the cabins on Upper Twin Lake (NPS photos): rounded, of every size and colour, crowded together with the clay well back between them.
class Cobbles:
    """Round stones of uneven size over a wall: how far in from its own edge a place is (metres, corners rounded), and which stone's it is."""
    def __init__(s, lo, hi, size, seed, spread=0.45):
        r = np.random.default_rng(seed); s.size = size; lo, hi = A(lo) / size / A(1, 0.78, 1) - 1, A(hi) / size / A(1, 0.78, 1) + 2; g = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        g[:, 0] += 0.5 * (np.round(g[:, 1] - lo[1]).astype(int) % 2); g[:, 2] += 0.5 * (np.round(g[:, 1] - lo[1]).astype(int) % 2); s.p = (g + r.uniform(-0.3, 0.3, g.shape)) * [1, 0.78, 1]; s.t = cKDTree(s.p); s.w = r.uniform(-spread, spread, len(g)) * 0.42; s.v = r.random((len(g), 6))
    def __call__(s, p):
        q = p / s.size; d, i = s.t.query(q, 9); pw = d ** 2 - s.w[i]; o = np.argsort(pw, 1); i = np.take_along_axis(i, o, 1); pw = np.take_along_axis(pw, o, 1); c = s.p[i[:, 0]]
        gap = (pw[:, 1:] - pw[:, :1]) / (2 * np.maximum(np.linalg.norm(s.p[i[:, 1:]] - c[:, None], axis=2), 1e-6)); k = 0.075; return -k * np.log(np.exp(-gap / k).sum(1)) * s.size, i[:, 0], s.v[i[:, 0]]
def masonry(p, base, C, deep=0.055):
    q, d = onto(p, base); e, i, v = C(q); r = C.size * 0.42; t = np.clip(e / r, -0.25, 1); dome = np.where(t > 0, np.sqrt(np.clip(1 - (1 - np.clip(t, 0, 1)) ** 2.3, 0, 1)), t * 1.2)
    return d - deep * dome * (0.8 + 0.4 * v[:, 0]) + 0.026 + 0.004 * fbm(p, 17) + 0.0012 * noise(p, 70)
STONES = np.array([rgb(c) for c in ('#5d6062', '#75746f', '#8c8a83', '#4c4f52', '#7d7263', '#6a5446', '#8a6a55', '#62665c', '#a09a8c', '#6e6f73', '#55504a', '#7c5a4a')])
def laid(p, base, C):
    e, i, v = C(onto(p, base)[0]); c = STONES[(v[:, 1] * 12).astype(int) % 12] * (0.78 + 0.44 * v[:, 2])[:, None]; c = mix(c, np.repeat(c.mean(1)[:, None], 3, 1), 0.3) * 0.92 * (1 + 0.16 * fbm(p + v[:, 3:4] * 9, 22, 4, 2))[:, None]; c = mix(c, c * 1.35 + 0.05, 0.5 * step(0.3, 0.55, noise(p + v[:, 3:4] * 9, 60, 5)))
    return mix(c, rgb('#57493a') * (0.8 + 0.25 * noise(p, 40))[:, None], step(0.010, -0.004, e))
HC = Cobbles((-1, -0.3, -1.1), (1, 3.2, 0.1), 0.15, 21)
def hearthbase(p):
    """A fireplace built against the cabin's end wall: two cheeks, a slab over them, and a breast that narrows as it goes up. The fire's middle is the origin."""
    x, y, z = p.T; w = 0.72 - 0.34 * step(1.15, 1.95, y); back = -0.98; front = -0.3 - 0.3 * step(1.1, 1.9, y)
    d = box(p, (0, 1.42, 0), (9, 1.52, 9), 0.01); d = np.maximum(d, np.abs(x) - w); d = np.maximum(d, np.maximum(back - z, z - front) * 0.95)
    arch = np.maximum(np.maximum(np.abs(x) - 0.4, y - 0.86 - 0.08 * np.cos(np.clip(x / 0.4, -1, 1) * 1.57)), -0.72 - z); return smax(d, -arch, 0.03)
def hearth(p): d = masonry(p, hearthbase, HC); q = p + 0.008 * fbm(p, 10)[:, None]; return np.minimum(d, box(q, (0, 1.02, -0.2), (0.74, 0.075, 0.17), 0.035))  # a slab of stone for a shelf
def col_hearth(p, n):
    c = laid(p, hearthbase, HC); shelf = box(p, (0, 1.02, -0.2), (0.74, 0.075, 0.17), 0.035) < 0.02; c = np.where(shelf[:, None], rock_paint(p, rgb('#8b8478')), c); x, y, z = p.T
    soot = step(0.62, 0.3, np.abs(x)) * step(1.35, 0.7, y) * step(-0.1, -0.42, z + 0.1 * fbm(p, 6)) + 0.7 * step(0.5, 0.1, np.abs(x)) * bump(y, 1.0, 0.22) * step(0.1, -0.1, z) + 0.45 * step(0.4, 0.0, np.abs(x) + 0.2 * fbm(p, 4)) * step(1.9, 1.1, y); return mix(c, rgb('#12100e'), np.clip(soot, 0, 0.93))
CC = Cobbles((-0.6, 1, -0.6), (0.6, 4, 0.6), 0.13, 31)
def chimneybase(p): t = step(3.2, 3.34, p[:, 1]) * 0.035; d = box(p, (0, 2.45, 0), (0.31, 1.05, 0.28), 0.03) - t * 0.6; return smax(d, -np.maximum(np.maximum(np.abs(p[:, 0]) - 0.15, np.abs(p[:, 2]) - 0.13), 3.2 - p[:, 1]), 0.02)
def chimney(p): return masonry(p, chimneybase, CC, 0.07)
def col_chimney(p, n): c = laid(p, chimneybase, CC); ins = (np.abs(p[:, 0]) < 0.2) & (np.abs(p[:, 2]) < 0.18); c = mix(c, rgb('#0d0b0a'), np.where(ins, 0.95, 0.65 * step(3.2, 3.5, p[:, 1] + 0.12 * fbm(p, 7)))); return mix(c, rgb('#5f6b35'), 0.6 * step(0.12, 0.4, fbm(p, 5, 3, 4)) * step(0, 0.6, n[:, 1] + 0.3))

# ---- bedding -------------------------------------------------------------------------------------------------------------------------
def bagwidth(z): return np.interp(z, [-1.02, -0.9, -0.7, -0.45, 0, 0.5, 0.8, 0.95], [0.13, 0.235, 0.275, 0.375, 0.35, 0.285, 0.24, 0.17])
def bag(p):
    """A mummy bag lying empty: quilted across in tubes, a zip down one side, the hood open on its lining. Head toward -z."""
    x, y, z = p.T; w = bagwidth(z); seam = np.abs(np.sin((z + 0.03 * np.sin(x * 5)) / 0.155 * np.pi)); puff = np.sqrt(np.clip(seam, 0, 1)); u = np.clip(np.abs(x) / w, 0, 1.2)
    h = (0.082 + 0.05 * puff) * np.sqrt(np.clip(1 - u ** 3.2, 0, 1)) * (1 + 0.16 * fbm(p * [1, 0, 1], 3.2)) + 0.03 * bump(np.abs(x), 0.16, 0.1) * step(-0.3, 0.2, z)
    h -= 0.018 * bump(x - 0.55 * w, 0, 0.012) * step(-0.62, -0.5, z); h += 0.006 * fbm(p * [1, 0, 1], 17, 3)
    top = np.maximum(y - 0.062 - h, 0.03 * u ** 4 - y); d = np.maximum(top * 0.8, (np.abs(x) - w - 0.012 * puff) * 0.8); d = np.maximum(d, np.maximum(-1.02 - z, z - 0.95)); d = smax(d, top, 0.03)
    hood = oval(p, (0, 0.175, -0.74), (0.185, 0.1, 0.19)); d = smax(d, -hood, 0.02); return smin(d, np.abs(hood) + np.maximum(0, np.abs(top) * 0.8 - 0.0) - 0.012, 0.012)
def col_bag(p, n):
    x, y, z = p.T; c = mix(rgb('#403f36'), rgb('#59564a'), step(-0.3, 0.5, fbm(p, 6))); c = mix(c, rgb('#2a2924'), 0.55 * bump(np.sin(z / 0.155 * np.pi), 0, 0.12)); c = mix(c, rgb('#22262b'), (np.abs(x - 0.55 * bagwidth(z)) < 0.014) * (z > -0.55) * 0.9)
    c = mix(c, rgb('#b8c0c4'), bump(np.abs(x - 0.55 * bagwidth(z)), 0, 0.003) * (z > -0.55) * (np.sin(z * 900) > 0)); inn = oval(p, (0, 0.175, -0.74), (0.185, 0.1, 0.19)); c = np.where((inn < 0.006)[:, None], rgb('#7c6a4d') * (1 + 0.14 * fbm(p, 9))[:, None], c)
    return mix(c, rgb('#6d6353'), 0.28 * step(0.1, 0.6, fbm(p, 3, 4, 8)))
def pad(p): x, y, z = p.T; r = 0.028 + 0.011 * np.sin(z / 0.05 * np.pi) * np.cos(x / 0.05 * np.pi); return np.maximum(np.maximum(np.maximum(y - r - 0.018, -y), box(p, (0, 0, 0), (0.31, 0.2, 0.92), 0.05)) * 0.8, -9)
def col_pad(p, n): return mix(rgb('#6f6a4c'), rgb('#4a4736'), np.clip(step(0.05, 0.02, p[:, 1]) * 0.8 + 0.4 * step(0, 0.5, fbm(p, 5)), 0, 1))
def sack(p):
    """A cloth bag of food, tied at the neck."""
    y = p[:, 1]; a = np.arctan2(p[:, 2], p[:, 0]); r = np.interp(y, [-0.01, 0.0, 0.03, 0.08, 0.13, 0.165, 0.182, 0.2, 0.225], [0.04, 0.066, 0.086, 0.09, 0.07, 0.034, 0.02, 0.034, 0.05])
    k = step(0.08, 0.17, y); r = r * (1 + (0.035 + 0.13 * k) * np.sin(a * 9 + 2 * np.sin(y * 30)) * (0.3 + k) + 0.06 * np.sin(a * 2 + 1) * (1 - k)) + 0.003 * fbm(p, 24); d = np.hypot(p[:, 0], p[:, 2]) - r; d = np.maximum(d * 0.7, np.maximum(-y, y - 0.222 - 0.006 * np.sin(a * 5)))
    d = smax(d, -np.maximum(np.hypot(p[:, 0], p[:, 2]) - r + 0.007, 0.19 - y), 0.004); return np.minimum(d, np.hypot(np.hypot(p[:, 0], p[:, 2]) - 0.023, (y - 0.182) + 0.004 * np.sin(a)) - 0.0055)
def col_sack(p, n): t = np.abs(p[:, 1] - 0.182) < 0.008; c = rgb('#d9d2c2') * (1 + 0.14 * fbm(p, 14))[:, None]; c = mix(c, rgb('#8e8068'), 0.5 * step(0.06, 0.0, p[:, 1])); return np.where((t & (np.hypot(p[:, 0], p[:, 2]) > 0.018))[:, None], rgb('#5d4a30'), c)

# ---- food and hides ------------------------------------------------------------------------------------------------------------------
def side(p): z = p[:, 2]; return np.where(z > 0, 1.0, -1.0)
def fishdry(p):
    """A salmon split for drying as they hang in the smokehouses there: the tail left on over the pole (at the origin) and a side down each way, flesh out, cut across, its belly edge curling."""
    x, y, z = p.T; k = side(p); L = np.where(k > 0, 0.365, 0.345); t = np.clip(-y / L, 0, 1); half = np.interp(t, [0, 0.06, 0.16, 0.4, 0.7, 0.9, 1], [0.030, 0.032, 0.042, 0.056, 0.066, 0.069, 0.060]) + 0.0045 * noise(p * [0, 1, 0], 24) + 0.0022 * noise(p * [0, 1, 0], 60) + 0.0016 * noise(p * [0, 1, 0], 150)
    u = x + k * 0.006 * np.sin(t * 5); v = u / half; sheet = 0.026 + 0.016 * np.sin(t * 2.6) + 0.010 * k * t * np.sin(t * 6 + 1) - 0.020 * t * np.abs(v) ** 3 + 0.0035 * np.sin(t * 21 + v * 2); cut = np.abs((y / 0.062 + 0.5 * noise(p * [1, 1.0, 1], 11)) % 1 - 0.5)
    out = 0.0052 * (1 - 0.45 * np.abs(v) ** 2) - 0.0011 * step(0.05, 0.0, cut) * step(0.1, 0.25, t) + 0.0007 * fbm(p * [1, 2.5, 1], 30); d = np.maximum(np.abs(np.abs(z) - sheet) - out, np.maximum(np.abs(u) - half, np.maximum(y - 0.012, -L - y + 0.02 * v ** 2 + 0.009 * noise(p * [1, 0, 1], 55)))) * 0.62
    bridge = np.maximum(np.abs(np.hypot(y, z) - 0.0275) - 0.004, np.maximum(-y, np.abs(x) - 0.029)); return smin(d, bridge, 0.006)
def col_fishdry(p, n):
    x, y, z = p.T; k = side(p); t = np.clip(-y / 0.355, 0, 1); half = np.interp(t, [0, 0.06, 0.16, 0.4, 0.7, 0.9, 1], [0.030, 0.032, 0.042, 0.056, 0.066, 0.069, 0.060]); v = np.abs(x + k * 0.006 * np.sin(t * 5)) / half; flesh = k * n[:, 2] > -0.15; cut = np.abs((y / 0.062 + 0.5 * noise(p * [1, 1.0, 1], 11)) % 1 - 0.5)
    c = mix(rgb('#852c1c'), rgb('#ad4a2c'), step(-0.5, 0.6, fbm(p * [1, 2, 1], 26) + 0.5 * (0.5 - v))); c = mix(c, rgb('#e2ab7c'), 0.7 * step(0.39, 0.5, np.abs(((y - 0.55 * np.abs(x) + 0.004 * noise(p, 22)) / 0.026) % 1 - 0.5)) * step(1.0, 0.7, v) * step(-0.4, 0.3, noise(p, 45, 3))); c = mix(c, rgb('#c39a72'), 0.8 * step(0.9, 0.985, np.maximum(v, t + 0.03 * noise(p, 60)))); c = mix(c, rgb('#5a2a1c'), 0.45 * step(0.05, 0.0, cut) * step(0.1, 0.25, t)); c = mix(c, rgb('#48241a'), np.clip(0.85 * step(0.74, 1.0, v + 0.1 * fbm(p, 22)) + 0.6 * step(0.12, 0.02, t) + 0.5 * step(0.93, 1, t), 0, 0.9))
    skin = mix(rgb('#3c3d38'), rgb('#8f8d80'), step(0.1, 0.75, v)) * (1 + 0.22 * noise(p, 170))[:, None]; skin = mix(skin, rgb('#6e3a22'), 0.35 * step(0, 0.5, fbm(p, 15, 3, 4))); return np.where(flesh[:, None], c, skin) * (1 + 0.1 * fbm(p, 34))[:, None]
def strip(seed):
    def f(p):
        """Meat cut thin with the grain and laid over the pole: dried it's narrower, twisted, and curled along its edges."""
        x, y, z = p.T; k = side(p); L = np.where(k > 0, 0.31 + 0.035 * np.sin(seed), 0.25 + 0.04 * np.cos(seed)); t = np.clip(-y / 0.34, 0, 1); u = x - (0.012 * np.sin(t * 6 + seed + k) + 0.004 * np.sin(t * 19 + seed)) * np.minimum(t * 4, 1); half = 0.019 + 0.006 * np.sin(t * 8 + seed + k) + 0.0045 * noise(p * [0, 1, 0], 45, seed) - 0.012 * step(0.6, 1, -y / L)
        twist = (0.55 + 0.5 * np.sin(seed + k)) * t * k; sheet = 0.027 + 0.010 * np.sin(t * 7 + seed * 2) * t + twist * u + 5.5 * u * u * np.cos(t * 5 + seed) + 0.0022 * np.sin(t * 31 + seed); d = np.maximum(np.abs(np.abs(z) - sheet) - 0.0032 - 0.0012 * fbm(p * [3, 0.6, 1], 40), np.maximum(np.abs(u) - half, np.maximum(y - 0.008, -L - y))) * 0.58
        return smin(d, np.maximum(np.abs(np.hypot(y, z) - 0.0275) - 0.0038, np.maximum(-y, np.abs(x) - 0.019)), 0.005)
    return f
def col_strip(p, n): c = mix(rgb('#241512'), rgb('#4a2c22'), step(-0.45, 0.5, fbm(p * [3.5, 0.35, 3.5], 30))); c = mix(c, rgb('#6a4432'), 0.35 * step(0.1, 0.5, noise(p * [3, 0.3, 3], 45, 7))); return mix(c, rgb('#a98a62'), 0.55 * step(0.42, 0.6, noise(p * [2.6, 0.3, 2.6], 26, 4)))
def fishraw(p):
    """A whole fish hung by the tail, its head down; the top of its tail is the origin."""
    x, y, z = p.T; s = -y; ax = np.abs(z); hgt = np.interp(s, [0.03, 0.06, 0.1, 0.17, 0.24, 0.29, 0.325, 0.345], [0.012, 0.014, 0.024, 0.037, 0.039, 0.033, 0.02, 0.004]); wid = hgt * np.interp(s, [0.03, 0.12, 0.25, 0.34], [0.3, 0.42, 0.52, 0.6])
    d = (np.sqrt((x / np.maximum(hgt, 1e-3)) ** 2 + (z / np.maximum(wid, 1e-3)) ** 2) - 1) * wid * 0.8; d = np.maximum(d, np.maximum(0.03 - s, s - 0.345))
    fin = lambda a, b, h0, h1, side: np.maximum(np.maximum(ax - 0.0022 - 0.0006 * np.sin(s * 900), np.maximum(a - s, s - b)), np.maximum(side * x - np.interp(s, [a, b], [h0, h1]), -side * x)); tail = np.maximum(ax - 0.0025 - 0.0006 * np.sin(x * 900), np.maximum(np.maximum(-s + 0.008 * np.cos(x * 60), s - 0.05), np.abs(x) - np.interp(s, [0, 0.05], [0.036, 0.011])))
    for q in (tail, fin(0.15, 0.2, 0.046, 0.06, -1), fin(0.085, 0.115, 0.03, 0.05, 1), fin(0.17, 0.2, 0.044, 0.056, 1), fin(0.09, 0.1, 0.026, 0.036, -1)): d = smin(d, q * 0.8, 0.004)
    d += 0.0025 * bump(s, 0.283 - 0.35 * np.abs(x), 0.003) * (np.abs(x) < 0.03); d = smax(d, -np.maximum(np.abs(x - 0.006) - 0.0025 - 0.1 * (s - 0.32), 0.322 - s), 0.003); return np.minimum(d, np.linalg.norm(np.stack([x + 0.007, s - 0.316, ax - 0.0125], 1), axis=1) - 0.0052)
def col_fishraw(p, n):
    x, y, z = p.T; s = -y; c = mix(rgb('#4c5046'), rgb('#bfc0b8'), step(-0.02, 0.02, x + 0.004 * noise(p, 60))); c = mix(c, rgb('#c08a7c'), 0.5 * bump(x, 0.0, 0.008) * step(0.05, 0.1, s)); spots = step(0.42, 0.55, noise(p, 130, 3)) * step(0.012, -0.004, x); c = mix(c, rgb('#1f241c'), spots * 0.9)
    eye = np.linalg.norm(np.stack([x + 0.007, s - 0.316, np.abs(z) - 0.0125], 1), axis=1) < 0.0062; c = np.where(eye[:, None], np.where((np.hypot(x + 0.007, s - 0.316) < 0.003)[:, None], rgb('#0a0a08'), rgb('#c9b56a')), c); return mix(c, rgb('#7a7a64'), 0.8 * step(0.042, 0.02, s))
def joint(p):
    """A joint of fresh meat on a cord."""
    x, y, z = p.T; q = p + 0.012 * np.stack([noise(p, 14, 1), noise(p, 14, 2), noise(p, 14, 3)], 1); d = oval(q, (0, -0.17, 0), (0.056, 0.115, 0.042)); d = smin(d, oval(q, (0.022, -0.21, 0.008), (0.042, 0.065, 0.04)), 0.02); d = smin(d, rod(p, (0, -0.075, 0), (0, -0.02, 0), 0.016, 0.009), 0.02)
    d -= 0.0022 * np.sin(q[:, 0] * 210 + q[:, 1] * 40 + 3 * noise(p, 30)); return np.minimum(d * 0.85, rod(p, (0, -0.045, 0), (0, 0.02, 0), 0.004))
def col_joint(p, n): x, y, z = p.T; c = mix(rgb('#5e2420'), rgb('#87453a'), step(-0.3, 0.5, fbm(p * [2, 0.6, 2], 30))); c = mix(c, rgb('#e6d3b8'), np.clip(step(0.1, 0.45, noise(p, 24, 6) + 1.2 * step(0.01, 0.045, x) - 0.3) * 0.85 + step(-0.075, -0.05, y), 0, 1)); return np.where((rod(p, (0, -0.045, 0), (0, 0.02, 0), 0.0045) < 0.001)[:, None] & (y > -0.03)[:, None], rgb('#b59c6c'), c)
def hide_edge(a):
    """The outline in camp.ts (stretchedHide), so the lacing meets it."""
    c, s = np.cos(a), np.sin(a); legs = np.maximum(0, np.abs(np.sin(a * 2)) - 0.6) ** 1.6 / 0.4 ** 1.6 * 0.34; neck = np.where(s > 0.93, (s - 0.93) * 1.6, 0); return c * (0.6 + legs + 0.02 * np.sin(a * 9)), s * (0.56 + legs * 0.5 + neck * 1.3)
_a = np.linspace(-np.pi, np.pi, 2881); _x, _y = hide_edge(_a); _o = np.argsort(np.arctan2(_y, _x)); _th, _ra, _pa = np.arctan2(_y, _x)[_o], np.hypot(_x, _y)[_o], _a[_o]
def hidespot(p): x, y = p[:, 0], p[:, 1] - 1.1; th = np.arctan2(y, x); R = np.interp(th, _th, _ra); a = np.interp(th, _th, _pa); lace = np.cos((a / 6.2832 * 24 - 0.5) * 2 * np.pi); f = np.hypot(x, y) / (R * (0.985 - 0.045 * (1 - lace) * 0.5 - 0.008 * noise(np.stack([th * 9, th * 0, th * 0], 1), 3))); return f, a, lace, R
def skinz(p, f, a, lace): x, y = p[:, 0], p[:, 1] - 1.1; return 0.02 * np.cos(np.clip(f, 0, 1) * 1.57) + 0.013 * lace * step(0.55, 1, f) + 0.007 * np.sin(a * 24 + 3 * f) * step(0.3, 0.9, f) + 0.008 * fbm(p * [1, 1, 0], 4) + 0.012 * bump(x, 0.01 * np.sin(y * 9), 0.02) * step(0.62, 0.3, np.abs(y))
def hide(p):
    """A hide laced in its frame: the scraped side toward +z, the hair behind; the edge puckered where each lace pulls."""
    f, a, lace, R = hidespot(p); z = p[:, 2] - skinz(p, f, a, lace); roll = 0.007 * step(0.9, 0.99, f); d = np.maximum(np.maximum(z - 0.004 - roll - 0.0012 * noise(p, 60), -z - 0.008 - roll - 0.003 * noise(p * [3, 1, 3], 40)), (f - 1) * R * 0.75)
    hole = np.maximum(np.abs(f - 0.955) * R - 0.007, (1 - lace) * 0.05 - 0.0035); return smax(d, -hole, 0.004) * 0.7
def col_hide(p, n):
    f, a, lace, R = hidespot(p); z = p[:, 2] - skinz(p, f, a, lace); q = p * [1, 1, 0]; c = mix(rgb('#b48a66'), rgb('#d6b592'), step(-0.45, 0.45, fbm(q, 3.5, 5))); c = mix(c, rgb('#e9d9bd'), 0.75 * step(0.12, 0.45, fbm(q * [1, 2.2, 0], 5, 4, 6))); c = mix(c, rgb('#8d4f3d'), 0.5 * step(0.2, 0.55, fbm(q, 6, 4, 12)))
    vein = np.abs(fbm(q, 5, 3, 21)); c = mix(c, rgb('#7d4a45'), 0.4 * step(0.03, 0.0, vein) * step(0.9, 0.6, f)); c = c * (1 - 0.16 * step(0.35, 0.6, noise(q * [1, 5, 0], 26)))[:, None]; c = mix(c, rgb('#8a5c36'), 0.75 * step(0.72, 0.97, f + 0.08 * fbm(q, 9)))
    hair = mix(rgb('#4a3322'), rgb('#7d5a3b'), step(-0.4, 0.5, fbm(p * [6, 1, 1], 18))); return np.where(((z < 0) | (f > 0.985))[:, None], hair, c)

# ---- snowshoe and snow ---------------------------------------------------------------------------------------------------------------
def shoe_wide(y): return np.interp(y, [0, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.72, 0.76, 0.785, 0.8], [0.008, 0.022, 0.045, 0.073, 0.098, 0.114, 0.121, 0.12, 0.108, 0.086, 0.062, 0.036, 0.0])
def shoe_out(p): return np.abs(p[:, 0]) - shoe_wide(p[:, 1])
def shoe_lift(y): return 0.04 * step(0.6, 0.8, y)
SHOEBARS = (0.27, 0.56)
SHOERIM = [(shoe_wide(y), y) for y in np.concatenate([np.linspace(0, 0.7, 15), np.linspace(0.715, 0.8, 12)])]
# The web, as rawhide is laced: close in the toe and the tail; under the foot heavier and in three ways, with a hole for the toes behind the front bar. Each: from, to, spacing, half its width, which way (radians from across).
WEB = [(0.05, 0.27, 0.024, 0.0016, 1.0), (0.05, 0.27, 0.024, 0.0016, -1.0), (0.56, 0.79, 0.024, 0.0016, 1.0), (0.56, 0.79, 0.024, 0.0016, -1.0), (0.27, 0.56, 0.044, 0.0027, 1.05), (0.27, 0.56, 0.044, 0.0027, -1.05), (0.27, 0.56, 0.038, 0.0027, 0.0)]
def shoe_hole(x, y): return np.maximum(np.abs(x) - 0.04 + 0.02 * step(0.5, 0.47, y), 0.465 - y)      # below nought: no web there
def snowshoe(p):
    """A snowshoe standing on its tail: a bent ash frame, two bars across, and rawhide laced between."""
    x, y, z = p.T; e = shoe_out(p) * 0.92; z = z - shoe_lift(y); rim = np.min([rod(np.stack([np.abs(x), y, z], 1), (*a, 0), (*b_, 0), 0.0) for a, b_ in zip(SHOERIM, SHOERIM[1:])], 0); d = np.maximum(rim - 0.0092, -y); ins = e
    for yy in SHOEBARS: d = np.minimum(d, np.maximum(np.maximum(np.abs(y - yy) - 0.0095, np.abs(z) - 0.0055), ins))
    for a, b_, s, r, t in WEB:
        u = (-x * np.sin(t) + (y - 0.42) * np.cos(t)) / s; w = np.hypot(np.maximum(np.abs((u + 0.5) % 1 - 0.5) * s - r * 0.5, 0), z - 0.0012 * np.sign(t)) - max(r * 0.62, 0.0016); w = np.maximum(w, np.maximum(ins, np.maximum(a - y, y - b_))); d = np.minimum(d, np.maximum(w, 0.003 - shoe_hole(x, y)) if s > 0.03 else w)
    hem = np.maximum(np.abs(shoe_hole(x, y) - 0.001) - 0.0022, np.maximum(np.abs(z) - 0.0024, np.maximum(y - 0.56, 0.44 - y))); wound = np.maximum(rim - 0.0092 - 0.0016 * (np.abs((y / 0.032) % 1 - 0.5) < 0.09), np.maximum(0.06 - y, y - 0.77)); return np.minimum(np.minimum(d, hem), wound) * 0.9
def col_snowshoe(p, n):
    x, y, z = p.T; e = np.minimum(np.abs(shoe_out(p) * 0.92), np.minimum(np.abs(y - 0.27), np.abs(y - 0.56))) < 0.0105; tie = (np.abs((y / 0.032) % 1 - 0.5) < 0.1) & (np.abs(shoe_out(p) * 0.92) < 0.013) & (y > 0.06) & (y < 0.77); hide = rgb('#b3a27c') * (1 + 0.22 * noise(p, 60))[:, None]
    return np.where((e & ~tie | (y > 0.78) | (y < 0.03))[:, None], mix(rgb('#5f4128'), rgb('#8c673f'), step(-0.4, 0.4, fbm(p * [4, 0.5, 4], 20))), hide)
def shoe_low():
    """The same built by hand, not cut down from the sculpt: a web this fine goes to rags when it is."""
    V, F = [], []
    def tube(path, ry, rz, k=6, side=None):
        path = A(path); g = np.gradient(path, axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; o = len(V)
        for q, t in zip(path, g):
            a = np.cross(t, [0, 0, 1.0]); a /= max(np.linalg.norm(a), 1e-9); c = np.cross(a, t)
            for i in range(k): w = 6.28319 * (i + 0.5) / k; V.append(q + a * np.cos(w) * ry + c * np.sin(w) * rz)
        for m in range(len(path) - 1):
            for i in range(k): j = (i + 1) % k; q = [o + m * k + i, o + m * k + j, o + (m + 1) * k + j, o + (m + 1) * k + i]; F.append((q[0], q[1], q[2])); F.append((q[0], q[2], q[3]))
        for m, flip in ((0, True), (len(path) - 1, False)):
            for i in range(1, k - 1): q = (o + m * k, o + m * k + i, o + m * k + i + 1); F.append(q[::-1] if flip else q)
    ys = [0.0, 0.05, 0.12, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.72, 0.755, 0.78, 0.795]; P = [(-shoe_wide(y), y, shoe_lift(y)) for y in ys] + [(0, 0.802, shoe_lift(0.8))] + [(shoe_wide(y), y, shoe_lift(y)) for y in ys[::-1]]; tube(P, 0.0108, 0.0108)
    for y in SHOEBARS: tube([(-shoe_wide(y), y, 0), (shoe_wide(y), y, 0)], 0.0118, 0.0072, 4)
    hem = [(-0.02, 0.466, 0), (0.02, 0.466, 0), (0.04, 0.5, 0), (0.04, 0.556, 0)]; tube([(-0.04, 0.556, 0), (-0.04, 0.5, 0)] + hem, 0.0032, 0.003, 4)
    for a, b_, s, r, t in WEB:
        c, n_ = A(np.cos(t), np.sin(t)), A(-np.sin(t), np.cos(t)); l = np.linspace(-0.45, 0.45, 1801); reach = int(0.6 / s)
        for j in range(-reach, reach + 1):
            q = A(0, 0.42) + n_ * j * s + l[:, None] * c; ok = (np.abs(q[:, 0]) < shoe_wide(q[:, 1])) & (q[:, 1] > a) & (q[:, 1] < b_) & ((shoe_hole(q[:, 0], q[:, 1]) > 0) if s > 0.03 else True); e = np.flatnonzero(np.diff(np.concatenate([[0], ok.astype(int), [0]])))
            for i, k in zip(e[::2], e[1::2] - 1):
                if (k - i) * 0.0005 < 0.012: continue
                bits = 2 if max(q[i, 1], q[k, 1]) > 0.62 else 1; o = len(V); at = q[np.linspace(i, k, bits + 1).astype(int)]
                for z in (0.0026, -0.0026):
                    for w in at: h = shoe_lift(w[1]) + 0.0012 * np.sign(t) + z; V.append(A(*(w - n_ * r * 1.15), h)); V.append(A(*(w + n_ * r * 1.15), h))
                m = 2 * (bits + 1)
                for u in range(bits): f = o + 2 * u; F.extend([(f, f + 2, f + 3), (f, f + 3, f + 1), (f + m, f + m + 3, f + m + 2), (f + m, f + m + 1, f + m + 3)])
    return A(np.array(V)), np.array(F)
BYHAND = {'snowshoe': shoe_low}
SH = Cells((-2.6, -0.5, -5), (2.6, 2.4, 1), (0.5, 0.34, 0.5), 12, 0.42)
# What was dug out of it, thrown to one side: a low heap, with lumps that held together.
SPOIL = [(A(1.12 + 0.5 * np.cos(i * 2.4) * k, 0.03 + 0.2 * (1 - k), 0.0 + 0.42 * np.sin(i * 2.4) * k), 0.045 + 0.075 * ((i * 7) % 11) / 10 * (1.15 - 0.6 * k), boulder(140 + i)) for i in range(34) for k in [np.sqrt((i + 0.5) / 34)]] + [(A(-0.95 + 0.3 * np.cos(i * 2.1), 0.02, 0.1 + 0.25 * np.sin(i * 1.7)), 0.04 + 0.03 * (i % 3), boulder(180 + i)) for i in range(9)]
def quinzhee(p):
    """A heap of snow, slapped flat with the back of a shovel, hollowed, with a crawl hole dug low in its front."""
    x, y, z = p.T; e, c, v = SH(p); q = p + 0.05 * np.stack([noise(p, 1.6, 1), noise(p, 1.6, 2), noise(p, 1.6, 3)], 1)
    k = 1 + 0.2 * step(0.75, -0.1, y) ** 2; d = (np.sqrt((q[:, 0] / (1.84 * k)) ** 2 + ((np.maximum(q[:, 1], -0.15) + 0.15) / 2.02) ** 2 + ((q[:, 2] + 2.5) / (1.76 * k)) ** 2) - 1) * 1.72
    porch = np.maximum(np.sqrt((q[:, 0] / 0.93) ** 2 + ((q[:, 1] + 0.1) / 1.1) ** 2) - 1, (np.abs(z + 0.95) - 0.75) * 1.1) * 0.85; d = smin(d, porch, 0.3)
    for (px, pz, r, h) in ((-1.35, -0.25, 0.75, 0.36), (1.45, -0.75, 0.6, 0.3), (-1.0, 0.15, 0.4, 0.2)): d = smin(d, (np.sqrt(((x - px) / r) ** 2 + (y / h) ** 2 + ((z - pz) / r) ** 2) - 1) * h, 0.14)
    d = smin(d, (np.sqrt(((x - 1.12) / 0.62) ** 2 + (y / 0.27) ** 2 + ((z - 0.0) / 0.55) ** 2) - 1) * 0.27, 0.1)
    d += 0.05 * c ** 2 * 0.7 - 0.02 + 0.045 * fbm(p, 2.6, 3, 5) + 0.024 * np.abs(noise(p, 7, 3)) + 0.012 * noise(p, 15) + 0.005 * noise(p, 34)        # each slap a shallow flat, over snow that's settled in lumps
    hole = np.maximum(np.sqrt((x / 0.44) ** 2 + ((y + 0.06) / 0.62) ** 2) - 1, -1.75 - z) * 0.44 + 0.012 * noise(p, 9) + 0.01 * np.sin(z * 16 + x * 5); d = smax(d, -hole, 0.05)
    for c0, r, f in SPOIL:
        q = p - c0; l = np.sqrt((q ** 2).sum(1)); near = l < r * 2; e = l - r * 1.15; e[near] = f(q[near] / r) * r + 0.012 * noise(p[near], 21); d = smin(d, e, 0.018)
    return d * 0.85
def col_quinzhee(p, n): deep = step(-0.25, -1.55, p[:, 2]) * (np.sqrt((p[:, 0] / 0.44) ** 2 + ((p[:, 1] + 0.06) / 0.62) ** 2) < 1.08); return np.ones((len(p), 3)) * mix(np.ones(3), A(0.05, 0.08, 0.14), deep)

# ---- photos ---------------------------------------------------------------------------------------------------------------------------
# Real stone, laid on from three sides, each stone its own piece of the photo turned its own way: where on the photo a place is (metres), and how much of it shows.
def scatter(p, ids, n):
    r = np.random.default_rng(77); q = r.normal(size=(n, 4)); q /= np.linalg.norm(q, axis=1)[:, None]; w, x, y, z = q[ids % n].T; o = r.uniform(0, 5, (n, 3))[ids % n]
    R = np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], 1), np.stack([2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], 1), np.stack([2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], 1)], 1); return np.einsum('nij,nj->ni', R, p) + o
def on_ring(p): s, who = ringstones(p); return scatter(p, who, 12), np.where(s < 0.014, 1.0, 0.25)
def on_laid(base, C): return lambda p: (lambda q: (scatter(p, C(q)[1], 4000), step(0.0, 0.02, C(q)[0]) * 0.45 + 0.2))(onto(p, base)[0])
PHOTO = {'ring': ('rock_boulder_dry', 2.6, on_ring), 'hearth': ('rock_boulder_dry', 1.7, on_laid(hearthbase, HC)), 'chimney': ('rock_boulder_dry', 1.7, on_laid(chimneybase, CC)), 'sack': ('hessian_230', 5.0, lambda p: (p, np.ones(len(p))))}

# name: solid, corners of its box, fineness, colour, triangles in the game, its place on the picture (left, top, size: sixteenths), depth of the bake, shade reaches; `under`: faces below this height are left out
PARTS = {
    'ring': (ring, (-0.78, -0.03, -0.78), (0.78, 0.3, 0.78), 0.006, col_ring, 2000, (0, 0, 6), 0.02, (0.02, 0.06, 0.14), 0.0),
    'hearth': (hearth, (-0.92, -0.05, -1.08), (0.92, 3.05, 0.05), 0.0115, col_hearth, 1400, (6, 0, 6), 0.045, (0.03, 0.09, 0.25), 0.0),
    'bag': (bag, (-0.48, -0.03, -1.1), (0.48, 0.32, 1.02), 0.0065, col_bag, 1500, (0, 6, 5), 0.02, (0.015, 0.05, 0.1), 0.004),
    'hide': (hide, (-1.1, 0.0, -0.08), (1.1, 2.15, 0.1), 0.0062, col_hide, 1700, (10, 6, 6), 0.012, (0.01, 0.03), None),
    'chimney': (chimney, (-0.48, 1.38, -0.45), (0.48, 3.62, 0.45), 0.01, col_chimney, 900, (12, 0, 4), 0.04, (0.03, 0.08, 0.16), None),
    'brand': (brand, (-0.08, -0.27, -0.08), (0.08, 0.27, 0.08), 0.0026, col_brand, 340, (12, 4, 2), 0.009, (0.006, 0.015), None),
    'coals': (coals, (-0.33, -0.01, -0.33), (0.33, 0.16, 0.33), 0.0042, col_coals, 900, (5, 6, 3), 0.015, (0.01, 0.03), 0.004),
    'pad': (pad, (-0.35, -0.02, -0.96), (0.35, 0.09, 0.96), 0.0085, col_pad, 160, (14, 4, 2), 0.02, (0.01, 0.03), 0.002),
    'sack': (sack, (-0.12, -0.02, -0.12), (0.12, 0.24, 0.12), 0.003, col_sack, 520, (8, 6, 2), 0.008, (0.008, 0.025), 0.002),
    'fishdry': (fishdry, (-0.09, -0.35, -0.13), (0.09, 0.05, 0.13), 0.0024, col_fishdry, 460, (5, 9, 2), 0.0028, (0.01, 0.03), None),
    'strip': (strip(1), (-0.06, -0.4, -0.07), (0.06, 0.05, 0.07), 0.0022, col_strip, 380, (7, 9, 2), 0.0035, (0.01, 0.03), None),
    'strip2': (strip(4), (-0.06, -0.4, -0.07), (0.06, 0.05, 0.07), 0.0022, col_strip, 380, (5, 13, 2), 0.0035, (0.01, 0.03), None),
    'fishraw': (fishraw, (-0.08, -0.36, -0.035), (0.08, 0.02, 0.035), 0.0018, col_fishraw, 560, (5, 11, 2), 0.005, (0.005, 0.015), None),
    'joint': (joint, (-0.09, -0.31, -0.08), (0.09, 0.035, 0.08), 0.0028, col_joint, 380, (7, 11, 2), 0.007, (0.008, 0.02), None),
    'snowshoe': (snowshoe, (-0.15, -0.01, -0.03), (0.15, 0.83, 0.07), 0.002, col_snowshoe, 1500, (10, 12, 4), 0.004, (0.006,), None),
    'quinzhee': (quinzhee, (-2.75, -0.3, -5.0), (2.75, 2.25, 1.0), 0.024, col_quinzhee, 3400, None, 0, (0.06, 0.2, 0.5), None),
}
