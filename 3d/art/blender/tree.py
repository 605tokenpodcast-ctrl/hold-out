from where import WORK
from common import *
from PIL import Image
A = np.array; R = np.random.default_rng(5)
def rgb(h): return (A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0) ** 2.2

# ---- 1. A real bough: every needle a blade of its own. Lies in x-y, stem from (0,0) up +y, z toward the viewer.
def bough(seed, L, spread, dense=1.0, hang=0.0, bones=False):
    r = np.random.default_rng(seed); segs = []                                     # (a, b, radius, age)
    def twig(a, d, l, rad, depth, curl):
        n = max(2, int(l / 0.03)); p = a.copy(); pts = [p.copy()]; d = d / np.linalg.norm(d)
        for i in range(n):
            t = i / n; d = d + A([0, 0.1 * curl, -0.012 - hang * 0.05]) * 0.5 + r.normal(0, 0.03, 3); d /= np.linalg.norm(d); q = p + d * l / n
            segs.append((p, q, rad * (1 - 0.75 * t), depth + t)); p = q; pts.append(p.copy())
        return pts, d
    pts, _ = twig(A([0, 0, 0.0]), A([0, 1.0, 0]), L, 0.0075, 0, 0); n = len(pts)
    k = 0; s = 1
    for y in np.arange(0.08, 0.99, 0.022 / dense):
        s = -s; i = min(n - 1, int(y * n)); ln = spread * (np.sin(np.pi * min(1, (y + 0.12) ** 0.8 * 0.93)) ** 0.8 * 0.95 + 0.06) * r.uniform(0.65, 1.12)
        an = np.radians(r.uniform(48, 66) - 14 * y); d = A([s * np.sin(an), np.cos(an), r.normal(0, 0.16)])
        q, _ = twig(pts[i], d, ln, 0.003, 1, 0.35); m = len(q); e = s
        for u in np.arange(0.16, 0.97, max(0.055, 0.042 / max(ln, 0.05))):
            e = -e; c = q[min(m - 1, int(u * m))]; l2 = (0.05 + 0.3 * ln * (1 - u) ** 0.8) * r.uniform(0.6, 1.15); a2 = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(34, 58)); twig(c, A([np.sin(a2), np.cos(a2), r.normal(-0.15, 0.25)]), l2, 0.0018, 2, 0.2)
    if bones: return segs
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

CELLS = [(1, 0.92, 0.44, 1.0, 0), (2, 0.92, 0.4, 0.85, 0), (3, 0.9, 0.2, 1.0, 0.0), (4, 0.62, 0.3, 1.1, 0)]; CORNER = [A([(-0.5, 0.5)[i % 2], (0.03, -0.97)[i // 2], 0]) for i in range(4)]   # the four boughs, and where the stem of each starts on the picture
if __name__ == '__main__':
    s = fresh(); PX = 2048
    s.render.resolution_x = s.render.resolution_y = PX; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.cycles.samples = 24
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, 0, 5)
    Mc, Mn = emit('c', 'Col', 0.95, 0.06), emit('n', 'normal')
    obs = []
    for i, c in enumerate(CELLS):
        V, F, C = bough(*c); V = V + CORNER[i]; obs.append(mesh(f'b{i}', V, F, col=C, mat=Mc, smooth=False)); print('needles etc', len(F))
    s.render.filepath = f'{WORK}/tex/bough_c.png'; bpy.ops.render.render(write_still=True)
    for o in obs: o.data.materials[0] = Mn
    s.view_settings.view_transform = 'Raw'; s.cycles.samples = 16; s.render.filepath = f'{WORK}/tex/bough_n.png'; bpy.ops.render.render(write_still=True)
    # Bleed the edges outward so mipmaps don't pull in black, and boost coverage a little.
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    c = np.asarray(Image.open(f'{WORK}/tex/bough_c.png').convert('RGBA')).astype(np.float32); n = np.asarray(Image.open(f'{WORK}/tex/bough_n.png').convert('RGB')).astype(np.float32)
    al = c[..., 3] / 255; idx = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True); col = c[..., :3][tuple(idx)]; n = n[tuple(idx)]; n = n * 0.75 + A([128, 128, 255]) * 0.25
    al = np.clip(np.maximum(al, gaussian_filter(al, 0.8) * 1.5), 0, 1)
    Image.fromarray(np.dstack([col, al * 255]).astype(np.uint8)).save(f'{WORK}/tex/bough_col.png'); Image.fromarray(n.astype(np.uint8)).save(f'{WORK}/tex/bough_nor.png')
    print('cover', [round(float((al[y:y + 1024, x:x + 1024] > .4).mean()), 2) for y in (0, 1024) for x in (0, 1024)])
    a = np.dstack([col, al * 255]); c = (a[..., :3] / 255) ** 2.2; g_ = c.mean(-1, keepdims=True); c = (g_ + (c - g_) * 0.72) * 2.5 * A([1.12, 0.98, 1.0])
    Image.fromarray(np.dstack([np.clip(c, 0, 1) ** (1 / 2.2) * 255, a[..., 3]]).astype(np.uint8)).save(f'{WORK}/tex/bough_col2.png')
