"""python guts.py [--look]: what's left where a deer or a moose was opened (`guts.bin`, `guts.webp`, `guts_n.webp`, drawn by ../../src/guts.ts): the paunch slumped on the ground with the
lesser stomachs against it, and the gut, let fall as a rope till it lay, with the web of fat it hangs in. Metres, y up, the ground at y = 0, a deer's size. `--look`: a picture in clay-like light, no baking.
Then: python pictures.py <tex> <glb> guts; node ../models.mjs <glb> guts"""
from camp_forms import *
import sys, os, time
ROOT = A(-0.02, 0, 0.0)
# ---- the paunch ----------------------------------------------------------------------------------------------------------------------
def sack(p, c, half, turned, tilt=0.0, low=0.5):
    """A full soft bag lying on the ground: widest low down, flat under, its top a long even curve."""
    q = turn(p - A(c), turned); q = np.stack([q[:, 0], q[:, 1] - tilt * q[:, 0], q[:, 2]], 1) / A(half); y = np.where(q[:, 1] < 0, q[:, 1] / low, q[:, 1]); d = (np.abs(q[:, 0]) ** 2.3 + np.abs(y) ** 2.1 + np.abs(q[:, 2]) ** 2.3) ** (1 / 2.25); return (d - 1) * min(half) * 0.8, q
def paunch(p):
    w = p + 0.02 * np.stack([noise(p, 7, 1), 0.7 * noise(p, 6, 2), noise(p, 7, 3)], 1)
    a, q = sack(w, (0, 0.05, 0), (0.32, 0.15, 0.235), 0.5, -0.12, 0.7); s = 0.16 * np.sin(q[:, 0] * 2.0 + 0.4) + 0.1
    a = a + 0.011 * bump(q[:, 2] - s - 0.16 * q[:, 1], 0.1, 0.085) * step(-0.9, -0.3, q[:, 0]) * step(0.75, 0.35, q[:, 0]) + 0.009 * bump(q[:, 0] + 0.4 * q[:, 2] ** 2, 0.6, 0.08) * step(0.75, 0.2, np.abs(q[:, 2]))      # its sacs, and the furrows between them
    b, _ = sack(w, (0.29, 0.045, -0.02), (0.125, 0.1, 0.12), 0.2, 0.0, 0.7); c, r = sack(w, (0.19, 0.022, 0.19), (0.2, 0.075, 0.085), -0.3, 0.0, 0.7)                              # the honeycomb, and the long fourth stomach
    c = c + 0.0035 * np.sin(r[:, 0] * 13 + 2.5 * noise(p, 14, 12)) * step(0.1, 0.5, np.abs(r[:, 1])) + 0.006 * noise(p, 17, 14)
    return a, b, c
def stomachs(p): a, b, c = paunch(p); return smin(smin(a, b, 0.045), c, 0.014)
# ---- the gut: a rope let fall ----------------------------------------------------------------------------------------------------------
def settle(P, R, obstacle, n=1500, seed=1):
    """Lets a chain of soft beads fall till it lies: P its places, R how thick; it can't pass through itself or what it falls on."""
    P = P.copy(); O = P.copy(); L = np.linalg.norm(np.diff(P, axis=0), axis=1).mean(); G = L * 1.0
    for k in range(n):
        v = (P - O) * 0.93; O = P.copy(); P = P + v; P[:, 1] -= 0.00006
        for _ in range(3):
            d = P[1:] - P[:-1]; l = np.linalg.norm(d, axis=1, keepdims=True); c = d * (1 - G / l) * 0.5; P[:-1] += c * 0.9; P[1:] -= c * 0.9
            m = (P[:-2] + P[2:]) / 2 - P[1:-1]; P[1:-1] += m * 0.12; P[:-2] -= m * 0.06; P[2:] -= m * 0.06
            t = cKDTree(P).query_pairs(2 * R.max(), output_type='ndarray'); t = t[np.abs(t[:, 0] - t[:, 1]) * L > 2.6 * R.max()]
            if len(t):
                d = P[t[:, 1]] - P[t[:, 0]]; l = np.linalg.norm(d, axis=1); need = (R[t[:, 0]] + R[t[:, 1]]) * 0.95; h = l < need; d, l, q = d[h], l[h], t[h]; c = d / np.maximum(l, 1e-6)[:, None] * ((need[h] - l) * 0.35)[:, None]; np.add.at(P, q[:, 0], -c); np.add.at(P, q[:, 1], c)
            e = obstacle(P) - R; u = e < 0
            if u.any():
                Q = P[u]; g = np.stack([obstacle(Q + a) - obstacle(Q - a) for a in np.eye(3) * 0.004], 1); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6); P[u] += g * (-e[u])[:, None]; O[u] += (P[u] - O[u]) * 0.5
            P[:, 1] = np.maximum(P[:, 1], R * 0.8)
    return P
