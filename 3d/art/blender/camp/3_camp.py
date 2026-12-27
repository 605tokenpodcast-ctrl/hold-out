"""The meat rack, the food cache on its legs and the snare. game/stores.glb, and no picture of its own: it's drawn with those the game has already.
  timber (the game's own bark, split wood and sawn ends)  bark and wood     fishing (the ice fishing set's)  cord, lashings, the flag     bough  spruce sprigs     none  colour alone
Game space: metres, y up. Places are those of ../../../src/camp.ts (rack, cache, snare). Posts go on a metre into the ground, so they still stand in it on a slope.  blender -b --python 3_camp.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, bpy; import props; from props import *; from common import b, g; from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); PX = 1024
lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
BARK, SPLIT, EU, EV, ER = (16 / 1024, 368 / 1024), (400 / 1024, 752 / 1024), 896 / 1024, (.75, .25), .47      # TIMBER in kit.ts
LASH, CORD, TWINE, FLAG = (0, 934, 128, 48), (134, 934, 256, 32), (396, 934, 256, 16), (650, 326, 256, 170)     # places on fishing.webp, in pixels
WOOD, ENDS = lin(rgb('#a89f93')), lin(rgb('#a89880'))
class Sack_(Bag):
    def __init__(s, tone=1.): super().__init__(); s.C = []; s.tone = tone
    def add(s, V, F, uv, C=None): super().add(V, F, uv); s.C.append(np.ones((len(V), 3)) * s.tone if C is None else A(C))
parts, KIND = {}, {}
def bag(name, kind, angle=58, tone=1.): q = Sack_(tone); parts.setdefault(name, []).append((q, angle)); KIND[name] = kind; return q
# ================ sticks
def pole(B, P, r, n=8, k=5, seed=0, split=False, tone=1., wander=.010, lop=.25, stubs=0, seam=-np.pi / 2, dark=None, lump=1.):
    """A stick along P: `k` how many rings, or where they are (0..1). Crooked, knobbly and weathered in its own way. Gives back its middle line."""
    q = np.random.default_rng(seed + 1000); P = A(P); at = np.linspace(0, 1, k) if np.ndim(k) == 0 else A(k); m = len(at); dp = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; long = dp[-1]; dp /= long
    L = A([np.interp(at, dp, P[:, j]) for j in range(3)]).T; L, T, s, o = frame(L); f = q.uniform(0, 6.283, 12); env = np.sin(np.pi * at) ** .7; L = L + (s * (np.sin(at * 5.1 + f[0]) + .5 * np.sin(at * 11 + f[1]))[:, None] + o * (np.sin(at * 4.3 + f[2]) + .5 * np.sin(at * 9 + f[3]))[:, None] * .7) * (wander * env)[:, None]
    L, T, s, o = frame(L); rr = np.interp(at, np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(m, float(r)); rr = rr * (1 + .045 * lump * np.sin(at * 13 * max(1, long) + f[4])); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; per = np.clip(.5 / (6.283 * rr.mean()), .6, 2.4); v0 = q.uniform(); u0, u1 = SPLIT if split else BARK; V, uv, C, M = [], [], [], []; shade = q.uniform(.80, 1.12) * tone; warm = q.uniform(-.05, .05)
    for i in range(m):
        t = at[i]; y = d[i]
        for j in range(n + 1):
            a = seam + j / n * 2 * np.pi; lum = 1 + lump * (.045 * np.sin(2 * a + f[5] + 5 * t) + .028 * np.sin(3 * a + f[6] - 9 * t) + .018 * np.sin(5 * a + f[7] + 17 * t)); w = s[i] * np.cos(a) + o[i] * np.sin(a); sl = lop * rr[i] * np.sin(a + f[8 if i == 0 else 9]) if i in (0, m - 1) else 0
            V.append(L[i] + w * rr[i] * lum * (.93 if i in (0, m - 1) else 1) + T[i] * sl); M.append(L[i]); uv.append((u0 + j / n * (u1 - u0), 1 - (v0 + y * per))); age = .5 + .5 * np.sin(y * 3.1 + f[5] + .8 * np.sin(a + f[6])) * np.sin(y * 7.3 + a * 2 + f[7])
            c = (WOOD if not split else lin(rgb('#cfc3b0'))) * [1 + warm, 1, 1 - warm]; c = c * (.74 + .34 * age) + .035 * age * c.mean(); C.append(np.clip(c * shade * (dark(V[-1]) if dark else 1), 0, 1))
    B.add(V, outward(V, grid(m, n + 1), M), uv, C); e = ENDS * q.uniform(.55, .95)
    for i, sg in ((0, -1), (m - 1, 1)): W = [V[i * (n + 1) + j] for j in range(n)]; B.add(W, outward(W, [tuple(range(n))], [L[i] - T[i] * sg * .05] * n), [(EU + np.cos(j / n * 6.2832 + f[10]) * ER * .2425, 1 - (EV[1 if split else 0] + np.sin(j / n * 6.2832 + f[10]) * ER * .485)) for j in range(n)], [e * (dark(p) if dark else 1) for p in W])
    for i in range(stubs):                                      # where branches were lopped
        t = (i + .3 + .5 * q.uniform()) / stubs; j = min(int(np.searchsorted(at, t)), m - 1); p = A([np.interp(t, at, L[:, c]) for c in range(3)]); rad = np.interp(t, at, rr); a = i * 2.4 + f[11]; w = s[j] * np.cos(a) + o[j] * np.sin(a) + T[j] * .75; w /= np.linalg.norm(w); l = rad * .5 + .010 + .018 * q.uniform(); r1 = min(.014, rad * .34) * q.uniform(.8, 1.3)
        twig(B, [p + w * rad * .6, p + w * (rad * 1.05 + l)], [r1 * 1.4, r1], 5, C[j * (n + 1)] * .95, seed + i, True)
    return L
def twig(B, P, r, n, c, seed, end=False):
    P, T, s, o = frame(P); m = len(P); r = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r); q = np.random.default_rng(seed); v0, u = q.uniform(), q.uniform(.0, .6); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; V = [P[i] + (s[i] * np.cos(k / n * 6.2832) + o[i] * np.sin(k / n * 6.2832)) * r[i] for i in range(m) for k in range(n + 1)]
    B.add(V, outward(V, grid(m, n + 1), [P[i] for i in range(m) for _ in range(n + 1)]), [(BARK[0] + (u + .4 * k / n) * (BARK[1] - BARK[0]), 1 - (v0 + d[i] * 2.4)) for i in range(m) for k in range(n + 1)], [c] * len(V))
    if end: W = V[-(n + 1):-1]; B.add(W, outward(W, [tuple(range(n))], [P[-1] - T[-1] * .05] * n), [(EU + np.cos(k / n * 6.2832) * .10, 1 - (EV[0] + np.sin(k / n * 6.2832) * .2)) for k in range(n)], [ENDS * .8] * n)
# ================ cord
def thong(B, loop, axis, wide, turns=1., proud=.0030, flat=False):
    """Turns of cord round something, side by side, off the lashing's strip of the picture."""
    P = A(loop); axis = A(axis) / np.linalg.norm(axis); mid = P.mean(0); P = np.vstack([P, P[:1]]); X, Y, W, H = LASH; V, uv, M = [], [], []; prof = ((-.5, .6), (.5, .6)) if flat else ((-.5, 0), (-.32, 1), (.32, 1), (.5, 0))
    for i, p in enumerate(P):
        o = p - mid; o = o - axis * (o @ axis); o /= max(np.linalg.norm(o), 1e-9)
        for w, up in prof: V.append(p + axis * w * wide + o * (up * proud)); M.append(mid + axis * w * wide); uv.append(((X + 1 + (i / (len(P) - 1) * turns % 1.0001) * (W - 2)) / PX, 1 - (Y + 1 + (w + .5) * (H - 2)) / PX))
    B.add(V, outward(V, grid(len(P), len(prof)), M), uv)
