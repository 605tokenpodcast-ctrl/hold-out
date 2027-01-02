"""How your trouser legs and sleeves hang: each a tube of cloth cut a little long and a little wide, over the leg or arm that's in it, held where it's sewn to the rest and where a boot or a cuff holds its end, and let fall. Blender's cloth does the folds.

    python art/blender/survivor/hang.py <leg|sleeve> <L|R> out.npz            under a minute each; hung.py puts them on

Space: the figure's own, as it stands in survivor.bin, but a sleeve is hung straight down first, for that's how it's worn. `v`: the cloth, a row for each place down it, a column for each round it (the first in front, then outward)."""
import json, os, sys, time; import numpy as np, bpy
from mathutils.bvhtree import BVHTree; from mathutils import Vector
A = np.array; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); HERE = os.path.dirname(os.path.abspath(__file__)); t0 = time.time()
from scipy.interpolate import PchipInterpolator as Pc; from scipy.ndimage import gaussian_filter
KIND, SIDE, OUT = sys.argv[1:4]; H = float(os.environ.get('FINE', .006)); BEND = float(os.environ.get('BEND', 0)); BONES = {q[0]: A(q[2:5]) for q in json.load(open(os.path.join(HERE, '../../../src/art/figure.json')))['bones']}
# Down it (metres from its top joint): how far out the limb is in front, outward, behind and inward; how wide the cloth is cut; and how far the limb's middle is forward (an arm hangs a little bent).
K = dict(
    leg=dict(top=.055, end=.573, t=[0, .12, .22, .30, .38, .42, .47, .53, .60], front=[.080, .078, .073, .068, .064, .063, .056, .050, .048], out=[.082, .080, .072, .066, .061, .060, .060, .060, .058], back=[.086, .080, .070, .060, .054, .053, .060, .066, .062], in_=[.078, .074, .066, .060, .056, .056, .057, .058, .056],
             cut=[.089, .088, .085, .082, .079, .0785, .077, .074, .072], fwd=[0] * 9, hold=.0645, long=1.055, heavy=.42, bend=110., wave=.0012, joint=.42, turn=-62),
    sleeve=dict(top=.045, end=.505, t=[0, .08, .16, .24, .285, .33, .40, .47, .54], front=[.060, .056, .050, .046, .045, .046, .043, .037, .033], out=[.062, .058, .051, .047, .046, .046, .042, .036, .033], back=[.060, .056, .050, .047, .048, .047, .042, .036, .033], in_=[.058, .054, .049, .045, .044, .045, .042, .036, .033],
                cut=[.076, .073, .070, .067, .065, .064, .061, .057, .054], fwd=[0, 0, .002, .005, .008, .015, .031, .049, .067], hold=.0465, long=1.05, heavy=.5, bend=150., wave=.0012, joint=.285, turn=68))[KIND]
K['bend'] = BEND or K['bend']; seed = {'legL': 3, 'legR': 8, 'sleeveL': 5, 'sleeveR': 12}[KIND + SIDE]; seed = int(os.environ.get('SEED', seed)); sgn = -1 if SIDE == 'L' else 1
M = round(2 * np.pi * np.mean(K['cut']) / H); a = np.arange(M) / M * 2 * np.pi
def round_(t, q):
    """How far out the limb is, every way round."""
    f, o, b, i = (Pc(K['t'], K[k])(t)[:, None] for k in ('front', 'out', 'back', 'in_')); c, s = np.cos(q)[None], np.sin(q)[None]; x = np.where(s > 0, o, i); z = np.where(c > 0, f, b); return 1 / np.sqrt((c / z) ** 2 + (s / x) ** 2)
def tube(t, r, drop=None):
    """Hung from its top joint at 0, its front -z, its outside +x (mirrored for the left at the end)."""
    d = t if drop is None else drop; return np.stack([r * np.sin(a), np.repeat(-d[:, None], M, 1), -r * np.cos(a) - Pc(K['t'], K['fwd'])(t)[:, None]], -1)
def bent(v, deg, soft=.045):
    """With its joint bent."""
    th = np.radians(deg); j = A([0, -K['joint'], float(-Pc(K['t'], K['fwd'])(K['joint']))]); w = np.clip((-v[..., 1] - K['joint']) / soft / 2 + .5, 0, 1); w = (w * w * (3 - 2 * w))[..., None]; d = v - j; c, s_ = np.cos(th), np.sin(th)
    return v * (1 - w) + w * (j + np.stack([d[..., 0], d[..., 1] * c - d[..., 2] * s_, d[..., 1] * s_ + d[..., 2] * c], -1))
TURNS = [(24, 0), (30, .25), (36, .5), (42, .75), (48, 1), (54, 1), (60, .75), (66, .5), (72, .25), (78, 0)]
def moved(o, shapes):
    """From one shape to the next, at their frames."""
    fr = [f for f, _ in shapes]
    for i, (_, v) in enumerate(shapes):
        k = o.shape_key_add(name=str(i), from_mix=False); k.data.foreach_set('co', v.astype(np.float32).ravel())
        for j, f in enumerate(fr):
            if abs(i - j) < 2: k.value = float(i == j); k.keyframe_insert('value', frame=f)
    for c in o.data.shape_keys.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for p in c.keyframe_points: p.interpolation = 'LINEAR'
