"""The owl, the grouse, the jay and the loon as solids, on the joints ../beasts.py has: shapes, colours, and how each one's feathers lie."""
from beast_forms import *
from beast_forms import at as spots
P0 = dict(plain=0, banded=1, barred=2, flight=3, spotted=4, streaked=5, flight_barred=6, down=7)
def toe3(x, y0, z, r, toe, claw=1.0, tuck=0.0):
    """A leg and its foot: three toes forward with a joint in each, one back, and claws."""
    def f(p):
        m = mirror(p); a = A([x, r * 1.1, z]); d = limb(m, A([x, y0, z + 0.25 * y0]), a, r * 0.95, r * 0.8)
        for g, l in ((-0.5, 0.9), (0.0, 1.08), (0.5, 0.92), (3.14, 0.6)):
            v = A([np.sin(g), 0, -np.cos(g)]); b = a + v * toe * l * 0.5 + A([0, r * 0.25, 0]); c = a + v * toe * l + A([0, -r * 0.35, 0]); d = smin(d, limb(m, a, b, r * 0.85, r * 0.72), r * 0.3); d = smin(d, limb(m, b, c, r * 0.72, r * 0.5), r * 0.25); d = np.minimum(d, limb(m, c, c + v * toe * 0.24 * claw + A([0, -r * 0.55, 0]), r * 0.36, r * 0.06))
        return d + 0.05 * r * np.sin(p[:, 1] / r * 3.0) * (p[:, 1] > r * 1.6)
    return f
def bill(at0, tip, r, hook, high=1.15, deep=0.55):
    """An upper half over a lower one, with the line of the mouth between."""
    def f(p):
        o = p - A(at0); ax = A(tip) - A(at0); l = np.linalg.norm(ax); ax = ax / l; up = np.cross([1.0, 0, 0], ax); up *= np.sign(up[1]) or 1; t = np.clip(o @ ax / l, 0, 1); v = o @ up + hook * np.clip(t - 0.45, 0, 1) ** 2 * l; k = (1 - t) ** 0.7 * r + r * 0.09
        d = (np.sqrt((o[:, 0] / k) ** 2 + (v / (k * np.where(v > 0, high, deep + 0.2))) ** 2) - 1) * k; d = np.maximum(d, np.abs(o @ ax - l / 2) - l / 2); return d + 0.13 * r * bump(v / r, -0.22, 0.09) * (t < 0.9)
    return f
def fan3(at0, l, w, up, spread_, drop, thick):
    """A closed tail as one thin wedge."""
    def f(p):
        o = p - A(at0); d = A([0, drop, 1.0]); d /= np.linalg.norm(d); n = np.cross(d, [1.0, 0, 0]); n *= np.sign(n @ A(up)) or 1; t = o @ d; hw = w + spread_ * np.clip(t, 0, l); r = np.sqrt(np.clip(1 - np.clip((t - l * 0.82) / (l * 0.18), 0, 1) ** 2 * (o[:, 0] / hw) ** 2, 0.2, 1)); v = o @ n + 0.3 * o[:, 0] ** 2 / (w + 1e-6) * 0.3
        return smax(smax(np.abs(v) - thick, np.abs(o[:, 0]) - hw, thick), np.maximum(-t, t - l * (1 - 0.08 * (o[:, 0] / hw) ** 2)), thick)
    return f
def lying(tilt, down=-0.15): return lambda V, N: np.tile(A([0, down, 1.0]), (len(V), 1))

