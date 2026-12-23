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

# ---- The bear: a black one, fat for the winter, with a brown muzzle.
BF = [(0.17, 0.74, -0.42, 0.16), (0.21, 0.47, -0.36, 0.11), (0.2, 0.16, -0.42, 0.075), (0.2, 0.068, -0.46, 0.062), (0.205, 0.05, -0.53, 0.05)]
BHN = [(0.15, 0.7, 0.48, 0.2), (0.215, 0.44, 0.36, 0.145), (0.185, 0.15, 0.54, 0.066), (0.19, 0.06, 0.46, 0.056), (0.195, 0.05, 0.35, 0.05)]
B_EYE, B_NOSE = (0.0665, 0.043, -0.1465), (0, -0.043, -0.345)
def bear(p):
    m = mirror(p); x, y, z = p.T
    d = sweep(p, [(0.74, 0.7, 0.13, 0.16), (0.58, 0.74, 0.235, 0.255), (0.25, 0.7, 0.295, 0.325), (-0.1, 0.7, 0.295, 0.335), (-0.42, 0.77, 0.235, 0.29), (-0.64, 0.82, 0.18, 0.22)])
    d = smin(d, sweep(p, [(-0.45, 0.8, 0.2, 0.25), (-0.7, 0.845, 0.165, 0.19), (-0.9, 0.86, 0.14, 0.15)]), 0.08)
    d = smin(d, ball(spin(m, A([0.18, 0.76, -0.38]), x=0.3), A([0.18, 0.76, -0.38]), [0.11, 0.25, 0.16]), 0.08)       # shoulder
    d = smin(d, ball(spin(m, A([0.17, 0.64, 0.48]), x=-0.25), A([0.17, 0.64, 0.48]), [0.125, 0.27, 0.22]), 0.08)     # ham
    d = smin(d, chain(p, BF), 0.06); d = smin(d, chain(p, BHN), 0.07); d = smin(d, ml(m, (0.215, 0.42, -0.35), (0.205, 0.2, -0.4), 0.105, 0.078), 0.04)
    for q, fz in ((BF, -0.5), (BHN, 0.38)):                                                                 # broad flat paws
        d = smin(d, ball(m, A([0.203, 0.05, fz]), [0.074, 0.046, 0.09]), 0.03); d = smin(d, toes(m, 0.203, fz - 0.082, 0.0185, 0.032, 5, 0.056, 0.032), 0.01)
    o = p - BH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]
    h = sweep(o, [(0.1, 0.0, 0.14, 0.15), (-0.01, 0.015, 0.152, 0.146), (-0.09, 0.004, 0.128, 0.126), (-0.155, -0.026, 0.086, 0.09), (-0.225, -0.05, 0.061, 0.067), (-0.29, -0.062, 0.05, 0.053), (-0.33, -0.066, 0.037, 0.04)])
    h = smin(h, ball(q, A([0.09, -0.035, -0.03]), [0.062, 0.075, 0.085]), 0.04)                                # cheeks
    h = smin(h, ml(q, (0.05, -0.085, -0.13), (0.016, -0.106, -0.275), 0.036, 0.024), 0.022)                    # lower jaw
    h = smin(h, ml(q, (0.066, 0.068, -0.09), (0.062, 0.063, -0.145), 0.026, 0.014), 0.025)                     # brow
    h = smax(h, -ball(q, A([0.083, 0.043, -0.158]), [0.017, 0.013, 0.019]), 0.01); h = smin(h, lids(q, (0.0625, 0.043, -0.144), 0.0145, 0.006, -0.25, 9.0), 0.005)
    mouth = -0.087 + 0.10 * (oz + 0.3); h += 0.008 * bump(oy, mouth, 0.007) * step(-0.17, -0.2, oz)
    h = smin(h, ball(o, A([0, -0.047, -0.335]), [0.028, 0.022, 0.018]), 0.012)
    d = smin(d, h, 0.05); d = smin(d, ball(p, A([0, 0.77, 0.84]), [0.04, 0.05, 0.06]), 0.04)
    return d + 0.007 * smooth_noise(p, 7, 2) * step(0.1, 0.3, y) * step(-1.0, -0.9, z)
