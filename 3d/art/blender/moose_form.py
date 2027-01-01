from anatomy import *
def along_head(o):
    """A place on the head by its own lines: `s` down the face from between the ears, `t` off it toward the brow."""
    return -0.915 * o[:, 2] - 0.404 * o[:, 1], 0.915 * o[:, 1] - 0.404 * o[:, 2]
def hd_(x, s, t): return A([x, -0.404 * s + 0.915 * t, -0.915 * s - 0.404 * t])
def lip_line(s): return -0.07 + 0.016 * np.clip((s - 0.42) / 0.2, 0, 1.2) ** 1.5          # the mouth's `t` along the face
EYE, NOSTRIL = A([0.1, 0.022, -0.155]), hd_(0.082, 0.56, 0.02)
import beasts; from figure import spin
MF = [(0.16, 1.4, -0.65, 0.16), (0.2, 1.06, -0.46, 0.098), (0.171, 0.62, -0.474, 0.058), (0.169, 0.235, -0.484, 0.04), (0.171, 0.055, -0.55, 0.046)]                   # shoulder, elbow, wrist, fetlock, toe
MHN = [(0.13, 1.42, 0.62, 0.2), (0.2, 1.03, 0.43, 0.145), (0.166, 0.68, 0.72, 0.05), (0.165, 0.235, 0.69, 0.042), (0.167, 0.055, 0.622, 0.047)]                 # hip, stifle, hock, fetlock, toe
def rope(m, *k):
    """Stretches end to end, each place with its thickness."""
    d = None
    for a, b in zip(k, k[1:]): q = limb(m, A(a[:3]), A(b[:3]), a[3], b[3]); d = q if d is None else np.minimum(d, q)
    return d
def groove(m, a, b, w, deep):
    a, b = A(a), A(b); e = b - a; t = np.clip((m - a) @ e / e.dot(e), 0, 1); return deep * bump(np.linalg.norm(m - a - t[:, None] * e, axis=1), 0, w) * np.sin(np.pi * np.clip(0.12 + 0.76 * t, 0, 1))
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def skull(V):
    """How much each place goes with the head alone, whatever the neck does (0..1): all of the face, or the eyes, which do, stand out of it."""
    s, t = along_head(V - MH); return step(0.0, 0.09, s) * step(-0.26, -0.18, t)
def eyecap(p):
    """The eyes, but only what shows of them: ../../src/fur.ts keeps hair off as far round as the eye is big."""
    return smax(eyes(MH + A([0.0985, 0.022, -0.155]), 0.026)(p), 0.111 - np.abs(p[:, 0]), 0.001)
def nostril(f):
    """The hole of the right nostril; `f`: places as (out, down the face, off it)."""
    return smin(ball(f, A([0.096, 0.572, -0.002]), [0.034, 0.018, 0.026]), limb(f, A([0.094, 0.562, 0.012]), A([0.09, 0.512, 0.042]), 0.0155, 0.006), 0.012)
