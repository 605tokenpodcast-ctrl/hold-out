"""Puts the folds that hang.py let fall on the packed survivor's trouser legs and sleeves: the shape on the corners (and more of them near by, where the cloth turns), the way the fine cloth faces on the relief picture, under the seams and pockets
that are there, and a little dark in the folds' depths on the coloured one. Any time after gloves.py.

    for k in "leg L" "leg R" "sleeve L" "sleeve R"; do python art/blender/survivor/hang.py $k <dir>/${k/ /}.npz; done; python art/blender/survivor/hung.py <dir> [folder]"""
import json, os, struct, sys; import numpy as np, bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
from PIL import Image; from scipy.sparse import csr_matrix, diags; from scipy.sparse.linalg import spsolve; from scipy.ndimage import gaussian_filter, map_coordinates, binary_dilation, binary_erosion, distance_transform_edt
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(HERE, '../..')]; from gloves import simpler; ART = os.path.join(HERE, '../../../src/art/'); SIM = sys.argv[1]; out = (sys.argv[2] if len(sys.argv) > 2 else ART).rstrip('/') + '/'
A = np.array; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); pad = lambda k: k + 3 & ~3
# ---- what's there
B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}; KEYS = (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4))
if head.get('hung'): sys.exit('already has them')
for k, ty, w in KEYS: s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G.get('morphs', []): k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3).copy(); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; num = {p['name']: i for i, p in enumerate(G['parts'])}; P = col['P'] / 32767 * G['size']; N = unit(col['N'] / 127.); UV = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]
BONE = {q[0]: A(q[2:5]) for q in json.load(open(os.path.join(ART, 'figure.json')))['bones']}; NA = 256; DT = .002
def smooth(q, s, t): return gaussian_filter(q, (t, s, *[0] * (q.ndim - 2)), mode=('nearest', 'wrap', *['nearest'] * (q.ndim - 2)))
class Limb:
    """A leg or a sleeve as it stands in the figure: places on it are (how far down, which way round, how far out of its middle)."""
    def __init__(o, kind, side):
        o.kind, o.side, o.s = kind, side, -1. if side == 'L' else 1.; d = np.load(f'{SIM}/{kind}{side}.npz'); o.top, o.end = float(d['top']), float(d['end'])
        if kind == 'leg': o.a = BONE['thigh' + side]; o.down = unit(A([BONE['foot' + side][0] - o.a[0], BONE['foot' + side][1] - o.a[1], 0])); mid = lambda t: np.interp(t, [0, .42, .60], [.002, .012, .003])                # the trousers' middle is this far in front
        else: o.a = BONE['upper' + side]; h = BONE['hand' + side]; o.down = unit(A([h[0] - o.a[0], h[1] - o.a[1], 0])); mid = lambda t: np.interp(t, [0, .285, .539], [0, 0, .041])
        o.mid = mid; o.fwd = A([0, 0, -1.]); o.out = unit(np.cross(o.down, o.fwd) * o.s); assert o.out[0] * o.s > 0
        v = d['v']; o.t = np.arange(o.top, o.end, DT); o.ang = np.arange(NA) / NA * 2 * np.pi; f = np.interp(-v[..., 1], np.linspace(0, .6, 61), d['fwd']); x, z = v[..., 0] * o.s, -v[..., 2] - f                     # (so straight again)
        o.R = o.field(np.stack([-v[..., 1], x, z], -1)); even = gaussian_filter(o.R.mean(1), 10)[:, None] + gaussian_filter(o.R - o.R.mean(1)[:, None], (14, 30), mode=('nearest', 'wrap')); o.R = even + (.002 if kind == 'sleeve' else 0) + (o.R - even) * (1.2 if kind == 'sleeve' else 1.35)         # (drawn a little deeper than they fell: a picture of cloth reads flatter than cloth)
    def field(o, q):
        """How far out the cloth's outside is at each place, and how it faces there: (down, out, forward) made into (steep down, steep round)."""
        n, m = q.shape[:2]; F = [(y * m + x, y * m + (x + 1) % m, (y + 1) * m + (x + 1) % m, (y + 1) * m + x) for y in range(n - 1) for x in range(m)]; tree = BVHTree.FromPolygons([tuple(p) for p in q.reshape(-1, 3)], F); R = np.full((len(o.t), NA), np.nan)
        for i, t in enumerate(o.t):
            for j, a in enumerate(o.ang):
                w = Vector((0, float(np.sin(a)), float(np.cos(a)))); h = tree.ray_cast(Vector((float(t), 0, 0)) + w * .16, -w, .16)
                if h[0] is not None: R[i, j] = .16 - h[3]
        bad = np.isnan(R); i = distance_transform_edt(bad, return_distances=False, return_indices=True); R = R[tuple(i)]; print(o.kind, o.side, 'no cloth over', bad.mean().round(4), 'out', R.min().round(4), R.max().round(4)); return smooth(R, 1.3, 1.3)
    def local(o, p): d = p - o.a; t = d @ o.down; z = d @ o.fwd - o.mid(t); x = d @ o.out; return t, np.arctan2(x, z) % (2 * np.pi), np.hypot(x, z)
    def world(o, t, a, r): return o.a + np.multiply.outer(t, o.down) + (r * np.sin(a))[..., None] * o.out + (r * np.cos(a) + o.mid(t))[..., None] * o.fwd
    def get(o, q, t, a): return map_coordinates(np.concatenate([q, q[:, :2]], 1), [np.clip((t - o.t[0]) / DT, 0, len(o.t) - 1), a / (2 * np.pi) * NA], order=1)
    def grid(o, R): T, a = np.meshgrid(o.t, o.ang, indexing='ij'); return o.world(T, a, R)
    def faces(o, R): p = o.grid(R); return unit(np.cross(np.gradient(p, axis=0), np.roll(p, -1, 1) - np.roll(p, 1, 1)) * -o.s)
    def on(o, p, t, r):
        """How much of the new folds a place on the cloth takes: all of it down the limb, none where it's sewn on, and none of what's another's."""
        d = p - o.a; side = step(-.002, .004, p[:, 0] * o.s); late = (.5 - .5 * (d @ o.out) / np.maximum(r, 1e-6)) * (.085 if o.kind == 'sleeve' else 0); ends = step(o.top + .005, o.top + .055 + late, t) * step(o.end - .006, o.end - .022, t); inner = np.where(t > o.end - .07, step(.046, .055, r), 1) if o.kind == 'leg' else 1                  # (the hem's turned in, inside the boot)
        return side * ends * inner * (r < (.125 if o.kind == 'leg' else .105)) * (step(.19, .235, np.abs(p[:, 0])) if o.kind == 'sleeve' else 1)
