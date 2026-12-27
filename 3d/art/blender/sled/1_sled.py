"""The toboggan and what's tied on it: game/sled.glb (meshes sled, load), sled.webp (1024), sled_n.webp (512).  blender -b --python 1_sled.py
Game space: metres, y up, its front to -z, standing on y = 0. Its measures are those in ../../../src/sled3d.ts, which ties the line to the front bar."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/../survivor')
import kit, time; import bpy, numpy as np; from scipy.ndimage import gaussian_filter, map_coordinates; from scipy.sparse import coo_matrix; from PIL import Image
from man_form import *; from sculpt import *; from common import b, g, emit; from skin import reduce
HERE = os.path.dirname(os.path.abspath(__file__)); T0 = time.time(); OUT = HERE + '/game/'; WK = HERE + '/work/'; os.makedirs(OUT, exist_ok=True); os.makedirs(WK, exist_ok=True); PX = 1024; R = np.random.default_rng(7)
LONG, WIDE, BOARD, THICK, CURL = 2.05, .4, .134, .008, .165; BARS = [.92, .36, -.2, -.76]; LIP, TOP = -LONG / 2 + CURL * 1.1, CURL * 1.62; FRONT = -LONG / 2 + CURL * .55; E = WIDE / 2 - .004; BY = THICK - .0006
# ---- the bend: places, and which way is up out of the board
pts = [(z, .010 if z > 1 else 0., 0., 1.) for z in (LONG / 2, .97, .62, .22, -.2, -.6, FRONT)]
for i in range(1, 13):
    a = i / 12 * 3.75; r = CURL * (1 - .198 * i / 12); k = max(0, i - 6) / 6; pts.append((FRONT - np.sin(a) * r + .026 * k * k, CURL - np.cos(a) * r + .010 * k * k, np.sin(a), np.cos(a)))
PT = A(pts); ARC = np.r_[0, np.cumsum(np.hypot(np.diff(PT[:, 0]), np.diff(PT[:, 1])))]; TOTAL = ARC[-1]; HALF = TOTAL / 2; print('INFO board', TOTAL.round(3))
# ---- the picture, painted flat: rows of (top, height) in pixels
col = np.zeros((PX, PX, 3)) + .3; hgt = np.zeros((PX, PX)); nrm = np.zeros((PX, PX, 3)) + [0, 0, 1.]
def fuzz(h, w, sy, sx, seed): q = gaussian_filter(np.random.default_rng(seed).standard_normal((h, w)), (sy, sx), mode='wrap'); return q / q.std()
def hexes(h): return rgb(h)
def over(c, h, k): return c + (hexes(h) - c) * np.clip(k, 0, 1)[..., None]
def relief(h, du, dv): gy, gx = np.gradient(h); n = np.stack([-gx / du, gy / dv, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def gauss(x, w): return np.exp(-(x / w) ** 2)
def wood(h, w, hw, hl, seed, base):
    """Split birch, planed by knife: a strip hw wide and hl long (metres)."""
    y = (np.arange(h) + .5) / h * hw - hw / 2; x = (np.arange(w) + .5) / w * hl; X, Y = np.meshgrid(x, y); sm = 1 / (hl / w); warp = .010 * fuzz(h, w, 14, 190, seed) + .0035 * fuzz(h, w, 5, 60, seed + 1); kn = np.zeros((h, w)); bend = np.zeros((h, w)); rr = np.random.default_rng(seed + 9)
    for _ in range(3):
        kx, ky, s = rr.uniform(.08, hl - .08), rr.uniform(-.35, .35) * hw, rr.uniform(.0035, .0065); d = np.hypot((X - kx) / 2.3, Y - ky); kn = np.maximum(kn, 1 - np.clip((d - s * .55) / (s * .6), 0, 1)); bend += np.sign(Y - ky) * .008 * np.exp(-(d / (s * 3.2)) ** 2)
    ring = np.sin((Y + warp + bend) * 2 * np.pi / .0125); ring2 = np.sin((Y + warp * 1.2 + bend) * 2 * np.pi / .0047 + 1); line = np.clip(ring, 0, 1) ** 3; fib = fuzz(h, w, .7, 26, seed + 2); streak = fuzz(h, w, 2.4, 120, seed + 3)
    c = np.tile(hexes(base), (h, w, 1)); c = c * (1 + .045 * streak + .032 * fib)[..., None]; c = over(c, '#8d6f48', .34 * line + .10 * np.clip(ring2, 0, 1) ** 2); c = over(c, '#4a3220', .85 * kn); c = over(c, '#8a8378', .30 * step(.3, 1.5, fuzz(h, w, 9, 70, seed + 4)))       # grey where it has weathered
    c = over(c, '#6d5436', .22 * step(.5, 1.8, fuzz(h, w, 12, 40, seed + 5))); ht = -.00022 * line + .00010 * fib - .0004 * kn + .0003 * fuzz(h, w, 9, 90, seed + 6)
    return c, ht, X, Y
def put(top, left, c, ht, du, dv): h, w = ht.shape; col[top:top + h, left:left + w] = np.clip(c, 0, 1); nrm[top:top + h, left:left + w] = relief(ht, du, dv)
BW = BOARD - .008; ROW = 84; RH = 80; bars_s = [LONG / 2 - z for z in BARS] + [TOTAL - .012]; holes = []
for bd in range(3):
    c, ht, X, Y = wood(RH, PX * 2, BW, TOTAL, 11 + bd * 20, ['#b79c70', '#ab8f63', '#bba277'][bd]); edge = BW / 2 - np.abs(Y)
    c = over(c, '#5d4830', .55 * gauss(edge, .0022)); ht -= .0010 * gauss(edge, .003)
    chip = fuzz(RH, PX * 2, 3, 14, 90 + bd); c = over(c, '#d2bd94', .5 * step(1.0, 2.0, chip) * gauss(edge, .006)); ht -= .0006 * step(1.0, 2.0, chip) * gauss(edge, .006)
    rub = step(.0, 1.4, fuzz(RH, PX * 2, 16, 150, 60 + bd)); c = over(c, '#cbb68f', .30 * rub * step(1.9, 1.5, X)); sc = step(1.9, 2.8, fuzz(RH, PX * 2, .8, 34, 70 + bd)); c = over(c, '#7b6547', .4 * sc); ht -= .00025 * sc          # rubbed and scored by loads
    for i, s in enumerate(bars_s):
        d = np.abs(X - s); c = c * (1 - .50 * gauss(d, .017) - .16 * gauss(d, .05))[..., None]; c = over(c, '#54412c', .25 * gauss(d, .035) * step(-.5, 1, fuzz(RH, PX * 2, 6, 12, 33 + i)))
        for e in (-1, 1): q = np.hypot(X - s - e * .0225, Y); c = over(c, '#17110b', step(.0052, .0034, q)); ht -= .0012 * step(.0055, .003, q)
    bent = step(1.95, 2.1, X) * step(TOTAL, TOTAL - .05, X); cr = step(1.2, 2.2, fuzz(RH, PX * 2, 10, 1.3, 44 + bd)) * bent; c = over(c, '#6a5236', .35 * cr); ht -= .0002 * cr; c = c * (1 - .10 * bent)[..., None]
    for half in (0, 1): sl = slice(half * PX, (half + 1) * PX); put((bd * 2 + half) * ROW, 0, c[:, sl], ht[:, sl], TOTAL / PX / 2, BW / RH)
c, ht, X, Y = wood(40, PX, BW, TOTAL, 141, '#a08a66'); run = fuzz(40, PX, .7, 160, 150); c = over(c, '#c9b994', .35 * step(.2, 1.6, run)); c = over(c, '#5f4f3b', .35 * step(.8, 2, -run)); put(6 * ROW, 0, c, ht, TOTAL / PX, BW / 40)                       # the bottom, polished and scored by snow
Y0 = 6 * ROW + 44; c, ht, X, Y = wood(40, 512, .078, .392, 171, '#97805c'); c = over(c, '#5b3f2b', .55 * step(.7, 1.5, fuzz(40, 512, 5, 16, 172))); c = over(c, '#6e6558', .3 * step(.2, 1.4, fuzz(40, 512, 8, 60, 173)))
for bd in (-1, 0, 1): d = np.abs(X - .196 - bd * BOARD); c = c * (1 - .45 * gauss(d, .021))[..., None]
c = c * (.72 + .28 * np.clip(np.cos((np.arange(40) + .5) / 40 * 2 * np.pi - np.pi), -.6, 1))[:, None, None]; ht += .0007 * fuzz(40, 512, 6, 22, 174); put(Y0, 0, c, ht, .392 / 512, .078 / 40)
def twist(h, w, turns, strands, seed, base='#9c8c6b'):
    """Three-strand cord, its strands wound `turns` times along it; round over its width."""
    v = (np.arange(h) + .5) / h; u = (np.arange(w) + .5) / w; U_, V_ = np.meshgrid(u, v); ph = (U_ * turns + V_ * .9) * strands; s = np.abs(np.mod(ph, 1) - .5) * 2; c = np.tile(hexes(base), (h, w, 1)); c = c * (1 + .06 * fuzz(h, w, .6, 3, seed) + .05 * fuzz(h, w, 3, 30, seed + 1))[..., None]; c = over(c, '#3b3020', .72 * step(.62, 1, s)); c = over(c, '#c4b794', .35 * step(.45, 0, s)); return c, .0011 * np.sqrt(np.clip(1 - s ** 2, 0, 1)) + .0001 * fuzz(h, w, .7, 2, seed + 2), V_
c, ht, _ = twist(32, 256, 12, 3, 201); put(Y0, 520, c, ht, .24 / 256, .021 / 32)
c = np.zeros((48, 128, 3)); ht = np.zeros((48, 128))
for i in range(4): cc, hh, v = twist(12, 128, 3.2, 3, 210 + i, ['#93835f', '#9f8f6c', '#998a68', '#8f7f5c'][i]); dome = np.sqrt(np.clip(1 - (v * 2 - 1) ** 2, 0, 1)); c[i * 12:i * 12 + 12] = cc * (.45 + .55 * dome)[..., None]; ht[i * 12:i * 12 + 12] = hh * .6 + .0020 * dome
put(Y0, 784, c, ht, .075 / 128, .034 / 48); Y1 = Y0 + 52
# ---- the light meshes
class Bag:
    def __init__(s): s.V, s.F, s.T, s.n = [], [], [], 0
    def add(s, V, F, uv):                                    # uv: per corner of V, in pixels from the top left
        s.V.append(A(V)); s.T.append(A(uv)); s.F += [tuple(int(i) + s.n for i in f_) for f_ in F]; s.n += len(V)
def grid(rows, cols, flip=False): F = [(i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j) for i in range(rows - 1) for j in range(cols - 1)]; return [f_[::-1] for f_ in F] if flip else F
B = Bag(); L = Bag()
def outward(V, F, C):
    """Turns each face away from the middle line it belongs to."""
    V = A(V); out = []
    for f_ in F: q = V[list(f_)]; n = np.cross(q[1] - q[0], q[2] - q[0]); n = n if np.linalg.norm(n) > 1e-12 else np.cross(q[2] - q[0], q[3 % len(f_)] - q[0]); out.append(f_ if n @ (q.mean(0) - A([C[i] for i in f_]).mean(0)) >= 0 else f_[::-1])
    return out
for bd in range(3):
    x0 = (bd - 1) * BOARD; h = BW / 2; lift = [.0006, -.0002, .0009][bd]; prof = [(-h, .12, 0.), (-h, .62, .035), (-h + .0035, 1., .075), (h - .0035, 1., .925), (h, .62, .965), (h, .12, 1.)]
    i0 = int(np.searchsorted(ARC, HALF)); zc = np.interp(HALF, ARC, PT[:, 0]); P2 = np.insert(PT, i0, [zc, 0, 0, 1], 0); A2 = np.insert(ARC, i0, HALF)
    for half, rg in ((0, range(0, i0 + 1)), (1, range(i0, len(P2)))):
        V, T, C = [], [], []
        for i in rg:
            z, y, nz, ny = P2[i]; sq = .985 if i in (0, len(P2) - 1) else 1.
            for x, t, w in prof: V.append((x0 + x * sq, y + lift + ny * THICK * t, z + nz * THICK * t)); C.append((x0 + x * .5, y + lift, z)); T.append(((A2[i] - half * HALF) / HALF * PX, (bd * 2 + half) * ROW + .5 + w * (RH - 1)))
        F = grid(len(rg), 6); B.add(V, outward(V, F, C), T)
    V, T, C = [], [], []
    for i in range(len(PT)):
        z, y, nz, ny = PT[i]
        for x, w in ((-h, 0), (h, 1)): V.append((x0 + x, y + lift + ny * THICK * .12, z + nz * THICK * .12)); C.append((x0 + x, y + ny * THICK, z + nz * THICK)); T.append((ARC[i] / TOTAL * PX, 6 * ROW + .5 + w * 39))
    B.add(V, outward(V, grid(len(PT), 2), C), T)
    for i, s in ((0, -1), (len(PT) - 1, 1)):                 # its two ends
        z, y, nz, ny = PT[i]; V = [(x0 + sx * h * .985, y + lift + ny * THICK * t, z + nz * THICK * t) for sx, t in ((-1, .12), (1, .12), (1, 1), (-1, 1))]; q = PT[1 if s < 0 else -2]; B.add(V, outward(V, [(0, 1, 2, 3)], [(x0, q[1], q[0])] * 4), [(4, 6 * ROW + 6), (4, 6 * ROW + 34), (10, 6 * ROW + 34), (10, 6 * ROW + 6)])
def bar(y, z, r, seed):
    q = np.random.default_rng(seed); n = 8; xs = np.linspace(-E, E, 5); V, T, C = [], [], []; dy, dz = q.uniform(-.0012, .0012, 5), q.uniform(-.003, .003, 5); turn = q.uniform(0, 6)
    for i, x in enumerate(xs):
        for k in range(n + 1): a = k / n * 2 * np.pi; rr = r * (1.04 - .02 * i) * (.90 if i in (0, 4) else 1); V.append((x, y + dy[i] + np.sin(a) * rr, z + dz[i] + np.cos(a) * rr)); C.append((x, y + dy[i], z + dz[i])); T.append(((x + E) / (2 * E) * 511 + .5, Y0 + .5 + ((a / (2 * np.pi) + .25) % 1.0001) * 39))
    # the seam of the picture runs along its underside
    T = [(u, Y0 + .5 + np.clip((k % (n + 1)) / n, 0, 1) * 39) for k, (u, _) in enumerate(T)]; V = [(x, y + dy[k // (n + 1)] - np.cos((k % (n + 1)) / n * 2 * np.pi) * np.hypot(vy - y - dy[k // (n + 1)], vz - z - dz[k // (n + 1)]), z + dz[k // (n + 1)] + np.sin((k % (n + 1)) / n * 2 * np.pi) * np.hypot(vy - y - dy[k // (n + 1)], vz - z - dz[k // (n + 1)])) for k, (x, vy, vz) in enumerate(V)]
    B.add(V, outward(V, grid(5, n + 1), C), T)
    for i, s in ((0, -1), (4, 1)): idx = [i * (n + 1) + k for k in range(n)]; W_ = [V[j] for j in idx]; F = [tuple(range(n))]; f_ = F[0]; B.add(W_, outward(W_, [f_], [(xs[i] - s * .02, y, z)] * n), [(506 + 3 * np.cos(k), Y0 + 20 + 9 * np.sin(k)) for k in range(n)])
def lash(x, P, t, n, r):
    """Four turns of cord over a bar where it crosses a board: P on the board's top, t along the board, n out of it."""
    a = np.radians([-28, 22, 66, 114, 158, 208]); V, T, C = [], [], []; mid = P + n * r
    for i, q in enumerate(a):
        for w, up in ((-.017, .0006), (-.0125, .0040), (0, .0046), (.0125, .0040), (.017, .0006)):
            d = r + up; p = mid + t * np.cos(q) * d * (1.28 if i in (0, 5) else 1.) + n * max(np.sin(q) * d, -r + .0003); V.append(A([x + w + .0035 * (i / 5 - .5), 0, 0]) + p); C.append(A([x, 0, 0]) + mid - n * .01); T.append((784.5 + i / 5 * 127, Y0 + .5 + (w / .034 + .5) * 47))
    B.add(V, outward(V, grid(6, 5), C), T)
