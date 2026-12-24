"""The bear, the deer and the wolf as solids, finer than ../beasts.py has them but on its joints: shapes, colours, and how each coat lies."""
from sculpt import *
from beasts import *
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

def prick(p, base, tip, w, thick, cup):
    """An ear as `ear` in ../beasts.py makes one, but running to a point."""
    m = mirror(p); a, b = A(base), A(tip); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.35, 0, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; t = np.clip(o @ ax / l, 0, 1.1); u, v = o @ s, o @ f
    hw = w * np.clip(1 - t, 0, 1) ** 0.62 * (0.86 + 0.5 * t); v = v - cup * u * u / w; k = 0.45 + 0.55 * np.clip(1 - t, 0, 1); return smax(np.maximum(np.abs(v) - thick * k, np.abs(u) - hw), np.maximum(-(o @ ax) - 0.01, (t - 1) * l), thick * 0.8)

# ---- The bear: a black one, fat for the winter, with a brown muzzle. No hump: its back rises to the rump. Flat broad forehead, straight nose line,
# small eyes close together, a deep square-ended muzzle, and the whole sole on the ground, heel and all.
BF = [(0.17, 0.74, -0.42, 0.15), (0.21, 0.47, -0.36, 0.112), (0.2, 0.16, -0.42, 0.077), (0.2, 0.075, -0.45, 0.064), (0.202, 0.052, -0.51, 0.05)]
BHN = [(0.15, 0.7, 0.48, 0.2), (0.215, 0.44, 0.36, 0.142), (0.187, 0.165, 0.525, 0.07), (0.19, 0.075, 0.5, 0.058), (0.195, 0.05, 0.38, 0.05)]
B_EYE, B_NOSE = (0.063, 0.038, -0.1755), (0, -0.036, -0.336)
def turned(m, z0, k):
    """Paws that toe in: what's ahead of z0 leans to the middle."""
    q = m.copy(); q[:, 0] += k * np.clip(z0 - m[:, 2], 0, 0.3); return q
def bear_lip(oz): return -0.0895 - 0.008 * bump(oz, -0.235, 0.04) - 0.003 * step(-0.21, -0.17, oz)      # where the mouth is, along its length
def bear_lids(q, at, r, slit, bend, tilt):
    """`lids`, for an eye that looks ahead as much as aside: the slit runs across the way it looks."""
    o = q - A(at); u = 0.66 * o[:, 0] + 0.75 * o[:, 2]; return np.maximum(ball(q, A(at), r), slit - np.abs(o[:, 1] - tilt * u) - bend * u * u)
