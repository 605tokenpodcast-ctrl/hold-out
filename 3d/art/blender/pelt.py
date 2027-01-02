"""python pelt.py: a swatch of fur that tiles, for whatever is made of skins (../../src/hides3d.ts): hairs laid one by one over 20 cm of hide and seen from straight above, lying down the picture.

pelt.webp is how light each place is (the colour comes from the skin it's on), pelt_h.webp how high the coat stands there, and pelt_n.webp how the locks lean."""
from where import WORK
import os; from common import *; from PIL import Image; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/art'); T, PX, OUT_PX = 0.2, 1536, 768; r = np.random.default_rng(8); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def waves(n, most, seed):
    """Soft noise that tiles over the swatch, about -1..1."""
    q = np.random.default_rng(seed); k = q.integers(-most, most + 1, (n, 2)); k[(k == 0).all(1)] = 1; ph = q.uniform(0, 6.3, n); return lambda P: np.sin(P @ k.T * (2 * np.pi / T) + ph).sum(1) / np.sqrt(n / 2) / 1.6
turn, tuft = waves(9, 2, 1), waves(14, 5, 2)
def way(P): a = 0.16 * turn(P) + 0.13 * tuft(P); return np.stack([np.sin(a), -np.cos(a)], 1)
def grow(P, l, seg, stray, wave):
    at, out = P, []; a0 = r.normal(0, stray, len(P)); ph = r.uniform(0, 6.3, len(P)); w = r.normal(0, wave, len(P))
    for k in range(seg + 1): out.append(at); d = way(at); a = a0 + w * np.sin(ph + k / seg * 4.5); at = at + (d + np.stack([-d[:, 1], d[:, 0]], 1) * a[:, None]) * (l / seg)[:, None]
    return np.stack(out, 1)
def coat(n, long, wide, rise, locks, along, tone, stray=0.12, wave=0.12, tip=0.0, seg=7):
    P = r.random((n, 2)) * T; l = long * r.uniform(0.65, 1.2, n); S = grow(P, l, seg, stray, wave); t = np.linspace(0, 1, seg + 1); shade = np.exp(r.normal(0, tone, n)); high = np.zeros(n)
    for m, pull, dark, stand in locks:
        g = r.random((m, 2)) * T; G = grow(g, np.full(m, long), seg, stray * 0.8, wave); d, i = cKDTree(g, boxsize=T * 1.000001).query(P); off = np.round((P - g[i]) / T) * T; k = pull * np.clip(1.6 - d / (T / np.sqrt(m) * 0.9), 0, 1)
        S = S + (G[i] + off[:, None] - S) * (k[:, None] * t[None] ** 1.3)[..., None]; shade = shade * np.exp(r.normal(0, dark, m))[i]; high = high + r.normal(0, stand, m)[i]
    lift = (long * rise * np.clip(r.uniform(0.25, 1, n) + high, 0.1, 1.6))[:, None] * (1 - (1 - t[None]) ** 2.2) * (1 - 0.3 * t[None] ** 3) + 0.0003; d = unit(np.gradient(S, axis=1)); side = np.stack([-d[..., 1], d[..., 0]], -1); w = (wide * np.clip(r.normal(1, 0.25, n), 0.5, 1.7))[:, None] * np.interp(t, [0, 0.15, 0.6, 1], [0.7, 1, 0.8, 0.12])[None]
    col = shade[:, None] * np.interp(t, *along)[None] * (1 - tip * (r.random(n) < 0.5)[:, None] * np.clip((t[None] - 0.72) / 0.15, 0, 1)); X = np.stack([np.concatenate([S - side * w[..., None] / 2, lift[..., None]], -1), np.concatenate([S + side * w[..., None] / 2, lift[..., None]], -1)], 2)
    return X, np.repeat(col[..., None], 2, 2), np.repeat(lift[..., None], 2, 2)
