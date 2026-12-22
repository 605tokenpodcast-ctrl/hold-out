from sculpt import *; import figure as f
from figure import *
import figure
HY = f.HY
def rgb(h): return A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
def lay(c, h, k): return c + (rgb(h) - c) * np.clip(k, 0, 1)[:, None]
EYE = A([0.0315, 0.1, -0.0735]); ER = 0.0122
def face2(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; ax = np.abs(x); m = np.stack([ax, y, z], 1); B, S, L_ = ball, smin, limb
    d = B(o, A([0, 0.13, 0.018]), [0.0765, 0.1, 0.096]); d = S(d, B(o, A([0, 0.064, -0.028]), [0.0565, 0.076, 0.058]), 0.035)
    d = S(d, B(o, A([0, 0.007, -0.064]), [0.021, 0.0165, 0.017]), 0.026); d = S(d, L_(m, A([0.056, 0.044, 0.01]), A([0.024, 0.002, -0.05]), 0.0135, 0.012), 0.028)
    d = S(d, B(m, A([0.044, 0.074, -0.059]), [0.019, 0.013, 0.016]), 0.022)                                           # cheekbones
    d += 0.0035 * bump(ax, 0.047, 0.013) * bump(y, 0.045, 0.016) * (z < -0.01)                                        # hollow below them
    d = S(d, L_(m, A([0.009, 0.1225, -0.0835]), A([0.044, 0.122, -0.0655]), 0.0078, 0.0075), 0.013)                   # brow
    d = smax(d, -B(m, A([0.031, 0.1015, -0.0945]), [0.0165, 0.0105, 0.0125]), 0.011)
    lids = B(m, EYE, ER + 0.0022); d = S(d, lids, 0.0035)
    ex, ey = (m[:, 0] - EYE[0]) / 0.0142, y - EYE[1] + 0.0004 - 0.05 * (m[:, 0] - EYE[0]); arch = np.clip(1 - ex * ex, 0, 1); slit = np.maximum(ey - 0.0058 * arch ** 0.75, -ey - 0.0042 * arch) + 0.004 * np.clip(np.abs(ex) - 1, 0, 9)
    d = smax(d, -np.maximum(slit, z + 0.066), 0.0011); d = np.where(slit < 0.001, np.maximum(d, -(np.linalg.norm(m - EYE, axis=1) - ER + 0.0007)), d)
    d += 0.0013 * bump(ey - 0.0058 * arch, 0.0036, 0.0011) * (np.abs(ex) < 1.15) * (z < -0.05) + 0.0009 * bump(-ey - 0.0042 * arch, 0.0062, 0.0016) * (np.abs(ex) < 1.1) * (z < -0.05)   # lid folds
    bridge = S(L_(o, A([0, 0.111, -0.0845]), A([0, 0.0755, -0.1035]), 0.0068, 0.0082), B(o, A([0, 0.069, -0.1055]), [0.0098, 0.0088, 0.0098]), 0.008)
    wing = B(m, A([0.0118, 0.0655, -0.0945]), [0.0066, 0.0062, 0.0092]); nose = S(bridge, wing, 0.0055); nose = smax(nose, -B(m, A([0.0062, 0.0597, -0.0985]), [0.0036, 0.004, 0.0052]), 0.002); d = S(d, nose, 0.0095)
    d += 0.0014 * bump(np.hypot(ax - 0.0115, (y - 0.066)), 0.0085, 0.0018) * (z < -0.082) * step(0.0135, 0.0165, ax)
    d = S(d, B(o, A([0, 0.041, -0.079]), [0.0215, 0.013, 0.0115]), 0.013); d += 0.0012 * bump(x, 0, 0.0028) * bump(y, 0.0535, 0.005) * (z < -0.07)
    q = np.stack([x, y, z - 0.34 * ax], 1); up = L_(q, A([-0.016, 0.0437, -0.0895]), A([0.016, 0.0437, -0.0895]), 0.0031, 0.0031); lo = L_(q, A([-0.0125, 0.0368, -0.0893]), A([0.0125, 0.0368, -0.0893]), 0.0042, 0.0042); d = S(d, S(up, lo, 0.0012), 0.0032)
    d += 0.0016 * bump(y, 0.0405 + 0.0012 * np.cos(x * 260), 0.0011) * step(0.026, 0.021, ax) * (z < -0.06)
    d += 0.0021 * bump(ax, 0.0285 + (0.066 - y) * 0.35, 0.004) * bump(y, 0.052, 0.014) * (z < 0)
    for k, yy in enumerate((0.146, 0.152)): d += 0.0006 * bump(y, yy + 0.002 * np.sin(x * 90 + k), 0.0011) * step(0.05, 0.035, ax) * (z < 0)
    d += 0.0006 * bump(np.abs(y - 0.099 - (ax - 0.05) * 0.25), 0.0035, 0.0009) * bump(ax, 0.056, 0.007) * (z < 0)       # crow's feet
    e0 = A([0.0805, 0.088, 0.016]); em = spin(m, e0, x=-0.18, y=0.42); ear = smax(B(em, e0, [0.0075, 0.031, 0.0185]), -B(em, e0 + [0.006, 0.003, -0.002], [0.0055, 0.0215, 0.0115]), 0.004); ear = S(ear, L_(em, e0 + [0.0035, -0.012, 0.004], e0 + [0.0035, 0.012, 0.006], 0.0024, 0.0024), 0.003); d = S(d, ear, 0.006)
    d = S(d, L_(o, A([0, -0.13, 0.03]), A([0, 0.03, 0.018]), 0.054, 0.052), 0.03)                                      # neck
    d = S(d, L_(m, A([0.045, 0.045, 0.03]), A([0.014, -0.115, -0.022]), 0.012, 0.009), 0.014)
    return d + 0.00022 * noise(p, 420) + 0.0003 * noise(p, 170)
def beard_mask(p):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; ax = np.abs(x); edge = 0.049 + 0.055 * step(0.036, 0.068, ax); k = step(edge + 0.006, edge - 0.006, y + 0.004 * noise(p, 90)) * step(0.012, 0.0, z) * step(-0.055, -0.03, y)
    tash = step(0.058, 0.0545, y - ax * 0.05) * step(0.0465, 0.0485, y) * step(0.029, 0.024, ax) * (z < -0.06); lips = (np.abs(y - 0.0405) < 0.0085) & (ax < 0.0205) & (z < -0.07); return np.maximum(k * ~lips, tash)
def side_mask(p): o = p - A([0, HY, 0.0]); x, y, z = o.T; back = step(0.012, 0.03, z) * step(-0.01, 0.01, y) * step(0.165, 0.15, y); ear = np.linalg.norm(np.stack([np.abs(x), y, z], 1) - [0.083, 0.088, 0.016], axis=1) < 0.036; burn = step(0.004, 0.0, z) * step(0.045, 0.06, np.abs(x)) * step(0.075, 0.09, y) * (z > -0.02); return np.maximum(back * ~ear, burn * ~ear)
def col_face(p, n):
    o = p - A([0, HY, 0.0]); x, y, z = o.T; ax = np.abs(x); m = np.stack([ax, y, z], 1); fr = z < -0.02; c = np.tile(rgb('#c08c6c'), (len(p), 1)); c = lay(c, '#cc9b7a', step(0.12, 0.15, y) * 0.6)
    red = np.maximum.reduce([0.75 * bump(np.linalg.norm(m - A([0.044, 0.07, -0.07]), axis=1), 0, 0.022), 0.85 * bump(np.linalg.norm(o - A([0, 0.07, -0.108]), axis=1), 0, 0.014), 0.8 * (ax > 0.078)]); c = lay(c, '#b4573f', red * 0.62)
    eye = np.hypot((ax - EYE[0]) / 0.021, (y - EYE[1]) / 0.0145); c = lay(c, '#8d5a45', fr * step(1.35, 0.7, eye) * 0.6); c = lay(c, '#5a3024', fr * bump(eye, 0.62, 0.12) * (np.abs(ax - EYE[0]) < 0.0155) * 0.5)
    lip = np.maximum(step(0.0175, 0.0145, ax) * step(0.0085, 0.0062, np.abs(y - 0.0402)), 0) * (z < -0.076); c = lay(c, '#a2554a', lip * 0.85); c = lay(c, '#4a231d', lip * bump(y, 0.0405 + 0.0012 * np.cos(x * 260), 0.0012) * 0.9); c = lay(c, '#3a1c16', step(0.0052, 0.003, np.linalg.norm(m - A([0.0062, 0.0597, -0.0995]), axis=1)))
    c = c * (1 + 0.07 * noise(p, 60) + 0.07 * noise(p, 210))[:, None]; c = lay(c, '#9a5f42', (noise(p, 260) > 0.62) * bump(np.abs(y - 0.075), 0, 0.025) * fr * 0.28)
    c = lay(c, '#3a271b', beard_mask(p) * 0.82); c = lay(c, '#36251a', side_mask(p) * 0.9); brow = step(0.0032, 0.0018, np.abs(y - 0.1255 - 0.004 * np.sin((ax - 0.012) / 0.034 * 2.6)) - 0.0012) * step(0.011, 0.014, ax) * step(0.048, 0.044, ax) * (z < -0.05)
    return np.clip(lay(c, '#3b281c', brow * 0.8), 0, 1)
K = 2 * np.pi
def hat2(p):
    o = p - A([0, HY, 0.0]); q = spin(o, A([0, 0.16, 0.012]), x=-0.13); a = np.arctan2(q[:, 0], -(q[:, 2] - 0.012)); y = q[:, 1]
    d = np.maximum(ball(q, A([0, 0.155, 0.014]), [0.0955, 0.116, 0.112]), 0.135 - y) + 0.003 * folds(y * 105, noise(p, 14) * 2.4) * bump(y, 0.236, 0.03) + 0.0025 * smooth_noise(p, 24)
    n = np.round(52 * np.clip(1 - 0.0 * y, 0, 1)); fade = step(0.267, 0.25, y); col = a / K * 52; row = y / 0.0052; return d - 0.0013 * fade * np.abs(np.sin(np.pi * col)) ** 0.7 * (0.55 + 0.45 * np.abs(np.sin(np.pi * (row + 0.5 * np.abs(((col % 1) - 0.5) * 2)))))
def band2(p):
    o = p - A([0, HY, 0.0]); q = spin(o, A([0, 0.16, 0.012]), x=-0.13); a = np.arctan2(q[:, 0], -(q[:, 2] - 0.012)); r = np.hypot(q[:, 0] / 0.0955, (q[:, 2] - 0.013) / 0.112); y = q[:, 1]
    d = smax(np.abs((r - 1) * 0.1 - 0.0034) - 0.0068, np.abs(y - 0.153 - 0.0025 * noise(p, 14)) - 0.031, 0.008) + 0.001 * smooth_noise(p, 30); return d - 0.0021 * np.abs(np.sin(np.pi * a / K * 74)) ** 0.8 * (0.75 + 0.25 * np.abs(np.sin(np.pi * y / 0.005)))
def weave(p, s, k): return k * np.sin(p[:, 1] * K / s) * np.sin((p[:, 0] + p[:, 2]) * K / s)
def pack2(p):
    x, y, z = p.T; d = pack(p); fr = z > PZ + 0.09
    st = bump(np.maximum(np.abs(x) - 0.092, np.abs(y - 1.13) - 0.074), 0, 0.0018) * fr; d += 0.0016 * st * (0.4 + 0.6 * (np.sin((x + y) * 700) > 0)); d += 0.0045 * bump(np.maximum(np.abs(x) - 0.104, np.abs(y - 1.196) - 0.024), 0.002, 0.003) * fr
    return d + 0.002 * smooth_noise(p, 24, 5) + weave(p, 0.0042, 0.00025)
def boot2(p):
    d = boot(p); return d + 0.0007 * noise(p, 75) + 0.0005 * noise(p, 190)
def bedroll2(p):
    q = p - A([0, 1.558, PZ]); rr = np.hypot(q[:, 1], q[:, 2]); a = np.arctan2(q[:, 1], q[:, 2]); ax = np.abs(q[:, 0])
    d = rr - 0.071 - 0.003 * np.cos(ax * 60) + 0.008 * bump(ax, 0.105, 0.016) + 0.003 * smooth_noise(p, 16) + 0.0028 * folds(ax * 95, noise(p, 14) * 2) * bump(ax, 0.105, 0.05)
    s = np.abs(((rr / 0.0165 - a / (2 * np.pi)) % 1) - 0.5) * 0.0165; end = ax - 0.21 + 0.007 * bump(s, 0, 0.0022) * step(0.004, 0.012, rr); return smax(d, end, 0.007)