# ---- The owl: a great grey, all plumage, its face two wide dishes round small yellow eyes.
def owl_(p):
    d = ball(p, A([0, 0.265, 0.0]), [0.11, 0.185, 0.112]); d = smin(d, ball(p, A([0, 0.13, 0.022]), [0.08, 0.112, 0.08]), 0.05); d = smin(d, ball(p, A([0, 0.345, 0.004]), [0.118, 0.072, 0.1]), 0.05); d = d + 0.011 * bump(p[:, 1], 0.42, 0.024); o = p - OW; m = mirror(o)      # drawn in at the neck, under the ruff
    h = ball(o, A([0, 0.024, 0.014]), [0.136, 0.108, 0.108]); f = np.maximum(ball(o, A([0, 0.006, -0.035]), [0.134, 0.103, 0.09]), -o[:, 2] - 0.107); h = smin(h, f, 0.02); front = step(-0.05, -0.08, o[:, 2]); r = np.hypot(m[:, 0] - 0.05, o[:, 1] - 0.01)
    h += 0.012 * bump(r, 0.0, 0.034) * front - 0.0055 * bump(r, 0.072, 0.011) * front * (m[:, 0] > 0.012); h -= 0.010 * bump(m[:, 0], 0.0, 0.009) * front * step(-0.055, -0.02, o[:, 1]) * step(0.075, 0.04, o[:, 1])   # the dishes, their rims, and the ridge between
    h -= 0.003 * bump(r, 0.0185, 0.004) * front
    return smin(d, h, 0.034)
O_AT = OW + A([0, 0.01, -0.09])
def col_owl(p, n):
    y = p[:, 1]; o = p - OW; m = mirror(o); s = 0.5 + 0.5 * smooth_noise(p, 16, 3); c = np.tile(rgb('#77706a'), (len(p), 1)); c = lay(c, '#5b544e', (s > 0.55) * 0.5); fr = step(0.15, -0.45, n[:, 2]); c = lay(c, '#a19a91', fr * 0.75); c = lay(c, '#8b847b', step(0.12, 0.04, y) * 0.5)
    r = np.hypot(m[:, 0] - 0.05, o[:, 1] - 0.01); f = step(-0.052, -0.072, o[:, 2]) * step(0.078, 0.07, r); an = np.arctan2(o[:, 1] - 0.01, m[:, 0] - 0.05); barb = np.interp((an * 60 + 0.6 * np.sin(r * 90)) % 400, np.arange(400), np.random.default_rng(3).normal(0, 1, 400)); soft = noise(p, 60)
    c = lay(c, '#a09a92', f); c = lay(c, '#6b645d', f * step(0.0, 0.9, np.sin(r * 500 + 0.9 * soft + 0.5 * barb)) * step(0.018, 0.03, r) * (0.8 + 0.2 * np.clip(soft, -1, 1))); c = lay(c, '#c4beb5', f * step(0.4, 1.8, barb) * 0.35); c = lay(c, '#5e5751', f * step(0.5, 1.9, -barb) * 0.3)
    c = lay(c, '#37302b', f * bump(r, 0.071, 0.0065) * (0.8 + 0.2 * np.clip(barb, -1, 1))); c = lay(c, '#ddd8cf', f * bump(m[:, 0], 0.021, 0.008) * step(0.045, 0.025, np.abs(o[:, 1] - 0.008)) * 0.95); c = lay(c, '#211c19', f * step(0.023, 0.017, r) * 0.6); low = step(-0.05, -0.07, o[:, 2]); c = lay(c, '#2b2420', low * bump(m[:, 0], 0.0, 0.0065) * step(-0.044, -0.05, o[:, 1]) * step(-0.078, -0.07, o[:, 1]) * 0.8)
    return lay(c, '#ded9d0', low * bump(o[:, 1], -0.076, 0.0075) * step(0.009, 0.016, m[:, 0]) * step(0.06, 0.05, m[:, 0]))