lots = [coat(26000, 0.020, 0.0009, 0.16, [(1100, 0.5, 0.12, 0.2)], ([0, 0.3, 1], [0.5, 0.85, 1.05]), 0.18, stray=0.2), coat(30000, 0.032, 0.0008, 0.15, [(170, 0.35, 0.1, 0.25), (900, 0.65, 0.13, 0.2)], ([0, 0.25, 0.7, 1], [0.45, 0.9, 1.15, 1.2]), 0.2, tip=0.45)]
fresh(); s = bpy.context.scene; most = max(np.percentile(q[2], 99.8) for q in lots); V, F, C, H, at = [], [], [], [], 0
for X, c, h in lots:
    n, k = X.shape[:2]
    for ox in (-T, 0, T):
        for oy in (-T, 0, T):
            Y = X + [ox, oy, 0]; on = (Y[..., 0].max((1, 2)) > 0) & (Y[..., 0].min((1, 2)) < T) & (Y[..., 1].max((1, 2)) > 0) & (Y[..., 1].min((1, 2)) < T); m = on.sum(); i = np.arange(m)[:, None, None] * k * 2 + np.arange(k - 1)[None, :, None] * 2 + np.array([0, 1, 3, 2]); V.append(Y[on].reshape(-1, 3)); F.append(i.reshape(-1, 4) + at); C.append(c[on].ravel()); H.append(h[on].ravel()); at += m * k * 2
V, F, C, H = map(np.concatenate, (V, F, C, H)); o = mesh('hairs', V, F, attrs=dict(tone=C, top=np.clip(H / most, 0, 1)), smooth=False); print(len(F), 'pieces,', round(most * 1000, 1), 'mm deep')
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = T; cam.location = (T / 2, T / 2, 0.3); s.collection.objects.link(cam); s.camera = cam; s.render.resolution_x = s.render.resolution_y = PX; s.cycles.samples = 12; s.render.film_transparent = True; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.cycles.pixel_filter_type = 'BOX'; s.view_settings.view_transform = 'Raw'
def seen(attr):
    m = bpy.data.materials.new(attr); m.use_nodes = True; q = m.node_tree; q.nodes.clear(); u = q.nodes.new('ShaderNodeOutputMaterial'); e = q.nodes.new('ShaderNodeEmission'); a = q.nodes.new('ShaderNodeAttribute'); a.attribute_name = attr; q.links.new(a.outputs['Fac'], e.inputs[0]); q.links.new(e.outputs[0], u.inputs[0]); o.data.materials.clear(); o.data.materials.append(m)
    s.render.filepath = f'{WORK}/pelt_{attr}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(s.render.filepath); p = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(p); return p.reshape(PX, PX, 4)[::-1]
a, b_ = seen('tone'), seen('top'); k = np.clip(a[..., 3], 0, 1); tone = a[..., 0] + (1 - k) * 0.35; h = b_[..., 0]; W = dict(mode='wrap')
near, wide = gaussian_filter(h, 2.5, **W), gaussian_filter(h, 10, **W); std = np.sqrt(gaussian_filter((h - wide) ** 2, 22, **W)) + 0.02; tone = tone * np.exp(0.2 * np.clip((near - wide) / std, -2, 2) + 0.12 * np.clip((h - near) / std, -2, 2)); tone = tone / gaussian_filter(tone, 60, **W)
small = lambda q: np.asarray(Image.fromarray(q.astype(np.float32)).resize((OUT_PX, OUT_PX), Image.BOX)); tone, full = small(tone), gaussian_filter(h, 22, **W) + 1.5 * np.sqrt(gaussian_filter((h - gaussian_filter(h, 22, **W)) ** 2, 22, **W)); rel = small(np.clip(h / full, 0, 1)); g = small(gaussian_filter(h, 1.3, **W)) * most / (T / OUT_PX); gx, gy = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) / 2, (np.roll(g, -1, 0) - np.roll(g, 1, 0)) / 2
n = unit(np.stack([-gx, gy, np.full_like(gx, 1.0)], -1)); S = lambda q, name, qual: (Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).save(f'{ART}/{name}.webp', quality=qual, method=6), print(name, os.path.getsize(f'{ART}/{name}.webp')))
S((np.clip(tone * 0.5, 0, 1)) ** (1 / 2.2) * 255 + 0.5, 'pelt', 62); S(rel * 255 + 0.5, 'pelt_h', 30); S(n * 127.5 + 127.5, 'pelt_n', 62); print('light', tone.mean(), tone.std())