TRUNK = Loft([(0, 1.48, 0.84, 0.1, 0.14, 0.17), (0, 1.46, 0.72, 0.17, 0.215, 0.26), (0, 1.45, 0.5, 0.225, 0.27, 0.3), (0, 1.435, 0.25, 0.265, 0.312, 0.325, 2, 2.1), (0, 1.43, -0.02, 0.288, 0.338, 0.365, 2, 2), (0, 1.44, -0.27, 0.278, 0.415, 0.41, 1.75, 1.85), (0, 1.47, -0.47, 0.235, 0.515, 0.425, 1.55, 1.8), (0, 1.5, -0.64, 0.19, 0.475, 0.36, 1.55, 1.9), (0, 1.53, -0.8, 0.12, 0.27, 0.23)])
NECK = Loft([(0, 1.56, -0.5, 0.175, 0.35, 0.36), (0, 1.63, -0.78, 0.172, 0.31, 0.35), (0, 1.735, -1.02, 0.15, 0.24, 0.3), (0, 1.85, -1.25, 0.116, 0.16, 0.2)])
BLADE = Loft([(0.09, 1.79, -0.31, 0.05, 0.09, 0.1), (0.165, 1.6, -0.43, 0.075, 0.11, 0.13), (0.182, 1.42, -0.62, 0.08, 0.09, 0.1)])
ARM = Loft([(0.182, 1.43, -0.63, 0.085, 0.08, 0.1), (0.212, 1.24, -0.56, 0.08, 0.09, 0.14), (0.205, 1.08, -0.465, 0.062, 0.068, 0.088)]); TRICEPS = Loft([(0.165, 1.6, -0.3, 0.07, 0.11, 0.09), (0.208, 1.36, -0.335, 0.08, 0.14, 0.09), (0.206, 1.13, -0.395, 0.052, 0.085, 0.05)])
FORE = Loft([(0.205, 1.15, -0.47, 0.082, 0.092, 0.11), (0.195, 1.05, -0.468, 0.071, 0.077, 0.092), (0.182, 0.9, -0.47, 0.059, 0.062, 0.072), (0.1745, 0.76, -0.472, 0.0475, 0.047, 0.053), (0.172, 0.69, -0.474, 0.05, 0.046, 0.052, 2.5, 2), (0.171, 0.62, -0.474, 0.052, 0.049, 0.056, 2.6, 2), (0.17, 0.55, -0.475, 0.04, 0.036, 0.05, 2.3, 2), (0.1695, 0.42, -0.478, 0.0345, 0.0325, 0.045), (0.169, 0.3, -0.481, 0.0355, 0.0335, 0.046), (0.169, 0.235, -0.486, 0.0425, 0.0395, 0.05), (0.17, 0.165, -0.51, 0.0365, 0.036, 0.04), (0.171, 0.09, -0.54, 0.044, 0.046, 0.044)])
RUMP = Loft([(0.09, 1.56, 0.26, 0.08, 0.08, 0.12), (0.13, 1.575, 0.46, 0.1, 0.12, 0.14), (0.11, 1.54, 0.66, 0.095, 0.125, 0.15), (0.08, 1.49, 0.8, 0.075, 0.09, 0.12)])
THIGH = Loft([(0.14, 1.5, 0.6, 0.1, 0.19, 0.25), (0.17, 1.3, 0.575, 0.11, 0.2, 0.28), (0.192, 1.13, 0.54, 0.1, 0.165, 0.25), (0.202, 1.01, 0.515, 0.082, 0.115, 0.19), (0.197, 0.93, 0.53, 0.058, 0.07, 0.115)])
SHANK = Loft([(0.202, 1.05, 0.462, 0.083, 0.092, 0.15), (0.194, 0.93, 0.53, 0.067, 0.071, 0.125), (0.18, 0.83, 0.61, 0.05, 0.051, 0.09, 2, 1.7), (0.1695, 0.74, 0.685, 0.041, 0.042, 0.074, 2, 1.5), (0.166, 0.67, 0.72, 0.047, 0.045, 0.062, 2.3, 1.7), (0.165, 0.6, 0.724, 0.04, 0.037, 0.053), (0.165, 0.44, 0.711, 0.0345, 0.0325, 0.047), (0.165, 0.3, 0.697, 0.0355, 0.0335, 0.046), (0.165, 0.235, 0.69, 0.0425, 0.04, 0.05), (0.166, 0.165, 0.663, 0.0365, 0.036, 0.04), (0.167, 0.09, 0.633, 0.044, 0.046, 0.044)])
def body(p):
    """High in the shoulder, sloping to the rump, the chest hanging well clear of knees a third of the way up, and everything below them bone and tendon."""
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = smin(TRUNK(p), NECK(p), 0.12); d = smin(d, union(m, 0.07, BLADE, ARM, TRICEPS), 0.08); d = smin(d, FORE(m), 0.045); d = smin(d, union(m, 0.07, RUMP, THIGH), 0.09); d = smin(d, SHANK(m), 0.1)
    d = smin(d, rope(m, (0.15, 1.3, 0.75, 0.095), (0.18, 1.12, 0.715, 0.085), (0.184, 0.96, 0.67, 0.07), (0.18, 0.86, 0.685, 0.048), (0.17, 0.77, 0.735, 0.03)), 0.075)                 # the hamstring, running down into the tendon
    d = smin(d, ball(m, A([0.166, 0.735, 0.772]), [0.026, 0.05, 0.023]), 0.025); d = smin(d, rope(m, (0.166, 0.725, 0.77, 0.0195), (0.18, 0.94, 0.665, 0.032)), 0.03)        # the point of the hock
    d = smin(d, ball(spin(p, A([0, 1.27, -0.68]), x=-0.5), A([0, 1.27, -0.68]), [0.145, 0.22, 0.12]), 0.11)                                              # breast
    d = smin(d, ball(m, A([0.205, 1.1, -0.385]), [0.034, 0.05, 0.034]), 0.03); d = smin(d, ball(m, A([0.203, 1.05, 0.395]), [0.055, 0.065, 0.048]), 0.04)      # the points of the elbow and the stifle
    d = smin(d, ball(m, A([0.171, 0.635, -0.418]), [0.026, 0.042, 0.02]), 0.025)                                     # the bone behind the wrist
    d -= 0.022 * bump(np.linalg.norm(m - A([0.18, 1.66, 0.4]), axis=1), 0, 0.065)                                        # the point of the hip
    for zz in (-0.484, 0.692):                                                                                # dewclaws
        for s in (-1, 1): d = smin(d, ml(m, (0.168 + s * 0.022, 0.205, zz + 0.03), (0.168 + s * 0.026, 0.165, zz + 0.042), 0.0155, 0.0095), 0.01)
    d += groove(m, (0.22, 1.72, -0.2), (0.28, 1.2, -0.25), 0.05, 0.012) + groove(m, (0.1, 1.86, -0.66), (0.19, 1.45, -0.77), 0.06, 0.008) + groove(m, (0.2, 1.62, -0.36), (0.28, 1.3, -0.47), 0.04, 0.005)      # behind the shoulder, before it, and through it
    d += groove(m, (0.22, 1.5, 0.74), (0.25, 1.1, 0.66), 0.04, 0.009) + groove(m, (0.24, 1.5, 0.5), (0.29, 1.15, 0.54), 0.045, 0.006)                 # the seams of the thigh
    d += groove(m, (0.2, 0.56, 0.715), (0.198, 0.3, 0.688), 0.01, 0.003) + groove(m, (0.204, 0.53, -0.462), (0.203, 0.3, -0.465), 0.01, 0.003)           # between bone and tendon
    d += 0.026 * bump(z, 0.3, 0.1) * step(1.5, 1.2, y) * step(0.1, 0.25, ax)                                   # flank
    d -= 0.005 * np.sin((z + 0.3 * (y - 1.3)) * 62) * bump(z, 0.05, 0.17) * bump(y, 1.42, 0.17) * step(0.15, 0.24, ax)   # ribs, just
    # ---- head
    o = p - MH; q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]
    # The skull, then a deep, slightly arched face, waisted ahead of the eyes; the end swells to a soft bulb, and the upper lip hangs well past the lower.
    s, t = along_head(o); f = np.stack([qx, s, t], 1); rows = [hd_(0, a, c)[[2, 1]].tolist() + [w, k] for a, c, w, k in ((0.15, 0.047, 0.104, 0.143), (0.26, 0.044, 0.081, 0.131), (0.36, 0.043, 0.069, 0.118), (0.45, 0.04, 0.074, 0.124), (0.53, 0.03, 0.084, 0.131), (0.6, 0.012, 0.087, 0.13), (0.72, -0.02, 0.08, 0.1))]
    h = loft(o, [(0.1, 0.0, 0.1, 0.137), (-0.05, 0.012, 0.118, 0.148)] + [tuple(r) for r in rows])
    h = smin(h, ball(f, A([0.038, 0.56, 0.005]), [0.052, 0.09, 0.1]), 0.05)                                     # full, soft sides to the nose
    h = smin(h, ball(f, A([0.036, 0.6, -0.075]), [0.05, 0.075, 0.058]), 0.04)                                 # the lip hangs over
    h = smax(h, s - 0.665 + np.where(t > 0.0, 4.6, 1.6) * t ** 2 + 2.4 * qx * qx, 0.05)               # the end: round above, and falling back below
    jaw = smin(ml(q, tuple(hd_(0.055, 0.1, -0.1)), tuple(hd_(0.032, 0.42, -0.083)), 0.066, 0.04), ml(q, tuple(hd_(0.022, 0.4, -0.085)), tuple(hd_(0.02, 0.545, -0.1)), 0.042, 0.033), 0.04); k = step(0.36, 0.45, s); h = smin(h, jaw, 0.05) * (1 - k) + smin(h, jaw, 0.014) * k
    h = smin(h, ball(q, A([0.075, -0.075, -0.1]), [0.052, 0.105, 0.11]), 0.05)                                # cheek
    h = smin(h, ml(q, (0.086, 0.06, -0.05), (0.086, 0.07, -0.17), 0.03, 0.02), 0.03)                           # brow
    h = smin(h, ml(q, (0.09, -0.012, -0.17), tuple(hd_(0.052, 0.38, 0.03)), 0.018, 0.008), 0.05)                 # cheekbone
    h = smax(h, -ball(q, A([0.125, 0.022, -0.157]), [0.021, 0.019, 0.027]), 0.012)                            # eye socket
    lid = np.maximum(ball(q, A([0.0975, 0.022, -0.155]), [0.0275, 0.028, 0.034]), 0.0108 - np.abs(oy - 0.021 + 0.12 * (oz + 0.155)) - 15.0 * (oz + 0.155) ** 2); h = smin(h, lid, 0.005)
    # Nostrils on the sides: a big slit low in front, drawn out up and back into a comma, with a soft raised rim.
    pit = nostril(f); h -= 0.009 * bump(pit, 0.014, 0.012) * step(0.03, 0.06, qx); h = smax(h, -pit, 0.01)
    h += 0.013 * bump(t, lip_line(s), 0.0085) * step(0.4, 0.46, s) * step(0.63, 0.59, s)                       # mouth
    h += 0.0016 * np.sin(s * 170 + noise(p, 14) * 2.5) * bump(s, 0.47, 0.06) * bump(t, 0.02, 0.06)               # soft folds behind the nostril
    d = smin(d, h, 0.055)
    d = smin(d, ml(q + MH, (0.05, 1.72, -1.24), (0.03, 1.84, -0.9), 0.07, 0.07), 0.07)                         # throat
    bell = smin(ball(p, A([0.0, 1.55, -1.2]), [0.052, 0.2, 0.1]), limb(p, A([0.005, 1.5, -1.215]), A([0.0, 1.4, -1.205]), 0.05, 0.038), 0.05); d = smin(d, bell, 0.05)
    d = smin(d, limb(p, A([0, 1.54, 0.87]), A([0, 1.39, 0.965]), 0.034, 0.015), 0.03)
    return d + 0.006 * smooth_noise(p, 6, 2) * step(0.6, 1.0, y)
