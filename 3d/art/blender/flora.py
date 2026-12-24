"""Photographs, for flat cards, of plants modelled leaf by leaf: birch, fern, grass, sedge, bush, bulrush and ground cover. Sixteen
squares, a metre across each unless told; stems start at the middle of the foot. Makes tex/flora_col.png and tex/flora_nor.png.

Row by row from the top: birch in leaf (two), birch nearly bare, birch bare; fern, dying fern, grass, sedge; bush in red leaf, bush with
its last leaves, bush bare, bulrushes; lingonberry, dry fireweed, moss, fallen birch leaves."""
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
def birch(seed, k, share):
    r = np.random.default_rng(seed); h = Heap(); p, d = twigs(r, h, 0.86, 0.42, rgb('#54402f'))
    if share:
        # Some twigs have lost their leaves already, so light comes through the crown.
        full = 0.5 + 0.5 * np.sin(p[:, 0] * 17 + seed) * np.sin(p[:, 1] * 13 + 2 * seed) + r.normal(0, 0.12, len(p)); on = full > 0.27; p, d = p[on], d[on]
        at, out, up, n = hang(r, p, d, k, share); stalk = at + unit(out) * 0.012; h.stems(at, stalk, 0.0007, 0.0007, rgb('#a88a35')); t = r.random(n)[:, None]
        c = np.where(t < 0.46, rgb('#cf9f30'), np.where(t < 0.66, rgb('#dcbb55'), np.where(t < 0.88, rgb('#9c9636'), rgb('#b06c20')))); h.leaves(stalk, out, up, r.uniform(0.024, 0.040, n), 0.66, spread(r, c, 0.38), OVAL, edge=(np.where(r.random(n) < 0.3, r.uniform(0.2, 0.8, n), 0), rgb('#8a4d17')), curl=r.uniform(0, 0.35, n))
    return h
def fern(seed, dry):
    """One bracken frond gone brown: three-cornered, feathered three times over, its tips curling and some of it broken away (`dry`: more so)."""
    r = np.random.default_rng(seed); h = Heap(); main = wander(r, (0, 0, 0), (0, 1, 0), 0.95, 30, 0.035); path(h, main, 0.0062, 0.0008, rgb('#7a5630')); P, D, S, C = [], [], [], []
    f = 0.27
    while f < 0.985:
        i = f * 30; j = min(29, int(i)); at0 = main[j] + (main[j + 1] - main[j]) * (i - j)
        for e in (-1, 1):
            l = 0.43 * (1 - (f - 0.27) / 0.75) ** 1.05 * r.uniform(0.82, 1.08) + 0.012
            if r.random() < 0.05 + 0.13 * dry: l *= r.uniform(0.2, 0.6)
            a = e * np.radians(74 - 30 * f + r.normal(0, 5)); q = wander(r, at0, (np.sin(a), np.cos(a), r.normal(0, 0.15)), l, 12, 0.05 + 0.05 * dry, lift=0.22 * (1 - f), fall=(0.25 + 0.6 * dry) * r.random()); path(h, q, 0.0021, 0.0005, rgb('#6e4c2a')); hue = r.uniform(0.6, 1.25)
            n = max(3, int(l / 0.017))
            for u in np.linspace(0.07, 0.97, n):                                 # the second feathering, and the lobes along it
                k = min(11, int(u * 12)); o = q[k] + (q[k + 1] - q[k]) * (u * 12 - k); d = unit(q[k + 1] - q[k]); t0 = np.arctan2(d[0], d[1])
                for e2 in (-1, 1):
                    if r.random() < 0.05 + 0.1 * dry: continue
                    m = l * 0.30 * (1 - u) ** 0.75 * r.uniform(0.75, 1.1) + 0.007; b2 = t0 + e2 * np.radians(62 + r.normal(0, 7)); w2 = unit(A([np.sin(b2), np.cos(b2), r.normal(-0.15, 0.25 + 0.3 * dry)])); v = np.arange(0.0, 1.0, max(0.09, 0.0048 / m)); s = o + w2 * (m * v)[:, None] - A([0, 0.35, 0]) * (m * v ** 2 * dry * r.random())[:, None]
                    sd = np.cross(w2, Z); lobe = (0.0062 * (1 - v) ** 0.6 + 0.0022) * min(1, 0.45 + m / 0.05)
                    for e3 in (-1, 1): P.append(s); D.append(w2 * 0.55 + sd * e3 + r.normal(0, 0.12 + 0.2 * dry, (len(v), 3))); S.append(lobe); C.append(np.full(len(v), hue * r.uniform(0.85, 1.15)))
        f += 0.062 * (1 - 0.62 * f)
    P, D, S, C = (np.concatenate(q) for q in (P, D, S, C)); n = len(P); t = np.clip(r.normal(0.45, 0.28, n) + (C - 1), 0, 1)[:, None]
    h.leaves(P, D, unit(np.stack([r.normal(0, 0.35, n), r.normal(0, 0.35, n), np.ones(n)], 1)), S, 0.36, (rgb('#cf9a5a') * (1 - t) + rgb('#8f5a2a') * t) * C[:, None], [0.8, 1, 0.8, 0.2], fold=-0.2, curl=0.15 + 0.5 * dry * r.random(n)); return h
