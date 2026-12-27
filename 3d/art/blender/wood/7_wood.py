"""Firewood: single pieces (rounds, halves, quarters), a chopping block with its chips, and how eighteen of them lie on a pile. game/wood.glb on the game's own timber picture (timber.webp), game/woodpile.json for the lie.
Game space: metres, y up. A piece runs along z about its own middle.    blender -b --python 7_wood.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, json, bpy; from props import *; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
BU, SU, EU, EV, ER = (16 / 1024, 368 / 1024), (400 / 1024, 752 / 1024), 896 / 1024, .75, .47                 # TIMBER in kit.ts
BARK, WOOD, ENDS = lin(rgb('#a39a8f')), lin(rgb('#c4ad8c')), lin(rgb('#b8a282')); P = {}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
class Bag:
    def __init__(s): s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N):
        V, N = A(V), unit(A(N)); G = []
        for f in F:
            for t in ([f] if len(f) == 3 else [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]):
                n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
                if np.linalg.norm(n) > 1e-9: G.append(t if n @ N[list(t)].sum(0) > 0 else t[::-1])
        s.V.append(V); s.T.append(A(T)); s.C.append(np.clip(A(C), 0, 1)); s.N.append(N); s.F += [[i + s.n for i in t] for t in G]; s.n += len(V)
def section(kind, r, q):
    """Its cross-section, anticlockwise: points, and for each side whether it's bark (True) or split."""
    k = {'round': 11, 'half': 7, 'quarter': 5}[kind]; span = {'round': 2 * np.pi, 'half': np.pi, 'quarter': np.pi / 2}[kind] * (1 if kind == 'round' else q.uniform(.86, 1.08)); f = q.uniform(0, 6.28, 2)
    a = np.linspace(0, span, k + (kind != 'round'), endpoint=kind != 'round'); R = r * (1 + .05 * np.sin(2 * a + f[0]) + .035 * np.sin(5 * a + f[1])); p = np.c_[np.cos(a) * R, np.sin(a) * R]
    if kind == 'round': return p, [True] * k
    if kind == 'half': m = p[-1] * .5 + p[0] * .5 + [0, q.uniform(-.06, .05) * r]; return np.vstack([p, m]), [True] * k + [False] * 2      # split a little out of true
    return np.vstack([p, [q.uniform(-.06, .06) * r, q.uniform(-.06, .06) * r]]), [True] * k + [False] * 2
def piece(name, kind, r, L, seed):
    q = np.random.default_rng(seed); S, side = section(kind, r, q); S = S - (S.max(0) + S.min(0)) / 2; n = len(S); B = P.setdefault(name, Bag()); zs = A([-.5, -.2, .15, .5]) * L; f = q.uniform(0, 6.28, 3); tone = q.uniform(.88, 1.08); c = S.mean(0)
    def at(i, z): t = z / L; p = S[i % n] * (1 + .04 * np.sin(t * 5 + f[0]) - .06 * t); return A([p[0] + .012 * np.sin(t * 4 + f[1]), p[1] + .010 * np.sin(t * 3.4 + f[2]), z + (.035 * r / .1 * np.sin(np.arctan2(*S[i % n]) + f[0]) if abs(t) > .4 else 0)])
    girth = np.r_[0, np.cumsum(np.linalg.norm(np.roll(S, -1, 0) - S, axis=1))]
    for i in range(n):
        j = (i + 1) % n; e = S[j] - S[i]; nn = A([e[1], -e[0], 0]); V, T, C, N = [], [], [], []
        for z in zs:
            for k, g_ in ((i, girth[i]), (j, girth[i + 1])):
                own = A([S[k][0] - c[0], S[k][1] - c[1], 0]); V.append(at(k, z)); N.append(own if side[i] and kind == 'round' else unit(nn) * .55 + unit(own) * .45 if side[i] else nn); u = BU if side[i] else SU; T.append((u[0] + (g_ / girth[-1] if side[i] else (g_ - girth[i] + .02) / .32 % 1) * (u[1] - u[0]), 1 - (z / .95 + seed * .37)))
                C.append((BARK if side[i] else WOOD) * tone * (1 + .10 * np.sin(z * 9 + k + f[1])) * (.86 if abs(z) > .45 * L and side[i] else 1))
        B.add(V, grid(4, 2), T, C, N)
    R = max(np.linalg.norm(S - c, axis=1)); o = q.uniform(0, 6.28)
    for z, w in ((-L / 2, -1), (L / 2, 1)):
        # the rings run round where the tree's heart was: the middle of a round, the corner of a split piece
        heart = c if kind == 'round' else (S[-1] if kind == 'quarter' else (S[0] + S[-2]) / 2); reach = max(np.linalg.norm(S - heart, axis=1)); V = [at(i, z) for i in range(n)]; B.add(V, [tuple(range(n))], [(EU + ((S[i] - heart)[0] * np.cos(o) - (S[i] - heart)[1] * np.sin(o)) / reach * ER * .2425, 1 - (EV + ((S[i] - heart)[0] * np.sin(o) + (S[i] - heart)[1] * np.cos(o)) / reach * ER * .485)) for i in range(n)], [ENDS * tone * q.uniform(.92, 1.06)] * n, [[0, 0, w]] * n)
    return np.array([at(i, z)[:2] for i in range(n) for z in zs])