LIMBS = {'trousers': [Limb('leg', s) for s in 'LR'], 'coat': [Limb('sleeve', s) for s in 'LR']}; SOFT = {'leg': 5.0, 'sleeve': 4.0}                                        # the corners take only the folds they're close enough together for (millimetres)
def turned(name):
    i = num[name]; T = lists[i][0]; f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); return (unit(f) * N[T].mean(1)).sum(1) < .15
PLACE = np.unique(col['P'].astype(int), axis=0, return_inverse=True)[1].ravel()                                                          # corners at one place (a seam in the picture) stay at one place
print('turned over before:', {k: int(turned(k).sum()) for k in LIMBS})
for name, limbs in LIMBS.items():
    part = G['parts'][num[name]]; span = np.arange(part['at'], part['at'] + part['corners'])
    for o in limbs:
        o.soft = smooth(o.R, SOFT[o.kind] / 1000 / (2 * np.pi * .07 / NA), SOFT[o.kind] / 1000 / DT); o.nsoft = o.faces(o.soft); o.nfine = o.faces(o.R)
    for o in limbs:
        t, a, r = o.local(P[span]); w = o.on(P[span], t, r); k = w > 0
        # The sculpt ran back over itself here and there: on the flat (down, round) its corners are spread till every triangle lies the right way up, so that the new cloth is single everywhere.
        at_ = np.unique(PLACE[span], return_inverse=True)[1].ravel(); first = np.unique(at_, return_index=True)[1]; q = np.stack([t[first], a[first]], 1); free = (w > .35)[first]; rr = .072; Ts = [(lambda z: z[(z[:, 0] != z[:, 1]) & (z[:, 1] != z[:, 2]) & (z[:, 2] != z[:, 0])])(at_[L - part['at']]) for L in lists[num[name]]]; turn_ = lambda d: (d + np.pi) % (2 * np.pi) - np.pi
        mine = [z[free[z].all(1)] for z in Ts]; nb = np.concatenate([z[:, [i, j]] for z in mine[:1] for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2))]); deg = np.maximum(np.bincount(nb[:, 0], minlength=len(q)), 1)
        area = lambda z: (lambda d1, d2: (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) * rr)(*[np.stack([q[z[:, i], 0] - q[z[:, 0], 0], turn_(q[z[:, i], 1] - q[z[:, 0], 1])], 1) for i in (1, 2)]); sg = np.sign(np.median(area(mine[0])))
        # First evenly: each goes where the piece of the picture it's on, which is flat and never was crumpled, says it lies among its neighbours, and stays as near to where it was as that lets it.
        z = mine[0]; cz = (lambda L: L[free[at_[L - part['at']]].all(1) & (at_[L - part['at']][:, 0] != at_[L - part['at']][:, 1]) & (at_[L - part['at']][:, 1] != at_[L - part['at']][:, 2]) & (at_[L - part['at']][:, 2] != at_[L - part['at']][:, 0])])(lists[num[name]][0]); uvz = UV[cz]; e1, e2 = P[cz[:, 1]] - P[cz[:, 0]], P[cz[:, 2]] - P[cz[:, 0]]; s3 = np.linalg.norm(np.cross(e1, e2), axis=1).sum(); cr = lambda p, q_: p[:, 0] * q_[:, 1] - p[:, 1] * q_[:, 0]; s2 = np.abs(cr(uvz[:, 1] - uvz[:, 0], uvz[:, 2] - uvz[:, 0])).sum(); uvz = uvz * np.sqrt(s3 / s2)
        nc = len(span); I, J_, W_ = [], [], []; ar = np.abs(cr(uvz[:, 1] - uvz[:, 0], uvz[:, 2] - uvz[:, 0])) / 2; mass = np.zeros(nc); lz = cz - part['at']
        for i in range(3): i1, i2 = (i + 1) % 3, (i + 2) % 3; p1, p2 = uvz[:, i1] - uvz[:, i], uvz[:, i2] - uvz[:, i]; ct = np.clip((p1 * p2).sum(1) / np.maximum(np.abs(cr(p1, p2)), 1e-9), .02, 20) / 2; I += [lz[:, i1], lz[:, i2]]; J_ += [lz[:, i2], lz[:, i1]]; W_ += [ct, ct]; np.add.at(mass, lz[:, i], ar / 3)
        I, J_, W_ = map(np.concatenate, (I, J_, W_)); edge_ = np.sort(np.concatenate([lz[:, [0, 1]], lz[:, [1, 2]], lz[:, [2, 0]]]), 1); ue, ce = np.unique(edge_, axis=0, return_counts=True); rim = np.zeros(nc, bool); rim[ue[ce == 1].ravel()] = True; ok = (mass > 0) & ~rim          # (not at a piece's own edge)
        k2 = ok[I]; I, J_, W_ = I[k2], J_[k2], W_[k2] / mass[I[k2]]; nq = len(q); row = np.unique(I, return_inverse=True)[1].ravel(); nr = row.max() + 1; L = csr_matrix((np.r_[W_, -W_], (np.r_[row, row], np.r_[at_[J_], at_[I]])), shape=(nr, nq)); own = np.sqrt(mass[np.unique(I)]); L = diags(own) @ L
        dq = np.stack([q[at_[J_], 0] - q[at_[I], 0], turn_(q[at_[J_], 1] - q[at_[I], 1]) * rr], 1); b_ = -np.stack([np.bincount(row, W_ * dq[:, j], nr) for j in (0, 1)], 1) * own[:, None]; LEN = float(os.environ.get('LEN', .03)); m_ = np.bincount(at_, mass, nq) + 1e-9; stay = np.where(free, m_ / LEN ** 4, 1e9)
        d = np.stack([spsolve((L.T @ L + diags(stay)).tocsc(), L.T @ b_[:, j]) for j in (0, 1)], 1); d[~free] = 0; q = q + d / [1, rr]; print(name, o.side, 'evened out by, mm:', np.percentile(np.linalg.norm(d[free], axis=1) * 1e3, [50, 95, 100]).round(1))
        for go in range(150):
            bad = np.concatenate([z[area(z) * sg < 2e-6 * (i * 2 + 1)] for i, z in enumerate(mine)])
            if not len(bad): break
            hit = np.zeros(len(q), bool); hit[bad.ravel()] = True; hit &= free; d = np.stack([q[nb[:, 1], 0] - q[nb[:, 0], 0], turn_(q[nb[:, 1], 1] - q[nb[:, 0], 1])], 1); mv = np.stack([np.bincount(nb[:, 0], d[:, j], len(q)) for j in (0, 1)], 1) / deg[:, None]; q[hit] += mv[hit] * .35
        t, a = q[at_].T; a = a % (2 * np.pi)
        new = o.world(t[k], a[k], r[k] * (1 - w[k]) + o.get(o.soft, t[k], a[k]) * w[k]); nn = np.stack([o.get(o.nsoft[..., j], t[k], a[k]) for j in range(3)], 1); i = span[k]
        print(name, o.side, 'lay over itself', len(bad), 'after', go, '; corners moved', k.sum(), 'by, mm:', np.percentile(np.linalg.norm(new - P[i], axis=1) * 1e3, [50, 95, 100]).round(1)); P[i] = new; N[i] = unit(N[i] * (1 - w[k][:, None]) + nn * w[k][:, None])