def even(P, h): s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, s[-1], int(s[-1] / h) + 1); return np.stack([np.interp(u, s, P[:, i]) for i in range(3)], 1)
def soft(P, k):
    for _ in range(k): P[1:-1] = P[1:-1] * 0.5 + (P[:-2] + P[2:]) * 0.25
    return P
def falling():
    r = np.random.default_rng(7); parts = []
    # The small gut: loop after loop along the front of the paunch and round its end, two deep.
    k = []; n = 84
    for i in range(n):
        u = i / (n - 1); lay = int(u * 2.999); v = [u * 3, 2 - u * 3, u * 3 - 2][lay]; a = 1.15 + 1.5 * v + 0.05 * r.normal(); c = A(np.cos(a) * 0.35, 0, np.sin(a) * 0.3); o = A(np.cos(a), 0, np.sin(a)); s = 1 if i % 2 else -1; w = 0.06 + 0.03 * r.random()
        k.append(c + o * (0.02 + s * w) + A(0, 0.05 + 0.06 * lay + 0.02 * r.random() + (0.05 if s < 0 else 0), 0))
    parts.append((A(k), 0.0125))
    # The great gut: wound in and out again in a flat coil, tipped against the heap.
    t = np.linspace(0, 1, 150); a = np.where(t < 0.5, t * 2, (1 - t) * 2) * 2.6 * 6.283; a = np.where(t < 0.5, a, a + 3.3); d = 0.105 - 0.085 * np.where(t < 0.5, t * 2, (1 - t) * 2); q = np.stack([np.cos(a) * d, 0.10 + 0.03 * (t > 0.5), np.sin(a) * d], 1); parts.append((q + A(-0.3, 0.02, 0.24), 0.0155))
    return parts
def laid():
    f = f'{where.WORK}/guts.npz'
    if os.path.exists(f) and '--anew' not in sys.argv: z = np.load(f); return z['P'], z['R'], z['K'], z['S']
    P, R, K, S = [], [], [], []; solid = stomachs
    for i, (q, r) in enumerate(falling()):
        q = soft(even(q, 0.009), 6); q = even(q, 0.009); w = np.full(len(q), r); got = settle(q, w, solid); z = soft(even(soft(got, 2), 0.0022), 6); s = np.arange(len(z)) * 0.0022
        n = noise(np.stack([s, 0 * s + i, 0 * s], 1), 26, i); e = np.minimum(s, s[-1] - s); rr = r * (0.45 + 0.55 * step(0, 0.05, e)) * (1 + 0.14 * n - 0.3 * bump(noise(np.stack([s, 0 * s, 0 * s + 9], 1), 9, i), 0.62, 0.07)) * (1 + (0.035 * np.sin(s * 190 + 2 * n) if i else 0)); P.append(z); R.append(rr); K.append(np.full(len(z), i)); S.append(s)
        t, rt = cKDTree(z), rr; was = solid; solid = lambda p, t=t, rt=rt, was=was: (lambda g: np.minimum(was(p), g[0] - rt[g[1]]))(t.query(p))
    P, R, K, S = map(np.concatenate, (P, R, K, S)); np.savez(f, P=P, R=R, K=K, S=S); return P, R, K, S
P, R, K, S = laid(); T = cKDTree(P); print('gut', len(P), P.min(0).round(2), P.max(0).round(2), flush=True)
def gut(p):
    d, i = T.query(p, 10, distance_upper_bound=0.07); i = np.minimum(i, len(P) - 1); e = np.where(np.isfinite(d), d - R[i], 9.0); j = e.argmin(1); a = np.arange(len(p)); near = i[a, j]; return np.where(e[a, j] > 8, np.linalg.norm(p - ROOT, axis=1) * 0.2 + 0.06, e[a, j]), near
# The web between the loops: a sheet sagging from one to the next, a little under their tops.
def _web():
    from scipy.ndimage import gaussian_filter, maximum_filter
    h, n, x0 = 0.004, 260, -0.52; g = np.zeros((n, n)); m = np.zeros((n, n)); ix = np.clip(((P[:, [0, 2]] - x0) / h).round().astype(int), 0, n - 1); np.maximum.at(g, (ix[:, 0], ix[:, 1]), P[:, 1]); g = maximum_filter(g, 9); m = (g > 0).astype(float); w = gaussian_filter(m, 4.5); z = gaussian_filter(g, 4.5) / np.maximum(w, 0.05); t = w * 2.1 - 0.95; z = np.where(w > 0.02, z, 0) * np.clip(t, 0, 1) + 0.055 * np.minimum(gaussian_filter(m, 9) * 2.1 - 0.95, 0)          # (its edge goes down into the ground)
    from scipy.interpolate import RegularGridInterpolator; c = x0 + np.arange(n) * h; return RegularGridInterpolator((c, c), z - 0.0095, bounds_error=False, fill_value=-0.055)
