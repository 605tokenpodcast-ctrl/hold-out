from where import WORK, ART
from common import *
A = np.array; r = np.random.default_rng(11); H = 9.0
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
V, F, UV, C, N, at = [], [], [], [], [], 0; LOW, SHADE, main = [], [], 0
CELL = [(-0.5, 0.03), (0.5, 0.03), (-0.5, -0.97), (0.5, -0.97)]
def crown(y): f = y / H; return 2.15 * (1 - f) ** 0.82 + 0.15
def card(base, az, el, l, cell, roll=0.0, droop=0.5, tip=0.35, wide=1.0, na=2, nl=4, sag=0.24, tone=1.0, vmax=0.97, under=False):
    """A bough: out from the trunk, sagging under its weight and lifting again at the tip, its sides hanging a little."""
    global at, main
    out, sd = A([np.sin(az), 0, np.cos(az)]), A([np.cos(az), 0, -np.sin(az)]); p = base.copy(); rows = []
    for i in range(nl + 1):
        t = i / nl; e = el - droop * np.sin(t * np.pi * 0.8) + tip * t * t * 1.4; d = out * np.cos(e) + A([0, 1.0, 0]) * np.sin(e)
        if i: p = p + d * l / nl
        up = np.cross(d, sd); up *= np.sign(up[1]) or 1; s2 = sd * np.cos(roll) + up * np.sin(roll); u2 = up * np.cos(roll) - sd * np.sin(roll)
        rows.append((p, s2, u2, t))
    for p, s2, u2, t in rows:
        for j in range(na + 1):
            x = (j / na - 0.5) * 0.94; q = p + s2 * x * l * wide - u2 * sag * l * (2 * x) ** 2 * 0.5; V.append(q)
            cx, cy = CELL[cell]; UV.append([(cx + x * 1.0 + 1) / 2, (cy + t * vmax + 0.002 + 1) / 2])
            rad = np.hypot(q[0], q[2]) / crown(np.clip(q[1], 0, H)); k = np.clip(0.62 + 0.42 * rad ** 1.2, 0.55, 1.05) * tone * (0.82 + 0.22 * q[1] / H); C.append([k * 1.0, k, k * (1.02 - 0.05 * rad)])
            dome = unit(A([q[0] * 0.75, 0.55 + 0.75 * q[1] / H, q[2] * 0.75])); N.append(unit(dome * 0.62 + u2 * (np.sign(u2[1]) or 1) * 0.35))
    w = na + 1
    for i in range(nl):
        for j in range(na): a = at + i * w + j; F.append([a, a + 1, a + w + 1, a + w])
    if not under:                                                                # from further off: each upper card in two pieces, and every other one for shadows
        main += 1
        for i0, i1 in ((0, (nl + 1) // 2), ((nl + 1) // 2, nl)): (SHADE if main % 2 else LOW).append([at + i0 * w, at + i0 * w + na, at + i1 * w + na, at + i1 * w])
    at += (nl + 1) * w
y = 0.8; az = 0.0
while y < H * 0.955:
    f = y / H; n = 1; az += 2.39996 + r.normal(0, 0.25); l = crown(y) * r.uniform(0.78, 1.14) * (0.72 if y < 1.5 else 1); el = -0.14 + 0.6 * f ** 1.6 + r.normal(0, 0.07)
    base = A([np.sin(az) * 0.05, y, np.cos(az) * 0.05]); tone = r.uniform(0.86, 1.12); c = int(r.integers(0, 2)) if l > 0.6 else 3
    card(base, az, el, l, c, r.normal(0, 0.12), droop=0.55 * (1 - f) + 0.12, tip=0.26, tone=tone, nl=4 if l > 0.7 else 3)
    if l > 0.55:                                                                 # shoots under and over it give the bough some depth
        card(base + A([0, -0.03, 0]), az + r.normal(0, 0.09), el - 0.13, l * r.uniform(0.74, 0.9), 2, r.uniform(0.75, 1.15) * r.choice([-1, 1]), droop=0.6 * (1 - f) + 0.1, tone=tone * 0.86, na=1, nl=3, wide=1.0, under=True)
    y += (0.052 + 0.055 * f) * r.uniform(0.7, 1.3) * 0.92
for k in range(7): fz = k / 6; card(A([0, H * (0.9 + 0.075 * fz), 0]), k * 2.4, 0.75 + 0.35 * fz, 0.5 - 0.24 * fz, 3, 0, 0.1, 0.2, nl=2)
for a in (0, 1.57): card(A([0, H * 0.93, 0]), a, 1.5, 0.82, 2, 0, 0, 0, wide=0.45, nl=2, sag=0, na=1)
V, F, UV, C, N = A(V), A(F), A(UV), A(C), A(N); leafs = len(F) * 2
# ---- The trunk: tapered, a little crooked, swelling into roots, with bark in the picture's own relief.
rows, sides = 22, 14; tv, tf, tu = [], [], []; ph = r.uniform(0, 6, 5); size = r.uniform(0.6, 1.0, 5)
for i in range(rows + 1):
    f = i / rows; y = -0.3 + (H * 0.95 + 0.3) * f ** 1.5; R0 = 0.15 * (1 - np.clip(y / (H * 0.97), 0, 1)) ** 0.85 + 0.006
    low = np.clip(1 - y / 0.95, 0, 1.3)
    for j in range(sides + 1):
        a = j / sides * 2 * np.pi; q = (a + 0.4) / (2 * np.pi) * 5; k = int(np.floor(q)) % 5; ridge = np.sin(np.pi * (q % 1)) ** 1.5 * size[k]; lump = 1 + 0.05 * np.sin(3 * a + y * 2.1) + 0.03 * np.sin(5 * a - y * 3.7)
        rr = R0 * lump + low ** 4.5 * 0.26 * ridge + low * 0.02; off = A([0.02 * np.sin(y * 0.9), 0, 0.02 * np.cos(y * 1.2) - 0.02]) * min(1, max(0, y) / 2); tv.append(A([np.sin(a) * rr, y, np.cos(a) * rr]) + off); tu.append([j / sides, y / 1.15])
for i in range(rows):
    for j in range(sides): a = i * (sides + 1) + j; tf.append([a, a + 1, a + sides + 2, a + sides + 1])
tl = []; ri = [0, 3, 5, 7, 10, 14, 18, rows]; ci = [0, 2, 4, 6, 8, 10, 12, sides]
for i, i2 in zip(ri, ri[1:]):
    for j, j2 in zip(ci, ci[1:]): p, q = i * (sides + 1), i2 * (sides + 1); tl.append([p + j, p + j2, q + j2, q + j])
tv, tf, tu = A(tv), A(tf), A(tu); tc = np.repeat((0.55 + 0.45 * np.clip((tv[:, 1:2]) / 0.5, 0, 1)) * (1 - 0.45 * np.clip((tv[:, 1:2] - 1.2) / 2, 0, 1)), 3, 1)
# bare dead twigs on the lower trunk
def stick(a, b2, r0):
    d = unit(b2 - a); s1 = unit(np.cross(d, [0, 1, 0.1])); s2 = np.cross(d, s1); vs = [a + (s1 * np.cos(k) + s2 * np.sin(k)) * r0 for k in (0, 2.09, 4.19)] + [b2]; return A(vs), A([[0, 1, 3, 3], [1, 2, 3, 3], [2, 0, 3, 3]])
sv, sf, sa = [], [], 0
for k in range(15):
    y = r.uniform(0.55, 2.3); a = r.uniform(0, 6.28); d = A([np.sin(a), r.uniform(-0.35, 0.1), np.cos(a)]); l = r.uniform(0.25, 0.75); v, f = stick(d * [0.1, 0, 0.1] + [0, y, 0], d * l + [0, y, 0], 0.011); sv.append(v); sf.append(f[:, :3] + sa); sa += 4
    e = unit(d + r.normal(0, 0.5, 3)); m = d * l * 0.55 + [0, y, 0]; v, f = stick(m, m + e * l * 0.4, 0.006); sv.append(v); sf.append(f[:, :3] + sa); sa += 4
sv, sf = np.concatenate(sv), np.concatenate(sf)
if __name__ == '__main__':
    fresh(); T = f'{WORK}/tex/'
    leaf = surface('needles', pic('needles', f'{ART}/needles.webp'), pic('needles_n', f'{ART}/needles_n.webp', True), 0.75, alpha=True); bark = surface('bark', pic('bark', T + 'bark_Diffuse.jpg'), pic('bark_nor', T + 'bark_nor_gl.jpg', True), 0.95, strength=1.3)
    tint = tc * [0.8, 0.86, 0.92]
    def used(F_, *per): u, k = np.unique(F_, return_inverse=True); return [k.reshape(np.shape(F_))] + [q[u] for q in per]
    lf, lv, lu, lc, ln = used(LOW, V, UV, C, N); sf2, sv2, su2, sc2, sn2 = used(SHADE, V, UV, C, N); kf, kv, ku, kc = used(tl, tv, tu, tint)
    save('spruce', [mesh('boughs', b(V), F, UV, C, leaf, b(N)), mesh('trunk', b(tv), tf, tu, tint, bark), mesh('twigs', b(sv), sf, sv[:, :2], np.full((len(sv), 3), 0.5), bark), mesh('boughs_low', b(lv), lf, lu, lc, leaf, b(ln)), mesh('boughs_shade', b(sv2), sf2, su2, sc2, leaf, b(sn2)), mesh('trunk_shade', b(kv), kf, ku, kc, bark)]); print('bough triangles', leafs, 'low', len(lf) * 2 + len(sf2) * 2)
