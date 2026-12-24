"""The wolf: an Alaskan grey one in his winter coat, big-headed and narrow-chested on long legs."""
from sculpt import *
from beasts import *
from figure import spin
from deer_form import ml, far, lids, patchy, at, line, groove, rope
W_EYE, W_R, W_NOSE = (0.0455, 0.0225, -0.0885), 0.0118, (0, -0.0385, -0.2585)
F = [(0.07, 0.66, -0.3, 0.078), (0.084, 0.47, -0.225, 0.047), (0.076, 0.25, -0.295, 0.0275), (0.076, 0.08, -0.28, 0.0245), (0.078, 0.032, -0.325, 0.03)]
H = [(0.066, 0.655, 0.31, 0.098), (0.088, 0.46, 0.2, 0.066), (0.078, 0.255, 0.41, 0.0265), (0.078, 0.08, 0.355, 0.0245), (0.08, 0.032, 0.305, 0.029)]
PAW = (-0.322, 0.312)
def lip(oz): return -0.0655 + 0.04 * (oz + 0.22) - 0.007 * bump(oz, -0.235, 0.02) + 0.09 * np.clip(oz + 0.13, 0, 1)

def wolf_head(o):
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.075, 0.0, 0.088, 0.088), (0.015, 0.01, 0.09, 0.077), (-0.04, 0.01, 0.078, 0.067), (-0.085, -0.003, 0.0565, 0.0535), (-0.125, -0.02, 0.0465, 0.0455), (-0.18, -0.032, 0.0425, 0.0405), (-0.225, -0.0385, 0.0385, 0.0365), (-0.243, -0.042, 0.031, 0.029)], 34)
    h = smin(h, ball(q, A([0.036, 0.052, 0.0]), [0.034, 0.034, 0.055]), 0.03); h += 0.0045 * bump(ox, 0, 0.011) * step(0.035, 0.06, oy) * step(0.02, -0.02, oz) * step(-0.12, -0.08, oz)          # temples, and the furrow of the brow
    h = smin(h, ball(spin(q, A([0.076, -0.028, 0.025]), x=0.3), A([0.076, -0.028, 0.025]), [0.042, 0.078, 0.06]), 0.035)      # cheeks, deep in fur
    h = smin(h, ball(q, A([0.05, -0.035, -0.035]), [0.028, 0.042, 0.042]), 0.025)                                  # jaw muscle
    h = smin(h, rope(q, (0.052, -0.045, 0.0, 0.028), (0.04, -0.064, -0.055, 0.023), (0.025, -0.0775, -0.13, 0.021), (0.0115, -0.082, -0.213, 0.0175)), 0.016)      # lower jaw
    h = smin(h, rope(q, (0.022, -0.03, -0.05, 0.036), (0.018, -0.045, -0.13, 0.0295), (0.0145, -0.052, -0.213, 0.0245)), 0.014)       # lips, full
    h = smin(h, rope(q, (0.07, -0.002, -0.005, 0.014), (0.06, -0.004, -0.06, 0.0135), (0.039, -0.016, -0.115, 0.008)), 0.022)       # cheekbone
    h = smin(h, rope(q, (0.052, 0.05, -0.045, 0.016), (0.041, 0.043, -0.088, 0.0105), (0.024, 0.022, -0.112, 0.008)), 0.017)        # brow, falling to the nose
    e = A(W_EYE); h = smax(h, -ball(q, e + [0.0085, -0.0005, -0.0135], [0.0145, 0.0105, 0.0155]), 0.007); h = smin(h, lids(q, W_EYE, W_R + 0.0007, 0.0086, 0.42, 11.0), 0.0032)
    s = step(-0.092, -0.112, oz); h += 0.0045 * bump(oy, lip(oz), 0.0032) * s - 0.0015 * bump(oy, lip(oz) + 0.008, 0.005) * s
    h += groove(q, (0.03, -0.012, -0.12), (0.0285, -0.026, -0.215), 0.011, 0.0022)
    return smin(h, ball(o, A([0, -0.039, -0.2465]), [0.023, 0.019, 0.0155]), 0.009)
