"""The deer: a whitetail doe in her grey winter coat, from the bones out."""
from sculpt import *
from beasts import *
from figure import spin
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def far(q, at): return np.linalg.norm(q - A(at), axis=1)
def lids(q, at, r, slit, tilt=0.0, bend=5.0, long=1.3):
    """Two lids round an eye at `at`, open by `slit`, the corners drawn to points; `tilt` lifts the back corner."""
    y, z = q[:, 1] - at[1] - tilt * (q[:, 2] - at[2]), q[:, 2] - at[2]
    return np.maximum(ball(q, A(at), [r * 1.06, r * 1.1, r * long]), slit - np.abs(y) - bend * z * z)
def patchy(p, c, f, k): return np.clip(c * (1 - k + 2 * k * (0.5 + 0.5 * smooth_noise(p, f, 3)))[:, None], 0, 1)
def at(c, x, y, z): return tuple(tuple(c * [0, 1, 1] + A([s * x, s * y, s * z])) for s in (-1, 1))
DF = [(0.085, 0.92, -0.36, 0.09), (0.105, 0.72, -0.27, 0.05), (0.095, 0.42, -0.33, 0.0255), (0.095, 0.12, -0.315, 0.0165), (0.096, 0.03, -0.35, 0.021)]
DHN = [(0.085, 0.9, 0.36, 0.116), (0.115, 0.68, 0.26, 0.076), (0.092, 0.44, 0.5, 0.0235), (0.092, 0.12, 0.445, 0.0175), (0.094, 0.03, 0.405, 0.0215)]
D_EYE, D_R = (0.0425, 0.017, -0.079), 0.0152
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
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.052, 0.012, 0.036, 0.046), (0.01, 0.018, 0.047, 0.052), (-0.045, 0.016, 0.0485, 0.05), (-0.09, 0.0, 0.041, 0.0455), (-0.13, -0.024, 0.0295, 0.0375), (-0.18, -0.049, 0.0235, 0.0305), (-0.225, -0.068, 0.0245, 0.0275), (-0.248, -0.077, 0.0225, 0.022)], 34)
    h = smin(h, ball(o, A([0, 0.05, -0.03]), [0.034, 0.021, 0.052]), 0.024)                                     # forehead
    h = smin(h, ml(o, (0, 0.012, -0.12), (0, -0.052, -0.226), 0.0145, 0.0105), 0.016)                             # flat bridge of the nose
    h = smin(h, ball(spin(q, A([0.0305, -0.036, -0.036]), x=0.35), A([0.0305, -0.036, -0.036]), [0.0195, 0.045, 0.041]), 0.014)   # jaw muscle
    jaw = smin(ml(q, (0.034, -0.03, 0.002), (0.028, -0.07, -0.018), 0.013, 0.0135), smin(ml(q, (0.028, -0.07, -0.018), (0.0185, -0.088, -0.105), 0.0135, 0.0125), ml(q, (0.0185, -0.088, -0.105), (0.0075, -0.108, -0.222), 0.0125, 0.0115), 0.012), 0.012)
    h = smin(h, jaw, 0.013)
    h = smin(h, rope(q, (0.012, -0.045, -0.045, 0.03), (0.009, -0.058, -0.11, 0.0235), (0.006, -0.078, -0.175, 0.0185), (0.004, -0.089, -0.217, 0.0185)), 0.016); h = smin(h, rope(q, (0.03, -0.027, -0.05, 0.0125), (0.027, -0.034, -0.085, 0.013), (0.0155, -0.05, -0.14, 0.012)), 0.014)          # cheeks
    h = smin(h, ball(o, A([0, -0.089, -0.115]), [0.014, 0.013, 0.09]), 0.016)                                    # skin between the jaw bones
    h = smin(h, rope(q, (0.039, -0.004, -0.015, 0.007), (0.0435, -0.0095, -0.05, 0.008), (0.042, -0.0145, -0.085, 0.0075), (0.029, -0.03, -0.125, 0.006), (0.0185, -0.045, -0.165, 0.004)), 0.014)   # cheekbone, running out along the muzzle
    e = q - A(D_EYE); ring = np.hypot(np.hypot(e[:, 1] / 0.92, e[:, 2]) - 0.0205, e[:, 0] - 0.001) - 0.0056; ring += 0.003 * step(0.004, -0.016, e[:, 1]); h = smin(h, ring, 0.015)     # the rim of the socket, heaviest over the eye
    h += 0.0035 * bump(far(q, (0.05, 0.03, -0.035)), 0, 0.017)                                                     # temple
    h = smax(h, -ball(q, A([0.0565, 0.0165, -0.0805]), [0.0135, 0.0118, 0.0165]), 0.006); h = smin(h, lids(q, D_EYE, D_R + 0.0007, 0.0102, -0.16, 10.0), 0.004)
    h += groove(q, (0.0475, 0.011, -0.0975), (0.0405, -0.0055, -0.114), 0.0042, 0.0055)                          # tear line, and the gland before the eye
    h += groove(q, (0.034, -0.052, -0.075), (0.021, -0.066, -0.16), 0.014, 0.0022)                                   # hollow of the cheek
    # Muzzle: a square wet pad, nostrils that open to the side and curl back, a split upper lip.
    h = smin(h, ball(o, A([0, -0.0745, -0.2465]), [0.0225, 0.0185, 0.0165]), 0.009); h = smin(h, ball(q, A([0.0165, -0.072, -0.2395]), [0.0105, 0.0135, 0.015]), 0.006)
    n1 = ball(spin(q, A([0.0195, -0.0735, -0.2555]), y=0.75), A([0.0195, -0.0735, -0.2555]), [0.0072, 0.0056, 0.0085]); n2 = ml(q, (0.0245, -0.0705, -0.2475), (0.027, -0.0635, -0.2375), 0.0032, 0.0016); h = smax(h, -smin(n1, n2, 0.004), 0.003)
    h += 0.0028 * bump(ox, 0, 0.0016) * step(-0.25, -0.257, oz) * step(-0.07, -0.078, oy)
    h = smin(h, ball(o, A([0, -0.107, -0.226]), [0.0145, 0.0105, 0.0195]), 0.006)                                 # chin
    lip = step(-0.142, -0.165, oz); h += 0.0042 * bump(oy, mouth(oz), 0.0028) * lip; h -= 0.0016 * bump(oy, mouth(oz) + 0.008, 0.005) * lip
    return smin(h, ml(q, (0.03, 0.03, 0.024), (0.0485, 0.056, 0.036), 0.021, 0.0125), 0.02)                      # and the ear's root

