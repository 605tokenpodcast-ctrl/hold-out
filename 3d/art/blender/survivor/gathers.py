"""How your coat falls from the belt: wool cut wide enough to go over what's under it, drawn in at the waist by the pack's belt, so that what's over goes into folds under the belt (and a little way up over it), deepest there and gone by the hem.
Blender's cloth does the folds; then they're put on the packed survivor's coat: on the corners (and more of them, where the cloth turns), on the relief picture for what's too fine for those, and a little dark in their depths on the coloured one.
All that's on the coat already (pockets, stitching, the front with its buttons) stays as it is and goes along. Any time after pack.py, before ruff.py and beard.py.

    python art/blender/survivor/gathers.py hang <out.npz>             about a minute
    python art/blender/survivor/gathers.py on <out.npz> [folder]"""
import json, os, struct, sys, time; import numpy as np, bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt; from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(HERE, '../..')]; ART = os.path.join(HERE, '../../../src/art/'); WHAT, SIM = sys.argv[1:3]; out = (sys.argv[3] if len(sys.argv) > 3 and sys.argv[3][0] != '-' else ART).rstrip('/') + '/'
A = np.array; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); pad = lambda k: k + 3 & ~3; env = lambda k, d: float(os.environ.get(k, d)); t0 = time.time()
# The coat as a picture: a row for each height, a column for each way round (the first in front, then to its left, x over 0), and how far out of its middle the cloth is.
MID, LOW, HIGH = .02, .735, 1.20; NA, DT = 640, .002; ys = np.arange(LOW, HIGH, DT); an = np.arange(NA) / NA * 2 * np.pi; BELT = (.998, 1.060)
# ---- what's there
B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}; KEYS = (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4))
if head.get('gathered') and WHAT == 'on': sys.exit('already has them')
for k, ty, w in KEYS: s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G.get('morphs', []): k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3).copy(); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; ci = next(i for i, p in enumerate(G['parts']) if p['name'] == 'coat'); coat = G['parts'][ci]; P = col['P'] / 32767 * G['size']; N = unit(col['N'] / 127.); UV = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]; T0 = lists[ci][0]
def was():
    """How far out the coat is now, at each place. (Above the belt the sleeves hang close by: what's further out than a body is not the coat's own.)"""
    T = T0[(P[T0].max(1)[:, 1] < 1.24) & (np.abs(P[T0][..., 0]).max(1) < .245)]; tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(map(int, t)) for t in T]); R = np.full((len(ys), NA), np.nan)
    for i, y in enumerate(ys):
        for j, a in enumerate(an):
            w = Vector((float(np.sin(a)), 0, float(-np.cos(a)))); h = tree.ray_cast(Vector((0, float(y), MID)) + w * .27, -w, .2)
            if h[0] is not None: R[i, j] = .27 - h[3]
    bad = np.isnan(R); i = distance_transform_edt(bad, return_distances=False, return_indices=True); print('no coat at', bad.mean().round(3)); return R[tuple(i)]