def feathers_of_owl(V, N):
    o = V - OW; m = mirror(o); r = np.hypot(m[:, 0] - 0.05, o[:, 1] - 0.01); face = (o[:, 2] < -0.045) & (r < 0.08); hd = V[:, 1] > 0.44; L = np.where(hd, 0.024, 0.046); L = np.where((V[:, 1] > 0.36) & ~hd, 0.033, L); L = np.where(V[:, 1] < 0.12, 0.038, L); L = np.where(face, 0.017, L); back = N[:, 2] > 0.1; cell = np.where(hd, P0['barred'], np.where(back, P0['flight_barred'], P0['streaked'])); D = np.stack([V[:, 0] * 0.0, -np.ones(len(V)), 0.12 * np.sign(V[:, 2])], 1); D = np.where(hd[:, None], np.stack([o[:, 0] * 3, -0.75 + 0 * L, o[:, 2] * 4 + 0.3], 1), D)
    # Round the edge of its face they're short and lie outward from each eye; inside, it's down (../../src/fur.ts) over what the picture has.
    cell = np.where(face, P0['down'], cell); D = np.where(face[:, None], np.stack([np.sign(V[:, 0]) * (m[:, 0] - 0.05), o[:, 1] - 0.01, 0 * r + 0.012], 1), D)
    return L, D, cell, ~(face & ((r < 0.064) | (m[:, 0] < 0.02))) & (V[:, 1] > 0.05)
W_TOP, W_TIP = A([0.1, 0.372, -0.004]), A([0.056, 0.085, 0.108])
def owl_wing(p):
    """A folded wing: square and deep at the shoulder, drawn to a point over the tail."""
    m = mirror(p); ax = W_TIP - W_TOP; l = np.linalg.norm(ax); ax = ax / l; out = np.cross(ax, A([0, 0.34, 0.94])); out /= np.linalg.norm(out); out *= np.sign(out[0]); wide = np.cross(ax, out); q = m - W_TOP; s = q @ ax; t = np.clip(s / l, 0, 1)
    w = np.interp(t, [0, 0.1, 0.32, 0.65, 1], [0.062, 0.084, 0.086, 0.054, 0.008]); th = np.interp(t, [0, 0.12, 0.4, 0.75, 1], [0.034, 0.043, 0.034, 0.02, 0.006]); return (np.sqrt((q @ out / th) ** 2 + (q @ wide / w) ** 2 + ((s - t * l) / th) ** 2) - 1) * th

# ---- The grouse: a ruffed grouse, freckled brown and buff, barred on the flank, with a crest and a dark band on its tail.
def grouse_(p):
    m = mirror(p); d = sweep(p, [(0.15, 0.126, 0.03, 0.026), (0.09, 0.135, 0.064, 0.058), (0.01, 0.15, 0.083, 0.081), (-0.06, 0.175, 0.075, 0.077), (-0.105, 0.21, 0.052, 0.055), (-0.126, 0.25, 0.031, 0.034), (-0.134, 0.275, 0.026, 0.028)])
    h = ball(p, A([0, 0.287, -0.141]), [0.0238, 0.0235, 0.031]); h = smin(h, ball(p, A([0, 0.2815, -0.162]), [0.0155, 0.0145, 0.018]), 0.01); h = smin(h, ball(m, A([0.012, 0.2795, -0.147]), [0.014, 0.0145, 0.018]), 0.008); h = smin(h, limb(m, A([0.013, 0.2975, -0.157]), A([0.0165, 0.299, -0.138]), 0.0055, 0.0045), 0.006)
    d = smin(d, h, 0.014); d = smin(d, limb(p, A([0, 0.305, -0.142]), A([0, 0.3205, -0.112]), 0.0105, 0.0035), 0.01); return smin(d, limb(m, A([0.034, 0.105, 0.014]), A([0.034, 0.047, 0.016]), 0.03, 0.0105), 0.022)
