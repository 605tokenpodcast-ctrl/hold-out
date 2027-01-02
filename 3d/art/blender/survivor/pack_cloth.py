"""The pack as a canvas rucksack is made: cut from flat pieces a little too long for what's in them, sewn, filled, and let hang. Blender's cloth does the folds; each corner keeps its place on the flat cloth,
so that the picture (pack.py) is painted on the cloth itself, along its threads, and its relief read straight off the fine shape.

    python art/blender/survivor/pack_cloth.py out.npz            about a minute"""
import os, sys, time; import numpy as np, bpy
from mathutils.bvhtree import BVHTree; from mathutils import Vector
A = np.array; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2); t0 = time.time()
def lumps(p, f, seed):
    r = np.random.default_rng(seed); k = r.normal(size=(9, 3)); k = k / np.linalg.norm(k, axis=1)[:, None] * f * r.uniform(.6, 1.4, 9)[:, None]; return np.sin(p @ k.T + r.uniform(0, 6.28, 9)).sum(1) / 4.2
H = .0055                                                                                                                          # how fine the cloth is
def ring(a, b, r, m, start=0.):
    """A rounded oblong, half as broad as `a` and half as deep as `b`, `m` places evenly round it from the middle of its first side; and how far round each is."""
    r = min(r, a * .98, b * .98); q = np.linspace(0, np.pi / 2, 24); P = [(0, -b)]
    for cx, cy, t in ((a - r, -b + r, -np.pi / 2), (a - r, b - r, 0), (-a + r, b - r, np.pi / 2), (-a + r, -b + r, np.pi)): P += [(cx + r * np.cos(t + u), cy + r * np.sin(t + u)) for u in q]
    P = A(P + [(0, -b)]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = np.linspace(0, s[-1], m + 1)[:-1]; return np.stack([np.interp(at, s, P[:, k]) for k in (0, 1)], 1), s[-1]
def quads(rows, cols, loop): c = cols if loop else cols - 1; return A([(y * cols + x, y * cols + (x + 1) % cols, (y + 1) * cols + (x + 1) % cols, (y + 1) * cols + x) for y in range(rows - 1) for x in range(c)])
def mesh(name, v, q): me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in f) for f in q]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def hang(name, sit, rest, q, pin, slack, under, bend, frames=46, rise=26, thick=.0018, heavy=.35, self_=True, press=0.):
    """Cloth cut as `rest` is drawn up to where `sit` holds it (`pin`), falls on what's under it, and is left to settle. `slack`: how much wider it's cut there."""
    was = os.environ.get('PK', '') and f"{os.environ['PK']}/{name}.npy"
    if was and os.path.exists(was): return np.load(was)
    s = bpy.context.scene; s.gravity = (0, -9.81, 0); o = mesh(name, rest, q)
    for n, w in (('pin', pin), ('slack', slack)):
        g = o.vertex_groups.new(name=n); w = np.round(np.clip(w, 0, 1), 2)
        for v in np.unique(w):
            if v > 0: g.add(np.flatnonzero(w == v).tolist(), float(v), 'REPLACE')
    o.shape_key_add(name='Basis', from_mix=False); k = o.shape_key_add(name='sit', from_mix=False); k.data.foreach_set('co', np.asarray(sit, np.float32).ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=rise)
    for u in under: u.modifiers.new('c', 'COLLISION'); u.collision.thickness_outer = thick; u.collision.cloth_friction = 18
    m = o.modifiers.new('cloth', 'CLOTH'); st = m.settings; st.quality = 6; st.mass = heavy; st.tension_stiffness = st.compression_stiffness = 40; st.shear_stiffness = 12; st.bending_stiffness = bend; st.bending_damping = 1.5; st.vertex_group_mass = 'pin'; st.pin_stiffness = 1.; st.air_damping = 2.5; st.use_dynamic_mesh = False
    st.vertex_group_shrink = 'slack'; st.shrink_min = .0; st.shrink_max = -.06
    if press: st.use_pressure = True; st.uniform_pressure_force = press
    c = m.collision_settings; c.distance_min = .0015; c.collision_quality = 3; c.use_self_collision = self_; c.self_distance_min = .002; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float); o.hide_viewport = True
    for u in under: u.modifiers.remove(u.modifiers['c'])
    bpy.data.objects.remove(o); s.frame_set(1); print(name, len(v), 'corners, moved', np.linalg.norm(v - sit, axis=1).mean().round(4), 'most', np.linalg.norm(v - sit, axis=1).max().round(3), round(time.time() - t0, 1), 's', flush=True)
    if was: np.save(was, v)
    return v
