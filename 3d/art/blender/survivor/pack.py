"""The pack sewn from the cloth pack_cloth.py folded: cut down to few triangles, strapped and buckled, and painted on the flat cloth, thread by thread, with the relief of every fold, seam and stitch read off the fine shape.
It goes in the old pack's place on the packed survivor, after straps.py and before ../../beard.py.

    python art/blender/survivor/pack.py pack.npz [where to write]            needs the meshoptimizer package for node in the folder it's run from"""
import json, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy, numpy as np
from PIL import Image, ImageDraw; from scipy.interpolate import LinearNDInterpolator; from scipy.ndimage import binary_dilation; from scipy.spatial import cKDTree, Delaunay
from gloves import simpler, packed; from anatomy import noise, smooth_noise, rgb; from mathutils.bvhtree import BVHTree; from mathutils import Vector
A = np.array; ART = os.path.join(HERE, '../../../src/art/'); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
C = np.load(sys.argv[1]); out = sys.argv[2] if len(sys.argv) > 2 else ART; L = float(C['L']); SEAM = C['SEAM'] - np.where(C['SEAM'] > L / 2, L, 0); X = 2048
# ---- what's there
B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); pad = lambda k: k + 3 & ~3
if not head.get('strapped'): sys.exit('run straps.py first')
if head.get('packed'): sys.exit('already has it')
G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}; KEYS = (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4))
for k, ty, w in KEYS: s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G.get('morphs', []): k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; num = {p['name']: i for i, p in enumerate(G['parts'])}; P = col['P'] / 32767 * G['size']; PACK = head['bones'].index('pack')
# ---- the fine cloth, each piece with its place on the flat (metres)
def norms(v, t): n = np.zeros_like(v); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); [np.add.at(n, t[:, k], f) for k in range(3)]; return unit(n)
def smooth(v, q, many, k=.5, who=None):
    """Takes the crackle out of it, and leaves the folds: to and fro, so that it doesn't shrink."""
    e = np.concatenate([q[:, [i, (i + 1) % 4]] for i in range(4)]); e = np.unique(np.sort(e, 1), axis=0); d = np.bincount(e.ravel(), minlength=len(v)); w = np.ones(len(v)) if who is None else who
    for _ in range(many):
        for a in (k, -k * 1.02): s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); v = v + (s / d[:, None] - v) * (a * w)[:, None]
    return v
def rough(v, q): f = unit(np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])); s = np.zeros((len(v), 3)); [np.add.at(s, q[:, k], f) for k in range(4)]; d = np.bincount(q.ravel(), minlength=len(v)); r = 1 - np.linalg.norm(s, axis=1) / np.maximum(d, 1); return r
H = {}
for name in ('bag', 'front', 'sideR', 'lid', 'flap', 'flapR'):
    v, q = C[name + '_v'], C[name + '_q'].astype(int); v = smooth(v, q, 3)
    for _ in range(6): w = step(.05, .2, rough(v, q)); w = np.maximum(w, np.bincount(q.ravel(), np.repeat(w[q].max(1), 4), len(v)) / 4); v = smooth(v, q, 3, .5, np.clip(w, 0, 1))
    H[name] = [v, q, C[name + '_uv'].copy(), C[name + '_m'].copy()]
# The top of the bag goes in under the lid.
v = H['bag'][0]; k = step(1.43, 1.452, v[:, 1]); cen = A([0, 0, .262]); v[:, [0, 2]] = v[:, [0, 2]] * (1 - .09 * k)[:, None] + cen[[0, 2]] * (.09 * k)[:, None]
# What's in it doesn't press out at your back: that side lies flat against you.
lie = np.interp(v[:, 1], [.990, .998, 1.03, 1.10, 1.20, 1.32, 1.40, 1.44, 1.468, 1.482], [.150, .138, .127, .124, .128, .132, .137, .143, .155, .175]) + .003; over_ = v[:, 2] - lie; v[:, 2] = lie + np.where(over_ < .012, .012 * np.exp(np.clip(over_ - .012, -1, 0) / .012), over_)
# Carried for weeks, it's no box: full and round low down, its bottom drawn in under it with the corners hanging, a little to one side, and the lid askew over what's been stuffed in last.
from scipy.interpolate import PchipInterpolator
BELLY = PchipInterpolator([.955, .975, .988, 1.005, 1.03, 1.07, 1.12, 1.20, 1.30, 1.42, 1.60], [.74, .80, .86, .925, .99, 1.045, 1.065, 1.05, 1.015, 1., 1.])
def sag(p):
    x, y, z = p.T; tied = np.exp(-((y - 1.34) / .034) ** 2); b = BELLY(y) * (1 - .022 * tied);          # (the strap that holds the axe draws it in)
    at_back = .128; deep = np.clip((z - at_back) / .25, 0, 1.2); q = np.stack([x * b, y, at_back + (z - at_back) * np.where(z > at_back, b, 1)], 1); low = step(1.13, .985, y)
    q[:, 1] -= .017 * low * (x / .158) ** 2 * deep - .004 * low; q[:, 1] += (.040 * x + .003 * np.sin(z * 24)) * step(1.395, 1.46, y); q[:, 0] += (.006 * np.sin((y - 1.0) * 11) + .004 * np.sin(z * 20 + y * 9)) * step(1.47, 1.30, y) * step(.14, .22, z) * (1 - tied); q[:, 2] += .005 * np.sin(x * 21 + y * 14 + 1) * step(.25, .36, z) * step(1.44, 1.30, y); return q
was_ = H['bag'][0].copy()
for k_ in H: H[k_][0] = sag(H[k_][0])
tri = lambda q: np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
# ---- charts: each a piece of cloth on the flat, with the fine shape over it
CH = []                                                              # name, kind, corners, triangles (fine), place on the flat (metres), how large it's painted, which part
def chart(name, v, t, uv, kind, scale=1., part='pack'): use, t2 = np.unique(t, return_inverse=True); t2 = t2.reshape(-1, 3); CH.append(dict(name=name, v=v[use], t=t2, uv=uv[use], kind=kind, scale=scale, part=part, use=use)); return CH[-1]
v, q, uv, _ = H['bag']; u = uv[:, 0]; M = np.flatnonzero(uv[:, 1] > 0)[0]; col_ = np.arange(len(v)) % M; t = tri(q); tc = col_[t]; wrap = (tc.max(1) - tc.min(1)) > M / 2
fc = np.where(wrap[:, None] & (tc < 2), tc + M, tc); mid = fc.mean(1) / M * L; mid = np.where(mid > L / 2, mid - L, mid); far = np.abs(mid) > np.abs(SEAM).max(); y = was_[t][:, :, 1].mean(1)
hid = np.zeros(len(t), bool); m3 = was_[t].mean(1)                                     # behind a pocket: not there
hid |= (np.abs(m3[:, 0]) < .088) & (y > 1.046) & (y < 1.188) & (m3[:, 2] > .3); hid |= (np.abs(m3[:, 2] - .258) < .045) & (y > 1.046) & (y < 1.19) & (np.abs(m3[:, 0]) > .1); hid |= y > 1.462
nv = norms(v, t)
for name, s, sc in (('bag', ~far & ~hid, 1.), ('back', far & ~hid, .35)):
    f = t[s].copy(); ids = f.ravel(); un = fc[s].ravel() / M * L; un = np.where(np.repeat(mid[s], 3) < 0, np.where(un > L / 2, un - L, un), un); un = np.where((np.repeat(mid[s], 3) > 0) & (un < -L / 4), un + L, un)
    key, inv = np.unique(np.c_[ids, np.round(un * 1e5).astype(int)], axis=0, return_inverse=True); inv = inv.ravel(); uv2 = np.c_[key[:, 1] / 1e5, uv[key[:, 0], 1]]
    if name == 'back': uv2[:, 0] = np.where(uv2[:, 0] < 0, uv2[:, 0] + L, uv2[:, 0])
    d = chart(name, v[key[:, 0]], inv.reshape(-1, 3), uv2, 'bag', sc); d['n'] = nv[key[:, 0]][d['use']]
