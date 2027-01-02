"""How a sleeve creases at the elbow and a trouser leg at the knee: a tube of cloth, a little long, over a limb that bends, settled by Blender's cloth.

    python art/blender/survivor/limb_cloth.py <sleeve|leg> <degrees> out.npz        under a minute each

`h`: how far the cloth stands off the plain skinned tube, a row for each place down the limb (`t`, metres from the joint), a column for each place round it (0: the inside of the bend)."""
import os, sys, time; import numpy as np, bpy
from mathutils.bvhtree import BVHTree; from mathutils import Vector
A = np.array; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); t0 = time.time()
KIND, DEG, OUT = sys.argv[1], float(sys.argv[2]), sys.argv[3]
# Down the limb from the joint: how wide the cloth is there, and how much of it goes with the far bone (both as they are in survivor.bin); the limb inside it; how long the cloth is for its length; how stiff
K = dict(sleeve=dict(t=[-.24, -.18, -.12, -.06, 0, .06, .12, .18, .24], r=[.066, .070, .074, .070, .070, .064, .056, .050, .050], w=[0, 0, .07, .17, .56, .98, 1, 1, 1], limb=(.050, .046, .034), long=1.045, wide=1.0, bend=220., heavy=.5, thick=.003),
         leg=dict(t=[-.30, -.24, -.18, -.12, -.06, 0, .06, .12, .18], r=[.078, .078, .080, .080, .077, .077, .077, .067, .064], w=[0, 0, 0, 0, .02, .5, .98, 1, 1], limb=(.066, .056, .050), long=1.05, wide=1.0, bend=120., heavy=.4, thick=.002))[KIND]
MORE = .085; H = float(os.environ.get("FINE", .0085)); T0, T1 = K['t'][0], K['t'][-1]; M = round(2 * np.pi * .07 / H); N = round((T1 + MORE - T0) * K['long'] / H); t = np.linspace(T0, T1 + MORE, N); a = np.arange(M) / M * 2 * np.pi; r = np.interp(t, K['t'], K['r']); ker = np.hanning(15); r = np.convolve(np.pad(r, 7, 'edge'), ker / ker.sum(), 'valid')
w_ = np.convolve(np.pad(np.interp(t, K['t'], K['w']), 7, 'edge'), ker / ker.sum(), 'valid')
def turn(p, th): c, s = np.cos(th), np.sin(th); x, y = p[..., 0], p[..., 1]; return np.stack([x * c - y * s, x * s + y * c, p[..., 2]], -1)
def tube(t, r, w, th):
    """The plain tube as the game bends it: each row part of the way between the two bones."""
    p = np.stack([r[:, None] * np.cos(a), np.repeat(-t[:, None], len(a), 1), r[:, None] * np.sin(a)], -1); return p * (1 - w[:, None, None]) + turn(p, th) * w[:, None, None]
def limb(up):
    """What's in it: two bones' worth of arm or leg, each rounded off at the joint (one bent tube would run through itself on the inside, and the cloth snag there)."""
    L = (-T0 if up else T1 + MORE) + .06; R0, R1 = K['limb'][1], K['limb'][0 if up else 2]; q = np.linspace(np.pi / 2, .12, 9); s = np.r_[-R0 * np.sin(q), np.linspace(0, L, 24)]; R = np.r_[R0 * np.cos(q) + 1e-4, np.interp(np.linspace(0, L, 24), [0, .16], [R0, R1])]; k = 1 if up else -1
    p = np.stack([R[:, None] * np.cos(a), np.repeat(k * s[:, None], len(a), 1), R[:, None] * np.sin(a)], -1); return p[::-1] if up else p