# ---- what the corners have left turned over, high in the trousers where the sculpt ran through itself, is smoothed out flat
def weld(i): return np.unique(PLACE[i], return_inverse=True)[1].ravel()
for name in LIMBS:
    part = G['parts'][num[name]]; span = np.arange(part['at'], part['at'] + part['corners']); w = weld(span); k = w.max() + 1
    for turn in range(40):
        bad = np.concatenate([L[(unit(np.cross(P[L[:, 1]] - P[L[:, 0]], P[L[:, 2]] - P[L[:, 0]])) * N[L].mean(1)).sum(1) < .2] for L in lists[num[name]]]);
        if not len(bad): break
        T = w[lists[num[name]][0] - part['at']]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.r_[e, e[:, ::-1]]; cnt = np.bincount(w, minlength=k)[:, None]; q = np.zeros((k, 3)); np.add.at(q, w, P[span]); q /= cnt; s = np.zeros((k, 3)); np.add.at(s, e[:, 0], q[e[:, 1]]); s /= np.maximum(np.bincount(e[:, 0], minlength=k), 1)[:, None]
        hit = np.unique(w[bad.ravel() - part['at']]); q[hit] = q[hit] * .5 + s[hit] * .5; m = np.isin(w, hit); P[span[m]] = q[w[m]]; f = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); fn = np.zeros((k, 3)); [np.add.at(fn, T[:, j], f) for j in range(3)]; N[span[m]] = unit(fn)[w[m]]
    print(name, 'still turned over:', len(bad), 'after', turn, P[bad].mean(1)[:8].round(3).tolist())