G_EYE = (0.0222, 0.2895, -0.1535)
def col_grouse(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); s = 0.5 + 0.5 * smooth_noise(p, 34, 3); fk = noise(p, 85); c = np.tile(rgb('#66503a'), (len(p), 1)); c = lay(c, '#4a3828', step(0.5, 0.75, s) * 0.7); c = lay(c, '#8d7759', step(0.4, 0.2, s) * 0.6); fr = np.clip(step(-0.03, -0.08, z) * step(0.245, 0.2, y) + step(0.15, -0.4, n[:, 1]), 0, 1); c = lay(c, '#a8977d', fr * 0.85)
    hd = step(0.245, 0.262, y); c = lay(c, '#75604a', hd * 0.8); c = lay(c, '#433224', hd * step(0.2, 0.8, n[:, 1]) * 0.7); c = lay(c, '#c0b094', hd * bump(y, 0.2705, 0.006) * step(-0.15, -0.165, z) * 0.8); c = lay(c, '#b7a688', hd * bump(y - 0.2965 - 0.12 * (z + 0.153), 0, 0.0025) * step(0.012, 0.018, m[:, 0]) * 0.6); c = lay(c, '#36281d', hd * bump(y - 0.2885 - 0.1 * (z + 0.153), 0, 0.0035) * (z > -0.15) * step(0.012, 0.018, m[:, 0]) * 0.6)
    c = lay(c, '#1a1411', bump(y, 0.226, 0.013) * step(0.3, 0.75, np.abs(n[:, 0])) * step(-0.05, -0.08, z) * 0.9); c = lay(c, '#0c0908', step(0.0078, 0.0056, far(m, G_EYE)) * 0.95); c = lay(c, '#231a13', hd * (fk > 0.35) * 0.35); return lay(c, '#7d654c', step(0.298, 0.306, y))
def feathers_of_grouse(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); L = np.full(len(V), 0.024); L = np.where(y > 0.205, 0.016, L); L = np.where(y > 0.25, 0.0095, L); ruff = bump(y, 0.226, 0.013) * step(0.3, 0.75, np.abs(N[:, 0])) * (z < -0.06); L = np.where(ruff > 0.3, 0.024, L); crest = (y > 0.305); L = np.where(crest, 0.017, L); L = np.where(z > 0.06, 0.028, L)
    cell = np.where((N[:, 1] < 0.1) | (z < -0.05), P0['banded'], P0['barred']); cell = np.where(y > 0.25, P0['plain'], cell); cell = np.where(ruff > 0.3, P0['plain'], cell); D = np.tile(A([0, -0.35, 1.0]), (len(V), 1)); D = np.where((z < -0.06)[:, None] & (y < 0.255)[:, None], A([0, -1.0, 0.35]), D); D = np.where(crest[:, None], A([0, 0.6, 1.0]), D); leg = y < 0.088; D = np.where(leg[:, None], A([0, -1.0, 0.1]), D); cell = np.where(leg, P0['down'], cell); L = np.where(leg, 0.02, L)
    return L, D, cell, ~(((z < -0.163) & (y > 0.262)) | (far(m, G_EYE) < 0.0115) | (y > 0.311))
grouse_wing = beasts.folded((0.069, 0.158, 0.02), (0.0235, 0.052, 0.122), -0.16, 0)

# ---- The jay: a Canada jay, soft and round, grey over pale, with a dark cap at the back of a white head.
def jay_(p):
    d = sweep(p, [(0.112, 0.076, 0.0165, 0.015), (0.06, 0.081, 0.036, 0.035), (0.0, 0.094, 0.0435, 0.044), (-0.045, 0.115, 0.0385, 0.04)]); h = ball(p, A([0, 0.1455, -0.0755]), [0.0305, 0.0292, 0.0335]); h = smin(h, ball(p, A([0, 0.1415, -0.099]), [0.0155, 0.0135, 0.015]), 0.013); d = smin(d, h, 0.02); return smin(d, limb(mirror(p), A([0.018, 0.068, 0.012]), A([0.017, 0.043, 0.012]), 0.013, 0.005), 0.01)
