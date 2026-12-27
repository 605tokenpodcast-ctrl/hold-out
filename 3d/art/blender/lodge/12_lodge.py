"""The beavers' lodge: a lopsided heap of mud with sticks dragged up it. game/lodgesticks.glb holds the heap and five sticks with gnawed ends (z 0..1, one unit thick); game/lodge.json says where each stick lies.
Game space: metres, y up, the lake's level at 0.    blender -b --python 12_lodge.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, json, bpy; from props import *; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
BU, SU, EU = (16 / 1024, 368 / 1024), (400 / 1024, 752 / 1024), 896 / 1024; L_ = lambda h: lin(rgb(h)); r = np.random.default_rng(12)
# ---- the heap
def high(x, z):
    a = np.arctan2(z, x); d = np.hypot(x / 1.72, z / 1.58) / (1 + .07 * np.sin(a * 2 + .6) + .05 * np.sin(a * 3 + 2.1)); return -.50 + 1.42 * np.clip(1 - d ** 2.1, 0, 1) ** .80 + .07 * np.sin(x * 4.1 + 1) * np.sin(z * 3.7) * np.clip(1.2 - d, 0, 1) + .13 * np.exp(-((x - .35) ** 2 + (z + .3) ** 2) / .18)
R_, K_ = 9, 24; HV, HC = [[0, high(0, 0), 0]], [1.]
for i in range(1, R_ + 1):
    for k in range(K_): a = (k + .5 * (i % 2)) / K_ * 2 * np.pi; d = (i / R_) ** .85 * (1.0 if i < R_ else 1.03); x, z = np.cos(a) * 1.72 * d * (1 + .07 * np.sin(a * 2 + .6) + .05 * np.sin(a * 3 + 2.1)), np.sin(a) * 1.58 * d * (1 + .07 * np.sin(a * 2 + .6) + .05 * np.sin(a * 3 + 2.1)); HV.append([x, high(x, z) + r.normal(0, .018), z]); HC.append(r.uniform(.75, 1.2))
HV = A(HV); HF = [(0, 1 + (k + 1) % K_, 1 + k) for k in range(K_)]
for i in range(R_ - 1):
    for k in range(K_): p, q, s_, t = 1 + i * K_ + k, 1 + i * K_ + (k + 1) % K_, 1 + (i + 1) * K_ + k, 1 + (i + 1) * K_ + (k + 1) % K_; HF += [(p, q, s_), (q, t, s_)]
def tidy(V, F, N): return [t if np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]]) @ N[list(t)].sum(0) > 0 else t[::-1] for t in F if np.linalg.norm(np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])) > 1e-10]
N = np.zeros_like(HV)
for t in HF: n = np.cross(HV[t[1]] - HV[t[0]], HV[t[2]] - HV[t[0]]); n = n if n[1] > 0 else -n; [N.__setitem__(j, N[j] + n) for j in t]
HN = unit(N); I_ = lambda f: np.asarray(f, int); raw = {'lodgeheap': (HV, I_(tidy(HV, HF, HN)), np.c_[HV[:, 0], HV[:, 2]] / 3.5, L_('#4a3d2e') * A(HC)[:, None], HN)}
# ---- the sticks: barked poplar and willow, peeled for the bark and gnawed to a point at the ends
def stick(name, n, bark, bend, kink, seed, stub=False):
    q = np.random.default_rng(seed); V, T, C, NN, F = [], [], [], [], []; zs = A([0, .035, .34, .67, .97, 1]) if n > 3 else A([0, .04, .45, .96, 1]); m_ = len(zs); col = L_('#a39a8f') if bark else L_('#c9bda6'); fresh = L_('#d8c49c'); cx = lambda z: A([bend * np.sin(z * np.pi) + kink * (abs(z - .34) < .1), kink * .7 * (abs(z - .67) < .1), 0.])
    U = BU if bark else SU; off = q.uniform(0, .5)
    for i, z in enumerate(zs):
        tip = i in (0, m_ - 1); rr = (.16 if tip else 1.08 - .3 * z) * (1 if not tip else 1)
        for k in range(n + 1): a = k / n * 2 * np.pi + .2 * i; w = A([np.cos(a), np.sin(a), 0]); wob = 1 + .10 * np.sin(3 * a + i); V.append(cx(z) + w * rr * wob + [0, 0, z]); NN.append(w + ([0, 0, -.02 if i == 0 else .02] if tip else 0)); T.append([U[0] + (off + .5 * k / n) * (U[1] - U[0]), 1 - z * .9]); C.append(fresh if tip else col * (.86 + .28 * q.random()))
    m = n + 1
    for i in range(m_ - 1):
        for k in range(n): F += [(i * m + k, i * m + k + 1, (i + 1) * m + k + 1), (i * m + k, (i + 1) * m + k + 1, (i + 1) * m + k)]
    if stub:                                                                    # a side branch, bitten off short
        c0 = cx(.55) + [.5, .2, .55]; c1 = c0 + [2.6, .9, .035]; j = len(V)
        for c, rr in ((c0, .55), (c1, .34)):
            for k in range(4): a = k * np.pi / 2; V.append(c + A([-.33, .95, 0]) * np.cos(a) * rr + A([0, 0, .02]) * np.sin(a) * rr); NN.append(A([-.33, .95, 0]) * np.cos(a) + A([0, 0, 1.]) * np.sin(a)); T.append([U[0] + .08 + .02 * k, .5 + .04 * rr]); C.append(col if c is c0 else fresh)
        for k in range(4): F += [(j + k, j + (k + 1) % 4, j + 4 + (k + 1) % 4), (j + k, j + 4 + (k + 1) % 4, j + 4 + k)]
        F += [(j + 4, j + 5, j + 6), (j + 4, j + 6, j + 7)]
    V, NN = A(V), unit(A(NN)); flat = V.copy(); raw[name] = V, I_([t for t in F if np.linalg.norm(np.cross(flat[t[1]] - flat[t[0]], flat[t[2]] - flat[t[0]])) > 1e-9]), A(T), A(C), NN
stick('lodgestick0', 5, False, .9, .35, 1); stick('lodgestick1', 5, False, -1.6, .5, 2, True); stick('lodgestick2', 5, True, 1.3, -.4, 3, True); stick('lodgestick3', 3, False, 2.4, .8, 4); stick('lodgestick4', 3, True, -2.6, .6, 5)
for k in list(raw):                                                             # faces out from each stick's own middle line
    if k == 'lodgeheap': continue
    V, F, T, C, NN = raw[k]; raw[k] = V, I_([t if np.cross((V[t[1]] - V[t[0]]) * [1, 1, 40], (V[t[2]] - V[t[0]]) * [1, 1, 40]) @ NN[t].sum(0) > 0 else t[::-1] for t in F.tolist()]), T, C, NN
# ---- where they lie
lie = []; TON = [('#8f897f', .30), ('#a9a195', .28), ('#77716a', .18), ('#c2b69f', .13), ('#e0c99a', .11)]
def put(p, q, th, kind, tone): lie.append([kind, *np.round(p, 3).tolist(), *np.round(q, 3).tolist(), round(float(th), 4), round(float(r.uniform(0, 6.28)), 2), tone])
def tone(): return int(r.choice(5, p=[w for _, w in TON]))
for i in range(380):
    a, d = i * 2.39996, np.sqrt((i + .5) / 380); x, z = np.cos(a) * 1.66 * d, np.sin(a) * 1.52 * d; way = np.arctan2(z, x); run = r.random(); turn = way + (r.normal(0, .5) if run < .42 else r.uniform(-1.6, 1.6)); big = r.random() ** 2.2; th = .009 + .030 * big; l = r.uniform(.15, .36) + .34 * big * (run < .42); D = A([np.cos(turn), np.sin(turn)]) * l; e0, e1 = A([x, z]) - D, A([x, z]) + D
    mid = high(x, z); y0, y1 = high(*e0), high(*e1); y0, y1 = max(y0, mid - l * 1.25), max(y1, mid - l * 1.25); lift = th * .5 + r.uniform(-.02, .035) + max(0, mid - (y0 + y1) / 2) * .80; k = (4 if r.random() < .5 else 3) if th < .0165 else 2 if r.random() < .24 else int(r.random() < .4)
    put([e0[0], y0 + lift, e0[1]], [e1[0], y1 + lift, e1[1]], th, k, tone())
for i in range(34):                                                             # the skirt: brush let down into the water round its foot, butts up
    a = i / 34 * 6.283 + r.normal(0, .08); d0, d1 = r.uniform(.72, .92), r.uniform(1.08, 1.30); t = a + r.normal(0, .16); p, q = A([np.cos(a) * 1.66 * d0, 0, np.sin(a) * 1.52 * d0]), A([np.cos(t) * 1.66 * d1, 0, np.sin(t) * 1.52 * d1]); p[1] = high(p[0], p[2]) + r.uniform(.05, .16); q[1] = r.uniform(-.5, -.22); put(p, q, r.uniform(.010, .026), int(r.choice([1, 2, 3, 4])), tone())
for i in range(6):                                                              # and a few standing out of the top as they were left
    a, d = r.uniform(0, 6.28), r.uniform(.05, .75); x, z = np.cos(a) * 1.5 * d, np.sin(a) * 1.4 * d; l = r.uniform(.35, .7); s = r.uniform(.25, .6); t = r.uniform(0, 6.28); y = high(x, z); put([x - np.cos(t) * l * .35, y - .10, z - np.sin(t) * l * .35], [x + np.cos(t) * l * .6, y + l * s, z + np.sin(t) * l * .6], r.uniform(.009, .018), int(r.choice([1, 3, 4])), tone())
TONES = [1.55 * L_(h) / L_('#c9bda6').mean() for h, _ in TON]
def laid(e):
    k, p, q, th, roll, tn = e[0], A(e[1:4]), A(e[4:7]), e[7], e[8], e[9]; V, F, T, C, NN = raw[f'lodgestick{k}']; w = q - p; l = np.linalg.norm(w); w /= l; s = unit(np.cross(w, [0, 1, 0] if abs(w[1]) < .9 else [1, 0, 0])); u = np.cross(w, s); c, n = np.cos(roll), np.sin(roll); X, Y = s * c + u * n, u * c - s * n
    return V[:, :1] * th * X + V[:, 1:2] * th * Y + V[:, 2:] * l * w + p, F, T, np.clip(C * TONES[tn], 0, 1), unit(NN[:, :1] * X + NN[:, 1:2] * Y + NN[:, 2:] * w)
parts = [laid(e) for e in lie]; at, G = 0, []
for q_ in parts: G.append(q_[1] + at); at += len(q_[0])
ALL = [np.vstack([q_[j] for q_ in parts]) for j in (0, 2, 3, 4)]; ALL.insert(1, np.vstack(G))
bpy.ops.wm.read_factory_settings(use_empty=True)
for k, (V, F, T, C, NN) in raw.items(): o = mesh(k, b(V), F, T, C, None, b(NN)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'lodgesticks.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
json.dump(dict(tones=[np.round(t, 3).tolist() for t in TONES], lie=lie), open(OUT + 'lodge.json', 'w'), separators=(',', ':'))
as_ = lambda kind, V, F, T, C, NN: dict(kind=kind, p=np.round(V, 4).ravel().tolist(), n=np.round(NN, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 4).ravel().tolist(), c=np.round(C, 3).ravel().tolist(), i=A(F).astype(int).ravel().tolist())
json.dump(dict(heap=as_('duff', *raw['lodgeheap']), sticks=as_('timber', *ALL)), open(WK + 'lodge.json', 'w'))
print('INFO', {k: len(v[1]) for k, v in raw.items()}, 'sticks', len(lie), 'triangles', len(ALL[1]) + len(raw['lodgeheap'][1]), 'top', round(ALL[0][:, 1].max(), 2), 'glb', os.path.getsize(OUT + 'lodgesticks.glb'), 'json', os.path.getsize(OUT + 'lodge.json')); print('DONE')
