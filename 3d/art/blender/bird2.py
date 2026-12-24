"""python bird2.py <owl|grouse|jay|loon>: the light one: the sculpt cut down, unwrapped, baked, hung on the joints, and feathers laid on it like tiles."""
from where import WORK
import pickle, sys, time; from common import *; import feather, tuft; from skin import *; from bird_forms import BIRDS, P0, beasts, rgb, step; from scipy.spatial import cKDTree
name = sys.argv[1]; Q = BIRDS[name]; T0 = time.time(); tick = lambda s: print(name, s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(4); S = beasts.SPEC[name]
if not os.path.exists(T + 'feather.png'): feather.draw(T + 'feather')
H = pickle.load(open(f'{WORK}/{name}_hi.pkl', 'rb')); fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2; k = Q['scale']; WET = ('eye', 'pupil'); barbs = (80 / k, 26 / k, 80 / k)
fine = rough_hi('down', [barbs], 0.35, 0.003 * k); plain = bpy.data.materials.new('plain'); plain.use_nodes = True; colr = emit('colour'); soft = emit('softcol', grain=[barbs], depth=0.25); pairs, low = [], {}
for n, _, _, _, _, want, reach, *_ in Q['parts']:
    V, F, N, C = H[n]; lo = mesh(n, b(V), F); reduce(lo, want); low[n] = lo
    if n not in WET: hi = mesh(n + '_hi', b(V), F, col=lin(C)); pairs.append((hi, lo, {'EMIT': soft if n in ('body', 'folded') else colr, 'NORMAL': fine if n in ('body', 'folded') else plain}, reach))
names = [q[0] for q in S['bones']]; W8 = {}
for n, o in low.items(): only = next((q[7] for q in Q['parts'] if q[0] == n and len(q) > 7), None); v, f = tris_of(o); W8[n] = beasts.bone_weights(S, n if n == 'folded' else 'body', g(v), f, only)
# A bird's whole skull goes with its head, or the eyes and the beak, which do, leave the face when it looks round.
(y0, y1), z1 = Q['skull']; w, j = W8['body']; q = g(tris_of(low['body'])[0]); t = np.clip((q[:, 1] - y0) / (y1 - y0), 0, 1); t = t * t * (3 - 2 * t) * (q[:, 2] < z1); hd = names.index('head')
full = np.zeros((len(w), max(4, len(names)))); np.add.at(full, (np.arange(len(w))[:, None], j), w); full = full * (1 - t)[:, None]; full[:, hd] += t; j = np.argsort(-full, axis=1)[:, :4]; w = np.take_along_axis(full, j, 1); W8['body'] = (w / w.sum(1, keepdims=True), j)
sheet = np.asarray(bpy.data.images.load(T + 'feather.png').pixels, np.float32).reshape(1024, 1024, 4); frames = {}
def grown(P, N, D, X, L, W, up, sink, flip, C, cell, rows=18, cols=5):
    """The same feathers cut to their outlines, in triangles fine enough to carry the drawing in their corners."""
    edge = []; t = np.linspace(0.06, 0.985, rows); n = len(P)
    for c in range(8): a = sheet[(1 - c // 4) * 512:(2 - c // 4) * 512, c % 4 * 256:(c % 4 + 1) * 256, 3][(t * 511).astype(int)] > 0.55; edge.append([(q.argmax(), 255 - q[::-1].argmax()) if q.any() else (127, 129) for q in a])
    e = np.array(edge)[cell]; u = e[..., :1] + (e[..., 1:] - e[..., :1]) * np.linspace(0.04, 0.96, cols); x = (u / 255 * 2 - 1) * flip[:, None, None]; tt = t[None, :, None]
    v = (P - N * 0)[:, None, None] + N[:, None, None] * ((L * up)[:, None, None] * tt - sink * (1 - tt) + (1 - x * x) * (0.06 * W)[:, None, None])[..., None] + D[:, None, None] * (L[:, None, None] * (tt - 0.12))[..., None] * 1.0 + X[:, None, None] * (x * (W / 2)[:, None, None])[..., None]
    px = sheet[((1 - cell // 4)[:, None, None] * 512 + (tt * 511)).astype(int) + 0 * u.astype(int), (cell % 4)[:, None, None] * 256 + u.astype(int), 0]; col = C[:, None, None] * (px ** 2.2 * (0.74 + 0.32 * tt))[..., None]
    i = np.arange(rows * cols).reshape(rows, cols); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); tris = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); fs = (np.arange(n)[:, None, None] * rows * cols + tris); fs = np.where((flip < 0)[:, None, None], fs, fs[..., ::-1]); return v.reshape(-1, 3), fs.reshape(-1, 3), col.reshape(-1, 3)
def plumes(P, N, D, L, W, C, cell, lift, sink, wild, part=None):
    """One feather at each place: from its quill at P along D. Darker at the root, where the next one up lies over it."""
    n = len(P); D = D + np.cross(N, D) * r.normal(0, wild, n)[:, None]; D = D - N * (D * N).sum(1)[:, None]; D /= np.maximum(np.linalg.norm(D, axis=1), 1e-9)[:, None]; X = np.cross(N, D); flip = np.where(r.random(n) < 0.5, 1, -1); up = lift * r.uniform(0.6, 1.4, n); V, U, K = [], [], []
    if part: frames[part] = (P, N, D, X, L, W, up, sink, flip, C, cell)
    for t in (0, 1):
        q = P - N * sink * (1 - t) + D * (L * (t - 0.12))[:, None] + N * (L * up * t)[:, None]
        for sd in (-1, 1): V.append(q + X * (sd * W / 2)[:, None]); U.append(np.stack([(cell % 4 + 0.5 + sd * flip * 0.485) / 4, (1 - cell // 4 + 0.006 + t * 0.988) / 2], 1)); K.append(C * (0.8 if t == 0 else 1.05))
    i = np.arange(n)[:, None] * 4; return np.stack(V, 1).reshape(-1, 3), i + [2, 3, 1, 0], np.stack(U, 1).reshape(-1, 2), np.repeat(N, 4, 0), np.stack(K, 1).reshape(-1, 3), np.repeat(np.arange(n), 4)
def laid(part, how, wide, gap, fine=1.0, picture=False, rows=None):
    """Feathers spaced as they're long: none nearer another than `gap` of its length. `picture`: ones only for the skin's picture, `fine` as long. `rows`: how far apart in both ways, for a pattern that lines up."""
    V, F, N, C = H[part]; L, D, cell, grows = how(V, N); L = L * (fine if picture else 1); tri, B = tuft.sow(V, F, N, grows / L ** 2, 60000, r); at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1); P, l = at(V), at(L); keep = []; tree = cKDTree(P); gone = ~grows[tri].all(1) | (part == 'folded') & (at(N)[:, 0] * np.sign(P[:, 0]) + 0.5 * at(N)[:, 1] < -0.15); order = np.arange(len(P))
    if picture and name == 'grouse': gone |= P[:, 1] > 0.303       # the crest's stand too far off it to bake
    if rows: a_, u_ = P[:, 2] / rows[0], (P[:, 1] - np.abs(P[:, 0]) * 0.8) / rows[1]; j_ = np.round(a_); order = np.argsort((a_ - j_) ** 2 + ((u_ + j_ * 0.5) - np.round(u_ + j_ * 0.5)) ** 2)
    for i in order:
        if gone[i]: continue
        keep.append(i); gone[tree.query_ball_point(P[i], l[i] * gap)] = True
    keep = A_(keep); tri, B = tri[keep], B[keep]; at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1); lv, lf = tris_of(low[part]); lv = g(lv); ln = np.empty(len(lv) * 3, np.float32); low[part].data.vertices.foreach_get('normal', ln); ln = g(ln.reshape(-1, 3)); near = cKDTree(lv).query(P[keep])[1]
    n_ = at(N) * 0.5 + ln[near] * 0.5; along = D[tri[:, 0]] / np.linalg.norm(D[tri[:, 0]], axis=1)[:, None]
    if part == 'folded': n_ = n_ - along * np.maximum(0, (n_ * along).sum(1))[:, None] * 0.92            # at a wing's tip they still point along it
    n_ /= np.linalg.norm(n_, axis=1)[:, None]; l = l[keep] * r.uniform(0.85, 1.15, len(keep)); c = lin(at(C)) * Q['curl'] * (1 + (0.1 if part == 'folded' else 0.16) * r.uniform(-1, 1, len(keep)))[:, None]; ce = cell[tri[:, 0]]; c = np.where((ce == P0['spotted'])[:, None], [0.72, 0.75, 0.74], c)
    q = plumes(P[keep], n_, D[tri[:, 0]], l, l * wide, c, ce, 0.045, 0.002 * k, 0.07 if not rows else 0.02, part if picture else None)
    if part == 'folded': q[3][:] = q[3] + [0, 0.7, 0]; q[3][:] = q[3] / np.linalg.norm(q[3], axis=1)[:, None]       # lit from above to its lower edge, or stray ones go black
    return (*q[:5], W8[part][0][near][q[5]], W8[part][1][near][q[5]])
A_ = np.array; sets = {p: laid(p, how, wide, gap, rows=rows[0] if rows else None) for p, (how, wide, gap, *rows) in Q['plumage'].items()}; [laid(p, how, wide, gap * 0.85, 0.75 if not rows else 1, True, *rows) for p, (how, wide, gap, *rows) in Q['plumage'].items()]
# the tail: a closed fan, the middle feathers on top
at0, n, l, w, d, kind, c, wf = Q['tail']; u = np.linspace(-1, 1, n); o_ = np.argsort(-np.abs(u)); u = u[o_]; d = A_(d, float) / np.linalg.norm(d); up = np.cross(d, [1.0, 0, 0]); up *= -1 if up @ A_([0, 1.0, 0.9]) < 0 else 1; tp, tn, td, tl = [], [], [], []
for j, s in enumerate(u): tp.append(A_(at0) + A_([s * w * 0.55, 0, 0]) - up * abs(s) * w * 0.12 + up * j * 0.012 * wf); tn.append(up + A_([s * 0.25, 0, 0])); td.append(d + A_([s * w * 0.75 / l, 0, 0])); tl.append(l * (1.08 - 0.12 * s * s))
tn = A_(tn); tn /= np.linalg.norm(tn, axis=1)[:, None]; tc = np.tile(lin(rgb(c)) * Q['curl'], (n, 1)) * r.uniform(0.9, 1.1, n)[:, None]; q = plumes(A_(tp), tn, A_(td), A_(tl), np.full(n, wf), tc, np.full(n, P0[kind]), 0.0, 0, 0); m = len(q[0]); tw = np.zeros((m, sets['body'][5].shape[1])); tw[:, 0] = 1; tj = np.full(tw.shape, names.index('tail')); tail = (*q[:5], tw, tj)
# the open wings: every feather its own, in the three rows ../beasts.py has, each tipped a little over the next
Y = S['wing']; rows = []; opened = None
if Y:
    sh, el, wr, tp = (A_(q, float) for q in Y['joints']); z, n1, n2 = Y['size'], Y['secondaries'], Y['primaries']
    for layer, (ls, ww, lift, co) in enumerate(((1.0, 1.0, 0.0, Y['flight']), (0.58, 1.25, 0.012, Y['covert']), (0.34, 1.35, 0.02, Y['arm']))):
        far = P0[Q['open'] if not layer else ('barred' if 'barred' in Q['open'] else 'plain')]; ro = 0.0035 * z
        for i in range(n1): t = (i + 0.5) / n1; j = t * 2; a = sh + (el - sh) * j if j < 1 else el + (wr - el) * (j - 1); rows.append((a + A_([0, lift * z + ro * (i % 2), -0.02 * z]), A_([0.12 + 0.12 * t, 0, 1.0]), Y['chord'] * ls * (0.92 + 0.12 * np.sin(t * 3.1)), Y['width'] * ww, co[i % len(co)], 0 if j < 1 else 1, far))
        for i in range(n2): t = (i + 0.35) / n2; ang = 0.16 + 1.18 * t ** 1.1; rows.append((wr + (tp - wr) * t * 0.9 + A_([0, lift * z + ro * (i % 2), 0]), A_([np.sin(ang), 0, np.cos(ang)]), Y['chord'] * (1.0 + Y['long'] * np.sin(min(1, t * 1.25) * 1.57)) * ls, Y['width'] * (0.88 if not layer else 1.1) * ww, co[(i + 1) % len(co)], 2, far))
for sd, side in ((1, 'R'), (-1, 'L')) if Y else ():
    a, d, l, w, co, bone, kind = (list(q) for q in zip(*rows)); m = A_([sd, 1, 1.0]); dn = A_(d) / np.linalg.norm(d, axis=1)[:, None]; n_ = np.tile([0, 1.0, 0], (len(a), 1)) + np.stack([-0.13 * dn[:, 2], 0 * dn[:, 0], 0.13 * dn[:, 0]], 1); n_ /= np.linalg.norm(n_, axis=1)[:, None]
    q = plumes(A_(a) * m, n_ * m, dn * m, A_(l) * 1.12, A_(w) * 2 / 0.72, lin(A_([rgb(x) for x in co])) * Q['curl'] * Q.get('pale', 1) * r.uniform(0.92, 1.08, len(a))[:, None], A_(kind), 0.0, 0, 0); ww = np.zeros((len(q[0]), tw.shape[1])); ww[:, 0] = 1; wj = np.repeat([names.index(f'wing{side}{x}') for x in bone], 4)[:, None] * np.ones(ww.shape, int)
    one = (*q[:5], ww, wj); opened = one if opened is None else tuple(np.concatenate([x, y + (len(opened[0]) if i == 1 else 0)]) for i, (x, y) in enumerate(zip(opened, one)))
# Each feather is baked into the picture of the skin as well, so the bird looks feathered from any distance and with any number of them drawn.
for n, (V, F, N, C) in ((n, H[n]) for n in ('body', 'folded')):
    v, f, c = grown(*frames[n]); hi, i = next((q[0], i) for i, q in enumerate(pairs) if q[1] is low[n]); bpy.data.objects.remove(hi); pairs[i] = (mesh(n + '_hi', b(np.concatenate([V, v])), np.concatenate([F, f + len(V)]), col=np.concatenate([lin(C), c])), *pairs[i][1:])
unwrap([lo for _, lo, *_ in pairs], margin=0.006); unwrap([low[n] for n in low if n in WET]); im = bake(pairs, name, 2048, T + name, margin=5); tick('baked')
for hi, *_ in pairs: bpy.data.objects.remove(hi)
bones = [(q[0], q[1], q[2]) for q in S['bones']]; rig = armature(bones); skin = surface('hide', im['EMIT'], im['NORMAL'], 0.95); objs = [rig]
for n, o in low.items():
    m = skin
    if n in WET: m = surface(n, None, None, 0.08); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(H[n][3]).max(0), 1)
    o.data.materials.clear(); o.data.materials.append(m); bind(o, rig, names, *W8[n]); objs.append(o)
fur = surface('feathers', pic('feather', T + 'feather.png'), None, 0.95, alpha=True)
# From far off and at low settings only some of the feathers are drawn, so the tail has a mesh of its own that's always all there.
for n_, (v, f, uv, nn, cc, W, J) in (('coat', sets['body']), ('wingcoat', sets['folded']), ('tail', tail), *([('spread', opened)] if Y else [])): fo = mesh(n_, b(v), f, uv, cc, fur, b(nn)); bind(fo, rig, names, W, J); objs.append(fo); print(name, n_, len(v) // 4, 'feathers')
save(name, objs); tick('saved')