def earf(p):
    o = p - MH; return ear(o, (0.072, 0.09, 0.035), (0.262, 0.246, 0.065), 0.068, 0.009, 0.75)
# A grown bull's in the fall: a thick beam straight out from the skull, a small palm of brow tines ahead of it, and the great palm going up, out and
# back, cupped to the front, its long tines along the outer and upper edge.
BURR, FORK = A([0.082, 0.128, -0.045]), A([0.37, 0.17, -0.03])
U_, N_ = A([0.527, 0.738, 0.422]), A([-0.52, 0.67, -0.52]); U_ = U_ / np.linalg.norm(U_); N_ = N_ - U_ * N_.dot(U_); N_ /= np.linalg.norm(N_); W_ = np.cross(U_, N_)
TINES = [(0.07, -0.035, 80, 0.27), (0.19, -0.08, 64, 0.26), (0.315, -0.1, 47, 0.225), (0.42, -0.075, 28, 0.205), (0.5, -0.005, 7, 0.17), (0.49, 0.08, -15, 0.12)]     # where on the palm, which way (degrees off its length), how long
BROW = [((0.2, 0.145, -0.06), (0.19, 0.15, -0.24), (0.16, 0.36, -0.34)), ((0.27, 0.155, -0.07), (0.29, 0.165, -0.28), (0.285, 0.4, -0.35)), ((0.335, 0.17, -0.06), (0.41, 0.18, -0.23), (0.44, 0.4, -0.28))]
def across(m):
    """Where a place is on the right antler's palm: out along it, off its hollow face, and across it from the front edge back."""
    q = m - FORK; return q @ U_, q @ N_, q @ W_, U_