def deer(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.58, 0.9, 0.065, 0.085), (0.46, 0.905, 0.128, 0.155), (0.2, 0.865, 0.16, 0.2), (-0.08, 0.845, 0.166, 0.215), (-0.32, 0.88, 0.13, 0.21), (-0.46, 0.945, 0.088, 0.155)])
    # The neck: deep where it leaves the chest, flat-sided, thinnest behind the jaw.
    nk = sweep(p, [(-0.34, 0.94, 0.1, 0.178), (-0.45, 1.05, 0.069, 0.124), (-0.55, 1.168, 0.0505, 0.087), (-0.635, 1.268, 0.042, 0.068), (-0.7, 1.34, 0.0395, 0.0575)], 30)
    nk = smin(nk, rope(m, (0.016, 1.345, -0.665, 0.024), (0.019, 1.225, -0.55, 0.029), (0.028, 1.1, -0.42, 0.041), (0.036, 1.035, -0.3, 0.045), (0.034, 1.0, -0.12, 0.04)), 0.045)                            # muscle under the nape
    nk = smin(nk, rope(m, (0.029, 1.285, -0.69, 0.018), (0.038, 1.19, -0.625, 0.023), (0.054, 1.08, -0.55, 0.029), (0.082, 0.92, -0.455, 0.04)), 0.045)      # from the jaw to the point of the shoulder
    nk = smin(nk, rope(p, (0, 1.268, -0.722, 0.024), (0, 1.18, -0.668, 0.0245), (0, 1.07, -0.605, 0.03), (0, 0.95, -0.535, 0.045)), 0.05)                     # windpipe
    nk += groove(m, (0.036, 1.235, -0.7), (0.05, 1.0, -0.565), 0.02, 0.001) + groove(m, (0.045, 1.27, -0.635), (0.075, 1.02, -0.43), 0.024, 0.0018)
    d = smin(d, nk, 0.055)
    # Shoulder: blade with its ridge, the point, the big muscle behind the arm, the elbow.
    d = smin(d, ball(spin(m, A([0.1, 0.89, -0.31]), x=0.3), A([0.1, 0.89, -0.31]), [0.05, 0.17, 0.09]), 0.04)
    d = smin(d, ball(m, A([0.093, 0.865, -0.425]), [0.036, 0.05, 0.042]), 0.03); d = smin(d, ball(spin(m, A([0.121, 0.81, -0.292]), x=-0.35), A([0.121, 0.81, -0.292]), [0.035, 0.098, 0.062]), 0.022)
    d -= 0.005 * bump(line(m, (0.07, 1.05, -0.28), (0.12, 0.88, -0.405))[0], 0, 0.016); d += groove(m, (0.09, 1.02, -0.215), (0.14, 0.79, -0.345), 0.018, 0.006) + groove(m, (0.13, 0.96, -0.2), (0.15, 0.73, -0.2), 0.02, 0.009)
    d += groove(m, (0.06, 1.06, -0.36), (0.1, 0.92, -0.47), 0.026, 0.0035)                                          # where the neck meets it
    # Haunch: hip bone, the muscles of the thigh with the seam between them, the stifle, the calf.
    d = smin(d, ball(spin(m, A([0.095, 0.83, 0.37]), x=-0.32), A([0.095, 0.83, 0.37]), [0.06, 0.2, 0.13]), 0.04)
    d = smin(d, ball(m, A([0.088, 1.005, 0.235]), [0.034, 0.03, 0.045]), 0.045); d = smin(d, ball(m, A([0.08, 1.018, 0.285]), [0.034, 0.034, 0.05]), 0.05); d = smin(d, ml(m, (0.095, 0.95, 0.27), (0.125, 0.74, 0.262), 0.05, 0.044), 0.03); d = smin(d, ball(m, A([0.045, 0.945, 0.535]), [0.03, 0.045, 0.035]), 0.035)
    d = smin(d, chain(p, DF), 0.026); d = smin(d, chain(p, DHN), 0.036)
    d += groove(m, (0.12, 0.96, 0.44), (0.125, 0.68, 0.385), 0.016, 0.007) + groove(m, (0.14, 0.93, 0.31), (0.16, 0.74, 0.335), 0.02, 0.0045)
    d = smin(d, ml(m, (0.112, 0.69, 0.345), (0.098, 0.575, 0.45), 0.047, 0.021), 0.024); d = smin(d, ball(m, A([0.118, 0.695, 0.232]), [0.03, 0.036, 0.026]), 0.02)
    d = smin(d, ml(m, (0.1, 0.6, 0.43), (0.0925, 0.47, 0.51), 0.024, 0.012), 0.014); d = smin(d, ml(m, (0.1, 0.62, 0.435), (0.0925, 0.478, 0.533), 0.018, 0.0115), 0.016); d = smin(d, ball(m, A([0.0925, 0.468, 0.532]), [0.0145, 0.022, 0.0135]), 0.01)                     # tendon to the point of the hock
    d = smin(d, ball(m, A([0.093, 0.435, 0.497]), [0.0265, 0.036, 0.029]), 0.014)
    # Lower legs: bone in front, tendon behind with a groove between them; a flat-fronted knee.
    d = smin(d, ml(m, (0.112, 0.675, -0.272), (0.099, 0.52, -0.312), 0.041, 0.022), 0.02); d = smin(d, ball(m, A([0.107, 0.742, -0.232]), [0.021, 0.028, 0.02]), 0.018)
    d = smin(d, ml(m, (0.0925, 0.45, 0.522), (0.0925, 0.15, 0.468), 0.0105, 0.0105), 0.006); d = smin(d, ml(m, (0.095, 0.41, -0.307), (0.095, 0.14, -0.2955), 0.0105, 0.0105), 0.006)
    d = smin(d, ball(m, A([0.095, 0.428, -0.334]), [0.0285, 0.04, 0.027]), 0.014); d = smin(d, ball(m, A([0.095, 0.424, -0.303]), [0.018, 0.026, 0.014]), 0.01)
    for zz in (-0.31, 0.449):                                                                                   # fetlock and dewclaws
        d = smin(d, ball(m, A([0.095, 0.108, zz]), [0.0225, 0.026, 0.0255]), 0.012)
        for s in (-1, 1): d = smin(d, ml(m, (0.095 + s * 0.011, 0.095, zz + 0.02), (0.095 + s * 0.012, 0.079, zz + 0.026), 0.0076, 0.0052), 0.006)
    d += 0.013 * bump(z, 0.17, 0.06) * step(0.9, 0.72, y) * step(0.05, 0.13, ax) + 0.007 * bump(far(m, (0.12, 0.965, 0.135)), 0, 0.055)                                          # flank, and the hollow before the hip
    d -= 0.0018 * np.sin((z + 0.35 * (y - 0.85)) * 105) * bump(z, -0.03, 0.11) * bump(y, 0.85, 0.09) * step(0.1, 0.14, ax)                                                         # ribs, just
    d = smin(d, deer_head(p - DH), 0.02)
    return smin(d, sweep(p, [(0.555, 0.965, 0.028, 0.024), (0.605, 0.905, 0.04, 0.022), (0.632, 0.81, 0.041, 0.018), (0.642, 0.72, 0.022, 0.0115), (0.644, 0.685, 0.008, 0.006)]), 0.02) + 0.002 * smooth_noise(p, 9, 2) * step(0.5, 0.7, y) * step(-0.62, -0.5, z)