def quads(n): return [(y * M + x, y * M + (x + 1) % M, (y + 1) * M + (x + 1) % M, (y + 1) * M + x) for y in range(n - 1) for x in range(M)]
def mesh(name, v):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v.reshape(-1, 3)], [], quads(len(v))); me.update(); f0 = me.polygons[M // 4]; assert f0.normal[0] > 0; o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.gravity = (0, -9.81, 0); g = np.random.default_rng(seed)
L = K['end'] - K['top']; N = round(L * K['long'] / H); t = np.linspace(K['top'], K['end'], N); cut = np.repeat(Pc(K['t'], K['cut'])(t)[:, None], M, 1); ends = np.clip((K['end'] - t) / .05, 0, 1)[:, None]; ends = ends * ends * (3 - 2 * ends)
# It starts in slight waves, no two alike, so that it knows which way to go; its end is drawn in to what holds it.
wave = sum(g.normal() * np.cos(a[None] * k + g.uniform(0, 6.28) + t[:, None] * g.uniform(-60, 60)) for k in (1, 2, 3, 1, 2, 4)) * K['wave']; start = tube(t, cut + wave * ends); sit = tube(t, (cut + wave) * ends + K['hold'] * (1 - ends)); rest = tube(t, cut, K['top'] + (t - K['top']) * K['long'])
t_ = np.linspace(0, K['t'][-1], 90); limb = tube(t_, round_(t_, a)); b = mesh('limb', limb); b.shape_key_add(name='Basis', from_mix=False); moved(b, [(1, limb), *((f, bent(limb, k * K['turn'])) for f, k in TURNS)]); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .002; b.collision.cloth_friction = float(os.environ.get('RUB', 40))
o = mesh('cloth', rest); o.shape_key_add(name='Basis', from_mix=False)
moved(o, [(1, start), (22, sit), *((f, bent(sit, k * K['turn'])) for f, k in TURNS)])
pin = o.vertex_groups.new(name='pin'); pin.add(list(range(2 * M)) + list(range((N - 2) * M, N * M)), 1., 'REPLACE')
m = o.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = int(os.environ.get('QUAL', 12)); q.mass = K['heavy']; q.tension_stiffness = q.compression_stiffness = 50; q.shear_stiffness = 12; q.bending_stiffness = K['bend']; q.bending_damping = 5.; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.; q.air_damping = 2.
c = m.collision_settings; c.distance_min = .0015; c.collision_quality = 3; c.use_self_collision = True; c.self_distance_min = .003; END = int(os.environ.get('END', 125)); m.point_cache.frame_end = END
for f in range(1, END + 1): s.frame_set(f)
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = v.reshape(N, M, 3).astype(float); far = np.hypot(v[..., 0], v[..., 2] + Pc(K['t'], K['fwd'])(np.clip(-v[..., 1], 0, K['t'][-1])))
print(KIND, SIDE, v.shape, 'out', np.percentile(far, [0, 5, 50, 95, 100]).round(4), round(time.time() - t0, 1), 's'); v[..., 0] *= sgn; np.savez_compressed(OUT, v=v, t=t, top=K['top'], end=K['end'], fwd=Pc(K['t'], K['fwd'])(np.linspace(0, .6, 61)))
if '--look' in sys.argv:
    from mathutils import Matrix; b.hide_render = True; n = bpy.data.objects.new('look', bpy.data.meshes.new('look')); n.data.from_pydata([tuple(p) for p in v.reshape(-1, 3)], [], quads(N)); n.data.shade_smooth(); s.collection.objects.link(n); o.hide_render = True
    mt = bpy.data.materials.new('c'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.3, .29, .25, 1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; n.data.materials.append(mt); s.render.engine = 'CYCLES'; s.cycles.samples = 12; s.cycles.use_denoising = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .35; s.render.resolution_x, s.render.resolution_y = 340, 900; s.view_settings.view_transform = 'Standard'; l = bpy.data.lights.new('k', 'SUN'); l.energy = 3.2; l.angle = .05; lo = bpy.data.objects.new('k', l); s.collection.objects.link(lo)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = .58; from PIL import Image; O = Image.new('RGB', (340 * 4, 900))
    for i, an in enumerate((0, np.pi / 2, np.pi, -np.pi / 2)):
        d = A([np.sin(an) * sgn, 0, -np.cos(an)]); look = lambda p, z: Matrix(np.r_[np.c_[unit(np.cross([0, 1, 0], z)), np.cross(z, unit(np.cross([0, 1, 0], z))), z, p], [[0, 0, 0, 1]]].tolist()); cam.matrix_world = look(d * 2 + [0, -(K['top'] + K['end']) / 2, 0], d)
        r = unit(d + np.cross([0, 1, 0], d) * -.9 + [0, .8, 0]); lo.matrix_world = look(r, r); s.render.filepath = f'/tmp/work/hg/_{KIND}{SIDE}.png'; bpy.ops.render.render(write_still=True); O.paste(Image.open(s.render.filepath).convert('RGB'), (340 * i, 0))
    O.save(f'/tmp/work/hg/{KIND}{SIDE}.jpg', quality=90)
