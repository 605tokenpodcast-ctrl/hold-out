"""The deer: a whitetail doe in her grey winter coat, from the bones out."""
from anatomy import *
from figure import spin
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def far(q, at): return np.linalg.norm(q - A(at), axis=1)
def lids(q, at, r, slit, tilt=0.0, bend=5.0, long=1.3):
    """Two lids round an eye at `at`, open by `slit`, the corners drawn to points; `tilt` lifts the back corner."""
    y, z = q[:, 1] - at[1] - tilt * (q[:, 2] - at[2]), q[:, 2] - at[2]
    return np.maximum(ball(q, A(at), [r * 1.06, r * 1.1, r * long]), slit - np.abs(y) - bend * z * z)
def patchy(p, c, f, k): return np.clip(c * (1 - k + 2 * k * (0.5 + 0.5 * smooth_noise(p, f, 3)))[:, None], 0, 1)
def at(c, x, y, z): return tuple(tuple(c * [0, 1, 1] + A([s * x, s * y, s * z])) for s in (-1, 1))
DF = [(0.085, 0.79, -0.405, 0.09), (0.102, 0.585, -0.295, 0.05), (0.092, 0.335, -0.3, 0.0255), (0.09, 0.112, -0.31, 0.0165), (0.092, 0.03, -0.35, 0.021)]                # shoulder, elbow, wrist, fetlock, toe
DHN = [(0.08, 0.87, 0.37, 0.116), (0.112, 0.625, 0.265, 0.076), (0.091, 0.375, 0.462, 0.0235), (0.09, 0.115, 0.44, 0.0175), (0.092, 0.03, 0.398, 0.0215)]       # hip, stifle, hock, fetlock, toe
D_EYE, D_R, D_SEEN, D_LONG = (0.0395, 0.0158, -0.0745), 0.0185, ((0.83, 0.05, -0.55), 0.0098, 0.0165, 0.12), 1.09
D_AT = A(D_EYE) + D_R * A(D_SEEN[0]) / np.linalg.norm(D_SEEN[0])        # where on the face the eye is
def d_near(p):
    """A place beside the head, the muzzle measured as if it were a little longer than it is (`D_LONG`)."""
    o = p - DH; o[:, 2] = np.minimum(o[:, 2], -0.09) * D_LONG + np.maximum(o[:, 2], -0.09) - (D_LONG - 1) * -0.09 + 0.09; return o
def eye_seen(e, way, high, long, tilt):
    """Places round an eye's middle, seen the way it looks (`way`): how far out along that, and how far outside the opening of the lids, `long` and `high` each way from the middle, its back corner lifted by `tilt`."""
    a = A(way) / np.linalg.norm(way); s = A([-a[2], 0, a[0]]); s = s / np.linalg.norm(s); u, v = e @ s, e @ np.cross(s, a); return e @ a, np.abs(v * np.sign(np.cross(s, a)[1]) - tilt * u) - high * (1 - (u / long) ** 2)
def eye_cap(at, r, *seen):
    """As much of an eye as shows between its lids, its outline its own: lids cut into the skin would be lost when that's cut down. ../../src/fur.ts keeps hair off round it as far as it reaches, so it has no back."""
    def f(p): e = mirror(p) - A(at); t, out = eye_seen(e, *seen); return smax(smax(np.linalg.norm(e, axis=1) - r, out * 0.8, 0.0006), 0.45 * r - t, 0.0006)
    return f
def face_of(H):
    """How much of each place goes with the skull alone (beast2.py `heads`): face and jaw all of it, so the eyes stay in their sockets when the neck bends; behind the ears and down the throat, less and less."""
    return lambda V: step(0.05, -0.03, V[:, 2] - H[2] + 0.9 * np.maximum(H[1] - 0.02 - V[:, 1], 0))
def line(m, a, b):
    """How far from a stretch between two places, and how far along it."""
    a, b = A(a), A(b); e = b - a; t = np.clip((m - a) @ e / e.dot(e), 0, 1); return np.linalg.norm(m - a - t[:, None] * e, axis=1), t
def groove(m, a, b, w, deep): r, t = line(m, a, b); return deep * bump(r, 0, w) * np.sin(np.pi * np.clip(0.12 + 0.76 * t, 0, 1))
def rope(m, *k):
    """Stretches end to end, each place with its thickness: no knots where they meet."""
    d = None
    for a, b in zip(k, k[1:]): q = ml(m, a[:3], b[:3], a[3], b[3]); d = q if d is None else np.minimum(d, q)
    return d
