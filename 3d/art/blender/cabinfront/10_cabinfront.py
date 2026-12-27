"""The cabin's front: a door of hewn boards, its frame and worn sill, the window with its shutters, and what daylight shows of the room through the open door. game/cabinfront.glb on the game's own timber picture.
Game space: metres, y up, the doorstep at the origin and the cabin running back along -z, as `shelter` in camp.ts has it; the door in its own space, hinge at the origin.    blender -b --python 10_cabinfront.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, json, bpy; from props import *; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
BU, SU = (16 / 1024, 368 / 1024), (400 / 1024, 752 / 1024); EU, EV = 896 / 1024, .75                       # TIMBER in kit.ts
OLD, POST, PALE, BARK, HIDE, CORD, IRON = [lin(rgb(h)) for h in ('#a08d75', '#a58f70', '#b8a27f', '#8f857a', '#4f3a29', '#9a8a68', '#3a3632')]; P = {}; KIND = {}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); q = np.random.default_rng(41)
class Bag:
    def __init__(s): s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N):
        V, N = A(V), unit(A(N)); G = []
        for f in F:
            for t in ([f] if len(f) == 3 else [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]):
                n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
                if np.linalg.norm(n) > 1e-10: G.append(t if n @ N[list(t)].sum(0) > 0 else t[::-1])
        s.V.append(V); s.T.append(A(T)); s.C.append(np.clip(A(C), 0, 1)); s.N.append(N); s.F += [[i + s.n for i in t] for t in G]; s.n += len(V)
def bag(name, kind='timber'): KIND[name] = kind; return P.setdefault(name, Bag())
def board(B, a, c, wide, thick, face, col=OLD, seed=0, rows=5, edge=.006, wob=.004, worn=None, ends=True):
    """A hewn board from a to c, `wide` across and `thick` along `face`: its edges chamfered and never quite straight. `worn(t)`: how much is gone from its face there."""
    r = np.random.default_rng(1000 + seed); a, c, f = A(a), A(c), unit(A(face)); d = unit(c - a); s = unit(np.cross(f, d)); f = np.cross(d, s); L = np.linalg.norm(c - a); w, h = wide / 2, thick / 2; tone = r.uniform(.84, 1.12); ku = min(1 / .32, .97 / max(wide, thick)); u0, v0 = r.uniform(0, .999 - max(wide, thick) * ku), r.uniform(0, 1); ts = np.linspace(0, 1, rows); jag = r.normal(0, wob, (rows, 2)); lift = r.normal(0, wob * .35, rows)
    prof = [(-w, -h + edge), (-w, h - edge), (-w + edge, h), (w - edge, h), (w, h - edge), (w, -h + edge), (w - edge, -h), (-w + edge, -h)]; dirs = [(-1, 0), (-1, 0), (0, 1), (0, 1), (1, 0), (1, 0), (0, -1), (0, -1)]
    def at(i, k): x, y = prof[k % 8]; x += jag[i, 0] if x < 0 else jag[i, 1]; y += lift[i] - (worn(ts[i]) if worn and y > 0 else 0); return a + d * L * ts[i] + s * x + f * y
    for k, wide_, dark in ((0, 2 * h, .72), (1, 0, .95), (2, 2 * w, 1.), (3, 0, .95), (4, 2 * h, .72), (6, 2 * w, .8)):
        V, T, C, N = [], [], [], []; m = (k + 1) % 8 if k != 6 else 7; n0, n1 = dirs[k], dirs[m]
        for i in range(rows):
            for kk, nn in ((k, n0), (m, n1)):
                x, y = prof[kk]; V.append(at(i, kk)); N.append(s * (nn[0] + (.14 * np.sign(x) if nn[0] == 0 else 0)) + f * (nn[1] + (.35 * np.sign(y) if nn[1] == 0 else 0))); T.append((SU[0] + (u0 + ((x + w) if k in (1, 2, 3, 6) else (y + h)) * ku) * (SU[1] - SU[0]), 1 - (v0 + ts[i] * L / .95))); C.append(col * tone * dark * (1 + .07 * np.sin(i * 2.1 + seed)) * (.88 if i in (0, rows - 1) else 1))
        B.add(V, grid(rows, 2), T, C, N)
    if ends:
        for i, g in ((0, -1), (rows - 1, 1)): B.add([at(i, k) for k in range(8)], [tuple(range(8))], [(EU + .055 * prof[k][0] / max(w, h), 1 - (EV + .11 * prof[k][1] / max(w, h))) for k in range(8)], [col * tone * .85] * 8, [d * g] * 8)
def tube(B, pts, rad, col, n=6, uv=BU, seed=0, caps=True):
    pts = A(pts); rad = np.broadcast_to(A(rad), (len(pts),)); up = A([.31, .2, .93]); V, T, C, N = [], [], [], []; run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    for i in range(len(pts)):
        d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); s = unit(np.cross(d, up)); u = np.cross(s, d)
        for k in range(n + 1): w = s * np.cos(k / n * 6.28318) + u * np.sin(k / n * 6.28318); V.append(pts[i] + w * rad[i]); N.append(w); T.append((uv[0] + (.12 + .3 * k / n) * (uv[1] - uv[0]), 1 - (run[i] / .95 + seed * .37))); C.append(A(col) * (1 + .08 * np.sin(k + i)))
    B.add(V, grid(len(pts), n + 1), T, C, N)
    if caps:
        for i, g in ((0, -1), (len(pts) - 1, 1)): d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]) * g; B.add([V[i * (n + 1) + k] for k in range(n)], [tuple(range(n))], [(EU, 1 - EV)] * n, [PALE * .9] * n, [d] * n)
def strap(B, pts, wide, side, thick, col):
    """A band of hide along pts, `side` across it: its two faces and its edges."""
    pts, side = A(pts), unit(A(side)); n = len(pts); d = A([unit(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]) for i in range(n)]); o = unit(np.cross(d, side)); w = wide / 2 * (1 + .08 * np.sin(np.arange(n) * 1.9))
    for k in (1, -1): B.add([pts[i] + side * w[i] * e + o[i] * thick / 2 * k for i in range(n) for e in (-1, 1)], grid(n, 2), [(.5, .5)] * (2 * n), [A(col) * (1.0 + .18 * np.sin(i * 2.3 + e)) for i in range(n) for e in (-1, 1)], [o[i] * k + side * e * .3 for i in range(n) for e in (-1, 1)])
    for e in (-1, 1): B.add([pts[i] + side * w[i] * e + o[i] * thick / 2 * k for i in range(n) for k in (-1, 1)], grid(n, 2), [(.5, .5)] * (2 * n), [A(col) * .6] * (2 * n), [side * e] * (2 * n))
def peg(B, at, face, r, col, high=.010):
    f = unit(A(face)); s = unit(np.cross(f, [.3, .8, .5])); u = np.cross(f, s); a = np.arange(6) / 6 * 6.28318; R = [A(at) + (s * np.cos(t) + u * np.sin(t)) * r for t in a]; top = [p + f * high for p in R]; B.add(R + top, [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)], [(EU, 1 - EV)] * 12, [A(col) * .6] * 6 + [A(col)] * 6, [s * np.cos(t) + u * np.sin(t) for t in a] * 2); B.add(top, [tuple(range(6))], [(EU + .02 * np.cos(t), 1 - EV + .04 * np.sin(t)) for t in a], [A(col)] * 6, [f] * 6)
# ---- the door, hinge at the origin and running out along +x; its face to the weather is +z (0.98 wide, 1.86 high, as the game's)
D = bag('door'); DL = bag('door_plain', 'plain'); x = .004; WID = [.178, .148, .170, .140, .176, .150]; WID = A(WID) * .972 / sum(WID)
for i, w in enumerate(WID): board(D, [x + w / 2, .025 + q.uniform(0, .012), 0], [x + w / 2, 1.855 + q.uniform(-.022, .012), 0], w - .006, .040 + q.uniform(-.004, .005), [0, 0, 1], OLD * 1.25, 10 + i, 7, .006, .0035); x += w
for z, g in ((.036, 1), (-.036, -1)):
    for j, y in enumerate((.38, 1.45)):
        board(D, [.035, y - .008, z], [.955, y + .008, z], .118, .030, [0, 0, g], POST, 20 + j + g, 5, .008, .004); c = 0
        for i, w in enumerate(WID): peg(D, [c + w / 2, y + (.022 if i % 2 else -.022), z + g * .015], [0, 0, g], .0085, PALE); c += w
board(D, [.10, .455, -.036], [.885, 1.375, -.036], .105, .030, [0, 0, -1], POST, 27, 5, .008, .004)               # a brace up from the hinge side, within
for y in (.40, 1.47):                                                                                       # straps of moose hide, nailed on: over the post, round the gap and along the batten
    strap(DL, [[-.115, y, -.004], [-.055, y, .002], [-.018, y, .022], [.012, y, .050], [.040, y, .058], [.12, y, .058], [.225, y + .004, .057]], .088, [0, 1, 0], .007, HIDE)
    for x_ in (.075, .195): [peg(DL, [x_, y + e, .061], [0, 0, 1], .006, IRON, .004) for e in (-.024, .024)]
    for e in (-.022, .022): peg(DL, [-.088, y + e, .001], [0, 0, 1], .006, IRON, .004)
for z, g in ((.022, 1), (-.022, -1)): tube(DL, [[.862, .80, z], [.866, .825, z + g * .040], [.858, .90, z + g * .058], [.866, .99, z + g * .055], [.872, 1.075, z + g * .036], [.868, 1.10, z]], [.016, .017, .0145, .014, .0150, .013], PALE * .62, 7, SU, 3 + g)   # a crooked branch, worn smooth by hands
board(D, [.70, 1.185, -.046], [1.02, 1.185, -.046], .050, .024, [0, 0, -1], PALE, 31, 3, .005, .002)             # the latch, within; and the thong it's lifted by, out through its hole
tube(DL, [[.80, 1.205, .020], [.803, 1.19, .034], [.806, 1.12, .030], [.800, 1.04, .031], [.804, .985, .029]], .0035, CORD * .8, 5, SU); tube(DL, [[.804, .995, .029], [.806, .975, .030], [.803, .955, .029]], [.004, .010, .004], CORD * .7, 5, SU)
# ---- the frame
F = bag('front'); FL = bag('front_plain', 'plain'); Z0 = -.8; DOOR = .48
for s in (-1, 1): board(F, [s * (DOOR + .012), -.02, Z0], [s * DOOR, 1.93, Z0], .335, .100, [-s, 0, 0], POST, 40 + s, 8, .014, .005); [peg(F, [s * (DOOR - .052), y, Z0 + (.08 if k % 2 else -.06)], [-s, 0, 0], .012, PALE, .006) for k, y in enumerate((.3, .8, 1.3, 1.75))]
board(F, [-.60, 1.915, Z0 + .012], [.60, 1.93, Z0 + .012], .37, .085, [0, -1, 0], POST, 44, 5, .014, .005)
board(F, [-.475, .055, Z0 + .01], [.475, .055, Z0 + .01], .34, .11, [0, 1, 0], POST * 1.12, 45, 9, .016, .003, lambda t: .034 * np.exp(-((t - .52) / .25) ** 2))   # the sill, hollowed by boots
WX, WY, WZ = 1.4, 1.25, Z0 + .13
for s in (-1, 1): board(F, [WX + s * .345, .955, WZ - .02], [WX + s * .345, 1.545, WZ - .02], .165, .068, [-s, 0, 0], POST, 50 + s, 4, .008, .003)
board(F, [WX - .45, 1.555, WZ - .005], [WX + .45, 1.548, WZ - .005], .20, .070, [0, -1, 0], POST, 53, 5, .010, .004); board(F, [WX - .46, .955, WZ + .020], [WX + .46, .950, WZ + .020], .235, .062, [0, 1, 0], PALE, 54, 4, .010, .0015)
board(F, [WX + .002, .985, WZ + .030], [WX - .002, 1.52, WZ + .030], .034, .030, [0, 0, 1], PALE, 55, 2, .006, .0006); board(F, [WX - .312, 1.252, WZ + .032], [WX + .312, 1.248, WZ + .032], .034, .028, [0, 0, 1], PALE, 56, 2, .006, .0006)
for s in (-1, 1): [board(F, [WX + s * .300, .985, WZ + .026], [WX + s * .300, 1.52, WZ + .026], .024, .022, [0, 0, 1], PALE, 57 + s, 2, .004, .0006)]
for y in (.997, 1.508): board(F, [WX - .30, y, WZ + .026], [WX + .30, y, WZ + .026], .024, .022, [0, 0, 1], PALE, 60 + int(y), 2, .004, .0006)
for s in (-1, 1):                                                                                          # shutters, folded back but not quite flat, on hinges of hide
    tilt = .10 if s < 0 else .16; X = lambda d, o=0.: A([WX + s * (.392 + d * np.cos(tilt) - o * np.sin(tilt)), 0, WZ + .045 + d * np.sin(tilt) + o * np.cos(tilt)]); wd = [.142, .150] if s < 0 else [.146, .138]; e = 0; fc = [-s * np.sin(tilt), 0, np.cos(tilt)]
    for i, w in enumerate(wd): board(F, X(e + w / 2) + [0, .965 + .008 * i, 0], X(e + w / 2) + [0, 1.535 - .010 * i, 0], w - .005, .026, fc, OLD, 70 + i + 3 * s, 4, .005, .003); e += w
    for y in (1.075, 1.425): board(F, X(.012, .024) + [0, y, 0], X(e - .014, .024) + [0, y + .006, 0], .055, .020, fc, POST, 80 + s + int(y * 10), 3, .005, .002); [peg(F, X(d, .034) + [0, y, 0], fc, .0065, PALE, .004) for d in (.07, .215)]; strap(FL, [X(-.050, .006) + [0, y, 0], X(-.018, .012) + [0, y, 0], X(.008, .036) + [0, y, 0], X(.040, .038) + [0, y, 0]], .050, [0, 1, 0], .005, HIDE)
B = bag('pane', 'plain'); V, T, C, N = [], [], [], []; r = np.random.default_rng(8)                          # clear stuff off the shore, gone a little slack: dark, with a dull likeness of the sky in it
for iy in range(9):
    for ix in range(13):
        u, v = ix / 12 * 2 - 1, iy / 8 * 2 - 1; sag = .010 * (1 - u * u) * (1 - v * v); fold = .5 + .5 * np.sin(u * 5.2 + v * 3.1 + 1.3 * np.sin(v * 2.4 + u)); V.append([WX + u * .30, 1.2525 + v * .256, WZ + .015 - sag * .15]); T.append((.5, .5)); k = .035 + .055 * step(-.6, 1., v + .5 * u) + .075 * fold ** 5 * (.4 + .6 * (v + 1) / 2); C.append(A([.88, .96, 1.04]) * k * .62); N.append([.10 * np.cos(u * 5.2 + v * 3.1) + .05 * u, .22 + .08 * v, 1])
B.add(V, grid(9, 13), T, C, N)
# ---- what shows within: floor poles, the bunk, the wall behind, a shelf; how light each corner is goes by how much of the doorway (and the window) it sees
W, BACK = 2.3 - .13, -4.87; I = bag('room'); IL = bag('room_plain', 'plain')
IF = bag('floor', 'earth'); xs, zs = np.linspace(-W, W, 14), np.linspace(Z0 - .15, BACK, 14); V = [[x_, .05, z_] for z_ in zs for x_ in xs]   # earth and needles trodden hard; laid over the lie of the land by the game
IF.add(V, grid(14, 14), [(.5, .5)] * len(V), [lin(rgb('#8a7358')) * (.8 if abs(x_) < .5 and z_ > -3 else 1) for z_ in zs for x_ in xs], [[0, 1, 0]] * len(V))
def log(a, c, rad, col=OLD, seed=0, n=7): a, c = A(a), A(c); tube(I, [a + (c - a) * t for t in np.linspace(0, 1, 6)], [rad * (1 + .04 * np.sin(k * 1.7 + seed)) for k in range(6)], A(col) * np.random.default_rng(seed).uniform(.85, 1.1), n, SU, seed, False)
for j in range(8): log([-W - .1, .225 + j * .25, BACK - .10], [W + .1, .225 + j * .25, BACK - .10], .142, OLD, 200 + j)
for s in (-1, 1): [log([s * 2.29, .127 + j * .25, Z0 - .13], [s * 2.29, .127 + j * .25, BACK], .142, OLD, 230 + j + 10 * s) for j in range(8)]   # over the cabin's own logs, which would have snow on them in here
for y in (.42,): log([.55, y, -4.55], [.55, y, -2.3], .055, POST, 220); log([.55, y, -2.3], [W, y, -2.3], .05, POST, 221); [log([.55, 0, z_], [.55, .62, z_], .05, POST, 222) for z_ in (-2.3, -4.5)]
nx, nz = 9, 12; V, C, N = [], [], []                                                                        # a blanket over boughs on it
for a_ in range(nz):
    for c_ in range(nx):
        u, v = c_ / (nx - 1), a_ / (nz - 1); lump = .035 * np.sin(u * 7 + v * 4) + .025 * np.sin(v * 13 - u * 5); V.append([.50 + u * 1.62, .52 + .10 * np.sin(np.pi * min(1, u * 1.15)) + lump - (.17 if c_ == 0 else 0), -2.32 - v * 2.2]); C.append(lin(rgb('#6d3b30')) * (.55 if int(v * 22) % 7 == 0 else 1)); N.append([-.25 if c_ else -1, 1 if c_ else .3, .12 * np.cos(v * 13)])
IL.add(V, grid(nz, nx), [(.5, .5)] * len(V), C, N)
board(I, [-1.5, 1.42, BACK + .16], [.35, 1.42, BACK + .16], .24, .035, [0, 1, 0], POST, 90, 9)
for k, (x_, w, h, col) in enumerate(((-1.3, .07, .17, '#7b7f80'), (-1.08, .055, .12, '#a5835c'), (-.72, .10, .15, '#5d6a4f'), (-.38, .06, .20, '#8d8f8c'), (.05, .08, .10, '#96643f'))): tube(IL, [[x_, 1.438, BACK + .16], [x_, 1.438 + h * .5, BACK + .16], [x_, 1.438 + h, BACK + .16]], [w, w * 1.04, w * .9], lin(rgb(col)), 8, SU, k)
def daylight(V, N, C):
    """Light in through the door and the window, straight from the sky and the ground outside, with a little that has been round the walls."""
    E = np.zeros(len(V))
    for x0, x1, y0, y1, k in ((-.43, .43, .09, 1.87, 1.), (1.1, 1.7, 1., 1.5, .7)):
        g = [(a_, c_) for a_ in np.linspace(x0, x1, 8)[:-1] + (x1 - x0) / 14 for c_ in np.linspace(y0, y1, 14)[:-1] + (y1 - y0) / 26]; dA = (x1 - x0) * (y1 - y0) / len(g)
        for a_, c_ in g: d = A([a_, c_, Z0 + .1]) - V; r2 = np.maximum((d ** 2).sum(1), .02); m = d / np.sqrt(r2)[:, None]; E += k * np.maximum((m * N).sum(1), 0) * np.maximum(m[:, 2], 0) / (np.pi * r2) * dA
    return C * np.minimum(.055 + 3.0 * E, 1)[:, None]
for n in ('room', 'room_plain', 'floor'): P[n].C = [daylight(v, nn, c) for v, nn, c in zip(P[n].V, P[n].N, P[n].C)]; P[n].N = [unit(np.where(nn[:, 1:2] > .3, nn * [1, .25, 1] + [0, 0, .95], nn)) for nn in P[n].N] if n != 'floor' else [np.tile([0, .97, .24], (len(nn), 1)) for nn in P[n].N]   # (lit from the doorway; and what faces straight up would shine wet and wear snow)
bpy.ops.wm.read_factory_settings(use_empty=True); raw = {}
for name, B in P.items(): raw[name] = V, F_, T, C, N = np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N); o = mesh(name, b(V), F_, T, C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'cabinfront.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); bpy.ops.wm.save_as_mainfile(filepath=WK + 'cabinfront.blend')
json.dump({k: dict(kind=KIND[k], p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(C, 4).ravel().tolist(), i=F_.ravel().tolist()) for k, (V, F_, T, C, N) in raw.items()}, open(WK + 'cabinfront.json', 'w'))
print('INFO triangles', {k: len(v[1]) for k, v in raw.items()}, 'light within', [round(float(x_), 3) for x_ in np.percentile(np.vstack(P['room'].C), (5, 50, 95))], os.path.getsize(OUT + 'cabinfront.glb'), round(time.time() - T0, 1)); print('DONE')
