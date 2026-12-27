"""Three stone cairns, laid from the game's own scanned stones (rocks.bin): each let down on the pile where it lies closest, and tipped to fit, with its weight over what it rests on. game/cairns.json: which stone, where, how big, turned how, and
how much light reaches it from each side; work/cairnsnow.npz: the snow that lies on their ledges (3_camp.py puts it in stores.glb).   blender -b --python 4_cairn.py   (ART: the game's 3d/src/art)
A stone as camp.ts lays it: stone(b, M.rock, i, at, size, colour, turn), turn in YXZ order. Game space: metres, y up."""
import sys, os, json, struct, time; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, bpy; import numpy as np; from common import b, g; from mathutils import Matrix, Vector, Quaternion; from mathutils.bvhtree import BVHTree; from scipy.ndimage import gaussian_filter; from scipy.spatial import Delaunay; from skimage.measure import find_contours, points_in_poly
T0 = time.time(); A = lambda x: np.asarray(x, float); LAID = ['mid1', 'small1', 'cobble1', 'mid3', 'cobble3', 'cobble2', 'small3', 'small2', 'mid2']
raw = open(os.environ['ART'] + '/rocks.bin', 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n]); at = 4 + n; ROCK = {}
def take(k):
    global at; s = raw[at:at + k]; at += (k + 3) & ~3; return s
for q in head['groups']:
    c = q['corners']; p = np.frombuffer(take(c * 6), np.int16).reshape(-1, 3) / 32767 * q['size']; take(c * 4); nr = np.frombuffer(take(c * 3), np.int8).reshape(-1, 3) / 127
    if q['bright']: take(c * 3)
    if q['tone']: take(c * 3)
    assert not q['bones'] and not q.get('stains') and not q.get('morphs'); ix = [np.frombuffer(take(r * 2), np.uint16).reshape(-1, 3) for pa in q['parts'] for r in pa['runs']]; lo, hi = p.min(0), p.max(0); ROCK[q['name']] = ((p - (lo + hi) / 2) / (hi - lo), nr * (hi - lo), ix[0])
