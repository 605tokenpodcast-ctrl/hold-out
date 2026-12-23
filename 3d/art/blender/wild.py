"""python wild.py [names...]: wild_forms.py's things sculpted densely, cut down and baked on to one picture (names: only those are sculpted again)."""
from where import WORK
import pickle, sys, os, time; from concurrent.futures import ProcessPoolExecutor
from wild_forms import *
def make(n):
    f, lo, hi, h, col, _, _, _, reach = PARTS[n]; V, F, N = dense(f, lo, hi, h); return n, (V, F, N, np.clip(col(V, N), 0, 1) * (0.4 + 0.6 * shade(f, V, N, [(r, 0.36) for r in reach]))[:, None])
if __name__ == '__main__':
    t = time.time(); f = f'{WORK}/wild_hi.pkl'; H = pickle.load(open(f, 'rb')) if sys.argv[1:] and os.path.exists(f) else {}
    with ProcessPoolExecutor(3) as ex:
        for n, q in ex.map(make, sys.argv[1:] or PARTS): H[n] = q; print(n, len(q[1]), round(time.time() - t, 1), flush=True)
    pickle.dump(H, open(f, 'wb'))
    from common import *; from skin import reduce, unwrap, bake, rough_hi; from scipy.ndimage import binary_dilation, distance_transform_edt
    fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2; colr = emit('colour'); plain = bpy.data.materials.new('plain'); plain.use_nodes = True; fine = {'stones': rough_hi('grit', [(110,) * 3], 0.3, 0.003), 'moss': rough_hi('fur', [(260,) * 3], 0.5, 0.004)}; pairs, low = [], []
    for n in PARTS:
        V, F, N, C = H[n]; hi = mesh(n + '_hi', b(V), F, col=lin(C)); lo = mesh(n, b(V), F); reduce(lo, PARTS[n][5]); unwrap([lo], angle=80, margin=0.008); x, y, k = PARTS[n][6]
        q = np.empty(len(lo.data.loops) * 2, np.float32); d = lo.data.uv_layers.active.data; d.foreach_get('uv', q); q = q.reshape(-1, 2); a, z = q.min(0), q.max(0); q = (q - a) / (z - a).max(); pad = 0.03; q = (q * (k - 2 * pad) + pad + [x, 0]) / 16; q[:, 1] += (16 - y - k) / 16; d.foreach_set('uv', q.ravel()); pairs.append((hi, lo, {'EMIT': colr, 'NORMAL': fine.get(n, plain)}, PARTS[n][7])); low.append(lo)
    im = bake(pairs, 'wild', 2048, f'{WORK}/tex/wild', margin=5); print('baked', round(time.time() - t, 1), flush=True)
    for hi, *_ in pairs: bpy.data.objects.remove(hi)
    px = lambda q: np.array(q.pixels[:], np.float32).reshape(q.size[1], q.size[0], 4); q = px(im['EMIT']); near = distance_transform_edt(binary_dilation(q[..., :3].sum(-1) < 0.03, iterations=2), return_distances=False, return_indices=True)
    for k in im.values(): k.pixels[:] = px(k)[near[0], near[1]].ravel(); k.update(); k.save()
    mat = surface('wild', im['EMIT'], im['NORMAL'], 0.95)
    for o in low: o.data.materials.clear(); o.data.materials.append(mat)
    save('wild', low)
    if os.environ.get('LOOK'):                                                    # a picture of them side by side
        s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = 1500, 750; s.cycles.samples = 24; s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.62, 1); sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.3, 0); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 6.4; cam.rotation_euler = (1.1, 0, 0); cam.location = (0.9, -8.9, 5.9)
        for o, (x, y, k, r) in zip(low, ((-1.6, 1.5, 0.75, 0), (0, 0, 2.4, 0.6), (3.0, 0.3, 1.8, 0), (0.2, 2.6, 2.6, 0.5), (3.1, 2.8, 1.5, 0))): o.location = (x, y, 0); o.scale = (k,) * 3; o.rotation_euler = (0, 0, r)
        s.render.filepath = f'{WORK}/wild_look.png'; bpy.ops.render.render(write_still=True)
