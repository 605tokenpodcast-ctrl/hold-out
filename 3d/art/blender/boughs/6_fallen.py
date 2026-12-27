"""Trees that came down long ago, three of them, each near and far: `torn` pulled over by the wind with its roots and the earth in them stood up on edge, `snapped` broken off above a stump and hung up on it, `sunk` old, in two pieces, going back into the ground with a thinner one fallen across it. game/fallen.glb, on the game's own spruce bark (bark.webp, the `fell` material, which lays the moss and the snow on them).
Game space: metres, y up, about the middle of their tile, lying along x.    blender -b --python 6_fallen.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, json, bpy; from props import *; from common import b, g, mesh; from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
BARK, TORN, ROT, GREY, SOIL, ROOT = (lin(rgb(c)) for c in ('#8f8478', '#e6c698', '#5a4030', '#b3aa9c', '#9c9284', '#b0a698')); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); clamp = lambda x: np.clip(x, 0, 1); mix = lambda a, c, t: a * (1 - t) + c * t
rs = np.random.default_rng(11); WV = [(rs.normal(0, 1, 3) * f, rs.uniform(0, 6.28), k) for f, k, m in ((3., 1., 6), (8., .6, 9), (19., .35, 12)) for _ in range(m)]; WS = sum(k for *_, k in WV) * .32
def rough(p): return sum(k * np.sin(A(p) @ v + f) for v, f, k in WV) / WS                                    # about -1..1
class Tree:
    def __init__(s, low): s.low = low; s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N=None):
        """Its own round skin: smooth where its corners meet, sharp against whatever else is there."""
        V = A(V).reshape(-1, 3); F = [t for f in F for t in ([f] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])])]; F = [f for f in F if np.linalg.norm(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])) > 1e-8]
        if N is None: I = A(F).astype(int); fn = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]); _, ix = np.unique(np.round(V, 4), axis=0, return_inverse=True); ix = ix.ravel(); S = np.zeros((ix.max() + 1, 3)); [np.add.at(S, ix[I[:, k]], fn) for k in range(3)]; N = unit(S[ix])
        s.V.append(V); s.T.append(A(T).reshape(-1, 2)); s.C.append(np.clip(A(C).reshape(-1, 3), 0, 1)); s.N.append(A(N)); s.F += [tuple(int(i) + s.n for i in f) for f in F]; s.n += len(V)
def curve(P, m):
    """`m` places along a smooth line through P."""
    P = A(P); t = np.linspace(0, len(P) - 1, m); out = []
    for x in t: i = min(int(x), len(P) - 2); f = x - i; p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]; out.append(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return A(out)
def round_(B, P, r, n, m, seed, tone=BARK, lump=.05, ends=(None, None), peel=0., turns=1., flat=1., foot=None, paint=None):
    """Wood along P, `r` thick from end to end. `ends`: None, or how far (in its own thickness) the break there stands out in splinters."""
    q = np.random.default_rng(seed); L = curve(P, m); t = np.linspace(0, 1, m); r = np.interp(t, np.linspace(0, 1, len(r)), r); L, T, s, o = frame(L); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; v0 = q.uniform(); f = q.uniform(0, 6.28, 6); V, U, C = [], [], []; jag = q.uniform(0, 1, (2, n)) ** 2
    def at(i, a, k): w = s[i] * np.cos(a) + o[i] * np.sin(a); w = w * [1, flat, 1]; p = L[i] + w * r[i] * k; return p, w
    for i in range(m):
        for j in range(n + 1):
            a = j % n / n * 6.2832; k = 1 + .06 * np.sin(2 * a + f[0] + t[i] * 3) + .05 * np.sin(3 * a + f[1] - t[i] * 5); p, w = at(i, a, k); k += lump * rough(p * 1.0 + f[2]) * (1.6 if foot is None else 1 + 2 * foot * (1 - t[i]) ** 3); p, w = at(i, a, k); e = 0 if i == 0 else 1
            if i in (0, m - 1) and ends[e] is not None: p = p + T[i] * (1 if e else -1) * r[i] * ends[e] * .55 * jag[e, j % n]
            V.append(p); U.append((j / n * turns, v0 + d[i] / 1.15)); bare = clamp((rough(p * .55 + f[3]) - (1 - 2.2 * peel)) * 4) if peel else 0; C.append(mix(tone, GREY, bare) * (.92 + .16 * rough(p * 1.4 + 3)) * (1 if paint is None else paint(p, w)))
    F = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m - 1) for j in range(n)]; F = outward(V, F, np.repeat(L, n + 1, 0)); B.add(V, F, np.c_[A(U)[:, 0], 1 - A(U)[:, 1]], C)
    for e, i in ((0, 0), (1, m - 1)):
        if ends[e] is None: continue
        way, long = (1 if e else -1), ends[e]; rim = [V[i * (n + 1) + j] for j in range(n)]; W, X, K = [], [], []                            # the torn wood inside: pale splinters standing up out of a rotten heart
        for j in range(n + 1): p = rim[j % n]; W.append(p); X.append((j / n * .5, v0)); K.append(TORN * .55)
        if not B.low:
            sp = q.uniform(0, 1, n) ** 1.6
            for j in range(n + 1): a = j % n / n * 6.2832; W.append(L[i] + (s[i] * np.cos(a) + o[i] * np.sin(a)) * r[i] * q.uniform(.60, .74) * [1, flat, 1] + T[i] * way * r[i] * long * (.25 + 1.3 * sp[j % n])); X.append((j / n * .5, v0 + .1)); K.append(TORN * (.75 + .35 * sp[j % n]))
            for j in range(n + 1): W[n + 1 + n] = W[n + 1]
        W.append(L[i] + T[i] * way * r[i] * (.05 if not B.low else long * .5)); X.append((.25, v0 + .2)); K.append(ROT if not B.low else TORN * .7); c = len(W) - 1; k = n + 1; G = [] if B.low else [(j, j + 1, k + j + 1, k + j) for j in range(n)]; base = 0 if B.low else k; G += [(base + j, base + j + 1, c) for j in range(n)]
        B.add(W, outward(W, G, [L[i] - T[i] * way * r[i] * 1.2] * len(W)), X, K)
    return L, T, s, o, r
def limb(B, at, way, l, r, seed, twigs=0, droop=0., tone=None):
    """A dead limb from `at`: crooked, snapped off at its end, with what's left of its twigs."""
    q = np.random.default_rng(seed + 900); way = unit(A(way)); side = unit(np.cross(way, [0, 1, .01])); P = [A(at) - way * r * 1.2]
    for k in (.35, .7, 1.): P.append(A(at) + way * l * k + (side * q.normal(0, .07) + A([0, 1, 0]) * (q.normal(0, .05) - droop * k * k)) * l)
    tone = BARK * q.uniform(.75, 1.1) if tone is None else tone; n, m = (3, 3) if B.low else (5 if r > .022 else 4, 4); round_(B, P, (r * 1.45, r, r * .8, r * .45), n, m, seed, tone, .04, (None, None if B.low else 1.6), .25, .5)
    if B.low: return
    for i in range(twigs):
        k = q.uniform(.30, .95); L = curve(P, 9); p = L[int(k * 8)]; d = unit(way * .7 + side * q.choice([-1, 1]) * q.uniform(.5, 1.) + A([0, 1, 0]) * q.normal(-.1, .3)); ln = l * q.uniform(.22, .45); e = p + d * ln + A([0, -.10 * ln, 0]); rr = max(.005, r * .32); u = unit(np.cross(d, [0, 1, .01])); w = np.cross(d, u); V = [p + (u * np.cos(a) + w * np.sin(a)) * rr for a in (0, 2.094, 4.189)] + [e]; F = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]; B.add(V, outward(V, F, [p] * 4), [(0, 0), (.1, 0), (.2, 0), (.1, ln)], [tone * .9] * 4)