def wolf_(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.43, 0.67, 0.07, 0.088), (0.32, 0.68, 0.11, 0.128), (0.12, 0.662, 0.112, 0.142), (-0.12, 0.64, 0.12, 0.18), (-0.3, 0.655, 0.112, 0.188), (-0.43, 0.7, 0.092, 0.16)])
    d = smin(d, sweep(p, [(-0.27, 0.7, 0.108, 0.165), (-0.41, 0.738, 0.12, 0.172), (-0.53, 0.782, 0.12, 0.148), (-0.63, 0.82, 0.103, 0.118)], 26), 0.06)           # a short thick neck under its ruff
    d = smin(d, ball(spin(m, A([0.082, 0.68, -0.27]), x=0.3), A([0.082, 0.68, -0.27]), [0.042, 0.155, 0.075]), 0.035); d = smin(d, ball(m, A([0.092, 0.565, -0.25]), [0.032, 0.085, 0.055]), 0.028)     # shoulder blade, and the muscle behind the arm
    d = smin(d, ball(m, A([0.07, 0.6, -0.36]), [0.04, 0.05, 0.045]), 0.035)
    d = smin(d, ball(spin(m, A([0.072, 0.605, 0.31]), x=-0.3), A([0.072, 0.605, 0.31]), [0.054, 0.17, 0.112]), 0.04); d = smin(d, rope(m, (0.075, 0.71, 0.22, 0.045), (0.094, 0.5, 0.205, 0.042)), 0.035)     # haunch
    d = smin(d, chain(p, F), 0.028); d = smin(d, chain(p, H), 0.035)
    d = smin(d, rope(m, (0.09, 0.47, 0.265, 0.04), (0.082, 0.36, 0.35, 0.025), (0.078, 0.275, 0.428, 0.0125)), 0.024); d = smin(d, ball(m, A([0.078, 0.268, 0.425]), [0.014, 0.022, 0.015]), 0.012)            # calf, and the point of the hock
    d = smin(d, rope(m, (0.086, 0.44, -0.235, 0.036), (0.079, 0.31, -0.275, 0.024)), 0.02); d = smin(d, ball(m, A([0.088, 0.485, -0.19]), [0.018, 0.026, 0.019]), 0.018); d = smin(d, ball(m, A([0.076, 0.235, -0.297]), [0.028, 0.035, 0.027]), 0.014)
    for fz in PAW:                                                                                               # big long-toed feet
        d = smin(d, ball(m, A([0.079, 0.037, fz]), [0.0425, 0.034, 0.056]), 0.018); u = (m[:, 0] - 0.079) / 0.0145; f = None
        for k in (-1.5, -0.5, 0.5, 1.5): c = fz - 0.05 + 0.0045 * k * k; t = rope(m, (0.079 + k * 0.0125, 0.045, c + 0.03, 0.013), (0.079 + k * 0.0172, 0.0225, c - 0.011, 0.0142)); f = t if f is None else np.minimum(f, t)
        d = smin(d, f, 0.005)
    d += groove(m, (0.1, 0.75, -0.17), (0.115, 0.52, -0.18), 0.025, 0.006) + 0.01 * bump(z, 0.14, 0.055) * step(0.66, 0.52, y) * step(0.03, 0.09, ax) + groove(m, (0.12, 0.66, 0.36), (0.115, 0.46, 0.31), 0.018, 0.005)
    d = smin(d, wolf_head(p - WH), 0.034)
    tail = sweep(p, [(0.4, 0.715, 0.034, 0.034), (0.475, 0.63, 0.047, 0.045), (0.53, 0.5, 0.062, 0.058), (0.55, 0.38, 0.063, 0.058), (0.555, 0.28, 0.044, 0.042), (0.556, 0.22, 0.012, 0.012)])
    return smin(d, tail, 0.03) + 0.003 * smooth_noise(p, 12, 2) * step(0.35, 0.55, y) * step(-0.62, -0.5, z)

