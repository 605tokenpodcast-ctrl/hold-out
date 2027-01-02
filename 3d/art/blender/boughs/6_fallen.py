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
def round_(B, P, r, n, m, seed, tone=BARK, lump=.05, ends=(None, None), peel=0., turns=1., flat=1., foot=None, paint=None, grain=1.):
    """Wood along P, `r` thick from end to end. `ends`: None, or how far (in its own thickness) the break there stands out in splinters."""
    q = np.random.default_rng(seed); L = curve(P, m); t = np.linspace(0, 1, m); r = np.interp(t, np.linspace(0, 1, len(r)), r); L, T, s, o = frame(L); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; v0 = q.uniform(); f = q.uniform(0, 6.28, 6); V, U, C = [], [], []; jag = q.uniform(0, 1, (2, n)) ** 2
    def at(i, a, k): w = s[i] * np.cos(a) + o[i] * np.sin(a); w = w * [1, flat, 1]; p = L[i] + w * r[i] * k; return p, w
    for i in range(m):
        for j in range(n + 1):
            a = j % n / n * 6.2832; k = 1 + .06 * np.sin(2 * a + f[0] + t[i] * 3) + .05 * np.sin(3 * a + f[1] - t[i] * 5); p, w = at(i, a, k); k += lump * rough(p * 1.0 + f[2]) * (1.6 if foot is None else 1 + 2 * foot * (1 - t[i]) ** 3); p, w = at(i, a, k); e = 0 if i == 0 else 1
            if i in (0, m - 1) and ends[e] is not None: p = p + T[i] * (1 if e else -1) * r[i] * ends[e] * .55 * jag[e, j % n]
            V.append(p); U.append((j / n * turns, v0 + d[i] / 1.15 / grain)); bare = clamp((rough(p * .55 + f[3]) - (1 - 2.2 * peel)) * 4) if peel else 0; C.append(mix(tone, GREY, bare) * (.92 + .16 * rough(p * 1.4 + 3)) * (1 if paint is None else paint(p, w)))
    F = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m - 1) for j in range(n)]; F = outward(V, F, np.repeat(L, n + 1, 0)); B.add(V, F, np.c_[A(U)[:, 0], 1 - A(U)[:, 1]], C)
    for e, i in ((0, 0), (1, m - 1)):
        if ends[e] is not None: broken(B, L[i], T[i] * (1 if e else -1), s[i], o[i], r[i], ends[e], [V[i * (n + 1) + j] for j in range(n)], np.random.default_rng(seed * 2 + e + 500), flat, v0)
    return L, T, s, o, r