def turn_of(R): return [float(np.arcsin(-np.clip(R[1, 2], -1, 1))), float(np.arctan2(R[0, 2], R[2, 2])), float(np.arctan2(R[1, 0], R[1, 1]))]
def turned(t): (sx, sy, sz), (cx, cy, cz) = np.sin(t), np.cos(t); return A([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ A([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ A([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; SINK = -.06
CELL, HALF = .012, .66; NG = int(2 * HALF / CELL); cen = (np.arange(NG) + .5) * CELL - HALF; UP, DOWN = Vector((0, 1, 0)), Vector((0, -1, 0))
def tilt(ax, az): return turned([ax, 0, az])
def under(P, F, cells):
    """How high the underside of a stone is over each of these cells (nan: it isn't over it)."""
    tr = BVHTree.FromPolygons(P.tolist(), F); out = np.full(len(cells), np.nan)
    for k, (i, j) in enumerate(cells): h = tr.ray_cast(Vector((cen[i], -2, cen[j])), UP)[0]; out[k] = np.nan if h is None else h.y
    return out, tr
def cells_of(P, st): lo, hi = [np.clip(((f(P[:, [0, 2]], 0) + HALF) / CELL).astype(int), 0, NG - 1) for f in (np.min, np.max)]; I, J = np.meshgrid(np.arange(lo[0], hi[0] + 1, st), np.arange(lo[1], hi[1] + 1, st), indexing='ij'); return np.stack([I.ravel(), J.ravel()], 1)
def held(pts):
    """Whether the stone's middle (0, 0) is well inside the places it rests on."""
    a = np.sort(np.arctan2(pts[:, 1], pts[:, 0])); return len(a) > 2 and np.diff(np.r_[a, a[0] + 6.2832]).max() < 2.75
def rest(P, F, top, st, sink=.010):
    """Lets a stone straight down on the pile. Gives back how far, how open the joint under it is, and whether it lies steady."""
    c = cells_of(P, st); bot, _ = under(P, F, c); ok = np.isfinite(bot); c, bot = c[ok], bot[ok]; gap = bot - top[c[:, 0], c[:, 1]]; near = np.argsort(gap); fall = gap[near[min(len(near) - 1, max(1, len(near) // 40))]] + sink; gap = gap - fall; at_ = np.stack([cen[c[:, 0]], cen[c[:, 1]]], 1) - P.mean(0)[[0, 2]]; r = np.hypot(at_[:, 0], at_[:, 1]); core = r < np.percentile(r, 72); return fall, float(np.clip(gap[core], 0, .12).mean()), held(at_[gap < .012])
def build(seed):
    q = np.random.default_rng(seed); laid = []; a0 = q.uniform(0, 6.28); top = np.full((NG, NG), SINK); pick = lambda *k: (int(q.choice(k)),)
    # each course: how many, how far out, how wide, high and deep they are, and which stones
    COURSES = [(5, .285, (.335, .27, .265), (0, 3, 1, 8, 7)), (1, .0, (.27, .23, .27), (6,)), (3, .160, (.325, .185, .26), (1, 7, 6)), (2, .100, (.345, .160, .215), (7, 1)), (1, .0, (.42, .120, .34), pick(0, 3, 6)), (2, .074, (.25, .130, .165), (1, 7)), (1, .0, (.30, .105, .25), pick(1, 6)), (1, .0, (.165, .200, .150), pick(4, 5, 2))]; steady = 0
    for ci, (many, far, size, kinds) in enumerate(COURSES):
        for k in range(many):
            tries = []
            for tr in range(26):
                a = a0 + ci * .62 + k / many * 6.2832 + q.uniform(-.16, .16); i = int(kinds[(k + (tr // 9) * (many > 1)) % len(kinds)]); sz = A(size) * q.uniform(.90, 1.12, 3); ro = far + q.uniform(-.025, .025) * (far > 0); R = turned([0, np.pi / 2 - a + q.uniform(-.3, .3), 0]) @ turned([np.pi * q.integers(0, 2), 0, 0]) @ tilt(*q.uniform(-.07, .07, 2)); P0, _, F = ROCK[LAID[i]]; F = [tuple(int(v) for v in f) for f in F]; P = (R @ (P0 * sz).T).T + [np.cos(a) * ro, 1.5, np.sin(a) * ro]; fall, open_, firm = rest(P, F, top, 3); tries.append((P[:, 1].min() - fall + open_ * 3 + (0 if firm else .06), i, sz, R, P.mean(0) * [1, 0, 1], F))
            tries.sort(key=lambda s: s[0]); best = None
            for _, i, sz, R, at_, F in tries[:4]:                # tipped a little this way and that, to lie as close as it can
                P0 = ROCK[LAID[i]][0] * sz; ax = az = 0.; stp = .10
                for _ in range(4):
                    opts = []
                    for u in (-1, 0, 1):
                        for v in (-1, 0, 1): R2 = tilt(ax + u * stp, az + v * stp) @ R; P = (R2 @ P0.T).T; P += [at_[0], 1.5, at_[2]]; fall, open_, firm = rest(P, F, top, 3); opts.append((P[:, 1].min() - fall + open_ * 4 + (0 if firm else .08) + .10 * np.hypot(ax + u * stp, az + v * stp), ax + u * stp, az + v * stp, fall, firm, R2, P))
                    o = min(opts, key=lambda s: s[0]); ax, az = o[1], o[2]; stp *= .5
                if best is None or o[0] < best[0]: best = (*o, i, sz, F)
            _, _, _, _, _, R, P, i, sz, F = best; fall, open_, firm = rest(P, F, top, 1); P = P - [0, fall, 0]; steady += firm; tr = BVHTree.FromPolygons(P.tolist(), F)
            for ii, jj in cells_of(P, 1):
                h = tr.ray_cast(Vector((cen[ii], 3, cen[jj])), DOWN)[0]
                if h is not None: top[ii, jj] = max(top[ii, jj], h.y)
            laid.append((P, R, i, sz, ci, open_, firm))
    return laid, steady
# ================ light, and snow on the ledges
q = np.arange(48); z = np.sqrt(1 - (q + .5) / 48); DIR = np.stack([np.sqrt(1 - z * z) * np.cos(q * 2.39996), np.sqrt(1 - z * z) * np.sin(q * 2.39996), z], 1)
def finish(laid, seed):
    r = np.random.default_rng(seed + 7); Vs, Fs, own, rows, n = [], [], [], [], 0
    for j, (W, R, i, sz, *_) in enumerate(laid): P, N, F = ROCK[LAID[i]]; t = turn_of(R); at_ = W.mean(0) - (R @ (P * sz).T).T.mean(0); V = (turned(t) @ (P * sz).T).T + at_; assert np.abs(V - W).max() < 1e-6, np.abs(V - W).max(); NN = (turned(t) @ (N / sz).T).T; NN /= np.linalg.norm(NN, axis=1)[:, None]; Vs.append(V); Fs.append(F + n); own += [j] * len(F); n += len(V); rows.append([i, at_, sz, t, NN])
    V, F = np.vstack(Vs), np.vstack(Fs); gr = A([[-2, 0, -2], [2, 0, -2], [2, 0, 2], [-2, 0, 2]]); tree = BVHTree.FromPolygons(np.vstack([V, gr]).tolist(), [tuple(int(k) for k in f) for f in F] + [(n, n + 3, n + 2, n + 1)]); out = []
    for (i, at_, sz, t, N), W in zip(rows, Vs):
        lit = []
        for p, m in zip(W, N):
            s = np.cross(m, [0, 1, 0] if abs(m[1]) < .9 else [1, 0, 0]); s /= np.linalg.norm(s); u = np.cross(m, s); shut = 0
            for d in DIR: h = tree.ray_cast(Vector(p + m * .006), Vector(s * d[0] + u * d[1] + m * d[2]), .35)[3]; shut += 0 if h is None else 1 - h / .35
            lit.append(max(.12, 1 - 1.1 * shut / len(DIR)))
        lit = A(lit); lit = np.where(W[:, 1] < 0, .5, lit); w = np.concatenate([np.clip(N, 0, 1) ** 2, np.clip(-N, 0, 1) ** 2], 1); six = np.clip(np.linalg.solve(w.T @ w + .08 * np.eye(6), w.T @ lit + .08 * lit.mean()), .15, 1); out.append(dict(stone=int(i), at=[round(float(v), 3) for v in at_], size=[round(float(v), 3) for v in sz], turn=[round(float(v), 3) for v in t], light=[round(float(v), 2) for v in six], tone=int(r.integers(4))))
    # snow: what of each stone can be seen from straight above and is near enough level
    ST = .020; e = np.arange(-.62, .62, ST); X, Z = np.meshgrid(e, e, indexing='ij'); hit = np.full(X.shape, -1); lev = np.zeros(X.shape); Yh = np.zeros(X.shape); SV, SF, SD, k = [], [], [], 0
    for ix in np.ndindex(*X.shape):
        p, m, f, _ = tree.ray_cast(Vector((X[ix], 3, Z[ix])), Vector((0, -1, 0)))
        if f is not None and f < len(F): hit[ix] = own[f]; Yh[ix] = p.y; lev[ix] = abs(m.y)
    for j in range(len(laid)):
        on = (hit == j) & (Yh > .05); on &= gaussian_filter(np.where(on, lev, 0), .9) / np.maximum(gaussian_filter(on.astype(float), .9), 1e-3) > .66
        if on.sum() < 8: continue
        S = gaussian_filter(on.astype(float), 1.15); one = BVHTree.FromPolygons(Vs[j].tolist(), [tuple(int(v) for v in f) for f in ROCK[LAID[laid[j][2]]][2]]); cel = np.argwhere(on)
        def rock(x, z):
            h = one.ray_cast(Vector((x, 3, z)), Vector((0, -1, 0)))[0]
            if h is None: c = cel[np.argmin((X[tuple(cel.T)] - x) ** 2 + (Z[tuple(cel.T)] - z) ** 2)]; return Yh[tuple(c)] - .012
            return h.y
        for C in find_contours(np.pad(S, 1), .5):
            C = (C - 1) * ST + e[0]; C = C[:-1]; ar = .5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - C[:, 1] * np.roll(C[:, 0], -1))
            if abs(ar) < .0042: continue
            if ar < 0: C = C[::-1]
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([C, C[:1]]), axis=0), axis=1))]; m = max(7, int(round(L[-1] / .050))); at = np.linspace(0, L[-1], m, endpoint=False); C2 = np.vstack([C, C[:1]]); O = np.stack([np.interp(at, L, C2[:, c]) for c in (0, 1)], 1); O = O * .6 + (np.roll(O, 1, 0) + np.roll(O, -1, 0)) * .2; T = np.roll(O, -1, 0) - np.roll(O, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None]; I = np.stack([-T[:, 1], T[:, 0]], 1); size = np.sqrt(abs(ar)); tall = float(np.clip(size * .42, .026, .058)); R2 = O + I * min(.016, size * .16)
            for i in range(m):
                a0, h0 = O[i].copy(), max(rock(*(O[i] + I[i] * w_)) for w_ in (.016, .032, .048))
                for w_ in (0, .008, .016, .024, .032, .040):
                    if h0 - rock(*(a0 + I[i] * w_)) < .030: break
                O[i] = a0 + I[i] * w_; R2[i] = O[i] + I[i] * min(.016, size * .16)
            if points_in_poly(R2, O).mean() < .8 or min(np.linalg.norm(O - np.roll(O, 1, 0), axis=1)) < .004: continue
            gx, gz = np.meshgrid(np.arange(O[:, 0].min(), O[:, 0].max(), .056), np.arange(O[:, 1].min(), O[:, 1].max(), .049), indexing='ij'); gx = gx + (np.arange(gx.shape[1]) % 2) * .028; Q = np.stack([gx.ravel(), gz.ravel()], 1); far_ = lambda q: np.linalg.norm(q[:, None] - C[None], axis=2).min(1); Q = Q[points_in_poly(Q, O)]; Q = Q[far_(Q) > .034] if len(Q) else Q
            if not len(Q): Q = O.mean(0)[None]
            P2 = np.vstack([O, R2, Q]); fd = far_(P2); hy = A([rock(*p) for p in P2]); crest = A([min(h + .034, max(rock(p[0] + dx * w_, p[1] + dz * w_) for w_ in (.012, .024) for dx, dz in ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1), (.7, -.7)))) for p, h in zip(P2, hy)]); up = np.r_[np.full(m, -.012), np.full(m, tall * .52), tall * (.62 + .38 * (1 - np.exp(-fd[2 * m:] / .035))) + r.uniform(-.003, .003, len(Q))]; hs = hy.copy(); hs[2 * m:] = [np.average(hy, weights=np.exp(-((P2 - p) ** 2).sum(1) / .0012)) for p in P2[2 * m:]]; hs[m:] = np.maximum(hs, crest)[m:]; hs[:m] = np.maximum(hs[:m], hs[m:2 * m] - .040)
            tri = [s for s in Delaunay(P2).simplices if points_in_poly(P2[s].mean(0)[None], O)[0]]; W3 = np.stack([P2[:, 0], hs + up, P2[:, 1]], 1)
            for i in range(m):
                for s_ in np.linspace(.1, 1, 14):
                    c_ = W3[m + i] * (1 - s_) + W3[i] * s_; h_ = rock(c_[0], c_[2])
                    if h_ >= c_[1] - .001: W3[i] = [c_[0], h_ - .006, c_[2]]; hy[i] = h_; break
            tri = [tuple(int(v) for v in (s if np.cross(W3[s[1]] - W3[s[0]], W3[s[2]] - W3[s[0]])[1] > 0 else s[::-1])) for s in tri]
            SV.append(W3); SD.append(np.clip(W3[:, 1] - hy, 0, .1) / .1); SF += [tuple(v + k for v in s) for s in tri]; k += len(W3)
    return out, np.vstack(SV), A(SF).astype(int), np.concatenate(SD)
want, snow, seed = [], {}, 1
while len(want) < 3 and seed < int(os.environ.get('SEEDS', 14)):
    laid, steady = build(seed); hi = max(P[:, 1].max() for P, *_ in laid); wide = max(np.hypot(P[:, 0], P[:, 2]).max() for P, *_ in laid); T_ = laid[-1][0].mean(0); good = .86 < hi < 1.25 and steady >= len(laid) - 1 and np.hypot(T_[0], T_[2]) < .1 and T_[1] > hi - .16 and wide < .60 and all(s[6] for s in laid[-4:])
    print('INFO cairn', seed, 'stones', len(laid), 'high', round(hi, 3), 'reach', round(wide, 3), 'lying steady', steady, 'joints open on average', round(float(np.mean([s[5] for s in laid])), 4), 'worst', round(max(s[5] for s in laid), 3), 'GOOD' if good else 'no', round(time.time() - T0, 1), flush=True)
    if good: out, W, tri, dep = finish(laid, seed); want.append(out); c = len(want); snow |= {f'V{c}': W, f'F{c}': tri, f'D{c}': dep}
    seed += 1
json.dump(want, open(H0 + '/game/cairns.json', 'w'), separators=(',', ':')); np.savez(H0 + '/work/cairnsnow.npz', **snow); tr = {k: len(ROCK[k][2]) for k in LAID}
print('INFO', len(want), 'cairns, triangles', [sum(tr[LAID[s['stone']]] for s in c) for c in want], 'snow', [len(snow[f'F{i + 1}']) for i in range(len(want))], os.path.getsize(H0 + '/game/cairns.json'), 'bytes', round(time.time() - T0, 1)); print('DONE')
