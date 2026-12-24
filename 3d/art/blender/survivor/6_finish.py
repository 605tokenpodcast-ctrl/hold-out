"""Step 3: a looping movement for each need, then the finished Blender file, the game file (.glb) and the numbers (needs.json). Reads work/survivor.blend, writes game/."""
import sys, os, json; HERE = os.path.dirname(os.path.abspath(__file__)); OLD = HERE + '/../survivor-needs'; sys.path[:0] = [HERE, OLD]; os.makedirs(HERE + '/game', exist_ok=True)
import bpy, needs, pose, shutil; bpy.ops.wm.open_mainfile(filepath=HERE + '/work/survivor.blend')
R = json.load(open(OLD + '/figure.json')); body = pose.Body(R['bones'], R['frame'], R['grip']); rig = bpy.data.objects['rig']; S = bpy.context.scene; S.render.fps = 24; N = round(pose.LOOP * 24); S.frame_start, S.frame_end = 1, N
rig.animation_data_create(); rig.animation_data.action = None; [rig.animation_data.nla_tracks.remove(q) for q in list(rig.animation_data.nla_tracks)]; [bpy.data.actions.remove(q) for q in list(bpy.data.actions)]; acts = []
for n_ in ('a', 'b'): shutil.copy(HERE + f'/work/tex/face_needs_{n_}.png', HERE + f'/game/face_needs_{n_}.png')
for n in ['well'] + needs.NEEDS:
    a = bpy.data.actions.new('need_' + n); a.use_fake_user = True; rig.animation_data.action = a; every = 1 if n == 'cold' else 3
    for f in range(0, N + 1, every):
        pose.lay(rig, body, pose.pose(n, f / 24))
        for pb in rig.pose.bones: pb.keyframe_insert('rotation_quaternion', frame=f + 1)
        rig.pose.bones['pelvis'].keyframe_insert('location', frame=f + 1)
    acts.append(a)
for a in acts:                                                      # one strip each, so they all go out in the game file
    t = rig.animation_data.nla_tracks.new(); t.name = a.name; st = t.strips.new(a.name, 1, a); t.mute = True
rig.animation_data.action = acts[0]
for o in bpy.data.objects: o.select_set(o.type in ('MESH', 'ARMATURE'))
out = HERE + '/game/survivor'; bpy.context.view_layer.objects.active = rig
bpy.data.orphans_purge(do_recursive=True); bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=out + '.blend', compress=True)
# The game file: plain pictures (glTF can't carry the need stains, which go beside it as face_needs_a/b.png).
b = next(q for q in bpy.data.materials['head_needs'].node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); nt = bpy.data.materials['head_needs'].node_tree; tex = next(q for q in nt.nodes if q.type == 'TEX_IMAGE' and q.image.name == 'face'); nt.links.new(tex.outputs[0], b.inputs['Base Color'])
nm = next(q for q in nt.nodes if q.type == 'NORMAL_MAP'); nt.links.new(nm.outputs[0], b.inputs['Normal'])
for n, k in (('man', 'man_EMIT'), ('hair_beard', 'beard'), ('hair_fur', 'tuft')): nt = bpy.data.materials[n].node_tree; t = next(q for q in nt.nodes if q.type == 'TEX_IMAGE' and q.image.name == k); nt.links.new(t.outputs[0], next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
for n in ('hair_beard', 'hair_fur'): nt = bpy.data.materials[n].node_tree; [nt.links.remove(l) for l in list(next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Normal'].links)]; [nt.links.remove(l) for l in list(next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Specular IOR Level'].links)]
for m in bpy.data.materials:
    if m.node_tree:
        p = next((q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None)
        if p: [m.node_tree.links.remove(l) for l in list(p.inputs['Roughness'].links)]
bpy.data.objects['bandage'].driver_remove('hide_render')
bpy.ops.export_scene.gltf(filepath=out + '.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=False, export_morph_animation=False, export_force_sampling=False)
rnd = lambda h: {k: round(v, 4) for k, v in h.items() if abs(v - pose.REST[k]) > 1e-4}
json.dump(dict(about='Every value is 0..1 need times the number here. face: shape keys (same names on every mesh that has them). skin: a = red/green/blue of face_needs_a (tired, flush, dry; 0.12 in blue = a split in the lip), b = face_needs_b (hollow, blue, beads); the rest are whole-surface tints. pose: changes to REST in 3d/src/people.ts at the middle of each movement.', needs=needs.TITLE, face=needs.FACE, skin=needs.SKIN, pose={n: rnd(pose.pose(n, 0)) for n in ['well'] + needs.NEEDS}), open(HERE + '/game/needs.json', 'w'), indent=1)
print('DONE', os.path.getsize(out + '.blend') >> 10, 'KB blend', os.path.getsize(out + '.glb') >> 10, 'KB glb', sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons), 'triangles')
