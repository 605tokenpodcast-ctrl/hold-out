"""The fox, the hare and the otter as solids, on the joints ../beasts.py has: shapes, colours, and how each coat lies (as beast_forms.py)."""
from beast_forms import *
from beast_forms import at as spots

def seat(head, near, look, r, out):
    """Where an eye of radius `r` sits: under the skin of `head`, going from `near` the way it looks, and standing out of it by `out`."""
    look = A(look) / np.linalg.norm(look); t = np.linspace(0, 0.08, 1601); d = head(A(near) + t[:, None] * look); return tuple(A(near) + look * (t[np.flatnonzero(d < 0)[-1]] - r + out))
def slits(q, at, r, look, slit, corner, tilt):
    """Two lids over an eye that looks along `look`: open by `slit` at the middle, closed at `corner` to each side, the back corner lifted by `tilt`."""
    o = q - A(at); u = (o[:, 2] * look[0] - o[:, 0] * look[2]) / np.hypot(look[0], look[2]); return np.maximum(ball(q, A(at), r), slit * (1 - (u / corner) ** 2) - np.abs(o[:, 1] - tilt * u))

# ---- The fox: a red one in its winter coat.
F_NOSE, F_LOOK = (0, -0.0265, -0.153), (0.72, 0.12, -0.68)
def fox_skull(o):
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.045, 0.004, 0.052, 0.05), (0.008, 0.0105, 0.0585, 0.0525), (-0.028, 0.009, 0.0525, 0.0465), (-0.056, -0.002, 0.039, 0.0375), (-0.079, -0.0135, 0.0265, 0.0285), (-0.108, -0.021, 0.0205, 0.022), (-0.134, -0.0255, 0.0165, 0.0175), (-0.142, -0.0265, 0.013, 0.014)])
    h = smin(h, ball(spin(q, A([0.045, -0.02, 0.0]), y=0.45), A([0.045, -0.02, 0.0]), [0.025, 0.036, 0.042]), 0.022)       # the ruff of the cheeks
    h = smin(h, ml(q, (0.041, -0.006, -0.022), (0.026, -0.016, -0.07), 0.0135, 0.0085), 0.012)                               # cheekbone
    h = smin(h, ml(q, (0.028, 0.034, -0.03), (0.021, 0.021, -0.066), 0.0125, 0.0065), 0.012)                                 # brow
    h = smin(h, ml(o, (0, 0.016, -0.062), (0, -0.0155, -0.136), 0.0125, 0.0085), 0.01)                                       # bridge of the nose
    h = smin(h, ball(q, A([0.0098, -0.0325, -0.128]), [0.0108, 0.0092, 0.0205]), 0.007)                                      # lips under the whiskers
    h = smin(h, ml(q, (0.021, -0.037, -0.04), (0.0045, -0.0445, -0.131), 0.0155, 0.0074), 0.007)                              # lower jaw
    return smin(h, ball(q, A([0.041, 0.034, 0.014]), [0.021, 0.015, 0.015]), 0.018)                                           # where the ears stand
