"""The harness of your pack, made as one is: padded straps that curve down the chest and narrow to a buckle, webbing from there back under the arms with its loose end hanging, a strap across the
breastbone, and a belt with padded wings at the hips. Each is swept along the coat as it stands in the packed survivor, stiff over its folds. It goes in the old harness' place, last of all, after ../../settled.py.

    python art/blender/survivor/straps.py            needs the meshoptimizer package for node in the folder it's run from"""
import json, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import numpy as np
from PIL import Image, ImageDraw; from scipy.interpolate import PchipInterpolator, CubicSpline; from scipy.ndimage import binary_dilation, gaussian_filter1d, maximum_filter1d; from scipy.spatial import cKDTree
from gloves import simpler, packed; from anatomy import noise, smooth_noise, rgb
A = np.array; ART = os.path.join(HERE, '../../../src/art/'); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
out = sys.argv[1] if len(sys.argv) > 1 else ART
# ---- what's there
B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); pad = lambda k: k + 3 & ~3
if head.get('strapped'): sys.exit('already has them')
if not head.get('settled'): sys.exit('run settled.py first')
G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}
for k, ty, w in (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4)): s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G['morphs'] if 'morphs' in G else []: k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; num = {p['name']: i for i, p in enumerate(G['parts'])}; gi = num['harness']; old = G['parts'][gi]; end = old['at'] + old['corners']; P = col['P'] / 32767 * G['size']; names = head['bones']
full = np.zeros((c, len(names))); np.add.at(full, (np.arange(c)[:, None], col['J'].astype(int)), col['W'] / 255); full /= np.maximum(full.sum(1), 1e-9)[:, None]
# ---- the clothes as a cloud of places, each with the way it faces and how it bends
def cloud(parts, many, seed=1):
    t = np.concatenate([lists[num[q]][0] for q in parts]); q = P[t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); a = np.linalg.norm(f, axis=1); r = np.random.default_rng(seed); i = r.choice(len(t), many, p=a / a.sum()); u = r.random((many, 3)); u = -np.log(u); u /= u.sum(1)[:, None]
    return np.einsum('ki,kij->kj', u, q[i]), (f / np.maximum(a, 1e-12)[:, None])[i], np.einsum('ki,kij->kj', u, full[t[i]])
D, DN, DW = cloud(['coat', 'hood'], 260000); ok = np.linalg.norm(D * [1, 0, 1], axis=1) < .29; D, DN, DW = D[ok], DN[ok], DW[ok]; tree = cKDTree(D); arms = [i for i, q in enumerate(names) if q[:-1] in ('upper', 'fore', 'hand')]; bare = DW.copy(); bare[:, arms] = 0; bare /= np.maximum(bare.sum(1), 1e-6)[:, None]; trunk = DW[:, arms].sum(1) < .35
ease = lambda v, k, loop: gaussian_filter1d(v, k, axis=0, mode='wrap' if loop else 'nearest')
def lay(path, across, stiff, loop=False, upright=False, floor=None):
    """A band of cloth laid on the coat: where its middle runs, which way it's broad and which way is out, and how high the coat (or what else it crosses) stands under each of its rows."""
    c0 = path.copy(); m = len(path)
    for _ in range(3):
        near = tree.query(c0, k=60)[1]; to = D[near].mean(1); N = unit(ease(np.stack([(DN[i] * (trunk[i][:, None])).sum(0) for i in tree.query_ball_point(c0, .03)]), 2, loop)); c0 = c0 + N * ((to - c0) * N).sum(1)[:, None]; c0 = ease(c0, 1, loop) if loop else np.r_[c0[:1], ease(c0, 1, loop)[1:-1], c0[-1:]]
    T = np.roll(c0, -1, 0) - np.roll(c0, 1, 0) if loop else np.gradient(c0, axis=0); T = unit(T)
    if upright: N[:, 1] *= .35
    N = unit(N - (N * T).sum(1)[:, None] * T); X = np.cross(T, N); h = np.full((m, len(across[0])), np.nan)
    for i in range(m):
        for j, u in enumerate(across[i]):
            q = c0[i] + X[i] * u; k = A(tree.query_ball_point(q, .03)); d = D[k] - q; up = d @ N[i]; flat = np.linalg.norm(d - up[:, None] * N[i], axis=1); s = (flat < .005) & (np.abs(up) < .026) & (DN[k] @ N[i] > .1)
            if s.any(): h[i, j] = np.percentile(up[s], 90)
    for j in range(h.shape[1]): g = ~np.isnan(h[:, j]); h[:, j] = np.interp(np.arange(m), np.flatnonzero(g), h[g, j]) if g.any() else 0
    h = maximum_filter1d(h, 3, axis=0, mode='wrap' if loop else 'nearest'); h = ease(h, stiff, loop); h = h * .55 + np.maximum(h, (h[:, :1] + h[:, -1:]) / 2) * .45
    return c0, T, N, X, h
