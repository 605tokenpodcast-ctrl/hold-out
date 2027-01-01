"""Hangs meshes on the game's own joints, so its movement works on them unchanged."""
from common import *
def armature(bones):
    ar = bpy.data.armatures.new('rig'); ob = bpy.data.objects.new('rig', ar); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT')
    for n, par, at in bones:
        e = ar.edit_bones.new(n); e.head = b(at); e.tail = b(at) + np.array([0, 0, 0.05])
        if par: e.parent = ar.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT'); return ob
def bind(ob, rig, names, W, J):
    gs = [ob.vertex_groups.new(name=n) for n in names]
    for k in range(W.shape[1]):
        w8 = np.round(W[:, k], 3); key = J[:, k].astype(np.int64) * 10000 + np.round(w8 * 1000).astype(np.int64); o = np.argsort(key); ks, st = np.unique(key[o], return_index=True)
        for kk, ix in zip(ks, np.split(o, st[1:])):
            w = (kk % 10000) / 1000
            if w > 0: gs[kk // 10000].add(ix.tolist(), w, 'ADD')
    md = ob.modifiers.new('rig', 'ARMATURE'); md.object = rig; ob.parent = rig
def tris_of(ob):
    me = ob.data; me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); return V.reshape(-1, 3).astype(float), F.reshape(-1, 3)
def reduce(ob, tris, keep=None, pull=1.2):
    """`keep`: how much finer than the rest to leave it, per corner (0..1; at 1 it isn't cut at all). `pull`: how hard that counts: at 1.2 the rest is left with next to nothing."""
    n = len(ob.data.polygons); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tris / n); md.use_symmetry = False
    if keep is not None:
        vg = ob.vertex_groups.new(name='keep')
        for lv in range(11): vg.add(np.nonzero(np.round((1 - keep) * 10) == lv)[0].tolist(), lv / 10, 'REPLACE')
        md.vertex_group = 'keep'; md.vertex_group_factor = pull
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='d')
    if keep is not None: ob.vertex_groups.clear()
def unwrap(obs, angle=66, margin=0.003, close=None, snug=False):
    """`snug`: each piece turned to fit in beside its neighbours, outline to outline, so far less of the picture is left empty. `close`: (which corners, how many times more of the picture they get), for a face you'll look at."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=margin, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    if close:
        import bmesh
        near, times = close; which = [near(o.name, g(np.array([v.co for v in o.data.vertices]))) for o in obs]
        def pick(want):
            n = 0
            for o, k in zip(obs, which):
                bm = bmesh.from_edit_mesh(o.data); bm.verts.index_update()
                for f in bm.faces: y = bool(k[[v.index for v in f.verts]].mean() > 0.5) == want; f.select_set(y); n += y
                bmesh.update_edit_mesh(o.data)
            return n
        for want in (True, False):                                  # the face and the rest unwrapped apart, then packed as one
            if pick(want): bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=margin, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
        for o, k in zip(obs, which):
            bm = bmesh.from_edit_mesh(o.data); bm.verts.index_update(); uv = bm.loops.layers.uv.active
            for f in bm.faces:
                if k[[v.index for v in f.verts]].mean() > 0.5:
                    for l in f.loops: l[uv].uv *= times
            bmesh.update_edit_mesh(o.data)
        bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin)
    if snug: bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', shape_method='CONCAVE', scale=True, margin_method='FRACTION', margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
def bake(pairs, name, px, out, passes=('EMIT', 'NORMAL'), extrude=0.02, margin=12):
    """pairs: (dense sculpt, light mesh, {pass: material of the sculpt}). One picture for them all; `margin` (dots) must fit between islands, or one part's runs over another's."""
    s = bpy.context.scene; res = {}
    for o in s.objects: o.hide_render = True                       # only the pair being baked is loaded
    for ps in passes:
        im = bpy.data.images.new(f'{name}_{ps}', px, px, alpha=False, float_buffer=False); im.colorspace_settings.name = 'sRGB' if ps == 'EMIT' else 'Non-Color'
        for i, (hi, lo, mats, *own) in enumerate(pairs):
            ex = own[0] if own else extrude
            m = bpy.data.materials.new('t'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; lo.data.materials.clear(); lo.data.materials.append(m)
            hi.data.materials.clear(); hi.data.materials.append(mats[ps]); hi.hide_render = lo.hide_render = False
            bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; s.cycles.samples = 4 if ps == 'EMIT' else 4
            bpy.ops.object.bake(type=ps, use_selected_to_active=True, cage_extrusion=ex, max_ray_distance=ex * 2.5, margin=margin, use_clear=i == 0, normal_space='TANGENT'); hi.hide_render = lo.hide_render = True
        im.filepath_raw = f'{out}_{ps}.png'; im.file_format = 'PNG'; im.save(); res[ps] = im
    for o in s.objects: o.hide_render = False
    return res
def rough_hi(name, scales, strength, dist):
    """The sculpt's fine relief for the normal picture: noise pulled out along the body's length or down its legs."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links; tc = n.new('ShaderNodeTexCoord'); vals = []
    for sc in scales:
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sc; nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1; nz.inputs['Detail'].default_value = 3; L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], nz.inputs['Vector']); vals.append(nz.outputs['Fac'])
    v = vals[0]
    if len(vals) == 2: a = n.new('ShaderNodeAttribute'); a.attribute_name = 'mixk'; mx = n.new('ShaderNodeMix'); L.new(a.outputs['Fac'], mx.inputs[0]); L.new(vals[0], mx.inputs[2]); L.new(vals[1], mx.inputs[3]); v = mx.outputs[0]
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist; L.new(v, bp.inputs['Height']); L.new(bp.outputs[0], n['Principled BSDF'].inputs['Normal']); return m