def grass(seed, n, tall, wide, heads):
    r = np.random.default_rng(seed); h = Heap(); x = r.normal(0, 0.1, n); lean = x * 2.6 + r.normal(0, 0.34, n); H = tall * r.uniform(0.22, 1, n) ** 0.9 * (1 - 0.5 * np.abs(x)); m = 9; t = np.linspace(0, 1, m); bend = r.uniform(0.2, 1.1, n) * np.sign(lean + 1e-6)
    X = x[:, None] + H[:, None] * (lean[:, None] * t * 0.55 + bend[:, None] * 0.42 * t ** 2.6); Y = H[:, None] * (t - 0.24 * np.abs(bend)[:, None] * t ** 3.2); X = 0.48 * np.tanh(X / 0.44); zz = r.uniform(-0.1, 0.1, n)[:, None] + 0 * t; P = np.stack([X, np.maximum(Y, 0), zz], -1)
    w = wide * r.uniform(0.6, 1.2, n)[:, None] * (1 - t ** 2.2) + 0.0006; d = unit(np.gradient(P, axis=1)); sd = unit(np.cross(d, Z)); V = np.stack([P - sd * w[..., None], P + Z * 0.002, P + sd * w[..., None]], 2).reshape(-1, 3); i = (np.arange(n)[:, None] * m + np.arange(m - 1)[None]).ravel() * 3; dead = r.random(n)[:, None, None]
    c = np.where(dead < 0.3, rgb('#dccba2'), np.where(dead < 0.8, rgb('#b3b388'), rgb('#a98d62'))) * r.uniform(0.7, 1.15, n)[:, None, None] * (0.42 + 0.75 * t)[None, :, None]; C = (c[:, :, None] * A([0.85, 1.12, 0.95])[None, None, :, None]).reshape(-1, 3)
    h.add(V, np.concatenate([np.stack([i, i + 1, i + 4, i + 3], 1), np.stack([i + 1, i + 2, i + 5, i + 4], 1)]), C)
    for k in range(heads):                                                       # seed heads on thin stalks, over the blades
        q = wander(r, (r.normal(0, 0.1), 0, 0.1), (r.normal(0, 0.22), 1, 0), tall * r.uniform(0.95, 1.12), 12, 0.03); q[:, 0] += np.linspace(0, 1, 13) ** 3 * r.normal(0, 0.12); q[:, 1] = np.minimum(q[:, 1], 0.97); path(h, q, 0.0018, 0.0009, rgb('#d8c79a')); n2 = 70; u = r.uniform(8.4, 11.9, n2); g_ = u.astype(int); at = q[g_] + (q[g_ + 1] - q[g_]) * (u - g_)[:, None]; e = r.choice([-1, 1], n2)
        h.leaves(at, np.stack([e * r.uniform(0.3, 1.0, n2), np.ones(n2), r.normal(0, 0.3, n2)], 1), np.tile(Z, (n2, 1)), r.uniform(0.008, 0.021, n2) * (12.8 - u) / 4.2, 0.14, spread(r, np.tile(rgb('#d9bd86'), (n2, 1)), 0.25), [0.4, 1, 0.8, 0.1])
    return h