for i, z in enumerate(BARS):
    bar(BY + .0126, z, .0126, i)
    for x in (-BOARD, 0, BOARD): lash(x + R.uniform(-.004, .004), A([0, THICK, z]), A([0, 0, 1.]), A([0, 1., 0]), .0135)
nl = A([0, np.cos(3.75), np.sin(3.75)]); tl = A([0, nl[2], -nl[1]]); bar(TOP, LIP, .0116, 9)
for x in (-BOARD, 0, BOARD): lash(x, A([0, TOP, LIP]) - nl * .0125, tl, nl, .0125)
def cord(bag, P, r, n=5, half=None, step_=.12):
    """A tube along P, its picture's strip used over and over. `half`: which way is up; open underneath."""
    P = A(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; Tn = np.gradient(P, axis=0); Tn /= np.linalg.norm(Tn, axis=1)[:, None]
    for i in range(len(P) - 1):
        u0 = (d[i] % .24) / .24; u1 = u0 + (d[i + 1] - d[i]) / .24
        if u1 > 1: u0, u1 = max(0, 1 - (u1 - u0)), 1.
        V, T, C = [], [], []
        for j, u in ((i, u0), (i + 1, u1)):
            up = half[j] if half is not None else A([0, 1., .01]); s = np.cross(Tn[j], up); s /= np.linalg.norm(s); o = np.cross(s, Tn[j]); k_ = n + 1 if half is None else 4
            for k in range(k_): a = k / n * 2 * np.pi if half is None else np.pi * k / 3; q = s * np.cos(a) + o * (np.sin(a) if half is None else np.sin(a) * 1.05 - .25); V.append(P[j] + q * r); C.append(P[j] - (o * r if half is not None else 0)); T.append((520.5 + u * 255, Y0 + .5 + k / (k_ - 1) * 31))
        bag.add(V, outward(V, grid(2, k_), C), T)
RAIL = E - .012; RY = BY + .0126 * 2 + .0030
for s in (-1, 1):
    P = []
    for i in range(3): z0, z1 = BARS[i], BARS[i + 1]; P += [(s * RAIL, RY - (.006 if 0 < k < 1 else 0) * 1., z0 + (z1 - z0) * k) for k in (0, .34, .67)]
    P = [(s * RAIL, BY + .004, BARS[0] + .012)] + P + [(s * RAIL, RY, BARS[3]), (s * RAIL, BY + .004, BARS[3] - .012)]; cord(B, P, .0036, 4)
    lo, hi_ = A([s * .13, RY, BARS[3]]), A([s * .13, TOP - .004, LIP + .010]); cord(B, [lo + (hi_ - lo) * k for k in (0, .5, 1)], .0036, 5)
# ---- the load: three bundles in hide, tied round, and a line over all of it to the cords along the sides
LAY = [(.02, .62, .172, .122, .27), (-.02, .06, .182, .142, .29), (.01, -.46, .162, .117, .245)]; LB = BY + .026; TIES = [(i, d * l[4]) for i, l in enumerate(LAY) for d in (-.42, .38)]
def bundle(p, i, plain=False):
    x, z, w, h, l = LAY[i]; q = p - A([x, LB + h * .93, z]); ca, sa = np.cos(.06 * (i - 1)), np.sin(.06 * (i - 1)); q = np.stack([q[:, 0] * ca + q[:, 2] * sa, q[:, 1], q[:, 2] * ca - q[:, 0] * sa], 1); u = q / [w, h, l]; k = (np.abs(u) ** 2.7).sum(1) ** (1 / 2.7) + 1e-9; d = (k - 1) * np.linalg.norm(q, axis=1) / k
    d = smax(d, -q[:, 1] - h * .93, .025)
    for j, dz in TIES:
        if j == i: d = d + .0125 * bump(q[:, 2], dz, .017)
    if plain: return d
    th = np.arctan2(q[:, 1], q[:, 0]); e = step(.62, .98, np.abs(u[:, 2])); d = d + .0075 * e * np.sin(th * 9 + 2.4 * smooth_noise(p, 7, i + 3)) * step(1.2, .9, k)
    cinch = sum(bump(q[:, 2], dz, .06) for j, dz in TIES if j == i); d = d + .0036 * cinch * np.sin(th * 15 + 3 * smooth_noise(p, 9, i + 20)); d = d + .0062 * smooth_noise(p * [1, 1, .55], 15, i + 8) + .0022 * smooth_noise(p * [1, 1, .6], 42, i + 9)
    fl = q[:, 0] - [.055, -.05, .045][i] - .018 * np.sin(q[:, 2] * 17 + i) - .010 * smooth_noise(p, 22, i + 30); return d - .0042 * step(-.0025, .0025, fl * [1, -1, 1][i]) * step(.02, .05, q[:, 1])
def load(p): return np.minimum(np.minimum(bundle(p, 0), bundle(p, 1)), bundle(p, 2))
def bare(p): return np.minimum(np.minimum(bundle(p, 0, True), bundle(p, 1, True)), bundle(p, 2, True))
def paint(p, n):
    who = np.stack([bundle(p, i) for i in range(3)], 1).argmin(1); c = np.zeros((len(p), 3)); hair = noise(p * [1, 1, .22], 260, 5); tuft = smooth_noise(p * [1, 1, .4], 38, 2); big = smooth_noise(p, 9, 6)
    for i in range(3):
        m = who == i; base = ['#6a5641', '#5b4938', '#735e47'][i]; c[m] = rgb(base); x, z, w, h, l = LAY[i]; q = p - A([x, LB + h * .93, z]); fl = (q[:, 0] - [.055, -.05, .045][i] - .018 * np.sin(q[:, 2] * 17 + i) - .010 * smooth_noise(p, 22, i + 30)) * [1, -1, 1][i]; c = np.where(m[:, None], lay(c, '#a8937a', .8 * step(-.0070, -.002, fl) * step(.0070, .002, fl) * step(.02, .05, q[:, 1])), c); c = np.where(m[:, None], c * (1 - .40 * step(-.022, -.005, fl) * step(.001, -.004, fl) * step(.02, .05, q[:, 1]))[:, None], c)
    c = c * (1 + .24 * hair + .20 * tuft + .12 * big)[:, None]; c = lay(c, '#94806a', .45 * step(.15, .9, tuft + .5 * hair)); return lay(c, '#33281e', .45 * step(.1, .8, -big))
SC = WK + 'load_hi.npz'; LC = WK + 'load_lo.npz'; again = 'sculpt' in sys.argv
if os.path.exists(SC) and not again: q = np.load(SC); V, F, C = q['V'], q['F'], q['C']
else:
    V, F, N = dense(load, (-.23, LB - .01, -.75), (.23, LB + .31, .93), .0026, 5)
    C = np.concatenate([paint(u, w) for u, w in zip(np.array_split(V, 8), np.array_split(N, 8))]); C = C * np.clip(shade(load, V, N, ((.006, .2), (.02, .28), (.06, .3))), .35, 1)[:, None]; C = C * (1 - .45 * step(.03, 0, V[:, 1] - LB))[:, None]; np.savez(SC, V=V, F=F, C=C); print('INFO load sculpt', len(V), round(time.time() - T0), flush=True)
# ---- in Blender
bpy.ops.wm.read_factory_settings(use_empty=True); D, S = bpy.data, bpy.context.scene; S.render.engine = 'CYCLES'; kit.gpu(); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
src = open(HERE + '/../survivor/5_dress.py').read(); i0 = src.index('def mesh('); exec(src[i0:src.index('low = {}; hi = {}')])
if not os.path.exists(LC) or again:                            # the light bundles, without their undersides, which nobody sees
    o = mesh('t', V, F); reduce(o, 1500, np.where(V[:, 1] < LB + .012, 0., .5), .8); me = o.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = g(v.reshape(-1, 3)); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
    e = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); e /= np.maximum(np.linalg.norm(e, axis=1), 1e-12)[:, None]; t = t[~((e[:, 1] < -.75) & (v[t][:, :, 1].max(1) < LB + .03))]; ids, t = np.unique(t, return_inverse=True); np.savez(LC, V=v[ids], F=t.reshape(-1, 3)); D.objects.remove(o); print('INFO light bundles', t.size // 3, round(time.time() - T0), flush=True)
q = np.load(LC); LV, LF = q['V'].astype(float), q['F']
# ---- the ropes, pulled tight over the light bundles, so they never sink in
from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.spatial import cKDTree
bv = BVHTree.FromPolygons([tuple(q) for q in LV], [tuple(int(i) for i in q) for q in LF]); FAR = .34
def drape(z0, z1, a0, a1, m, lift=.0030):
    n = 81; k = np.linspace(0, 1, n); a = a0 + (a1 - a0) * k; ax = np.stack([k * 0, k * 0 + LB + .085, z0 + (z1 - z0) * k], 1); D_ = np.stack([np.cos(a), np.sin(a), a * 0], 1); need = np.full(n, .10)
    for i in range(n):
        h_ = bv.ray_cast(Vector(ax[i] + D_[i] * FAR), Vector(-D_[i]), FAR)
        if h_[0] is not None: need[i] = max(need[i], FAR - h_[3] + lift)
    r = need.copy()
    for _ in range(400): q = ax + D_ * r[:, None]; mid = (q[:-2] + q[2:]) / 2; r[1:-1] = np.maximum(r[1:-1], ((mid - ax[1:-1]) * D_[1:-1]).sum(1))      # it spans the hollows
    t = np.linspace(0, 1, m); at = lambda x: A([np.interp(t, k, x[:, j]) for j in range(3)]).T; axm, Dm, rm = at(ax), at(D_), np.interp(t, k, r)
    for _ in range(12):                                        # and none of its straight bits cut a corner
        P = axm + Dm * rm[:, None]; ch = A([np.interp(k, t, P[:, j]) for j in range(3)]).T; short = np.maximum(need - ((ch - ax) * D_).sum(1), 0); seg = np.minimum((k * (m - 1)).astype(int), m - 2)
        for s in range(m - 1): w = short[seg == s].max(); rm[s] += w * .5; rm[s + 1] += w * .5
    def bad(rm): P = axm + Dm * rm[:, None]; ch = A([np.interp(k, t, P[:, j]) for j in range(3)]).T; return (need - ((ch - ax) * D_).sum(1)).max() > .0004
    for step_ in (.008, .004, .002, .001):                      # let down again as far as it will go
        for _ in range(4):
            for s in range(m):
                q = rm.copy(); q[s] -= step_
                if not bad(q): rm = q
    return axm + Dm * rm[:, None], Dm
ropes = []
for i, dz in TIES: x, z, w, h, l = LAY[i]; ropes.append(drape(z + dz, z + dz + .008, -.72, np.pi + .72, 14))
for s, z0, z1 in ((1, .86, .36), (-1, .86, .36), (1, .32, -.19), (-1, .32, -.19), (1, -.24, -.70), (-1, -.24, -.70)):
    a0, a1 = (-.40, np.pi + .40) if s > 0 else (np.pi + .40, -.40); P, up = drape(z0, z1, a0, a1, 13, .0062); ropes.append((np.vstack([A([s * RAIL, RY + .002, z0]), P[1:-1], A([-s * RAIL, RY + .002, z1])]), up))
rt = cKDTree(np.vstack([np.vstack([P[i] + (P[i + 1] - P[i]) * t for i in range(len(P) - 1) for t in np.linspace(0, 1, 12)]) for P, _ in ropes])); C = C * (1 - .55 * np.exp(-(np.maximum(rt.query(V)[0] - .006, 0) / .010) ** 2))[:, None]; print('INFO ropes reach', round(max(np.abs(P[:, 0]).max() for P, _ in ropes), 3), round(time.time() - T0), flush=True)
hi = mesh('load_hi', V, F, np.clip(C, 0, 1)); lo = mesh('bundles', LV, LF); charts(lo, 14, 14)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001); bpy.ops.object.mode_set(mode='OBJECT'); uvl = lo.data.uv_layers[0]; uvl.name = 'UVMap'; uvl = lo.data.uv_layers[0]
u = np.empty(len(lo.data.loops) * 2, np.float32); uvl.data.foreach_get('uv', u); u = u.reshape(-1, 3, 2).astype(float); print('INFO laid out', round(time.time() - T0), flush=True)
# ---- each piece at its true size, set in the band below the boards wherever it fits
from scipy.sparse.csgraph import connected_components; from scipy.signal import fftconvolve; from PIL import ImageDraw
own = {}; [own.setdefault(e, []).append(p.index) for p in lo.data.polygons for e in p.edge_keys]; pr = A([own[tuple(sorted(e.vertices))] for e in lo.data.edges if not e.use_seam and len(own.get(tuple(sorted(e.vertices)), ())) == 2]).astype(int); ni, isl = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(len(u), len(u))), False)
ar3 = np.linalg.norm(np.cross(LV[LF[:, 1]] - LV[LF[:, 0]], LV[LF[:, 2]] - LV[LF[:, 0]]), axis=1); e1, e2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; ar2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); pieces = []
for i in range(ni):
    m = isl == i; q = u[m] * np.sqrt(ar3[m].sum() / max(ar2[m].sum(), 1e-12)); w = q.reshape(-1, 2); best = min(np.linspace(0, np.pi / 2, 46)[:-1], key=lambda a: np.prod(np.ptp(w @ A([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]), axis=0))); w = w @ A([[np.cos(best), -np.sin(best)], [np.sin(best), np.cos(best)]]); pieces.append((m, w - w.min(0)))