KINDS = [('round1', 'round', .098), ('round2', 'round', .076), ('half1', 'half', .132), ('half2', 'half', .118), ('quarter1', 'quarter', .160), ('quarter2', 'quarter', .142), ('quarter3', 'quarter', .150)]
SEC = {n: piece(n, k, r, 1.22, 30 + i * 7) for i, (n, k, r) in enumerate(KINDS)}
# ---- the pile: each piece let down where it lies lowest and leaves the least room under it; all run the same way, so it's a matter of their ends' outlines
STEP = .005; X = np.arange(-.80, .80 + STEP / 2, STEP); top = np.zeros(len(X)); q = np.random.default_rng(12); lie = []; tops = {}
def outline(pts):
    from scipy.spatial import ConvexHull
    h = pts[ConvexHull(pts).vertices]; x0, x1 = h[:, 0].min(), h[:, 0].max(); g_ = X[(X >= x0) & (X <= x1)]; lo, hi = np.full(len(g_), 9.), np.full(len(g_), -9.)
    for a, c in zip(h, np.roll(h, -1, 0)):
        if abs(a[0] - c[0]) < 1e-9: continue
        m = (g_ >= min(a[0], c[0]) - 1e-9) & (g_ <= max(a[0], c[0]) + 1e-9); y = a[1] + (g_[m] - a[0]) / (c[0] - a[0]) * (c[1] - a[1]); lo[m] = np.minimum(lo[m], y); hi[m] = np.maximum(hi[m], y)
    ok = lo < 8; return g_[ok], lo[ok], hi[ok]
NAMES = ['round1', 'quarter1', 'half1', 'round2', 'half2', 'quarter2', 'half1', 'round1', 'quarter3', 'quarter1', 'round2', 'half2', 'quarter2', 'round1', 'quarter3', 'half1', 'quarter1', 'round2']
for k, name in enumerate(NAMES):
    room = .74 if k < 6 else .64 if k < 11 else .52; best = None
    for turn in np.linspace(0, 2 * np.pi, 24, endpoint=False) + q.uniform(0, .2):
        c_, s_ = np.cos(turn), np.sin(turn); pts = SEC[name] @ A([[c_, s_], [-s_, c_]]); _, lo, hi = outline(pts - [pts[:, 0].min() - X[0], 0])
        for x in np.arange(-room, room, .02):
            p = pts + [x, 0]
            if p[:, 0].min() < -room or p[:, 0].max() > room: continue
            i0 = int(round((p[:, 0].min() - X[0]) / STEP)); n = min(len(lo), len(X) - i0); t = top[i0:i0 + n]; y = (t - lo[:n]).max(); gap = (y + lo[:n] - t).sum() * STEP; touch = np.where(y + lo[:n] - t < .006)[0]; mid = n / 2; steady = touch.min() <= mid <= touch.max(); score = (y + hi[:n]).max() + 5 * gap + (0 if steady else .25)
            if best is None or score < best[0]: best = (score, x, y, turn, i0, n, hi[:n])
    _, x, y, turn, i0, n, hi = best; top[i0:i0 + n] = np.maximum(top[i0:i0 + n], y + hi); r = dict((a, c) for a, _, c in KINDS)[name]
    e_ = SEC[name] @ A([[np.cos(turn), np.sin(turn)], [-np.sin(turn), np.cos(turn)]]) + [x, y]; lie.append(dict(span=[round(float(v), 3) for v in (e_[:, 0].min(), e_[:, 0].max(), e_[:, 1].min(), e_[:, 1].max())], piece=name, at=[round(float(x), 4), round(float(y), 4), round(float(q.uniform(-.09, .09)), 4)], turn=round(float(turn), 4), flip=bool(q.random() < .5) and name.startswith('round')))
    if k + 1 in (6, 11, 18): tops[k + 1] = [round(float(top.max()), 3), round(float(X[top > .05].min()), 2), round(float(X[top > .05].max()), 2)]
# ---- the chopping block, and what flies off it
B = P.setdefault('block', Bag()); q = np.random.default_rng(5); n = 16; f = q.uniform(0, 6.28, 3); a = np.arange(n + 1) % n / n * 2 * np.pi; rr = .215 * (1 + .05 * np.sin(2 * a + f[0]) + .03 * np.sin(5 * a + f[1])); V, T, C, N = [], [], [], []
for y, k in ((-.10, 1.16), (.06, 1.05), (.22, 1.), (.385, .99), (.40, .955)):
    for j in range(n + 1): V.append([np.cos(a[j]) * rr[j] * k, y + (.012 * np.sin(a[j] + 1) if y > .3 else 0), np.sin(a[j]) * rr[j] * k]); T.append((BU[0] + j / n * 2 % 1.0001 * (BU[1] - BU[0]) if j < n else BU[1], 1 - y / .9)); C.append(BARK * (.95 if y > .1 else .55) if y < .39 else ENDS * .9); N.append([np.cos(a[j]), .5 if y > .39 else .05, np.sin(a[j])])