EAR = (0.041, 0.05, 0.024), (0.152, 0.157, 0.052)
def ear_axes(p):
    m = mirror(p - DH); a, b = A(EAR[0]), A(EAR[1]); ax = b - a; l = np.linalg.norm(ax); ax = ax / l; f = A([0.5, 0.1, -1.0]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); s = np.cross(ax, f); o = m - a; return o @ ax / l, o @ s, o @ f, l, f
def deer_ear_(p):
    """A leaf rolled into a tube at the root, widest halfway, its edges turned in and its tip a soft point."""
    T, u, v, l, _ = ear_axes(p); t = np.clip(T, 0, 1)
    hw = 0.0385 * np.interp(t, [0, 0.1, 0.25, 0.42, 0.58, 0.74, 0.87, 0.95, 1.0], [0.44, 0.52, 0.8, 0.97, 1.0, 0.86, 0.56, 0.3, 0.05]); c = np.interp(t, [0, 0.2, 0.5, 1], [1.75, 1.1, 0.62, 0.42]); r = np.abs(u) / hw
    v = v + 0.014 * t * t - 0.004 * np.sin(np.pi * t) - c * hw * r ** 2.2 * 0.8; thick = 0.0042 - 0.0018 * np.clip(r, 0, 1) - 0.0008 * t; slope = np.sqrt(1 + (1.76 * c * np.clip(r, 0, 1) ** 1.2) ** 2)
    return smax(smax(np.abs(v) / slope - thick, np.abs(u) - hw, 0.0035), np.maximum((-T - 0.08) * l, (T - 1) * l), 0.003)

