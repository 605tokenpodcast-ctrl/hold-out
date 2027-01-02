"""python bird2.py <owl|grouse|jay|loon>: the light one: the sculpt cut down, unwrapped, baked, hung on the joints, and feathers laid on it like tiles."""
from where import WORK
import pickle, sys, time; from common import *; import feather, tuft; from skin import *; from bird_forms import BIRDS, P0, beasts, rgb, step; from scipy.spatial import cKDTree
name = sys.argv[1]; Q = BIRDS[name]; T0 = time.time(); tick = lambda s: print(name, s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(4); S = beasts.SPEC[name]
if not os.path.exists(T + 'feather.png'): feather.draw(T + 'feather')
H = pickle.load(open(f'{WORK}/{name}_hi.pkl', 'rb')); solid = Q['parts'][0][1]; fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2; k = Q['scale']; WET = ('eye', 'pupil'); barbs = (80 / k, 26 / k, 80 / k); even = Q.get('even', (0.62, 1.08)); vary = Q.get('vary', 0.18)      # how bright a feather is at root and tip, and how much one differs from the next
if 'folded' in H: V_, F_, N_, C_ = H['folded']; q = C_.mean(1); H['folded'] = (V_, F_, N_, np.clip(C_ * np.maximum(1, 0.8 * np.median(q) / np.maximum(q, 0.01))[:, None], 0, 1))      # a wing's edges lie against the body, but not in the dark
fine = rough_hi('down', [barbs], 0.35, 0.003 * k); plain = bpy.data.materials.new('plain'); plain.use_nodes = True; colr = emit('colour'); soft = emit('softcol', grain=[barbs], depth=0.25); pairs, low = [], {}
for n, _, _, _, _, want, reach, *_ in Q['parts']:
    V, F, N, C = H[n]; lo = mesh(n, b(V), F); reduce(lo, want); low[n] = lo
    if n not in WET: hi = mesh(n + '_hi', b(V), F, col=lin(C)); pairs.append((hi, lo, {'EMIT': soft if n in ('body', 'folded') else colr, 'NORMAL': fine if n in ('body', 'folded') else plain}, reach))
names = [q[0] for q in S['bones']]; W8 = {}
Y = {**S['wing'], **Q.get('wing', {})} if S['wing'] else None
for n, o in low.items(): only = next((q[7] for q in Q['parts'] if q[0] == n and len(q) > 7), None); v, f = tris_of(o); W8[n] = beasts.bone_weights(S, n if n == 'folded' else 'body', g(v), f, only)
sheet = np.asarray(bpy.data.images.load(T + 'feather.png').pixels, np.float32).reshape(1024, 1024, 4); frames = {}
def grown(P, N, D, X, L, W, up, sink, flip, C, cell, C1, rows=Q.get('drawn', (18, 5))[0], cols=Q.get('drawn', (18, 5))[1]):
    """The same feathers cut to their outlines, in triangles fine enough to carry the drawing in their corners."""
    edge = []; t = np.linspace(0.06, 0.985, rows); n = len(P)
    for c in range(8): a = sheet[(1 - c // 4) * 512:(2 - c // 4) * 512, c % 4 * 256:(c % 4 + 1) * 256, 3][(t * 511).astype(int)] > 0.55; edge.append([(q.argmax(), 255 - q[::-1].argmax()) if q.any() else (127, 129) for q in a])
    e = np.array(edge)[cell]; u = e[..., :1] + (e[..., 1:] - e[..., :1]) * np.linspace(0.04, 0.96, cols); x = (u / 255 * 2 - 1) * flip[:, None, None]; tt = t[None, :, None]
    v = (P - N * 0)[:, None, None] + N[:, None, None] * ((L * up)[:, None, None] * tt - sink * (1 - tt) + (1 - x * x) * (0.06 * W)[:, None, None])[..., None] + D[:, None, None] * (L[:, None, None] * (tt - 0.12))[..., None] * 1.0 + X[:, None, None] * (x * (W / 2)[:, None, None])[..., None]
    px = sheet[((1 - cell // 4)[:, None, None] * 512 + (tt * 511)).astype(int) + 0 * u.astype(int), (cell % 4)[:, None, None] * 256 + u.astype(int), 0]; col = (C[:, None, None] * (1 - tt[..., None]) + C1[:, None, None] * tt[..., None]) * (px ** 2.2 * (even[0] + (even[1] - even[0]) * tt))[..., None]
    i = np.arange(rows * cols).reshape(rows, cols); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); tris = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); fs = (np.arange(n)[:, None, None] * rows * cols + tris); fs = np.where((flip < 0)[:, None, None], fs, fs[..., ::-1]); return v.reshape(-1, 3), fs.reshape(-1, 3), col.reshape(-1, 3)
from mathutils.bvhtree import BVHTree
def over(o, q, N, far_=0.02):
    """How high places stand over the light mesh, along the way the skin faces there."""
    v, f = tris_of(o); t = BVHTree.FromPolygons(g(v).tolist(), f.tolist()); out = np.full(len(q), 1.0)
    for i, (a, n) in enumerate(zip(q + N * far_, N)): h = t.ray_cast(a.tolist(), (-n).tolist(), far_ * 2); out[i] = h[3] - far_ if h[0] else 1.0
    return out
def plumes(P, N, D, L, W, C, cell, lift, sink, wild, part=None, tips=None, few=0, taper=None):
    """One feather at each place: from its quill at P along D. Darker at the root, where the next one up lies over it. The first `few` take the light and the colour at their tips from the skin there, so none shows as a tile of its own."""
    n = len(P); D = D + np.cross(N, D) * r.normal(0, wild, n)[:, None]; D = D - N * (D * N).sum(1)[:, None]; D /= np.maximum(np.linalg.norm(D, axis=1), 1e-9)[:, None]; X = np.cross(N, D); flip = np.where(r.random(n) < 0.5, 1, -1); up = lift * r.uniform(0.6, 1.4, n); V, U, K = [], [], []
    N1, C1 = N.copy(), C.copy()
    if few:
        P = P.copy(); h_ = over(low[part], P[:few], N[:few], 0.03 * k); P[:few] += N[:few] * np.clip(0.0015 * k - h_, 0, 0.02 * k)[:, None]      # where the light mesh bridges a hollow it stands over the sculpt
        # They lie along the body: none dips into a hollow or stands off a bulge
        for _ in range(3): tip = (P + D * (L * 0.88)[:, None] + N * (L * up)[:, None])[:few]; d = np.minimum(next(q[1] for q in Q['parts'] if q[0] == part)(tip), over(low[part], tip, N[:few], 0.06 * k)); w_ = lift * L[:few]; up[:few] = np.clip(up[:few] + np.where(d < w_, w_ - d, (w_ - d) * 0.3) / L[:few], -0.25, 0.8)
        V_, _, N_, C_ = H[part]; i = cKDTree(V_).query((P + D * (L * 0.88)[:, None] + N * (L * up)[:, None])[:few])[1]; N1[:few] = N[:few] * 0.35 + N_[i] * 0.65; N1 /= np.linalg.norm(N1, axis=1)[:, None]; was = lin(C_[cKDTree(V_).query(P[:few])[1]]); C1[:few] = np.where((cell[:few] == P0['spotted'])[:, None], C[:few], C[:few] * np.clip((lin(C_[i]) + 0.004) / (was + 0.004), 0.05, 20) * 0.8 + C[:few] * 0.2)
    if part: frames[part] = (P, N, D, X, L, W, up, sink, flip, C, cell, C1)
    for t in (0, 1):
        q = P - N * sink * (1 - t) + D * (L * (t - 0.12))[:, None] + N * (L * up * t)[:, None]
        for sd in (-1, 1): V.append(q + X * (sd * W / 2 * (taper if t and taper is not None else 1))[:, None]); U.append(np.stack([(cell % 4 + 0.5 + sd * flip * 0.485) / 4, (1 - cell // 4 + 0.006 + t * 0.988) / 2], 1)); K.append((C1 if t else C) * (even[t] if not t or tips is None else even[t] * tips[:, None]))
    i = np.arange(n)[:, None] * 4; return np.stack(V, 1).reshape(-1, 3), i + [2, 3, 1, 0], np.stack(U, 1).reshape(-1, 2), np.stack([N, N, N1, N1], 1).reshape(-1, 3), np.stack(K, 1).reshape(-1, 3), np.repeat(np.arange(n), 4)
def laid(part, how, wide, gap):
    """Feathers spaced as they're long: none nearer another than `gap` of its length. With `most`, spaced as wide as it takes to need no more than that; with `rows`, a wing's own rows of coverts and flight feathers laid as well."""
    V, F, N, C = H[part]; L, D, cell, grows = how(V, N); grows = grows & (solid(V) > 0.001) if part == 'folded' else grows; tri, B = tuft.sow(V, F, N, (grows + (0.2 if part in Q.get('rows', {}) or part in Q.get('set', {}) else 0)) / L ** 2, 60000, r); at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1); P, l = at(V), at(L); tree = cKDTree(P); most = Q.get('most', {}).get(part, 10 ** 9); rows = Q.get('rows', {}).get(part, []); own = Q.get('set', {}).get(part, [])      # `set`: single feathers, each at its own place
    while True:
        keep = []; gone = ~grows[tri].all(1)
        for i in range(len(P)):
            if gone[i]: continue
            keep.append(i); gone[tree.query_ball_point(P[i], l[i] * gap)] = True
        if len(keep) + 2 * len(rows) + len(own) <= most: break
        gap *= 1.02
    few = len(keep)
    if own: keep += tree.query(np.array([q[:3] for q in own], float))[1].tolist()
    if rows:
        out = at(N)[:, 0] * np.sign(P[:, 0]) > 0.25
        for sd in (-1, 1): ok = np.flatnonzero(out & (np.sign(P[:, 0]) == sd)); keep += [int(ok[np.argmin((P[ok, 2] - z) ** 2 + (P[ok, 1] - y) ** 2)]) for z, y, *_ in rows]
    keep = A_(keep); tri, B = tri[keep], B[keep]; at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1); lv, lf = tris_of(low[part]); lv = g(lv); ln = np.empty(len(lv) * 3, np.float32); low[part].data.vertices.foreach_get('normal', ln); ln = g(ln.reshape(-1, 3)); near = cKDTree(lv).query(P[keep])[1]
    n_ = at(N) * 0.5 + ln[near] * 0.5; along = D[tri[:, 0]] / np.linalg.norm(D[tri[:, 0]], axis=1)[:, None]
    if part == 'folded': n_ = n_ - along * np.maximum(0, (n_ * along).sum(1))[:, None] * 0.92            # at a wing's tip they still point along it
    n_ /= np.linalg.norm(n_, axis=1)[:, None]; l = l[keep] * r.uniform(0.85, 1.15, len(keep)); c = lin(at(C)) * Q['curl'] * r.uniform(1 - vary, 1 + vary, len(keep))[:, None]; ce = cell[tri[:, 0]].copy(); wd = np.full(len(keep), float(wide)); dr = D[tri[:, 0]].copy(); wl = 0.07; tips = None; c = np.where((ce == P0['spotted'])[:, None], [0.72, 0.75, 0.74], c)
    at_ = P[keep]; W_ = l * wd
    if rows:                                       # place along and up, length, width, kind, slope, how far out it lies, brightness, brightness of its tip
        R = np.array([q for _ in (0, 1) for q in rows], float); i = slice(few, None); l[i] = R[:, 2] * r.uniform(0.97, 1.03, len(R)); W_ = l * wd; W_[i] = R[:, 3]; ce[i] = R[:, 4].astype(int); dr[i] = np.stack([-0.08 * np.sign(at_[i, 0]), R[:, 5], 0 * R[:, 5] + 1], 1); sg = np.sign(at_[i, 0]); wing_ = next(q[1] for q in Q['parts'] if q[0] == part); at_i = P[keep][i]; dr[i, 0] = 0; dr[i] /= np.linalg.norm(dr[i], axis=1)[:, None]
        for _ in range(6): t_ = dr[i] / np.linalg.norm(dr[i], axis=1)[:, None]; tip = at_i + t_ * (l[i] * 0.88)[:, None]; dr[i, 0] = sg * np.clip(sg * dr[i, 0] - (np.minimum(wing_(tip), solid(tip)) - 0.004 * k - 0.045 * l[i]) / l[i] * 0.8, -0.45, 0.2)      # each comes in or out till its tip lies on the wing, or past that on the body
        t_ = dr[i] / np.linalg.norm(dr[i], axis=1)[:, None]; n_[i] -= t_ * (n_[i] * t_).sum(1)[:, None]; n_[i] /= np.linalg.norm(n_[i], axis=1)[:, None]; mid = np.median(c, 0); c = np.maximum(c, mid * 0.6); c[i] = mid * R[:, 7:8] * r.uniform(1 - vary, 1 + vary, len(R))[:, None]; tips = np.ones(len(keep)); tips[i] = R[:, 8]; at_ = at_.copy(); at_[i] += n_[i] * (R[:, 6] + np.clip(0.004 * k - over(low[part], at_[i], n_[i], 0.04 * k), 0, 0.03 * k))[:, None]; wl = np.full(len(keep), 0.07); wl[i] = 0.015
    if own:                                        # place (three), length, width, kind, the way it lies (three), brightness, and whether of the colour painted there (1) or white (0)
        R = np.array([q[3:] for q in own], float); i = slice(few, None); l[i] = R[:, 0]; W_ = l * wd; W_[i] = R[:, 1]; ce[i] = R[:, 2].astype(int); dr[i] = R[:, 3:6]; c[i] = np.where(R[:, 7:8] > 0.5, c[i], [0.72, 0.75, 0.74]) * R[:, 6:7]; wl = np.full(len(keep), 0.07); wl[i] = 0.02
    q = plumes(at_, n_, dr, l, W_, c, ce, 0.045, 0.002 * k, wl, part, tips, few); singles[part] = few; return (*q[:5], W8[part][0][near][q[5]], W8[part][1][near][q[5]])
A_ = np.array; singles = {}
if 'skull' in Q:                                   # flying level: all of the skull goes with the head, from this far forward
    v = g(tris_of(low['body'])[0]); h = step(*Q['skull'], v[:, 2]); w, j = W8['body']; w, j = w.copy(), j.copy(); front = v[:, 2] < 0.05; w[front] = 0; j[front] = 0; w[front, 0], w[front, 1] = 1 - h[front], h[front]; j[front, 0], j[front, 1] = names.index('body'), names.index('head'); W8['body'] = (w, j)
sets = {p: laid(p, *a) for p, a in Q['plumage'].items()}
pickle.dump((frames, singles), open(f'{WORK}/{name}_laid.pkl', 'wb'))      # (for plume.py)
# the tail: a closed fan, the middle feathers on top
at0, n, l, w, d, kind, c, wf = Q['tail']; u = np.linspace(-1, 1, n); o_ = np.argsort(-np.abs(u)); u = u[o_]; d = A_(d, float) / np.linalg.norm(d); up = np.cross(d, [1.0, 0, 0]); up *= -1 if up @ A_([0, 1.0, 0.9]) < 0 else 1; tp, tn, td, tl = [], [], [], []
for j, s in enumerate(u): tp.append(A_(at0) + A_([s * w * 0.55, 0, 0]) - up * abs(s) * w * 0.12 + up * j * 0.012 * wf); tn.append(up + A_([s * 0.25, 0, 0])); td.append(d + A_([s * w * 0.75 / l, 0, 0])); tl.append(l * (1.08 - Q.get('wedge', 0.12) * s * s))
tn = A_(tn); tn /= np.linalg.norm(tn, axis=1)[:, None]; tc = np.tile(lin(rgb(c)) * Q['curl'], (n, 1)) * r.uniform(0.9, 1.1, n)[:, None]; q = plumes(A_(tp), tn, A_(td), A_(tl), np.full(n, wf), tc, np.full(n, P0[kind]), 0.0, 0, 0, None, np.full(n, float(Q['tailtip'])) if 'tailtip' in Q else None); m = len(q[0]); tw = np.zeros((m, sets['body'][5].shape[1])); tw[:, 0] = 1; tj = np.full(tw.shape, names.index('tail')); tail = (*q[:5], tw, tj)
# the open wings: every feather its own, in the three rows ../beasts.py has, each tipped a little over the next
rows = []; opened = None
if Y:
    sh, el, wr, tp = (A_(q, float) for q in Y['joints']); z, n1, n2 = Y['size'], Y['secondaries'], Y['primaries']
    for layer, (ls, ww, lift, co) in enumerate(((1.0, 1.0, 0.0, Y['flight']), (0.58, 1.25, 0.012, Y['covert']), (0.34, 1.35, 0.02, Y['arm']), *([(0.52, 1.3, -0.012, Y['covert'])] if Q.get('lining') else []))):
        far = P0[Q['open'] if not layer else ('barred' if 'barred' in Q['open'] else 'plain')]; ro = 0.0035 * z
        for i in range(n1): t = (i + 0.5) / n1; j = t * 2; a = sh + (el - sh) * j if j < 1 else el + (wr - el) * (j - 1); rows.append((a + A_([0, lift * z + ro * (i % 2), -0.02 * z]), A_([0.12 + 0.12 * t, 0, 1.0]), Y['chord'] * ls * (0.92 + 0.12 * np.sin(t * 3.1)), Y['width'] * ww * Q.get('broad', 1), co[i % len(co)], 0 if j < 1 else 1, far, 1.0))
        for i in range(n2): t = (i + 0.35) / n2; ang = 0.16 + 1.18 * t ** 1.1; rows.append((wr + (tp - wr) * t * 0.9 + A_([0, lift * z + ro * (i % 2), 0]), A_([np.sin(ang), 0, np.cos(ang)]), Y['chord'] * (1.0 + Y['long'] * np.sin(min(1, t * 1.25) * 1.57)) * ls, Y['width'] * (0.88 if not layer else 1.1) * ww, co[(i + 1) % len(co)], 2, far, 1.0 if layer else 1 - (1 - Q.get('taper', 1)) * step(0.1, 0.45, t)))
def front_edge(sd):
    """The arm itself under its smallest feathers: a rounded edge from the shoulder to the last finger, over the quills and under them. It's painted with the middle of a feather."""
    J_ = [sh, el, wr, tp]; st = [(0, 0.0), (0, 0.5), (1, 0.0), (1, 0.5), (2, 0.0), (2, 0.35), (2, 0.7), (2, 1.0)]; ring = [(-0.021, -0.001), (-0.010, 0.0115), (0.034, 0.0125), (0.034, -0.0085), (-0.010, -0.0085)]; V, N_, U, W_, J8 = [], [], [], [], []; o = P0['plain']
    for i, (bone, t) in enumerate(st):
        p = J_[bone] + (J_[bone + 1] - J_[bone]) * t; k = (1.15 - 0.75 * i / 7) * z
        for c, (dz, dy) in enumerate(ring):
            V.append((p + A_([0, dy * k * 1.6, dz * k * 1.7])) * A_([sd, 1, 1])); q = A_([0, [0, 0.8, 1, -1, -0.8][c], [-1, -0.6, 0, 0, -0.6][c]], float); N_.append(q / np.linalg.norm(q)); U.append(((o % 4 + 0.56 + 0.05 * c) / 4, (1 - o // 4 + 0.3 + 0.05 * i) / 2)); s = 0.5 if t == 0 and bone else 1.0; W_.append((s, 1 - s)); J8.append((bone, max(0, bone - 1)))
    F_ = [(i * 5 + c, i * 5 + (c + 1) % 5, i * 5 + 5 + (c + 1) % 5, i * 5 + 5 + c) for i in range(7) for c in range(5)]; V, N_ = A_(V), A_(N_); a, d_, c_ = (V[[f[j] for f in F_]] for j in (0, 1, 2)); turn = (np.cross(d_ - a, c_ - a) * N_[[f[0] for f in F_]]).sum(1) < 0
    return V, A_([f[::-1] if x else f for f, x in zip(F_, turn)]), A_(U), N_, np.tile(lin(rgb(Y['arm'][0])) * Q['curl'] * Q.get('edge', 0.9), (len(V), 1)), A_(W_, float), A_(J8)
for sd, side in ((1, 'R'), (-1, 'L')) if Y else ():
    a, d, l, w, co, bone, kind, thin = (list(q) for q in zip(*rows)); pale_ = np.where(np.arange(len(a)) < Y['secondaries'] + Y['primaries'], Q.get('wingtip', 1.0), 1.0); m = A_([sd, 1, 1.0]); dn = A_(d) / np.linalg.norm(d, axis=1)[:, None]; n_ = np.tile([0, 1.0, 0], (len(a), 1)) + np.stack([-0.13 * dn[:, 2], 0 * dn[:, 0], 0.13 * dn[:, 0]], 1); n_ /= np.linalg.norm(n_, axis=1)[:, None]
    if Q.get('lining'): a = A_(a) + dn * (A_(l) * 1.12 * 0.12 - 0.004)[:, None]           # their quills start in the arm, not in front of it
    q = plumes(A_(a) * m, n_ * m, dn * m, A_(l) * 1.12, A_(w) * 2 / 0.72, lin(A_([rgb(x) for x in co])) * Q['curl'] * Q.get('pale', 1) * r.uniform(0.92, 1.08, len(a))[:, None], A_(kind), 0.0, 0, 0, tips=pale_, taper=A_(thin)); ww = np.zeros((len(q[0]), tw.shape[1])); ww[:, 0] = 1; wj = np.repeat([names.index(f'wing{side}{x}') for x in bone], 4)[:, None] * np.ones(ww.shape, int)
    if Q.get('lining'):
        e = front_edge(sd); m_ = len(q[0]); w_, j_ = np.zeros((len(e[0]), ww.shape[1])), np.zeros((len(e[0]), ww.shape[1]), int); w_[:, :2] = e[5]; j_[:, :2] = np.vectorize(lambda x: names.index(f'wing{side}{x}'))(e[6]); q = (np.concatenate([q[0], e[0]]), np.concatenate([q[1], e[1] + m_]), *(np.concatenate([q[i], e[i]]) for i in (2, 3, 4))); ww, wj = np.concatenate([ww, w_]), np.concatenate([wj, j_])
    one = (*q[:5], ww, wj); opened = one if opened is None else tuple(np.concatenate([x, y + (len(opened[0]) if i == 1 else 0)]) for i, (x, y) in enumerate(zip(opened, one)))
# Each feather is baked into the picture of the skin as well, so the bird looks feathered from any distance and with any number of them drawn.
for n, (V, F, N, C) in ((n, H[n]) for n in ('body', 'folded') if n in H):
    v, f, c = grown(*frames[n]); hi, i = next((q[0], i) for i, q in enumerate(pairs) if q[1] is low[n]); bpy.data.objects.remove(hi); pairs[i] = (mesh(n + '_hi', b(np.concatenate([V, v])), np.concatenate([F, f + len(V)]), col=np.concatenate([lin(C) * Q.get('under', 1.0), c])), *pairs[i][1:])
unwrap([lo for _, lo, *_ in pairs], margin=0.006, snug=True); unwrap([low[n] for n in low if n in WET]); im = bake(pairs, name, 2048, T + name, margin=5); tick('baked')
for hi, *_ in pairs: bpy.data.objects.remove(hi)
bones = [(q[0], q[1], q[2]) for q in S['bones']]; rig = armature(bones); skin = surface('hide', im['EMIT'], im['NORMAL'], 0.95); objs = [rig]
for n, o in low.items():
    m = skin
    if n in WET: m = surface(n, None, None, 0.08); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(H[n][3]).max(0), 1)
    o.data.materials.clear(); o.data.materials.append(m); bind(o, rig, names, *W8[n]); objs.append(o)
fur = surface('feathers', pic('feather', T + 'feather.png'), None, 0.95, alpha=True)
# From far off and at low settings only some of the feathers are drawn, so the tail has a mesh of its own that's always all there.
for n_, (v, f, uv, nn, cc, W, J) in (('coat', sets['body']), *([('wingcoat', sets['folded'])] if 'folded' in sets else []), ('tail', tail), *([('spread', opened)] if Y else [])): fo = mesh(n_, b(v), f, uv, cc, fur, b(nn)); bind(fo, rig, names, W, J); objs.append(fo); print(name, n_, len(v) // 4, 'feathers')
save(name, objs); tick('saved')