B.add(V, grid(5, n + 1), T, C, N); c0 = [V[4 * (n + 1) + j] for j in range(n)]
B.add(c0, [tuple(range(n))], [(EU + np.cos(a[j]) * ER * .2425, 1 - (EV + np.sin(a[j]) * ER * .485)) for j in range(n)], [ENDS * .92] * n, [[0, 1, 0]] * n)
for i in range(7):                                                                                           # cuts the axe has left in it
    t, x, z, l = q.uniform(-.5, .5), q.uniform(-.1, .1), q.uniform(-.1, .1), q.uniform(.05, .10); d, s = A([np.cos(t), 0, np.sin(t)]), A([-np.sin(t), 0, np.cos(t)]); c = A([x, .414, z]); B.add([c - d * l, c + s * .005, c + d * l, c - s * .005], [(0, 1, 2, 3)], [(SU[0] + .02, .5)] * 4, [WOOD * .10] * 4, [[0, 1, 0]] * 4)
B = P.setdefault('chips', Bag())
for i in range(34):
    a_, d = q.uniform(0, 6.28), .24 + .55 * q.random() ** 1.4; t, l, w, h = q.uniform(0, 6.28), q.uniform(.025, .075), q.uniform(.010, .026), q.uniform(.004, .010); u, v = A([np.cos(t), q.uniform(-.15, .15), np.sin(t)]), A([-np.sin(t), q.uniform(-.2, .2), np.cos(t)]); c = A([np.cos(a_) * d, .012, np.sin(a_) * d]); bark = q.random() < .22; V = [c - u * l - v * w * .4, c - u * l * .8 + v * w, c + u * l * .7 + v * w * .8, c + u * l - v * w * .3, c + A([0, h, 0])]; uv = BU if bark else SU
    B.add(V, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], [(uv[0] + .05 + .1 * k % .3, 1 - .3 * i - .05 * k) for k in range(5)], [(BARK if bark else WOOD * 1.25) * q.uniform(.8, 1.1)] * 5, [[0, 1, 0]] * 5)
# ---- kindling: dead sticks as they were dropped in a heap, lying every way but mostly one
B = P.setdefault('kindling', Bag()); q = np.random.default_rng(21); hgt = 0.
for i in range(11):
    r0 = q.uniform(.008, .017); l = q.uniform(.55, 1.05); t0 = q.normal(0, .20); low = .010 + .05 * (i / 11) ** 1.2; d = A([np.sin(t0), q.uniform(-.035, .035), np.cos(t0)]); m = A([q.normal(0, .07), low + r0, q.uniform(-.08, .08)]); s = unit(np.cross(d, [0, 1, 0])); u = np.cross(s, d); bend = q.uniform(-.035, .035, 2); V, T, C, N = [], [], [], []
    for a_ in (-.5, -.12, .22, .5):
        c = m + d * a_ * l + (s * bend[0] + u * abs(bend[1]) * .5) * (1 - 4 * a_ * a_); rr = r0 * (1 - .55 * (a_ + .5))
        for k in range(6): w = s * np.cos(k * 1.2566) + u * np.sin(k * 1.2566); V.append(c + w * rr); N.append(w); T.append((BU[0] + (.1 * i % .8 + .03 * k) * (BU[1] - BU[0]), 1 - (a_ * l / .95 + i * .31))); C.append(BARK * [1.15, .9, 1.3][i % 3])
    B.add(V, grid(4, 6), T, C, N)
    for e, w in ((0, -1), (3, 1)): B.add([V[e * 6 + k] for k in range(5)], [(0, 1, 2, 3, 4)], [(SU[0] + .05 + .02 * k, .4) for k in range(5)], [WOOD * 1.1] * 5, [d * w] * 5)
bpy.ops.wm.read_factory_settings(use_empty=True); raw = {}
for name, B in P.items(): raw[name] = V, F, T, C, N = np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N); o = mesh(name, b(V), F, T, C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'wood.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); bpy.ops.wm.save_as_mainfile(filepath=WK + 'wood.blend')
json.dump(dict(long=1.22, tops=tops, lie=lie), open(OUT + 'woodpile.json', 'w'))
D = {k: dict(kind='timber', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(C, 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, T, C, N) in raw.items()}; D['lie'] = lie; json.dump(D, open(WK + 'wood.json', 'w'))
print('INFO triangles', {k: len(v[1]) for k, v in raw.items()}, 'pile', sum(len(raw[l['piece']][1]) for l in lie), 'tops', tops, os.path.getsize(OUT + 'wood.glb'), round(time.time() - T0, 1)); print('DONE')