# ---- how the hair lies, and its colours
def deer_flow(p):
    """Which way the hair lies: back along the body, down the neck, up the face from the nose, down the legs."""
    y, z = p[:, 1], p[:, 2]; o = p - DH; d = np.tile([0.0, -0.42, 1.0], (len(p), 1)); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.85, 0.75], step(-0.36, -0.52, z)); d = to(d, [0, -1.0, 0.45], bump(z, -0.33, 0.1) * step(1.0, 0.85, y)); d = to(d, [0, -1.0, 0.55], step(0.2, 0.4, z) * step(1.0, 0.8, y)); d = to(d, [0, -1.0, 0.16], step(0.66, 0.52, y)); d = to(d, [0, -1.0, 0.18], step(0.575, 0.6, z) * step(0.97, 0.9, y))
    return to(d, [0, 0.36, 1.0], step(0.03, -0.03, o[:, 2]) * step(-0.62, -0.68, z))
def deer_clumps(V, N):
    """The coat in soft clumps, drawn out along the way it lies: how much lighter or darker, and how far it stands up."""
    hd = step(-0.62, -0.72, V[:, 2]); leg = step(0.62, 0.45, V[:, 1]); fine = np.maximum(hd, leg); d = deer_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = 0.0; s = (0.0075 - 0.0045 * hd - 0.003 * leg)[:, None]
    for i in range(-5, 6): q = V + d * s * i; k = k + noise(q, 85, 3) * (1 - fine) + noise(q, 210, 3) * fine
    k = np.clip(k / (k.std() + 1e-9), -2.2, 2.2); w = smooth_noise(V, 7, 4); a = step(0.15, 0.6, tl) * (1 - np.maximum(step(-0.236, -0.244, V[:, 2] - DH[2]), step(0.022, 0.017, far(mirror(V - DH), D_EYE))))
    lit = 0.75 * step(0.34, 0.5, V[:, 2]) * step(0.105, 0.07, np.abs(V[:, 0])) * step(0.92, 0.84, V[:, 1]) * step(0.5, 0.6, V[:, 1]) * step(0.6, 0.57, V[:, 2]) + 0.3 * step(-0.3, -0.8, N[:, 1]) * bump(V[:, 2], 0.05, 0.25) * step(0.6, 0.66, V[:, 1])      # light finds its way in under it
    return a * (0.07 * k * (0.75 + 0.5 * w)) + lit, a * 0.0004 * k * (1 - 0.72 * hd) * (1 - 0.55 * leg)