def curve(pts, m): p = A(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; f = CubicSpline(s, p); q = f(np.linspace(0, s[-1], 400)); s2 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; return np.stack([np.interp(np.linspace(0, s2[-1], m), s2, q[:, k]) for k in range(3)], 1)
BELT = .75; BACK = float(os.environ.get('BACK', .9)); WEB = (.17, .0135); V, F, UV, ISL, KIND, WT = [], [], [], [], [], []                          # everything there is, in corners
def add(v, f, uv, isl, kind, soft=True):
    """`uv`: metres along and across; `isl`: which piece of the picture; `kind`: what's painted there. How it bends: as the coat under it does."""
    k = sum(len(q) for q in V); near, i = tree.query(v, k=24); w = np.exp(-(near / .02) ** 2) + 1e-9; w = (w[..., None] * (DW if soft else bare)[i]).sum(1); V.append(v); F.append(A(f) + k); UV.append(uv); ISL.append(np.full(len(v), isl) if np.isscalar(isl) else isl); KIND.append(np.full(len(v), kind)); WT.append(w / w.sum(1)[:, None])
def sweep(c0, N, X, h, wide, prof, isl, kind, s0=0., soft=True, cuts=(), loop=False):
    """A band with its own section: `prof` is rows of (share of the half width, how high over the coat); it's cut for the picture at the stations in `cuts`."""
    m = len(c0); r = prof.shape[1]; v = np.stack([c0 + X * (wide * prof[:, j, 0])[:, None] + N * (h[:, j] + prof[:, j, 1])[:, None] for j in range(r)], 1)
    g = np.r_[0, np.cumsum(np.median(np.linalg.norm(np.diff(v, axis=1), axis=2), axis=0))]; g -= g.mean(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c0, axis=0), axis=1))] + s0
    full_w = np.linalg.norm(np.diff(v, axis=1), axis=2); across = np.c_[np.zeros(m), np.cumsum(full_w, 1)]; across -= across[:, -1:] / 2
    for a, b_, i in zip((0, *cuts), (*cuts, m - 1), range(99)):
        k = b_ - a + 1; f = [t for y in range(k - 1) for x in range(r - 1) for t in ((y * r + x, y * r + x + 1, (y + 1) * r + x), (y * r + x + 1, (y + 1) * r + x + 1, (y + 1) * r + x))]
        al = np.repeat(s[a:b_ + 1], r); ac = across[a:b_ + 1].ravel()
        if kind == 1: al = al - al[0]; ac = ac / across[a:b_ + 1].max() * WEB[1]                        # all webbing is off one roll
        add(v[a:b_ + 1].reshape(-1, 3), f, np.stack([al, ac], 1), isl + i, kind, soft)
