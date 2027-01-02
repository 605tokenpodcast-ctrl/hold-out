"""The spruces: four shapes of one trunk, as they stand round Lake Clark. game/spruce.glb a narrow spire with a clubbed top, spruce2 a full one that grew in the open, its skirts on the ground, spruce3 an old one,
bare below but for dead twigs hung with lichen, and lopsided, spruce4 a thin ragged one you see through.    python spruces.py [folder to write to]   (needs bpy; then node ../models.mjs <folder> spruce spruce2 spruce3 spruce4)
Each bough is a top with curtains on edge hung along it (cut from the picture ../spruces.py makes), so it shows its layers from where you stand and not only from above. Parts: `boughs`, and `_shade` (every other bough,
simpler: what throws the shadow) and `_low` (the rest of them, as simple) for further off. The trunk keeps to the line and thickness that `trunkAt` in src/plants.ts knows."""
import os, sys
import numpy as np
H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, os.path.join(H0, '..')]
OUT = sys.argv[1] if len(sys.argv) > 1 else H0 + '/game'; A = np.array; H, N, PX = 9.0, 2048, 820
CELLS = dict(top1=(0, 0, 720, 900, 360, 890), top2=(720, 0, 720, 900, 360, 890), leader=(1440, 0, 360, 900, 180, 894), small=(1440, 1324, 608, 724, 304, 716), side1=(0, 900, 1000, 424, 8, 84), side2=(1000, 900, 1048, 424, 8, 84), thin=(0, 1324, 1000, 360, 8, 84), dead=(0, 1684, 1000, 364, 8, 150)) # as in ../spruces.py
LONG = dict(top1=1.05, top2=1.05, small=0.83, leader=1.06, side1=1.19, side2=1.25, thin=1.19, dead=1.0)      # how far what's on it reaches, in metres as drawn
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def uv(cell, across, along):
    """A place on the picture (v up), from metres beside and along the stem, as drawn."""
    x, y, w, h, fx, fy = CELLS[cell]; u, v = (fx + along * PX, fy - across * PX) if cell in ('side1', 'side2', 'thin', 'dead') else (fx + across * PX, fy - along * PX)
    return [(x + np.clip(u, 1.5, w - 1.5)) / N, 1 - (y + np.clip(v, 1.5, h - 1.5)) / N]