WEB = _web()
def web(p): return (p[:, 1] - WEB(p[:, [0, 2]]) - 0.004 * noise(p, 45, 4)) * 0.6
# The apron of fat over the paunch: cords of it in a net, with skin between.
LACE = Cells((-0.6, -0.1, -0.6), (0.6, 0.4, 0.6), (0.04, 0.03, 0.022), 21, 0.42); FINE = Cells((-0.6, -0.1, -0.6), (0.6, 0.4, 0.6), (0.015, 0.012, 0.009), 22, 0.42)
def lace(p):
    q = p + 0.012 * np.stack([noise(p, 21, 5), noise(p, 21, 6), noise(p, 21, 7)], 1); c, f = LACE(q)[0], FINE(q)[0]; on = step(0.05, 0.3, fbm(p, 5, 2, 11) + 1.1 * step(0.02, 0.24, p[:, 2]) - 0.75 + 0.5 * step(-0.1, 0.25, p[:, 0])); return on * np.maximum(step(0.2, 0.02, c) * (0.6 + 0.4 * noise(p, 60, 13)), 0.4 * step(0.25, 0.03, f) * step(0.6, 0.2, c)), on
def vein(p, f, wide, seed): n = np.abs(noise(p + 0.01 * np.stack([noise(p, 40, 8), noise(p, 40, 9), noise(p, 40, 10)], 1), f, seed)); return step(wide, wide * 0.25, n)
def solid(p):
    st = stomachs(p); g, _ = gut(p)
    st = st - 0.0014 * lace(p)[0] - 0.0018 * (1 - np.abs(noise(p * A(1, 1.6, 1), 19, 3))) * step(0.13, 0.03, p[:, 1]) - 0.0003 * noise(p, 130, 2); g = g + 0.0005 * noise(p, 190, 5)
    d = smin(smin(g, web(p), 0.007), st, 0.006); return smax(d, -p[:, 1] - 0.05, 0.01)
def colour(p, n):
    st = stomachs(p); g, i = gut(p); w = web(p); a, b, c = paunch(p); big = (K[i] == 1) * 1.0; s = S[i]
    tone = fbm(p, 6, 3, 2); pau = mix(rgb('#948b7a'), rgb('#7d7762'), step(-0.5, 0.5, tone)); pau = mix(pau, rgb('#9f8b7d'), 0.7 * step(0.05, 0.6, fbm(p, 9, 2, 5))); pau = mix(pau, rgb('#6e6653'), 0.5 * step(0.1, 0.7, noise(p, 15, 6)))
    pau = mix(pau, rgb('#917266'), 0.85 * step(0.012, -0.004, np.minimum(b, c) - a)); pau = mix(pau, rgb('#5b2320'), 0.6 * vein(p, 9, 0.05, 31) * step(-0.3, 0.3, noise(p, 8, 32))); pau = mix(pau, rgb('#6c3a34'), 0.5 * vein(p, 23, 0.07, 33) * step(-0.1, 0.5, noise(p, 9, 34)))
    l, on = lace(p); pau = mix(pau, rgb('#8d6a58'), 0.35 * on); pau = mix(pau, rgb('#c4b18d'), 0.8 * l)
    small = mix(rgb('#ab8878'), rgb('#93766a'), step(-0.5, 0.5, noise(np.stack([s, s * 0, s * 0], 1), 7, 3))); small = mix(small, rgb('#6d6450'), 0.6 * step(0.1, 0.6, noise(np.stack([s, s * 0, s * 0], 1), 4, 8))); small = mix(small, rgb('#72302a'), 0.55 * vein(p, 46, 0.1, 35))
    great = mix(rgb('#7d7362'), rgb('#94806f'), step(-0.5, 0.5, noise(p, 12, 4))) * (0.9 + 0.12 * np.sin(s * 210))[:, None]; gt = mix(small, great, big)
    fat = mix(rgb('#94604f'), rgb('#cdb994'), step(-0.35, 0.35, fbm(p, 24, 3, 12))); fat = mix(fat, rgb('#5a1c18'), 0.6 * vein(p, 20, 0.08, 36))
    k = step(0.004, -0.004, g - w); col = mix(fat, gt, k); k = step(0.003, -0.003, st - np.minimum(g, w)); col = mix(col, pau, k)
    low = step(0.034, 0.002, p[:, 1] + 0.022 * fbm(p, 14, 3, 15)); col = mix(col, rgb('#3a0f0d'), 0.85 * low); run = step(0.3, 0.6, fbm(p * A(1, 0.45, 1), 11, 3, 17)) * step(0.16, 0.05, p[:, 1]); col = mix(col, rgb('#4d1512'), 0.5 * run)
    return np.clip(col * (1 + 0.07 * noise(p, 75, 18) + 0.06 * noise(p, 210, 19))[:, None], 0.01, 1)
