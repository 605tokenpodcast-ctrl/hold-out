"""The stump of a felled birch: as thick as the birch was, on its own roots, white-barked, with bark curling loose at the cut. The cut face is the old stump's own, on its own picture. game/birchstump.glb
Game space: metres, y up, the ground at 0.    blender -b --python 9_stump.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, json, bpy; from props import *; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); q = np.random.default_rng(14); J = json.load(open(H0 + '/stump_old.json')); OP, ON, OT = A(J['p']).reshape(-1, 3), A(J['n']).reshape(-1, 3), A(J['uv']).reshape(-1, 2); RUNS = J['runs']['runs']; K = .655
if np.abs(ON).max() > 2: ON = ON / 127
class Bag:
    def __init__(s): s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N):
        V, N = A(V), unit(A(N)); G = []
        for f in F:
            for t in ([f] if len(f) == 3 else [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]):
                n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
                if np.linalg.norm(n) > 1e-10: G.append(t if n @ N[list(t)].sum(0) > 0 else t[::-1])
        s.V.append(V); s.T.append(A(T)); s.C.append(np.clip(A(C), 0, 1)); s.N.append(N); s.F += [[i + s.n for i in t] for t in G]; s.n += len(V)
# the birch's own line and girth (birch() in flora2.py)
ax = lambda y: np.stack([.09 * np.sin(y * .8 + .4) - .035, y, .07 * np.sin(y * .62 + 2) - .064], -1); girth = lambda y: .128 * (1 - np.clip(y / 8.7, 0, 1)) ** .8 + .006
T0_ = unit(ax(A(-.05)) - ax(A(-.35))); Q0 = unit(np.cross(T0_, [.3, .1, 1])); U0 = np.cross(T0_, Q0)
def foot(y, a): low = np.clip(1 - y / .55, 0, 1.5); k = (a + .5) / (2 * np.pi) * 4; return 1 + .04 * np.sin(3 * a + y * 2) + low ** 3 * (.22 + 1.1 * np.abs(np.sin(np.pi * (k % 1))) ** 1.6 * A([.7, 1, .55, .85])[np.floor(k).astype(int) % 4])
def around(y, a, more=1.): return ax(y) + (Q0 * np.cos(a)[..., None] + U0 * np.sin(a)[..., None]) * (girth(y) * foot(y, a) * more)[..., None]
def face(run):
    """The old stump's cut: its triangles, the rim they end at (in order round), all drawn in to the birch's girth."""
    a, n = RUNS[run]; I = A(J['i'][a:a + n]).astype(int).reshape(-1, 3); P = OP[I]; c = P.mean(1); fn = unit(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])); keep = (P[:, :, 1].min(1) > .2) & (np.hypot(P[:, :, 0], P[:, :, 2]).max(1) < .188); I = I[keep]; wk = {}; w = {i: wk.setdefault(tuple(np.round(OP[i], 4)), i) for i in np.unique(I)}; E = {}
    for t in I:
        t = [w[i] for i in t]
        for i in range(3): E[(t[i], t[(i + 1) % 3])] = 1
    nx = {}; [nx.setdefault(a_, []).append(b_) for a_, b_ in E if (b_, a_) not in E]; best = []
    while nx:
        s = next(iter(nx)); L = [s]; x = nx[s].pop(); nx = {k: v for k, v in nx.items() if v}
        while x != s and x in nx: L.append(x); y = nx[x].pop(); nx = {k: v for k, v in nx.items() if v}; x = y
        if len(L) > len(best): best = L
    return I, best
def stump(run, levels, curls):
    I, rim = face(run); W, S = Bag(), Bag(); used = np.unique(I); inv = {j: i for i, j in enumerate(used)}; O = ax(A(.38)) * [1, 0, 1]
    ang = lambda P: np.arctan2((A(P) - O) @ U0, (A(P) - O) @ Q0); old = .205; cut = lambda x: np.where(x > .035, .385 - .42 * (x - .035), .375)
    def pull(P):                                                                     # the old face drawn in to the birch's own outline
        a = np.arctan2(P[:, 2], P[:, 0]); D = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); y = .30 + (P[:, 1] - .30) * .8; g = girth(y) * foot(y, ang(O + D)); return O + D * (np.hypot(P[:, 0], P[:, 2]) / old * g)[:, None] + np.stack([0 * a, y, 0 * a], 1)
    V = pull(OP[used]); W.add(V, [[inv[j] for j in t] for t in I], OT[used], np.ones((len(used), 3)), ON[used] * [1, 1.2, 1]); R = OP[rim]; o = np.argsort(ang(pull(R))); R = R[o]; rd = np.arctan2(R[:, 2], R[:, 0]); E = np.stack([np.cos(rd) * old, 0 * rd, np.sin(rd) * old], 1); E[:, 1] = cut(E[:, 0] * .8 + E[:, 2] * .6); LV, RV = pull(R), pull(E)
    a = ang(RV); a = np.unwrap(a); n = len(a); cl = np.r_[np.arange(n), 0]; aa = np.r_[a, a[0] + 2 * np.pi]; out = Q0 * np.cos(aa)[:, None] + U0 * np.sin(aa)[:, None]; rr = np.hypot(OP[used][:, 0], OP[used][:, 2]); pale = OT[used][np.argsort(np.abs(rr - .165))[:1]]                  # the paler young wood by the bark: one spot of the picture
    W.add(np.vstack([LV[cl], RV[cl]]), grid(2, n + 1), np.tile(pale, (2 * n + 2, 1)), np.vstack([np.ones((n + 1, 3)), np.full((n + 1, 3), .9)]), np.vstack([out * .1 + [0, 1, 0], out * .35 + [0, 1, 0]]))
    lip = RV[cl] - out * .0045 * (1 if run < 2 else 0)
    # wood just under the bark, for when the deep snow draws the bark in at the foot
    W.add(np.vstack([RV[cl], lip - [0, .05, 0]]), grid(2, n + 1), np.tile(pale, (2 * n + 2, 1)), np.full((2 * n + 2, 3), .72), np.vstack([out, out]))
    ys = A(levels); top = RV[cl]; rows, N, C, T = [], [], [], []; dark = lambda y: .46 + .54 * np.clip((y + .05) / .42, 0, 1)
    for i, t in enumerate(ys):
        y = top[:, 1] * (1 - t) + -.30 * t; p = around(y, aa, 1.0) + out * (.0035 if 0 < i else .002) ; rows.append(top + out * .003 if i == 0 else p); C.append(np.ones((n + 1, 3)) * (dark(y) * (.86 if i == 0 else 1))[:, None]); T.append(np.stack([aa / (2 * np.pi), 1 - (y * .6 + .37)], 1))
    G = A(rows); du = np.gradient(G, axis=1); du[:, 0] = du[:, -1] = G[:, 1] - G[:, -2]; dv = np.gradient(G, axis=0); N = unit(np.cross(du, dv)); N *= np.sign((N * out[None]).sum(-1, keepdims=True)); S.add(G.reshape(-1, 3), grid(len(ys), n + 1), np.vstack(T), np.vstack(C), N.reshape(-1, 3))
    if curls:                                                                        # bark sprung loose at the cut, rolling back on itself: white without, tan within
        for a0, wide, long, turn in ((.5, .42, .085, 3.6), (2.35, .30, .060, 4.4), (4.1, .55, .070, 2.7), (5.35, .22, .050, 4.8)):
            nu, nv = 5, 7; Pv, Nv = [], []; at = np.linspace(a0 - wide / 2, a0 + wide / 2, nu); yt = np.interp(at, aa, RV[cl][:, 1], period=2 * np.pi)
            for j in range(nv):
                s = j / (nv - 1); th = turn * s; r_ = long / turn; w_ = 1 - .35 * s; am = a0 + (at - a0) * w_; e = Q0 * np.cos(am)[:, None] + U0 * np.sin(am)[:, None]; base = around(yt - .052, am) + e * .005; ragged = .006 * np.sin(at * 23 + j) * s
                Pv.append(base + [0, 1, 0] * (.030 * min(1, s * 3) + r_ * np.sin(th) + ragged)[:, None] + e * (r_ * (1 - np.cos(th)))); Nv.append(-(e * -np.cos(th) + A([0, 1, 0]) * np.sin(th)))
            Pv, Nv = A(Pv).reshape(-1, 3), A(Nv).reshape(-1, 3); uv = A([[(at[i]) / (2 * np.pi), 1 - (.6 * (yt[i] - .127 + .5 * long * j / nv) + .37)] for j in range(nv) for i in range(nu)])  # clear of the picture's black scars, which look like holes on them
            S.add(Pv + Nv * .0008, grid(nv, nu), uv, np.full((nu * nv, 3), .92), Nv); S.add(Pv - Nv * .0008, grid(nv, nu), uv, np.tile(lin(rgb('#c08a5c')), (nu * nv, 1)), -Nv)
    return W, S
bpy.ops.wm.read_factory_settings(use_empty=True); raw = {}
for end, run, lv, cu in (('', 0, (0, .06, .2, .36, .52, .66, .8, 1), 1), ('_low', 1, (0, .3, .55, .78, 1), 0), ('_shade', 2, (0, .5, 1), 0)):
    for nm, B, kind in zip(('cut', 'bark'), stump(run, lv, cu), ('dead', 'birch')):
        name = f'birchstump_{nm}{end}'; V, F_, T, C, N = np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N); raw[name] = (kind, V, F_, T, C, N); o = mesh(name, b(V), F_, np.c_[T[:, 0], 1 - T[:, 1]], C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'birchstump.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
json.dump({k: dict(kind=kd, p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(T, 5).ravel().tolist(), c=np.round(C, 4).ravel().tolist(), i=F_.ravel().tolist()) for k, (kd, V, F_, T, C, N) in raw.items()}, open(WK + 'birchstump.json', 'w'))
print('INFO', {k: (len(v[2]), np.round(v[1].min(0), 2).tolist(), np.round(v[1].max(0), 2).tolist()) for k, v in raw.items()}, 'old', [r_[1] // 3 for r_ in RUNS], os.path.getsize(OUT + 'birchstump.glb')); print('DONE')
