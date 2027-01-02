"""Sculpts the animals (../src/art/beasts.bin): each shaped as a solid in code from the bones out, skinned with
triangles, cut down, coloured, and hung on a skeleton that ../src/animals.ts moves. There are no free scans of
living animals to use, so these are our own, made the way the survivor is (figure.py, whose tools it borrows).

    python3 art/beasts.py [names...]        (names: only those are made again, to look at; the file needs them all)

Metres, up is +y, everything looks toward -z and stands on y = 0 (birds: their belly's middle is at 0 when flying).
"""
import json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes
import fast_simplification
from figure import A, HERE, ball, bump, dot, limb, noise, smax, smin, smooth_noise, step

def rgb(h): return A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
def lay(c, h, k): return c + (rgb(h) - c) * np.clip(k, 0, 1)[:, None]
def mirror(p): return np.concatenate([np.abs(p[:, :1]), p[:, 1:]], 1)

def sweep(p, rows, n=22):
    """A body along a curve in the y-z plane: rows of (z, y, half width, half thickness)."""
    r = A(rows, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(r[:, :2], axis=0).T))]; f = PchipInterpolator(s, r); q = f(np.linspace(0, s[-1], n))
    best = np.full(len(p), 1e9); W = np.ones(len(p)); H = np.ones(len(p)); V = np.zeros(len(p)); O = np.zeros(len(p))
    for a, b in zip(q, q[1:]):
        e = b[:2] - a[:2]; l = np.hypot(*e); e = e / l; o = p[:, [2, 1]] - a[:2]; t = o @ e; u = np.clip(t / l, 0, 1); v = o @ A([-e[1], e[0]]); over = t - u * l
        d = v * v + over * over; m = d < best
        best = np.where(m, d, best); W = np.where(m, a[2] + (b[2] - a[2]) * u, W); H = np.where(m, a[3] + (b[3] - a[3]) * u, H); V = np.where(m, v, V); O = np.where(m, over, O)
    k = np.sqrt((p[:, 0] / W) ** 2 + (V / H) ** 2 + (O / np.minimum(W, H)) ** 2)
    return (k - 1) * np.minimum(W, H)

# ---- Four-legged animals. `legs`: front and hind, each from the top joint down to the toe: (x, y, z, radius).
def chain(p, leg, k=0.03):
    d = None; m = mirror(p)
    for a, b in zip(leg, leg[1:]):
        q = limb(m, A(a[:3]), A(b[:3]), a[3], b[3]); d = q if d is None else smin(d, q, min(k, 0.7 * min(a[3], b[3]) + 0.002))
    return d
def ear(p, base, tip, w, thick, cup=0.5):
    """A cupped leaf from base to tip; `w` its half width, opening forward."""
    m = mirror(p); a, b = A(base), A(tip); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.35, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f)
    o = m - a; t = o @ ax / l; u, v = o @ s, o @ f; hw = w * np.sqrt(np.clip(np.sin(np.pi * np.clip(0.18 + 0.82 * t, 0, 1)), 0, 1)) + 1e-4
    v = v - cup * u * u / w
    return smax(np.maximum(np.abs(v) - thick, np.abs(u) - hw), np.maximum(-t * l - 0.01, (t - 1) * l), thick)

SPEC = {}
def animal(name, **k): SPEC[name] = k

# Moose: a bull, with a hump, a bell under the throat, a long overhanging nose and broad antlers.
MOOSE_F = [(0.16, 1.4, -0.65, 0.17), (0.2, 1.06, -0.46, 0.105), (0.171, 0.62, -0.474, 0.06), (0.169, 0.235, -0.484, 0.042), (0.171, 0.055, -0.55, 0.05)]
MOOSE_H = [(0.13, 1.42, 0.62, 0.2), (0.2, 1.03, 0.43, 0.15), (0.166, 0.68, 0.72, 0.058), (0.165, 0.235, 0.69, 0.044), (0.167, 0.055, 0.622, 0.05)]
MH = A([0, 1.92, -1.32])
def moose(p):
    d = sweep(p, [(0.93, 1.46, 0.12, 0.14), (0.75, 1.47, 0.235, 0.265), (0.38, 1.44, 0.285, 0.315), (0.0, 1.425, 0.305, 0.36), (-0.38, 1.5, 0.28, 0.42), (-0.66, 1.58, 0.21, 0.36)])
    d = smin(d, ball(p, A([0, 1.83, -0.4]), [0.12, 0.19, 0.36]), 0.16)
    d = smin(d, sweep(p, [(-0.55, 1.58, 0.2, 0.33), (-0.85, 1.7, 0.15, 0.24), (-1.12, 1.82, 0.12, 0.175), (-1.32, 1.92, 0.1, 0.14)]), 0.1)
    d = smin(d, chain(p, MOOSE_F), 0.07); d = smin(d, chain(p, MOOSE_H), 0.09)
    d += 0.02 * bump(p[:, 2], 0.33, 0.1) * step(1.5, 1.2, p[:, 1]) * step(0.1, 0.25, np.abs(p[:, 0]))
    o = p - MH; m = mirror(o)
    h = sweep(o, [(0.08, 0.02, 0.1, 0.135), (-0.07, 0.0, 0.115, 0.155), (-0.22, -0.055, 0.092, 0.138), (-0.38, -0.115, 0.082, 0.122), (-0.52, -0.175, 0.095, 0.132), (-0.62, -0.225, 0.092, 0.115), (-0.68, -0.26, 0.06, 0.07)])
    h = smin(h, ball(o, A([0, -0.225, -0.64]), [0.092, 0.1, 0.075]), 0.04)                              # the overhanging lip
    h = smin(h, ball(o, A([0, -0.29, -0.49]), [0.06, 0.05, 0.12]), 0.03)
    h = smin(h, ball(m, A([0.082, 0.055, -0.15]), [0.028, 0.028, 0.045]), 0.03)                       # brows
    h = smax(h, -ball(m, A([0.066, -0.19, -0.695]), [0.022, 0.032, 0.026]), 0.012)                     # nostrils
    h = smax(h, -ball(m, A([0.118, 0.03, -0.155]), [0.02, 0.02, 0.026]), 0.008)
    h += 0.012 * bump(o[:, 1] + 0.3 + 0.35 * (o[:, 2] + 0.62), 0, 0.009) * step(-0.38, -0.5, o[:, 2])
    d = smin(d, h, 0.06)
    d = smin(d, limb(p, A([0, 1.74, -1.2]), A([0, 1.46, -1.19]), 0.07, 0.03), 0.06)                    # the bell
    d = smin(d, limb(p, A([0, 1.5, 0.98]), A([0, 1.33, 1.08]), 0.045, 0.02), 0.03)                     # tail
    return d
def moose_ear(p): return ear(p - MH, (0.075, 0.1, 0.03), (0.27, 0.2, 0.07), 0.062, 0.008, 0.7)
def moose_antler(p):
    o = p - MH; m = mirror(o); a = A([0.07, 0.13, -0.05]); c = A([0.42, 0.2, 0.02]); U = A([0.9, 0.36, 0.22]); U /= np.linalg.norm(U); N = A([-0.3, 0.72, -0.62]); N = N - U * N.dot(U); N /= np.linalg.norm(N); Q = np.cross(U, N)
    q = m - c; u, v, w = q @ U, q @ N, q @ Q; v = v - 0.9 * w * w - 0.35 * u * u; f = np.stack([u, v * 2.4, w], 1)
    d = smin(limb(m, a, c, 0.034, 0.03), ball(f, A([0.17, 0, 0.0]), [0.24, 0.045, 0.16]) , 0.05)
    for k, ang in enumerate(np.linspace(-1.75, 1.45, 9)):
        dr = A([np.cos(ang), 0, np.sin(ang)]); s = A([0.17, 0, 0]) + dr * [0.17, 0, 0.11]; d = smin(d, limb(f, s, s + dr * (0.17 + 0.05 * np.cos(k * 2.1)) + A([0, 0.09, 0]), 0.024, 0.006), 0.02)
    d = smin(d, limb(m, c + A([-0.08, -0.03, -0.02]), c + A([0.05, 0.03, -0.27]), 0.024, 0.006), 0.02); d = smin(d, limb(m, c + A([-0.13, -0.05, -0.02]), c + A([-0.1, 0.04, -0.25]), 0.022, 0.006), 0.02)
    return d