def broken(B, c, out, s, o, r, long, rim, q, flat=1., v0=0.):
    """Where wood broke across: the bark's own ragged edge (`rim`), the wood inside a step lower and rough, and out of it many thin splinters, longest down the side that let go last."""
    n = len(rim); big = r > .06 and not B.low; at = lambda a, k, h: c + (s * np.cos(a) + o * np.sin(a)) * r * k * [1, flat, 1] + out * r * h; last = q.uniform(0, 6.28); lift = lambda a: clamp(.5 + .5 * np.cos(a - last)) ** 1.5
    inner = n * 2 if big else n; W = [rim[j % n] for j in range(n + 1)]; X = [(j / n * .5, v0) for j in range(n + 1)]; K = [TORN * .42] * (n + 1)
    if not big:                                                                                              # small or far off: a short ragged tooth
        if r < .06: W.append(at(last, .3, long * (.5 if B.low else .8))); X.append((.25, v0 + .2)); K.append(TORN * .7); B.add(W, outward(W, [(j, j + 1, n + 1) for j in range(n)], [c - out * r * 1.2] * len(W)), X, K); return
        W.append(at(0, 0, -.25)); X.append((.25, v0 + .2)); K.append(TORN * .55); B.add(W, outward(W, [(j, j + 1, n + 1) for j in range(n)], [c - out * r * 1.6] * len(W)), X, K)      # a trunk far off: hollowed where it broke, and three long teeth of wood down one side of it, never a cone
        for i in range(3): a = last + (i - 1) * .8; f = at(a - .42, .86, -.25), at(a + .42, .86, -.25), at(a, .50, -.25), at(a, .80, long * (.9, 1.25, .6)[i]); B.add(f, outward(f, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [at(a, .7, -.3)] * 4), [(.1, v0), (.3, v0), (.2, v0), (.2, v0 + long * r)], [TORN * .6] * 3 + [TORN])
        return
    rise = (A([0, 1, 0]) - out * out[1]) * r                                                                 # (a hollow in a trunk that lies rots upward: its floor stays clear of the ground)
    rows = ((.84, -.10, .50), (.60, .10, .80), (.32, -.02, .36), (.25, -.46, .0))                            # out from under the bark, over sound wood, in to the rotten heart
    for k, h, t in rows:
        for j in range(n + 1): a = j / n * 6.2832; u = q.uniform(-1, 1, 3); W.append(at(a + u[0] * .12, k + u[1] * .05, h + u[2] * .13 + .55 * long * lift(a) * (k < .8) * (t > 0) * k) + rise * .24 * (k < .5)); X.append((j / n * .5, v0 + .06 * (1 - k))); K.append(mix(ROT, TORN, t) * (.85 + .2 * u[2]) * (1 if k > .5 else .12 * (t > 0)))
        W[-1] = W[-1 - n]; K[-1] = K[-1 - n]
    W.append(at(0, 0, -.60) + rise * .24); X.append((.25, v0 + .2)); K.append(ROT * 0); G = [(k * (n + 1) + j, k * (n + 1) + j + 1, (k + 1) * (n + 1) + j + 1, (k + 1) * (n + 1) + j) for k in range(len(rows)) for j in range(n)] + [(len(rows) * (n + 1) + j, len(rows) * (n + 1) + j + 1, len(W) - 1) for j in range(n)]
    B.add(W, outward(W, G, [c - out * r * 6] * len(W)), X, K)
    def sheet(k, a0, wide, m, high, seed_):                                                                  # wood that tore off in a sheet along its years: whole at its foot, run out in teeth of every length
        V, X, K = [], [], []; u0 = q.uniform(0, .8)
        for j in range(m + 1):
            f = j / m; a = a0 + (f - .5) * wide; tooth = (q.uniform(.5, 1.) ** 1.5 if j % 2 else q.uniform(.05, .45)) * np.sin(np.pi * np.clip(f, .07, .93)) ** .5; h = long * r * high * tooth; w_ = s * np.cos(a) + o * np.sin(a); foot_ = at(a, k, -.30); top = at(a + q.normal(0, .05), k + .10 * tooth * q.uniform(-.4, 1.), -.02) + out * h; half = foot_ * .45 + top * .55 + w_ * r * .02 * q.normal()
            V += [foot_, half, top, top - w_ * r * .012, half - w_ * r * .07, foot_ - w_ * r * .09]; t = q.uniform(.78, 1.08); X += [(u0 + f * wide * .16, v0), (u0 + f * wide * .16, v0 + h * .5), (u0 + f * wide * .16, v0 + h)] * 1 + [(u0 + f * wide * .16, v0 + h), (u0 + f * wide * .16, v0 + h * .5), (u0 + f * wide * .16, v0)]; K += [TORN * .5 * t, TORN * .85 * t, TORN * 1.05 * t, TORN * t, TORN * .7 * t, TORN * .35 * t]
        F = [(j * 6 + c_, j * 6 + 6 + c_, j * 6 + 7 + c_, j * 6 + 1 + c_) for j in range(m) for c_ in (0, 1, 2, 3, 4)]; mid = [(V[i // 6 * 6 + i % 6] + V[i // 6 * 6 + 5 - i % 6]) * .5 for i in range(len(V))]; B.add(V, outward(V, F, mid), X, K)
    for i in range(5 if long > 1 else 3):                                                                                 # most of it on the side that let go last, the tallest outermost
        a0 = last + (i - 2) * .95 + q.normal(0, .25); hi = .22 + 1.15 * lift(a0); sheet(.84 - .02 * (i % 3), a0, q.uniform(.7, 1.25), 7, hi * q.uniform(.8, 1.05), i)
    for i in range(3 if long > 1 else 1): a0 = last + q.normal(0, .9); sheet(q.uniform(.35, .68), a0, q.uniform(.9, 1.6), 6, (.15 + .75 * lift(a0)) * q.uniform(.6, 1.), i)
    for i in range(int(5 + 30 * r)):                                                                         # and a few that stand alone: thin wedges, flat to the way the tree grew
        a = last + q.normal(0, 1.); k = np.sqrt(q.uniform(.12, .75)); l = long * r * (.15 + .9 * lift(a) * q.uniform(.4, 1.)); w = r * q.uniform(.03, .10); w_ = s * np.cos(a) + o * np.sin(a); d = o * np.cos(a) - s * np.sin(a); lean = w_ * q.normal(.08, .14) + d * q.normal(0, .16)
        p = at(a, k, -.15); e = p + (out + lean) * (l + .15 * r); mid = p + (out + lean * .6) * l * .55; t = q.uniform(.72, 1.12); u0 = q.uniform(0, .9); V = [p - d * w, p + d * w, p + w_ * w * .6, mid - d * w * .75, mid + d * w * .7, mid + w_ * w * .4, e]
        F = [(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4), (2, 0, 3), (2, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]; B.add(V, outward(V, F, [(p + w_ * w * .2) + (out + lean) * np.dot(A(v) - p, out) for v in V]), [(u0 + (.03, 0, .05)[j % 3] * (j < 6), v0 + (0, .5, 1)[j // 3] * l) for j in range(7)], [TORN * t * (.62, .95, 1.1)[j // 3] for j in range(7)])
def limb(B, at, way, l, r, seed, twigs=0, droop=0., tone=None):
    """A dead limb from `at`: crooked, thick where it grew out, with knots, snapped off at its end, and what's left of its twigs, each round: you may stand right beside it."""
    q = np.random.default_rng(seed + 900); way = unit(A(way)); side = unit(np.cross(way, [0, 1, .01])); P = [A(at) - way * r * 1.2]
    for k in (.35, .7, 1.): P.append(A(at) + way * l * k + (side * q.normal(0, .07) + A([0, 1, 0]) * (q.normal(0, .05) - droop * k * k)) * l)
    tone = BARK * q.uniform(.75, 1.1) if tone is None else tone
    if B.low: round_(B, P, (r * 1.45, r, r * .8, r * .45), 3, 3, seed, tone, .04, (None, None), .25, .5); return
    n, m = (8 if r > .022 else 6), (9 if l > .5 else 7); z = np.random.default_rng(seed + 7000); L = curve(P, m); u_, w_ = side, np.cross(way, side); th = np.interp(np.linspace(0, 1, m), (0, .12, .35, .7, 1), (1.75, 1.15, 1., .8, .5)) * r
    for i in range(1, m - 1): L[i] = L[i] + (u_ * z.normal(0, .30) + w_ * z.normal(0, .30)) * r; th[i] *= 1 + .16 * (i % 2) * z.uniform(.2, 1)           # crooked from knot to knot, and thicker at them
    round_(B, L, th, n, m, seed, tone, .07, (None, None), .25, .5); e, t = L[-1], unit(L[-1] - L[-2]); a_ = unit(np.cross(t, [.01, 1, 0])); b_ = np.cross(t, a_); R = th[-1]; last = z.uniform(0, 6.28)
    # Where it snapped: bare wood in the bark's ring, drawn out into splinters down the side that let go last.
    out = lambda a, k, h: e + (a_ * np.cos(a) + b_ * np.sin(a)) * R * k + t * R * h; ang = np.arange(n) / n * 6.2832; long = [.35 + 2.6 * clamp(.5 + .5 * np.cos(x - last)) ** 2 * z.uniform(.5, 1.1) for x in ang]; V = [out(x, 1.0, -.10) for x in ang] + [out(x + .2, .74, g_) for x, g_ in zip(ang, long)] + [out(0, 0, -.15)]
    F = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [(n + k, n + (k + 1) % n, 2 * n) for k in range(n)]; B.add(V, outward(V, F, [e - t * R * 2.5] * len(V)), [(k / n * .25, 0) for k in range(n)] + [(k / n * .25, .05) for k in range(n)] + [(.12, .1)], [TORN * .45] * n + [TORN * .85] * n + [TORN * .35])
    for i in range(twigs):
        k = q.uniform(.30, .95); C = curve(P, 9); p = C[int(k * 8)]; d = unit(way * .7 + side * q.choice([-1, 1]) * q.uniform(.5, 1.) + A([0, 1, 0]) * q.normal(-.1, .3)); ln = l * q.uniform(.22, .45); rr = max(.005, r * .32); p = L[int(np.argmin(np.linalg.norm(L - p, axis=1)))]; g_ = unit(np.cross(d, [z.normal(), z.normal(), z.normal()]))
        D = [p, p + d * ln * .36 + g_ * ln * .05, p + d * ln * .70 - g_ * ln * .07 - A([0, .03 * ln, 0]), p + d * ln + g_ * ln * .04 - A([0, .10 * ln, 0])]; round_(B, D, (rr * 1.25, rr, rr * .75, rr * .22), 4, 4, seed * 31 + i, tone * .92, .05, (None, None), .2, .25)
def along(info, x, a):
    """A place on a trunk's skin: `x` 0..1 along it, `a` round it from straight up. And the way out."""
    L, T, s, o, r = info; i = min(int(x * (len(L) - 1)), len(L) - 2); f = x * (len(L) - 1) - i; p, t, rr = L[i] * (1 - f) + L[i + 1] * f, unit(T[i] * (1 - f) + T[i + 1] * f), r[i] * (1 - f) + r[i + 1] * f; up = unit(A([0, 1, 0]) - t * t[1]); sd = np.cross(t, up); w = up * np.cos(a) + sd * np.sin(a); return p + w * rr * .86, w, t
def rot_y(a): c, s = np.cos(a), np.sin(a); return A([[c, 0, s], [0, 1, 0], [-s, 0, c]])
ground = lambda p, w=None: .52 + .48 * float(step(-.02, .22, p[1]))                                            # dark where it lies on the ground
# ================ torn up by the roots
def torn(B):
    lo = B.low; T = round_(B, [(-1.36, .47, .02), (-.85, .37, .04), (-.2, .275, .0), (.5, .20, -.06), (1.2, .15, -.15), (1.92, .105, -.27)], (.255, .195, .178, .16, .14, .115), 7 if lo else 12, 5 if lo else 10, 3, ends=(None, 1.1), peel=.18, foot=1., paint=ground)
    # What came up with it: a wide thin plate of earth, torn at its rim where the roots that held it let go: it reaches out along each great root and is broken away between them. On the trunk's side it's still the forest's
    # floor (greener than it's red, which `LYING` takes for moss), with those roots running out over it from the foot, as thick as an arm, past the rim, and snapped; on the other it's dark clods, stones, hollows, the roots
    # that ran along under it and the stubs of those that went down. Turf hangs over its rim, fine roots hang everywhere, and what fell off it lies in front.
    q = np.random.default_rng(41); c0 = A([-1.47, .60, .02]); ax = unit(A([-1, .16, -.05])); u = unit(np.cross([0, 1, 0], ax)); w = np.cross(ax, u); u = u * 1.22; up_ = A([0, 1, 0]); gr = lambda p: [p[0], max(p[1], -.14), p[2]]; R0 = 1.0
    great = np.arange(9) * 6.2832 / 9 + q.normal(0, .17, 9) + .2; far_ = q.uniform(.82, 1.12, 9); turned = lambda a, b: (a - b + 3.1416) % 6.2832 - 3.1416
    hold = lambda a: max(f * np.exp(-(turned(a, g_) / .40) ** 2) for g_, f in zip(great, far_)); reach_ = lambda a: (.77 + .23 * hold(a)) * (1 + .08 * np.cos(4 * a))
    an = np.arange(90) / 90 * 6.2832; edge = A([reach_(x) for x in an]) + .04 * np.sin(5 * an + 2.) + .035 * np.sin(11 * an + 1.) * np.sin(3 * an) + q.normal(0, .040, 90) - .09 * (q.random(90) < .20)
    if lo: an = np.arange(30) / 30 * 6.2832; edge = .95 + (edge.reshape(30, 3).mean(1) - .95) * .5 + .05 * (-1) ** np.arange(30) * q.uniform(.5, 1.3, 30)      # far off: as round as the turf and the roots make it look from there, by turns reaching out and torn in
    n = len(an); V, U, C, K = [], [], [], []
    rows = ((0, .15), (.60, .12), (1., .0), (.66, -.06), (.20, -.08)) if lo else ((0, .15), (.16, .155), (.32, .145), (.47, .125), (.61, .11), (.73, .09), (.84, .065), (.93, .035), (1.0, .0), (.95, -.045), (.70, -.065), (.20, -.08))
    for k, (rr, h) in enumerate(rows):
        for j in range(n + 1):
            a = an[j % n]; d = u * np.cos(a) + w * np.sin(a); face, back = h > .01 and rr > 0, h < -.01; p = c0 + d * R0 * rr * (1 + (edge[j % n] - 1) * rr ** 1.5) + ax * h; clod = np.clip(rough(p * 1.1 + 1) * .5 + rough(p * 3.2 + 2) * .8, -1, 1) if face else rough(p * 1.7)
            ridge = .07 * (hold(a) - .45) * np.sin(3.1416 * min(rr, .97)) if face else 0; p = p + ax * ((.10 if face else .020) * clod * (0 if back and rr < .3 else 1) + ridge) + d * .05 * rough(p * 3.1 + 7) * (rr > .5) - ax * .05 * (rr > .88) * max(0, rough(p * 1.6 + 5))
            V.append(gr(p)); K.append(A(V[-1]) - ax * .5 * np.sign(h - .005) * (rr < .96) - d * .5 * (rr >= .9)); U.append((j / n * 2.2, rr * .9 + (h < 0) * .4)); t = (.46 + .54 * clamp(.5 + .9 * clod)) * (.72 + .28 * ground(p)) * (.28 if back else .17); C.append(A([t, t * (1.7 if back else 1.), t]))
    B.add(V, outward(V, grid(len(rows), n + 1), K), U, C)
    B.snow = [np.vstack(B.V), A(B.F).astype(int)]                                                            # (snow lies on these, not on the roots: ../logsnow)
    def lump(c, size, turn, t, seed, loose=1.):
        """A stone or a clod: `t` how light; its picture goes round it more than once, as the plate's does, which tells the game it's earth."""
        e = np.random.default_rng(seed); k, m = (4, 2) if lo else (8, 5); R = rot_y(turn); V, U, C = [], [], []
        for i in range(m + 1):
            for j in range(k + 1): a, b_ = j % k / k * 6.2832, (i / m - .5) * 3.1416; v = A([np.cos(a) * np.cos(b_), np.sin(b_), np.sin(a) * np.cos(b_)]); v = v * (1 + .30 * rough(v * 1.1 + seed)) * size; v = A(c) + R @ v; V.append(v); U.append((j / k * 2.2, i / m)); g_ = t * (.72 + .28 * np.sin(b_)); C.append([g_, g_, g_ * loose])
        B.add(V, outward(V, grid(m + 1, k + 1), [A(c)] * len(V)), U, C)
    for i in range(0 if lo else 15):                                                                         # stones held in it, and clods about to fall
        a = q.uniform(0, 6.28); rr = q.uniform(.2, .8); d = u * np.cos(a) + w * np.sin(a); z = q.uniform(.045, .12); at = c0 + d * R0 * rr * reach_(a) + ax * (.15 - .05 * rr); lump(gr(at), (z * .8, z * q.uniform(.6, .9), z * q.uniform(.9, 1.3)), q.uniform(0, 3), q.uniform(.35, .55) if i % 3 == 0 else q.uniform(.10, .18), 70 + i)
    for i in range(0 if lo else 22):                                                                         # what fell off it: clods and a few stones, thick at its foot, half in the ground
        out = q.random() ** 2 * .75; z = q.uniform(.035, .095) * (1.15 - .6 * out); lump((c0[0] - .16 - out, z * .12, c0[2] + q.uniform(-.75, .75) * (1 - .3 * out)), (z * 1.1, z * .62, z * q.uniform(.8, 1.4)), q.uniform(0, 3), q.uniform(.35, .5) if i % 5 == 0 else q.uniform(.15, .22), 90 + i, 2.)       # (bluer than it's red: `LYING` lets snow cover these whole)
    for i in range(0 if lo else 15):                                                                         # the forest's floor hanging over the torn rim like the edge of a rug
        a = q.uniform(-.35, 3.5); d = u * np.cos(a) + w * np.sin(a); s_ = np.cross(ax, d); e = c0 + d * R0 * reach_(a) * .93 - ax * .03; wd, l2 = q.uniform(.07, .16), q.uniform(.10, .24); V, U, C = [], [], []
        for j in range(4):
            f = j / 3; p = e + (ax * q.uniform(.2, .9) + d * (.6 - f)) * l2 * f - up_ * l2 * f * f * 1.1
            for g_ in (-1, 0, 1): V.append(gr(p + s_ * g_ * wd * (1 - .55 * f) * q.uniform(.7, 1.2) + ax * .02 * (g_ == 0))); U.append((1.2 + g_ * .2, f)); t = .24 - .10 * f; C.append([t, t * (1.7 - .6 * f), t])
        F = grid(4, 3); B.add(V, outward(V, F, [A(v) - d * .2 - up_ * .2 for v in V]), U, C)
    def root(P, r, k, tone): P = [gr(p_ + ax * (.05 if lo and len(P) > 3 else 0)) for p_ in P]; r = [x * (1.35 if lo else 1) for x in r]; round_(B, P, r, k, (4 if len(P) > 3 else 2) if lo else len(P) * 2 - 1, 60 + int(q.integers(900)), tone, .12, turns=.4, paint=ground, grain=1.3)
    for i in range(9):
        a = great[i]; d = u * np.cos(a) + w * np.sin(a); s_ = np.cross(ax, d); ln = R0 * far_[i] * q.uniform(1.02, 1.28) * (1.12 if lo else 1); r = q.uniform(.046, .070); sway = q.normal(0, .10); tone = ROOT * q.uniform(.50, .80); b_ = c0 - ax * .09; snap = q.uniform(.22, .5)
        P = [b_ - ax * .20 + d * .08, b_ - ax * .05 + d * .24, b_ + ax * .005 + d * .50 * ln + s_ * sway * .4, b_ + ax * q.uniform(.01, .06) + d * .80 * ln + s_ * sway, b_ + ax * q.uniform(.0, .20) + d * ln + s_ * sway * 1.7 - up_ * .05]; root(P, (r * 1.9, r * 1.45, r * .95, r * .62, r * snap), 3 if lo else 7, tone)
        for k in range(i % 2 if lo else 4):
            j = [2, 3, 3, 2][k]; e = P[j]; g_ = unit(d * .9 + s_ * (1 if (k + i) % 2 else -1) * q.uniform(.4, 1.0) + ax * q.uniform(.0, .4)); l2 = q.uniform(.22, .48); root([e, e + g_ * l2 * .5 + up_ * .01, e + g_ * l2 - up_ * l2 * q.uniform(.10, .45)], (r * .55, r * .34, r * .10), 3, tone * q.uniform(.8, 1.1))
    for i in range(7 if lo else 14):                                                                         # the ones underneath: some run out along the earth, half in it, some went down and are snapped
        a = i * 2.4 + q.normal(0, .2); d = u * np.cos(a) + w * np.sin(a); s_ = np.cross(ax, d); r = q.uniform(.022, .050); tone = ROOT * q.uniform(.40, .70); l = q.uniform(.75, 1.1) * R0
        P = [c0 + ax * .10 + d * .05, c0 + ax * .19 + d * .22 + s_ * q.normal(0, .03), c0 + ax * .16 + d * .48 * l + s_ * q.normal(0, .08), c0 + ax * .10 + d * .76 * l + s_ * q.normal(0, .13), c0 + ax * q.uniform(.04, .20) + d * .98 * l + s_ * q.normal(0, .18) - up_ * .05] if i % 3 else [c0 + ax * .04 + d * .10 * (1 + i % 5), c0 + ax * .22 + d * (.06 + .13 * (1 + i % 5)), c0 + ax * q.uniform(.32, .46) + d * (.10 + .15 * (1 + i % 5)) - up_ * .05]
        root(P, (r * 1.5, r * 1.2, r * .9, r * .55, r * .2) if i % 3 else (r * 1.3, r, r * .6), 3 if lo else 6, tone)
    for i in range(4 if lo else 44):                                                                         # fine ones, hanging in strands, most from under the rim
        a = q.uniform(-.5, 3.6); rr = q.uniform(.55, 1.0) ** .6; d = u * np.cos(a) + w * np.sin(a); e = c0 + d * R0 * rr * reach_(a) + ax * (.12 - .10 * rr); l2 = q.uniform(.14, .46); r = q.uniform(.010, .019); g_ = unit(ax * q.uniform(.3, .9) + d * q.uniform(-.1, .5) + q.normal(0, .25, 3))
        round_(B, [gr(e), gr(e + g_ * l2 * .28 - up_ * l2 * .15), gr(e + g_ * l2 * .36 - up_ * l2 * q.uniform(.6, 1.))], (r, r * .7, r * .15), 3, 3 if lo else 4, 60 + i, ROOT * q.uniform(.35, .7), .1, turns=.4, grain=1.3)
    q2 = np.random.default_rng(77)
    for i in range(0 if lo else 13):                                                                         # the trunk's side: thin roots that wind over the floor between the great ones, in and out of it
        a = i * 2.4 + q2.normal(0, .25); d = u * np.cos(a) + w * np.sin(a); s_ = np.cross(ax, d); r = q2.uniform(.012, .024); tone = ROOT * q2.uniform(.55, .95); l = q2.uniform(.7, 1.05) * R0; b_ = c0 - ax * .085; wind = q2.normal(0, .09, 4)
        root([b_ + d * .22, b_ - ax * .012 + d * .42 * l + s_ * wind[0], b_ + ax * .030 + d * .62 * l + s_ * (wind[0] + wind[1]), b_ + ax * .020 + d * .82 * l + s_ * (wind[0] + wind[1] + wind[2]), b_ + ax * .06 + d * 1.04 * l + s_ * wind.sum() - up_ * .04], (r * 1.4, r * 1.1, r, r * .7, r * .25), 4, tone)
    for i in range(0 if lo else 8):                                                                          # and stones held in it
        a = q2.uniform(0, 6.28); rr = q2.uniform(.35, .85); d = u * np.cos(a) + w * np.sin(a); z = q2.uniform(.035, .085); lump(gr(c0 + d * R0 * rr * reach_(a) - ax * (.055 - .02 * rr)), (z * .8, z * q2.uniform(.6, .9), z * q2.uniform(.9, 1.3)), q2.uniform(0, 3), q2.uniform(.30, .5), 130 + i)
    for i, (x, a, l, r, tw) in enumerate(((.34, .5, .52, .026, 1), (.42, -1.1, .30, .024, 0), (.50, -.25, .72, .028, 3), (.57, 1.35, .62, .024, 2), (.64, -1.5, .66, .026, 2), (.70, .35, .85, .024, 4), (.78, -.8, .50, .02, 2), (.84, 1.2, .56, .02, 2), (.90, .1, .62, .018, 3), (.95, -1.3, .42, .016, 1))):
        if lo and i in (1, 4, 6, 7, 9): continue
        p, w_, t = along(T, x, a); limb(B, p, w_ + t * .55, l, r, i, tw, .10)
# ================ snapped above the ground, and hung up on what's left standing
def snapped(B):
    lo = B.low; round_(B, [(-1.30, -.14, .06), (-1.29, .10, .05), (-1.27, .40, .04), (-1.24, .74, .03)], (.33, .235, .20, .185), 9 if lo else 12, 5 if lo else 7, 21, ends=(None, 1.9), foot=.6 if lo else 1.6, peel=.12, paint=ground)
    T = round_(B, [(-1.02, .80, .07), (-.55, .66, .06), (.0, .49, .10), (.6, .33, .17), (1.2, .19, .24), (1.88, .10, .30)], (.172, .168, .158, .142, .122, .098), 7 if lo else 12, 5 if lo else 10, 22, ends=(1.9, 1.1), peel=.30, paint=ground)
    q = np.random.default_rng(43)
    for i in range(2 if lo else 5): z = -.10 + .06 * i + q.normal(0, .015); a = A([-1.22 + q.uniform(-.05, .05), .58, z]); e = A([-.62 + q.uniform(-.12, .16), .70 + q.uniform(-.05, .07), z * .9 + .06]); round_(B, [a, A([-1.10, .80 + q.uniform(-.02, .06), z]), e], (.026, .034, .006), 3, 3 if lo else 4, 30 + i, TORN * q.uniform(.6, .95), .06, turns=.3)     # long splinters still holding the two together
    for i, (x, a, l, r, tw) in enumerate(((.22, -.5, .34, .026, 0), (.32, .9, .46, .026, 1), (.40, -1.25, .60, .028, 2), (.48, 2.35, .42, .024, 0), (.52, .15, .74, .026, 4), (.60, -2.2, .34, .024, 0), (.66, 1.15, .74, .024, 3), (.73, -.65, .82, .022, 4), (.81, .45, .66, .02, 3), (.87, -1.45, .60, .018, 2), (.93, .9, .46, .016, 2), (.97, -.2, .44, .014, 1))):
        if lo and i in (0, 3, 5, 8, 9, 10): continue
        p, w_, t = along(T, x, a); limb(B, p, w_ + t * .6, l, r, 40 + i, tw, .08)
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
    q = np.random.default_rng(47)
    for i in range(0 if lo else 6):                                                                          # shelf fungus along its side
        p, w_, t = along(T, .30 + i * .085 + q.uniform(-.02, .02), 1.12 + q.normal(0, .14)); r = q.uniform(.035, .062); up = A([0, 1, 0]); o_ = unit(w_ * [1, .15, 1]); V = [p + up * r * .10] + [p + o_ * r * 1.25 * np.sin(k) + t * r * np.cos(k) - up * r * .18 for k in np.linspace(0, np.pi, 6)] + [p - up * r * .5]; F = [(0, k, k + 1) for k in range(1, 6)] + [(7, k + 1, k) for k in range(1, 6)]; B.add(V, outward(V, F, [p + o_ * r * .4 - up * r * .15] * 8), [(.1 * k, .05 * k) for k in range(8)], [TORN * .55] + [TORN * 1.05] * 6 + [TORN * .8])
# ================ dead on its feet: a spruce the beetles had, its bark coming away from the silver wood, limbs hanging, its top gone
# Colours here say something else (`STANDING` in src/plants.ts reads them): red and green how light it is, blue against them how bare of bark (nought: all bark; level: bare wood).
SNAGX = lambda y: A([.05 * np.sin(y * .7), 0, .06 * np.sin(y * .5 + 1) - .05]); SNAGR = lambda y: .17 * np.clip(1 - y / 9.5, 0, 1) ** .9 + .012     # as the one before it stood (wild_forms.py), so what's done to it in the game still fits
def standing(B):
    lo = B.low; q = np.random.default_rng(44); tone = lambda k, bare: A([k, k, k * bare]); rows, n = (9, 8) if lo else (30, 18); TOP = 6.15; lean = q.uniform(.6, 1., 5)
    bareness = lambda p: float(clamp(.5 + .55 * step(.8, 4.2, p[1]) - .34 + .95 * rough(p * A([2.6, .75, 2.6]) + 4.) * (.6 + .4 * step(.3, 1.2, p[1]))))
    V, U, C = [], [], []
    for i in range(rows + 1):
        y = -.3 + (TOP + .3) * (i / rows) ** 1.25; low = clamp(1 - y / .7) if y > 0 else 1.
        for j in range(n + 1):
            a = j % n / n * 6.2832; k = (a + .5) / 6.2832 * 5; ridge = np.sin(np.pi * (k % 1)) ** 1.5 * lean[int(k) % 5]; w = A([np.sin(a), 0, np.cos(a)]); p = SNAGX(y) + A([0, y, 0]); r = SNAGR(y) * (1 + .05 * np.sin(2 * a + y * .9) + .04 * np.sin(5 * a + y * 1.4)) + .24 * low ** 3.2 * ridge + .02 * low; b_ = bareness(p + w * r); r += .012 * (1 - b_) + .010 * rough((p + w * r) * 2.2)
            if i == rows: p = p + A([0, .34 * q.uniform(0, 1) ** 2 * (j < n), 0]) if not lo else p
            V.append(p + w * r); U.append((j / n, 1 - y / 1.15)); C.append(tone((.60 + .40 * step(-.05, .45, y)) * (.92 + .10 * rough(p + w)), b_))
    for i in range(rows + 1): V[i * (n + 1) + n] = V[i * (n + 1)]
    axis = [SNAGX(v[1]) + A([0, v[1], 0]) for v in V]; B.add(V, outward(V, grid(rows + 1, n + 1), axis), U, C)
    rim = V[rows * (n + 1):]; c = SNAGX(TOP) + A([0, TOP - .10, 0]); W = list(rim) + [c]; B.add(W, outward(W, [(j, j + 1, n + 1) for j in range(n)], [c - [0, 1, 0]] * len(W)), [(j / n * .5, .1) for j in range(n + 1)] + [(.2, .3)], [tone(.75, 1)] * (n + 1) + [tone(.25, 1)])
    def stick(P, r, k, t, bare=1.): round_(B, P, r, k, (len(P) if lo else 2 * len(P) - 1), 60 + int(1e4 * abs(P[-1][0] + P[-1][1])) % 900, tone(t, bare), .05, turns=.3)
    for i in range(0 if lo else 9):                                                                          # where it broke: long splinters, the tallest down one side
        a = q.uniform(0, 6.28); w = A([np.sin(a), 0, np.cos(a)]); l = .10 + .42 * clamp(.5 + .5 * np.cos(a - .8)) * q.uniform(.5, 1.1); p = SNAGX(TOP) + A([0, TOP - .16, 0]) + w * SNAGR(TOP) * .82; stick([p, p + A([0, l * .6 + .1, 0]) + w * q.normal(0, .01), p + A([0, l + .16, 0]) + w * q.normal(.01, .02)], (.020, .014, .002), 4, q.uniform(.95, 1.25))
    y, i = .95, 0
    while y < TOP - .15:
        q = np.random.default_rng(700 + i); a = i * 2.4 + q.normal(0, .35); f = y / TOP; l = (1.18 - .72 * f) * (q.uniform(.55, 1.05) if q.random() > .30 else q.uniform(.10, .30)); r = (.0235 - .010 * f) * q.uniform(.75, 1.2); d = A([np.sin(a), 0, np.cos(a)]); sd = A([np.cos(a), 0, -np.sin(a)]); o = SNAGX(y) + A([0, y, 0]) + d * SNAGR(y) * .75; el = q.uniform(-.42, -.02) + .35 * f; bend = q.normal(0, .12); keep = not lo or l > .30; t = q.uniform(.74, 1.02)
        at = lambda k: o + d * l * k * np.cos(el) + sd * bend * l * k * k + A([0, l * (np.sin(el) * k - .20 * k * k * (1 - f) + .16 * k ** 4), 0])                            # down and out, the end of it turned up again
        twigs = int(l * 7 * q.uniform(.6, 1.1)); rnd = [(q.uniform(.25, .97), q.choice([-1, 1]), q.uniform(.4, 1.1), q.normal(-.25, .35), q.uniform(.16, .42), q.normal(0, .08)) for _ in range(twigs)]
        if keep: stick([at(0), at(.33), at(.66), at(1)] if not lo else [at(0), at(.5), at(1)], (r * 1.5, r, r * .7, r * .22) if not lo else (r * 1.6, r * 1.1, r * .5), 3 if lo else 5, t)
        for k, sg, out_, up_, ln, sag in ([] if lo else rnd):
            p = at(k); g_ = unit(d * out_ + sd * sg + A([0, up_, 0])); e = g_ * ln * (.35 + .65 * l); rr = r * .34 * (1.2 - .6 * k); stick([p, p + e * .55 + A([0, .01, 0]), p + e + A([0, -.12 * ln + sag * ln, 0])], (rr, rr * .7, rr * .2), 3, t * q.uniform(.8, 1.05))
        y += (.155 if l > .3 else .07) * q.uniform(.6, 1.4); i += 1
    for y, a, r in ((3.35, .15, .030), (3.02, .55, .024), (4.55, 2.9, .026)):                                # woodpeckers' holes
        if lo: continue
        w = A([np.sin(a), 0, np.cos(a)]); sd = A([np.cos(a), 0, -np.sin(a)]); c = SNAGX(y) + A([0, y, 0]) + w * (SNAGR(y) * 1.06 + .012); W = [c] + [c + sd * np.cos(k) * r + A([0, np.sin(k) * r * 1.35, 0]) - w * .004 for k in np.linspace(0, 6.2832, 9)[:-1]]; B.add(W, outward(W, [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)], [c - w] * 9), [(.1, .1)] * 9, [tone(.03, 1)] + [tone(.10, 1)] * 8)
def lichen(B):
    """What hangs in its limbs: the lichened twigs of the spruces' own picture (`dead` in ../spruces.py), on edge and across."""
    q = np.random.default_rng(45); cell = lambda along, across: ((8 + along * 820) / 2048, 1 - (1684 + 150 - across * 820) / 2048)
    for i in range(30):
        q = np.random.default_rng(800 + i)
        if B.low and i % 3 == 2: continue
        y = .9 + 4.9 * (i + .5) / 30 + q.normal(0, .1); f = y / 6.15; a = i * 2.4 + q.normal(0, .3); l = (1.0 - .55 * f) * q.uniform(.55, 1.05); d = A([np.sin(a), 0, np.cos(a)]); sd = A([np.cos(a), 0, -np.sin(a)]); el = q.uniform(-.4, .0) + .3 * f; d_ = d * np.cos(el) + A([0, np.sin(el), 0]); u_ = A([0, np.cos(el), 0]) - d * np.sin(el); o = SNAGX(y) + A([0, y, 0]) + d * .07; t = q.uniform(.75, 1.1)
        for roll in ((q.normal(0, .3),) if B.low else (q.normal(0, .3), 1.3 + q.normal(0, .3))):
            x = u_ * np.cos(roll) + sd * np.sin(roll); fl = q.choice([-1, 1]); W, X = [], []
            for k in (0, 1):
                for c in (.17, -.25): W.append(o + d_ * k * l + x * c * l * fl - A([0, .12 * l * k, 0])); X.append(cell(k, c))
            B.add(W, [(0, 1, 3, 2)], X, [A([.24, .31, .25]) * t] * 4, [unit(d * .5 + A([0, .6, 0]))] * 4)
raw, bare = {}, {}
for name, make in (('torn', torn), ('snapped', snapped), ('sunk', sunk), ('standing', standing), ('lichen', lichen)):
    for low in (False, True): B = Tree(low); make(B); bare.update({name: B.snow} if hasattr(B, 'snow') and not low else {}); raw[name + ('_low' if low else '')] = [np.vstack(B.V), A(B.F).astype(int), np.vstack(B.T), np.vstack(B.C), np.vstack(B.N)]
z = np.sqrt(1 - (np.arange(32) + .5) / 32); a = np.arange(32) * 2.39996; DIR = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
for name, (V, F, T, C, N) in raw.items():
    if name.startswith('lichen'): continue                                                                   # darker where it's closed in: under limbs, among the roots, along the ground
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
json.dump({k: dict(kind='fell', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(np.clip(C, 0, 1), 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, T, C, N) in raw.items()} | {k + '_bare': dict(p=np.round(V, 4).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F) in bare.items()}, open(WK + 'fallen.json', 'w'))
print('INFO triangles', {k: (len(v[1]), len(v[0]), np.round(v[0].min(0), 2).tolist(), np.round(v[0].max(0), 2).tolist()) for k, v in raw.items()}, os.path.getsize(OUT + 'fallen.glb'), round(time.time() - T0, 1)); print('DONE')