def bush(seed, share, k=2, berries=0):
    r = np.random.default_rng(seed); h = Heap(); ps, ds = [], []
    for a in np.linspace(-0.62, 0.62, 5) + r.normal(0, 0.06, 5):                  # stems from the one root
        g_ = Heap(); p, d = twigs(r, g_, 0.86 * (1 - 0.3 * abs(a)), 0.24, rgb('#4b3429'), wide=40); c, s = np.cos(a), np.sin(a); M = A([[c, s, 0], [-s, c, 0], [0, 0, 1]]); o = A([0, 0, r.normal(0, 0.05)])
        for V, F, C in zip(g_.V, g_.F, g_.C): h.add(V @ M.T + o, F - F.min(), C)
        ps.append(p @ M.T + o); ds.append(d @ M.T)
    p, d = np.concatenate(ps), np.concatenate(ds); keep = np.abs(p[:, 0]) < 0.46; p, d = p[keep], d[keep]
    if share:
        at, out, up, n = hang(r, p, d, k, share); t = np.clip(0.5 + 0.35 * np.sin(at[:, 0] * 9 + seed) + r.normal(0, 0.25, n), 0, 1)[:, None]; c = np.where(t < 0.36, rgb('#74382a'), np.where(t < 0.62, rgb('#8c5a30'), np.where(t < 0.78, rgb('#54302a'), np.where(t < 0.92, rgb('#a3844a'), rgb('#69683a'))))); h.leaves(at, out, up, r.uniform(0.028, 0.046, n), 0.6, spread(r, c, 0.28), OVAL, curl=r.uniform(0, 0.3, n), fold=0.35)
    if berries: i = r.choice(len(p), berries); at = p[i] + A([0, -0.014, 0.02]); h.stems(p[i], at, 0.0006, 0.0006, rgb('#5a3a2a')); h.ball(at, r.uniform(0.0085, 0.0115, berries), spread(r, np.tile(rgb('#b5121b'), (berries, 1)), 0.25))
    return h
def bulrush(seed):
    """Two metres up and a metre across: strap leaves, some broken over, and brown heads gone to seed."""
    r = np.random.default_rng(seed); h = Heap(); n = 34; m = 16; t = np.linspace(0, 1, m); x = r.normal(0, 0.13, n); H = r.uniform(0.9, 1.75, n); lean = x * 0.9 + r.normal(0, 0.12, n); snap = np.where(r.random(n) < 0.35, r.uniform(0.5, 0.8, n), 2.0); X = x[:, None] + H[:, None] * lean[:, None] * t ** 1.5 * 0.7; over = np.clip(t[None] - snap[:, None], 0, 1); X = 0.6 * np.tanh((X + over * H[:, None] * np.sign(lean)[:, None] * 0.5) / 0.6); Y = H[:, None] * (t - over * 1.75)
    P = np.stack([X, np.maximum(Y, 0), r.uniform(-0.1, 0.1, n)[:, None] + 0 * t], -1); w = 0.0085 * r.uniform(0.7, 1.2, n)[:, None] * (1 - t ** 4) + 0.0008; sd = unit(np.cross(unit(np.gradient(P, axis=1)), Z)); V = np.stack([P - sd * w[..., None], P + Z * 0.003, P + sd * w[..., None]], 2).reshape(-1, 3); i = (np.arange(n)[:, None] * m + np.arange(m - 1)[None]).ravel() * 3; u = r.random(n)[:, None, None]
    c = np.where(u < 0.35, rgb('#8c8a4a'), np.where(u < 0.8, rgb('#b89a5e'), rgb('#8f6d3e'))) * r.uniform(0.75, 1.15, n)[:, None, None] * (0.5 + 0.6 * np.clip(t * 1.6, 0, 1))[None, :, None]; h.add(V, np.concatenate([np.stack([i, i + 1, i + 4, i + 3], 1), np.stack([i + 1, i + 2, i + 5, i + 4], 1)]), (c[:, :, None] * A([0.85, 1.1, 0.95])[None, None, :, None]).reshape(-1, 3))
    for k in range(6):
        a = A([r.normal(0, 0.12), 0, 0.12]); d = A([r.normal(0, 0.1), 1, 0]); l = r.uniform(1.35, 1.8); b2 = a + d * l; h.stems(a, b2, 0.004, 0.003, rgb('#a58a52')); s = A([a + d * (l - 0.32), a + d * (l - 0.3), a + d * (l - 0.15), a + d * (l - 0.14)]); h.stems(s[:-1], s[1:], [0.006, 0.0135, 0.013], [0.0135, 0.013, 0.005], rgb('#4a2c18'))
        if k % 2: n2 = 160; at = a + d * (l - r.uniform(0.13, 0.31, n2))[:, None] + r.normal(0, 0.007, (n2, 3)); h.leaves(at, r.normal(0, 1, (n2, 3)), np.tile(Z, (n2, 1)), r.uniform(0.01, 0.022, n2), 0.3, spread(r, np.tile(rgb('#cdb48c'), (n2, 1)), 0.15), [0.6, 1, 0.3])
    return h