def mouth(oz): return -0.0965 + 0.235 * (oz + 0.24) + 0.10 * np.clip(-0.17 - oz, 0, 1) - 0.006 * bump(oz, -0.2, 0.02)

def deer_head(o):
    """Broad between the eyes, flat along the nose, and square at the end: a doe's muzzle is three quarters as wide as her eyes are apart."""
    q = mirror(o); ox, oy, oz = o.T
    h = loft(o, [(0.052, 0.012, 0.047, 0.047), (0.01, 0.018, 0.0575, 0.053), (-0.045, 0.016, 0.0595, 0.051), (-0.09, 0.0, 0.0505, 0.0465), (-0.13, -0.024, 0.0405, 0.0395), (-0.18, -0.0485, 0.0375, 0.034), (-0.222, -0.066, 0.039, 0.0305), (-0.246, -0.076, 0.032, 0.024)])
    h = smin(h, ball(o, A([0, 0.049, -0.03]), [0.045, 0.021, 0.052]), 0.026)                                    # forehead
    h = smin(h, ml(q, (0.007, 0.01, -0.115), (0.007, -0.05, -0.226), 0.0155, 0.013), 0.016)                       # flat bridge of the nose
    h = smin(h, ball(spin(q, A([0.04, -0.036, -0.034]), x=0.35), A([0.04, -0.036, -0.034]), [0.0225, 0.047, 0.043]), 0.018)   # jaw muscle
    jaw = smin(ml(q, (0.043, -0.03, 0.002), (0.037, -0.07, -0.018), 0.0135, 0.014), smin(ml(q, (0.037, -0.07, -0.018), (0.0245, -0.088, -0.105), 0.014, 0.0135), ml(q, (0.0245, -0.088, -0.105), (0.0115, -0.107, -0.218), 0.0135, 0.0125), 0.012), 0.012)
    h = smin(h, jaw, 0.015)
    h = smin(h, rope(q, (0.018, -0.045, -0.045, 0.034), (0.015, -0.058, -0.11, 0.027), (0.013, -0.077, -0.175, 0.0215), (0.012, -0.087, -0.217, 0.0205)), 0.016); h = smin(h, rope(q, (0.039, -0.027, -0.05, 0.0135), (0.036, -0.034, -0.085, 0.0135), (0.0235, -0.05, -0.14, 0.0125)), 0.016)          # cheeks and lips
    h = smin(h, ball(o, A([0, -0.089, -0.115]), [0.02, 0.0135, 0.09]), 0.018)                                    # skin between the jaw bones
    h = smin(h, rope(q, (0.049, -0.004, -0.015, 0.007), (0.0535, -0.0095, -0.05, 0.0075), (0.051, -0.0155, -0.085, 0.0065), (0.037, -0.03, -0.125, 0.006), (0.025, -0.045, -0.165, 0.004)), 0.018)   # cheekbone, running out along the muzzle
    h = smin(h, rope(q, (0.046, 0.04, -0.045, 0.011), (0.047, 0.0365, -0.078, 0.0085), (0.036, 0.022, -0.105, 0.0075)), 0.018)     # the brow over the eye, no ring all round it
    h = smax(h, -ball(q, A([0.0635, 0.0185, -0.0885]), [0.0155, 0.0155, 0.018]), 0.006); h = smin(h, ball(q, A(D_EYE), D_R - 0.0012), 0.003)      # the socket, and the ball in it, just under what's seen of the eye
    h += groove(q, (0.056, 0.0095, -0.0975), (0.0475, -0.0055, -0.114), 0.0042, 0.0045)                          # tear line, and the gland before the eye
    h += groove(q, (0.042, -0.052, -0.075), (0.028, -0.066, -0.16), 0.014, 0.0018)                                   # hollow of the cheek
    # Muzzle: a square wet pad, nostrils that open to the side and curl back, a split upper lip.
    h = smin(h, ball(o, A([0, -0.0725, -0.2455]), [0.0245, 0.0195, 0.0168]), 0.009); h = smin(h, ball(q, A([0.0205, -0.071, -0.2385]), [0.0112, 0.0145, 0.0152]), 0.006)
    n1 = ball(spin(q, A([0.0225, -0.0725, -0.2555]), y=0.75), A([0.0225, -0.0725, -0.2555]), [0.0076, 0.006, 0.0088]); n2 = ml(q, (0.0285, -0.0695, -0.2475), (0.0315, -0.062, -0.2375), 0.0034, 0.0016); h = smax(h, -smin(n1, n2, 0.004), 0.003)
    h += 0.0028 * bump(ox, 0, 0.0016) * step(-0.25, -0.257, oz) * step(-0.07, -0.078, oy)
    h = smin(h, ball(o, A([0, -0.106, -0.223]), [0.0205, 0.0115, 0.0195]), 0.008)                                 # chin
    lip = step(-0.142, -0.165, oz); h += 0.0034 * bump(oy, mouth(oz), 0.0028) * lip
    return smin(h, ml(q, (0.037, 0.03, 0.024), (0.0565, 0.054, 0.034), 0.022, 0.0145), 0.022)                      # and the ear's root

