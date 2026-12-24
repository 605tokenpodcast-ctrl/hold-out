"""Snow lying on the four spruce boughs of tree.py: the same boughs, stem and needle, with a load of snow settled over them. Makes
tex/bough_snow.png: how light the snow is, and (in its alpha) how deep, so the game can let it build up from the thickest places out."""
from where import WORK
from tree import *; from scipy.ndimage import gaussian_filter, zoom
s = fresh(); PX = 1536; N = 1024; r = np.random.default_rng(8)
def cloud(f, seed): return zoom(np.random.default_rng(seed).normal(size=(f + 3, f + 3)), (N + 200) / (f + 3), order=3)[60:60 + N, 60:60 + N]
# It lies in pads along the stem and each side twig, thick in the middle and round at the edges, and leaves their tips and the needles between them bare.
lump, high = 1 + 0.24 * cloud(34, 1) + 0.16 * cloud(80, 2), np.zeros((N, N))                                                                  # a pixel is 2 mm
for k, c in enumerate(CELLS):
    for a, z, _, age in bough(*c, bones=True):
        t = age % 1; wide = (0.038 * (1 - 0.55 * t) if age < 1 else 0.027 * np.clip((1.0 - t) / 0.45, 0, 1) ** 0.6 * np.clip(0.35 + t * 3, 0, 1) if age < 2 else 0.016 * np.clip((0.75 - t) / 0.4, 0, 1))
        if wide < 0.006: continue
        a, z = (a + CORNER[k])[:2], (z + CORNER[k])[:2]; lo, hi = (np.minimum(a, z) - wide * 1.6 + 1) / 2 * N, (np.maximum(a, z) + wide * 1.6 + 1) / 2 * N
        x0, y0 = np.clip(lo.astype(int), 0, N); x1, y1 = np.clip(hi.astype(int) + 1, 0, N); gx, gy = np.meshgrid((np.arange(x0, x1) + 0.5) / N * 2 - 1, (np.arange(y0, y1) + 0.5) / N * 2 - 1); d = z - a
        s_ = np.clip(((gx - a[0]) * d[0] + (gy - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1); q = np.hypot(gx - a[0] - s_ * d[0], gy - a[1] - s_ * d[1]) / (wide * lump[y0:y1, x0:x1])
        high[y0:y1, x0:x1] = np.maximum(high[y0:y1, x0:x1], wide * np.sqrt(np.clip(1 - q * q, 0, 1)))
tall = np.mod(np.linspace(-1, 1, N, endpoint=False) - 0.03, 1.0)[:, None]; high *= np.clip((0.95 - tall) / 0.05, 0, 1) * np.clip(tall / 0.03, 0, 1)                        # none where a card ends
high = gaussian_filter(high, 1.8); deep = np.clip(high / 0.03, 0, 1)
x, y = np.meshgrid(np.linspace(-1, 1, N, endpoint=False) + 1 / N, np.linspace(-1, 1, N, endpoint=False) + 1 / N); on = deep > 0.05
V = np.stack([x, y, 0.004 + high * 0.9], -1).reshape(-1, 3); i = np.arange(N * N).reshape(N, N); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[on[:-1, :-1] & on[1:, 1:] & on[:-1, 1:] & on[1:, :-1]]
used = np.unique(F); at = np.zeros(N * N, int); at[used] = np.arange(len(used))
def plain(name, c):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = 0; return m
mesh('snow', V[used], at[F], mat=plain('snow', (0.86,) * 3)); black = plain('needles', (0.02,) * 3)
for k, c in enumerate(CELLS):
    v, f, _ = bough(*c); mesh(f'b{k}', v + CORNER[k], f, mat=black, smooth=False)
s.render.resolution_x = s.render.resolution_y = PX; s.cycles.samples = 40; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'
s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.62, 0.62, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 1.1; sun.data.angle = 0.7; sun.rotation_euler = (np.radians(-38), np.radians(24), 0)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, 0, 5)
s.render.filepath = f'{WORK}/tex/snow_lit.png'; bpy.ops.render.render(write_still=True)
lit = np.asarray(Image.open(s.render.filepath).convert('L').resize((N, N), Image.LANCZOS)) / 255.0; up = lambda q: q[::-1]
seen = np.clip((lit - 0.12) / 0.2, 0, 1)                                                                                                     # needles that come up through it
from scipy.ndimage import distance_transform_edt
ok = up(on) & (seen > 0.9); fill = distance_transform_edt(~ok, return_distances=False, return_indices=True); tone = lit[tuple(fill)]; tone = np.clip(tone / np.percentile(tone[ok], 88), 0, 1.1) / 1.1
d = up(deep) * np.maximum(seen, 0.35); g8 = (tone * 255).astype(np.uint8); Image.fromarray(np.dstack([g8, g8, g8, (d * 255).astype(np.uint8)])).save(f'{WORK}/tex/bough_snow.png'); print('snow over', (d > 0.3).mean())
