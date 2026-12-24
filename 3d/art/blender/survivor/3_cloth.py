"""The coat and the trousers as real cloth. They are cut longer than the body; the cuffs, belt and hems are then drawn up to where they sit, and the spare cloth folds by itself.
blender -b --python 3_cloth.py -- coat|trousers [cell] [bend]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, pickle, time; from kit import W
from common import *; from sculpt import *; import figure as f; from figure import A, L, R, along, step, noise, FORE, UPPER
what = sys.argv[1]; coatish = what == 'coat'; h = float(sys.argv[2]) if len(sys.argv) > 2 else .0075; bend = float(sys.argv[3]) if len(sys.argv) > 3 else (4. if coatish else 1.6); t0 = time.time(); RISE, END = 30, 46
belt = lambda p: np.exp(-((p[:, 1] - 1.03) / .03) ** 2)
def slim(p): x, y, z = p.T; return .006 * np.exp(-((y - 1.26) / .09) ** 2) * step(.0, .09, np.abs(z)) * (np.abs(x) < .2)          # chest and back flatter
if coatish: under = lambda p: f.coat(p, False) + .022 + .008 * belt(p) + slim(p); outer = lambda p: f.coat(p, False) - .001 + slim(p) * .8; lo, hi = (-.62, .70, -.24), (.62, 1.54, .24)
else: under = lambda p: f.trousers(p, False) + .019; outer = lambda p: f.trousers(p, False) - .003; lo, hi = (-.24, .3, -.18), (.24, 1.06, .18)
Bv, Bf, _ = dense(under, lo, hi, .0085, 4); Cv, Cf, _ = dense(outer, lo, hi, .006, 5)
s = fresh(); o = mesh('t', b(Cv), Cf); md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = h; md.adaptivity = 0; o.modifiers.new('s', 'SMOOTH').iterations = 3; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
Cv = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', Cv); Cv = g(Cv.reshape(-1, 3)).astype(float); Q = np.array([p.vertices[:] for p in e.polygons if len(p.vertices) == 4]); bpy.data.objects.remove(o)
CUFF, HEM, NECK = FORE - .022, .752, 1.478; q = Cv[Q].mean(1); s_ = np.where(Cv[:, 0] < 0, 0, 1); arm = lambda p: np.where(p[:, 0] < 0, along(p, L['el'], L['f']), along(p, R['el'], R['f']))
cut = ((q[:, 1] < HEM) | ((q[:, 1] > NECK) & (np.abs(q[:, 0]) < .14)) | ((arm(q) > CUFF) & (np.abs(q[:, 0]) > .25))) if coatish else ((q[:, 1] < .348) | (q[:, 1] > 1.0))
Q = Q[~cut]; use, Q = np.unique(Q, return_inverse=True); Cv, Q = Cv[use], Q.reshape(-1, 4); E = np.sort(np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]), 1); ue, n = np.unique(E, axis=0, return_counts=True); edge = np.unique(ue[n == 1])
x, y, z = Cv[edge].T                                               # cut edges made straight
if coatish:
    a = arm(Cv[edge]); d = np.where((x < 0)[:, None], L['f'], R['f']); sl = (np.abs(x) > .3); Cv[edge] += d * ((CUFF - a) * sl)[:, None]; Cv[edge, 1] = np.where(sl, Cv[edge, 1], np.where(y < 1.0, HEM, NECK))
else: Cv[edge, 1] = np.where(y < .6, .348, 1.0)
x, y, z = Cv.T; ax = np.abs(x); long_ = np.zeros_like(Cv); print('INFO cloth', what, len(Cv), 'body', len(Bv), round(time.time() - t0, 1), flush=True)
if coatish:
    a = arm(Cv); on = step(.24, .30, ax); up = np.where(x < 0, along(Cv, L['sh'], L['u']), along(Cv, R['sh'], R['u'])); d = np.where((x < 0)[:, None], L['f'], R['f'])
    ramp = np.interp(np.where(a > 0, UPPER + a, np.minimum(up, UPPER)), [.10, .20, UPPER, UPPER + .10, UPPER + CUFF - .02], [0, .010, .040, .058, .092]); long_ += d * (ramp * on)[:, None]
    long_[:, 1] -= (1 - on) * np.interp(y, [1.05, 1.13, 1.22, 1.34], [.050, .040, .020, 0]); pin = np.maximum.reduce([np.exp(-((y - 1.03) / .012) ** 2) * (ax < .27), step(1.44, 1.47, y) * (ax < .13), step(CUFF - .034, CUFF - .02, a) * (ax > .25)])
    room = np.clip(.35 + .5 * on * np.exp(-(a / .07) ** 2) + .3 * step(.98, .86, y) * (1 - on), 0, 1)
else: long_[:, 1] -= np.interp(y, [.37, .46, .54, .62, .86], [.115, .080, .052, .026, 0]); pin = np.maximum(step(.90, .95, y), step(.385, .365, y)); room = np.full(len(Cv), .5)
rest = Cv + long_ + np.stack([noise(Cv, 13, 1), noise(Cv, 13, 5) * .3, noise(Cv, 13, 9)], 1) * .003
s.gravity = (0, 0, -9.81); body = mesh('body', b(Bv), Bf); ob = mesh(what, b(rest), Q)
def group(name, w):
    vg = ob.vertex_groups.new(name=name); w = np.round(w, 2)
    for v in np.unique(w):
        if v > 0: vg.add(np.nonzero(w == v)[0].tolist(), float(v), 'REPLACE')
group('pin', pin); group('room', room); ob.shape_key_add(name='Basis', from_mix=False); k = ob.shape_key_add(name='sit', from_mix=False); k.data.foreach_set('co', np.asarray(b(Cv), np.float32).ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=RISE)
body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .004; body.collision.cloth_friction = 25
m = ob.modifiers.new('cloth', 'CLOTH'); st = m.settings; st.quality = 6; st.mass = .3; st.tension_stiffness = 30; st.compression_stiffness = 30; st.shear_stiffness = 8; st.bending_stiffness = bend; st.bending_damping = 1.0; st.vertex_group_mass = 'pin'; st.air_damping = 2.5; st.use_dynamic_mesh = False
st.vertex_group_shrink = 'room'; st.shrink_min = 0.0; st.shrink_max = -.02; m.collision_settings.distance_min = .004; m.collision_settings.collision_quality = 3; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .004; m.point_cache.frame_end = END
for fr in range(1, END + 1):
    s.frame_set(fr)
    if fr % 10 == 0: print('INFO frame', fr, round(time.time() - t0, 1), flush=True)
e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; V = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', V); V = g(V.reshape(-1, 3)).astype(float)
pickle.dump((V, Q, Cv), open(W + what + '_cloth.pkl', 'wb')); mv = np.linalg.norm(V - Cv, axis=1); print('INFO saved', what, 'moved mean', mv.mean().round(4), 'most', mv.max().round(3), round(time.time() - t0, 1), 's')
kit.gpu(); s.cycles.samples = 24; body.hide_render = True; c = bpy.data.materials.new('c'); c.use_nodes = True; c.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.3, .3, .3, 1); sh = mesh('show', b(V), Q); sh.data.materials.append(c); sh.modifiers.new('s', 'SUBSURF').render_levels = 2; ob.hide_render = True
import studio; studio.S = s; studio.setup(24); out = []
for i, (x, yy) in enumerate(((1.1, 1.75), (-1.3, -1.6))): p = f'{W}c_{what}{i}.png'; at = (0, 0, 1.12 if coatish else .68); studio.shot(p, (x, yy, 1.4 if coatish else .9), at, 62 if coatish else 80, 900, 800); out.append(p)
studio.sheet(out, 2, f'{W}c_{what}.jpg'); print('DONE')