# Its bottom: what's in it presses that out a little. You see it whenever you bend.
b0 = np.flatnonzero(uv[:, 1] == 0); r = v[b0]; o = r.mean(0); k = len(b0); i = np.arange(k); j = (i + 1) % k; rings = (1., .93, .84, .7, .5, .25); rv = np.concatenate([o + (r - o) * z - [0, .011 * (1 - z ** 4) + .003 * (z < 1), 0] for z in rings] + [[o - [0, .014, 0]]]); m = len(rings) - 1
f = np.concatenate([np.r_[np.c_[a_ * k + i, (a_ + 1) * k + i, a_ * k + j], np.c_[a_ * k + j, (a_ + 1) * k + i, (a_ + 1) * k + j]] for a_ in range(m)] + [np.c_[m * k + i, np.full(k, (m + 1) * k), m * k + j]]); fn = norms(rv, f); f = f[:, ::-1] if fn[-1, 1] > 0 else f; fn = norms(rv, f); edge_ = unit(nv[b0] + fn[:k]); fn[:k] = edge_; d = chart('foot', rv, f, rv[:, [0, 2]] - o[[0, 2]], 'foot', .8); d['n'] = fn[d['use']]; d['ring'] = r[:, [0, 2]] - o[[0, 2]]
for d in CH[:2]: z = cKDTree(r).query(d['v']); s_ = z[0] < 1e-6; d['n'][s_] = edge_[z[1][s_]]
def piece(name, kind, src, part='pack', face=1., strip=1.):
    """A pocket or the lid: its face, and the strip round it, which opens where it's least seen."""
    v, q, uv, R = H[src]; t = tri(q); nr = norms(v, t); top = (R[t] <= 0).all(1); d = chart(name, v, t[top], uv, kind, face, part); d['n'] = nr[d['use']]
    s = t[~top]; m = int((R == R.max()).sum()); g = int(R.max()); n0 = len(v) - m * g; rim = np.zeros((g + 1, m), int); rim[1:] = n0 + np.arange(m * g).reshape(g, m); first = q[~(R[q] <= 0).all(1)]; link = {}
    for a in first:
        lo = [i for i in a if R[i] <= 0]; hi = [i for i in a if R[i] == 1]
        if len(lo) == 2 and len(hi) == 2: k = list(a); [link.__setitem__(k[(k.index(h) + o) % 4], h) for h in hi for o in (1, 3) if R[k[(k.index(h) + o) % 4]] <= 0]
    back = {h: l for l, h in link.items()}; rim[0] = [back[h] for h in rim[1]]; grid = np.c_[rim, rim[:, :1]]; wide = m + 1; l = uv[rim[1], 0]; gap = np.linalg.norm(v[rim[1, 0]] - v[rim[1, -1]]); al = np.r_[l, l[-1] + gap]; deep = uv[rim[1:, 0], 1]; dd = np.r_[0, deep]
    gv, gn = v[grid], nr[grid]
    if src == 'lid':                                                 # its hem is turned in
        e, en = gv[-1], gn[-1]; upv = unit(gv[-3] - e); more = [(.0012, -.0016), (.0036, -.0006), (.0042, .012)]; gv = np.concatenate([gv, [e - en * a + upv * b_ for a, b_ in more]]); gn = np.concatenate([gn, [unit(-upv), unit(-upv - en), -en]]); dd = np.r_[dd, dd[-1] + A([.002, .0045, .016])]
    rows = len(gv); uvg = np.stack([np.tile(al, rows), np.repeat(dd, wide)], 1); i = np.arange(rows * wide).reshape(rows, wide); a, b_, c_, e_ = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); f = np.r_[np.c_[a, c_, b_], np.c_[a, e_, c_]]
    gv, gn = gv.reshape(-1, 3), gn.reshape(-1, 3); fn = np.cross(gv[f[:, 1]] - gv[f[:, 0]], gv[f[:, 2]] - gv[f[:, 0]])
    if (fn * gn[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    w = chart(name + '-strip', gv, f, uvg, kind + '-strip', strip, part); w['n'] = gn
def flap(name, src):
    v, q, uv, R = H[src]; t = tri(q); nr = norms(v, t); nx = next(k for k in range(2, len(v)) if uv[k, 0] < uv[k - 1, 0]); ny = len(v) // nx; out_ = A([1., 0, 0]) if 'R' in src else A([0, 0, 1.])
    if (nr @ out_).sum() < 0: t = t[:, ::-1]; nr = -nr
    i = np.arange(len(v)).reshape(ny, nx); e = np.r_[i[:, 0], i[-1, 1:-1], i[::-1, -1]]; inn = np.r_[i[:, 2], i[-3, 1:-1], i[::-1, -3]]; m = len(e); away = unit(v[inn] - v[e]); af = unit(uv[inn] - uv[e]); ad = [(.0010, -.0014, .0017), (.0032, -.0006, .004), (.0036, .010, .0145)]
    V = [v]; N = [nr]; U = [uv]; F = [t]; last = e; k = len(v)
    for a, b_, fl in ad:
        V.append(v[e] - nr[e] * a + away * b_); N.append(unit(-away) if a < .002 else unit(-away - nr[e]) if a < .0035 else -nr[e]); U.append(uv[e] - af * fl); new = k + np.arange(m); x, y_ = last[:-1], last[1:]; F.append(np.r_[np.c_[x, new[:-1], y_], np.c_[y_, new[:-1], new[1:]]]); last = new; k += m
    V, N, U, F = map(np.concatenate, (V, N, U, F)); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); new = np.arange(len(F)) >= len(t)
    if (fn[new] * N[F[new, 0]]).sum() < 0: F[new] = F[new][:, ::-1]
    d = chart(name, V, F, U, 'flap'); d['n'] = N; d['half'] = np.abs(uv[:, 0]).max(); d['long'] = uv[:, 1].max()
piece('front', 'pocket', 'front'); piece('side', 'pocket', 'sideR', face=.95, strip=.8); flap('flap', 'flap'); flap('sideflap', 'flapR'); piece('lid', 'lid', 'lid', 'lid')
# ---- straps of leather, laid over all that
ALL = [(d['v'], d['t']) for d in CH] + [(CH[i]['v'] * [-1, 1, 1], CH[i]['t'][:, ::-1]) for i in range(len(CH)) if CH[i]['name'].startswith('side')]; off = np.cumsum([0] + [len(v) for v, _ in ALL]); AV = np.concatenate([v for v, _ in ALL]); AF = np.concatenate([t + o for (_, t), o in zip(ALL, off)])
TREE = BVHTree.FromPolygons([tuple(p) for p in AV], [tuple(map(int, f)) for f in AF]); ROLL = A([0, 1.5615, .274]); RR = .0725
S = dict(v=[], f=[], uv=[], n=[], kind=[])
def put(v, f, uv, n, kind): k = sum(len(x) for x in S['v']); S['v'].append(v); S['f'].append(A(f) + k); S['uv'].append(uv); S['n'].append(n); S['kind'].append(np.full(len(v), kind))
def sweep(mid, N, wide, thick, kind, s0=0., tip=0., flat=0.):
    """A strap along `mid`, `N` outward; `tip`: how long its point is."""
    T = unit(np.gradient(mid, axis=0)); N = unit(N - (N * T).sum(1)[:, None] * T); W = np.cross(T, N); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]; half = np.full(len(mid), wide / 2)
    if tip: half = np.where(s > s[-1] - tip, wide / 2 * np.sqrt(np.clip(1 - ((s - s[-1] + tip) / tip) ** 2, .03, 1)), half)
    pr = A([(-1, -.0008), (-.93, 1), (.93, 1), (1, -.0008)]); v = []; n = []; uv = []
    for a, h in pr: hh = thick if h == 1 else -.001; v.append(mid + W * (half * a)[:, None] + N * hh); n.append(unit(N * (1. if h == 1 else .35) + W * (np.sign(a) * (.25 if h == 1 else 1.)))); uv.append(np.stack([s + s0, half * a * (1 if h == 1 else 1.18)], 1))
    k = len(mid); v, n, uv = (np.stack(x, 1).reshape(-1, x[0].shape[1]) for x in (v, n, uv)); f = [q for y in range(k - 1) for x in range(3) for q in ((y * 4 + x, y * 4 + x + 1, (y + 1) * 4 + x), (y * 4 + x + 1, (y + 1) * 4 + x + 1, (y + 1) * 4 + x))]; f = A(f)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); f = f[:, ::-1] if (fn * n[f[:, 0]]).sum() < 0 else f
    put(v, f, uv, n, kind); return mid, N, T
