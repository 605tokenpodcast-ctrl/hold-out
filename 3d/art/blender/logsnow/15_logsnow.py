"""Snow lying on the three fallen trees: a pillow along the top of every trunk, thick where it's level and gone where it's steep
or broken. game/logsnow.glb: `torn`, `snapped`, `sunk`, each laid on the tree of that name in fallen.glb (same space: metres, y up, about the middle of the tile).
It ends inside the wood and under the ground, so the game may lower it by up to 0.14 m as the snow gets thinner.     blender -b --python 15_logsnow.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, json, bpy, bmesh, math; from props import *; from common import b, g, mesh; from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT, WK = H0 + '/game/', H0 + '/work/'; src = json.load(open(WK + 'fallen.json')); rs = np.random.default_rng(5)
# The trunks as ../boughs/6_fallen.py lays them: along what line, how thick, and how deep snow lies on them.
WOOD = {
  'torn': [([(-1.36, .47, .02), (-.85, .37, .04), (-.2, .275, 0), (.5, .20, -.06), (1.2, .15, -.15), (1.92, .105, -.27)], (.255, .195, .178, .16, .14, .115), .13)],
  'snapped': [([(-1.02, .80, .07), (-.55, .66, .06), (0, .49, .10), (.6, .33, .17), (1.2, .19, .24), (1.88, .10, .30)], (.172, .168, .158, .142, .122, .098), .125)],
  'sunk': [([(-1.80, .045, .16), (-1.2, .075, .10), (-.5, .085, .04), (.32, .055, 0)], (.205, .222, .215, .20), .14), ([(.60, .035, -.10), (1.1, .045, -.20), (1.72, .02, -.36)], (.185, .178, .15), .13), ([(-1.02, .02, 1.02), (-.62, .17, .62), (-.22, .315, .20), (.18, .36, -.24), (.62, .33, -.74), (1.05, .26, -1.24)], (.088, .084, .078, .070, .060, .046), .075)],
}
wave = lambda x, s: .5 * math.sin(x * 3.1 + s) + .3 * math.sin(x * 7.3 + s * 2.1) + .2 * math.sin(x * 13.7 + s * .7)
def ball(bm, at, size, turn):
    r = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)['verts']; c, s = math.cos(turn), math.sin(turn)
    for v in r: x, y, z = v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]; v.co = (at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z)
data, info = {}, {}
for name, trunks in WOOD.items():
    on = src.get(name + '_bare', src[name]); V, F = A(on['p']).reshape(-1, 3), np.asarray(on['i'], int).reshape(-1, 3); tree = BVHTree.FromPolygons(V.tolist(), F.tolist()); bm = bmesh.new()
    for k, (line, thick, deep) in enumerate(trunks):
        P = A(line); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = int(d[-1] / .035); seed = k * 2.3 + len(name)
        for i in range(n + 1):
            s = i / n * d[-1]; p = A([np.interp(s, d, P[:, a]) for a in range(3)]); q = A([np.interp(min(s + .05, d[-1]), d, P[:, a]) for a in range(3)]) - A([np.interp(max(s - .05, 0), d, P[:, a]) for a in range(3)]); r = np.interp(s, d, np.linspace(0, 1, len(thick)) * 0 + A(thick)[:len(P)] if len(thick) == len(P) else 0)
            # It thins out over a hand's breadth to either end, and to where it has slid off here and there, so nowhere does it stop in a wall.
            end = math.sin(min(1, (min(s, d[-1] - s) + .02) / .34) * math.pi / 2) ** .8; w = wave(s, seed); gone = min(1, max(0, (w + .80) / .42)); T = deep * (1.05 + .55 * w) * end * gone ** .7
            if T < .012: continue
            hit = tree.ray_cast(Vector((p[0], p[1] + r * 1.15, p[2])), Vector((0, -1, 0)))[0]; top = min(hit.y, p[1] + r * 1.1) if hit else p[1] + r
            side = A([-q[2], 0, q[0]]); side /= max(1e-6, np.linalg.norm(side)); at = p + side * r * .10 * math.sin(s * 4.1 + seed)
            ball(bm, (at[0], top - r * .10 + T * .04, at[2]), (.085, T * .95 + r * .10, r * (1.10 + .12 * wave(s * 1.7, seed + 2)) * (.68 + .42 * min(1, T / (deep * .7)))), math.atan2(-q[2], q[0]))
    if name == 'snapped':
        for i in range(18): a = i / 18 * 2 * math.pi; ball(bm, (-1.29 + .31 * math.cos(a), -.05, .05 + .31 * math.sin(a)), (.15 + .03 * wave(a, 1), .125 + .035 * wave(a * 1.6, 3), .09), -a)      # drifted up round the foot of the stump
    if name == 'snapped': ball(bm, (-1.245, .83, .03), (.185, .125, .18), .4); ball(bm, (-1.20, .90, .06), (.11, .10, .12), 1.)
    if name == 'torn':                                                             # along the top of the earth in its roots
        rim = []
        for z in np.arange(-.80, .84, .06): hits = [h for h in (tree.ray_cast(Vector((x, 2, z)), Vector((0, -1, 0)))[0] for x in np.arange(-1.72, -1.30, .02)) if h]; top = max((h.y for h in hits), default=0); crest = [h.x for h in hits if h.y > top - .05]; rim.append((z, top, crest))
        for i, (z, top, crest) in enumerate(rim):                                  # (none where the rim is steep: it would hang over the gap)
            near = [rim[j][1] for j in (i - 1, i + 1) if 0 <= j < len(rim)]; fall = top - min(near)
            if top > .5 and fall < .16: ball(bm, (sum(crest) / len(crest), top - .015, z), (min(.07, .025 + .45 * (max(crest) - min(crest))), .065 * (1 + .3 * wave(z * 3, 1)) * (1 - 3 * max(0, fall)), .052), 0)
        for z in np.arange(-.86, .9, .07): k = .5 + .5 * math.cos(z / .9 * math.pi / 2 * 1.1); ball(bm, (-1.56 - .07 * wave(z * 2.1, 4), -.05, z), (.27 * (.6 + .4 * k), (.150 + .03 * wave(z * 2.6, 2)) * k, .12), 0)   # and banked along its foot, over what fell off it
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .016; s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 9
    e = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(e)); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(me2)
    # What's under the ground or well inside the wood is never seen.
    def inside(p):
        if p.y < -.09: return True
        co, nn, *_ = tree.find_nearest(p); return co is not None and (p - co).length > .055 and (p - co).dot(nn) < 0 and p.y < co.y + .02
    dead = [f for f in bm.faces if f.calc_center_median().y < -.07 or all(inside(v.co) for v in f.verts)]; bmesh.ops.delete(bm, geom=dead, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    me3 = bpy.data.meshes.new(name); bm.to_mesh(me3); bm.free(); o = bpy.data.objects.new(name, me3); bpy.context.collection.objects.link(o); d_ = o.modifiers.new('d', 'DECIMATE'); want = {'torn': 880, 'snapped': 800, 'sunk': 860}[name]; o.data.calc_loop_triangles(); d_.ratio = min(1, want / max(1, len(o.data.loop_triangles))); d_.use_collapse_triangulate = True
    e = bpy.context.evaluated_depsgraph_get(); full = o.evaluated_get(e).to_mesh(); full.calc_loop_triangles()
    Vn = A([v.co[:] for v in full.vertices]); Nn = A([v.normal[:] for v in full.vertices]); Fn = np.asarray([t.vertices[:] for t in full.loop_triangles], int)
    for i, p in enumerate(Vn):                                                     # the rim it leaves on the bark turns down the side
        if p[1] > .02: co, nn, _, dist = tree.find_nearest(Vector(p)); k = max(0, 1 - dist / .02) * .5; Nn[i] = Nn[i] + A([0, -.6, 0]) * k
    Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); lens = np.where(Vn[:, 1:2] < .05, 1, .97); C = np.repeat(lens, 3, 1)
    data[name] = (Vn, Fn, Nn, C); o.modifiers.clear(); bpy.data.objects.remove(o); area = np.linalg.norm(np.cross(Vn[Fn[:, 1]] - Vn[Fn[:, 0]], Vn[Fn[:, 2]] - Vn[Fn[:, 0]]), axis=1); fn = np.cross(Vn[Fn[:, 1]] - Vn[Fn[:, 0]], Vn[Fn[:, 2]] - Vn[Fn[:, 0]]); info[name] = (len(Fn), len(Vn), 'tiny', int((area < 1e-9).sum()), 'inward', int(((fn * Nn[Fn].mean(1)).sum(1) < 0).sum()), np.round(Vn.min(0), 2).tolist(), np.round(Vn.max(0), 2).tolist())
bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (V, F, N, C) in data.items(): o = mesh(name, b(V), [tuple(int(i) for i in f) for f in F], V[:, [0, 2]], C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'logsnow.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False)
json.dump({'cap_' + k: dict(kind='snow', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(V[:, [0, 2]], 3).ravel().tolist(), c=np.round(C, 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, N, C) in data.items()}, open(WK + 'logsnow.json', 'w'))
print('INFO', info, os.path.getsize(OUT + 'logsnow.glb')); print('DONE')