TRUNK = Loft([(0, 0.91, 0.565, 0.055, 0.075, 0.09), (0, 0.9, 0.48, 0.105, 0.132, 0.155), (0, 0.885, 0.36, 0.132, 0.172, 0.2), (0, 0.872, 0.2, 0.15, 0.194, 0.222, 2, 2.1), (0, 0.865, 0.03, 0.163, 0.206, 0.238, 2, 2), (0, 0.867, -0.14, 0.157, 0.212, 0.26, 1.85, 1.85), (0, 0.885, -0.28, 0.13, 0.212, 0.266, 1.7, 1.85), (0, 0.9, -0.39, 0.1, 0.172, 0.222), (0, 0.91, -0.475, 0.06, 0.105, 0.14)])
NECK = Loft([(0, 0.94, -0.22, 0.09, 0.15, 0.19), (0, 1.0, -0.365, 0.087, 0.137, 0.175), (0, 1.095, -0.485, 0.071, 0.101, 0.13), (0, 1.21, -0.585, 0.057, 0.07, 0.088), (0, 1.31, -0.66, 0.051, 0.057, 0.068)])
BLADE = Loft([(0.045, 1.0, -0.225, 0.026, 0.05, 0.05), (0.075, 0.93, -0.28, 0.04, 0.055, 0.07), (0.088, 0.8, -0.385, 0.044, 0.05, 0.06)])
ARM = Loft([(0.088, 0.815, -0.395, 0.045, 0.045, 0.06), (0.106, 0.69, -0.345, 0.042, 0.05, 0.075), (0.104, 0.595, -0.295, 0.034, 0.038, 0.046)]); TRICEPS = Loft([(0.085, 0.92, -0.205, 0.036, 0.055, 0.05), (0.105, 0.77, -0.225, 0.042, 0.075, 0.05), (0.104, 0.625, -0.255, 0.028, 0.045, 0.026)])
FORE = Loft([(0.104, 0.64, -0.3, 0.043, 0.05, 0.06), (0.1, 0.58, -0.3, 0.037, 0.041, 0.05), (0.096, 0.5, -0.301, 0.0315, 0.033, 0.039), (0.093, 0.42, -0.301, 0.0245, 0.0245, 0.0275), (0.092, 0.37, -0.302, 0.0255, 0.0235, 0.026, 2.5, 2), (0.092, 0.335, -0.302, 0.0265, 0.0245, 0.0285, 2.6, 2), (0.0915, 0.295, -0.3025, 0.0205, 0.018, 0.0255, 2.3, 2), (0.091, 0.22, -0.3045, 0.0168, 0.0158, 0.0225), (0.0905, 0.155, -0.307, 0.018, 0.017, 0.023), (0.09, 0.115, -0.31, 0.022, 0.0205, 0.0265), (0.091, 0.078, -0.326, 0.0185, 0.018, 0.02), (0.092, 0.045, -0.34, 0.0215, 0.022, 0.0215)])
RUMP = Loft([(0.055, 0.965, 0.17, 0.045, 0.045, 0.07), (0.07, 0.97, 0.29, 0.058, 0.07, 0.08), (0.062, 0.94, 0.42, 0.055, 0.075, 0.09), (0.045, 0.905, 0.52, 0.045, 0.055, 0.075)])
THIGH = Loft([(0.075, 0.93, 0.35, 0.06, 0.11, 0.175), (0.094, 0.8, 0.334, 0.066, 0.115, 0.193), (0.108, 0.7, 0.318, 0.059, 0.098, 0.172), (0.113, 0.62, 0.303, 0.048, 0.066, 0.13), (0.109, 0.565, 0.312, 0.034, 0.04, 0.078)])
SHANK = Loft([(0.113, 0.645, 0.285, 0.049, 0.054, 0.095), (0.109, 0.56, 0.325, 0.039, 0.0415, 0.077), (0.1, 0.47, 0.388, 0.028, 0.028, 0.053, 2, 1.7), (0.0935, 0.41, 0.436, 0.0215, 0.022, 0.043, 2, 1.5), (0.0915, 0.37, 0.462, 0.0245, 0.0235, 0.0345, 2.3, 1.7), (0.091, 0.325, 0.464, 0.021, 0.0195, 0.0285), (0.0905, 0.23, 0.455, 0.0178, 0.0168, 0.0245), (0.09, 0.155, 0.4465, 0.0188, 0.0176, 0.0245), (0.09, 0.115, 0.44, 0.0222, 0.0208, 0.027), (0.091, 0.078, 0.424, 0.0188, 0.018, 0.02), (0.092, 0.045, 0.409, 0.0215, 0.022, 0.0215)])
TAIL = Loft([(0, 0.975, 0.53, 0.026, 0.022, 0.024), (0, 0.925, 0.593, 0.042, 0.022, 0.026), (0, 0.83, 0.617, 0.045, 0.021, 0.025), (0, 0.735, 0.622, 0.03, 0.015, 0.018), (0, 0.69, 0.622, 0.009, 0.007, 0.007)])
def deer(p):
    """Deep through the chest and light behind it, on legs that are half his height: the elbow at the brisket, the wrist a third of the way up, the point of the hock a little over that."""
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    nk = smin(NECK(p), rope(m, (0.034, 1.285, -0.685, 0.022), (0.041, 1.19, -0.62, 0.026), (0.053, 1.07, -0.535, 0.031), (0.078, 0.9, -0.44, 0.04)), 0.045)      # from the jaw to the point of the shoulder
    nk = smin(nk, rope(p, (0, 1.268, -0.72, 0.028), (0, 1.16, -0.655, 0.03), (0, 1.05, -0.58, 0.033), (0, 0.93, -0.505, 0.042)), 0.05)                     # windpipe
    d = smin(TRUNK(p), nk, 0.09)
    d = smin(d, union(m, 0.04, BLADE, ARM, TRICEPS), 0.045); d = smin(d, FORE(m), 0.022); d = smin(d, union(m, 0.04, RUMP, THIGH), 0.05); d = smin(d, SHANK(m), 0.05); d = smin(d, rope(m, (0.093, 0.79, 0.45, 0.053), (0.1, 0.66, 0.42, 0.049), (0.101, 0.57, 0.4, 0.039), (0.098, 0.5, 0.418, 0.026), (0.094, 0.445, 0.455, 0.0165)), 0.045)          # the hamstring, running down into the tendon
    d = smin(d, ball(spin(p, A([0, 0.8, -0.42]), x=-0.45), A([0, 0.8, -0.42]), [0.066, 0.135, 0.06]), 0.06)                                                  # the breast
    d = smin(d, ball(m, A([0.103, 0.612, -0.252]), [0.018, 0.028, 0.018]), 0.016); d = smin(d, ball(m, A([0.114, 0.632, 0.238]), [0.03, 0.036, 0.026]), 0.022)         # the points of the elbow and the stifle
    d = smin(d, ball(m, A([0.0915, 0.405, 0.491]), [0.0135, 0.027, 0.0125]), 0.014); d = smin(d, ml(m, (0.0915, 0.4, 0.49), (0.099, 0.53, 0.415), 0.0105, 0.018), 0.016)          # the point of the hock, and the tendon to it
    d = smin(d, ball(m, A([0.092, 0.345, -0.272]), [0.013, 0.02, 0.01]), 0.014)                                         # the bone behind the wrist
    d -= 0.006 * bump(line(m, (0.055, 1.03, -0.235), (0.1, 0.84, -0.385))[0], 0, 0.018)                                     # the ridge of the shoulder blade
    d += groove(m, (0.105, 0.99, -0.155), (0.145, 0.68, -0.19), 0.024, 0.006) + groove(m, (0.055, 1.06, -0.34), (0.095, 0.87, -0.45), 0.028, 0.004) + groove(m, (0.1, 0.9, -0.24), (0.14, 0.72, -0.29), 0.018, 0.0025)     # behind the shoulder, before it, and through it
    d -= 0.011 * bump(far(m, (0.105, 1.0, 0.235)), 0, 0.034)                                                                # the point of the hip
    d += groove(m, (0.115, 0.95, 0.44), (0.125, 0.68, 0.4), 0.018, 0.0045) + groove(m, (0.14, 0.93, 0.31), (0.16, 0.74, 0.32), 0.022, 0.003)               # the seams of the thigh
    d += groove(m, (0.108, 0.3, 0.452), (0.107, 0.16, 0.437), 0.005, 0.0016) + groove(m, (0.109, 0.29, -0.292), (0.108, 0.16, -0.298), 0.005, 0.0016)           # between bone and tendon
    for zz in (-0.31, 0.44):                                                                                                # dewclaws
        for s in (-1, 1): d = smin(d, ml(m, (0.0905 + s * 0.011, 0.1, zz + 0.021), (0.0905 + s * 0.012, 0.084, zz + 0.028), 0.0078, 0.0054), 0.006)
    d += 0.013 * bump(z, 0.17, 0.065) * step(0.88, 0.72, y) * step(0.05, 0.13, ax) + 0.008 * bump(far(m, (0.13, 0.965, 0.13)), 0, 0.055)                                          # flank, and the hollow before the hip
    d -= 0.0018 * np.sin((z + 0.35 * (y - 0.85)) * 105) * bump(z, -0.02, 0.1) * bump(y, 0.85, 0.09) * step(0.1, 0.14, ax)                                                         # ribs, just
    d = smin(d, deer_head(d_near(p)), 0.02)
    return smin(d, TAIL(p), 0.02) + 0.002 * smooth_noise(p, 9, 2) * step(0.5, 0.7, y) * step(-0.62, -0.5, z)