def along(info, x, a):
    """A place on a trunk's skin: `x` 0..1 along it, `a` round it from straight up. And the way out."""
    L, T, s, o, r = info; i = min(int(x * (len(L) - 1)), len(L) - 2); f = x * (len(L) - 1) - i; p, t, rr = L[i] * (1 - f) + L[i + 1] * f, unit(T[i] * (1 - f) + T[i + 1] * f), r[i] * (1 - f) + r[i + 1] * f; up = unit(A([0, 1, 0]) - t * t[1]); sd = np.cross(t, up); w = up * np.cos(a) + sd * np.sin(a); return p + w * rr * .86, w, t
def slab(B, c, ln, wd, turn, tip, seed, tone=BARK):
    """A piece of bark come off, curled as it grew."""
    q = np.random.default_rng(seed + 300); m, n = (2, 2) if B.low else (3, 4); V, U, C = [], [], []; R = rot_y(turn)
    for i in range(m + 1):
        for j in range(n + 1): x, y = i / m - .5, j / n - .5; k = 1 - .3 * abs(2 * x) * q.uniform(.2, 1); z = y * wd * k; h = .30 * wd * (1 - (2 * y) ** 2) + tip * (x + .5) * ln * .3 + .012 * q.normal(); V.append(A(c) + R @ A([x * ln, h, z])); U.append((y * .4, x * ln)); C.append(tone * (.8 + .3 * q.random()))
    F = grid(m + 1, n + 1); F = outward(V, F, [A(c) - [0, .3, 0]] * len(V)); B.add(V, F, U, C)
