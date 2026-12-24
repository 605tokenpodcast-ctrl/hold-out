"""Cuts the sculpts down, lays them out on one picture in large pieces, bakes, hangs them on the joints and dresses the new head.  Reads work/hair.blend and work/hi_*.npz, writes work/survivor.blend"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, time; from kit import W
import bpy, numpy as np, figure as f, needs, headkit as k; from figure import A, PARTS, step, along; import skin; from skin import reduce, tris_of, bind; from common import b, g, emit; from man_form import HY; from mathutils import Vector; from mathutils.bvhtree import BVHTree; from scipy.sparse import coo_matrix
T0 = time.time(); tick = lambda *s: print('TICK', *s, round(time.time() - T0, 1), flush=True); PX = int(os.environ.get('PX', 2048)); bpy.ops.wm.open_mainfile(filepath=W + 'hair.blend'); D, S = bpy.data, bpy.context.scene; O = D.objects; rig = O['rig']; S.render.engine = 'CYCLES'; kit.gpu(); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
WANT = dict(coat=5900, trousers=2900, hood=700, boot=2100, sole=560, sock=300, laces=520, glove=3000, hat=900, band=900, headlamp=460, harness=1500, buckles=264, pack=1600, lid=460, packstraps=700, bedroll=800, lens=72)
SHARP = dict(glove=1.55, hat=1.05, band=1.2, headlamp=1.3, buckles=1.2, hood=.8, boot=1.05, trousers=.95, sole=.5, laces=.7, sock=.6, pack=.75, lid=.7, bedroll=.55, packstraps=.7, lens=.6, harness=.9, coat=1.12); P = {q[0]: q for q in PARTS}; names = [q[0] for q in f.BONES]
def mesh(name, V, F, C=None):
    me = D.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(b(V), np.float32).ravel()); n = F.shape[1]; me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, n, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), n, np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if C is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(V), 4), np.float32); c[:, :3] = lin(C); a.data.foreach_set('color', c.ravel())
    o = D.objects.new(name, me); S.collection.objects.link(o); return o
def charts(o, turns=14, least=14):
    """Marks seams so that each piece of the skin is one that faces mostly one way: few, large pieces."""
    me = o.data; n = len(me.polygons); N = np.empty(n * 3, np.float32); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3).astype(float); ar = np.empty(n, np.float32); me.polygons.foreach_get('area', ar); own = {}
    for p in me.polygons:
        for e in p.edge_keys: own.setdefault(e, []).append(p.index)
    pr = A([v for v in own.values() if len(v) == 2]); ek = [e for e, v in own.items() if len(v) == 2]; m = coo_matrix((np.ones(len(pr) * 2), (np.r_[pr[:, 0], pr[:, 1]], np.r_[pr[:, 1], pr[:, 0]])), shape=(n, n)).tocsr(); s = N * ar[:, None]
    for _ in range(turns): s = s * .4 + (m @ s) * .2
    s /= np.maximum(np.linalg.norm(s, axis=1), 1e-9)[:, None]; ax = A([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1.]]); lab = (s @ ax.T * [.9, .9, 1.1, 1.1, .8, .8]).argmax(1)
    for _ in range(12):
        v = np.stack([m @ (lab == i) for i in range(6)], 1) + 1.05 * np.eye(6)[lab] + .3 * (N @ ax.T); lab = v.argmax(1)
    from scipy.sparse.csgraph import connected_components
    for _ in range(8):                                            # crumbs join the neighbour they share most with
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; q = pr[same]; c, isl = connected_components(coo_matrix((np.ones(len(q)), (q[:, 0], q[:, 1])), shape=(n, n)), False); size = np.bincount(isl); small = size[isl] < least
        if not small.any(): break
        v = np.stack([m @ ((lab == i) * ~small) for i in range(6)], 1); mv = small & (v.max(1) > 0); lab = np.where(mv, v.argmax(1), lab)
        if not mv.any(): break
    cut = {e for e, (i, j) in zip(ek, pr) if lab[i] != lab[j]}
    for e in me.edges: e.use_seam = tuple(sorted(e.vertices)) in cut
    return c
low = {}; hi = {}; pairs = []
for n in WANT:
    z = np.load(f'{W}hi_{n}.npz'); hi[n] = mesh(n + '_hi', z['V'], z['F'], z['C']); src = np.load(f'{W}lo_{n}.npz') if os.path.exists(f'{W}lo_{n}.npz') else z
    if n in O: D.objects.remove(O[n])
    o = mesh(n, src['V'], src['F']); o.modifiers.new('t', 'TRIANGULATE') if src['F'].shape[1] == 4 else None; bpy.context.view_layer.objects.active = o
    if o.modifiers: bpy.ops.object.modifier_apply(modifier='t')
    v = src['V']; keep = None
    if n == 'glove': w = np.where(v[:, :1] < 0, f.L['wr'], f.R['wr']); fd = np.where(v[:, :1] < 0, f.L['f'], f.R['f']); keep = .25 + .55 * step(.01, .04, ((v - w) * fd).sum(1))
    reduce(o, WANT[n], keep, .8); o.name = n; c = charts(o, 6 if n in ('laces', 'harness', 'packstraps', 'headlamp') else 14, 6 if n in ('laces', 'buckles', 'lens') else 14); low[n] = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001); bpy.ops.object.mode_set(mode='OBJECT'); print('INFO', n, len(o.data.polygons), 'triangles', c, 'pieces', flush=True)
bpy.ops.object.select_all(action='DESELECT')
for o in low.values(): o.select_set(True)
bpy.context.view_layer.objects.active = low['coat']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for n, o in low.items(): u = np.empty(len(o.data.loops) * 2, np.float32); l = o.data.uv_layers[0]; l.data.foreach_get('uv', u); l.data.foreach_set('uv', u * SHARP[n]); l.name = 'UVMap'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); tick('laid out')
used = 0
for o in low.values(): u = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', u); t = u.reshape(-1, 3, 2); used += np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])).sum() / 2 if False else np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])).sum() / 2
print('INFO picture used', round(used * 100), '%')
cm = emit('cm'); plain = D.materials.new('plain'); S.view_settings.view_transform = 'Standard'
for o in O: o.hide_render = True
def bake(kind, noncolour):
    im = D.images.new('b_' + kind, PX, PX, alpha=False); im.colorspace_settings.name = 'Non-Color' if noncolour else 'sRGB'; m = D.materials.new('t'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; S.cycles.samples = 4
    for i, n in enumerate(low):
        lo, h = low[n], hi[n]; lo.data.materials.clear(); lo.data.materials.append(m); h.data.materials.clear(); h.data.materials.append(cm if kind == 'EMIT' else plain); h.hide_render = lo.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; ex = .012 if n in ('coat', 'trousers', 'pack', 'hood', 'bedroll', 'lid') else .005; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=ex, max_ray_distance=ex * 2.5, margin=8, use_clear=i == 0, normal_space='TANGENT'); h.hide_render = lo.hide_render = True
    a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); tick('baked', kind); return a.reshape(PX, PX, 4), m, t
col, *_ = bake('EMIT', False); nrm, m, t = bake('NORMAL', True)
for h in hi.values(): D.objects.remove(h)
# how much sky each spot sees with everything on
ai = D.images.new('ao', PX // 2, PX // 2, alpha=False); ai.colorspace_settings.name = 'Non-Color'; t.image = ai; S.world.light_settings.distance = .14; S.cycles.samples = 96
for n in list(low) + ['face']: O[n].hide_render = False
bpy.ops.object.select_all(action='DESELECT')
for o in low.values(): o.select_set(True)
bpy.context.view_layer.objects.active = low['coat']; bpy.ops.object.bake(type='AO', margin=8, use_clear=True); a = np.empty((PX // 2) ** 2 * 4, np.float32); ai.pixels.foreach_get(a); a = a.reshape(PX // 2, PX // 2, 4)[..., 0].repeat(2, 0).repeat(2, 1); from scipy.ndimage import gaussian_filter; a = gaussian_filter(a, 1.2); col[..., :3] *= (.52 + .48 * np.clip(a * 1.12, 0, 1))[..., None]; tick('shade')
mt = D.materials['man']
for n, arr, data in (('man_EMIT', col, False), ('man_NORMAL', nrm, True)):
    was = D.images[n]; im = D.images.new(n + '_new', PX, PX, alpha=False); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; im.pixels.foreach_set(arr.ravel()); im.filepath_raw = f'{W}tex/{n}.png'; im.file_format = 'PNG'; im.save()
    for q in mt.node_tree.nodes:
        if q.type == 'TEX_IMAGE' and q.image == was: q.image = im
    was.name = n + '_was'; D.images.remove(was); im.name = n
for n, o in low.items():
    o.data.materials.clear(); o.data.materials.append(mt); v, tr = tris_of(o); v = g(v); Wt, J = f.weights(n, v, P[n][6], tr); bind(o, rig, names, Wt, J); u = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', u); u = np.clip(u.reshape(-1, 2) * PX, 0, PX - 1).astype(int); c = col[u[:, 1], u[:, 0], :3]; print('INFO brightness', n, round(float((c @ [.2126, .7152, .0722]).mean()), 3))
# ---- thinner in his clothes
def axis_in(v, a, c, k0): ab = c - a; t = np.clip(((v - a) @ ab) / (ab @ ab), 0, 1); return (a + t[:, None] * ab - v) * k0
B = {q.name: g(A(q.head_local)) for q in rig.data.bones}
def drive(q, mix):
    dr = q.driver_add('value').driver; dr.type = 'SCRIPTED'; ex = []
    for i, (n, w) in enumerate(mix.items()): z = dr.variables.new(); z.name = f'v{i}'; z.type = 'SINGLE_PROP'; z.targets[0].id = rig; z.targets[0].data_path = f'["{n}"]'; ex.append(f'v{i}*{w}')
    dr.expression = f'min(1.0,{"+".join(ex)})'
for n in ('coat', 'harness', 'buckles', 'trousers'):
    h = low[n]; v, _ = tris_of(h); v = g(v); d = np.zeros_like(v)
    if n == 'trousers':
        for s in 'LR': on = (v[:, 0] < 0) == (s == 'L'); up = axis_in(v, B['thigh' + s], B['shin' + s], .2); dn = axis_in(v, B['shin' + s], B['foot' + s], .16); d += np.where((v[:, 1] > B['shin' + s][1])[:, None], up, dn) * on[:, None] * step(.33, .42, v[:, 1])[:, None]
    else:
        ax = np.abs(v[:, 0]); body = step(.235, .17, ax); d = np.stack([-v[:, 0] * .13, 0 * ax, -(v[:, 2] - .005) * .17], 1) * (step(1.47, 1.34, v[:, 1]) * step(.7, .86, v[:, 1]) * .75 + .25 * step(1.47, 1.34, v[:, 1]))[:, None] * body[:, None]
        if n == 'coat':
            for s in 'LR': on = ((v[:, 0] < 0) == (s == 'L')) * (1 - body); far = np.where((np.abs(v[:, 0]) < abs(B['fore' + s][0]))[:, None], axis_in(v, B['upper' + s], B['fore' + s], .2), axis_in(v, B['fore' + s], B['hand' + s], .16)); d += far * on[:, None] * step(.545, .49, np.abs(v[:, 0]))[:, None]
    h.shape_key_add(name='Basis', from_mix=False); q = h.shape_key_add(name='thin', from_mix=False); q.data.foreach_set('co', np.asarray(b(v + d), np.float32).ravel()); q.value = 0.; drive(q, needs.FACE['thin'])
# ---- the bandage lies on the new sleeve; the bobble sits on the new hat
co = low['coat']; v, tr = tris_of(co); tree = BVHTree.FromPolygons([Vector(q) for q in v], tr.tolist()); bd = O['bandage']; q = np.empty(len(bd.data.vertices) * 3, np.float32); bd.data.vertices.foreach_get('co', q); q = g(q.reshape(-1, 3)).astype(float); n1, n2 = 26, 40; el, wr = B['foreL'], B['handL']; axd = (wr - el) / np.linalg.norm(wr - el); fr = A([0, 0, -1.]); fr -= axd * (fr @ axd); fr /= np.linalg.norm(fr); sd = np.cross(axd, fr); Vb, Rr = [], []
for i in range(n1):
    c = el + (wr - el) * (.3 + .44 * i / (n1 - 1))
    for j in range(n2): an = 2 * np.pi * j / n2; dr = fr * np.cos(an) + sd * np.sin(an); hit = tree.ray_cast(Vector(b(c + dr * .2)), Vector(b(-dr)), .2); Vb.append((c, dr)); Rr.append(.2 - hit[3] if hit[0] else .055)
Rr = A(Rr).reshape(n1, n2)
for _ in range(4): Rr = np.maximum(Rr, (np.roll(Rr, 1, 1) + np.roll(Rr, -1, 1) + 2 * Rr) / 4)
Rr = (np.roll(Rr, 1, 1) + np.roll(Rr, -1, 1) + 2 * Rr) / 4; Rr = np.maximum(Rr, (np.vstack([Rr[:1], Rr[:-1]]) + np.vstack([Rr[1:], Rr[-1:]])) / 2) + .0035 + .0022 * ((np.linspace(0, 1, n1)[:, None] * 6.5 + np.arange(n2)[None] / n2) % 1); Rr[0] -= .007; Rr[-1] -= .007; bd.data.vertices.foreach_set('co', np.asarray(b(A([c + d_ * r_ for (c, d_), r_ in zip(Vb, Rr.ravel())])), np.float32).ravel()); bd.data.update()
po = O['pom']; q = np.empty(len(po.data.vertices) * 3, np.float32); po.data.vertices.foreach_get('co', q); q = g(q.reshape(-1, 3)); c = (q.min(0) + q.max(0)) / 2; cs, sn = np.cos(-.11), np.sin(-.11); y, z = .1095, .012; to = A([0, 1.700, .002]) + A([0, y * cs + z * sn, -y * sn + z * cs]); print('INFO bobble from', c.round(3), 'to', to.round(3)); po.data.vertices.foreach_set('co', np.asarray(b((q - c) * .78 + to), np.float32).ravel()); po.data.update()
for o in O: o.hide_render = False
dr = bd.animation_data.drivers.find('hide_render') if bd.animation_data else None
if dr is None: d_ = bd.driver_add('hide_render').driver; z = d_.variables.new(); z.name = 'v'; z.targets[0].id = rig; z.targets[0].data_path = '["hurt"]'; d_.expression = 'v<0.05'
for i in list(D.images):
    if i.users == 0: D.images.remove(i)
tot = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in O if o.type == 'MESH'); print('INFO triangles in all', tot); bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=W + 'survivor.blend', compress=False); tick('saved'); print('DONE')
