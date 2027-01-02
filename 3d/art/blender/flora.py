"""Photographs, for flat cards, of plants modelled leaf by leaf: birch, bush, bulrush and ground cover; the fern and the grass are laid from
scans by withered.py, run before this. Sixteen squares, a metre across each unless told; stems start at the middle of the foot. Makes
tex/flora_col.png and tex/flora_nor.png.

Row by row from the top: birch in leaf (two), birch nearly bare, birch bare; fern, dying fern, grass, sedge; bush in red leaf, a dwarf birch's
twig-end in leaf, with its last leaves and berries, and bare, bulrushes; a tall loose grass in flower, a fine one thick as hair, moss, and a whole dwarf birch, for those far off."""
from where import WORK
from common import *; from PIL import Image; from scipy.ndimage import distance_transform_edt, gaussian_filter
A = np.array; Z = A([0, 0, 1.0])
def rgb(h): return (A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0) ** 2.2
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
class Heap:
    """Shapes gathered into one mesh: four-cornered faces with a colour at each corner, shaded a little by which way they face."""
    def __init__(s): s.V, s.F, s.C, s.at = [], [], [], 0
    def add(s, V, F, C): s.V.append(V); s.F.append(F + s.at); s.C.append(C); s.at += len(V)
    def stems(s, a, b, ra, rb, c):
        """Round-topped strips from each a to each b."""
        a, b = np.atleast_2d(a), np.atleast_2d(b); n = len(a); ra, rb = (np.broadcast_to(np.asarray(q, float), n)[:, None] for q in (ra, rb)); sd = unit(np.cross(b - a, Z)); up = np.cross(sd, unit(b - a)); up *= np.sign(up[:, 2:] + 1e-9)
        s.add(np.stack([a - sd * ra, a + up * ra, a + sd * ra, b - sd * rb, b + up * rb, b + sd * rb], 1).reshape(-1, 3), (np.arange(n)[:, None, None] * 6 + A([[0, 1, 4, 3], [1, 2, 5, 4]])).reshape(-1, 4), np.repeat(np.broadcast_to(c, (n, 3)), 6, 0) * np.tile([[0.7], [1.1], [0.8]], (2 * n, 1)))
    def leaves(s, p, d, up, size, wide, col, shape, fold=0.25, curl=0.15, edge=None):
        """Leaves from p along d, each `size` long; `shape`: half widths along it, 0..1. Folded along the rib and curled down at the tip."""
        n, m = len(p), len(shape); d = unit(d); sd = unit(np.cross(d, up)); u = np.cross(sd, d); t = np.linspace(0, 1, m); size, wide = (np.broadcast_to(np.asarray(q, float), n)[:, None, None] for q in (size, wide)); curl = np.broadcast_to(np.asarray(curl, float), n)[:, None, None]
        mid = p[:, None] + d[:, None] * size * t[None, :, None] - u[:, None] * size * curl * t[None, :, None] ** 2; w = size * wide * A(shape)[None, :, None]
        V = np.stack([mid - sd[:, None] * w + u[:, None] * w * fold, mid, mid + sd[:, None] * w + u[:, None] * w * fold], 2).reshape(-1, 3); i = (np.arange(n)[:, None] * m + np.arange(m - 1)[None]).reshape(-1) * 3
        light = 0.8 + 0.32 * np.clip(np.abs(u @ unit(A([0.3, 0.5, 0.8]))), 0, 1); k = np.stack([np.full(m, 0.92), np.full(m, 1.12), np.full(m, 0.84)], 1); C = np.asarray(col)[:, None, None] * (light[:, None, None] * k[None])[..., None]
        if edge is not None: e = (np.clip(t * 1.5 - 0.5, 0, 1)[None, :, None] * A([1, 0.35, 1]))[..., None] * edge[0][:, None, None, None]; C = C * (1 - e) + edge[1] * e
        s.add(V, np.concatenate([np.stack([i, i + 1, i + 4, i + 3], 1), np.stack([i + 1, i + 2, i + 5, i + 4], 1)]), C.reshape(-1, 3))
    def ball(s, p, r, c):
        th, ph = np.meshgrid(np.linspace(0, np.pi, 6), np.linspace(0, 2 * np.pi, 9)); q = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1).reshape(-1, 3); i = (np.arange(8)[:, None] * 6 + np.arange(5)[None]).ravel()
        for a, z, k in zip(p, r, c): s.add(a + q * z, np.stack([i, i + 1, i + 7, i + 6], 1), k * (0.6 + 0.6 * np.clip(q @ unit(A([0.3, 0.5, 0.8])), 0, 1))[:, None] + 0.5 * np.clip(q @ unit(A([0.2, 0.5, 0.85])), 0, 1)[:, None] ** 40)