def bear(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.63, 0.77, 0.197, 0.24), (0.41, 0.772, 0.272, 0.302), (0.14, 0.708, 0.306, 0.34), (-0.12, 0.7, 0.298, 0.342), (-0.4, 0.73, 0.238, 0.295), (-0.62, 0.79, 0.182, 0.22)])
    d = smin(d, sweep(p, [(-0.4, 0.78, 0.19, 0.235), (-0.62, 0.815, 0.165, 0.2), (-0.8, 0.845, 0.146, 0.168), (-0.92, 0.86, 0.135, 0.142)]), 0.12)
    d = smin(d, ball(spin(m, A([0.175, 0.79, -0.37]), x=0.3), A([0.175, 0.79, -0.37]), [0.1, 0.225, 0.12]), 0.07)     # shoulder blade
    d = smin(d, ball(spin(m, A([0.215, 0.61, -0.33]), x=-0.35), A([0.215, 0.61, -0.33]), [0.082, 0.165, 0.115]), 0.05)      # upper arm
    d = smin(d, ball(m, A([0.13, 0.62, -0.5]), [0.115, 0.13, 0.11]), 0.1)                                     # breast
    d = smin(d, ball(spin(m, A([0.165, 0.66, 0.47]), x=-0.25), A([0.165, 0.66, 0.47]), [0.145, 0.3, 0.225]), 0.08)    # ham
    f, h = turned(m, -0.42, 0.22), turned(m, 0.4, 0.1)
    d = smin(d, chain(p, BF), 0.055); d = smin(d, chain(p, BHN), 0.07)
    d = smin(d, ml(m, (0.222, 0.44, -0.315), (0.208, 0.24, -0.395), 0.092, 0.07), 0.04)                        # elbow and forearm
    d = smin(d, ml(m, (0.205, 0.36, 0.45), (0.188, 0.17, 0.553), 0.082, 0.046), 0.05)                          # calf, running down to the heel
    d = smin(d, ml(m, (0.19, 0.056, 0.535), (0.193, 0.05, 0.4), 0.052, 0.05), 0.03)                            # the heel, flat on the ground
    for q, fz, w in ((f, -0.505, 0.076), (h, 0.372, 0.07)):                                                   # broad flat paws
        d = smin(d, ball(q, A([0.203, 0.05, fz]), [w, 0.047, 0.088]), 0.03); d = smin(d, toes(q, 0.203, fz - 0.08, 0.0195, 0.031, 5, w * 0.77, 0.034), 0.009)
    d += 0.017 * bump(z + 0.32 * (y - 0.62), -0.19, 0.08) * step(0.16, 0.25, ax) * step(0.88, 0.72, y) * step(0.42, 0.55, y)          # behind the shoulder
    d += 0.014 * bump(z - 0.3 * (y - 0.62), 0.235, 0.08) * step(0.16, 0.25, ax) * step(0.95, 0.8, y) * step(0.38, 0.5, y)            # flank
    d = smax(d, -0.0005 - y, 0.012)                                       # soles flat
    o = p - BH; q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]
    h = sweep(o, [(0.1, 0.0, 0.142, 0.145), (0.0, 0.002, 0.148, 0.141), (-0.07, -0.006, 0.128, 0.126), (-0.13, -0.022, 0.094, 0.104), (-0.18, -0.029, 0.066, 0.092), (-0.24, -0.0435, 0.0525, 0.0745), (-0.3, -0.057, 0.048, 0.06), (-0.36, -0.067, 0.045, 0.052)], 28)
    h = smax(h, -oz - 0.337 - 0.1 * (oy + 0.05), 0.022)                                                      # the muzzle's end, cut square
    h = smin(h, ball(o, A([0, 0.078, -0.055]), [0.102, 0.05, 0.085]), 0.04)                                     # broad flat forehead
    h = smin(h, ball(q, A([0.094, -0.035, -0.035]), [0.062, 0.088, 0.088]), 0.045)                             # cheek and jaw muscle
    h = smin(h, ml(q, (0.092, 0.012, -0.075), (0.066, 0.006, -0.145), 0.03, 0.013), 0.025)                     # cheekbone
    h = smin(h, ml(q, (0.055, -0.1, -0.1), (0.019, -0.119, -0.288), 0.036, 0.0215), 0.022)                     # lower jaw
    h = smin(h, ball(o, A([0, -0.117, -0.272]), [0.034, 0.024, 0.038]), 0.02)                                   # chin
    h = smin(h, ml(q, (0.064, 0.074, -0.11), (0.049, 0.064, -0.166), 0.022, 0.0105), 0.022)                    # brow
    h = smin(h, ball(q, A([0.028, -0.066, -0.27]), [0.0265, 0.031, 0.062]), 0.014)                             # upper lips, deep and loose
    h += 0.006 * bump(oy - 0.25 * (oz + 0.2), -0.03, 0.02) * bump(oz, -0.205, 0.035) * step(0.02, 0.04, qx)            # the hollow below the eye
    h = smax(h, -ball(q, A([0.0685, 0.037, -0.1805]), [0.0165, 0.0135, 0.0195]), 0.01); h = smin(h, bear_lids(q, (0.0568, 0.038, -0.1693), 0.0142, 0.0088, 48.0, -0.2), 0.0025)
    lip = bear_lip(oz); h += 0.006 * bump(oy, lip, 0.004) * step(-0.168, -0.195, oz); h -= 0.0025 * bump(oy, lip - 0.011, 0.007) * step(-0.17, -0.2, oz)    # the mouth, and the lower lip's edge
    h = smax(h, -oz - 0.315, 0.018) * step(-0.092, -0.1, oy) + h * step(-0.1, -0.092, oy)                      # the chin stands back
    h = smin(h, ball(o, A([0, -0.041, -0.326]), [0.034, 0.028, 0.02]), 0.012); h += 0.004 * bump(ox, 0, 0.0028) * step(-0.3, -0.325, oz) * step(-0.05, -0.06, oy) * step(-0.092, -0.084, oy)
    d = smin(d, h, 0.07); d = smin(d, sweep(p, [(0.77, 0.83, 0.04, 0.035), (0.835, 0.765, 0.034, 0.026), (0.85, 0.7, 0.014, 0.012)]), 0.03)      # a stub of a tail
    furry = step(0.1, 0.3, y) * step(-1.0, -0.88, z); leg = step(0.5, 0.34, y)
    return d + (0.0075 * smooth_noise(p * [1.3, 1, 0.6], 8, 2) * (1 - leg) + 0.005 * smooth_noise(p * [1.3, 0.5, 1.3], 12, 4) * leg) * furry