def col_deer(p, n):
    x, y, z = p.T; o = p - DH; q = mirror(o); oy, oz = o[:, 1], o[:, 2]; w = smooth_noise(p, 9); w2 = smooth_noise(p, 22, 6); hd = step(-0.64, -0.71, z) * step(1.2, 1.26, y - 0.5 * np.clip(z + 0.72, -1, 0)); y = y + 0.022 * w; ny = n[:, 1]; inner = -n[:, 0] * np.sign(x)
    c = np.tile(rgb('#695b4b'), (len(p), 1)); c = lay(c, '#564b41', 0.5 + 0.36 * w); c = lay(c, '#7c7062', bump(y, 0.79, 0.09) * (np.abs(z) < 0.62) * 0.55); c = lay(c, '#42362c', step(0.1, 0.95, ny + 0.2 * w) * (1 - hd) * 0.8); c = lay(c, '#3b3028', bump(x, 0, 0.022) * step(0.55, 0.9, ny) * (z > -0.6) * 0.5)
    c = lay(c, '#5f4e3e', step(-0.4, -0.56, z) * (1 - hd) * 0.45); c = lay(c, '#67533f', bump(z, -0.44, 0.09) * step(1.0, 0.8, y) * step(0.62, 0.72, y) * 0.45)
    c = lay(c, '#cfc5b6', step(-0.25, -0.85, ny + 0.12 * w2) * step(0.58, 0.68, y) * step(0.9, 0.8, y) * step(0.5, 0.4, z) * step(-0.36, -0.26, z) * 0.9)          # belly
    leg = step(0.64, 0.46, y); c = lay(c, '#665544', leg * 0.8); c = lay(c, '#4f4033', leg * step(0.0, 0.7, -n[:, 2]) * 0.5); c = lay(c, '#bdb09e', step(0.84, 0.72, y) * step(0.4, 0.5, y) * step(0.25, 0.8, inner + 0.15 * w2) * 0.75); c = lay(c, '#4c3b2d', leg * step(0.17, 0.08, y) * 0.65)
    c = lay(c, '#5a402a', step(0.045, 0.02, far(mirror(p), (0.07, 0.455, 0.5))) * 0.75); c = lay(c, '#b3a28d', step(0.035, 0.012, far(mirror(p), (0.112, 0.3, 0.487))) * 0.15)                         # glands at the hock and below it
    c = lay(c, '#c4b8a8', step(0.3, 0.46, z) * step(0.09, 0.06, np.abs(x)) * step(0.85, 0.74, y) * step(0.5, 0.58, y) * 0.8); rump = step(0.5, 0.575, z + 0.025 * w2) * step(0.975, 0.9, y) * step(0.64, 0.74, y) * step(0.1, 0.055, np.abs(x) + 0.012 * w); c = lay(c, '#ddd5c8', rump * 0.95); tail = (z > 0.585) * step(0.1, 0.55, n[:, 2]) * step(0.045, 0.026, np.abs(x)); c = lay(c, '#5f4b3a', tail * step(0.7, 0.76, y) * 0.95); c = lay(c, '#4a382a', tail * step(0.86, 0.95, y) * 0.5)
    under = n @ A([0, -0.66, -0.75]); front = (p[:, 1] - 1.27) * -0.75 + (z + 0.635) * -0.66 + 0.007 * w2 - 0.35 * np.abs(x); c = lay(c, '#d5cbbc', step(0.028, 0.05, front) * step(1.13, 1.21, p[:, 1]) * step(-0.52, -0.62, z) * step(-0.075, -0.02, oz) * 0.9); c = lay(c, '#8a7966', step(0.2, 0.9, under) * step(0.95, 1.05, y) * step(1.2, 1.1, y) * 0.4)                   # throat
    # The face: brown forehead and nose, grey cheeks, pale round the eye, behind the nose and under the chin.
    c = lay(c, '#645444', hd * 0.8); c = lay(c, '#7c6e5e', hd * bump(oy + 0.032 + 0.25 * (oz + 0.05), 0, 0.028) * step(0.03, 0.0, oz) * step(-0.17, -0.12, oz) * 0.65); c = lay(c, '#4a382a', hd * step(0.03, 0.062, oy - 0.4 * np.clip(oz + 0.03, -1, 0) - 0.005 * w2) * step(0.05, 0.02, oz) * step(-0.12, -0.05, oz) * 0.55)
    c = lay(c, '#4d3b2e', hd * step(0.25, 0.85, ny) * step(-0.08, -0.14, oz) * 0.6); c = lay(c, '#57473a', hd * bump(oz, -0.19, 0.025) * step(-0.09, -0.07, oy) * 0.4)
    e = q - A(D_EYE); r = np.hypot(e[:, 1] * 1.05, e[:, 2] * 0.86); side = step(0.02, 0.034, q[:, 0]); c = lay(c, '#b9aa95', hd * side * bump(r, 0.024 + 0.0015 * w2, 0.0075) * (0.62 + 0.25 * np.abs(e[:, 1]) / (r + 1e-6)) * 0.5); c = lay(c, '#1a1310', hd * side * step(0.0185, 0.0145, r)); c = lay(c, '#2c211a', hd * step(0.0085, 0.003, line(q, (0.0475, 0.011, -0.0975), (0.0405, -0.0055, -0.114))[0]) * 0.75)
    low = oy - mouth(oz); c = lay(c, '#d8cfc2', hd * step(0.004, -0.013, low + 0.004 * w2 + 0.003 * w) * step(-0.055, -0.105, oz + 0.008 * w) * 0.92); c = lay(c, '#cabfaf', hd * bump(oz + 0.25 * (oy + 0.08), -0.2225, 0.0085 + 0.0015 * w) * step(-0.026, -0.052, oy) * 0.72); c = lay(c, '#a5947f', hd * bump(oz + 0.25 * (oy + 0.08), -0.2225, 0.009) * step(-0.05, -0.035, oy) * 0.35)
    c = lay(c, '#3a2d24', hd * bump(oz, -0.205, 0.011) * bump(low, -0.006, 0.0065) * 0.6)
    pad = step(-0.2345, -0.2405, oz + 0.35 * (oy + 0.075)) * step(-0.001, 0.0025, low); c = lay(c, '#1b1614', pad * 0.96); c = lay(c, '#2b2422', pad * step(0.2, 0.8, ny) * 0.6); c = lay(c, '#1d1512', hd * bump(low, 0, 0.0024) * step(-0.145, -0.165, oz) * 0.85); c = lay(c, '#070505', step(0.0095, 0.006, far(q, (0.0205, -0.0735, -0.2555))) * 0.9)
    return patchy(p, c, 15, 0.09)
