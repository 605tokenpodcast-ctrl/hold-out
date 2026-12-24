from sculpt import *
from beasts import *
def along_head(o):
    """A place on the head by its own lines: `s` down the face from between the ears, `t` off it toward the brow."""
    return -0.915 * o[:, 2] - 0.404 * o[:, 1], 0.915 * o[:, 1] - 0.404 * o[:, 2]
def hd_(x, s, t): return A([x, -0.404 * s + 0.915 * t, -0.915 * s - 0.404 * t])
def lip_line(s): return -0.066 - 0.016 * np.clip((s - 0.48) / 0.25, 0, 1.2) ** 1.5          # the mouth's `t` along the face
EYE, NOSTRIL = A([0.1, 0.022, -0.155]), hd_(0.092, 0.752, 0.052)
import beasts
MF = [(0.15, 1.5, -0.56, 0.16), (0.19, 1.1, -0.42, 0.098), (0.172, 0.64, -0.53, 0.058), (0.17, 0.2, -0.5, 0.04), (0.172, 0.055, -0.56, 0.046)]
MHN = [(0.14, 1.42, 0.64, 0.2), (0.205, 1.06, 0.46, 0.145), (0.165, 0.68, 0.84, 0.05), (0.165, 0.2, 0.75, 0.042), (0.168, 0.055, 0.68, 0.047)]
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def body(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.7, 1.435, 0.205, 0.238), (0.42, 1.43, 0.265, 0.305), (0.05, 1.415, 0.29, 0.36), (-0.32, 1.45, 0.268, 0.405), (-0.62, 1.52, 0.2, 0.36)])
    d = smin(d, ball(spin(p, A([0, 1.78, -0.36]), x=-0.13), A([0, 1.78, -0.36]), [0.11, 0.205, 0.58]), 0.22)                                       # hump
    d = smin(d, sweep(p, [(-0.52, 1.57, 0.19, 0.35), (-0.84, 1.67, 0.15, 0.265), (-1.1, 1.79, 0.124, 0.2), (-1.32, 1.9, 0.098, 0.14)]), 0.1)
    d = smin(d, ball(spin(m, A([0.17, 1.5, -0.48]), x=0.28), A([0.17, 1.5, -0.48]), [0.095, 0.36, 0.17]), 0.06)  # shoulder blade
    d = smin(d, ml(m, (0.2, 1.36, -0.62), (0.2, 1.1, -0.45), 0.095, 0.085), 0.05)                              # upper arm
    d = smin(d, ball(p, A([0, 1.22, -0.62]), [0.17, 0.17, 0.12]), 0.09)                                      # breast
    d = smin(d, ball(spin(m, A([0.165, 1.3, 0.64]), x=-0.3), A([0.165, 1.3, 0.64]), [0.105, 0.34, 0.24]), 0.06)  # thigh
    d = smin(d, ball(m, A([0.13, 1.6, 0.4]), [0.07, 0.07, 0.1]), 0.09)                                       # hip bone
    d = smin(d, chain(p, MF), 0.05); d = smin(d, chain(p, MHN), 0.07)
    d = smin(d, ml(m, (0.18, 0.98, 0.74), (0.166, 0.74, 0.885), 0.05, 0.024), 0.03)                            # tendon to the hock
    d = smin(d, ml(m, (0.165, 0.69, 0.875), (0.166, 0.3, 0.785), 0.026, 0.021), 0.02); d = smin(d, ml(m, (0.17, 0.6, -0.495), (0.17, 0.24, -0.468), 0.022, 0.02), 0.018)
    d = smin(d, ball(m, A([0.171, 0.66, -0.555]), [0.056, 0.075, 0.05]), 0.03)                                 # knee
    for zz in (-0.47, 0.78):                                                                                  # fetlock and dewclaws
        d = smin(d, ball(m, A([0.17, 0.19, zz - 0.02]), [0.047, 0.05, 0.05]), 0.02)
        for s in (-1, 1): d = smin(d, ml(m, (0.17 + s * 0.024, 0.165, zz + 0.03), (0.17 + s * 0.027, 0.12, zz + 0.045), 0.015, 0.008), 0.008)
    d += 0.024 * bump(z, 0.33, 0.09) * step(1.5, 1.2, y) * step(0.1, 0.25, ax)                                # flank
    d += 0.01 * bump(z + 0.25 * (y - 1.4), -0.24, 0.05) * step(1.7, 1.5, y) * step(1.05, 1.2, y) * step(0.12, 0.22, ax)  # behind the shoulder
    d -= 0.006 * np.sin((z + 0.3 * (y - 1.3)) * 62) * bump(z, 0.08, 0.2) * bump(y, 1.42, 0.17) * step(0.15, 0.24, ax)   # ribs, just
    # ---- head
    o = p - MH; q = mirror(o); ox, oy, oz = o.T; qx = q[:, 0]
    # The skull, then a long straight face that deepens and widens to a square end; the upper lip hangs well past the lower.
    s, t = along_head(o); rows = [hd_(0, a, c)[[2, 1]].tolist() + [w, k] for a, c, w, k in ((0.17, 0.04, 0.1, 0.126), (0.3, 0.052, 0.076, 0.103), (0.42, 0.056, 0.071, 0.1), (0.54, 0.056, 0.079, 0.108), (0.65, 0.043, 0.09, 0.121), (0.75, 0.026, 0.094, 0.128), (0.9, 0.004, 0.09, 0.122))]
    h = sweep(o, [(0.1, 0.0, 0.1, 0.137), (-0.05, 0.008, 0.119, 0.143)] + [tuple(r) for r in rows], 30)
    h = smin(h, ball(q, hd_(0.05, 0.71, -0.02), 0.075), 0.05)                                                 # full sides to the lip
    h = smin(h, ball(np.stack([qx, s, t], 1), A([0.036, 0.77, -0.085]), [0.05, 0.075, 0.062]), 0.035)            # the lip hangs over
    h = smax(h, s - 0.832 + 0.1 * np.abs(t - 0.03) + 1.6 * qx * qx, 0.06)                                     # the end, cut square
    jaw = smin(ml(q, (0.066, -0.09, -0.09), tuple(hd_(0.03, 0.5, -0.082)), 0.06, 0.036), ml(q, tuple(hd_(0.02, 0.48, -0.082)), tuple(hd_(0.018, 0.67, -0.098)), 0.038, 0.032), 0.04); k = step(0.42, 0.52, s); h = smin(h, jaw, 0.05) * (1 - k) + smin(h, jaw, 0.016) * k
    h = smin(h, ball(q, A([0.078, -0.065, -0.1]), [0.05, 0.095, 0.1]), 0.04)                                 # cheek
    h = smin(h, ml(q, (0.088, 0.05, -0.05), (0.087, 0.06, -0.175), 0.028, 0.019), 0.028)                       # brow
    h = smin(h, ml(q, (0.09, -0.01, -0.17), tuple(hd_(0.052, 0.42, 0.03)), 0.018, 0.008), 0.045)                 # cheekbone
    h = smax(h, -ball(q, A([0.123, 0.022, -0.157]), [0.022, 0.021, 0.029]), 0.01)                             # eye socket
    lid = np.maximum(ball(q, A([0.0975, 0.022, -0.155]), [0.0275, 0.028, 0.033]), 0.0125 - np.abs(oy - 0.021 + 0.12 * (oz + 0.155)) - 14.0 * (oz + 0.155) ** 2); h = smin(h, lid, 0.004)
    # Nostrils on the sides: a big round pit low in front, drawn out up and back into a comma, with a raised rim.
    c = NOSTRIL; pit = smin(ball(np.stack([qx, s, t], 1), A([0.108, 0.768, 0.036]), [0.036, 0.024, 0.021]), limb(np.stack([qx, s, t], 1), A([0.106, 0.758, 0.046]), A([0.101, 0.695, 0.07]), 0.0165, 0.007), 0.012)
    h -= 0.009 * bump(pit, 0.012, 0.011) * step(0.03, 0.06, qx); h = smax(h, -pit, 0.009)
    h += 0.013 * bump(t, lip_line(s), 0.0085) * step(0.47, 0.53, s) * step(0.79, 0.75, s)                       # mouth
    h += 0.0016 * np.sin(s * 170 + noise(p, 14) * 2.5) * bump(s, 0.64, 0.08) * bump(t, 0.03, 0.06)               # soft folds behind the nostril
    d = smin(d, h, 0.055)
    d = smin(d, ml(q + MH, (0.05, 1.72, -1.24), (0.03, 1.84, -0.9), 0.07, 0.07), 0.07)                         # throat
    bell = smin(limb(p, A([0, 1.73, -1.2]), A([0.01, 1.54, -1.18]), 0.075, 0.05), limb(p, A([0.01, 1.54, -1.18]), A([0.0, 1.37, -1.17]), 0.05, 0.02), 0.03); d = smin(d, bell, 0.06)
    d = smin(d, limb(p, A([0, 1.54, 0.87]), A([0, 1.39, 0.965]), 0.034, 0.015), 0.03)
    return d + 0.006 * smooth_noise(p, 6, 2) * step(0.6, 1.0, y)