P = P[np.unique(PLACE, return_index=True)[1]][PLACE]
# ---- more corners near by: an edge whose middle is off the cloth is parted in the middle, and the new corner is put on it
cols = {k: [] for k, *_ in KEYS}; parents = []; where = []; EXTRA = {}
for name in LIMBS:
    i = num[name]; part = G['parts'][i]; T = lists[i][0].copy(); own = []; PP, NN = P, N; base = len(P); addP, addN, addfrom = [], [], []; place = PLACE
    for turn in range(int(os.environ.get('ROUNDS', 2))):
        pp = np.concatenate([PP, A(addP).reshape(-1, 3)]); nn = np.concatenate([NN, A(addN).reshape(-1, 3)]); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); u, inv = np.unique(np.sort(e, 1), axis=0, return_inverse=True); inv = inv.ravel(); mid = (pp[u[:, 0]] + pp[u[:, 1]]) / 2; to = mid.copy(); nm = unit(nn[u[:, 0]] + nn[u[:, 1]]); off = np.zeros(len(u)); w_ = np.zeros(len(u))
        for o in LIMBS[name]:
            t, a, r = o.local(mid); w = o.on(mid, t, r); k = w > .98; q = o.world(t[k], a[k], o.get(o.soft, t[k], a[k])); to[k] = q; off[k] = np.linalg.norm(q - mid[k], axis=1); nm[k] = unit(np.stack([o.get(o.nsoft[..., j], t[k], a[k]) for j in range(3)], 1)); w_[k] = 1
        cut = (off > float(os.environ.get('OFF', .0011))) & (np.linalg.norm(pp[u[:, 0]] - pp[u[:, 1]], axis=1) > .009)
        # the same on both sides of a seam in the picture
        kk, first = (lambda z: (z[2].ravel(), z[1]))(np.unique(np.sort(place[u], 1), axis=0, return_index=True, return_inverse=True)); to, nm = to[first][kk], nm[first][kk]; any_ = np.zeros(kk.max() + 1, bool); np.logical_or.at(any_, kk, cut); cut = any_[kk]
        place = np.r_[place, place.max() + 1 + kk[cut]]; num_ = np.full(len(u), -1); num_[cut] = len(pp) + np.arange(cut.sum()); addP += list(to[cut]); addN += list(nm[cut]); addfrom += [tuple(q) for q in u[cut]]; m = num_[inv].reshape(3, -1).T; new = []
        for (a_, b_, c_), (x, y, z) in zip(T, m):
            k = int(x >= 0) + int(y >= 0) + int(z >= 0)
            if k == 0: new.append((a_, b_, c_))
            elif k == 3: new += [(a_, x, z), (x, b_, y), (z, y, c_), (x, y, z)]
            else:
                while not (x >= 0 and (k == 1 or y >= 0)): a_, b_, c_, x, y, z = b_, c_, a_, y, z, x
                new += [(a_, x, c_), (x, b_, c_)] if k == 1 else [(x, b_, y), (a_, x, y), (a_, y, c_)]
        T = A(new); print(name, 'round', turn, 'edges parted', int(cut.sum()), 'triangles', len(T))
    EXTRA[name] = (A(addP).reshape(-1, 3), A(addN).reshape(-1, 3), A(addfrom, int).reshape(-1, 2), T)