def lingon(seed):
    """A mat of small leathery leaves with red berries, seen from the side."""
    r = np.random.default_rng(seed); h = Heap(); p, d = [], []
    for x in np.linspace(-0.4, 0.4, 26) + r.normal(0, 0.02, 26): q = wander(r, (x, 0, r.uniform(-0.1, 0.1)), (x * 0.5 + r.normal(0, 0.25), 1, r.normal(0, 0.3)), r.uniform(0.2, 0.42) * (1 - 0.8 * abs(x) ** 1.5), 9, 0.12); path(h, q, 0.0022, 0.0012, rgb('#6d4a2c')); p.append(q[1:]); d.append(np.gradient(q, axis=0)[1:])
    p, d = np.concatenate(p), np.concatenate(d); at, out, up, n = hang(r, p, d, 5, 0.85); t = r.random(n)[:, None]; h.leaves(at, out, up, r.uniform(0.026, 0.042, n), 0.52, spread(r, np.where(t < 0.8, rgb('#33501f'), np.where(t < 0.93, rgb('#56702c'), rgb('#7a2a20'))), 0.25), [0.2, 0.7, 1, 1, 0.75, 0.2], fold=0.12, curl=0.1); i = r.choice(len(p), 34); h.ball(p[i] + A([0, 0, 0.03]), r.uniform(0.0085, 0.012, 34), spread(r, np.tile(rgb('#b8141c'), (34, 1)), 0.2)); return h
def fireweed(seed):
    """Stalks of fireweed gone to seed: curled red-brown leaves and white down."""
    r = np.random.default_rng(seed); h = Heap()
    for x in (-0.16, -0.03, 0.1, 0.2): q = wander(r, (x * 0.4, 0, x * 0.2), (x * 0.9 + r.normal(0, 0.05), 1, 0), r.uniform(0.66, 0.95), 20, 0.03); path(h, q, 0.0042, 0.0014, rgb('#7d3b26')); n = 64; u = np.sort(r.uniform(3, 13.5, n)); g_ = u.astype(int); at = q[g_] + (q[g_ + 1] - q[g_]) * (u - g_)[:, None]; s = r.choice([-1, 1], n); t = r.random(n)[:, None]; h.leaves(at, np.stack([s * r.uniform(0.5, 1, n), r.uniform(-0.5, 0.6, n), r.normal(0, 0.5, n)], 1), unit(np.stack([r.normal(0, 0.6, n), r.normal(0, 0.4, n), np.ones(n)], 1)), r.uniform(0.06, 0.11, n) * (1.3 - u / 20), 0.1, spread(r, np.where(t < 0.5, rgb('#83402a'), np.where(t < 0.8, rgb('#a06e3a'), rgb('#5e4028'))), 0.25), [0.3, 1, 1, 0.8, 0.1], curl=r.uniform(0.1, 0.9, n)); n = 44; u = r.uniform(12.5, 19.6, n); g_ = u.astype(int); at = q[g_]; s = r.choice([-1, 1], n); e = at + np.stack([s * r.uniform(0.02, 0.05, n), r.uniform(0.01, 0.05, n), r.normal(0, 0.02, n)], 1); h.stems(at, e, 0.0016, 0.0008, rgb('#8d5236')); m = 260; j = r.integers(0, n, m); a = e[j] + r.normal(0, 0.009, (m, 3)); h.stems(a, a + r.normal(0, 0.012, (m, 3)), 0.0007, 0.0004, rgb('#e8e2d8'))
    return h
def moss(seed):
    """The edge of a moss cushion: feathery stems, close as fur."""
    r = np.random.default_rng(seed); h = Heap(); n = 520; x = r.uniform(-0.46, 0.46, n); H = 0.34 * np.sqrt(np.clip(1 - (x / 0.48) ** 2, 0.02, 1)) * r.uniform(0.35, 1, n)
    for k in range(n): q = wander(r, (x[k], 0, r.uniform(-0.12, 0.12)), (x[k] * 0.8 + r.normal(0, 0.18), 1, 0), H[k], 6, 0.08); m = 26; u = r.uniform(0.5, 5.99, m); g_ = u.astype(int); at = q[g_] + (q[g_ + 1] - q[g_]) * (u - g_)[:, None]; s = r.choice([-1, 1], m); t = (u / 6)[:, None]; h.leaves(at, np.stack([s, np.full(m, 0.9), r.normal(0, 0.5, m)], 1), np.tile(Z, (m, 1)), r.uniform(0.014, 0.026, m), 0.16, (rgb('#33401a') * (1 - t) + rgb('#8a9440') * t) * r.uniform(0.75, 1.2), [0.6, 1, 0.2])
    return h
