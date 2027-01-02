"""The raven as a solid, standing, on the joints ../beasts.py has: 63 cm from its bill to the end of its tail. It walks about a kill on its feet with its wings folded, and the same bird circles over it: then the
legs go back under the tail (beasts.ts, STOW), the folded wings are put away for the open ones, and the closed tail spreads to a wedge. After photographs of ravens in Alaska's parks: a heavy bill, bristles down over half of it,
a peak to the crown, a neck as thick as the head, a beard of long narrow hackles, and shaggy thighs."""
from bird_forms import *
from bird_forms import spots, unit_
UP = A([0, 0.314, 0.075]); LOOK, BILL = (0.93, 0.12, -0.34), tuple(A([0, 0.0285, -0.268]) + UP)
def head(p):
    q = p - UP; m = mirror(q); h = ball(q, A([0, 0.0305, -0.232]), [0.033, 0.0325, 0.044]); h = smin(h, ball(q, A([0, 0.0285, -0.264]), [0.0195, 0.0205, 0.0255]), 0.018); h = smin(h, ball(m, A([0.014, 0.019, -0.236]), [0.0185, 0.0185, 0.028]), 0.012)
    h = smin(h, ball(q, A([0, 0.0485, -0.236]), [0.017, 0.016, 0.022]), 0.014)                                                                       # the peak of its crown
    return smin(h, limb(m, A([0.0155, 0.0445, -0.264]), A([0.0225, 0.0470, -0.238]), 0.0048, 0.0045), 0.008)
AT = sat(head, tuple(A([0.006, 0.0365, -0.2525]) + UP), LOOK, 0.0058, 0.0018); EYE = tuple(A(AT) + 0.0058 * A(LOOK) / np.linalg.norm(LOOK))
TRUNK = Loft([(0, 0.166, 0.150, 0.026, 0.020, 0.022), (0, 0.173, 0.100, 0.050, 0.042, 0.050), (0, 0.187, 0.035, 0.068, 0.060, 0.074), (0, 0.211, -0.035, 0.073, 0.066, 0.079), (0, 0.243, -0.088, 0.063, 0.060, 0.070), (0, 0.281, -0.119, 0.047, 0.046, 0.054), (0, 0.318, -0.141, 0.0385, 0.036, 0.040), (0, 0.338, -0.152, 0.034, 0.030, 0.034)])
def bristles(p):
    """The ones that lie down over the root of its bill, past the nostrils."""
    q = p - UP; return limb(q, A([0, 0.0405, -0.262]), A([0, 0.0385, -0.306]), 0.0118, 0.0062)
def body(p):
    d = smin(TRUNK(p), rimmed(head(p), mirror(p), AT, 0.0058, LOOK), 0.022); d = smin(d, bristles(p), 0.006); d = rimmed(d, mirror(p), AT, 0.0058, LOOK)
    d = smin(d, limb(p, A([0, 0.318, -0.187]), A([0, 0.262, -0.152]), 0.016, 0.032), 0.04)                                                          # the beard under its chin
    d = smin(d, limb(mirror(p), A([0.036, 0.157, 0.004]), A([0.0302, 0.084, 0.0285]), 0.038, 0.0105), 0.022); return d + 0.0011 * smooth_noise(p, 42, 2)
def col(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); s = smooth_noise(p, 30, 3); c = np.tile(rgb('#22242a'), (len(p), 1)); c = lay(c, '#2a2c33', step(0.0, 0.8, n[:, 1] + 0.3 * s) * 0.8); c = lay(c, '#1a1b20', step(0.0, -0.7, n[:, 1]) * 0.7); c = lay(c, '#2b2b33', step(0.2, 0.8, s) * step(0.27, 0.31, y) * 0.5)
    c = lay(c, '#4b4854', throat(p, n) * step(-0.1, 0.9, smooth_noise(p, 95, 2)) * 0.75)                                                             # the hackles of its throat, some of them silvery
    e = far(m, EYE); c = lay(c, '#0e0e11', step(0.0088, 0.0066, e) * 0.9); return lay(c, '#131318', step(-0.19, -0.2, z) * 0.9)