def wander(r, a, d, l, n, turn=0.12, fall=0.0, lift=0.0):
    """A crooked line of n steps."""
    P = [A(a, float)]; d = unit(A(d, float))
    for _ in range(n): d = unit(d + A([0, lift - fall, 0]) / n + r.normal(0, turn, 3) * [1, 1, 0.6]); P.append(P[-1] + d * l / n)
    return A(P)
def path(h, P, r0, r1, c): t = np.linspace(0, 1, len(P)); q = r0 + (r1 - r0) * t; h.stems(P[:-1], P[1:], q[:-1], q[1:], c)
def spread(r, base, k): return base * r.uniform(1 - k, 1 + k, (len(base), 1))
OVAL = [0.04, 0.42, 0.62, 0.6, 0.42, 0.2, 0.02]
def twigs(r, h, L, side, bark, tip=0.9, wide=48, depth=2):
    """A branch with its twigs, all but flat; gives where leaves can stand (place, way) on the outer ones."""
    main = wander(r, (0, 0, 0), (r.normal(0, 0.1), 1, 0), L, 14, 0.07); path(h, main, 0.0065, 0.0022, bark); spots = []; e = 1
    for t in np.linspace(0.14, 0.99, 13):
        e = -e; i = min(13, int(t * 14)); d = unit(main[i + 1] - main[i]); a = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(wide - 14, wide + 10)); l = side * (1 - 0.62 * abs(t - 0.4) ** 0.9 * 1.4) * r.uniform(0.7, 1.15)
        q = wander(r, main[i], (np.sin(a), np.cos(a), r.normal(0, 0.25)), l, 8, 0.09, fall=0.25); path(h, q, 0.0032, 0.0014, bark * 0.9); spots.append((q[2:], np.gradient(q, axis=0)[2:])); f = e
        if depth > 1:
            for u in np.linspace(0.2, 0.95, max(3, int(l / 0.055))):
                f = -f; j = min(7, int(u * 8)); d = unit(q[j + 1] - q[j]); b2 = np.arctan2(d[0], d[1]) + f * np.radians(r.uniform(30, 60)); q2 = wander(r, q[j], (np.sin(b2), np.cos(b2), r.normal(0, 0.35)), 0.05 + 0.4 * l * (1 - u) * r.uniform(0.7, 1.2), 5, 0.1, fall=0.3); path(h, q2, 0.0016, 0.0009, bark * 0.8); spots.append((q2[1:], np.gradient(q2, axis=0)[1:]))
    return np.concatenate([s[0] for s in spots]), np.concatenate([s[1] for s in spots])
def hang(r, p, d, k, share):
    """Leaves standing off the twigs both ways, tilted every way a bit."""
    ix = np.repeat(np.arange(len(p)), k); ix = ix[r.random(len(ix)) < share]; n = len(ix); s = r.choice([-1, 1], n); d = unit(d[ix]); a = np.arctan2(d[:, 0], d[:, 1]) + s * np.radians(r.uniform(25, 85, n)); out = np.stack([np.sin(a), np.cos(a) - 0.25, r.normal(0, 0.35, n)], 1)
    return p[ix] + d * r.uniform(0, 0.03, (n, 1)), out, unit(np.stack([r.normal(0, 0.45, n), r.normal(0.15, 0.4, n), np.ones(n)], 1)), n
def trail(r, h, p, d, bark, n, long=(0.05, 0.13), fall=0.75, thick=0.0011):
    """The last growth of a birch: threads that start any way off a twig and hang. Gives where leaves can stand on them."""
    ix = r.integers(0, len(p), n); out = [], []
    for i in ix: a = np.arctan2(d[i][0], d[i][1]) + r.choice([-1, 1]) * np.radians(r.uniform(20, 60)); q = wander(r, p[i], (np.sin(a), np.cos(a), r.normal(0, 0.3)), r.uniform(*long), 6, 0.09, fall=fall); path(h, q, thick, thick * 0.55, bark * r.uniform(0.7, 1.2)); out[0].append(q[1:]); out[1].append(np.gradient(q, axis=0)[1:])
    return np.concatenate([p, *out[0]]), np.concatenate([d, *out[1]])