def fallen(seed):
    """Birch leaves lying on the ground, from above, round the middle of the square."""
    r = np.random.default_rng(seed); h = Heap(); n = 62; a, q = r.uniform(0, 6.283, n), 0.43 * np.sqrt(r.random(n)); t = r.random(n)[:, None]; c = np.where(t < 0.5, rgb('#cf9a22'), np.where(t < 0.75, rgb('#a8702a'), np.where(t < 0.9, rgb('#7a4f28'), rgb('#d8b446')))); w = r.uniform(0, 6.283, n); h.leaves(np.stack([np.cos(a) * q, 0.5 + np.sin(a) * q, r.uniform(0, 0.03, n)], 1), np.stack([np.cos(w), np.sin(w), 0 * w], 1), unit(np.stack([r.normal(0, 0.25, n), r.normal(0, 0.25, n), np.ones(n)], 1)), r.uniform(0.045, 0.065, n), 0.62, spread(r, c, 0.25), OVAL, curl=r.uniform(-0.2, 0.3, n)); return h
if __name__ == '__main__': CELLS = [birch(1, 4, 0.55), birch(2, 4, 0.46), birch(3, 1, 0.2), birch(4, 0, 0), fern(5, 0), fern(6, 1), grass(7, 190, 0.9, 0.0021, 5), grass(8, 115, 0.94, 0.0042, 0), bush(9, 0.8, 2), bush(10, 0.1, 1, 26), bush(11, 0), bulrush(12), lingon(13), fireweed(14), moss(15), fallen(16)]
TALL = {11: 0.5, 8: 0.84, 9: 0.84, 10: 0.84, 1: 0.93, 0: 0.96, 14: 0.93, 12: 0.93}                                                                  # drawn smaller, to fit their squares
# How light each comes out on average (as the pictures the game's own tints were made for); the others are themselves.
MEAN = {4: (0.49, 0.43, 0.28), 5: (0.44, 0.37, 0.25), 6: (0.39, 0.395, 0.335), 7: (0.37, 0.375, 0.31)}
if __name__ == '__main__':
    s = fresh(); PX = 4096; s.render.resolution_x = s.render.resolution_y = PX; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.cycles.samples = 10
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.0; cam.location = (0, 0, 5); Mc, Mn = emit('c', 'Col', 0.8, 0.07), emit('n', 'normal'); obs = []
    for i, h in enumerate(CELLS): V = np.concatenate(h.V) * TALL.get(i, 1) + [i % 4 - 1.5, 1.012 - i // 4, 0]; obs.append(mesh(f'p{i}', V, np.concatenate(h.F), col=np.concatenate(h.C), mat=Mc, smooth=False))
    print('faces', sum(len(o.data.polygons) for o in obs)); s.render.filepath = f'{WORK}/tex/flora_c.png'; bpy.ops.render.render(write_still=True)
    for o in obs: o.data.materials[0] = Mn
    s.view_settings.view_transform = 'Raw'; s.cycles.samples = 4; s.render.resolution_x = s.render.resolution_y = PX // 2; s.render.filepath = f'{WORK}/tex/flora_n.png'; bpy.ops.render.render(write_still=True)
    im = Image.open(f'{WORK}/tex/flora_c.png').convert('RGBA'); c = np.asarray(im.resize((PX // 2,) * 2, Image.BOX)).astype(np.float32); n = np.asarray(Image.open(f'{WORK}/tex/flora_n.png').convert('RGB')).astype(np.float32); al = c[..., 3] / 255
    k = PX // 8
    for i in range(16):                                                          # colours bled outward so small copies don't pull in black; thin things a little fuller
        y, x = i // 4 * k, i % 4 * k; q = (slice(y, y + k), slice(x, x + k)); a = al[q]; ix = distance_transform_edt(a < 0.55, return_distances=False, return_indices=True); col = c[q][..., :3][tuple(ix)]; nn = n[q][tuple(ix)]; nn[..., 2] = np.maximum(nn[..., 2], 140)
        if i in MEAN: L = (col / 255) ** 2.2; m = L[a > 0.4].mean(0); col = np.clip(L * A(MEAN[i]) / m, 0, 1) ** (1 / 2.2) * 255
        c[q] = np.dstack([col, np.clip(np.maximum(a, gaussian_filter(a, 0.8) * (1.9 if i in (3, 10, 2, 9, 13) else 1.45)), 0, 1) * 255]); n[q] = nn * 0.7 + A([128, 128, 255]) * 0.3; print(i, 'cover', round(float((c[q][..., 3] > 100).mean()), 2), 'mean', ((col[a > 0.4] / 255) ** 2.2).mean(0).round(2))
    Image.fromarray(c.astype(np.uint8)).save(f'{WORK}/tex/flora_col.png'); Image.fromarray(n.astype(np.uint8)).save(f'{WORK}/tex/flora_nor.png')
