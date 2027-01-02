"""A wool blanket and a robe of hides let fall over the bed by Blender's cloth, the top of each turned back. Places in metres from the top of the bed under them, y up, the head toward -z.
Writes <work>/<name>.npz with a grid `p`.    python 2_covers.py <work> blanket|blanketlow|robe|robelow      (`low`: with no sleeping bag under it; the bag is 1_bag.py's)"""
import sys, bpy, numpy as np; from scipy.interpolate import griddata; from scipy.ndimage import gaussian_filter
WK, NAME = sys.argv[1:3]; robe = NAME.startswith('robe'); low = NAME.endswith('low')
W, LEN, FOLD, STEP = (1.24, 1.62, .0, .022) if robe else (1.46, 1.86, .27, .02)            # the cloth as it's cut: wide, long; how much of its top is turned back; its net
NX, NZ = int(round(W / STEP)), int(round(LEN / STEP)); rng = np.random.default_rng(8 + robe + 2 * low)
DROP = .13; wave = lambda x, z: .010 * np.sin(x * 11 + 1) * np.cos(z * 8) + .007 * np.sin(x * 23 + z * 17)
gx, gz = np.meshgrid(np.arange(-.95, .951, .02), np.arange(-1.25, 1.351, .02)); ed = np.clip((.44 + .02 * np.sin(gz * 9) - np.abs(gx)) / .07, 0, 1) * np.clip((1.02 + .02 * np.sin(gx * 11) - np.abs(gz)) / .07, 0, 1)
gy = -DROP + (DROP - .005) * (ed * ed * (3 - 2 * ed)) + wave(gx, gz) * ed
if not low:
    d = np.load(WK + '/bag.npz'); T = d['top'].reshape(-1, 3); T = T[np.isfinite(T[:, 0])]; h = griddata(T[:, [0, 2]], T[:, 1], (gx, gz), 'linear'); gy = np.fmax(gy, gaussian_filter(np.where(np.isfinite(h), h, -DROP), .8))
else: gy = np.maximum(gy, np.where((np.abs(gx) < .31) & (np.abs(gz) < .92), .0, -9))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mesh(n, P, q): m = bpy.data.meshes.new(n); m.from_pydata(np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1).reshape(-1, 3).tolist(), [], np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4).tolist()); o = bpy.data.objects.new(n, m); sc.collection.objects.link(o); return o
g = mesh('bed', np.stack([gx, gy, gz], -1), np.arange(gx.size).reshape(gx.shape)); g.modifiers.new('c', 'COLLISION'); g.collision.thickness_outer = .008; g.collision.cloth_friction = 30; g.collision.damping = .6
i, j = np.meshgrid(np.arange(NX + 1), np.arange(NZ + 1)); x = (i / NX - .5) * W; s = j / NZ * LEN; top = (.34 if not robe else .30)
# Laid out flat over it, its top folded over on itself, a little askew.
START = -.52 if not robe else -.42
z = np.where(s < FOLD, START + FOLD - s, START + s - FOLD); y = np.where(s < FOLD, top + .035, top); k = np.clip((np.abs(s - FOLD)) / .05, 0, 1); y = np.where(s < FOLD, top + .035 * np.sqrt(k), top)
y = y + .01 * np.sin(x * 7 + z * 5) + .006 * np.sin(x * 19 - z * 13 + 2); a = np.radians(2.5 if not robe else -2); x, z = x * np.cos(a) - z * np.sin(a) + .02, x * np.sin(a) + z * np.cos(a)
o = mesh(NAME, np.stack([x, y, z], -1), np.arange(x.size).reshape(x.shape)); m = o.modifiers.new('cloth', 'CLOTH'); c = m.settings; c.quality = 8; c.mass = .035 if robe else .03
c.tension_stiffness = c.compression_stiffness = 15; c.shear_stiffness = 6; c.bending_stiffness = .5 if robe else .35; c.tension_damping = c.compression_damping = 8; c.bending_damping = 1; c.air_damping = 1.5
C = m.collision_settings; C.distance_min = .008 if robe else .006; C.use_self_collision = not robe; C.self_distance_min = .010 if robe else .007; C.self_friction = 12; C.collision_quality = 3
END = 75; m.point_cache.frame_end = END
# As it lands it's pushed together a little from the sides and the foot, which is where its folds come from.
v = o.vertex_groups.new(name='pin')
for f in range(1, END + 1): sc.frame_set(f)
ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); Q = np.array([tuple(q.co) for q in ev.vertices]); Q = np.stack([Q[:, 0], Q[:, 2], -Q[:, 1]], 1).reshape(NZ + 1, NX + 1, 3)
if robe: Q = gaussian_filter(Q, (1.3, 1.3, 0), mode='nearest')            # (hide is stiffer than any cloth: no small creases)
print('INFO', NAME, Q.shape, Q.min((0, 1)).round(3), Q.max((0, 1)).round(3)); np.savez(f'{WK}/{NAME}.npz', p=Q, W=W, L=LEN, fold=FOLD, bed=np.stack([gx, gy, gz], -1))
