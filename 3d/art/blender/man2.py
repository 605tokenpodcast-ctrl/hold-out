from where import WORK
import pickle, time, sys; from man_form import *; from common import *; import tuft; from skin import *; import figure as f; from scipy.spatial import cKDTree
T0 = time.time(); tick = lambda s: print(s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(9); lin = lambda c: np.clip(c, 0, 1) ** 2.2
if not os.path.exists(T + 'beard.png'): tuft.draw(T + 'beard', seed=8, strands=34, width=0.006, clump=0.45, wave=0.05, root=0.6)
if not os.path.exists(T + 'tuft.png'): tuft.draw(T + 'tuft')
H = {}
for i in range(3): H.update(pickle.load(open(f'{WORK}/man_hi{i}.pkl', 'rb')))
fresh(); P = {q[0]: q for q in PARTS}
want = dict(coat=5600, trousers=2600, hood=700, boot=1900, sole=520, sock=300, laces=520, glove=2300, face=5200, hat=1000, band=900, headlamp=460, harness=1500, buckles=220, pack=1600, lid=460, packstraps=700, bedroll=900, lens=40)
head = {'face'}; colr = emit('colour'); fuzz = rough_hi('fuzz', [(260, 260, 260)], 0.35, 0.0016); fuzz2 = rough_hi('fuzz2', [(420, 420, 420)], 0.25, 0.0006); plain = bpy.data.materials.new('plain'); plain.use_nodes = True; sets = {'man': [], 'head': []}; low = {}
for n, (V, F, N, C) in H.items():
    hi = mesh(n + '_hi', b(V), F, col=lin(C)); lo = mesh(n, b(V), F); reduce(lo, want[n], None if n != 'face' else np.exp(-(np.linalg.norm(np.stack([np.abs(V[:, 0]), V[:, 1] - HY, V[:, 2]], 1) - EYE - [0, 0, -0.01], axis=1) / 0.018) ** 4)); low[n] = lo; sets['head' if n in head else 'man'].append((hi, lo, {'EMIT': colr, 'NORMAL': fuzz if n in ('coat', 'trousers', 'hood', 'pack', 'lid', 'glove', 'bedroll', 'sock') else fuzz2 if n == 'face' else plain}))
tick('cut down'); im = {}
for k, px in (('head', 1024), ('man', 2048)): unwrap([q[1] for q in sets[k]], margin=0.002); im[k] = bake(sets[k], k, px, T + k, extrude=0.006 if k == 'head' else 0.012) if 'bake' in sys.argv else {q: pic(f'{k}_{q}', f'{T}{k}_{q}.png', q == 'NORMAL') for q in ('EMIT', 'NORMAL')}; tick('baked ' + k)
for k in sets:
    for hi, *_ in sets[k]: bpy.data.objects.remove(hi)
bones = [(q[0], q[1], q[2]) for q in f.BONES]; names = [q[0] for q in bones]; rig = armature(bones); objs = [rig]; mats = {k: surface(k, im[k]['EMIT'], im[k]['NORMAL'], 0.95 if k == 'man' else 0.7) for k in im}
for n, o in low.items():
    o.data.materials.clear(); o.data.materials.append(mats['head' if n in head else 'man']); v, t = tris_of(o); bn = P[n][6] if n != 'face' else ['head', 'neck']
    if n == 'face': y = g(v)[:, 1]; k = step(1.555, 1.515, y); W = np.stack([1 - k, k], 1); J = np.tile([names.index('head'), names.index('neck')], (len(v), 1))
    else: W, J = f.weights(n, g(v), bn, t)
    bind(o, rig, names, W, J); objs.append(o)
# ---- eyes: a ball each, with its own iris
V, F, C = [], [], []; at = 0
for s in (-1, 1):
    c0 = EYE * [s, 1, 1] + [0, HY, 0]; n1, n2 = 20, 28; th = np.linspace(0, np.pi, n1 + 1) ** 1.6 / np.pi ** 0.6; ph = np.linspace(0, 2 * np.pi, n2, endpoint=False); a, h = np.meshgrid(th, ph, indexing='ij'); d = np.stack([np.sin(a) * np.cos(h), np.sin(a) * np.sin(h), -np.cos(a)], -1).reshape(-1, 3); a, h = a.ravel(), h.ravel()
    V.append(c0 + d * (ER + 0.0006 * np.exp(-(a / 0.35) ** 2))[:, None]); i = np.arange(n1)[:, None] * n2; j = np.arange(n2)[None]; F.append(np.stack([i + j, i + (j + 1) % n2, i + n2 + (j + 1) % n2, i + n2 + j], -1).reshape(-1, 4) + at); at += len(d)
    c = np.tile(rgb('#d8cdc2'), (len(d), 1)); c = lay(c, '#b98a78', step(0.7, 1.3, a) * 0.6); c = lay(c, '#4d6470', step(0.54, 0.47, a)); c = lay(c, '#8a8f78', bump(a, 0.27, 0.07) * 0.5); c = lay(c, '#1c2428', bump(a, 0.5, 0.045) * 0.8); c = lay(c, '#050505', step(0.23, 0.18, a)); C.append(c)
eyem = surface('wet', None, None, 0.1); V, F, C = np.concatenate(V), np.concatenate(F), np.concatenate(C); C = C * np.clip(1 - 0.6 * step(0.002, 0.0062, V[:, 1:2] - HY - EYE[1]), 0.4, 1); e = mesh('eyes', b(V), F, np.zeros((len(V), 2)), lin(C), eyem); one = lambda n, b_: (np.ones((n, 1)), np.full((n, 1), names.index(b_))); bind(e, rig, names, *one(len(V), 'head')); objs.append(e)
# ---- hair, in locks
beard = surface('hair_beard', pic('beard', T + 'beard.png'), None, 0.9, alpha=True); fur = surface('hair_fur', pic('tuft', T + 'tuft.png'), None, 0.95, alpha=True)
V, F, N, C = H['face']; o = V - [0, HY, 0]
def grow(name, mask, n, lie, length, wide, colour, lift, mat=beard, seg=2):
    k = np.clip(mask, 0, 1) * (mask > 0.3); t, B = tuft.sow(V, F, N, k, n, r); at = lambda q: (q[t] * B[..., None]).sum(1); p, nn = at(V), at(N); nn /= np.linalg.norm(nn, axis=1)[:, None]; d = lie(p - [0, HY, 0], nn); L_ = length(p - [0, HY, 0]) * r.uniform(0.7, 1.2, n)
    v, q, uv, nr, c, _ = tuft.cards(p, nn, d, L_, wide * r.uniform(0.75, 1.25, n), rgbs(colour, n), r, lift=lift, sink=0.0015, seg=seg, spread=0.28); nr = nr * 0.75 + (v - A([0, HY + 0.08, 0.01])) / 0.1 * 0.35; nr /= np.linalg.norm(nr, axis=1)[:, None]; ob = mesh(name, b(v), q, uv, c, mat, b(nr)); bind(ob, rig, names, *one(len(v), 'head')); objs.append(ob)
def rgbs(h, n): return lin(np.tile(rgb(h), (n, 1)) * r.uniform(0.75, 1.3, (n, 1))) * 1.7
bm = beard_mask(V); tash = (o[:, 1] > 0.046) & (np.abs(o[:, 0]) < 0.031) & (o[:, 2] < -0.05)
grow('beard', bm * ~tash, 2100, lambda q, n: np.stack([q[:, 0] * 2.0, np.full(len(q), -1.0), np.where(q[:, 2] < -0.03, -0.35, 0.1)], 1), lambda q: 0.019 + 0.019 * step(0.045, 0.0, q[:, 1]), 0.0105, '#4b3323', 0.32)
grow('tash', bm * tash, 260, lambda q, n: np.stack([np.sign(q[:, 0]) * 1.0, np.full(len(q), -0.75), 0 * q[:, 0]], 1), lambda q: 0.012 + 0.006 * step(0.004, 0.014, np.abs(q[:, 0])), 0.0062, '#553a28', 0.22)
grow('locks', side_mask(V) * (o[:, 1] < 0.14), 420, lambda q, n: np.stack([q[:, 0] * 1.0, np.full(len(q), -1.0), np.full(len(q), 0.35)], 1), lambda q: 0.03 + 0.018 * step(0.0, 0.05, q[:, 2]), 0.012, '#42301f', 0.2)
bw = np.exp(-((o[:, 1] - 0.1258 - 0.004 * np.sin(np.clip((np.abs(o[:, 0]) - 0.012) / 0.034, 0, 1) * 2.6)) / 0.0022) ** 2) * (np.abs(o[:, 0]) > 0.012) * (np.abs(o[:, 0]) < 0.047) * (o[:, 2] < -0.045)
grow('brows', bw, 130, lambda q, n: np.stack([np.sign(q[:, 0]), 0.35 - np.abs(q[:, 0]) * 14, 0 * q[:, 0]], 1), lambda q: 0.0095 + 0 * q[:, 0], 0.0042, '#4a3324', 0.16, seg=1)
def fluff(name, P_, N_, D_, L_, wide, colour, W, J, lift=0.6):
    n = len(P_); v, q, uv, nr, c, own = tuft.cards(P_, N_, D_, L_ * r.uniform(0.7, 1.2, n), wide * r.uniform(0.8, 1.2, n), rgbs(colour, n) * 0.85, r, lift=lift, sink=0.004, seg=1, spread=0.7); ob = mesh(name, b(v), q, uv, c, fur, b(nr)); bind(ob, rig, names, W[own], J[own]); objs.append(ob)
n = 2700; a = r.uniform(0, 2 * np.pi, n); u = r.uniform(-1.1, 2.9, n); cen = np.stack([0.112 * np.sin(a), 1.529 - 0.012 * np.cos(a), 0.02 - 0.122 * np.cos(a)], 1); outw = np.stack([np.sin(a), 0 * a, -np.cos(a)], 1); nn = outw * np.cos(u)[:, None] + A([0, 1.0, 0]) * np.sin(u)[:, None]; dd = outw * (-np.sin(u))[:, None] + A([0, 1.0, 0]) * np.cos(u)[:, None]
W = np.tile([0.5, 0.5], (n, 1)); J = np.tile([names.index('neck'), names.index('chest')], (n, 1)); fluff('ruff', cen + nn * 0.017, nn, dd * r.choice([-0.4, 0.8], n)[:, None] + nn * 0.4, np.full(n, 0.027), 0.0145, '#94795a', W, J, 0.75)
n = 620; d = r.normal(0, 1, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; pc = A([0, HY + 0.284, 0.034]); fluff('pom', pc + d * 0.016, d, r.normal(0, 1, (n, 3)), np.full(n, 0.026), 0.013, '#a58c69', *one(n, 'head'), 0.9)
tick('hair'); save('survivor', objs); tick('saved')