# ---- the relief: how the fine cloth faces, seen from how the corners say it does
pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); X, Y = len(pic), len(nor); big = nor / 127.5 - 1; DARK = np.ones((Y, Y)); MASK = np.zeros((Y, Y)); LESS = {}
def spread(T, uv, size):
    """For each dot of the picture, which triangle it's in and where."""
    tri = np.full((size, size), -1); bar = np.zeros((size, size, 3))
    for i, (p, q, r) in enumerate(uv[T] * size - .5):
        x0, y0 = np.floor(np.min([p, q, r], 0)).astype(int) - 1; x1, y1 = np.ceil(np.max([p, q, r], 0)).astype(int) + 1; x, y = np.meshgrid(np.arange(max(x0, 0), min(x1, size - 1) + 1), np.arange(max(y0, 0), min(y1, size - 1) + 1)); d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1])
        if abs(d) < 1e-9: continue
        a = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d; b = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d; g = 1 - a - b; low = np.minimum(np.minimum(a, b), g); ok = (low > -.35) & ((low >= 0) | (tri[y, x] < 0)); tri[y[ok], x[ok]] = i; bar[y[ok], x[ok]] = np.stack([a, b, g], -1)[ok]
    return tri, np.clip(bar, 0, None) / np.maximum(np.clip(bar, 0, None).sum(-1, keepdims=True), 1e-9)