pieces.sort(key=lambda q: -np.prod(np.ptp(q[1], axis=0))); GW, GH = PX // 4, (PX - Y1) // 4
def fit(k):                                                    # k: pixels a metre
    full = np.zeros((GH, GW)); out = []
    for m, w in pieces:
        for turn in range(4):
            c_, s_ = [(1, 0), (0, 1), (-1, 0), (0, -1)][turn]; v = w @ A([[c_, -s_], [s_, c_]]); v = (v - v.min(0)) * k / 4; W_, H_ = (np.ceil(v.max(0)).astype(int) + 3)
            if W_ > GW or H_ > GH: continue
            im = Image.new('L', (int(W_), int(H_))); dr = ImageDraw.Draw(im); [dr.polygon([tuple(x + 1) for x in t], fill=1, outline=1) for t in v.reshape(-1, 3, 2)]; mk = np.asarray(im).astype(float); mk = np.maximum.reduce([mk, np.roll(mk, 1, 0), np.roll(mk, 1, 1), np.roll(mk, -1, 0), np.roll(mk, -1, 1)])
            hit = fftconvolve(full, mk[::-1, ::-1], 'valid') > .5; y, x = np.nonzero(~hit)
            if len(y): j = np.lexsort((y, x))[0]; full[y[j]:y[j] + H_, x[j]:x[j] + W_] += mk; out.append((m, (v + 1 + [x[j], y[j]]) * 4)); break
        else: return None
    return out