bpy.ops.wm.read_factory_settings(use_empty=True); OUT = {}
def normals(v, q): n = np.zeros_like(v); f = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]]); [np.add.at(n, q[:, k], f) for k in range(4)]; return unit(n)
def keep(name, v, q, uv, mark): OUT.update({name + '_v': v, name + '_q': q, name + '_uv': uv, name + '_m': mark})
# ---- the bag: one band of cloth round it, seamed down its four corners, and a bottom
Y = A([.990, .998, 1.03, 1.10, 1.20, 1.32, 1.40, 1.44, 1.468, 1.482]); HALF = A([.110, .126, .147, .157, .158, .155, .151, .144, .128, .100]); FRONT = A([.335, .352, .372, .384, .386, .382, .377, .370, .352, .325]); REAR = A([.150, .138, .127, .124, .128, .132, .137, .143, .155, .175])
from scipy.interpolate import PchipInterpolator as Pc
half, front, rear = Pc(Y, HALF), Pc(Y, FRONT), Pc(Y, REAR); M = round(.93 / H); N = round(.52 / H); y = np.linspace(Y[0], Y[-1], N); sit = []; total = []
for v in y: r, l = ring(half(v), (front(v) - rear(v)) / 2, .040, M); sit.append(np.stack([r[:, 0], np.full(M, v), (front(v) + rear(v)) / 2 - r[:, 1]], 1)); total.append(l)          # from the middle of the front, to your right, round the back
sit = A(sit); drop = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sit, axis=0), axis=2).mean(1))]; u = np.arange(M) / M; across = np.tile(u * np.median(total), (N, 1)); down = np.tile(drop[:, None], (1, M)); q = quads(N, M, True); flat = sit.reshape(-1, 3)
# (The corners' places along the band, where it's seamed: the middles of the rounded corners.)
SEAM = [.145 + .0, .145 + .255, None, None]; L = np.median(total); w_, d_ = .158, .128; c1 = (w_ - .04) + .0314; c2 = c1 + .0628 + 2 * (d_ - .04) - .0628 + .0628; SEAM = A([c1, c2, L - c2, L - c1]); off = np.abs(across.ravel()[:, None] - SEAM).min(1)
up = down.ravel() / drop[-1]; yy = flat[:, 1]; stuff = flat.copy(); nn = normals(flat, q)
stuff = flat - nn * (.004 + .0150 * (.5 - .5 * lumps(flat, 19, 3)) + .006 * step(1.30, 1.42, yy) )[:, None]                     # what's in it: fuller low down, slack at the top
fill = mesh('fill', stuff, q)
rest = flat.copy(); rest[:, 1] = 1.482 - (1.482 - rest[:, 1]) * 1.05; pin = np.maximum(step(1.474, 1.480, yy), step(1.004, .996, yy)); slack = .75 * step(.004, .018, off) * step(1.0, 1.06, yy) * (1 - .5 * step(1.42, 1.47, yy))
bag = hang('bag', flat, rest, q, pin, slack, [fill], 18.); keep('bag', bag, q, np.stack([across.ravel(), down.ravel()], 1), off)
bagged = mesh('bagged', bag, q); bpy.data.objects.remove(fill); tree = BVHTree.FromPolygons([tuple(p) for p in bag], [tuple(map(int, f)) for f in q])
# ---- pieces sewn on to it, or over it: a face, a strip round it (the gusset), and the foot of that on the bag
def boxed(c, X, Up, a, b, r, deep, base):
    """A face, woven square, its corners rounded; and off its rim a strip (the gusset) back to `base(p)`. Gives where it sits, its quads, its place on the cloth, and how many rows each corner is in from the rim (less than 0) or out along the strip."""
    Out = np.cross(X, Up); nx, ny = round(2 * a / H), round(2 * b / H); g = round(deep / H) + 2; i, j = np.meshgrid(np.arange(nx + 1), np.arange(ny + 1)); U, V = -a + 2 * a * i / nx, -b + 2 * b * j / ny
    near = np.minimum(np.minimum(i, nx - i), np.minimum(j, ny - j)).astype(float)
    for _ in range(3):                                              # its corners drawn in to a round
        x, y = np.abs(U) - (a - r), np.abs(V) - (b - r); l = np.hypot(x, y); ang = np.arctan2(np.clip(y, 0, None), np.clip(x, 0, None)); k = (x > 0) & (y > 0); most = np.maximum(x, y); q = np.where(k & (l > 1e-9), most / np.maximum(l, 1e-9), 1); w = np.clip(most / r, 0, 1); q = 1 + (q - 1) * w; U = np.where(k, np.sign(U) * (a - r + x * q), U); V = np.where(k, np.sign(V) * (b - r + y * q), V); break
    face = np.stack([U.ravel(), V.ravel()], 1); id_ = (np.arange((nx + 1) * (ny + 1))).reshape(ny + 1, nx + 1); rim = np.r_[id_[0, nx // 2:-1], id_[:-1, -1], id_[-1, :0:-1], id_[:0:-1, 0], id_[0, :nx // 2]]; P = [c + np.outer(face[:, 0], X) + np.outer(face[:, 1], Up)]; edge = P[0][rim]; foot = base(edge, Out); m = len(rim)
    P[0] = P[0] - np.outer(.0055 * np.clip(1 - near.ravel() * H / .014, 0, 1) ** 2, Out); edge = P[0][rim]; cen = edge.mean(0)
    s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(edge, axis=0), axis=1))]; UV = [face]; R = [-near.ravel()]; q = [quads(ny + 1, nx + 1, False)]; n0 = len(face)
    for k in range(1, g + 1): s = k / g; side = edge - cen; side = unit(side - np.outer(side @ Out, Out)); P.append(edge * (1 - s) + foot * s + side * .0035 * (1 - np.clip(1 - s * deep / .012, 0, 1) ** 2) * min(1, (1 - s) * deep / .008)); UV.append(np.stack([s_, np.full(m, s * deep)], 1)); R.append(np.full(m, float(k)))
    q.append(A([(rim[t], rim[(t + 1) % m], n0 + (t + 1) % m, n0 + t) for t in range(m)])[:, ::-1]); q.append(quads(g, m, True)[:, ::-1] + n0); return np.concatenate(P), np.concatenate(q), np.concatenate(UV), np.concatenate(R), 0, g
