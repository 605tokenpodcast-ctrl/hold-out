"""The fox, the hare and the otter as solids, on the joints ../beasts.py has: shapes, colours, and how each coat lies (as beast_forms.py)."""
from beast_forms import *
from beast_forms import at as spots

def seat(head, near, look, r, out):
    """Where an eye of radius `r` sits: under the skin of `head`, going from `near` the way it looks, and standing out of it by `out`."""
    look = A(look) / np.linalg.norm(look); t = np.linspace(0, 0.08, 1601); d = head(A(near) + t[:, None] * look); return tuple(A(near) + look * (t[np.flatnonzero(d < 0)[-1]] - r + out))
def slits(q, at, r, look, slit, corner, tilt):
    """Two lids over an eye that looks along `look`: open by `slit` at the middle, closed at `corner` to each side, the back corner lifted by `tilt`."""
    o = q - A(at); u = (o[:, 2] * look[0] - o[:, 0] * look[2]) / np.hypot(look[0], look[2]); return np.maximum(ball(q, A(at), r), slit * (1 - (u / corner) ** 2) - np.abs(o[:, 1] - tilt * u))

def whiskers(middle, gap, rows, cols, long, wide, hue):
    """Rows of them on both sides of a muzzle: where each is rooted, which way it goes, how long and wide it is, and their colour."""
    def f(r):
        P, D, L = [], [], []
        for i in range(rows):
            for j in range(cols): P.append(A(middle) + A([-0.1 * j, (0.5 - i / (rows - 1)) * rows, j - (cols - 1) / 2]) * gap); D.append(A([1, 0.28 - 0.62 * i / (rows - 1), -0.15 + 0.75 * j / (cols - 1)]) + r.normal(0, 0.09, 3)); L.append(long * (0.55 + 0.45 * j / (cols - 1)) * r.uniform(0.8, 1.1))
        P, D = A(P), A(D); D /= np.linalg.norm(D, axis=1)[:, None]; m = A([-1, 1, 1]); return np.concatenate([P, P * m]), np.concatenate([D, D * m]), np.r_[L, L], wide, rgb(hue)
    return f

# ---- The fox: a red one in its winter coat.
F_NOSE, F_LOOK = (0, -0.0265, -0.153), (0.72, 0.12, -0.68)
def fox_o(p):
    """From its head's joint, the muzzle told as a tenth longer than it is: a real one's is shorter than it was first drawn here."""
    o = p - FH; o[:, 2] += 0.111 * np.minimum(o[:, 2] + 0.06, 0); return o
def fox_skull(o):
    q = mirror(o); ox, oy, oz = o.T
    h = loft(o, [(0.045, 0.004, 0.052, 0.049), (0.008, 0.0085, 0.0585, 0.0475), (-0.028, 0.0075, 0.0525, 0.043), (-0.056, -0.002, 0.039, 0.0375), (-0.079, -0.0135, 0.0265, 0.0285), (-0.108, -0.021, 0.0205, 0.022), (-0.134, -0.0255, 0.0165, 0.0175), (-0.142, -0.0265, 0.013, 0.014)])
    h = smin(h, ball(spin(q, A([0.047, -0.023, 0.006]), y=0.5), A([0.047, -0.023, 0.006]), [0.04, 0.052, 0.045]), 0.022); h = smin(h, ball(q, A([0.024, -0.047, 0.004]), [0.036, 0.032, 0.045]), 0.02)       # the ruff of the cheeks and throat
    h = smin(h, ml(q, (0.041, -0.006, -0.022), (0.026, -0.016, -0.07), 0.0135, 0.0085), 0.012)                               # cheekbone
    h = smin(h, ml(q, (0.028, 0.034, -0.03), (0.021, 0.021, -0.066), 0.0125, 0.0065), 0.012)                                 # brow
    h = smin(h, ml(o, (0, 0.016, -0.062), (0, -0.0155, -0.136), 0.0125, 0.0085), 0.01)                                       # bridge of the nose
    h = smin(h, ball(q, A([0.0098, -0.0325, -0.128]), [0.0108, 0.0092, 0.0205]), 0.007)                                      # lips under the whiskers
    h = smin(h, ml(q, (0.021, -0.037, -0.04), (0.003, -0.0405, -0.135), 0.0155, 0.0092), 0.01)                              # lower jaw
    return smin(h, ball(q, A([0.041, 0.034, 0.014]), [0.021, 0.015, 0.015]), 0.018)                                           # where the ears stand