def bear_ear_(p): return ear(p - BH, (0.098, 0.09, 0.03), (0.138, 0.182, 0.04), 0.052, 0.015, 0.6)
def bear_nose(p):
    q = mirror(p - BH - A(B_NOSE)); d = ball(q, A([0, 0, 0]), [0.031, 0.023, 0.021]); d = smax(d, -ball(q, A([0.0155, -0.001, -0.02]), [0.0072, 0.0062, 0.013]), 0.003); return d + 0.003 * bump(q[:, 0], 0, 0.002) * step(0, -0.006, q[:, 1])
def bear_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz, l in ((-0.5, 0.042), (0.38, 0.03)):
        for k in range(5): u = (k - 2) / 2; a = A([0.203 + u * 0.056, 0.036, fz - 0.106 + 0.0128 * u * u]); c = a + A([0, 0.001, -l * 0.55]); d = np.minimum(d, smin(limb(m, a, c, 0.0082, 0.0062), limb(m, c, c + A([0, -0.024, -l * 0.45]), 0.0062, 0.0018), 0.004))
    return d
def col_bear(p, n):
    o = p - BH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; c = np.tile(rgb('#242120'), (len(p), 1)); y, z = p[:, 1], p[:, 2]; body = step(-0.95, -0.8, z); wave = 0.5 + 0.5 * smooth_noise(p * [1, 1, 0.6], 5, 3)
    # Warm charcoal, rusty brown where the sun gets at it: over the shoulders, along the back and down the flanks.
    c = lay(c, '#38302a', body * step(0.1, 0.9, n[:, 1]) * (0.35 + 0.5 * wave)); c = lay(c, '#372d27', body * np.maximum(bump(z, -0.4, 0.2) * step(0.45, 0.7, y), bump(z, 0.42, 0.22) * step(0.4, 0.65, y)) * wave * 0.7); c = lay(c, '#322a26', body * bump(y, 0.62, 0.14) * step(0.35, 0.7, wave) * 0.6)
    c = lay(c, '#1c1918', step(0.45, 0.2, y) * 0.75); c = lay(c, '#1e1b1a', step(0.0, -0.7, n[:, 1]) * 0.6); c = lay(c, '#272321', step(-0.9, -1.0, z) * 0.6)
    c = lay(c, '#36261b', step(-0.15, -0.185, oz) * 0.8); c = lay(c, '#745438', step(-0.18, -0.225, oz) * 0.9); c = lay(c, '#94765a', step(-0.2, -0.26, oz) * step(-0.05, -0.085, oy) * 0.6); c = lay(c, '#5e4330', step(-0.2, -0.3, oz) * step(-0.03, 0.0, oy) * 0.4)
    c = lay(c, '#120d0b', step(0.028, 0.017, far(q, (0.0665, 0.043, -0.1465))) * 0.95); c = lay(c, '#15100d', step(0.045, 0.03, far(o, B_NOSE)) * 0.95); c = lay(c, '#1a120e', bump(oy, -0.087 + 0.10 * (oz + 0.3), 0.005) * step(-0.17, -0.2, oz) * 0.85)
    return patchy(p, c, 13, 0.24)