def block(o, T, X, N, l, w, d, isl, kind, soft=True):
    """A little moulded buckle: flat on its back, its edges turned."""
    v = []; f = []
    for hi, e in ((0, 1.), (d * .65, 1.), (d, .78)): v += [o + T * l * e * a + X * w * e * b_ + N * hi for a, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for y in range(2): f += [t for k in range(4) for t in ((y * 4 + k, y * 4 + (k + 1) % 4, y * 4 + 4 + k), (y * 4 + (k + 1) % 4, y * 4 + 4 + (k + 1) % 4, y * 4 + 4 + k))]
    f += [(8, 9, 10), (8, 10, 11)]; v = A(v); uv = np.stack([(v - o) @ T, (v - o) @ X], 1); uv *= np.where(np.arange(12) < 4, 1.5, np.where(np.arange(12) < 8, 1.3, 1.))[:, None]; add(v, f, uv, isl, kind, soft)
ends = lambda s, a, b_: step(0, a, s) * step(s[-1], s[-1] - b_, s)
SIZE = {}
for side in (-1, 1):
    M = A([side, 1, 1])
    # The padded strap: off the pack behind the shoulder, over it, and down the chest, bowing out round the breast to the buckle.
    m = 30; path = curve(A([(.070, 1.43, .150), (.082, 1.487, .100), (.094, 1.505, .035), (.101, 1.475, -.045), (.105, 1.415, -.095), (.110, 1.345, -.125), (.120, 1.270, -.140), (.135, 1.205, -.138), (.152, 1.158, -.122)]) * M, m); s = np.linspace(0, 1, m)
    wide = np.interp(s, [0, .25, .5, .8, .93, 1], [.021, .025, .0285, .027, .0205, .0135]); thick = np.interp(s, [0, .2, .5, .9, 1], [.006, .0085, .0105, .0095, .0045]); rows = A([-1., -.97, -.62, 0, .62, .97, 1.]); tall = A([-.45, .42, .93, 1, .93, .42, -.45])
    c0, T, N, X, h = lay(path, wide[:, None] * rows * .98, 1.6); prof = np.stack([np.tile(rows, (m, 1)), thick[:, None] * tall], 2); LEN = np.linalg.norm(np.diff(c0, axis=0), axis=1).sum(); first = not SIZE; PAD = LEN if first else PAD; k0 = len(UV); sweep(c0, N, X, h, wide, prof, 0, 0, cuts=(13,))
    for q in UV[k0:]: q[:, 0] *= PAD / LEN; pads = (c0, N, X, h, thick, wide)
    # The webbing: out of the buckle, back under the arm and in behind the pack.
    e, t = c0[-1] + N[-1] * (h[-1].mean() + thick[-1]), T[-1]; m = 17; path = curve(A([*(c0[-3:-1] * M), (.1640, 1.132, -.100), (.1800, 1.105, -.050), (.1830, 1.085, .010), (.1660, 1.066, .070), (.1250, 1.050, .120)]) * M, m); w = np.full(m, .0112); r = A([-1., -.96, .96, 1.]); ta = A([-.002, .0022, .0022, -.002])
    c1, T1, N1, X1, h1 = lay(path, w[:, None] * r, 1.2); h1[:2] += .0015; sweep(c1, N1, X1, h1, w, np.stack([np.tile(r, (m, 1)), np.tile(ta, (m, 1))], 2), 3, 1, cuts=(9,))
    block(c0[-1] + N[-1] * (h[-1].mean() + .001) + T[-1] * .002, T[-1], X[-1], N[-1], .0135, .0165, .0075, 6, 2)
    # Its loose end, hanging down the coat.
    m = 8; o = c0[-1] * M; path = curve(A([o + [0, .004, 0], o + [.003, -.022, -.001], o + [.002, -.050, .000], o + [.005, -.080, .002]]) * M, m); w = np.full(m, .0096); c2, T2, N2, X2, h2 = lay(path, w[:, None] * r, 1.5); h2 += .003 + .0035 * np.sin(np.linspace(0, 5, m))[:, None] * step(0, .5, np.linspace(0, 1, m))[:, None]; sweep(c2, N2, X2, h2, w, np.stack([np.tile(r, (m, 1)), np.tile(ta * .7, (m, 1))], 2), 7, 1)
    # And over the pad, the little strap that draws the pack in to the shoulder, by its own slide.
    k = 15; block(pads[0][k] + pads[1][k] * (pads[3][k].mean() + pads[4][k] * .92), T[k], X[k], N[k], .009, .0145, .0042, 6, 2)
    SIZE[side] = pads
# Across the breastbone, from pad to pad, drawn straight over the folds.
m = 15; y = 1.262; x = np.linspace(-.102, .102, m); q0 = [SIZE[s][0][np.abs(SIZE[s][0][:, 1] - y)[14:].argmin() + 14] for s in (-1, 1)]; path = np.stack([x, np.full(m, y), np.full(m, -.15)], 1); w = np.full(m, .0092); r = A([-1., -.96, .96, 1.]); ta = A([-.002, .0022, .0022, -.002]); c3, T3, N3, X3, h3 = lay(path, w[:, None] * r, 3.)
h3 += .0035 * np.abs(x / .1)[:, None] ** 3; sweep(c3, N3, X3, h3, w, np.stack([np.tile(r, (m, 1)), np.tile(ta, (m, 1))], 2), 8, 1, cuts=(7,))
# Round the hips: webbing in front, padded wings at the sides, and behind it goes in under the pack.
m = 52; a = np.linspace(-np.pi, np.pi, m + 1)[:-1]; b_ = np.abs(a); path = np.stack([np.sin(a) * .17, 1.03 + .02 * step(.9, 2.4, b_) * 0, -np.cos(a) * .15], 1); wing = step(.62, .95, b_) * step(2.95, 2.5, b_); wide = .0185 + .0165 * wing; rows = A([-1., -.97, -.6, .6, .97, 1.]); tall = np.stack([-.4 - .0 * wing, .55 + 0 * wing, 1. + 0 * wing, 1. + 0 * wing, .55 + 0 * wing, -.4 + 0 * wing], 1); thick = .0032 + .0058 * wing
c4, T4, N4, X4, h4 = lay(path, wide[:, None] * rows, 1.3, loop=True, upright=True); cl = lambda q: np.concatenate([q, q[:1]]); sweep(cl(c4), cl(N4), cl(X4), cl(h4), cl(wide), cl(np.stack([np.tile(rows, (m, 1)), thick[:, None] * tall], 2)), 9, 3, soft=False, cuts=(13, 26, 39)); g = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cl(c4), axis=0), axis=1))]
for q in UV[-4:]: q[:, 0] = np.abs(q[:, 0] - g[26])                             # how far from the middle of the front: its other half is its mirror image
V, F, UV, ISL, KIND, WT = (np.concatenate(q) for q in (V, F, UV, ISL, KIND, WT))
# The belt is one stiff thing and goes as one. Bent as the coat is, which turns from the back's to the hips' within its height, its edges came out in scallops when you crouched.
hoop = V[:, 1] < 1.1; WT[hoop] = 0; WT[hoop, names.index('spine')] = BELT; WT[hoop, names.index('pelvis')] = 1 - BELT
# ---- which way each corner faces: round the turned edges, and across the cuts
key = np.unique(np.round(V / .0002).astype(int), axis=0, return_inverse=True)[1].ravel(); t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); mid = tree.query(t.mean(1), k=30)[1]; flip = (fn * DN[mid].mean(1)).sum(1) < 0
NS = np.zeros((key.max() + 1, 3))
parts_ = {}
def facing(F):
    t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); acc = np.zeros((key.max() + 1, 3)); [np.add.at(acc, key[F[:, j]], fn) for j in range(3)]; return unit(acc)[key]