W_EAR = (0.053, 0.046, 0.022), (0.08, 0.148, 0.03)
def w_axes(p):
    m = mirror(p - WH); a, b = A(W_EAR[0]), A(W_EAR[1]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.45, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; return o @ ax / l, o @ s, o @ f, l, f
def wolf_ear_(p):
    """Short, thick and furred, broad at the root, rounded at the tip."""
    T, u, v, l, _ = w_axes(p); t = np.clip(T, 0, 1); hw = 0.041 * np.interp(t, [0, 0.2, 0.45, 0.65, 0.82, 0.93, 1], [0.95, 1.0, 0.92, 0.74, 0.5, 0.29, 0.06]); r = np.abs(u) / hw; c = 0.85 - 0.4 * t
    v = v + 0.006 * t * t - c * hw * np.clip(r, 0, 1.2) ** 2 * 0.75; th = 0.0062 - 0.0026 * np.clip(r, 0, 1) - 0.0012 * t; return smax(smax(np.abs(v) / np.sqrt(1 + (1.5 * c * np.clip(r, 0, 1)) ** 2) - th, np.abs(u) - hw, 0.004), np.maximum((-T - 0.16) * l, (T - 1) * l), 0.004)
def wolf_nose(p):
    q = mirror(p - WH - A(W_NOSE)); d = ball(q, A([0, 0, 0]), [0.0222, 0.0165, 0.0135]); d = smax(d, -smin(ball(q, A([0.0102, 0.0005, -0.0125]), [0.0064, 0.0058, 0.0105]), ml(q, (0.013, -0.001, -0.0095), (0.0215, -0.0045, -0.002), 0.003, 0.0018), 0.002), 0.002); d = d + 0.002 * bump(q[:, 0], 0, 0.0014) * step(0, -0.004, q[:, 1])
    e = mirror(p - WH) - A(W_EYE); a = A([0.66, -0.05, -0.75]); t = e @ a; return np.minimum(d, smax(smax(np.linalg.norm(e, axis=1) - W_R - 0.0004, np.linalg.norm(e - np.outer(t, a), axis=1) - 0.0044, 0.0004), 0.0075 - t, 0.0004))       # and the pupils: as black and as wet
def wolf_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz in PAW:
        for k in (-1.5, -0.5, 0.5, 1.5): a = A([0.079 + k * 0.0172, 0.0235, fz - 0.0705 + 0.0045 * k * k]); d = np.minimum(d, limb(m, a, a + A([0, -0.013, -0.02]), 0.0046, 0.0014))
    return d

# ---- how the hair lies, and its colours
def wolf_flow(p):
    y, z = p[:, 1], p[:, 2]; o = p - WH; d = np.tile([0.0, -0.32, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.75, 0.8], step(-0.3, -0.45, z) * step(0.86, 0.72, y)); d = to(d, [0, -1.0, 0.5], step(0.18, 0.34, z) * step(0.7, 0.56, y)); d = to(d, [0, -1.0, 0.28], step(0.5, 0.38, y)); d = to(d, [0, -1.0, 0.35], step(0.4, 0.46, z) * step(0.74, 0.68, y))
    k = step(0.05, -0.02, o[:, 2]) * step(-0.62, -0.67, z); d = to(d, [0, 0.12, 1.0], k); s = np.sign(p[:, 0]) * step(0.1, -0.03, o[:, 2]) * step(-0.52, -0.62, z) * step(0.05, 0.0, o[:, 1]) * step(-0.12, -0.05, o[:, 2]); d[:, 0] += 0.55 * s; d[:, 1] -= 0.45 * np.abs(s); return d
def wolf_clumps(V, N):
    """The coat in soft clumps along the way it lies, dark-tipped on the back: tone, and how far it stands up."""
    hd = step(-0.68, -0.76, V[:, 2]); leg = step(0.46, 0.34, V[:, 1]) * (V[:, 2] < 0.46); fine = np.maximum(hd, leg); d = wolf_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = 0.0; s = (0.0085 - 0.0058 * hd - 0.004 * leg)[:, None]
    for i in range(-5, 6): q = V + d * s * i; k = k + noise(q, 62, 3) * (1 - fine) + noise(q, 190, 3) * fine
    k = np.clip(k / (k.std() + 1e-9), -2.2, 2.2); a = step(0.15, 0.6, tl) * (1 - np.maximum(step(0.03, 0.022, far(V - WH, W_NOSE)), step(0.021, 0.016, far(mirror(V - WH), W_EYE))))
    return a * k * (0.15 - 0.04 * hd - 0.06 * leg) * (1 - 0.6 * step(-0.74, -0.78, V[:, 2])), a * 0.0008 * k * (1 - 0.6 * hd) * (1 - 0.55 * leg)
def col_wolf(p, n):
    x, y, z = p.T; o = p - WH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = smooth_noise(p, 7, 3); w2 = smooth_noise(p, 19, 5); hd = step(-0.62, -0.69, z); tail = step(0.43, 0.48, z) * step(0.7, 0.62, y); body = (1 - hd) * (1 - tail); ny = n[:, 1]; inner = -n[:, 0] * np.sign(x)
    c = np.tile(rgb('#69625c'), (len(p), 1)); c = lay(c, '#7f7364', step(0.72, 0.56, y + 0.05 * w) * 0.7); c = lay(c, '#8c765b', bump(y + 0.03 * w, 0.6, 0.07) * (0.35 + 0.3 * w) * body)
    top = step(0.66, 0.85, y + 0.055 * w + 0.02 * w2 - 0.05 * step(-0.35, -0.6, z)); c = lay(c, '#33302e', top * body * 0.85); c = lay(c, '#262322', step(0.35, 1.0, ny + 0.2 * w) * step(0.62, 0.72, y) * body * (0.55 + 0.25 * w2)); c = lay(c, '#3d3835', bump(z + 0.25 * (y - 0.7), -0.2, 0.05) * step(0.52, 0.68, y) * (0.35 + 0.2 * w) * body)       # dark-tipped saddle, and a line behind the shoulder
    c = lay(c, '#958b80', bump(z + 0.2 * (y - 0.7), -0.38, 0.07) * step(0.6, 0.7, y) * step(0.9, 0.8, y) * (0.4 + 0.25 * w) * body); c = lay(c, '#b5a993', step(-0.1, -0.8, ny + 0.2 * w2) * step(0.36, 0.44, y) * body * 0.75)
    c = lay(c, '#b9ab97', step(-0.15, -0.75, n[:, 2] - 0.4 * ny + 0.2 * w) * step(-0.36, -0.46, z) * step(0.86, 0.76, y) * body * 0.6)                          # bib
    leg = step(0.48, 0.34, y + 0.03 * w) * (z < 0.46); c = lay(c, '#86745d', leg * 0.88); c = lay(c, '#b9ab96', leg * step(0.1, 0.8, inner + 0.2 * w2) * 0.6); c = lay(c, '#6d6156', leg * step(0.35, 0.95, -n[:, 2]) * step(0.1, 0.2, y) * (z < 0) * (0.45 + 0.2 * w)); c = lay(c, '#978872', leg * step(0.12, 0.05, y) * 0.5)
    c = lay(c, '#544d46', tail * 0.8); c = lay(c, '#a09280', tail * step(0.1, -0.7, n[:, 2]) * 0.55); c = lay(c, '#1f1b1a', tail * step(0.38, 0.27, y + 0.03 * w) * 0.92); c = lay(c, '#2b2725', tail * bump(y, 0.58, 0.045) * step(0, 0.6, n[:, 2]) * 0.65)
    # The face: grey-brown crown, dark line from the eyes back, pale cheeks and lips, a cinnamon nose.
    c = lay(c, '#574e46', hd * 0.92); c = lay(c, '#453e39', hd * step(0.03, 0.075, oy + 0.008 * w2) * step(-0.12, -0.05, oz) * (0.75 + 0.15 * w)); c = lay(c, '#5c4f43', hd * step(-0.085, -0.125, oz) * step(-0.045, -0.015, oy) * 0.75); c = lay(c, '#352d27', hd * bump(ox := o[:, 0], 0, 0.019) * step(-0.1, -0.14, oz) * step(0.2, 0.8, ny) * 0.5)
    white = np.maximum(step(-0.012, -0.034, oy + 0.32 * np.clip(-oz - 0.1, 0, 1) + 0.006 * w2) * step(0.05, 0.0, oz + 0.02 * w), bump(far(q, (0.082, -0.05, 0.02)) , 0, 0.04) * 0.6); c = lay(c, '#c3b8a8', hd * white * 0.85)
    c = lay(c, '#cbbfae', hd * bump(far(q, (0.036, 0.055, -0.078)), 0, 0.0105) * 0.45); c = lay(c, '#9a8c79', hd * bump(far(q, (0.058, 0.0, -0.085)), 0, 0.013) * 0.3); c = lay(c, '#3a322c', hd * bump(line(q, (0.044, 0.036, -0.092), (0.062, 0.044, -0.06))[0], 0, 0.0075) * 0.6); c = lay(c, '#4a423b', hd * bump(oz - 0.25 * oy, 0.0, 0.034) * step(-0.05, 0.0, oy) * 0.6)
    e = q - A(W_EYE); sl = e[:, 1] - 0.42 * e[:, 2]; r = np.hypot(sl * 1.5, e[:, 2]); c = lay(c, '#14100e', step(0.0165, 0.012, r) * step(0.02, 0.03, q[:, 0]) * 0.92); c = lay(c, '#2a231f', hd * (bump(line(q, (0.036, 0.013, -0.104), (0.028, 0.0, -0.12))[0], 0, 0.0042) + bump(line(q, (0.054, 0.029, -0.074), (0.066, 0.035, -0.052))[0], 0, 0.005)) * 0.65)
    low = oy - lip(oz); s = step(-0.092, -0.115, oz); c = lay(c, '#191210', hd * bump(low, 0, 0.003) * s * 0.88); c = lay(c, '#8f8172', hd * bump(low, 0.012, 0.007) * step(-0.17, -0.2, oz) * 0.35); c = lay(c, '#171210', step(0.0265, 0.021, far(o, W_NOSE)) * 0.92)
    return patchy(p, c, 13, 0.12)
def col_wolf_ear(p, n):
    t, u, _, _, f = w_axes(p); nn = n * np.stack([np.sign(p[:, 0]), p[:, 0] * 0 + 1, p[:, 0] * 0 + 1], 1); inside = step(-0.05, 0.4, nn @ f); w = smooth_noise(p, 28); c = np.tile(rgb('#675545'), (len(p), 1)); c = lay(c, '#4c423b', step(0.3, 0.95, t) * (0.55 + 0.2 * w)); c = lay(c, '#8f806d', inside * 0.85); c = lay(c, '#6d5f54', inside * bump(u, 0, 0.014) * step(0.95, 0.4, t) * 0.8); c = lay(c, '#c2b6a5', inside * step(0.014, 0.03, np.abs(u) + 0.005 * w) * step(0.95, 0.7, t) * 0.7); c = lay(c, '#54483f', inside * step(-0.1, 0.7, noise(np.stack([u * 5, t * 0.05, u * 0], 1), 60, 3)) * 0.55); c = lay(c, '#4a4039', inside * step(0.35, 0.0, t) * bump(u, 0, 0.022) * 0.7); return lay(c, '#2b2522', step(0.86, 1.0, t) * 0.6)
def coat_wolf(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - WH; body = (z < 0.45); L = np.full(len(V), 0.064); L += 0.034 * step(-0.3, -0.42, z) * step(0.5, 0.6, y); L += 0.012 * step(0.6, 0.48, y) * step(0.36, 0.44, y) * (z < 0.12); L *= 1 - 0.2 * step(0.12, 0.25, z) * body
    leg = step(0.47, 0.32, y) * body; L *= 1 - 0.58 * leg * (1 - 0.55 * step(-0.1, 0.7, N[:, 2]) * step(0.1, 0.2, y)); L += 0.02 * step(0.44, 0.5, z) * step(0.74, 0.66, y); hd = step(-0.62, -0.7, z); L *= 1 - 0.38 * hd; L *= 1 - 0.68 * hd * step(0.01, -0.07, o[:, 2])
    bare = np.maximum(step(-0.62, -0.68, z) * step(-0.055, -0.118, o[:, 2] + 0.25 * np.clip(o[:, 1], -0.04, 0.04)), step(0.036, 0.028, far(mirror(o), W_EYE))); return L, (1 - np.maximum(bare, step(0.04, 0.025, y) * body)) * (1 - 0.35 * leg) * (1 + 0.9 * bump(y, 0.46, 0.06) * (z < -0.1))
WOLF = dict(pull=0.03, ears=(0.02, 550), face=lambda V: np.maximum(step(-0.62, -0.71, V[:, 2]), 0.3 * step(0.1, 0.05, V[:, 1])), scale=0.5, coat=coat_wolf, locks=6400, even=True, wide=(0.6, 0.013), lift=0.11, vary=0.12, curl=1.84, flow=wolf_flow, clumps=wolf_clumps, settle=0.0016, tufts=0.1, carve=((0.014, 0.7), (0.04, 0.5)), grain=((150, 28, 150), (150, 150, 28)),
    close=(lambda n, V: (V[:, 2] < -0.71) if n == 'body' else np.full(len(V), n == 'ear'), 1.8),
    finer=(([0, 0.07, 0.1, 0.13], [1.7, 1.7, 1.3, 1.0]), ([0.03, 0.07, 0.68, 0.74], [1.5, 1.0, 1.0, 1.7]), ([-0.74, -0.62], [2.2, 1.0])), parts=[
        ('body', wolf_, ((-0.2, -0.02, -0.98), (0.2, 1.0, 0.68)), 0.005, col_wolf, 6600, 0.014), ('ear', wolf_ear_, ((-0.17, 0.83, -0.73), (0.17, 1.01, -0.57)), 0.0018, col_wolf_ear, 560, 0.008),
        ('eye', eyes(WH + A(W_EYE), W_R), at(WH + A([0, 0.0225, -0.0885]), 0.064, 0.017, 0.017), 0.0011, '#8a5a1e', 140, 0.003, 'head'), ('nose', wolf_nose, ((-0.064, 0.77, -0.955), (0.064, 0.875, -0.74)), 0.001, '#0b0808', 300, 0.003, 'head'), ('claw', wolf_claw, ((-0.13, -0.005, -0.44), (0.13, 0.045, 0.25)), 0.0014, '#26201b', 400, 0.003)])
