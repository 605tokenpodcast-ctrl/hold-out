"""Writes the medic's two pictures from medic.blend, then opens medic.glb fresh and checks it."""
import sys, os; H = os.path.dirname(os.path.abspath(__file__)); sys.path.append(H + '/../pylibs'); import bpy, numpy as np; from PIL import Image; G = H + '/medic/'
bpy.ops.wm.open_mainfile(filepath=H + '/work/medic.blend')
for n, q in (('medic', 84), ('medic_n', 80)):
    im = bpy.data.images[n]; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = (np.clip(a.reshape(h, w, 4)[::-1, :, :3], 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(a).save(G + n + '.webp', quality=q, method=6); z = np.asarray(Image.open(G + n + '.webp').convert('RGB')); print('CHECK', n, z.shape, 'mean', z.mean((0, 1)).round(1), 'off by', np.abs(z.astype(int) - a).mean().round(2), os.path.getsize(G + n + '.webp'), 'bytes')
want = {o.name: A.shape if False else None for o in []}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=G + 'medic.glb'); rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); tot = 0; print('CHECK joints', len(rig.data.bones))
for n in ('helmet', 'goggles', 'chinstrap'):
    o = bpy.data.objects[n]; m = o.data; t = sum(len(p.vertices) - 2 for p in m.polygons); tot += t; V = np.array([o.matrix_world @ v.co for v in m.vertices]); uv = np.array([l.uv[:] for l in m.uv_layers[0].data]); print('CHECK', n, t, 'triangles', len(V), 'corners', 'from', V.min(0).round(3), 'to', V.max(0).round(3), 'uv', uv.min().round(3), uv.max().round(3), 'joints', sorted({o.vertex_groups[g.group].name for v in m.vertices for g in v.groups if g.weight > 0}), 'all weighted', all(abs(sum(g.weight for g in v.groups) - 1) < 1e-4 for v in m.vertices), 'numbers ok', bool(np.isfinite(V).all()))
print('CHECK total', tot, os.path.getsize(G + 'medic.glb'), 'bytes glb')
