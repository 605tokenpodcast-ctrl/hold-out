"""Locks of hair, drawn once from real strands: four different ones side by side, roots at the bottom."""
from common import *
from PIL import Image
def draw(out, seed=3, strands=64, px=512, width=0.0042, clump=0.3, wave=0.02, root=0.72):
    s = fresh(); r = np.random.default_rng(seed); s.render.resolution_x = px * 2; s.render.resolution_y = px; s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'; s.cycles.samples = 24
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, 0.5, 5)
    V, F, C, at = [], [], [], 0
    for cell in range(4):
        for k in range(strands):
            x0 = r.uniform(-0.17, 0.17); l = r.uniform(0.55, 0.98) * (1 - 0.9 * abs(x0) ** 1.4); x1 = x0 * (1 - clump) + r.normal(0, 0.03); ph, am = r.uniform(0, 6), r.normal(0, wave); n = 10; z = r.uniform(0, 0.1); tone = r.uniform(0.4, 1.45)
            t = np.linspace(0, 1, n + 1); x = -0.75 + cell * 0.5 + x0 + (x1 - x0) * t ** 1.3 + am * np.sin(ph + t * 5) * t; y = 0.0 + l * t; w = width * (1 - 0.8 * t ** 2); 
            v = np.stack([np.stack([x - w, y, z + 0 * t], 1), np.stack([x, y, z + w * 0.8], 1), np.stack([x + w, y, z + 0 * t], 1)], 1).reshape(-1, 3); V.append(v); q = np.arange(n)[:, None] * 3 + at; F += [q + [0, 1, 4, 3], q + [1, 2, 5, 4]]; at += len(v)
            C.append(np.repeat((tone * (root + (1.12 - root) * np.clip(t * 1.6, 0, 1) ** 0.8))[:, None], 3, 0).repeat(3, 1) * 0.62)
    o = mesh('hair', np.concatenate(V), np.concatenate(F), col=np.concatenate(C), mat=emit('c', 'Col', 0.5, 0.05)); s.render.filepath = out + '_raw.png'; bpy.ops.render.render(write_still=True)
    from scipy.ndimage import distance_transform_edt
    a = np.asarray(Image.open(out + '_raw.png').convert('RGBA')).astype(np.float32); al = a[..., 3] / 255; idx = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True); al = np.clip(al * 1.25, 0, 1); al[-3:] = al[-4]
    Image.fromarray(np.dstack([a[..., :3][tuple(idx)], al * 255]).astype(np.uint8)).save(out + '.png')
def cards(P, N, D, L, W, C, rng, lift=0.22, sink=0.004, seg=2, spread=0.35):
    """One lock at each point P: along D (its lie), L long, W wide, colour C. Game space."""
    n = len(P); D = D + np.cross(N, D) * rng.normal(0, spread, n)[:, None]; D = D - N * (D * N).sum(1)[:, None]; D /= np.maximum(np.linalg.norm(D, axis=1), 1e-9)[:, None]; S = np.cross(N, D); up = rng.uniform(0.5, 1.5, n)[:, None] * lift; cell = rng.integers(0, 4, n); flip = rng.random(n) < 0.5
    V, U = [], []
    for k in range(seg + 1):
        t = k / seg; q = P - N * sink + D * L[:, None] * t + N * L[:, None] * up * np.sin(t * 1.9)
        for sd in (-1, 1): V.append(q + S * (sd * W / 2)[:, None]); u = np.where(flip, -sd, sd); U.append(np.stack([(cell + 0.5 + u * 0.49) / 4, np.full(n, 0.004 + t * 0.99)], 1))
    k = 2 * (seg + 1); V = np.stack(V, 1).reshape(-1, 3); U = np.stack(U, 1).reshape(-1, 2); i = np.arange(n)[:, None] * k; F = np.concatenate([i + [2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2] for j in range(seg)])
    return V, F, U, np.repeat(N, k, 0), np.repeat(C, k, 0), np.repeat(np.arange(n), k)
def sow(V, F, N, weight, n, rng):
    """n random places on a surface, thicker where `weight` (per corner) is more: triangle and corner shares."""
    t = V[F]; a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) * weight[F].mean(1); i = rng.choice(len(F), n, p=a / a.sum()); u = rng.random((n, 2)); m = u.sum(1) > 1; u[m] = 1 - u[m]; B = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1); return F[i], B