def slice_(c, d, r, a):
    """Where a round stick is cut by a plane across a: its middle there, and the ellipse as a matrix."""
    d = A(d) / np.linalg.norm(d); u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); k = d @ a; k = np.sign(k) * max(abs(k), .3) if k else .3; return (lambda s, c=A(c): c + d * ((s - c @ a) / k)), np.stack([u - d * (u @ a) / k, v - d * (v @ a) / k], 1) * r
def taut(B, sticks, at, axis, front, wide, m=14, proud=.0030, flat=False, tilt=0.):
    """A band of cord drawn tight round sticks [(middle, way, radius)...] in the plane through `at` across `axis`; front: the way its first point faces."""
    a = A(axis) / np.linalg.norm(axis); f = A(front) - a * (A(front) @ a); f /= np.linalg.norm(f); o = np.cross(a, f); a = a + f * tilt; a /= np.linalg.norm(a); f = f - a * (f @ a); f /= np.linalg.norm(f); o = np.cross(a, f); S = [slice_(c, d, r + .0012, a) for c, d, r in sticks]; prof = ((-.5, .5), (.5, .5)) if flat else ((-.5, 0), (-.32, 1), (.32, 1), (.5, 0)); X, Y, W, H = LASH; s0 = A(at) @ a; ring_ = []
    for w, up in prof:
        row = []
        for th in np.linspace(0, 2 * np.pi, m + 1)[:-1] + .11:
            n = f * np.cos(th) + o * np.sin(th); best = max(((M.T @ n, mid(s0 + w * wide), M) for mid, M in S), key=lambda q: q[1] @ n + np.linalg.norm(q[0])); row.append(best[1] + best[2] @ best[0] / np.linalg.norm(best[0]) + n * up * proud)
        ring_.append(row + row[:1])
    G = A(ring_).transpose(1, 0, 2); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G.mean(1), axis=0), axis=1))]; d /= d[-1]; mid = G[:-1].mean(0); V = G.reshape(-1, 3); B.add(V, outward(V, grid(m + 1, len(prof)), [mid[k] for _ in range(m + 1) for k in range(len(prof))]), [((X + 1 + d[i] * (W - 2)) / PX, 1 - (Y + 1 + (w + .5) * (H - 2)) / PX) for i in range(m + 1) for w, _ in prof])