def rot_y(a): c, s = np.cos(a), np.sin(a); return A([[c, 0, s], [0, 1, 0], [-s, 0, c]])
ground = lambda p, w=None: .52 + .48 * float(step(-.02, .22, p[1]))                                            # dark where it lies on the ground
# ================ torn up by the roots
def torn(B):
    lo = B.low; T = round_(B, [(-1.36, .47, .02), (-.85, .37, .04), (-.2, .275, .0), (.5, .20, -.06), (1.2, .15, -.15), (1.92, .105, -.27)], (.255, .195, .178, .16, .14, .115), 7 if lo else 12, 5 if lo else 10, 3, ends=(None, 1.1), peel=.18, foot=1., paint=ground)
    q = np.random.default_rng(41); c0 = A([-1.47, .47, .02]); ax = unit(A([-1, .16, -.05])); u = unit(np.cross([0, 1, 0], ax)); w = np.cross(ax, u); n = 9 if lo else 20; an = np.arange(n) / n * 6.2832; edge = 1 + .10 * np.sin(2 * an + 1.) + .08 * np.sin(3 * an + 2.2) + .06 * np.sin(5 * an + .4) + q.normal(0, .025, n); V, U, C = [], [], []; rows = ((0, .20), (.62, .17), (.98, .02), (.80, -.13), (.26, -.20)) if lo else ((0, .22), (.36, .23), (.70, .15), (.95, .06), (1.0, -.03), (.80, -.13), (.24, -.22))
    for k, (rr, h) in enumerate(rows):
        for j in range(n + 1): a = j % n / n * 6.2832; R = .66 * rr * (edge[j % n] if rr > .3 else 1); p = c0 + (u * np.cos(a) * .92 + w * np.sin(a)) * R + ax * h; p = p + (ax * .11 + unit(p - c0) * .05) * rough(p * 1.5) * (0 if rr == 0 else 1); p[1] = max(p[1], -.16); V.append(p); U.append((j / n * 2.2, rr * .7 + (h < 0) * .4)); C.append(mix(SOIL, SOIL * [.52, .50, .48], clamp(.5 + .8 * rough(p * 2.3 + 5))) * (.62 + .38 * ground(p)))
    B.add(V, outward(V, grid(len(rows), n + 1), [c0] * len(V)), U, C)
    for i in range(6 if lo else 14):                                                                         # its roots, some snapped, some with the ground still hanging in them
        a = i * 2.4 + q.normal(0, .2); d = u * np.cos(a) + w * np.sin(a); ln = q.uniform(.70, 1.08) * (.72 if d[1] < -.3 else 1); r = q.uniform(.026, .05); s_ = np.cross(ax, d); P = [c0 - ax * .10 + d * .14, c0 + ax * q.uniform(.16, .30) + d * .42 * ln + s_ * q.normal(0, .05), c0 + ax * q.uniform(-.02, .14) + d * .72 * ln + s_ * q.normal(0, .11), c0 + ax * q.uniform(-.14, .14) + d * ln + s_ * q.normal(0, .18) + A([0, -.06, 0])]
        for p in P: p[1] = max(p[1], -.10)
        round_(B, P, (r * 1.5, r, r * .62, r * .28), 3 if lo else 4, 3 if lo else 5, 60 + i, ROOT * q.uniform(.75, 1.15), .10, turns=.5, paint=ground)
        if not lo and i % 2 == 0: p = P[2]; e = p + d * .25 + s_ * q.choice([-1, 1]) * .16 + A([0, -.08, 0]); round_(B, [p, (p + e) / 2 + A([0, .02, 0]), e], (r * .5, r * .32, r * .12), 3, 3, 80 + i, ROOT * .85, .05, turns=.4)
    for i, (x, a, l, r, tw) in enumerate(((.34, .5, .52, .026, 1), (.42, -1.1, .30, .024, 0), (.50, -.25, .72, .028, 3), (.57, 1.35, .62, .024, 2), (.64, -1.5, .66, .026, 2), (.70, .35, .85, .024, 4), (.78, -.8, .50, .02, 2), (.84, 1.2, .56, .02, 2), (.90, .1, .62, .018, 3), (.95, -1.3, .42, .016, 1))):
        if lo and i in (1, 4, 6, 7, 9): continue
        p, w_, t = along(T, x, a); limb(B, p, w_ + t * .55, l, r, i, tw, .10)
