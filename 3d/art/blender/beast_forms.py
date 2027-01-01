"""The bear, the deer and the wolf as solids, finer than ../beasts.py has them but on its joints: shapes, colours, and how each coat lies."""
from anatomy import *
import beasts
from figure import spin
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def far(q, at): return np.linalg.norm(q - A(at), axis=1)
def lids(q, at, r, slit, tilt=0.0, bend=5.0, long=1.3):
    """Two lids round an eye at `at`, open by `slit`, the corners drawn to points; `tilt` lifts the back corner."""
    y, z = q[:, 1] - at[1] - tilt * (q[:, 2] - at[2]), q[:, 2] - at[2]
    return np.maximum(ball(q, A(at), [r * 1.06, r * 1.1, r * long]), slit - np.abs(y) - bend * z * z)
def toes(m, x, z, r, y, n, w, l):
    """The ends of a paw's toes, side by side in a slight arc."""
    d = None
    for k in range(n): u = (k - (n - 1) / 2) / ((n - 1) / 2); q = ball(m, A([x + u * w, y, z + 0.4 * l * u * u]), [r, r * 0.95, l]); d = q if d is None else np.minimum(d, q)
    return d
def patchy(p, c, f, k): return np.clip(c * (1 - k + 2 * k * (0.5 + 0.5 * smooth_noise(p, f, 3)))[:, None], 0, 1)


# ---- The bear: a black one, fat for the winter, with a brown muzzle. No hump: its back rises to the rump. Flat broad forehead, straight nose line,
# small eyes close together, a deep square-ended muzzle, and the whole sole on the ground, heel and all.
BF = [(0.15, 0.66, -0.48, 0.15), (0.175, 0.4, -0.33, 0.112), (0.166, 0.14, -0.36, 0.077), (0.166, 0.065, -0.395, 0.062), (0.168, 0.048, -0.445, 0.05)]                # shoulder, elbow, wrist, and the paw's two
BHN = [(0.13, 0.72, 0.42, 0.2), (0.17, 0.39, 0.28, 0.142), (0.153, 0.13, 0.405, 0.07), (0.155, 0.065, 0.345, 0.056), (0.157, 0.048, 0.285, 0.05)]                # hip, stifle, heel, and the foot's
B_EYE, B_NOSE = (0.068, 0.038, -0.1755), (0, -0.032, -0.336)
def turned(m, z0, k):
    """Paws that toe in: what's ahead of z0 leans to the middle."""
    q = m.copy(); q[:, 0] += k * np.clip(z0 - m[:, 2], 0, 0.3); return q
def bear_lip(oz): return -0.0905 - 0.004 * bump(oz, -0.27, 0.04) - 0.012 * step(-0.25, -0.17, oz)      # where the mouth is, along its length
def bear_lids(q, at, r, slit, bend, tilt):
    """`lids`, for an eye that looks ahead as much as aside: the slit runs across the way it looks."""
    o = q - A(at); u = 0.66 * o[:, 0] + 0.75 * o[:, 2]; return np.maximum(ball(q, A(at), r), slit - np.abs(o[:, 1] - tilt * u) - bend * u * u)
def bear_o(p):
    """From its head's joint, the muzzle told a sixth longer than it is."""
    o = p - BH; o[:, 2] += 0.17 * np.minimum(o[:, 2] + 0.17, 0); return o