for name in LIMBS:
    aP, aN, fr, T = EXTRA[name]; pp, nn = np.concatenate([P, aP]), np.concatenate([N, aN]); uv = np.concatenate([UV, np.zeros((len(aP), 2))]);
    for j, (p, q) in enumerate(fr): uv[len(P) + j] = (uv[p] + uv[q]) / 2
    LESS[name] = [T] + [simpler(pp, nn, uv, T, len(L), i > 0) for i, L in enumerate(lists[num[name]][1:])]; print(name, 'triangles', [len(L) for L in lists[num[name]]], '->', [len(L) for L in LESS[name]])
    tri, bar = spread(T, uv, Y); y, x = np.nonzero(tri >= 0); t3 = T[tri[y, x]]; b = bar[y, x]; p = np.einsum('ki,kij->kj', b, pp[t3]); nlow = unit(np.einsum('ki,kij->kj', b, nn[t3])); e1, e2 = pp[t3[:, 1]] - pp[t3[:, 0]], pp[t3[:, 2]] - pp[t3[:, 0]]; u1, u2 = uv[t3[:, 1]] - uv[t3[:, 0]], uv[t3[:, 2]] - uv[t3[:, 0]]; det = u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    tx = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / det[:, None]; ty = (e2 * u1[:, :1] - e1 * u2[:, :1]) / det[:, None]; flat = lambda v: unit(v - (v * nlow).sum(1)[:, None] * nlow); tx, ty = flat(tx), -flat(ty); inside = tri >= 0
    # What's fine on the old one (seams, hems, pockets) stays; the lumps it was sculpted with go.
    m = inside.astype(float); s_ = float(os.environ.get('FINEST', 2.0)); wide = gaussian_filter(big[..., :2] * m[..., None], (s_, s_, 0)) / np.maximum(gaussian_filter(m, s_), 1e-3)[..., None]; fine = (big[..., :2] - wide)[y, x]; fine *= step(.03, .09, np.linalg.norm(fine, axis=1))[:, None]; old = big[y, x]; new = old.copy(); shade = np.ones(len(y)); mark = np.zeros(len(y))
    for o in LIMBS[name]:
        t, a, r = o.local(p); w = o.on(p, t, r); k = w > 0; nf = unit(np.stack([o.get(o.nfine[..., j], t[k], a[k]) for j in range(3)], 1)); q = np.stack([(nf * tx[k]).sum(1), (nf * ty[k]).sum(1), (nf * nlow[k]).sum(1)], 1); q[:, 2] = np.maximum(q[:, 2], .25); q = unit(q); q[:, :2] += fine[k]; new[k] = unit(old[k] * (1 - w[k][:, None]) + q * w[k][:, None])
        deep = smooth(o.R, 12 / 1000 / (2 * np.pi * .07 / NA), 12 / 1000 / DT) - o.R; shade[k] = 1 - w[k] * .42 * step(.0005, .0075, o.get(deep, t[k], a[k])); mark[k] = w[k]
    big[y, x] = new; DARK[y, x] = shade; MASK[y, x] = mark; print(name, 'dots of relief', int((mark > 0).sum()), 'steepest', np.percentile(np.linalg.norm(new[mark > .5][:, :2], axis=1), [50, 95, 99.5]).round(2), 'left of the old', np.abs(fine).mean().round(3))