def over(pts, m, D, tight=3):
    """A path over the cloth: `pts` are seen from along `-D`; drawn tight, so it goes straight over what's hollow."""
    p = A(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; x = np.linspace(0, s[-1], m); p = np.stack([np.interp(x, s, p[:, k]) for k in range(3)], 1); D = np.broadcast_to(unit(A(D, float)), (m, 3)) if np.ndim(D) == 1 else unit(D); h = []; side = unit(np.cross(D, unit(np.gradient(p, axis=0))))
    for a, d, w in zip(p, D, side):
        hits = [TREE.ray_cast(Vector(a + w * o + d * .1), Vector(-d), .25)[0] for o in (-.009, 0, .009)]; hits = [(A(i) - a) @ d for i in hits if i is not None]; h.append(max(hits) if hits else np.nan)
    h = A(h); ok = ~np.isnan(h); h = np.interp(np.arange(m), np.flatnonzero(ok), h[ok]); raw = h.copy()
    for _ in range(tight): g = np.convolve(np.r_[h[0], h, h[-1]], [.25, .5, .25], 'valid'); h = np.maximum(g, raw)
    for _ in range(2): h = np.convolve(np.r_[h[0], h, h[-1]], [.25, .5, .25], 'valid')
    return p + D * (h + .0006)[:, None], D
BK = []
def buckle(o, T, N, w, l=.021, r=.0017):
    """A square wire frame, a little round at its corners, with its prong."""
    T = unit(T - (T @ N) * N); W = np.cross(T, N); hw, hl = w / 2, l / 2; c_ = .0035; ring = A([(-hw, -hl + c_), (-hw + c_, -hl), (hw - c_, -hl), (hw, -hl + c_), (hw, hl - c_), (hw - c_, hl), (-hw + c_, hl), (-hw, hl - c_)]); v = []; n = []
    for i in range(8):
        cen = o + W * ring[i, 0] + T * ring[i, 1] + N * r * .9; outw = unit(ring[i] - np.clip(ring[i], [-hw + c_, -hl + c_], [hw - c_, hl - c_])); q = W * outw[0] + T * outw[1]
        for a in (45, 135, 225, 315): dd = q * np.cos(np.radians(a)) + N * np.sin(np.radians(a)); v.append(cen + dd * r * 1.25); n.append(dd)
    f = [t for i in range(8) for k in range(4) for t in ((i * 4 + k, (i + 1) % 8 * 4 + k, i * 4 + (k + 1) % 4), (i * 4 + (k + 1) % 4, (i + 1) % 8 * 4 + k, (i + 1) % 8 * 4 + (k + 1) % 4))]; v, n, f = A(v), A(n), A(f)
    e = [(-hl, .0014), (0, .0042), (hl + .001, .0036)]; b = len(v); pv = []; pn = []
    for s, h in e: pv += [o + T * s + N * h + W * x for x in (-.0012, .0012)]; pn += [unit(N - W * .6), unit(N + W * .6)]
    v, n, f = np.r_[v, pv], np.r_[n, pn], np.r_[f, [(b, b + 1, b + 2), (b + 1, b + 3, b + 2), (b + 2, b + 3, b + 4), (b + 3, b + 5, b + 4)]]; fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); bad = (fn * n[f].mean(1)).sum(1) < 0; f[bad] = f[bad][:, ::-1]; BK.append((v, f, n))
def closing(path, D, at_, wide=.021, keeper=True, lo=None):
    """A strap down over an edge, through a buckle `at_` of the way, its point hanging below; and the piece of leather that holds the buckle, sewn on under it."""
    mid, N = over(path, 26, D); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]; lift = .0042 * step(at_ - .022, at_ - .008, s / 1.); mid = mid + N * lift[:, None]; m, N2, T = sweep(mid, N, wide, .0026, 0, tip=.011); i = np.abs(s - at_).argmin(); mt, mn = m[i], N2[i]; T_ = T[i]
    tab = [mt - T_ * .006 - mn * .001, mt + T_ * (s[-1] - at_ + .012)]; tm, tn = over(tab, 7, D if np.ndim(D) == 1 else D[i]); sweep(tm, tn, wide + .006, .0016, 1); buckle(mt + mn * .0014, T_, mn, wide + .0075)
    k = np.abs(s - at_ - .016).argmin(); kk = m[k]; Tk, Nk = T[k], N2[k]; W = np.cross(Tk, Nk); w2 = wide / 2 + .0015; a = A([-1., -.98, .98, 1.]); h = A([-.004, .0042, .0042, -.004]); v = np.concatenate([[kk + W * (w2 * x) + Nk * y + Tk * z for x, y in zip(a, h)] for z in (-.004, .004)]); n_ = np.concatenate([[unit(Nk * (1 if y > 0 else .2) + W * np.sign(x) * (.3 if y > 0 else 1)) for x, y in zip(a, h)]] * 2); f = A([t for x in range(3) for t in ((x, x + 1, x + 4), (x + 1, x + 5, x + 4))]); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); f = f[:, ::-1] if (fn * n_[f[:, 0]]).sum() < 0 else f
    put(v, f, np.stack([np.repeat([0., .008], 4) + .03, np.tile(a * w2 * .9, 2)], 1), n_, 0)