F_AT = seat(fox_skull, (0.012, 0.0085, -0.05), F_LOOK, 0.0088, 0.001); F_EYE = tuple(A(F_AT) + 0.0088 * A(F_LOOK))
def fox_lip(oz): return -0.0385 + 0.03 * (oz + 0.12)
X_TRUNK = Loft([(0, 0.408, 0.275, 0.035, 0.048, 0.058), (0, 0.392, 0.22, 0.062, 0.078, 0.088), (0, 0.378, 0.14, 0.073, 0.093, 0.104), (0, 0.366, 0.03, 0.079, 0.103, 0.114), (0, 0.362, -0.08, 0.08, 0.118, 0.12, 1.9, 1.9), (0, 0.373, -0.17, 0.073, 0.114, 0.114), (0, 0.388, -0.24, 0.056, 0.086, 0.092), (0, 0.4, -0.28, 0.035, 0.055, 0.06)])
X_NECK = Loft([(0, 0.41, -0.14, 0.058, 0.072, 0.1), (0, 0.447, -0.23, 0.067, 0.073, 0.106), (0, 0.497, -0.3, 0.07, 0.077, 0.096), (0, 0.542, -0.36, 0.064, 0.07, 0.076)])
X_BLADE = Loft([(0.03, 0.445, -0.13, 0.02, 0.032, 0.032), (0.046, 0.4, -0.16, 0.027, 0.035, 0.04), (0.05, 0.33, -0.2, 0.028, 0.03, 0.038)])
X_ARM = Loft([(0.05, 0.34, -0.197, 0.028, 0.028, 0.034), (0.056, 0.28, -0.165, 0.026, 0.03, 0.04), (0.053, 0.237, -0.137, 0.02, 0.022, 0.026)]); X_TRI = Loft([(0.046, 0.4, -0.12, 0.022, 0.032, 0.028), (0.055, 0.32, -0.122, 0.024, 0.035, 0.028), (0.053, 0.25, -0.115, 0.015, 0.018, 0.014)])
X_FORE = Loft([(0.053, 0.27, -0.143, 0.027, 0.03, 0.037), (0.051, 0.235, -0.14, 0.0245, 0.026, 0.032), (0.049, 0.19, -0.14, 0.0225, 0.022, 0.027), (0.046, 0.14, -0.141, 0.019, 0.018, 0.0215), (0.045, 0.1, -0.143, 0.0188, 0.0172, 0.0205, 2.3, 2), (0.045, 0.07, -0.149, 0.0182, 0.0165, 0.018), (0.045, 0.045, -0.156, 0.019, 0.017, 0.018), (0.0455, 0.028, -0.165, 0.02, 0.017, 0.017)])
X_RUMP = Loft([(0.028, 0.418, 0.11, 0.03, 0.03, 0.045), (0.034, 0.412, 0.18, 0.035, 0.044, 0.05), (0.031, 0.398, 0.245, 0.03, 0.036, 0.048)])
X_THIGH = Loft([(0.038, 0.39, 0.19, 0.032, 0.065, 0.08), (0.046, 0.335, 0.18, 0.035, 0.062, 0.09), (0.052, 0.285, 0.171, 0.033, 0.049, 0.078), (0.0545, 0.245, 0.166, 0.027, 0.035, 0.055)])
X_SHANK = Loft([(0.0545, 0.26, 0.155, 0.03, 0.034, 0.05), (0.053, 0.22, 0.176, 0.0265, 0.026, 0.041), (0.05, 0.18, 0.204, 0.0215, 0.0185, 0.032, 2, 1.8), (0.047, 0.147, 0.228, 0.018, 0.016, 0.027, 2, 1.6), (0.046, 0.128, 0.237, 0.0178, 0.0162, 0.0235, 2.2, 1.8), (0.046, 0.1, 0.24, 0.017, 0.0155, 0.02), (0.046, 0.065, 0.24, 0.017, 0.015, 0.0175), (0.0465, 0.04, 0.236, 0.019, 0.0165, 0.0175), (0.047, 0.026, 0.23, 0.02, 0.017, 0.017)])
X_TAIL = Loft([(0, 0.425, 0.225, 0.03, 0.03, 0.034), (0, 0.395, 0.315, 0.046, 0.045, 0.049), (0, 0.33, 0.44, 0.067, 0.065, 0.068), (0, 0.256, 0.58, 0.072, 0.069, 0.072), (0, 0.206, 0.7, 0.059, 0.056, 0.058), (0, 0.187, 0.775, 0.03, 0.03, 0.03)])
def rope(m, *k):
    """Stretches end to end, each place with its thickness."""
    d = None
    for a, b in zip(k, k[1:]): q = ml(m, a[:3], b[:3], a[3], b[3]); d = q if d is None else np.minimum(d, q)
    return d
def high(p):
    """How high a place is, told as the coat's colours tell it: 0.29 at the elbow, 0.16 at the wrist and the hock."""
    y, z = p[:, 1], p[:, 2]; b = np.interp(y, [0, 0.04, 0.1, 0.235, 0.3, 0.48, 1], [0, 0.05, 0.155, 0.29, 0.345, 0.525, 1.0]); return b + (y - b) * np.maximum(step(-0.28, -0.36, z), step(0.28, 0.36, z))
def fox_(p):
    """Light and long-legged under the wool: a small deep chest, a tucked waist, and a brush as long as the trunk."""
    m = mirror(p); x, y, z = p.T
    d = smin(X_TRUNK(p), X_NECK(p), 0.04); d = smin(d, ball(p, A([0, 0.51, -0.37]), [0.044, 0.032, 0.05]), 0.03); d = smin(d, ball(p, A([0, 0.36, -0.255]), [0.046, 0.08, 0.045]), 0.035)
    d = smin(d, union(m, 0.022, X_BLADE, X_ARM, X_TRI), 0.03); d = smin(d, X_FORE(m), 0.014); d = smin(d, union(m, 0.022, X_RUMP, X_THIGH), 0.035); d = smin(d, X_SHANK(m), 0.013)
    d = smin(d, rope(m, (0.045, 0.335, 0.24, 0.029), (0.051, 0.27, 0.226, 0.027), (0.052, 0.228, 0.216, 0.023), (0.05, 0.19, 0.227, 0.0155), (0.047, 0.158, 0.244, 0.01)), 0.026); d = smin(d, ball(m, A([0.046, 0.146, 0.258]), [0.008, 0.013, 0.008]), 0.008)
    d = smin(d, ball(m, A([0.054, 0.245, -0.11]), [0.011, 0.015, 0.011]), 0.01)
    for fz in (-0.178, 0.213):
        d = smin(d, ball(m, A([0.0465, 0.0215, fz + 0.004]), [0.0185, 0.0165, 0.0265]), 0.009); d = smin(d, toes(m, 0.0465, fz - 0.021, 0.0073, 0.0105, 4, 0.0128, 0.0155), 0.0032)
    o = fox_o(p); q = mirror(o); oz, oy = o[:, 2], o[:, 1]; h = fox_skull(o); e = A(F_AT)
    h = smax(h, -ball(q, e + 0.0058 * A(F_LOOK), [0.0095, 0.0078, 0.0098]), 0.005); h = smin(h, slits(q, e, 0.0101, F_LOOK, 0.0041, 0.0099, 0.45), 0.0018)
    h += 0.0016 * bump(oy, fox_lip(oz), 0.0018) * step(-0.078, -0.09, oz); h = smin(h, ball(o, A(F_NOSE) + A([0, 0.0005, 0.0075]), [0.0098, 0.0088, 0.009]), 0.005); d = smin(d, h, 0.022)
    tail = X_TAIL(p); d = smin(d, tail, 0.025)
    d = d + 0.0035 * smooth_noise(p * A([1, 0.7, 1]), 13, 2) * step(0.2, 0.32, high(p)) * step(-0.37, -0.29, z); return smax(d, -0.0003 - y, 0.003)
