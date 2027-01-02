"""Real boughs on the shelters: loose spruce boughs laid over the A-frame's and the cabin's roofs, a debris hut heaped up in earnest, and a bed of boughs. game/roofs.glb, and no picture of its own:
  needles  the trees' own photographed boughs (needles.webp)     timber  the game's bark and sawn ends     duff  colour alone, on the forest floor laid on from three sides
Game space: metres, y up, each shelter as shelter() in ../../../src/camp.ts has it (doorstep at the origin, running back along -z).    blender -b --python 5_roofs.py"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, time, bpy; from props import *; from common import b, g, mesh; from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT, WK = H0 + '/game/', H0 + '/work/'; T0 = time.time(); lin = lambda c: np.where(A(c) <= .04045, A(c) / 12.92, ((A(c) + .055) / 1.055) ** 2.4)
BARK, SPLIT, EU, EV, ER = (16 / 1024, 368 / 1024), (400 / 1024, 752 / 1024), 896 / 1024, (.75, .25), .47      # TIMBER in kit.ts
WOOD, ENDS = lin(rgb('#a89f93')), lin(rgb('#a89880')); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); clamp = lambda x: np.clip(x, 0, 1)
CELL = [(-.5, .03), (.5, .03), (-.5, -.97), (.5, -.97)]                                                      # as tree2.py lays the boughs on their picture: broad, broad, slim, short
def sway(x, y, k): return .5 * np.sin(x * 2.1 + y * 1.3 + k) + .3 * np.sin(x * 4.7 - y * 3.9 + k * 2.3) + .2 * np.sin(x * 9.1 + y * 8.3 - k * 1.7)
class Heap_:
    def __init__(s, kind): s.kind = kind; s.V, s.F, s.T, s.C, s.N, s.n = [], [], [], [], [], 0
    def add(s, V, F, T, C, N): V = A(V).reshape(-1, 3); s.V.append(V); s.T.append(A(T).reshape(-1, 2)); s.C.append(A(C).reshape(-1, 3)); s.N.append(unit(A(N).reshape(-1, 3))); s.F += [tuple(int(i) + s.n for i in f) for f in F]; s.n += len(V)
P = {}
def bag(name, kind): return P.setdefault(name, Heap_(kind))
# ================ a bough lying on something
GREEN, DEAD = A([.86, .86, .86]), A([.74, .40, .29])
def bough(B, surf, a0, d0, th, l, cell, h=(.02, .12), q=None, tone=1., dead=False, wide=.94, na=2, nl=3, sag=.05, flip=1., wave=.02, base=.40, curl=0., deep=lambda p: 1., cap=.13):
    """surf(a, d) is a place on what it lies on and the way out of it: `a` metres along it and `d` metres down it. It lies from (a0, d0), turned `th` from straight down, `l` long, its foot h[0] and its tip h[1] off it."""
    f = q.uniform(0, 6.28, 2); x = (np.arange(na + 1) / na - .5) * .94; V, T, C, N = [], [], [], []; c, s = np.cos(th), np.sin(th); cx, cy = CELL[cell]
    for i in range(nl + 1):
        t = i / nl; up = h[0] + (h[1] - h[0]) * t ** .8 + wave * np.sin(t * 5 + f[0]) * t + curl * t * t * l
        for j in range(na + 1):
            w = x[j] * l * wide; p, n = surf(a0 + t * l * s + w * c, d0 + t * l * c - w * s); e_ = up - sag * l * (2 * x[j]) ** 2 + wave * .7 * np.sin(x[j] * 5 + f[1]); e_ = e_ if e_ < cap * .6 else cap * (.6 + .4 * np.tanh((e_ / cap - .6) / .4)); V.append(p + n * max(-.02, e_)); T.append([(cx + x[j] * flip + 1) / 2, (cy + t * .97 + .002 + 1) / 2])
            k = tone * (base + (1.06 - base) * t ** .75) * (1 - .12 * abs(2 * x[j])) * deep(V[-1]); C.append((DEAD if dead else GREEN) * k); N.append(n * .8 + A([0, .45, 0]) + unit(p - surf(a0, d0)[0] + [0, 1e-6, 0]) * .1 * t)
    w = na + 1; F = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(nl) for j in range(na)]; V = A(V); fn = np.cross(V[1] - V[0], V[w] - V[0]); F = F if fn @ N[0] > 0 else [f[::-1] for f in F]; B.add(V, F, T, np.clip(C, 0, 1), N)
def stick(B, L, r, n=7, seed=0, tone=1., dark=None, wander=.01, ends=(True, True), lop=.35):
    """A pole along L, crooked in its own way, bark on, its ends cut on the slant."""
    q = np.random.default_rng(seed + 500); L = A(L); m = len(L); t = np.linspace(0, 1, m); L, T, s, o = frame(L); f = q.uniform(0, 6.283, 8); L = L + (s * np.sin(t * 5.1 + f[0])[:, None] + o * np.sin(t * 4.3 + f[1])[:, None]) * (wander * np.sin(np.pi * t))[:, None]; L, T, s, o = frame(L); r = np.interp(t, np.linspace(0, 1, len(r)), r) * (1 + .05 * np.sin(t * 17 + f[2])); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; per = np.clip(.5 / (6.283 * r.mean()), .6, 2.4); v0 = q.uniform(); c0 = WOOD * q.uniform(.78, 1.08) * tone; V, U, C, N = [], [], [], []
    for i in range(m):
        for j in range(n + 1): a = j / n * 6.2832 - 1.57; w = s[i] * np.cos(a) + o[i] * np.sin(a); sl = lop * r[i] * np.sin(a + f[3]) if i in (0, m - 1) else 0; V.append(L[i] + w * r[i] * (1 + .05 * np.sin(2 * a + f[4] + 5 * t[i])) + T[i] * sl); U.append((BARK[0] + j / n * (BARK[1] - BARK[0]), 1 - (v0 + d[i] * per))); C.append(c0 * (.82 + .2 * np.sin(d[i] * 5 + a + f[5])) * (dark(V[-1]) if dark else 1)); N.append(w)
    B.add(V, outward(V, grid(m, n + 1), np.repeat(L, n + 1, 0)), U, np.clip(C, 0, 1), N)
    for i, sg, on in ((0, -1, ends[0]), (m - 1, 1, ends[1])):
        if on: W = [V[i * (n + 1) + j] for j in range(n)]; B.add(W, outward(W, [tuple(range(n))], [L[i] - T[i] * sg * .05] * n), [(EU + np.cos(j / n * 6.2832) * ER * .2425, 1 - (EV[0] + np.sin(j / n * 6.2832) * ER * .485)) for j in range(n)], [np.clip(ENDS * min(1, tone) ** 2 * (dark(p) if dark else 1), 0, 1) for p in W], [T[i] * sg] * n)
def shade_under(p, lo=.55, y1=.5): return lo + (1 - lo) * float(step(-.02, y1, p[1]))
# ================ the A-frame
w, top, z0, z1 = 1.6, 2.35, -.6, -4.1; ln = z0 - z1; sl = np.hypot(w, top); nx, ny = top / sl, w / sl
def side(s):
    def at(a, d):
        """`a`: metres back from the front of the roof; past its ends and its foot it hangs."""
        t = d / sl; fr, bk = max(0., -a), max(0., a - ln - .2); z = z0 + .1 - a - fr + .40 * np.tanh(fr / .40) + bk - .34 * np.tanh(bk / .34); over = fr + bk; foot = max(0., d - sl); y = top * (1 - t) + ny * .1 + .03; return A([s * (w * t + nx * .1 + foot * .55), max(.03, y - over * over * 1.6 + foot * .35), z]), A([s * nx, ny, 0.])
    return at
AF, AW, AP = bag('aframe', 'needles'), bag('aframemore', 'needles'), bag('aframepoles', 'timber'); q = np.random.default_rng(7)
for s in (-1, 1):
    S, L_, rows = side(s), ln + .2, 8; q0 = 0
    for j in range(rows):
        n = 9
        for i in range(n):
            a = (i + .5 + q.uniform(-.34, .34)) / n * L_; end = -1 if i == 0 else 1 if i == n - 1 else 0; l = q.uniform(.72, .98) * (.86 if j == rows - 1 else 1); d = -.10 + j * .335 + q.uniform(-.09, .09); th = q.normal(0, .20) + end * q.uniform(.12, .42); d = min(d, sl + .10 - l * np.cos(th)); high = q.uniform(.085, .165); k = q.random(); q0 += 1
            bough(AF if q0 % 5 < 3 else AW, S, a, d, th, l, int(q.choice([0, 1, 2, 3], p=[.38, .38, .10, .14])), (.03, high), q, q.uniform(.74, 1.08), k < .10, flip=q.choice([-1, 1]), deep=lambda p: shade_under(p, .62, .55))
    for i in range(9): l = q.uniform(.45, .62); bough(AF, S, (i + q.uniform(.2, .8)) / 9 * L_, sl + .12 - l, q.normal(0, .28), l, int(q.choice([0, 1, 3])), (.04, q.uniform(.05, .10)), q, q.uniform(.66, .95), q.random() < .14, flip=q.choice([-1, 1]), deep=lambda p: shade_under(p, .62, .55))
    for i in range(9): a = (i + q.uniform(.2, .8)) / 9 * L_; l = q.uniform(.55, .8); bough(AF, S, a, -.19 + q.uniform(-.05, .05), q.normal(0, .22), l, int(q.integers(0, 2)), (.02, .15), q, q.uniform(.85, 1.1), q.random() < .12, base=.62, flip=q.choice([-1, 1]))   # over the ridge, butts up
    for i in range(6):                                                                                       # hanging at the mouth and the back, down each edge
        for e in (0, 1): d = .1 + i * .42 + q.uniform(-.1, .1); l = q.uniform(.5, .68); bough(AF, S, .06 if e == 0 else L_ - .06, d, (-1 if e == 0 else 1) * q.uniform(.55, .95), l, int(q.choice([1, 2, 3])), (.03, q.uniform(.05, .12)), q, q.uniform(.75, 1.02), q.random() < .1, nl=3, deep=lambda p: shade_under(p, .62, .55))
def verge(s):
    """The open edge of the roof, seen from before it: `a` metres out from the poles, `d` down the slope. Boughs hung there close the gap between the poles and what's laid on them."""
    def at(a, d): t = d / sl; return A([s * (w * t + nx * a), max(.03, top * (1 - t) + ny * a), z0 + .10 + .05 * np.sin(d * 5 + s)]), A([0, .1, .995])
    return at
