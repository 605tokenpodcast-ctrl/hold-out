"""A camp's fire (drawn by campfire() in ../../../src/camp.ts): its ring, laid from the game's own scanned stones (rocks.bin), each touching the next and bedded in the ground; the coals, dropped one by one on their bed of ash;
and two logs burnt through. game/firering.json: which stone, where, how big, turned how, how much sky reaches it from each side, and how much of the fire's light and of the sky's the ring keeps off the ground round it;
work/firebed.npz: the rest, which ../boughs/5_roofs.py puts in roofs.glb.   ART=3d/src/art python 5_firebed.py"""
import sys, os, json, struct, time; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0 + '/..']
import bpy; import numpy as np; from mathutils import Vector; from mathutils.bvhtree import BVHTree; from scipy.spatial import ConvexHull
T0 = time.time(); A = lambda x: np.asarray(x, float); LAID = ['mid1', 'small1', 'cobble1', 'mid3', 'cobble3', 'cobble2', 'small3', 'small2', 'mid2']
raw = open(os.environ['ART'] + '/rocks.bin', 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n]); at = 4 + n; ROCK = {}
def take(k):
    global at; s = raw[at:at + k]; at += (k + 3) & ~3; return s
for q in head['groups']:
    c = q['corners']; p = np.frombuffer(take(c * 6), np.int16).reshape(-1, 3) / 32767 * q['size']; take(c * 4); nr = np.frombuffer(take(c * 3), np.int8).reshape(-1, 3) / 127
    if q['bright']: take(c * 3)
    if q['tone']: take(c * 3)
    ix = [np.frombuffer(take(r * 2), np.uint16).reshape(-1, 3) for pa in q['parts'] for r in pa['runs']]; lo, hi = p.min(0), p.max(0); ROCK[q['name']] = ((p - (lo + hi) / 2) / (hi - lo), nr, ix[0])
