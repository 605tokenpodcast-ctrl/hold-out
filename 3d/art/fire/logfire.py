"""A log fire worked out by Blender's own gas solver: fuel comes off small places on and between leaning logs, burns as it climbs, and is filmed once it burns steadily. work/fire/film.npy: light given off along each line of sight, seen from the front.
    blender -b --python logfire.py -- <resolution> <frames kept> <seed> <lift> <how fast it burns> <speed off the wood>"""
import bpy, sys, os, shutil, time, glob, numpy as np
H0 = os.path.dirname(os.path.abspath(__file__)); a_ = sys.argv[sys.argv.index('--') + 1:]; RES, KEEP, SEED = int(a_[0]), int(a_[1]), int(a_[2]); LIFT, BURN, OFF = map(float, a_[3:6]); CACHE = f'{H0}/work/fire/cache{RES}_{SEED}_{LIFT}_{BURN}'; T0 = time.time(); tick = lambda *s: print('TICK', *s, round(time.time() - T0, 1), flush=True)
WARM = 40; LAST = WARM + KEEP; os.makedirs(CACHE, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.frame_start, S.frame_end, S.render.fps = 1, LAST, 24; r = np.random.default_rng(SEED)
W, D, H = 1.10, 1.10, 1.76                                                                        # the box of air, metres; the fire stands on its floor
def link(o): S.collection.objects.link(o); return o
def solid(name, at, size): bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.name = name; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return o
dom = solid('air', (0, 0, H / 2), (W, D, H)); m = dom.modifiers.new('f', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings
d.domain_type = 'GAS'; d.resolution_max = RES; d.use_adaptive_domain = False; d.time_scale = 1.0; d.use_adaptive_timesteps = True; d.cfl_condition = 3; d.timesteps_max = 4; d.timesteps_min = 1
d.alpha = 0.0; d.beta = LIFT; d.vorticity = .22; d.burning_rate = BURN; d.flame_smoke = .0; d.flame_vorticity = .55; d.flame_max_temp = 2.6; d.flame_ignition = 1.4; d.use_dissolve_smoke = True; d.dissolve_speed = 12
for side in ('front', 'back', 'left', 'right', 'top'): setattr(d, f'use_collision_border_{side}', False)
d.use_collision_border_bottom = True; d.cache_directory = CACHE; d.cache_type = 'ALL'; d.cache_data_format = 'OPENVDB'; d.cache_frame_start, d.cache_frame_end = 1, LAST
def log(p, q, rad):
    from mathutils import Vector; p, q = Vector(p), Vector(q); bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=rad, depth=(q - p).length, location=(p + q) / 2); o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (q - p).to_track_quat('Z', 'Y'); return o
for i in range(5):                                                                                # leaning in, as `lie` in burning.ts has them
    a = i * 2.2 + .4; o = log((np.cos(a) * .36, np.sin(a) * .36, .05), (np.cos(a + 2.9) * .14, np.sin(a + 2.9) * .14, .13 + i * .035), .045); k = o.modifiers.new('f', 'FLUID'); k.fluid_type = 'EFFECTOR'; k.effector_settings.effector_type = 'COLLISION'
# where gas comes off the wood: small patches, each breathing in its own time so one tongue is up while another's down, never all at once
spots = [(0, .02, .17, .085), (.05, -.05, .24, .050)] + [(np.cos(a) * q_, np.sin(a) * q_, z, w) for a, q_, z, w in zip(np.arange(7) * 2.4 + r.uniform(0, .5, 7), r.uniform(.09, .24, 7), r.uniform(.11, .22, 7), r.uniform(.030, .052, 7))]
for i, (x, y, z, w) in enumerate(spots):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=w, location=(x, y, z)); o = bpy.context.object; o.scale = (1, 1, .55); k = o.modifiers.new('f', 'FLUID'); k.fluid_type = 'FLOW'; f = k.flow_settings; f.flow_type = 'FIRE'; f.flow_behavior = 'INFLOW'; f.fuel_amount = 1.0; f.temperature = 1.5; f.surface_distance = .6; f.use_initial_velocity = True; f.velocity_coord = (r.normal(0, .10) - x * .8, r.normal(0, .10) - y * .8, OFF); o.hide_render = True
    ph, sp = r.uniform(0, 6.28, 2), r.uniform(.24, .42)
    for t in range(1, LAST + 1, 3): f.fuel_amount = float(np.clip((.95 if i == 0 else .82) + .42 * np.sin(t * sp + ph[0]) + .20 * np.sin(t * sp * 2.3 + ph[1]), .22, 1.5)); f.keyframe_insert('fuel_amount', frame=t)
bpy.context.view_layer.objects.active = dom; dom.select_set(True); bpy.context.view_layer.update(); tick('set up')
with bpy.context.temp_override(object=dom, active_object=dom, selected_objects=[dom]): print('bake', bpy.ops.fluid.bake_all())
tick('baked'); files = sorted(glob.glob(CACHE + '/data/*.vdb')); print('INFO files', len(files))
try: import openvdb as vdb
except ImportError: import pyopenvdb as vdb
E = []; names = None
for f in files[WARM:]:
    gs = vdb.readAllGridMetadata(f); names = names or [g.name for g in gs]; g = vdb.read(f, 'flame'); lo, hi = g.evalActiveVoxelBoundingBox(); nx, ny, nz = [int(round(v / max(W, D, H) * RES)) for v in (W, D, H)]; A_ = np.zeros((nx + 4, ny + 4, nz + 4), np.float32); g.copyToArray(A_, ijk=(0, 0, 0)); up = np.arange(A_.shape[2]) * H / RES; low = np.clip((up - .06) / .26, 0, 1); E.append(((np.clip(A_, 0, None) ** 1.5).sum(1) * (.16 + .84 * low * low * (3 - 2 * low))).T * (H / RES))   # up, across; dimmer at the foot, where the gas comes off in round spots
E = np.stack(E); np.save(f'{H0}/work/fire/film{RES}_{SEED}_{LIFT}_{BURN}.npy', E); print('INFO grids', names, 'film', E.shape, 'brightest', round(float(E.max()), 3), 'each frame', np.round(E.sum((1, 2))[::6], 0).tolist()); tick('DONE')
