"""Sculpts the survivor and the medics' body (../src/art/figure.bin): coat, trousers, boots, gloves, face, hat,
pack and helmet, each shaped as a solid in code, skinned with triangles, cut down, and hung on a skeleton.
Needs numpy, scipy, Pillow, scikit-image and fast-simplification.

    python3 art/figure.py <folder of originals, as for bake.py> [tools]

With `tools` only the tools at the end of the file are made again, and the body stays as it is.

Metres, up is +y, the figure looks toward -z and stands with its arms held out from its sides, which is how the
joints bend best both ways. The axe, hatchet and knife are Poly Haven models (CREDITS.md), cut down and coloured
by their own pictures. The file's layout is at the bottom; ../src/figure.ts reads it.
"""
import json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial.transform import Rotation
from skimage.measure import marching_cubes
import fast_simplification

HERE = os.path.dirname(os.path.abspath(__file__))
A = np.array

# ---- The skeleton: name, parent, where the joint sits. Keep in step with BONES in ../src/figure.ts.
ARM_OUT, FORE_FWD = 0.72, 0.16
SHO, HIPJ = A([0.182, 1.405, 0.012]), A([0.094, 0.925, 0.0])
UPPER, FORE = 0.285, 0.255
def arm_dirs(s):
    u = A([s * np.sin(ARM_OUT), -np.cos(ARM_OUT), 0.0])
    f = A([s * np.sin(ARM_OUT) * np.cos(FORE_FWD), -np.cos(ARM_OUT) * np.cos(FORE_FWD), -np.sin(FORE_FWD)])
    return u, f
def side(s):
    u, f = arm_dirs(s)
    sh = SHO * [s, 1, 1]; el = sh + u * UPPER; wr = el + f * FORE
    return dict(sh=sh, el=el, wr=wr, u=u, f=f, hip=HIPJ * [s, 1, 1], knee=A([s * 0.104, 0.505, -0.012]), ankle=A([s * 0.112, 0.1, 0.02]), ball=A([s * 0.12, 0.03, -0.115]))
L, R = side(-1), side(1)
BONES = [('pelvis', None, A([0, 0.95, 0.0])), ('spine', 'pelvis', A([0, 1.05, 0.0])), ('chest', 'spine', A([0, 1.2, 0.01])), ('neck', 'chest', A([0, 1.475, 0.018])), ('head', 'neck', A([0, 1.55, 0.008])), ('pack', 'chest', A([0, 1.4, 0.13]))]
for n, q in (('L', L), ('R', R)):
    BONES += [('upper' + n, 'chest', q['sh']), ('fore' + n, 'upper' + n, q['el']), ('hand' + n, 'fore' + n, q['wr']), ('thigh' + n, 'pelvis', q['hip']), ('shin' + n, 'thigh' + n, q['knee']), ('foot' + n, 'shin' + n, q['ankle']), ('toe' + n, 'foot' + n, q['ball'])]
B = {b[0]: i for i, b in enumerate(BONES)}
ENDS = {'pelvis': A([0, 1.0, 0]), 'spine': A([0, 1.15, 0]), 'chest': A([0, 1.42, 0.01]), 'neck': A([0, 1.54, 0.01]), 'head': A([0, 1.75, 0])}
for n, q in (('L', L), ('R', R)):
    ENDS.update({'upper' + n: q['el'], 'fore' + n: q['wr'], 'hand' + n: q['wr'] + q['f'] * 0.15, 'thigh' + n: q['knee'], 'shin' + n: q['ankle'], 'foot' + n: q['ball'], 'toe' + n: q['ball'] + A([0, 0, -0.08])})

# ---- What things are made of: the figure's colours are chosen by these numbers in ../src/figure.ts (SLOTS).
SLOTS = ['coat', 'trim', 'trousers', 'boot', 'sole', 'glove', 'skin', 'hair', 'hat', 'band', 'fur', 'canvas', 'lid', 'strap', 'metal', 'roll', 'eye', 'iris', 'lip', 'lens', 'sock', 'shell', 'stripe', 'visor', 'cross', 'lace']
SL = {n: i for i, n in enumerate(SLOTS)}