def quads(n, m): return [(y * m + x, y * m + (x + 1) % m, (y + 1) * m + (x + 1) % m, (y + 1) * m + x) for y in range(n - 1) for x in range(m)]
def mesh(name, v, n):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v.reshape(-1, 3)], [], quads(n, len(a))); me.update()      # (facing out, or the cloth falls through)
    f0 = me.polygons[0]; assert f0.normal.to_tuple()[0] * f0.center[0] + f0.normal.to_tuple()[2] * f0.center[2] > 0
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def moved(o, shapes, frames):
    """Goes from one shape to the next at these frames."""
    o.shape_key_add(name='Basis', from_mix=False)
    for i, v in enumerate(shapes):
        k = o.shape_key_add(name=str(i), from_mix=False); k.data.foreach_set('co', v.astype(np.float32).ravel())
        for j, f in enumerate(frames): k.value = float(i == j); k.keyframe_insert('value', frame=f)
    act = o.data.shape_keys.animation_data.action
    for c in act.layers[0].strips[0].channelbags[0].fcurves:
        for p in c.keyframe_points: p.interpolation = 'LINEAR'
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.gravity = (0, -9.81, 0)
steps = np.linspace(0, np.radians(DEG), max(3, round(DEG / 12) + 1)); frames = np.linspace(8, 64, len(steps)).round().astype(int); END = 84
for up in (True, False):
    b = limb(up); o = mesh('limb', b, len(b))
    if not up:
        for th, f in zip(steps, frames): o.rotation_euler = (0, 0, th); o.keyframe_insert('rotation_euler', frame=int(f))
        for c in o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for p in c.keyframe_points: p.interpolation = 'LINEAR'
    o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = K['thick']; o.collision.cloth_friction = 12
# cut longer than it hangs, and started in slight waves, no two alike, so that it knows which way to go
g = np.random.default_rng(5); rest = tube(t * K['long'], r * K['wide'], w_ * 0, 0.); wave = sum(g.normal() * np.cos(a[None] * k + g.uniform(0, 6.28) + t[:, None] * g.uniform(-90, 90)) for k in (1, 2, 3, 1, 2)) * .0006
o = mesh('cloth', rest, N); sit = [tube(t, r + 0, w_, th) for th in steps]; sit[0] = sit[0] + np.stack([wave * np.cos(a), wave * 0, wave * np.sin(a)], -1); moved(o, sit, frames)
for k in o.data.shape_keys.key_blocks[1:2]: k.keyframe_insert('value', frame=1)
pin = o.vertex_groups.new(name='pin'); e = max(2, round(.012 / H)); pin.add(list(range(e * M)), 1., 'REPLACE')      # (the far end is free to ride up the limb, as a cuff does: held, it's drawn over the outside of the bend till it goes through)
m = o.modifiers.new('cloth', 'CLOTH'); st = m.settings; st.quality = 6; st.mass = K['heavy']; st.tension_stiffness = st.compression_stiffness = 60; st.shear_stiffness = 15; st.bending_stiffness = float(os.environ.get('BEND', K['bend'])); st.bending_damping = 5.; st.vertex_group_mass = 'pin'; st.air_damping = 2; st.use_dynamic_mesh = False
c = m.collision_settings; c.distance_min = .0015; c.collision_quality = 3; c.use_self_collision = True; c.self_distance_min = .003; m.point_cache.frame_end = END
for f in range(1, END + 1):
    s.frame_set(f)
    if f % 7 == 0: print(f, round(time.time() - t0, 1), flush=True)
E = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v = np.empty(len(E.vertices) * 3, np.float32); E.vertices.foreach_get('co', v); v = v.reshape(N, M, 3).astype(float); print(KIND, DEG, 'settled', round(time.time() - t0, 1), 's', flush=True)
# ---- how far it stands off the plain tube
th = np.radians(DEG); rows = np.linspace(T0 + .015, T1 - .015, 96); cols = np.arange(128) / 128 * 2 * np.pi; a_ = a; a = cols; R = np.interp(rows, t, r); W = np.interp(rows, t, w_); S = tube(rows, R, W, th); dt = np.gradient(S, axis=0); da = np.roll(S, -1, 1) - np.roll(S, 1, 1); n = unit(np.cross(dt, da)); n *= np.sign((n[2] * (S[2] - S[2].mean(0))).sum()); a = a_
tree = BVHTree.FromPolygons([tuple(p) for p in v.reshape(-1, 3)], quads(N, M)); h = np.full(S.shape[:2], np.nan)
for i in range(len(rows)):
    for j in range(128):
        p, d = Vector(S[i, j]), Vector(n[i, j]); best = None
        for sgn in (1, -1): q = tree.ray_cast(p - d * 1e-5 * sgn, d * sgn, .05); best = q[3] * sgn if q[0] is not None and (best is None or q[3] < abs(best)) else best
        h[i, j] = np.nan if best is None else best
print('no cloth over', np.isnan(h).mean().round(3), 'of it; stands off', np.nanpercentile(h, [0, 5, 50, 95, 100]).round(4)); np.savez_compressed(OUT, h=h, t=rows, v=v, S=S, n=n)
