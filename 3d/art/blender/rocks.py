"""
python rocks.py <folder with m/<scan>/<scan>.gltf, 1k, as CREDITS.md lists>: boulders and loose stones from Poly Haven's scans.
Each is stood up, sunk, given cushions of moss where it would gather, cut down to a few hundred triangles, and all of it baked on to one picture.

That picture (rocks.webp) isn't one to look at. Its light is the rock's own light and dark, from 0.42 up, and below 0.36 there's moss; its two colours
say how the surface leans from the light model's, along the two directions `lean` gives for the way it faces (../../src/scans.ts works out the same
two). They're kept apart just as WebP keeps them, so neither spoils the other. The rock's colour and lichen come from stone.webp in the game.
"""
from where import WORK
import sys, os, json
from common import *; from skin import reduce, unwrap
from scipy import sparse; from scipy.ndimage import gaussian_filter, distance_transform_edt
import mathutils
from PIL import Image
SRC = sys.argv[1]; PX = OUTPX = 2048
# name: scan, which of its meshes, how it's turned (degrees), metres across, how much of its height is under ground, how much of its top has moss (0..1), how far water has worn it round (0..1), triangles
PARTS = dict(
    big1=('namaqualand_boulder_04', 0, (0, 0, 0), 1.75, 0.18, 0.34, 0, 2000),
    big2=('namaqualand_boulder_03', 0, (0, 0, 0), 1.60, 0.16, 0.20, 0, 2000),
    big3=('rock_moss_set_01', 3, (0, 0, 0), 1.60, 0.20, 0.46, 0, 2000),
    mid1=('rock_moss_set_02', 6, (0, 0, 0), 1.05, 0.22, 0.30, 0, 600),
    mid2=('rock_moss_set_01', 5, (0, 0, 0), 0.98, 0.15, 0.55, 0, 600),
    mid3=('rock_moss_set_02', 2, (0, 0, 0), 1.00, 0.15, 0.14, 0, 600),
    small1=('namaqualand_boulder_05', 0, (0, 0, 0), 0.55, 0.14, 0, 0, 180),
    small2=('rock_moss_set_02', 3, (0, 0, 0), 0.55, 0.12, 0, 0, 180),
    small3=('namaqualand_rocks_01', 3, (0, 0, 0), 0.50, 0.12, 0, 0, 180),
    cobble1=('namaqualand_boulders_01', 0, (0, 0, 0), 0.45, 0.12, 0, 0.3, 170),
    cobble2=('namaqualand_stones_01', 1, (0, 0, 0), 0.45, 0.12, 0, 1, 170),
    cobble3=('rock_moss_set_02', 4, (0, 0, 0), 0.45, 0.12, 0, 0.8, 170),
)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
cache = {}
def scan(n, k):
    """A scan's mesh, its corners in the world, and its two pictures."""
    if n not in cache:
        old = set(bpy.data.objects); p = f'{SRC}/m/{n}/{n}.gltf'; bpy.ops.import_scene.gltf(filepath=p); order = [m['name'] for m in json.load(open(p))['meshes']]
        ms = [o for o in bpy.data.objects if o not in old and o.type == 'MESH']; ms.sort(key=lambda o: next((i for i, x in enumerate(order) if o.data.name == x), 99)); cache[n] = ms
        for o in ms: o.hide_render = True
    o = cache[n][k]; me = o.data.copy(); me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ np.array(o.matrix_world)[:3, :3].T
    F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); L = np.empty(len(F), np.int32); me.loop_triangles.foreach_get('loops', L); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv)
    return V.astype(float), F.reshape(-1, 3), uv.reshape(-1, 2)[L].reshape(-1, 3, 2)
def noise(P, seed):
    """Smooth noise in -1..1 at points in space, by blending a random lattice."""
    r = np.random.default_rng(seed); G = r.random((32, 32, 32)).astype(np.float32); i = np.floor(P).astype(int); f = P - i; f = f * f * (3 - 2 * f); out = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): out = out + G[(i[:, 0] + x) % 32, (i[:, 1] + y) % 32, (i[:, 2] + z) % 32] * np.abs(1 - x - f[:, 0]) * np.abs(1 - y - f[:, 1]) * np.abs(1 - z - f[:, 2])
    return out * 2 - 1
def facing(V, F):
    c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], c)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def split(V, F, uv):
    """Every triangle into four."""
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); m = len(V) + inv.reshape(3, -1); V = np.concatenate([V, V[u].mean(1)]); a, b_, c = F.T; ab, bc, ca = m; ua, ub, uc = uv[:, 0], uv[:, 1], uv[:, 2]; uab, ubc, uca = (ua + ub) / 2, (ub + uc) / 2, (uc + ua) / 2
    return V, np.concatenate([np.stack(t, 1) for t in ((a, ab, ca), (ab, b_, bc), (ca, bc, c), (ab, bc, ca))]), np.concatenate([np.stack(t, 1) for t in ((ua, uab, uca), (uab, ub, ubc), (uca, ubc, uc), (uab, ubc, uca))])