fz, up = A([0, 0, 1.]), A([0, 1., 0])
for s in (-1, 1):
    x = s * .072; d = [(x, 1.52, .345), (x, 1.505, .378), (x, 1.45, .385), (x, 1.36, .385), (x * .99, 1.292, .385), (x * .985, 1.244, .385)]; m = 26; k = np.linspace(0, 1, m); D = unit(np.outer(step(.30, .05, k), up) + np.outer(step(-.05, .22, k), fz)); closing(d, D, .208)
    closing([(x * .94, 1.214, .41), (x * .94, 1.17, .42), (x * .94, 1.082, .42)], fz, .088, .019)
    sx = A([s, 0, 0.]); closing([(s * .19, 1.220, .258), (s * .195, 1.17, .258), (s * .195, 1.092, .258)], sx, .086, .019)
    # Round the bedroll, and down to the lid at both ends.
    a = np.linspace(-2.15, 2.15, 19); y_ = np.cos(a) * (RR + .0015); z_ = np.sin(a) * (RR + .0015); mid = np.stack([np.full(19, s * .105), ROLL[1] + y_, ROLL[2] + z_], 1); N = np.stack([0 * a, np.cos(a), np.sin(a)], 1); sweep(mid, N, .021, .0024, 0); buckle(mid[13] + N[13] * .003, unit(mid[14] - mid[12]), N[13], .0285)
S = {k: np.concatenate(v) for k, v in S.items()}
# The straps press into the cloth: what's under them gives.
kt = cKDTree(S['v'][S['kind'] == 0])
for d in CH:
    near = kt.query(d['v'])[0]; give = .0022 * step(.016, .004, near) * (d['kind'] in ('bag', 'lid', 'lid-strip', 'flap', 'pocket')); d['v'] = d['v'] - d['n'] * give[:, None] if 'n' in d else d['v']
# ---- how much sky each place sees
rng = np.random.default_rng(3); dirs = unit(rng.normal(size=(40, 3))); AV2 = np.r_[AV, S['v']]; AF2 = np.r_[AF, S['f'] + len(AV)]; a = np.linspace(0, 2 * np.pi, 25)[:-1]; ro = np.stack([np.repeat([-.212, .212], 24), ROLL[1] + RR * np.cos(np.tile(a, 2)), ROLL[2] + RR * np.sin(np.tile(a, 2))], 1); rf = A([t for i in range(24) for t in ((i, (i + 1) % 24, 24 + i), ((i + 1) % 24, 24 + (i + 1) % 24, 24 + i))]); SKY = BVHTree.FromPolygons([tuple(p) for p in np.r_[AV2, ro]], [tuple(map(int, f)) for f in np.r_[AF2, rf + len(AV2)]])
def sky(v, n, far=.07):
    o = np.zeros(len(v))
    for i, (p, m) in enumerate(zip(v, n)):
        d = dirs * np.sign(dirs @ m)[:, None]; w = d @ m; s = 0.; p = Vector(p + m * .0022)
        for q, k in zip(d, w):
            h = SKY.ray_cast(p, Vector(q), far)
            s += k * (1. if h[0] is None else h[3] / far)
        o[i] = s / w.sum()
    return o
for d in CH:
    if 'n' not in d: d['n'] = norms(d['v'], d['t'])
    d['n'] = d['n'] if len(d['n']) == len(d['v']) else d['n'][d['use']]; d['sky'] = sky(d['v'], d['n'])
    e = np.concatenate([d['t'][:, [0, 1]], d['t'][:, [1, 2]], d['t'][:, [2, 0]]]); k = np.bincount(e.ravel(), minlength=len(d['v']))
    for _ in range(4): z = np.zeros(len(k)); np.add.at(z, e[:, 0], d['sky'][e[:, 1]]); np.add.at(z, e[:, 1], d['sky'][e[:, 0]]); d['sky'] = d['sky'] * .5 + z / np.maximum(k, 1) * .5
print('seen', {d['name']: round(float(d['sky'].mean()), 2) for d in CH}, flush=True)
# ---- few triangles: cut down with its place on the flat held
LOW = {}
def lower(d, many, far): return simpler(d['v'], d['ns'], d['uv'] / .3, d['t'], many, far or d['name'] == 'back')
for d in CH:                                                        # the way it faces, without the fine folds: those are in the relief
    e = np.concatenate([d['t'][:, [0, 1]], d['t'][:, [1, 2]], d['t'][:, [2, 0]]]); key = np.unique(np.round(d['v'] / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); d['ns'] = d['n'].copy()
    for _ in range(3): s = np.zeros((key.max() + 1, 3)); [np.add.at(s, key[e[:, i]], d['ns'][e[:, 1 - i]]) for i in (0, 1)]; np.add.at(s, key, d['ns'] * 2); d['ns'] = unit(s)[key]
WANT = dict(bag=(1250, 370, 108), back=(160, 40, 10), foot=(190, 50, 8), front=(260, 72, 24), **{'front-strip': (150, 44, 10), 'side': (150, 42, 16), 'side-strip': (110, 30, 8), 'flap': (230, 56, 26), 'sideflap': (150, 36, 14), 'lid': (330, 90, 34), 'lid-strip': (420, 120, 46)})
for d in CH:
    w = WANT[d['name']]; d['runs'] = [d['t'] if k is None else lower(d, k, i == 2) for i, k in enumerate(w)]; print(d['name'], len(d['t']), '->', [len(r) for r in d['runs']], flush=True)
# ---- places on the picture
sp = S['kind'] == 1; rects = []                                                # leather: one strip for the straps, one for the tabs, and a dab of metal
for name, s in (('strap', ~sp), ('tab', sp)): q = S['uv'][s]; rects.append((name, q[:, 0].min(), q[:, 0].max(), -np.abs(q[:, 1]).max(), np.abs(q[:, 1]).max()))
rects.append(('metal', 0, .012, -.006, .006)); uvs = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]; im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); GONE = ('pack', 'lid', 'packstraps')
bp = G['parts'][num['buckles']]; keepb = P[:, 2] < .2
for p, Ls in zip(G['parts'], lists):
    if p['name'] not in GONE:
        t = Ls[0]; t = t[keepb[t].all(1)] if p['name'] == 'buckles' else t
        for q in t: dr.polygon([tuple(uvs[j] * X) for j in q], fill=1, outline=1)
# (Everything on the picture is laid out afresh, what's there moved as it is or turned by quarters, so that nothing of it is drawn again: half of the picture had come to lie idle.)
pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); Yn = len(nor); HALF_ = X // Yn; lum = lambda q: (q / 255) ** 2.2 @ [.2126, .7152, .0722]; was = {}
for name in ('pack', 'lid', 'buckles'):
    im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1) for q in lists[num[name]][0]]; was[name] = lum(pic[np.array(im) > 0]).mean()
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.signal import fftconvolve
T0 = np.concatenate([(t[keepb[t].all(1)] if p['name'] == 'buckles' else t) for p, Ls in zip(G['parts'], lists) if p['name'] not in GONE for t in Ls[:1]]); live = np.unique(np.concatenate([t.ravel() for p, Ls in zip(G['parts'], lists) if p['name'] not in GONE for t in Ls])); _, lab = connected_components(coo_matrix((np.ones(len(T0) * 2), (np.r_[T0[:, 0], T0[:, 1]], np.r_[T0[:, 1], T0[:, 2]])), shape=(c, c)), False); stray = np.setdiff1d(live, T0); u_ = np.unique(T0); lab[stray] = lab[u_[cKDTree(uvs[u_]).query(uvs[stray])[1]]]; print('corners in no near triangle:', len(stray))
# (The lists for farther off cut across a piece's notches: what they show there has to come along too.)
more = np.concatenate([t for p, Ls in zip(G['parts'], lists) if p['name'] not in GONE for t in Ls[1:]]); T0 = np.r_[T0, more[(lab[more] == lab[more[:, :1]]).all(1)]]; print('cut across pieces far off:', (lab[more] != lab[more[:, :1]]).any(1).sum(), 'of', len(more))
# Pieces that lie over one another on the picture (a left boot and a right one) stay together.
root = {}
def find(i):
    while root.setdefault(i, i) != i: i = root[i]
    return i