F_AT = seat(fox_skull, (0.012, 0.0085, -0.05), F_LOOK, 0.0102, 0.001); F_EYE = tuple(A(F_AT) + 0.0102 * A(F_LOOK))
def fox_lip(oz): return -0.0385 + 0.05 * (oz + 0.12) + 5.0 * np.clip(oz + 0.08, 0, 1) ** 2
def fox_(p):
    m = mirror(p); x, y, z = p.T
    d = sweep(p, [(0.27, 0.43, 0.05, 0.06), (0.19, 0.43, 0.077, 0.088), (0.03, 0.418, 0.082, 0.097), (-0.12, 0.413, 0.086, 0.114), (-0.23, 0.44, 0.077, 0.107)])
    d = smin(d, sweep(p, [(-0.19, 0.452, 0.074, 0.105), (-0.27, 0.487, 0.07, 0.092), (-0.33, 0.523, 0.063, 0.074), (-0.385, 0.563, 0.053, 0.057)], 44), 0.035); d = smin(d, ball(p, A([0, 0.515, -0.375]), [0.046, 0.04, 0.05]), 0.03)
    d = smin(d, ball(spin(m, A([0.054, 0.425, -0.155]), x=0.3), A([0.054, 0.425, -0.155]), [0.03, 0.09, 0.047]), 0.022); d = smin(d, ball(spin(m, A([0.053, 0.385, 0.17]), x=-0.3), A([0.053, 0.385, 0.17]), [0.038, 0.108, 0.076]), 0.028)
    d = smin(d, chain(p, FOX_F), 0.02); d = smin(d, chain(p, FOX_H), 0.024)
    d = smin(d, ball(m, A([0.054, 0.268, -0.132]), [0.0225, 0.06, 0.029]), 0.014); d = smin(d, ball(m, A([0.055, 0.315, -0.098]), [0.017, 0.022, 0.018]), 0.012)      # forearm, elbow
    d = smin(d, ball(spin(m, A([0.057, 0.25, 0.165]), x=-0.72), A([0.057, 0.25, 0.165]), [0.0205, 0.062, 0.026]), 0.014)                                                 # shank
    d = smin(d, ml(m, (0.054, 0.26, 0.205), (0.05, 0.176, 0.262), 0.012, 0.0085), 0.01); d = smin(d, ml(m, (0.05, 0.174, 0.26), (0.05, 0.06, 0.224), 0.0085, 0.008), 0.008)   # the hock and the sinew under it
    d = smin(d, ball(m, A([0.05, 0.068, -0.157]), [0.0165, 0.017, 0.0165]), 0.008)                                                                                    # wrist
    for fz in (-0.182, 0.193):
        d = smin(d, ball(m, A([0.05, 0.0215, fz + 0.004]), [0.0185, 0.0165, 0.0265]), 0.009); d = smin(d, toes(m, 0.05, fz - 0.021, 0.0073, 0.0105, 4, 0.0128, 0.0155), 0.0032)
    o = p - FH; q = mirror(o); oz, oy = o[:, 2], o[:, 1]; h = fox_skull(o); e = A(F_AT)
    h = smax(h, -ball(q, e + 0.0065 * A(F_LOOK), [0.0108, 0.0088, 0.0112]), 0.005); h = smin(h, slits(q, e, 0.0116, F_LOOK, 0.0059, 0.0108, 0.38), 0.0018)
    h += 0.0024 * bump(oy, fox_lip(oz), 0.002) * step(-0.06, -0.074, oz); h = smin(h, ball(o, A(F_NOSE) + A([0, 0.0005, 0.0075]), [0.0108, 0.0095, 0.009]), 0.005); d = smin(d, h, 0.022)
    tail = sweep(p, [(0.25, 0.448, 0.026, 0.027), (0.34, 0.42, 0.045, 0.045), (0.46, 0.355, 0.061, 0.061), (0.6, 0.27, 0.0625, 0.061), (0.7, 0.223, 0.044, 0.043), (0.765, 0.2, 0.011, 0.011)]); d = smin(d, tail, 0.025)
    d = d + 0.0035 * smooth_noise(p * A([1, 0.7, 1]), 13, 2) * step(0.2, 0.32, y) * step(-0.37, -0.29, z); return smax(d, -0.0003 - y, 0.003)