# (Each band's triangles all run one way round: turned over together if they face in.)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
_, piece = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), False); pf = piece[F[:, 0]]
for k in np.unique(pf):
    s = pf == k
    if KIND[F[s][0, 0]] == 2: cen = V[F[s]].reshape(-1, 3).mean(0); bad = (fn[s] * (t[s].mean(1) - cen)).sum() < 0
    else: bad = (fn[s] * DN[mid[s]].mean(1)).sum() < 0
    if bad: F[s] = F[s][:, ::-1]
NV = facing(F); print('corners', old['corners'], '->', len(V), 'triangles', len(lists[gi][0]), '->', len(F))
if '--clay' in sys.argv: np.savez(sys.argv[sys.argv.index('--clay') + 1], V=V, F=F, N=NV, KIND=KIND); sys.exit()
# ---- the picture: six pieces do for all of it, for the left and the right strap, and the belt's two halves, are painted alike
PIECE = np.select([KIND == 1, KIND == 2, (KIND == 3) & ((ISL == 9) | (ISL == 12)), KIND == 3, ISL == 1], [2, 3, 4, 5, 1], 0); X = 2048; r4, r3 = [], []
for k in range(6): q = UV[PIECE == k]; (a0, b0), (a1, b1) = q.min(0), q.max(0); r3 += [(k * 4, k * 4 + 1, k * 4 + 2), (k * 4, k * 4 + 2, k * 4 + 3)]; z = BACK if k == 4 else 1.; r4 += [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]; print('piece', k, (A([a1 - a0, b1 - b0]) * 1e3).round())
r4 = A(r4); tight = np.repeat([1, 1, 1, 1, BACK, 1], 4)[:, None]; uvs = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]; im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im)
for p, L in zip(G['parts'], lists):
    if p['name'] != 'harness': [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1, outline=1) for q in L[0]]
