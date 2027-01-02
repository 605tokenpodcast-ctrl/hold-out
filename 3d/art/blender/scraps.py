"""
python scraps.py <folder with m/bark_debris_01/, 1k, as CREDITS.md lists>: two scraps of fallen bark from Poly Haven's scan, cut down and unwrapped afresh.

The scan's own picture is in hundreds of pieces. Cut down to what a scrap may cost, its triangles reached across from piece to piece and smeared the bark.
Here each scrap is laid out in a few pieces, and the scan's colour is baked on to that. It leaves m/bark_scraps/ beside the scan's folder, for ../scans.mjs and ../bake.py scans.
"""
import bpy, os, sys
import numpy as np; from PIL import Image; from scipy.ndimage import distance_transform_edt
SRC = os.path.abspath(sys.argv[1]); OUT = f'{SRC}/m/bark_scraps'; PX = 1024; TRIS = 300
os.makedirs(f'{OUT}/textures', exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{SRC}/m/bark_debris_01/bark_debris_01.gltf')
full = [bpy.data.objects[f'bark_debris_01_{k}'] for k in 'bc']; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o not in full]
def pick(*os_):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[-1]
low = []
for i, o in enumerate(full):
    o.location = (i * 2, 0, 0); pick(o); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    c = o.copy(); c.data = o.data.copy(); c.name = f'scrap{i + 1}'; bpy.context.collection.objects.link(c); pick(c)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')   # its seams closed
    m = c.modifiers.new('few', 'DECIMATE'); m.ratio = TRIS / len(c.data.loop_triangles or c.data.polygons); bpy.ops.object.modifier_apply(modifier='few'); bpy.ops.object.shade_smooth(); low.append(c)
pick(*low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.02, scale_to_bounds=False); bpy.ops.uv.pack_islands(margin=.02); bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('scraps', PX, PX); mat = bpy.data.materials.new('scraps'); mat.use_nodes = True; n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; mat.node_tree.nodes.active = n
for c in low: c.data.materials.clear(); c.data.materials.append(mat)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 4; b = s.render.bake; b.use_pass_direct = b.use_pass_indirect = False; b.use_pass_color = True; b.margin = 24; b.use_selected_to_active = True; b.cage_extrusion = .012; b.max_ray_distance = .03
for k, (o, c) in enumerate(zip(full, low)):
    pick(o, c); b.use_clear = k == 0; bpy.ops.object.bake(type='DIFFUSE')
im.filepath_raw = f'{OUT}/textures/bark_scraps_diff_1k.jpg'; im.file_format = 'JPEG'; im.save()
a = np.asarray(Image.open(im.filepath_raw)).copy(); at = distance_transform_edt(a.max(2) < 12, return_distances=False, return_indices=True); Image.fromarray(a[at[0], at[1]]).save(im.filepath_raw, quality=95)   # (the gaps filled, or black creeps in from far off)
for c in low: c.location = (0, 0, 0)
pick(*low); bpy.ops.export_scene.gltf(filepath=f'{OUT}/bark_scraps.gltf', export_format='GLTF_SEPARATE', use_selection=True, export_materials='NONE', export_yup=True)
print('SCRAPS', [(c.name, len(c.data.polygons), [round(v, 2) for v in c.dimensions]) for c in low])
