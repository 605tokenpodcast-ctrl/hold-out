"""The otter: a river otter just out of the water: broad flat head, blunt whiskered muzzle, neck as thick as the head, webbed feet, sleek fur drawn into wet points."""
from sculpt import *
from beasts import *
from beast_forms import ear
from figure import spin
from deer_form import ml, far, lids, patchy, at, line, groove, rope
O_EYE, O_R, O_NOSE = (0.0345, 0.0205, -0.0665), 0.0076, (0, -0.0075, -0.1255)
FEET = (0.0805, -0.194, 0.0225), (0.0875, 0.168, 0.0275)
def mouth(oz): return -0.0335 - 0.16 * (oz + 0.105)

def otter_head(o):
    q = mirror(o); ox, oy, oz = o.T
    h = sweep(o, [(0.065, -0.004, 0.064, 0.058), (0.02, 0.004, 0.067, 0.0465), (-0.02, 0.005, 0.063, 0.0405), (-0.05, 0.002, 0.052, 0.0365), (-0.075, -0.004, 0.041, 0.0315), (-0.1, -0.0105, 0.0325, 0.0255), (-0.114, -0.0145, 0.0255, 0.0195)], 34)
    h = smin(h, ball(q, A([0.044, -0.014, -0.012]), [0.03, 0.035, 0.045]), 0.018)                              # cheeks
    h = smin(h, rope(q, (0.044, -0.026, -0.005, 0.023), (0.031, -0.035, -0.05, 0.0145), (0.0125, -0.0365, -0.09, 0.0112)), 0.01); h = smin(h, ball(o, A([0, -0.036, -0.078]), [0.021, 0.0105, 0.03]), 0.01)       # lower jaw and chin
    h = smin(h, ball(q, A([0.0195, -0.0205, -0.0955]), [0.0245, 0.0185, 0.0225]), 0.01)                          # whisker pads, full
    h = smin(h, rope(q, (0.0365, 0.033, -0.04, 0.0095), (0.0325, 0.0325, -0.066, 0.005), (0.022, 0.019, -0.084, 0.005)), 0.01); h = smin(h, rope(q, (0.05, 0.003, -0.03, 0.01), (0.036, 0.004, -0.075, 0.007)), 0.014)       # brow, cheekbone
    e = A(O_EYE); h = smax(h, -ball(q, e + [0.005, 0, -0.0055], [0.009, 0.0075, 0.0105]), 0.004); h = smin(h, lids(q, O_EYE, O_R + 0.0005, 0.0058, 0.06, 20.0), 0.002)
    s = step(-0.05, -0.066, oz); h += 0.0007 * bump(oy, mouth(oz), 0.002) * s; h += groove(o, (0, -0.02, -0.13), (0, -0.031, -0.118), 0.003, 0.0014)
    return smin(h, ball(o, A([0, -0.0085, -0.1165]), [0.018, 0.013, 0.0095]), 0.006)
