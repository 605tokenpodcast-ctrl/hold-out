"""What lies and stands about the woods, as solids and their colours, in game space (metres, y up): loose stones, a cushion of moss,
mushrooms, a tree long dead and the stump of one felled. See PARTS at the foot."""
from camp_forms import *
def bed(p, s=1.0): return p * A(1, 0, 1) * s
def peak(q, i): return q[np.arange(len(q)), i]
# ---- loose stones --------------------------------------------------------------------------------------------------------------------
_r = np.random.default_rng(31); STONES = []
for k, size in enumerate((0.17, 0.125, 0.105, 0.075, 0.06, 0.05, 0.04)):
    a = k * 2.4 + _r.normal(0, 0.3); d = 0.14 + 0.36 * np.sqrt(k / 7) + _r.uniform(-0.05, 0.05); STONES.append((A(np.cos(a) * d, size * 0.3, np.sin(a) * d), A(size * _r.uniform(1.0, 1.3), size * _r.uniform(0.6, 0.8), size), _r.uniform(0, 6), boulder(300 + k)))
def stones_(p):
    out, who = np.full(len(p), 9.0), np.zeros(len(p), int)
    for i, (c, s, a, f) in enumerate(STONES):
        q = p - c; l = np.sqrt((q ** 2).sum(1)); d = l - s.max() * 1.1; near = d < 0.04
        if near.any(): d[near] = f(turn(q[near], a) / s) * s.min()
        who = np.where(d < out, i, who); out = np.minimum(out, d)
    return out, who
def stones(p): return stones_(p)[0] + 0.004 * fbm(p, 22) + 0.0012 * noise(p, 120)
TINT = [rgb(c) for c in ('#8b867c', '#77726a', '#a09788', '#6a6a69', '#93806e', '#7f8078', '#a39d92')]
def col_stones(p, n):
    who = stones_(p)[1]; c = A(TINT)[who] * (1 + 0.22 * fbm(p, 16, 4, 2))[:, None]; band = step(0.55, 0.8, np.sin((p @ A(0.5, 1, 0.3)) * 150 + 3 * fbm(p, 9) + who)) * np.isin(who, [1, 4]); c = mix(c, rgb('#c9c2b3'), 0.35 * band); c = mix(c, rgb('#3e3c38'), 0.5 * step(0.3, 0.6, noise(p, 130, 9)))
    c = mix(c, rgb('#a8ad8e'), 0.75 * step(0.35, 0.5, noise(p, 26, 5)) * step(0.1, 0.6, n[:, 1]) * np.isin(who, [0, 2])); c = mix(c, rgb('#58602c'), 0.5 * step(0.25, 0.5, fbm(p, 13, 3, 7)) * step(0.2, 0.8, n[:, 1]) * (who < 2)); return mix(c, rgb('#3b3226'), 0.6 * step(0.035, 0.0, p[:, 1]))
# ---- moss ----------------------------------------------------------------------------------------------------------------------------
_m = np.random.default_rng(5); LUMPS = [(A(np.cos(k * 2.4) * d, 0, np.sin(k * 2.4) * d), 0.26 - 0.13 * (k / 15) + _m.uniform(-0.03, 0.03), 0.16 - 0.08 * k / 15 + _m.uniform(-0.02, 0.03)) for k in range(16) for d in [0.5 * np.sqrt(k / 16)]]
def mossbed(p):
    h = np.zeros(len(p))
    for c, r, y in LUMPS: q = ((p[:, 0] - c[0]) ** 2 + (p[:, 2] - c[2]) ** 2) / r ** 2; h = np.maximum(h, y * np.sqrt(np.clip(1 - q, 0, 1))) + 0.18 * y * np.exp(-q * 3)
    return h