free = ~binary_dilation(np.array(im) > 0, iterations=6); free[:6] = free[-6:] = False; free[:, :6] = free[:, -6:] = False
spot4 = packed(np.repeat(np.arange(6), 4), r4 * tight, A(r3), free[::2, ::2] & free[1::2, 1::2], None) * 2                     # in dots, down from the top
spot = np.zeros((len(V), 2)); pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); new = pic.copy(); nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); tall = np.zeros((X, X)); mask = np.zeros((X, X), bool); paint = np.zeros((X, X, 3))
bpad = np.interp
def half(k, s):
    """How far it is from the middle to the edge there, over the turned side."""
    q = PIECE == k; u = np.round(UV[q, 0], 5); a = np.unique(u); return np.interp(s, a, [UV[q, 1][u == i].max() for i in a])
def stitch(s, a, at_, every=.0042): return bump(a, at_, .00055) * step(-.25, .15, np.sin(s * 2 * np.pi / every))
def look(k, s, a):
    """Colour and height (metres) of a place on a piece."""
    o = np.stack([s * 1.0, a * 1.0, 0 * s + k * .3], 1); b = np.abs(a); c_ = np.tile(rgb('#3b362d'), (len(s), 1)); h = np.zeros(len(s)); mott = smooth_noise(o, 34, 3); fine = noise(o, 210, 5); line = '#857a62'
    if k == 3:                                                          # moulded: two slots, and the webbing through them
        c_ = np.tile(rgb('#1c1c1d'), (len(s), 1)); slot = np.maximum(bump(s, -.0045, .0017), bump(s, .0045, .0017)) * step(.0135, .0115, b); web = step(.0058, .0048, np.abs(s)) * step(-.002, .002, np.abs(np.abs(s) - .0045) - .0018) * step(.0112, .0100, b); c_ = c_ * (1 - .75 * slot)[:, None]; return np.clip(c_ * (1 + .25 * mott)[:, None], 0, 1), -.0016 * slot + .0004 * web
    if k == 2: edge = half(k, s); c_ = np.tile(rgb('#2f2b24'), (len(s), 1)); rib = np.maximum(bump(b, .0052, .0008), bump(b, .0100, .0008)); h = .00022 * rib; c_ *= (1 + .35 * rib + .18 * fine)[:, None]; c_ = lay_(c_, '#5d5444', .35 * step(.0098, .0112, b) + .25 * np.clip(mott, 0, 1)); return np.clip(c_, 0, 1), h
    edge = half(k, s); bind = edge - .0135; h += .0011 * step(-.0012, .0012, b - bind); c_ = lay_(c_, '#26231d', .8 * step(-.0008, .0008, b - bind))                    # bound round the edge
    wb = .0115 if k < 2 else .0125; on = step(wb + .0006, wb - .0006, b) * (1 if k < 2 or k == 4 else step(0, .004, s * 0 + edge - .018)); h += .0014 * on; c_ = c_ * (1 - on[:, None]) + on[:, None] * rgb('#2a261f') * (1 + .22 * bump(b, .0065, .001))[:, None]          # webbing sewn down the middle
    st = np.maximum(stitch(s, b, bind - .0016), stitch(s, b, wb - .0016) * on); c_ = lay_(c_, line, .8 * st); h -= .0005 * np.maximum(bump(b, bind - .0016, .0011), bump(b, wb - .0016, .0011) * on)
    for at_ in ((.10, .185, .27, .35) if k < 2 else (.21, .30)): bar = bump(s, at_, .0016) * step(wb, wb - .001, b); c_ = lay_(c_, line, .55 * bar * step(-.6, .2, np.sin(a * 2 * np.pi / .0016))); h += .0004 * bar - .0009 * (bump(s, at_ - .005, .003) + bump(s, at_ + .005, .003)) * on
    h += .0007 * smooth_noise(o, 55, 6) * (1 - on); c_ = c_ * (1 + .16 * mott + .10 * fine)[:, None]; c_ = lay_(c_, '#6a604c', .30 * np.clip(mott, 0, 1) * (b > bind) + .12 * np.clip(smooth_noise(o, 60, 9), 0, 1)); return np.clip(c_, 0, 1), h