# ---- Solids: how far a point is outside (below 0: inside). `p` is (n, 3).
def dot(a, b): return (a * b).sum(-1)
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bump(x, at, w): return np.exp(-((x - at) / w) ** 2)
def ball(p, c, r): r = np.broadcast_to(np.asarray(r, float), 3); q = (p - c) / r; k = np.linalg.norm(q, axis=1); return (k - 1) * r.min() if np.ptp(r) == 0 else k * (k - 1) / np.maximum(np.linalg.norm(q / r, axis=1), 1e-6)
def limb(p, a, b, ra, rb):
    ab = b - a; t = np.clip(dot(p - a, ab) / dot(ab, ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)
def path(p, pts, r):
    pts = [A(q, float) for q in pts]
    return np.min([limb(p, a, b, r, r) for a, b in zip(pts, pts[1:])], axis=0)
def box(p, c, h, r=0.01):
    q = np.abs(p - c) - (A(h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def spin(p, c, x=0.0, y=0.0, z=0.0):
    """Points as a thing turned about `c` sees them."""
    q = p - c
    for ang, (i, j) in ((z, (0, 1)), (y, (2, 0)), (x, (1, 2))):
        if ang: cs, sn = np.cos(-ang), np.sin(-ang); a, b = q[:, i] * cs - q[:, j] * sn, q[:, i] * sn + q[:, j] * cs; q = q.copy(); q[:, i], q[:, j] = a, b
    return q + c
def tube(p, rows, sq=2.0):
    """An upright body through rows of (y, half width, half depth, z)."""
    r = A(rows, float); r = r[np.argsort(r[:, 0])]; y = np.clip(p[:, 1], r[0, 0], r[-1, 0])
    w, d, z = (PchipInterpolator(r[:, 0], r[:, k])(y) for k in (1, 2, 3))
    k = (np.abs(p[:, 0] / w) ** sq + np.abs((p[:, 2] - z) / d) ** sq) ** (1 / sq)
    return smax((k - 1) * np.minimum(w, d), np.maximum(r[0, 0] - p[:, 1], p[:, 1] - r[-1, 0]), 0.012)

RNG = np.random.default_rng(7); GRID = RNG.random((32, 32, 32))
def noise(p, f, off=0.0):
    q = (p * f + off) % 32
    return map_coordinates(GRID, q.T, order=1, mode='grid-wrap') * 2 - 1
def smooth_noise(p, f, off=0.0): return (noise(p, f, off) + noise(p, f * 1.9, off + 5) * 0.5) / 1.5
def folds(x, warp): v = np.sin(x + warp); return np.sign(v) * np.abs(v) ** 0.8

def along(p, a, d): return dot(p - a, d)
def around(p, a, d, front):
    """Angle round a limb, 0 at `front`."""
    q = p - a; q = q - dot(q, d)[:, None] * d; f = front - d * front.dot(d); f = f / np.linalg.norm(f); g = np.cross(d, f)
    return np.arctan2(dot(q, g), dot(q, f))

TORSO = [(0.735, 0.222, 0.172, 0.014), (0.8, 0.212, 0.163, 0.011), (0.93, 0.196, 0.152, 0.006), (1.04, 0.17, 0.132, 0.002), (1.17, 0.18, 0.137, 0.002), (1.29, 0.192, 0.14, 0.008), (1.37, 0.165, 0.122, 0.014), (1.43, 0.112, 0.1, 0.018), (1.49, 0.082, 0.086, 0.014), (1.525, 0.078, 0.082, 0.008)]
def coat(p, detail=True):
    m = p * A([1, 1, 1.0]); d = tube(m, TORSO, 2.25)
    for q in (L, R):
        s = 1 if q is R else -1; t = along(p, q['sh'], q['u']); f = along(p, q['el'], q['f'])
        sl = smin(limb(p, q['sh'] - q['u'] * 0.01, q['el'], 0.076, 0.06), limb(p, q['el'], q['wr'] - q['f'] * 0.012, 0.06, 0.052), 0.03)
        if detail:
            g = around(p, q['sh'], q['u'], A([0, 0, -1.0]))
            w = noise(p, 14, s * 3) * 1.7
            near = bump(t, UPPER, 0.075) * step(-0.05, 0.03, UPPER + 0.09 - t) + bump(f, 0.02, 0.07)
            sl += 0.0036 * near * folds(np.where(t < UPPER, t, UPPER + f) * 118 + np.cos(g) * 1.3, w)        # rings where the elbow bends
            sl += 0.004 * bump(t, 0.13, 0.08) * folds(t * 62 + g, w)                                     # a slow twist down the upper arm
            sl += 0.0032 * bump(f, FORE - 0.05, 0.045) * folds(f * 150 + np.cos(g * 2) * 0.8, w)               # bunched above the cuff
            sl += 0.004 * bump(t, 0.035, 0.007)                                                                # the seam that sets the sleeve in
        d = smin(d, sl, 0.052)
    if detail:
        x, y, z = p.T; front, back = step(0.02, -0.05, z), step(-0.02, 0.05, z); body = step(0.24, 0.17, np.abs(x)) * step(1.5, 1.42, y)
        w = noise(p, 9) * 1.8
        d += 0.0048 * body * bump(y, 1.035, 0.055) * folds(y * 105 + np.abs(x) * 9, w)                         # drawn in at the waist
        d += 0.0042 * body * step(1.0, 0.92, y) * folds(np.arctan2(x, -z) * 11, w + y * 7)                     # the skirt hangs in soft pleats
        d += 0.0046 * body * bump(y, 1.27, 0.09) * bump(np.abs(x), 0.15, 0.05) * folds(y * 60 - np.abs(x) * 85, w)  # drags from the armpits
        d += 0.0028 * smooth_noise(p, 11, 3)
        flap = step(0.031, 0.026, np.abs(x - 0.006)) * front * step(0.75, 0.765, y) * step(1.47, 1.45, y)
        d -= 0.0062 * flap - 0.0025 * bump(np.abs(x - 0.006), 0.022, 0.0022) * front                           # storm flap and its stitching
        for s in (-1, 1):
            for cx, cy, hw, hh in ((0.105, 0.86, 0.058, 0.066), (0.098, 1.285, 0.043, 0.047)):
                u, v = np.abs(x - s * cx) - hw, y - cy
                pk = step(0.004, -0.004, np.maximum(u, np.abs(v) - hh)) * front; lid = step(0.004, -0.004, np.maximum(u - 0.003, np.abs(v - hh + 0.012) - 0.018)) * front
                d -= 0.0066 * pk + 0.0045 * lid
        d += 0.003 * bump(y, 1.352 + 0.02 * np.abs(x), 0.0035) * body - 0.003 * bump(y, 0.752, 0.01) * body    # yoke seam, hem
    return np.maximum(d, p[:, 1] - 1.495)
def hood(p):
    x, y, z = p.T
    d = ball(p, A([0, 1.458, 0.098]), [0.132, 0.062, 0.062]); d = smin(d, ball(p, A([0, 1.405, 0.12]), [0.09, 0.075, 0.035]), 0.04)
    col = tube(p, [(1.43, 0.104, 0.102, 0.022), (1.5, 0.096, 0.1, 0.012), (1.545, 0.098, 0.102, 0.006)], 2.1)
    d = smin(d, col, 0.035)
    d = smax(d, -tube(p, [(1.47, 0.07, 0.074, 0.012), (1.58, 0.08, 0.086, 0.002)], 2), 0.01)
    return d + 0.0042 * folds(y * 95 + np.abs(x) * 24, noise(p, 12) * 1.8) * step(1.55, 1.5, y) + 0.002 * smooth_noise(p, 16)
def ruff(p):
    a = np.arctan2(p[:, 0], -(p[:, 2] - 0.02)); r = np.hypot(p[:, 0] / 0.112, (p[:, 2] - 0.02) / 0.122); y0 = 1.525 + 0.012 * np.cos(a) * -1 + 0.004
    d = np.hypot((r - 1) * 0.116, p[:, 1] - y0) - 0.024
    return d + 0.007 * noise(p, 62) + 0.004 * noise(p, 120)
def neck(p): return limb(p, A([0, 1.42, 0.03]), A([0, 1.58, 0.012]), 0.056, 0.053)

def trousers(p, detail=True):
    d = tube(p, [(0.84, 0.178, 0.128, 0.004), (0.95, 0.172, 0.126, 0.002), (1.04, 0.158, 0.12, 0.0)], 2.2)
    for q in (L, R):
        s = 1 if q is R else -1; k0 = q['knee']; up = (k0 - q['hip']) / np.linalg.norm(k0 - q['hip']); dn = (q['ankle'] - k0) / np.linalg.norm(q['ankle'] - k0)
        top = q['hip'] + A([0, 0.0, 0.004]); g = smin(limb(p, top, k0, 0.092, 0.066), limb(p, k0, k0 + dn * 0.17, 0.066, 0.07), 0.03)
        if detail:
            t = along(p, q['hip'], up); f = along(p, k0, dn); a = around(p, k0, dn, A([0, 0, -1.0])); w = noise(p, 13, s * 7) * 1.7; back = 0.6 - 0.4 * np.cos(a); run = 0.925 - p[:, 1]
            g += 0.0058 * bump(run, 0.43, 0.075) * back * folds(run * 95 + np.cos(a) * 1.5, w)   # behind the knee
            g += 0.0046 * bump(t, 0.07, 0.08) * folds(t * 70 - a * s, w) + 0.0036 * bump(t, 0.26, 0.1) * folds(t * 36 + a, w)
            g += 0.005 * bump(f, 0.155, 0.045) * folds(f * 125 + np.cos(a * 3) * 0.5, w)                                                             # bloused into the boot
            g -= 0.004 * step(0.005, -0.005, np.maximum(np.abs(run - 0.42) - 0.075, np.abs(a) * 0.066 - 0.05))                                         # knee patch
            g += 0.002 * smooth_noise(p, 13, 2)
        d = smin(d, g, 0.03)
    return np.maximum(d + 0.012 * step(0.68, 0.76, p[:, 1]), 0.33 - p[:, 1])
def shoe(p, q, grow=0.0):
    """One boot's outline, toe to heel."""
    s = np.sign(q['ankle'][0]); c = q['ankle']; o = p - A([c[0], 0, c[2]]); o = np.stack([o[:, 0] * np.cos(0.1 * s) + o[:, 2] * np.sin(0.1 * s) * 1, o[:, 1], o[:, 2] * np.cos(0.1) - o[:, 0] * np.sin(0.1 * s) * 1], 1)
    z = o[:, 2]; w = PchipInterpolator([-0.215, -0.19, -0.14, -0.08, 0.0, 0.05, 0.078], [0.012, 0.036, 0.05, 0.051, 0.04, 0.038, 0.02])(np.clip(z, -0.215, 0.078)) + grow
    return o, np.maximum(np.abs(o[:, 0] - s * 0.006 * step(0, -0.15, z)) - w, np.maximum(-0.215 - grow - z, z - 0.078 - grow)), s
def boot(p, detail=True):
    out = []
    for q in (L, R):
        o, outline, s = shoe(p, q); z = o[:, 2]; y = o[:, 1]
        top = PchipInterpolator([-0.215, -0.19, -0.13, -0.075, -0.03, 0.078], [0.05, 0.072, 0.082, 0.105, 0.16, 0.16])(np.clip(z, -0.215, 0.078))
        foot = smax(smax(outline, y - top, 0.05), 0.022 - y, 0.01)
        a, k = q['ankle'], q['knee']; dn = (k - a) / np.linalg.norm(k - a); c = a + dn * 0.02
        d = smin(foot, np.maximum(limb(p, c, a + dn * 0.245, 0.053, 0.064), along(p, a, dn) - 0.243), 0.035)
        if detail:
            t = along(p, a, dn); g = around(p, a, dn, A([0, 0, -1.0])); w = noise(p, 16, s) * 1.6
            d += 0.0036 * bump(t, 0.045, 0.045) * folds(t * 170 + np.cos(g) * 2.5, w) + 0.0022 * bump(z, -0.1, 0.03) * (y > 0.05) * folds(z * 190, w)
            d -= 0.0035 * bump(t, 0.232, 0.011) - 0.0022 * bump(np.abs(y - 0.06 + z * 0.05), 0, 0.0025) * step(0.02, -0.02, t - 0.02)
            tongue = step(0.02, 0.016, np.abs(o[:, 0] - s * 0.004)) * step(0.01, -0.01, z + 0.0) * (y > 0.09); d += 0.004 * tongue
        out.append(d)
    return np.minimum(*out)
def sole(p):
    out = []
    for q in (L, R):
        o, outline, s = shoe(p, q, 0.006); y, z = o[:, 1], o[:, 2]
        lift = 0.012 * step(-0.13, -0.22, z); arch = 0.008 * bump(z, -0.012, 0.022)
        d = smax(smax(outline, y - 0.03 - lift * 0.6, 0.006), lift + arch - y, 0.003)
        out.append(d)
    return np.minimum(*out)
def sock(p):
    out = []
    for q in (L, R):
        a, k = q['ankle'], q['knee']; dn = (k - a) / np.linalg.norm(k - a); t = along(p, a, dn); g = around(p, a, dn, A([0, 0, -1.0]))
        out.append(np.hypot(np.linalg.norm(p - a - t[:, None] * dn, axis=1) - 0.063, (t - 0.25) * 0.75) - 0.0135 + 0.003 * noise(p, 60))
    return np.minimum(*out)
def laces(p):
    out = []
    for q in (L, R):
        a, k = q['ankle'], q['knee']; dn = (k - a) / np.linalg.norm(k - a); s = np.sign(a[0]); X = A([1.0, 0, 0]); F = A([0, 0, -1.0])
        r = lambda t, u: a + dn * t + X * (u + s * 0.004) + F * (np.sqrt(max(0.0, 0.06 ** 2 - u * u)) + 0.001 + max(0, 0.05 - t) * 0.55)
        for t in (0.035, 0.07, 0.105, 0.14, 0.175, 0.21): out += [limb(p, r(t, -0.021), r(t + 0.024, 0.021), 0.003, 0.003), limb(p, r(t, 0.021), r(t + 0.024, -0.021), 0.003, 0.003)]
    return np.min(out, axis=0)

def hand_frame(q):
    """Down the arm, toward the body (the palm), and forward."""
    f = q['f']; s = np.sign(q['sh'][0]); fwd = A([0, 0, -1.0]) - f * f.dot(A([0, 0, -1.0])); fwd /= np.linalg.norm(fwd); inn = np.cross(f, fwd) * -s
    if inn[0] * s > 0: inn = -inn
    return f, inn, fwd
GRIP = (0.088, 0.03)   # where a handle runs through the fist: down from the wrist, and toward the palm
def glove(p, detail=True):
    out = []
    for q in (L, R):
        f, inn, fwd = hand_frame(q); w = q['wr']; o = np.stack([dot(p - w, inn), dot(p - w, f), dot(p - w, fwd)], 1)   # x toward the palm, y down, z forward
        d = smin(ball(o, A([-0.004, 0.05, 0.0]), [0.023, 0.052, 0.043]), limb(o, A([0, -0.015, 0]), A([0, 0.02, 0]), 0.034, 0.03), 0.02)
        gx, gy = GRIP[1], GRIP[0]
        for i, z in enumerate((0.031, 0.0105, -0.0105, -0.03)):
            r = 0.0128 if i < 3 else 0.0112; R0 = 0.0245
            pts = [A([gx + np.cos(a) * R0 * 1.02, gy + np.sin(a) * R0, z * (1.05 - 0.06 * k)]) for k, a in enumerate(np.linspace(np.pi * 1.02, -0.38, 7))]
            d = smin(d, path(o, pts, r), 0.007)
        d = smin(d, path(o, [A([0.0, 0.022, 0.03]), A([0.022, 0.05, 0.05]), A([0.05, 0.068, 0.036]), A([0.062, 0.078, 0.014])], 0.0135), 0.011)
        cuff = np.maximum(limb(o, A([0, -0.055, 0]), A([0, 0.012, 0]), 0.053, 0.039), np.abs(o[:, 1] + 0.024) - 0.034); d = smin(d, cuff, 0.008)
        if detail: d += 0.002 * bump(o[:, 1], 0.012, 0.012) * folds(o[:, 1] * 520, noise(o, 30) * 1.4) + 0.0016 * bump(o[:, 1], 0.004, 0.0035) + 0.0011 * smooth_noise(o, 45)
        out.append(d)
    return np.minimum(*out)

HY = 1.55   # the head's own zero: chin about +0.0, crown about +0.235
def face(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; ax = np.abs(x); m = np.stack([ax, y, z], 1)
    d = ball(o, A([0, 0.128, 0.016]), [0.0775, 0.1, 0.096])                                        # skull
    d = smin(d, ball(o, A([0, 0.062, -0.03]), [0.0585, 0.074, 0.06]), 0.035)                       # the front of the face
    d = smin(d, ball(o, A([0, 0.006, -0.062]), [0.024, 0.018, 0.02]), 0.03)                        # chin
    d = smin(d, limb(m, A([0.054, 0.045, 0.012]), A([0.026, 0.004, -0.05]), 0.014, 0.012), 0.03)   # jaw
    d = smin(d, ball(m, A([0.045, 0.072, -0.058]), [0.02, 0.016, 0.017]), 0.024)                   # cheekbones
    d = smin(d, limb(m, A([0.012, 0.122, -0.08]), A([0.045, 0.121, -0.062]), 0.0085, 0.008), 0.014) # brow
    d = smax(d, -ball(m, A([0.031, 0.101, -0.093]), [0.0175, 0.0115, 0.0135]), 0.012)              # sockets
    d = smin(d, ball(m, A([0.031, 0.1005, -0.0715]), [0.0155, 0.0135, 0.0125]), 0.003)             # lids over the eye
    nose = smin(limb(o, A([0, 0.108, -0.084]), A([0, 0.07, -0.108]), 0.0075, 0.0105), ball(m, A([0.0105, 0.0655, -0.093]), [0.0075, 0.0065, 0.0095]), 0.008)
    d = smin(d, nose, 0.012)
    d = smin(d, ball(o, A([0, 0.04, -0.079]), [0.021, 0.013, 0.0125]), 0.014)                      # round the mouth
    d += 0.0024 * bump(y, 0.0395, 0.0028) * bump(x, 0, 0.022) * (z < 0)
    d += 0.0022 * bump(ax, 0.03 + (0.066 - y) * 0.35, 0.005) * bump(y, 0.05, 0.016) * (z < 0)      # from the nose to the mouth's corner
    ear = smax(ball(spin(m, A([0.081, 0.09, 0.016]), x=-0.18, y=0.35), A([0.081, 0.09, 0.016]), [0.0085, 0.031, 0.019]), -ball(m, A([0.09, 0.092, 0.012]), [0.007, 0.019, 0.01]), 0.005)
    return smin(d, ear, 0.006)
def eye(p): m = np.abs(p[:, 0:1]); m = np.concatenate([m, p[:, 1:]], 1); return np.maximum(ball(m, A([0.031, HY + 0.1, -0.0745]), 0.0118), -(ball(m, A([0.031, HY + 0.1, -0.0905]), [0.0118, 0.0058, 0.02])) * -1)
def iris(p): m = np.concatenate([np.abs(p[:, 0:1]), p[:, 1:]], 1); return np.maximum(ball(m, A([0.0305, HY + 0.1, -0.0752]), 0.0116), np.hypot(m[:, 0] - 0.0305, m[:, 1] - HY - 0.1005) - 0.0046)
def lips(p):
    o = p - A([0, HY, 0.0]); x = o[:, 0]; q = np.stack([x, o[:, 1], o[:, 2] - 0.35 * np.abs(x)], 1)
    return np.minimum(limb(q, A([-0.017, 0.0425, -0.0885]), A([0.017, 0.0425, -0.0885]), 0.0036, 0.0036), limb(q, A([-0.014, 0.0355, -0.0885]), A([0.014, 0.0355, -0.0885]), 0.0044, 0.0044))
def hair(p):
    """Brows, the hair below the hat, sideburns and a short beard with a moustache."""
    o = p - A([0, HY, 0.0]); x, y, z = o.T; ax = np.abs(x); m = np.stack([ax, y, z], 1); f = face(p)
    edge = 0.052 + 0.06 * step(0.034, 0.07, ax)                                                      # how high the beard grows on the cheek
    beard = smax(smax(f - 0.0085 - 0.009 * step(0.03, -0.02, y), y - edge, 0.012), z - 0.022, 0.012)
    beard = smin(beard, ball(o, A([0, -0.012, -0.052]), [0.034, 0.026, 0.026]), 0.022)
    lip = np.maximum(ball(np.stack([x, y - 0.0385 + 5 * 0, z], 1), A([0, 0, -0.092]), [0.021, 0.0085, 0.028]), 0)
    beard = smax(beard, -ball(o, A([0, 0.0385, -0.095]), [0.02, 0.0088, 0.022]), 0.004)
    tash = limb(m, A([0.004, 0.0515, -0.0935]), A([0.027, 0.037, -0.081]), 0.0062, 0.0045); beard = smin(beard, tash, 0.005)
    back = smax(smax(f - 0.0125, -z + 0.018 + 0.02 * step(0.1, 0.13, y), 0.01), np.maximum(y - 0.15, 0.024 - y), 0.012)
    brow = limb(m, A([0.014, 0.1235, -0.0895]), A([0.046, 0.1265, -0.0715]), 0.0042, 0.0028)
    d = np.minimum(np.minimum(beard, back), brow)
    s = p * A([1, 0.3, 1]); return d + 0.0022 * noise(s, 230) + 0.0016 * noise(s, 120)
def hat(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; q = spin(o, A([0, 0.16, 0.012]), x=-0.13)
    a = np.arctan2(q[:, 0], -(q[:, 2] - 0.012)); d = ball(q, A([0, 0.155, 0.014]), [0.0945, 0.112, 0.112])
    d = np.maximum(d, 0.135 - q[:, 1]); d += 0.0028 * folds(q[:, 1] * 120, noise(p, 16) * 2.2) * bump(q[:, 1], 0.235, 0.03)
    return d + 0.0014 * smooth_noise(p, 26)
def band(p):
    o = p - A([0, HY, 0.0]); q = spin(o, A([0, 0.16, 0.012]), x=-0.13); a = np.arctan2(q[:, 0], -(q[:, 2] - 0.012))
    r = np.hypot(q[:, 0] / 0.0945, (q[:, 2] - 0.013) / 0.112); d = smax(np.abs((r - 1) * 0.1 - 0.0028) - 0.0065, np.abs(q[:, 1] - 0.153) - 0.031, 0.008)
    return d + 0.0012 * smooth_noise(p, 40)
def pom(p): return ball(p, A([0, HY + 0.28, 0.036]), 0.03) + 0.007 * noise(p, 90) + 0.004 * noise(p, 170)
def headlamp(p):
    o = p - A([0, HY, 0.0]); q = spin(o, A([0, 0.16, 0.012]), x=-0.13); r = np.hypot(q[:, 0] / 0.0945, (q[:, 2] - 0.013) / 0.112)
    st = np.maximum(np.abs((r - 1) * 0.1 - 0.0125) - 0.003, np.abs(q[:, 1] - 0.163) - 0.0105)
    return np.minimum(st, smax(box(q, A([0, 0.163, -0.125]), [0.025, 0.0165, 0.013], 0.006), -ball(q, A([0, 0.163, -0.1405]), [0.0125, 0.0125, 0.006]), 0.002))
def lens(p): q = spin(p - A([0, HY, 0.0]), A([0, 0.16, 0.012]), x=-0.13); return ball(q, A([0, 0.163, -0.1335]), [0.0115, 0.0115, 0.0055])

def on(f, p, out, half, region):
    """A strap laid over something else, following its shape."""
    return np.maximum(np.abs(f - out) - half, region)
def harness(p):
    c = np.minimum(coat(p, False), hood(p) + 0.004); x, y, z = p.T; ax = np.abs(x); w = 0.02
    fr = np.maximum(np.abs(ax - (0.098 + 0.025 * step(1.25, 1.42, y) - 0.0 * y)) - w, z - 0.03)     # down the front from the shoulders
    fr = np.maximum(fr, 1.13 - y)
    lo = np.maximum(np.abs(y - (1.135 - 0.9 * (ax - 0.1) * 0.35 - (z + 0.1) * 0.5)) - 0.013, np.maximum(-z - 0.16, 0.085 - ax))   # then back under the arms
    lo = np.maximum(lo, np.maximum(z - 0.17, ax - 0.215))
    d = on(c, p, 0.006, 0.0085, np.minimum(np.maximum(fr, ax - 0.2), lo))
    d = np.minimum(d, on(c, p, 0.004, 0.0075, np.maximum(np.maximum(np.abs(y - 1.262) - 0.009, ax - 0.09), z + 0.02)))                # across the chest
    return np.minimum(d, on(c, p, 0.0055, 0.009, np.abs(y - 1.03 - 0.02 * step(-0.1, 0.12, z)) - 0.021))                             # round the hips
def buckles(p): return np.minimum(np.minimum(box(p, A([0, 1.03, -0.148]), [0.024, 0.02, 0.0065], 0.005), box(p, A([0, 1.262, -0.156]), [0.013, 0.0115, 0.005], 0.004)), np.minimum.reduce([box(p, A([s * 0.07, y, z]), [0.013, 0.01, 0.005], 0.003) for s in (-1, 1) for y, z in ((1.255, 0.39), (1.09, 0.4))]))
PZ = 0.262
def pack(p):
    x, y, z = p.T; w = noise(p, 12, 4) * 1.6
    rows = [(1.0, 0.118, 0.075, PZ - 0.012), (1.05, 0.15, 0.1, PZ), (1.2, 0.158, 0.11, PZ + 0.004), (1.36, 0.153, 0.104, PZ), (1.44, 0.135, 0.092, PZ - 0.004), (1.47, 0.11, 0.075, PZ - 0.004)]
    d = tube(p, rows, 3.6)
    d += 0.0056 * bump(y, 1.42, 0.035) * folds(np.arctan2(x, z - PZ) * 13, w) + 0.0045 * bump(y, 1.07, 0.05) * folds(y * 80 + np.abs(x) * 22, w) + 0.0036 * smooth_noise(p, 9, 8)
    pk = smax(box(p, A([0, 1.13, PZ + 0.112]), [0.1, 0.082, 0.034], 0.024), -1 * (0 * x + 1), 0.01) + 0.003 * folds(y * 90, w) * bump(y, 1.075, 0.03)
    d = smin(d, pk, 0.009); d = smin(d, box(p, A([0, 1.196, PZ + 0.118]), [0.104, 0.024, 0.036], 0.014), 0.004)
    for s in (-1, 1):
        d = smin(d, box(p, A([s * 0.165, 1.13, PZ + 0.0]), [0.03, 0.085, 0.056], 0.024) + 0.003 * folds(y * 85, w) * bump(y, 1.08, 0.04), 0.008)
        d = smin(d, box(p, A([s * 0.167, 1.2, PZ + 0.0]), [0.032, 0.02, 0.059], 0.012), 0.004)
    return d
def lid(p):
    x, y, z = p.T; w = noise(p, 12, 9) * 1.5; q = spin(p, A([0, 1.47, PZ]), x=0.06)
    d = box(q, A([0, 1.476, PZ + 0.002]), [0.151, 0.041, 0.11], 0.034)
    return d + 0.004 * smooth_noise(p, 14, 3) + 0.003 * folds(np.arctan2(x, z - PZ) * 12, w) * bump(y, 1.447, 0.014)
def pack_straps(p):
    x, y, z = p.T; c = np.minimum(pack(p), lid(p)); ax = np.abs(x)
    d = on(c, p, 0.0015, 0.005, np.maximum(np.maximum(np.abs(ax - 0.07) - 0.0115, PZ - z), np.maximum(1.045 - y, y - 1.53)))
    for s in (-1, 1): d = np.minimum(d, np.maximum(np.abs(np.hypot(y - 1.558, z - PZ) - 0.077) - 0.004, np.abs(x - s * 0.105) - 0.0125))
    return np.minimum(d, path(p, [A([-0.03, 1.5, PZ - 0.105]), A([-0.024, 1.525, PZ - 0.13]), A([0.024, 1.525, PZ - 0.13]), A([0.03, 1.5, PZ - 0.105])], 0.007))
def bedroll(p):
    q = p - A([0, 1.558, PZ]); r = np.hypot(q[:, 1], q[:, 2]); a = np.arctan2(q[:, 1], q[:, 2]); ax = np.abs(q[:, 0])
    d = r - 0.071 - 0.003 * np.cos(ax * 60) + 0.007 * bump(ax, 0.105, 0.02) + 0.003 * smooth_noise(p, 16) + 0.0025 * folds(ax * 120, noise(p, 14) * 2) * step(0.13, 0.19, ax)
    spiral = np.abs(((r / 0.0165 - a / (2 * np.pi)) % 1) - 0.5) * 0.0165
    return smax(d, ax - 0.212 + 0.012 * step(0.0045, 0.0015, spiral), 0.008)

def helmet(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; d = ball(o, A([0, 0.135, 0.018]), [0.112, 0.138, 0.138]); lo = 0.088 + 0.045 * step(0.0, -0.07, z)
    d = smax(np.abs(d + 0.006) - 0.007, lo - y, 0.006); brim = smax(ball(o, A([0, 0.128, -0.075]), [0.095, 0.011, 0.085]), z + 0.09 + 0.0, 0.005)
    return smin(d, brim, 0.006) + 0.0035 * bump(np.abs(x), 0.045, 0.004) * (y > 0.17)
def stripe(p): o = p - A([0, HY, 0.0]); x, y, z = o.T; d = ball(o, A([0, 0.135, 0.018]), [0.112, 0.138, 0.138]); return np.maximum(np.abs(d - 0.0015) - 0.0022, np.maximum(np.abs(x) - 0.019, 0.15 - y))
def visor(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; r = np.hypot(x / 0.086, (z - 0.01) / 0.108)
    return smax(np.abs((r - 1) * 0.092) - 0.005, smax(np.abs(y - 0.1) - 0.021, z + 0.035, 0.006), 0.006)
def chin(p):
    f = face(p); o = p - A([0, HY, 0.0]); return np.maximum(np.abs(f - 0.002) - 0.0028, np.maximum(np.abs(o[:, 2] - 0.0 + 0.25 * (o[:, 1] - 0.05)) - 0.008, o[:, 1] - 0.1))
def cross(p):
    c = coat(p, False); x, y, z = p.T; k = np.minimum(np.maximum(np.abs(x) - 0.028, np.abs(y - 1.27) - 0.085), np.maximum(np.abs(x) - 0.085, np.abs(y - 1.27) - 0.028))
    k2 = np.minimum(np.maximum(np.abs(x - 0.098) - 0.0085, np.abs(y - 1.345) - 0.026), np.maximum(np.abs(x - 0.098) - 0.026, np.abs(y - 1.345) - 0.0085))
    return np.maximum(np.abs(c - 0.003) - 0.004, np.where(z > 0, k, k2))
def tape(p):
    c = coat(p, False); y = p[:, 1]; d = np.maximum(np.abs(c - 0.0025) - 0.004, np.abs(y - 1.1) - 0.017)
    d = np.where(np.abs(p[:, 0]) < 0.25, d, 1.0)
    for q in (L, R): d = np.minimum(d, np.maximum(np.abs(c - 0.003) - 0.004, np.maximum(np.abs(along(p, q['sh'], q['u']) - 0.17) - 0.017, 0.21 - np.abs(p[:, 0]))))
    return d

# ---- Parts: solid, slot, box, cell size, triangles kept, bones, who wears it (1 you, 2 medic, 3 both).
ARMS = ['upperL', 'foreL', 'upperR', 'foreR']; HANDS = ['foreL', 'handL', 'foreR', 'handR']; LEGS = ['thighL', 'shinL', 'thighR', 'shinR']; FEET = ['shinL', 'footL', 'toeL', 'shinR', 'footR', 'toeR']; HEAD = ['head']
def hb(a, b): return (A(a) + [0, HY, 0], A(b) + [0, HY, 0])
hx = max(abs(R['wr'][0]) + 0.17, 0.5); hy0 = R['wr'][1] - 0.2
PARTS = [
    ('coat', coat, 'coat', ((-0.62, 0.71, -0.24), (0.62, 1.55, 0.24)), 0.0052, 3700, ['pelvis', 'spine', 'chest', 'neck', 'thighL', 'thighR'] + ARMS, 3),
    ('hood', hood, 'coat', ((-0.18, 1.3, -0.16), (0.18, 1.58, 0.21)), 0.0045, 620, ['chest', 'neck'], 3),
    ('ruff', ruff, 'fur', ((-0.17, 1.47, -0.17), (0.17, 1.59, 0.19)), 0.004, 620, ['chest', 'neck'], 3),
    ('neck', neck, 'skin', ((-0.07, 1.36, -0.05), (0.07, 1.65, 0.1)), 0.006, 60, ['neck', 'head'], 3),
    ('trousers', trousers, 'trousers', ((-0.22, 0.32, -0.16), (0.22, 1.06, 0.16)), 0.005, 1700, ['pelvis'] + LEGS, 3),
    ('boot', boot, 'boot', ((-0.24, 0.0, -0.24), (0.24, 0.37, 0.14)), 0.004, 1300, FEET, 3),
    ('sole', sole, 'sole', ((-0.24, -0.01, -0.24), (0.24, 0.06, 0.14)), 0.0035, 420, ['footL', 'toeL', 'footR', 'toeR'], 3),
    ('sock', sock, 'sock', ((-0.21, 0.3, -0.1), (0.21, 0.39, 0.11)), 0.0035, 280, ['shinL', 'shinR'], 3),
    ('laces', laces, 'lace', ((-0.21, 0.11, -0.14), (0.21, 0.36, 0.03)), 0.0022, 420, ['shinL', 'footL', 'shinR', 'footR'], 3),
    ('glove', glove, 'glove', ((-hx, hy0, -0.19), (hx, R['wr'][1] + 0.1, 0.05)), 0.0032, 1500, HANDS, 3),
    ('face', face, 'skin', hb((-0.105, -0.03, -0.13), (0.105, 0.24, 0.125)), 0.0024, 1500, HEAD, 3),
    ('eye', eye, 'eye', hb((-0.05, 0.08, -0.1), (0.05, 0.12, -0.05)), 0.0012, 60, HEAD, 3),
    ('iris', iris, 'iris', hb((-0.05, 0.08, -0.1), (0.05, 0.12, -0.05)), 0.0009, 50, HEAD, 3),
    ('lips', lips, 'lip', hb((-0.03, 0.02, -0.11), (0.03, 0.055, -0.07)), 0.0015, 70, HEAD, 3),
    ('hair', hair, 'hair', hb((-0.12, -0.06, -0.14), (0.12, 0.17, 0.14)), 0.0024, 1100, HEAD, 1),
    ('hat', hat, 'hat', hb((-0.12, 0.1, -0.15), (0.12, 0.3, 0.17)), 0.003, 700, HEAD, 1),
    ('band', band, 'band', hb((-0.13, 0.08, -0.16), (0.13, 0.23, 0.17)), 0.0026, 800, HEAD, 1),
    ('pom', pom, 'fur', hb((-0.05, 0.23, -0.02), (0.05, 0.33, 0.09)), 0.003, 240, HEAD, 1),
    ('headlamp', headlamp, 'strap', hb((-0.13, 0.1, -0.17), (0.13, 0.22, 0.17)), 0.0024, 420, HEAD, 1),
    ('lens', lens, 'lens', hb((-0.03, 0.12, -0.17), (0.03, 0.21, -0.1)), 0.0016, 50, HEAD, 1),
    ('harness', harness, 'strap', ((-0.24, 0.97, -0.21), (0.24, 1.56, 0.2)), 0.0032, 1300, ['spine', 'chest'], 1),
    ('buckles', buckles, 'metal', ((-0.1, 1.0, -0.17), (0.1, 1.28, 0.42)), 0.0025, 200, ['spine', 'chest', 'pack'], 1),
    ('pack', pack, 'canvas', ((-0.22, 0.98, 0.1), (0.22, 1.5, 0.44)), 0.005, 1300, ['pack'], 1),
    ('lid', lid, 'lid', ((-0.18, 1.41, 0.12), (0.18, 1.55, 0.4)), 0.005, 420, ['pack'], 1),
    ('packstraps', pack_straps, 'strap', ((-0.14, 1.03, 0.12), (0.14, 1.66, 0.44)), 0.003, 620, ['pack'], 1),
    ('bedroll', bedroll, 'roll', ((-0.23, 1.46, 0.16), (0.23, 1.65, 0.36)), 0.0038, 900, ['pack'], 1),
    ('helmet', helmet, 'shell', hb((-0.13, 0.06, -0.19), (0.13, 0.3, 0.18)), 0.0034, 900, HEAD, 2),
    ('stripe', stripe, 'stripe', hb((-0.03, 0.13, -0.15), (0.03, 0.3, 0.18)), 0.0025, 160, HEAD, 2),
    ('visor', visor, 'visor', hb((-0.1, 0.07, -0.12), (0.1, 0.14, 0.02)), 0.0026, 260, HEAD, 2),
    ('chin', chin, 'strap', hb((-0.1, -0.03, -0.09), (0.1, 0.11, 0.06)), 0.0024, 200, HEAD, 2),
    ('cross', cross, 'cross', ((-0.14, 1.15, -0.2), (0.14, 1.4, 0.2)), 0.0032, 420, ['spine', 'chest'], 2),
    ('tape', tape, 'cross', ((-0.45, 1.06, -0.18), (0.45, 1.36, 0.18)), 0.0034, 560, ['spine', 'chest', 'upperL', 'upperR'], 2),
]

def weights(name, V, bones, F):
    if len(bones) == 1: return np.tile([1.0, 0, 0, 0], (len(V), 1)), np.tile([B[bones[0]], 0, 0, 0], (len(V), 1))
    W = np.zeros((len(V), len(BONES)))
    if name in ('coat', 'trousers'):
        x, y, z = V.T
        pel, sp, ch = step(1.05, 0.98, y), 0 * y, 0 * y; ch = step(1.08, 1.24, y); sp = np.clip(1 - pel - ch, 0, 1)
        W[:, B['pelvis']], W[:, B['spine']], W[:, B['chest']] = pel, sp, ch
        if name == 'coat':
            nk = step(1.44, 1.53, y); W[:, B['neck']] = nk * 0.5; W[:, B['chest']] *= 1 - nk * 0.5
            k = step(0.97, 0.83, y) * 0.93; r = step(-0.045, 0.045, x)                                 # the skirt goes with the legs, some of the way
            for b, s in (('thighR', r), ('thighL', 1 - r)): W[:, B[b]] = pel * k * s
            W[:, B['pelvis']] *= 1 - k
        for n, q in (('L', L), ('R', R)):
            s = 1 if n == 'R' else -1
            if name == 'coat':
                t = along(V, q['sh'], q['u']); f = along(V, q['el'], q['f']); perp = np.linalg.norm(V - q['sh'] - t[:, None] * q['u'], axis=1)
                a = step(-0.045, 0.06, t + 0.25 * (perp - 0.08) * 0) * (x * s > 0.1) * step(0.135, 0.09, np.where(f > 0, 0, perp)) * (y > 1.0 - 10 * (np.abs(x) > 0.3))
                bend = along(V, q['el'], (q['u'] + q['f']) / np.linalg.norm(q['u'] + q['f'])); e = step(-0.045, 0.045, bend)
                W *= (1 - a)[:, None]; W[:, B['upper' + n]] += a * (1 - e); W[:, B['fore' + n]] += a * e
            else:
                a = step(0.965, 0.87, y) * step(-0.018, 0.018, x * s); kn = step(q['knee'][1] + 0.055, q['knee'][1] - 0.055, y)
                if n == 'L': base = W.copy(); W *= 0
                W += base * (a / np.maximum(step(0.965, 0.87, y), 1e-6) * step(0.965, 0.87, y))[:, None] * 0
                W[:, B['thigh' + n]] += a * (1 - kn); W[:, B['shin' + n]] += a * kn
        if name == 'trousers': W += base * np.clip(1 - W.sum(1), 0, 1)[:, None]
    else:
        # By how near each bone is, sharply: straps, collars, gloves and boots.
        for b in bones:
            i = B[b]; a, e = BONES[i][2], ENDS.get(b, BONES[i][2])
            W[:, i] = 1 / np.maximum(limb(V, a, e, 0, 0), 0.004) ** (7 if name in ('glove', 'boot', 'sole', 'laces', 'buckles') else 4)
        if name in ('boot', 'sole', 'laces'):
            W[:] = 0; y, z = V[:, 1], V[:, 2]
            for n, q in (('L', L), ('R', R)):
                m = (V[:, 0] * q['sh'][0] > 0); u = step(0.09, 0.17, y); t = step(-0.075, -0.125, z) * (y < 0.12)
                W[:, B['shin' + n]] = m * u; W[:, B['toe' + n]] = m * (1 - u) * t; W[:, B['foot' + n]] = m * (1 - u) * (1 - t)
        if name in ('glove',):
            W[:] = 0
            for n, q in (('L', L), ('R', R)): m = V[:, 0] * q['sh'][0] > 0; h = step(-0.03, 0.012, along(V, q['wr'], q['f'])); W[:, B['hand' + n]] = m * h; W[:, B['fore' + n]] = m * (1 - h)
        if name == 'sock': W[:] = 0; W[:, B['shinL']] = V[:, 0] < 0; W[:, B['shinR']] = V[:, 0] > 0
        if name == 'buckles': W[:] = 0; W[:, B['pack']] = V[:, 2] > 0.2; W[:, B['chest']] = (V[:, 2] < 0.2) & (V[:, 1] > 1.15); W[:, B['spine']] = (V[:, 2] < 0.2) & (V[:, 1] < 1.15)
        if name in ('harness', 'cross', 'tape', 'hood', 'ruff'):
            c = V[:, 1]; keep = W.copy(); W[:] = 0; ch = step(1.08, 1.24, c); W[:, B['chest']] = ch; pel = step(1.05, 0.98, c); W[:, B['pelvis']] = pel; W[:, B['spine']] = np.clip(1 - ch - pel, 0, 1)
            if name in ('hood', 'ruff'): nk = step(1.44, 1.53, c) * 0.5; W[:, B['neck']] = nk; W[:, B['chest']] *= 1 - nk
            if name == 'tape':
                for n, q in (('L', L), ('R', R)): m = V[:, 0] * q['sh'][0] > 0.2 * abs(q['sh'][0]); W[m] = 0; W[m, B['upper' + n]] = 1
    if name in ('coat', 'trousers', 'hood', 'harness'):
        # Neighbours share: no corner is pulled away from the next when an arm goes up or a leg comes forward.
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); m = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2).tocsr(); deg = np.maximum(np.asarray(m.sum(1)), 1)
        W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
        for _ in range(5 if name == 'coat' else 2): W = W * 0.4 + (m @ W) / deg * 0.6
    top = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, top, 1); s = w.sum(1, keepdims=True)
    if (s < 1e-6).any(): print('  !', name, 'has', int((s < 1e-6).sum()), 'corners on no bone')
    return w / np.maximum(s, 1e-9), top

def solids(who):
    names = {q[0] for q in PARTS if q[7] & who}
    return [(q[1], A(q[3][0]) - 0.06, A(q[3][1]) + 0.06) for q in PARTS if q[0] in names and q[0] in ('coat', 'hood', 'ruff', 'trousers', 'boot', 'glove', 'face', 'hair', 'hat', 'band', 'pack', 'lid', 'bedroll', 'helmet', 'harness')]
def everything(p, who):
    d = np.full(len(p), 1.0)
    for f, lo, hi in solids(who):
        m = ((p > lo) & (p < hi)).all(1)
        if m.any(): d[m] = np.minimum(d[m], f(p[m]))
    return d

def make(k):
    name, f, slot, (lo, hi), h, tris, bones, who = PARTS[k]
    lo, hi = A(lo, float), A(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); D = np.concatenate([f(c) for c in np.array_split(P, max(1, len(P) // 400000))]).reshape(n)
    if name not in ('eye', 'iris', 'lens', 'laces', 'face', 'lips'): D = gaussian_filter(D, 0.9)   # thin things laid over folds come out ragged
    D[[0, -1]] = np.maximum(D[[0, -1]], h); D[:, [0, -1]] = np.maximum(D[:, [0, -1]], h); D[:, :, [0, -1]] = np.maximum(D[:, :, [0, -1]], h)
    V, F, _, _ = marching_cubes(D, 0.0, spacing=(h,) * 3, gradient_direction='ascent'); V = V + lo
    # Crumbs come off: a real piece is at least a fortieth of the biggest one.
    m = coo_matrix((np.ones(len(F) * 2), (np.concatenate([F[:, 0], F[:, 1]]), np.concatenate([F[:, 1], F[:, 2]]))), shape=(len(V),) * 2); _, part = connected_components(m, False); size = np.bincount(part[F[:, 0]]); F = F[size[part[F[:, 0]]] > size.max() / 40]
    used, F = np.unique(F, return_inverse=True); V, F = V[used], F.reshape(-1, 3)
    v, i = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=max(0.0, 1 - tris / len(F)), agg=4)
    v = v.astype(float)
    if name == 'trousers': i = i[v[i][:, :, 1].min(1) < 0.84]; used, i = np.unique(i, return_inverse=True); v, i = v[used], i.reshape(-1, 3)   # the rest is always under the coat
    e = h * 0.6; G = np.stack([f(v + e * a) - f(v - e * a) for a in np.eye(3)], 1); N = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
    tri = v[i]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (dot(fn, N[i].mean(1)) < 0).mean() > 0.5: i = i[:, ::-1]; fn = -fn
    # A corner that hardly agrees with its own triangles takes theirs instead, or it shades as a black speck.
    vn = np.zeros_like(v)
    for c in range(3): np.add.at(vn, i[:, c], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12); N = N * 0.6 + vn * 0.4; bad = dot(N, vn) < 0.3; N[bad] = vn[bad]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    # Shade in the creases: how much room there is in front of each corner, near and a little way off.
    w1 = 1 if who & 1 else 2; ao = np.ones(len(v)); own = f if name not in ('eye', 'iris', 'lips', 'lens') else None
    for reach, k2 in ((0.012, 0.5), (0.035, 0.42), (0.09, 0.3)): ao *= 1 - k2 * np.clip(1 - everything(v + N * reach, w1) / reach, 0, 1)
    W, J = weights(name, v, bones, i)
    s = np.full(len(v), SL[slot])
    if name == 'coat':
        c = v[:, 1]; s[(c < 0.765) & (np.abs(v[:, 0]) < 0.25)] = SL['trim']; s[(np.abs(v[:, 0] - 0.006) < 0.029) & (v[:, 2] < -0.03) & (c < 1.46)] = SL['trim']
    return name, who, v, N, i, W, J, np.full(len(v), 0) + s, np.clip(ao, 0.12, 1)

def tool(src, name, tris, lay=((-1, 0, 0), (0, 0, -1), (0, -1, 0)), at=(0, 0, 0), agg=7):
    """A scanned tool: laid along the hand's own axes (handle forward along -z, blade down), coloured by its picture. `tris`: triangles kept of each of its parts. `at`: what ends up in the fist."""
    from scipy.spatial import cKDTree
    d = f'{src}/tools/{name}'; g = json.load(open(f'{d}/{name}.gltf')); raw = open(f'{d}/{name}.bin', 'rb').read()
    def get(k): a = g['accessors'][k]; bv = g['bufferViews'][a['bufferView']]; t = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(raw, t, a['count'] * c, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    pic = next(x for x in os.listdir(d + '/textures') if 'diff' in x); im = np.asarray(Image.open(f'{d}/textures/{pic}').convert('RGB').resize((256, 256), Image.BOX)) / 255.0
    vs, ns, cs, ix, base = [], [], [], [], 0
    for node, keep in zip(g['nodes'], tris):
        P = g['meshes'][node['mesh']]['primitives'][0]; T, F = get(P['attributes']['TEXCOORD_0']), get(P['indices']).reshape(-1, 3)
        V = Rotation.from_quat(node.get('rotation', [0, 0, 0, 1])).apply(get(P['attributes']['POSITION']).astype(float)) + node.get('translation', [0, 0, 0])
        C = im[np.clip((T[:, 1] % 1 * 256).astype(int), 0, 255), np.clip((T[:, 0] % 1 * 256).astype(int), 0, 255)]
        _, first, inv = np.unique(np.round(V * 5000).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); W = V[first]; F2 = inv[F]; F2 = F2[(F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])]
        v, i = fast_simplification.simplify(W.astype(np.float32), F2.astype(np.int32), target_reduction=max(0.0, 1 - keep / len(F2)), agg=agg)
        _, near = cKDTree(V).query(v, k=4); c = C[near].mean(1)
        v = (v - A(at)) @ A(lay, float).T; fn = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]]); n = np.zeros_like(v)
        for k in range(3): np.add.at(n, i[:, k], fn)
        vs.append(v); ns.append(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)); cs.append(c); ix.append(i + base); base += len(v)
    return dict(name=name, v=np.concatenate(vs), n=np.concatenate(ns), c=np.concatenate(cs), i=np.concatenate(ix))

TOOLS = lambda src: [tool(src, 'wooden_axe', [420]), tool(src, 'hatchet', [360]), tool(src, 'fish_knife', [330, 150], ((0, 0, -1), (1, 0, 0), (0, -1, 0)), (0, -0.05, 0), 3)]
def write_out(head, body, tools):
    """The file: how long the head is, the head, the body's lists, then each tool's."""
    text = json.dumps({**head, 'tools': [[len(t['v']), len(t['i']) * 3] for t in tools]}).encode(); text += b' ' * (-len(text) % 4); blob = struct.pack('<I', len(text)) + text + body
    for t in tools: blob += np.round(t['v'] * 16384).astype('<i2').tobytes() + t['i'].astype('<u2').tobytes() + np.round(t['n'] * 127).astype('i1').tobytes() + np.round(t['c'] * 255).astype('u1').tobytes(); blob += b'\0' * (len(blob) % 2)
    return blob

if __name__ == '__main__':
    out = os.path.join(HERE, '..', 'src', 'art', 'figure.bin')
    if sys.argv[2:] == ['tools']:
        b = open(out, 'rb').read(); n, = struct.unpack('<I', b[:4]); head = json.loads(b[4:4 + n]); size = head['corners'] * 19 + sum(head['runs']) * 6
        blob = write_out(head, b[4 + n:4 + n + size], TOOLS(sys.argv[1])); open(out, 'wb').write(blob); print(len(blob) // 1024, 'KB'); sys.exit()
    with ProcessPoolExecutor(4) as ex: made = list(ex.map(make, sorted(range(len(PARTS)), key=lambda k: -PARTS[k][5])))
    order = {q[0]: k for k, q in enumerate(PARTS)}; made.sort(key=lambda m: (m[1] != 3, m[1], order[m[0]]))
    V, N, I, W, J, S, O, groups, at = [], [], [], [], [], [], [], [], 0
    for name, who, v, n, i, w, j, s, ao in made:
        groups.append([who, len(i)]); V.append(v); N.append(n); I.append(i + at); W.append(w); J.append(j); S.append(s); O.append(ao); at += len(v)
        print(f'{name:11s} {len(v):5d} corners {len(i):5d} triangles, light {ao.min():.2f}..{ao.mean():.2f}')
    V, N, I, W, J, S, O = (np.concatenate(q) for q in (V, N, I, W, J, S, O))
    runs = []                                         # triangles worn by: both, you, a medic
    for who in (3, 1, 2): runs.append(sum(n for w, n in groups if w == who))
    w8 = np.floor(W * 255 + 0.5).astype(int); w8[:, 0] += 255 - w8.sum(1)
    head = dict(corners=len(V), runs=runs, bones=[[b, B[p] if p else -1, *[round(float(x), 5) for x in at]] for b, p, at in BONES], grip=GRIP, frame=[[round(float(x), 5) for x in np.concatenate(hand_frame(q))] for q in (L, R)], slots=SLOTS)
    q16 = lambda v: np.round(v * 16384).astype('<i2').tobytes(); n8 = lambda n: np.round(n * 127).astype('i1').tobytes()
    blob = write_out(head, q16(V) + b''.join([I.astype('<u2').tobytes(), n8(N), J.astype('u1').tobytes(), w8.astype('u1').tobytes(), S.astype('u1').tobytes(), np.round(O * 255).astype('u1').tobytes()]), TOOLS(sys.argv[1]))
    open(out, 'wb').write(blob)
    # The bones go in the script too: the game needs them before the shape itself has come.
    rig = json.loads(json.dumps(head)); open(out[:-3] + 'json', 'w').write(json.dumps({k: rig[k] for k in ('bones', 'grip', 'frame')}) + '\n')
    print(len(V), 'corners', len(I), 'triangles; you', runs[0] + runs[1], 'medic', runs[0] + runs[2], len(blob) // 1024, 'KB')