def grown(name, k):
    n, i, turn, across, sunk, moss, worn, _ = PARTS[name]; V, F, uv = scan(n, i); V = V @ np.array(mathutils.Euler(np.radians(turn)).to_matrix()).T
    _, first, weld = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True); V, F = V[first], weld.ravel()[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, uv = F[ok], uv[ok]
    lo, hi = V.min(0), V.max(0); s = across / max(hi[0] - lo[0], hi[1] - lo[1]); V = (V - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + sunk * (hi[2] - lo[2])]) * s
    keep = (V[F][:, :, 2] > (-0.22 * across if name.startswith('big') else -9)).any(1); F, uv = F[keep], uv[keep]
    while len(F) < 30000: V, F, uv = split(V, F, uv)
    if not moss and not worn: return V, F, uv, np.zeros(len(V)), np.zeros(len(V))
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); A = sparse.coo_matrix((np.ones(len(E)), E.T), (len(V),) * 2).tocsr(); A.data[:] = 1; A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    def ease(X, n):
        for _ in range(n): X = 0.4 * X + 0.6 * (A @ X)
        return X
    if worn: # a creek rolls a broken stone till its corners are gone: eased over, then as big as it was
        size = V.max(0) - V.min(0); foot = V.min(0); W = V
        W = ease(V, int(700 * worn)); W = (W - W.min(0)) * (size / (W.max(0) - W.min(0))) + foot; return W + 0.12 * (V - ease(V, 60)), F, uv, np.zeros(len(V)), np.full(len(V), 0.35 + 0.4 * worn)
    # Moss starts in cracks and hollows and where rain lies, and spreads from there in scraps, seldom in one sheet.
    S = ease(V, 40); N = facing(S, F); hollow = ((S - V) * facing(V, F)).sum(1) / 0.012; near = ease(hollow, 6); broad = ((ease(V, 400) - V) * N).sum(1) / (0.03 * across); up = N[:, 2]
    want = up * 0.95 + 0.34 * np.clip(near, -1, 1.6) + 0.30 * np.clip(broad, -1, 1.2) + 0.50 * noise(V * 1.9 + k * 7, k) + 0.20 * noise(V * 7.5, k + 40) + 0.24 * noise(V * 21, k + 80) + 0.14 * noise(V * 48, k + 90); want -= 0.5 * step(0.10, -0.02, V[:, 2]); want -= np.quantile(want[(up > 0.25) & (V[:, 2] > 0.05)], 1 - moss)
    m = step(-0.05, 0.07, want); deep = 0.045 * across / 1.6 * step(-0.05, 0.5, want) ** 0.7
    tuft = noise(V * 26, k + 5) * 0.6 + noise(V * 55, k + 6) * 0.4
    V = V + (ease(S, 20) - V) * (0.5 * ease(m, 3))[:, None] + (0.55 * N + [0, 0, 0.45]) * (deep * (1 + 0.35 * tuft) * m)[:, None]
    return V, F, uv, m, m
def mat_photo(n, kind):
    """The scan's own picture as plain light; or its normals with its own fine relief, let go under moss."""
    d = f'{SRC}/m/{n}/textures/{n}'; m = bpy.data.materials.new(n + kind); m.use_nodes = True; t = m.node_tree.nodes; L = m.node_tree.links
    im = t.new('ShaderNodeTexImage'); im.image = pic(n + kind, f'{d}_{"diff" if kind == "col" else "nor_gl"}_1k.jpg', True)
    if kind == 'col': t.remove(t['Principled BSDF']); e = t.new('ShaderNodeEmission'); L.new(im.outputs[0], e.inputs[0]); L.new(e.outputs[0], t['Material Output'].inputs[0]); return m
    a = t.new('ShaderNodeAttribute'); a.attribute_name = 'soft'; k = t.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = -1; k.inputs[2].default_value = 1; L.new(a.outputs['Fac'], k.inputs[0]); nm = t.new('ShaderNodeNormalMap'); L.new(im.outputs[0], nm.inputs['Color']); L.new(k.outputs[0], nm.inputs['Strength']); L.new(nm.outputs[0], t['Principled BSDF'].inputs['Normal']); return m
def mat_moss():
    """How much moss (red) and how shut in (green)."""
    m = bpy.data.materials.new('moss'); m.use_nodes = True; t = m.node_tree.nodes; L = m.node_tree.links; t.remove(t['Principled BSDF']); e = t.new('ShaderNodeEmission'); a = t.new('ShaderNodeAttribute'); a.attribute_name = 'moss'; o = t.new('ShaderNodeAmbientOcclusion'); o.samples = 24; o.inputs['Distance'].default_value = 0.4
    c = t.new('ShaderNodeCombineColor'); L.new(a.outputs['Fac'], c.inputs[0]); L.new(o.outputs['AO'], c.inputs[1]); L.new(c.outputs[0], e.inputs[0]); L.new(e.outputs[0], t['Material Output'].inputs[0]); return m
