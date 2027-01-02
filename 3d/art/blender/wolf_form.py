"""The wolf: an Alaskan grey one in his winter coat, big-headed and narrow-chested on long legs."""
from anatomy import *
from figure import spin
from deer_form import ml, far, patchy, at, line, groove, rope, eye_cap, eye_seen, face_of
W_EYE, W_R, W_SEEN, W_NOSE = (0.0422, 0.0225, -0.0862), 0.0117, ((0.6, 0.05, -0.798), 0.0049, 0.0126, 0.34), (0, -0.0275, -0.2275)      # the eyes look ahead and aside at once, the outer corners higher
F = [(0.072, 0.54, -0.35), (0.078, 0.365, -0.235), (0.07, 0.14, -0.25), (0.07, 0.05, -0.272), (0.072, 0.024, -0.33)]                 # shoulder, elbow, wrist, and the foot's two joints
H = [(0.062, 0.6, 0.325), (0.088, 0.385, 0.25), (0.074, 0.2, 0.42), (0.074, 0.05, 0.425), (0.076, 0.024, 0.37)]                     # hip, stifle, hock, and the foot's
PAW = (-0.3, 0.388)
def lip(oz, ox):
    """The edge of the upper lip: just under the nose, and from there down to each side and back, over the lower jaw. Drawn level it curls up at the sides, seen from the front, and the wolf smiles."""
    return -0.0565 - 0.5 * np.clip(np.abs(ox) - 0.003, 0, 0.034) - 0.2 * np.clip(oz + 0.19, 0, 0.07)
SKULL = Loft([(0, -0.005, 0.1, 0.088, 0.083, 0.105), (0, 0.006, 0.04, 0.091, 0.083, 0.098), (0, 0.01, -0.01, 0.085, 0.076, 0.088, 2.2, 2), (0, 0.006, -0.055, 0.07, 0.064, 0.076, 2.3, 2), (0, -0.003, -0.09, 0.054, 0.0505, 0.066, 2.3, 2), (0, -0.016, -0.12, 0.049, 0.039, 0.0535, 2.2, 2.2), (0, -0.0265, -0.155, 0.0425, 0.034, 0.046, 2.5, 2.3), (0, -0.031, -0.19, 0.0375, 0.031, 0.04, 2.6, 2.3), (0, -0.033, -0.215, 0.033, 0.0265, 0.034, 2.6, 2.2)], ends=(1, 0.55))
RUFF = Loft([(0.05, 0.055, 0.045, 0.036, 0.05, 0.045), (0.073, 0.0, 0.028, 0.036, 0.062, 0.05), (0.068, -0.055, 0.03, 0.038, 0.066, 0.055), (0.044, -0.093, 0.042, 0.036, 0.052, 0.055), (0.012, -0.105, 0.05, 0.03, 0.045, 0.05)])
def wolf_head(o):
    """Broad and wedge-shaped: a flat wide forehead, a slight stop, a deep square muzzle as long as the skull behind it, its lips hiding the lower jaw, and the whole set in a ruff that runs from under the ears to the throat."""
    q = mirror(o); ox, oy, oz = o.T; h = SKULL(o)
    h += 0.004 * bump(ox, 0, 0.011) * step(0.02, 0.05, oy) * step(0.02, -0.02, oz) * step(-0.12, -0.085, oz)                # the furrow of the brow
    h = smin(h, ball(q, A([0.046, 0.046, -0.01]), [0.034, 0.032, 0.05]), 0.03); h = smin(h, RUFF(q), 0.03)               # temples; the ruff
    h = smin(h, ball(q, A([0.053, -0.036, -0.045]), [0.028, 0.042, 0.045]), 0.03)                                  # jaw muscle
    h = smin(h, rope(q, (0.045, -0.055, -0.01, 0.028), (0.034, -0.0685, -0.055, 0.0235), (0.019, -0.0765, -0.115, 0.019), (0.0085, -0.0745, -0.188, 0.0165)), 0.018)      # lower jaw, narrower than the lips over it
    h = smin(h, rope(q, (0.036, -0.045, -0.06, 0.028), (0.0255, -0.05, -0.115, 0.0245), (0.0205, -0.0475, -0.18, 0.0205)), 0.014)       # lips, full
    h = smin(h, ball(o, A([0, -0.085, -0.06]), [0.03, 0.02, 0.07]), 0.025)                                        # the skin between the jaw bones
    h = smin(h, rope(q, (0.074, -0.002, -0.005, 0.014), (0.062, -0.004, -0.055, 0.0135), (0.043, -0.015, -0.105, 0.0085)), 0.024)       # cheekbone
    h = smin(h, rope(q, (0.058, 0.044, -0.045, 0.0145), (0.0425, 0.0405, -0.0835, 0.0095), (0.0235, 0.022, -0.108, 0.0085)), 0.016)        # brow, falling to the nose
    e = A(W_EYE); h = smax(h, -ball(q, e + [0.0062, 0.0018, -0.008], [0.0125, 0.0108, 0.0128]), 0.006); h = smin(h, ball(q, e, W_R - 0.0011), 0.0025)
    s = step(-0.085, -0.103, oz) * step(-0.218, -0.21, oz); h += 0.0032 * bump(oy, lip(oz, ox), 0.0026) * s * (1 - 0.7 * step(-0.17, -0.11, oz)); h += 0.0022 * step(0.001, -0.006, oy - lip(oz, ox)) * step(-0.12, -0.18, oz)
    h += groove(q, (0.031, -0.008, -0.112), (0.03, -0.02, -0.182), 0.011, 0.0016)
    h = smin(h, ball(o, A([0, -0.0735, -0.186]), [0.02, 0.0145, 0.022]), 0.01)      # chin
    return smin(h, ball(o, A(W_NOSE) + [0, -0.002, 0.012], [0.0245, 0.0205, 0.0155]), 0.009)
