"""The wolf: an Alaskan grey one in his winter coat, big-headed and narrow-chested on long legs."""
from sculpt import *
from beasts import *
from figure import spin
from deer_form import ml, far, patchy, at, line, groove, rope, eye_cap, eye_seen, face_of
W_EYE, W_R, W_SEEN, W_NOSE = (0.0422, 0.0225, -0.0862), 0.0117, ((0.6, 0.05, -0.798), 0.0049, 0.0126, 0.34), (0, -0.0325, -0.2235)      # the eyes look ahead and aside at once, the outer corners higher
F = [(0.07, 0.66, -0.3, 0.078), (0.084, 0.47, -0.225, 0.047), (0.076, 0.25, -0.295, 0.0275), (0.076, 0.08, -0.28, 0.0245), (0.078, 0.032, -0.325, 0.03)]
H = [(0.066, 0.655, 0.31, 0.098), (0.088, 0.46, 0.2, 0.066), (0.078, 0.255, 0.41, 0.0265), (0.078, 0.08, 0.355, 0.0245), (0.08, 0.032, 0.305, 0.029)]
PAW = (-0.322, 0.312)
def lip(oz, ox):
    """The edge of the upper lip: just under the nose, and from there down to each side and back, over the lower jaw. Drawn level it curls up at the sides, seen from the front, and the wolf smiles."""
    return -0.0565 - 0.5 * np.clip(np.abs(ox) - 0.003, 0, 0.034) - 0.2 * np.clip(oz + 0.19, 0, 0.07)
def wolf_head(o):
    """Broad and wedge-shaped: a flat wide forehead, a slight stop, a deep square muzzle no longer than from the eye to behind the ear, its lips hiding the lower jaw."""
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.085, 0.0, 0.094, 0.09), (0.02, 0.01, 0.1, 0.08), (-0.035, 0.011, 0.089, 0.0675), (-0.078, 0.001, 0.063, 0.0555), (-0.108, -0.015, 0.0495, 0.0475), (-0.15, -0.0265, 0.0425, 0.0415), (-0.187, -0.0325, 0.0385, 0.0355), (-0.209, -0.0365, 0.0315, 0.028)], 34)
    h = smin(h, ball(q, A([0.043, 0.05, -0.008]), [0.038, 0.034, 0.052]), 0.03); h += 0.005 * bump(ox, 0, 0.012) * step(0.03, 0.055, oy) * step(0.02, -0.02, oz) * step(-0.115, -0.08, oz)          # temples, and the furrow of the brow
    h = smin(h, ball(spin(q, A([0.082, -0.04, 0.026]), x=0.3), A([0.082, -0.04, 0.026]), [0.046, 0.086, 0.058]), 0.035)      # cheeks, deep in fur
    h = smin(h, ball(q, A([0.053, -0.036, -0.04]), [0.03, 0.042, 0.042]), 0.028)                                  # jaw muscle
    h = smin(h, rope(q, (0.052, -0.046, 0.0, 0.028), (0.038, -0.0665, -0.05, 0.0235), (0.019, -0.0765, -0.115, 0.0185), (0.0065, -0.0735, -0.175, 0.0135)), 0.016)      # lower jaw, narrower than the lips over it
    h = smin(h, rope(q, (0.03, -0.031, -0.055, 0.035), (0.0225, -0.0435, -0.115, 0.0295), (0.0185, -0.0465, -0.176, 0.0225)), 0.014)       # lips, full
    h = smin(h, rope(q, (0.036, -0.06, -0.065, 0.026), (0.029, -0.0665, -0.11, 0.021), (0.0225, -0.0675, -0.145, 0.0165), (0.015, -0.069, -0.165, 0.013)), 0.016)       # the lips meet over the back of the mouth: open to its corner, it grins
    h = smin(h, rope(q, (0.074, -0.002, -0.005, 0.014), (0.062, -0.004, -0.055, 0.0135), (0.041, -0.015, -0.105, 0.0085)), 0.024)       # cheekbone
    h = smin(h, rope(q, (0.056, 0.048, -0.045, 0.0165), (0.041, 0.041, -0.0845, 0.0108), (0.022, 0.022, -0.108, 0.0085)), 0.018)        # brow, falling to the nose
    e = A(W_EYE); h = smax(h, -ball(q, e + [0.0062, 0.0018, -0.008], [0.0125, 0.0108, 0.0128]), 0.006); h = smin(h, ball(q, e, W_R - 0.0011), 0.0025)
    s = step(-0.085, -0.103, oz); h += 0.003 * bump(oy, lip(oz, ox), 0.0026) * s * (1 - 0.85 * step(-0.18, -0.125, oz)); h += 0.0022 * step(0.001, -0.006, oy - lip(oz, ox)) * step(-0.15, -0.18, oz)
    h += groove(q, (0.028, -0.012, -0.112), (0.027, -0.024, -0.182), 0.011, 0.0018)
    h = smin(h, ball(o, A([0, -0.0725, -0.171]), [0.0165, 0.0115, 0.022]), 0.01)      # chin
    return smin(h, ball(o, A([0, -0.0345, -0.2125]), [0.0225, 0.0185, 0.0145]), 0.009)
