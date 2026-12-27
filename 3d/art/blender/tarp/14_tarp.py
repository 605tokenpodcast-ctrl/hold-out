"""The lean-to's tarp, hung by Blender's cloth simulation: tied along the ridge pole by its eyelets, laid down five rafters, its foot held by stones. game/tarp.json: a grid of places in millimetres.
Shelter space, metres, y up; `HALF`, `NEAR`, `FAR` are BODY.leanto in the game.    blender -b --python 14_tarp.py"""
import sys, os, json; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, bpy, numpy as np
OUT, WK = H0 + '/game/', H0 + '/work/'; HALF, NEAR, FAR = [float(x) for x in os.environ.get('BODY', '1.4,0.2,2.3').split(',')]; w, z0, z1 = HALF, -NEAR, -FAR; back, top = z1 + .15, 1.72; WIDE = 2 * w + .30
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; V3 = lambda x, y, z: (x, -z, y)            # game to Blender
def pole(p, q, r):
    p, q = np.array(V3(*p)), np.array(V3(*q)); d = q - p; L = np.linalg.norm(d); bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=L, location=(p + q) / 2); o = bpy.context.object; from mathutils import Vector; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(d / L)); o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .006; o.collision.cloth_friction = 12
pole((-w - .25, top, z0 - .14), (w + .25, top, z0 - .14), .05)
for i in range(5): x = -w + i * w / 2; [pole((x, top + .02, z0 - .14), (x + d, -.05, back), .05) for d in (-.05, 0, .05)]            # their feet wander 5 cm either way in the game, and they have knots
NX, NY = 72, 56; a, c = np.array([top + .085, z0 - .10]), np.array([.05, back]); span = np.linalg.norm(c - a); nrm = np.array([-(c - a)[1], (c - a)[0]]) / span; nrm = nrm if nrm[0] > 0 else -nrm
SKIRT = .16; SK = span / (span + SKIRT); span += SKIRT; P, F = [], []            # its foot lies out along the ground, and the stones stand on that
for j in range(NY + 1):
    for i in range(NX + 1): v = j / NY; m_ = min(1, v / SK); y, z = a + (c - a) * m_ + nrm * (.035 * np.sin(m_ * np.pi) + .012 * np.sin(i * .9) * np.sin(j * .7) * (v < SK)); y, z = (y, z) if v <= SK else (c[0] - .025 * (v - SK) / (1 - SK), c[1] - SKIRT * (v - SK) / (1 - SK)); P.append(V3((i / NX - .5) * WIDE, y, z))
for j in range(NY):
    for i in range(NX): k = j * (NX + 1) + i; F.append((k, k + 1, k + NX + 2, k + NX + 1))
me = bpy.data.meshes.new('tarp'); me.from_pydata(P, [], F); o = bpy.data.objects.new('tarp', me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; g = o.vertex_groups.new(name='pin'); ties = []
for t in np.linspace(0, 1, 7): i = int(round(t * NX)); g.add([i, min(i + 1, NX)], 1., 'REPLACE'); ties.append(i)             # an eyelet tied to the ridge every half metre
r = np.random.default_rng(4)
for i6 in range(6): i = int(np.clip((i6 + .5 + r.uniform(-.15, .15)) / 6 * NX, 1, NX - 2)); g.add([(NY - q) * (NX + 1) + k for k in (i - 1, i, i + 1, i + 2) for q in (0, 1, 2)], 1., 'REPLACE')
m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 10; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 40; s.shear_stiffness = 18; s.bending_stiffness = 1.2; s.tension_damping = s.compression_damping = 12; s.bending_damping = 1.; s.air_damping = 2.; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -.022; s.shrink_max = -.022; m.collision_settings.collision_quality = 5; m.collision_settings.distance_min = .008; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = 140; sc.frame_end = 140
for f in range(1, 141): sc.frame_set(f)
ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); Q = np.array([tuple(v.co) for v in ev.vertices]); Q = np.stack([Q[:, 0], Q[:, 2], -Q[:, 1]], 1).reshape(NY + 1, NX + 1, 3)
R = Q[::2, ::2]; ny, nx = R.shape[0] - 1, R.shape[1] - 1; flat = np.array([[P[j * (NX + 1) + i] for i in range(0, NX + 1, 2)] for j in range(0, NY + 1, 2)]); flat = np.stack([flat[..., 0], flat[..., 2], -flat[..., 1]], -1); off = ((R - flat) @ np.array([0, nrm[0], nrm[1]]))
print('INFO size', w, z0, z1, 'cloth', round(WIDE, 2), 'by', round(span, 2), 'grid', nx, ny, 'moved', off.min().round(3), off.max().round(3), 'lowest', R[..., 1].min().round(3), 'finite', bool(np.isfinite(R).all()))
json.dump(dict(nx=nx, ny=ny, wide=round(WIDE * 1.022, 3), long=round(span * 1.022, 3), p=np.round(R * 1000).astype(int).ravel().tolist()), open(OUT + 'tarp.json', 'w'), separators=(',', ':'))
# the same as a mesh for trying: laid out as three.js lays a plane; colour carries the place on the cloth and its shade, uv the wind as today
N = np.zeros_like(R); du, dv = np.gradient(R, axis=1), np.gradient(R, axis=0); N = np.cross(dv, du); N /= np.linalg.norm(N, axis=-1, keepdims=True); I = []
for j in range(ny):
    for i in range(nx): A_, B_, C_, D_ = j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1; I += [A_, D_, B_, B_, D_, C_]            # wound to look out, so snow lies on it and its underside stays bare
T0, T1, T2 = [R.reshape(-1, 3)[np.array(I).reshape(-1, 3)[:, k]] for k in range(3)]; fn = np.cross(T1 - T0, T2 - T0); N = N if (fn * N.reshape(-1, 3)[np.array(I).reshape(-1, 3)[:, 0]]).sum() > 0 else -N
u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1)); X = (u - .5) * WIDE; free = np.sin(np.minimum(1, v / SK) * np.pi) * np.where(np.abs(X) > w, 1, .25 + .75 * np.abs(np.sin((X + w) / w * 2 * np.pi)))
json.dump(dict(tarp=dict(kind='tarp', p=np.round(R, 4).ravel().tolist(), n=np.round(N, 4).ravel().tolist(), uv=np.round(np.stack([free, np.ones_like(free)], -1), 4).ravel().tolist(), c=np.round(np.stack([u, v, np.ones_like(u)], -1), 4).ravel().tolist(), i=I)), open(WK + 'tarp.json', 'w')); print('INFO file', os.path.getsize(OUT + 'tarp.json'), 'triangles', len(I) // 3); print('DONE')