TRUNK = Loft([(0, 0.655, 0.47, 0.045, 0.055, 0.065), (0, 0.64, 0.39, 0.078, 0.095, 0.1), (0, 0.635, 0.27, 0.085, 0.118, 0.12), (0, 0.617, 0.14, 0.096, 0.138, 0.14, 2, 2.1), (0, 0.593, 0.0, 0.113, 0.161, 0.17, 2, 1.9), (0, 0.575, -0.14, 0.124, 0.19, 0.203, 1.9, 1.9), (0, 0.583, -0.25, 0.114, 0.192, 0.208, 1.8, 1.9), (0, 0.61, -0.35, 0.092, 0.157, 0.18), (0, 0.64, -0.43, 0.06, 0.105, 0.115)])
NECK = Loft([(0, 0.655, -0.2, 0.085, 0.11, 0.15), (0, 0.695, -0.34, 0.1, 0.112, 0.165), (0, 0.745, -0.455, 0.104, 0.103, 0.165), (0, 0.785, -0.54, 0.103, 0.097, 0.155), (0, 0.81, -0.61, 0.095, 0.09, 0.13)])
BLADE = Loft([(0.05, 0.735, -0.215, 0.03, 0.05, 0.05), (0.072, 0.65, -0.275, 0.042, 0.055, 0.065), (0.078, 0.55, -0.345, 0.045, 0.05, 0.06)])
ARM = Loft([(0.076, 0.56, -0.345, 0.045, 0.045, 0.055), (0.086, 0.46, -0.29, 0.042, 0.05, 0.065), (0.082, 0.375, -0.24, 0.032, 0.035, 0.042)]); TRICEPS = Loft([(0.07, 0.64, -0.215, 0.035, 0.05, 0.045), (0.084, 0.52, -0.215, 0.038, 0.055, 0.045), (0.082, 0.4, -0.2, 0.024, 0.03, 0.022)])
FORE = Loft([(0.082, 0.43, -0.25, 0.0439, 0.0488, 0.061), (0.079, 0.375, -0.243, 0.0415, 0.0439, 0.0549), (0.077, 0.315, -0.2425, 0.0409, 0.0384, 0.0452), (0.073, 0.24, -0.245, 0.0335, 0.0299, 0.0354), (0.0705, 0.18, -0.2475, 0.0287, 0.025, 0.0299), (0.07, 0.145, -0.25, 0.0311, 0.0274, 0.0323, 2.4, 2), (0.07, 0.115, -0.2555, 0.0299, 0.025, 0.0287), (0.07, 0.07, -0.267, 0.0323, 0.0256, 0.0269), (0.0705, 0.04, -0.28, 0.0366, 0.0293, 0.0293)])
RUMP = Loft([(0.045, 0.67, 0.2, 0.05, 0.05, 0.07), (0.055, 0.652, 0.3, 0.057, 0.072, 0.08), (0.05, 0.63, 0.4, 0.048, 0.06, 0.08)])
THIGH = Loft([(0.062, 0.63, 0.315, 0.052, 0.105, 0.13), (0.074, 0.54, 0.303, 0.056, 0.1, 0.145), (0.083, 0.46, 0.292, 0.052, 0.078, 0.132), (0.087, 0.39, 0.283, 0.043, 0.054, 0.1), (0.085, 0.345, 0.292, 0.03, 0.032, 0.066)])
SHANK = Loft([(0.087, 0.41, 0.268, 0.0479, 0.0556, 0.09), (0.0845, 0.345, 0.302, 0.042, 0.043, 0.075), (0.08, 0.285, 0.351, 0.0335, 0.031, 0.064, 2, 1.8), (0.0755, 0.235, 0.396, 0.0256, 0.0222, 0.0439, 2, 1.5), (0.074, 0.2, 0.4215, 0.0268, 0.0239, 0.0365, 2.2, 1.7), (0.074, 0.16, 0.428, 0.0245, 0.0228, 0.0302), (0.074, 0.105, 0.4285, 0.0245, 0.0217, 0.0256), (0.0745, 0.06, 0.424, 0.0302, 0.0245, 0.0262), (0.0755, 0.035, 0.415, 0.0336, 0.0274, 0.0274)])
def wolf_(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = smin(TRUNK(p), NECK(p), 0.06); d = smin(d, union(m, 0.035, BLADE, ARM, TRICEPS), 0.045); d = smin(d, FORE(m), 0.022); d = smin(d, union(m, 0.035, RUMP, THIGH), 0.055); d = smin(d, SHANK(m), 0.02); d = smin(d, rope(m, (0.072, 0.54, 0.39, 0.045), (0.081, 0.43, 0.375, 0.041), (0.082, 0.36, 0.362, 0.034), (0.08, 0.305, 0.38, 0.024), (0.0765, 0.255, 0.418, 0.016)), 0.04)          # the hamstring, running down into the tendon
    d = smin(d, ball(p, A([0, 0.555, -0.385]), [0.07, 0.12, 0.07]), 0.05)                                            # the breast
    d = smin(d, ball(m, A([0.083, 0.388, -0.197]), [0.017, 0.024, 0.018]), 0.016); d = smin(d, ball(m, A([0.0735, 0.229, 0.449]), [0.0125, 0.021, 0.0125]), 0.012)          # the points of the elbow and the hock
    d = smin(d, ball(m, A([0.0715, 0.123, -0.222]), [0.013, 0.013, 0.01]), 0.012)                                      # the pad behind the wrist
    for fz in PAW:                                                                                               # big long-toed feet
        d = smin(d, ball(m, A([0.073, 0.037, fz]), [0.039, 0.031, 0.044]), 0.016); u = (m[:, 0] - 0.073) / 0.0145; f = None
        for k in (-1.5, -0.5, 0.5, 1.5): c = fz - 0.042 + 0.0045 * k * k; t = rope(m, (0.073 + k * 0.0125, 0.045, c + 0.03, 0.013), (0.073 + k * 0.0172, 0.0225, c - 0.011, 0.0142)); f = t if f is None else np.minimum(f, t)
        d = smin(d, f, 0.005)
    d += groove(m, (0.095, 0.69, -0.17), (0.11, 0.45, -0.165), 0.022, 0.005) + 0.008 * bump(z, 0.16, 0.05) * step(0.6, 0.5, y) * step(0.03, 0.08, ax) + groove(m, (0.115, 0.62, 0.36), (0.11, 0.42, 0.33), 0.016, 0.004)
    d = smin(d, wolf_head(p - WH), 0.045)
    tail = TAIL(p)
    return smin(d, tail, 0.03) + 0.003 * smooth_noise(p, 12, 2) * step(0.35, 0.55, y) * step(-0.62, -0.5, z)
TAIL = Loft([(0, 0.695, 0.39, 0.034, 0.034, 0.034), (0, 0.625, 0.462, 0.043, 0.04, 0.043), (0, 0.52, 0.497, 0.052, 0.047, 0.052), (0, 0.4, 0.507, 0.055, 0.05, 0.053), (0, 0.29, 0.505, 0.043, 0.041, 0.041), (0, 0.22, 0.5, 0.015, 0.015, 0.015)])

def on_tail(p): return step(0.014, 0.003, TAIL(p)) * step(0.7, 0.63, p[:, 1])

W_EAR = (0.066, 0.043, 0.024), (0.093, 0.149, 0.032)
def w_axes(p):
    m = mirror(p - WH); a, b = A(W_EAR[0]), A(W_EAR[1]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.45, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; return o @ ax / l, o @ s, o @ f, l, f
def wolf_ear_(p):
    """Short, thick and furred, broad at the root, rounded at the tip."""
    T, u, v, l, _ = w_axes(p); t = np.clip(T, 0, 1); hw = 0.041 * np.interp(t, [0, 0.2, 0.45, 0.65, 0.82, 0.93, 1], [1.06, 1.05, 0.95, 0.77, 0.54, 0.35, 0.1]); r = np.abs(u) / hw; c = 0.85 - 0.4 * t
    v = v + 0.006 * t * t - c * hw * np.clip(r, 0, 1.2) ** 2 * 0.75; th = 0.0062 - 0.0026 * np.clip(r, 0, 1) - 0.0012 * t; return smax(smax(np.abs(v) / np.sqrt(1 + (1.5 * c * np.clip(r, 0, 1)) ** 2) - th, np.abs(u) - hw, 0.004), np.maximum((-T - 0.16) * l, (T - 1) * l), 0.004)
def wolf_nose(p):
    q = mirror(p - WH - A(W_NOSE)); d = smin(ball(q, A([0, 0.0015, 0.002]), [0.0222, 0.0155, 0.014]), ball(q, A([0.0125, -0.001, -0.0015]), [0.0105, 0.0122, 0.0112]), 0.004); d = smax(d, -smin(ball(q, A([0.0098, -0.0012, -0.0125]), [0.0052, 0.0047, 0.0095]), ml(q, (0.0125, -0.0025, -0.0095), (0.0215, -0.0055, -0.002), 0.0028, 0.0016), 0.002), 0.0015); d = d + 0.002 * bump(q[:, 0], 0, 0.0014) * step(0, -0.004, q[:, 1])
    e = mirror(p - WH) - A(W_EYE); a = A(W_SEEN[0]); t = e @ a; return np.minimum(d, smax(smax(np.linalg.norm(e, axis=1) - W_R - 0.0007, np.linalg.norm(e - np.outer(t, a), axis=1) - 0.0041, 0.0004), 0.0075 - t, 0.0004))       # and the pupils: as black and as wet
def wolf_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz in PAW:
        for k in (-1.5, -0.5, 0.5, 1.5): a = A([0.073 + k * 0.0172, 0.0235, fz - 0.0625 + 0.0045 * k * k]); d = np.minimum(d, limb(m, a, a + A([0, -0.0125, -0.013]), 0.0043, 0.0014))
    return d

# ---- how the hair lies, and its colours
def high(p):
    """How high a place is, told as the coat's colours tell it: 0.81 along the back, 0.5 under the belly, 0.47 at the elbow, 0.25 at the wrist and the hock."""
    y, z = p[:, 1], p[:, 2]; b = np.interp(y, [0, 0.05, 0.17, 0.37, 0.44, 0.6, 0.75, 0.9], [0, 0.08, 0.25, 0.47, 0.525, 0.665, 0.81, 0.94]); n = y + 0.028; return np.where(z > 0.45, y + 0.02, b + (n - b) * step(-0.3, -0.45, z))
def wolf_flow(p):
    y, z = high(p), p[:, 2]; o = p - WH; d = np.tile([0.0, -0.32, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.75, 0.8], step(-0.3, -0.45, z) * step(0.86, 0.72, y)); d = to(d, [0, -1.0, 0.5], step(0.18, 0.34, z) * step(0.7, 0.56, y)); d = to(d, [0, -1.0, 0.28], step(0.5, 0.38, y)); d = to(d, [0, -1.0, 0.35], np.maximum(step(0.36, 0.42, z) * step(0.74, 0.68, y), on_tail(p)))
    k = step(0.05, -0.02, o[:, 2]) * step(-0.62, -0.67, z); d = to(d, [0, 0.12, 1.0], k); s = np.sign(p[:, 0]) * step(0.1, -0.03, o[:, 2]) * step(-0.52, -0.62, z) * step(0.05, 0.0, o[:, 1]) * step(-0.12, -0.05, o[:, 2]); d[:, 0] += 0.55 * s; d[:, 1] -= 0.45 * np.abs(s); return d
def saddle(V, w=0.0):
    """How much of the black-tipped saddle there is at a place: over the back from the withers to the root of the tail, with a hollow edge behind the shoulder."""
    y, z = high(V), V[:, 2]; return step(0.67, 0.76, y + 0.06 * w - 0.05 * bump(z, 0.0, 0.16)) * step(-0.27, -0.16, z + 0.3 * (y - 0.75) + 0.03 * w) * step(0.48, 0.4, z)
def wolf_clumps(V, N):
    """The coat along the way it lies: black tips over pale in short streaks on the back and the neck, only a fine grain anywhere else. Tone, and how far it stands up."""
    hd = step(-0.68, -0.76, V[:, 2]); leg = step(0.46, 0.34, high(V)) * (1 - on_tail(V)); d = wolf_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = g_ = 0.0; s = (0.005 - 0.0032 * hd - 0.002 * leg)[:, None]
    for i in range(-5, 6): q = V + d * s * i; k = k + noise(q, 78, 3); g_ = g_ + noise(q, 240, 5)
    k, g_ = (np.clip(q / (q.std() + 1e-9), -2.2, 2.2) for q in (k, g_)); a = step(0.15, 0.6, tl) * (1 - np.maximum(step(0.03, 0.022, far(V - WH, W_NOSE)), step(0.019, 0.014, far(mirror(V - WH), W_EYE))))
    b = (1 - hd) * (1 - leg) * (0.05 + 0.2 * saddle(V) + 0.12 * step(-0.34, -0.44, V[:, 2]) * step(0.62, 0.74, high(V)) + 0.06 * on_tail(V)); return a * (k * b + g_ * (0.075 + 0.015 * hd - 0.05 * step(0.075, 0.05, far(V - WH, W_NOSE)) - 0.02 * leg)), a * 0.0008 * k * (1 - hd) * (1 - 0.55 * leg)
def col_wolf(p, n):
    x, y, z = p.T; y = high(p); o = p - WH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; qx = q[:, 0]; ox_ = o[:, 0]; w = smooth_noise(p, 7, 3); w2 = smooth_noise(p, 19, 5); hd = step(-0.62, -0.69, z); tail = on_tail(p); body = (1 - hd) * (1 - tail); ny = n[:, 1]; inner = -n[:, 0] * np.sign(x)
    # Buff flanks fading to cream below, the black-tipped saddle over them, a pale cape behind the neck, and the neck grizzled dark above a cream front.
    c = np.tile(rgb('#9b8a75'), (len(p), 1)); c = lay(c, '#b19f88', step(0.68, 0.56, y + 0.05 * w) * 0.9); c = lay(c, '#c4b6a1', step(0.6, 0.48, y + 0.04 * w) * 0.85); c = lay(c, '#8f7453', bump(y + 0.03 * w, 0.62, 0.06) * (0.3 + 0.3 * w) * step(-0.1, 0.05, z) * step(0.32, 0.22, z) * body)
    c = lay(c, '#cbbfad', step(-0.0, -0.7, ny + 0.2 * w2) * step(0.36, 0.44, y) * body * 0.85); c = lay(c, '#bfa885', step(0.2, 0.32, z) * step(0.74, 0.64, y) * 0.65 * body)
    neck = step(-0.3, -0.4, z + 0.25 * (y - 0.75)); c = lay(c, '#5d5650', saddle(p, w) * (0.7 + 0.2 * w2)); c = lay(c, '#2d2826', step(0.55, 1.0, ny + 0.2 * w) * step(0.62, 0.72, y) * body * (0.6 + 0.25 * w2))
    c = lay(c, '#c3bbb0', bump(z + 0.3 * (y - 0.75) + 0.02 * w, -0.255, 0.06) * step(0.52, 0.62, y) * (0.7 + 0.2 * w2) * body)
    c = lay(c, '#665b51', neck * step(0.68, 0.8, y + 0.07 * w + 0.35 * (z + 0.45)) * body * (0.8 + 0.25 * w2)); c = lay(c, '#39322e', bump(z + 0.55 * (y - 0.75) + 0.02 * w, -0.5, 0.035) * step(0.66, 0.74, y) * body * (0.4 + 0.3 * w2))
    c = lay(c, '#d6cab8', step(0.1, -0.5, n[:, 2] + 0.45 * ny + 0.15 * w) * step(-0.32, -0.46, z) * body * 0.92)                          # bib
    # No edge of it is a line: the dark of the saddle runs out in ragged locks over the pale cape, the cape has dark locks in it, and the saddle pale ones.
    lie = wolf_flow(p); lie = lie / np.maximum(np.linalg.norm(lie, axis=1), 1e-6)[:, None]; lock = lambda f, l, seed: (lambda k: k / k.std())(sum(noise(p + lie * l * i, f, seed) for i in range(-7, 8))); s1, s2 = lock(70, 0.009, 3), lock(110, 0.007, 9); band = bump(z + 0.3 * (y - 0.75) + 0.03 * w, -0.16, 0.06) * step(0.58, 0.72, y) * body
    c = lay(c, '#2a2523', band * step(0.1, 1.0, s1 + 1.5 * (band - 0.45)) * 0.85); up = step(0.6, 0.72, y) * body; cape = step(-0.14, -0.2, z + 0.3 * (y - 0.75)) * step(-0.6, -0.5, z) * up
    c = lay(c, '#37302c', cape * step(0.5, 1.3, s1) * 0.7); c = lay(c, '#cfc6b8', cape * step(0.6, 1.4, s2) * 0.5); c = lay(c, '#a5978a', saddle(p, w) * step(0.5, 1.4, s2) * 0.45 * body); c = lay(c, '#2a2523', saddle(p, w) * step(0.5, 1.4, -s1) * 0.5 * body)
    leg = step(0.5, 0.36, y + 0.03 * w) * (1 - tail); c = lay(c, '#ab9880', leg * 0.9); c = lay(c, '#c6bba9', leg * step(-0.1, 0.7, inner + 0.2 * w2) * 0.85); c = lay(c, '#94774f', leg * step(0.1, 0.8, -inner) * step(0.12, 0.2, y) * 0.35); c = lay(c, '#978064', leg * step(0.3, 0.9, n[:, 2]) * (z > 0) * step(0.1, 0.2, y) * 0.5); c = lay(c, '#c0b4a1', leg * step(0.16, 0.06, y) * 0.75)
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
    grey = (c * [0.3, 0.55, 0.15]).sum(1)[:, None]; c = grey + (c - grey) * (0.66 + 0.2 * hd + 0.14 * leg)[:, None]         # a grey wolf: nearer to grey than buff
    # Measured on a photograph of one in the sun: its flank is a third as light as its belly and legs, grizzled, and those are no lighter than gravel.
    side = body * step(0.5, 0.64, y + 0.03 * w) * step(-0.18, -0.05, z + 0.3 * (y - 0.75) + 0.03 * s1); c = c * (1 - side * np.clip(0.24 + 0.08 * s2 + 0.05 * s1, 0.05, 0.45))[:, None]
    white = step(-0.3, -0.44, z + 0.03 * w) * step(0.1, -0.3, ny + 0.2 * w2)                                      # but its throat and cheeks stay whiter than the rest
    c = c * ((0.9 + 0.1 * white) * (1 - 0.27 * (1 - 0.8 * white) * step(0.36, 0.7, (c * [0.3, 0.55, 0.15]).sum(1))))[:, None]      # cream, not white: paler than this, the legs and the belly burn out in autumn's low sun
    return patchy(p, c, 13, 0.08)
def col_wolf_ear(p, n):
    """Tan behind and dark along the edge, full of pale hair inside with the skin showing dark deep down."""
    t, u, _, _, f = w_axes(p); nn = n * np.stack([np.sign(p[:, 0]), p[:, 0] * 0 + 1, p[:, 0] * 0 + 1], 1); inside = step(-0.05, 0.4, nn @ f); w = smooth_noise(p, 28); r = np.abs(u) / 0.04
    c = np.tile(rgb('#6d5843'), (len(p), 1)); c = lay(c, '#66523f', step(0.3, 0.95, t) * (0.6 + 0.2 * w)); edge = np.maximum(step(0.74, 1.05, r + 0.35 * np.clip(t - 0.4, 0, 1) + 0.06 * w), step(0.88, 1.0, t)); c = lay(c, '#c4baad', inside * (1 - edge) * 0.95)
    c = lay(c, '#4b403a', inside * step(0.62, 0.1, t) * bump(u, 0.006, 0.017) * 0.95); c = lay(c, '#857a70', inside * bump(u, 0, 0.009) * step(0.95, 0.4, t) * 0.5); c = lay(c, '#7a6e64', inside * step(-0.1, 0.7, noise(np.stack([u * 5, t * 0.05, u * 0], 1), 70, 3)) * 0.45); c = lay(c, '#5a4636', inside * edge * 0.7); return lay(c, '#54473d', step(0.88, 1.0, t) * 0.5)
def coat_wolf(V, N):
    y, z = high(V), V[:, 2]; o = V - WH; body = 1 - on_tail(V); L = np.full(len(V), 0.066); L += 0.03 * step(-0.12, -0.42, z) * step(0.5, 0.6, y); L += 0.01 * step(0.6, 0.48, y) * step(0.42, 0.48, y) * step(0.1, -0.1, z); L *= 1 - 0.2 * step(0.12, 0.25, z) * body
    leg = step(0.56, 0.36, y) * body; L *= 1 - 0.68 * leg * (1 - 0.25 * step(-0.1, 0.7, N[:, 2]) * step(0.1, 0.2, y)); L += 0.02 * (1 - body); hd = step(-0.62, -0.7, z); L *= 1 - 0.32 * hd * step(0.0, 0.03, o[:, 1]); L *= 1 - 0.75 * hd * step(0.01, -0.045, o[:, 2])
    bare = np.maximum(step(-0.62, -0.68, z) * step(-0.05, -0.1, o[:, 2] + 0.25 * np.clip(o[:, 1], -0.04, 0.04) + 0.05 * step(0.01, 0.04, o[:, 1])), step(0.026, 0.019, far(mirror(o), W_EYE))); return L, (1 - np.maximum(bare, step(0.05, 0.03, y) * body)) * (1 - 0.45 * leg)
def wolf_grizzle(P, C, r):
    """Black-tipped hairs among pale ones: on the back and the neck each lock is one or the other."""
    k = np.maximum(saddle(P), 0.75 * step(-0.34, -0.44, P[:, 2]) * step(0.66, 0.78, high(P)) * step(-0.68, -0.62, P[:, 2]))[:, None]; dark = r.random(len(P))[:, None]; return C * (1 + k * np.where(dark < 0.4, -0.32, np.where(dark > 0.72, 0.2, 0)))
WOLF = dict(pull=0.05, skull=face_of(WH), ears=(0.0125, 620), face=lambda V: np.maximum(step(-0.62, -0.71, V[:, 2]) * (1 + 0.6 * step(0.026, 0.018, far(mirror(V - WH), W_EYE))), 0.3 * step(0.1, 0.05, V[:, 1])), scale=0.5, coat=coat_wolf, locks=6240, even=(1.14, 0.9), wide=(0.27, 0.011), lift=0.1, vary=0.08, curl=1.84, spread=0.2, grizzle=wolf_grizzle, flow=wolf_flow, clumps=wolf_clumps, settle=0.0016, tufts=0.15, carve=((0.014, 0.6), (0.04, 0.4)), grain=((150, 28, 150), (150, 150, 28)),
    close=(lambda n, V: (V[:, 2] < -0.71) if n == 'body' else np.full(len(V), n == 'ear'), 2.0),
    finer=(([0, 0.07, 0.1, 0.13], [2.4, 2.4, 1.3, 1.0]), ([0.03, 0.07, 0.69, 0.74, 0.88, 0.92], [1.5, 1.0, 1.0, 2.4, 2.4, 1.2]), ([-0.74, -0.62], [2.8, 1.0])), parts=[
        ('body', wolf_, ((-0.2, -0.02, -0.95), (0.2, 1.0, 0.68)), 0.005, col_wolf, 6600, 0.014), ('ear', wolf_ear_, ((-0.18, 0.83, -0.73), (0.18, 1.01, -0.57)), 0.0018, col_wolf_ear, 560, 0.008),
        ('eye', eye_cap(WH + A(W_EYE), W_R, *W_SEEN), at(WH + A([0, W_EYE[1], W_EYE[2]]), W_EYE[0] + 0.0185, 0.017, 0.017), 0.0011, '#6e4c22', 140, 0.003, 'head'), ('nose', wolf_nose, ((-0.064, 0.77, -0.92), (0.064, 0.875, -0.73)), 0.0009, '#0b0808', 380, 0.003, 'head'), ('claw', wolf_claw, ((-0.13, -0.005, -0.44), (0.13, 0.045, 0.25)), 0.0014, '#3a322b', 400, 0.003)])