B_TIP = BH + A([0, B_NOSE[1], -0.17 - (-0.17 - B_NOSE[2]) / 1.17])        # where that puts the nose
TRUNK = Loft([(0, 0.76, 0.52, 0.12, 0.17, 0.19), (0, 0.742, 0.46, 0.19, 0.235, 0.25), (0, 0.715, 0.35, 0.25, 0.29, 0.31), (0, 0.69, 0.15, 0.275, 0.305, 0.325), (0, 0.68, -0.08, 0.272, 0.31, 0.32), (0, 0.69, -0.28, 0.245, 0.31, 0.305, 1.9, 2), (0, 0.7, -0.44, 0.2, 0.27, 0.26), (0, 0.71, -0.56, 0.13, 0.17, 0.18)])
NECK = Loft([(0, 0.72, -0.34, 0.2, 0.25, 0.27), (0, 0.76, -0.54, 0.187, 0.21, 0.245), (0, 0.8, -0.7, 0.168, 0.178, 0.205), (0, 0.84, -0.84, 0.15, 0.15, 0.168)])
BLADE = Loft([(0.09, 0.885, -0.24, 0.06, 0.09, 0.09), (0.135, 0.8, -0.36, 0.075, 0.1, 0.11), (0.15, 0.67, -0.47, 0.08, 0.09, 0.1)])
ARM = Loft([(0.15, 0.68, -0.465, 0.085, 0.085, 0.1), (0.18, 0.53, -0.41, 0.08, 0.09, 0.13), (0.178, 0.41, -0.335, 0.066, 0.07, 0.09)]); TRICEPS = Loft([(0.135, 0.78, -0.25, 0.07, 0.1, 0.09), (0.178, 0.6, -0.26, 0.08, 0.13, 0.09), (0.178, 0.44, -0.285, 0.055, 0.08, 0.05)])
FORE = Loft([(0.18, 0.47, -0.335, 0.085, 0.095, 0.115), (0.176, 0.38, -0.335, 0.078, 0.083, 0.1), (0.17, 0.26, -0.345, 0.071, 0.069, 0.082), (0.166, 0.16, -0.36, 0.067, 0.061, 0.069), (0.166, 0.095, -0.38, 0.066, 0.06, 0.06), (0.167, 0.06, -0.41, 0.066, 0.05, 0.048)])
RUMP = Loft([(0.055, 0.82, 0.14, 0.1, 0.11, 0.14), (0.085, 0.835, 0.32, 0.115, 0.145, 0.15), (0.07, 0.79, 0.49, 0.095, 0.125, 0.16)])
THIGH = Loft([(0.125, 0.76, 0.4, 0.105, 0.19, 0.22), (0.15, 0.6, 0.385, 0.115, 0.19, 0.225), (0.165, 0.46, 0.368, 0.103, 0.145, 0.185), (0.168, 0.37, 0.36, 0.08, 0.09, 0.125)])
SHANK = Loft([(0.172, 0.42, 0.315, 0.088, 0.09, 0.14), (0.167, 0.3, 0.34, 0.075, 0.072, 0.11), (0.159, 0.2, 0.378, 0.063, 0.06, 0.082), (0.154, 0.11, 0.4, 0.056, 0.055, 0.06)])
# broad flat paws: how far out, how far along, how long and how wide; ahead of where and how much they toe in
B_PAWS = ((0.169, -0.43, 0.062, 0.074, -0.37, 0.22), (0.158, 0.3, 0.066, 0.067, 0.31, 0.1))
def bear(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = smin(TRUNK(p), NECK(p), 0.12); d = smin(d, union(m, 0.07, BLADE, ARM, TRICEPS), 0.08); d = smin(d, FORE(m), 0.05); d = smin(d, union(m, 0.07, RUMP, THIGH), 0.1); d = smin(d, SHANK(m), 0.12)
    d = smin(d, ball(p, A([0, 0.58, -0.5]), [0.15, 0.16, 0.12]), 0.1)                                          # breast
    d = smin(d, ball(m, A([0.18, 0.415, -0.255]), [0.04, 0.05, 0.035]), 0.035)                                  # elbow
    d = smin(d, limb(m, A([0.16, 0.33, 0.43]), A([0.153, 0.12, 0.44]), 0.07, 0.042), 0.06)                      # calf, running down to the heel
    f, h = (turned(m, *q[4:]) for q in B_PAWS)
    d = smin(d, ml(m, (0.152, 0.055, 0.43), (0.156, 0.05, 0.31), 0.05, 0.05), 0.035)                            # the heel, flat on the ground
    for q, (x0, fz, l, w, *_) in zip((f, h), B_PAWS):                                 # broad flat paws
        d = smin(d, ball(q, A([x0, 0.05, fz]), [w, 0.045, l]), 0.03); d = smin(d, toes(q, x0, fz - l * 0.86, 0.0195, 0.029, 5, w * 0.77, 0.03), 0.009)
    d += 0.017 * bump(z + 0.32 * (y - 0.62), -0.19, 0.08) * step(0.16, 0.25, ax) * step(0.88, 0.72, y) * step(0.42, 0.55, y)          # behind the shoulder
    d += 0.014 * bump(z - 0.3 * (y - 0.62), 0.235, 0.08) * step(0.16, 0.25, ax) * step(0.95, 0.8, y) * step(0.38, 0.5, y)            # flank
    d = smax(d, -0.0005 - y, 0.012)                                       # soles flat
    o = bear_o(p); q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]
    h = loft(o, [(0.1, 0.0, 0.142, 0.145), (0.0, 0.002, 0.148, 0.141), (-0.07, -0.006, 0.128, 0.126), (-0.13, -0.016, 0.096, 0.11), (-0.18, -0.026, 0.077, 0.0965), (-0.24, -0.038, 0.062, 0.08), (-0.3, -0.0495, 0.0535, 0.068), (-0.36, -0.058, 0.051, 0.06)])
    h = smax(h, -oz - 0.337 - 0.1 * (oy + 0.05), 0.022)                                                      # the muzzle's end, cut square
    h = smin(h, ball(o, A([0, 0.078, -0.055]), [0.108, 0.06, 0.088]), 0.04)                                     # broad flat forehead
    h = smin(h, ball(q, A([0.102, -0.035, -0.035]), [0.068, 0.094, 0.09]), 0.045)                             # cheek and jaw muscle
    h = smin(h, ml(q, (0.092, 0.012, -0.075), (0.066, 0.006, -0.145), 0.03, 0.013), 0.025)                     # cheekbone
    h = smin(h, ml(q, (0.055, -0.1, -0.1), (0.019, -0.119, -0.288), 0.036, 0.0215), 0.022)                     # lower jaw
    h = smin(h, ball(o, A([0, -0.117, -0.272]), [0.034, 0.024, 0.038]), 0.02)                                   # chin
    h = smin(h, ml(q, (0.067, 0.076, -0.11), (0.054, 0.065, -0.166), 0.024, 0.0115), 0.022)                    # brow
    h = smin(h, ball(q, A([0.028, -0.066, -0.27]), [0.0265, 0.031, 0.062]), 0.014)                             # upper lips, deep and loose
    h += 0.006 * bump(oy - 0.25 * (oz + 0.2), -0.03, 0.02) * bump(oz, -0.205, 0.035) * step(0.02, 0.04, qx)            # the hollow below the eye
    h = smax(h, -ball(q, A([0.0735, 0.037, -0.1805]), [0.0165, 0.0135, 0.0195]), 0.01); h = smin(h, bear_lids(q, (0.0618, 0.038, -0.1693), 0.0152, 0.0108, 38.0, -0.2), 0.002)
    lip = bear_lip(oz); h += 0.006 * bump(oy, lip, 0.004) * step(-0.168, -0.195, oz); h -= 0.0025 * bump(oy, lip - 0.011, 0.007) * step(-0.17, -0.2, oz)    # the mouth, and the lower lip's edge
    h = smax(h, -oz - 0.315, 0.018) * step(-0.092, -0.1, oy) + h * step(-0.1, -0.092, oy)                      # the chin stands back
    h = smin(h, ball(o, A([0, -0.038, -0.325]), [0.043, 0.034, 0.022]), 0.012); h += 0.004 * bump(ox, 0, 0.0028) * step(-0.3, -0.325, oz) * step(-0.05, -0.06, oy) * step(-0.092, -0.084, oy)
    d = smin(d, h, 0.07); d = smin(d, sweep(p, [(0.59, 0.84, 0.04, 0.035), (0.65, 0.78, 0.034, 0.026), (0.665, 0.715, 0.014, 0.012)]), 0.03)      # a stub of a tail
    furry = step(0.1, 0.3, y) * step(-1.0, -0.88, z); leg = step(0.5, 0.34, y)
    return d + (0.0075 * smooth_noise(p * [1.3, 1, 0.6], 8, 2) * (1 - leg) + 0.005 * smooth_noise(p * [1.3, 0.5, 1.3], 12, 4) * leg) * furry