ids = np.unique(lab[live]); cells = {}
for i in ids:
    m = Image.new('L', (X, X)); dr = ImageDraw.Draw(m); [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1, outline=1) for q in T0[lab[T0[:, 0]] == i]]; m = np.array(m) > 0; y, x = np.nonzero(m); cells[i] = (m[y.min():y.max() + 1, x.min():x.max() + 1], x.min(), y.min())
whole = np.zeros((X, X), int)
for i in ids:
    m, x, y = cells[i]; w = whole[y:y + m.shape[0], x:x + m.shape[1]]; k = np.bincount(w[m]); k[0] = 0
    for j in np.flatnonzero(k): root[find(i)] = find(int(j) - 1) if k[j] > .3 * min(m.sum(), cells[j - 1][0].sum()) else find(i)
    w[m] = i + 1
groups = {}; [groups.setdefault(find(i), []).append(i) for i in ids]; OLD = []
for g in groups.values():
    x0 = min(cells[i][1] for i in g); y0 = min(cells[i][2] for i in g); x1 = max(cells[i][1] + cells[i][0].shape[1] for i in g); y1 = max(cells[i][2] + cells[i][0].shape[0] for i in g); x0, y0 = (x0 - 6) // 4 * 4, (y0 - 6) // 4 * 4; x1, y1 = -(-(x1 + 6) // 4) * 4, -(-(y1 + 6) // 4) * 4; m = np.zeros((y1 - y0, x1 - x0), bool)
    for i in g: q, x, y = cells[i]; m[y - y0:y - y0 + q.shape[0], x - x0:x - x0 + q.shape[1]] |= q
    OLD.append(dict(ids=g, x=x0, y=y0, m=m))