J_EYE = (0.0272, 0.1485, -0.0885)
def col_jay(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); c = np.tile(rgb('#75797d'), (len(p), 1)); c = lay(c, '#a3a19c', step(0.25, -0.35, n[:, 1])); hd = step(-0.03, -0.05, z) * step(0.105, 0.122, y); c = lay(c, '#c9c7c1', hd * 0.95); c = lay(c, '#c0beb8', step(0.0, -0.03, z) * step(0.3, -0.3, n[:, 1] + n[:, 2]) * 0.7)
    cap = step(-0.083, -0.068, z - 0.45 * (y - 0.16)) * step(0.137, 0.149, y + 0.25 * (z + 0.07)) * step(0.01, -0.02, z); c = lay(c, '#33363a', cap * 0.92); c = lay(c, '#4a4b4c', bump(y - 0.1485, 0, 0.0035) * (z > -0.086) * hd * step(0.018, 0.024, m[:, 0]) * 0.7); return lay(c, '#0c0a0a', step(0.0066, 0.0048, far(m, J_EYE)) * 0.95)
def feathers_of_jay(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); L = np.full(len(V), 0.018); L = np.where((z < -0.035) & (y > 0.115), 0.0105, L); L = np.where(z < -0.088, 0.0075, L); D = np.tile(A([0, -0.3, 1.0]), (len(V), 1)); D = np.where(((z < -0.02) & (y < 0.125))[:, None], A([0, -1.0, 0.6]), D); cell = np.full(len(V), P0['down']); leg = (y < 0.058); L = np.where(leg, 0.011, L); D = np.where(leg[:, None], A([0, -1.0, 0]), D)
    return L, D, cell, ~((z < -0.103) | (far(m, J_EYE) < 0.0088) | (y < 0.046))
jay_wing = beasts.folded((0.0375, 0.1, 0.03), (0.0115, 0.0285, 0.077), -0.17, 0)

# ---- The loon: in its summer black and white, low in the water, checked on the back, with a dagger of a bill.
def loon_(p):
    d = sweep(p, [(0.38, 0.052, 0.038, 0.028), (0.27, 0.042, 0.098, 0.07), (0.08, 0.03, 0.138, 0.108), (-0.1, 0.028, 0.122, 0.104), (-0.21, 0.045, 0.082, 0.076)]); d = smin(d, sweep(p, [(-0.17, 0.055, 0.068, 0.066), (-0.245, 0.115, 0.045, 0.05), (-0.275, 0.18, 0.0355, 0.039), (-0.292, 0.245, 0.033, 0.0355)]), 0.045)
    h = sweep(p, [(-0.272, 0.288, 0.026, 0.026), (-0.305, 0.291, 0.0335, 0.0335), (-0.335, 0.289, 0.031, 0.0305), (-0.362, 0.284, 0.0205, 0.0195)]); return smin(d, h, 0.02)
L_EYE = (0.0302, 0.2945, -0.338)
def col_loon(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); c = np.tile(rgb('#14181a'), (len(p), 1)); line = 0.035 + 0.075 * step(-0.12, -0.23, z); c = lay(c, '#cfd2d0', step(line + 0.012, line - 0.004, y + 0.004 * noise(p, 40)) * (z < 0.3)); neck = step(-0.2, -0.215, z) * step(0.112, 0.128, y); c = lay(c, '#0f1716', neck); ang = np.arctan2(p[:, 0], -(z + 0.26))
    c = lay(c, '#cdd1cf', neck * bump(y, 0.183, 0.013) * step(-0.05, 0.4, np.sin(ang * 26)) * step(0.35, 0.6, np.abs(ang)) * step(2.6, 2.3, np.abs(ang))); c = lay(c, '#cdd1cf', neck * bump(y, 0.232, 0.006) * step(0.0, 0.4, np.sin(ang * 26)) * step(0.7, 0.5, np.abs(ang)) * 0.9); fl = step(line, line + 0.02, y) * step(line + 0.05, line + 0.03, y) * step(-0.22, -0.18, z); c = lay(c, '#b9bdbb', fl * (np.sin(z * 520 + p[:, 1] * 300) > 0.55) * 0.8)
    return lay(c, '#060808', step(0.009, 0.0068, far(m, L_EYE)) * 0.9)
