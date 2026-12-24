"""Opens the game file fresh and checks nothing was lost, then takes a picture of it with shapes and a movement on."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../survivor-needs']
import bpy, needs
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=HERE + '/game/survivor.glb'); D = bpy.data; import studio
rig = next(o for o in D.objects if o.type == 'ARMATURE'); print('CHECK joints', len(rig.data.bones), 'moves', sorted(a.name for a in D.actions)); have = set()
for o in D.objects:
    if o.type == 'MESH' and o.data.shape_keys: k = [q.name for q in o.data.shape_keys.key_blocks[1:]]; have |= set(k); print('CHECK', o.name, len(o.data.vertices), 'corners', len(k), 'shapes')
print('CHECK shapes missing:', [n for n, m in needs.FACE.items() if m and n not in have]); print('CHECK unweighted:', [o.name for o in D.objects if o.type == 'MESH' and o.parent == rig and not all(len(v.groups) for v in o.data.vertices)])
studio.setup(24); act = next(a for a in D.actions if a.name.startswith('need_low')); rig.animation_data_create(); [setattr(t, 'mute', True) for t in rig.animation_data.nla_tracks]; rig.animation_data.action = act
if act.slots: rig.animation_data.action_slot = act.slots[0]
bpy.context.scene.frame_set(10)
for o in D.objects:
    if o.type == 'MESH' and o.data.shape_keys:
        for q in o.data.shape_keys.key_blocks[1:]: q.value = needs.FACE.get(q.name, {}).get('low', 0)
studio.shot(HERE + '/work/glb.png', (1.0, 2.6, 1.55), (0, 0.05, 1.25), 80, 560, 700); print('CHECK done')
for o in D.objects:
    if o.type == 'MESH': print('MESH', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'uv', len(o.data.uv_layers), 'col', [c.name for c in o.data.color_attributes], 'mat', [m.name for m in o.data.materials], 'z', round(min((o.matrix_world @ v.co).z for v in o.data.vertices), 4), round(max((o.matrix_world @ v.co).z for v in o.data.vertices), 4))
print('IMAGES', [(i.name, tuple(i.size)) for i in D.images]); print('BONES', sorted(b.name for b in rig.data.bones))