def fox_ear_(p):
    """Broad at the foot, running straight to a rounded point, and cupped ahead and a little out."""
    m = mirror(p - FH); a, b = A([0.0385, 0.028, 0.014]), A([0.0615, 0.124, 0.01]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.42, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; t = np.clip(o @ ax / l, 0, 1.1); u, v = o @ s, o @ f
    hw = 0.034 * np.clip(1 - t, 0, 1) ** 0.72 * (1 + 0.3 * np.sin(np.pi * np.clip(t, 0, 1))) * (0.86 + 0.14 * step(0, 0.2, t)); v = v - 0.92 * u * u / 0.034 * (1 - 0.35 * t); k = 0.5 + 0.5 * np.clip(1 - t, 0, 1)
    return smax(smax(np.abs(v) - 0.0052 * k, (np.abs(u) - hw) * 0.8, 0.003), np.maximum(-(o @ ax) - 0.01, (t - 1) * l), 0.004)
def fox_nose(p):
    o = p - FH - A(F_NOSE); q = mirror(o); d = ball(q, A([0, 0, 0]), [0.0104, 0.0084, 0.0082]); d = smax(d, -ball(q, A([0.0056, -0.0005, -0.0076]), [0.0027, 0.0025, 0.0046]), 0.0013); d = smax(d, -ball(q, A([0.0098, -0.0022, -0.0045]), [0.003, 0.0012, 0.004]), 0.001)
    d = d + 0.0009 * bump(o[:, 0], 0, 0.0009) * step(-0.003, -0.006, o[:, 2]); return np.minimum(d, fox_pupil(p - FH))
def fox_pupil(o):
    """The upright slit of a fox's eye, black as its nose and so of one piece with it: the eyes themselves have one colour."""
    k = A(F_LOOK) / np.linalg.norm(F_LOOK); q = mirror(o) - A(F_AT); s = np.cross([0, 1, 0], k); s /= np.linalg.norm(s); u, v = q @ s, q @ np.cross(k, s)
    return np.maximum(np.maximum(np.linalg.norm(q, axis=1) - 0.01065, 0.006 - q @ k), (np.hypot(u / 0.0026, v / 0.0056) - 1) * 0.0026)
def small_claw(fronts, y, r, l, n, w, x0):
    def f(p):
        m = mirror(p); d = 1e9 * np.ones(len(p))
        for fz in fronts:
            for k in range(n): u = (k - (n - 1) / 2) / ((n - 1) / 2); a = A([x0 + u * w, y, fz + 0.35 * w * u * u]); d = np.minimum(d, limb(m, a, a + A([0, -y * 0.6, -l]), r, r * 0.3))
        return d
    return f
def col_fox(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - FH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = 0.024 * smooth_noise(p, 9, 3) + 0.006 * smooth_noise(p, 40, 2); hd = step(-0.31, -0.4, z); trunk = step(0.31, 0.23, z); c = np.tile(rgb('#7c4222'), (len(p), 1))
    c = lay(c, '#67301a', step(0.2, 0.95, n[:, 1]) * (1 - hd) * 0.7); c = lay(c, '#96592e', step(0.45, 0.35, y + w) * trunk * 0.6); c = lay(c, '#6f5a48', step(-0.08, 0.22, z) * step(0.38, 0.48, y + w) * trunk * 0.38)
    under = step(0.0, -0.8, n[:, 1] - 4 * w) * step(0.27, 0.35, y) * step(0.16, 0.06, z); chest = step(-0.13, -0.27, z + w) * step(0.6, 0.5, y + w) * step(0.22, 0.36, y) * step(-0.05, -0.95, n[:, 2] + 0.4 * n[:, 1] + 5 * w); white = np.maximum(under * (1 - hd), chest)
    c = lay(c, '#a58a70', np.sqrt(np.clip(white, 0, 1)) * 0.7); c = lay(c, '#cbc1b2', white * white * (3 - 2 * white) * 0.95)
    leg = step(0.33, 0.17, y + w - 0.03 * n[:, 2] * -1) * step(0.4, 0.31, z); c = lay(c, '#4b2917', np.sqrt(leg) * 0.55); c = lay(c, '#17110e', leg * leg * (3 - 2 * leg) * 0.97)
    t = step(0.24, 0.33, z) * step(0.48, 0.41, y - (z - 0.3) * -0.6); c = lay(c, '#7c4322', t * 0.7); c = lay(c, '#3a2219', t * step(0.0, 0.85, n[:, 1] + 4 * w) * 0.5); c = lay(c, '#dcd5c8', step(0.625, 0.7, z + w))
    hd = hd * (1 - chest * step(-0.02, -0.05, oy)); c = lay(c, '#8c4a21', hd * 0.9); c = lay(c, '#74391a', hd * step(0.01, 0.055, oy) * 0.5); c = lay(c, '#96653c', hd * bump(oz, -0.09, 0.025) * step(-0.024, 0.0, oy) * 0.35)
    jaw = hd * step(0.0, -0.03, oy + 0.24 * np.clip(-oz - 0.05, 0, 1) - 0.12 * np.clip(q[:, 0] - 0.03, 0, 1) + 0.25 * w) * step(0.075, 0.02, oz); c = lay(c, '#b98d66', np.sqrt(jaw) * 0.6); c = lay(c, '#ddd6ca', jaw * 0.96)
    c = lay(c, '#3a241a', hd * bump(np.hypot((oz + 0.092) * 0.6 + (oy + 0.012) * 0.8, ((oy + 0.012) * 0.6 - (oz + 0.092) * 0.8) * 0.45), 0.0, 0.0085) * 0.5)          # the dark streak from eye to lip
    e = far(q, F_EYE); c = lay(c, '#b07a4c', bump(e, 0.02, 0.005) * step(0.0, 0.02, oy) * hd * 0.35); c = lay(c, '#0f0a08', step(0.0122, 0.0092, e) * 0.88)
    c = lay(c, '#120d0b', step(0.0155, 0.011, far(o, F_NOSE)) * 0.92); c = lay(c, '#1c1210', bump(oy, fox_lip(oz), 0.0018) * step(-0.06, -0.076, oz) * 0.8); return patchy(p, c, 14, 0.13)
def col_fox_ear(p, n):
    o = mirror(p - FH); f = step(0.45, -0.35, n[:, 2]); c = np.tile(rgb('#1b1310'), (len(p), 1)); c = lay(c, '#7a3f1d', step(0.085, 0.045, o[:, 1]) * (1 - f) * 0.9)
    return lay(lay(c, '#b9ab98', f * 0.88), '#6d5545', f * step(0.095, 0.045, o[:, 1]) * 0.45)
def coat_fox(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - FH; L = np.full(len(V), 0.035); L += 0.01 * bump(z, -0.29, 0.1) * step(0.36, 0.42, y); L *= 1 - 0.7 * step(0.34, 0.2, y) * step(0.36, 0.3, z); L += 0.028 * step(0.28, 0.44, z); L *= 1 - 0.22 * step(-0.2, -0.28, z) * step(0.0, -0.6, N[:, 2])
    hd = step(-0.33, -0.41, z); L *= 1 - 0.42 * hd; L *= 1 - 0.62 * hd * step(-0.03, -0.075, o[:, 2]); bare = np.maximum(hd * step(-0.08, -0.115, o[:, 2]), step(0.026, 0.0185, far(mirror(o), F_EYE))); return L, 1 - np.maximum(bare, step(0.045, 0.025, y) * (z < 0.33))

# ---- The hare: a snowshoe hare gone white, black at the tips of its ears, with feet to walk on snow.
H_NOSE, H_LOOK = (0, -0.0155, -0.0915), (0.92, 0.12, -0.37)
def hare_skull(o):
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.035, -0.004, 0.034, 0.038), (0.006, 0.003, 0.0375, 0.0405), (-0.026, 0.0015, 0.034, 0.0375), (-0.053, -0.006, 0.0262, 0.031), (-0.074, -0.0145, 0.0195, 0.0235), (-0.0835, -0.0185, 0.0145, 0.0175)])
    h = smin(h, ball(q, A([0.0215, -0.018, -0.022]), [0.019, 0.0235, 0.031]), 0.013); h = smin(h, ml(q, (0.031, -0.004, -0.012), (0.02, -0.009, -0.056), 0.0085, 0.006), 0.009)         # cheeks and cheekbone
    h = smin(h, ml(o, (0, 0.018, -0.03), (0, -0.006, -0.078), 0.0125, 0.0085), 0.01); h = smin(h, ball(q, A([0.0085, -0.0225, -0.0765]), [0.0108, 0.0108, 0.0145]), 0.005)               # bridge, and the split lip
    h = smin(h, ml(o, (0, -0.0325, -0.04), (0, -0.0345, -0.0705), 0.0125, 0.007), 0.007); h = smin(h, ml(q, (0.0285, 0.0225, -0.012), (0.0255, 0.0205, -0.042), 0.0085, 0.0045), 0.009)   # chin and brow
    return smin(h, ball(q, A([0.0165, 0.034, 0.012]), [0.0145, 0.012, 0.0125]), 0.013)