def earf(p):
    o = p - MH; return ear(o, (0.07, 0.085, 0.03), (0.285, 0.2, 0.075), 0.07, 0.009, 0.75)
BURR, FORK = A([0.06, 0.115, -0.05]), A([0.4, 0.17, 0.0])
def across(m):
    """Where a place is on the right antler's palm: out along it, off its face, and across it from the brow tines back."""
    U = A([0.86, 0.42, 0.26]); U /= np.linalg.norm(U); N = A([-0.34, 0.75, -0.56]); N = N - U * N.dot(U); N /= np.linalg.norm(N); q = m - FORK; return q @ U, q @ N, q @ np.cross(U, N), U
def grooves(p, u, w): return np.sin(np.arctan2(w, u + 0.12) * 34 + noise(p, 9) * 3) * step(-0.05, 0.1, u)
def antler(p):
    o = p - MH; m = mirror(o); a, c = BURR, FORK; u, v, w, U = across(m); s = np.sign(o[:, 0]); v = v - 0.95 * w * w - 0.42 * u * u; sw = 0.012 * noise(np.stack([u, s * 3, w], 1), 5); f = np.stack([u + sw, v * 1.9, w], 1)
    palm = smin(ball(f, A([0.2, 0, 0.03]), [0.27, 0.034, 0.17]), ball(f, A([0.3, 0, 0.13]), [0.21, 0.032, 0.13]), 0.05)
    d = smin(smin(limb(m, a, a + A([0.17, 0.0, 0.01]), 0.042, 0.036), limb(m, a + A([0.17, 0.0, 0.01]), c + U * 0.05, 0.036, 0.04), 0.03), palm, 0.06)
    d = smin(d, ball(m, a, [0.036, 0.055, 0.055]) + 0.005 * noise(p, 60), 0.012)                                # the burr
    for k, ang in enumerate(np.linspace(-1.5, 1.75, 10)):
        l = 0.17 + 0.055 * np.sin(k * 2.4 + 1) + 0.03 * (k in (4, 5)); dr = A([np.cos(ang), 0, np.sin(ang)]); s0 = A([0.24, 0, 0.06]) + dr * [0.19, 0, 0.15]; s1 = s0 + dr * l * 0.55 + A([0, 0.03, 0]); s2 = s0 + dr * l + A([0.03, 0.13, 0.0]); d = smin(d, smin(limb(f, s0, s1, 0.03, 0.019), limb(f, s1, s2, 0.019, 0.004), 0.012), 0.028)
    for t0, t1, t2 in (((-0.07, -0.02, -0.02), (0.02, 0.0, -0.2), (0.07, 0.11, -0.33)), ((-0.12, -0.03, -0.02), (-0.1, -0.01, -0.17), (-0.09, 0.1, -0.29)), ((-0.02, 0.0, -0.04), (0.12, 0.01, -0.17), (0.2, 0.12, -0.25))): d = smin(d, smin(limb(m, c + A(t0), c + A(t1), 0.031, 0.021), limb(m, c + A(t1), c + A(t2), 0.021, 0.004), 0.015), 0.03)
    return d + 0.0022 * grooves(p, u, w) + 0.002 * noise(p, 40)