def otter_(p):
    m = mirror(p); x, y, z = p.T
    d = sweep(p, [(0.33, 0.124, 0.069, 0.067), (0.23, 0.155, 0.091, 0.094), (0.1, 0.172, 0.092, 0.102), (-0.04, 0.16, 0.084, 0.093), (-0.15, 0.159, 0.083, 0.092), (-0.23, 0.191, 0.078, 0.085), (-0.31, 0.238, 0.0725, 0.076), (-0.37, 0.277, 0.066, 0.064)], 30)
    d = smin(d, ball(spin(m, A([0.062, 0.135, -0.155]), x=0.3), A([0.062, 0.135, -0.155]), [0.034, 0.066, 0.048]), 0.02); d = smin(d, ball(spin(m, A([0.064, 0.125, 0.205]), x=-0.4), A([0.064, 0.125, 0.205]), [0.041, 0.075, 0.066]), 0.024); d = smin(d, chain(p, OTTER_F), 0.018); d = smin(d, chain(p, OTTER_H), 0.02)
    d = smin(d, rope(m, (0.084, 0.085, 0.19, 0.03), (0.084, 0.045, 0.24, 0.016)), 0.014); d = smin(d, rope(m, (0.085, 0.07, 0.165, 0.026), (0.086, 0.035, 0.195, 0.022)), 0.012); d += groove(m, (0.1, 0.19, 0.12), (0.11, 0.08, 0.125), 0.02, 0.006) + groove(m, (0.09, 0.2, -0.1), (0.1, 0.08, -0.105), 0.018, 0.005)        # heel; hollows before the haunch and behind the shoulder
    for fx, fz, w in FEET:                                                                                       # five toes with skin between
        d = smin(d, ball(m, A([fx, 0.012, fz]), [w * 0.95, 0.0115, 0.031]), 0.01); web = ball(m, A([fx, 0.0065, fz - 0.029]), [w * 1.05, 0.005, 0.02]); f = web
        for k in (-2, -1, 0, 1, 2): c = 0.0022 * k * k; f = np.minimum(f, rope(m, (fx + k * w * 0.27, 0.013, fz - 0.012, 0.0062), (fx + k * w * 0.4, 0.0095, fz - 0.034 + c, 0.0057), (fx + k * w * 0.47, 0.0058, fz - 0.05 + c, 0.0042)))
        d = smin(d, f, 0.003)
    d = smin(d, sweep(p, [(0.27, 0.122, 0.069, 0.065), (0.42, 0.083, 0.057, 0.05), (0.6, 0.048, 0.04, 0.033), (0.78, 0.028, 0.0215, 0.0175), (0.88, 0.02, 0.0075, 0.0075)]), 0.04)
    d += 0.0018 * np.maximum(bump(m[:, 1] - 0.25 * (z + 0.3), 0.19, 0.012), 0.8 * bump(m[:, 1] - 0.25 * (z + 0.3), 0.225, 0.012)) * step(-0.16, -0.2, z) * step(-0.33, -0.28, z) * step(0.3, -0.5, z)      # folds of the loose neck
    return smin(d, otter_head(p - OH), 0.022) + 0.0013 * smooth_noise(p, 16, 2) * step(0.03, 0.06, y) * step(-0.36, -0.3, z)
def otter_ear_(p): return ear(p - OH, (0.056, 0.02, 0.016), (0.0735, 0.041, 0.02), 0.0135, 0.0045, 0.5)
def otter_nose(p):
    """Broad and square, the nostrils opening to the sides."""
    q = mirror(p - OH - A(O_NOSE)); d = smin(ball(q, A([0, 0.0015, 0]), [0.0182, 0.0102, 0.0078]), ball(q, A([0, -0.0055, -0.0003]), [0.0105, 0.0088, 0.007]), 0.003); return smax(d, -ml(q, (0.0085, -0.0002, -0.0085), (0.0175, -0.0034, -0.004), 0.0031, 0.0019), 0.0014)

def otter_flow(p):
    y, z = p[:, 1], p[:, 2]; o = p - OH; d = np.tile([0.0, -0.1, 1.0], (len(p), 1)); d[:, 1] -= 0.5 * step(0.24, 0.17, y) + 0.22 * noise(p, 16, 5); to = lambda d, v, k: d + (A(v) - d) * np.clip(k, 0, 1)[:, None]
    d = to(d, [0, -0.6, 0.8], step(-0.2, -0.27, z)); d = to(d, [0, -1.0, 0.45], step(0.11, 0.05, y) * (z < 0.3)); d = to(d, [0, -0.18, 1.0], step(0.28, 0.36, z)); d = to(d, [0, 0.05, 1.0], step(0.02, -0.03, o[:, 2]) * (z < -0.3)); s = np.sign(p[:, 0]) * step(0.0, -0.02, o[:, 1]) * step(-0.33, -0.38, z); d[:, 0] += 0.4 * s; return d