def throat(V, N): return step(0.1, -0.25, N[:, 2]) * step(0.222, 0.245, V[:, 1]) * step(0.338, 0.325, V[:, 1] - 0.5 * (V[:, 2] + 0.19)) * (V[:, 2] < -0.1)
def feathers(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); R = np.random.default_rng(9).random(len(V)); hd = step(0.295, 0.325, y - 0.3 * (z + 0.15)) * (z < -0.07); near = np.linalg.norm(V - A(BILL), axis=1); e = far(m, A(EYE)); beard = throat(V, N) > 0.5
    L = 0.044 * (1 - hd) + 0.0165 * hd; L = np.where(hd > 0.6, np.minimum(L, 0.006 + 0.19 * near), L); L = np.where(beard, 0.036, L); leg = (y < 0.125) & (np.abs(z - 0.01) < 0.045); L = np.where(leg, 0.026, L); L = np.where(z > 0.09, 0.05, L)
    D = np.tile(A([0, -0.28, 1.0]), (len(V), 1)); D = np.where(((z < -0.05) & (hd < 0.5))[:, None], A([0, -0.9, 0.8]), D); D = np.where((hd > 0.5)[:, None], from_bill(V, BILL, [0, -0.3, 0.5]), D); D = np.where(beard[:, None], A([0, -1.0, 0.10]), D); D = np.where(leg[:, None], A([0, -1.0, 0.25]), D)
    D = parted(D, V, EYE, e, 0.022); return L, D, np.where(beard, P0['streaked'], np.where((N[:, 1] > 0.1) & (R < 0.6) & (hd < 0.5), P0['plain'], P0['down'])), ~((near < 0.0115) | (far(m, A(EYE) + A([0, 0, -0.0008])) < 0.0084) | (y < 0.074) | (z < -0.199))
WING = ((0.0600, 0.2170, 0.055), (0.0170, 0.0540, 0.172), -0.25); wing = close_wing(*WING, 6.0, 0.42, 0.045)
RAVEN = dict(open='flight', lining=True, taper=0.42, broad=2.4, pale=1.45, scale=0.28, curl=1.9, even=(0.8, 1.06), vary=0.09, under=0.6, wedge=0.3, most=dict(body=1180, folded=330), rows=dict(folded=rows_laid(*WING)), wing=dict(flight=['#101012', '#131315'], covert=['#141417', '#111113'], arm=['#17171b', '#131316']),
    tail=((0, 0.166, 0.128), 11, 0.212, 0.036, (0, -0.15, 1.0), 'flight', '#1c1d22', 0.046), plumage=dict(body=(feathers, 0.74, 0.33), folded=(lesser(*WING, 0.036, ('plain', 'down'), 0.6, 0.3), 0.62, 0.3)), parts=[
        ('body', body, ((-0.1, 0.055, -0.27), (0.1, 0.42, 0.2)), 0.0023, col, 2300, 0.007), ('folded', wing, ((-0.11, 0.06, -0.15), (0.11, 0.31, 0.27)), 0.0026, grey('#1b1c21', '#24262d', 20), 460, 0.009),
        ('feet', perching(0.030, 0.098, 0.008, 0.0050, 0.041), ((-0.095, -0.008, -0.07), (0.095, 0.135, 0.065)), 0.0010, scaled('#1d1e21', '#0c0d0f', 0.0050), 480, 0.003, 'body'),
        ('beak', nib(tuple(A([0, 0.0285, -0.264]) + UP), tuple(A([0, 0.0175, -0.356]) + UP), 0.0145, 0.0200, 0.0155, 0.12), tuple(tuple(A(q) + UP) for q in ((-0.03, -0.01, -0.37), (0.03, 0.06, -0.24))), 0.0008, horn('#13161c', '#20242c', -0.215, -0.255), 260, 0.0025, 'head'),
        ('eye', eyes(AT, 0.0058), spots(A([0, AT[1], AT[2]]), AT[0] + 0.0076, 0.0074, 0.0074), 0.0005, '#0b0807', 140, 0.001, 'head')])