# ================ snapped above the ground, and hung up on what's left standing
def snapped(B):
    lo = B.low; round_(B, [(-1.30, -.14, .06), (-1.29, .10, .05), (-1.27, .40, .04), (-1.24, .74, .03)], (.33, .235, .20, .185), 7 if lo else 12, 4 if lo else 7, 21, ends=(None, 1.9), foot=1.6, peel=.12, paint=ground)
    T = round_(B, [(-1.02, .80, .07), (-.55, .66, .06), (.0, .49, .10), (.6, .33, .17), (1.2, .19, .24), (1.88, .10, .30)], (.172, .168, .158, .142, .122, .098), 7 if lo else 12, 5 if lo else 10, 22, ends=(1.9, 1.1), peel=.30, paint=ground)
    q = np.random.default_rng(43)
    for i in range(2 if lo else 5): z = -.10 + .06 * i + q.normal(0, .015); a = A([-1.22 + q.uniform(-.05, .05), .58, z]); e = A([-.62 + q.uniform(-.12, .16), .70 + q.uniform(-.05, .07), z * .9 + .06]); round_(B, [a, A([-1.10, .80 + q.uniform(-.02, .06), z]), e], (.026, .034, .006), 3, 3 if lo else 4, 30 + i, TORN * q.uniform(.6, .95), .06, turns=.3)     # long splinters still holding the two together
    for i, (x, a, l, r, tw) in enumerate(((.22, -.5, .34, .026, 0), (.32, .9, .46, .026, 1), (.40, -1.25, .60, .028, 2), (.48, 2.35, .42, .024, 0), (.52, .15, .74, .026, 4), (.60, -2.2, .34, .024, 0), (.66, 1.15, .74, .024, 3), (.73, -.65, .82, .022, 4), (.81, .45, .66, .02, 3), (.87, -1.45, .60, .018, 2), (.93, .9, .46, .016, 2), (.97, -.2, .44, .014, 1))):
        if lo and i in (0, 3, 5, 8, 9, 10): continue
        p, w_, t = along(T, x, a); limb(B, p, w_ + t * .6, l, r, 40 + i, tw, .08)
    for i, (x, z, ln, wd, tu) in enumerate(((-.92, -.32, .46, .17, .5), (-1.55, .38, .34, .14, 2.2))[:1 if lo else 2]): slab(B, (x, .015, z), ln, wd, tu, .12, i)
