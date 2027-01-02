"""The plants that stand on flora.py's pictures, in game space: two birches (trunk, limbs and the places for its sprays of leaf),
bracken, grass, sedge, bush, bulrushes, lingonberry and fireweed. Things that change with the season
(the birch's and the bush's sprays) are laid on one square, 0 to 1 (the birches' on two, side by side), for the game to move to the ones it wants; the rest know theirs."""
from where import WORK, ART
from common import *
A = np.array; UP = A([0, 1.0, 0])
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def cell(i): return lambda x, y: ((i % 4 + x) / 4, 1 - (i // 4 + 1 - y) / 4)      # (0..1 across, 0..1 up) on the picture; up is up here, glTF turns it over
class Leaf:
    """Cards, bent along their length and hollowed across; `low` has each in one piece, and `share` of them only."""
    def __init__(s): s.V, s.F, s.UV, s.C, s.N, s.L, s.at = [], [], [], [], [], [], 0
    def card(s, base, d, side, l, uv, x=(0, 1), top=1.0, wide=1.0, bend=0.0, hollow=0.0, nl=2, na=1, tone=1.0, normal=None, low=True, foot=0.6):
        """From base along d; `side` is roughly its width's way; `bend` turns it down (radians by the tip)."""
        d, p = unit(A(d, float)), A(base, float); sd = unit(np.cross(np.cross(d, side), d)); ax = unit(np.cross(UP, d)) if abs(d[1]) < 0.98 else unit(np.cross(sd, d)); rows = []
        for i in range(nl + 1):
            if i: a = bend / nl; e = d * np.cos(a) + np.cross(ax, d) * np.sin(a) + ax * (ax @ d) * (1 - np.cos(a)); d = unit(e); p = p + d * l * top / nl
            q = unit(sd - d * (sd @ d)); rows.append((p, q, unit(np.cross(q, d))))
        for i, (p, q, u) in enumerate(rows):
            t = i / nl; u = u * (np.sign(u[1]) or 1)
            for j in range(na + 1):
                f = j / na; X = x[0] + (x[1] - x[0]) * f; w = (X - 0.5) * 1.0; s.V.append(p + q * w * l * wide - u * hollow * l * (2 * f - 1) ** 2); s.UV.append(uv(X, t * top)); s.C.append(np.ones(3) * tone * (foot + (1 - foot) * t)); s.N.append(normal(s.V[-1], u) if normal else UP)
        w = na + 1; s.F += [[s.at + i * w + j, s.at + i * w + j + 1, s.at + i * w + w + j + 1, s.at + i * w + w + j] for i in range(nl) for j in range(na)]
        if low: s.L.append([s.at, s.at + na, s.at + nl * w + na, s.at + nl * w])
        s.at += (nl + 1) * w
    def meshes(s, name, mat, low=False, shade=0):
        out = [mesh(name, b(s.V), s.F, s.UV, s.C, mat, b(s.N))]
        for end, F in (('_low', s.L if low else []), ('_shade', s.L[::shade] if shade else [])):
            if len(F): u, k = np.unique(F, return_inverse=True); out.append(mesh(name + end, b(A(s.V)[u]), k.reshape(np.shape(F)), A(s.UV)[u], A(s.C)[u], mat, b(A(s.N)[u])))
        return out
class Wood:
    """Round limbs along crooked lines, all one skin; bark runs round them."""
    def __init__(s): s.V, s.F, s.UV, s.C, s.at = [], [], [], [], 0
    def limb(s, P, R, sides, col, shape=None, scale=0.6):
        P = A(P, float); n = len(P); T = unit(np.gradient(P, axis=0)); q = unit(np.cross(T[0], [0.3, 0.1, 1])); at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); start = P[0].sum() * 3.7
        for i in range(n):
            q = unit(q - T[i] * (q @ T[i])); u = np.cross(T[i], q)
            for j in range(sides + 1): a = j / sides * 2 * np.pi; k = R[i] * (shape(P[i], a) if shape else 1); s.V.append(P[i] + (q * np.cos(a) + u * np.sin(a)) * k); s.UV.append([j / sides * max(0.25, min(1, R[i] / 0.1)), (at[i] + start) * scale]); s.C.append(col(P[i], i / (n - 1)))
        w = sides + 1; s.F += [[s.at + i * w + j, s.at + i * w + j + 1, s.at + i * w + w + j + 1, s.at + i * w + w + j] for i in range(n - 1) for j in range(sides)]; s.at += n * w
    def mesh(s, name, mat): return mesh(name, b(s.V), s.F, s.UV, s.C, mat)
def crooked(r, a, d, l, n, turn, rise):
    P = [A(a, float)]; d = unit(A(d, float))
    for _ in range(n): d = unit(d + UP * rise / n + r.normal(0, turn, 3)); P.append(P[-1] + d * l / n)
    return A(P), d
WHITE, BROWN = A([1.0, 1, 1]), A([0.215, 0.170, 0.150])
def birch(mat, leaf, two=False):
    """A birch: limbs that leave the trunk steeply, bow out and hang at their ends, each with its twigs, and a spray of leaf at every twig's end. `two`: one whose top broke young, so it went on as a pair of stems.
    Below a man's height both keep to one line and thickness, which `trunkAt` in src/plants.ts knows. The picture on the trunk brings its own black; here it only darkens where the limbs are."""
    r = np.random.default_rng(61 if two else 53); end = '2' if two else ''; wood, low, shade, cards = Wood(), Wood(), Wood(), Leaf(); fork = 2.75
    X = lambda y: 0.09 * np.sin(np.minimum(y, 4) * 0.8 + 0.4) - 0.035 + 0.035 * np.sin(y * 1.7 + 0.5) * np.clip(y / 2 - 1, 0, 1); Z = lambda y: 0.07 * np.sin(np.minimum(y, 4) * 0.62 + 2) - 0.064 + 0.03 * np.sin(y * 1.45) * np.clip(y / 2 - 1, 0, 1)
    def foot(p, a): h = np.clip(1 - p[1] / 0.55, 0, 1.5); k = (a + 0.5) / (2 * np.pi) * 4; return 1 + 0.04 * np.sin(3 * a + p[1] * 2) + h ** 3 * (0.12 + 0.85 * np.sin(np.pi * (k % 1)) ** 1.6 * [0.7, 1, 0.55, 0.85][int(k) % 4])
    def skin(p, t): h = p[1]; f = np.clip((h - 6.0) / 1.9, 0, 1); return (WHITE * (1 - f) + BROWN * 1.5 * f) * (0.72 + 0.28 * np.clip((h + 0.05) / 0.6, 0, 1))
    if two:
        y = A([-0.35, -0.05, 0.12, 0.35, 0.8, 1.4, 2.0, 2.5, fork]); main = np.stack([X(y), y, Z(y)], 1); R = 0.128 * (1 - np.clip(y / 9.2, 0, 1)) ** 0.8 + 0.006; stems = []
        for sg, top, r0 in ((1, 7.9, 0.072), (-1, 7.1, 0.060)): h = np.linspace(0, 1, 9); stems.append((main[-1] + np.stack([sg * (0.62 * np.sin(h * 1.35) + 0.05 * np.sin(h * 7)), h * (top - fork) - 0.05, sg * (0.34 * h - 0.10 * np.sin(h * 5))], 1), r0 * (1 - h * 0.97) ** 0.85 + 0.004))
        stems = [(main, R)] + stems
    else: y = A([-0.35, -0.05, 0.12, 0.35, 0.8, 1.5, 2.2, 2.9, 3.6, 4.3, 5.0, 5.7, 6.4, 7.1, 7.7, 8.2]); stems = [(np.stack([X(y), y, Z(y)], 1), 0.128 * (1 - np.clip(y / 8.8, 0, 1)) ** 0.8 + 0.006)]
    for k, (P, R) in enumerate(stems):
        n = len(P); wood.limb(P, R, 11 if k == 0 else 8, skin, foot if k == 0 else None); ix = sorted({0, *range(2, n - 1, 2), n - 1}); low.limb(P[ix], R[ix], 6 if k == 0 else 5, skin, foot if k == 0 else None); ix = [0, n // 3, 2 * n // 3, n - 1]; shade.limb(P[ix], R[ix], 4, skin)
    # How far the crown reaches, by height; the light on a card is that of the whole crown, and it's dim inside.
    crown = lambda h: 1.70 * np.clip(np.sin(np.pi * np.clip((h - 1.6) / 7.6, 0, 1) ** 0.85), 0, 1) ** 0.75 + 0.15
    def light(p, u): v = unit(A([p[0] * 0.75, 0.35 + 0.8 * (p[1] - 1.5) / 8, p[2] * 0.75])); return unit(v * 0.65 + u * 0.35)
    def spray(at, d, l, k=1.0):
        q = np.hypot(at[0], at[2]) / crown(at[1]); cards.card(at, d, r.normal(0, 1, 3) + [0, 0.25, 0], l, lambda a, c, k=int(r.random() < 0.42): (a + k, c), x=(0.07, 0.93), bend=r.uniform(0.45, 1.25), nl=2, tone=np.clip(0.48 + 0.50 * q + 0.10 * (at[1] - 3) / 5, 0.48, 1.04) * r.uniform(0.84, 1.14) * k, normal=light, foot=0.8)
    az = r.uniform(0, 6)
    for m, (P, R) in enumerate(stems if not two else stems[1:] + stems[:1]):
        lead = not (two and m == 2); n = (26 if not two else (15, 13, 4)[m]); h0, h1 = (2.0, 7.9) if not two else ((3.1, 7.6), (3.1, 6.9), (1.9, 2.6))[m]
        for i in range(n):
            h = h0 + (h1 - h0) * ((i + r.uniform(0, 0.8)) / n); f = np.clip((h - 2.0) / 6.0, 0, 1); az += 2.39996 + r.normal(0, 0.45); o = A([np.interp(h, P[:, 1], P[:, 0]), h, np.interp(h, P[:, 1], P[:, 2])]); bare = f < 0.16 and r.random() < 0.45
            l = (1.95 * np.sin(np.pi * (0.20 + 0.74 * f)) ** 0.9 + 0.15) * r.uniform(0.62, 1.15) * (0.55 if bare else 1) * (0.86 if two else 1); el = 0.85 + 0.25 * f + r.normal(0, 0.13); d = A([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)]); r0 = min(0.026, np.interp(h, P[:, 1], R) * 0.36) * (0.7 + 0.3 * l)
            Q, tip = crooked(r, o, d, l, 6, 0.10, -0.95 * (1 - 0.45 * f)); t = np.linspace(0, 1, 7); hue = lambda p, t, o=o: BROWN * (1.0 + 1.5 * np.clip(0.5 - np.linalg.norm(p - o) * 2.5, 0, 1)); rr = r0 * (1 - 0.82 * t); wood.limb(Q, rr, 5, hue); low.limb(Q[::3], rr[::3] * 1.1, 3, hue)
            if not bare: spray(Q[-1] - tip * 0.10, tip, r.uniform(0.66, 0.9)); spray(Q[4], unit(tip + r.normal(0, 0.55, 3)), r.uniform(0.6, 0.8), 0.94)
            e = r.choice([-1, 1])
            for k in ((2, 3, 4, 5) if l > 1.1 else (2, 4) if l > 0.55 else (3,)):
                e = -e; g_ = unit(Q[k + 1] - Q[k]); s2 = unit(np.cross(g_, UP)) * e; d2 = unit(g_ * 0.75 + s2 * r.uniform(0.5, 1) + UP * r.uniform(-0.1, 0.3)); l2 = (0.22 + 0.27 * l) * r.uniform(0.7, 1.25); S, t2 = crooked(r, Q[k], d2, l2, 3, 0.14, -0.5); wood.limb(S, r0 * 0.38 * A([1, 0.8, 0.55, 0.3]), 3, lambda p, t: BROWN)
                if bare: continue
                spray(S[-1] - t2 * 0.1, t2, r.uniform(0.6, 0.86)); 
                spray(S[1], unit(t2 + r.normal(0, 0.7, 3)), r.uniform(0.52, 0.76), 0.9)
                if r.random() < 0.55: spray(S[2], unit(t2 + r.normal(0, 0.9, 3) + UP * 0.3), r.uniform(0.5, 0.74), 0.95)
    for P, R in (stems[1:] if two else stems):
        for k in range(4): spray(P[-1] - UP * 0.12 * (k + 1), unit(A([np.sin(k * 2.4) * 0.5, 1, np.cos(k * 2.4) * 0.5])) if k else UP, r.uniform(0.6, 0.75))
    print('birch' + end, 'sprays', len(cards.L)); keep = cards.L; cards.L = [c for i, c in enumerate(keep) if i * 0.618034 % 1 < 0.62]; out = cards.meshes('birchcrown' + end, leaf, True); cards.L = keep[::3]; Sh = cards.meshes('x', leaf, True)[1]; Sh.name = Sh.data.name = f'birchcrown{end}_shade'
    return [wood.mesh('birchwood' + end, mat), low.mesh(f'birchwood{end}_low', mat), shade.mesh(f'birchwood{end}_shade', mat), *out, Sh]
def bracken(leaf):
    """Eight fronds arching out of one root, each lit a little by the way it faces, so they stand apart."""
    r = np.random.default_rng(6); c = Leaf(); light = lambda p, u: unit(UP * 0.55 + u * 0.75)
    for k in range(8): a = k * 2.4 + r.normal(0, 0.2); el = r.uniform(0.7, 1.2); d = A([np.sin(a) * np.cos(el), np.sin(el), np.cos(a) * np.cos(el)]); c.card(A([np.sin(a), 0, np.cos(a)]) * 0.05 - UP * 0.03, d, np.cross(UP, d) + UP * r.normal(0, 0.35), r.uniform(0.45, 0.78), cell(4 + (k % 3 == 1)), x=(0.03, 0.97), bend=r.uniform(0.7, 1.5), hollow=0.09, nl=4, na=1, tone=r.uniform(0.62, 1.15), normal=light, foot=0.4, low=False); w = c.at - 10; c.L += [[w, w + 1, w + 5, w + 4], [w + 4, w + 5, w + 9, w + 8]]
    return c.meshes('fern', leaf, True)
def tuft(name, seed, cells, leaf, high, wide, n):
    """A tuft that has lain over to one side (along x: the game turns them, those near each other nearly alike): one tall card upright-ish in the middle,
    the others lower, set out from it, each turned so that its picture's own lean goes the same way."""
    r = np.random.default_rng(seed); c = Leaf()
    for k in range(n):
        a = k * np.pi / n + r.normal(0, 0.2); s = A([np.cos(a), 0, np.sin(a)]); s = s * (np.sign(s[0]) or 1); q = 0 if k == 0 else r.uniform(0.10, 0.30); o = A([np.cos(k * 2.4), 0, np.sin(k * 2.4)]) * q; size = r.uniform(1.0, 1.12) if k == 0 else r.uniform(0.48, 0.92); d = UP + o * r.uniform(0.5, 1.3) + A([1, 0, 0]) * r.uniform(0.12, 0.42) + A([-s[2], 0, s[0]]) * r.uniform(-0.15, 0.15)
        c.card(o - UP * 0.012, d, s, high * size, cell(cells[k % len(cells)]), wide=wide / high * r.uniform(0.85, 1.1), bend=r.uniform(0.1, 0.5), nl=2, tone=1, foot=0.62)
    return c.meshes(name, leaf, True)
def bush(name, seed, leaf, red, high, wide, stems, sprigs):
    """Dwarf birch: thin stems that leave the ground together, lean out and turn up at their ends, and all along them twig-ends of their own (one of the picture's squares, which the game chooses by the season), turned every way:
    from no side is it a flat picture. Each twig-end has turned a colour of its own. Further off, fewer and bigger ones."""
    r = np.random.default_rng(seed); c, far = Leaf(), Leaf(); light = lambda p, u: unit(unit(A([p[0], 0.25 + 0.5 * p[1], p[2]])) * 0.6 + u * 0.4); spots = []; HUES = A([[1, 1, 1], [1.05, 0.75, 0.9], [1.05, 1.35, 1.0], [0.95, 1.7, 1.2], [0.78, 0.85, 1.0], [1.0, 1.1, 1.0]]); n = 0
    for k in range(stems):
        a = k * 2.39996 + r.normal(0, 0.25); f = (k + 0.5) / stems; out = wide * np.sqrt(f); h = high * (1 - 0.42 * f) * r.uniform(0.82, 1.1); P = [A([np.sin(a), 0, np.cos(a)]) * 0.05 * f]
        for t in np.linspace(0.2, 1, 5): P.append(A([np.sin(a), 0, np.cos(a)]) * (0.05 * f + out * t ** 0.8) + UP * h * t ** 1.15 + r.normal(0, 0.018, 3))
        P = A(P); hue = HUES[r.choice(6, p=(0.34, 0.2, 0.14, 0.08, 0.14, 0.10))]; d = unit(P[-1] - P[0]); side = np.cross(UP, d) + r.normal(0, 0.3, 3)
        # its bare stem: the picture's own twig, seen narrow
        c.card(P[0] - UP * 0.03, unit(P[3] - P[0]), side, np.linalg.norm(P[3] - P[0]) * 1.1, lambda x, y: (x, y), x=(0.44, 0.56), bend=-0.25, nl=2, tone=A([0.8, 0.8, 0.8]), normal=light, low=False)
        for m in range(sprigs):
            u = 0.22 + 0.78 * (m + r.uniform(0.2, 0.8)) / sprigs; i = min(4, int(u * 5)); o = P[i] + (P[i + 1] - P[i]) * (u * 5 - i); g = unit(P[i + 1] - P[i]); e = m * 2.4 + r.uniform(0, 1.2); s2 = unit(np.cross(g, [0.3, 1, 0.2])); t2 = np.cross(g, s2); way = unit(g * r.uniform(0.5, 1.1) + s2 * np.cos(e) + t2 * np.sin(e) + UP * 0.35); l = r.uniform(0.20, 0.30) * (1.1 - 0.25 * u) * (high / 0.75) ** 0.5
            own = hue * r.uniform(0.86, 1.12, 3) * (0.5 + 0.55 * np.clip(o[1] / high * 1.25, 0, 1)); sd = np.cross(UP, way) + r.normal(0, 0.55, 3); c.card(o - way * l * 0.06, way, sd, l, lambda x, y: (x, y), x=(0.06, 0.94), bend=r.uniform(-0.1, 0.5), nl=2, tone=own, normal=light, foot=0.8, low=False); spots.append(o + way * l * 0.5)
            if n % 3 == 0: far.card(o - way * l * 0.2 - UP * 0.03, way, sd, l * 1.75, lambda x, y: (x, y), x=(0.04, 0.96), bend=0.2, nl=1, tone=own * 1.02, normal=light, foot=0.8)
            n += 1
    out = c.meshes(name, leaf); low = far.meshes(name + '_low', leaf); print(name, len(c.F), 'faces near,', len(far.F), 'far')
    if not red: return [*out, *low]
    V, F, at = [], [], 0; q = A([[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]]) * 1.0; f = A([[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]])
    for m in spots[::2]: V.append(q * 0.0135 + m + r.normal(0, 0.03, 3)); F.append(f + at); at += 6
    V = np.concatenate(V); N = np.tile(unit(q), (len(V) // 6, 1)); return [*out, *low, mesh('berries', b(V), np.concatenate(F), np.zeros((len(V), 2)), np.tile([0.55, 0.012, 0.018], (len(V), 1)), red, b(N))]
# Bulrushes whose heads have burst, and from where to where along them.
BURST = {2: (0.38, 1.03), 5: (-0.04, 0.55), 17: (-0.05, 1.05), 20: (0.66, 1.04)}
def reeds(leaf):
    """A stand of bulrushes. Near by every leaf is a strap of its own: shoots of three to five, up and then over, some kinked and hanging; and on some a stem with its brown head, the old ones gone to fluff.
    How blue a corner is beside red tells the game which shoot it's of (0.55 to 0.97; 1 on the flat ones; 0.40 to 0.50 a leaf already kinked, which hangs as it is), for winter breaks them off one by one. They go a hand or two into the ground, which slopes. Further off, five flat pictures."""
    r = np.random.default_rng(2); far = Leaf()
    for k in range(5): a = k * 1.26; far.card(A([np.sin(a), 0, np.cos(a)]) * 0.28 * (k > 0) - UP * 0.1, UP + A([r.normal(0, 0.05), 0, r.normal(0, 0.05)]), [np.cos(k * 0.7), 0, np.sin(k * 0.7)], 2.0 * r.uniform(0.88, 1.06), cell(11), x=(0.2, 0.8), top=0.97, bend=0.1, nl=2, foot=0.7)
    V, F, UV, C, N = [], [], [], [], []; r = np.random.default_rng(11); at = lambda x, y: ((3 + x) / 4, 1 - (3 - y) / 4)
    def rows(P, Q, uvs, cols, ns):                                                       # strips of quads between rows of corners
        o, w = len(V), len(Q[0])
        for p, q, u, c, n in zip(P, Q, uvs, cols, ns):
            for k in range(w): V.append(p + q[k]); UV.append(u[k]); C.append(c); N.append(unit(n[k]))
        F.extend([o + i * w + k, o + i * w + k + 1, o + i * w + w + k + 1, o + i * w + w + k] for i in range(len(P) - 1) for k in range(w - 1))
    def tube(P, R, sides, u, v, col):
        rings = [[A([np.cos(t), 0, np.sin(t)]) for t in np.linspace(0, 2 * np.pi, sides + 1)] for _ in P]
        rows(P, [[q * R[i] for q in ring] for i, ring in enumerate(rings)], [[at(u[0] + (u[1] - u[0]) * k / sides, v[0] + (v[1] - v[0]) * i / (len(P) - 1)) for k in range(sides + 1)] for i in range(len(P))], col, [[q + UP * 0.35 for q in ring] for ring in rings])
    for k in range(21):
        a = k * 2.39996; d = 0.36 * np.sqrt((k + 0.3) / 21) * r.uniform(0.8, 1.15); o = A([np.sin(a) * d, -0.30, np.cos(a) * d]); out = A([np.sin(a), 0, np.cos(a)]); own = r.uniform(0.55, 0.97); big = r.uniform(0.78, 1.08); tilt = out * r.uniform(0.02, 0.12) + r.normal(0, 0.035, 3) * [1, 0, 1]; fan = r.uniform(0, np.pi); green = r.uniform() < 0.3
        for m in range(r.integers(3, 6)):
            way = A([np.sin(fan), 0, np.cos(fan)]) * (-1) ** m; way = unit(way + r.normal(0, 0.25, 3) * [1, 0, 1]); l = big * r.uniform(1.25, 1.95); w = r.uniform(0.012, 0.018); side = np.cross(UP, way); kink = r.uniform() < 0.33; n = 5; P = [o + way * 0.008 * m]; g = unit(UP + tilt + way * r.uniform(0.02, 0.10)); D = [g]; over = r.uniform(0.15, 0.7); where = r.integers(2, 4)
            for i in range(n):
                if kink and i == where: g = unit(way * r.uniform(0.6, 1.0) - UP * r.uniform(0.5, 1.3) + side * r.normal(0, 0.2))
                elif i and not (kink and i > where): g = unit(g + way * over * (i / n) ** 2)
                P.append(P[-1] + g * l / n); P[-1][1] = max(P[-1][1], -0.34); D.append(g)
            W = [w * 0.8, w, w, w * 0.9, w * 0.66, w * 0.14]; u0 = [0.480, 0.550][r.integers(2)]; tone = r.uniform(0.78, 1.0); hue = A([0.80, 1.0, 0]) if green and m > 1 else A([1.0, r.uniform(0.86, 0.98), 0])
            mine = 0.40 + 0.2 * (own - 0.5) if kink else own; col = [(hue + [0, 0, hue[0] * mine]) * tone * (0.38 + 0.62 * min(1, i / 2.6)) for i in range(n + 1)]; twist = r.normal(0, 0.5); S = [unit(side * np.cos(twist * i / n) + way * np.sin(twist * i / n)) for i in range(n + 1)]
            rows(P, [[-S[i] * W[i], S[i] * W[i]] for i in range(n + 1)], [[at(u0, 0.04 + 0.28 * i / n), at(u0 + 0.018, 0.04 + 0.28 * i / n)] for i in range(n + 1)], col, [[UP * 0.9 + way * 0.5 - S[i] * 0.3, UP * 0.9 + way * 0.5 + S[i] * 0.3] for i in range(n + 1)])
        if k % 5 in (0, 2):
            # its head is brown velvet; on the old ones it has burst over a part of its length, and the down stands out round it in two ragged shells (the game cuts them and colours them: REED_SNOW in src/flora.ts)
            h = big * r.uniform(1.35, 1.65) + 0.3; g = UP + tilt * 0.8; P = lambda y: o + g * y; c = lambda t: A([1.0, 0.93, own]) * t; L = r.uniform(0.14, 0.20); R = r.uniform(0.0125, 0.0155)
            tube([P(0), P(h)], [0.0055, 0.0042], 3, (0.552, 0.566), (0.05, 0.30), [c(0.45), c(0.95)]); tube([P(h + L), P(h + L + r.uniform(0.07, 0.15))], [0.0035, 0.0012], 3, (0.552, 0.566), (0.2, 0.3), [c(0.9), c(0.9)])
            tube([P(h + L * q) for q in (0, 0.04, 0.5, 0.96, 1)], [0.003, R * 0.85, R, R * 0.82, 0.003], 6, (0.543, 0.552), (0.56, 0.62), [c(0.95)] * 5)
            if k in BURST:
                lo, hi = BURST[k]; t = np.linspace(0, 1, 6); way = A([np.sin(k * 1.9), -0.5, np.cos(k * 1.9)])
                for big_, v in ((1.35, 0.665), (2.15, 0.765)): tube([P(h + L * (lo + (hi - lo) * q)) + way * R * (big_ - 1) * 0.55 * np.sin(np.pi * q) for q in t], R * (0.9 + (big_ - 0.9) * np.sin(np.pi * np.clip(t * 0.86 + 0.07, 0, 1)) ** 0.6 * r.uniform(0.85, 1.15, 6)), 7, (0.478, 0.497), (v, v + 0.08), [c(0.95)] * 6)
    print('cattail', len(F), 'faces near,', len(far.L), 'far')
    return [mesh('cattail', b(A(V)), F, UV, A(C), leaf, b(A(N))), mesh('cattail_low', b(A(far.V)), far.F, far.UV, far.C, leaf, b(A(far.N)))]
def mat_(name, i, leaf, high, n, crop, spread, lean):
    """A low patch: cards ringed round and leaning out."""
    c = Leaf(); r = np.random.default_rng(i)
    for k in range(n): a = k * 2.4; q = spread * np.sqrt((k + 0.4) / n); d = UP + A([np.sin(a), 0, np.cos(a)]) * lean * r.uniform(0.6, 1.2); c.card(A([np.sin(a), 0, np.cos(a)]) * q - UP * 0.02, d, [np.cos(a + r.normal(0, 0.5)), 0, -np.sin(a)], high * r.uniform(0.8, 1.15), cell(i), x=(0.02, 0.98), top=crop, bend=0.2, nl=1, tone=r.uniform(0.85, 1.1), foot=0.55)
    return c.meshes(name, leaf)
if __name__ == '__main__':
    fresh(); T = f'{WORK}/tex/'; leaf = surface('flora', pic('flora_col', T + 'flora_col.png'), pic('flora_nor', T + 'flora_nor.png', True), 0.8, alpha=True); bark = surface('birch', None); red = surface('red', None, rough=0.3)
    save('flora', [*birch(bark, leaf), *birch(bark, leaf, True), *bracken(leaf), *tuft('grass', 6, (6, 7), leaf, 0.66, 0.84, 4), *tuft('sedge', 7, (7, 7, 6), leaf, 0.74, 0.9, 4), *bush('bush', 12, leaf, red, 0.92, 0.58, 13, 7), *bush('heath', 15, leaf, None, 0.46, 0.50, 10, 6), *bush('heath2', 18, leaf, None, 0.34, 0.62, 11, 6), *reeds(leaf), *tuft('plumes', 8, (12, 12, 6, 12), leaf, 0.98, 0.94, 4), *tuft('fescue', 9, (13,), leaf, 0.66, 0.86, 5), *mat_('fringe', 14, leaf, 0.42, 7, 0.4, 0.34, 1.1)])
