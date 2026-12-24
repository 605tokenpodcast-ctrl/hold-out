"""Boughs laid on a roof, row over row like shingles with their tips down the slope, modelled needle by needle and photographed from above, so a
whole slope is one skin. The picture tiles both ways. Also a strip of tips to hang off the eaves, with holes, which tiles sideways.

    python thatch.py        (thatch_c, thatch_n: 1.5 m square; eaves_c: 1.5 m by 0.5 m)"""
from where import WORK
from common import *; from mathutils import Matrix; from PIL import Image; from scipy.ndimage import distance_transform_edt
A = np.array
def rgb(h): return (A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0) ** 2.2
def bough(seed, L, spread):
    """A real bough: every needle a blade of its own. Lies in x-y, its stem from (0,0) up +y, z toward the viewer."""
    r = np.random.default_rng(seed); segs = []                                     # (a, b, radius, age)
    def twig(a, d, l, rad, depth, curl):
        n = max(2, int(l / 0.03)); p = a.copy(); pts = [p.copy()]; d = d / np.linalg.norm(d)
        for i in range(n):
            t = i / n; d = d + A([0, 0.1 * curl, -0.012]) * 0.5 + r.normal(0, 0.03, 3); d /= np.linalg.norm(d); q = p + d * l / n
            segs.append((p, q, rad * (1 - 0.75 * t), depth + t)); p = q; pts.append(p.copy())
        return pts, d
    pts, _ = twig(A([0, 0, 0.0]), A([0, 1.0, 0]), L, 0.0075, 0, 0); n = len(pts)
    k = 0; s = 1
    for y in np.arange(0.08, 0.99, 0.022):
        s = -s; i = min(n - 1, int(y * n)); ln = spread * (np.sin(np.pi * min(1, (y + 0.12) ** 0.8 * 0.93)) ** 0.8 * 0.95 + 0.06) * r.uniform(0.65, 1.12)
        an = np.radians(r.uniform(48, 66) - 14 * y); d = A([s * np.sin(an), np.cos(an), r.normal(0, 0.16)])
        q, _ = twig(pts[i], d, ln, 0.003, 1, 0.35); m = len(q); e = s
        for u in np.arange(0.16, 0.97, max(0.055, 0.042 / max(ln, 0.05))):
            e = -e; c = q[min(m - 1, int(u * m))]; l2 = (0.05 + 0.3 * ln * (1 - u) ** 0.8) * r.uniform(0.6, 1.15); a2 = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(34, 58)); twig(c, A([np.sin(a2), np.cos(a2), r.normal(-0.15, 0.25)]), l2, 0.0018, 2, 0.2)
    V, F, C = [], [], []; at = 0
    a, bb, rad, age = (A(q) for q in zip(*segs)); ln = np.linalg.norm(bb - a, axis=1); u = (bb - a) / ln[:, None]
    side = np.cross(u, [0, 0, 1.0]); side /= np.linalg.norm(side, axis=1)[:, None]; up = np.cross(side, u)
    # wood: a flat-topped strip per segment is plenty at this size
    for sgn in (1,):
        v = np.stack([a - side * rad[:, None], a + side * rad[:, None], bb + side * rad[:, None], bb - side * rad[:, None], a + up * rad[:, None], bb + up * rad[:, None]], 1).reshape(-1, 3); i = np.arange(len(a))[:, None] * 6
        V.append(v); F += [i + [0, 4, 5, 3], i + [4, 1, 2, 5]]; tone = np.clip(age / 3, 0, 1)[:, None]; C.append(np.repeat(rgb('#2e261e') * (1 - tone) + rgb('#4d4530') * tone, 6, 0)); at = len(v)
    per = np.maximum(1, (ln * 1700 * np.where(age < 1, 0.55, 1.0)).astype(int)); ix = np.repeat(np.arange(len(a)), per); N = len(ix); t = r.random(N)
    ph = r.uniform(0, 2 * np.pi, N); keep = np.sin(ph) > r.uniform(-0.9, 0.5, N); ix, t, ph = ix[keep], t[keep], ph[keep]; N = len(ix)
    base = a[ix] + (bb - a)[ix] * t[:, None]; out = side[ix] * np.cos(ph)[:, None] + up[ix] * np.sin(ph)[:, None]; lean = r.uniform(0.85, 1.7, N)[:, None]; d = u[ix] * lean + out; d /= np.linalg.norm(d, axis=1)[:, None]
    nl = r.uniform(0.012, 0.019, N)[:, None]; w = np.cross(d, [0, 0, 1.0]); w /= np.maximum(np.linalg.norm(w, axis=1), 1e-6)[:, None]; w *= 0.00095; base = base + out * rad[ix][:, None]; mid = base + d * nl * 0.55; tip = base + d * nl + u[ix] * nl * 0.12; nz = np.cross(w, d); nz = nz / np.linalg.norm(nz, axis=1)[:, None] * 0.0006
    v = np.stack([base - w, base + w, mid + w * 1.1, mid - w * 1.1, tip + w * 0.3, tip - w * 0.3], 1).reshape(-1, 3); i = np.arange(N)[:, None] * 6 + at
    F += [i + [0, 1, 2, 3], i + [3, 2, 4, 5]]; V.append(v)
    young = np.clip((age[ix] % 1 - 0.55) * 2.2, 0, 1)[:, None] * (age[ix] > 0.9)[:, None]; c = rgb('#2b4027') * (1 - young) + rgb('#5a7340') * young; c = c * r.uniform(0.7, 1.3, N)[:, None]; dry = (r.random(N) < 0.012)[:, None]; c = np.where(dry, rgb('#7a5a30'), c)
    C.append(np.repeat(c, 6, 0) * np.tile([[0.75], [0.75], [1], [1], [1.18], [1.18]], (N, 1)))
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)

