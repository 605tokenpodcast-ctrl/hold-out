"""The coat and the trousers as real cloth: cut a little long and full, dropped on the body, and left to fold.  python3 cloth.py coat|trousers"""
from where import WORK
from common import *; from sculpt import *; import figure as f, pickle, time, sys
from figure import A, L, R, along, step
what = sys.argv[1]; coatish = what == 'coat'; t0 = time.time()
if coatish:
    under = lambda p: f.coat(p, False) + 0.013 + 0.006 * np.exp(-((p[:, 1] - 1.03) / 0.03) ** 2); outer = lambda p: f.coat(p, False) - 0.002; lo, hi, h = (-0.62, 0.71, -0.24), (0.62, 1.52, 0.24), 0.0085
else:
    under = lambda p: f.trousers(p, False) + 0.012; outer = lambda p: f.trousers(p, False) - 0.004; lo, hi, h = (-0.24, 0.3, -0.18), (0.24, 1.06, 0.18), 0.0075
Bv, Bf, _ = dense(under, lo, hi, 0.0085, 4); Cv, Cf, _ = dense(outer, lo, hi, h, 4); q = Cv[Cf].mean(1)
if coatish:
    cut = (q[:, 1] < 0.752) | ((q[:, 1] > 1.478) & (np.abs(q[:, 0]) < 0.14))
    for sd in (L, R): cut |= along(q, sd['el'], sd['f']) > f.FORE - 0.022
else: cut = (q[:, 1] < 0.345) | (q[:, 1] > 1.0)
Cf = Cf[~cut]; use, Cf = np.unique(Cf, return_inverse=True); Cv, Cf = Cv[use], Cf.reshape(-1, 3); y = Cv[:, 1]
s = fresh(); s.gravity = (0, 0, -9.81); body = mesh('body', b(Bv), Bf); ob = mesh(what, b(Cv), Cf)
if coatish:
    pin = np.maximum(np.exp(-((y - 1.03) / 0.016) ** 2), step(1.44, 1.47, y) * (np.abs(Cv[:, 0]) < 0.13))
    for sd in (L, R): pin = np.maximum(pin, step(f.FORE - 0.06, f.FORE - 0.03, along(Cv, sd['el'], sd['f'])) * (np.abs(Cv[:, 0]) > 0.25))
else: pin = np.maximum(step(0.9, 0.95, y), step(0.375, 0.355, y))
vg = ob.vertex_groups.new(name='pin')
for i, w in enumerate(pin):
    if w > 0.02: vg.add([i], float(w), 'REPLACE')
body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.006; body.collision.cloth_friction = 10
m = ob.modifiers.new('cloth', 'CLOTH'); st = m.settings; st.quality = 5; st.mass = 0.4; st.tension_stiffness = st.compression_stiffness = 22; st.shear_stiffness = 10; st.bending_stiffness = 3.5 if coatish else 1.6; st.vertex_group_mass = 'pin'
st.shrink_min = st.shrink_max = -0.1 if coatish else -0.12; m.collision_settings.distance_min = 0.005; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = 32
for fr in range(1, 33): s.frame_set(fr)
e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; V = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', V); V = g(V.reshape(-1, 3))
pickle.dump((V, Cf, Cv), open(f'{WORK}/{what}_cloth.pkl', 'wb')); print(what, len(Cv), 'points, moved', round(float(np.linalg.norm(V - Cv, axis=1).mean()), 4), round(time.time() - t0, 1), 's')