def bear_ear_(p): return ear(p - BH, (0.089, 0.07, 0.022), (0.137, 0.178, 0.03), 0.0575, 0.0135, 0.62)
def bear_nose(p):
    """The leather: broad, flat in front, two comma nostrils that run out to the sides, a groove down the middle."""
    o = p - BH - A(B_NOSE); q = mirror(o); d = ball(o, A([0, 0, 0.004]), [0.029, 0.0225, 0.02]); d = smax(d, -o[:, 2] - 0.0145 + 0.22 * o[:, 1], 0.009)
    d = smax(d, -ball(q, A([0.0118, -0.0035, -0.018]), [0.0072, 0.0068, 0.012]), 0.003); d = smax(d, -limb(q, A([0.0145, -0.0055, -0.015]), A([0.029, -0.0005, -0.004]), 0.0052, 0.0028), 0.003)
    return d + 0.003 * bump(o[:, 0], 0, 0.0018) * step(0.004, -0.004, o[:, 1])
def bear_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz, l, w, z0, k in ((-0.505, 0.044, 0.076, -0.42, 0.22), (0.372, 0.03, 0.07, 0.4, 0.1)):
        q = turned(m, z0, k)
        for t in range(5): u = (t - 2) / 2; a = A([0.203 + u * w * 0.77, 0.036, fz - 0.106 + 0.0136 * u * u]); c = a + A([0, 0.002, -l * 0.52]); d = np.minimum(d, smin(limb(q, a, c, 0.0078, 0.0062), limb(q, c, c + A([0, -0.026, -l * 0.42]), 0.0062, 0.0016), 0.004))
    return d
