from sculpt import *
from beasts import *
import beasts
MF = [(0.15, 1.5, -0.56, 0.16), (0.19, 1.1, -0.42, 0.098), (0.172, 0.64, -0.53, 0.058), (0.17, 0.2, -0.5, 0.04), (0.172, 0.055, -0.56, 0.046)]
MHN = [(0.14, 1.42, 0.64, 0.2), (0.205, 1.06, 0.46, 0.145), (0.165, 0.68, 0.84, 0.05), (0.165, 0.2, 0.75, 0.042), (0.168, 0.055, 0.68, 0.047)]
def ml(m, a, b, ra, rb): return limb(m, A(a), A(b), ra, rb)
def body(p):
    m = mirror(p); x, y, z = p.T; ax = m[:, 0]
    d = sweep(p, [(0.95, 1.44, 0.11, 0.13), (0.78, 1.47, 0.2, 0.235), (0.42, 1.44, 0.262, 0.3), (0.05, 1.42, 0.285, 0.345), (-0.32, 1.46, 0.262, 0.385), (-0.62, 1.52, 0.195, 0.35)])
    d = smin(d, ball(p, A([0, 1.8, -0.42]), [0.105, 0.19, 0.4]), 0.17)                                       # hump
    d = smin(d, sweep(p, [(-0.52, 1.56, 0.19, 0.34), (-0.84, 1.66, 0.14, 0.25), (-1.1, 1.79, 0.115, 0.185), (-1.32, 1.9, 0.098, 0.14)]), 0.1)
    d = smin(d, ball(spin(m, A([0.17, 1.5, -0.48]), x=0.28), A([0.17, 1.5, -0.48]), [0.095, 0.36, 0.17]), 0.06)  # shoulder blade
    d = smin(d, ml(m, (0.2, 1.36, -0.62), (0.2, 1.1, -0.45), 0.095, 0.085), 0.05)                              # upper arm
    d = smin(d, ball(m, A([0.075, 1.2, -0.62]), [0.1, 0.16, 0.11]), 0.07)                                      # breast
    d = smin(d, ball(spin(m, A([0.165, 1.3, 0.64]), x=-0.3), A([0.165, 1.3, 0.64]), [0.105, 0.34, 0.24]), 0.06)  # thigh
    d = smin(d, ball(m, A([0.13, 1.61, 0.36]), [0.07, 0.07, 0.1]), 0.09)                                       # hip bone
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
    h = sweep(o, [(0.1, 0.0, 0.098, 0.135), (-0.05, 0.008, 0.118, 0.142), (-0.17, -0.028, 0.102, 0.128), (-0.31, -0.088, 0.074, 0.106), (-0.45, -0.148, 0.074, 0.104), (-0.57, -0.2, 0.094, 0.118), (-0.68, -0.258, 0.098, 0.112), (-0.755, -0.31, 0.074, 0.08)])
    h = smin(h, ball(o, A([0, -0.33, -0.695]), [0.082, 0.062, 0.078]), 0.035)                                 # the lip hangs over
    h = smin(h, ball(q, A([0.05, -0.245, -0.72]), [0.05, 0.07, 0.07]), 0.03)
    jaw = smin(ml(q, (0.07, -0.085, -0.08), (0.03, -0.262, -0.44), 0.06, 0.038), ml(o, (0, -0.25, -0.4), (0, -0.325, -0.61), 0.045, 0.036), 0.04); h = smin(h, jaw, 0.022)
    h = smin(h, ball(q, A([0.078, -0.06, -0.1]), [0.05, 0.085, 0.09]), 0.04)                                  # cheek
    h = smin(h, ml(q, (0.088, 0.045, -0.05), (0.085, 0.062, -0.17), 0.028, 0.02), 0.028)                       # brow
    h = smin(h, ml(q, (0.088, -0.005, -0.18), (0.052, -0.075, -0.42), 0.017, 0.012), 0.03)                     # cheekbone
    h = smax(h, -ball(q, A([0.122, 0.022, -0.155]), [0.021, 0.02, 0.027]), 0.01)                              # eye socket
    lid = np.maximum(ball(q, A([0.0975, 0.022, -0.155]), [0.027, 0.028, 0.033]), 0.0085 - np.abs(oy - 0.021 + 0.1 * (oz + 0.155) + 5.0 * (oz + 0.155) ** 2 * np.sign(oy - 0.021))); h = smin(h, lid, 0.006)
    h = smax(h, -ball(spin(q, A([0.094, -0.235, -0.722]), x=0.7), A([0.094, -0.235, -0.722]), [0.028, 0.0165, 0.034]), 0.014)  # nostrils
    h -= 0.007 * bump(np.hypot((oy + 0.235), (oz + 0.722)), 0.045, 0.014) * step(0.02, 0.06, qx)
    mouth = -0.322 + 0.42 * (oz + 0.62) + 0.02 * np.sin(oz * 9); h += 0.014 * bump(oy, mouth, 0.011) * step(-0.4, -0.47, oz) * step(-0.735, -0.7, oz)
    h += 0.0022 * np.sin(oz * 210 + noise(p, 14) * 2.5) * bump(oz, -0.6, 0.1) * step(-0.12, -0.2, oy)           # wrinkles on the nose
    d = smin(d, h, 0.055)
    d = smin(d, ml(q + MH, (0.05, 1.72, -1.24), (0.03, 1.84, -0.9), 0.07, 0.07), 0.07)                         # throat
    bell = smin(limb(p, A([0, 1.73, -1.2]), A([0.01, 1.54, -1.18]), 0.062, 0.04), limb(p, A([0.01, 1.54, -1.18]), A([0.0, 1.36, -1.17]), 0.036, 0.012), 0.03); d = smin(d, bell, 0.06)
    d = smin(d, limb(p, A([0, 1.5, 0.98]), A([0, 1.35, 1.06]), 0.042, 0.016), 0.03)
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
    y, z = p[:, 1], p[:, 2]; o = p - MH; m = mirror(o); w = smooth_noise(p, 5) * 0.09; y = y + w; c = np.tile(rgb('#352720'), (len(p), 1))
    c = lay(c, '#463529', step(-0.1, 0.75, z) * step(1.2, 1.45, y) * 0.8); c = lay(c, '#5f4c3b', step(1.72, 2.0, y) * (z > -0.95) * 0.75); c = lay(c, '#1e1713', step(1.42, 1.12, y) * step(0.78, 1.02, y) * 0.88); c = lay(c, '#22160f', bump(z, -0.72, 0.2) * step(1.75, 1.4, y) * 0.7)
    leg = step(1.02, 0.8, y); c = lay(c, '#94877a', leg * 0.92); c = lay(c, '#6d6055', step(0.32, 0.12, y) * leg); c = lay(c, '#776a5e', leg * bump(y, 0.66, 0.08) * 0.6)
    hd = step(-1.18, -1.32, z); oz, oy = o[:, 2], o[:, 1]; c = lay(c, '#3a2c23', hd * 0.85); c = lay(c, '#42322a', hd * step(-0.36, -0.6, oz) * 0.8); c = lay(c, '#231b18', hd * step(-0.56, -0.74, oz) * 0.75); c = lay(c, '#4b3b33', hd * step(-0.27, -0.33, oy) * step(-0.58, -0.68, oz) * 0.4); c = lay(c, '#1f1612', hd * step(0.1, 0.035, np.linalg.norm(m - A([0.1, -0.236, -0.724]), axis=1)) * 0.7); c = lay(c, '#241912', hd * step(0.0, -0.08, oy + 0.45 * (oz + 0.1)) * step(-0.45, -0.3, oz) * 0.35)
    c = lay(c, '#17100c', step(0.036, 0.018, np.linalg.norm(m - A([0.1, -0.236, -0.724]), axis=1)) * hd); c = lay(c, '#1d1410', step(0.045, 0.028, np.linalg.norm(m - A([0.1, 0.022, -0.155]), axis=1)) * hd * 0.85)
    c = lay(c, '#8a7560', hd * bump(np.linalg.norm(m - A([0.1, 0.022, -0.155]), axis=1), 0.056, 0.012) * 0.12); c = lay(c, '#1a120e', hd * bump(oy, -0.322 + 0.42 * (oz + 0.62) + 0.02 * np.sin(oz * 9), 0.008) * step(-0.4, -0.47, oz) * step(-0.74, -0.7, oz) * 0.8)
    return np.clip(c * (0.86 + 0.28 * (0.5 + 0.5 * smooth_noise(p, 11, 3)))[:, None], 0, 1)
def col_ear(p, n): c = np.tile(rgb('#3c2a1e'), (len(p), 1)); c = lay(c, '#8f7a65', step(0.0, -0.5, n[:, 2]) * 0.8); return c
from figure import spin