def moss(p): h = mossbed(p); return (p[:, 1] - h * 0.8 + 0.06 * step(0.03, 0.0, h) - 0.012 * fbm(bed(p), 13) * step(0, 0.04, h) - 0.003 * noise(bed(p), 60)) * 0.6
def col_moss(p, n): k = np.clip(0.5 + 0.55 * fbm(p, 9, 3) + 0.4 * noise(p, 95), 0, 1); c = mix(rgb('#353c1a'), rgb('#6f7436'), k); c = mix(c, rgb('#948f50'), 0.6 * step(0.45, 0.75, noise(p, 210, 3)) * step(0.3, 0.8, n[:, 1])); return mix(c, rgb('#5c4a2a'), 0.55 * step(0.3, 0.55, fbm(p, 5, 3, 6)))
# ---- mushrooms: brown-capped boletes, old ones flat and young ones round -------------------------------------------------------------
CAPS = [(A(0.0, 0, 0.02), 0.175, 0.098, 0.05, 0.10), (A(0.17, 0, 0.09), 0.115, 0.067, 0.045, -0.2), (A(-0.13, 0, 0.15), 0.085, 0.052, 0.042, 0.25), (A(-0.2, 0, -0.1), 0.14, 0.082, 0.045, -0.12), (A(0.12, 0, -0.17), 0.06, 0.038, 0.034, 0.1)]
def caps(p):
    cap, stem, who = np.full(len(p), 9.0), np.full(len(p), 9.0), np.zeros(len(p), int)
    for i, (c, h, r, t, lean) in enumerate(CAPS):
        q = p - c; q = q - np.stack([lean * np.clip(q[:, 1], 0, 1) ** 1.3, 0 * lean * q[:, 1], 0.5 * lean * np.clip(q[:, 1], 0, 1)], 1); d = np.hypot(q[:, 0], q[:, 2]); u = d / r; y = q[:, 1] - h; top = t * np.sqrt(np.clip(1 - u ** 2.4, 0, 1)); under = -0.012 + 0.018 * np.clip(1 - u, 0, 1) - 0.006 * step(0.7, 1, u); s = smax(np.maximum(y - top, under - y) * 0.7, d - r * (1 + 0.02 * np.sin(np.arctan2(q[:, 2], q[:, 0]) * 3 + i)), 0.006)
        f = np.clip(q[:, 1] / h, -0.2, 1); k = np.maximum(d - r * (0.36 - 0.13 * f + 0.1 * bump(f, 0.12, 0.2)), np.maximum(-0.02 - q[:, 1], y)); who = np.where(np.minimum(s, k) < np.minimum(cap, stem), i, who); cap, stem = np.minimum(cap, s), np.minimum(stem, k)
    return cap, stem, who
def shrooms(p): c, s, _ = caps(p); return smin(c, s, 0.004) + 0.0008 * noise(p, 110)
def col_shrooms(p, n):
    c, s, who = caps(p); top = A([rgb('#7c421c'), rgb('#a05a26'), rgb('#8a4a20'), rgb('#6b3a1c'), rgb('#ad6a31')])[who] * (1 + 0.16 * fbm(p, 30))[:, None]; top = mix(top, rgb('#d6a566'), 0.5 * step(0.35, -0.1, n[:, 1])); under = rgb('#d8c178') * (0.86 + 0.14 * noise(p, 420))[:, None]; stalk = mix(rgb('#e3d6bb'), rgb('#9c7f57'), 0.6 * step(0.1, 0.5, noise(p * A(1, 0.35, 1), 160))); k = np.where((n[:, 1] < -0.35)[:, None], under, top); out = np.where((c < s)[:, None], k, stalk); return mix(out, rgb('#4a3622'), 0.6 * step(0.02, 0.0, p[:, 1]))
