"""The bald eagle, only ever seen on the wing: a white head as far as the shoulders, a heavy hooked bill under a level brow, a white tail, its feet drawn up, and wings held out like a plank with their fingers spread.

(Brought in at the end of bird_forms.py, whose tools it uses.)"""
from bird_forms import *
LOOK, BILL, NAPE = (0.84, 0.03, -0.54), (0, 0.056, -0.425), -0.262          # NAPE: where white gives way to brown
def head(p):
    m = mirror(p); h = ball(p, A([0, 0.06, -0.36]), [0.049, 0.045, 0.068]); h = smin(h, ball(p, A([0, 0.056, -0.405]), [0.031, 0.031, 0.036]), 0.022); h = smin(h, ball(m, A([0.02, 0.046, -0.365]), [0.029, 0.029, 0.045]), 0.016)
    return smin(h, limb(m, A([0.021, 0.0845, -0.414]), A([0.037, 0.0865, -0.368]), 0.0072, 0.006), 0.009)                    # the brow that gives it its frown
AT = sat(head, (0.01, 0.069, -0.392), LOOK, 0.009, 0.0026); EYE = tuple(A(AT) + 0.009 * A(LOOK) / np.linalg.norm(LOOK))
def body(p):
    d = sweep(p, [(0.285, 0.0, 0.05, 0.026), (0.15, -0.002, 0.092, 0.07), (-0.03, -0.006, 0.12, 0.106), (-0.16, 0.008, 0.099, 0.09), (-0.25, 0.034, 0.068, 0.066), (-0.32, 0.052, 0.054, 0.053)], 56); d = smin(d, rimmed(head(p), mirror(p), AT, 0.009, LOOK), 0.026)
    d = smin(d, ball(mirror(p), A([0.08, 0.026, -0.12]), [0.05, 0.036, 0.11]), 0.035); d = smin(d, ball(mirror(p), A([0.038, -0.05, 0.1]), [0.038, 0.034, 0.075]), 0.03); return d + 0.0018 * smooth_noise(p, 26, 2)        # the roots of the wings, and the feathered legs laid back
def brown(p, n):
    z = p[:, 2]; m = mirror(p); s = smooth_noise(p, 22, 3); s2 = smooth_noise(p, 60, 4); c = np.tile(rgb('#3d342e'), (len(p), 1)); c = lay(c, '#564a41', step(0.1, 0.9, s + 0.5 * s2) * 0.6); c = lay(c, '#2b2521', step(0.0, 0.9, -s) * 0.6); c = lay(c, '#312a25', step(0.1, -0.7, n[:, 1]) * 0.5)
    c = lay(c, '#f8f5ee', step(NAPE + 0.014, NAPE - 0.01, z + 0.012 * s2 - 0.1 * np.clip(0.03 - p[:, 1], 0, 0.06)) * 0.98); c = lay(c, '#f4f0e7', step(0.205, 0.235, z + 0.012 * s2 - 0.02 * step(0.0, -0.5, n[:, 1])) * 0.98)
    white = z < NAPE - 0.01; c = lay(c, '#c9c1b0', white * step(0.2, 0.9, s2) * 0.2); c = lay(c, '#b5ab98', bump(np.linalg.norm(p - A(BILL), axis=1), 0.02, 0.014) * 0.5); return lay(c, '#3a3128', step(0.0125, 0.0098, far(m, EYE)) * 0.9)
def lie(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); hd = step(NAPE + 0.02, NAPE - 0.05, z); near = np.linalg.norm(V - A(BILL), axis=1); L = 0.062 * (1 - hd) + 0.03 * hd; L = np.where(z > 0.17, 0.08, L); L = np.where(hd > 0.6, np.minimum(L, 0.007 + 0.24 * near), L)
    D = np.tile(A([0, 0, 1.0]), (len(V), 1)); D = np.where((hd > 0.5)[:, None], from_bill(V, BILL, [0, -0.1, 0.55]), D); return L, D, np.full(len(V), P0['plain']), ~((near < 0.02) | (far(m, A(EYE) + A([0, 0, -0.0025])) < 0.0155) | ((N[:, 2] > 0.7) & (z > 0.24)))
def feet(p):
    """Drawn up under the tail, the toes closed."""
    m = mirror(p); d = limb(m, A([0.036, -0.066, 0.13]), A([0.033, -0.056, 0.2]), 0.0135, 0.0095); d = smin(d, ball(m, A([0.033, -0.056, 0.222]), [0.0135, 0.0125, 0.029]), 0.006)
    for x in (-0.008, 0.0, 0.008): d = smin(d, limb(m, A([0.033 + x, -0.058, 0.225]), A([0.033 + 1.2 * x, -0.054, 0.256]), 0.0062, 0.0045), 0.002)
    return d
EAGLE = dict(open='flight', lining=True, taper=0.46, broad=1.35, pale=1.55, edge=1.35, scale=0.5, curl=1.9, even=(0.9, 1.06), vary=0.09, under=0.92, wedge=0.1, skull=(-0.25, -0.31), most=dict(body=900), wing=dict(secondaries=17, primaries=10, flight=['#2e2a27', '#37322e'], covert=['#3b342f', '#463e38'], arm=['#4b423b', '#3f3732']),
    tail=((0, 0.0, 0.235), 12, 0.275, 0.12, (0, -0.01, 1.0), 'flight', '#f6f2e9', 0.082), plumage=dict(body=(lie, 0.66, 0.36)), parts=[
        ('body', body, ((-0.16, -0.13, -0.46), (0.16, 0.13, 0.33)), 0.0032, brown, 1700, 0.01), ('feet', feet, ((-0.06, -0.09, 0.1), (0.06, -0.03, 0.28)), 0.0018, '#c99a35', 220, 0.003, 'body'),
        ('beak', nib((0, 0.0565, -0.405), (0, 0.044, -0.497), 0.021, 0.0295, 0.0195, 0.2), ((-0.04, -0.01, -0.53), (0.04, 0.1, -0.39)), 0.0012, horn('#d9a02c', '#e7bd5e', -0.43, -0.49), 300, 0.004, 'head'), ('eye', eyes(AT, 0.009), spots(A([0, AT[1], AT[2]]), AT[0] + 0.0115, 0.0115, 0.0115), 0.0008, '#d6b95a', 140, 0.0015, 'head')])