nor2 = np.round(np.clip(big * .5 + .5, 0, 1) * 255); up = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((X, X), Image.BICUBIC)); pic2 = pic * np.clip(up(gaussian_filter(DARK, .7)), .5, 1)[..., None]
for nm_, q, e in (('survivor', pic2, 'Q'), ('survivor_n', nor2, 'QN')): was = os.path.getsize(ART + nm_ + '.webp'); Image.fromarray(np.clip(q, 0, 255).round().astype(np.uint8)).save(out + nm_ + '.webp', quality=int(os.environ.get(e, 89)), method=6); print(nm_, was, '->', os.path.getsize(out + nm_ + '.webp'))
# ---- into the packed survivor
col['P'] = np.round(np.clip(P / G['size'], -1, 1) * 32767).astype(col['P'].dtype); col['N'] = np.round(N * 127).astype(col['N'].dtype); pieces = {k: [] for k, *_ in KEYS}; shift = np.zeros(c, int); grown = 0; newlists = [None] * len(lists); final = {}
order = sorted(EXTRA, key=lambda q: G['parts'][num[q]]['at'])
ends = {q: G['parts'][num[q]]['at'] + G['parts'][num[q]]['corners'] for q in order}; starts = {}
for q in order: starts[q] = ends[q] + grown; shift[ends[q]:] += len(EXTRA[q][0]); grown += len(EXTRA[q][0])
def full(w, J): z = np.zeros((len(J), len(head['bones']))); [np.add.at(z, (np.arange(len(J)), J[:, k].astype(int)), w[:, k].astype(float)) for k in range(4)]; return z
for q in order:
    aP, aN, fr, T = EXTRA[q]; F_ = full(col['W'], col['J']); uv, tone, w = col['UV'].astype(float), col['tone'].astype(float), F_; uv, tone, w = [np.concatenate([z, np.zeros((len(aP), z.shape[1]))]) for z in (uv, tone, w)]
    for j, (p, r) in enumerate(fr):
        for z in (uv, tone, w): z[c + j] = (z[p] + z[r]) / 2
    w = w[c:]; J = np.argsort(-w, axis=1, kind='stable')[:, :4]; w8 = np.take_along_axis(w, J, 1); w8 = np.round(w8 / np.maximum(w8.sum(1), 1)[:, None] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); J = np.where(w8 > 0, J, 0)
    final[q] = dict(P=np.round(aP / G['size'] * 32767), N=np.round(aN * 127), UV=np.round(uv[c:]), tone=np.round(tone[c:]), J=J, W=w8); newlists[num[q]] = [np.where(T < c, T + np.take(shift, np.minimum(T, c - 1)), T - c + starts[q]) for T in LESS[q]]
blob = b''; put = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4)
for k, ty, _ in KEYS:
    seg = []; a0 = 0
    for q in order: seg += [col[k][a0:ends[q]], final[q][k].astype(ty)]; a0 = ends[q]
    blob += put(np.concatenate([*seg, col[k][a0:]]).astype(ty))
for i, (p, L) in enumerate(zip(G['parts'], lists)):
    L = newlists[i] or [r + shift[r] for r in L]; p['runs'] = [int(r.size) for r in L]; assert max(r.max() for r in L) < 65536; blob += b''.join(put(r.astype('<u2')) for r in L)
for p in G['parts']: a0 = p['at']; p['at'] = int(a0 + shift[a0]); p['corners'] += len(EXTRA[p['name']][0]) if p['name'] in EXTRA else 0
for m, (who, by) in zip(G.get('morphs', []), morphs):
    d = np.zeros((c, 3)); d[who] = by; has = np.zeros(c, bool); has[who] = True; W_, D_ = [who + shift[who]], [by]
    for q in order:
        fr = EXTRA[q][2]; dd = np.concatenate([d, np.zeros((len(fr), 3))]); hh = np.r_[has, np.zeros(len(fr), bool)]
        for j, (a, b) in enumerate(fr): dd[c + j] = (dd[a] + dd[b]) / 2; hh[c + j] = hh[a] or hh[b]
        k = np.flatnonzero(hh[c:]); W_.append(k + starts[q]); D_.append(np.round(dd[c:][k]).astype(int))
    w = np.concatenate(W_); d = np.concatenate(D_); s = np.argsort(w, kind='stable'); m['corners'] = len(w); blob += put(w[s].astype('<u2')) + put(d[s].astype('<i2'))
G['corners'] = c + grown; head['hung'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', c, '->', c + grown, 'bytes', len(B), '->', os.path.getsize(out + 'survivor.bin'))