def on_bag(p, Out, lift=.0):
    out = []
    for v in p:
        h = tree.ray_cast(Vector(v + Out * .05), Vector(-Out), .25); out.append(A(h[0]) + Out * lift if h[0] is not None else A(tree.find_nearest(Vector(v))[0]))
    return A(out)
def pocket(name, c, X, Up, a, b, r, deep, seed, bow, slk=.8):
    c, X, Up = A(c, float), A(X, float), A(Up, float); Out = np.cross(X, Up); sit, q, uv, R, k, g = boxed(c, X, Up, a, b, r, deep, on_bag); d = sit - c; x, y = d @ X, d @ Up; dome = np.clip(1 - np.abs(x / a) ** 3, 0, 1) * np.clip(1 - np.abs(y / b) ** 3, 0, 1); top = R <= 0
    sit = sit + np.outer((bow * dome - .006 * step(-.2, 1., y / b) ) * np.where(top, 1, np.clip(1 - R / g, 0, 1)), Out); n = normals(sit, q); n *= np.sign((n[:200] @ Out).sum())
    stuff = sit - n * (.0078 + .005 * (.5 - .5 * lumps(sit, 40, seed)))[:, None]; f = mesh('fill', stuff, q); rest = sit + np.outer((y - b) * .07 * (R < g), Up); pin = (R >= g - 1) * 1.; sl = np.where(top, slk * step(2, 6, -R), .0)
    v = hang(name, sit, rest, q, pin, sl, [bagged, f], 22., self_=False); bpy.data.objects.remove(f); keep(name, v, q, uv, R); return v, q, R, k