for s in (-1, 1):
    for i in range(11): bough(AF, verge(s), .085 + q.uniform(-.03, .03), -.06 + i * .245 + q.uniform(-.05, .05), q.normal(0, .16) + s * 0., q.uniform(.36, .50), int(q.choice([0, 1, 2, 3], p=[.3, .3, .2, .2])), (.01, q.uniform(.03, .09)), q, q.uniform(.7, 1.02), q.random() < .14, wide=.72, nl=3, sag=.02, flip=q.choice([-1, 1]), deep=lambda p: shade_under(p, .7, .5))
def back(a, d): return A([a, max(.03, top + .12 - d), z1 - .05]), A([0, 0, -1.])
for i in range(15): r_ = i / 15; d = .08 + 1.55 * r_ ** .75; half = w * (d / (top + .12)) * .8; bough(AF, back, q.uniform(-half, half), d, q.normal(0, .22), q.uniform(.7, .95), int(q.integers(0, 2)), (.02, q.uniform(.05, .13)), q, q.uniform(.66, .95), q.random() < .16, deep=lambda p: shade_under(p, .6, .6))
for i in range(4):                                                                                           # poles leant on in pairs to hold it all down, crossing over the ridge
    for s in (-1, 1): z = z0 - .30 - i * (ln - .6) / 3 + q.uniform(-.09, .09) + s * .035; up = .215; k0, k1 = -.14 - q.uniform(0, .07), sl + .06; n_ = A([s * nx, ny, 0]); ps = [A([s * w * (d / sl), top * (1 - d / sl), z + (d / sl - .3) * q.uniform(-.1, .1)]) + n_ * (up + (.03 if d < 0 else 0) - (.09 if d > sl else 0)) for d in np.linspace(k0, k1, 6)]; stick(AP, ps, (.026, .031, .036), 7, 20 + i * 2 + (s > 0), wander=.016, dark=lambda p: shade_under(p, .6, .4))
