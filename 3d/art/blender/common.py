"""Shared Blender helpers. Game space is y up, looking toward -z; Blender is z up, looking toward +y."""
from where import WORK
import bpy, numpy as np, os
OUT = f'{WORK}/glb'
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 16; s.cycles.use_denoising = False
    s.view_settings.view_transform = 'Standard'; s.world = bpy.data.worlds.new('w'); return s
def b(p): p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)      # game -> Blender
def g(p): p = np.asarray(p, float); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)      # Blender -> game
def mesh(name, V, F, uv=None, col=None, mat=None, normals=None, smooth=True, attrs={}):
    """V in Blender space; F triangles or quads; uv per corner (nf, k, 2) or per vertex."""
    me = bpy.data.meshes.new(name); F = np.asarray(F); k = F.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), k, np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.full(len(F), smooth))
    if uv is not None:
        uv = np.asarray(uv, np.float32); uv = uv[F] if uv.ndim == 2 else uv
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.reshape(-1))
    if col is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(V), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel())
    for n, v in attrs.items():
        v = np.asarray(v, np.float32)
        if v.ndim == 1: me.attributes.new(n, 'FLOAT', 'POINT').data.foreach_set('value', v)
        else: me.attributes.new(n, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.ravel())
    me.validate(); 
    if normals is not None: me.normals_split_custom_set_from_vertices(np.asarray(normals, float))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob
def emit(name, kind='Col', ao=0.0, ao_dist=0.3, grain=None, depth=0.5):
    """A material that shows a colour (times ambient shade), or its normal, as plain light, for baking."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); L.new(e.outputs[0], out.inputs[0])
    if kind == 'normal':
        gm = n.new('ShaderNodeNewGeometry'); mul = n.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = (.5, .5, .5); mul.inputs[2].default_value = (.5, .5, .5)
        L.new(gm.outputs['Normal'], mul.inputs[0]); L.new(mul.outputs[0], e.inputs[0])
    else:
        a = n.new('ShaderNodeAttribute'); a.attribute_name = kind
        if ao:
            o = n.new('ShaderNodeAmbientOcclusion'); o.samples = 8; o.inputs['Distance'].default_value = ao_dist; mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = ao
            L.new(a.outputs['Color'], mx.inputs[6]); L.new(o.outputs['AO'], mx.inputs[7]); L.new(mx.outputs[2], e.inputs[0])
        elif grain:                                                     # short hair: streaks along the body, or down the legs where `mixk` is 1
            tc = n.new('ShaderNodeTexCoord'); vs = []
            for sc in grain: mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sc; z = n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = 1; z.inputs['Detail'].default_value = 4; L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], z.inputs['Vector']); vs.append(z.outputs['Fac'])
            v = vs[0]
            if len(vs) == 2: k = n.new('ShaderNodeAttribute'); k.attribute_name = 'mixk'; mx = n.new('ShaderNodeMix'); L.new(k.outputs['Fac'], mx.inputs[0]); L.new(vs[0], mx.inputs[2]); L.new(vs[1], mx.inputs[3]); v = mx.outputs[0]
            r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.3; r.inputs[2].default_value = 0.7; r.inputs[3].default_value = 1 - depth; r.inputs[4].default_value = 1 + depth; L.new(v, r.inputs[0]); vm = n.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; L.new(a.outputs['Color'], vm.inputs[0]); L.new(r.outputs[0], vm.inputs['Scale']); L.new(vm.outputs[0], e.inputs[0])
        else: L.new(a.outputs['Color'], e.inputs[0])
    return m
def pic(name, path, data=False):
    im = bpy.data.images.load(path); im.name = name
    if data: im.colorspace_settings.name = 'Non-Color'
    return im
def surface(name, color, normal=None, rough=0.9, alpha=False, vcol=False, strength=1.0):
    """An ordinary material the glTF exporter understands."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links; p = n['Principled BSDF']; p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = 0.2
    if color:
        t = n.new('ShaderNodeTexImage'); t.image = color; L.new(t.outputs['Color'], p.inputs['Base Color'])
        if alpha: L.new(t.outputs['Alpha'], p.inputs['Alpha'])
    if normal:
        t = n.new('ShaderNodeTexImage'); t.image = normal; k = n.new('ShaderNodeNormalMap'); k.inputs['Strength'].default_value = strength; L.new(t.outputs['Color'], k.inputs['Color']); L.new(k.outputs['Normal'], p.inputs['Normal'])
    return m
def save(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_tangents=False, export_yup=True, export_animations=False)
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{name}.blend', compress=True)
    print(name, os.path.getsize(f'{OUT}/{name}.glb') >> 10, 'KB', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons if o.type == 'MESH') if 0 else sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH'), 'triangles')