def soft(q, mm, up=None): return gaussian_filter(q, ((up or mm) / 1000 / DT, mm / 1000 / (2 * np.pi * .19 / NA)), mode=('nearest', 'wrap'))
if WHAT == 'hang':
    R = soft(was(), 14, 18); H = env('FINE', .013); M = round(2 * np.pi * .205 / H); a = np.arange(M) / M * 2 * np.pi; TOP, END = 1.185, .752; row = lambda y: A([np.interp(a, np.r_[an, 2 * np.pi], np.r_[R[i], R[i][0]]) for i in np.clip(np.round((np.atleast_1d(y) - LOW) / DT).astype(int), 0, len(ys) - 1)])
    ny = round((TOP - END) * 1.02 / H); y = np.linspace(TOP, END, ny); tube = lambda y, r: np.stack([r * np.sin(a), np.repeat(y[:, None], M, 1), MID - r * np.cos(a)], -1)
    waist = BELT[0] + .03; ease = np.interp(y, [END, .80, .90, waist, 1.10, TOP], [.000, .004, .017, .030, .022, .004])[:, None] * env('EASE', .5); r0 = row(y); g = np.random.default_rng(int(env('SEED', 7)))
    # where the coat's made up double (the front with its buttons) there's less to draw in, and at the sides and back, where the belt pulls it together, more
    full = .62 + .5 * step(.25, 1.0, np.minimum(a, 2 * np.pi - a))[None]; cut = r0 + ease * full; wave = sum(g.normal() * np.cos(a[None] * k + g.uniform(0, 6.28) + y[:, None] * g.uniform(-14, 14)) for k in (5, 7, 9, 11, 13, 16, 19)) * .0011
    held = ((y > BELT[0]) & (y < BELT[1])) | (y > TOP - H * 1.6); near = np.clip(np.min(np.abs(y[:, None] - y[held][None]), 1) / .05, 0, 1)[:, None]; start = tube(y, cut + wave * near); sit = tube(y, np.where(held[:, None], r0 - .001, cut + wave)); fr = [(1, start), (26, sit)]
    def turned(v, deg, tip): t = np.radians(deg); q = v.copy(); z = v[..., 2] - MID; q[..., 0] = v[..., 0] * np.cos(t) + z * np.sin(t); q[..., 2] = MID - v[..., 0] * np.sin(t) + z * np.cos(t); q[..., 0] += tip * (v[..., 1] - 1.2); return q
    SWAY = [(28, 0, 0), (36, 0, .05), (46, 0, -.05), (54, 0, 0)]
    def quads(k): return [(j * M + x, j * M + (x + 1) % M, (j + 1) * M + (x + 1) % M, (j + 1) * M + x) for j in range(k - 1) for x in range(M)]
    def mesh(name, v): me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v.reshape(-1, 3)], [], quads(len(v))); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); print(name, 'faces out' if me.polygons[M // 4].normal[0] > 0 else 'FACES IN'); return o
    def moved(o, shapes):
        o.shape_key_add(name='Basis', from_mix=False)
        for i, (_, v) in enumerate(shapes):
            k = o.shape_key_add(name=str(i), from_mix=False); k.data.foreach_set('co', v.astype(np.float32).ravel())
            for j, (f, _) in enumerate(shapes):
                if abs(i - j) < 2: k.value = float(i == j); k.keyframe_insert('value', frame=f)
        for z in o.data.shape_keys.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for p in z.keyframe_points: p.interpolation = 'LINEAR'
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.gravity = (0, -9.81, 0)
    # What's under it: your hips in their other clothes, and your legs, with room round them.
    yb = np.linspace(TOP + .02, END - .03, 70); body = tube(yb, row(yb) - np.interp(yb, [.72, .84, .95, BELT[0], BELT[1], 1.2], [.05, .034, .016, .006, .006, .012])[:, None]); b = mesh('body', body); moved(b, [(1, body), (26, body), *((f, turned(body, d, k)) for f, d, k in SWAY)]); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .002; b.collision.cloth_friction = 1
    o = mesh('cloth', tube(y, cut)); moved(o, [*fr, *((f, turned(sit, d, k)) for f, d, k in SWAY)]); pin = o.vertex_groups.new(name='pin'); pin.add([int(j * M + x) for j in np.flatnonzero(held) for x in range(M)], 1., 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = 12; q.mass = env('MASS', .8); q.tension_stiffness = q.compression_stiffness = 60; q.shear_stiffness = 14; q.bending_stiffness = env('BEND', 800); q.bending_damping = 8.; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.; q.air_damping = 2.
    k = m.collision_settings; k.distance_min = .0015; k.collision_quality = 3; k.use_self_collision = True; k.self_distance_min = .006; E = 85; m.point_cache.frame_end = E
    for f in range(1, E + 1): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = v.reshape(ny, M, 3).astype(float); np.savez_compressed(SIM, v=v); r = np.hypot(v[..., 0], v[..., 2] - MID)
    for h in (1.15, 1.09, .98, .95, .9, .85, .8, .76): i = int(np.argmin(abs(v[..., 1].mean(1) - h))); d = r[i] - gaussian_filter(r[i], M / 16, mode='wrap'); print(h, 'folds, mm: most out', (d.max() * 1e3).round(1), 'most in', (d.min() * 1e3).round(1), 'usual', (d.std() * 1e3).round(1), 'how many', int((np.diff(np.sign(d - 0)) > 0).sum()))
    print(round(time.time() - t0, 1), 's')
    if '--look' in sys.argv:
        from mathutils import Matrix; b.hide_render = True; o.hide_render = True; n_ = mesh('look', v); n_.data.shade_smooth(); mt = bpy.data.materials.new('c'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.35, .12, .08, 1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; n_.data.materials.append(mt); s.render.engine = 'CYCLES'; s.cycles.samples = 4; s.cycles.use_denoising = True
        w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .35; s.render.resolution_x, s.render.resolution_y = 480, 540; s.view_settings.view_transform = 'Standard'; l = bpy.data.lights.new('k', 'SUN'); l.energy = 3.2; l.angle = .05; lo = bpy.data.objects.new('k', l); s.collection.objects.link(lo)
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = .52; O = Image.new('RGB', (480 * 4, 540))
        for i, z in enumerate((0, np.pi / 2, np.pi, -np.pi / 2)):
            d = A([np.sin(z), 0, -np.cos(z)]); look = lambda p, z: Matrix(np.r_[np.c_[unit(np.cross([0, 1, 0], z)), np.cross(z, unit(np.cross([0, 1, 0], z))), z, p], [[0, 0, 0, 1]]].tolist()); cam.matrix_world = look(d * 2 + [0, .965, MID], d); r_ = unit(d + np.cross([0, 1, 0], d) * -.9 + [0, .8, 0]); lo.matrix_world = look(r_, r_); s.render.filepath = '/tmp/work/gt/_.png'; bpy.ops.render.render(write_still=True); O.paste(Image.open(s.render.filepath).convert('RGB'), (480 * i, 0))
        O.save(SIM.replace('.npz', '.jpg'), quality=90)
    sys.exit()
from gloves import simpler
# ---- the folds, as so much further out or in than the coat would be without them
v = np.load(SIM)['v']; q = np.stack([v[..., 0], v[..., 1], v[..., 2] - MID], -1); k, M = q.shape[:2]; tree = BVHTree.FromPolygons([tuple(p) for p in q.reshape(-1, 3)], [(j * M + x, j * M + (x + 1) % M, (j + 1) * M + (x + 1) % M, (j + 1) * M + x) for j in range(k - 1) for x in range(M)]); S = np.full((len(ys), NA), np.nan)
for i, y in enumerate(ys):
    for j, a in enumerate(an):
        w = Vector((float(np.sin(a)), 0, float(-np.cos(a)))); h = tree.ray_cast(Vector((0, float(y), 0)) + w * .3, -w, .3)
        if h[0] is not None: S[i, j] = .3 - h[3]
bad = np.isnan(S); i = distance_transform_edt(bad, return_distances=False, return_indices=True); S = S[tuple(i)]; Y, AN = np.meshgrid(ys, an, indexing='ij'); near = np.minimum(AN, 2 * np.pi - AN)                                                    # (how far round from the front)
def apart(q):
    """What's fold and what's shape, over the belt and under it each for itself."""
    o = np.zeros_like(q)
    for m in (Y < BELT[0], Y > BELT[1]): m = m.astype(float); s = (.07 / DT, .05 / (2 * np.pi * .19 / NA)); o += m * (q - gaussian_filter(q * m, s, mode=('nearest', 'wrap')) / np.maximum(gaussian_filter(m, s, mode=('nearest', 'wrap')), 1e-3))
    return o
under = step(BELT[0], BELT[0] - .016, Y) * (1 - .4 * step(.86, LOW, Y)); over = step(BELT[1], BELT[1] + .014, Y) * step(1.15, 1.09, Y) * .7 * step(2.2, 1.7, near)                                                  # (none under the pack)
made = .3 + .7 * step(.17, .42, near); made *= 1 - .35 * step(.25, .35, near) * step(1.05, .95, near) * step(.92, .90, Y) * step(.78, .80, Y)                                                                          # (the front's double; so are the pockets)
D = soft(apart(S), 2.5) * env('AMP', 1.05); top = int(np.argmin(abs(ys - BELT[0] + .022))); up_ = (Y > ys[top]) & (Y < BELT[1]); D = np.where(up_, D[top][None], D); D = np.where(D > 0, D * (under + over), D * .9 * np.where(Y < BELT[1], np.maximum(under, step(1.04, 1.012, Y) * step(ys[top] - .01, ys[top], Y)), over)) * made                # (the hollows run on up under the belt: it slides up when you bend)
lim = env('MOST', .026); D = lim * np.tanh(D / lim); DS = soft(D, 4)
# Over the belt the pack's straps lie on the cloth, and hold it where it is.
from scipy.spatial import cKDTree; who = np.concatenate([np.arange(p['at'], p['at'] + p['corners']) for p in G['parts'] if p['name'] in ('harness', 'buckles', 'packstraps', 'pack')]); straps = cKDTree(P[who]); far = straps.query(np.stack([(was() * np.sin(AN)), Y, MID - was() * np.cos(AN)], -1).reshape(-1, 3) if False else (lambda R: np.stack([R * np.sin(AN), Y, MID - R * np.cos(AN)], -1).reshape(-1, 3))(was()))[0].reshape(Y.shape)
free = np.where(Y > BELT[1], step(.012, .045, far), 1); D *= soft(free, 4); DS *= soft(free, 4); print('folds, mm:', np.percentile(D[Y < BELT[0]] * 1e3, [0, 5, 50, 95, 100]).round(1), 'over the belt', np.percentile(D[Y > BELT[1]] * 1e3, [0, 50, 100]).round(1))
PIX = 2 * np.pi / NA; gy = lambda q: np.gradient(q, DT, axis=0); ga = lambda q: (np.roll(q, -1, 1) - np.roll(q, 1, 1)) / (2 * PIX); GY, GA, GYS, GAS = gy(D), ga(D), gy(DS), ga(DS)
def get(q, p): a = np.arctan2(p[:, 0], -(p[:, 2] - MID)) % (2 * np.pi); return map_coordinates(np.concatenate([q, q[:, :2]], 1), [np.clip((p[:, 1] - LOW) / DT, 0, len(ys) - 1), a / PIX], order=1)
mine = lambda p: (np.abs(p[:, 0]) < .262) & (p[:, 1] < 1.17); away = lambda p: unit(np.stack([p[:, 0], np.zeros(len(p)), p[:, 2] - MID], 1))
def leant(p, n, gy_, ga_): o = away(p); r = np.maximum(np.hypot(p[:, 0], p[:, 2] - MID), .05); side = np.stack([-o[:, 2], np.zeros(len(p)), o[:, 0]], 1); return unit(n - (mine(p) * get(gy_, p) * (n * o).sum(1))[:, None] * A([0, 1., 0]) - (mine(p) * get(ga_, p) / r * (n * o).sum(1))[:, None] * side)
moved_ = lambda p: p + away(p) * (mine(p) * get(DS, p))[:, None]
# ---- more corners where the cloth turns
PLACE = np.unique(col['P'].astype(int), axis=0, return_inverse=True)[1].ravel(); T = T0.copy(); addP, addN, fr = [], [], []; place = PLACE
for turn in range(int(env('ROUNDS', 2))):
    pp = np.concatenate([P, A(addP).reshape(-1, 3)]); nn = np.concatenate([N, A(addN).reshape(-1, 3)]); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); u, inv = np.unique(np.sort(e, 1), axis=0, return_inverse=True); inv = inv.ravel(); a_, b_ = pp[u[:, 0]], pp[u[:, 1]]; mid = (a_ + b_) / 2; nm = unit(nn[u[:, 0]] + nn[u[:, 1]]); f = lambda p: mine(p) * get(DS, p)
    off = np.max([np.abs(f(a_ * (1 - t) + b_ * t) - (f(a_) * (1 - t) + f(b_) * t)) for t in (.25, .5, .75)], 0); cut = (off > env('OFF', .0009)) & (np.linalg.norm(a_ - b_, axis=1) > .009); kk = np.unique(np.sort(place[u], 1), axis=0, return_inverse=True)[1].ravel(); any_ = np.zeros(kk.max() + 1, bool); np.logical_or.at(any_, kk, cut); cut = any_[kk]                                   # (the same on both sides of a seam in the picture)
    place = np.r_[place, place.max() + 1 + kk[cut]]; num_ = np.full(len(u), -1); num_[cut] = len(pp) + np.arange(cut.sum()); addP += list(mid[cut]); addN += list(nm[cut]); fr += [tuple(q) for q in u[cut]]; m = num_[inv].reshape(3, -1).T; new = []
    for (a, b, d), (x, y, z) in zip(T, m):
        k = int(x >= 0) + int(y >= 0) + int(z >= 0)
        if k == 0: new.append((a, b, d))
        elif k == 3: new += [(a, x, z), (x, b, y), (z, y, d), (x, y, z)]
        else:
            while not (x >= 0 and (k == 1 or y >= 0)): a, b, d, x, y, z = b, d, a, y, z, x
            new += [(a, x, d), (x, b, d)] if k == 1 else [(x, b, y), (a, x, y), (a, y, d)]
    T = A(new); print('round', turn, 'edges parted', int(cut.sum()), 'triangles', len(T))
more = len(fr); P0 = np.concatenate([P, A(addP).reshape(-1, 3)]); N0 = np.concatenate([N, A(addN).reshape(-1, 3)]); uv = np.concatenate([UV, np.zeros((more, 2))]); tone, full = col['tone'].astype(float), np.zeros((c, len(head['bones']))); [np.add.at(full, (np.arange(c), col['J'][:, k].astype(int)), col['W'][:, k].astype(float)) for k in range(4)]; tone, full = [np.concatenate([q, np.zeros((more, q.shape[1]))]) for q in (tone, full)]
for j, (p, r) in enumerate(fr):
    for q in (uv, tone, full): q[c + j] = (q[p] + q[r]) / 2
own = np.zeros(c + more, bool); own[coat['at']:coat['at'] + coat['corners']] = True; own[c:] = True; P1, N1 = P0.copy(), N0.copy(); P1[own] = moved_(P0[own]); N1[own] = leant(P0[own], N0[own], GYS, GAS); print('corners moved by, mm', np.percentile(np.linalg.norm(P1 - P0, axis=1)[own & (P0[:, 1] < 1)] * 1e3, [50, 95, 100]).round(1))
f = np.cross(P1[T[:, 1]] - P1[T[:, 0]], P1[T[:, 2]] - P1[T[:, 0]]); f0 = np.cross(P0[T[:, 1]] - P0[T[:, 0]], P0[T[:, 2]] - P0[T[:, 0]]); print('turned over:', int(((unit(f) * N1[T].mean(1)).sum(1) < .15).sum()), 'before', int(((unit(f0) * N0[T].mean(1)).sum(1) < .15).sum()))
LESS = [T] + [simpler(P1, N1, uv, T, len(L), i > 0) for i, L in enumerate(lists[ci][1:])]; print('triangles', [len(L) for L in lists[ci]], '->', [len(L) for L in LESS])
# ---- the relief: what the corners can't say; and a little dark in the folds
pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); big = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float) / 127.5 - 1; X, Z = len(pic), len(big); tri = np.full((Z, Z), -1); bar = np.zeros((Z, Z, 3)); dark = np.ones((Z, Z))
for i in np.flatnonzero((P0[T][..., 1].min(1) < 1.17) & (np.abs(P0[T][..., 0]).max(1) < .27)):
    p, q, r = uv[T[i]] * Z - .5; x0, y0 = np.floor(np.min([p, q, r], 0)).astype(int) - 1; x1, y1 = np.ceil(np.max([p, q, r], 0)).astype(int) + 1; x, y = np.meshgrid(np.arange(max(x0, 0), min(x1, Z - 1) + 1), np.arange(max(y0, 0), min(y1, Z - 1) + 1)); d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1])
    if abs(d) < 1e-9: continue
    a = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d; b = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d; g = 1 - a - b; low = np.minimum(np.minimum(a, b), g); ok = (low > -.35) & ((low >= 0) | (tri[y, x] < 0)); tri[y[ok], x[ok]] = i; bar[y[ok], x[ok]] = np.stack([a, b, g], -1)[ok]