def lash(B, c1, d1, r1, c2, d2, r2, wide=.030, half=5, flat=False, only=None, tail=0, lift=0.):
    """Two sticks bound where they cross: both ways on the slant. c1, c2: where their middles pass; d1, d2: how they run."""
    c1, c2, d1, d2 = A(c1), A(c2), A(d1) / np.linalg.norm(d1), A(d2) / np.linalg.norm(d2); m = np.cross(d1, d2); m /= np.linalg.norm(m); m *= np.sign(m @ (c2 - c1)) or 1; d2 = d2 * (1 if d1 @ d2 >= 0 else -1)
    for w, e in enumerate((d1 + d2, d1 - d2)):
        if only is not None and w != only: continue
        taut(B, [(c1, d1, r1), (c2, d2, r2)], (c1 + c2) / 2 + [0, lift, 0], np.cross(e, m), m, wide * (1 if w == 0 else .85), half * 2 + (2 if flat else 4), .0030 + .0016 * w, flat)
    if tail:
        q = np.random.default_rng(tail + 50); e = (d1 + d2) / np.linalg.norm(d1 + d2); p = c2 + m * (r2 - .001) + e * r2 * .3; out = m * .8 + e * q.uniform(-.6, .6); L = [p, p + out * .012 - A([0, .004, 0]), p + out * .016 - A([0, .030, 0]), p + out * .012 - A([0, .055 + .03 * q.uniform(), 0])]; line(B, L, .0028, 4, CORD)
def ring(B, p, axis, r, wide, n=8, flat=False, proud=.0030): axis = A(axis) / np.linalg.norm(axis); s = np.cross(axis, [.03, 0, 1] if abs(axis[1]) > .6 else [0, 1, 0]); s /= np.linalg.norm(s); o = np.cross(s, axis); thong(B, [A(p) + (s * np.cos(t) + o * np.sin(t)) * r for t in np.linspace(0, 2 * np.pi, n + 1)[:-1]], axis, wide, 1, proud, flat)
def smooth(P, m, closed=False):
    P = A(P); k = len(P); t = np.linspace(0, k if closed else k - 1, m, endpoint=not closed); i = np.floor(t).astype(int); i = i if closed else np.minimum(i, k - 2); f = (t - i)[:, None]; G = (lambda j: P[j % k]) if closed else (lambda j: P[np.clip(j, 0, k - 1)]); a, c, d, e = G(i - 1), G(i), G(i + 1), G(i + 2); return .5 * (2 * c + (d - a) * f + (2 * a - 5 * c + 4 * d - e) * f ** 2 + (3 * c - a - 3 * d + e) * f ** 3)
def line(B, P, r, n, reg, closed=False, scale=1., tone=1.):
    """Cord along P. Its strip of the picture is .24 m long and starts again as often as it has to."""
    P = A(P); P = np.vstack([P, P[:1]]) if closed else P; P, T, s, o = frame(P); m = len(P); r = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(m, r); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))] / (.24 * scale); X, Y, W, H = reg
    if closed: s[-1], o[-1] = s[0], o[0]
    for i in range(m - 1):
        u0 = d[i] % 1; u1 = u0 + d[i + 1] - d[i]
        if u1 > 1: u0, u1 = max(0, u0 - (u1 - 1)), 1
        V, uv, M = [], [], []
        for q, u in ((i, u0), (i + 1, u1)):
            for k in range(n + 1): a = k / n * 6.2832; V.append(P[q] + (s[q] * np.cos(a) + o[q] * np.sin(a)) * r[q]); M.append(P[q]); uv.append(((X + 1 + u * (W - 2)) / PX, 1 - (Y + 1 + k / n * (H - 2)) / PX))
        B.add(V, outward(V, grid(2, n + 1), M), uv, np.ones((len(V), 3)) * tone)
def wire(B, P, r, n, c, closed=False):
    P = A(P); P = np.vstack([P, P[:1]]) if closed else P; P, T, s, o = frame(P); m = len(P); r = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(m, r)
    if closed: s[-1], o[-1] = s[0], o[0]
    V = [P[i] + (s[i] * np.cos(k / n * 6.2832) + o[i] * np.sin(k / n * 6.2832)) * r[i] for i in range(m) for k in range(n)]; F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m - 1) for k in range(n)]; B.add(V, outward(V, F, [P[i] for i in range(m) for _ in range(n)]), np.zeros((len(V), 2)), [c] * len(V))
damp = lambda p: .62 + .38 * step(-.02, .45, p[1])               # wet and shaded at the foot
ys = lambda y, y0, y1: (A(y) - y0) / (y1 - y0)
# ================ the rack
Rk = bag('rack', 'timber'); Rc = bag('rackcord', 'fishing'); CY, FZ = 1.185, .42
def leg_at(sx, sz, y): t = (y + .15) / (CY + .15); return A([sx * (.75 + (.7275 - .75) * t + .031 * sz * np.clip(t, 0, 1)), y, sz * FZ * (1 - t)])
for sx in (-1, 1):
    for sz in (-1, 1):
        top = 1.50 + .05 * (sx * sz); pole(Rk, [leg_at(sx, sz, -1.05), leg_at(sx, sz, -.15), leg_at(sx, sz, CY), leg_at(sx, sz, top)], (.040, .037, .032, .027), 8, ys([-1.05, -.55, -.15, .06, .45, .88, 1.18, top], -1.05, top), 10 + sx * 2 + sz, wander=.008, stubs=3, dark=damp, lop=.8)