a_, b_ = 150., 1100.
for _ in range(9): k = (a_ + b_) / 2; a_, b_ = (k, b_) if fit(k) else (a_, k)
for m, v in fit(a_): u[m] = v.reshape(-1, 3, 2)
u[..., 0] /= PX; u[..., 1] = 1 - (Y1 + u[..., 1]) / PX; uvl.data.foreach_set('uv', u.astype(np.float32).ravel()); lo.data.update(); print('INFO load pixels a metre', round(a_), 'pieces', ni, round(time.time() - T0), flush=True)
cm = emit('cm'); plain = D.materials.new('plain'); S.view_settings.view_transform = 'Standard'
def bake(kind, data):
    im = D.images.new('m_' + kind, PX, PX, alpha=False, float_buffer=data); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; m = D.materials.new('t'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; S.cycles.samples = 4
    for x, y in ((lo, m), (hi, cm if kind == 'EMIT' else plain)): x.data.materials.clear(); x.data.materials.append(y)
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.010, max_ray_distance=.026, margin=8, normal_space='TANGENT'); a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(PX, PX, 4)[::-1, :, :3].astype(float)
ce, cn = bake('EMIT', False), bake('NORMAL', True); bare_ = ce[Y1:].max(-1) < .004; ce[Y1:][bare_] = np.median(ce[Y1:][~bare_], axis=0); print('INFO baked', round(time.time() - T0), flush=True); col[Y1:] = ce[Y1:]; q = cn[Y1:] * 2 - 1; nrm[Y1:] = np.where(np.linalg.norm(q, axis=-1, keepdims=True) > .5, q, [0, 0, 1.]); D.objects.remove(hi)
for P, up in ropes: cord(L, P, .0042, half=up)
def low(name, bag):
    V = np.vstack(bag.V); T = np.vstack(bag.T); me = D.meshes.new(name); me.from_pydata([tuple(q) for q in b(V)], [], bag.F); me.update(); o = D.objects.new(name, me); S.collection.objects.link(o); l = me.uv_layers.new(name='UVMap'); ix = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', ix); t = T[ix] / PX; t[:, 1] = 1 - t[:, 1]; l.data.foreach_set('uv', t.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); return o