def turned(t): (sx, sy, sz), (cx, cy, cz) = np.sin(t), np.cos(t); return A([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ A([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ A([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
tree_of = lambda P, F: BVHTree.FromPolygons(np.asarray(P).tolist(), [tuple(int(k) for k in f) for f in F])
def sphere(n, flat=False): q = np.arange(n); z = np.sqrt(1 - (q + .5) / n) if not flat else 1 - (q + .5) / n * 2; return np.stack([np.sqrt(1 - z * z) * np.cos(q * 2.39996), np.sqrt(1 - z * z) * np.sin(q * 2.39996), z], 1)

# ---- the ring: as many stones as it takes, no two alike, the long way round; each goes round till it just touches the one before
r = np.random.default_rng(11); INNER = .405
PICK = [(1, .30, .22, .23), (4, .22, .17, .20), (3, .33, .19, .22), (7, .24, .24, .21), (2, .21, .16, .19), (8, .31, .24, .25), (6, .26, .17, .22), (5, .19, .15, .18), (0, .34, .21, .24), (7, .22, .18, .19), (4, .26, .20, .22), (1, .25, .16, .20), (6, .23, .21, .20)]
ROWS = [dict(i=i, size=A([w, h, d]) * r.uniform(.94, 1.06, 3), flip=r.integers(2) * np.pi + r.uniform(-.2, .2), lean=r.uniform(-.14, .14, 2), sunk=r.uniform(.2, .34), out=r.uniform(-.012, .022)) for i, w, h, d in PICK]
def put(s, a, k):
    sz = s['size'] * [k, 1, 1]; t = A([s['lean'][0], np.pi / 2 - a + s['flip'], s['lean'][1]]); R = turned(t); P = (R @ (ROCK[LAID[s['i']]][0] * sz).T).T; rad = INNER + s['out'] + s['size'][2] / 2
    o = A([np.cos(a) * rad, 0, np.sin(a) * rad]); o[1] = -P[:, 1].min() - s['sunk'] * sz[1]; return P + o, o, sz, t
def around(k):
    a, out = 0., []
    for j, s in enumerate(ROWS):
        if j:
            a += .18; before = out[-1][4]
            while True:
                W = put(s, a, k); tr = tree_of(W[0], ROCK[LAID[s['i']]][2])
                if not tr.overlap(before): break
                a += .012
        else: W = put(s, a, k); tr = tree_of(W[0], ROCK[LAID[s['i']]][2])
        out.append((*W, tr, a))
    first = out[0][4]; b = 0.                # how far the first one would have to go on round to touch the last
    while b < 2 and not tree_of(put(ROWS[0], 2 * np.pi + .6 - b, k)[0], ROCK[LAID[ROWS[0]['i']]][2]).overlap(out[-1][4]): b += .012
    return out, .6 - b                        # > 0: they overrun by so much
lo_, hi_ = .6, 1.5
for _ in range(9):
    k = (lo_ + hi_) / 2; out, over = around(k); lo_, hi_ = (lo_, k) if over > -.03 else (k, hi_)
k = lo_; ring, over = around(k); print('INFO ring', len(ring), 'stones, drawn', round(k, 3), 'times as long, left over', round(-over, 3))
Vs = [s[0] for s in ring]; Fs, m = [], 0
for s, row in zip(ring, ROWS): Fs.append(ROCK[LAID[row['i']]][2] + m); m += len(s[0])
V, F = np.vstack(Vs), np.vstack(Fs); gr = A([[-3, 0, -3], [3, 0, -3], [3, 0, 3], [-3, 0, 3]]); WITH = tree_of(np.vstack([V, gr]), F.tolist() + [(m, m + 3, m + 2, m + 1)]); ONLY = tree_of(V, F)
def open_to(tree, p, n, D, reach):
    t = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t); u = np.cross(n, t); s = 0
    for d in D: h = tree.ray_cast(Vector(p + n * .005), Vector(t * d[0] + u * d[1] + n * d[2]), reach)[3]; s += 0 if h is None else 1 - h / reach
    return 1 - s / len(D)
D24, D40, stones = sphere(24), sphere(40), []
for s, row in zip(ring, ROWS):
    N = (turned(s[3]) @ (ROCK[LAID[row['i']]][1] / s[2]).T).T; N /= np.linalg.norm(N, axis=1)[:, None]; some = np.arange(0, len(N), max(1, len(N) // 160)); lit = A([max(.1, 1 - 1.15 * (1 - open_to(WITH, s[0][j], N[j], D24, .35))) for j in some]); N, low = N[some], s[0][some, 1] < 0
    lit = np.where(low, .4, lit); w = np.concatenate([np.clip(N, 0, 1) ** 2, np.clip(-N, 0, 1) ** 2], 1); six = np.clip(np.linalg.solve(w.T @ w + .08 * np.eye(6), w.T @ lit + .08 * lit.mean()), .12, 1)
    stones.append(dict(stone=row['i'], at=np.round(s[1], 3).tolist(), size=np.round(s[2], 3).tolist(), turn=np.round(s[3], 3).tolist(), light=np.round(six, 2).tolist(), tone=int(r.integers(5))))
# The ground round it: how much of the fire's light gets there over the stones and between them (the fire is a body of flame, wide and tall, so it's soft), and how much of the sky's.
NA, RAD = 64, [.40, .48, .56, .64, .72, .82, .95, 1.1, 1.3, 1.55]; u = np.random.default_rng(3); FIRE = [A([.24 * np.sqrt(a) * np.cos(b), .07 + .62 * c ** 1.3, .24 * np.sqrt(a) * np.sin(b)]) for a, b, c in zip(u.random(40), u.random(40) * 6.283, (np.arange(40) + .5) / 40)]; fire, sky = [], []
for R_ in RAD:
    for j in range(NA):
        a = j / NA * 6.2832; p = A([np.cos(a) * R_, .003, np.sin(a) * R_]); inside = (ONLY.ray_cast(Vector(p), Vector((0, 1, 0)))[0] is not None) * 1.
        s = w_ = 0
        for q in FIRE: d = q - p; l = np.linalg.norm(d); g_ = d[1] / l / (l * l); w_ += g_; s += g_ * (ONLY.ray_cast(Vector(p), Vector(d / l), l)[0] is None)
        fire.append(0 if inside else s / w_); sky.append(.15 if inside else open_to(ONLY, p, A([0, 1, 0]), D40, .5))
fire, sky = A(fire).reshape(len(RAD), NA), A(sky).reshape(len(RAD), NA); print('INFO fire light by distance', dict(zip(RAD, np.round(fire.mean(1), 2).tolist())), 'sky', np.round(sky.mean(1), 2).tolist())
os.makedirs(H0 + '/game', exist_ok=True); os.makedirs(H0 + '/work', exist_ok=True); JS = H0 + '/game/firering.json'
json.dump(dict(stones=stones, out=RAD, fire=np.round(fire * 99).astype(int).ravel().tolist(), sky=np.round(sky * 99).astype(int).ravel().tolist()), open(JS, 'w'), separators=(',', ':'))

# ---- ash and coals. Colours aren't colours: red is how hot it is, green how much ash lies on it, blue tells one from the next; its place on the picture is its own surface, in metres.
Q = np.random.default_rng(5); bed = lambda x, z: .046 * np.clip(1 - (x * x + z * z) / .25, 0, 1) + .006 * np.sin(x * 23 + 1) * np.sin(z * 19 + 2); CELL, HALF = .005, .42; G = int(2 * HALF / CELL); cen = (np.arange(G) + .5) * CELL - HALF; X, Z = np.meshgrid(cen, cen, indexing='ij'); top = bed(X, Z); lumps = []
def lump(s):
    """A piece of burnt wood: it breaks along its grain and square across it, so it's blocky, longer one way, its corners worn."""
    c = Q.uniform(.55, 1, (8, 3)) * A([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]); cut = Q.normal(size=(5, 3)); P = np.vstack([c, cut / np.linalg.norm(cut, axis=1)[:, None] * 1.02]) * s * A([1.5, .85, 1.0]) * Q.uniform(.8, 1.2, 3); h = ConvexHull(P); u_ = np.unique(h.simplices); at = np.full(len(P), -1); at[u_] = range(len(u_)); f = at[h.simplices]; P = P[u_]
    nn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); f = np.where(((nn * P[f].mean(1)).sum(1) > 0)[:, None], f, f[:, ::-1]); return P, f
for i in range(128):
    far = .36 * np.sqrt((i % 64 + .5) / 64) * (1 if i < 64 else .72); a = i * 2.39996 + .3; s = (.010 + .026 * Q.random() ** 1.5) * (1.1 - .8 * far); P, f = lump(s); R = turned(A([Q.uniform(-.5, .5), Q.uniform(0, 6.28), Q.uniform(-.5, .5)])); local = P.copy(); P = (R @ P.T).T + [np.cos(a) * far, 0, np.sin(a) * far]
    tr = tree_of(P, f); lo, hi = [np.clip(((fn(P[:, [0, 2]], 0) + HALF) / CELL).astype(int), 0, G - 1) for fn in (np.min, np.max)]; I, J = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1), indexing='ij'); IJ = np.stack([I.ravel(), J.ravel()], 1)
    un = A([(lambda h: np.nan if h is None else h.y)(tr.ray_cast(Vector((cen[x], -1, cen[z])), Vector((0, 1, 0)))[0]) for x, z in IJ]); ok = np.isfinite(un); drop = np.sort((un - top[IJ[:, 0], IJ[:, 1]])[ok]); drop = drop[len(drop) // 7]; P[:, 1] -= drop; over_ = A([(lambda h: np.nan if h is None else h.y)(tr.ray_cast(Vector((cen[x], 2, cen[z])), Vector((0, -1, 0)))[0]) for x, z in IJ]) - drop * 0
    hi_y = np.where(np.isfinite(over_), over_ - drop, -1); top[IJ[:, 0], IJ[:, 1]] = np.maximum(top[IJ[:, 0], IJ[:, 1]], hi_y); lumps.append((P, f, local, Q.random(), far))
V = np.vstack([l[0] for l in lumps]); F = []; m = 0
for P, f, *_ in lumps: F.append(f + m); m += len(P)
F = np.vstack(F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.linalg.norm(N, axis=1)[:, None]
g2 = np.stack([X[::6, ::6].ravel(), bed(X, Z)[::6, ::6].ravel(), Z[::6, ::6].ravel()], 1); w = X[::6, ::6].shape[0]; gf = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(w - 1) for j in range(w - 1)]; ALL = tree_of(np.vstack([V, g2]), F.tolist() + [tuple(v + len(V) for v in q_) for q_ in gf])
far = np.hypot(V[:, 0], V[:, 2]); up = A([open_to(ALL, V[i], N[i], D24, .09) for i in range(len(V))]); own = np.repeat([l[3] for l in lumps], [len(l[0]) for l in lumps]); heat = np.clip((1.25 - 1.0 * up) * np.clip(1.5 - far / .25, .06, 1) + .35 * (own - .5), 0, 1); ash = np.clip(N[:, 1] * .55 + .45 * up + .5 * (own - .5), 0, 1)
coals = dict(V=V, F=F, N=N, T=np.vstack([l[2][:, [0, 1]] + l[2][:, [2, 2]] * [.3, .8] + l[3] * 3 for l in lumps]), C=np.stack([heat, ash, own], 1)); print('INFO coals', len(lumps), 'triangles', len(F), 'high', round(V[:, 1].max(), 3))
# ---- two logs burnt through: checked along and across like an alligator's back, hollowed and split, thin at the end that lay in the fire (the top: +y), each 0.47 m long.
def brand(seed, na=18, nl=20):
    q = np.random.default_rng(seed); ph = q.uniform(0, 6.28, 8); P, T, C, F = [], [], [], []
    for j in range(nl + 1):
        t = j / nl; y = -.235 + .47 * t; thin = 1 - .5 * np.clip((t - .45) / .55, 0, 1) ** 1.4; c = A([.014 * np.sin(t * 2.6 + ph[0]), 0, .010 * np.sin(t * 3.4 + ph[1])])
        for i in range(na + 1):
            a = i % na / na * 6.2832; rr = .052 * thin * (1 + .09 * np.sin(a * 2 + ph[2] + t * 1.2) + .05 * np.sin(a * 5 + ph[3] + t * 5) + .03 * np.sin(a * 9 - t * 13 + ph[4])); split = np.exp(-((np.angle(np.exp(1j * (a - ph[5] - .5 * np.sin(t * 4)))) / .16) ** 2)) * np.clip((t - .2) * 3, 0, 1); rr *= 1 - .34 * split
            bite = np.clip(np.sin(a * 1.5 + ph[6]) * np.sin(t * 9 + ph[7]) - .55, 0, 1) * np.clip(t * 2 - .3, 0, 1); rr *= 1 - .55 * bite; jag = .02 * np.sin(a * 4 + ph[0]) * (j == nl) + .012 * np.sin(a * 3 + ph[1]) * (j == 0)
            P.append(c + [np.cos(a) * rr, y + jag, np.sin(a) * rr]); T.append([i / na * .33, t * .47 + seed]); C.append([np.clip(.04 + .8 * t ** 1.6 + .6 * split * t + .35 * bite, 0, 1), np.clip(.35 + .4 * np.sin(a + ph[3]) + .25 * np.sin(a * 3 + t * 7), 0, 1), q.random() * .1 + .5])
    w = na + 1
    for j in range(nl):
        for i in range(na): a_, b_ = j * w + i, (j + 1) * w + i; F += [(a_, b_, a_ + 1), (a_ + 1, b_, b_ + 1)]
    for e, j in ((0, 0), (1, nl)):
        m = len(P); P.append(np.mean(P[j * w:j * w + na], 0) + [0, (.016 if e else -.004), 0]); T.append([.1, .2 + seed]); C.append([1, .2, .5] if e else [.05, .3, .5]); k = len(P)
        for i in range(na): P.append(P[j * w + i]); T.append([.1 + P[j * w + i][0], .2 + seed + P[j * w + i][2]]); C.append([.9, .3, .5] if e else [.05, .4, .5])
        for i in range(na): F.append((m, k + (i + 1) % na, k + i) if e else (m, k + i, k + (i + 1) % na))
    P, F = A(P), np.array(F); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); key = np.round(P, 5); _, ix = np.unique(key[:w * (nl + 1)], axis=0, return_inverse=True); N = np.zeros_like(P); [np.add.at(N, F[:, k], fn) for k in range(3)]; s_ = np.zeros((ix.max() + 1, 3)); np.add.at(s_, ix.ravel(), N[:w * (nl + 1)]); N[:w * (nl + 1)] = s_[ix.ravel()]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    if (N[:w * nl] * (P[:w * nl] * [1, 0, 1])).sum() < 0: F, N = F[:, ::-1], -N
    return dict(V=P, F=F, N=N, T=A(T), C=A(C))
# ---- its bed: ash heaped in the middle, thinner toward the stones and in under them
nr_, na_ = 9, 36; P, C = [[0, float(bed(0, 0)), 0]], [[0, 1, 0]]; F = []
for j in range(1, nr_ + 1):
    for i in range(na_): a = (i + .5 * (j % 2)) / na_ * 6.2832; d = .53 * (j / nr_) ** .8; x, z = np.cos(a) * d, np.sin(a) * d; P.append([x, float(bed(x, z)) + .004 * Q.normal() * (j < nr_) - .012 * (j == nr_), z]); C.append([d / .53, 1, 0])
for i in range(na_): F.append((0, 1 + (i + 1) % na_, 1 + i))
for j in range(1, nr_):
    for i in range(na_):
        a_, b_, c_, d_ = [1 + (jj - 1) * na_ + ii % na_ for jj, ii in ((j, i), (j, i + 1), (j + 1, i), (j + 1, i + 1))]; F += [(a_, b_, c_ if j % 2 == 0 else d_), (c_, a_, d_) if j % 2 else (c_, b_, d_)]
P, F = A(P), np.array(F); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = np.where((fn[:, 1] > 0)[:, None], F, F[:, ::-1]); fn = np.abs(fn[:, 1:2]) / fn[:, 1:2] * fn; N = np.zeros_like(P); [np.add.at(N, F[:, k], fn) for k in range(3)]; N /= np.linalg.norm(N, axis=1)[:, None]
parts = dict(coals=coals, brand1=brand(1), brand2=brand(2), ashbed=dict(V=P, F=F, N=N, T=P[:, [0, 2]], C=A(C)))
np.savez(H0 + '/work/firebed.npz', **{f'{k}_{j}': v for k, p in parts.items() for j, v in p.items()}); print('INFO triangles', {k: len(p['F']) for k, p in parts.items()}, 'ring', sum(len(ROCK[LAID[s['i']]][2]) for s in ROWS), os.path.getsize(JS), 'bytes', round(time.time() - T0, 1)); print('DONE')