W = 1.5; r = np.random.default_rng(11); s = fresh(); PX = 1536
s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.film_transparent = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.location = (0, 0, 5)
Mc, Mn = emit('c', 'Col', 1.0, 0.12), emit('n', 'normal'); kinds = []
for i, (seed, L, spread) in enumerate([(21, 0.8, 0.27), (22, 0.72, 0.24), (23, 0.85, 0.22), (24, 0.66, 0.26), (25, 0.78, 0.25), (26, 0.7, 0.2)]):
    V, F, C = bough(seed, L, spread); V[:, 2] -= 0.1 * (V[:, 1] / L) ** 2                                       # weighed down at the tip
    g_ = C.mean(-1, keepdims=True); C = g_ + (C - g_) * 0.8
    if i >= 4: C = g_ * A([2.1, 1.2, 0.55])                                                                         # gone brown
    ob = mesh(f'k{i}', V, F, col=C, mat=Mc, smooth=False); kinds.append(ob.data); bpy.data.objects.remove(ob); print(i, len(F), flush=True)
def lay(rows, wrapy):
    """Rows of boughs with their tips toward -y, each row over the one below it."""
    n = 9
    for j in range(rows):
        for i in range(n):
            x = (i + r.uniform(-0.3, 0.3)) * W / n - W / 2; y = W / 2 - j * W / 6 + r.uniform(-0.06, 0.06); a = np.pi + r.normal(0, 0.24); k = r.choice(6, p=[0.23, 0.23, 0.23, 0.17, 0.07, 0.07]); z = r.uniform(0, 0.035); tilt = r.uniform(0.1, 0.17); roll = r.normal(0, 0.2); size = r.uniform(0.85, 1.1)
            for dx in (-W, 0, W):
                for dy in ((-W, 0, W) if wrapy else (0,)):
                    if abs(x + dx) > W * 1.2 or abs(y + dy) > W * 1.35: continue
                    o = bpy.data.objects.new('b', kinds[k]); s.collection.objects.link(o); o.matrix_world = Matrix.Translation((x + dx, y + dy, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(size, 4)
def shoot(name, w, h, y, samples):
    s.render.resolution_x = PX; s.render.resolution_y = int(PX * h / w); cam.data.ortho_scale = w; cam.location = (0, y, 5); s.cycles.samples = samples; s.render.filepath = f'{WORK}/tex/{name}.png'; bpy.ops.render.render(write_still=True)
def dress(m):
    for k in kinds: k.materials[0] = m
def clean(name, fill, back):
    im = np.asarray(Image.open(f'{WORK}/tex/{name}.png').convert('RGBA')).astype(np.float32); al = im[..., 3:] / 255
    if name.endswith('_c'): c = (im[..., :3] / 255) ** 2.2; k = c.mean(-1, keepdims=True); im = np.dstack([np.clip((k + (c - k) * 0.72) * 2.6 * A([1.12, 0.98, 0.95]), 0, 1) ** (1 / 2.2) * 255, al * 255])  # as bright as the trees' boughs (tree.py)
    if fill: idx = distance_transform_edt(al[..., 0] < 0.6, return_distances=False, return_indices=True); return np.dstack([im[..., :3][tuple(idx)], al * 255])
    return im[..., :3] * al + A(back) * (1 - al)
lay(6, True); shoot('thatch_c', W, W, 0, 32); dress(Mn); s.view_settings.view_transform = 'Raw'; shoot('thatch_n', W, W, 0, 16)
Image.fromarray(clean('thatch_c', False, (26, 21, 14)).astype(np.uint8)).save(f'{WORK}/tex/thatch_col.png'); Image.fromarray(clean('thatch_n', False, (128, 128, 255)).astype(np.uint8)).save(f'{WORK}/tex/thatch_nor.png')
for o in list(s.objects):
    if o.name.startswith('b'): bpy.data.objects.remove(o)
s.view_settings.view_transform = 'Standard'; dress(Mc); lay(2, False); shoot('eaves_c', W, 0.5, -0.36, 32); Image.fromarray(clean('eaves_c', True, 0).astype(np.uint8)).save(f'{WORK}/tex/eaves_col.png'); print('done')