def deep(h, lo=0.5):
    """What's further back in it is in the shade of what's in front."""
    z = np.concatenate(h.V)[:, 2]; a, b = np.percentile(z, (4, 92)); h.C = [c * (lo + (1.12 - lo) * np.clip((v[:, 2:] - a) / (b - a), 0, 1)) for v, c in zip(h.V, h.C)]; return h
LEAF = [0.10, 0.62, 0.95, 0.80, 0.48, 0.20, 0.02]                                 # a birch's: broad near its stalk, drawn out to a point
def birch(seed, k, share, threads=120):
    r = np.random.default_rng(seed); h = Heap(); p, d = twigs(r, h, 0.86, 0.42, rgb('#413733')); p, d = trail(r, h, p, d, rgb('#4a4240'), threads)
    if share:
        # Some twigs have lost their leaves already, so light comes through the crown.
        full = 0.5 + 0.5 * np.sin(p[:, 0] * 17 + seed) * np.sin(p[:, 1] * 13 + 2 * seed) + r.normal(0, 0.12, len(p)); on = full > 0.27; p, d = p[on], d[on]
        at, out, up, n = hang(r, p, d, k, share); out = out - A([0, 0.55, 0]) * r.random((n, 1)); stalk = at + unit(out) * 0.011; h.stems(at, stalk, 0.0006, 0.0006, rgb('#a88a35')); t = r.random(n)[:, None]
        c = np.where(t < 0.50, rgb('#cf9f30'), np.where(t < 0.70, rgb('#dcbb55'), np.where(t < 0.90, rgb('#a59a38'), rgb('#a8641f')))); h.leaves(stalk, out, up, r.uniform(0.019, 0.034, n), 0.46, spread(r, c, 0.36), LEAF, edge=(np.where(r.random(n) < 0.3, r.uniform(0.2, 0.8, n), 0), rgb('#8a4d17')), curl=r.uniform(0, 0.35, n), fold=0.3)
    return deep(h, 0.58)
ROUND = [0.25, 0.80, 1.0, 1.0, 0.82, 0.40]
# What a dwarf birch and its neighbours turn: scarlet, wine, orange, gold, a few still green or gone brown. Each twig has a colour of its own, and its leaves keep near it.
TURNED = A([rgb(c) for c in ('#a33a24', '#8f2c26', '#b4552a', '#b98238', '#7d4a2a', '#6c6b34', '#70302b')])
def bush(seed, share, k=2):
    """Dwarf birch: stems from the one root, twigs stiff and crossing, and small round leaves close along them."""
    r = np.random.default_rng(seed); h = Heap(); ps, ds, cs = [], [], []; span = 0.66
    for m, a in enumerate(np.linspace(-span, span, 7) + r.normal(0, 0.06, 7)):
        g_ = Heap(); p, d = twigs(r, g_, 0.84 * (1 - 0.3 * abs(a)) * r.uniform(0.8, 1.08), 0.22, rgb('#4a3029'), wide=42); c, s = np.cos(a), np.sin(a); M = A([[c, s, 0], [-s, c, 0], [0, 0, 1]]); o = A([a * 0.05, 0, r.normal(0, 0.05)])
        for V, F, C in zip(g_.V, g_.F, g_.C): h.add(V @ M.T + o, F - F.min(), C)
        ps.append(p @ M.T + o); ds.append(d @ M.T); own = np.cumsum(np.linalg.norm(np.diff(p, axis=0, prepend=p[:1]), axis=1) > 0.045); cs.append(r.choice(7, own.max() + 1, p=(0.28, 0.16, 0.18, 0.14, 0.08, 0.08, 0.08))[own])
    p, d, t = np.concatenate(ps), np.concatenate(ds), np.concatenate(cs); keep = (np.abs(p[:, 0]) < 0.465) & (p[:, 1] > 0.02); p, d, t = p[keep], d[keep], t[keep]
    if share:
        # leaves stand close round each twig; which twig a leaf is on gives its colour
        ix = np.repeat(np.arange(len(p)), k); ix = ix[r.random(len(ix)) < share]; n = len(ix); e = r.choice([-1, 1], n); dd = unit(d[ix]); a = np.arctan2(dd[:, 0], dd[:, 1]) + e * np.radians(r.uniform(25, 85, n)); out = np.stack([np.sin(a), np.cos(a), r.normal(0, 0.5, n)], 1); up = unit(np.stack([r.normal(0, 0.5, n), r.normal(0.2, 0.45, n), np.ones(n)], 1))
        c = TURNED[np.where(r.random(n) < 0.8, t[ix], r.integers(0, 7, n))]; c = c * (0.62 + 0.5 * np.clip(p[ix][:, 1:2] / 0.8, 0, 1)); h.leaves(p[ix] + dd * r.uniform(0, 0.02, (n, 1)), out, up, r.uniform(0.018, 0.033, n), 0.48, spread(r, c, 0.3), ROUND, curl=r.uniform(0, 0.3, n), fold=0.18, edge=(np.where(r.random(n) < 0.3, r.uniform(0.2, 0.7, n), 0), rgb('#a8742c')))
    return deep(h)