FZ = .4175; P1 = pocket('front', (0, 1.118, FZ), (1, 0, 0), (0, 1, 0), .100, .080, .020, .034, 5, .006)
S1 = {s: pocket('side' + 'LR'[s > 0], (s * .1885, 1.120, .258), (0, 0, -s), (0, 1, 0), .056, .082, .020, .030, 6 + s, .007) for s in (-1, 1)}
# ---- the lid: a top, a band sewn round it, its hem drawn in
def under_lid(p, Out): q = p.copy(); mid = A([0, 0, .2605]); q[:, [0, 2]] = mid[[0, 2]] + (p[:, [0, 2]] - mid[[0, 2]]) * [.965, .955]; q[:, 1] = 1.424 + .006 * np.sin(p[:, 0] * 30 + p[:, 2] * 21); return q
sit, q, uv, R, k, g = boxed(A([0, 1.496, .2605]), A([1., 0, 0]), A([0, 0, -1.]), .154, .122, .042, .072, under_lid); x, z = sit[:, 0], sit[:, 2] - .2605; top = R <= 0; sit[:, 1] += (.012 * np.clip(1 - (x / .155) ** 2, 0, 1) * np.clip(1 - (z / .125) ** 2, 0, 1)) * top
sit[:, 1] = np.minimum(sit[:, 1], np.where(np.abs(z + .2605 - .274) < .0735, 1.5615 - np.sqrt(np.clip(.0735 ** 2 - (z + .2605 - .274) ** 2, 0, None)), 9) - .003 + .02 * step(.115, .145, np.abs(x))); n = normals(sit, q); n *= np.sign(n[:200, 1].sum()); stuff = sit - n * (.0078 + .006 * (.5 - .5 * lumps(sit, 24, 12)) + .006 * step(0, g, R))[:, None]; f = mesh('fill', stuff, q)
a = np.linspace(0, 2 * np.pi, 48)[:-1]; xs = np.linspace(-.2, .2, 30); ro = np.stack([np.repeat(xs, 47), 1.5615 + .0735 * np.cos(np.tile(a, 30)), .274 + .0735 * np.sin(np.tile(a, 30))], 1); roll = mesh('roll', ro, quads(30, 47, True))
rest = sit.copy(); far = np.clip(R, 0, None) / g; rest[:, 1] -= far * .005; mid = A([0, 0, .2605]); pin = step(g - 1.2, g - .2, R); sl = np.where(top, .25 * step(2, 7, -R), .6 * step(2, 7, R))
v = hang('lid', sit, rest, q, pin, sl, [f], 22., self_=False); keep('lid', v, q, uv, R); lidded = mesh('lidded', v, q); bpy.data.objects.remove(f)
# ---- the flaps: sewn along their top edge, over the pocket, drawn down to the buckle
def flap(name, c, X, Up, wide, long_, hit, pull, r=.022):
    c, X, Up = A(c, float), A(X, float), A(Up, float); Out = np.cross(X, Up); nx, ny = round(wide * 2 / H), round(long_ / H) + 1; u = np.linspace(-wide, wide, nx); w = np.linspace(0, long_, ny); U, W = np.meshgrid(u, w); over = np.abs(U) - (wide - r), W - (long_ - r)     # round its two corners
    k = (over[0] > 0) & (over[1] > 0); l = np.hypot(*over); W = W - np.where(k & (l > r), (l - r) * .7, 0); U = U - np.where(k & (l > r), np.sign(U) * (l - r) * .7, 0); U, W = U.ravel(), W.ravel(); q = quads(ny, nx, False)
    t2 = BVHTree.FromPolygons([tuple(p) for p in hit[0]], [tuple(map(int, f)) for f in hit[1]]); seam = on_bag(c + np.outer(u, X), Out, .002); face = []
    for p in seam: h = [t2.ray_cast(Vector(p - Up * d + Out * .12), Vector(-Out), .2)[0] for d in (.034, .046, .058)]; h = [(A(i) - p) @ Out for i in h if i is not None]; face.append(max(h) if h else np.nan)
    face = A(face); ok = ~np.isnan(face); face = np.interp(u, u[ok], face[ok]); face = np.convolve(np.r_[[face[0]] * 2, face, [face[-1]] * 2], np.ones(5) / 5, 'valid') + .0055; sit = np.zeros((ny, nx, 3)); wl = np.linspace(0, long_, ny)          # out over the pocket's top and down its front
    for i in range(nx):
        path = A([(0, 0), (face[i] * .5, .001), (face[i] - .007, .005), (face[i] - .002, .009), (face[i], .016), (face[i] + .001, .2)]); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; w2 = W.reshape(ny, nx)[:, i]; sit[:, i] = seam[i] + np.outer(np.interp(w2, s_, path[:, 0]), Out) - np.outer(np.interp(w2, s_, path[:, 1]), Up) + np.outer(np.full(ny, U.reshape(ny, nx)[:, i] - u[i]), X)
    sit = sit.reshape(-1, 3); pin = np.maximum(step(.007, .004, W), sum(step(.010, .007, np.abs(U - p)) * step(long_ - .012, long_ - .006, W) for p in pull)); n = normals(sit, q); n *= np.sign((n @ Out).sum()); under = mesh('p', sit - n * .0058, q[:, ::-1])
    sit -= np.outer(pin * (W > .02) * .0015, Out); rest = sit.copy(); rest -= np.outer(W * .03, Up); sl = np.full(len(U), .45); v = hang(name, sit, rest, q, pin, sl, [under], 20., self_=False); bpy.data.objects.remove(under); print(name, 'z', v.min(0).round(3), v.max(0).round(3)); keep(name, v, q, np.stack([U, W], 1), np.minimum(np.minimum(wide - np.abs(U), long_ - W), np.where((np.abs(U) > wide - r) & (W > long_ - r), r - np.hypot(np.abs(U) - wide + r, W - long_ + r), 9)))
