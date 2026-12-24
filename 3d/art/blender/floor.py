"""The forest floor and the meadow seen from straight above, laid piece by piece and photographed as squares that join edge to edge: spruce
needles, twigs, cones and old leaves (litter), a carpet of feather moss (moss), and last summer's grass lying down (turf). Makes
tex/<name>_floor.png, its height in alpha; ../bake.py's covers are made the same way from photos.

    python floor.py [names...]"""
import sys
from where import WORK
from flora import *
from scipy.ndimage import gaussian_filter as soft, map_coordinates
T = 1.92; PX = 1536                                                                # metres a side, as land.ts lays them
def field(seed, waves, deep):
    """A height that joins edge to edge: metres, at points given in metres."""
    g_ = np.random.default_rng(seed).normal(size=(256, 256)); g_ = soft(g_, 256 / waves / 4, mode='wrap'); g_ *= deep / g_.std()
    return lambda x, y: map_coordinates(g_, [np.asarray(y) / T * 256 % 256, np.asarray(x) / T * 256 % 256], order=1, mode='grid-wrap')
def around(h):
    """What sticks out over an edge comes in again at the other: whole sheets of it once each way."""
    V, F, C = np.concatenate(h.V), np.concatenate(h.F), np.concatenate(h.C); out = [(V, F, C)]; mid = V[F].mean(1)
    for dx in (-T, 0, T):
        for dy in (-T, 0, T):
            if not (dx or dy): continue
            m = mid + [dx, dy, 0]; keep = (np.abs(m[:, 0] - T / 2) < T / 2 + 0.12) & (np.abs(m[:, 1] - T / 2) < T / 2 + 0.12)
            if keep.any(): u, k = np.unique(F[keep], return_inverse=True); out.append((V[u] + [dx, dy, 0], k.reshape(-1, 4), C[u]))
    at = 0; Vs, Fs, Cs = [], [], []
    for v, f, c in out: Vs.append(v); Fs.append(f + at); Cs.append(c); at += len(v)
    return np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Cs)
def bed(h, f, c, n=160):
    x, y = np.meshgrid(np.linspace(0, T, n), np.linspace(0, T, n)); i = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None]).ravel(); h.add(np.stack([x, y, f(x, y)], -1).reshape(-1, 3), np.stack([i, i + 1, i + n + 1, i + n], 1), np.tile(c, (n * n, 1)))
def place(r, n): return r.uniform(0, T, (n, 2))
def lay(p, f, up): return np.concatenate([p, (f(p[:, 0], p[:, 1]) + up)[:, None]], 1)
def way(r, n, tilt=0.12): a = r.uniform(0, 6.283, n); return np.stack([np.cos(a), np.sin(a), r.normal(0, tilt, n)], 1)
def pick(r, n, *cols): return np.stack([rgb(c) for c in cols])[r.integers(0, len(cols), n)] * r.uniform(0.7, 1.3, (n, 1))
def needles(r, h, f, n, up, *cols):
    a = lay(place(r, n), f, r.uniform(0, up, n)); h.stems(a, a + way(r, n) * r.uniform(0.015, 0.03, (n, 1)), 0.0014, 0.0009, 1.0); h.C[-1] = h.C[-1] * np.repeat(pick(r, n, *cols), 6, 0)
def twigs_(r, h, f, n, long, up):
    for k in range(n):
        p = lay(place(r, 1), f, up)[0]; l = r.uniform(*long); P = wander(r, p, way(r, 1, 0.02)[0], l, 8, 0.12); P[:, 2] = np.maximum(P[:, 2], f(P[:, 0], P[:, 1]) + 0.004); c = pick(r, 1, '#6f5f50', '#4b3a2d', '#8a7c6c')[0]; w = r.uniform(0.0022, 0.0055); path(h, P, w, w * 0.5, c)
        for j in range(r.integers(0, 3)): q = P[r.integers(2, 7)]; path(h, wander(r, q, way(r, 1, 0.1)[0], l * 0.3, 4, 0.1), w * 0.5, w * 0.25, c)
def leaves_(r, h, f, n, up, *cols):
    p = lay(place(r, n), f, r.uniform(up * 0.4, up, n)); h.leaves(p, way(r, n, 0.2), unit(np.stack([r.normal(0, 0.35, n), r.normal(0, 0.35, n), np.ones(n)], 1)), r.uniform(0.035, 0.055, n), 0.62, pick(r, n, *cols), OVAL, curl=r.uniform(-0.3, 0.5, n), fold=r.uniform(-0.2, 0.4))
def cones(r, h, f, n):
    for k in range(n):
        p = lay(place(r, 1), f, 0.012)[0]; d = way(r, 1, 0)[0]; m = 90; t = r.random(m); a = r.uniform(0, 6.283, m); sd = np.cross(d, Z); w = 0.0125 * np.sin(np.pi * (0.12 + 0.8 * t)) ** 0.6; out = np.outer(np.cos(a), sd) + np.outer(np.sin(a), Z); h.leaves(p + np.outer(t * 0.07, d) + out * w[:, None], d + out * 0.7, out, 0.013, 0.5, pick(r, m, '#7a4f2e', '#5a3a24', '#95683f'), [0.6, 1, 0.9, 0.3], fold=0.1)
def litter():
    r = np.random.default_rng(31); h = Heap(); f = field(1, 5, 0.012); bed(h, f, rgb('#3a2b20')); leaves_(r, h, f, 330, 0.008, '#6a4a30', '#5a4232', '#7d6044', '#4c3a2c')
    needles(r, h, f, 46000, 0.012, '#7c5636', '#6a4a32', '#93704a', '#54402f', '#a58760'); twigs_(r, h, f, 190, (0.05, 0.22), 0.012); cones(r, h, f, 13); leaves_(r, h, f, 90, 0.016, '#8c6236', '#6e4c30', '#a5803c', '#5c4433'); needles(r, h, f, 16000, 0.018, '#8f6a45', '#6f5138', '#b39268', '#4f5a2e'); return h