def sprig(seed, share, berries=0):
    """The end of one branch of a dwarf birch, a hand or two long: a stiff twig with short spurs, and its leaves in close pairs all along them, each the size of a thumbnail, a card of its own on the bush near by."""
    r = np.random.default_rng(seed); h = Heap(); fat = 1.0 if share > 0.3 else 1.7; main = wander(r, (0, 0, 0), (r.normal(0, 0.08), 1, 0), 0.84, 14, 0.10); path(h, main, 0.011 * fat, 0.0045 * fat, rgb('#4d3a33')); P, D, T, e = [main[3:]], [np.gradient(main, axis=0)[3:]], [np.zeros(len(main) - 3, int) + r.choice(7)], 1
    for t in np.linspace(0.14, 0.95, 12):
        e = -e; i = min(13, int(t * 14)); d = unit(main[i + 1] - main[i]); a = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(32, 62)); q = wander(r, main[i], (np.sin(a), np.cos(a), r.normal(0, 0.5)), (0.36 * (1 - 0.55 * t) + 0.03) * r.uniform(0.75, 1.2), 7, 0.13, lift=0.35); path(h, q, 0.0062 * fat, 0.0030 * fat, rgb('#54392f')); P.append(q[1:]); D.append(np.gradient(q, axis=0)[1:]); T.append(np.zeros(7, int) + r.choice(7, p=(0.28, 0.16, 0.18, 0.14, 0.08, 0.08, 0.08)))
        if r.random() < 0.7: j = r.integers(2, 6); f = r.choice([-1, 1]); d = unit(q[j + 1] - q[j]); b2 = np.arctan2(d[0], d[1]) + f * np.radians(r.uniform(35, 65)); q2 = wander(r, q[j], (np.sin(b2), np.cos(b2), r.normal(0, 0.4)), r.uniform(0.06, 0.15), 4, 0.1, lift=0.3); path(h, q2, 0.0042 * fat, 0.0026 * fat, rgb('#5b3d32')); P.append(q2[1:]); D.append(np.gradient(q2, axis=0)[1:]); T.append(np.zeros(4, int) + T[-1][0])
    p, d, t = np.concatenate(P), np.concatenate(D), np.concatenate(T)
    if share < 0.3: trail(r, h, p, d, rgb('#54392f') * 1.1, 70 if not share else 30, (0.08, 0.24), -0.35, 0.0062)
    if share:
        ix = np.repeat(np.arange(len(p)), 3); ix = ix[r.random(len(ix)) < share]; n = len(ix); e = r.choice([-1, 1], n); dd = unit(d[ix]); a = np.arctan2(dd[:, 0], dd[:, 1]) + e * np.radians(r.uniform(20, 80, n)); out = np.stack([np.sin(a), np.cos(a), r.normal(0, 0.55, n)], 1); up = unit(np.stack([r.normal(0, 0.5, n), r.normal(0.2, 0.45, n), np.ones(n)], 1))
        c = TURNED[np.where(r.random(n) < 0.72, t[ix], r.integers(0, 7, n))]; stalk = p[ix] + unit(out) * 0.008; h.leaves(stalk, out, up, r.uniform(0.058, 0.096, n), 0.47, spread(r, c, 0.3), ROUND, curl=r.uniform(0, 0.35, n), fold=0.2, edge=(np.where(r.random(n) < 0.4, r.uniform(0.2, 0.8, n), 0), rgb('#a8742c')))
    if berries: i = r.choice(len(p), berries); at = p[i] + A([0, -0.03, 0.04]); h.stems(p[i], at, 0.002, 0.002, rgb('#5a3a2a')); h.ball(at, r.uniform(0.021, 0.027, berries), spread(r, np.tile(rgb('#b5121b'), (berries, 1)), 0.25))
    return deep(h)