# ---- wood ----------------------------------------------------------------------------------------------------------------------------
PLATE = Cells((-1.2, -0.4, -1.2), (1.2, 7, 1.2), (0.034, 0.1, 0.034), 12, 0.42)
BARK = Cells((-0.7, -0.3, -0.7), (0.7, 0.6, 0.7), (0.017, 0.06, 0.017), 13, 0.42)
def around(p, R): a = np.arctan2(p[:, 2], p[:, 0]); return np.stack([np.cos(a) * R, p[:, 1], np.sin(a) * R], 1), a
def plates(p, R): return PLATE(around(p, R)[0] + 0.012 * fbm(p, 12)[:, None])
def flare(a, y, n, seed, out, high): k = (a + seed) / 6.2832 * n; return out * np.clip(1 - y / high, 0, 1.4) ** 3 * np.sin(np.pi * (k % 1)) ** 1.6 * (0.65 + 0.35 * np.sin(np.floor(k) * 7 + seed))
def bent(p): y = p[:, 1]; return p - np.stack([0.05 * np.sin(y * 0.7), 0 * y, 0.06 * np.sin(y * 0.5 + 1) - 0.05], 1)
_s = np.random.default_rng(14); STUBS = []
for k in range(17): y = 1.3 + k * 0.29 + _s.normal(0, 0.06); a = k * 2.4 + _s.normal(0, 0.3); l = _s.uniform(0.12, 0.95) * (1 - 0.35 * y / 6.4); q = A(np.sin(a), 0, np.cos(a)); STUBS.append((A(0, y, 0), A(0, y - 0.05 * l, 0) + q * (l * 0.55 + 0.1), A(0, y - 0.22 * l + _s.uniform(0, 0.18), 0) + q * (l + 0.1), 0.027 * _s.uniform(0.75, 1.2)))
SHELF = [(1.15, 0.6, 0.1), (1.42, 0.9, 0.07), (0.86, 0.35, 0.085), (2.7, 3.7, 0.075)]
def snagr(y): return 0.17 * np.clip(1 - y / 9.5, 0, 1) ** 0.9 + 0.012
def snag_(p):
    q = bent(p); y = q[:, 1]; R = snagr(y); w, a = around(q, R); d = np.hypot(q[:, 0], q[:, 2]); bark = step(-0.05, 0.1, fbm(w, 2.6, 3, 3) + 0.4 * step(1.2, 0.2, y) - 0.25 * step(2.2, 4.5, y)); body = d - R - flare(a, y, 5, 1.0, 0.24, 0.6) - 0.012 * np.sin(a * 3 + y)
    e = plates(q, R)[0]; body = body - bark * (0.016 * (1 - np.exp(-e * 4))) + 0.0045 * noise(w * A(1, 0.05, 1), 90) + 0.005 * step(0.55, 0.8, noise(w * A(1, 0.07, 1), 34, 2)) * (1 - bark)
    top = 6.25 + 0.3 * np.sin(a + 0.8) + 0.22 * noise(w * A(1, 0, 1), 46) + 0.12 * noise(w * A(1, 0, 1), 110); body = np.maximum(body * 0.75, (y - top) * 0.22); hole = oval(q, (0.02, 3.35, 0.15), (0.042, 0.055, 0.12)); body = smax(body, -hole, 0.01); lim = np.full(len(p), 9.0)
    for s, m, t, r in STUBS: c = np.linalg.norm(q - m, axis=1) < np.linalg.norm(t - s) + 0.15; v = q[c]; lim[c] = np.minimum(lim[c], np.minimum(rod(v, s, m, r * 1.25, r * 0.85), rod(v, m, t, r * 0.85, r * 0.3)) + 0.0018 * noise(v, 120))
    f = np.full(len(p), 9.0)
    for h, t, r in SHELF: c = A(np.sin(t) * snagr(h), h, np.cos(t) * snagr(h)); v = q - c; u = np.hypot(v[:, 0], v[:, 2]) / r; f = np.minimum(f, np.maximum(np.maximum(v[:, 1] - 0.045 * np.sqrt(np.clip(1.02 - u * u, 0, 1)) - 0.003 * np.sin(u * 22), -v[:, 1] - 0.008), (u - 1) * r) * 0.75)
    return np.minimum(smin(body, lim, 0.03), f), f, bark, e, w, a, y, lim
def snag(p): return snag_(p)[0]
def col_snag(p, n):
    d, f, bark, e, w, a, y, lim = snag_(p); grain = noise(w * A(1, 0.05, 1), 90); wood = mix(rgb('#857d72'), rgb('#5f574e'), step(-0.5, 0.6, grain + 0.5 * fbm(w, 5))); wood = mix(wood, rgb('#8d6b48'), 0.45 * step(0.1, 0.5, fbm(w * A(1, 0.3, 1), 6, 3, 8))); wood = mix(wood, rgb('#2f2a26'), 0.8 * step(0.55, 0.8, noise(w * A(1, 0.07, 1), 34, 2)))
    b_ = mix(rgb('#3a312b'), rgb('#6f645b'), step(0.03, 0.4, e) * (0.7 + 0.3 * noise(p, 60))); b_ = mix(b_, rgb('#8f9a80'), 0.5 * step(0.3, 0.55, noise(w, 14, 6))); c = mix(wood, b_, bark); c = mix(c, rgb('#5c6a2a'), 0.75 * step(0.75, 0.05, y + 0.3 * fbm(p, 5)) * step(-0.1, 0.35, fbm(p, 8, 3, 3))); c = np.where((lim < d + 0.004)[:, None], mix(rgb('#8e867b'), rgb('#5f574e'), step(-0.4, 0.5, noise(p, 60))), c)
    c = mix(c, rgb('#b98c56'), 0.7 * step(5.75, 6.3, y) * step(0.0, 0.7, n[:, 1] + 0.4)); hole = oval(bent(p), (0.02, 3.35, 0.15), (0.05, 0.063, 0.13)) < 0; c = mix(c, rgb('#14100d'), 0.85 * hole)
    sh = mix(rgb('#6b4630'), rgb('#d9c8a4'), np.clip(step(0.5, -0.3, n[:, 1]) + 0.35 * step(0.3, 0.9, np.sin(e * 40 + p[:, 1] * 300)), 0, 1)); return np.where((f < d + 0.003)[:, None], sh, c)
