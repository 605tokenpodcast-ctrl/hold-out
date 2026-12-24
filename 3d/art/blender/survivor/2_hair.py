"""Beard, moustache, short hair and brows on the new head, as cards of real strands. Reads work/head.blend + head.npz, writes work/hair.blend"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../survivor-needs']; sys.path.append(HERE + '/../pylibs')
import bpy, numpy as np, headkit as k; from scipy.spatial import cKDTree
A, b, step, bump = np.array, k.b, k.step, k.bump; W = HERE + '/work/'; bpy.ops.wm.open_mainfile(filepath=W + 'head.blend'); D, S = bpy.data, bpy.context.scene; O = D.objects; rig = O['rig']; Z = np.load(W + 'head.npz'); R = np.random.default_rng(11)
V, F, NV = Z['LV'], Z['tri'], Z['nv']; K = {n[2:]: Z[n] for n in Z.files if n.startswith('K_')}; mid, corner = Z['mid'], Z['corner']; bm, side = Z['bm'], Z['side']
old = {}
for n in ('beard', 'tash', 'locks', 'brows'):
    a = np.empty(len(O[n].data.vertices) * 4, np.float32); O[n].data.color_attributes['Col'].data.foreach_get('color', a); c = a.reshape(-1, 4)[:, :3]; old[n] = c.mean(0); print('OLD', n, c.mean(0).round(3), c.std(0).round(3), len(c))
# ---- the picture of the locks: strands that start and end at different heights, thin at both ends, so no lock shows a cut edge
def strands(w=1024, h=512, up=3):
    H_, W_ = h * up, w * up; al, to = np.zeros((H_, W_), np.float32), np.full((H_, W_), .5, np.float32); r = np.random.default_rng(5)
    for c in range(4):
        for i in range(74):
            u = r.normal(0, .42); u = np.clip(u, -.92, .92); y0 = r.uniform(.0, .42) * (.35 + .65 * abs(u)) + .012; y1 = min(.985, y0 + r.uniform(.42, .62) + .16 * (1 - abs(u))); t = np.linspace(0, 1, 900); y = y0 + (y1 - y0) * t; lean = r.normal(0, .10) - u * .30; xx = (c + .5 + .40 * (u + lean * t ** 1.5 + r.normal(0, .035) * np.sin(t * r.uniform(2, 5) + r.uniform(0, 6)))) / 4 * W_; wd = r.uniform(2.1, 3.7) * up / 2 * np.minimum(1, np.minimum(t / .22, (1 - t) / .5) ** .7 + .12); g_ = r.uniform(.42, 1.) * (.62 + .38 * np.minimum(1, y * 1.7))
            for x_, y_, w_, q in zip(xx, y * H_, wd, g_):
                a_, b_ = int(x_ - w_), int(x_ + w_) + 1; j = min(H_ - 1, int(y_)); a_, b_ = max(int(c * W_ / 4) + 2, a_), min(int((c + 1) * W_ / 4) - 2, b_)
                if b_ > a_: al[j, a_:b_] = 1; to[j, a_:b_] = q * (1.12 - .3 * np.abs(np.linspace(-1, 1, b_ - a_)))
    from scipy.ndimage import distance_transform_edt; ix = distance_transform_edt(al < .5, return_distances=False, return_indices=True); to = to[ix[0], ix[1]]; f = lambda z: z.reshape(h, up, w, up).mean((1, 3)); return f(to), np.clip(f(al) * 1.35, 0, 1)
g_, a_ = strands(); im = next(q.image for q in D.materials['hair_beard'].node_tree.nodes if q.type == 'TEX_IMAGE'); print('INFO hair images', {m.name: [q.image.name for q in m.node_tree.nodes if q.type == 'TEX_IMAGE'] for m in D.materials if m.name.startswith('hair')}); ni = D.images.new('beard_new', 1024, 512, alpha=True); ni.pixels.foreach_set(np.dstack([g_, g_, g_, a_]).astype(np.float32).ravel()); ni.filepath_raw = W + 'tex/beard.png'; ni.file_format = 'PNG'; ni.save(); nn_ = im.name
for m in D.materials:
    if m.node_tree:
        for q in m.node_tree.nodes:
            if q.type == 'TEX_IMAGE' and q.image == im: q.image = ni
im.name = 'beard_was'; D.images.remove(im); ni.name = nn_
def sow(w, n):
    t = V[F]; a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) * w[F].mean(1); i = R.choice(len(F), n, p=a / a.sum()); u = R.random((n, 2)); m = u.sum(1) > 1; u[m] = 1 - u[m]; return F[i], np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None]
def cards(name, I, B, D_, L, Wd, C, lift, spread, seg=2, sink=.0005, cell=None, curl=1.9, keep=lambda n: n not in ('lidL', 'lidR', 'squint', 'lidsWide')):
    P = (V[I] * B[..., None]).sum(1); N = unit((NV[I] * B[..., None]).sum(1)); n = len(P); d = D_ + np.cross(N, D_) * R.normal(0, spread, n)[:, None]; d = unit(d - N * (d * N).sum(1)[:, None]); s = np.cross(N, d); up = R.uniform(.45, 1.55, n) * lift; cl = R.integers(0, 4, n) if cell is None else cell; fl = np.where(R.random(n) < .5, -1, 1); vs, us = [], []
    for j in range(seg + 1):
        t = j / seg; q = P - N * sink + d * (L * t)[:, None] + N * (L * up * np.sin(t * curl))[:, None] + A([0, -1, 0]) * (L * .10 * t * t)[:, None]
        for sd in (-1, 1): vs.append(q + s * (sd * Wd / 2)[:, None]); us.append(np.stack([(cl + .5 + sd * fl * .49) / 4, np.full(n, .004 + t * .99)], 1))
    m = 2 * (seg + 1); vs = np.stack(vs, 1).reshape(-1, 3); us = np.stack(us, 1).reshape(-1, 2); i = np.arange(n)[:, None] * m; f = np.concatenate([i + [2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2] for j in range(seg)]); mat = O[name].data.materials[0]; D.objects.remove(O[name])
    me = D.meshes.new(name); me.from_pydata(b(vs).tolist(), [], f.tolist()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', us[f].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(vs), 4), np.float32); c[:, :3] = np.repeat(C, m, 0) * np.tile(np.repeat(np.linspace(.78, 1.08, seg + 1), 2), n)[:, None]; a.data.foreach_set('color', c.ravel()); me.materials.append(mat); nn = np.repeat(N, m, 0); me.normals_split_custom_set_from_vertices(b(nn).tolist())
    o = D.objects.new(name, me); S.collection.objects.link(o); o.shape_key_add(name='Basis', from_mix=False)
    for kn, dl in K.items():
        dd = (dl[I] * B[..., None]).sum(1)
        if keep(kn) and np.abs(dd).max() > 1e-5: q = o.shape_key_add(name=kn, from_mix=False); q.slider_max = 1.5; q.value = 0.; q.data.foreach_set('co', b(vs + np.repeat(dd, m, 0)).astype(np.float32).ravel())
    vg = o.vertex_groups.new(name='head'); vg.add(list(range(len(vs))), 1., 'REPLACE'); o.modifiers.new('rig', 'ARMATURE').object = rig; o.parent = rig; o.visible_shadow = False; src = O['face'].data.shape_keys.animation_data
    for q in o.data.shape_keys.key_blocks[1:]:
        fk = O['face'].data.shape_keys
        for fc in fk.animation_data.drivers:
            if fc.data_path == f'key_blocks["{q.name}"].value':
                dr = q.driver_add('value').driver; dr.type = 'SCRIPTED'
                for v0 in fc.driver.variables: v1 = dr.variables.new(); v1.name = v0.name; v1.type = 'SINGLE_PROP'; v1.targets[0].id = rig; v1.targets[0].data_path = v0.targets[0].data_path
                dr.expression = fc.driver.expression
    print('CARDS', name, n); return o
def tone(name, n, grey=.06): c = np.tile(old[name] * [1.15, 1.35, 1.5], (n, 1)) * R.normal(1, .10, n)[:, None]; g = R.random(n) < grey; c[g] = c[g].mean(1)[:, None] * A([1.9, 1.8, 1.7]); return np.clip(c, 0, 1)
x, y, z = V.T; ax = np.abs(x); s = np.sign(x); tashz = bump(np.clip(y - mid[1] - .012, -1, 1), 0, .010) * (ax < .03) * (y > mid[1] - .001) * (z < mid[2] + .02)
# the beard hangs down and forward, longest at the chin
w = step(.55, .98, bm) * (1 - np.clip(tashz * 2, 0, 1)) * (.55 + .45 * step(1.60, 1.57, y)); I, B = sow(np.clip(w, 0, 1), 2100); P = (V[I] * B[..., None]).sum(1); ch = step(mid[1] + .02, mid[1] - .03, P[:, 1]) * step(.02, -.06, P[:, 2]); L = (.0170 + .013 * ch) * (.5 + .5 * np.clip((bm[I] * B).sum(1) * 1.2, 0, 1)) * R.uniform(.7, 1.25, len(P)); d = np.stack([np.sign(P[:, 0]) * .10, np.full(len(P), -1.), -.28 * ch + .10 * (1 - ch)], 1); cards('beard', I, B, d, L, L * .27 + .0014, tone('beard', len(P)), .24, .34)
# the moustache, combed out from the middle
w = bm * np.clip(tashz * 2, 0, 1); I, B = sow(w ** 1.2, 155); P = (V[I] * B[..., None]).sum(1); d = np.stack([np.sign(P[:, 0]) * (.35 + 18 * np.abs(P[:, 0])), np.full(len(P), -1.), 0 * P[:, 0]], 1); L = .0135 * R.uniform(.75, 1.2, len(P)); cards('tash', I, B, d, L, L * .42, tone('tash', len(P)), .24, .22)
# short hair at the sides and back, lying down
w = step(.5, .95, side) * (y > 1.575); I, B = sow(np.clip(w, 0, 1), 420); P = (V[I] * B[..., None]).sum(1); d = np.stack([0 * P[:, 0], np.full(len(P), -1.), .35 * step(.02, -.02, P[:, 2]) + .15], 1); L = .021 * R.uniform(.7, 1.2, len(P)) * (.55 + .45 * step(-.01, .02, P[:, 2])); cards('locks', I, B, d, L, L * .55 + .003, tone('locks', len(P)), .16, .2)
# brows, where the strip of hairs lies
bp, ba = Z['bP'], Z['bA']; sel = bp[ba > .5]; dd, _ = cKDTree(sel).query(V); w = step(.0035, .0008, dd); I, B = sow(w + 1e-9, 200); P = (V[I] * B[..., None]).sum(1); q = np.clip((np.abs(P[:, 0]) - .012) / .035, 0, 1); d = np.stack([np.sign(P[:, 0]) * (.5 + q), .75 - 1.15 * q, 0 * q], 1); L = .0100 * R.uniform(.7, 1.1, len(P)); cards('brows', I, B, d, L, np.full(len(P), .0022), tone('brows', len(P), 0) * .95, .10, .14, seg=1, sink=.0002, keep=lambda n: True)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=W + 'hair.blend', compress=False); print('SAVED')