flap('flap', (0, 1.224, .42), (1, 0, 0), (0, 1, 0), .099, .092, P1[:2], (-.068, .068))
for s in (-1, 1): flap('flap' + 'LR'[s > 0], (s * .19, 1.228, .258), (0, 0, -s), (0, 1, 0), .055, .084, S1[s][:2], (0,))
np.savez(sys.argv[1], SEAM=SEAM, L=L, **OUT); print('done', round(time.time() - t0, 1), 's')
# ---- a look at it in clay
if '--look' in sys.argv:
    s = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name != 'roll']; m = bpy.data.materials.new('c'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.34, .32, .27, 1)
    for n in [k[:-2] for k in OUT if k.endswith('_v')]: o = mesh(n, OUT[n + '_v'], OUT[n + '_q']); o.data.materials.append(m); o.data.shade_smooth(); sd = o.modifiers.new('s', 'SOLIDIFY'); sd.thickness = .002; sd.offset = 0
    bpy.data.objects['roll'].data.materials.append(m); s.render.engine = 'CYCLES'; s.cycles.samples = 16; s.cycles.use_denoising = True; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .35; s.render.resolution_x = 620; s.render.resolution_y = 760; s.view_settings.view_transform = 'Standard'
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 32; l.size = .5; lo = bpy.data.objects.new('k', l); s.collection.objects.link(lo); lo.location = (-1.1, 2.3, 1.5); lo.rotation_euler = (Vector((0, 1.25, .28)) - lo.location).to_track_quat('-Z', 'Y').to_euler(); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.lens = 62; ims = []
    from PIL import Image; from mathutils import Matrix
    def look(p, to): z = unit(A(p) - A(to)); x = unit(np.cross([0, 1, 0], z)); return Matrix(np.r_[np.c_[x, np.cross(z, x), z, A(p)], [[0, 0, 0, 1]]].tolist())
    for i, p in enumerate(((.0, 1.32, 1.55), (.9, 1.35, 1.2), (-.95, 1.5, 1.05))): cam.matrix_world = look(p, (0, 1.24, .27)); s.render.filepath = f'/tmp/work/pk/l{i}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB'))
    o = Image.new('RGB', (1860, 760)); [o.paste(im, (620 * i, 0)) for i, im in enumerate(ims)]; o.save('/tmp/c.jpg', quality=90); print('looked', round(time.time() - t0, 1))