def otter_clumps(V, N):
    """Wet fur: narrow points all lying one way, bright along their backs."""
    o = V - OH; hd = step(-0.36, -0.44, V[:, 2]); d = otter_flow(V); d = d - N * (d * N).sum(1)[:, None]; tl = np.linalg.norm(d, axis=1); d /= np.maximum(tl, 1e-6)[:, None]; k = 0.0; s = (0.0038 - 0.002 * hd)[:, None]
    V_ = V + 0.006 * np.stack([noise(V, 45, j) for j in (11, 12, 13)], 1)
    for i in range(-5, 6): q = V_ + d * s * i; k = k + noise(q, 190, 3) * (1 - hd) + noise(q, 300, 3) * hd
    k = np.clip(k / (k.std() + 1e-9), -2.2, 2.2); bare = np.maximum(np.maximum(step(0.02, 0.0145, far(o, O_NOSE)), step(0.0135, 0.0105, far(mirror(o), O_EYE))), step(0.022, 0.014, V[:, 1]) * (V[:, 2] < 0.3)); a = step(0.15, 0.6, tl) * (1 - bare) * (1 - 0.6 * step(-0.15, -0.24, V[:, 2]) * step(-0.25, 0.1, -0.4 * N[:, 2] - N[:, 1]))
    return a * k * (0.17 - 0.1 * hd), a * 0.0009 * k * (1 - 0.8 * hd)
def col_otter(p, n):
    y, z = p[:, 1], p[:, 2]; o = p - OH; q = mirror(o); ox, oy, oz = q.T; w = smooth_noise(p, 14, 3); w2 = smooth_noise(p, 34, 5); ny = n[:, 1]
    c = np.tile(rgb('#352b24'), (len(p), 1)); c = lay(c, '#241c17', step(0.1, 0.95, ny + 0.05 * w) * 0.85); c = lay(c, '#54443a', step(0.1, -0.75, ny + 0.06 * w2) * (z < 0.32) * 0.75); c = lay(c, '#4b3b30', bump(y + 0.02 * w, 0.14, 0.035) * (0.3 + 0.08 * w)); c = lay(c, '#2b211c', step(0.35, 0.75, z) * 0.6)
    sky = bump(ny, 0.72 + 0.05 * w, 0.24) * (0.85 + 0.15 * step(-0.5, 0.5, w2)) * step(0.7, 0.5, z); c = lay(c, '#77706c', sky * (0.16 + 0.12 * bump(z, 0.2, 0.09)))          # wet: the sky on its back, brightest over the haunch and the shoulder
    front = n[:, 2] * -0.4 + -ny; th = step(-0.17, -0.3, z + 0.02 * w) * step(-0.2, 0.75, front + 0.07 * w2 + 0.05 * w); c = lay(c, '#bbb1a4', th * 0.88)
    hd = step(-0.33, -0.39, z); c = lay(c, '#b5a999', hd * step(0.006, -0.036, oy + 0.003 * w2 + 0.002 * w + 0.12 * np.clip(oz + 0.05, 0, 1)) * 0.85); c = lay(c, '#4d3b30', hd * bump(far(q, (0.03, 0.005, -0.085)), 0, 0.016) * 0.6); c = lay(c, '#6a5647', hd * bump(line(q, (0.036, 0.0335, -0.066), (0.046, 0.025, -0.052))[0], 0, 0.005) * 0.25)
    c = lay(c, '#31261f', hd * step(0.0, 0.024, oy + 0.004 * w2) * 0.65)
    pad = far(q, (0.02, -0.0175, -0.1)); c = lay(c, '#8d7f70', hd * step(0.026, 0.014, pad) * step(-0.01, -0.022, oy) * 0.4); c = lay(c, '#9b8c7a', hd * bump(np.hypot(oy - 0.0215, (oz + 0.0665) * 0.8), 0.0165, 0.005) * step(0.02, 0.03, ox) * 0.12)
    for i in range(3):
        for j in range(4): c = lay(c, '#352820', bump(far(q, (0.026 + 0.0035 * j + 0.001 * i, -0.0135 - 0.0055 * i, -0.112 + 0.0068 * j)) * step(0, 1, pad * 0 + 1), 0, 0.0013) * 0.7)        # where the whiskers root
    c = lay(c, '#2c211b', step(0.05, 0.02, y) * (z < 0.32) * 0.65); c = lay(c, '#4a3a30', step(0.0135, 0.0095, y) * (z < 0.32) * 0.4)
    e = q - A(O_EYE); r = np.hypot((e[:, 1] - 0.18 * e[:, 2]) * 1.35, e[:, 2]); c = lay(c, '#0f0a08', step(0.0106, 0.0078, r) * step(0.02, 0.026, q[:, 0]) * 0.93); c = lay(c, '#120d0b', step(0.0185, 0.0145, np.hypot(np.hypot(ox * 0.8, oy + 0.0085), oz + 0.1255)) * 0.92)
    s = step(-0.05, -0.066, oz); c = lay(c, '#1f1511', hd * bump(oy, mouth(oz), 0.0015) * s * 0.2); return patchy(p, c, 18, 0.03)