# ================ the cabin's roof
cw, wall, peak = 2.3, 2.0, 3.15; cz0, cz1 = -.8, -5.0; out, rise = cw + .45, peak - wall + .18; csl = np.hypot(rise, out); cx_, cy_ = rise / csl, out / csl; CB = Heap_('needles')
def cside(s):
    def at(a, d): t = d / csl; fr, bk = max(0., -a), max(0., a - 5.1); over = fr + bk; foot = max(0., d - csl); return A([s * (out * t + cx_ * .13 - .25 * foot), max(1.72, wall + rise * (1 - t) + cy_ * .13 - over * over * 1.8 - foot * .75), cz0 + .45 - a - fr + .30 * np.tanh(fr / .30) + bk - .30 * np.tanh(bk / .30)]), A([s * cx_, cy_, 0.])
    return at
CH = (-1.35, -4.62, .5, .46)
def by_chimney(S, a, d, th, l, wd):
    for t in np.linspace(0, 1, 5):
        for x in (-.47, -.2, .2, .47):
            p, _ = S(a + t * l * np.sin(th) + x * wd * l * np.cos(th), d + t * l * np.cos(th) - x * wd * l * np.sin(th))
            if abs(p[0] - CH[0]) < CH[2] + .02 and abs(p[2] - CH[1]) < CH[3] + .02: return True
    return False
q = np.random.default_rng(19)
for s in (-1, 1):
    S = cside(s); rows, n = 8, 11
    for j in range(rows):
        for i in range(n):
            a = (i + .5 + q.uniform(-.34, .34)) / n * 5.1; end = -1 if i == 0 else 1 if i == n - 1 else 0; l = q.uniform(.74, 1.02); th = q.normal(0, .18) + end * q.uniform(.1, .35); d = min(-.06 + j * .365 + q.uniform(-.09, .09), csl + .20 - l * np.cos(th)); c = int(q.choice([0, 1, 2, 3], p=[.40, .40, .08, .12]))
            if by_chimney(S, a, d, th, l, .94): continue
            bough(CB, S, a, d, th, l, c, (.03, q.uniform(.08, .15)), q, q.uniform(.74, 1.08), q.random() < .10, flip=q.choice([-1, 1]))
    for i in range(12):
        a = (i + q.uniform(.25, .75)) / 12 * 5.1; l = q.uniform(.55, .78)
        if not by_chimney(S, a, -.18, 0, l, .94): bough(CB, S, a, -.17 + q.uniform(-.04, .04), q.normal(0, .2), l, int(q.integers(0, 2)), (.02, .13), q, q.uniform(.85, 1.1), q.random() < .1, base=.62)
    for i in range(8):
        for e in (0, 1):
            a, d, th, l = .05 if e == 0 else 5.05, .02 + i * .37 + q.uniform(-.1, .1), (-1 if e == 0 else 1) * q.uniform(.55, 1.05), q.uniform(.44, .62)
            if not by_chimney(S, a, d, th, l, .94): bough(CB, S, a, d, th, l, int(q.choice([0, 1, 2, 3])), (.03, q.uniform(.05, .10)), q, q.uniform(.74, 1.05), q.random() < .12, flip=q.choice([-1, 1]))
    for i in range(13):
        a, d, th, l = (i + q.uniform(.2, .8)) / 13 * 5.1, csl - q.uniform(.30, .42), q.normal(0, .25), q.uniform(.5, .66)
        if not by_chimney(S, a, d, th, l, .94): bough(CB, S, a, d, th, l, int(q.choice([0, 1, 2, 3])), (.03, q.uniform(.03, .08)), q, q.uniform(.7, 1.02), q.random() < .12, flip=q.choice([-1, 1]))
    # and close in round the chimney, where the long ones can't go: short ones laid by hand
    if s < 0:
        for a, d, th, l in ((3.70, 1.05, .1, .42), (3.68, 1.45, -.1, .42), (3.72, 1.85, .05, .42), (4.92, 1.0, -.15, .40), (4.90, 1.4, .1, .40), (4.93, 1.8, -.05, .40), (4.0, 2.10, .15, .50), (4.35, 2.12, -.1, .50), (4.68, 2.10, .0, .50), (4.05, .45, .1, .40), (4.4, .42, -.1, .40), (4.75, .46, .1, .40)):
            if not by_chimney(S, a, d, th, l * .97, .94): bough(CB, S, a, d, th, l, int(q.integers(0, 2)), (.03, .10), q, q.uniform(.74, 1.02), q.random() < .2, flip=q.choice([-1, 1]))
