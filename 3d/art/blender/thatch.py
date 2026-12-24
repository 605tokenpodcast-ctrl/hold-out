"""Boughs laid on a roof, row over row like shingles with their tips down the slope, modelled needle by needle and photographed from above, so a
whole slope is one skin. The picture tiles both ways. Also a strip of tips to hang off the eaves, with holes, which tiles sideways.

    python thatch.py        (thatch_c, thatch_n: 1.5 m square; eaves_c: 1.5 m by 0.5 m)"""
from where import WORK
from common import *; from tree import bough, rgb; from mathutils import Matrix, Euler; from PIL import Image; from scipy.ndimage import distance_transform_edt
A = np.array; W = 1.5; r = np.random.default_rng(11); s = fresh(); PX = 1536
s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.film_transparent = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.location = (0, 0, 5)
Mc, Mn = emit('c', 'Col', 1.0, 0.12), emit('n', 'normal'); kinds = []
for i, (seed, L, spread) in enumerate([(21, 0.8, 0.27), (22, 0.72, 0.24), (23, 0.85, 0.22), (24, 0.66, 0.26), (25, 0.78, 0.25), (26, 0.7, 0.2)]):
    V, F, C = bough(seed, L, spread, 1.0); V[:, 2] -= 0.1 * (V[:, 1] / L) ** 2                                       # weighed down at the tip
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