def col_deer_ear(p, n):
    t, u, _, _, f = ear_axes(p); nn = n * np.stack([np.sign(p[:, 0]), p[:, 0] * 0 + 1, p[:, 0] * 0 + 1], 1); inside = step(-0.05, 0.4, nn @ f); w = smooth_noise(p, 30)
    c = np.tile(rgb('#66553f'), (len(p), 1)); c = lay(c, '#59493a', 0.6 + 0.3 * w); c = lay(c, '#8a7863', step(0.4, 0.05, t) * 0.4); c = lay(c, '#3a2d23', step(0.72, 0.98, t) * 0.7)
    c = lay(c, '#a48e79', inside * 0.9); c = lay(c, '#7c6455', inside * bump(u, 0, 0.011) * step(0.75, 0.3, t) * 0.7); c = lay(c, '#d6ccbe', inside * step(0.011, 0.027, np.abs(u) + 0.006 * w) * step(1.0, 0.75, t) * 0.85); c = lay(c, '#cfc4b5', inside * step(0.3, 0.12, t) * 0.6); c = lay(c, '#3e3027', inside * step(0.9, 1.0, t) * 0.6); return patchy(p, c, 40, 0.07)
def coat_deer(V, N):
    y, z = V[:, 1], V[:, 2]; o = V - DH; L = np.full(len(V), 0.04); L += 0.008 * step(0.8, 0.68, y) * step(0.6, 0.66, y) * step(0.24, 0.14, z); L *= 1 - 0.6 * step(0.66, 0.48, y); L += 0.02 * step(0.57, 0.6, z); L += 0.006 * bump(z, -0.55, 0.12); hd = step(-0.64, -0.74, z); L *= 1 - 0.58 * hd; L *= 1 - 0.4 * hd * step(-0.05, -0.11, o[:, 2])
    bare = np.maximum(step(-0.62, -0.68, z) * step(0.03, -0.005, o[:, 2]) * np.maximum(step(-0.12, -0.085, o[:, 1]), step(-0.03, -0.055, o[:, 2]) * step(-0.14, -0.115, o[:, 1])), step(0.036, 0.029, far(mirror(o), D_EYE))); return L, (1 - np.maximum(bare, step(0.1, 0.06, y))) * (1 - 0.72 * step(0.5, 0.4, y)) * (1 - 0.35 * hd)