def feathers_of_loon(V, N):
    y, z = V[:, 1], V[:, 2]; L = np.full(len(V), 0.026); L = np.where(z < -0.19, 0.011, L); cell = np.full(len(V), P0['plain']); D = np.tile(A([0, -0.1, 1.0]), (len(V), 1)); D = np.where(((z < -0.2) & (y > 0.1))[:, None], A([0, -1.0, 0.5]), D); return L, D, cell, (z > -0.34) & (y > 0.0) & ~((z < -0.21) & (y > 0.16) & (y < 0.25))
loon_wing = beasts.folded((0.09, 0.066, 0.08), (0.05, 0.06, 0.25), -0.04, 0)

def grey(h, spread_, f): return lambda p, n: lay(np.tile(rgb(h), (len(p), 1)), spread_, step(0.45, 0.75, 0.5 + 0.5 * smooth_noise(p, f, 3)) * 0.7)
def back(l0, l1, z0, z1, small, long, down=-0.12):
    """A folded wing's rows: short at the shoulder, longest at the tips."""
    def f(V, N): t = np.clip((V[:, 2] - z0) / (z1 - z0), 0, 1); return l0 + (l1 - l0) * t ** 1.3, np.tile(A([0, down, 1.0]), (len(V), 1)), np.where(t < 0.36, P0[small], P0[long]), np.ones(len(V), bool)
    return f
