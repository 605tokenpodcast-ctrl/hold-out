"""The rest of what's held in the hand: ice chisel, fishing rod, poker, the stick being carved and the radio. game/handtools.glb on the tools' own picture (tools.webp).
Held as people.ts holds them: the handle runs to -z from the right fist, down is -y.    blender -b --python 8_tools.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, json, bpy; from props import *; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4); P = {}; PALE = A([.74, .95, 1.])                                # takes the orange out of the handle wood
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
# places on the picture, pixels from the top left: x from, y from, x to, y to; and which way its grain runs
ASH, DARK, IRON, BRIGHT, CORD, WRAP, PALEST = (296, 937, 580, 972, 'x'), (604, 928, 644, 964, 'y'), (364, 795, 438, 848, 'x'), (656, 700, 682, 780, 'y'), (730, 54, 808, 94, 'x'), (556, 625, 576, 725, 'y'), (703, 665, 708, 755, 'y')                # the last, the ground edge of a blade, is all but white: for wood just cut
WHITE = A([1., 1, 1]); tint = lambda h: lin(rgb(h))
def place(reg, along, across): x0, y0, x1, y1, w = reg; along, across = np.clip(along, 0, 1), np.clip(across, 0, 1); x, y = (along, across) if w == 'x' else (across, along); return ((x0 + x * (x1 - x0)) / 1024, 1 - (y0 + y * (y1 - y0)) / 1024)
class Bag:
    def __init__(s): s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N):
        V, N = A(V), unit(A(N)); G = []
        for f in F:
            for t in ([f] if len(f) == 3 else [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]):
                n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
                if np.linalg.norm(n) > 1e-11: G.append(t if n @ N[list(t)].sum(0) > 0 else t[::-1])
        s.V.append(V); s.T.append(A(T)); s.C.append(np.clip(A(C), 0, 1)); s.N.append(N); s.F += [[i + s.n for i in t] for t in G]; s.n += len(V)
def tube(B, path, rad, n, reg, col=WHITE, caps=(1, 1), start=0., long=None, capreg=None, capcol=None, lump=None):
    """A tube along a path; `rad` its half-widths across and up at each point; the picture is folded round it so that it has no seam. `col`: one colour or one a point."""
    path = A(path); m = len(path); rad = A([r if np.ndim(r) else (r, r) for r in rad]); col = A(col); col = np.tile(col, (m, 1)) if col.ndim == 1 else col; d = unit(np.gradient(path, axis=0)); up = A([0, 1, 0]) if abs(d[:, 1]).max() < .9 else A([0, 0, 1]); s = unit(np.cross(d, up)); u = np.cross(s, d); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; long = long or max(run[-1], .001); V, T, C, N = [], [], [], []
    slope = np.gradient(rad.mean(1), run) if run[-1] > 0 else np.zeros(m)
    for i in range(m):
        for k in range(n + 1):
            a = k % n / n * 2 * np.pi; g_ = 1 + (lump(i, a) if lump else 0); V.append(path[i] + (s[i] * np.cos(a) * rad[i, 0] + u[i] * np.sin(a) * rad[i, 1]) * g_); N.append(s[i] * np.cos(a) / rad[i, 0] * rad[i].mean() + u[i] * np.sin(a) / rad[i, 1] * rad[i].mean() - d[i] * np.clip(slope[i], -2, 2)); T.append(place(reg, start + run[i] / long, 1 - abs(1 - 2 * k / n))); C.append(col[i])
    B.add(V, grid(m, n + 1), T, C, N)
    for on, i, w in ((caps[0], 0, -1), (caps[1], m - 1, 1)):
        if on: r = capreg or reg; B.add([V[i * (n + 1) + k] for k in range(n)], [tuple(range(n))], [place(r, .5 + .06 * np.cos(k / n * 6.283), .5 + .3 * np.sin(k / n * 6.283)) for k in range(n)], [capcol if capcol is not None else col[i]] * n, [d[i] * w] * n)
Z = lambda *zs, y=0.: [(0, y, z) for z in zs]
def box(B, c, h, reg, col, bev=.18, top=1.):
    """A box with its edges knocked off, long in z: `h` its half sizes."""
    c, h = A(c), A(h); e = min(h) * bev; ring = [(1, 1 - e / h[1]), (1 - e / h[0], 1), (-1 + e / h[0], 1), (-1, 1 - e / h[1]), (-1, -1 + e / h[1]), (-1 + e / h[0], -1), (1 - e / h[0], -1), (1, -1 + e / h[1])]
    rows = [(-h[2], .0), (-h[2] + e, 1.), (h[2] - e, 1.), (h[2], .0)]; pt = lambda z, k, i: c + A([ring[i][0] * h[0] - (0 if k else np.sign(ring[i][0]) * e), ring[i][1] * h[1] - (0 if k else np.sign(ring[i][1]) * e), z])
    for r in range(3):
        for i in range(8):
            j = (i + 1) % 8; q = [pt(*rows[r], i), pt(*rows[r], j), pt(*rows[r + 1], j), pt(*rows[r + 1], i)]; o = A([(ring[i][0] + ring[j][0]) * h[1], (ring[i][1] + ring[j][1]) * h[0], [-h[1], 0, h[1]][r]]); f = np.cross(q[1] - q[0], q[2] - q[0]); f = f if f @ o > 0 else -f; B.add(q, [(0, 1, 2, 3)], [place(reg, .1 + .8 * (p[2] - c[2] + h[2]) / 2 / h[2], .1 + .8 * (p[0] - c[0] + h[0]) / 2 / h[0]) for p in q], [col] * 4, [f] * 4)
    for z, w in ((-h[2], -1), (h[2], 1)): B.add([pt(z, 0, i) for i in range(8)], [tuple(range(8))], [place(reg, .4 + .1 * ring[i][1], .5 + .2 * ring[i][0]) for i in range(8)], [col] * 8, [[0, 0, w]] * 8)
def hoop(B, c, R, r, n, m, axis, reg, col):
    """A ring: `axis` its own (unit), R across half, r its wire."""
    ax = unit(A(axis)); s = unit(np.cross(ax, [.1, 1, .2])); u = np.cross(ax, s); V, T, C, N = [], [], [], []
    for i in range(n + 1):
        a = i % n / n * 6.28319; w = s * np.cos(a) + u * np.sin(a)
        for k in range(m + 1): q = k % m / m * 6.28319; o = w * np.cos(q) + ax * np.sin(q); V.append(A(c) + w * R + o * r); N.append(o); T.append(place(reg, i / n, 1 - abs(1 - 2 * k / m))); C.append(col)
    B.add(V, grid(n + 1, m + 1), T, C, N)
# ---- the ice chisel: an ash pole, worn dark where it's held, a forged socket with a rivet through it, and a blade ground on one side
B = P.setdefault('chisel', Bag()); f = [.42, .405, .33, .20, .02, -.16, -.40, -.62, -.765]; r = [.0145, .0185, .0172, .0165, .0168, .0163, .0166, .017, .0172]; worn = [tint('#c9c0b2'), tint('#cfc5b6'), tint('#b39f86'), tint('#9f8870'), tint('#a48d75'), tint('#c4b49e'), tint('#d6cbb9'), tint('#b9ad9c'), tint('#857c70')]
tube(B, [(.0016 * np.sin(z * 7), .0022 * np.sin(z * 4 + 1), z) for z in f], [(a, a * 1.09) for a in r], 10, ASH, [c * PALE * 1.25 for c in worn], (1, 0), long=1.25)
tube(B, Z(.375, .368, .300, .293), [.0190, .0205, .0203, .0186], 10, CORD, tint('#cfc3ac'), (0, 0))
hoop(B, (0, -.030, .335), .062, .0030, 14, 5, (1, .15, 0), CORD, tint('#d8ccb6'))                       # a loop to put your wrist through, so it isn't lost down the hole
tube(B, Z(-.735, -.742, -.752, -.80, -.85, -.875), [.0195, .0225, .0218, .0205, .0190, .0185], 10, IRON, WHITE, (0, 0))
for s in (-1, 1): tube(B, [(s * .017, 0, -.775), (s * .0235, 0, -.775)], [.0045, .0030], 6, IRON, tint('#e6e2dc'), (0, 1))
W = [(-.868, .0185, .0165), (-.888, .0205, .0120), (-.915, .0270, .0085), (-.940, .0295, .0072), (-.965, .0308, .0066)]; V, T, C, N = [], [], [], []
for z, w, h in W:
    for x, y, nx, ny in ((-1, 0, -1, 0), (-.78, 1, -.3, 1), (.78, 1, .3, 1), (1, 0, 1, 0), (.78, -1, .3, -1), (-.78, -1, -.3, -1), (-1, 0, -1, 0)): V.append((x * w, y * h, z)); N.append((nx, ny, 0)); T.append(place(BRIGHT, (-z - .868) / .2 + .1, .5 + .42 * x)); C.append(tint('#c2c5c8') if z < -.9 else tint('#9a9da1'))
B.add(V, grid(5, 7), T, C, N); a, w, h = W[-1]; e = -1.012                                                 # and its bevel, bright from the file
for y, ny, bright in ((1, .97, 1), (-1, -1, 0)): B.add([(-w * .78, y * h, a), (w * .78, y * h, a), (w, -h * .80, e), (-w, -h * .80, e)], [(0, 1, 2, 3)], [place(BRIGHT, q, p) for q, p in ((.1, .1), (.1, .9), (.6, .9), (.6, .1))], [WHITE if bright else tint('#c2c5c8')] * 4, [(0, ny, -.25)] * 4)
for s in (-1, 1): B.add([(s * w * .78, h, a), (s * w, 0, a), (s * w * .78, -h, a), (s * w, -h * .80, e)], [(0, 1, 3), (1, 2, 3)], [place(BRIGHT, .2 + .1 * k, .4) for k in range(4)], [WHITE] * 4, [(s, 0, 0)] * 4)
# ---- the rod: cork rings, a seat, a wound-on reel under it, rings whipped to the blank and the line through them to the tip
B = P.setdefault('rod', Bag()); bend = lambda z: 0. if z > -.14 else .062 * ((-z - .14) / 1.76) ** 2.3; q = np.random.default_rng(4); cork = [tint(h) for h in ('#d9c39c', '#cdb58c', '#e0cca8', '#c6ad84')]
tube(B, Z(.172, .168, .150, .146), [.0105, .0128, .0128, .0118], 9, WRAP, tint('#8f8f8f'), (1, 0)); zs = np.linspace(.146, -.10, 12); rc = [.0122, .0128, .0132, .0130, .0126, .0122, .0120, .0123, .0126, .0124, .0112, .0088]
for i in range(11): tube(B, Z(zs[i], (zs[i] + zs[i + 1]) / 2, zs[i + 1]), [rc[i], (rc[i] + rc[i + 1]) / 2 + .0003, rc[i + 1]], 9, PALEST, tint('#c9a877') * cork[i % 4] / cork[2] * (1 if i not in (4, 5, 6) else .75), (0, 0), start=.08 * i, long=.8)
for z in (-.028, -.094): tube(B, Z(z + .006, z + .004, z - .004, z - .006), [.0128, .0146, .0146, .0128], 9, IRON, WHITE, (0, 0))
g_ = [-.10, -.30, -.52, -.75, -1.0, -1.25, -1.5, -1.72, -1.9]; tube(B, [(0, bend(z), z) for z in g_], [.0066, .0058, .0051, .0044, .0037, .0030, .0024, .0019, .0014], 7, IRON, tint('#4a4d55'), (0, 1))
rings = [(-.42, .0120), (-.74, .0095), (-1.04, .0075), (-1.32, .0060), (-1.58, .0050), (-1.77, .0042), (-1.9, .0034)]; eye = []
for z, R in rings:
    br = np.interp(-z, [-x for x in g_], [.0066, .0058, .0051, .0044, .0037, .0030, .0024, .0019, .0014]); y = bend(z) - br - R - .0035 * (z > -1.88); hoop(B, (0, y, z), R, .0011, 9, 4, (0, .04, 1), BRIGHT, WHITE); eye.append((0, y - R * .55, z))
    if z > -1.88:
        for s in (-1, 1): tube(B, [(0, y + R * .9, z), (0, bend(z + s * .020) - br * .9, z + s * .020)], [.0011, .0011], 4, BRIGHT, WHITE, (0, 0))
    tube(B, [(0, bend(z + d), z + d) for d in (.030, .027, -.027, -.030)] if z > -1.88 else [(0, bend(z + d), z + d) for d in (.03, .001)], [br * 1.02, br * 1.32, br * 1.32, br * 1.02] if z > -1.88 else [br * 1.3, br * 1.3], 7, CORD, tint('#8a2f22'), (0, 0))
rx, ry, rz = 0., -.054, -.061                                                                               # the reel: two plates, the line wound between them, a foot and a crank
def disc(x, R, t, reg, col, n=16): tube(B, [(x - t, ry, rz), (x - t * .5, ry, rz), (x + t * .5, ry, rz), (x + t, ry, rz)], [R - .0015, R, R, R - .0015], n, reg, col, (1, 1))
for s in (-1, 1): disc(s * .0135, .0320, .0016, IRON, tint('#8d9096'))
tube(B, [(-.012, ry, rz), (-.006, ry, rz), (.006, ry, rz), (.012, ry, rz)], [.0225, .0238, .0234, .0222], 14, CORD, tint('#cfd6c4'), (0, 0)); disc(.0168, .0095, .0020, BRIGHT, WHITE, 10)
box(B, (0, -.0165, rz), (.0065, .0035, .034), IRON, tint('#8d9096')); box(B, (0, -.0215, rz), (.0110, .0040, .010), IRON, tint('#8d9096')); tube(B, [(.0195, ry, rz), (.0205, ry - .012, rz - .004), (.0205, ry - .024, rz - .008)], [(.0040, .0016), (.0032, .0014), (.0036, .0016)], 6, BRIGHT, WHITE, (1, 1)); tube(B, [(.0205, ry - .0235, rz - .0078), (.026, ry - .0235, rz - .0078), (.036, ry - .0235, rz - .0078), (.040, ry - .0235, rz - .0078)], [.0028, .0058, .0066, .0040], 8, DARK, tint('#5a5550'), (0, 1))
lp = [(0, ry - .020, rz - .016)] + eye
for p, c in zip(lp, lp[1:]): tube(B, [p, c], [.0007, .0007], 3, BRIGHT, tint('#a3aa9c'), (0, 0))
# ---- the poker: a green limb with its twigs cut off, crooked, charred at the end that goes in the fire
B = P.setdefault('stick', Bag()); zs = np.linspace(.13, -.47, 13); path = [(.010 * np.sin(z * 9 + .4) + .012 * max(0, -z - .2), -.008 * np.sin(z * 7), z) for z in zs]; bark, char = tint('#b08a66') * 1.5, tint('#2a2624'); kk = [np.clip((-z - .27) / .12, 0, 1) for z in zs]; kn = np.random.default_rng(8).uniform(-.07, .09, (13, 9))
tube(B, path, [np.interp(-z, [-.13, -.05, .1, .3, .42, .47], [.0128, .0135, .0125, .0118, .0100, .0045]) for z in zs], 8, IRON, [bark + (char - bark) * k for k in kk], (1, 1), capreg=PALEST, capcol=tint('#c8a878'), lump=lambda i, a: kn[i, int(a / 6.29 * 8)])
for z, a, l in ((.02, .9, .012), (-.15, 3.4, .016), (-.29, 5.2, .013)):
    c = A([np.interp(-z, -zs, [p[j] for p in path]) for j in range(3)]); d = unit(A([np.cos(a), np.sin(a), -.7])); t = np.clip((-z - .27) / .12, 0, 1); tube(B, [c + d * .006, c + d * (.010 + l)], [.0062, .0048], 6, IRON, bark + (char - bark) * t, (0, 1), capreg=PALEST, capcol=tint('#c8a878') * (1 - .9 * t))
# ---- what's being carved: bark on the half that's held, white wood in flat cuts beyond it, down to a point
B = P.setdefault('whittle', Bag()); q = np.random.default_rng(6); zs = [.09, .03, -.04, -.095]; tube(B, [(.002 * np.sin(z * 20), .001, z) for z in zs], [.0138, .0133, .0137, .0131], 8, IRON, tint('#b08a66') * 1.5, (1, 0), capreg=PALEST, capcol=tint('#c8a878'))
z0 = [-.088, -.112, -.140, -.170, -.200, -.230, -.258, -.274]; R = [.0136, .0122, .0126, .0112, .0106, .0086, .0052, .0010]; K = 7; off = [q.uniform(-.35, .35) for _ in z0]; pt = [[A([np.cos(k / K * 6.283 + off[i]) * R[i], .001 + np.sin(k / K * 6.283 + off[i]) * R[i], z0[i] + q.uniform(-.004, .004) * (0 < i < 7)]) for k in range(K)] for i in range(8)]
for i in range(7):
    for k in range(K):
        for t in ((pt[i][k], pt[i][(k + 1) % K], pt[i + 1][k]), (pt[i][(k + 1) % K], pt[i + 1][(k + 1) % K], pt[i + 1][k])):
            n_ = np.cross(t[1] - t[0], t[2] - t[0]); m = sum(t) / 3; n_ = n_ if n_ @ (m - [0, .001, m[2]]) > 0 else -n_
            if np.linalg.norm(n_) > 1e-11: B.add(list(t), [(0, 1, 2)], [place(PALEST, .3 + (.1 - p[2]) * .8, .2 + .08 * k) for p in t], [tint('#e3c79a') * q.uniform(.80, 1.08)] * 3, [n_] * 3)
# ---- the radio, its face down toward the palm's side as it was: case, screen, keys, knob, clip and a stubby aerial
B = P.setdefault('radio', Bag()); case = tint('#5b5f63'); box(B, (0, -.012, -.020), (.0275, .0165, .0625), BRIGHT, tint('#4c5341'), .30); box(B, (0, -.0285, -.047), (.0200, .0022, .0165), IRON, tint('#4d5055'), .4); box(B, (0, -.0305, -.047), (.0165, .0010, .0125), BRIGHT, tint('#8fa287'), .3)
for i in range(4):
    for j in range(3): box(B, ((j - 1) * .0115, -.0290, -.018 + i * .0105), (.0044, .0014, .0036), WRAP if (i, j) != (0, 0) else DARK, WHITE if (i, j) != (0, 0) else tint('#d0573a'), .4)
box(B, (.0285, -.012, -.040), (.0018, .0060, .0170), WRAP, tint('#b0b0b0'), .4); tube(B, [(-.014, -.012, -.081), (-.014, -.012, -.084), (-.014, -.012, -.096), (-.014, -.012, -.098)], [.0060, .0074, .0070, .0058], 10, WRAP, WHITE, (0, 1)); box(B, (0, .0070, -.030), (.0085, .0014, .0270), IRON, tint('#7f8388'), .4)
az = [-.081, -.084, -.104, -.108, -.225, -.238, -.240]; tube(B, [(.0165, -.012, z) for z in az], [.0068, .0074, .0066, .0050, .0042, .0036, .0020], 8, WRAP, tint('#d0d0d0'), (0, 1))
bpy.ops.wm.read_factory_settings(use_empty=True); raw = {}
for name, B in P.items(): raw[name] = V, F, T, C, N = np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N); o = mesh(name, b(V), F, T, C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'handtools.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); bpy.ops.wm.save_as_mainfile(filepath=WK + 'handtools.blend')
json.dump({k: dict(kind='tools', p=np.round(V, 5).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(C, 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, T, C, N) in raw.items()}, open(WK + 'handtools.json', 'w'))
print('INFO triangles', {k: len(v[1]) for k, v in raw.items()}, os.path.getsize(OUT + 'handtools.glb'), round(time.time() - T0, 1)); print('DONE')