def stump_(p):
    y = p[:, 1]; a = np.arctan2(p[:, 2], p[:, 0]); R = 0.2 + 0.03 * np.clip(1 - y / 0.4, 0, 1) + 0.008 * np.sin(3 * a + 1) + flare(a, y, 5, 0.4, 0.21, 0.42); d = np.hypot(p[:, 0], p[:, 2]); e = BARK(p + 0.01 * fbm(p, 14)[:, None])[0]; side = (d - R - 0.0065 * (1 - np.exp(-np.clip(e, 0, 1) * 4)) * step(0.4, 0.36, y)) * 0.7
    x = p[:, 0] * 0.8 + p[:, 2] * 0.6; cut = np.where(x > 0.035, 0.385 - 0.42 * (x - 0.035), 0.375 + 0.02 * noise(bed(p), 30)) + 0.0035 * np.sin(x * 160 + 3 * noise(bed(p), 14)) * (x > 0.03); fang = 0.05 * bump(x, 0.03, 0.012) * step(-0.2, 0.5, noise(bed(p), 45, 3)); crack = 0.05 * bump(np.sin(a * 1.5 + 0.4) * d, 0, 0.0035) * step(0.02, 0.06, d) * step(0.18, 0.14, d); return side, y - cut - fang + crack, d, e, a, x, R
def stump(p): s, t, *_ = stump_(p); return np.maximum(s, t * 0.8)
def col_stump(p, n):
    s, t, d, e, a, x, R = stump_(p); y = p[:, 1]; rr = d + 0.006 * np.sin(a * 2) + 0.003 * noise(p, 18); face = mix(rgb('#d9b27a'), rgb('#a9763f'), 0.75 * step(0.35, 0.95, 0.5 + 0.5 * np.sin(rr * 620 - 260 * rr * rr))); face = mix(face, rgb('#b06a34'), 0.5 * step(0.12, 0.05, rr)); face = mix(face, rgb('#ecd3a4'), 0.5 * step(0.155, 0.18, rr)); face = face * (0.92 + 0.12 * noise(p, 90))[:, None]; face = mix(face, rgb('#5a3c20'), 0.8 * bump(np.sin(a * 1.5 + 0.4) * d, 0, 0.005) * step(0.02, 0.06, d)); face = mix(face, rgb('#f0dcb4'), 0.4 * (x > 0.03) * step(0.2, 0.8, np.sin(x * 160)))
    bark = mix(rgb('#3a3028'), rgb('#75675a'), step(0.04, 0.42, e) * (0.75 + 0.3 * noise(p, 60))); bark = mix(bark, rgb('#56652a'), 0.8 * step(0.2, 0.02, y + 0.12 * fbm(p, 9)) * step(-0.2, 0.3, fbm(p, 10, 3, 2))); return np.where((t * 0.8 > s - 0.006)[:, None], face, bark)
# name: solid, box, step, colour, triangles, (x, y, size) on the picture in sixteenths, bake reach, shade reaches
PARTS = {
    'snag': (snag, (-1.05, -0.3, -1.05), (1.05, 6.85, 1.05), 0.0115, col_snag, 1500, (0, 0, 10), 0.03, (0.1, 0.03)),
    'stump': (stump, (-0.62, -0.18, -0.62), (0.62, 0.46, 0.62), 0.0062, col_stump, 640, (10, 0, 6), 0.035, (0.08, 0.02)),
    'stones': (stones, (-0.75, -0.09, -0.75), (0.75, 0.26, 0.75), 0.0055, col_stones, 330, (10, 6, 6), 0.02, (0.06, 0.02)),
    'shrooms': (shrooms, (-0.32, -0.02, -0.3), (0.32, 0.27, 0.32), 0.0026, col_shrooms, 760, (0, 10, 6), 0.008, (0.05, 0.015)),
    'moss': (moss, (-0.8, -0.03, -0.8), (0.8, 0.3, 0.8), 0.0052, col_moss, 320, (6, 10, 4), 0.03, (0.07, 0.02)),
}