def down_wing(V, N): t = np.clip((0.42 - V[:, 1]) / 0.34, 0, 1); return 0.042 + 0.058 * t, np.tile(A([0, -1.0, 0.24]), (len(V), 1)), np.where(t < 0.3, P0['barred'], P0['flight_barred']), np.ones(len(V), bool)
# skull: from what height up it's all head, and how far back. parts: name, solid, box, how fine, colour, triangles, how far the bake looks, joint. plumage: per part, its feathers, how many tries, width for length, how far apart for their length.
BIRDS = dict(
    owl=dict(skull=((0.4, 0.45), 9), open='flight_barred', scale=0.45, curl=1.55, tail=((0, 0.115, 0.068), 9, 0.215, 0.03, (0, -1.0, 0.2), 'flight_barred', '#6f6860', 0.028), plumage=dict(body=(feathers_of_owl, 0.62, 0.46), folded=(down_wing, 0.42, 0.27)), parts=[
        ('body', owl_, ((-0.17, 0.0, -0.16), (0.17, 0.66, 0.16)), 0.0036, col_owl, 3600, 0.01), ('folded', owl_wing, ((-0.17, -0.02, -0.14), (0.17, 0.45, 0.2)), 0.004, grey('#6c655e', '#4d4640', 20), 700, 0.01), ('feet', toe3(0.04, 0.07, -0.02, 0.012, 0.05), ((-0.11, -0.012, -0.1), (0.11, 0.09, 0.06)), 0.0024, '#7d766c', 420, 0.005, 'body'),
        ('beak', bill(OW + A([0, 0.0, -0.112]), OW + A([0, -0.038, -0.142]), 0.0125, 0.55), ((-0.03, 0.42, -0.18), (0.03, 0.53, -0.09)), 0.0012, '#94803f', 160, 0.003, 'head'),
        ('eye', eyes(OW + A([0.05, 0.01, -0.0905]), 0.0165), spots(OW + A([0, 0.01, -0.0905]), 0.07, 0.02, 0.02), 0.0013, '#d9a21c', 160, 0.003, 'head'), ('pupil', eyes(OW + A([0.0502, 0.01, -0.1006]), 0.0083), spots(OW + A([0, 0.01, -0.1008]), 0.061, 0.012, 0.012), 0.0009, '#050403', 90, 0.002, 'head')]),
    grouse=dict(skull=((0.235, 0.262), 0), open='flight_barred', scale=0.24, curl=1.55, tail=((0, 0.128, 0.115), 13, 0.142, 0.038, (0, -0.13, 1.0), 'banded', '#75624c', 0.031), plumage=dict(body=(feathers_of_grouse, 0.62, 0.45), folded=(back(0.018, 0.075, -0.09, 0.1, 'barred', 'flight_barred'), 0.4, 0.28)), parts=[
        ('body', grouse_, ((-0.1, 0.03, -0.19), (0.1, 0.335, 0.19)), 0.002, col_grouse, 3200, 0.01), ('folded', grouse_wing, ((-0.12, 0.05, -0.12), (0.12, 0.23, 0.2)), 0.0022, grey('#60503e', '#453729', 40), 520, 0.006), ('feet', toe3(0.034, 0.062, 0.012, 0.0052, 0.036), ((-0.08, -0.006, -0.05), (0.08, 0.085, 0.06)), 0.0011, '#6a5d4c', 560, 0.003, 'body'),
        ('beak', bill((0, 0.2815, -0.17), (0, 0.276, -0.192), 0.0068, 0.35), ((-0.018, 0.255, -0.205), (0.018, 0.3, -0.155)), 0.0006, '#2a241f', 160, 0.002, 'head'), ('eye', eyes((0.0197, 0.2895, -0.1535), 0.0056), spots(A([0, 0.2895, -0.1535]), 0.026, 0.008, 0.008), 0.0005, '#0a0706', 110, 0.001, 'head')]),
    jay=dict(skull=((0.112, 0.13), -0.03), open='flight', scale=0.13, curl=1.5, tail=((0, 0.077, 0.085), 7, 0.125, 0.014, (0, -0.1, 1.0), 'flight', '#686d73', 0.021), plumage=dict(body=(feathers_of_jay, 0.7, 0.45), folded=(back(0.012, 0.055, -0.04, 0.07, 'plain', 'flight'), 0.36, 0.27)), parts=[
        ('body', jay_, ((-0.055, 0.025, -0.13), (0.055, 0.19, 0.14)), 0.0012, col_jay, 2200, 0.004), ('folded', jay_wing, ((-0.06, 0.03, -0.07), (0.06, 0.15, 0.14)), 0.0013, grey('#60656b', '#4e5359', 70), 420, 0.004), ('feet', toe3(0.017, 0.052, 0.008, 0.0021, 0.02), ((-0.045, -0.004, -0.035), (0.045, 0.075, 0.045)), 0.0006, '#1b1c1e', 420, 0.0015, 'body'),
        ('beak', bill((0, 0.142, -0.106), (0, 0.1395, -0.1335), 0.0062, 0.12), ((-0.015, 0.125, -0.15), (0.015, 0.16, -0.095)), 0.0005, '#18191b', 120, 0.0015, 'head'), ('eye', eyes((0.0242, 0.1485, -0.0885), 0.0049), spots(A([0, 0.1485, -0.0885]), 0.031, 0.007, 0.007), 0.0004, '#070505', 100, 0.001, 'head')]),
    loon=dict(skull=((0.2, 0.262), 0), open='flight', scale=0.4, curl=1.5, tail=((0, 0.058, 0.32), 5, 0.1, 0.035, (0, -0.03, 1.0), 'plain', '#101416', 0.03), plumage=dict(body=(feathers_of_loon, 0.7, 0.5), folded=(back(0.034, 0.075, -0.15, 0.3, 'spotted', 'spotted', -0.02), 0.62, 0.4, (0.021, 0.0185))), parts=[
        ('body', loon_, ((-0.17, -0.11, -0.4), (0.17, 0.35, 0.43)), 0.0034, col_loon, 3200, 0.008), ('folded', loon_wing, ((-0.18, -0.03, -0.2), (0.18, 0.15, 0.4)), 0.004, grey('#101416', '#171d20', 20), 460, 0.008),
        ('beak', bill((0, 0.2845, -0.365), (0, 0.279, -0.452), 0.0128, 0.04, 1.1, 0.8), ((-0.02, 0.255, -0.47), (0.02, 0.31, -0.34)), 0.0009, '#14181b', 160, 0.002, 'head'), ('eye', eyes((0.0243, 0.2945, -0.338), 0.0076), spots(A([0, 0.2945, -0.338]), 0.035, 0.01, 0.01), 0.0006, '#9c1216', 110, 0.0015, 'head')]))
