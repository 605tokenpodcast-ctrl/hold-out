"""What's pulled over you as you lie down, by Blender's cloth: one sheet, heaped over your shins, its edge taken by both hands and drawn up to the chin over legs, belly and chest as they go down (`lying.json`: where each joint is,
by the millisecond, as the game moves them; ../../../src/acts/camp.ts `NIGHT`). Places in metres from where you lie, y up, the head toward +z. Writes <work>/drawn.npz with a net for each of `TIMES`.    python 4_drawn.py <work>"""
import os, sys, json, bpy, numpy as np; from mathutils import Vector, Matrix; from scipy.ndimage import gaussian_filter
WK = sys.argv[1]; d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lying.json'))); R = np.array(d['rows']); MS = R[:, 0] / 1000; at = {n: R[:, 1 + 3 * i:4 + 3 * i] for i, n in enumerate(d['names'])}; fist = {'L': R[:, -6:-3], 'R': R[:, -3:]}
TIMES = [1.30, 1.44, 1.56, 1.68, 1.80, 1.92, 2.04, 2.18, 2.34, 2.50, 3.0]; T0, T1, SLOW, REST, FPS = 1.30, 3.0, 4.0, 34, 24
where = lambda a, t: np.array([np.interp(t, MS, a[:, k]) for k in range(3)]); B = lambda p: Vector((p[0], -p[2], p[1]))
W, LEN, STEP = 1.30, 1.80, .032; NX, NZ = int(round(W / STEP)), int(round(LEN / STEP))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = FPS; END = REST + int((T1 - T0) * SLOW * FPS); clock = lambda f: T0 + max(0, f - REST) / FPS / SLOW; sc.frame_end = END
def obj(n, V, F): m = bpy.data.meshes.new(n); m.from_pydata([tuple(v) for v in V], [], [tuple(map(int, f)) for f in F]); o = bpy.data.objects.new(n, m); sc.collection.objects.link(o); return o
def solid(o): o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .009; o.collision.cloth_friction = 12; o.collision.damping = .5
# the bed, its edges falling away
gx, gz = np.meshgrid(np.linspace(-.9, .9, 61), np.linspace(-1.3, 1.4, 91)); e = np.clip((.46 - np.abs(gx)) / .09, 0, 1); gy = -.10 + .10 * e * e * (3 - 2 * e); q = np.arange(gx.size).reshape(gx.shape)
solid(obj('bed', [B((x, y, z)) for x, y, z in zip(gx.ravel(), gy.ravel(), gz.ravel())], np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4)))
# you: a capsule for each part, going where its joints go
def limb(n, a, b, r0, r1, flat=1.0, da=0, db=0):
    V, F, N, K = [], [], 18, 14
    for k in range(K + 1):
        u = k / K; s = -np.cos(np.pi * u); z = .5 + .5 * np.clip(s * 1.25, -1, 1); cap = np.sqrt(max(0, 1 - max(0, abs(s) - .55) ** 2 / .45 ** 2)); r = (r0 + (r1 - r0) * z) * cap
        V += [(np.cos(t) * r, np.sin(t) * r * flat, z) for t in np.arange(N) / N * 2 * np.pi]
    F = [(k * N + i, k * N + (i + 1) % N, (k + 1) * N + (i + 1) % N, (k + 1) * N + i) for k in range(K) for i in range(N)]; o = obj(n, V, F); solid(o); o.rotation_mode = 'QUATERNION'; was = None
    for f in range(0, END + 1, 2):
        t = clock(f); p, s = where(a, t) + np.array([0, da, 0]), where(b, t) + np.array([0, db, 0]); P, S = B(p), B(s); ax = S - P; z = ax.normalized(); x = Vector((1, 0, 0)); x = (x - z * x.dot(z)).normalized(); y = z.cross(x); M = Matrix((x, y, z)).transposed(); k = M.to_quaternion()
        if was is not None and was.dot(k) < 0: k.negate()
        was = k; o.location = P; o.rotation_quaternion = k; o.scale = (1, 1, ax.length); [o.keyframe_insert(c, frame=f) for c in ('location', 'rotation_quaternion', 'scale')]
limb('trunk', at['pelvis'], at['neck'], .185, .195, .80); limb('hips', at['thighL'], at['thighR'], .125, .125)
for s in 'LR': limb('thigh' + s, at['thigh' + s], at['shin' + s], .105, .08); limb('shin' + s, at['shin' + s], at['foot' + s], .068, .058)
# feet point up and away from the ankle once you lie
for s in 'LR':
    toe = at['foot' + s].copy(); k = np.clip((MS - 1.5) / .6, 0, 1)[:, None]; toe += (1 - k) * np.array([0, -.03, -.16]) + k * np.array([-.06 if s == 'L' else .06, .165, -.16]); limb('toe' + s, at['foot' + s] + k * np.array([0, -.01, -.05]), toe, .098, .105)