def bulrush(seed):
    """Two metres up and a metre across: strap leaves, some broken over, and brown heads gone to seed."""
    r = np.random.default_rng(seed); h = Heap(); n = 34; m = 16; t = np.linspace(0, 1, m); x = r.normal(0, 0.13, n); H = r.uniform(0.9, 1.75, n); lean = x * 0.9 + r.normal(0, 0.12, n); snap = np.where(r.random(n) < 0.35, r.uniform(0.5, 0.8, n), 2.0); X = x[:, None] + H[:, None] * lean[:, None] * t ** 1.5 * 0.7; over = np.clip(t[None] - snap[:, None], 0, 1); X = 0.6 * np.tanh((X + over * H[:, None] * np.sign(lean)[:, None] * 0.5) / 0.6); Y = H[:, None] * (t - over * 1.75)
    P = np.stack([X, np.maximum(Y, 0), r.uniform(-0.1, 0.1, n)[:, None] + 0 * t], -1); w = 0.0085 * r.uniform(0.7, 1.2, n)[:, None] * (1 - t ** 4) + 0.0008; sd = unit(np.cross(unit(np.gradient(P, axis=1)), Z)); V = np.stack([P - sd * w[..., None], P + Z * 0.003, P + sd * w[..., None]], 2).reshape(-1, 3); i = (np.arange(n)[:, None] * m + np.arange(m - 1)[None]).ravel() * 3; u = r.random(n)[:, None, None]
    c = np.where(u < 0.35, rgb('#8c8a4a'), np.where(u < 0.8, rgb('#b89a5e'), rgb('#8f6d3e'))) * r.uniform(0.75, 1.15, n)[:, None, None] * (0.5 + 0.6 * np.clip(t * 1.6, 0, 1))[None, :, None]; h.add(V, np.concatenate([np.stack([i, i + 1, i + 4, i + 3], 1), np.stack([i + 1, i + 2, i + 5, i + 4], 1)]), (c[:, :, None] * A([0.85, 1.1, 0.95])[None, None, :, None]).reshape(-1, 3))
    for k in range(6):
        a = A([r.normal(0, 0.12), 0, 0.12]); d = A([r.normal(0, 0.1), 1, 0]); l = r.uniform(1.35, 1.8); b2 = a + d * l; h.stems(a, b2, 0.004, 0.003, rgb('#a58a52')); s = A([a + d * (l - 0.32), a + d * (l - 0.3), a + d * (l - 0.15), a + d * (l - 0.14)]); h.stems(s[:-1], s[1:], [0.006, 0.0135, 0.013], [0.0135, 0.013, 0.005], rgb('#4a2c18'))
        if k % 2: n2 = 160; at = a + d * (l - r.uniform(0.13, 0.31, n2))[:, None] + r.normal(0, 0.007, (n2, 3)); h.leaves(at, r.normal(0, 1, (n2, 3)), np.tile(Z, (n2, 1)), r.uniform(0.01, 0.022, n2), 0.3, spread(r, np.tile(rgb('#cdb48c'), (n2, 1)), 0.15), [0.6, 1, 0.3])
    return h
def moss(seed):
    """The edge of a moss cushion: feathery stems, close as fur."""
    r = np.random.default_rng(seed); h = Heap(); n = 520; x = r.uniform(-0.46, 0.46, n); H = 0.34 * np.sqrt(np.clip(1 - (x / 0.48) ** 2, 0.02, 1)) * r.uniform(0.35, 1, n)
    for k in range(n): q = wander(r, (x[k], 0, r.uniform(-0.12, 0.12)), (x[k] * 0.8 + r.normal(0, 0.18), 1, 0), H[k], 6, 0.08); m = 26; u = r.uniform(0.5, 5.99, m); g_ = u.astype(int); at = q[g_] + (q[g_ + 1] - q[g_]) * (u - g_)[:, None]; s = r.choice([-1, 1], m); t = (u / 6)[:, None]; h.leaves(at, np.stack([s, np.full(m, 0.9), r.normal(0, 0.5, m)], 1), np.tile(Z, (m, 1)), r.uniform(0.014, 0.026, m), 0.16, (rgb('#33401a') * (1 - t) + rgb('#8a9440') * t) * r.uniform(0.75, 1.2), [0.6, 1, 0.2])
    return h