H_AT = seat(hare_skull, (0.006, 0.0085, -0.027), H_LOOK, 0.0098, 0.002); H_EYE = tuple(A(H_AT) + 0.0098 * A(H_LOOK))
def hare_lip(oz): return -0.0295 + 0.1 * (oz + 0.08)
def hare_(p):
    m = mirror(p); x, y, z = p.T
    d = sweep(p, [(0.165, 0.128, 0.05, 0.055), (0.125, 0.15, 0.074, 0.086), (0.05, 0.178, 0.075, 0.094), (-0.03, 0.186, 0.067, 0.088), (-0.085, 0.212, 0.058, 0.076), (-0.122, 0.257, 0.051, 0.064), (-0.146, 0.3, 0.041, 0.047)], 60)
    d = smin(d, ball(spin(m, A([0.057, 0.122, 0.085]), x=-0.35), A([0.057, 0.122, 0.085]), [0.034, 0.069, 0.079]), 0.018); d = smin(d, ball(m, A([0.033, 0.17, -0.068]), [0.028, 0.058, 0.038]), 0.022)   # haunch and shoulder
    d = smin(d, chain(p, HARE_F), 0.014); d = smin(d, chain(p, HARE_H), 0.014); d = smin(d, ball(m, A([0.036, 0.095, -0.066]), [0.0165, 0.036, 0.0185]), 0.012)
    d = smin(d, ml(m, (0.068, 0.0165, 0.095), (0.07, 0.0145, -0.02), 0.0145, 0.0165), 0.01); d = smin(d, ball(m, A([0.0665, 0.027, 0.113]), [0.0135, 0.018, 0.016]), 0.012)                                 # the long hind feet, and the heel
    d = smin(d, toes(m, 0.07, -0.031, 0.0072, 0.0095, 4, 0.0135, 0.0165), 0.0035); d = smin(d, ball(m, A([0.0315, 0.0125, -0.119]), [0.013, 0.0115, 0.021]), 0.007); d = smin(d, toes(m, 0.0315, -0.137, 0.005, 0.0075, 4, 0.0088, 0.0105), 0.0025)
    o = p - HH; q = mirror(o); ox, oy, oz = o.T; h = hare_skull(o); e = A(H_AT)
    h = smax(h, -ball(q, e + 0.0075 * A(H_LOOK), [0.0098, 0.0098, 0.0112]), 0.0045); h = smin(h, slits(q, e, 0.0114, H_LOOK, 0.0072, 0.0098, 0.16), 0.0016)
    h = smax(h, -ball(q, A([0.0045, -0.0135, -0.0925]), [0.0029, 0.0016, 0.0042]), 0.001); h += 0.0026 * bump(ox, 0, 0.0014) * step(-0.078, -0.084, oz) * step(-0.0145, -0.019, oy); h += 0.0019 * bump(oy, hare_lip(oz), 0.0016) * step(-0.053, -0.066, oz)
    d = smin(d, h, 0.02); d = smin(d, ball(p, A([0, 0.158, 0.197]), [0.019, 0.026, 0.02]), 0.012) + 0.0024 * smooth_noise(p, 22, 2) * step(-0.13, -0.09, z) * step(0.03, 0.07, y); return smax(d, -0.0002 - y, 0.0025)