def paint_moose(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - MH; c = np.tile(rgb('#35241a'), (len(p), 1)); c = lay(c, '#4a3425', step(-0.3, 0.7, z) * 0.7); c = lay(c, '#1f1510', step(1.45, 1.15, y) * step(0.75, 1.05, y) * 0.8)
    c = lay(c, '#5d4633', step(1.6, 1.95, y) * (z > -0.95) * 0.6); leg = step(1.02, 0.78, y); c = lay(c, '#8d7f6f', leg * 0.9); c = lay(c, '#6b5d50', step(0.3, 0.12, y) * leg)
    head = step(-1.2, -1.34, z); c = lay(c, '#3a291d', head * 0.8); c = lay(c, '#6b5644', head * step(-0.34, -0.55, o[:, 2]) * 0.75); c = lay(c, '#2a1d16', step(-0.66, -0.71, o[:, 2]) * (o[:, 1] > -0.24) * 0.9)
    e = (o[:, 1] > 0.12) & (np.abs(o[:, 0]) > 0.1); c = lay(c, '#6f5a48', e * step(0.0, -0.4, n[:, 2]))
    return c

DEER_F = [(0.085, 0.79, -0.405, 0.1), (0.102, 0.585, -0.295, 0.062), (0.092, 0.335, -0.3, 0.032), (0.09, 0.112, -0.31, 0.0215), (0.092, 0.03, -0.35, 0.026)]
DEER_H = [(0.08, 0.87, 0.37, 0.125), (0.112, 0.625, 0.265, 0.088), (0.091, 0.375, 0.462, 0.032), (0.09, 0.115, 0.44, 0.0225), (0.092, 0.03, 0.398, 0.026)]
DH = A([0, 1.34, -0.72])
def deer(p):
    d = sweep(p, [(0.58, 0.9, 0.07, 0.09), (0.45, 0.9, 0.135, 0.17), (0.2, 0.86, 0.165, 0.205), (-0.1, 0.84, 0.17, 0.22), (-0.32, 0.88, 0.14, 0.22), (-0.46, 0.95, 0.095, 0.16)])
    d = smin(d, sweep(p, [(-0.4, 0.98, 0.095, 0.16), (-0.52, 1.12, 0.068, 0.095), (-0.62, 1.25, 0.055, 0.068), (-0.7, 1.35, 0.05, 0.06)]), 0.05)
    d = smin(d, chain(p, DEER_F), 0.04); d = smin(d, chain(p, DEER_H), 0.05)
    o = p - DH; m = mirror(o); h = sweep(o, [(0.05, 0.01, 0.045, 0.058), (-0.03, 0.01, 0.062, 0.07), (-0.11, -0.025, 0.05, 0.058), (-0.18, -0.055, 0.036, 0.042), (-0.23, -0.078, 0.032, 0.034), (-0.255, -0.09, 0.017, 0.018)])
    h = smin(h, ball(m, A([0.043, 0.026, -0.06]), [0.017, 0.017, 0.026]), 0.015); h = smax(h, -ball(m, A([0.06, 0.018, -0.062]), [0.01, 0.011, 0.014]), 0.005)
    d = smin(d, h, 0.03); d = smin(d, sweep(p, [(0.57, 0.95, 0.035, 0.03), (0.63, 0.86, 0.045, 0.026), (0.64, 0.74, 0.02, 0.012)]), 0.02)
    return d
def deer_ear(p): return ear(p - DH, (0.036, 0.05, 0.02), (0.155, 0.14, 0.045), 0.04, 0.0055, 0.7)
def paint_deer(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - DH; c = np.tile(rgb('#5e4630'), (len(p), 1)); c = lay(c, '#3f2e20', step(0.4, 1.0, n[:, 1]) * 0.7); c = lay(c, '#cfc3b2', step(-0.45, -0.85, n[:, 1]) * step(0.55, 0.75, y) * 0.85); c = lay(c, '#e8e1d5', bump(z, 0.6, 0.07) * step(0.95, 0.85, y) * (n[:, 2] > 0.1))
    c = lay(c, '#594129', step(0.6, 0.45, y)); c = lay(c, '#2a201a', (o[:, 2] < -0.238)); c = lay(c, '#d7ccbc', bump(o[:, 2], -0.218, 0.018) * 0.7)
    return c

FOX_F = [(0.042, 0.33, -0.2, 0.052), (0.052, 0.235, -0.135, 0.03), (0.045, 0.1, -0.142, 0.0175), (0.045, 0.036, -0.155, 0.0145), (0.0465, 0.016, -0.188, 0.018)]
FOX_H = [(0.038, 0.375, 0.19, 0.062), (0.055, 0.25, 0.145, 0.042), (0.046, 0.13, 0.236, 0.017), (0.0465, 0.036, 0.236, 0.0145), (0.047, 0.016, 0.204, 0.018)]
FH = A([0, 0.575, -0.4])
def fox(p):
    d = sweep(p, [(0.27, 0.43, 0.05, 0.062), (0.18, 0.43, 0.08, 0.09), (0.02, 0.42, 0.084, 0.095), (-0.14, 0.42, 0.09, 0.115), (-0.24, 0.45, 0.076, 0.105), (-0.31, 0.5, 0.062, 0.08), (-0.38, 0.555, 0.05, 0.058)])
    d = smin(d, chain(p, FOX_F), 0.025); d = smin(d, chain(p, FOX_H), 0.03)
    o = p - FH; m = mirror(o); h = sweep(o, [(0.05, 0.005, 0.05, 0.05), (0.0, 0.01, 0.071, 0.063), (-0.045, 0.002, 0.059, 0.053), (-0.082, -0.016, 0.034, 0.035), (-0.128, -0.031, 0.0205, 0.0225), (-0.16, -0.037, 0.0125, 0.0135)])
    h = smin(h, ball(m, A([0.05, -0.014, 0.002]), [0.034, 0.034, 0.04]), 0.02); h = smax(h, -ball(m, A([0.041, 0.015, -0.067]), [0.0085, 0.008, 0.012]), 0.004)
    d = smin(d, h, 0.018)
    return smin(d, sweep(p, [(0.26, 0.45, 0.025, 0.028), (0.36, 0.415, 0.04, 0.042), (0.5, 0.33, 0.062, 0.064), (0.64, 0.25, 0.06, 0.06), (0.74, 0.21, 0.035, 0.034), (0.79, 0.195, 0.008, 0.008)]) + 0.006 * noise(p, 30), 0.02)
def fox_ear(p): return ear(p - FH, (0.042, 0.042, 0.018), (0.066, 0.148, 0.022), 0.037, 0.0042, 0.7)
def paint_fox(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - FH; c = np.tile(rgb('#8f4218'), (len(p), 1)); c = lay(c, '#6c2f11', step(0.5, 1, n[:, 1]) * 0.6); c = lay(c, '#7c6a58', step(0.0, 0.25, z) * (z < 0.3) * 0.25); head = step(-0.36, -0.42, z)
    white = np.maximum(step(-0.2, -0.75, n[:, 1]) * step(0.3, 0.36, y) * (z < 0.3), step(-0.16, -0.26, z) * step(0.52, 0.47, y) * step(0.24, 0.34, y) * step(0.3, -0.3, n[:, 2]))
    c = lay(c, '#e9e0d2', white * (1 - head)); c = lay(c, '#1c130f', step(0.27, 0.16, y) * (z < 0.33)); c = lay(c, '#7d3a18', (z > 0.36) * step(0.5, 0.62, z) * 0.6); c = lay(c, '#f0e9dd', step(0.69, 0.725, z))
    c = lay(c, '#ece3d5', head * step(0.0, -0.022, o[:, 1] + 0.012 * step(-0.06, -0.14, o[:, 2])) * (o[:, 2] < 0.02) * step(-0.2, 0.3, np.abs(o[:, 0]) * 8 - n[:, 1])); c = lay(c, '#100b09', step(-0.15, -0.156, o[:, 2]) * (o[:, 1] > -0.045))
    e = (o[:, 1] > 0.055); c = lay(c, '#1b120e', e * step(-0.25, 0.1, n[:, 2]) * step(0.05, 0.08, o[:, 1])); c = lay(c, '#d8c8b2', e * step(-0.2, -0.6, n[:, 2]))
    return c

# Wolf: long in the leg and narrow, its head carried level with its back, the tail hanging to the hock.
WOLF_F = [(0.072, 0.54, -0.35, 0.085), (0.078, 0.365, -0.235, 0.05), (0.07, 0.14, -0.25, 0.027), (0.07, 0.05, -0.272, 0.022), (0.072, 0.024, -0.33, 0.03)]
WOLF_H = [(0.062, 0.6, 0.325, 0.1), (0.088, 0.385, 0.25, 0.068), (0.074, 0.2, 0.42, 0.026), (0.074, 0.05, 0.425, 0.022), (0.076, 0.024, 0.37, 0.029)]
WH = A([0, 0.83, -0.67])
def wolf(p):
    d = sweep(p, [(0.42, 0.67, 0.07, 0.09), (0.3, 0.68, 0.112, 0.13), (0.08, 0.655, 0.12, 0.145), (-0.16, 0.64, 0.128, 0.175), (-0.34, 0.68, 0.11, 0.165), (-0.48, 0.745, 0.095, 0.13), (-0.63, 0.81, 0.078, 0.095)])
    d = smin(d, chain(p, WOLF_F), 0.04); d = smin(d, chain(p, WOLF_H), 0.045)
    o = p - WH; m = mirror(o); h = sweep(o, [(0.07, 0.0, 0.072, 0.078), (0.0, 0.008, 0.088, 0.084), (-0.06, 0.0, 0.076, 0.072), (-0.105, -0.02, 0.05, 0.052), (-0.17, -0.036, 0.035, 0.038), (-0.225, -0.044, 0.027, 0.029), (-0.25, -0.047, 0.016, 0.018)])
    h = smax(h, -ball(m, A([0.058, 0.022, -0.092]), [0.012, 0.011, 0.016]), 0.006); d = smin(d, h, 0.03)
    return smin(d, sweep(p, [(0.4, 0.71, 0.04, 0.04), (0.5, 0.6, 0.055, 0.055), (0.55, 0.44, 0.062, 0.062), (0.56, 0.3, 0.04, 0.04), (0.56, 0.24, 0.012, 0.012)]), 0.03)
def wolf_ear(p): return ear(p - WH, (0.05, 0.055, 0.022), (0.068, 0.165, 0.03), 0.042, 0.006, 0.7)
def paint_wolf(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - WH; c = np.tile(rgb('#77706a'), (len(p), 1)); c = lay(c, '#3d3835', step(0.2, 0.9, n[:, 1]) * 0.8); c = lay(c, '#b3a592', step(0.0, -0.7, n[:, 1]) * 0.8); c = lay(c, '#a99a86', step(0.52, 0.4, y) * (z < 0.44) * 0.85); c = lay(c, '#2b2624', (z > 0.44) * step(0.36, 0.28, y))
    head = step(-0.62, -0.7, z); c = lay(c, '#b9ac9b', head * step(-0.005, -0.03, o[:, 1]) * 0.9); return lay(c, '#0d0a09', step(-0.247, -0.254, o[:, 2]))

HARE_F = [(0.028, 0.175, -0.075, 0.034), (0.037, 0.115, -0.055, 0.019), (0.032, 0.055, -0.095, 0.0115), (0.031, 0.02, -0.105, 0.0105), (0.031, 0.011, -0.128, 0.0115)]
HARE_H = [(0.04, 0.165, 0.1, 0.066), (0.068, 0.095, 0.02, 0.042), (0.066, 0.034, 0.119, 0.017), (0.068, 0.018, 0.045, 0.0155), (0.07, 0.013, -0.01, 0.0165)]
HH = A([0, 0.315, -0.155])
def hare(p):
    d = sweep(p, [(0.17, 0.13, 0.05, 0.055), (0.12, 0.155, 0.078, 0.09), (0.03, 0.185, 0.076, 0.094), (-0.05, 0.195, 0.064, 0.08), (-0.1, 0.235, 0.048, 0.06), (-0.135, 0.28, 0.038, 0.042)])
    d = smin(d, chain(p, HARE_F), 0.018); d = smin(d, chain(p, HARE_H), 0.022)
    o = p - HH; m = mirror(o); h = sweep(o, [(0.035, 0.0, 0.032, 0.036), (0.0, 0.004, 0.041, 0.045), (-0.045, -0.006, 0.034, 0.037), (-0.078, -0.018, 0.022, 0.025), (-0.093, -0.022, 0.011, 0.013)])
    h = smin(h, ball(m, A([0.019, -0.026, -0.068]), [0.014, 0.013, 0.018]), 0.012); h = smax(h, -ball(m, A([0.043, 0.01, -0.03]), [0.009, 0.0095, 0.011]), 0.004)
    h = smin(h, ear(o, (0.016, 0.034, 0.012), (0.036, 0.165, 0.045), 0.0215, 0.0038, 0.8), 0.007); d = smin(d, h, 0.014)
    return smin(d, ball(p, A([0, 0.155, 0.195]), [0.024, 0.03, 0.026]), 0.012)
def paint_hare(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - HH; c = np.tile(rgb('#7d654c'), (len(p), 1)); c = lay(c, '#5a4735', step(0.4, 1, n[:, 1]) * 0.6); c = lay(c, '#d9d0c3', step(-0.35, -0.8, n[:, 1]) * 0.9); c = lay(c, '#e6dfd4', step(0.175, 0.2, z) * step(0.16, 0.13, y)); c = lay(c, '#b5a48f', step(0.05, 0.02, y) * 0.8)
    e = o[:, 1] > 0.05; c = lay(c, '#c4a08a', e * step(-0.2, -0.7, n[:, 2]) * 0.8); c = lay(c, '#1f1712', step(0.147, 0.158, o[:, 1])); c = lay(c, '#6d4c42', step(-0.088, -0.093, o[:, 2]))
    return c

BEAR_F = [(0.15, 0.66, -0.48, 0.18), (0.175, 0.4, -0.33, 0.115), (0.166, 0.14, -0.36, 0.075), (0.166, 0.065, -0.395, 0.062), (0.168, 0.045, -0.46, 0.05)]
BEAR_H = [(0.13, 0.72, 0.42, 0.22), (0.17, 0.39, 0.28, 0.155), (0.153, 0.13, 0.405, 0.072), (0.155, 0.06, 0.335, 0.06), (0.157, 0.045, 0.26, 0.052)]
BH = A([0, 0.86, -0.9])
def bear(p):
    d = sweep(p, [(0.72, 0.68, 0.15, 0.18), (0.5, 0.72, 0.27, 0.3), (0.12, 0.7, 0.3, 0.335), (-0.22, 0.73, 0.28, 0.33), (-0.48, 0.8, 0.22, 0.28), (-0.68, 0.83, 0.17, 0.21), (-0.86, 0.86, 0.14, 0.16)])
    d = smin(d, chain(p, BEAR_F), 0.07); d = smin(d, chain(p, BEAR_H), 0.08)
    o = p - BH; m = mirror(o); h = sweep(o, [(0.1, 0.0, 0.14, 0.15), (-0.01, 0.015, 0.155, 0.15), (-0.1, 0.0, 0.13, 0.13), (-0.17, -0.032, 0.085, 0.088), (-0.25, -0.05, 0.064, 0.066), (-0.3, -0.056, 0.042, 0.043)])
    h = smin(h, ball(m, A([0.085, -0.03, -0.03]), [0.06, 0.07, 0.08]), 0.04); h = smax(h, -ball(m, A([0.072, 0.044, -0.158]), [0.014, 0.013, 0.02]), 0.008)
    d = smin(d, h, 0.05); return d + 0.008 * smooth_noise(p, 7)
def bear_ear(p): return ear(p - BH, (0.098, 0.11, 0.03), (0.145, 0.215, 0.045), 0.056, 0.012, 0.6)
def paint_bear(p, n):
    o = p - BH; c = np.tile(rgb('#1a1512'), (len(p), 1)); c = lay(c, '#2a211b', step(0.2, 1, n[:, 1]) * 0.6); c = lay(c, '#6b4b33', step(-0.16, -0.21, o[:, 2]) * 0.9); c = lay(c, '#0b0908', step(-0.318, -0.33, o[:, 2]) * (o[:, 1] > -0.09)); return lay(c, '#3a2c22', (o[:, 1] > 0.12) * step(-0.2, -0.6, n[:, 2]) * 0.7)

OTTER_F = [(0.05, 0.14, -0.16, 0.05), (0.075, 0.09, -0.13, 0.032), (0.078, 0.04, -0.155, 0.0215), (0.079, 0.02, -0.17, 0.019), (0.082, 0.011, -0.205, 0.021)]
OTTER_H = [(0.05, 0.14, 0.2, 0.062), (0.085, 0.09, 0.16, 0.042), (0.083, 0.04, 0.23, 0.0225), (0.085, 0.02, 0.195, 0.02), (0.09, 0.011, 0.145, 0.024)]
OH = A([0, 0.29, -0.385])
def otter(p):
    d = sweep(p, [(0.3, 0.125, 0.065, 0.062), (0.2, 0.145, 0.088, 0.085), (0.02, 0.15, 0.094, 0.095), (-0.14, 0.15, 0.084, 0.092), (-0.25, 0.195, 0.07, 0.078), (-0.35, 0.265, 0.06, 0.06)])
    d = smin(d, chain(p, OTTER_F), 0.022); d = smin(d, chain(p, OTTER_H), 0.026)
    d = smin(d, sweep(p, [(0.27, 0.12, 0.058, 0.052), (0.42, 0.075, 0.046, 0.038), (0.6, 0.04, 0.03, 0.024), (0.78, 0.024, 0.016, 0.013), (0.88, 0.02, 0.006, 0.006)]), 0.03)
    o = p - OH; m = mirror(o); h = sweep(o, [(0.06, 0.0, 0.05, 0.048), (0.015, 0.01, 0.063, 0.05), (-0.04, 0.004, 0.058, 0.044), (-0.085, -0.01, 0.042, 0.033), (-0.112, -0.014, 0.024, 0.02)])
    h = smin(h, ball(m, A([0.021, -0.018, -0.092]), [0.023, 0.018, 0.022]), 0.012); h = smax(h, -ball(m, A([0.043, 0.024, -0.064]), [0.0085, 0.0085, 0.011]), 0.004); h = smin(h, ear(o, (0.052, 0.03, 0.02), (0.066, 0.052, 0.024), 0.014, 0.005, 0.5), 0.006)
    return smin(d, h, 0.022)
def paint_otter(p, n):
    o = p - OH; c = np.tile(rgb('#3d291c'), (len(p), 1)); c = lay(c, '#2a1b12', step(0.4, 1, n[:, 1]) * 0.6); under = np.maximum(step(0.0, -0.6, n[:, 1]) * (p[:, 2] < 0.3) * 0.5, step(-0.2, -0.3, p[:, 2]) * step(0.35, -0.35, n[:, 1] - n[:, 2] * 0.3) * 0.9)
    c = lay(c, '#8f7760', under); return lay(c, '#120d0b', step(-0.113, -0.118, o[:, 2]) * (o[:, 1] > -0.022))

def eyes(at, r):
    return lambda p: ball(mirror(p), A(at), r)
def nose(at, r): return lambda p: ball(p, A(at), r)
def hooves(front, hind, r, cloven=True):
    def f(p):
        m = mirror(p); d = 1e9 * np.ones(len(p))
        for leg in (front, hind):
            x, y, z = leg[-1][:3]
            for s in ((-1, 1) if cloven else (0,)):
                c = A([x + s * r * 0.5, 0, z - r * 0.35]); o = m - c; t = np.clip(o[:, 1] / (y * 1.6), 0, 1); k = np.hypot((o[:, 0]) / (r * 0.5), (o[:, 2] + 0.25 * r - t * r * 0.7) / (r * (1.25 - 0.35 * t))); d = np.minimum(d, np.maximum((k - 1) * r * 0.5, np.maximum(-o[:, 1], o[:, 1] - y * 1.6)))
        return d
    return f
def claws(front, hind, r, l):
    def f(p):
        m = mirror(p); d = 1e9 * np.ones(len(p))
        for leg in (front, hind):
            x, y, z, w = leg[-1]
            for k in range(5): u = (k - 2) / 2; a = A([x + u * w * 0.85, y * 0.9, z - w * (0.9 - 0.2 * u * u)]); d = np.minimum(d, limb(m, a, a + A([0, -y * 0.75, -l]), r, r * 0.25))
        return d
    return f
def bones4(front, hind, spine, neck, head, tail, ears):
    """name, parent, joint, where it ends, and how thick it is there."""
    pel, sp, ch = (A([0, y, z]) for z, y in spine); r = [front[0][3] * 1.5] * 3
    out = [('pelvis', None, pel, (pel + sp) / 2, r[0]), ('spine', 'pelvis', sp, (sp + ch) / 2, r[1]), ('chest', 'spine', ch, A([0, neck[0][1], neck[0][0]]), r[2])]
    pts = [A([0, y, z]) for z, y, _ in neck] + [A(head[0])]; par = 'chest'
    for k, (z, y, w) in enumerate(neck): out.append((f'neck{k}', par, pts[k], pts[k + 1], w)); par = f'neck{k}'
    out.append(('head', par, A(head[0]), A(head[0]) + A(head[1]), head[2])); par = 'pelvis'
    tp = [A([0, y, z]) for z, y, _ in tail]
    for k in range(len(tail) - 1): out.append((f'tail{k}', par, tp[k], tp[k + 1], tail[k][2])); par = f'tail{k}'
    for s, n in ((-1, 'L'), (1, 'R')):
        out.append(('ear' + n, 'head', A(ears[0]) * [s, 1, 1] + A(head[0]), A(ears[1]) * [s, 1, 1] + A(head[0]), ears[2]))
        for leg, k in ((front, 'F'), (hind, 'H')):
            par = 'chest' if k == 'F' else 'pelvis'; q = [A(j[:3]) * [s, 1, 1] for j in leg]
            for i in range(4): out.append((f'{k}{n}{i}', par, q[i], q[i + 1], (leg[i][3] + leg[i + 1][3]) / 2)); par = f'{k}{n}{i}'
    return out

animal('moose', hair=0.03, cell=0.0145, bones=bones4(MOOSE_F, MOOSE_H, [(0.62, 1.45), (0.2, 1.42), (-0.3, 1.45)], [(-0.68, 1.6, 0.25), (-1.0, 1.76, 0.17)], (MH, (0, -0.27, -0.7), 0.13), [(0.98, 1.5, 0.05), (1.1, 1.32, 0.04)], ((0.075, 0.1, 0.03), (0.25, 0.24, 0.07), 0.04)), parts=[
    ('body', moose, paint_moose, ((-0.45, -0.02, -2.1), (0.45, 2.15, 1.16)), 1, 4800), ('ear', moose_ear, paint_moose, ((-0.32, 1.95, -1.4), (0.32, 2.2, -1.15)), 0.36, 260), ('antler', moose_antler, '#a58c66', ((-1.12, 1.9, -1.8), (1.12, 2.75, -0.7)), 0.8, 1300, 'head'), ('eye', eyes(MH + A([0.1, 0.034, -0.155]), 0.021), '#0d0806', ((-0.13, 1.92, -1.51), (0.13, 1.99, -1.44)), 0.25, 80, 'head'), ('hoof', hooves(MOOSE_F, MOOSE_H, 0.062), '#1b1512', ((-0.27, -0.01, -0.72), (0.27, 0.12, 0.78)), 0.5, 320)])
animal('deer', hair=0.012, cell=0.009, bones=bones4(DEER_F, DEER_H, [(0.36, 0.9), (0.1, 0.87), (-0.2, 0.88)], [(-0.42, 1.0, 0.13), (-0.56, 1.18, 0.07)], (DH, (0, -0.1, -0.27), 0.06), [(0.535, 0.965, 0.04), (0.622, 0.76, 0.03)], ((0.038, 0.055, 0.02), (0.145, 0.165, 0.045), 0.025)), parts=[
    ('body', deer, paint_deer, ((-0.25, -0.02, -1.04), (0.25, 1.48, 0.7)), 1, 2800), ('ear', deer_ear, paint_deer, ((-0.18, 1.37, -0.75), (0.18, 1.5, -0.64)), 0.35, 240), ('eye', eyes(DH + A([0.05, 0.018, -0.062]), 0.0125), '#0d0806', ((-0.07, 1.34, -0.81), (0.07, 1.38, -0.75)), 0.25, 60, 'head'), ('hoof', hooves(DEER_F, DEER_H, 0.031), '#1b1512', ((-0.15, -0.01, -0.45), (0.15, 0.07, 0.47)), 0.45, 240)])
animal('fox', hair=0.024, cell=0.0052, bones=bones4(FOX_F, FOX_H, [(0.19, 0.41), (0.06, 0.4), (-0.08, 0.395)], [(-0.21, 0.435, 0.09), (-0.31, 0.5, 0.065)], (FH, (0, -0.035, -0.17), 0.05), [(0.25, 0.42, 0.035), (0.41, 0.347, 0.05), (0.58, 0.256, 0.06), (0.775, 0.187, 0.04)], ((0.036, 0.04, 0.018), (0.052, 0.135, 0.022), 0.022)), parts=[
    ('body', fox, paint_fox, ((-0.13, -0.01, -0.61), (0.13, 0.68, 0.83)), 1, 3400), ('ear', fox_ear, paint_fox, ((-0.12, 0.6, -0.43), (0.12, 0.74, -0.34)), 0.45, 280), ('eye', eyes(FH + A([0.037, 0.015, -0.0635]), 0.0082), '#3a200c', ((-0.05, 0.575, -0.48), (0.05, 0.605, -0.45)), 0.25, 60, 'head'), ('nose', nose(FH + A([0, -0.031, -0.168]), [0.0105, 0.009, 0.0085]), '#0c0807', ((-0.02, 0.525, -0.585), (0.02, 0.565, -0.55)), 0.3, 40, 'head')])
animal('hare', hair=0.014, cell=0.0036, bones=bones4(HARE_F, HARE_H, [(0.11, 0.16), (0.04, 0.18), (-0.03, 0.19)], [(-0.09, 0.22, 0.055), (-0.13, 0.27, 0.04)], (HH, (0, -0.02, -0.09), 0.036), [(0.17, 0.15, 0.03), (0.22, 0.155, 0.025)], ((0.016, 0.034, 0.012), (0.036, 0.165, 0.045), 0.016)), parts=[
    ('body', hare, paint_hare, ((-0.12, -0.006, -0.27), (0.12, 0.5, 0.23)), 1, 2600), ('eye', eyes(HH + A([0.0365, 0.01, -0.0285]), 0.009), '#120b07', ((-0.05, 0.31, -0.2), (0.05, 0.34, -0.17)), 0.35, 60, 'head')])
animal('bear', hair=0.036, cell=0.0125, bones=bones4(BEAR_F, BEAR_H, [(0.42, 0.78), (0.12, 0.76), (-0.2, 0.76)], [(-0.46, 0.78, 0.25), (-0.68, 0.82, 0.18)], (BH, (0, -0.06, -0.31), 0.13), [(0.6, 0.835, 0.04), (0.665, 0.725, 0.03)], ((0.095, 0.1, 0.03), (0.135, 0.195, 0.045), 0.04)), parts=[
    ('body', bear, paint_bear, ((-0.42, -0.02, -1.27), (0.42, 1.2, 0.93)), 1, 3800), ('ear', bear_ear, paint_bear, ((-0.22, 0.93, -0.93), (0.22, 1.1, -0.81)), 0.45, 240), ('eye', eyes(BH + A([0.066, 0.044, -0.149]), 0.0125), '#d8a24a', ((-0.09, 0.88, -1.08), (0.09, 0.93, -1.02)), 0.2, 60, 'head'), ('nose', nose(BH + A([0, -0.034, -0.336]), [0.031, 0.022, 0.019]), '#070505', ((-0.04, 0.78, -1.27), (0.04, 0.85, -1.21)), 0.3, 60, 'head'), ('claw', claws(BEAR_F, BEAR_H, 0.0075, 0.04), '#2b231c', ((-0.27, -0.01, -0.68), (0.27, 0.08, 0.32)), 0.35, 420)])
animal('wolf', hair=0.045, cell=0.0085, bones=bones4(WOLF_F, WOLF_H, [(0.33, 0.66), (0.1, 0.65), (-0.14, 0.64)], [(-0.36, 0.7, 0.13), (-0.51, 0.77, 0.105)], (WH, (0, -0.05, -0.25), 0.075), [(0.39, 0.695, 0.05), (0.475, 0.59, 0.055), (0.505, 0.44, 0.055), (0.502, 0.26, 0.04)], ((0.048, 0.055, 0.022), (0.066, 0.155, 0.03), 0.028)), parts=[
    ('body', wolf, paint_wolf, ((-0.2, -0.02, -0.97), (0.2, 0.98, 0.68)), 1, 3400), ('ear', wolf_ear, paint_wolf, ((-0.15, 0.86, -0.71), (0.15, 1.03, -0.6)), 0.45, 260), ('eye', eyes(WH + A([0.05, 0.022, -0.086]), 0.0105), '#c08a35', ((-0.07, 0.83, -0.78), (0.07, 0.875, -0.73)), 0.2, 60, 'head'), ('nose', nose(WH + A([0, -0.038, -0.262]), [0.017, 0.013, 0.012]), '#0a0707', ((-0.03, 0.77, -0.955), (0.03, 0.82, -0.91)), 0.25, 50, 'head')])
animal('otter', hair=0.007, cell=0.0045, bones=bones4(OTTER_F, OTTER_H, [(0.2, 0.145), (0.06, 0.15), (-0.09, 0.15)], [(-0.2, 0.17, 0.08), (-0.3, 0.23, 0.065)], (OH, (0, -0.012, -0.11), 0.05), [(0.3, 0.115, 0.05), (0.46, 0.068, 0.04), (0.64, 0.036, 0.028), (0.88, 0.02, 0.015)], ((0.052, 0.03, 0.02), (0.066, 0.052, 0.024), 0.012)), parts=[
    ('body', otter, paint_otter, ((-0.13, -0.01, -0.53), (0.13, 0.37, 0.91)), 1, 3000), ('eye', eyes(OH + A([0.0385, 0.025, -0.061]), 0.008), '#0a0706', ((-0.055, 0.3, -0.465), (0.055, 0.33, -0.43)), 0.3, 60, 'head'), ('nose', nose(OH + A([0, -0.003, -0.115]), [0.014, 0.0095, 0.009]), '#0a0706', ((-0.02, 0.27, -0.52), (0.02, 0.31, -0.48)), 0.3, 40, 'head')])

# ---- Birds: a body along z, wings folded on it, and wings spread as feathers, each a blade of its own.
def bird(name, k, body, bodyp, head, beak, wing, folded=None, legs=None, extra=(), tail=None, **o): SPEC[name] = dict(k=k, bird=True, body=body, bodyp=bodyp, headp=head, beak=beak, wing=wing, folded=folded, legs=legs, extra=extra, tail=tail, **o)
def blade(a, d, l, w, up, col, tip=None, bend=0.06, root=0.55):
    """A feather from `a` along `d`: five rows of three corners, the quill a little proud."""
    d = d / np.linalg.norm(d); s = np.cross(d, up); s /= np.linalg.norm(s); V, C = [], []
    for t, ww in ((0, root), (0.3, 0.92), (0.65, 1.0), (0.9, 0.72), (1.0, 0.12)):
        q = a + d * l * t + up * (-bend * l * t * t); c = rgb(col) if not tip else rgb(col) + (rgb(tip) - rgb(col)) * float(np.clip((t - 0.6) / 0.12, 0, 1))
        V += [q - s * w * ww - up * 0.12 * w, q + up * 0.06 * w, q + s * w * ww - up * 0.12 * w]; C += [c * 0.9, c * 1.12, c * 0.86]
    F = []
    for r in range(4):
        for c in (0, 1): i = r * 3 + c; F += [[i, i + 1, i + 3], [i + 1, i + 4, i + 3]]
    return A(V), A(F), np.clip(A(C), 0, 1)
def spread(w):
    """One spread wing (the right one) and its three joints."""
    sh, el, wr, tp = (A(q, float) for q in w['joints']); up = A([0, 1.0, 0]); V, F, C, B, at = [], [], [], [], 0
    def put(bl, bone):
        nonlocal at
        V.append(bl[0]); F.append(bl[1] + at); C.append(bl[2]); B.append(np.full(len(bl[0]), bone)); at += len(bl[0])
    n1, n2 = w['secondaries'], w['primaries']; back = A([0.0, 0, 1.0])
    for layer, (ls, ww, lift, col) in enumerate(((1.0, 1.0, 0.0, w['flight']), (0.58, 1.25, 0.012, w['covert']), (0.34, 1.35, 0.02, w['arm']))):
        for i in range(n1):
            t = (i + 0.5) / n1; j = t * 2; a = sh + (el - sh) * min(j, 1) if j < 1 else el + (wr - el) * (j - 1); d = back + A([0.12 + 0.12 * t, 0, 0]); put(blade(a + up * lift * w['size'] - back * 0.02 * w['size'], d, w['chord'] * ls * (0.92 + 0.12 * np.sin(t * 3.1)), w['width'] * ww, up, col[i % len(col)], w.get('tip') if not layer else None), 0 if j < 1 else 1)
        for i in range(n2):
            t = (i + 0.35) / n2; a = wr + (tp - wr) * t * 0.9; ang = 0.16 + 1.18 * t ** 1.1; d = A([np.sin(ang), 0, np.cos(ang)]); l = w['chord'] * (1.0 + w['long'] * np.sin(min(1, t * 1.25) * 1.57)) * ls
            put(blade(a + up * lift * w['size'], d, l, w['width'] * (0.88 if not layer else 1.1) * ww, up, col[(i + 1) % len(col)], w.get('ptip') if not layer else None, 0.05), 2)
    return tuple(np.concatenate(q) for q in (V, F, C, B))

def feathers_owl(p, n):
    c = np.tile(rgb('#8a8073'), (len(p), 1)); y = p[:, 1]; bars = np.sin(y * 170 + noise(p, 30) * 2.2); c = lay(c, '#4d443a', (bars > 0.35) * 0.6); f = step(0.1, -0.5, n[:, 2]); c = lay(c, '#cfc6b6', f * 0.7); streak = np.sin(np.abs(p[:, 0]) * 190 + noise(p, 14) * 3) > 0.5; return lay(c, '#5a4e40', streak * f * 0.75)
OW = A([0, 0.5, -0.02])
def owl_body(p):
    d = ball(p, A([0, 0.27, 0.0]), [0.128, 0.225, 0.13]); d = smin(d, ball(p, A([0, 0.12, 0.02]), [0.09, 0.11, 0.09]), 0.05); o = p - OW; m = mirror(o)
    h = ball(o, A([0, 0.02, 0.0]), [0.15, 0.124, 0.125]); r = np.hypot(m[:, 0] - 0.053, (o[:, 1] - 0.01)); h += 0.012 * bump(r, 0.0, 0.034) * (o[:, 2] < -0.02) - 0.008 * bump(r, 0.062, 0.012) * (o[:, 2] < 0.02)
    return smin(d, h, 0.03) + 0.003 * noise(p, 45)
def paint_owl(p, n):
    c = feathers_owl(p, n); o = p - OW; m = mirror(o); r = np.hypot(m[:, 0] - 0.053, o[:, 1] - 0.01); f = (o[:, 2] < -0.04) & (o[:, 1] > -0.09); c = lay(c, '#a89e90', f * step(0.068, 0.06, r)); c = lay(c, '#5f564a', f * step(0.066, 0.056, r) * (np.sin(r * 520) > 0.2) * 0.75); c = lay(c, '#e6dfd2', f * bump(m[:, 0], 0.012, 0.011) * step(0.05, 0.0, np.abs(o[:, 1])))
    return lay(c, '#e9e3d6', f * bump(o[:, 1], -0.075, 0.012) * (m[:, 0] > 0.012) * (m[:, 0] < 0.06))
def folded(c, r, tilt, z1):
    def f(p):
        m = mirror(p); q = m - A(c); a, b = np.cos(tilt), np.sin(tilt); q = np.stack([q[:, 0], q[:, 1] * a - q[:, 2] * b, q[:, 1] * b + q[:, 2] * a], 1); long = np.maximum(0, q[:, 2]) / r[2]
        return ball(np.stack([q[:, 0] + 0.35 * r[0] * long * 2, q[:, 1] * (1 + 0.9 * long), q[:, 2]], 1), A([0, 0, 0]), r) + 0.0
    return f
def paint_wing(base, dark, light=None, edge=None, f=95):
    def g(p, n): c = np.tile(rgb(base), (len(p), 1)); c = lay(c, dark, (np.sin(p[:, 2] * f + np.abs(p[:, 1]) * f * 0.7) > 0.3) * 0.55); c = lay(c, light or base, (np.sin(p[:, 2] * f + np.abs(p[:, 1]) * f * 0.7) > 0.93) * 0.8); return c
    return g
def bird_bones(h, wing, tail, k=1.0):
    out = [('body', None, A([0, 0, 0.0]) + h[0], A(h[0]) + A([0, 0, 0.1 * k]), 0.12 * k), ('head', 'body', A(h[1]), A(h[2]), 0.05 * k), ('tail', 'body', A(tail[0]), A(tail[1]), 0.05 * k)]
    for s, n in ((-1, 'L'), (1, 'R')):
        if not wing: break
        q = [A(j, float) * [s, 1, 1] for j in wing]; par = 'body'
        for i in range(3): out.append((f'wing{n}{i}', par, q[i], q[i + 1], 0.03)); par = f'wing{n}{i}'
    return out
def fan(at, n, l, w, col, tip=None, open_=0.22, pitch=0.0, up=None):
    """Tail feathers."""
    out = []
    for i in range(n): u = (i - (n - 1) / 2) / max(1, (n - 1) / 2); out.append(blade(A(at) + A([u * w * 1.6, -abs(u) * 0.004, 0]), A([u * open_, pitch, 1.0]), l * (1 - 0.1 * u * u), w, up if up is not None else A([0, 1.0, 0]), col[i % len(col)], tip, 0.02))
    return out
def paint_plain(col, belly=None, head=None, hz=0.0, back=None):
    def g(p, n):
        c = np.tile(rgb(col), (len(p), 1)); c = lay(c, back or col, step(0.3, 0.9, n[:, 1]))
        if belly: c = lay(c, belly, step(0.0, -0.6, n[:, 1]))
        if head: c = lay(c, head, step(hz, hz - 0.03, p[:, 2]))
        return lay(c, '#000000', (noise(p * A([1.6, 1.6, 0.7]), 60) > 0.35) * 0.12)
    return g
def feet(x, y0, y1, z, r, toe, col='#c9a23a'):
    def f(p):
        m = mirror(p); d = limb(m, A([x, y0, z]), A([x, y1 + r, z - 0.01]), r, r * 0.9)
        for a in (-0.45, 0.0, 0.45, 3.14): d = np.minimum(d, limb(m, A([x, y1 + r, z - 0.01]), A([x + np.sin(a) * toe, y1 + r * 0.6, z - 0.01 - np.cos(a) * toe * (1 if a < 3 else 0.7)]), r * 0.9, r * 0.45))
        return d
    return f
W = lambda k, y, z: [(0.06 * k, y, z), (0.36 * k, y + 0.03 * k, z - 0.08 * k), (0.62 * k, y + 0.03 * k, z - 0.13 * k), (0.98 * k, y + 0.01 * k, z - 0.02 * k)]
def beakf(a, b, r, hook=0.0): return lambda p: smin(limb(p, A(a), A(b), r, r * 0.45), limb(p, A(b), A(b) + A([0, -hook, -hook * 0.35]), r * 0.45, r * 0.12), 0.003) if hook else limb(p, A(a), A(b), r, r * 0.12)

def eagle_body(p):
    d = sweep(p, [(0.3, 0.0, 0.05, 0.035), (0.16, 0.0, 0.1, 0.085), (-0.05, 0.0, 0.115, 0.11), (-0.2, 0.02, 0.095, 0.09), (-0.3, 0.045, 0.066, 0.062), (-0.38, 0.055, 0.056, 0.054), (-0.43, 0.05, 0.036, 0.036)]); return d + 0.004 * noise(p, 40)
def raven_body(p):
    d = sweep(p, [(0.15, 0.166, 0.026, 0.02), (0.1, 0.17, 0.05, 0.046), (0.035, 0.18, 0.068, 0.066), (-0.035, 0.205, 0.073, 0.072), (-0.088, 0.238, 0.063, 0.065), (-0.125, 0.285, 0.046, 0.05)]); d = smin(d, limb(p, A([0, 0.285, -0.12]), A([0, 0.343, -0.16]), 0.045, 0.035), 0.02)
    d = smin(d, limb(mirror(p), A([0.036, 0.157, 0.004]), A([0.03, 0.084, 0.027]), 0.036, 0.011), 0.02); return d + 0.003 * noise(p, 55)
def jay_body(p):
    d = sweep(p, [(0.11, 0.075, 0.018, 0.016), (0.05, 0.082, 0.038, 0.037), (-0.015, 0.098, 0.043, 0.044), (-0.055, 0.122, 0.036, 0.036)]); d = smin(d, ball(p, A([0, 0.146, -0.078]), [0.0325, 0.032, 0.037]), 0.014); return d + 0.0014 * noise(p, 90)
def paint_jay(p, n):
    c = np.tile(rgb('#7f858b'), (len(p), 1)); c = lay(c, '#b7b5b0', step(0.15, -0.5, n[:, 1])); h = p[:, 2] < -0.045; c = lay(c, '#e6e4df', h * step(0.12, 0.13, p[:, 1])); return lay(c, '#2f3236', step(-0.07, -0.05, p[:, 2]) * step(0.148, 0.158, p[:, 1]) * (p[:, 2] < -0.02))
def loon_body(p):
    d = sweep(p, [(0.38, 0.05, 0.04, 0.03), (0.26, 0.035, 0.105, 0.075), (0.05, 0.02, 0.14, 0.11), (-0.14, 0.02, 0.115, 0.1), (-0.24, 0.05, 0.075, 0.07)]); d = smin(d, sweep(p, [(-0.19, 0.06, 0.065, 0.065), (-0.265, 0.13, 0.042, 0.046), (-0.29, 0.21, 0.036, 0.038), (-0.3, 0.27, 0.036, 0.036)]), 0.04)
    return smin(d, ball(p, A([0, 0.29, -0.325]), [0.036, 0.035, 0.055]), 0.02)
def paint_loon(p, n):
    y, z = p[:, 1], p[:, 2]; c = np.tile(rgb('#101416'), (len(p), 1)); c = lay(c, '#e9ebe9', step(0.035, 0.015, y - 0.12 * step(-0.1, -0.24, z) * 0.6) * (z < 0.25)); neck = (z < -0.2) & (y > 0.1); c = lay(c, '#0f1a18', neck); return lay(c, '#dfe3e0', neck * bump(y, 0.185, 0.013) * (np.sin(p[:, 0] * 520) > -0.1))
def grouse_body(p):
    """A plump ground bird, half upright: a small crested head on a neck that thickens into the breast."""
    d = sweep(p, [(0.15, 0.125, 0.03, 0.026), (0.085, 0.135, 0.066, 0.06), (0.0, 0.152, 0.084, 0.082), (-0.07, 0.178, 0.074, 0.076), (-0.112, 0.215, 0.05, 0.053), (-0.128, 0.256, 0.03, 0.032)]); d = smin(d, ball(p, A([0, 0.285, -0.142]), [0.0265, 0.0265, 0.034]), 0.016); d = smin(d, limb(p, A([0, 0.306, -0.138]), A([0, 0.322, -0.108]), 0.011, 0.004), 0.01)
    return smin(d, limb(mirror(p), A([0.032, 0.095, 0.012]), A([0.034, 0.05, 0.012]), 0.027, 0.013), 0.02) + 0.0018 * noise(p, 70)
def paint_grouse(p, n):
    y, z = p[:, 1], p[:, 2]; c = np.tile(rgb('#6b5138'), (len(p), 1)); fleck = noise(p * A([1, 1, 0.6]), 75); c = lay(c, '#35271b', (fleck > 0.18) * 0.75); c = lay(c, '#a48a68', (fleck < -0.3) * 0.7)
    front = step(-0.02, -0.07, z) * step(0.25, 0.2, y) + step(0.1, -0.5, n[:, 1]) * 0.9; bars = np.sin(y * 330 + noise(p, 22) * 1.6); c = lay(c, '#c2ae90', np.clip(front, 0, 1) * 0.75); c = lay(c, '#46341f', np.clip(front, 0, 1) * (bars > 0.25) * 0.7)
    c = lay(c, '#1d1712', bump(y, 0.225, 0.016) * step(0.35, 0.8, np.abs(n[:, 0])) * 0.8); return lay(c, '#b39a78', step(-0.15, -0.165, z) * (y > 0.265) * 0.5)
GR = dict(joints=[(0.055, 0.19, -0.04), (0.135, 0.2, -0.075), (0.21, 0.2, -0.078), (0.275, 0.198, -0.045)], secondaries=8, primaries=7, chord=0.13, width=0.02, long=0.28, size=0.36, flight=['#4a3a2a', '#5a4733'], covert=['#6b5138', '#7d6246'], arm=['#806548', '#5f4932'], tip='#8f7a5e')
E2 = dict(joints=[(0.07, 0.03, -0.12), (0.42, 0.07, -0.24), (0.7, 0.07, -0.26), (0.92, 0.06, -0.2)], secondaries=13, primaries=8, chord=0.34, width=0.041, long=0.62, size=1, flight=['#211a15', '#28201a'], covert=['#33291f', '#3b3026'], arm=['#40352a', '#342a21'])
RV = dict(joints=[(0.045, 0.235, -0.07), (0.2, 0.25, -0.12), (0.35, 0.25, -0.13), (0.47, 0.245, -0.09)], secondaries=9, primaries=8, chord=0.19, width=0.024, long=0.5, size=0.55, flight=['#0b0c10', '#101117'], covert=['#12131a', '#0e0f15'], arm=['#15161e', '#101118'])
JY = dict(joints=[(0.03, 0.1, -0.035), (0.09, 0.105, -0.055), (0.15, 0.105, -0.058), (0.195, 0.105, -0.04)], secondaries=7, primaries=6, chord=0.088, width=0.0125, long=0.35, size=0.25, flight=['#565b62', '#62676e'], covert=['#70767d', '#7c8289'], arm=['#868c92', '#7a8087'], tip='#c4c6c6')
OL = dict(joints=[(0.09, 0.37, 0.0), (0.3, 0.39, -0.05), (0.48, 0.39, -0.06), (0.62, 0.38, -0.02)], secondaries=10, primaries=7, chord=0.29, width=0.032, long=0.32, size=0.8, flight=['#6f665a', '#8e8576'], covert=['#857b6d', '#a0978a'], arm=['#8f8577', '#7b7164'], tip='#b9b0a1')
bird('eagle', 1, eagle_body, paint_plain('#2a211a', None, '#efece5', -0.24, '#372c22'), None, None, E2, hair=0.006, cell=0.006, bones=bird_bones([(0, 0, 0), (0, 0.04, -0.26), (0, 0.05, -0.45)], E2['joints'], [(0, 0, 0.26), (0, 0, 0.5)]), tail=fan((0, 0.0, 0.24), 9, 0.28, 0.034, ['#f1eee8', '#e8e4db'], None, 0.46), parts=[
    ('body', eagle_body, paint_plain('#2a211a', None, '#efece5', -0.24, '#372c22'), ((-0.14, -0.14, -0.48), (0.14, 0.14, 0.36)), 1, 1000), ('beak', beakf((0, 0.048, -0.44), (0, 0.04, -0.505), 0.022, 0.027), '#dba42a', ((-0.04, 0.0, -0.53), (0.04, 0.09, -0.4)), 0.4, 80, 'head'), ('eye', eyes((0.041, 0.066, -0.416), 0.0075), '#e2c04a', ((-0.055, 0.05, -0.43), (0.055, 0.08, -0.4)), 0.3, 40, 'head'), ('feet', lambda p: limb(mirror(p), A([0.032, -0.05, 0.17]), A([0.026, -0.042, 0.262]), 0.0095, 0.013), '#c79a3c', ((-0.07, -0.11, 0.12), (0.07, -0.04, 0.3)), 0.7, 60, 'body')])
bird('raven', 1, raven_body, None, None, None, RV, hair=0.004, cell=0.004, bones=bird_bones([(0, 0.2, 0), (0, 0.285, -0.118), (0, 0.345, -0.2)], RV['joints'], [(0, 0.168, 0.135), (0, 0.145, 0.31)], 0.6), tail=fan((0, 0.166, 0.13), 7, 0.2, 0.0185, ['#0c0d12', '#111218'], None, 0.26, -0.15), parts=[
    ('body', raven_body, paint_plain('#0d0e13', None, None, 0, '#14161e'), ((-0.11, 0.055, -0.23), (0.11, 0.42, 0.2)), 1, 800), ('beak', beakf((0, 0.34, -0.195), (0, 0.332, -0.262), 0.016, 0.008), '#17171a', ((-0.03, 0.3, -0.3), (0.03, 0.375, -0.165)), 0.5, 60, 'head'), ('eye', eyes((0.0285, 0.35, -0.178), 0.0052), '#050404', ((-0.04, 0.34, -0.19), (0.04, 0.365, -0.165)), 0.35, 40, 'head'),
    ('feet', feet(0.03, 0.1, 0.0, 0.012, 0.005, 0.045), '#131416', ((-0.09, -0.006, -0.06), (0.09, 0.12, 0.06)), 0.45, 200, 'body')])
bird('jay', 1, jay_body, None, None, None, JY, hair=0.006, cell=0.0026, bones=bird_bones([(0, 0.09, 0), (0, 0.13, -0.05), (0, 0.145, -0.12)], JY['joints'], [(0, 0.078, 0.09), (0, 0.06, 0.2)], 0.3), tail=fan((0, 0.076, 0.085), 5, 0.13, 0.012, ['#666b72', '#5a5f66'], '#c9cac8', 0.16, -0.1), parts=[
    ('body', jay_body, paint_jay, ((-0.055, 0.025, -0.13), (0.055, 0.19, 0.14)), 1, 900), ('beak', beakf((0, 0.142, -0.11), (0, 0.139, -0.138), 0.0075), '#191a1c', ((-0.015, 0.125, -0.15), (0.015, 0.16, -0.095)), 0.4, 40, 'head'), ('eye', eyes((0.0285, 0.149, -0.09), 0.0042), '#070505', ((-0.04, 0.14, -0.1), (0.04, 0.16, -0.08)), 0.35, 40, 'head'), ('feet', feet(0.017, 0.06, 0.0, 0.012, 0.0032, 0.026), '#1c1d1f', ((-0.045, -0.004, -0.035), (0.045, 0.075, 0.045)), 0.45, 200, 'body'),
    ('folded', folded((0.036, 0.098, 0.03), (0.0125, 0.03, 0.078), -0.17, 0), paint_wing('#6a6f76', '#53585f', '#b9bcbc', None, 260), ((-0.06, 0.03, -0.07), (0.06, 0.15, 0.14)), 0.9, 460)])
bird('grouse', 1, grouse_body, None, None, None, GR, hair=0.008, cell=0.0036, bones=bird_bones([(0, 0.15, 0), (0, 0.225, -0.115), (0, 0.29, -0.19)], GR['joints'], [(0, 0.128, 0.12), (0, 0.11, 0.26)], 0.5), tail=fan((0, 0.126, 0.115), 11, 0.145, 0.0155, ['#6d5339', '#5c4630'], '#17120e', 0.3, -0.05), parts=[
    ('body', grouse_body, paint_grouse, ((-0.1, 0.03, -0.19), (0.1, 0.335, 0.19)), 1, 1700), ('beak', beakf((0, 0.281, -0.168), (0, 0.274, -0.191), 0.0085, 0.004), '#2b2622', ((-0.018, 0.255, -0.205), (0.018, 0.3, -0.155)), 0.4, 50, 'head'), ('eye', eyes((0.0235, 0.29, -0.152), 0.0046), '#0a0706', ((-0.035, 0.28, -0.162), (0.035, 0.3, -0.142)), 0.35, 40, 'head'), ('feet', feet(0.034, 0.06, 0.0, 0.012, 0.0062, 0.04), '#7f6f5b', ((-0.085, -0.008, -0.05), (0.085, 0.075, 0.065)), 0.6, 220, 'body'),
    ('folded', folded((0.07, 0.158, 0.02), (0.026, 0.055, 0.125), -0.16, 0), paint_wing('#6a5239', '#3b2c1e', '#c0a985', None, 170), ((-0.12, 0.05, -0.12), (0.12, 0.23, 0.2)), 0.9, 700)])
bird('owl', 1, owl_body, None, None, None, OL, hair=0.013, cell=0.0055, bones=bird_bones([(0, 0.28, 0), (0, 0.46, 0.0), (0, 0.6, 0)], OL['joints'], [(0, 0.12, 0.07), (0, -0.05, 0.14)]), tail=fan((0, 0.12, 0.075), 7, 0.21, 0.021, ['#7a7063', '#968c7d'], None, 0.12, -2.2, A([0, 0.4, 1.0]) / 1.077), parts=[
    ('body', owl_body, paint_owl, ((-0.17, 0.0, -0.16), (0.17, 0.66, 0.16)), 1, 2200), ('eye', eyes(OW + A([0.05, 0.012, -0.104]), 0.017), '#e3b432', ((-0.08, 0.48, -0.15), (0.08, 0.54, -0.1)), 0.3, 100, 'head'), ('pupil', eyes(OW + A([0.0515, 0.012, -0.1165]), 0.0092), '#050403', ((-0.08, 0.49, -0.15), (0.08, 0.535, -0.105)), 0.25, 70, 'head'), ('beak', beakf(OW + A([0, 0.0, -0.118]), OW + A([0, -0.028, -0.134]), 0.0125, 0.012), '#cda33c', ((-0.03, 0.42, -0.18), (0.03, 0.53, -0.1)), 0.4, 60, 'head'), ('feet', feet(0.04, 0.06, 0.0, -0.01, 0.012, 0.045), '#b8ad9c', ((-0.1, -0.012, -0.085), (0.1, 0.08, 0.055)), 0.6, 200, 'body'),
    ('folded', folded((0.092, 0.285, 0.022), (0.05, 0.125, 0.225), -1.28, 0), paint_wing('#7d7366', '#574e43', '#c7beaf', None, 95), ((-0.17, -0.02, -0.14), (0.17, 0.45, 0.2)), 0.9, 700)])
bird('loon', 1, loon_body, None, None, None, None, hair=0.0, cell=0.0058, bones=bird_bones([(0, 0.03, 0), (0, 0.16, -0.27), (0, 0.29, -0.36)], None, [(0, 0.05, 0.33), (0, 0.04, 0.42)], 0.8), tail=fan((0, 0.055, 0.32), 5, 0.1, 0.018, ['#0f1315'], None, 0.2), parts=[
    ('body', loon_body, paint_loon, ((-0.17, -0.11, -0.4), (0.17, 0.35, 0.43)), 1, 1900), ('beak', beakf((0, 0.285, -0.365), (0, 0.276, -0.45), 0.0135), '#1a1f22', ((-0.02, 0.255, -0.47), (0.02, 0.31, -0.34)), 0.4, 60, 'head'), ('eye', eyes((0.0325, 0.297, -0.345), 0.0065), '#a3161a', ((-0.045, 0.285, -0.36), (0.045, 0.31, -0.33)), 0.3, 40, 'head'),
    ('folded', folded((0.092, 0.06, 0.08), (0.048, 0.062, 0.25), -0.04, 0), paint_plain('#12171a'), ((-0.18, -0.03, -0.2), (0.18, 0.15, 0.4)), 0.9, 500)])

FLESH = {'body', 'folded', 'ear'}
def solid(name, k):
    s = SPEC[name]; q = s['parts'][k]; part, f, col, (lo, hi), fine, tris = q[:6]; h = s['cell'] * fine; lo, hi = A(lo, float), A(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f(c) for c in np.array_split(P, max(1, len(P) // 150000))]).reshape(n)
    if part in FLESH: D = gaussian_filter(D, 0.8)
    for a in range(3): e = np.moveaxis(D, a, 0); e[0] = np.maximum(e[0], h * 0.5); e[-1] = np.maximum(e[-1], h * 0.5)
    V, F, _, _ = marching_cubes(D, 0.0, spacing=(h,) * 3, gradient_direction='ascent'); V = V + lo
    m = coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2); _, pt = connected_components(m, False); sz = np.bincount(pt[F[:, 0]]); F = F[sz[pt[F[:, 0]]] > sz.max() / 30]; used, F = np.unique(F, return_inverse=True); V, F = V[used], F.reshape(-1, 3)
    v, i = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=max(0.0, 1 - tris / len(F)), agg=3); v = v.astype(float)
    e = h * 1.1; G = np.stack([f(v + e * a) - f(v - e * a) for a in np.eye(3)], 1); N = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
    tri = v[i]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (dot(fn, N[i].mean(1)) < 0).mean() > 0.5: i = i[:, ::-1]; fn = -fn
    vn = np.zeros_like(v)
    for c in range(3): np.add.at(vn, i[:, c], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12); N = N * 0.6 + vn * 0.4; N[dot(N, vn) < 0.3] = vn[dot(N, vn) < 0.3]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    C = col(v, N) if callable(col) else np.tile(rgb(col), (len(v), 1))
    if part in FLESH:                                                      # shade where one part of it faces another
        body = s['parts'][0][1] if part != 'ear' else f; ao = np.ones(len(v)); L = np.ptp(v[:, 2])
        for reach, k2 in ((0.012 * L, 0.35), (0.04 * L, 0.35), (0.1 * L, 0.35)): ao *= 1 - k2 * np.clip(1 - body(v + N * reach) / reach, 0, 1)
        C = C * np.clip(ao, 0.25, 1)[:, None]
    return v, i, N, C

def bone_weights(s, part, v, F, only):
    B = s['bones']; names = [b[0] for b in B]
    if only: return np.tile([1.0, 0, 0, 0], (len(v), 1)), np.tile([names.index(only), 0, 0, 0], (len(v), 1))
    W = np.zeros((len(v), max(4, len(B))))
    if part == 'ear': r = v[:, 0] > 0; W[:, names.index('earR')] = r; W[:, names.index('earL')] = ~r; top = np.argsort(-W, axis=1)[:, :4]; return np.take_along_axis(W, top, 1), top
    for k, (n, _, a, e, r) in enumerate(B):
        if s.get('bird') and n.startswith('wing'): continue
        if part == 'folded' and n != 'body': continue
        d = limb(v, a, e, 0, 0) / r; W[:, k] = 1 / np.maximum(d, 0.22) ** 5
        if n[0] in 'FH' and len(n) == 3: W[:, k] *= step(-0.02, 0.02, v[:, 0] * np.sign(a[0]) / r)
        if n.startswith('ear'): W[:, k] *= (v[:, 0] * a[0] > 0) * step(-0.05, 0.25, ((v - a) @ (e - a)) / dot(e - a, e - a))
        if n == 'head' or n.startswith('neck'): W[:, k] *= step(0.35, -0.15, ((v - a) @ (a - e)) / dot(e - a, e - a))
    W /= W.sum(1, keepdims=True)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); m = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(v),) * 2).tocsr(); deg = np.maximum(np.asarray(m.sum(1)), 1)
    for _ in range(4): W = W * 0.4 + (m @ W) / deg * 0.6
    top = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, top, 1); return w / w.sum(1, keepdims=True), top

def comb(s, part, v, N, J):
    """Which way the hair lies and how long it is, as one arrow (metres)."""
    if part not in FLESH or not s['hair']: return np.zeros_like(v)
    B = s['bones']; d = np.tile([0.0, -0.45, 1.0], (len(v), 1)); L = np.full(len(v), s['hair']); near = J[:, 0]
    for k, (n, _, a, e, r) in enumerate(B):
        m = near == k
        if n[0] in 'FH' and len(n) == 3: d[m] = (e - a) / np.linalg.norm(e - a) + [0, 0, 0.25]; L[m] *= (0.8, 0.45, 0.22, 0.15)[int(n[2])]
        elif n == 'head': t = np.clip(((v[m] - a) @ (e - a)) / dot(e - a, e - a), 0, 1); d[m] = a - e; L[m] *= 0.42 - 0.34 * t
        elif n.startswith('ear'): d[m] = e - a; L[m] *= 0.25
        elif n.startswith('neck'): L[m] *= 1.25
        elif n.startswith('tail'): d[m] = e - a; L[m] *= 1.4
        elif s.get('bird') and n == 'body': d[m] = [0, -0.2, 1.0]
    d = d - N * dot(d, N)[:, None] * 0.8; return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9) * L[:, None]

def report(name, out):
    print(name, *(f'{q[0]} {len(q[2])}' for q in out), 'triangles', sum(len(q[2]) for q in out), 'corners', sum(len(q[1]) for q in out), flush=True); return name, out
def one(name):
    s = SPEC[name]; out = []; names = [b[0] for b in s['bones']]
    for k, q in enumerate(s['parts']):
        v, i, N, C = solid(name, k); only = q[6] if len(q) > 6 else None; w, j = bone_weights(s, q[0], v, i, only)
        out.append((q[0], v, i, N, C, w, j, comb(s, q[0], v, N, j)))
    if s.get('bird'):
        vs, fs, cs, at = [], [], [], 0
        for V, F, C in s['tail']: vs.append(V); fs.append(F + at); cs.append(C); at += len(V)
        V, F, C = (np.concatenate(q) for q in (vs, fs, cs)); one4 = lambda b: (np.tile([1.0, 0, 0, 0], (len(b), 1)), np.stack([b, b * 0, b * 0, b * 0], 1))
        flat = A([0, 1.0, 0]) if name != 'owl' else A([0, 0.37, 0.93]); w, j = one4(np.full(len(V), names.index('tail'))); out.append(('tail', V, F, np.tile(flat, (len(V), 1)), C, w, j, V * 0))
        if not s['wing']: return report(name, out)
        V, F, C, B = spread(s['wing'])
        for sd, n in ((1, 'R'), (-1, 'L')): w, j = one4(np.array([names.index(f'wing{n}{b}') for b in B])); out.append(('spread', V * [sd, 1, 1], F if sd > 0 else F[:, ::-1], np.tile([0, 1.0, 0], (len(V), 1)), C, w, j, V * 0))
    return report(name, out)


if __name__ == '__main__':
    names = sys.argv[1:] or list(SPEC)
    with ProcessPoolExecutor(4) as ex: made = list(ex.map(one, names))
    head, blob = [], b''
    for name, parts in made:
        s = SPEC[name]; groups = {'body': 0, 'folded': 1, 'antler': 1, 'spread': 2}; parts = sorted(parts, key=lambda q: groups.get(q[0], 0)); runs = [0, 0, 0]; V, I, N, C, WW, J, H, G, at = [], [], [], [], [], [], [], [], 0
        for part, v, i, n, c, w, j, h in parts:
            runs[groups.get(part, 0)] += len(i) * 3; V.append(v); I.append(i + at); N.append(n); C.append(c); WW.append(w); J.append(j); H.append(h); G.append(np.full(len(v), 4 if name == 'loon' and part == 'folded' else 5 if name == 'eagle' and part == 'tail' else {'eye': 2, 'nose': 2, 'pupil': 2}.get(part, 1 if part in FLESH else 0))); at += len(v)
        V, I, N, C, WW, J, H, G = (np.concatenate(q) for q in (V, I, N, C, WW, J, H, G)); size = float(np.abs(V).max()); hair = max(1e-6, float(np.abs(H).max())); w8 = np.floor(WW * 255 + 0.5).astype(int); w8[:, 0] += 255 - w8.sum(1)
        bs = s['bones']; idx = {b[0]: k for k, b in enumerate(bs)}
        head.append(dict(name=name, corners=len(V), runs=runs, size=size, hair=hair, bones=[[n, idx[p] if p else -1, *[round(float(x), 4) for x in a], *[round(float(x), 4) for x in e]] for n, p, a, e, _ in bs]))
        blob += np.round(V / size * 32767).astype('<i2').tobytes() + I.astype('<u2').tobytes() + np.round(N * 127).astype('i1').tobytes() + np.round(np.clip(C, 0, 1) * 255).astype('u1').tobytes() + J.astype('u1').tobytes() + w8.astype('u1').tobytes() + np.round(H / hair * 127).astype('i1').tobytes() + G.astype('u1').tobytes()
        blob += b'\0' * (-len(blob) % 4)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); out = os.path.join(HERE, '..', 'src', 'art', 'beasts.bin') if len(names) == len(SPEC) else '/tmp/beasts.bin'
    open(out, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(out, (len(h) + len(blob)) // 1024, 'KB')
