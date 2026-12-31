"""The camp's things made light, all baked on to one picture, and a wool blanket dropped over the sleeping bag as real cloth."""
from where import WORK
import pickle, time; from common import *; from skin import reduce, unwrap, bake, rough_hi, tris_of; from camp_forms import BYHAND, PARTS, PHOTO, fbm, rgb, mix, step; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter, binary_dilation, distance_transform_edt
T0 = time.time(); tick = lambda s: print(s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; lin = lambda c: np.clip(c, 0, 1) ** 2.2
H = pickle.load(open(f'{WORK}/camp_hi.pkl', 'rb')); s = fresh()
def blanket(n=110, wide=1.3, long=1.15):
    """Dropped on the bag and the ground: striped wool, dulled by smoke and use."""
    V, F, N, _ = H['bag']; under = mesh('under', b(V), F); reduce(under, 2500); under.modifiers.new('c', 'COLLISION'); under.collision.thickness_outer = 0.006; under.collision.cloth_friction = 25
    ground = mesh('ground', b(np.array([[-3, -0.01, -3], [3, -0.01, -3], [3, -0.01, 3], [-3, -0.01, 3]])), [[0, 3, 2, 1]]); ground.modifiers.new('c', 'COLLISION'); ground.collision.thickness_outer = 0.006; ground.collision.cloth_friction = 40
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, n), np.linspace(-0.5, 0.5, n)); a = 0.1; x, z = u * wide, v * long; P = np.stack([x * np.cos(a) + z * np.sin(a) + 0.03, 0.27 + 0.012 * np.sin(x * 9) * np.cos(z * 7), z * np.cos(a) - x * np.sin(a) + 0.42], -1).reshape(-1, 3)
    i = np.arange(n * n).reshape(n, n); Q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); o = mesh('blanket', b(P), Q); c = o.modifiers.new('cloth', 'CLOTH'); q = c.settings
    q.quality = 8; q.mass = 0.5; q.tension_stiffness = q.compression_stiffness = 18; q.shear_stiffness = 6; q.bending_stiffness = 5; q.air_damping = 2; c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = 0.006; c.collision_settings.distance_min = 0.006; c.collision_settings.collision_quality = 4
    for f in range(1, 90): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.data; W = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', W); W = g(W.reshape(-1, 3)).astype(float)
    W = gaussian_filter(W.reshape(n, n, 3), (1.5, 1.5, 0), mode='nearest').reshape(-1, 3) + [0, 0.004, 0]  # wool is too stiff for the finest ripples
    for k in (o, under, ground): q = k.data; bpy.data.objects.remove(k); bpy.data.meshes.remove(q)
    w, l = u.ravel() * wide, v.ravel() * long; col = rgb('#533430') * (1 + 0.12 * fbm(np.stack([w, l, w * 0], 1), 9))[:, None]
    for at, wd, k in ((0.36, 0.035, '#8f8670'), (0.44, 0.022, '#221e1c'), (-0.36, 0.035, '#8f8670'), (-0.44, 0.022, '#221e1c')): col = mix(col, rgb(k), step(wd + 0.004, wd - 0.002, np.abs(l / long - at)))
    G = np.cross(np.gradient(W.reshape(n, n, 3), axis=0), np.gradient(W.reshape(n, n, 3), axis=1)); G /= np.linalg.norm(G, axis=2)[..., None]; G = G.reshape(-1, 3); G *= np.sign(G[:, 1].mean())
    # Folds are darker down in them: how far a place lies under its surroundings.
    t = cKDTree(W); near = W[t.query(W, 60)[1]].mean(1); low = np.clip(((near - W) * G).sum(1) / 0.012, -1, 1); col = col * (0.9 - 0.14 * low)[:, None]
    rim = np.zeros((n, n), bool); rim[[0, -1]] = rim[:, [0, -1]] = True
    top = W + G * 0.005; under_ = W - G * 0.004; tris = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); fn = np.cross(W[tris[0, 1]] - W[tris[0, 0]], W[tris[0, 2]] - W[tris[0, 0]]); tris = tris if (fn * G[tris[0, 0]]).sum() > 0 else tris[:, ::-1]
    ring = np.concatenate([i[0, :-1], i[:-1, -1], i[-1, :0:-1], i[:0:-1, 0]]); nx = np.roll(ring, -1); m = n * n; side = np.concatenate([np.stack([ring, nx, nx + m], 1), np.stack([ring, nx + m, ring + m], 1)]); d = np.cross(top[nx[0]] - top[ring[0]], under_[nx[0]] - top[ring[0]]); side = side if (d * (top[ring[0]] - W.mean(0))).sum() > 0 else side[:, ::-1]
    return np.concatenate([top, under_]), np.concatenate([tris, tris[:, ::-1] + m, side]), None, np.concatenate([col, col * 0.7])