class Tree:
    def __init__(s, seed, crown, lean=0): s.r = np.random.default_rng(seed); s.crown = crown; s.parts = {k: [[], [], [], [], [], 0] for k in ('boughs', 'boughs_low', 'boughs_shade')}; s.n = 0
    def strip(s, part, rows):
        """Quads between rows of corners: each corner (place, which way it faces, colour, picture place)."""
        P, Nn, C, U, F, at = s.parts[part]; w = len(rows[0])
        for row in rows:
            for p, n, c, u in row: P.append(p); Nn.append(n); C.append(c); U.append(u)
        for i in range(len(rows) - 1):
            for j in range(w - 1): a = at + i * w + j; F.append([a, a + 1, a + w + 1, a + w])
        s.parts[part][5] += len(rows) * w
    def dark(s, p, tone, hang=0.0):
        """It's dark by the trunk and lighter at the tips, and lighter toward the top of the tree: that's what makes a crown look deep."""
        rad = np.hypot(p[0], p[2]) / max(0.25, s.crown(np.clip(p[1], 0, H))); k = np.clip(0.34 + 0.70 * min(rad, 1.15) ** 1.1, 0.34, 1.1) * (0.80 + 0.24 * p[1] / H) * (1 - 0.30 * hang) * tone[0]; return [k * (1 + tone[1]), k, k * (1 - tone[1])]
    def bough(s, y, az, l, el, droop, tip, top, side, tone, hang=1.0, wide=1.0, curtains=2, roll=0.0, low=True):
        r = s.r; out, sd = A([np.sin(az), 0, np.cos(az)]), A([np.cos(az), 0, -np.sin(az)]); nl = 4 if l > 0.9 else 3 if l > 0.5 else 2; p = out * 0.04 + A([0, y, 0]); path = [p]; bend = r.normal(0, 0.10)
        for i in range(nl): t = (i + 0.5) / nl; e = el - droop * np.sin(t * np.pi * 0.72) + tip * t ** 3; d = unit(out + sd * bend * t) * np.cos(e) + A([0, 1.0, 0]) * np.sin(e); p = p + d * l / nl; p = A([p[0], max(p[1], 0.10 + 0.12 * (1 - t)), p[2]]); path.append(p)     # (the lowest lie along the ground)
        path = A(path); d = np.gradient(path, axis=0); d = unit(d); u = unit(np.cross(d, sd)); u *= np.sign(u[:, 1:2]); q = sd * np.cos(roll) + u * np.sin(roll); k = l / LONG[top]; half = (0.40 if top != 'small' else 0.34) * k * wide
        dome = lambda p_: unit(A([p_[0] * 0.95, 0.42 + 0.30 * p_[1] / H, p_[2] * 0.95]))
        def over(steps, across):
            rows = []
            for i in steps:
                t = i / nl; row = []
                for x in across: p_ = path[i] + q[i] * x * half - u[i] * abs(x) ** 1.6 * half * 0.50; row.append((p_, unit(dome(p_) * 0.75 + u[i] * 0.45 + q[i] * x * 0.30), s.dark(p_, tone), uv(top, x * half / k / wide, t * LONG[top])))
                rows.append(row)
            return rows
        def under(steps, yaw, flip, kh):
            """A curtain: along the bough, `yaw` to one side of it, hanging from a little above it."""
            rows = []; c, sn = np.cos(yaw), np.sin(yaw); face = sd * c - out * sn; kl = l * 0.97 / LONG[side]
            for i in steps:
                t = i / nl; along = np.linalg.norm(path[i][[0, 2]] - path[0][[0, 2]]); base = path[i] + sd * np.tan(yaw) * along - A([0, 1, 0]) * abs(np.tan(yaw)) ** 1.6 * along * 0.45; row = []
                for a_, w in ((0.095, 0), (-0.41 if side != 'thin' else -0.33, 1)):
                    p_ = A([0, max(base[1] + a_ * kh, -0.12), 0]) + base * [1, 0, 1] + (face * flip * 0.25 + out * 0.10) * w * abs(a_) * kh; row.append((p_, unit(dome(p_) * 1.0 + face * flip * 0.35 + A([0, 0.25 - 0.45 * w, 0])), s.dark(p_, tone, w), uv(side, a_, t * LONG[side])))
                rows.append(row if flip > 0 else row[::-1])
            return rows
        every, kh = list(range(nl + 1)), hang * np.clip(0.42 + 0.58 * l, 0.42, 1.1); s.strip('boughs', over(every, (-1, 0, 1))); yaw = np.radians(r.uniform(13, 21))
        for c in range(curtains): f = 1 if c % 2 else -1; s.strip('boughs', under(every, f * yaw if curtains > 1 else r.normal(0, 0.12), f if curtains > 1 else r.choice([-1, 1]), kh * r.uniform(0.85, 1.12)))
        if low: s.n += 1; part = 'boughs_shade' if s.n % 2 else 'boughs_low'; few = [0, (nl + 1) // 2, nl] if low != 'flat' else [0, nl]; s.strip(part, over(few, (-1, 1)))
        if low is True: s.strip(part, under(few, 0.0, 1 if s.n % 4 < 2 else -1, kh * 1.1))
    def deadwood(s, y, az, l, el, tone):
        """A bare twig with lichen on it, on edge, and another across it."""
        r = s.r; out, sd = A([np.sin(az), 0, np.cos(az)]), A([np.cos(az), 0, -np.sin(az)]); d = out * np.cos(el) + A([0, np.sin(el), 0]); u = A([0, np.cos(el), 0]) - out * np.sin(el); base = out * 0.07 + A([0, y, 0]); k = l / LONG['dead']
        for roll in (r.normal(0, 0.35), 1.3 + r.normal(0, 0.3)):
            q = u * np.cos(roll) + sd * np.sin(roll); f = r.choice([-1, 1]); s.strip('boughs', [[(base + d * t * l + q * a_ * k * f - A([0, 0.10 * l * t * t, 0]), unit(out * 0.5 + A([0, 0.6, 0]) + sd * 0.2), list(A([0.24, 0.31, 0.25]) * tone), uv('dead', a_, t * LONG['dead'])) for a_ in (0.17, -0.25)] for t in (0, 1)])
    def leader(s, y0, l, wide, tone):
        for a in (0.4, 0.4 + np.pi / 2):
            sd = A([np.cos(a), 0, -np.sin(a)]); k = l / LONG['leader']
            rows = lambda ts: [[(A([0.01, y0 + t * l, 0]) + sd * x * 0.21 * wide, unit(sd * x * 0.9 + A([0, 0.5, 0]) + A([np.sin(a), 0, np.cos(a)]) * 0.3), list(A([1, 1, 1]) * tone * (0.75 + 0.3 * abs(x))), uv('leader', x * 0.21, t * LONG['leader'])) for x in (-1, 0, 1)] for t in ts]
            s.strip('boughs', rows((0, 0.5, 1))); s.strip('boughs_shade', [[r_[0], r_[2]] for r_ in rows((0, 1))])

    def shoot(s, y0, l):
        """What a young one grew this year: one straight shoot with needles all round it and nothing beside it, drawn to a point. (The picture `leader` is the top of an old tree, with its cones.) Cut from the middle of a bough, where its stem runs bare of side shoots."""
        for i, part in enumerate(('boughs', 'boughs', 'boughs', 'boughs_shade')):
            a = 0.3 + i * np.pi / 3; sd = A([np.cos(a), 0, -np.sin(a)]); out = A([np.sin(a), 0, np.cos(a)]); w = 0.030 if i < 3 else 0.036
            s.strip(part, [[(A([0, y0 + t * l, 0]) + sd * x * w * k, unit(sd * x * 0.8 + out * 0.3 + A([0, 0.55, 0])), list(A([1.0, 1.06, 0.86]) * (0.95 + 0.35 * t)), uv('top2', x * 0.030 * k, 0.13 + 0.32 * t + 0.015 * i)) for x in (-1, 1)] for t, k in ((0, 1.0), (0.75, 0.85), (1, 0.25))])

def whorls(s, y, top, per, gap, holes=(), lonely=0.0, curtains=2, hang=1.0, sides=('side1', 'side2', 'thin'), droop=0.55, club=None, short=1.0, heavy=None, vary=0.18, inner=3):
    """Boughs in yearly storeys from `y` up to `top`: `per` to a storey, `gap` metres between, some missing (`holes`: height, way, half-height; `lonely`: by chance)."""
    r = s.r; turn = r.uniform(0, 6)
    while y < top:
        f = y / H; n = max(3, int(round(per * (1 - 0.30 * f)))); turn += r.uniform(0.5, 1.0); year = r.uniform(0.84, 1.12); step = gap * (1 - 0.42 * f) * r.uniform(0.8, 1.25)
        for k in range(n + 1):
            between = k == n; az = turn + k / n * 6.2832 + r.normal(0, 0.20) if not between else r.uniform(0, 6.28); yy = y + (step * r.uniform(0.35, 0.65) if between else r.normal(0, 0.05))
            if r.random() < lonely or any(abs(yy - hy) < hh and abs((az - ha + 3.1416) % 6.2832 - 3.1416) < 0.62 for hy, ha, hh in holes): continue
            l = s.crown(yy) * year * (r.uniform(0.5, 0.78) if between else r.uniform(1 - vary, 1 + vary)) * (1 + (0.16 * np.cos(az - heavy) if heavy is not None else 0)); l = np.clip(l, 0.20, 1.24 * s.crown(yy)); el = -0.10 + 0.80 * f ** 1.7 + r.normal(0, 0.08); tone = (r.uniform(0.84, 1.14), r.normal(0.0, 0.035))
            s.bough(yy, az, l, el, droop * (1 - f) + 0.10, 0.40 * (1 - 0.5 * f), ('top1', 'top2')[r.integers(2)] if l > 0.62 else 'small', sides[r.integers(len(sides))] if l > 0.5 else 'thin', tone, hang, wide=1.0 if l > 0.62 else 1.15, curtains=curtains if l > 0.45 else 1, roll=r.normal(0, 0.16))
        # Close in, short sprays that get little light: without them the trunk stands bare in the middle of the crown.
        if y > 1.6:
            for k in range(inner): az = turn + 0.5 + k * 6.2832 / inner + r.normal(0, 0.3); s.bough(y + step * r.uniform(0.1, 0.8), az, min(0.55, 0.52 * s.crown(y) + 0.06) * r.uniform(0.8, 1.15), 0.05 + 0.5 * f, 0.3, 0.3, 'small', 'thin', (r.uniform(0.62, 0.86), r.normal(0, 0.03)), 1.15, wide=1.1, curtains=1, low=k == 0)
        y += step
def club(s, y0, y1, w, n):
    """The crowded head a spruce of the north carries above a thinner neck, where the cones are."""
    r = s.r
    for k in range(n): f = k / max(1, n - 1); y = y0 + (y1 - y0) * f; s.bough(y, k * 2.4 + r.normal(0, 0.2), w * (1 - 0.55 * f) * r.uniform(0.8, 1.15), 0.10 + 0.75 * f, 0.15, 0.3, 'small', 'thin', (r.uniform(0.9, 1.15), r.normal(0.02, 0.03)), 0.8, wide=1.2, curtains=1, low=k % 2 == 0)

def spire():
    s = Tree(41, lambda y: np.interp(y, [0, 0.8, 2.0, 4.5, 6.6, 7.4, 8.2, 9], [0.60, 0.86, 0.84, 0.66, 0.42, 0.30, 0.36, 0.14])); whorls(s, 0.75, 7.5, 5, 0.33, holes=[(3.0, 1.2, 0.45), (5.2, 4.1, 0.4)], lonely=0.10, hang=0.85, droop=0.75, vary=0.26); club(s, 7.55, 8.55, 0.40, 13); s.leader(8.15, 0.95, 0.9, 1.0)
    for k in range(9): s.deadwood(s.r.uniform(0.35, 1.5), k * 2.4 + s.r.normal(0, 0.3), s.r.uniform(0.35, 0.7), s.r.uniform(-0.35, 0.05), s.r.uniform(0.7, 1.0))
    return s
def full():
    s = Tree(42, lambda y: np.interp(y, [0, 0.5, 1.5, 3.5, 6.0, 7.8, 9], [1.16, 1.28, 1.24, 1.02, 0.66, 0.38, 0.12])); whorls(s, 0.42, 8.3, 6, 0.34, holes=[(4.4, 2.0, 0.35)], lonely=0.04, droop=0.66); club(s, 8.1, 8.6, 0.30, 5); s.leader(8.1, 1.05, 0.8, 1.0); return s
def old():
    s = Tree(43, lambda y: np.interp(y, [0, 2.0, 3.0, 4.6, 6.4, 7.8, 9], [0.7, 0.86, 1.06, 1.00, 0.76, 0.52, 0.16])); whorls(s, 2.15, 8.0, 5, 0.37, holes=[(3.6, 3.9, 0.6), (5.6, 0.9, 0.55), (6.8, 4.6, 0.35)], lonely=0.13, heavy=1.9, inner=2, droop=0.85, hang=1.05, vary=0.28); club(s, 7.9, 8.6, 0.42, 9); s.leader(8.05, 1.0, 1.0, 1.0)
    for k in range(17): y = s.r.uniform(0.7, 3.3); s.deadwood(y, k * 2.4 + s.r.normal(0, 0.3), s.r.uniform(0.45, 1.0), s.r.uniform(-0.45, 0.0), s.r.uniform(0.7, 1.05))
    return s
def ragged():
    s = Tree(44, lambda y: np.interp(y, [0, 1.2, 2.5, 5.0, 7.0, 8.0, 9], [0.70, 0.90, 0.95, 0.74, 0.50, 0.34, 0.12])); whorls(s, 1.15, 8.2, 4, 0.42, holes=[(2.6, 5.2, 0.5), (4.3, 2.3, 0.6), (6.1, 5.5, 0.5)], lonely=0.24, inner=1, droop=0.9, hang=0.95, sides=('side2', 'thin', 'thin'), vary=0.40); club(s, 8.1, 8.6, 0.28, 5); s.leader(8.1, 0.95, 0.8, 1.0)
    for k in range(14): s.deadwood(s.r.uniform(0.5, 4.6), k * 2.4 + s.r.normal(0, 0.3), s.r.uniform(0.35, 0.8), s.r.uniform(-0.4, 0.05), s.r.uniform(0.7, 1.0))
    return s

def young():
    """A young one, as high as a child and made here a metre high: yearly storeys of five or six boughs with the stem to be seen between the upper ones, the lowest lying on the ground, short ones between, and a long leader with a few shoots round its foot.
    The boughs are those of the big ones drawn at half their size, as the shoots of a young tree are. Goes into spruce.glb as `young` and, without the short ones and each of the rest but a leaf or two, `young_low`."""
    T = 1.7; s = Tree(45, lambda y: np.interp(y, [0, 0.25, 0.8, 1.3, 1.7], [0.66, 0.70, 0.46, 0.22, 0.06])); r = s.r; turn = 0.0; y = 0.06
    for i, step in enumerate((0.10, 0.12, 0.15, 0.17, 0.18, 0.18, 0.16, 0.14, 0.12)):
        f = y / T; n = (5, 6, 6, 6, 5, 5, 4, 5, 5)[i]; turn += 0.55 + r.uniform(0, 0.3); year = r.uniform(0.86, 1.10)
        for k in range(n + (2 if i < 6 else 1)):
            between = k >= n; az = turn + k / n * 6.2832 + r.normal(0, 0.20) if not between else r.uniform(0, 6.28); yy = y + (step * r.uniform(0.35, 0.7) if between else r.normal(0, 0.012)); l = s.crown(yy) * year * (r.uniform(0.42, 0.66) if between else r.uniform(0.80, 1.14)); tone = (r.uniform(0.98, 1.26), r.normal(0.0, 0.035))
            s.bough(yy, az, max(l, 0.09), -0.06 + 0.95 * f + r.normal(0, 0.07), 0.34 * (1 - f), 0.34, ('top1', 'top2')[r.integers(2)] if l > 0.50 else 'small', ('side1', 'side2')[r.integers(2)] if l > 0.50 else 'thin', tone, hang=0.62 if l > 0.3 else 0.5, wide=1.12, curtains=1, roll=r.normal(0, 0.14), low=(not between or i > 4) and ('flat' if f > 0.45 else k % 3 == 0 or 'bare'))
        y += step
    s.shoot(1.36, 0.34)
    # Its stem is coloured from the middle of a cone, the one place on the picture that's brown all over and where no snow was laid: on a drawn stem, as thin as that is, it broke into dashes from a few metres off.
    stem = lambda y_, j: (A([np.sin(j * 2.094) * 0.022 * (1.05 - y_ / T), y_, np.cos(j * 2.094) * 0.022 * (1.05 - y_ / T)]), A([np.sin(j * 2.094), -0.3, np.cos(j * 2.094)]), [0.25, 0.33, 0.36], [(1675 + 5 * (j % 2)) / N, 1 - (348 + 12 * y_ / T) / N]); [s.strip(k, [[stem(y_, j) for j in range(4)] for y_ in (-0.05, 1.4)]) for k in ('boughs', 'boughs_low')]
    out = {}
    for name, parts in (('young', ('boughs',)), ('young_low', ('boughs_shade', 'boughs_low'))):
        P, Nn, C, U, F = [], [], [], [], []
        for k in parts: q = s.parts[k]; F += [[i + len(P) for i in f_] for f_ in q[4]]; P += [p_ / T for p_ in q[0]]; Nn += q[1]; C += q[2]; U += q[3]
        out[name] = (P, Nn, C, U, F)
    return out

# ---- The trunk: tapered, a little crooked, swelling into roots, with snags of dead twigs low down.
def trunk(seed, twigs, upto):
    """Its foot has twice as many sides as the rest. The roots spread as they come down, each its own way and as far as it likes, and get narrower as they go; they end well under the ground, which the game lays them along (`FOOT` in src/plants.ts)."""
    r = np.random.default_rng(seed); v, f, t = [], [], []; fine, sides = 28, 14; q = np.random.default_rng(seed + 100)
    ys = [-0.38, -0.2, -0.08, 0.0, 0.07, 0.16, 0.29, 0.48, 0.78, 1.2]; ys += [1.2 + (H * 0.95 - 1.2) * (i / 13) ** 1.15 for i in range(1, 14)]; split = 9
    r.uniform(0.6, 1.0, 5); n = 5 + seed % 2; at = (np.arange(n) + q.uniform(-.28, .28, n)) / n * 2 * np.pi; far = q.uniform(0.35, 0.85, n); bend = q.uniform(-.5, .5, n); start = []
    def ring(y, k):
        start.append(len(v)); R0 = 0.15 * (1 - np.clip(y / (H * 0.97), 0, 1)) ** 0.85 + 0.006; low = np.clip(1 - y / 1.05, 0, 1.19)                        # (and from there straight down, for where a bank falls away under it)
        for j in range(k + 1):
            a = j / k * 2 * np.pi; lump = 1 + 0.05 * np.sin(3 * a + y * 2.1) + 0.03 * np.sin(5 * a - y * 3.7); out = 0
            for c, l, b_ in zip(at, far, bend): d = (a - c - b_ * max(0, low - .55) + np.pi) % (2 * np.pi) - np.pi; out = max(out, l * np.exp(-(d / (.62 - .40 * min(low, 1.1))) ** 2))
            rr = R0 * lump + 0.24 * low ** 4.2 * out + 0.10 * low ** 2 * out ** 2 + 0.20 * min(low, 1.12) ** 14 * out ** 2 + low * 0.02 + 0.012 * low * np.sin(9 * a + 3 * y + seed); off = A([0.02 * np.sin(y * 0.9) * (y > 0), 0, 0.02 * np.cos(y * 1.2) - 0.02]) * min(1, max(0, y) / 2); v.append(A([np.sin(a) * rr, y, np.cos(a) * rr]) + off); t.append([j / k, (y - 0.9 * (rr - R0 * lump)) / 1.15])
    def band(p, q_, k, step=1, into=f):
        for j in range(0, k, step): a, b_ = p + j, q_ + j; into += [[a, a + step, b_ + step], [a, b_ + step, b_]]
    for i, y in enumerate(ys): ring(y, fine if i <= split else sides)
    for i in range(len(ys) - 1):
        if i != split: band(start[i], start[i + 1], fine if i < split else sides)
        else:                                                                                            # from two sides to one
            for j in range(sides): a, b_ = start[i] + 2 * j, start[i + 1] + j; f.extend([[a, a + 1, b_], [a + 1, b_ + 1, b_], [a + 1, a + 2, b_ + 1]])
    lowf = []; ri = [0, 3, 5, 7, 9]; up = [split, 12, 15, 18, len(ys) - 1]                                      # seven sides and few rows for its shadow
    for i, i2 in zip(ri, ri[1:]): band(start[i], start[i2], fine, 4, lowf)
    for j in range(7): a, b_ = start[split] + 4 * j, start[up[1]] + 2 * j; lowf += [[a, a + 4, b_ + 2], [a, b_ + 2, b_]]
    for i, i2 in zip(up[1:], up[2:]): band(start[i], start[i2], sides, 2, lowf)
    v, f, t = A(v), A(f), A(t); shade = np.repeat((0.55 + 0.45 * np.clip(v[:, 1:2] / 0.5, 0, 1)) * (1 - 0.60 * np.clip((v[:, 1:2] - upto) / 1.6, 0, 1)), 3, 1) * [0.8, 0.86, 0.92]; sv, sf, n = [], [], 0
    def stick(a, b, r0):
        nonlocal n; d = unit(b - a); s1 = unit(np.cross(d, [0, 1, 0.1])); s2 = np.cross(d, s1); sv.append(A([a + (s1 * np.cos(k) + s2 * np.sin(k)) * r0 for k in (0, 2.09, 4.19)] + [b])); sf.append(A([[0, 1, 3], [1, 2, 3], [2, 0, 3]]) + n); n += 4
    for k in range(twigs): y = r.uniform(0.5, upto + 0.9); a = r.uniform(0, 6.28); d = A([np.sin(a), r.uniform(-0.35, 0.15), np.cos(a)]); l = r.uniform(0.12, 0.5); o = A([0, y, 0]); stick(d * [0.1, 0, 0.1] + o, d * l + o, 0.012); e = unit(d + r.normal(0, 0.5, 3)); m = d * l * 0.55 + o; stick(m, m + e * l * 0.4, 0.006)
    return (v, f, t, shade), (np.concatenate(sv), np.concatenate(sf)), A(lowf)

def used(F, *per): u, k = np.unique(F, return_inverse=True); return [k.reshape(np.shape(F))] + [p[u] for p in per]
def write(name, s, seed, twigs, upto):
    import bpy
    from common import mesh, b
    bpy.ops.wm.read_factory_settings(use_empty=True); (v, f, t, c), (sv, sf), lowf = trunk(seed, twigs, upto); said = []
    for part, (P, Nn, C, U, F, _) in s.parts.items(): mesh(part, b(A(P)), A(F), A(U), A(C), None, b(A(Nn))); said.append(f'{part} {len(F) * 2}')
    mesh('trunk', b(v), f, t, c, None); mesh('twigs', b(sv), sf, sv[:, :2], np.full((len(sv), 3), 0.5), None); lf, lv, lu, lc = used(lowf, v, t, c); mesh('trunk_shade', b(lv), lf, lu, lc, None)
    for part, (P, Nn, C, U, F) in (young() if name == 'spruce' else {}).items(): mesh(part, b(A(P)), A(F), A(U), A(C), None, b(A(Nn))); said.append(f'{part} {len(F) * 2}')
    for o in bpy.data.objects: o.data.color_attributes.active_color = o.data.color_attributes['Col']
    os.makedirs(OUT, exist_ok=True); bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    P = A(s.parts['boughs'][0]); print('SPRUCE', name, *said, 'high', P[:, 1].max().round(2), 'low', P[:, 1].min().round(2), 'wide', np.hypot(P[:, 0], P[:, 2]).max().round(2), flush=True)
if __name__ == '__main__':
    import types; w = types.ModuleType('where'); w.WORK = w.ART = ''; sys.modules['where'] = w
    for name, make, seed, twigs, upto in (('spruce', spire, 11, 12, 1.3), ('spruce2', full, 12, 5, 0.5), ('spruce3', old, 13, 22, 2.3), ('spruce4', ragged, 14, 24, 2.6)): write(name, make(), seed, twigs, upto)