def col_otter_ear(p, n): return lay(np.tile(rgb('#30261f'), (len(p), 1)), '#7a6a5a', step(0.0, -0.5, n[:, 2]) * 0.6)
def coat_otter(V, N):
    z = V[:, 2]; o = V - OH; L = np.full(len(V), 0.029); L += 0.004 * step(-0.18, -0.26, z) * step(-0.36, -0.3, z); hd = step(-0.32, -0.4, z); L *= 1 - 0.5 * hd; L *= 1 - 0.35 * step(0.09, 0.05, V[:, 1]) * (z < 0.3); L *= 1 - 0.3 * step(0.7, 0.88, z)
    bare = np.maximum(np.maximum(step(0.02, 0.015, far(mirror(o), O_EYE)), hd * step(-0.035, -0.07, o[:, 2])), step(0.026, 0.017, V[:, 1]) * (z < 0.3)); pale = step(-0.15, -0.24, z) * step(-0.25, 0.1, -0.4 * N[:, 2] - N[:, 1]); return L, 1 - np.maximum(bare, pale)       # the throat is sleek: painted, no locks
def otter_points(P, N, r):
    """Wet guard hairs drawn into points: over the back and the haunch a few stand up in thin spikes, on the head they lie fine and close."""
    hd = step(-0.3, -0.36, P[:, 2]); s = (r.random(len(P)) < 0.34) * step(0.1, 0.6, N[:, 1]) * step(-0.3, -0.2, P[:, 2]) * step(0.5, 0.36, P[:, 2]); return 1 + 0.25 * s, (0.8 - 0.25 * s) * (1 - 0.3 * hd), s * r.uniform(0.1, 0.38, len(P))
OTTER = dict(points=otter_points, pull=0.025, ears=(0.005, 150), earlift=0.02, face=lambda V: np.maximum(1.5 * step(-0.34, -0.43, V[:, 2]), 0.5 * step(0.035, 0.02, V[:, 1]) * (V[:, 2] < 0.3)), scale=0.3, coat=coat_otter, locks=2330, even=(0.85, 1.2), tidy=2e-4, wide=(0.26, 0.0055), lift=0.05, vary=0.09, curl=1.55, flow=otter_flow, clumps=otter_clumps, settle=0.0004, carve=((0.008, 0.6), (0.022, 0.5)), grain=((260, 40, 260), (260, 260, 40)),
    close=(lambda n, V: (V[:, 2] < -0.41) if n == 'body' else np.zeros(len(V), bool), 1.9),
    finer=(([0, 0.05, 0.07, 0.12], [1.7, 1.7, 1.2, 1.2]), ([0.0, 0.03, 0.05, 0.24, 0.27], [1.7, 1.7, 1.0, 1.0, 1.7]), ([-0.44, -0.37, 0.25, 0.4], [2.2, 1.0, 1.0, 0.8])), parts=[
        ('body', otter_, ((-0.1467, -0.0113, -0.5321), (0.1451, 0.3808, 0.9117)), 0.0029, col_otter, 4700, 0.008), ('ear', otter_ear_, ((-0.09, 0.29, -0.4), (0.09, 0.35, -0.34)), 0.0012, col_otter_ear, 180, 0.004),
        ('eye', eyes(OH + A(O_EYE), O_R), at(OH + A([0, 0.0205, -0.0665]), 0.046, 0.011, 0.011), 0.0008, '#0a0706', 120, 0.002, 'head'), ('nose', otter_nose, at(OH + A(O_NOSE), 0.023, 0.018, 0.0125), 0.0008, '#0a0706', 160, 0.002, 'head')])