def col_bear(p, n):
    o = p - BH; q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]; c = np.tile(rgb('#211e1d'), (len(p), 1)); y, z = p[:, 1], p[:, 2]; body = step(-0.95, -0.8, z); wave = 0.5 + 0.5 * smooth_noise(p * [1, 1, 0.6], 5, 3)
    # Soot black, rusty where the sun gets at it: over the shoulders, along the back and down the flanks.
    c = lay(c, '#322b27', body * step(0.1, 0.9, n[:, 1]) * (0.3 + 0.5 * wave)); c = lay(c, '#332924', body * np.maximum(bump(z, -0.38, 0.2) * step(0.45, 0.7, y), bump(z, 0.42, 0.24) * step(0.4, 0.65, y)) * wave * 0.7); c = lay(c, '#2d2623', body * bump(y, 0.62, 0.14) * step(0.35, 0.7, wave) * 0.6)
    c = lay(c, '#191716', step(0.5, 0.2, y) * 0.8); c = lay(c, '#1b1918', step(0.0, -0.7, n[:, 1]) * 0.6); c = lay(c, '#24201e', step(-0.88, -1.0, z) * 0.7)
    # The muzzle: dark brown from between the eyes, tan on the sides, greyer at the lips and chin.
    w = oz + 0.02 * smooth_noise(p, 22, 4) - 0.1 * np.clip(-oy - 0.03, 0, 0.1); c = lay(c, '#33251c', step(-0.13, -0.2, w) * 0.9); c = lay(c, '#5d4735', step(-0.172, -0.24, w) * 0.92)
    c = lay(c, '#76614e', step(-0.18, -0.26, w) * step(0.0, -0.035, oy) * step(0.015, 0.035, qx) * 0.7); c = lay(c, '#3f2f24', step(-0.17, -0.22, w) * step(-0.02, 0.012, oy + 0.35 * (oz + 0.3)) * step(0.038, 0.015, qx) * 0.7); c = lay(c, '#857464', step(-0.2, -0.27, oz) * step(bear_lip(oz) - 0.004, bear_lip(oz) - 0.018, oy) * 0.28)
    c = lay(c, '#4b382b', bump(np.hypot(qx - 0.052, oy - 0.076), 0, 0.012) * step(-0.1, -0.14, oz) * 0.12)       # a paler spot over each eye
    e = far(q, B_EYE); c = lay(c, '#17110e', step(0.027, 0.014, e) * 0.92); c = lay(c, '#17110e', bump(oy - 0.5 * (oz + 0.19), 0.028, 0.005) * step(-0.175, -0.185, oz) * step(-0.215, -0.195, oz) * 0.7)
    c = lay(c, '#15100e', step(0.042, 0.03, far(o, B_NOSE)) * 0.9); c = lay(c, '#19110e', bump(oy, bear_lip(oz) - 0.001, 0.0062) * step(-0.165, -0.19, oz) * 0.95); c = lay(c, '#2a1e18', bump(oy, bear_lip(oz) - 0.009, 0.009) * step(-0.17, -0.2, oz) * 0.75)
    c = lay(c, '#141110', step(0.03, 0.012, y) * 0.8); return patchy(p * [1.5, 1.5, 0.7], patchy(p, c, 13, 0.16), 26, 0.12)