def bear_ear_(p): return ear(p - BH, (0.11, 0.074, 0.022), (0.153, 0.182, 0.03), 0.054, 0.0135, 0.62)
def bear_nose(p):
    """The leather: broad, flat in front, two comma nostrils that run out to the sides, a groove down the middle."""
    o = bear_o(p) - A(B_NOSE); q = mirror(o); d = ball(o, A([0, 0, 0.004]), [0.0395, 0.03, 0.024]); d = smax(d, -o[:, 2] - 0.0165 + 0.22 * o[:, 1], 0.009)
    d = smax(d, -ball(q, A([0.016, -0.0045, -0.02]), [0.0098, 0.0092, 0.0125]), 0.003); d = smax(d, -limb(q, A([0.02, -0.0075, -0.017]), A([0.039, -0.001, -0.004]), 0.0066, 0.0036), 0.003)
    return d + 0.003 * bump(o[:, 0], 0, 0.0018) * step(0.004, -0.004, o[:, 1])
def bear_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for (x0, fz, long, w, z0, k), l in zip(B_PAWS, (0.042, 0.027)):
        q = turned(m, z0, k)
        for t in range(5): u = (t - 2) / 2; a = A([x0 + u * w * 0.77, 0.034, fz - long * 0.86 - 0.023 + 0.012 * u * u]); c = a + A([0, 0.002, -l * 0.45]); d = np.minimum(d, smin(limb(q, a, c, 0.0078, 0.0062), limb(q, c, c + A([0, -0.026, -l * 0.42]), 0.0062, 0.0016), 0.004))
    return d
