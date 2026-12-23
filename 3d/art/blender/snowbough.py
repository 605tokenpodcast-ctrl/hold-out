"""Snow lying on the four spruce boughs of tree.py: the same boughs, stem and needle, with a load of snow settled over them. Makes
tex/bough_snow.png: how light the snow is, and (in its alpha) how deep, so the game can let it build up from the thickest places out."""
from where import WORK
from tree import *; from scipy.ndimage import gaussian_filter, zoom
s = fresh(); PX = 1536; N = 1024; r = np.random.default_rng(8)
alpha = np.asarray(Image.open(f'{WORK}/tex/bough_col.png').convert('RGBA').resize((N, N), Image.BOX))[::-1, :, 3] / 255.0                    # rows run up the picture, as y does
def cloud(f, seed): return zoom(np.random.default_rng(seed).normal(size=(f + 3, f + 3)), (N + 200) / (f + 3), order=3)[60:60 + N, 60:60 + N]
near, wide = gaussian_filter(alpha, 4), gaussian_filter(alpha, 13)                                                                            # a pixel is 2 mm
load = near * 0.95 + wide * 0.4 + 0.11 * cloud(30, 1) + 0.11 * cloud(75, 2) + 0.05 * cloud(170, 3); deep = np.clip((load - 0.64) / 0.5, 0, 1); deep = gaussian_filter(deep, 1.3)
up_ = np.mod(np.linspace(-1, 1, N, endpoint=False) - 0.03, 1.0)[:, None]; deep *= np.clip((0.93 - up_ + 0.03 * cloud(40, 9)) / 0.1, 0, 1)                    # none at the very tips, where a card ends
high = 0.045 * np.sqrt(np.clip(deep, 0, 1)) + 0.008 * np.clip(deep * 2, 0, 1) * cloud(60, 5) * 0.5
x, y = np.meshgrid(np.linspace(-1, 1, N, endpoint=False) + 1 / N, np.linspace(-1, 1, N, endpoint=False) + 1 / N); on = deep > 0.02
V = np.stack([x, y, 0.004 + high], -1).reshape(-1, 3); i = np.arange(N * N).reshape(N, N); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[on[:-1, :-1] & on[1:, 1:] & on[:-1, 1:] & on[1:, :-1]]
used = np.unique(F); at = np.zeros(N * N, int); at[used] = np.arange(len(used))
def plain(name, c):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = 0; return m
mesh('snow', V[used], at[F], mat=plain('snow', (0.86,) * 3)); black = plain('needles', (0.02,) * 3)
for k, c in enumerate(CELLS):
    v, f, _ = bough(*c); mesh(f'b{k}', v + CORNER[k], f, mat=black, smooth=False)
s.render.resolution_x = s.render.resolution_y = PX; s.cycles.samples = 40; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'
s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.62, 0.62, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 1.5; sun.data.angle = 0.7; sun.rotation_euler = (np.radians(-38), np.radians(24), 0)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, 0, 5)
s.render.filepath = f'{WORK}/tex/snow_lit.png'; bpy.ops.render.render(write_still=True)
lit = np.asarray(Image.open(s.render.filepath).convert('L').resize((N, N), Image.LANCZOS)) / 255.0; up = lambda q: q[::-1]
seen = np.clip((lit - 0.12) / 0.2, 0, 1)                                                                                                     # needles that come up through it
from scipy.ndimage import distance_transform_edt
ok = up(on) & (seen > 0.9); fill = distance_transform_edt(~ok, return_distances=False, return_indices=True); tone = lit[tuple(fill)]; tone = np.clip(tone / np.percentile(tone[ok], 88), 0, 1.1) / 1.1
d = np.clip(up(deep) * 1.6, 0, 1) ** 0.7 * seen; g8 = (tone * 255).astype(np.uint8); Image.fromarray(np.dstack([g8, g8, g8, (d * 255).astype(np.uint8)])).save(f'{WORK}/tex/bough_snow.png'); print('snow over', (d > 0.3).mean(), 'needles over', (alpha > 0.4).mean())