if __name__ == '__main__': CELLS = [birch(1, 4, 0.42), birch(2, 4, 0.36), birch(3, 1, 0.11, 200), birch(4, 0, 0, 420), None, None, None, None, sprig(9, 0.62), sprig(10, 0.11, 4), sprig(11, 0), bulrush(12), None, None, moss(15), bush(9, 0.62, 3)]
TALL = {11: 0.5, 8: 0.94, 9: 0.94, 10: 0.94, 1: 0.93, 0: 0.96, 2: 0.9, 3: 0.94, 14: 0.93, 15: 0.82}                                                                  # drawn smaller, to fit their squares
# How light each comes out on average (as the pictures the game's own tints were made for); the others are themselves.
MEAN = {4: (0.49, 0.43, 0.28), 5: (0.44, 0.37, 0.25), 6: (0.39, 0.395, 0.335), 7: (0.37, 0.375, 0.31), 12: (0.40, 0.385, 0.29), 13: (0.36, 0.375, 0.28)}
if __name__ == '__main__':
    s = fresh(); PX = 4096; s.render.resolution_x = s.render.resolution_y = PX; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.cycles.samples = 10
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.0; cam.location = (0, 0, 5); Mc, Mn = emit('c', 'Col', 0.8, 0.07), emit('n', 'normal'); obs = []
    for i, h in enumerate(CELLS):
        if h is None: continue
        V = np.concatenate(h.V) * TALL.get(i, 1) + [i % 4 - 1.5, 1.012 - i // 4, 0]; obs.append(mesh(f'p{i}', V, np.concatenate(h.F), col=np.concatenate(h.C), mat=Mc, smooth=False))
    print('faces', sum(len(o.data.polygons) for o in obs)); s.render.filepath = f'{WORK}/tex/flora_c.png'; bpy.ops.render.render(write_still=True)
    for o in obs: o.data.materials[0] = Mn
    s.view_settings.view_transform = 'Raw'; s.cycles.samples = 4; s.render.resolution_x = s.render.resolution_y = PX // 2; s.render.filepath = f'{WORK}/tex/flora_n.png'; bpy.ops.render.render(write_still=True)
    im, nor = Image.open(f'{WORK}/tex/flora_c.png').convert('RGBA'), Image.open(f'{WORK}/tex/flora_n.png').convert('RGB'); wc, wn = Image.open(f'{WORK}/tex/withered_c.png'), Image.open(f'{WORK}/tex/withered_n.png')
    for im_, w, q in ((im, wc, PX // 4), (nor, wn, PX // 8)):
        for j, at in enumerate((4, 5, 6, 7, 12, 13)): im_.paste(w.crop((j * q, 0, j * q + q, q)), (at % 4 * q, at // 4 * q))
    c = np.asarray(im.resize((PX // 2,) * 2, Image.BOX)).astype(np.float32); n = np.asarray(nor).astype(np.float32); al = c[..., 3] / 255
    k = PX // 8
    for i in range(16):                                                          # colours bled outward so small copies don't pull in black; thin things a little fuller
        y, x = i // 4 * k, i % 4 * k; q = (slice(y, y + k), slice(x, x + k)); a = al[q]; ix = distance_transform_edt(a < 0.55, return_distances=False, return_indices=True); col = c[q][..., :3][tuple(ix)]; nn = n[q][tuple(ix)]; nn[..., 2] = np.maximum(nn[..., 2], 140)
        if i in MEAN: L = (col / 255) ** 2.2; m = L[a > 0.4].mean(0); col = np.clip(L * A(MEAN[i]) / m, 0, 1) ** (1 / 2.2) * 255
        c[q] = np.dstack([col, np.clip(np.maximum(a, gaussian_filter(a, 0.8) * (1.9 if i in (3, 2) else 1.3 if i in (8, 9, 10) else 1.05 if i in (4, 5) else 1.45)), 0, 1) * 255]); n[q] = nn * 0.7 + A([128, 128, 255]) * 0.3; print(i, 'cover', round(float((c[q][..., 3] > 100).mean()), 2), 'mean', ((col[a > 0.4] / 255) ** 2.2).mean(0).round(2))
    Image.fromarray(c.astype(np.uint8)).save(f'{WORK}/tex/flora_col.png'); Image.fromarray(n.astype(np.uint8)).save(f'{WORK}/tex/flora_nor.png')