def col_antler(p, n):
    # Weathered brown, darkest at the burr, on the brow tines and down in the palm's grooves; rubbed to ivory only where it's thin and stands out.
    m = mirror(p - MH); r = np.linalg.norm(m - BURR, axis=1); u, _, w, _ = across(m); thin = step(-0.0115, -0.0045, antler(p - n * 0.016)); g = grooves(p, u, w); brow = step(-0.1, -0.2, w) * step(0.2, 0.05, u)
    c = np.tile(rgb('#6b4f35'), (len(p), 1)); c = lay(c, '#432e1f', step(0.36, 0.05, r)); c = lay(c, '#846846', step(0.42, 0.85, r) * 0.6); c = lay(c, '#4b3524', brow * 0.6); c = lay(c, '#553d28', step(0.1, 0.8, g) * step(0.3, 0.45, r) * (0.2 + 0.4 * (0.5 + 0.5 * noise(p, 7))))
    c = lay(c, '#ad9168', step(-0.2, -0.8, g) * step(0.4, 0.6, r) * 0.2); c = lay(c, '#d8c7a3', thin * step(0.45, 0.8, r) * 0.85); c = lay(c, '#c3ad84', thin * brow * 0.6); return c * (0.86 + 0.28 * (0.5 + 0.5 * noise(p, 22)))[:, None]