DEER = dict(pull=0.03, ears=(0.011, 640), face=lambda V: np.maximum(step(-0.67, -0.74, V[:, 2]) + 0.6 * step(-0.92, -0.945, V[:, 2]), 0.25 * step(0.6, 0.45, V[:, 1])), scale=0.55, coat=coat_deer, locks=4700, wide=(0.42, 0.009), lift=0.075, vary=0.07, curl=1.84, settle=0.0016, tufts=0.25, carve=((0.014, 0.8), (0.04, 0.5)), flow=deer_flow, clumps=deer_clumps, grain=((190, 34, 190), (190, 190, 34)),
    close=(lambda n, V: (V[:, 2] < -0.7) & (V[:, 1] > 1.2) if n == 'body' else np.full(len(V), n == 'ear'), 1.8),
    finer=(([0, 0.05, 0.075, 0.1], [1.9, 1.9, 1.25, 1.0]), ([1.15, 1.22], [1.0, 2.1]), ([-0.74, -0.62], [2.3, 1.0])), parts=[
        ('body', deer, ((-0.25, -0.02, -1.05), (0.25, 1.48, 0.72)), 0.005, col_deer, 9900, 0.014), ('ear', deer_ear_, ((-0.24, 1.36, -0.78), (0.24, 1.54, -0.6)), 0.0014, col_deer_ear, 900, 0.006),
        ('eye', eyes(DH + A(D_EYE), D_R), at(DH + A([0, 0.017, -0.079]), 0.065, 0.022, 0.022), 0.0014, '#0b0705', 140, 0.004, 'head'), ('hoof', hooves(DF, DHN, 0.03), ((-0.16, -0.01, -0.46), (0.16, 0.07, 0.48)), 0.0026, '#1d1714', 460, 0.008)])