EAR = (0.05, 0.048, 0.024), (0.156, 0.148, 0.05)
def ear_axes(p):
    m = mirror(p - DH); a, b = A(EAR[0]), A(EAR[1]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.5, 0.1, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; return o @ ax / l, o @ s, o @ f, l, f
def deer_ear_(p):
    """A leaf rolled into a tube at the root, widest halfway, its edges turned in and its tip a soft point."""
    T, u, v, l, _ = ear_axes(p); t = np.clip(T, 0, 1)
    hw = 0.0405 * np.interp(t, [0, 0.1, 0.25, 0.42, 0.58, 0.74, 0.87, 0.95, 1.0], [0.46, 0.56, 0.82, 0.97, 1.0, 0.87, 0.59, 0.33, 0.06]); c = np.interp(t, [0, 0.2, 0.5, 1], [1.75, 1.1, 0.62, 0.42]); r = np.abs(u) / hw
    v = v + 0.014 * t * t - 0.004 * np.sin(np.pi * t) - c * hw * r ** 2.2 * 0.8; thick = 0.0042 - 0.0018 * np.clip(r, 0, 1) - 0.0008 * t; slope = np.sqrt(1 + (1.76 * c * np.clip(r, 0, 1) ** 1.2) ** 2)
    return smax(smax(np.abs(v) / slope - thick, np.abs(u) - hw, 0.0035), np.maximum((-T - 0.08) * l, (T - 1) * l), 0.003)

# ---- how the hair lies, and its colours
def high(p):
    """How high a place is, told as the coat's colours tell it: 0.66 at the elbow, 0.43 at the wrist and the hock."""
    return np.interp(p[:, 1], [0, 0.11, 0.355, 0.59, 0.68, 2], [0, 0.12, 0.435, 0.662, 0.7, 2])
def on_tail(p): return step(0.01, 0.002, TAIL(p)) * step(0.97, 0.92, p[:, 1])
def deer_flow(p):
    """Which way the hair lies: back along the body, down the neck, up the face from the nose, down the legs."""
    y, z = high(p), p[:, 2]; o = p - DH; d = np.tile([0.0, -0.42, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.85, 0.75], step(-0.36, -0.52, z)); d = to(d, [0, -1.0, 0.45], bump(z, -0.33, 0.1) * step(1.0, 0.85, y)); d = to(d, [0, -1.0, 0.55], step(0.2, 0.4, z) * step(1.0, 0.8, y)); d = to(d, [0, -1.0, 0.16], step(0.66, 0.52, y)); d = to(d, [0, -1.0, 0.18], on_tail(p))
    return to(d, [0, 0.36, 1.0], step(0.03, -0.03, o[:, 2]) * step(-0.62, -0.68, z))
def deer_clumps(V, N):
    """The coat in soft clumps, drawn out along the way it lies: how much lighter or darker, and how far it stands up."""
    hd = step(-0.62, -0.72, V[:, 2]); leg = step(0.62, 0.45, high(V)); fine = np.maximum(hd, leg); d = deer_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = 0.0; s = (0.0075 - 0.0045 * hd - 0.003 * leg)[:, None]
    for i in range(-5, 6): q = V + d * s * i; k = k + noise(q, 85, 3) * 0.55 * (1 - fine) + noise(q, 190, 3) * (0.45 + 0.55 * fine)
    k = np.clip(k / (k.std() + 1e-9), -2.2, 2.2); w = smooth_noise(V, 7, 4); a = step(0.15, 0.6, tl) * (1 - np.maximum(step(-0.236, -0.244, d_near(V)[:, 2]), step(0.026, 0.02, far(mirror(V - DH), D_AT))))
    lit = 0.75 * step(0.34, 0.5, V[:, 2]) * step(0.105, 0.07, np.abs(V[:, 0])) * step(0.92, 0.84, V[:, 1]) * step(0.5, 0.6, V[:, 1]) * step(0.6, 0.57, V[:, 2]) + 0.3 * step(-0.3, -0.8, N[:, 1]) * bump(V[:, 2], 0.05, 0.25) * step(0.6, 0.66, V[:, 1])      # light finds its way in under it
    return a * (0.07 * k * (0.75 + 0.5 * w)) + lit, a * 0.0004 * k * (1 - 0.72 * hd) * (1 - 0.55 * leg)
def col_deer(p, n):
    x, y, z = p.T; y = high(p); o = d_near(p); q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = smooth_noise(p, 9); w2 = smooth_noise(p, 22, 6); hd = step(-0.64, -0.71, z) * step(1.2, 1.26, y - 0.5 * np.clip(z + 0.72, -1, 0)); y = y + 0.022 * w; ny = n[:, 1]; inner = -n[:, 0] * np.sign(x)
    c = np.tile(rgb('#6b6156'), (len(p), 1)); c = lay(c, '#5a5148', 0.45 + 0.3 * w); c = lay(c, '#80766a', bump(y, 0.77, 0.1) * (np.abs(z) < 0.62) * 0.6); c = lay(c, '#433a32', step(0.1, 0.95, ny + 0.2 * w) * (1 - hd) * 0.8); c = lay(c, '#3b3028', bump(x, 0, 0.022) * step(0.55, 0.9, ny) * (z > -0.6) * 0.5)
    c = lay(c, '#5e554b', step(-0.4, -0.56, z) * (1 - hd) * 0.45); c = lay(c, '#6a5b4b', bump(z, -0.44, 0.09) * step(1.0, 0.8, y) * step(0.62, 0.72, y) * 0.45); c = lay(c, '#9a8c7b', step(-0.15, -0.75, ny) * step(-0.3, -0.38, z) * step(0.86, 0.78, y) * 0.8)
    c = lay(c, '#d8cfc1', step(-0.1, -0.6, ny + 0.12 * w2) * step(0.58, 0.68, y) * step(0.84, 0.74, y) * step(0.5, 0.4, z) * step(-0.36, -0.26, z) * (1 - step(0.17, 0.23, z) * step(0.055, 0.085, np.abs(x))) * 0.9)          # belly, and not the underside of the thigh
    leg = step(0.64, 0.46, y); c = lay(c, '#6c5e4f', leg * 0.8); c = lay(c, '#54473b', leg * step(0.0, 0.7, -n[:, 2]) * 0.5); c = lay(c, '#bdb09e', step(0.84, 0.72, y) * step(0.4, 0.5, y) * step(0.25, 0.8, inner + 0.15 * w2) * 0.75); c = lay(c, '#4b4037', leg * step(0.17, 0.08, y) * 0.65)
    c = lay(c, '#544334', step(0.045, 0.02, far(mirror(p), (0.07, 0.39, 0.47))) * 0.75); c = lay(c, '#b3a28d', step(0.035, 0.012, far(mirror(p), (0.11, 0.24, 0.46))) * 0.15)                         # glands at the hock and below it
    c = lay(c, '#c4b8a8', step(0.3, 0.46, z) * step(0.09, 0.06, np.abs(x)) * step(0.85, 0.74, y) * step(0.5, 0.58, y) * 0.8); rump = step(0.5, 0.575, z + 0.025 * w2) * step(0.975, 0.9, y) * step(0.64, 0.74, y) * step(0.1, 0.055, np.abs(x) + 0.012 * w); c = lay(c, '#ddd5c8', rump * 0.95); tail = on_tail(p) * step(-0.25, 0.3, n[:, 2]) * step(0.05, 0.036, np.abs(x)); c = lay(c, '#574b40', tail * step(0.7, 0.76, y) * 0.95); c = lay(c, '#463a30', tail * step(0.86, 0.95, y) * 0.5)
    under = n @ A([0, -0.66, -0.75]); front = (p[:, 1] - 1.27) * -0.75 + (z + 0.635) * -0.66 + 0.007 * w2 - 0.35 * np.abs(x); c = lay(c, '#d5cbbc', step(0.028, 0.05, front) * step(1.13, 1.21, p[:, 1]) * step(-0.52, -0.62, z) * step(-0.075, -0.02, oz) * 0.9); c = lay(c, '#8a7966', step(0.2, 0.9, under) * step(0.95, 1.05, y) * step(1.2, 1.1, y) * 0.4)                   # throat
    # The face: dark grizzled crown and nose, grey-brown cheeks, softly pale over and under the eye, white behind the nose, on the lips and under the chin.
    qx = q[:, 0]; c = lay(c, '#5f554b', hd * 0.9); c = lay(c, '#70665b', hd * bump(oy + 0.032 + 0.25 * (oz + 0.05), 0, 0.028) * step(0.03, 0.0, oz) * step(-0.17, -0.12, oz) * 0.65); c = lay(c, '#43372e', hd * step(0.03, 0.058, oy - 0.4 * np.clip(oz + 0.03, -1, 0) - 0.005 * w2) * step(0.05, 0.02, oz) * step(-0.12, -0.05, oz) * 0.75)
    c = lay(c, '#463c35', hd * step(0.2, 0.8, ny) * step(-0.08, -0.14, oz) * 0.75); c = lay(c, '#554a42', hd * bump(oz, -0.18, 0.03) * step(-0.095, -0.07, oy) * 0.5)
    e = p - DH; e[:, 0] = np.abs(e[:, 0]); f_ = lambda at_, r_: bump(far(e, at_), 0, r_); t_, r = eye_seen(e - A(D_EYE), *D_SEEN)
    c = lay(c, '#b3a99d', hd * np.clip(f_((0.044, 0.038, -0.09), 0.014) * 0.7 + f_((0.049, -0.004, -0.084), 0.012) * 0.5 + f_((0.056, 0.036, -0.066), 0.011) * 0.2 + (t_ > 0) * bump(r, 0.007 + 0.0015 * w2, 0.0035) * 0.15, 0, 0.8)); c = lay(c, '#1a1310', hd * (t_ > 0.004) * step(0.0036, 0.0018, r) * step(0.026, 0.021, far(e, D_AT))); c = lay(c, '#2c211a', hd * step(0.0085, 0.003, line(e, (0.0565, 0.0095, -0.0965), (0.0475, -0.0055, -0.111))[0]) * 0.85)
    low = oy - mouth(oz); white = np.maximum(step(0.004, -0.013, low + 0.004 * w2 + 0.003 * w) * step(-0.07, -0.15, oz + 0.008 * w), bump(oz + 0.25 * (oy + 0.08), -0.2215, 0.0125 + 0.002 * w) * step(-0.03, -0.045, oy + 0.004 * w2) * 0.95); c = lay(c, '#d8cfc2', hd * white * 0.92)
    c = lay(c, '#3a2d24', hd * bump(oz, -0.2, 0.0105) * bump(low, -0.008, 0.0065) * 0.65)
    pad = step(-0.2325, -0.2385, oz + 0.35 * (oy + 0.075) + 1.1 * np.clip(qx - 0.0155 - 0.25 * (oy + 0.075), 0, 1)) * step(-0.001, 0.0025, low); c = lay(c, '#1b1614', pad * 0.96); c = lay(c, '#2b2422', pad * step(0.2, 0.8, ny) * 0.6); c = lay(c, '#1d1512', hd * bump(low, 0, 0.0024) * step(-0.145, -0.165, oz) * 0.8); c = lay(c, '#070505', step(0.0105, 0.0065, far(q, (0.0235, -0.0725, -0.2555))) * 0.9)
    return patchy(p, c, 15, 0.07)
def col_deer_ear(p, n):
    t, u, _, _, f = ear_axes(p); nn = n * np.stack([np.sign(p[:, 0]), p[:, 0] * 0 + 1, p[:, 0] * 0 + 1], 1); inside = step(-0.05, 0.4, nn @ f); w = smooth_noise(p, 30)
    rim = np.maximum(step(0.74, 1.0, np.abs(u) / 0.0405 + 0.45 * np.clip(t - 0.55, 0, 1) + 0.06 * w), step(0.86, 0.96, t))
    c = np.tile(rgb('#5f544a'), (len(p), 1)); c = lay(c, '#564b42', 0.6 + 0.3 * w); c = lay(c, '#83786c', step(0.4, 0.05, t) * 0.4); c = lay(c, '#342a23', step(0.68, 0.98, t) * 0.8)
    c = lay(c, '#94877b', inside * 0.9); c = lay(c, '#5b4c43', inside * bump(u, 0, 0.012) * step(0.85, 0.3, t) * 0.8); c = lay(c, '#d3cbc0', inside * step(0.009, 0.022, np.abs(u) + 0.006 * w) * step(1.0, 0.8, t) * 0.9); c = lay(c, '#cfc4b5', inside * step(0.3, 0.1, t) * 0.7); c = lay(c, '#6b5e54', inside * step(0.0, 0.7, noise(np.stack([u * 5, t * 0.06, u * 0], 1), 70, 3)) * 0.4); c = lay(c, '#3a3027', inside * rim * 0.85); return patchy(p, c, 40, 0.07)
def coat_deer(V, N):
    y, z = high(V), V[:, 2]; o = d_near(V); L = np.full(len(V), 0.04); L += 0.008 * step(0.8, 0.68, y) * step(0.6, 0.66, y) * step(0.24, 0.14, z); L *= 1 - 0.6 * step(0.66, 0.48, y); L += 0.02 * on_tail(V); L += 0.006 * bump(z, -0.55, 0.12); hd = step(-0.64, -0.74, z); L *= 1 - 0.58 * hd; L *= 1 - 0.25 * hd * step(0.03, 0.0, o[:, 2]); L *= 1 - 0.4 * hd * step(-0.05, -0.11, o[:, 2])
    bare = np.maximum(step(-0.62, -0.68, z) * step(-0.03, -0.065, o[:, 2]) * np.maximum(step(-0.12, -0.085, o[:, 1]), step(-0.03, -0.055, o[:, 2]) * step(-0.14, -0.115, o[:, 1])), step(0.03, 0.022, far(mirror(V - DH), D_AT))); return L, (1 - np.maximum(bare, step(0.1, 0.06, y))) * (1 - 0.72 * step(0.5, 0.4, y)) * (1 - 0.35 * hd)
def deer_grizzle(P, C, r):
    """Winter hair is ringed dark and pale, so every lock is a little of one or the other."""
    return C * (1 + (1 - step(0.62, 0.45, high(P))) * np.clip(r.normal(0, 0.13, len(P)), -0.28, 0.28))[:, None]
DEER = dict(pull=0.05, skull=face_of(DH), ears=(0.009, 640), face=lambda V: np.maximum(step(-0.67, -0.74, V[:, 2]) + 0.6 * step(-0.905, -0.93, V[:, 2]) + 0.6 * step(0.03, 0.022, far(mirror(V - DH), D_AT)), 0.25 * step(0.6, 0.45, V[:, 1])), scale=0.55, coat=coat_deer, locks=4700, even=(1.12, 0.92), wide=(0.34, 0.009), lift=0.075, spread=0.25, grizzle=deer_grizzle, vary=0.08, curl=1.84, settle=0.0016, tufts=0.25, carve=((0.014, 0.5), (0.04, 0.35)), flow=deer_flow, clumps=deer_clumps, grain=((190, 34, 190), (190, 190, 34)),
    close=(lambda n, V: (V[:, 2] < -0.7) & (V[:, 1] > 1.2) if n == 'body' else np.full(len(V), n == 'ear'), 2.0),
    finer=(([0, 0.065, 0.09, 0.11], [2.1, 2.1, 1.25, 1.0]), ([1.15, 1.22], [1.0, 2.2]), ([-0.74, -0.62], [2.5, 1.0])), parts=[
        ('body', deer, ((-0.25, -0.02, -1.05), (0.25, 1.48, 0.72)), 0.005, col_deer, 10200, 0.014), ('ear', deer_ear_, ((-0.24, 1.36, -0.78), (0.24, 1.54, -0.6)), 0.0014, col_deer_ear, 900, 0.006),
        ('eye', eye_cap(DH + A(D_EYE), D_R, *D_SEEN), at(DH + A([0, D_EYE[1], D_EYE[2] - 0.006]), 0.07, 0.022, 0.026), 0.0012, '#0b0705', 140, 0.004, 'head'), ('hoof', hooves(DF, DHN, 0.03), ((-0.16, -0.01, -0.46), (0.16, 0.07, 0.48)), 0.0026, '#1d1714', 460, 0.008)])