def flat(m):
    """The same, with the palm's hollow taken out."""
    u, v, w, _ = across(m); return np.stack([u, v - 1.15 * w * w - 0.3 * np.clip(u - 0.05, 0, 1) ** 2, w], 1)
def tine(p, a, b, c, r):
    """One tine from a by b to c, bent the way it grows, and how far along it each place is."""
    a, b, c = A(a), A(b), A(c); d = None; pts = [(1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c for k in (0, 0.25, 0.5, 0.75, 1)]; rad = [r, r * 0.94, r * 0.83, r * 0.63, 0.0085]
    for k in range(4): e = limb(p, pts[k], pts[k + 1], rad[k], rad[k + 1]); d = e if d is None else smin(d, e, 0.006)
    x = c - a; return d, np.clip((p - a) @ x / x.dot(x), 0, 1)
def tines(m, f):
    out = [tine(m, *q, 0.034) for q in BROW]
    for u, w, g, l in TINES:
        g = np.radians(g); e = A([np.cos(g), 0, -np.sin(g)]); s = A([u, 0, w]); out.append(tine(f, s - e * 0.03, s + e * l * 0.62 + A([0, 0.0, 0]), s + e * l * 0.95 + A([0.02, 0.15, 0]), 0.037))
    return out
def grooves(p, u, w): return np.sin(np.arctan2(w - 0.02, u + 0.1) * 26 + noise(p, 7) * 4) * step(0.02, 0.15, u)
def antler(p):
    o = p - MH; m = mirror(o); a, c = BURR, FORK; u, _, w, _ = across(m); s = np.sign(o[:, 0]); f = flat(m); sw = 0.014 * noise(np.stack([u, s * 3, w], 1), 5); g = f * [1, 1.0, 1] + np.stack([sw, 0 * sw, sw], 1)
    palm = smin(ball(g, A([0.3, 0, 0.02]), [0.255, 0.03, 0.145]), ball(g, A([0.14, 0, 0.0]), [0.18, 0.032, 0.085]), 0.05); palm = smax(palm, np.abs(f[:, 1]) - 0.0105 - 0.012 * step(0.3, 0.0, u), 0.008)
    b1 = A([0.23, 0.128, -0.05]); d = smin(smin(limb(m, a, b1, 0.039, 0.034), limb(m, b1, c, 0.034, 0.036), 0.03), palm, 0.05)
    d = smin(d, chain_(f, [(0, 0, 0, 0.036), (0.13, -0.012, -0.045, 0.029), (0.27, -0.012, -0.075, 0.022), (0.4, -0.008, -0.055, 0.015)]), 0.025)   # the beam runs on along the front edge, behind
    d = smin(d, ball(m, a, [0.034, 0.053, 0.053]) + 0.005 * noise(p, 60), 0.012)                                # the burr
    d = smin(d, ball(m, A([0.27, 0.163, -0.125]), [0.085, 0.017, 0.085]), 0.03)                               # the brow palm
    for q, _ in tines(m, f): d = smin(d, q, 0.026)
    return d + 0.0009 * grooves(p, u, w) + 0.0016 * noise(p, 40) + 0.0016 * noise(m * [1, 1, 1] @ np.stack([U_, N_, W_ * 5]).T, 22) * step(0.45, 0.1, u)
def chain_(p, q):
    d = None
    for a, b in zip(q, q[1:]): e = limb(p, A(a[:3]), A(b[:3]), a[3], b[3]); d = e if d is None else smin(d, e, 0.012)
    return d
def col_antler(p, n):
    # Dark brown, darkest at the burr and in the hollows; the hollow of the palm rubbed and bleached to grey bone, and the tines worn to ivory at their ends.
    m = mirror(p - MH); r = np.linalg.norm(m - BURR, axis=1); u, _, w, _ = across(m); f = flat(m); nm = n * np.concatenate([np.sign(p[:, :1] - MH[0]), np.ones((len(p), 2))], 1); inner = step(0.1, 0.75, nm @ N_); g = grooves(p, u, w); mot = 0.5 + 0.5 * smooth_noise(p, 9, 3)
    c = np.tile(rgb('#463b33'), (len(p), 1)); c = lay(c, '#2e2620', step(0.3, 0.05, r)); c = lay(c, '#5a4d42', step(0.4, 0.8, r) * mot * 0.7); on = inner * step(0.02, 0.16, u) * step(0.0, 0.1, 0.14 + 0.1 * mot - np.abs(w - 0.02)); c = lay(c, '#a89d8d', on * (0.55 + 0.45 * mot)); c = lay(c, '#6d5b4a', on * step(0.55, 1.0, g) * 0.35); c = lay(c, '#594738', on * step(0.62, 0.8, 0.5 + 0.5 * noise(p, 13)) * 0.5)
    best = np.full(len(p), 9.0); far = np.zeros(len(p))
    for d, k in tines(m, f): far = np.where(d < best, k, far); best = np.minimum(best, d)
    c = lay(c, '#a8967c', step(0.3, 0.65, far) * step(0.02, 0.006, best) * 0.8); c = lay(c, '#d9cfbb', step(0.55, 0.9, far) * step(0.02, 0.006, best) * 0.9)
    return np.clip(c * (0.84 + 0.32 * (0.5 + 0.5 * noise(p, 22)))[:, None], 0, 1)
def moose_flow(p):
    """Which way the hair lies: back along the body, hanging down the sides of the chest and the neck, down the legs, and back from the nose."""
    y, z = p[:, 1], p[:, 2]; o = p - MH; d = np.tile([0.0, -0.42, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.9, 0.7], step(-0.55, -0.8, z) * step(1.95, 1.7, y)); d = to(d, [0, -1.0, 0.45], step(0.35, 0.65, z) * step(1.55, 1.25, y)); d = to(d, [0, -1.0, 0.16], step(1.15, 0.9, y))
    return to(d, [0, 0.45, 1.0], step(0.05, -0.05, o[:, 2]) * step(-1.24, -1.34, z))
def col_body(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - MH; m = mirror(o); w = smooth_noise(p, 5) * 0.09; y = y + w; c = np.tile(rgb('#262220'), (len(p), 1)); s, t = along_head(o); up = n[:, 1]
    # Black below and between the legs, grizzled grey brown over the hump, along the back and on the haunch; every change is a long, uneven fade.
    c = lay(c, '#3d3531', step(-0.6, 0.6, z) * step(1.15, 1.65, y) * 0.8); c = lay(c, '#594e47', step(1.55, 2.0, y) * step(-1.3, -0.6, z) * step(0.75, -0.2, z) * 0.75); c = lay(c, '#443b36', step(0.2, 0.9, up) * step(-0.8, -0.3, z) * 0.5); c = lay(c, '#121111', step(1.5, 1.05, y) * 0.85); c = lay(c, '#1f1c1b', step(-0.45, -0.95, z) * step(1.95, 1.5, y) * 0.6)
    # The legs pale slowly from above the knee and hock down, sooner on the inside and at the back, and stay dark down the front.
    yy = y - 0.1 * step(-0.2, 0.8, n[:, 2]) * (z > 0) - 0.06 * step(0.2, -0.8, n[:, 0] * np.sign(p[:, 0])) + 0.12 * (z < 0); c = lay(c, '#3b342f', step(1.05, 0.8, yy) * 0.7); c = lay(c, '#756859', step(0.95, 0.5, yy) * 0.88); c = lay(c, '#40382f', step(0.9, 0.5, y) * step(0.2, 0.85, -n[:, 2]) * (0.35 + 0.3 * (z < 0))); c = lay(c, '#4a4138', step(0.34, 0.1, y) * 0.75)
    hd = step(-1.05, -1.38, z) * step(1.5, 1.62, y - w); c = lay(c, '#2d2826', hd * 0.8); c = lay(c, '#3d3632', hd * step(0.0, 0.12, t) * step(0.02, 0.15, s) * step(0.55, 0.3, s) * 0.7); c = lay(c, '#242020', hd * step(0.36, 0.52, s) * 0.8); c = lay(c, '#443d39', hd * step(0.42, 0.56, s) * step(0.0, -0.09, t) * 0.6); c = lay(c, '#1d1918', hd * step(0.585, 0.64, s) * step(-0.05, 0.02, t) * 0.7); c = lay(c, '#221d1c', hd * step(-0.03, -0.1, t) * step(0.42, 0.25, s) * 0.5)
    pit = nostril(np.stack([m[:, 0], s, t], 1)); side = step(0.03, 0.055, m[:, 0]) * hd; c = lay(c, '#1c1716', side * step(0.02, 0.004, pit) * 0.6); c = lay(c, '#080606', side * step(0.004, -0.003, pit) * 0.95)
    c = lay(c, '#120e0c', step(0.03, 0.022, np.hypot(np.hypot(m[:, 0] - EYE[0], 1.45 * (m[:, 1] - EYE[1])), m[:, 2] - EYE[2])) * hd * 0.9); c = lay(c, '#15110f', hd * bump(t, lip_line(s), 0.008) * step(0.4, 0.46, s) * step(0.635, 0.6, s) * 0.85)
    return np.clip(c * (0.84 + 0.32 * (0.5 + 0.5 * smooth_noise(p, 11, 3)))[:, None], 0, 1)
def col_ear(p, n): c = np.tile(rgb('#35302c'), (len(p), 1)); return lay(c, '#857a6e', step(0.0, -0.5, n[:, 2]) * 0.8)
