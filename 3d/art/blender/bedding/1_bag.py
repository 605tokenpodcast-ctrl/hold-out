"""A mummy sleeping bag lying empty on the boughs, sewn and filled by Blender's cloth: two sheets of nylon stitched through to each other in rows, blown up a little and let sink.
Writes <work>/bag.npz: both sheets as grids of places (metres, y up, its head toward -z), to be made into a model and pictures by 3_bedding.py.    python 1_bag.py <work>"""
import sys, os, bpy, numpy as np
WK = sys.argv[1]; FAST = len(sys.argv) > 2
M0, PR = float(os.environ.get("M0", ".01")), float(os.environ.get("PR", "8"))
TUBE, NU, PER = .19, (48 if FAST else 84), (12 if FAST else 20); TUBES = 13; NV = TUBES * PER; L = TUBES * TUBE                     # 2.47 m long, laid flat: filled, it's 2 m
rng = np.random.default_rng(5)
v = np.linspace(0, 1, NV + 1); z = v * L - L / 2
half = 1.17 * np.interp(z / L * 1.976, [-.99, -.95, -.88, -.78, -.66, -.52, -.36, 0, .5, .8, .93, .99], [.06, .16, .225, .25, .285, .375, .405, .385, .315, .275, .24, .16])          # of the flat pattern: filling draws it in
from scipy.ndimage import gaussian_filter1d; half = gaussian_filter1d(half, NV / 110, mode='nearest')
u = np.linspace(-1, 1, NU + 1); U, V = np.meshgrid(u, v); X = U * half[:, None]; Z = np.broadcast_to(z[:, None], X.shape).copy()
Z += .012 * np.sin(X * 6 + 1) * (1 - np.abs(V * 2 - 1))                                                               # the rows are never quite straight
HOLE = lambda x, z_: np.hypot(x / .165, (z_ + .96) / .19)                                                            # the face's hole, in the upper sheet
ZIP = .62                                                                                                                # across, of the half width: where the zip runs, from the hood down
seam = np.zeros_like(X, bool); seam[::PER] = True; seam[HOLE(X, Z) < 1.4] = False; seam[:, 0] = seam[:, -1] = True; seam[0] = seam[-1] = True              # (round the face the two sheets are free of each other, and the hood stands)
zi = int(round((ZIP + 1) / 2 * NU)); zrow = (z > -.70); flat = np.zeros_like(seam); flat[zrow, zi] = flat[zrow, zi + 1] = True
idt = np.arange(X.size).reshape(X.shape); idb = idt + X.size; idb[seam] = idt[seam]
top = np.stack([X, Z, np.full_like(X, .05) + .012 * ~seam], -1).reshape(-1, 3); bot = np.stack([X, Z, np.full_like(X, .05) - .012 * ~seam], -1).reshape(-1, 3)
P = np.concatenate([top, bot]); F = []
h = HOLE(X, Z); cut = np.minimum.reduce([h[:-1, :-1], h[1:, :-1], h[1:, 1:], h[:-1, 1:]]) <= 1; near = np.zeros_like(seam)
for a_, b_ in ((slice(None, -1), slice(None, -1)), (slice(1, None), slice(None, -1)), (slice(1, None), slice(1, None)), (slice(None, -1), slice(1, None))): near[a_, b_] |= cut
rim = near & (h > 1)                                                                                                    # its edge is drawn onto the oval, not left in steps
for k in (top,): q = k.reshape(*X.shape, 3); q[rim, 0] = X[rim] / h[rim]; q[rim, 1] = -.96 + (Z[rim] + .96) / h[rim]
P = np.concatenate([top, bot])
for j in range(NV):
    for i in range(NU):
        a, b, c, d = (j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)
        if min(h[a], h[b], h[c], h[d]) > 1: F.append((idt[a], idt[b], idt[c], idt[d]))
        F.append((idb[a], idb[d], idb[c], idb[b]))
F = np.array(F); used = np.unique(F); new = -np.ones(len(P), int); new[used] = np.arange(len(used)); me = bpy.data.meshes.new('bag')
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; me = bpy.data.meshes.new('bag'); Pb = P[used] * [1, -1, 1]
me.from_pydata(Pb.tolist(), [], new[F][:, ::-1].tolist()); me.update(); o = bpy.data.objects.new('bag', me); sc.collection.objects.link(o)
# what it lies on: boughs, neither flat nor hard
gx, gz = np.meshgrid(np.linspace(-.8, .8, 65), np.linspace(-1.3, 1.3, 105)); from numpy import sin, cos
gy = -.012 + .010 * sin(gx * 9 + 1) * cos(gz * 7) + .007 * sin(gx * 23 + gz * 17); G = np.stack([gx, -gz, gy], -1).reshape(-1, 3); q = np.arange(G.shape[0]).reshape(gx.shape)
gm = bpy.data.meshes.new('bed'); gm.from_pydata(G.tolist(), [], np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4).tolist()); go = bpy.data.objects.new('bed', gm); sc.collection.objects.link(go)
go.modifiers.new('c', 'COLLISION'); go.collision.thickness_outer = .006; go.collision.cloth_friction = 18
# the rim of the hood and the foot are drawn in by their cords; every row is cut with a little more cloth than it needs, and never the same
g = o.vertex_groups.new(name='shrink'); hh = np.concatenate([h.ravel(), np.full(X.size, 9.)])[used]; vv = np.concatenate([V.ravel(), V.ravel()])[used]; slack = rng.uniform(0, 1, TUBES + 1)
sm = np.concatenate([seam.ravel(), seam.ravel()])[used]; w = -.02 + .06 * np.interp(vv * TUBES, np.arange(TUBES + 1), slack); w[sm] = .12          # (the thread draws each seam up, and the cloth puckers along it)
w = np.where(hh < 1.3, .12, w); w = np.where(hh < 1.1, .34, w); w = (w + .1) / .5
for i, x in enumerate(w): g.add([i], float(x), 'REPLACE')
m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = M0; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 5; s.bending_stiffness = .035; s.tension_damping = s.compression_damping = 6; s.bending_damping = .4; s.air_damping = 2
s.use_pressure = True; s.uniform_pressure_force = 1.5; s.vertex_group_shrink = 'shrink'; s.shrink_min = -.10; s.shrink_max = .40
m.collision_settings.distance_min = .004; m.collision_settings.collision_quality = 3
END = 60 if not FAST else 50
for k, p in ((1, .8), (18, 1.3), (34, 1.), (END, .8)): s.uniform_pressure_force = p * PR; s.keyframe_insert('uniform_pressure_force', frame=k)
m.point_cache.frame_end = END
import time; t0 = time.time()
for f in range(1, END + 1):
    sc.frame_set(f)
    if f % 20 == 0: print('frame', f, round(time.time() - t0), 's', flush=True)
ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); Q = np.array([tuple(x.co) for x in ev.vertices]); Q = np.stack([Q[:, 0], Q[:, 2], -Q[:, 1]], 1)
full = np.full((len(P), 3), np.nan); full[used] = Q; T = full[idt.ravel()].reshape(*X.shape, 3); B = full[idb.ravel()].reshape(*X.shape, 3)
print('INFO', np.nanmin(T, (0, 1)).round(3), np.nanmax(T, (0, 1)).round(3), np.nanmin(B[..., 1]).round(3)); np.savez(WK + '/bag.npz', top=T, bot=B, h=h, X=X, Z=Z, U=U, V=V, seam=seam, zi=zi, zrow=zrow, TUBES=TUBES, PER=PER, half=half)