# ================ the debris hut
DW, DT, dz0, dz1 = 1.15, 1.25, -.5, -3.3; DL = dz0 - dz1; seed = 3
def heap(a, t):
    """The heap's own round surface: `a` 0..1 over it from side to side, `t` 0..1 back from the door (as heap() in camp.ts, without its lumps)."""
    th = a * np.pi; half = DW * (1.08 - t * .38); h = (DT + .16 - t * (DT - .42)) * np.sqrt(max(0, 1 - (max(0, t - .8) / .2) ** 2 * .75)); return A([-np.cos(th) * half, np.sin(th) ** .8 * h - .08, dz0 - .12 - t * (DL - .05)])
rs = np.random.default_rng(5); W3 = [(rs.normal(0, 1, 3) * f, rs.uniform(0, 6.28), k) for f, k, m in ((2.2, .050, 6), (5., .030, 9), (11., .016, 12)) for _ in range(m)]
def lumps(p): l = sum(k * np.sin(p @ v + f) for v, f, k in W3) * .80; return .055 * np.tanh(l / .055) if l > 0 else .14 * np.tanh(l / .14)
def heaped(a, t):
    e = 1e-3; p = heap(a, t); du = heap(min(1, a + e), t) - heap(max(0, a - e), t); dv = heap(a, min(1, t + e)) - heap(a, max(0, t - e)); n = np.cross(du, dv); n = unit(n if np.linalg.norm(n) > 1e-9 else A([0, 0, -1.])); n = n if n @ (p - [0, .15, p[2] + (.6 if t > .9 else 0)]) > 0 else -n; foot = abs(a - .5) * 2; return p + n * (lumps(p) * (1 - .5 * foot ** 8) + .05 * foot ** 6), n
D = bag('debris', 'duff'); nu, nv = 44, 22; V, C = [], []; T1 = .15; ts = T1 + (1 - T1) * np.linspace(0, 1, nv + 1) ** .95
LEAF, NEEDLE = lin(rgb('#86714f')), lin(rgb('#57462f'))
def earth(p, k=1.): m = clamp(.5 + .6 * np.sin(p @ [3.1, 4.3, 2.7] + 1) * np.sin(p @ [-2.2, 3.9, 4.4]) + 1.6 * lumps(p * 1.7)); return (LEAF * m + NEEDLE * (1 - m)) * (1 + 3.2 * lumps(p * 1.3 + 2)) * k
def footed(p, a): foot = abs(a - .5) * 2; k = max(0., foot - .93) / .07; return p + A([np.sign(a - .5) * (.20 + .07 * np.sin(p[2] * 7)) * k, -.42 * k * k, 0])      # its foot goes on down, for ground that falls away
for t in ts:
    for i in range(nu + 1): a = i / nu; p = footed(heaped(a, t)[0], a); V.append(p); C.append(earth(p, .62 + .38 * float(step(-.05, .5, p[1]))))
D.add(V, outward(V, grid(nv + 1, nu + 1), [A([0, .1, min(p[2], dz0 - .2) + (.5 if p[2] < dz1 + .5 else 0)]) for p in V]), np.zeros((len(V), 2)), np.clip(C, 0, 1), np.zeros((len(V), 3)) + [0, 1, 0])
def hole(a, z): u = abs(a - .5) * 2; return A([np.sign(a - .5) * (.52 + .03 * np.sin(z * 9)) * u ** .74, 1.17 * (1 - u ** 1.32) - .04 - (.10 if u > .97 else 0), z])
def front(a, u):
    """The front of the heap: `u` 0 at the edge of the way in, 1 where it turns over on to the roof."""
    o_, n = heaped(a, T1); i_ = hole(a, dz0 - .03); f = np.sin(np.pi * np.clip(u, 0, 1)) ** .8; p = o_ * u + i_ * (1 - u) + A([0, 0, .09 * f]) + unit(A([o_[0], o_[1] - .1, 0])) * .05 * f; return p + A([.6, .5, 1.]) * lumps(p * 1.5) * .7 * f