def hare_ear_(p): return ear(p - HH, (0.0165, 0.032, 0.012), (0.0335, 0.128, 0.04), 0.0178, 0.0036, 0.85)
def col_hare(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - HH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; c = np.tile(rgb('#d0cfcb'), (len(p), 1)); hd = step(-0.11, -0.17, z); f = 0.5 + 0.5 * smooth_noise(p, 13, 3)
    c = lay(c, '#a79a88', step(0.1, 1.0, n[:, 1]) * step(0.35, 0.9, f) * 0.2); c = lay(c, '#b3a794', hd * step(-0.2, 0.9, n[:, 1]) * 0.3); c = lay(c, '#b9ab97', step(0.06, 0.01, y) * 0.5); c = lay(c, '#dcdcd9', step(-0.1, -0.9, n[:, 1]) * 0.7)
    e = far(q, H_EYE); c = lay(c, '#e2e0da', hd * bump(e, 0.0195, 0.004) * 0.6); c = lay(c, '#3a2a22', step(0.0125, 0.0098, e) * 0.8); c = lay(c, '#17100d', step(0.0106, 0.0086, e) * 0.9)
    c = lay(c, '#8d6a5e', step(0.0105, 0.005, far(o, H_NOSE)) * 0.85); return lay(c, '#4a342c', bump(oy, hare_lip(oz), 0.0014) * step(-0.053, -0.068, oz) * hd * 0.4)
def col_hare_ear(p, n):
    o = mirror(p - HH); f = step(0.0, -0.75, n[:, 2]); w = 0.004 * noise(p, 60); c = np.tile(rgb('#c4c0b8'), (len(p), 1)); c = lay(c, '#a98476', f * step(0.118, 0.08, o[:, 1]) * 0.6); c = lay(c, '#7d5a4e', f * step(0.075, 0.035, o[:, 1]) * 0.4); return lay(c, '#120d0b', step(0.106, 0.122, o[:, 1] + w) * 0.97)
def coat_hare(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - HH; L = np.full(len(V), 0.026); L *= 1 - 0.5 * step(0.08, 0.03, y); L += 0.008 * step(0.17, 0.195, z); L += 0.006 * bump(z, -0.1, 0.05); hd = step(-0.12, -0.17, z); L *= 1 - 0.5 * hd; L *= 1 - 0.45 * hd * step(-0.04, -0.07, o[:, 2])
    return L, 1 - np.maximum(step(0.0245, 0.0195, far(mirror(o), H_EYE)), np.maximum(hd * step(-0.058, -0.074, o[:, 2]), np.maximum(step(0.014, 0.007, y), step(0.05, 0.035, y) * step(-0.2, -0.6, N[:, 1]))))

# ---- The otter: a river otter, sleek, thick in the neck, with a broad flat head and a tail as thick as a leg.
O_EYE, O_NOSE = (0.0345, 0.0225, -0.0655), (0, -0.0075, -0.1265)
def otter_(p):
    m = mirror(p); x, y, z = p.T
    d = sweep(p, [(0.31, 0.12, 0.062, 0.058), (0.21, 0.145, 0.088, 0.084), (0.06, 0.158, 0.09, 0.092), (-0.1, 0.152, 0.083, 0.09), (-0.2, 0.172, 0.076, 0.084), (-0.29, 0.222, 0.066, 0.07), (-0.36, 0.272, 0.058, 0.057)])
    d = smin(d, ball(m, A([0.06, 0.125, -0.15]), [0.036, 0.058, 0.05]), 0.02); d = smin(d, ball(m, A([0.062, 0.115, 0.2]), [0.042, 0.062, 0.065]), 0.025); d = smin(d, chain(p, OTTER_F), 0.02); d = smin(d, chain(p, OTTER_H), 0.024)
    for fx, fz, w in ((0.0805, -0.192, 0.021), (0.0875, 0.17, 0.026)):                                          # webbed feet
        d = smin(d, ball(m, A([fx, 0.012, fz]), [w, 0.0115, 0.032]), 0.01); d = smin(d, toes(m, fx, fz - 0.026, 0.0062, 0.0085, 5, w * 0.86, 0.0145), 0.0045)
    d = smin(d, sweep(p, [(0.27, 0.118, 0.056, 0.05), (0.42, 0.078, 0.047, 0.038), (0.6, 0.043, 0.032, 0.025), (0.78, 0.025, 0.017, 0.0135), (0.88, 0.02, 0.006, 0.006)]), 0.035)
    o = p - OH; q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.06, -0.002, 0.052, 0.05), (0.02, 0.008, 0.058, 0.047), (-0.02, 0.007, 0.057, 0.0435), (-0.055, 0.001, 0.0485, 0.038), (-0.082, -0.006, 0.037, 0.031), (-0.104, -0.0115, 0.025, 0.023)])
    h = smin(h, ball(q, A([0.0195, -0.0175, -0.089]), [0.0215, 0.0165, 0.0205]), 0.009); h = smin(h, ball(o, A([0, -0.034, -0.072]), [0.021, 0.0095, 0.03]), 0.01)   # whisker pads and chin
    h = smin(h, ball(q, A([0.036, -0.018, -0.02]), [0.026, 0.028, 0.035]), 0.016); h = smin(h, ml(q, (0.034, 0.031, -0.045), (0.029, 0.029, -0.071), 0.0085, 0.005), 0.01)
    h = smax(h, -ball(q, A([0.0405, 0.0225, -0.0685]), [0.0075, 0.007, 0.009]), 0.0035); h = smin(h, lids(q, (0.0325, 0.0225, -0.064), 0.0085, 0.0056, 0.1, 22.0), 0.002)
    h += 0.003 * bump(oy, -0.0255 - 0.09 * (oz + 0.1), 0.0025) * step(-0.05, -0.065, oz); h = smin(h, ball(o, A([0, -0.0075, -0.1185]), [0.0135, 0.0098, 0.0095]), 0.005)
    return smin(d, h, 0.02) + 0.0016 * smooth_noise(p, 16, 2) * step(0.03, 0.06, y)