def col_bear_ear(p, n): c = np.tile(rgb('#221e1c'), (len(p), 1)); return lay(c, '#3a2d25', step(0.0, -0.6, n[:, 2]) * 0.6)
def coat_bear(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - BH; oz = o[:, 2]; L = np.full(len(V), 0.078); L += 0.018 * step(0.62, 0.42, y) * step(0.3, 0.42, y); L += 0.014 * bump(z, -0.6, 0.2) - 0.012 * step(0.72, 0.8, z); L *= 1 - 0.42 * step(0.4, 0.16, y); L *= 1 - 0.6 * step(0.13, 0.05, y)
    hd = step(-0.84, -1.0, z); L *= 1 - 0.4 * hd; L *= 1 - 0.62 * step(-0.06, -0.16, oz); L *= 1 - 0.4 * step(-0.15, -0.2, oz); bare = np.maximum(step(-0.165, -0.2, oz), step(0.027, 0.018, far(mirror(o), B_EYE))); return L, 1 - np.maximum(bare, step(0.04, 0.025, y))

# ---- The deer: a whitetail doe in her grey winter coat.
DF = [(0.085, 0.92, -0.36, 0.092), (0.105, 0.72, -0.27, 0.056), (0.095, 0.42, -0.33, 0.0275), (0.095, 0.12, -0.315, 0.0175), (0.096, 0.03, -0.35, 0.022)]
DHN = [(0.085, 0.9, 0.36, 0.118), (0.115, 0.68, 0.26, 0.082), (0.092, 0.44, 0.5, 0.0265), (0.092, 0.12, 0.445, 0.0185), (0.094, 0.03, 0.405, 0.022)]
D_EYE = (0.0425, 0.014, -0.075)
def deer(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.58, 0.9, 0.065, 0.085), (0.46, 0.905, 0.13, 0.155), (0.2, 0.865, 0.162, 0.2), (-0.08, 0.845, 0.166, 0.215), (-0.32, 0.88, 0.132, 0.21), (-0.46, 0.945, 0.092, 0.155)])
    d = smin(d, sweep(p, [(-0.36, 0.95, 0.1, 0.175), (-0.49, 1.08, 0.072, 0.115), (-0.6, 1.21, 0.056, 0.08), (-0.69, 1.33, 0.049, 0.064)]), 0.06)
    d = smin(d, ball(spin(m, A([0.1, 0.89, -0.31]), x=0.3), A([0.1, 0.89, -0.31]), [0.052, 0.17, 0.09]), 0.045)      # shoulder blade
    d = smin(d, ball(spin(m, A([0.095, 0.83, 0.37]), x=-0.32), A([0.095, 0.83, 0.37]), [0.062, 0.2, 0.135]), 0.04)   # thigh
    d = smin(d, ball(m, A([0.08, 1.02, 0.28]), [0.035, 0.035, 0.05]), 0.05)                                    # hip bone
    d = smin(d, chain(p, DF), 0.03); d = smin(d, chain(p, DHN), 0.042)
    d = smin(d, ml(m, (0.1, 0.62, 0.42), (0.093, 0.475, 0.522), 0.03, 0.013), 0.02)                            # tendon to the hock
    d = smin(d, ml(m, (0.093, 0.44, 0.518), (0.093, 0.17, 0.465), 0.014, 0.0115), 0.01); d = smin(d, ml(m, (0.095, 0.4, -0.312), (0.095, 0.15, -0.3), 0.0125, 0.011), 0.01)
    d = smin(d, ball(m, A([0.095, 0.43, -0.34]), [0.03, 0.042, 0.029]), 0.016)                                # knee
    for zz in (-0.308, 0.45):                                                                                 # fetlock and dewclaws
        d = smin(d, ball(m, A([0.095, 0.105, zz]), [0.0235, 0.028, 0.026]), 0.012)
        for s in (-1, 1): d = smin(d, ml(m, (0.095 + s * 0.011, 0.095, zz + 0.02), (0.095 + s * 0.013, 0.07, zz + 0.03), 0.0075, 0.004), 0.004)
    d += 0.014 * bump(z, 0.17, 0.06) * step(0.9, 0.72, y) * step(0.05, 0.13, ax)                              # flank
    d += 0.006 * bump(z + 0.25 * (y - 0.85), -0.16, 0.035) * step(1.0, 0.9, y) * step(0.62, 0.7, y) * step(0.06, 0.12, ax)
    o = p - DH; q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.05, 0.004, 0.045, 0.058), (-0.015, 0.01, 0.055, 0.064), (-0.07, -0.006, 0.0525, 0.06), (-0.125, -0.034, 0.038, 0.049), (-0.175, -0.057, 0.029, 0.039), (-0.22, -0.074, 0.0275, 0.034), (-0.25, -0.084, 0.0235, 0.027)])
    h = smin(h, ball(o, A([0, 0.052, 0.0]), [0.036, 0.022, 0.045]), 0.025)                                    # crown
    h = smin(h, ball(q, A([0.032, -0.036, -0.04]), [0.024, 0.045, 0.048]), 0.02)                               # cheek
    h = smin(h, ml(q, (0.024, -0.075, -0.08), (0.01, -0.112, -0.21), 0.021, 0.0125), 0.016)                    # lower jaw
    h = smin(h, ml(q, (0.044, 0.032, -0.05), (0.04, 0.034, -0.09), 0.013, 0.009), 0.016)                       # brow
    h = smax(h, -ball(q, A([0.056, 0.013, -0.077]), [0.013, 0.0125, 0.0175]), 0.007); h = smin(h, lids(q, D_EYE, 0.0165, 0.0085, -0.12, 9.0), 0.004)
    h += 0.004 * bump(far(q, (0.043, -0.012, -0.112)), 0, 0.008)                                               # the gland before the eye
    h = smin(h, ball(o, A([0, -0.077, -0.257]), [0.0235, 0.0185, 0.0165]), 0.01); h = smax(h, -ball(spin(q, A([0.0155, -0.076, -0.271]), y=0.6), A([0.0155, -0.076, -0.271]), [0.0085, 0.006, 0.009]), 0.004)
    h += 0.0045 * bump(oy, -0.1 + 0.25 * (oz + 0.24), 0.004) * step(-0.15, -0.18, oz)                           # mouth
    d = smin(d, h, 0.026)
    return smin(d, sweep(p, [(0.565, 0.96, 0.03, 0.026), (0.62, 0.88, 0.046, 0.024), (0.64, 0.77, 0.04, 0.018), (0.645, 0.69, 0.012, 0.008)]), 0.02) + 0.0025 * smooth_noise(p, 12, 2) * step(0.5, 0.7, y) * step(-0.62, -0.5, z)