V, C, M = [], [], []; al = np.linspace(0, 1, nu + 1)
for u in (1, .82, .6, .38, .18, 0):
    for a in al: p = footed(front(a, u), a) if u == 1 else front(a, u); V.append(p); M.append(A([0, .25, dz0 - .9])); C.append(earth(p, (.55 + .45 * u) * (.62 + .38 * float(step(-.05, .4, p[1])))))
# Inside it's a tunnel packed with the same stuff, lower and narrower toward your feet, with the day coming in over the sill and dying away.
IN = ((-.66, .62, 1.), (-.92, .47, .97), (-1.25, .33, .90), (-1.7, .21, .80), (-2.25, .12, .66), (-2.8, .07, .50))
def tunnel(a, z, c): p = hole(a, z); w_ = A([np.sin(a * 21 + z * 9), np.sin(a * 17 - z * 13 + 1), 0]) * .018 * min(1, (-z - .6) * 3); return A([p[0] * (.55 + .45 * c), p[1] * c if p[1] > 0 else p[1], z]) + w_
for z, k, c in IN:
    for a in al: p = tunnel(a, z, c); V.append(p); M.append(p + (p - A([0, .35 * c, z])) * .5); C.append(earth(p, k))
for a in al: p = tunnel(a, -2.82, .5) * A([.02, .5, 1]); V.append(p); M.append(p + A([0, 0, -1.])); C.append(earth(p, .05))
D.add(V, outward(V, grid(6 + len(IN) + 1, nu + 1), M), np.zeros((len(V), 2)), np.clip(C, 0, 1), np.zeros((len(V), 3)) + [0, 1, 0])
def over(s):
    def at(a, d): t = T1 + (1 - T1) * clamp(a / (DL * .85)); u = d / 1.80; p, n = heaped(clamp(.5 + s * u / 2), t); past = max(0., -a); foot = max(0., u - 1); return p + A([s * foot * .5, -.25 * foot - past * past * 1.6, past * .9]), n
    return at
def face(s):
    def at(a, d):
        """`a` metres out from the edge of the way in, `d` metres down beside it from its top."""
        k = clamp(.5 + s * clamp(d / 1.75) / 2); u = a / .62; e = .02; p = front(k, clamp(u)); du = front(k, min(1, clamp(u) + e)) - front(k, max(0, clamp(u) - e)); dk = front(clamp(k + e), clamp(u)) - front(clamp(k - e), clamp(u)); n = unit(np.cross(du, dk)); n = n if n[2] + n[1] * .5 > 0 else -n; return p + A([-s * .3, .1, .4]) * max(0., -a) + A([0, -.3 * max(0., d - 1.75), 0]), unit(n + A([0, .1, .3]))
    return at