def bear_eye(p):
    """Only the front of the eye, which is what shows: ../../src/fur.ts keeps hair off as far round an eye as it's big."""
    q = mirror(p) - (BH + A([0.0634, 0.038, -0.1711])); return smax(ball(q, A([0, 0, 0]), 0.0142), 0.005 - (0.66 * q[:, 0] - 0.75 * q[:, 2]), 0.0008)
def col_bear(p, n):
    o = bear_o(p); q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]; c = np.tile(rgb('#17191d'), (len(p), 1)); y, z = p[:, 1], p[:, 2]; body = step(-0.95, -0.8, z); wave = 0.5 + 0.5 * smooth_noise(p * [1, 1, 0.6], 5, 3)
    # Soot black, rusty where the sun gets at it: over the shoulders, along the back and down the flanks.
    c = lay(c, '#222428', body * step(0.1, 0.9, n[:, 1]) * (0.3 + 0.5 * wave)); c = lay(c, '#202228', body * np.maximum(bump(z, -0.38, 0.2) * step(0.45, 0.7, y), bump(z, 0.42, 0.24) * step(0.4, 0.65, y)) * wave * 0.7); c = lay(c, '#1d1f24', body * bump(y, 0.62, 0.14) * step(0.35, 0.7, wave) * 0.6)
    c = lay(c, '#151516', step(0.5, 0.2, y) * 0.8); c = lay(c, '#151617', step(0.0, -0.7, n[:, 1]) * 0.6); c = lay(c, '#1d1d1f', step(-0.88, -1.0, z) * 0.7)
    # The muzzle: dark brown from between the eyes, tan on the sides, greyer at the lips and chin.
    w = oz + 0.02 * smooth_noise(p, 22, 4) - 0.1 * np.clip(-oy - 0.03, 0, 0.1); low_ = step(0.0, -0.055, oy + 0.01 * noise(p, 60)); c = lay(c, '#211f1f', step(-0.18, -0.22, w) * 0.9); c = lay(c, '#3a3431', step(-0.205, -0.275, w) * 0.85)
    c = lay(c, '#9c7d63', step(-0.2, -0.265, w) * low_ * step(0.02, 0.042, qx) * 0.9); c = lay(c, '#4c3f37', step(-0.19, -0.23, w) * step(0.03, 0.01, qx) * (0.45 + 0.4 * smooth_noise(p * [3, 1, 0.5], 22, 2))); c = lay(c, '#29292a', step(-0.17, -0.2, oz) * step(bear_lip(oz) - 0.002, bear_lip(oz) - 0.01, oy) * 0.8)
    c = lay(c, '#5a4638', bump(np.hypot(qx - 0.05, oy - 0.068), 0, 0.009) * step(-0.1, -0.14, oz) * 0.35)       # a paler spot over each eye
    e = far(q, B_EYE); c = lay(c, '#151314', step(0.018, 0.012, e) * 0.8)
    c = lay(c, '#121213', step(1.24, 1.06, np.linalg.norm((o - A(B_NOSE)) / [0.0395, 0.03, 0.03], axis=1) + 0.08 * noise(p, 90)) * 0.9); c = lay(c, '#111112', bump(oy, bear_lip(oz) - 0.001, 0.0062) * step(-0.165, -0.19, oz) * 0.95); c = lay(c, '#222223', bump(oy, bear_lip(oz) - 0.009, 0.009) * step(-0.17, -0.2, oz) * 0.75)
    c = lay(c, '#141110', step(0.03, 0.012, y) * 0.8); muz = step(-0.19, -0.24, oz); c = lay(c, '#7d6553', muz * step(-0.25, -0.3, oz) * step(-0.075, -0.05, oy) * step(0.012, 0.03, qx) * 0.45); c = c * (1 + muz * (0.34 * noise(p * [1, 1, 0.3], 150) + 0.22 * noise(p * [1, 1, 0.5], 60)))[:, None]      # short hair to the edge of the nose, light and dark, lying back
    for i in range(3):
        for j in range(4): c = lay(c, '#1c1715', muz * bump(far(q, (0.041 - 0.002 * i, -0.052 - 0.0095 * i, -0.3 + 0.014 * j + 0.004 * i)), 0, 0.0026) * 0.75)       # where the whiskers root
    c = c; return patchy(p * [1.5, 1.5, 0.7], patchy(p, c, 13, 0.16), 26, 0.12)