# the sheet, to and fro over the shins; its edge, where the hands will be, held; the other tucked under at the foot of the bed
i, j = np.meshgrid(np.arange(NX + 1), np.arange(NZ + 1)); x = (i / NX - .5) * W; s = j / NZ * LEN; rng = np.random.default_rng(4)
foot, hem, n = -.86, -.30, 5; z = foot + (s / LEN) * (hem - foot); tri = np.abs(((s / LEN * n) % 1) * 2 - 1); H = np.sqrt((LEN / n / 2) ** 2 - ((hem - foot) / n / 2) ** 2); y = .52 + (1 - tri) * H * .98 + .012 * np.sin(x * 9 + s * 5) + .01 * np.sin(x * 17 - s * 9); z = z + .01 * np.sin(x * 13 + 1)
sheet = obj('sheet', [B(p) for p in zip(x.ravel(), y.ravel(), z.ravel())], (lambda q: np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4))(np.arange(x.size).reshape(x.shape)))
for side, sx in (('L', -.21), ('R', .21)):
    g = sheet.vertex_groups.new(name=side); w = np.where((j >= NZ - 1) & (np.abs(x - sx) < .05), 1., 0).ravel(); [g.add([int(k)], float(v), 'ADD') for k, v in enumerate(w) if v > 0]; here = np.array([x.ravel()[w > 0].mean(), y.ravel()[w > 0].mean(), z.ravel()[w > 0].mean()])
    o = bpy.data.objects.new('hand' + side, None); sc.collection.objects.link(o); o.location = B(here); bpy.context.view_layer.update()
    h = sheet.modifiers.new('h' + side, 'HOOK'); h.object = o; h.vertex_group = side; h.matrix_inverse = o.matrix_world.inverted(); lay = np.array([sx, .47, -.33])
    for f in range(0, END + 1, 2):
        t = clock(f); k = np.clip((t - 1.36) / .2, 0, 1); k = k * k * (3 - 2 * k); p = where(fist[side], t) - np.array([0, .01, 0]); u = np.clip(f / REST, 0, 1); o.location = B((1 - u) * here + u * ((1 - k) * lay + k * p)); o.keyframe_insert('location', frame=f)
g = sheet.vertex_groups.new(name='F'); low = (j == 0) & (np.abs(x) < .42); [g.add([int(k)], 1., 'ADD') for k in np.flatnonzero(low.ravel())]; o = bpy.data.objects.new('foot', None); sc.collection.objects.link(o); here = np.array([0, y[low].mean(), z[low].mean()]); o.location = B(here); bpy.context.view_layer.update()
h = sheet.modifiers.new('hF', 'HOOK'); h.object = o; h.vertex_group = 'F'; h.matrix_inverse = o.matrix_world.inverted()
for f, p in ((0, here), (REST - 8, (0, .03, -.95)), (END, (0, .03, -.95))): o.location = B(p); o.keyframe_insert('location', frame=f)
pin = sheet.vertex_groups.new(name='pin'); w = np.where((j >= NZ - 1) & (np.abs(np.abs(x) - .21) < .05) | low, 1., 0).ravel(); [pin.add([int(k)], float(v), 'ADD') for k, v in enumerate(w) if v > 0]
m = sheet.modifiers.new('cloth', 'CLOTH'); c = m.settings; c.quality = 9; c.mass = .03; c.vertex_group_mass = 'pin'; c.pin_stiffness = 1; c.tension_stiffness = c.compression_stiffness = 15; c.shear_stiffness = 6; c.bending_stiffness = 5; c.tension_damping = c.compression_damping = 8; c.bending_damping = 1; c.air_damping = 2
C = m.collision_settings; C.distance_min = .008; C.use_self_collision = True; C.self_distance_min = .008; C.self_friction = 4; C.collision_quality = 3; m.point_cache.frame_end = END; want = {REST + int(round((t - T0) * SLOW * FPS)): k for k, t in enumerate(TIMES)}; out = np.zeros((len(TIMES), NZ + 1, NX + 1, 3))
for f in range(1, END + 1):
    sc.frame_set(f)
    if f in want or f == END:
        ev = sheet.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); Q = np.array([tuple(v.co) for v in ev.vertices]); out[want.get(f, len(TIMES) - 1)] = np.stack([Q[:, 0], Q[:, 2], -Q[:, 1]], 1).reshape(NZ + 1, NX + 1, 3); print('INFO', f, round(clock(f), 2), Q.min(0).round(2), Q.max(0).round(2), flush=True)
np.savez(WK + '/drawn.npz', p=out, t=TIMES, W=W, L=LEN)