# Real ones are a knee-deep heap of whatever was raked up (dead grass, leaves, rotten twigs), held down by boughs and dead branches laid on anyhow: what makes them is that nothing lies flat, and that the sticks' ends stand out past the ridge.
DR2 = bag('debrisproud', 'needles'); DB, DT_, DF, DP, DR = bag('debrisboughs', 'needles'), bag('debrissticks', 'timber'), bag('debrisleaves', 'flora'), bag('debrispokes', 'timber'), bag('debrisbrush', 'flora'); q = np.random.default_rng(23); at_foot = lambda p: shade_under(p, .72, .3)      # (the last two stand out too far to lie under a tarp)
FERN = [lin(rgb(c)) for c in ('#8d7658', '#6f5a45', '#a08a68', '#5f4c3c')]; STRAW = [lin(rgb(c)) for c in ('#a39177', '#897962', '#b3a284', '#74644f', '#97876c')]; LITTER = [A(c) for c in ([.44, .36, .36], [.34, .29, .30], [.58, .47, .42], [.28, .23, .24])]; TWIG = [A(c) for c in ([1.5, 1.42, 1.35], [1.1, 1.02, .95], [1.9, 1.8, 1.7])]
def laid(surf, a, d, th, l, cell, h, c, wide, nl=3, up=(0, 1), side=(.03, .97), cap=.10, B=None, dark=.60, na=2):
    """A handful of something off the plants' picture (four squares by four), lying on something: its foot h[0] off it and its tips h[1]."""
    B = B or DF; f = q.uniform(0, 6.28); V, T, C, N = [], [], [], []; cc, ss = np.cos(th), np.sin(th); tilt = q.normal(0, .10)
    for i in range(nl + 1):
        t = i / nl
        for j in range(na + 1): x = j / na - .5; p, n = surf(a + t * l * ss + x * wide * cc, d + t * l * cc - x * wide * ss); V.append(p + n * max(.004, min(cap, h[0] + (h[1] - h[0]) * t + .015 * np.sin(t * 5 + f + x * 3) - .05 * abs(x) + tilt * x * wide))); sx = side[0] + (side[1] - side[0]) * (x + .5); ty = up[0] + (up[1] - up[0]) * t; T.append([(cell % 4 + sx) / 4, 1 - (cell // 4 + 1 - ty) / 4]); C.append(c * (dark + (1 - dark) * t) * at_foot(V[-1])); N.append(n + A([0, .5, 0]))
    F = grid(nl + 1, na + 1); fn = np.cross(A(V[1]) - V[0], A(V[na + 1]) - V[0]); B.add(V, F if fn @ N[0] > 0 else [f_[::-1] for f_ in F], T, np.clip(C, 0, 1), N)
pick = lambda L: L[q.integers(0, len(L))]; LONG = DL * .85
# The leaves themselves, most of what there is to see, are strewn over it one by one by the game (strewnOver in camp.ts), from the birches' own; here is what lies in among them and on top.
BRUSH = [3, 3, 3, 10]; BROWN = A([1.0, .38, .36])
def twigs(k): return A([1., 1., 1.]) * q.uniform(.6, 1.05)      # (their own colours, a purple and a red, are put right in camp.ts)
def dry(B, surf, a, d, th, l, h, tone, **k):
    """A bough so long dead that its needles are brown."""
    n = len(B.C); bough(B, surf, a, d, th, l, int(q.integers(0, 4)), h, q, tone, True, **k); B.C[n] = np.clip(B.C[n] * (BROWN / DEAD), 0, 1)
for s in (-1, 1):
    S, Q = over(s), face(s)
    # Dead grass by the armful, its heads downhill: a skirt of it round the foot, where it has slid, and wisps caught higher up.
    for j in range(4):
        for i in range(8):
            if j < 2 and q.random() < .55: continue
            a = (i + .5 + q.uniform(-.45, .45)) / 8 * LONG; l = q.uniform(.38, .60); th = q.normal(0, .6); d = min(.35 + j * .36 + q.uniform(-.16, .16), 1.90 - l * np.cos(th))
            laid(S, a, d, th, l, int(q.choice([6, 7])), (.006, q.uniform(.04, .11)), pick(STRAW) * q.uniform(.5, .92), l * q.uniform(.95, 1.25), 2, (.02, .80), cap=.12, dark=.5)
    for i in range(13):
        a = (i + q.uniform(.1, .9)) / 13 * (LONG + .1) - .03; l = q.uniform(.30, .48); laid(S, a, 1.62 + q.uniform(-.06, .08), q.normal(0, .6), l, int(q.choice([6, 7])), (.03, q.uniform(.03, .08)), pick(STRAW) * q.uniform(.5, .9), l * 1.25, 2, (.02, .80), cap=.12, dark=.5)
    for i in range(7): laid(S, q.uniform(0, LONG), q.uniform(.1, 1.3), q.normal(0, .7), q.uniform(.26, .40), int(q.choice([4, 5])), (.02, q.uniform(.06, .12)), pick(FERN) * q.uniform(.55, .9), .32, cap=.14, dark=.6)
    # A few boughs to hold it: nearly all long dead, and a green one or two.
    for i in range(7):
        a = (i + .5 + q.uniform(-.4, .4)) / 7 * LONG; l = q.uniform(.42, .70); th = q.normal(0, .7); d = min(q.uniform(-.15, 1.25), 1.86 - l * max(.3, np.cos(th)))
        if i in (2, 5) and s > 0 or i == 3 and s < 0: bough(DB, S, a, d, th, l, int(q.integers(0, 4)), (.05, q.uniform(.08, .13)), q, q.uniform(.5, .7), False, nl=3, sag=.02, wave=.03, flip=q.choice([-1, 1]), deep=at_foot, cap=.13)
        else: dry(DB, S, a, d, th, l, (.04, q.uniform(.08, .14)), q.uniform(.55, .95), nl=3, sag=.02, wave=.03, flip=q.choice([-1, 1]), deep=at_foot, cap=.13)
    for i in range(9):
        l = q.uniform(.30, .50); u = q.choice([.12, .3, .47]) + q.uniform(-.08, .08); d = min(-.05 + i * .19, 1.80 - l)
        laid(Q, u, d, q.normal(.15, .5), l * 1.05, int(q.choice([6, 7])), (.01, q.uniform(.05, .10)), pick(STRAW) * q.uniform(.5, .9), l * 1.1, 2, (.02, .80), dark=.5)
        if i in (2, 5, 7): dry(DB, Q, u, d, q.normal(.2, .6), l, (.04, .10), q.uniform(.55, .9), sag=.02, flip=q.choice([-1, 1]), deep=at_foot, cap=.12)
    # Dead branches laid on over it all, anyhow: from the ground to past the ridge, aslant, or along it; some half under the leaves.
    for i in range(15):
        long_ = i < 10; a0 = (i % 10 + q.uniform(.1, .9)) / 10 * (LONG - .1) + .04; a1 = np.clip(a0 + q.normal(0, .5 if long_ else .9), -.05, LONG); d1 = q.choice([q.uniform(1.0, 1.4), q.uniform(1.5, 1.98)], p=[.35, .65]) if long_ else q.uniform(.5, 1.5); top_ = -.06 if i % 10 in (0, 1, 3, 4, 6, 8) and long_ else q.uniform(.1, .6); ps = []; r0 = q.choice([q.uniform(.009, .013), q.uniform(.016, .027)], p=[.45, .55]); w_ = q.uniform(0, 6.28); up_ = q.uniform(.045, .105)
        for k in np.linspace(0, 1, 7): p, n = S(a0 + (a1 - a0) * k, top_ + (d1 - top_) * k); ps.append(p + n * (up_ + .024 * np.sin(k * 7 + w_)))
        stick(DT_, ps, (r0, r0 * 1.35), 6, 60 + i + 20 * (s > 0), tone=q.uniform(.55, 1.1), dark=lambda p: shade_under(p, .6, .3), wander=.05)
        if long_ and top_ < 0:          # its thin end goes on up past the ridge, leaning over to the other side
            e, way = ps[0], unit(ps[0] - ps[1]); way = unit(way + A([-s * .35, .55, q.uniform(-.3, .3)])); ln_ = q.uniform(.18, .50); stick(DP, [e - way * .05, e + way * ln_ * .5, e + way * ln_ + A([0, -.02, q.uniform(-.05, .05)])], (r0 * .98, r0 * .5), 5, 160 + i + 20 * (s > 0), tone=q.uniform(.6, 1.1), wander=.015)
        for m_ in ((ps[2], ps[4]) if i % 2 else (ps[3],)): n = S(a0, .5)[1]; stick(DP, [m_, m_ + unit(n * .7 + A([0, .5, q.uniform(-1., 1.)])) * q.uniform(.10, .26)], (r0 * .5, r0 * .25), 4, 260 + i, tone=q.uniform(.6, 1.), wander=.012)
    # Brush: dead twigs by the handful, close down in the leaves and with their ends in the air.
    for i in range(16): l = q.uniform(.34, .62); laid(S, q.uniform(.02, LONG), q.uniform(-.1, 1.4), q.uniform(-1.5, 1.5), l, (k_ := int(pick(BRUSH))), (.03, q.uniform(.07, .12)), twigs(k_) * q.uniform(.5, .95), l * .95, 2, cap=.13, dark=.8)
    for i in range(13): l = q.uniform(.38, .66); laid(S, q.uniform(.05, LONG), q.uniform(.0, 1.3), q.uniform(-1.4, 1.4), l, (k_ := int(pick(BRUSH))), (.06, q.uniform(.14, .30)), twigs(k_) * q.uniform(.5, .9), l * .95, 2, cap=.32, B=DR, dark=.8)
    for i in range(8): l = q.uniform(.24, .40); laid(S, q.uniform(.0, LONG), q.uniform(-.05, .9), q.normal(0, 1.1), l, int(q.choice([6, 7])), (.03, q.uniform(.12, .22)), pick(STRAW) * q.uniform(.55, .9), l * 1.1, 2, (.02, .85), cap=.24, B=DR, dark=.5)
    for i in range(3): dry(DR2, S, q.uniform(.1, LONG), q.uniform(-.1, .8), q.normal(0, .9), q.uniform(.34, .55), (.06, q.uniform(.18, .27)), q.uniform(.6, .95), nl=3, sag=.02, wave=.05, flip=q.choice([-1, 1]), deep=at_foot, cap=.27)
    for i in range(6): l = q.uniform(.34, .5); laid(Q, q.uniform(.1, .5), q.uniform(.1, 1.2), q.uniform(-.9, 1.3), l, (k_ := int(pick(BRUSH))), (.05, q.uniform(.10, .22)), twigs(k_) * q.uniform(.5, .9), l * .95, 2, cap=.25, B=DR, dark=.8)
    for i in range(14): l = q.uniform(.30, .48); laid(Q, .02 + i * .043, (1.16 if i % 2 else 1.42) + q.uniform(-.06, .08), q.normal(.1, .4), l, int(q.choice([6, 7])), (.03, q.uniform(.05, .10)), pick(STRAW) * q.uniform(.5, .9), l * 1.2, 2, (.02, .80), cap=.14, dark=.5)
    for i in range(3):                                                                                       # and stood against its front, either side of the way in
        u0, u1 = .12 + i * .17, .05 + i * .07; ps = []; r0 = q.uniform(.012, .019)
        for k in np.linspace(0, 1, 6): p, n = Q(u1 + (u0 - u1) * k, -.02 + (1.62 + .12 * i) * k); ps.append(p + n * (.085 + .012 * np.sin(k * 6 + i)))
        stick(DT_, ps, (r0 * .8, r0 * 1.2), 6, 300 + i + 20 * (s > 0), tone=q.uniform(.7, 1.1), dark=lambda p: shade_under(p, .6, .3), wander=.03)
for z, c, k in ((-.80, .985, .62), (-1.02, .95, .50), (-1.30, .89, .36), (-1.62, .82, .26)):
    for s in (-1, 1): ps = [tunnel(.5 + s * u / 2, z + .05 * u * s, c) * A([.93, .96, 1]) + A([0, 0, 0]) for u in (1., .75, .5, .25, .03)]; stick(DT_, ps, (.016, .012), 6, 400 + int(-z * 100) + s, tone=k, wander=.01, ends=(False, False))
for s, lean in ((-1, .06), (1, -.05)): stick(DT_, [(s * .50, -.75, dz0 + .10), (s * .36, .1, dz0 + .07), (s * .06, 1.05, dz0 + .02), (-s * .10, 1.50 + lean, dz0 - .02)], (.050, .046, .036), 12, 90 + s, tone=.86, wander=.012, dark=lambda p: shade_under(p, .6, .3))
stick(DT_, [(.02, 1.36, dz0 + .30), (0, 1.33, dz0 + .05), (0, 1.28, dz0 - .5)], (.050, .056), 12, 95, tone=.8, wander=.004)
# ================ a bed of boughs, 1.5 by 1.9 metres, its foot at +z
BD = bag('bed', 'needles'); q = np.random.default_rng(31)
def lie(a, d): u, v = a / .75, (d - .95) / .95; e = max(0., (1 - abs(u) ** 4) * (1 - abs(v) ** 6)) if abs(u) < 1 and abs(v) < 1 else 0.; return A([a, .075 + .085 * np.sqrt(e), d - .95]), A([0, 1., 0])
for j in range(6):
    for i in range(5): a = (i + .5 + q.uniform(-.35, .35)) / 5 * 1.36 - .68; l = q.uniform(.55, .8); th = q.normal(0, .3) - a * .35; bough(BD, lie, a, min(-.05 + j * .29 + q.uniform(-.07, .07), 1.98 - l), th * -1, l, int(q.choice([0, 1, 2, 3], p=[.35, .35, .12, .18])), (.02, q.uniform(.05, .10)), q, q.uniform(.7, 1.05), q.random() < .16, sag=.03, flip=q.choice([-1, 1]))
for s in (-1, 1):
    for i in range(6): bough(BD, lie, s * .52, .12 + i * .31 + q.uniform(-.06, .06), s * q.uniform(1.1, 1.6), q.uniform(.34, .46), int(q.choice([1, 2, 3])), (.03, .045), q, q.uniform(.62, .95), q.random() < .2, nl=2)
# ================ in Blender
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; done, raw = {}, {}
for name, q_ in P.items():
    V, T, C, N = (np.vstack(k) for k in (q_.V, q_.T, q_.C, q_.N)); F3 = [t for f in q_.F for t in ([f] if len(f) == 3 else [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)])]; F3 = A(F3).astype(int)
    if q_.kind == 'duff':                                                                                    # one skin, lit smooth
        fn = np.cross(V[F3[:, 1]] - V[F3[:, 0]], V[F3[:, 2]] - V[F3[:, 0]]); key = np.round(V, 4); _, ix = np.unique(key, axis=0, return_inverse=True); ix = ix.ravel(); s_ = np.zeros((ix.max() + 1, 3)); [np.add.at(s_, ix[F3[:, k]], fn) for k in range(3)]; N = unit(s_[ix])
    raw[name] = [V, F3, T, C, N]
# The snow shelter's heap comes ready made.
if not os.path.exists(WK + 'snowheap.npz'): import subprocess; subprocess.run([sys.executable, H0 + '/4_snowheap.py'], check=True)
sh = np.load(WK + 'snowheap.npz')
q = np.random.default_rng(1); z = np.sqrt(1 - (np.arange(32) + .5) / 32); a = np.arange(32) * 2.39996; DIR = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
def closed_in(names, reach, by, k0=.9, low=.45):
    """How closed in each corner is by the things in `by`, laid on its colour."""
    Vs, Fs, n = [], [], 0
    for k in by: Vs += raw[k][0].tolist(); Fs += (raw[k][1] + n).tolist(); n = len(Vs)
    tree = BVHTree.FromPolygons(Vs, Fs)
    for k in names:
        V, F, T, C, N = raw[k]
        for i in range(len(V)):
            t = np.cross(N[i], [0, 0, 1] if abs(N[i][2]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t); u = np.cross(N[i], t); s = 0; at = Vector(V[i] + N[i] * .012)
            for d in DIR:
                hit = tree.ray_cast(at, Vector(t * d[0] + u * d[1] + N[i] * d[2]), reach)[3]
                if hit is not None: s += 1 - hit / reach
            C[i] *= max(low, 1 - k0 * s / len(DIR))
closed_in(['debris'], .22, ['debris', 'debrissticks', 'debrisboughs'], .7, .55); closed_in(['aframepoles', 'debrissticks'], .15, ['debris', 'debrisboughs', 'aframe', 'aframemore'], .6)
# And so do the coals, the burnt logs and the ash of a fire (../camp/5_firebed.py, with its ring).
fb = np.load(H0 + '/../camp/work/firebed.npz')
for k in ('coals', 'brand1', 'brand2', 'ashbed'): raw[k] = [fb[f'{k}_{j}'] for j in 'VFTCN']
raw['snowheap'] = [sh['V'], sh['F'], np.zeros((len(sh['V']), 2)), lin(sh['C']), sh['N']]
for name, (V, F, T, C, N) in raw.items(): o = mesh(name, b(V), F, T, np.clip(C, 0, 1), None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']; done[name] = o
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'roofs.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); SC['kind'] = str({k: v.kind for k, v in P.items()}); bpy.ops.wm.save_as_mainfile(filepath=WK + 'roofs.blend')
import json; json.dump({k: dict(kind=P[k].kind if k in P else 'snow', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=np.round(np.c_[T[:, 0], 1 - T[:, 1]], 5).ravel().tolist(), c=np.round(np.clip(C, 0, 1), 3).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, T, C, N) in raw.items()}, open(WK + 'roofs.json', 'w'))
print('INFO triangles', {k: (len(v[1]), len(v[0])) for k, v in raw.items()}, sum(len(v[1]) for v in raw.values()), os.path.getsize(OUT + 'roofs.glb'), round(time.time() - T0, 1)); print('DONE')