coarse = lambda m, k: binary_dilation(m, iterations=k).reshape(m.shape[0] // 4, 4, m.shape[1] // 4, 4).any((1, 3)); [o.__setitem__('c', coarse(o['m'], 4)) for o in OLD]; print('pieces there', len(ids), 'in', len(OLD), flush=True)
isl, flat, tr = [], [], []; k = 0
for i, d in enumerate(CH): t = d['runs'][0]; use, t2 = np.unique(t, return_inverse=True); isl.append(np.full(len(use), i)); flat.append(d['uv'][use] * d['scale']); tr.append(t2.reshape(-1, 3) + k); k += len(use)
for j, (name, a0, a1, b0, b1) in enumerate(rects): isl.append(np.full(4, len(CH) + j)); flat.append(A([(a0, b0), (a1, b0), (a1, b1), (a0, b1)]) * (1.15 if name != 'metal' else 1.)); tr.append(A([(0, 1, 2), (0, 2, 3)]) + k); k += 4
isl, flat, tr = map(np.concatenate, (isl, flat, tr)); W4 = X // 4
def masks(scale):
    new = []
    for i in range(isl.max() + 1):
        s = np.flatnonzero(isl == i); q = flat[s] * scale; lo = q.min(0); q = q - lo + 8; w, h = (-(-(np.ceil(q.max(0)).astype(int) + 8) // 4) * 4); im = Image.new('L', (int(w), int(h))); dr = ImageDraw.Draw(im); to = {k: n for n, k in enumerate(s)}; [dr.polygon([tuple(q[to[k]]) for k in t], fill=1, outline=1) for t in tr if isl[t[0]] == i]; new.append(dict(new=i, lo=lo, scale=scale, m=np.array(im) > 0)); new[-1]['c'] = coarse(new[-1]['m'], 4)
    return new
def pack_(things):
    room = np.zeros((W4, W4), np.float32); room[:1] = room[-1:] = 1; room[:, :1] = room[:, -1:] = 1; out_ = []
    for o in sorted(things, key=lambda o: -o['c'].sum() - 40 * max(o['c'].shape)):
        best = None
        for turn in range(4):
            m = np.rot90(o['c'], turn).astype(np.float32); hit = fftconvolve(room, m[::-1, ::-1], 'valid') < .5
            if not hit.any(): continue
            y, x = np.nonzero(hit); touch = fftconvolve(np.pad(room, 1, constant_values=1), np.pad(binary_dilation(np.pad(m > 0, 1)) & ~np.pad(m > 0, 1), 0).astype(np.float32)[::-1, ::-1], 'valid')[y, x]; cost = (y + m.shape[0]) * 1. + x * .15 - .35 * touch; k = cost.argmin()
            if best is None or cost[k] < best[0]: best = (cost[k], turn, y[k], x[k], m)
        if best is None: return None
        _, turn, y, x, m = best; room[y:y + m.shape[0], x:x + m.shape[1]] += m; out_.append((o, turn, y * 4, x * 4))
    return out_
lo_, hi_ = 1200., 1400.; got = None
for _ in range(3):
    k = (lo_ + hi_) / 2; r = pack_(OLD + masks(k)); print('at', round(k), 'dots a metre', 'fits' if r else 'no room', flush=True)
    if r: got, lo_ = r, k
    else: hi_ = k
pic0, nor0 = (np.pad(z, ((k, k), (k, k), (0, 0)), 'edge') for z, k in ((pic, 16), (nor, 16 // HALF_))); pic = np.full_like(pic, 26); nor = np.full_like(nor, 128); nor[..., 2] = 255; spot = np.zeros_like(flat); used = np.zeros((X, X), bool); fresh_uv = uvs * X; 
def turned(p, turn, w, h):
    """Where a place goes when its box, `w` by `h`, is turned as np.rot90 turns a picture."""
    for _ in range(turn): p = np.stack([p[:, 1], w - p[:, 0]], 1); w, h = h, w
    return p
for o, turn, y, x in got:
    h, w = o['m'].shape
    if 'new' in o: s = isl == o['new']; spot[s] = turned(flat[s] * o['scale'] - o['lo'] + 8, turn, w, h) + [x, y]; continue
    m = binary_dilation(o['m'], iterations=5); a = np.rot90(pic0[o['y'] + 16:o['y'] + 16 + h, o['x'] + 16:o['x'] + 16 + w], turn); mt = np.rot90(m, turn); H2, W2 = mt.shape; pic[y:y + H2, x:x + W2][mt] = a[mt]; used[y:y + H2, x:x + W2] |= mt; q = HALF_; a = np.rot90(nor0[(o['y'] + 16) // q:(o['y'] + 16 + h) // q, (o['x'] + 16) // q:(o['x'] + 16 + w) // q], turn).copy(); ax, ay = a[..., 0] - 127.5, -(a[..., 1] - 127.5)
    for _ in range(turn): ax, ay = ay, -ax
    a[..., 0], a[..., 1] = ax + 127.5, -ay + 127.5; ms = mt[::q, ::q]; nor[y // q:(y + H2) // q, x // q:(x + W2) // q][ms] = a[ms]; s = np.isin(lab, o['ids']) & np.isin(np.arange(c), live); fresh_uv[s] = turned(uvs[s] * X - [o['x'], o['y']], turn, w, h) + [x, y]
uvs = fresh_uv / X; col['UV'] = np.round(np.clip((uvs - G['uv'][0]) / (G['uv'][1] - G['uv'][0]), 0, 1) * 65535).astype('<u2')
fits = []
for i in range(isl.max() + 1): s = isl == i; m, *_ = np.linalg.lstsq(np.c_[flat[s], np.ones(s.sum())], spot[s], rcond=None); fits.append(m)
SCALE = np.linalg.norm(fits[0][0]); print('dots a mm', round(SCALE / 1000, 2), flush=True)
SC = [d['scale'] for d in CH] + [1.15, 1.15, 1.]; where = lambda i, uv: np.c_[uv * SC[i], np.ones(len(uv))] @ fits[i] / X
# ---- what's painted: on the flat cloth, in metres
mix = lambda c_, hue, k: c_ + (rgb(hue) - c_) * np.clip(k, 0, 1)[:, None]
def stitch(s, a, at_, every=.0048, wide=.00085): d = np.abs(a - at_); on = step(-.3, .2, np.cos(s * 2 * np.pi / every)); return step(wide, wide * .5, d) * on, step(wide * 2.4, wide * .6, d)
def sewn(c_, h, s, a, at_, line='#8d8263'): t, g = stitch(s, a, at_); c_ = mix(c_, '#211c13', .35 * g); return mix(c_, line, .8 * t), h - .0006 * g + .0005 * t
def canvas(o, u, v):
    """Waxed canvas: pale where it's rubbed, darker in the creases of use, a slub in the thread here and there."""
    m = smooth_noise(o, 9, 3); m2 = smooth_noise(o, 30, 5); f = noise(o, 160, 7); c_ = np.tile(rgb('#7a6e51'), (len(o), 1)) * (1 + .10 * m + .09 * m2 + .05 * f)[:, None]; z = 0 * u
    slub = step(.5, .95, noise(np.stack([u * .25, v * 6, z], 1), 90, 2)) + step(.5, .95, noise(np.stack([u * 6, v * .25, z], 1), 90, 4)); return mix(c_, '#9c9173', .35 * step(.15, .7, m2) + .16 * slub), .00012 * slub
def welt(c_, h, a, s, w=.0026):
    """A seam with its edges turned out and bound: a ridge, a row of stitches on both sides, and the cloth drawn in along it."""
    r = step(w, w * .35, np.abs(a)); pk = smooth_noise(np.stack([s, a * .2, 0 * s], 1), 75, 2); h = h + .0022 * r + .0009 * pk * bump(a, 0, .012) * (1 - r); c_ = mix(c_, '#3b3424', .55 * r); c_ = mix(c_, '#262014', .35 * bump(np.abs(a), w * 1.15, .0011))
    for e in (-1, 1): c_, h = sewn(c_, h, s, a * e, w + .0032)
    return c_, h
def bound(c_, h, d, s, wide=.0095):
    """An edge bound in tape, `d` from it."""
    on = step(wide + .0004, wide - .0004, d); c_ = c_ * (1 - on[:, None]) + on[:, None] * rgb('#423a29') * (1 + .12 * noise(np.stack([s, d, 0 * s], 1), 240, 3))[:, None]; h = h + .0009 * on; c_, h = sewn(c_, h, s, d, wide - .002); return mix(c_, '#7b7052', .3 * on * step(.0022, .0, d)), h
def look(i, uv, d):
    """Colour and height (metres) of a place on a piece."""
    u, v = uv.T; o = np.stack([u, v, np.full(len(u), i * .7)], 1); kind = d['kind'] if d else rects[i - len(CH)][0]
    if kind in ('strap', 'tab'):                                     # oiled leather, its edges dark and its face crazed
        half_ = rects[i - len(CH)][4]; e = half_ - np.abs(v); m = smooth_noise(o, 26, 3); c_ = np.tile(rgb('#43311f'), (len(o), 1)) * (1 + .16 * m + .10 * noise(o, 190, 5))[:, None]; c_ = mix(c_, '#22150c', .75 * step(.0022, .0006, e)); h = -.0006 * bump(e, .0034, .0007); cr = step(.35, .8, noise(np.stack([u * 2.2, v * .8, 0 * u], 1), 120, 9)); c_ = mix(c_, '#5c4733', .30 * np.clip(m, 0, 1) * step(.001, .004, e)); c_ = mix(c_, '#2a1a10', .3 * cr)
        if kind == 'tab': c_, h = sewn(c_, h, u, e, .0030, '#a58f66')
        return np.clip(c_, 0, 1), h - .00018 * cr
    if kind == 'metal': return np.tile(rgb('#6a6862'), (len(o), 1)) * (1 + .12 * noise(o, 300, 2))[:, None], 0 * u
    c_, h = canvas(o, u, v)
    if kind == 'bag':
        x = np.where(u > L / 2, u - L, u)
        for s in SEAM:
            k = np.abs(x - s) < .03
            if k.any(): c_[k], h[k] = welt(c_[k], h[k], (x - s)[k], v[k])
        k = np.abs(v - .007) < .03
        if k.any(): c_[k], h[k] = welt(c_[k], h[k], (v - .007)[k], u[k])
        c_ = mix(c_, '#3a3020', .36 * step(.10, .0, v + .03 * smooth_noise(o, 16, 8)))           # where it's stood in the dirt
    if kind == 'foot': c_ = mix(c_, '#3a3020', .42 + .25 * smooth_noise(o, 22, 8)); e = np.linalg.norm(d['ring'][cKDTree(d['ring']).query(uv)[1]] - uv, axis=1); c_, h = sewn(c_, h, np.arctan2(v, u) * .13, e, .0045)
    if kind == 'pocket': e = d['rim'](uv); c_, h = welt(c_, h, e, np.where(np.abs(u) * .09 > np.abs(v) * .07, v, u), .0022); c_ = mix(c_, '#3a3020', .35 * step(-.02, -.085, v))
    if kind == 'pocket-strip': c_ = mix(c_, '#211b11', .6 * bump(v, 0, .002)); c_, h = sewn(c_, h, u, v, .0052)
    if kind == 'lid': e = d['rim'](uv); c_, h = welt(c_, h, e, np.where(np.abs(u) / .154 > np.abs(v) / .122, v, u), .0024)
    if kind == 'lid-strip': top = float(d['uv'][:, 1].max()) - .016; c_ = mix(c_, '#211b11', .5 * bump(v, 0, .002)); c_, h = sewn(c_, h, u, v, .0055); c_, h = bound(c_, h, np.clip(top - v, 0, 9), u, .011)
    if kind == 'flap': e = np.minimum(d['half'] - np.abs(u), d['long'] - v); x, y = np.abs(u) - d['half'] + .022, v - d['long'] + .022; e = np.where((x > 0) & (y > 0), .022 - np.hypot(x, y), e); c_, h = bound(c_, h, np.clip(e, 0, 9), np.where(d['half'] - np.abs(u) < d['long'] - v, v, u)); c_, h = sewn(c_, h, u, v, .004); c_, h = sewn(c_, h, u, v, .0105)
    return np.clip(c_, 0, 1), h
def rimmed(a, b, r):
    def f(uv): x, y = np.abs(uv[:, 0]) - a, np.abs(uv[:, 1]) - b; i, j = x + r, y + r; return -np.where((i > 0) & (j > 0), np.hypot(np.clip(i, 0, 9), np.clip(j, 0, 9)) - r, np.maximum(x, y))
    return f
for n_, *z in (('front', .100, .080, .020), ('side', .056, .082, .020), ('lid', .154, .122, .042)): next(d for d in CH if d['name'] == n_)['rim'] = rimmed(*z)
paint = np.zeros((X, X, 3)); big = np.full((X, X, 3), (128., 128., 255.)); mask = np.zeros((X, X), np.uint8)
def bake(i, d):
    """The picture's dots over this piece: what's painted there, and the lie of the fine cloth against the few triangles'."""
    t = d['runs'][0]; w = where(i, d['uv']) * X; im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(w[j]) for j in q], fill=1, outline=1) for q in t]; lo, hi = np.clip(np.floor(w[t].reshape(-1, 2).min(0)).astype(int) - 7, 0, X), np.clip(np.ceil(w[t].reshape(-1, 2).max(0)).astype(int) + 7, 0, X); y, x = np.nonzero(binary_dilation(np.array(im)[lo[1]:hi[1], lo[0]:hi[0]] > 0, iterations=5)); y, x = y + lo[1], x + lo[0]; q = np.stack([x + .5, y + .5], 1)
    # Which triangle each is in (the nearest, past the edge).
    T = w[t]; area = np.abs((T[:, 1, 0] - T[:, 0, 0]) * (T[:, 2, 1] - T[:, 0, 1]) - (T[:, 1, 1] - T[:, 0, 1]) * (T[:, 2, 0] - T[:, 0, 0])); real = np.flatnonzero(area > .05); nb = min(40, len(real)); cand = real[cKDTree(T[real].mean(1)).query(q, k=nb)[1].reshape(len(q), -1)]; who = cand[:, 0].copy(); bary = np.full((len(q), 3), 1 / 3); best = np.full(len(q), -1e9)
    for j in range(nb):
        a, b_, c_ = T[cand[:, j]].transpose(1, 0, 2); den = (b_[:, 1] - c_[:, 1]) * (a[:, 0] - c_[:, 0]) + (c_[:, 0] - b_[:, 0]) * (a[:, 1] - c_[:, 1]); l1 = ((b_[:, 1] - c_[:, 1]) * (q[:, 0] - c_[:, 0]) + (c_[:, 0] - b_[:, 0]) * (q[:, 1] - c_[:, 1])) / den; l2 = ((c_[:, 1] - a[:, 1]) * (q[:, 0] - c_[:, 0]) + (a[:, 0] - c_[:, 0]) * (q[:, 1] - c_[:, 1])) / den; l = np.stack([l1, l2, 1 - l1 - l2], 1); k = l.min(1); up = k > best; best[up] = k[up]; who[up] = cand[up, j]; bary[up] = l[up]
    bc = np.clip(bary, 0, 1); bc /= bc.sum(1)[:, None]; tv = t[who]; fuv = (bc[..., None] * d['uv'][tv]).sum(1); NL = unit((bc[..., None] * d['ns'][tv]).sum(1))
    # The fine shape at that place on the flat.
    val = np.c_[d['n'], d['sky']]; g = LinearNDInterpolator(Delaunay(d['uv'] + np.random.default_rng(1).normal(0, 1e-7, d['uv'].shape)), val)(fuv); bad = np.isnan(g[:, 0])
    if bad.any(): g[bad] = val[cKDTree(d['uv']).query(fuv[bad])[1]]
    NH = unit(g[:, :3]); sk = g[:, 3]
    if d['kind'] in ('bag', 'foot'): low_ = fuv[:, 1] < .05 if d['kind'] == 'bag' else np.ones(len(fuv), bool); sk = np.where(low_, np.maximum(sk, .78), sk)
    # Along and across the cloth, and along and across the picture, as the game works them out (three.js, getTangentFrame).
    e1, e2 = d['v'][tv[:, 1]] - d['v'][tv[:, 0]], d['v'][tv[:, 2]] - d['v'][tv[:, 0]]
    def frame(W): s1, s2 = W[tv[:, 1]] - W[tv[:, 0]], W[tv[:, 2]] - W[tv[:, 0]]; a = np.cross(e2, NL); b_ = np.cross(NL, e1); Tn = a * s1[:, :1] + b_ * s2[:, :1]; Bn = a * s1[:, 1:] + b_ * s2[:, 1:]; m = np.maximum(np.sqrt(np.maximum((Tn ** 2).sum(1), (Bn ** 2).sum(1))), 1e-15)[:, None]; return Tn / m, Bn / m
    Tc, Bc = frame(d['uv']); Tp, Bp = frame(w); hs = .5 / SCALE / SC[i]; near = [look(i, fuv + z, d) for z in ((hs, 0), (-hs, 0), (0, hs), (0, -hs))]; c_ = np.mean([z[0] for z in near], 0); hu, hv = (near[0][1] - near[1][1]) / (2 * hs), (near[2][1] - near[3][1]) / (2 * hs)
    Nw = unit(NH - Tc * hu[:, None] - Bc * hv[:, None]); nn = unit(np.stack([(Nw * Tp).sum(1), -(Nw * Bp).sum(1), np.clip((Nw * NL).sum(1), .12, 1)], 1)); big[y, x] = np.round((nn * .5 + .5) * 255); cav = np.clip(1 + (np.clip(sk, .2, 1) - .8) * 1.1, .38, 1.12); paint[y, x] = np.clip(mix(c_ * cav[:, None], '#8b8063', .10 * np.clip((sk - .93) / .07, 0, 1)), 0, 1) * 255; mask[y, x] = 1 + (d['part'] == 'lid')
for i, d in enumerate(CH): bake(i, d); print('painted', d['name'], flush=True)
for j, r in enumerate(rects):
    i = len(CH) + j; m = fits[i]; cor = spot[isl == i]; lo, hi = np.floor(cor.min(0) - 5).astype(int), np.ceil(cor.max(0) + 5).astype(int); y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; y, x = y.ravel(), x.ravel(); inv = np.linalg.inv(m[:2]) / SC[i]; get = lambda a, b_: (np.stack([x + .5 + a, y + .5 + b_], 1) - m[2]) @ inv; uv = get(0, 0); o_ = 4 / SCALE; on = (uv[:, 0] > r[1] - o_) & (uv[:, 0] < r[2] + o_) & (uv[:, 1] > r[3] - o_) & (uv[:, 1] < r[4] + o_); y, x = y[on], x[on]; cl = lambda q: np.clip(q, [r[1], r[3]], [r[2], r[4]]); paint[y, x] = np.mean([look(i, cl(get(a, b_)), None)[0] for a in (-.25, .25) for b_ in (-.25, .25)], 0) * 255
    hx = look(i, cl(get(.5, 0)), None)[1] - look(i, cl(get(-.5, 0)), None)[1]; hy = look(i, cl(get(0, .5)), None)[1] - look(i, cl(get(0, -.5)), None)[1]; k = np.linalg.norm(m[0]) * SC[i]; nn = unit(np.stack([-hx * k, hy * k, np.ones(len(hx))], 1)); big[y, x] = np.round((nn * .5 + .5) * 255); mask[y, x] = 3 + (r[0] == 'metal')
for k, name in ((1, 'pack'), (2, 'lid'), (4, 'buckles')): s = mask == k; f = (was[name] / lum(paint[s]).mean()) ** (1 / 2.2); paint[s] = np.clip(paint[s] * f, 0, 255); print(name, 'as light as it was:', round(float(f), 3))
on = mask > 0; idle = ~binary_dilation(used | on, iterations=14); new = pic.copy(); new[idle] = 26; new[on] = paint[on]; nor2 = np.asarray(Image.fromarray(np.where(np.repeat(idle[..., None], 3, 2), 0, 1).astype(np.uint8)).resize((Yn, Yn), Image.BOX)); small = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((Yn, Yn), Image.BOX)).astype(float) if Yn != X else big; s2 = np.asarray(Image.fromarray(on.astype(np.uint8) * 255).resize((Yn, Yn), Image.BOX)) > 100; i2 = np.asarray(Image.fromarray(idle.astype(np.uint8) * 255).resize((Yn, Yn), Image.BOX)) > 250; nor[i2] = (128, 128, 255); nor[s2] = small[s2]
for name, q, e in (('survivor', new, 'Q'), ('survivor_n', nor, 'QN')): Image.fromarray(q.round().astype(np.uint8)).save(out + name + '.webp', quality=int(os.environ.get(e, 86)), method=6); print(name, os.path.getsize(out + name + '.webp'))
from scipy.ndimage import gaussian_filter
m_ = np.asarray(Image.fromarray((mask > 0).astype(np.uint8) * 255).resize((1024, 1024), Image.BOX)) / 255.; tone = np.stack([gaussian_filter(np.asarray(Image.fromarray((new[..., k] * (mask > 0)).astype(np.float32)).resize((1024, 1024), Image.BOX)), 7.) for k in range(3)], 2) / np.maximum(gaussian_filter(m_, 7.), 1e-3)[..., None]
def hue(w):
    """What each corner shows from far off, where there's no picture: how light it is thereabouts, not on the stitch it happens to stand on."""
    xy = np.clip(w * 1024, 0, 1023).astype(int); return np.round(np.clip(tone[xy[:, 1], xy[:, 0]], 0, 255))
# ---- into the packed survivor
def build(items):
    """One part out of several pieces: only the corners its triangles use."""
    V, N, W, R, k = [], [], [], [[], [], []], 0
    for v, n_, w, runs in items:
        use = np.unique(np.concatenate([r.ravel() for r in runs])); to = np.zeros(len(v), int); to[use] = np.arange(len(use)) + k; V.append(v[use]); N.append(n_[use]); W.append(w[use]); [R[i].append(to[r]) for i, r in enumerate(runs)]; k += len(use)
    return np.concatenate(V), np.concatenate(N), np.concatenate(W), [np.concatenate(r) for r in R]
def item(i, d, flip=False): return (d['v'] * ([-1, 1, 1] if flip else 1), d['ns'] * ([-1, 1, 1] if flip else 1), where(i, d['uv']), [r[:, ::-1] if flip else r for r in d['runs']])
sw = np.where(S['kind'][:, None] == 0, where(len(CH), S['uv']), where(len(CH) + 1, S['uv'])); SF = S['f']
NEW = {'pack': [item(i, d, f) for i, d in enumerate(CH) if d['part'] == 'pack' for f in ((False, True) if d['name'].startswith('side') else (False,))], 'lid': [item(i, d) for i, d in enumerate(CH) if d['part'] == 'lid'], 'packstraps': [(S['v'], S['n'], sw, [SF, simpler(S['v'], S['n'], sw, SF, round(len(SF) * .26), False), simpler(S['v'], S['n'], sw, SF, round(len(SF) * .085), True)])]}
NEW = {k: build(v) for k, v in NEW.items()}
bs = np.arange(bp['at'], bp['at'] + bp['corners']); bv, bn, bw, k = [P[bs]], [col['N'][bs] / 127], [uvs[bs]], len(bs); bt = [[r[keepb[r].all(1)] - bp['at']] for r in lists[num['buckles']]]; mid_ = where(len(CH) + 2, A([[.006, 0.]]))[0]
for v, f, n_ in BK: bv.append(v); bn.append(n_); bw.append(mid_ + (v - v.mean(0))[:, :2] * .12); bt[0].append(f + k); bt[1].append(simpler(v, n_, v[:, :2] * 0, f, 24, True) + k); bt[2].append(simpler(v, n_, v[:, :2] * 0, f, 4, True) + k); k += len(v)
NEW['buckles'] = build([(np.concatenate(bv), np.concatenate(bn), np.concatenate(bw), [np.concatenate(r) for r in bt])])
cols = {k: [] for k, *_ in KEYS}; runs = []; k = 0; shift = np.full(c, -1)
for i, (p, Ls) in enumerate(zip(G['parts'], lists)):
    a, e = p['at'], p['at'] + p['corners']
    if p['name'] in NEW:
        v, n_, w, R = NEW[p['name']]; m = len(v); J = np.zeros((m, 4), int); W8 = np.zeros((m, 4), int); J[:, 0] = PACK; W8[:, 0] = 255
        if p['name'] == 'buckles': o = cKDTree(P[a:e]).query(v); s = o[0] < 2e-4; J[s] = col['J'][a:e][o[1][s]]; W8[s] = col['W'][a:e][o[1][s]]; hue_ = hue(w); hue_[s] = col['tone'][a:e][o[1][s]]
        for q, z in dict(P=np.round(v / G['size'] * 32767), N=np.round(n_ * 127), UV=np.round(np.clip((w - G['uv'][0]) / (G['uv'][1] - G['uv'][0]), 0, 1) * 65535), J=J, W=W8, tone=hue_ if p['name'] == 'buckles' else hue(w)).items(): cols[q].append(z.astype(col[q].dtype))
        runs.append([r + k for r in R]); print(p['name'], p['corners'], '->', m, 'triangles', [len(r) for r in Ls], '->', [len(r) for r in R])
    else: m = e - a; [cols[q].append(col[q][a:e]) for q in cols]; shift[a:e] = np.arange(m) + k; runs.append([r - a + k for r in Ls])
    p['at'], p['corners'], p['runs'] = k, m, [r.size for r in runs[-1]]; k += m
assert k < 65536; put_ = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4); blob = b''.join(put_(np.concatenate(cols[q])) for q, *_ in KEYS) + b''.join(put_(r.astype('<u2')) for R in runs for r in R)
for m, (who, by) in zip(G.get('morphs', []), morphs): s = shift[who] >= 0; m['corners'] = int(s.sum()); blob += put_(shift[who[s]].astype('<u2')) + put_(by[s].astype('<i2'))
G['corners'] = k; head['packed'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', c, '->', k)