def col_bear_ear(p, n): c = np.tile(rgb('#1b1b1d'), (len(p), 1)); return lay(c, '#262426', step(0.0, -0.6, n[:, 2]) * 0.6)
def bear_flow(p):
    """Which way the hair lies: back along the body and hanging down its sides, down the legs, and back from the nose."""
    y, z = p[:, 1], p[:, 2]; o = bear_o(p); d = np.tile([0.0, -0.5, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.9, 0.8], step(-0.35, -0.5, z) * step(0.92, 0.75, y)); d = to(d, [0, -1.0, 0.45], step(0.25, 0.45, z) * step(0.85, 0.6, y)); d = to(d, [0, -1.0, 0.25], step(0.5, 0.36, y)); d = to(d, [0, -0.25, -1.0], step(0.1, 0.05, y))
    return to(d, [0, 0.18, 1.0], step(0.08, -0.03, o[:, 2]) * step(-0.78, -0.86, z))
def coat_bear(V, N):
    y, z = V[:, 1], V[:, 2]; o = bear_o(V); oz = o[:, 2]; L = np.full(len(V), 0.088); L += 0.02 * step(0.62, 0.42, y) * step(0.3, 0.42, y); L += 0.014 * bump(z, -0.6, 0.2) - 0.012 * step(0.72, 0.8, z); L *= 1 - 0.42 * step(0.4, 0.16, y); L *= 1 - 0.6 * step(0.13, 0.05, y)
    hd = step(-0.84, -1.0, z); L *= 1 - 0.4 * hd; L *= 1 - 0.62 * step(-0.06, -0.16, oz); L *= 1 - 0.4 * step(-0.15, -0.2, oz); tip = step(-0.185, -0.235, oz); L *= 1 - 0.45 * tip; leather = step(1.5, 1.25, np.linalg.norm((o - A(B_NOSE)) / [0.0395, 0.03, 0.03], axis=1))      # hair to the edge of the nose, a centimetre long and then half that
    bare = np.maximum(np.maximum(leather, tip * bump(o[:, 1], bear_lip(oz) - 0.004, 0.012)), step(0.021, 0.015, far(mirror(o), B_EYE))); return L, (1 - 0.8 * tip) * (1 - np.maximum(bare, step(0.04, 0.025, y)))

# ---- The deer and the wolf have files of their own.
from deer_form import DEER; from wolf_form import WOLF

def at(c, x, y, z): return tuple(tuple(c * [0, 1, 1] + A([s * x, s * y, s * z])) for s in (-1, 1))
# parts: name, solid, box, how fine, colour, triangles, how far the bake looks, joint. `locks`: how many, and how wide for their length. `lift`: how far they stand off; `vary`: how unlike in brightness; `deep`: how rough the skin under them is drawn.
FORM = dict(
    bear=dict(skull=lambda V: step(-0.03, -0.11, V[:, 2] - BH[2]) * step(-0.17, -0.12, V[:, 1] - BH[1]), pull=0.1, fine={0: [(-0.44, 1), (-0.13, 1), (-0.1, 2), (0.1, 2), (0.13, 1), (0.44, 1)], 1: [(-0.02, 1), (0.68, 1), (0.72, 1.7), (0.95, 1.7), (1.0, 1), (1.24, 1)], 2: [(-1.29, 2.2), (-1.02, 2.2), (-0.95, 1), (0.96, 1)]}, ears=(0.017, 700), face=lambda V: np.maximum(step(-0.95, -1.05, V[:, 2]), 2 * step(0.026, 0.02, far(mirror(V - BH), B_EYE))), scale=0.75, coat=coat_bear, locks=5200, wide=(0.74, 0.009), lift=0.17, curl=1.72, vary=0.14, even=(1.2, 0.84), inner=0.3, streak=0.4, deep=0.5, grain=((90, 20, 90), (90, 90, 20)), parts=[
        ('body', bear, ((-0.44, -0.02, -1.29), (0.44, 1.24, 0.96)), 0.0068, col_bear, 7000, 0.022), ('ear', bear_ear_, ((-0.24, 0.92, -0.94), (0.24, 1.1, -0.8)), 0.0027, col_bear_ear, 600, 0.012),
        ('eye', bear_eye, at(BH + A([0, 0.038, -0.1697]), 0.085, 0.02, 0.02), 0.0014, '#1b0f08', 160, 0.004, 'head'), ('nose', bear_nose, at(B_TIP, 0.054, 0.044, 0.042), 0.0014, '#0c0909', 480, 0.004, 'head'), ('claw', bear_claw, ((-0.28, -0.01, -0.6), (0.28, 0.07, 0.28)), 0.0022, '#211e1d', 580, 0.004)]),
    deer=DEER,
    wolf=WOLF)