def col_bear_ear(p, n): c = np.tile(rgb('#262220'), (len(p), 1)); return lay(c, '#3f3127', step(0.0, -0.6, n[:, 2]) * 0.7)
def coat_bear(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - BH; L = np.full(len(V), 0.082); L += 0.022 * step(0.6, 0.42, y) * step(0.3, 0.42, y); L *= 1 - 0.35 * step(0.6, 0.72, z) * step(0.8, 0.7, y); L += 0.012 * bump(z, -0.6, 0.18); L *= 1 - 0.45 * step(0.36, 0.16, y); L *= 1 - 0.55 * step(0.12, 0.06, y)
    hd = step(-0.86, -1.0, z); L *= 1 - 0.45 * hd; L *= 1 - 0.7 * step(-0.12, -0.19, o[:, 2]); bare = np.maximum(step(-0.17, -0.205, o[:, 2]), step(0.03, 0.02, far(mirror(o), B_EYE))); return L, 1 - np.maximum(bare, step(0.045, 0.03, y))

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

# ---- The wolf: a grey one, lean under a thick ruff.
W_EYE, W_NOSE = (0.0455, 0.022, -0.0835), (0, -0.036, -0.258)
def wolf_(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.43, 0.665, 0.075, 0.09), (0.32, 0.675, 0.122, 0.135), (0.1, 0.65, 0.13, 0.155), (-0.14, 0.635, 0.138, 0.185), (-0.33, 0.67, 0.122, 0.175), (-0.45, 0.72, 0.105, 0.145)])
    d = smin(d, sweep(p, [(-0.36, 0.705, 0.115, 0.16), (-0.5, 0.76, 0.106, 0.128), (-0.63, 0.815, 0.08, 0.092)]), 0.05)
    d = smin(d, ball(spin(m, A([0.085, 0.67, -0.27]), x=0.3), A([0.085, 0.67, -0.27]), [0.045, 0.15, 0.075]), 0.03)       # shoulder
    d = smin(d, ball(spin(m, A([0.078, 0.6, 0.31]), x=-0.3), A([0.078, 0.6, 0.31]), [0.056, 0.17, 0.115]), 0.04)         # thigh
    d = smin(d, chain(p, WOLF_F), 0.028); d = smin(d, chain(p, WOLF_H), 0.035); d = smin(d, ml(m, (0.084, 0.4, 0.33), (0.079, 0.275, 0.427), 0.022, 0.011), 0.016)
    for fz in (-0.32, 0.316):                                                                                 # big paws
        d = smin(d, ball(m, A([0.079, 0.034, fz]), [0.037, 0.03, 0.05]), 0.015); d = smin(d, toes(m, 0.079, fz - 0.045, 0.0125, 0.0185, 4, 0.0255, 0.023), 0.006)
    o = p - WH; q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.07, 0.0, 0.072, 0.078), (0.0, 0.008, 0.082, 0.078), (-0.055, 0.004, 0.074, 0.069), (-0.1, -0.012, 0.055, 0.055), (-0.145, -0.026, 0.042, 0.045), (-0.2, -0.036, 0.036, 0.0385), (-0.24, -0.043, 0.028, 0.03)])
    h = smin(h, ball(q, A([0.054, -0.024, -0.01]), [0.046, 0.054, 0.058]), 0.03)                               # cheeks
    h = smin(h, ml(q, (0.03, -0.052, -0.07), (0.011, -0.072, -0.212), 0.025, 0.0155), 0.014)                   # lower jaw
    h = smin(h, ml(q, (0.044, 0.044, -0.05), (0.034, 0.036, -0.092), 0.015, 0.009), 0.016)                     # brow
    h = smax(h, -ball(q, A([0.053, 0.021, -0.098]), [0.0125, 0.0095, 0.014]), 0.007); h = smin(h, lids(q, (0.0435, 0.022, -0.0815), 0.0122, 0.0058, 0.45, 12.0), 0.003)
    h += 0.0055 * bump(oy, -0.0585 + 0.05 * (oz + 0.2), 0.0045) * step(-0.1, -0.13, oz)                         # mouth
    h = smin(h, ball(o, A([0, -0.037, -0.246]), [0.0165, 0.0145, 0.014]), 0.008); d = smin(d, h, 0.026)
    tail = sweep(p, [(0.4, 0.71, 0.034, 0.034), (0.5, 0.6, 0.05, 0.05), (0.55, 0.44, 0.058, 0.058), (0.562, 0.31, 0.042, 0.042), (0.562, 0.25, 0.012, 0.012)]); return smin(d, tail, 0.03) + 0.003 * smooth_noise(p, 12, 2) * step(0.35, 0.55, y) * step(-0.62, -0.5, z)
def wolf_ear_(p): return prick(p - WH, (0.048, 0.05, 0.022), (0.068, 0.157, 0.028), 0.042, 0.0065, 0.75)
def wolf_nose(p):
    q = mirror(p - WH - A(W_NOSE)); d = ball(q, A([0, 0, 0]), [0.0175, 0.0135, 0.0125]); return smax(d, -ball(q, A([0.009, -0.0005, -0.012]), [0.0043, 0.0038, 0.0075]), 0.002) + 0.0018 * bump(q[:, 0], 0, 0.0014) * step(0, -0.004, q[:, 1])