bar = np.clip(bar, 0, None) / np.maximum(np.clip(bar, 0, None).sum(-1, keepdims=True), 1e-9); y, x = np.nonzero(tri >= 0); t3 = T[tri[y, x]]; b = bar[y, x]; mix = lambda q: np.einsum('ki,kij->kj', b, q[t3]); p0 = mix(P0); low = unit(mix(N1)); want = leant(p0, unit(mix(N0)), GY, GA)
e1, e2 = P1[t3[:, 1]] - P1[t3[:, 0]], P1[t3[:, 2]] - P1[t3[:, 0]]; u1, u2 = uv[t3[:, 1]] - uv[t3[:, 0]], uv[t3[:, 2]] - uv[t3[:, 0]]; det = u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0]; det = np.where(np.abs(det) < 1e-12, 1e-12, det); flat = lambda v: unit(v - (v * low).sum(1)[:, None] * low); tx = flat((e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / det[:, None]); ty = -flat((e2 * u1[:, :1] - e1 * u2[:, :1]) / det[:, None])
w = np.clip(np.abs(get(soft(np.abs(D), 6), p0)) / .0004, 0, 1)[:, None] * mine(p0)[:, None]; tilt = np.stack([(want * tx).sum(1), (want * ty).sum(1)], 1) / np.maximum((want * low).sum(1), .3)[:, None]; old = big[y, x]; new = old.copy(); new[:, :2] += tilt * w * np.maximum(old[:, 2:], .3); big[y, x] = unit(new) * (w > 0) + old * (w <= 0); print('the relief takes, usually and most', np.percentile(np.linalg.norm(tilt * w, axis=1), [50, 95, 99.5]).round(3))
dark[y, x] = 1 - env('DARK', .22) * step(.0005, .009, -get(D, p0) * mine(p0)); up = np.asarray(Image.fromarray(gaussian_filter(dark, .7).astype(np.float32)).resize((X, X), Image.BICUBIC)); pic = pic * np.clip(up, .5, 1)[..., None]
for name, q, e in (('survivor', pic, 'Q'), ('survivor_n', (big * .5 + .5) * 255, 'QN')): before = os.path.getsize(ART + name + '.webp'); Image.fromarray(np.clip(q, 0, 255).round().astype(np.uint8)).save(out + name + '.webp', quality=int(env(e, 89)), method=6); print(name, before, '->', os.path.getsize(out + name + '.webp'))
# ---- into the packed survivor: the new corners after the coat's own
col['P'] = np.round(np.clip(P1[:c] / G['size'], -1, 1) * 32767).astype(col['P'].dtype); col['N'][own[:c]] = np.round(N1[:c][own[:c]] * 127).astype(col['N'].dtype); w = full[c:]; J = np.argsort(-w, axis=1, kind='stable')[:, :4]; w8 = np.take_along_axis(w, J, 1); w8 = np.round(w8 / np.maximum(w8.sum(1), 1)[:, None] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); J = np.where(w8 > 0, J, 0)
add = dict(P=np.round(P1[c:] / G['size'] * 32767), N=np.round(N1[c:] * 127), UV=np.round((uv[c:] - G['uv'][0]) / (G['uv'][1] - G['uv'][0]) * 65535), tone=np.round(tone[c:]), J=J, W=w8); end = coat['at'] + coat['corners']; to = lambda i: np.where(i < end, i, np.where(i < c, i + more, i - c + end)); put = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4); blob = b''
for k, ty, _ in KEYS: blob += put(np.concatenate([col[k][:end], add[k].astype(ty), col[k][end:]]).astype(ty))
lists[ci] = LESS
for p, L in zip(G['parts'], lists):
    L = [to(r) for r in L]; p['runs'] = [int(r.size) for r in L]; assert max(r.max() for r in L) < 65536; blob += b''.join(put(r.astype('<u2')) for r in L)
for p in G['parts']: p['at'] = int(p['at'] + (more if p['at'] >= end else 0))
coat['corners'] += more
for m, (who, by) in zip(G.get('morphs', []), morphs):
    d = np.zeros((c + more, 3)); d[who] = by; has = np.zeros(c + more, bool); has[who] = True
    for j, (a, b) in enumerate(fr): d[c + j] = (d[a] + d[b]) / 2; has[c + j] = has[a] or has[b]
    w = np.flatnonzero(has); q = to(w); s = np.argsort(q); m['corners'] = len(w); blob += put(q[s].astype('<u2')) + put(np.round(d[w][s]).astype('<i2'))
G['corners'] = c + more; head['gathered'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', c, '->', c + more, 'bytes', len(B), '->', os.path.getsize(out + 'survivor.bin'), round(time.time() - t0, 1), 's')