def unseen(ob):
    """Takes away what can't be seen from anywhere above the ground: the undersides, and what's buried in the heap."""
    import bmesh; from mathutils import Vector; from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update(); t = BVHTree.FromBMesh(bm); k = np.arange(90) + 0.5; z = 0.03 + 0.95 * k / 90; a = k * 2.39996; D = [Vector(v) for v in np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)]
    def open_(f):
        for c in [f.calc_center_median(), *(v.co * 0.8 + f.calc_center_median() * 0.2 for v in f.verts)]:
            for d in D:
                if d.dot(f.normal) > 0.02 and t.ray_cast(c + f.normal * 0.0008, d)[0] is None: return True
    gone = [f for f in bm.faces if not open_(f)]; print('unseen', len(gone), 'of', len(bm.faces)); bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(ob.data); bm.free()
if __name__ == '__main__':
    t = time.time(); look = '--look' in sys.argv; lo, hi = (-0.56, -0.06, -0.42), (0.56, 0.3, 0.56); V, F, N = dense(solid, lo, hi, 0.004 if look else 0.0022)
    keep = V[:, 1] > -0.036; F = F[keep[F].all(1)]; ao = shade(solid, V, N, [(0.008, 0.45), (0.025, 0.4), (0.07, 0.35)]); C = colour(V, N) * (0.3 + 0.7 * ao)[:, None]; print('sculpt', len(F), round(time.time() - t, 1), flush=True)
    from common import *; from skin import reduce, unwrap, bake; s = fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2
    hi = mesh('guts_hi', b(V), F, col=lin(C))
    if look:
        p = bpy.data.materials.new('p'); p.use_nodes = True; n = p.node_tree.nodes; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; p.node_tree.links.new(a.outputs['Color'], n['Principled BSDF'].inputs['Base Color']); n['Principled BSDF'].inputs['Roughness'].default_value = 0.45; hi.data.materials.append(p)
        gr = mesh('g', b(np.array([[-3, 0, -3], [3, 0, -3], [3, 0, 3], [-3, 0, 3]], float)), np.array([[0, 1, 2, 3]])); gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.17, 0.12, 1); gr.data.materials.append(gm)
        s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.56, 0.65, 1); sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 3; sun.data.angle = 0.02; sun.rotation_euler = (0.9, 0.2, 0.6); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; s.render.resolution_x, s.render.resolution_y = 900, 600; s.cycles.samples = 24
        from mathutils import Vector
        for k, at in enumerate([(0.3, 0.55, 1.25), (-1.1, 0.5, 0.75), (0.1, 1.4, 0.3), (1.0, 0.5, -0.9)]): e = Vector(b(A(at))); cam.location = e; cam.rotation_euler = (Vector(b(A(0, 0.05, 0.05))) - e).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 42; s.render.filepath = f'{WORK}/guts_look{k}.png'; bpy.ops.render.render(write_still=True)
        sys.exit()
    plain = bpy.data.materials.new('plain'); plain.use_nodes = True; lo = mesh('guts', b(V), F); reduce(lo, int(os.environ.get('TRIS', 8600))); unseen(lo); unwrap([lo], angle=75, margin=0.004, snug=True)
    im = bake([(hi, lo, {'EMIT': emit('colour'), 'NORMAL': plain}, 0.012)], 'guts', 2048, f'{WORK}/tex/guts', margin=8)
    from scipy.ndimage import binary_dilation, distance_transform_edt; px = lambda q: np.array(q.pixels[:], np.float32).reshape(q.size[1], q.size[0], 4); near = distance_transform_edt(binary_dilation(px(im['EMIT'])[..., :3].sum(-1) < 0.01), return_distances=False, return_indices=True)     # no black between its pieces
    for k in im.values(): k.pixels[:] = px(k)[near[0], near[1]].ravel(); k.update(); k.save()
    print('baked', round(time.time() - t, 1), flush=True)
    bpy.data.objects.remove(hi); lo.data.materials.clear(); lo.data.materials.append(surface('guts', im['EMIT'], im['NORMAL'], 0.5)); save('guts', [lo])
