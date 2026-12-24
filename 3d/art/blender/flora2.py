"""The plants that stand on flora.py's pictures, in game space: a birch (trunk, limbs and the places for its sprays of leaf), a young
spruce on the spruce's own needles, bracken, grass, sedge, bush, bulrushes, lingonberry and fireweed. Things that change with the season
(the birch's and the bush's sprays) are laid on one square, 0 to 1 (the birch's on two, side by side), for the game to move to the ones it wants; the rest know theirs."""
from where import WORK, ART
from common import *
A = np.array; UP = A([0, 1.0, 0])
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def cell(i): return lambda x, y: ((i % 4 + x) / 4, 1 - (i // 4 + 1 - y) / 4)      # (0..1 across, 0..1 up) on the picture; up is up here, glTF turns it over
def bough(i): cx, cy = [(-0.5, 0.03), (0.5, 0.03), (-0.5, -0.97), (0.5, -0.97)][i]; return lambda x, y: ((cx + x + 0.5) / 2, (cy + 0.002 + y * 0.97 + 1) / 2)     # needles.webp, as in tree2.py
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
                f = j / na; X = x[0] + (x[1] - x[0]) * f; w = (X - 0.5) * 1.0; s.V.append(p + q * w * l * wide - u * hollow * l * (2 * f - 1) ** 2); s.UV.append(uv(X, t * top)); s.C.append([tone * (foot + (1 - foot) * t)] * 3); s.N.append(normal(s.V[-1], u) if normal else UP)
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
WHITE, BROWN = A([1.0, 1, 1]), A([0.3, 0.21, 0.165])
def birch(mat, leaf):
    r = np.random.default_rng(23); y = A([-0.35, -0.05, 0.12, 0.35, 0.8, 1.5, 2.4, 3.3, 4.2, 5.1, 6.0, 6.8, 7.5, 8.1]); x = 0.09 * np.sin(y * 0.8 + 0.4) - 0.035; z = 0.07 * np.sin(y * 0.62 + 2) - 0.064; axis = np.stack([x, y, z], 1); R = 0.128 * (1 - np.clip(y / 8.7, 0, 1)) ** 0.8 + 0.006
    def foot(p, a): low = np.clip(1 - p[1] / 0.55, 0, 1.5); k = (a + 0.5) / (2 * np.pi) * 4; return 1 + 0.04 * np.sin(3 * a + p[1] * 2) + low ** 3 * (0.22 + 1.1 * np.sin(np.pi * (k % 1)) ** 1.6 * [0.7, 1, 0.55, 0.85][int(k) % 4])
    def skin(p, t): h = p[1]; k = 0.4 + 0.6 * np.clip((h + 0.05) / 0.8, 0, 1); f = np.clip((h - 5.2) / 2.4, 0, 1); return (WHITE * (1 - f) + BROWN * 1.3 * f) * k
    on = lambda h: A([np.interp(h, y, x), h, np.interp(h, y, z)]); wood, low, shade = Wood(), Wood(), Wood(); wood.limb(axis, R, 10, skin, foot); ix = [0, 2, 3, 5, 7, 9, 11, 13]; low.limb(axis[ix], R[ix], 6, skin, foot); ix = [0, 4, 8, 13]; shade.limb(axis[ix], R[ix], 4, skin)
    cards = Leaf(); crown = lambda h: 1.62 * np.clip(np.sin(np.pi * np.clip((h - 1.3) / 8.2, 0, 1) ** 0.8), 0, 1) ** 0.7 + 0.15
    def light(p, u): v = unit(A([p[0] * 0.75, 0.5 + 0.8 * p[1] / 9, p[2] * 0.75])); return unit(v * 0.7 + u * 0.3)
    def spray(at, d, l, k): q = np.hypot(at[0], at[2]) / crown(at[1]); cards.card(at, d, r.normal(0, 1, 3) + [0, 0.2, 0], l, lambda a, c, k=int(r.integers(0, 2)): (a + k, c), x=(0.07, 0.93), top=1.0, wide=1, bend=r.uniform(0.35, 1.0), nl=2, tone=np.clip(0.62 + 0.4 * q, 0.6, 1.02) * r.uniform(0.86, 1.12) * k, normal=light, foot=0.8)
    az = 0.0; heights = np.linspace(2.15, 7.75, 19)
    for i, h in enumerate(heights):
        az += 2.39996 + r.normal(0, 0.3); f = (h - 2.15) / 5.6; o = on(h); l = (1.75 * np.sin(np.pi * (0.2 + 0.72 * f)) ** 0.8 + 0.12) * r.uniform(0.8, 1.15); el = 0.6 + 0.45 * f + r.normal(0, 0.1); d = A([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)]); r0 = np.interp(h, y, R) * 0.42
        P, tip = crooked(r, o, d, l, 6, 0.1, 0.1); hue = lambda p, t, o=o: WHITE * 0.75 * np.clip(0.75 - np.linalg.norm(p - o) * 2.2, 0, 1) + BROWN * np.clip(0.25 + np.linalg.norm(p - o) * 2.2, 0, 1); wood.limb(P, r0 * (1 - 0.8 * np.linspace(0, 1, 7)), 5, hue); low.limb(P[::3], (r0 * (1 - 0.8 * np.linspace(0, 1, 7)))[::3], 3, hue)
        spray(P[-1] - tip * 0.12, tip, r.uniform(0.8, 1.0), 1); spray(P[4], unit(tip + r.normal(0, 0.45, 3)), r.uniform(0.75, 0.95), 0.95)
        for k, e in ((2, 1), (3, -1), (5, 1)) if l > 0.9 else ((3, 1),):
            g_ = unit(P[k + 1] - P[k]); s2 = unit(np.cross(g_, UP)) * e; d2 = unit(g_ * 0.6 + s2 * r.uniform(0.6, 1) + UP * r.uniform(-0.1, 0.35)); l2 = l * r.uniform(0.28, 0.45); Q, t2 = crooked(r, P[k], d2, l2, 3, 0.12, 0); wood.limb(Q, r0 * 0.4 * A([1, 0.8, 0.55, 0.3]), 4, lambda p, t: BROWN); spray(Q[-1] - t2 * 0.1, t2, r.uniform(0.72, 0.95), 1)
            if r.random() < 0.6: spray(Q[1], unit(t2 + r.normal(0, 0.6, 3)), r.uniform(0.6, 0.8), 0.9)
    for k in range(5): spray(on(7.6 + 0.1 * k) if k < 4 else on(8.1), A([np.sin(k * 2.4) * 0.45, 1, np.cos(k * 2.4) * 0.45]) if k < 4 else UP, 0.8, 1)
    print('birch: sprays', len(cards.L)); return [wood.mesh('birchwood', mat), low.mesh('birchwood_low', mat), shade.mesh('birchwood_shade', mat), *cards.meshes('birchcrown', leaf, True, 2)]
def sapling(leaf):
    """A young spruce: whorls of boughs, the low ones level and sagging, the high ones held up, each with a shorter one turned down under it, round a thin stem."""
    r = np.random.default_rng(4); c = Leaf(); light = lambda p, u: unit(unit(A([p[0], 0.25 + 0.35 * p[1], p[2]])) * 0.55 + u * 0.45); az = 0.0
    for h in (0.04, 0.10, 0.17, 0.24, 0.31, 0.39, 0.47, 0.55, 0.64, 0.72, 0.80, 0.88):
        n = 5 if h < 0.3 else 4; az += 0.7; reach = (0.56 * (1 - h) ** 0.8 + 0.07) * r.uniform(0.8, 1.08)
        for k in range(n):
            a = az + (k + r.uniform(-0.18, 0.18)) * 2 * np.pi / n; l = reach * r.uniform(0.82, 1.15); el = 0.12 + 0.75 * h + r.normal(0, 0.07); d = A([np.sin(a) * np.cos(el), np.sin(el), np.cos(a) * np.cos(el)]); at = A([0, h + r.uniform(-0.03, 0.03), 0]); flat = np.cross(UP, d); tone = (0.8 + 0.3 * h) * r.uniform(0.9, 1.1)
            c.card(at - d * l * 0.05, d, flat + UP * r.normal(0, 0.16), l, bough(int(r.integers(0, 2)) if l > 0.3 else 3), x=(0.04, 0.96), top=1 if l > 0.3 else 0.66, bend=0.6 - 0.75 * h, hollow=0.09, nl=2, na=2, tone=tone, normal=light, foot=0.55)
            if k % 2 == 0 and h < 0.8: c.card(at - UP * 0.015, d - UP * 0.16, flat + UP * r.choice([-1, 1]) * r.uniform(1.1, 1.9), l * 0.86, bough(2), x=(0.1, 0.9), wide=0.9, bend=0.4, nl=2, na=1, tone=tone * 0.72, normal=light, foot=0.6)
    for a in (0.3, 1.87): c.card([0, 0.72, 0], UP, [np.cos(a), 0, np.sin(a)], 0.36, bough(2), x=(0.06, 0.94), wide=0.42, nl=1, tone=1.0, normal=light)
    print('sapling: cards', len(c.L)); return c.meshes('sapling', leaf, True)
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
def bush(leaf, red):
    r = np.random.default_rng(12); c = Leaf(); light = lambda p, u: unit(unit(A([p[0], 0.3 + 0.4 * p[1], p[2]])) * 0.7 + u * 0.3); spots = []
    for k in range(12): a = k * 2.4 + r.normal(0, 0.2); low = k > 6; el = r.uniform(0.35, 0.7) if low else r.uniform(0.85, 1.35); d = A([np.sin(a) * np.cos(el), np.sin(el), np.cos(a) * np.cos(el)]); side = np.cross(UP, d) + UP * r.normal(0, 0.5); l = r.uniform(0.62, 0.8) if low else r.uniform(0.78, 0.98); c.card(A([np.sin(a), 0, np.cos(a)]) * 0.05 - UP * 0.05, d, side, l, lambda x, y: (x, y), top=0.93, bend=r.uniform(0.0, 0.35), hollow=0.08, nl=2, na=2, tone=(0.75 if low else 1) * r.uniform(0.85, 1.12), normal=light, foot=0.6); spots.append(A(c.V[-9:]))
    V, F, at = [], [], 0; q = A([[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]]) * 1.0; f = A([[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]])
    for s in spots * 2: k = r.integers(3, 6) if r.random() < 0.6 else r.integers(6, 9); m = (s[k] * 0.7 + s[4] * 0.3); m = m + UP * 0.012; V.append(q * 0.0165 + m); F.append(f + at); at += 6
    V = np.concatenate(V); N = np.tile(unit(q), (len(V) // 6, 1)); return c.meshes('bush', leaf, True) + [mesh('berries', b(V), np.concatenate(F), np.zeros((len(V), 2)), np.tile([0.55, 0.012, 0.018], (len(V), 1)), red, b(N))]
def reeds(leaf):
    c = Leaf(); r = np.random.default_rng(2)
    for k in range(5): a = k * 1.26; c.card(A([np.sin(a), 0, np.cos(a)]) * 0.28 * (k > 0) - UP * 0.1, UP + A([r.normal(0, 0.05), 0, r.normal(0, 0.05)]), [np.cos(k * 0.7), 0, np.sin(k * 0.7)], 2.0 * r.uniform(0.88, 1.06), cell(11), x=(0.2, 0.8), top=0.97, bend=0.1, nl=2, foot=0.7)
    return c.meshes('cattail', leaf)
def mat_(name, i, leaf, high, n, crop, spread, lean):
    """A low patch: cards ringed round and leaning out."""
    c = Leaf(); r = np.random.default_rng(i)
    for k in range(n): a = k * 2.4; q = spread * np.sqrt((k + 0.4) / n); d = UP + A([np.sin(a), 0, np.cos(a)]) * lean * r.uniform(0.6, 1.2); c.card(A([np.sin(a), 0, np.cos(a)]) * q - UP * 0.02, d, [np.cos(a + r.normal(0, 0.5)), 0, -np.sin(a)], high * r.uniform(0.8, 1.15), cell(i), x=(0.02, 0.98), top=crop, bend=0.2, nl=1, tone=r.uniform(0.85, 1.1), foot=0.55)
    return c.meshes(name, leaf)
if __name__ == '__main__':
    fresh(); T = f'{WORK}/tex/'; leaf = surface('flora', pic('flora_col', T + 'flora_col.png'), pic('flora_nor', T + 'flora_nor.png', True), 0.8, alpha=True); needle = surface('needles', pic('needles', f'{ART}/needles.webp'), None, 0.75, alpha=True); bark = surface('birch', None); red = surface('red', None, rough=0.3)
    save('flora', [*birch(bark, leaf), *sapling(needle), *bracken(leaf), *tuft('grass', 6, (6, 7), leaf, 0.66, 0.84, 4), *tuft('sedge', 7, (7, 7, 6), leaf, 0.74, 0.9, 4), *bush(leaf, red), *reeds(leaf), *mat_('lingon', 12, leaf, 0.5, 6, 0.46, 0.3, 0.5), *mat_('fireweed', 13, leaf, 1.05, 3, 1.0, 0.16, 0.12), *mat_('fringe', 14, leaf, 0.42, 7, 0.4, 0.34, 1.1)])