def fox_ear_(p):
    """Broad at the foot, bowed at the sides, to a rounded point, and cupped ahead and a little out."""
    m = mirror(p - FH); a, b = A([0.043, 0.026, 0.012]), A([0.073, 0.114, 0.006]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.42, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; t = np.clip(o @ ax / l, 0, 1.1); u, v = o @ s, o @ f
    hw = 0.0345 * np.clip(1 - np.clip(t, 0, 1) ** 1.9, 0, 1) ** 0.72 * (0.9 + 0.1 * step(0, 0.2, t)); v = v - 0.92 * u * u / 0.034 * (1 - 0.35 * t); k = 0.5 + 0.5 * np.clip(1 - t, 0, 1)
    return smax(smax(np.abs(v) - 0.0052 * k, (np.abs(u) - hw) * 0.8, 0.003), np.maximum(-(o @ ax) - 0.01, (t - 1) * l), 0.004)
def fox_nose(p):
    o = fox_o(p) - A(F_NOSE); q = mirror(o); d = ball(q, A([0, 0.0006, 0]), [0.0092, 0.0074, 0.008]); d = smax(d, -ball(q, A([0.0056, -0.0005, -0.0076]), [0.0027, 0.0025, 0.0046]), 0.0013); d = smax(d, -ball(q, A([0.0098, -0.0022, -0.0045]), [0.003, 0.0012, 0.004]), 0.001)
    d = d + 0.0009 * bump(o[:, 0], 0, 0.0009) * step(-0.003, -0.006, o[:, 2]); return np.minimum(d, fox_pupil(p - FH))
def fox_pupil(o):
    """The upright slit of a fox's eye, black as its nose and so of one piece with it: the eyes themselves have one colour."""
    k = A(F_LOOK) / np.linalg.norm(F_LOOK); q = mirror(o) - A(F_AT); s = np.cross([0, 1, 0], k); s /= np.linalg.norm(s); u, v = q @ s, q @ np.cross(k, s)
    return np.maximum(np.maximum(np.linalg.norm(q, axis=1) - 0.00925, 0.0052 - q @ k), (np.hypot(u / 0.0024, v / 0.005) - 1) * 0.0024)
def small_claw(fronts, y, r, l, n, w, x0):
    def f(p):
        m = mirror(p); d = 1e9 * np.ones(len(p))
        for fz in fronts:
            for k in range(n): u = (k - (n - 1) / 2) / ((n - 1) / 2); a = A([x0 + u * w, y, fz + 0.35 * w * u * u]); d = np.minimum(d, limb(m, a, a + A([0, -y * 0.6, -l]), r, r * 0.3))
        return d
    return f
def along(p, f, k):
    """Fine streaks lying back along the body, about -1 to 1: `f` to the metre across them, `k` times as long as wide."""
    return noise(p * A([1, 1, 1 / k]) + p[:, [1, 1, 1]] * A([0, 0, 0.3 / k]), f, 3) * 1.6
def fox_grey(p, n):
    """Where black guard hairs with pale tips lie over the gold: along the back, over the haunch and all of the tail."""
    y, z = high(p), p[:, 2]; w = 0.024 * smooth_noise(p, 9, 3); t = step(0.25, 0.34, z) * step(0.5, 0.43, y - (z - 0.3) * -0.6)
    return np.maximum(step(0.15, 0.85, n[:, 1] + 6 * w) * step(-0.24, -0.05, z + w) * step(0.4, 0.46, y) * 0.75, np.maximum(step(0.06, 0.17, z + w) * step(0.3, 0.38, y) * 0.8, t * (0.55 + 0.35 * step(-0.2, 0.7, n[:, 1] + 4 * w)))) * step(0.68, 0.62, z)
def grizzle_fox(p, c, r):
    """The same, lock by lock: some black, some pale, most as the coat is."""
    e = 0.004; n = np.stack([ev(fox_, p + e * a) - ev(fox_, p - e * a) for a in np.eye(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); k = fox_grey(p, n); u = r.random(len(p)); hd = step(-0.36, -0.42, p[:, 2]) * step(0.58, 0.61, p[:, 1]); k = np.maximum(k, hd * 0.22)
    return lay(lay(c, '#33281f', k * (u < 0.3) * 0.65), '#b5a48a', k * (u > 0.72) * 0.5)
def col_fox(p, n):
    """Gold and rust below, and over it black guard hairs with pale tips: grey along the back, over the haunch and the whole tail."""
    y, z = high(p), p[:, 2]; o = fox_o(p); q = mirror(o); ox, oy, oz = q.T; w = 0.024 * smooth_noise(p, 9, 3) + 0.006 * smooth_noise(p, 40, 2); g = along(p, 190, 4); g2 = along(p + 0.37, 110, 4); part = along(p + 0.7, 48, 2.6); hd = step(-0.33, -0.4, z); trunk = step(0.31, 0.23, z); c = np.tile(rgb('#83623f'), (len(p), 1))
    c = lay(c, '#7f5532', step(-0.02, -0.2, z + w) * step(0.32, 0.42, y) * (1 - hd) * 0.75); c = lay(c, '#a08762', step(0.44, 0.34, y + w) * trunk * 0.7)                        # rust on the shoulders, straw on the flank
    under = step(0.0, -0.8, n[:, 1] - 4 * w) * step(0.25, 0.32, y) * step(0.18, 0.06, z); chest = step(-0.16, -0.28, z + w) * step(0.6, 0.5, y + w) * step(0.22, 0.36, y) * step(-0.2, -1.0, n[:, 2] + 0.4 * n[:, 1] + 6 * w + 0.12 * g2); white = np.maximum(under * (1 - hd), chest)
    c = lay(c, '#a58a6c', np.sqrt(np.clip(white, 0, 1)) * 0.7); c = lay(c, '#d8cdba', white * white * (3 - 2 * white) * 0.9); c = lay(c, '#a08a69', step(0.1, 0.6, n[:, 2]) * step(0.17, 0.22, z) * step(0.27, 0.33, y) * step(0.45, 0.4, y) * 0.8)
    leg = step(0.33, 0.19, y + w + 0.03 * n[:, 2]) * step(0.4, 0.31, z); hind = step(0.05, 0.1, z); leg = leg * (1 - hind * step(-0.35, 0.5, n[:, 2] + 6 * w) * step(0.05, 0.1, y) * 0.75); c = lay(c, '#4b2f1c', np.sqrt(leg) * 0.55); c = lay(c, '#17110e', leg * leg * (3 - 2 * leg) * 0.96)
    t = step(0.25, 0.34, z) * step(0.5, 0.43, y - (z - 0.3) * -0.6); c = lay(c, '#8a6c4c', t * 0.85)
    grey = fox_grey(p, n) * (1 - white); c = lay(c, '#5b4a3a', grey * 0.6); c = lay(c, '#211914', grey * step(-0.1, 0.7, g) * 0.62); c = lay(c, '#b3a288', grey * step(0.15, 0.8, -g) * 0.6); c = lay(c, '#2a1f18', t * bump(z + w, 0.6, 0.05) * 0.45); c = lay(c, '#ddd8cd', step(0.635, 0.69, z + w + 0.012 * g))
    c = np.clip(c * (1 + (0.13 * part + 0.1 * g) * step(0.2, 0.32, y) * (1 - hd))[:, None], 0, 1)          # parted here and there, down to the darker wool
    # the head: gold behind, frosted grey over the brow, brown-grey down the muzzle, white along the lip and up the cheek
    hd = hd * (1 - chest * step(-0.03, -0.06, oy)); c = lay(c, '#875c36', hd * 0.9); c = lay(c, '#9c7a52', hd * step(0.03, 0.055, ox) * step(0.02, -0.02, oy) * 0.7)
    brow = hd * step(-0.004, 0.016, oy) * step(0.012, -0.03, oz) * step(0.058, 0.03, ox); c = lay(c, '#54483d', brow * 0.9); c = lay(c, '#c0b09a', brow * step(0.0, 0.9, along(p, 800, 6)) * 0.22); c = lay(c, '#2f241d', brow * step(0.0, 0.9, along(p + 0.21, 800, 6)) * 0.3)
    c = lay(c, '#3a302a', hd * step(-0.062, -0.085, oz) * step(-0.0205, -0.012, oy + 0.1 * (oz + 0.12)) * (0.7 + 0.14 * g))
    edge = np.interp(oz, [-0.14, -0.1, -0.072, -0.045, 0, 0.04], [-0.0275, -0.0215, -0.0145, -0.018, -0.03, -0.046]); soft = 0.004 + 0.013 * step(-0.07, -0.02, oz); jaw = hd * step(1, -1, (oy - edge + 0.3 * w + 0.12 * soft * g) / soft) * step(0.05, -0.02, oz + 0.5 * w); c = lay(c, '#b3946f', np.sqrt(jaw) * 0.6); c = lay(c, '#d6cec0', jaw * 0.92)
    s = np.clip((oz + 0.066) / -0.045, 0, 1); d = np.hypot(ox - (0.0225 - 0.0085 * s), (oy - (0.002 - 0.0165 * s)) * 0.8) + np.maximum(np.maximum(-0.063 - oz - 0.052, oz + 0.063), 0); c = lay(c, '#231813', hd * step(0.0095, 0.003, d + 0.2 * w) * 0.85)          # the dark streak from the eye's corner down the muzzle
    u = oy - F_EYE[1] - 0.4 * (oz - F_EYE[2]); e = np.sqrt(np.maximum(far(q, F_EYE) ** 2 * 0.62 + 1.3 * u * u, 0)); c = lay(c, '#a9855b', bump(e, 0.019, 0.0045) * step(0.0, 0.02, oy) * hd * 0.3); c = lay(c, '#0f0a08', step(0.0118, 0.0084, e) * 0.9)
    c = lay(c, '#120d0b', step(0.0135, 0.0095, far(o, F_NOSE)) * 0.92); c = lay(c, '#2a1e1a', bump(oy, fox_lip(oz), 0.0016) * step(-0.078, -0.092, oz) * 0.65); return patchy(p, c, 14, 0.13)
def col_fox_ear(p, n):
    """Black behind and round the rim, buff hair within, dark down in the cup."""
    o = mirror(p - FH); f = step(0.35, -0.3, n[:, 2]); a, b = A([0.043, 0.026, 0.012]), A([0.073, 0.114, 0.006]); t = (o - a) @ (b - a) / ((b - a) @ (b - a)); u = np.abs((o - a - t[:, None] * (b - a)) @ (np.cross(b - a, [0.42, 0, -1.0]) / np.linalg.norm(np.cross(b - a, [0.42, 0, -1.0])))) / (0.0315 * np.clip(1 - np.clip(t, 0, 1) ** 1.9, 0.02, 1) ** 0.72)
    c = np.tile(rgb('#1b1411'), (len(p), 1)); c = lay(c, '#7d5230', step(0.055, 0.03, o[:, 1]) * (1 - f) * 0.9); rim = step(1.02, 0.84, u) * step(1.0, 0.9, t); c = lay(c, '#9f8159', f * rim * 0.92)
    return lay(c, '#4a3a30', f * step(0.6, 0.2, u) * bump(t, 0.4, 0.28) * 0.75)
def skull_of(H, back, under): return lambda V: step(back, back - 0.035, V[:, 2] - H[2]) * step(under - 0.02, under, V[:, 1] - H[1])
def fox_flow(p):
    """Which way the hair lies: back along the body, down the throat and the legs, out along the brush, and back from the nose into the ruff."""
    y, z = high(p), p[:, 2]; o = p - FH; d = np.tile([0.0, -0.3, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.8, 0.8], step(-0.17, -0.27, z) * step(0.5, 0.42, y)); d = to(d, [0, -1.0, 0.5], step(0.1, 0.2, z) * step(0.4, 0.32, y)); d = to(d, [0, -1.0, 0.25], step(0.28, 0.2, y) * step(0.32, 0.28, z)); d = to(d, [0, -0.5, 1.0], step(0.26, 0.34, z))
    k = step(0.03, -0.01, o[:, 2]) * step(-0.34, -0.38, z); d = to(d, [0, 0.12, 1.0], k); s = np.sign(p[:, 0]) * step(0.05, -0.02, o[:, 2]) * step(-0.32, -0.37, z) * step(0.03, 0.0, o[:, 1]) * step(-0.07, -0.03, o[:, 2]); d[:, 0] += 0.55 * s; d[:, 1] -= 0.45 * np.abs(s); return d
def coat_fox(V, N):
    y, z = high(V), V[:, 2]; o = V - FH; L = np.full(len(V), 0.038); L += 0.012 * bump(z, -0.29, 0.1) * step(0.36, 0.42, y); L *= 1 - 0.5 * step(0.34, 0.2, y) * step(0.36, 0.3, z); L += 0.024 * step(0.28, 0.44, z) * step(0.8, 0.68, z); L *= 1 + 0.1 * step(-0.2, -0.28, z) * step(0.0, -0.6, N[:, 2])
    hd = step(-0.33, -0.41, z); L *= 1 - 0.42 * hd * (1 - 0.9 * step(0.03, 0.05, np.abs(o[:, 0])) * step(0.015, -0.01, o[:, 1]) * step(-0.045, -0.015, o[:, 2])); L *= 1 - 0.68 * hd * step(-0.03, -0.075, o[:, 2]); e = far(mirror(o), F_EYE); L *= np.interp(e, [0.012, 0.035], [0.45, 1]); L *= 1 - 0.45 * bump(z, -0.37, 0.06) * step(0.5, 0.54, V[:, 1]) * step(0.3, 0.7, N[:, 1]); bare = np.maximum(hd * step(-0.105, -0.125, o[:, 2]), step(0.0165, 0.013, e)); return L, 1 - np.maximum(bare, step(0.045, 0.025, y) * (z < 0.33))

# ---- The hare: a snowshoe hare gone white, black at the tips of its ears, with feet to walk on snow.
H_NOSE, H_LOOK = (0, -0.0145, -0.0915), (0.9, 0.1, -0.42)
def hare_o(p):
    """As `fox_o`: a short blunt face."""
    o = p - HH; o[:, 2] += 0.16 * np.minimum(o[:, 2] + 0.045, 0); return o
def hare_skull(o):
    """High and round over the brow, deep to the end of the muzzle, full in the cheek."""
    q = mirror(o); ox, oy, oz = o.T
    h = loft(o, [(0.035, -0.004, 0.036, 0.04), (0.006, 0.002, 0.039, 0.0425), (-0.026, 0.0005, 0.036, 0.0405), (-0.053, -0.0065, 0.029, 0.0345), (-0.074, -0.0125, 0.024, 0.0285), (-0.0835, -0.0145, 0.019, 0.0225)])
    h = smin(h, ball(q, A([0.0275, -0.02, -0.014]), [0.026, 0.032, 0.037]), 0.016); h = smin(h, ball(o, A([0, -0.0275, -0.04]), [0.026, 0.021, 0.036]), 0.014); h = smin(h, ml(q, (0.031, -0.004, -0.012), (0.021, -0.009, -0.056), 0.0085, 0.0065), 0.01)         # cheeks, throat and cheekbone
    h = smin(h, ml(o, (0, 0.0195, -0.028), (0, -0.0015, -0.077), 0.0135, 0.0095), 0.012); h = smin(h, ball(q, A([0.0095, -0.022, -0.0765]), [0.0125, 0.0125, 0.0155]), 0.006)               # bridge, and the split lip
    h = smin(h, ml(o, (0, -0.0345, -0.04), (0, -0.0345, -0.0785), 0.015, 0.0108), 0.009); h = smin(h, ml(q, (0.0285, 0.0225, -0.012), (0.0255, 0.0195, -0.042), 0.0085, 0.0045), 0.011)   # chin and brow
    return smin(h, ball(q, A([0.0165, 0.032, 0.012]), [0.0165, 0.013, 0.0145]), 0.013)
H_R = 0.0088; H_AT = seat(hare_skull, (0.006, 0.0078, -0.03), H_LOOK, H_R, 0.0018); H_EYE = tuple(A(H_AT) + H_R * A(H_LOOK)); H_EAR = A([0.0165, 0.032, 0.012]), A([0.038, 0.118, 0.032]), 0.0235
def hare_lip(oz): return -0.0305 + 0.06 * (oz + 0.08)
H_TRUNK = Loft([(0, 0.137, 0.136, 0.073, 0.094, 0.086), (0, 0.153, 0.078, 0.084, 0.111, 0.1), (0, 0.17, 0.0, 0.079, 0.1, 0.098), (0, 0.186, -0.06, 0.068, 0.076, 0.094), (0, 0.198, -0.1, 0.05, 0.055, 0.07)])
H_NECK = Loft([(0, 0.2, -0.025, 0.066, 0.08, 0.085), (0, 0.24, -0.09, 0.057, 0.071, 0.068), (0, 0.288, -0.134, 0.047, 0.054, 0.05)])
H_ARM = Loft([(0.036, 0.155, -0.078, 0.022, 0.028, 0.036), (0.038, 0.113, -0.06, 0.0185, 0.022, 0.027), (0.034, 0.078, -0.078, 0.0148, 0.0158, 0.0178), (0.032, 0.046, -0.1, 0.0138, 0.0138, 0.0145), (0.0315, 0.022, -0.111, 0.0138, 0.013, 0.0135)])
H_HAM = Loft([(0.048, 0.165, 0.1, 0.034, 0.066, 0.082), (0.062, 0.115, 0.075, 0.036, 0.072, 0.074), (0.068, 0.075, 0.058, 0.028, 0.05, 0.064)]); H_SHIN = Loft([(0.071, 0.088, 0.022, 0.022, 0.027, 0.038), (0.068, 0.06, 0.082, 0.0175, 0.018, 0.022), (0.0665, 0.038, 0.118, 0.0142, 0.014, 0.0165)])
def hare_legs(m): return union(m, 0.014, H_ARM, union(m, 0.02, H_HAM, H_SHIN), ball(m, A([0.035, 0.165, -0.07]), [0.036, 0.062, 0.045]))
def hare_(p):
    """Sitting up in its winter wool: a round back, the haunches folded by its sides, its chest up on straight forelegs."""
    m = mirror(p); x, y, z = p.T
    d = smin(H_TRUNK(p), H_NECK(p), 0.055); d = smin(d, hare_legs(m), 0.026); d = smin(d, ball(p, A([0, 0.178, -0.108]), [0.05, 0.066, 0.036]), 0.035)   # and the breast
    d = smin(d, ml(m, (0.068, 0.0185, 0.095), (0.07, 0.0165, -0.022), 0.0165, 0.02), 0.012); d = smin(d, ball(m, A([0.0665, 0.027, 0.113]), [0.0145, 0.019, 0.017]), 0.012)                                 # the long hind feet, and the heel
    d = smin(d, toes(m, 0.07, -0.034, 0.0085, 0.0115, 4, 0.0155, 0.0175), 0.005); d = smin(d, ball(m, A([0.0315, 0.0145, -0.119]), [0.0155, 0.014, 0.0225]), 0.009); d = smin(d, toes(m, 0.0315, -0.137, 0.0062, 0.009, 4, 0.0105, 0.0115), 0.0035)
    o = hare_o(p); q = mirror(o); ox, oy, oz = o.T; h = hare_skull(o); e = A(H_AT)
    h = smax(h, -ball(q, e + 0.0064 * A(H_LOOK), [0.0083, 0.0083, 0.0096]), 0.004); h = smin(h, slits(q, e, H_R + 0.0014, H_LOOK, 0.0068, 0.0094, 0.16), 0.0016)
    h = smax(h, -ball(q, A([0.0045, -0.0125, -0.0925]), [0.0031, 0.0015, 0.0042]), 0.001); h += 0.0014 * bump(ox, 0, 0.0014) * step(-0.078, -0.084, oz) * step(-0.0145, -0.019, oy); h += 0.0008 * bump(oy, hare_lip(oz), 0.0018) * step(-0.066, -0.078, oz)
    d = smin(d, h, 0.026); d = smin(d, ball(p, A([0, 0.166, 0.217]), [0.018, 0.024, 0.017]), 0.014) + 0.0022 * smooth_noise(p, 22, 2) * step(-0.13, -0.09, z) * step(0.03, 0.07, y); return smax(d, -0.0002 - y, 0.0025)
def hare_ear_(p):
    """Shorter than the head, broad above the middle and round at the end."""
    a, b, w = H_EAR; m = mirror(p - HH); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.75, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; t = o @ ax / l; u, v = o @ s, o @ f; k = np.clip(t, 0, 1)
    hw = w * np.interp(k, [0, 0.2, 0.4, 0.58, 0.75, 0.87, 0.95, 1], [0.6, 0.76, 0.95, 1.0, 0.88, 0.66, 0.38, 0.05]); v = v - 0.75 * u * u / w * (1 - 0.3 * k); return smax(smax(np.abs(v) - 0.0034, (np.abs(u) - hw) * 0.85, 0.002), np.maximum(-t * l - 0.01, (t - 1) * l), 0.003)
def col_hare(p, n):
    """White, not grey: the grey of the wool shows where the long hairs part, and there's straw on the feet, the brow and the nose."""
    y, z = p[:, 1], p[:, 2]; o = hare_o(p); q = mirror(o); ox, oy, oz = q.T; c = np.tile(rgb('#dcdbda'), (len(p), 1)); hd = step(-0.11, -0.17, z) * step(0.24, 0.27, y); g, part = along(p, 210, 5), along(p + 0.7, 75, 3.2); up = step(-0.3, 0.7, n[:, 1])
    c = lay(c, '#93918d', step(0.15, 0.95, part) * step(0.05, 0.1, y) * (1 - 0.6 * hd) * (0.06 + 0.2 * up)); c = lay(c, '#6d6a66', step(0.45, 1.0, g) * up * step(0.1, 0.16, y) * (1 - 0.7 * hd) * 0.1)
    c = lay(c, '#c6b69f', step(0.05, 0.012, y + 0.008 * g) * 0.5); c = lay(c, '#c9bfb0', hd * step(0.02, 0.04, oy) * step(0.01, -0.03, oz) * 0.2); c = lay(c, '#a98a69', hd * bump(oz, -0.077, 0.012) * step(0.012, 0.004, ox) * step(-0.018, -0.009, oy) * 0.65)
    # Snow-white fur hides its own shape in the sun, so what the light leaves out is in the coat: the folds round the haunch, the shoulder and the cheek, and its underside. How closed in a place is, is read off the solid.
    shut = sum(k * np.clip(1 - hare_(p + n * h) / h, 0, 1.2) for h, k in ((0.012, 0.3), (0.025, 0.4), (0.05, 0.5))); under_ = step(0.1, -0.9, n[:, 1]) * step(0.3, 0.2, y)
    c = c * (1 - (0.42 * (1 - np.exp(-2.6 * np.clip(shut + 0.15 * under_, 0, 2))))[:, None] * A([1.0, 0.99, 0.97]))
    c = lay(c, '#8f8d8c', step(0.3, 1.1, along(p + 0.3, 46, 4)) * step(0.05, 0.1, y) * (1 - 0.7 * hd) * 0.3)                     # the grey wool, where the long hair parts in locks
    e = far(q, H_EYE); c = lay(c, '#cfc4b5', hd * bump(e, 0.0185, 0.0045) * 0.35); c = lay(c, '#2a1d16', step(0.0108, 0.0082, e) * 0.9)
    for i in range(3):
        for j in range(4): c = lay(c, '#6d5f52', hd * bump(far(q, (0.0145 + 0.0022 * j, -0.0165 - 0.0042 * i, -0.0835 + 0.0065 * j)), 0, 0.0013) * 0.5)                     # where the whiskers root
    c = lay(c, '#6e5348', step(0.0085, 0.004, np.hypot(ox, (oy + 0.0145) * 1.3) + 9 * np.maximum(oz + 0.082, 0)) * 0.85); c = lay(c, '#54443b', bump(ox, 0, 0.0012) * step(-0.078, -0.086, oz) * step(-0.016, -0.02, oy) * step(-0.034, -0.03, oy) * 0.7); return lay(c, '#54443b', bump(oy, hare_lip(oz), 0.0014) * step(-0.066, -0.08, oz) * hd * 0.4)
def col_hare_ear(p, n):
    """White with a grey hollow, and only the edge of the tip black."""
    a, b, w = H_EAR; o = mirror(p - HH); f = step(0.1, -0.6, 0.8 * n[:, 2] - 0.6 * n[:, 0] * np.sign(p[:, 0])); ax = b - a; l = np.linalg.norm(ax); t = (o - a) @ ax / l / l; s = np.cross(ax, [0.75, 0, -1.0]); s /= np.linalg.norm(s); u = ((o - a) @ s) / w; g = noise(p * A([1, 0.25, 1]), 300, 3); c = np.tile(rgb('#d3d1cd'), (len(p), 1))
    c = lay(c, '#5d534b', f * step(0.62, 0.1, np.abs(u) + 0.25 * g) * bump(t, 0.5, 0.36) * 0.8); c = lay(c, '#b39c80', (1 - f) * step(0.25, 0.7, t) * 0.4); return lay(c, '#14100d', step(0.88, 0.96, t + 0.07 * u + 0.05 * g + 0.02 * (1 - f)) * 0.96)
def hare_flow(p):
    """How the long hair lies: back along the spine and hanging down the sides and the breast, over the toes on the feet."""
    y, z = p[:, 1], p[:, 2]; d = np.tile([0.0, -0.3, 0.95], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -1.0, 0.55], step(0.2, 0.1, y)); d = to(d, [0, -1.0, 0.25], step(-0.07, -0.13, z) * step(0.22, 0.18, y)); d = to(d, [0, -0.25, -1.0], step(0.045, 0.03, y)); return to(d, [0, -0.12, 1.0], step(-0.12, -0.17, z) * step(0.25, 0.28, y))
def hare_loose(V):
    """How far each place is the body's own and not a leg's lying against it: that skin stays behind as the legs go, or a leap drags the belly out in a sheet."""
    m = mirror(V); foot = ml(m, (0.068, 0.0185, 0.095), (0.07, 0.0165, -0.022), 0.0165, 0.02); return step(-0.004, 0.014, np.minimum(hare_legs(m), foot) - H_TRUNK(V))
def coat_hare(V, N):
    y, z = V[:, 1], V[:, 2]; o = hare_o(V); L = np.full(len(V), 0.034); L *= 1 - 0.55 * step(0.07, 0.03, y); L += 0.008 * step(0.17, 0.195, z); L += 0.006 * bump(z, -0.1, 0.05) * step(0.22, 0.17, y); hd = step(-0.12, -0.17, z) * step(0.23, 0.27, y); L *= 1 - 0.52 * hd; L *= 1 - 0.5 * hd * step(-0.035, -0.07, o[:, 2]); e = far(mirror(o), H_EYE); L *= np.interp(e, [0.01, 0.032], [0.4, 1])
    return L, 1 - np.maximum(step(0.0135, 0.0105, e), np.maximum(step(0.0125, 0.0085, far(o, H_NOSE)), np.maximum(step(0.012, 0.006, y), step(0.05, 0.035, y) * step(-0.2, -0.6, N[:, 1]))))

# ---- The otter has its own file.
from otter_form import OTTER
OTTER.update(skull=skull_of(OH, 0.045, -0.06), whiskers=whiskers(OH + A([0.031, -0.0215, -0.1]), 0.0052, 4, 4, 0.085, 0.001, '#efe8da'))

FORM.update(
    fox=dict(pull=0.06, fine={0: [(-0.13, 1), (-0.06, 1), (-0.045, 2), (0.045, 2), (0.06, 1), (0.13, 1)], 1: [(-0.01, 1), (0.5, 1), (0.52, 2), (0.61, 2), (0.63, 1), (0.68, 1)], 2: [(-0.61, 2.1), (-0.43, 2.1), (-0.4, 1), (0.83, 1)]}, ears=(0.0085, 520), earlift=0.03, face=lambda V: step(-0.36, -0.42, V[:, 2]), scale=0.32, coat=coat_fox, locks=3920, wide=(0.66, 0.0085), lift=0.1, curl=1.62, skull=skull_of(FH, 0.03, -0.06), grizzle=grizzle_fox, whiskers=whiskers(FH + A([0.0165, -0.029, -0.114]), 0.0042, 3, 4, 0.062, 0.0006, '#2b2320'), vary=0.2, even=(1.0, 1.0), inner=0.5, close=(lambda n, V: (V[:, 2] < -0.42) if n == 'body' else np.zeros(len(V), bool), 2.2), tidy=2e-4, streak=0.2, deep=0.45, grain=((230, 42, 230), (230, 230, 42)), parts=[
        ('body', fox_, ((-0.13, -0.01, -0.61), (0.13, 0.68, 0.83)), 0.0032, col_fox, 5060, 0.009), ('ear', fox_ear_, ((-0.13, 0.58, -0.45), (0.13, 0.745, -0.32)), 0.0012, col_fox_ear, 460, 0.006),
        ('eye', eyes(FH + A(F_AT), 0.0088), spots(FH + A(F_AT), F_AT[0] + 0.012, 0.012, 0.012), 0.0008, '#7a4614', 180, 0.002, 'head'), ('nose', fox_nose, (tuple(FH + A([-0.05, -0.042, -0.168])), tuple(FH + A([0.05, 0.024, -0.05]))), 0.0007, '#0b0808', 260, 0.002, 'head'), ('claw', small_claw((-0.202, 0.189), 0.011, 0.0028, 0.012, 4, 0.0135, 0.0465), ((-0.08, -0.003, -0.25), (0.08, 0.025, 0.22)), 0.001, '#1d1814', 240, 0.002)]),
    hare=dict(loose=hare_loose, pull=0.06, fine={0: [(-0.125, 1), (-0.055, 1), (-0.045, 1.7), (0.045, 1.7), (0.055, 1), (0.125, 1)], 1: [(-0.006, 1), (0.26, 1), (0.275, 1.6), (0.35, 1.6), (0.36, 1), (0.4, 1)], 2: [(-0.27, 1.6), (-0.17, 1.6), (-0.15, 1), (0.23, 1)]}, ears=(0.0055, 480), earlift=0.02, face=lambda V: step(-0.14, -0.18, V[:, 2]), scale=0.22, coat=coat_hare, locks=3390, wide=(0.6, 0.0056), skull=skull_of(HH, 0.022, -0.045), flow=hare_flow, lift=0.12, curl=1.68, vary=0.12, even=(1.0, 1.0), inner=0.4, close=(lambda n, V: (V[:, 2] < -0.18) & (V[:, 1] > 0.25) if n == 'body' else np.zeros(len(V), bool), 1.5), tidy=1.5e-4, whiskers=whiskers(HH + A([0.0165, -0.02, -0.071]), 0.0036, 3, 4, 0.055, 0.0005, '#453d36'), streak=0.2, deep=0.45, grain=((330, 60, 330), (330, 330, 60)), parts=[
        ('body', hare_, ((-0.125, -0.006, -0.27), (0.125, 0.4, 0.248)), 0.0021, col_hare, 4320, 0.006), ('ear', hare_ear_, ((-0.07, 0.33, -0.18), (0.07, 0.48, -0.08)), 0.0008, col_hare_ear, 520, 0.004), ('eye', eyes(HH + A(H_AT), H_R), spots(HH + A(H_AT), H_AT[0] + 0.013, 0.0135, 0.0135), 0.00095, '#2a160a', 220, 0.002, 'head')]),
    otter=OTTER)