def wolf_(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.43, 0.675, 0.072, 0.088), (0.32, 0.676, 0.112, 0.136), (0.12, 0.656, 0.118, 0.16), (-0.12, 0.645, 0.122, 0.185), (-0.3, 0.655, 0.114, 0.19), (-0.43, 0.7, 0.094, 0.162)])
    d = smin(d, sweep(p, [(-0.2, 0.672, 0.1, 0.168), (-0.4, 0.735, 0.12, 0.17), (-0.53, 0.785, 0.123, 0.147), (-0.63, 0.82, 0.106, 0.117)], 26), 0.07)           # a short thick neck under its ruff
    d = smin(d, ball(spin(m, A([0.082, 0.68, -0.27]), x=0.3), A([0.082, 0.68, -0.27]), [0.042, 0.155, 0.075]), 0.035); d = smin(d, ball(m, A([0.092, 0.565, -0.25]), [0.032, 0.085, 0.055]), 0.028)     # shoulder blade, and the muscle behind the arm
    d = smin(d, ball(m, A([0.07, 0.6, -0.36]), [0.04, 0.05, 0.045]), 0.035); d = smin(d, ball(p, A([0, 0.635, -0.395]), [0.088, 0.13, 0.085]), 0.05)      # the breast, full between the shoulders
    d = smin(d, ball(spin(m, A([0.072, 0.605, 0.31]), x=-0.3), A([0.072, 0.605, 0.31]), [0.054, 0.17, 0.112]), 0.04); d = smin(d, rope(m, (0.075, 0.71, 0.22, 0.045), (0.094, 0.5, 0.205, 0.042)), 0.035)     # haunch
    d = smin(d, chain(p, F), 0.028); d = smin(d, chain(p, H), 0.035)
    d = smin(d, rope(m, (0.09, 0.47, 0.265, 0.04), (0.082, 0.36, 0.35, 0.025), (0.078, 0.275, 0.428, 0.0125)), 0.024); d = smin(d, ball(m, A([0.078, 0.268, 0.425]), [0.014, 0.022, 0.015]), 0.012)            # calf, and the point of the hock
    d = smin(d, rope(m, (0.086, 0.44, -0.235, 0.036), (0.079, 0.31, -0.275, 0.024)), 0.02); d = smin(d, ball(m, A([0.088, 0.485, -0.19]), [0.018, 0.026, 0.019]), 0.018); d = smin(d, ball(m, A([0.076, 0.235, -0.297]), [0.028, 0.035, 0.027]), 0.014)
    for fz in PAW:                                                                                               # big long-toed feet
        d = smin(d, ball(m, A([0.079, 0.037, fz]), [0.0395, 0.0285, 0.052]), 0.018); u = (m[:, 0] - 0.079) / 0.0145; f = None
        for k in (-1.5, -0.5, 0.5, 1.5): c = fz - 0.05 + 0.0045 * k * k; t = rope(m, (0.079 + k * 0.0125, 0.045, c + 0.03, 0.013), (0.079 + k * 0.0172, 0.0225, c - 0.011, 0.0142)); f = t if f is None else np.minimum(f, t)
        d = smin(d, f, 0.005)
    d += groove(m, (0.1, 0.75, -0.17), (0.115, 0.52, -0.18), 0.025, 0.006) + 0.01 * bump(z, 0.14, 0.055) * step(0.66, 0.52, y) * step(0.03, 0.09, ax) + groove(m, (0.12, 0.66, 0.36), (0.115, 0.46, 0.31), 0.018, 0.005)
    d = smin(d, wolf_head(p - WH), 0.034)
    tail = sweep(p, [(0.4, 0.715, 0.036, 0.036), (0.468, 0.63, 0.049, 0.045), (0.514, 0.5, 0.06, 0.055), (0.533, 0.38, 0.06, 0.055), (0.54, 0.28, 0.042, 0.04), (0.542, 0.215, 0.012, 0.012)])
    return smin(d, tail, 0.03) + 0.003 * smooth_noise(p, 12, 2) * step(0.35, 0.55, y) * step(-0.62, -0.5, z)