def otter_ear_(p): return ear(p - OH, (0.048, 0.022, 0.018), (0.062, 0.043, 0.022), 0.0125, 0.0045, 0.5)
def otter_nose(p):
    q = mirror(p - OH - A(O_NOSE)); d = ball(q, A([0, 0, 0]), [0.0135, 0.0092, 0.0068]); return smax(d, -ball(q, A([0.0066, -0.0012, -0.0068]), [0.003, 0.0024, 0.004]), 0.0014)
def col_otter(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - OH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = 0.012 * smooth_noise(p, 14, 3); c = np.tile(rgb('#3e2d22'), (len(p), 1)); c = lay(c, '#2a1d16', step(0.3, 1, n[:, 1]) * 0.75); c = lay(c, '#564234', step(0.0, -0.7, n[:, 1]) * (z < 0.32) * 0.75)
    th = step(-0.2, -0.3, z) * step(0.25, -0.35, n[:, 1] - n[:, 2] * 0.35); c = lay(c, '#8b7a67', th * 0.85); hd = step(-0.33, -0.38, z); c = lay(c, '#9a8a76', hd * step(-0.002, -0.014, oy + w * 0.4 + 0.1 * np.clip(oz + 0.05, 0, 1)) * 0.85)
    c = lay(c, '#241913', step(0.045, 0.02, y) * (z < 0.32) * 0.7); c = lay(c, '#0f0a08', step(0.0115, 0.0085, far(q, O_EYE)) * 0.95); c = lay(c, '#120d0b', step(0.0165, 0.012, far(o, O_NOSE)) * 0.95); c = lay(c, '#2b1d17', bump(oy, -0.0255 - 0.09 * (oz + 0.1), 0.0018) * step(-0.05, -0.065, oz) * 0.8)
    pad = step(0.022, 0.012, far(q, (0.024, -0.016, -0.096))); c = lay(c, '#4b3a2f', pad * (np.sin(oy * 1500) * np.sin(oz * 1500) > 0.45) * 0.8); return patchy(p, c, 18, 0.14)
def col_otter_ear(p, n): return lay(np.tile(rgb('#33241b'), (len(p), 1)), '#5e4b3c', step(0.0, -0.5, n[:, 2]) * 0.6)
def coat_otter(V, N):
    z = V[:, 2]; o = V - OH; L = np.full(len(V), 0.017); L += 0.004 * step(0.25, 0.4, z); hd = step(-0.33, -0.4, z); L *= 1 - 0.4 * hd; return L, 1 - np.maximum(np.maximum(step(0.018, 0.0135, far(mirror(o), O_EYE)), hd * step(-0.075, -0.09, o[:, 2])), step(0.022, 0.014, V[:, 1]) * (z < 0.32))

FORM.update(
    fox=dict(pull=0.06, fine={0: [(-0.13, 1), (-0.06, 1), (-0.045, 1.7), (0.045, 1.7), (0.06, 1), (0.13, 1)], 1: [(-0.01, 1), (0.5, 1), (0.52, 1.7), (0.6, 1.7), (0.62, 1), (0.68, 1)], 2: [(-0.61, 1.8), (-0.43, 1.8), (-0.4, 1), (0.83, 1)]}, ears=(0.0085, 520), face=lambda V: step(-0.36, -0.42, V[:, 2]), scale=0.32, coat=coat_fox, locks=4200, wide=(0.66, 0.0085), lift=0.06, curl=1.62, vary=0.07, even=(1.22, 0.88), inner=0.22, streak=0.2, deep=0.45, grain=((230, 42, 230), (230, 230, 42)), parts=[
        ('body', fox_, ((-0.13, -0.01, -0.61), (0.13, 0.68, 0.83)), 0.0032, col_fox, 5060, 0.009), ('ear', fox_ear_, ((-0.13, 0.58, -0.45), (0.13, 0.745, -0.32)), 0.0012, col_fox_ear, 460, 0.006),
        ('eye', eyes(FH + A(F_AT), 0.0102), spots(FH + A(F_AT), F_AT[0] + 0.012, 0.012, 0.012), 0.0008, '#8a4c14', 180, 0.002, 'head'), ('nose', fox_nose, (tuple(FH + A([-0.05, -0.042, -0.168])), tuple(FH + A([0.05, 0.024, -0.05]))), 0.0007, '#0b0808', 260, 0.002, 'head'), ('claw', small_claw((-0.206, 0.169), 0.011, 0.0028, 0.012, 4, 0.0135, 0.05), ((-0.08, -0.003, -0.25), (0.08, 0.025, 0.2)), 0.001, '#1d1814', 240, 0.002)]),
    hare=dict(pull=0.06, fine={0: [(-0.12, 1), (-0.05, 1), (-0.04, 1.6), (0.04, 1.6), (0.05, 1), (0.12, 1)], 1: [(-0.006, 1), (0.26, 1), (0.275, 1.6), (0.35, 1.6), (0.36, 1), (0.4, 1)], 2: [(-0.27, 1.6), (-0.17, 1.6), (-0.15, 1), (0.23, 1)]}, ears=(0.007, 480), face=lambda V: step(-0.14, -0.18, V[:, 2]), scale=0.22, coat=coat_hare, locks=3440, wide=(0.6, 0.0056), lift=0.07, curl=1.68, vary=0.07, even=(1.16, 0.9), inner=0.2, streak=0.2, deep=0.45, grain=((330, 60, 330), (330, 330, 60)), parts=[
        ('body', hare_, ((-0.12, -0.006, -0.27), (0.12, 0.4, 0.23)), 0.0021, col_hare, 4320, 0.006), ('ear', hare_ear_, ((-0.07, 0.33, -0.18), (0.07, 0.48, -0.08)), 0.0008, col_hare_ear, 520, 0.004), ('eye', eyes(HH + A(H_AT), 0.0098), spots(HH + A(H_AT), H_AT[0] + 0.014, 0.014, 0.014), 0.0009, '#120a06', 220, 0.002, 'head')]),
    otter=dict(pull=0.025, ears=(0.007, 160), face=lambda V: step(-0.36, -0.42, V[:, 2]), scale=0.3, coat=coat_otter, locks=2300, wide=(0.96, 0.0085), lift=0.12, curl=1.5, grain=((260, 40, 260), (260, 260, 40)), parts=[
        ('body', otter_, ((-0.13, -0.01, -0.53), (0.13, 0.37, 0.91)), 0.0029, col_otter, 5200, 0.008), ('ear', otter_ear_, ((-0.09, 0.29, -0.4), (0.09, 0.35, -0.34)), 0.0012, col_otter_ear, 180, 0.004),
        ('eye', eyes(OH + A((0.0325, 0.0225, -0.064)), 0.0079), spots(OH + A([0, 0.0225, -0.064]), 0.0455, 0.012, 0.012), 0.0008, '#0a0706', 120, 0.002, 'head'), ('nose', otter_nose, spots(OH + A(O_NOSE), 0.018, 0.014, 0.012), 0.0008, '#0a0706', 160, 0.002, 'head')]))