# ================ old, and going back into the ground
def sunk(B):
    lo = B.low; dull = mix(BARK, ROT, .32)
    T = round_(B, [(-1.80, .045, .16), (-1.2, .075, .10), (-.5, .085, .04), (.32, .055, .0)], (.205, .222, .215, .20), 7 if lo else 12, 4 if lo else 8, 51, dull, .11, (.7, .8), .42, flat=.88, paint=ground)
    round_(B, [(.60, .035, -.10), (1.1, .045, -.20), (1.72, .02, -.36)], (.185, .178, .15), 7 if lo else 12, 3 if lo else 6, 52, dull * .92, .12, (.8, .7), .46, flat=.86, paint=ground)
    X = round_(B, [(-1.02, .02, 1.02), (-.62, .17, .62), (-.22, .315, .20), (.18, .36, -.24), (.62, .33, -.74), (1.05, .26, -1.24)], (.088, .084, .078, .070, .060, .046), 5 if lo else 8, 5 if lo else 8, 53, BARK, .06, (1.2, 1.4), .30, .5, paint=ground)
    for i, (x, a, l, r, tw) in enumerate(((.30, .7, .24, .016, 0), (.42, -1.0, .40, .017, 1), (.55, .4, .55, .018, 3), (.66, -.9, .50, .016, 2), (.76, 1.2, .42, .015, 2), (.86, -.2, .46, .013, 2))):
        if lo and i in (0, 1, 4): continue
        p, w_, t = along(X, x, a); limb(B, p, w_ + t * .6, l, r, 70 + i, tw, .06)
    for i, (x, a, l, r) in enumerate(((.22, .35, .16, .03), (.50, -.9, .20, .032), (.74, .6, .13, .028))[:1 if lo else 3]): p, w_, t = along(T, x, a); limb(B, p, w_ + t * .3, l, r, 80 + i, 0, 0, GREY * .8)
    for i, (x, z, ln, wd, tu, tip) in enumerate(((-1.25, .36, .52, .20, .15, -.1), (-.45, -.27, .44, .18, -.3, .15), (.46, .14, .30, .16, 1.0, .2), (1.15, .06, .40, .17, -.25, -.1))[:2 if lo else 4]): slab(B, (x, .02, z), ln, wd, tu, tip, 10 + i, dull)
    q = np.random.default_rng(47)
    for i in range(0 if lo else 6):                                                                          # shelf fungus along its side
        p, w_, t = along(T, .30 + i * .085 + q.uniform(-.02, .02), 1.12 + q.normal(0, .14)); r = q.uniform(.035, .062); up = A([0, 1, 0]); o_ = unit(w_ * [1, .15, 1]); V = [p + up * r * .10] + [p + o_ * r * 1.25 * np.sin(k) + t * r * np.cos(k) - up * r * .18 for k in np.linspace(0, np.pi, 6)] + [p - up * r * .5]; F = [(0, k, k + 1) for k in range(1, 6)] + [(7, k + 1, k) for k in range(1, 6)]; B.add(V, outward(V, F, [p + o_ * r * .4 - up * r * .15] * 8), [(.1 * k, .05 * k) for k in range(8)], [TORN * .55] + [TORN * 1.05] * 6 + [TORN * .8])
raw = {}
for name, make in (('torn', torn), ('snapped', snapped), ('sunk', sunk)):
    for low in (False, True): B = Tree(low); make(B); raw[name + ('_low' if low else '')] = [np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N)]
z = np.sqrt(1 - (np.arange(32) + .5) / 32); a = np.arange(32) * 2.39996; DIR = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
for name, (V, F, T, C, N) in raw.items():                                                                    # darker where it's closed in: under limbs, among the roots, along the ground
    Vs = V.tolist() + [[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]]; k = len(V); tree = BVHTree.FromPolygons(Vs, F.tolist() + [[k, k + 1, k + 2], [k, k + 2, k + 3]]); reach = .35
    for i in range(len(V)):
        t = np.cross(N[i], [0, 0, 1] if abs(N[i][2]) < .9 else [1, 0, 0]); t /= max(1e-9, np.linalg.norm(t)); u = np.cross(N[i], t); s = 0; at = Vector(V[i] + N[i] * .012)
        for d in DIR:
            hit = tree.ray_cast(at, Vector(t * d[0] + u * d[1] + N[i] * d[2]), reach)[3]
            if hit is not None: s += 1 - hit / reach
        C[i] *= max(.5, 1 - .7 * s / len(DIR))
bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (V, F, T, C, N) in raw.items(): o = mesh(name, b(V), F, T, np.clip(C, 0, 1), None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'fallen.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); bpy.ops.wm.save_as_mainfile(filepath=WK + 'fallen.blend')
json.dump({k: dict(kind='fell', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(np.clip(C, 0, 1), 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, T, C, N) in raw.items()}, open(WK + 'fallen.json', 'w'))
print('INFO triangles', {k: (len(v[1]), len(v[0]), np.round(v[0].min(0), 2).tolist(), np.round(v[0].max(0), 2).tolist()) for k, v in raw.items()}, os.path.getsize(OUT + 'fallen.glb'), round(time.time() - T0, 1)); print('DONE')