W_EAR = (0.066, 0.043, 0.024), (0.093, 0.149, 0.032)
def w_axes(p):
    m = mirror(p - WH); a, b = A(W_EAR[0]), A(W_EAR[1]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.45, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; return o @ ax / l, o @ s, o @ f, l, f
def wolf_ear_(p):
    """Short, thick and furred, broad at the root, rounded at the tip."""
    T, u, v, l, _ = w_axes(p); t = np.clip(T, 0, 1); hw = 0.041 * np.interp(t, [0, 0.2, 0.45, 0.65, 0.82, 0.93, 1], [1.06, 1.05, 0.95, 0.77, 0.54, 0.35, 0.1]); r = np.abs(u) / hw; c = 0.85 - 0.4 * t
    v = v + 0.006 * t * t - c * hw * np.clip(r, 0, 1.2) ** 2 * 0.75; th = 0.0062 - 0.0026 * np.clip(r, 0, 1) - 0.0012 * t; return smax(smax(np.abs(v) / np.sqrt(1 + (1.5 * c * np.clip(r, 0, 1)) ** 2) - th, np.abs(u) - hw, 0.004), np.maximum((-T - 0.16) * l, (T - 1) * l), 0.004)
def wolf_nose(p):
    q = mirror(p - WH - A(W_NOSE)); d = smin(ball(q, A([0, 0.0015, 0]), [0.0205, 0.0138, 0.0132]), ball(q, A([0.0125, -0.001, -0.0015]), [0.0097, 0.011, 0.0112]), 0.004); d = smax(d, -smin(ball(q, A([0.0098, -0.0012, -0.0125]), [0.0052, 0.0047, 0.0095]), ml(q, (0.0125, -0.0025, -0.0095), (0.0215, -0.0055, -0.002), 0.0028, 0.0016), 0.002), 0.0015); d = d + 0.002 * bump(q[:, 0], 0, 0.0014) * step(0, -0.004, q[:, 1])
    e = mirror(p - WH) - A(W_EYE); a = A(W_SEEN[0]); t = e @ a; return np.minimum(d, smax(smax(np.linalg.norm(e, axis=1) - W_R - 0.0007, np.linalg.norm(e - np.outer(t, a), axis=1) - 0.0041, 0.0004), 0.0075 - t, 0.0004))       # and the pupils: as black and as wet
def wolf_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz in PAW:
        for k in (-1.5, -0.5, 0.5, 1.5): a = A([0.079 + k * 0.0172, 0.0235, fz - 0.0705 + 0.0045 * k * k]); d = np.minimum(d, limb(m, a, a + A([0, -0.0125, -0.013]), 0.0043, 0.0014))
    return d

# ---- how the hair lies, and its colours
def wolf_flow(p):
    y, z = p[:, 1], p[:, 2]; o = p - WH; d = np.tile([0.0, -0.32, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.75, 0.8], step(-0.3, -0.45, z) * step(0.86, 0.72, y)); d = to(d, [0, -1.0, 0.5], step(0.18, 0.34, z) * step(0.7, 0.56, y)); d = to(d, [0, -1.0, 0.28], step(0.5, 0.38, y)); d = to(d, [0, -1.0, 0.35], step(0.4, 0.46, z) * step(0.74, 0.68, y))
    k = step(0.05, -0.02, o[:, 2]) * step(-0.62, -0.67, z); d = to(d, [0, 0.12, 1.0], k); s = np.sign(p[:, 0]) * step(0.1, -0.03, o[:, 2]) * step(-0.52, -0.62, z) * step(0.05, 0.0, o[:, 1]) * step(-0.12, -0.05, o[:, 2]); d[:, 0] += 0.55 * s; d[:, 1] -= 0.45 * np.abs(s); return d
def saddle(V, w=0.0):
    """How much of the black-tipped saddle there is at a place: over the back from the withers to the root of the tail, with a hollow edge behind the shoulder."""
    y, z = V[:, 1], V[:, 2]; return step(0.67, 0.76, y + 0.06 * w - 0.05 * bump(z, 0.0, 0.16)) * step(-0.27, -0.16, z + 0.3 * (y - 0.75) + 0.03 * w) * step(0.48, 0.4, z)
def wolf_clumps(V, N):
    """The coat along the way it lies: black tips over pale in short streaks on the back and the neck, only a fine grain anywhere else. Tone, and how far it stands up."""
    hd = step(-0.68, -0.76, V[:, 2]); leg = step(0.46, 0.34, V[:, 1]) * (V[:, 2] < 0.46); d = wolf_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = g_ = 0.0; s = (0.005 - 0.0032 * hd - 0.002 * leg)[:, None]
    for i in range(-5, 6): q = V + d * s * i; k = k + noise(q, 78, 3); g_ = g_ + noise(q, 240, 5)
    k, g_ = (np.clip(q / (q.std() + 1e-9), -2.2, 2.2) for q in (k, g_)); a = step(0.15, 0.6, tl) * (1 - np.maximum(step(0.03, 0.022, far(V - WH, W_NOSE)), step(0.019, 0.014, far(mirror(V - WH), W_EYE))))
    b = (1 - hd) * (1 - leg) * (0.05 + 0.2 * saddle(V) + 0.12 * step(-0.34, -0.44, V[:, 2]) * step(0.62, 0.74, V[:, 1]) + 0.06 * step(0.43, 0.48, V[:, 2])); return a * (k * b + g_ * (0.075 + 0.015 * hd - 0.05 * step(0.075, 0.05, far(V - WH, W_NOSE)) - 0.02 * leg)), a * 0.0008 * k * (1 - hd) * (1 - 0.55 * leg)
def col_wolf(p, n):
    x, y, z = p.T; o = p - WH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; qx = q[:, 0]; ox_ = o[:, 0]; w = smooth_noise(p, 7, 3); w2 = smooth_noise(p, 19, 5); hd = step(-0.62, -0.69, z); tail = step(0.43, 0.48, z) * step(0.7, 0.62, y); body = (1 - hd) * (1 - tail); ny = n[:, 1]; inner = -n[:, 0] * np.sign(x)
    # Buff flanks fading to cream below, the black-tipped saddle over them, a pale cape behind the neck, and the neck grizzled dark above a cream front.
    c = np.tile(rgb('#9b8a75'), (len(p), 1)); c = lay(c, '#b19f88', step(0.68, 0.56, y + 0.05 * w) * 0.9); c = lay(c, '#c4b6a1', step(0.6, 0.48, y + 0.04 * w) * 0.85); c = lay(c, '#8f7453', bump(y + 0.03 * w, 0.62, 0.06) * (0.3 + 0.3 * w) * step(-0.1, 0.05, z) * step(0.32, 0.22, z) * body)
    c = lay(c, '#cbbfad', step(-0.0, -0.7, ny + 0.2 * w2) * step(0.36, 0.44, y) * body * 0.85); c = lay(c, '#bfa885', step(0.2, 0.32, z) * step(0.74, 0.64, y) * 0.65 * body)
    neck = step(-0.3, -0.4, z + 0.25 * (y - 0.75)); c = lay(c, '#4b433d', saddle(p, w) * (0.72 + 0.2 * w2)); c = lay(c, '#2f2a28', bump(z + 0.3 * (y - 0.75) + 0.02 * w, -0.165, 0.035) * step(0.6, 0.7, y) * (0.6 + 0.3 * w2) * body); c = lay(c, '#2d2826', step(0.55, 1.0, ny + 0.2 * w) * step(0.62, 0.72, y) * body * (0.6 + 0.25 * w2))
    c = lay(c, '#b3a592', bump(z + 0.3 * (y - 0.75) + 0.02 * w, -0.255, 0.05) * step(0.52, 0.62, y) * (0.7 + 0.2 * w2) * body)
    c = lay(c, '#665b51', neck * step(0.68, 0.8, y + 0.07 * w + 0.35 * (z + 0.45)) * body * (0.8 + 0.25 * w2)); c = lay(c, '#39322e', bump(z + 0.55 * (y - 0.75) + 0.02 * w, -0.5, 0.035) * step(0.66, 0.74, y) * body * (0.4 + 0.3 * w2))
    c = lay(c, '#d6cab8', step(0.1, -0.5, n[:, 2] + 0.45 * ny + 0.15 * w) * step(-0.32, -0.46, z) * body * 0.92)                          # bib
    leg = step(0.5, 0.36, y + 0.03 * w) * (z < 0.46); c = lay(c, '#ab9880', leg * 0.9); c = lay(c, '#c6bba9', leg * step(-0.1, 0.7, inner + 0.2 * w2) * 0.85); c = lay(c, '#94774f', leg * step(0.1, 0.8, -inner) * step(0.12, 0.2, y) * 0.35); c = lay(c, '#978064', leg * step(0.3, 0.9, n[:, 2]) * (z > 0) * step(0.1, 0.2, y) * 0.5); c = lay(c, '#c0b4a1', leg * step(0.16, 0.06, y) * 0.75)
    c = lay(c, '#887a69', tail * 0.85); c = lay(c, '#b0a28d', tail * step(0.1, -0.7, n[:, 2]) * 0.7); c = lay(c, '#4d453f', tail * step(0.1, 0.8, n[:, 2]) * (0.45 + 0.25 * w2)); c = lay(c, '#1f1b1a', tail * step(0.35, 0.26, y + 0.03 * w) * 0.92); c = lay(c, '#2b2725', tail * bump(y, 0.58, 0.045) * step(0, 0.6, n[:, 2]) * 0.6)
    # The face: a grizzled grey crown and temples, tan down the bridge of the nose, white from under the eyes over the cheeks, the lips and the chin.
    c = lay(c, '#565049', hd * 0.95); c = lay(c, '#423c37', hd * step(0.035, 0.07, oy + 0.008 * w2) * step(-0.085, -0.045, oz) * (0.7 + 0.25 * w2)); c = lay(c, '#7d7467', hd * bump(qx, 0.0, 0.03) * bump(oz, -0.075, 0.04) * step(0.02, 0.04, oy) * 0.5)
    c = lay(c, '#74675b', hd * step(-0.08, -0.115, oz) * step(0.034, 0.02, qx) * 0.9); c = lay(c, '#4f4137', hd * bump(qx, 0, 0.012) * step(-0.08, -0.15, oz) * step(0.2, 0.8, ny) * (0.5 + 0.2 * w2)); c = lay(c, '#82603f', hd * bump(far(q, (0.028, 0.004, -0.112)), 0, 0.015) * 0.5)
    line_ = oy + 0.006 * w2 + 0.004 * w - np.interp(oz, [-0.22, -0.17, -0.115, -0.08, -0.04, 0.03], [-0.021, -0.006, -0.008, -0.004, -0.012, -0.03]); c = lay(c, '#cdc4b6', hd * step(0.006, -0.012, line_) * step(0.012, 0.024, qx + 0.6 * np.clip(-0.03 - oy, 0, 0.03)) * step(0.055, 0.0, oz + 0.02 * w - 1.2 * np.clip(-0.03 - oy, 0, 0.1)) * 0.95); c = lay(c, '#efe7da', step(0.1, 0.75, -ny + 0.15 * w2) * step(-0.44, -0.56, z) * step(0.02, 0.0, -oz - 0.09) * step(0.79, 0.76, y - 0.25 * (z + 0.6)) * 0.85)
    c = lay(c, '#a58f74', hd * bump(far(q, (0.034, 0.044, -0.088)), 0, 0.0125) * 0.75); c = lay(c, '#8f8171', hd * bump(far(q, (0.056, 0.001, -0.076)), 0, 0.014) * 0.5); c = lay(c, '#544c46', hd * bump(line(q, (0.062, 0.028, -0.055), (0.092, 0.016, -0.005))[0], 0, 0.013) * 0.55)      # the pale spot over the eye, and the grey streak back from it
    c = lay(c, '#5b524a', hd * bump(oz - 0.35 * oy, 0.045, 0.018) * step(-0.035, 0.0, oy) * (0.35 + 0.2 * w2))      # the ruff's dark edge
    t_, r_ = eye_seen(q - A(W_EYE), *W_SEEN); c = lay(c, '#120e0c', (t_ > 0.003) * step(0.0027, 0.0013, r_) * step(0.021, 0.0165, far(q, W_EYE)) * 0.97); c = lay(c, '#1d1714', hd * (bump(line(q, (0.0345, 0.0175, -0.0935), (0.0275, 0.0065, -0.106))[0], 0, 0.0034) * 0.95 + bump(line(q, (0.049, 0.0255, -0.0785), (0.057, 0.0275, -0.066))[0], 0, 0.0032) * 0.6))      # rims, tear line and outer corner, all black
    low = oy - lip(oz, qx); s = step(-0.085, -0.105, oz); c = lay(c, '#1c1412', hd * bump(low, 0, 0.0026) * s * (0.88 - 0.72 * step(-0.195, -0.13, oz))); c = lay(c, '#6d6058', hd * bump(low, -0.006, 0.005) * step(-0.12, -0.17, oz) * 0.35)
    for a_, b_ in ((-0.165, 0.008), (-0.178, 0.0135), (-0.15, 0.0145), (-0.163, 0.02)): c = lay(c, '#6a5d52', hd * bump(np.hypot(oz - a_, low - b_), 0, 0.0022) * step(0.015, 0.025, qx) * 0.45)       # where the whiskers grow
    c = lay(c, '#171210', step(1.12, 0.98, np.sqrt((ox_ / 0.0225) ** 2 + ((oy - W_NOSE[1]) / 0.0165) ** 2 + ((oz - W_NOSE[2]) / 0.0165) ** 2)) * 0.94)
    return patchy(p, c, 13, 0.08)
def col_wolf_ear(p, n):
    """Tan behind and dark along the edge, full of pale hair inside with the skin showing dark deep down."""
    t, u, _, _, f = w_axes(p); nn = n * np.stack([np.sign(p[:, 0]), p[:, 0] * 0 + 1, p[:, 0] * 0 + 1], 1); inside = step(-0.05, 0.4, nn @ f); w = smooth_noise(p, 28); r = np.abs(u) / 0.04
    c = np.tile(rgb('#6d5843'), (len(p), 1)); c = lay(c, '#66523f', step(0.3, 0.95, t) * (0.6 + 0.2 * w)); edge = np.maximum(step(0.74, 1.05, r + 0.35 * np.clip(t - 0.4, 0, 1) + 0.06 * w), step(0.88, 1.0, t)); c = lay(c, '#c4baad', inside * (1 - edge) * 0.95)
    c = lay(c, '#4b403a', inside * step(0.62, 0.1, t) * bump(u, 0.006, 0.017) * 0.95); c = lay(c, '#857a70', inside * bump(u, 0, 0.009) * step(0.95, 0.4, t) * 0.5); c = lay(c, '#7a6e64', inside * step(-0.1, 0.7, noise(np.stack([u * 5, t * 0.05, u * 0], 1), 70, 3)) * 0.45); c = lay(c, '#5a4636', inside * edge * 0.7); return lay(c, '#54473d', step(0.88, 1.0, t) * 0.5)
def coat_wolf(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - WH; body = (z < 0.45); L = np.full(len(V), 0.066); L += 0.03 * step(-0.12, -0.42, z) * step(0.5, 0.6, y); L += 0.014 * step(0.6, 0.48, y) * step(0.42, 0.48, y) * (z < 0.2); L *= 1 - 0.2 * step(0.12, 0.25, z) * body
    leg = step(0.56, 0.36, y) * body; L *= 1 - 0.68 * leg * (1 - 0.25 * step(-0.1, 0.7, N[:, 2]) * step(0.1, 0.2, y)); L += 0.02 * step(0.44, 0.5, z) * step(0.74, 0.66, y); hd = step(-0.62, -0.7, z); L *= 1 - 0.32 * hd * step(0.0, 0.03, o[:, 1]); L *= 1 - 0.75 * hd * step(0.01, -0.045, o[:, 2])
    bare = np.maximum(step(-0.62, -0.68, z) * step(-0.05, -0.1, o[:, 2] + 0.25 * np.clip(o[:, 1], -0.04, 0.04) + 0.05 * step(0.01, 0.04, o[:, 1])), step(0.026, 0.019, far(mirror(o), W_EYE))); return L, (1 - np.maximum(bare, step(0.05, 0.03, y) * body)) * (1 - 0.45 * leg)
def wolf_grizzle(P, C, r):
    """Black-tipped hairs among pale ones: on the back and the neck each lock is one or the other."""
    k = np.maximum(saddle(P), 0.75 * step(-0.34, -0.44, P[:, 2]) * step(0.66, 0.78, P[:, 1]) * step(-0.68, -0.62, P[:, 2]))[:, None]; dark = r.random(len(P))[:, None]; return C * (1 + k * np.where(dark < 0.4, -0.32, np.where(dark > 0.72, 0.2, 0)))
WOLF = dict(pull=0.05, skull=face_of(WH), ears=(0.0125, 620), face=lambda V: np.maximum(step(-0.62, -0.71, V[:, 2]) * (1 + 0.6 * step(0.026, 0.018, far(mirror(V - WH), W_EYE))), 0.3 * step(0.1, 0.05, V[:, 1])), scale=0.5, coat=coat_wolf, locks=6240, even=(1.14, 0.9), wide=(0.27, 0.011), lift=0.1, vary=0.08, curl=1.84, spread=0.2, grizzle=wolf_grizzle, flow=wolf_flow, clumps=wolf_clumps, settle=0.0016, tufts=0.15, carve=((0.014, 0.6), (0.04, 0.4)), grain=((150, 28, 150), (150, 150, 28)),
    close=(lambda n, V: (V[:, 2] < -0.71) if n == 'body' else np.full(len(V), n == 'ear'), 2.0),
    finer=(([0, 0.07, 0.1, 0.13], [2.4, 2.4, 1.3, 1.0]), ([0.03, 0.07, 0.69, 0.74, 0.88, 0.92], [1.5, 1.0, 1.0, 2.4, 2.4, 1.2]), ([-0.74, -0.62], [2.8, 1.0])), parts=[
        ('body', wolf_, ((-0.2, -0.02, -0.95), (0.2, 1.0, 0.68)), 0.005, col_wolf, 6600, 0.014), ('ear', wolf_ear_, ((-0.18, 0.83, -0.73), (0.18, 1.01, -0.57)), 0.0018, col_wolf_ear, 560, 0.008),
        ('eye', eye_cap(WH + A(W_EYE), W_R, *W_SEEN), at(WH + A([0, W_EYE[1], W_EYE[2]]), W_EYE[0] + 0.0185, 0.017, 0.017), 0.0011, '#6e4c22', 140, 0.003, 'head'), ('nose', wolf_nose, ((-0.064, 0.77, -0.92), (0.064, 0.875, -0.73)), 0.0009, '#0b0808', 380, 0.003, 'head'), ('claw', wolf_claw, ((-0.13, -0.005, -0.44), (0.13, 0.045, 0.25)), 0.0014, '#3a322b', 400, 0.003)])