def wolf_claw(p):
    m = mirror(p); d = 1e9 * np.ones(len(p))
    for fz in (-0.32, 0.316):
        for k in range(4): u = (k - 1.5) / 1.5; a = A([0.079 + u * 0.0255, 0.02, fz - 0.062 + 0.0092 * u * u]); d = np.minimum(d, limb(m, a, a + A([0, -0.012, -0.018]), 0.0046, 0.0014))
    return d
def col_wolf(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - WH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = 0.03 * smooth_noise(p, 8, 3); hd = step(-0.6, -0.68, z); c = np.tile(rgb('#68615a'), (len(p), 1))
    c = lay(c, '#2b2725', step(0.62, 0.75, y + w - 0.06 * step(-0.35, -0.6, z)) * (1 - hd) * 0.9); c = lay(c, '#3c3632', bump(z, -0.24, 0.07) * step(0.55, 0.7, y) * 0.5)      # saddle, with a darker line behind the shoulder
    c = lay(c, '#8f8372', step(0.62, 0.5, y + w) * (z < 0.46) * 0.8); c = lay(c, '#b3a797', step(-0.2, -0.8, n[:, 1]) * (z < 0.46) * (1 - hd) * 0.8); leg = step(0.42, 0.32, y); c = lay(c, '#857868', leg * (z < 0.46) * 0.8); c = lay(c, '#8c7e6c', leg * step(0.2, 0.8, -n[:, 2]) * (z < 0.0) * 0.45)
    t = step(0.44, 0.49, z) * step(0.68, 0.62, y); c = lay(c, '#575049', t * 0.7); c = lay(c, '#241f1d', t * step(0.38, 0.29, y)); c = lay(c, '#2e2926', t * bump(y, 0.58, 0.035) * step(0, 0.5, n[:, 2]) * 0.8)
    c = lay(c, '#59514a', hd * 0.85); c = lay(c, '#37312d', hd * step(0.025, 0.06, oy) * 0.8); c = lay(c, '#6b5d50', hd * step(-0.09, -0.14, oz) * step(-0.045, -0.02, oy) * 0.8)
    c = lay(c, '#d2c8ba', hd * step(-0.005, -0.03, oy + 0.35 * np.clip(-oz - 0.1, 0, 1)) * 0.92); c = lay(c, '#cfc4b4', hd * bump(far(q, (0.036, 0.05, -0.075)), 0, 0.012) * 0.6); c = lay(c, '#5d544c', hd * bump(oz, 0.01, 0.022) * step(-0.01, 0.02, oy) * 0.5)
    c = lay(c, '#0f0b09', step(0.0185, 0.0125, far(q, W_EYE)) * 0.95); c = lay(c, '#2a221d', bump(np.abs(oy - 0.022 + 0.5 * (oz + 0.0835)), 0, 0.006) * step(0.034, 0.02, far(q, W_EYE)) * hd * 0.6)
    c = lay(c, '#171210', step(0.027, 0.02, far(o, W_NOSE)) * 0.9); c = lay(c, '#1c1512', bump(oy, -0.0585 + 0.05 * (oz + 0.2), 0.0035) * step(-0.1, -0.13, oz) * 0.85); return patchy(p, c, 13, 0.2)
def col_wolf_ear(p, n): c = np.tile(rgb('#4d4137'), (len(p), 1)); f = step(0.0, -0.5, n[:, 2]); c = lay(c, '#9c8f7e', f * 0.7); return lay(c, '#2b2522', step(0.12, 0.155, (p - WH)[:, 1]) * 0.6)
def coat_wolf(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - WH; L = np.full(len(V), 0.072); L += 0.05 * bump(z, -0.48, 0.15) * step(0.5, 0.6, y); L += 0.012 * step(0.62, 0.5, y) * (z < 0.1); L *= 1 - 0.18 * step(0.12, 0.25, z) * step(0.62, 0.5, y) * (z < 0.45); L *= 1 - 0.72 * step(0.46, 0.34, y) * (z < 0.46); L += 0.02 * step(0.45, 0.5, z)
    hd = step(-0.62, -0.72, z); L *= 1 - 0.5 * hd; L *= 1 - 0.55 * hd * step(-0.06, -0.11, o[:, 2]); bare = np.maximum(hd * step(-0.13, -0.165, o[:, 2]), step(0.034, 0.026, far(mirror(o), W_EYE))); return L, 1 - np.maximum(bare, step(0.045, 0.03, y) * (z < 0.46))

def at(c, x, y, z): return tuple(tuple(c * [0, 1, 1] + A([s * x, s * y, s * z])) for s in (-1, 1))
# parts: name, solid, box, how fine, colour, triangles, how far the bake looks, joint. `locks`: how many, and how wide for their length. `lift`: how far they stand off; `vary`: how unlike in brightness; `deep`: how rough the skin under them is drawn.
FORM = dict(
    bear=dict(pull=0.05, ears=(0.03, 700), face=lambda V: step(-0.95, -1.03, V[:, 2]), scale=0.75, coat=coat_bear, locks=5200, wide=(0.66, 0.018), lift=0.17, curl=1.45, vary=0.34, deep=0.95, grain=((90, 20, 90), (90, 90, 20)), parts=[
        ('body', bear, ((-0.44, -0.02, -1.29), (0.44, 1.24, 0.96)), 0.0065, col_bear, 7000, 0.022), ('ear', bear_ear_, ((-0.24, 0.92, -0.94), (0.24, 1.1, -0.8)), 0.0032, col_bear_ear, 600, 0.012),
        ('eye', eyes(BH + A((0.0625, 0.043, -0.144)), 0.0135), at(BH + A([0, 0.043, -0.145]), 0.085, 0.02, 0.02), 0.0014, '#1b0f08', 160, 0.004, 'head'), ('nose', bear_nose, at(BH + A(B_NOSE), 0.04, 0.03, 0.035), 0.0014, '#0c0909', 300, 0.004, 'head'), ('claw', bear_claw, ((-0.28, -0.01, -0.68), (0.28, 0.07, 0.31)), 0.0022, '#332a22', 760, 0.004)]),
    deer=dict(pull=0.025, ears=(0.012, 700), face=lambda V: step(-0.67, -0.73, V[:, 2]), scale=0.55, coat=coat_deer, locks=5900, wide=(0.66, 0.0105), lift=0.1, curl=1.75, grain=((190, 34, 190), (190, 190, 34)), parts=[
        ('body', deer, ((-0.25, -0.02, -1.05), (0.25, 1.48, 0.72)), 0.005, col_deer, 7600, 0.014), ('ear', deer_ear_, ((-0.22, 1.34, -0.76), (0.22, 1.53, -0.62)), 0.0024, col_deer_ear, 800, 0.01),
        ('eye', eyes(DH + A(D_EYE), 0.0158), at(DH + A([0, 0.014, -0.075]), 0.065, 0.022, 0.022), 0.0014, '#0b0705', 180, 0.004, 'head'), ('hoof', hooves(DF, DHN, 0.03), ((-0.16, -0.01, -0.46), (0.16, 0.07, 0.48)), 0.0026, '#1d1714', 480, 0.008)]),
    wolf=dict(pull=0.025, ears=(0.022, 700), face=lambda V: step(-0.62, -0.7, V[:, 2]), scale=0.5, coat=coat_wolf, locks=5900, wide=(0.62, 0.0125), lift=0.12, curl=1.6, grain=((150, 28, 150), (150, 150, 28)), parts=[
        ('body', wolf_, ((-0.2, -0.02, -0.98), (0.2, 0.98, 0.68)), 0.0045, col_wolf, 7200, 0.014), ('ear', wolf_ear_, ((-0.16, 0.85, -0.71), (0.16, 1.03, -0.59)), 0.0024, col_wolf_ear, 700, 0.01),
        ('eye', eyes(WH + A((0.0435, 0.022, -0.0815)), 0.0115), at(WH + A([0, 0.022, -0.0815]), 0.062, 0.016, 0.016), 0.0011, '#8a5a1e', 160, 0.003, 'head'), ('nose', wolf_nose, at(WH + A(W_NOSE), 0.025, 0.02, 0.022), 0.001, '#0b0808', 260, 0.003, 'head'), ('claw', wolf_claw, ((-0.13, -0.005, -0.42), (0.13, 0.04, 0.25)), 0.0014, '#26201b', 420, 0.003)]))