def deer_ear_(p): return ear(p - DH, (0.036, 0.046, 0.022), (0.15, 0.148, 0.05), 0.043, 0.0052, 0.75)
def col_deer(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - DH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = 0.02 * smooth_noise(p, 9); y = y + w; c = np.tile(rgb('#6a5644'), (len(p), 1)); hd = step(-0.62, -0.7, z)
    c = lay(c, '#4a3a2d', step(0.5, 1.0, n[:, 1]) * (1 - hd) * 0.75); c = lay(c, '#7a6653', bump(y, 0.8, 0.08) * step(0.3, 0.0, np.abs(n[:, 1])) * (z < 0.5) * 0.4)
    c = lay(c, '#d8cfc2', step(-0.35, -0.8, n[:, 1]) * step(0.6, 0.72, y) * step(1.02, 0.94, y) * (z < 0.56) * (z > -0.42) * 0.9)                         # belly
    leg = step(0.6, 0.48, y); c = lay(c, '#7a634c', leg * 0.8); c = lay(c, '#cabfae', step(0.8, 0.7, y) * step(0.42, 0.5, y) * step(-0.2, -0.75, n[:, 0] * np.sign(p[:, 0])) * 0.8); c = lay(c, '#584534', leg * step(0.2, 0.09, y) * 0.6)
    c = lay(c, '#e6dfd4', step(0.5, 0.57, z) * step(0.97, 0.9, y) * step(0.62, 0.72, y) * step(0.11, 0.06, np.abs(p[:, 0]))); c = lay(c, '#6a4e38', (z > 0.6) * step(0.1, 0.6, n[:, 2]) * step(0.74, 0.8, y) * step(0.036, 0.024, np.abs(p[:, 0])))   # rump, and the tail's brown back
    c = lay(c, '#ddd4c7', bump(z + 0.62 - (1.22 - y) * 0.75, -0.055, 0.03) * step(0.95, 1.1, y) * step(1.27, 1.2, y) * step(0.05, -0.5, n[:, 2] + n[:, 1] * 0.7) * 0.9)                     # throat
    c = lay(c, '#5e4a39', hd * 0.7); c = lay(c, '#43342a', hd * step(0.02, 0.05, oy) * step(-0.12, -0.02, oz) * 0.6); c = lay(c, '#4c3b2f', hd * step(0.3, 0.8, n[:, 1]) * step(-0.09, -0.16, oz) * 0.7)
    e = far(q, D_EYE); c = lay(c, '#c9bba8', hd * bump(e, 0.029, 0.006) * 0.5); c = lay(c, '#120d0a', step(0.0235, 0.018, e)); c = lay(c, '#241a14', step(0.013, 0.006, far(q, (0.043, -0.012, -0.112))) * 0.6)
    c = lay(c, '#e4dcd0', hd * bump(oz + 0.3 * (oy + 0.08), -0.225, 0.0125) * step(0.0, 0.5, np.abs(n[:, 0]) - n[:, 1] * 0.6) * 0.9); c = lay(c, '#ded5c8', hd * step(-0.088, -0.1, oy - 0.25 * (oz + 0.24)) * step(-0.09, -0.13, oz) * 0.9)
    c = lay(c, '#171210', step(-0.236, -0.244, oz + 0.35 * (oy + 0.075)) * step(-0.098, -0.092, oy)); return patchy(p, c, 16, 0.12)
def col_deer_ear(p, n):
    o = mirror(p - DH); a = A([0.036, 0.046, 0.022]); ax = A([0.15, 0.148, 0.05]) - a; t = (o - a) @ ax / ax.dot(ax); f = step(0.0, -0.45, n[:, 2]); c = np.tile(rgb('#5a4636'), (len(p), 1)); c = lay(c, '#d9cfc2', f * 0.85); c = lay(c, '#8b7263', f * step(0.55, 0.3, t) * 0.4); return lay(c, '#2a201a', step(0.86, 1.0, t) * 0.8)
def coat_deer(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - DH; L = np.full(len(V), 0.036); L += 0.012 * step(0.8, 0.68, y) * step(0.6, 0.66, y); L *= 1 - 0.55 * step(0.62, 0.46, y); L += 0.016 * step(0.57, 0.6, z); hd = step(-0.66, -0.74, z); L *= 1 - 0.5 * hd; L *= 1 - 0.4 * hd * step(-0.08, -0.14, o[:, 2])
    bare = np.maximum(hd * step(-0.17, -0.205, o[:, 2]), step(0.032, 0.024, far(mirror(o), D_EYE))); return L, 1 - np.maximum(bare, step(0.1, 0.06, y))

# ---- The wolf too.
from wolf_form import WOLF

def at(c, x, y, z): return tuple(tuple(c * [0, 1, 1] + A([s * x, s * y, s * z])) for s in (-1, 1))
# parts: name, solid, box, how fine, colour, triangles, how far the bake looks, joint. `locks`: how many, and how wide for their length. `lift`: how far they stand off; `vary`: how unlike in brightness; `deep`: how rough the skin under them is drawn.
FORM = dict(
    bear=dict(pull=0.1, fine={0: [(-0.44, 1), (-0.13, 1), (-0.1, 2), (0.1, 2), (0.13, 1), (0.44, 1)], 1: [(-0.02, 1), (0.68, 1), (0.72, 1.7), (0.95, 1.7), (1.0, 1), (1.24, 1)], 2: [(-1.29, 2.2), (-1.02, 2.2), (-0.95, 1), (0.96, 1)]}, ears=(0.023, 700), face=lambda V: step(-0.95, -1.05, V[:, 2]), scale=0.75, coat=coat_bear, locks=5200, wide=(0.74, 0.009), lift=0.17, curl=1.72, vary=0.14, even=(1.2, 0.84), inner=0.3, streak=0.2, deep=0.5, grain=((90, 20, 90), (90, 90, 20)), parts=[
        ('body', bear, ((-0.44, -0.02, -1.29), (0.44, 1.24, 0.96)), 0.0068, col_bear, 7000, 0.022), ('ear', bear_ear_, ((-0.24, 0.92, -0.94), (0.24, 1.1, -0.8)), 0.0027, col_bear_ear, 600, 0.012),
        ('eye', eyes(BH + A((0.0572, 0.038, -0.1697)), 0.0129), at(BH + A([0, 0.038, -0.1697]), 0.08, 0.02, 0.02), 0.0014, '#1b0f08', 160, 0.004, 'head'), ('nose', bear_nose, at(BH + A(B_NOSE), 0.042, 0.034, 0.036), 0.0014, '#0c0909', 480, 0.004, 'head'), ('claw', bear_claw, ((-0.28, -0.01, -0.68), (0.28, 0.07, 0.31)), 0.0022, '#29221e', 580, 0.004)]),
    deer=DEER,
    wolf=WOLF)