sled, rp = low('sled', B), low('ropes', L)
for o, ang in ((sled, 50), (rp, 80), (lo, 75)):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.00002); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth_by_angle(angle=np.radians(ang))
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
# ---- the pictures
rgb8 = (np.clip(col, 0, 1) * 255 + .5).astype(np.uint8); nn = nrm / np.linalg.norm(nrm, axis=-1, keepdims=True); n5 = nn.reshape(PX // 2, 2, PX // 2, 2, 3).mean((1, 3)); n5 /= np.linalg.norm(n5, axis=-1, keepdims=True); n8 = ((n5 * .5 + .5) * 255 + .5).astype(np.uint8)
Image.fromarray(rgb8).save(OUT + 'sled.webp', quality=80, method=6); Image.fromarray(n8).save(OUT + 'sled_n.webp', quality=80, method=6); Image.fromarray(rgb8).save(WK + 'sled.png'); Image.fromarray(n8).save(WK + 'sled_n.png')
mt = D.materials.new('sled'); mt.use_nodes = True; nt = mt.node_tree; bs = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); ta, tb = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeTexImage'); ta.image = D.images.load(OUT + 'sled.webp'); tb.image = D.images.load(OUT + 'sled_n.webp'); tb.image.colorspace_settings.name = 'Non-Color'; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(ta.outputs[0], bs.inputs['Base Color']); nt.links.new(tb.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal']); bs.inputs['Roughness'].default_value = .8
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); rp.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.join(); lo.name = 'load'; lo.data.name = 'load'
for o in (sled, lo): o.data.materials.clear(); o.data.materials.append(mt)
bpy.ops.object.select_all(action='DESELECT'); sled.select_set(True); lo.select_set(True); bpy.ops.export_scene.gltf(filepath=OUT + 'sled.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_yup=True, export_animations=False); bpy.ops.wm.save_as_mainfile(filepath=WK + 'sled.blend')
print('INFO triangles', {o.name: len(o.data.polygons) for o in (sled, lo)}, {n: os.path.getsize(OUT + n) for n in sorted(os.listdir(OUT))}, round(time.time() - T0)); print('DONE')