def col_body(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - MH; m = mirror(o); w = smooth_noise(p, 5) * 0.09; y = y + w; c = np.tile(rgb('#2f241e'), (len(p), 1)); s, t = along_head(o); up = n[:, 1]
    # Nearly black below and on the neck, greyer brown over the hump, along the back and on the haunch; every change is a long, uneven fade.
    c = lay(c, '#43352a', step(-0.5, 0.75, z) * step(1.1, 1.6, y) * 0.75); c = lay(c, '#54463a', step(1.55, 2.05, y) * step(-1.25, -0.55, z) * step(0.7, -0.3, z) * 0.7); c = lay(c, '#4d3f34', step(0.2, 0.9, up) * step(-0.7, -0.2, z) * 0.45); c = lay(c, '#1d1714', step(1.5, 1.05, y) * 0.8); c = lay(c, '#241b16', step(-0.45, -0.95, z) * step(2.0, 1.5, y) * 0.6)
    # The legs pale slowly from above the knee and hock down, sooner on the inside and at the back.
    yy = y - 0.09 * step(-0.2, 0.8, n[:, 2]) * (z > 0) - 0.05 * step(0.2, -0.8, n[:, 0] * np.sign(p[:, 0])); c = lay(c, '#4a3e35', step(1.08, 0.78, yy) * 0.75); c = lay(c, '#796e62', step(0.95, 0.46, yy) * 0.9); c = lay(c, '#61564c', step(0.34, 0.1, y) * 0.75); c = lay(c, '#6b6055', bump(y, 0.65, 0.07) * step(0.1, 0.8, -n[:, 2]) * 0.4)
    hd = step(-1.05, -1.38, z) * step(1.5, 1.62, y - w); c = lay(c, '#352a23', hd * 0.8); c = lay(c, '#463a32', hd * step(0.3, 0.6, s) * 0.75); c = lay(c, '#2a211c', hd * step(0.08, 0.15, t) * step(0.3, 0.6, s) * 0.6); c = lay(c, '#5b4d43', hd * step(0.55, 0.74, s) * step(0.02, -0.08, t) * 0.55); c = lay(c, '#251d18', hd * step(0.74, 0.82, s) * step(-0.03, 0.05, t) * 0.7); c = lay(c, '#2a211c', hd * step(-0.02, -0.09, t) * step(0.5, 0.3, s) * 0.5)
    q = np.stack([m[:, 0], s, t], 1); pit = np.minimum(ball(q, A([0.108, 0.768, 0.036]), [0.036, 0.024, 0.021]), limb(q, A([0.106, 0.758, 0.046]), A([0.101, 0.695, 0.07]), 0.0165, 0.007)); side = step(0.03, 0.055, m[:, 0]) * hd
    c = lay(c, '#231a16', side * step(0.028, 0.006, pit) * 0.7); c = lay(c, '#0d0908', side * step(0.005, -0.002, pit) * 0.95)
    e = np.linalg.norm(m - EYE, axis=1); c = lay(c, '#57483b', hd * bump(e, 0.058, 0.014) * 0.35); c = lay(c, '#17100d', step(0.045, 0.026, e) * hd * 0.9); c = lay(c, '#15100d', hd * bump(t, lip_line(s), 0.009) * step(0.47, 0.53, s) * step(0.8, 0.76, s) * 0.85)
    return np.clip(c * (0.88 + 0.24 * (0.5 + 0.5 * smooth_noise(p, 11, 3)))[:, None], 0, 1)
def col_ear(p, n): c = np.tile(rgb('#3c2a1e'), (len(p), 1)); c = lay(c, '#8f7a65', step(0.0, -0.5, n[:, 2]) * 0.8); return c
from figure import spin