lay_ = lambda c_, hue, k: c_ + (rgb(hue) - c_) * np.clip(k, 0, 1)[:, None]
for k in range(6):
    m, *_ = np.linalg.lstsq(np.c_[r4[k * 4:k * 4 + 4], np.ones(4)], spot4[k * 4:k * 4 + 4], rcond=None); q = PIECE == k; spot[q] = np.c_[UV[q], np.ones(q.sum())] @ m / X; lo, hi = np.floor(spot4[k * 4:k * 4 + 4].min(0) - 5).astype(int), np.ceil(spot4[k * 4:k * 4 + 4].max(0) + 5).astype(int); y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; y, x = y.ravel(), x.ravel(); back = np.linalg.inv(m[:2]); R4 = r4[k * 4:k * 4 + 4]; over = 4 / np.linalg.norm(m[0]), 4 / np.linalg.norm(m[1])
    get = lambda dx, dy: (np.stack([x + .5 + dx, y + .5 + dy], 1) - m[2]) @ back; uv = get(0, 0); on = (uv[:, 0] > R4[:, 0].min() - over[0]) & (uv[:, 0] < R4[:, 0].max() + over[0]) & (uv[:, 1] > R4[:, 1].min() - over[1]) & (uv[:, 1] < R4[:, 1].max() + over[1]); cl2 = lambda q: np.clip(q, R4.min(0), R4.max(0)); y, x = y[on], x[on]
    sub = [(cl2(get(a, b_))) for a in (-.25, .25) for b_ in (-.25, .25)]; rgb_ = np.mean([look(k, *q.T)[0] for q in sub], 0); dot = np.linalg.norm(m[0]) if k != 4 else np.linalg.norm(m[0]); hx = (look(k, *cl2(get(.5, 0)).T)[1] - look(k, *cl2(get(-.5, 0)).T)[1]) * np.linalg.norm(m[0]); hy = (look(k, *cl2(get(0, .5)).T)[1] - look(k, *cl2(get(0, -.5)).T)[1]) * np.linalg.norm(m[0])
    paint[y, x] = rgb_ * 255; mask[y, x] = True; nn = unit(np.stack([-hx, hy, np.ones(len(hx))], 1)); tall_ = np.round((nn * .5 + .5) * 255); nmap = nor if nor.shape[0] == X else None
    if k == 0: big = np.full((X, X, 3), (128., 128., 255.))
    big[y, x] = tall_