smoke = lambda p: .62 + .38 * step(.55, .82, abs(p[0]))           # dark with smoke and fat where the meat hangs
pole(Rk, [(-.88, 1.362, .004), (0, 1.355, 0), (.87, 1.360, -.003)], (.0265, .024, .021), 8, 7, 20, wander=.005, stubs=2, dark=smoke, lop=.6)
for sz in (-1, 1): pole(Rk, [(-.86 - .03 * sz, .925, sz * .1405), (.88, .915 + .008 * sz, sz * .1395)], (.0225, .0195), 7, 5, 22 + sz, wander=.005, stubs=2, lop=.8)
for sx in (-1, 1):
    d = [leg_at(sx, z, 1.3) - leg_at(sx, z, 1.1) for z in (-1, 1)]; c = A([sx * .7275, CY, 0])
    for y, w, k in ((-.030, .030, .10), (.003, .033, -.08), (.035, .028, .12)): taut(Rc, [(leg_at(sx, z, CY), d[(z + 1) // 2], .0325) for z in (-1, 1)], c + [0, y, 0], (0, 1, 0), (sx, 0, 0), w, 14, .0032 + .0012 * (k < 0), tilt=k)       # both legs bound together
    for sz in (-1, 1): p = leg_at(sx, sz, .92); lash(Rc, p, leg_at(sx, sz, 1.1) - leg_at(sx, sz, .7), .0325, [p[0], .92, sz * .140], (1, 0, 0), .0215, .028, tail=3 + sz + sx * 3 if sz == sx else 0)
    p = leg_at(sx, sx, 1.335); lash(Rc, p, d[(sx + 1) // 2], .0285, [p[0], 1.36, 0], (1, 0, 0), .0245, .026, tail=12 + sx)
# ================ the cache
lo, lc, hi, hc = bag('cachelow', 'timber'), bag('cachelowcord', 'fishing'), bag('cachetop', 'timber'), bag('cachetopcord', 'fishing')
def post(sx, sz, y): t = (y + .3) / 2.6; return A([sx * (.715 - .065 * t if y < 2.3 else .65 - .004 * (y - 2.3)), y, sz * (.605 - .055 * t if y < 2.3 else .55 - .004 * (y - 2.3))])
for sx in (-1, 1):
    for sz in (-1, 1):
        Y = [-1.15, -.72, -.3, .03, .12, .7, 1.3, 1.85, 2.14, 2.30, 2.75, 3.20 + .02 * sx]; pole(lo, [post(sx, sz, y) for y in Y], (.095, .092, .086, .080, .074, .066, .054), 9, ys(Y, Y[0], Y[-1]), 30 + sx * 2 + sz, wander=.010, stubs=4, dark=damp, seam=np.arctan2(-sz, -sx))
SX, SY = .782, 2.196                                            # the bearers, outside the legs, bound to them
for sx in (-1, 1):
    pole(hi, [(sx * SX, SY, -.87), (sx * SX, SY + .004, .85)], (.054, .049)[::sx], 8, [0, .17, .5, .83, 1], 40 + sx, wander=.004, stubs=2)
    for sz in (-1, 1): p = post(sx, sz, SY); lash(hc, p, (0, 1, 0), .072, [sx * SX, SY, p[2]], (0, 0, 1), .052, .044, 6, tail=20 + sx + sz * 3, lift=.018)
zs = [-.674] + list(np.linspace(-.428, .428, 8)) + [.674]; q = np.random.default_rng(4)
for i, z in enumerate(zs): r = q.uniform(.044, .054); e = q.uniform(-.03, .03, 2); fl = 1 if i % 2 else -1; pole(hi, [(-.93 + e[0], SY + .050 + r, z), (.838 + e[1] * .4, SY + .050 + r * .97, z + q.uniform(-.006, .006))][::fl], (r * 1.05, r * .92), 8, [0, .09, .5, .92, 1], 50 + i, wander=.004, stubs=i % 3 == 0 and 2 or 0)
for sx in (-1, 1): pole(hi, [(sx * .768, SY + .050 + .1 + .038, -.80), (sx * .768, SY + .190, .82)][::sx], (.042, .037), 7, 4, 65 + sx, wander=.004, stubs=1)
for sz in (-1, 1): pole(hi, [(-.95, SY + .245, sz * .676), (.87, SY + .243, sz * .676)][::sz], (.041, .036), 7, 5, 68 + sz, wander=.004, stubs=2)
PZ, PY = .648, 3.118
for sz in (-1, 1):
    pole(hi, [(-.99, PY, sz * PZ), (.98, PY + .003, sz * PZ)][::sz], (.048, .043), 8, [0, .17, .5, .83, 1], 71 + sz, wander=.004, stubs=2)
    for sx in (-1, 1): p = post(sx, sz, PY); lash(hc, p, (0, 1, 0), .054, [p[0], PY, sz * PZ], (1, 0, 0), .0455, .042, 6, tail=30 + sx + sz * 3)
xs = [-.888, -.768] + list(np.linspace(-.53, .53, 9)) + [.768, .888]
for i, x in enumerate(xs): r = q.uniform(.050, .057) if 2 <= i <= 10 else q.uniform(.041, .046); e = q.uniform(-.04, .04, 2); fl = 1 if i % 2 else -1; pole(hi, [(x, PY + .046 + r, -.83 + e[0]), (x + q.uniform(-.006, .006), PY + .046 + r, .83 + e[1])][::fl], (r * 1.05, r * .92), 8, [0, .11, .5, .89, 1], 80 + i, wander=.004, tone=.92)
for i, z in enumerate((-.5, .45)): pole(hi, [(-1.07, 3.424, z), (1.05, 3.412, z + .06)], (.034, .027), 7, 5, 95 + i, wander=.007, stubs=3, lop=.8)
def rail(e, y): k = y / 2.78; return A([1.135 - .0985 * y, y, (.80 - .13 * k) if e else (.385 - .085 * k)])
for e in (0, 1): Y = [-.95, -.05, .06, .95, 1.9, 2.82 - .05 * e]; pole(lo, [rail(e, y) for y in Y], (.036, .034, .029), 7, ys(Y, Y[0], Y[-1]), 100 + e, wander=.008, stubs=2, dark=damp)
for i in range(-3, 8):                                          # rungs, bound to the outer side; three are ready below ground for a slope
    y = .23 + .325 * i; a, c = rail(0, y), rail(1, y); out = A([.049, .005, 0]); z = A([0, 0, 1]); pole(lo, [a + out - z * (.055 + .012 * np.sin(i * 3)), c + out + z * (.06 + .012 * np.sin(i * 5))], (.0215, .0190)[::1 if i % 2 else -1], 6, 3, 110 + i, split=i % 3 != 0, tone=.62 if i % 3 else 1., wander=.003, dark=damp)
    if i >= 0:
        for p in (a, c): lash(lc, p, rail(0, y + .1) - rail(0, y - .1), .032, p + out, z, .0195, .024, 4, True)
# ================ the snare
sn, sc = bag('snare', 'timber'), bag('snarecord', 'fishing')
pole(sn, [(-.625, -.55, -.05), (-.62, -.1, -.05), (-.585, 1., -.035), (-.56, 1.96, -.02)], (.026, .024, .019, .0135), 7, ys([-.55, -.02, .10, .55, 1.05, 1.55, 1.96], -.55, 1.96), 130, wander=.012, stubs=4, dark=damp, lop=1.)
X0, X1 = -.372, .366; bar = lambda x: A([x, .4665 - .030 * (x + .37), .012])
for x, lean, s in ((X0, -.035, 1), (X1, .042, 2)):              # forked uprights, the bar lying in the forks
    y = bar(x)[1]; c = A([x, y - .058, .012]); pole(sn, [c + [lean, -.95, -.012], c + [lean * .8, -.42, -.010], c], (.029, .027, .0225), 7, [0, .50, .585, .8, 1], 135 + s, wander=.006, stubs=1, dark=damp)
    for sz, l, r_ in ((1, .125, .0165), (-1, .150, .0150)): pole(sn, [c - [0, .022, 0], c + [0, .035, sz * .030], c + [.006 * sz, l, sz * (.050 + .1 * (l - .1))]], (.0190, r_, r_ * .82), 6, 4, 140 + s * 3 + sz, wander=.001, lop=1.)
pole(sn, [bar(-.49), bar(0), bar(.475)], (.0205, .0185, .0155), 7, 6, 150, wander=.005, stubs=2, lop=.9)
for x in (X0, X1): lash(sc, [x, bar(x)[1] - .030, .012], (0, 1, 0), .020, bar(x) + [0, .004, 0], (1, 0, 0), .0175, .022, 5, tail=40 + int(x > 0))
q = np.random.default_rng(7); TW = [lin(rgb(h)) for h in ('#8b8175', '#7a6c5c', '#968a78', '#6d5f55')]
for i in range(15):                                             # brush to either side, so the only way through is by the wire
    s = 1 if i % 2 else -1; x = s * (.19 + .62 * ((i // 2 + q.uniform(.1, .9)) / 8)); z = (q.uniform() - .5) * .17 * (1 + abs(x)); h = q.uniform(.24, .60); c = TW[i % 4] * q.uniform(.75, 1.05); p0 = A([x, -.06, z]); lean = A([s * q.uniform(.02, .16), h, (q.uniform() - .5) * .18]); bow = A([q.uniform(-.05, .05), 0, q.uniform(-.05, .05)]); L = smooth([p0, p0 + lean * .36 + bow, p0 + lean * .70 + bow * .7, p0 + lean], 5); r0 = q.uniform(.0050, .0082); twig(sn, L, [r0, r0 * .72, r0 * .28], 4, c, 200 + i)
    for j in range(q.integers(2, 5)):
        t = q.uniform(.35, .85); k = t * 4; e = int(k); p = L[e] + (L[min(e + 1, 4)] - L[e]) * (k - e); d = A([q.normal(), 1.2, q.normal()]); d /= np.linalg.norm(d); l = h * q.uniform(.20, .42) * (1.15 - t * .5); twig(sn, [p, p + d * l * .5 + [0, .01, 0], p + d * l], [r0 * .50, r0 * .36, r0 * .14], 3, c * .95, 230 + i * 4 + j)
Bo = bag('snarebough', 'bough', 180)
for i in range(8):                                              # spruce sprigs pushed into it: bent over and folded along the stem, so they aren't flat from any side
    s = 1 if i % 2 else -1; x = s * (.27 + .46 * ((i // 2 + q.uniform(.15, .85)) / 4)); z = (q.uniform() - .5) * .16; hgt, wid = q.uniform(.34, .47), q.uniform(.27, .35); turn = q.uniform(0, 6.283); tip = q.uniform(.05, .17); a, c = A([np.cos(turn), 0, np.sin(turn)]), A([-np.sin(turn), 0, np.cos(turn)]); lean = A([s * q.uniform(.02, .10), 0, q.uniform(-.05, .05)]); V, uv, C = [], [], []; k0 = A([.85, .80, .60]) * q.uniform(.60, .95)
    for iv in range(4):
        for iu in range(3): v, u = iv / 3, iu - 1; V.append(A([x, -.02, z]) + [0, hgt * (v - .10 * v * v), 0] + lean * v + c * tip * v * v * 1.3 + a * u * wid / 2 + c * (.07 * abs(u) * (1 - .3 * v))); uv.append((iu / 2, 1 - v)); C.append(np.clip(k0 * (.62 + .45 * v), 0, 1))
    Bo.add(V, grid(4, 3), uv, C)
# ---- what's hung from the bar: wire, or bark cord; whole, or torn off
BR = lin(rgb('#a98a4c')); W0 = bar(0)
def wound(r, pitch, turns, x0): t = np.linspace(0, turns * 2 * np.pi, int(turns * 7) + 1); return [A([x0 + pitch * v / 6.2832, W0[1] + np.cos(v) * r, W0[2] + np.sin(v) * r]) for v in t]
def twisted(a, c, r, turns, m): a, c = A(a), A(c); t = np.linspace(0, 1, m); T = (c - a) / np.linalg.norm(c - a); s = np.cross(T, [0, 0, 1]); s /= np.linalg.norm(s); o = np.cross(T, s); return [[a + (c - a) * v + (s * np.cos(v * turns * 6.2832 + h) + o * np.sin(v * turns * 6.2832 + h)) * r for v in t] for h in (0, np.pi)]
hoop = lambda m: [A([np.sin(a) * (.112 - .014 * np.cos(a)), .200 + .117 * np.cos(a) - .004 * np.sin(a * 2), .012 + .010 * np.sin(a) - .008 * np.cos(a * 2)]) for a in np.linspace(.085, 6.2832 - .075, m)]
def whole(kind):
    if kind == 'wire':
        B = bag('wire', 'plain', 100); wire(B, wound(.0205, .0072, 3.5, -.012), .0030, 4, BR); low = [0, .330, .013]; [wire(B, L, .0027, 3, BR * (.92 if i else 1)) for i, L in enumerate(twisted([.004, W0[1] - .018, W0[2] + .003], low, .0030, 5, 26))]; e = [A([.0105 * np.sin(a), .3185 + .0105 * np.cos(a), .013 + .004 * np.sin(a)]) for a in np.linspace(0, 6.2832, 9)[:-1]]; wire(B, e, .0028, 4, BR * .95, True); wire(B, hoop(30), .0036, 5, BR); wire(B, smooth([(-.009, .3165, .012), (-.017, .3155, .017), (-.025, .322, .023), (-.028, .336, .027)], 6), .0029, 4, BR)
    else:
        B = bag('noose', 'fishing', 80); [line(B, wound(.0225, .0105, 2.5, -.013), .0052, 5, CORD)]; line(B, smooth([[.006, W0[1] - .018, W0[2] + .006], [.004, .385, .022], [0, .322, .014]], 6), .0062, 5, CORD); ring(B, [0, .3165, .014], (0, 1, .15), .0072, .020, 7); line(B, hoop(24), .0052, 5, CORD); line(B, smooth([[.008, .314, .018], [.030, .302, .028], [.040, .270, .030]], 5), [.0045, .0036], 4, CORD)
        T = bag('noose', 'fishing', 80)
        for s in (-1, 1): line(T, smooth([[s * .178, -.05, .032], [s * .152, .10, .028], [s * .110, .19 + s * .02, .014]], 5), [.0052, .0030], 4, (0, 660, 1000, 60), tone=.50)
def torn(kind):
    if kind == 'wire': B = bag('wirelost', 'plain', 100); wire(B, wound(.0205, .0072, 3.5, -.012), .0030, 4, BR); wire(B, smooth([[.004, W0[1] - .018, W0[2] + .003], [.010, .400, .022], [-.004, .368, .030], [.024, .338, .024], [.058, .300, .040], [.060, .266, .064], [.040, .240, .078], [.046, .205, .092]], 26), [.0032, .0029, .0019], 4, BR)
    else:
        B = bag('nooselost', 'fishing', 80); line(B, wound(.0225, .0105, 2.5, -.013), .0052, 5, CORD); line(B, smooth([[.006, W0[1] - .018, W0[2] + .006], [.006, .382, .034], [.024, .335, .030], [.020, .292, .036]], 7), .0060, 5, CORD); r = np.random.default_rng(3)
        for i in range(5): p = A([.020, .294, .036]); line(B, [p, p + [r.normal(0, .006), -.014, r.normal(0, .006)], p + [r.normal(0, .013), -.030 - .012 * r.uniform(), r.normal(0, .013)]], [.0021, .0010], 3, CORD)
for k in ('wire', 'cord'): whole(k); torn(k)
# ---- a few berries on a curl of bark
Be = bag('bait', 'plain', 70); r = np.random.default_rng(5); V, C = [], []
for i in range(4):
    for j in range(5): u, v = i / 3 - .5, j / 4 - .5; V.append((-.002 + u * .105 + .006 * np.sin(j * 2.1) * (abs(u) > .4), .008 + .030 * abs(v) ** 1.7 + .006 * u + .003 * r.uniform(), .122 + v * .072 + .005 * np.sin(i * 3))); C.append(lin(rgb(('#8a6a4a', '#6e5239')[(i + j) % 2])) * .9)
Be.add(V, [f[::-1] for f in grid(4, 5)], np.zeros((20, 2)), C)
def berry(c, rad, col):
    V = [c + A([0, rad * .96, 0])]; n = 6
    for h, w in ((.42, .90), (-.30, .95)): V += [c + rad * A([w * np.cos(a), h, w * np.sin(a)]) for a in np.linspace(0, 6.2832, n + 1)[:-1] + (h > 0) * .5]
    V.append(c - A([0, rad * .95, 0])); F = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [(1 + i, 1 + (i + 1) % n, 7 + (i + 1) % n, 7 + i) for i in range(n)] + [(13, 7 + i, 7 + (i + 1) % n) for i in range(n)]; Be.add(V, outward(V, F, [c] * 14), np.zeros((14, 2)), [col * .35] + [col] * 12 + [col * .7])
for i, (x, y, z) in enumerate(((-.030, .022, .118), (-.006, .022, .130), (.018, .023, .114), (.034, .023, .131), (-.008, .021, .106), (.004, .042, .119), (.052, .010, .170))): berry(A([x, y, z]) + r.normal(0, .002, 3), r.uniform(.0125, .0150), lin(rgb(('#a3191c', '#8d1a1c', '#b3261f')[i % 3])))
if os.path.exists(WK + 'cairnsnow.npz'):
    Z_ = np.load(WK + 'cairnsnow.npz')
    for i in range(1, 4): B = bag(f'cairnsnow{i}', 'snow', 180); B.add(Z_[f'V{i}'], [tuple(f) for f in Z_[f'F{i}']], np.c_[Z_[f'D{i}'], np.zeros(len(Z_[f'D{i}']))])
print('INFO shapes', round(time.time() - T0, 1), flush=True)
# ================ the flag: two strips of the orange cloth knotted round the pole, blown about
def tail_(long, wide, turn, seed, frames=46):
    nx, ny = 34, 12; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; away, up, side = A([1, 0, 0]), A([0, 1, 0]), A([0, 0, 1]); V = []; q = np.random.default_rng(seed)
    for i in range(nx + 1):
        for j in range(ny + 1): t, v = i / nx, j / ny - .5; open_ = step(0, .5, t); w = wide * (.20 + .80 * open_); V.append(away * (.012 + t * long * .97) + up * v * w + side * (.014 * np.sin(v * 21 + seed) * (1 - open_) + .02 * np.sin(t * 6 + seed) * t))
    F = [(i * (ny + 1) + j, i * (ny + 1) + j + 1, (i + 1) * (ny + 1) + j + 1, (i + 1) * (ny + 1) + j) for i in range(nx) for j in range(ny)]; me = bpy.data.meshes.new('f'); me.from_pydata([tuple(p) for p in b(A(V))], [], F); me.update(); o = bpy.data.objects.new('f', me); sc.collection.objects.link(o); vg = o.vertex_groups.new(name='pin'); vg.add(list(range((ny + 1) * 2)), 1., 'REPLACE'); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = .00026; s.tension_stiffness = s.compression_stiffness = 8; s.shear_stiffness = 1.; s.bending_stiffness = .003; s.vertex_group_mass = 'pin'; s.air_damping = 1; m.collision_settings.use_collision = False; m.point_cache.frame_end = frames; sc.frame_end = frames
    for typ, st, rot in (('WIND', 1.05, (0, np.pi / 2, .22)), ('TURBULENCE', 3.0, (0, 0, 0))):
        bpy.ops.object.effector_add(type=typ, location=(-.6, .1 * seed, .05), rotation=rot); f = bpy.context.object.field; f.strength = st; f.flow = .5
        if typ == 'TURBULENCE': f.size = .20; f.noise = .5; f.seed = seed
    for i in range(1, frames + 1): sc.frame_set(i)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = g(v.reshape(-1, 3)).reshape(nx + 1, ny + 1, 3); u = np.linspace(0, 1, nx + 1)[:, None]; w = np.linspace(-1, 1, ny + 1)[None]; v[..., 2] += .026 * u ** .8 * np.sin(u * 8.5 + w * .9 + seed) + .006 * np.sin(w * 6 + u * 4) * u; v[..., 1] -= .10 * u ** 1.7 * long / .6
    print('INFO tail', v.min((0, 1)).round(3), v.max((0, 1)).round(3), 'finite', np.isfinite(v).all(), flush=True); c, s = np.cos(turn), np.sin(turn); return v @ A([[c, 0, -s], [0, 1, 0], [s, 0, c]])
KN = A([-.5635, 1.775, -.021]); Fl = bag('snarecord', 'fishing', 180)
def cloth_(G, sx, sy): G = G[::sx, ::sy]; r_, c_ = G.shape[:2]; X, Y, W, H = FLAG; Fl.add(G.reshape(-1, 3), grid(r_, c_), [((X + 2 + i / (r_ - 1) * (W - 4)) / PX, 1 - (Y + 2 + (1 - j / (c_ - 1)) * (H - 4)) / PX) for i in range(r_) for j in range(c_)])
cloth_(tail_(.62, .24, -.05, 1) + KN + [.012, .004, .004], 2, 2); cloth_(tail_(.50, .22, 1.5, 4) + KN + [.004, -.012, .012], 2, 2)
K = bag('snarecord', 'fishing', 60)
def wrap_(p, axis, r, wide, bulge, off):                         # the knot: cloth pulled round tight
    axis = A(axis) / np.linalg.norm(axis); s = np.cross(axis, [.03, 0, 1]); s /= np.linalg.norm(s); o = np.cross(s, axis); X, Y, W, H = FLAG; V, uv, M = [], [], []; n = 9
    for i in range(n + 1):
        t = i / n * 6.2832; e = s * np.cos(t) + o * np.sin(t)
        for j, (w, up) in enumerate(((-.5, -.001), (-.22, bulge), (.05, bulge * .55), (.28, bulge * .95), (.5, -.001))): V.append(A(p) + axis * w * wide + e * (r + up * (1 + .25 * np.sin(t * 2 + j + off)))); M.append(A(p) + axis * w * wide); uv.append(((X + 20 + i / n * 90) / PX, 1 - (Y + 30 + off * 20 + j * 12) / PX))
    K.add(V, outward(V, grid(n + 1, 5), M), uv, [[.80, .78, .78]] * len(V))
wrap_(KN, (.02, 1, .01), .0150, .060, .013, 0); wrap_(KN + [.010, .002, .010], (.55, .75, -.55), .0175, .040, .012, 2)
# ================ in Blender
bpy.ops.wm.read_factory_settings(use_empty=True); D_, SC = bpy.data, bpy.context.scene; done = {}
for name, bags in parts.items():
    obs = []
    for q, ang in bags:
        V, T, C = np.vstack(q.V), np.vstack(q.T), np.vstack(q.C); me = D_.meshes.new(name); me.from_pydata([tuple(p) for p in b(V)], [], q.F); me.update(); o = D_.objects.new(name, me); SC.collection.objects.link(o); l = me.uv_layers.new(name='UVMap'); ix = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', ix); l.data.foreach_set('uv', T[ix].astype(np.float32).ravel()); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.c_[C[ix], np.ones(len(ix))].astype(np.float32).ravel()); me.color_attributes.active_color = ca; me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.00002); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        if ang < 180: bpy.ops.object.shade_smooth_by_angle(angle=np.radians(ang))
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        obs.append(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; o.data.color_attributes.active_color = o.data.color_attributes['Col']; done[name] = o
# ---- how closed in each corner is, laid on its colour
q = np.random.default_rng(1); z = np.sqrt(1 - (np.arange(36) + .5) / 36); a = np.arange(36) * 2.39996; DIR = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
def closed_in(names, reach, more=()):
    Vs, Fs, n = [], [], 0
    for o in [done[k] for k in names]: v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); Vs += v.reshape(-1, 3).tolist(); Fs += [tuple(i + n for i in p.vertices) for p in o.data.polygons]; n = len(Vs)
    for quad in more: Vs += b(A(quad)).tolist(); Fs.append((n, n + 1, n + 2, n + 3)); n += 4
    tree = BVHTree.FromPolygons(Vs, Fs)
    for k in names:
        me = done[k].data
        if KIND[k] == 'bough': continue
        nl = len(me.loops); ix = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', ix); nr = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); col = np.empty(nl * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', col); col = col.reshape(-1, 4); seen = {}
        for i in range(nl):
            key = (int(ix[i]), *np.round(nr[i], 2))
            if key not in seen:
                N = nr[i] / max(np.linalg.norm(nr[i]), 1e-6); t = np.cross(N, [0, 0, 1] if abs(N[2]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t); u = np.cross(N, t); s = 0; at = Vector(co[ix[i]] + N * .004)
                for d in DIR:
                    hit = tree.ray_cast(at, Vector(t * d[0] + u * d[1] + N * d[2]), reach)[3]
                    if hit is not None: s += 1 - hit / reach
                seen[key] = max(.30, 1 - 1.05 * s / len(DIR))
            col[i, :3] *= seen[key]
        me.color_attributes['Col'].data.foreach_set('color', col.ravel())
closed_in(['rack', 'rackcord'], .30); closed_in(['cachelow', 'cachelowcord', 'cachetop', 'cachetopcord'], .42, [[(-.95, 3.31, -.87), (.95, 3.31, -.87), (.95, 3.31, .87), (-.95, 3.31, .87)]]); closed_in(['snare', 'snarecord', 'snarebough'], .18)
for k in ('wire', 'wirelost', 'noose', 'nooselost'): closed_in([k], .03)
closed_in(['bait'], .05); print('INFO shade', round(time.time() - T0, 1), flush=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'stores.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); SC['kind'] = str(KIND); bpy.ops.wm.save_as_mainfile(filepath=WK + 'stores.blend')
print('INFO triangles', {k: len(o.data.polygons) for k, o in done.items()}, sum(len(o.data.polygons) for o in done.values()), os.path.getsize(OUT + 'stores.glb'), round(time.time() - T0, 1)); print('DONE')