def lean(n):
    """Two directions square to `n` (game space) that never jump, but straight down."""
    a = 1 / (1 + np.maximum(n[..., 1], -0.98)); q = -n[..., 0] * n[..., 2] * a
    return np.stack([1 - n[..., 0] ** 2 * a, -n[..., 0], q], -1), np.stack([q, -n[..., 2], 1 - n[..., 2] ** 2 * a], -1)

s = fresh(); s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); low, high = [], []
for k, name in enumerate(PARTS):
    V, F, uv, m, soft = grown(name, k); hi = mesh(name + '_hi', V, F, uv=uv, attrs={'moss': m, 'soft': soft}); lo = mesh(name, V, F, smooth=True)
    reduce(lo, PARTS[name][7]); high.append(hi); low.append(lo); print(name, len(F), '->', len(lo.data.polygons), 'triangles;', np.round(V.max(0) - V.min(0), 2), 'moss', round(float(m.mean()), 2), flush=True)
unwrap(low, angle=80, margin=0.0025)
# All of it once per picture, each pair by itself.
def bake(what, px, kind, data=True):
    im = bpy.data.images.new(what, px, px, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for o in s.objects: o.hide_render = True
    for i, (hi, lo) in enumerate(zip(high, low)):
        t = bpy.data.materials.new('t'); t.use_nodes = True; q = t.node_tree.nodes.new('ShaderNodeTexImage'); q.image = im; t.node_tree.nodes.active = q; lo.data.materials.clear(); lo.data.materials.append(t); n = PARTS[lo.name][0]
        if what != 'own': hi.data.materials.clear(); hi.data.materials.append({'col': lambda: mat_photo(n, 'col'), 'moss': mat_moss, 'nor': lambda: mat_photo(n, 'nor')}[what]())
        hi.hide_render = what == 'own'; lo.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); hi.select_set(what != 'own'); bpy.context.view_layer.objects.active = lo; s.cycles.samples = 8 if what == 'moss' else 4; ex = PARTS[lo.name][3] * 0.045
        bpy.ops.object.bake(type=kind, use_selected_to_active=what != 'own', cage_extrusion=ex, max_ray_distance=ex * 3, margin=0, use_clear=i == 0, normal_space='OBJECT'); hi.hide_render = lo.hide_render = True
    return np.array(im.pixels[:], np.float32).reshape(px, px, 4)[::-1, :, :3]          # top row first
col, mo, nor, own = bake('col', PX, 'EMIT'), bake('moss', PX, 'EMIT'), bake('nor', PX, 'NORMAL'), bake('own', PX, 'NORMAL')
there = own.sum(-1) > 0.02; hit = there & (nor.sum(-1) > 0.02); print('on the picture', round(float(there.mean()), 2), 'missed', round(float((there & ~hit).sum() / there.sum()), 4))
unit = lambda q: (lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1) / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6))(q * 2 - 1)
n, f = unit(nor), unit(own); t, u = lean(f); z = np.maximum((n * f).sum(-1), 0.3); x, y = (n * t).sum(-1) / z, (n * u).sum(-1) / z; r = np.hypot(x, y); r = np.tanh(r / 1.3) * 1.3 / np.maximum(r, 1e-4); x, y = x * r, y * r
lum = col @ np.array([0.3, 0.6, 0.1], np.float32); w = gaussian_filter(hit.astype(np.float32), 90) + 1e-4; wide = gaussian_filter(lum * hit, 90) / w; tone = np.clip(lum / np.maximum(wide, 0.02), 0.3, 1.9) ** 0.42; ao = np.clip(mo[..., 1], 0, 1); m = step(0.35, 0.65, mo[..., 0])
light = np.clip(0.60 * tone * (0.62 + 0.38 * ao), 0.40, 0.76) * (1 - m) + np.clip(0.27 + 0.06 * (ao - 0.6), 0.2, 0.32) * m
P = np.stack([light, x / 1.3 * 0.17, y / 1.3 * 0.17], -1); near = distance_transform_edt(~hit, return_distances=False, return_indices=True); P = P[near[0], near[1]]
if OUTPX < PX: P = np.stack([np.asarray(Image.fromarray(P[..., k]).resize((OUTPX, OUTPX), Image.BOX)) for k in range(3)], -1)
L, U, W = P[..., 0], P[..., 1], P[..., 2]
A = np.stack([L + 1.402 * W, L - 0.344 * U - 0.714 * W, L + 1.772 * U], -1) * 255; Image.fromarray((A + 0.5).clip(0, 255).astype(np.uint8)).save(f'{WORK}/tex/rocks_lean.png')
for o in high: bpy.data.objects.remove(o)
for o in low: o.data.materials.clear()
save('rocks', low)