kept = f'{WORK}/blanket.pkl'; H['blanket'] = pickle.load(open(kept, 'rb')) if os.path.exists(kept) else blanket(); pickle.dump(H['blanket'], open(kept, 'wb')); tick('blanket'); want = {n: P[5] for n, P in PARTS.items()} | {'blanket': 1500}; spot = {n: P[6] for n, P in PARTS.items()} | {'blanket': (0, 11, 5)}; reach = {n: P[7] for n, P in PARTS.items()} | {'blanket': 0.012}
coarse = lambda n, sc, k, d: rough_hi(n, [(sc,) * 3], k, d); plain = bpy.data.materials.new('plain'); plain.use_nodes = True; colr = emit('colour')
fine = {**{n: coarse(n + '_r', 90, 0.35, 0.004) for n in ('ring', 'hearth', 'chimney')}, 'blanket': coarse('wool', 420, 0.1, 0.001), 'hide': coarse('skin', 160, 0.25, 0.002), 'sack': coarse('linen', 700, 0.3, 0.001), 'bag': coarse('nylon', 60, 0.25, 0.003)}
PH = pickle.load(open(f'{WORK}/camp_photo.pkl', 'rb'))
def photo(name, file, per, ps):
    """The sculpt's own colour times a photo's light and dark and a little of its hue (or the photo's relief), laid on from three sides."""
    m = bpy.data.materials.new(name + ps); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; at = N.new('ShaderNodeAttribute'); at.attribute_name = 'at'; k = N.new('ShaderNodeAttribute'); k.attribute_name = 'amt'
    sc = N.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = per; L.new(at.outputs['Vector'], sc.inputs[0]); t = N.new('ShaderNodeTexImage'); t.projection = 'BOX'; t.projection_blend = 0.25; L.new(sc.outputs[0], t.inputs['Vector'])
    if ps == 'NORMAL':
        t.image = pic(name + 'h', f'{T}{file}_disp.jpg', True); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.012 if file.startswith('rock') else 0.001; L.new(t.outputs['Color'], bp.inputs['Height']); L.new(bp.outputs[0], N['Principled BSDF'].inputs['Normal']); return m
    im = pic(name + 'c', f'{T}{file}_diff.jpg'); t.image = im; q = np.array(im.pixels[:], np.float32).reshape(-1, 4)[::7, :3]; mean = np.where(q <= 0.04045, q / 12.92, ((q + 0.055) / 1.055) ** 2.4).mean(0)
    dv = N.new('ShaderNodeVectorMath'); dv.operation = 'MULTIPLY'; dv.inputs[1].default_value = tuple(1 / mean); L.new(t.outputs['Color'], dv.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'VECTOR'; mx.inputs[4].default_value = (1, 1, 1); L.new(k.outputs['Fac'], mx.inputs[0]); L.new(dv.outputs[0], mx.inputs[5])
    c = N.new('ShaderNodeAttribute'); c.attribute_name = 'Col'; mu = N.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'; L.new(c.outputs['Color'], mu.inputs[0]); L.new(mx.outputs[1], mu.inputs[1]); e = N.new('ShaderNodeEmission'); L.new(mu.outputs[0], e.inputs[0]); L.new(e.outputs[0], N['Material Output'].inputs[0]); return m
pairs, low = [], {}
for n, (V, F, N, C) in H.items():
    if spot[n] is None: continue
    hi = mesh(n + '_hi', b(V), F, col=lin(C), attrs={'at': PH[n][0], 'amt': PH[n][1]} if n in PHOTO else {}); lv, lf = BYHAND[n]() if n in BYHAND else (V, F[V[F][:, :, 2].min(1) > -0.93] if n == 'hearth' else F); lo = mesh(n, b(lv), lf); n in BYHAND or reduce(lo, want[n]); unwrap([lo], angle=80 if n in ('hearth', 'chimney', 'ring', 'bag') else 66, margin=0.012 if n != 'snowshoe' else 0.004); low[n] = lo
    x, y, k = spot[n]; q = np.empty(len(lo.data.loops) * 2, np.float32); d = lo.data.uv_layers.active.data; d.foreach_get('uv', q); q = q.reshape(-1, 2); a, z = q.min(0), q.max(0); q = (q - a) / (z - a).max(); pad = 0.03; q = (q * (k - 2 * pad) + pad + [x, 0]) / 16; q[:, 1] = q[:, 1] + (16 - y - k) / 16; d.foreach_set('uv', q.ravel()); pairs.append((hi, lo, {ps: photo(n, *PHOTO[n][:2], ps) for ps in ('EMIT', 'NORMAL')} if n in PHOTO else {'EMIT': colr, 'NORMAL': fine.get(n, plain)}, reach[n]))
tick('cut down'); im = bake(pairs, 'camp', 2048, T + 'camp', margin=5); tick('baked')
for hi, *_ in pairs: bpy.data.objects.remove(hi)
# Specks the bake missed, and the gaps between the pieces, take the colour next to them, so no black shows at a seam or from far off.
px = lambda q: np.array(q.pixels[:], np.float32).reshape(q.size[1], q.size[0], 4); q = px(im['EMIT']); near = distance_transform_edt(binary_dilation(q[..., :3].sum(-1) < 0.045, iterations=2), return_distances=False, return_indices=True)
for k in im.values(): k.pixels[:] = px(k)[near[0], near[1]].ravel(); k.update(); k.save()
mat = surface('camp', im['EMIT'], im['NORMAL'], 0.95); objs = []
for n, o in low.items(): o.data.materials.clear(); o.data.materials.append(mat); objs.append(o)
# The snow heap has no picture, only its shade at each corner.
V, F, N, C = H['quinzhee']; lo = mesh('quinzhee', b(V), F); reduce(lo, want['quinzhee']); v, f = tris_of(lo); bpy.data.objects.remove(lo); bpy.data.meshes.remove(bpy.data.meshes['quinzhee']); near = cKDTree(V).query(g(v), 6)[1]; nn = N[near].mean(1); nn /= np.linalg.norm(nn, axis=1)[:, None]
objs.append(mesh('quinzhee', v, f, uv=np.zeros((len(v), 2)), col=lin(C[near].mean(1)), mat=surface('snow', None), normals=b(nn))); save('camp', objs); tick('saved')