was = Image.new('L', (X, X)); dr = ImageDraw.Draw(was); [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1) for q in lists[gi][0]]; was = np.array(was) > 0; lum = lambda q: ((q / 255) ** 2.2 @ [.2126, .7152, .0722]).mean(); web = mask.copy(); k = (lum(pic[was]) / lum(paint[mask])) ** (1 / 2.2); print('as light as the old ones:', round(k, 3)); new[mask] = np.clip(paint[mask] * k, 0, 255)
Y = len(nor); small = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((Y, Y), Image.BOX)).astype(float); s2 = np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).resize((Y, Y), Image.BOX)) > 100; nor[s2] = small[s2]
for name, q, e in (('survivor', new, 'Q'), ('survivor_n', nor, 'QN')): Image.fromarray(q.round().astype(np.uint8)).save(out + name + '.webp', quality=int(os.environ.get(e, 86)), method=6)
tone = np.asarray(Image.fromarray(new.astype(np.uint8)).resize((1024, 1024), Image.BOX)).astype(float); xy = np.clip(spot * 1024, 2, 1021).astype(int); hue = np.round(sum(tone[xy[:, 1] + dy, xy[:, 0] + dx] for dx in range(-2, 3) for dy in range(-2, 3)) / 25)
# ---- the two buckles in front, on to their new straps
bp = G['parts'][num['buckles']]; bs = slice(bp['at'], bp['at'] + bp['corners']); q = P[bs].copy()
for y, near_, w in ((1.262, 1, .016), (1.03, 3, .028)):
    s = (np.abs(q[:, 1] - y) < .035) & (q[:, 2] < -.05) & (np.abs(q[:, 0]) < .05); f = (KIND == near_) & (np.abs(V[:, 0]) < .035) & (np.abs(V[:, 1] - y) < .02) & (V[:, 2] < 0); d = V[f, 2].min() + .003 - q[s, 2].max(); q[s, 2] = V[f, 2].min() + .003 + (q[s, 2] - q[s, 2].max()) * .62; print('buckle at', y, s.sum(), 'moves mm', round(d * 1e3, 1))
col['P'][bs] = np.round(q / G['size'] * 32767)
# ---- into the packed survivor
runs = [F, simpler(V, NV, spot, F, round(len(F) * .45), False), simpler(V, NV, spot, F, round(len(F) * .18), True)]; J = np.argsort(-WT, axis=1)[:, :4]; w8 = np.take_along_axis(WT, J, 1); w8 = np.round(w8 / w8.sum(1)[:, None] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
mine = dict(P=np.round(V / G['size'] * 32767), N=np.round(NV * 127), UV=np.round((spot - G['uv'][0]) / (G['uv'][1] - G['uv'][0]) * 65535), J=J, W=w8, tone=hue); k = len(V); grown = k - old['corners']; move = lambda i: np.where(i >= end, i + grown, i); blob = b''; put = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4)
for q in ('P', 'UV', 'N', 'tone', 'J', 'W'): blob += put(np.concatenate([col[q][:old['at']], mine[q].astype(col[q].dtype), col[q][end:]]).astype(col[q].dtype))
for i, (p, L) in enumerate(zip(G['parts'], lists)):
    L = [r + old['at'] for r in runs] if i == gi else [move(r) for r in L]; p['runs'] = [r.size for r in L]; blob += b''.join(put(r.astype('<u2')) for r in L)
    if i == gi: p['corners'] = k
    elif p['at'] >= end: p['at'] += grown
for m, (who, by) in zip(G.get('morphs', []), morphs): keep = (who < old['at']) | (who >= end); m['corners'] = int(keep.sum()); blob += put(move(who[keep]).astype('<u2')) + put(by[keep].astype('<i2'))
G['corners'] = c + grown; head['strapped'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('triangles', [len(r) for r in runs])