def moss():
    """Feather moss: flat fronds, twice feathered, one stepping out over another."""
    r = np.random.default_rng(32); h = Heap(); f = field(2, 6, 0.016); bed(h, f, rgb('#20240f')); n = 10500; p = lay(place(r, n), f, 0.0); up = r.uniform(0, 0.02, n); lift = (p[:, 2] - p[:, 2].min()) / np.ptp(p[:, 2]); d = way(r, n, 0); d[:, 2] = r.uniform(0.0, 0.35, n); d = unit(d); sd = unit(np.cross(d, Z)); L = r.uniform(0.04, 0.085, n); m = 12
    tone = pick(r, n, '#5f6a22', '#6d7728', '#4d5a20', '#83842f', '#77702c') * (0.62 + 0.6 * lift)[:, None]; p[:, 2] += up; h.stems(p, p + d * L[:, None], 0.0011, 0.0006, rgb('#5a3a20'))
    for t in np.linspace(0.08, 1, m):
        for e in (-1, 1): l = L * 0.34 * np.sin(np.pi * min(1, 0.18 + t * 0.8)) ** 0.8 * r.uniform(0.8, 1.15, n); at = p + d * (L * t)[:, None]; out = unit(d * 0.75 + sd * e + Z * r.normal(-0.12, 0.12, (n, 1))); h.leaves(at, out, np.tile(Z, (n, 1)), l, 0.062, tone * (0.6 + 0.75 * t), [0.7, 1, 0.9, 0.2], fold=0.15, curl=0.12)
    needles(r, h, f, 3600, 0.03, '#8a643e', '#6f5138', '#a58760'); twigs_(r, h, f, 26, (0.05, 0.16), 0.024); leaves_(r, h, f, 26, 0.03, '#8c6236', '#a5803c', '#5c4433'); return h
def turf():
    """Dead grass fallen every way over itself, a little green left at its feet."""
    r = np.random.default_rng(33); h = Heap(); f = field(3, 7, 0.014); bed(h, f, rgb('#33291a'))
    for n, up, cols in ((5200, 0.012, ('#6e5b38', '#57492e', '#5b6430')), (6400, 0.028, ('#8f7b4c', '#77803e', '#a08a5a', '#6b5a38')), (3600, 0.045, ('#b8a270', '#98905a', '#c9b684', '#80854a'))):
        p = place(r, n); swirl = field(40 + n, 3, 0.9)(p[:, 0], p[:, 1]) + r.normal(0, 0.75, n) + np.pi * (r.random(n) < 0.35); L = r.uniform(0.07, 0.2, n); m = 6; t = np.linspace(0, 1, m); bend = r.normal(0, 0.9, n); a = swirl[:, None] + bend[:, None] * t
        s = np.cumsum(np.stack([np.cos(a), np.sin(a)], -1), 1) * (L / m)[:, None, None]; P = np.concatenate([p[:, None] + s, np.zeros((n, m, 1))], -1); P[..., 2] = f(P[..., 0], P[..., 1]) + r.uniform(0.2, 1, n)[:, None] * up * np.sin(np.pi * (0.15 + 0.7 * t))
        w = (r.uniform(0.0014, 0.0028, n)[:, None] * (1 - 0.8 * t ** 2))[..., None]; dd = unit(np.gradient(P, axis=1)); sd = unit(np.cross(dd, Z)); V = np.stack([P - sd * w, P + Z * 0.0012, P + sd * w], 2).reshape(-1, 3); i = (np.arange(n)[:, None] * m + np.arange(m - 1)[None]).ravel() * 3
        c = np.repeat(pick(r, n, *cols), m * 3, 0) * np.tile([[0.8], [1.12], [0.92]], (n * m, 1)); h.add(V, np.concatenate([np.stack([i, i + 1, i + 4, i + 3], 1), np.stack([i + 1, i + 2, i + 5, i + 4], 1)]), c)
    needles(r, h, f, 1500, 0.03, '#8a643e', '#6f5138'); return h
def high(name, lo, hi):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links; n.clear(); out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); g_ = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); q = n.new('ShaderNodeMapRange'); q.inputs[1].default_value = lo; q.inputs[2].default_value = hi
    L.new(g_.outputs['Position'], s.inputs[0]); L.new(s.outputs[2], q.inputs[0]); L.new(q.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); return m
if __name__ == '__main__':
    for name in sys.argv[1:] or ('litter', 'moss', 'turf'):
        s = fresh(); s.render.resolution_x = s.render.resolution_y = PX; s.render.image_settings.file_format = 'PNG'; s.cycles.samples = 8; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = T; cam.location = (T / 2, T / 2, 2)
        V, F, C = around(globals()[name]()); print(name, len(F), 'faces'); o = mesh(name, V, F, col=C, mat=emit('c', 'Col', 0.9, 0.05), smooth=False); s.render.filepath = f'{WORK}/tex/{name}_c.png'; bpy.ops.render.render(write_still=True)
        o.data.materials[0] = high('h', np.percentile(V[:, 2], 1), np.percentile(V[:, 2], 99.8)); s.view_settings.view_transform = 'Raw'; s.cycles.samples = 4; s.render.filepath = f'{WORK}/tex/{name}_h.png'; bpy.ops.render.render(write_still=True)
        c, z = (Image.open(f'{WORK}/tex/{name}_{k}.png').convert(m) for k, m in (('c', 'RGB'), ('h', 'L'))); c.putalpha(z); c.save(f'{WORK}/tex/{name}_floor.png')
