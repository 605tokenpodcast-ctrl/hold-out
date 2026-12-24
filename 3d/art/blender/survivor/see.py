"""Pictures of a .blend: see.py -- file out [need ...]   Head shots, one per need ('well' for none); 'body' for the whole figure from three sides."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../survivor-needs']
import bpy, studio, needs; a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); rig = bpy.data.objects['rig']; studio.S = bpy.context.scene
if rig.animation_data: rig.animation_data.action = None; rig.animation_data.use_nla = False
hide = [w[1:] for w in a[2:] if w[0] == '-']; todo = [w for w in a[2:] if w[0] != '-']
for o in bpy.data.objects:
    if o.name in hide: o.hide_render = True
studio.setup(56); out = []
for n in todo:
    for q in needs.NEEDS + needs.EXTRA: rig[q] = 1. if q == n else 0.
    rig.update_tag(); bpy.context.view_layer.update(); bpy.context.scene.frame_set(1)
    if n == 'body':
        for i, (x, y) in enumerate(((1.6, 3.4), (-3.4, 1.2), (-1.6, -3.4))): p = f'{HERE}/work/s_body{i}.png'; studio.shot(p, (x, y, 1.35), (0, 0, .97), 58, 760, 1180); out.append(p)
    elif n == 'side': p = f'{HERE}/work/s_side.png'; studio.shot(p, (1.0, .12, 1.63), (0, -.0, 1.63), 85, 760, 760); out.append(p)
    elif n == 'front': p = f'{HERE}/work/s_front.png'; studio.shot(p, (0, 1.0, 1.63), (0, 0, 1.63), 85, 760, 760); out.append(p)
    else: p = f'{HERE}/work/s_{n}.png'; studio.shot(p, (.42, .9, 1.66), (0, .02, 1.63), 85, 760, 760); out.append(p)
studio.sheet(out, min(4, len(out)) if len(out) != 6 else 3, a[1]); print('DONE sheet', len(out))
