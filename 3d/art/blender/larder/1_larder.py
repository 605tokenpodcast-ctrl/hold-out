"""Food put by: canvas bags gathered in by a cord, split salmon and strips of meat dried over a pole. larder.glb for ../../models.mjs.
No picture of their own: their colours are in their corners, and all lie on one plain spot of the camp's (TEXEL), so they're drawn with its stuff.    python3 1_larder.py [--look]"""
import sys, os, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../rides']
from hull import *
import pickle; src = open(HERE + '/../rides/4_pack.py').read(); exec(src[src.index('def unglb'):src.index('G = {}\nL = []')], globals())
rng = np.random.default_rng(4)
def lump(p, k, s=0): # soft uneven stains, by sums of waves
    p = np.asarray(p) * k; r = np.random.default_rng(90 + s); o = 0
    for i in range(7): d = unit(r.normal(size=3)) * r.uniform(.6, 1.9); o = o + np.sin(p @ d + r.uniform(0, 6.28)) / 7 ** .5
    return o
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: np.asarray(a) * (1 - np.asarray(k)[:, None]) + np.asarray(b) * np.asarray(k)[:, None]
# ---- Bags: a round of canvas filled with dried food, its mouth gathered in by a cord and standing up past it in a ruff
def pleat(a, n, q, deep=.55): # gathers of uneven width round the neck: broad rounded ridges with narrow valleys, 0 on a ridge and 1 in a valley
    w = np.cumsum(q.uniform(.55, 1.5, n)); w = np.concatenate([[0], w / w[-1]]) * 2 * np.pi; h = np.append(q.uniform(.55, 1., n), 0); h[-1] = h[0]; x = (a + q.uniform(0, 6.28)) % (2 * np.pi); i = np.clip(np.searchsorted(w, x, 'right') - 1, 0, n - 1); t = (x - w[i]) / (w[i + 1] - w[i])
    return (1 - np.sin(np.pi * t) ** deep) * (h[i] * (1 - t) + h[i + 1] * t)
def bag(name, tone, seed, wide=.108, tall=.172, ruff=.050, lean=(.010, .004), R=120, H=64):
    q = np.random.default_rng(seed); a = np.arange(R) / R * 2 * np.pi; f = q.uniform(0, 6.28, 9); pin = .0185
    # Its outline from under its middle, over the belly and in to the cord, then out again: (how far out, how high), evenly spaced along the cloth.
    K = np.array([(0, 0), (.45, 0), (.74, 0), (.90, .035), (.985, .14), (1.0, .30), (.955, .48), (.83, .66), (.62, .81), (.40, .91), (.24, .965), (pin / wide, 1.0)]) * [wide, tall]
    U = np.array([(pin, 0), (pin * 1.25, .12), (.034, .45), (.049, .80), (.056, 1.)]) * [1, ruff] + [0, tall]
    def even(K, n): # a smooth line through them
        t = np.linspace(0, len(K) - 1, 400); i = np.clip(t.astype(int), 0, len(K) - 2); u = (t - i)[:, None]; E = np.vstack([2 * K[0] - K[1], K, 2 * K[-1] - K[-2]]); p0, p1, p2, p3 = E[i], E[i + 1], E[i + 2], E[i + 3]
        L = .5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); s = np.linspace(0, d[-1], n); return np.column_stack([np.interp(s, d, L[:, 0]), np.interp(s, d, L[:, 1])])
    body, top = even(K, H), even(U, 15)[1:]; k = H - 1; L = np.vstack([body, top]); big, mid, fine = pleat(a, 9, q, .7), pleat(a, 17, q, .6), pleat(a, 31, q, .6); ruffle = pleat(a, 13, q, .8); P = []; V = []
    for j, (r, y) in enumerate(L):
        h = y / tall; low = min(1, r / (.5 * wide))
        if j <= k:
            into = step(.18, .97, h); A = wide * (.115 * step(.16, .75, h) * (1 - step(.93, 1., h)) * big + .17 * step(.42, .93, h) * (1 - .45 * step(.9, 1., h)) * mid + .05 * step(.74, .97, h) * (1 - .4 * step(.93, 1., h)) * fine)
            lumps = 1 + (.055 * np.sin(2 * a + f[0] + h * 2) + .040 * np.sin(3 * a + f[1] - h * 4) + .020 * np.sin(5 * a + f[2] + h * 9) + .012 * np.sin(8 * a + f[3] - h * 14)) * (1 - step(.55, .95, h)) # what's in it
            ears = .10 * wide * np.abs(np.cos(a + f[4])) ** 10 * step(.34, .05, h) * step(.55, .9, r / wide) # the corners of its seam, squeezed out at the foot
            slump = wide * .020 * step(.02, .16, h) * step(.50, .2, h) * np.sin(h * 62 + 2.2 * np.sin(2 * a + f[5]) + f[6]) * (.5 + .5 * np.sin(3 * a + f[7])) # slack creases across its foot
            rr = np.maximum(r * lumps + ears + slump - A * (r / wide) ** .35, .0125); yy = y + .016 * step(.25, .0, h) * (r > .7 * wide) * 0 + .004 * np.sin(2 * a + f[8]) * step(.6, 1., h); v = np.clip(1.1 * step(.3, .9, h) * (.5 * big + .5 * mid) * (1 - .3 * into), 0, 1)
        else:
            g = (y - tall) / ruff; rr = r * (1 - (.20 + .30 * g) * ruffle) + .007 * g * np.sin(3 * a + f[0]); yy = y + .004 * np.sin(2 * a + f[8]) + g * (.010 * np.sin(2 * a + f[1]) + .005 * np.sin(5 * a + f[2])) - .010 * g ** 3 * (1 - ruffle); v = .8 * ruffle
        e = step(0, 1, h if h < 1 else 1) ** 1.5 + max(0, h - 1) * 2.2; P.append(np.column_stack([np.cos(a) * rr + lean[0] * e, np.broadcast_to(yy, rr.shape), np.sin(a) * rr + lean[1] * e])); V.append(np.broadcast_to(v, rr.shape))
    P = np.array(P); V = np.array(V); m = grid(P, True); inner = grid(P[k + 1:], True); inner.v -= inner.n * .0016; inner.flip(); nv = len(m.v)
    vv = np.concatenate([V, V[:, :1]], 1).reshape(-1) if nv == (R + 1) * len(P) else V.reshape(-1); q3 = m.v; base = lin(tone); c = np.tile(base, (nv, 1)) * (1 + .05 * lump(q3, 38, 1) + .035 * lump(q3, 130, 2))[:, None]
    c = mix(c, base * [.62, .56, .48], .55 * vv); c = mix(c, base * [.52, .46, .38], .65 * step(.045, .0, q3[:, 1]) + .25 * step(.6, 1.4, lump(q3, 24, 3)))
    along = np.abs(np.sin((np.arctan2(q3[:, 2] - 0, q3[:, 0]) + f[4]) )) ; c *= (1 - .22 * step(.035, .0, along) * step(.1, .2, q3[:, 1] / tall))[:, None]; m.c = np.clip(c, 0, 1); inner.c = np.tile(base * .62, (len(inner.v), 1)); m = join([m, inner])
    at = P[k].mean(0); R_ = np.linalg.norm(P[k][:, [0, 2]] - at[[0, 2]], axis=1).mean() + .0022; w = np.linspace(0, 6 * np.pi, 44); coil = np.column_stack([at[0] + np.cos(w) * R_, at[1] - .005 + w * .00055 + .0008 * np.sin(w), at[2] + np.sin(w) * R_]); e = coil[-1]; cordc = '#6b5334'
    cord = tube(list(coil), .0021, 5, cordc); ends = [tube([e, e + [.010, .005, s * .008], e + [.022, -.008, s * .014], e + [.032 + .004 * s, -.040, s * .020], e + [.034 + .008 * s, -.066 - .01 * s, s * .022]], [.0021, .0020, .0019, .0019, .0017], 5, cordc) for s in (-1, 1)]
    return join([m, cord] + ends)
# ---- Over a pole of 24 mm: a path down one way and the other, and what's drawn along it
def path(front, back, r, n, hang=.012):
    """Places over the pole from one end to the other: (z, y), how far along from the top (+ in front), which way is out."""
    arc = np.linspace(-np.pi / 2, np.pi / 2, 7); A = np.column_stack([np.sin(arc) * r, np.cos(arc) * r]); s = lambda L: np.linspace(0, 1, n + 1)[1:] * L
    B = np.column_stack([np.full(n, -r), -s(back)])[::-1]; F = np.column_stack([np.full(n, r), -s(front)]); P = np.vstack([B, A, F]); l = np.concatenate([-s(back)[::-1] - r * np.pi / 2, arc * r, s(front) + r * np.pi / 2]); return P, l
def sheet(P, l, wide, thick, seed, bend, colour, across=8, sway=0., twist=0., wave=0.):
    """Flesh of some thickness along a path: `wide(l)`, `thick(l, u)`, `bend(l, u)` how far it stands out of its plane, `colour(l, u, side)`."""
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.column_stack([-T[:, 1], T[:, 0]]); g = np.sign(l); far = np.clip(np.abs(l) - .04, 0, 1); q = np.random.default_rng(seed); f = q.uniform(0, 6.28, 6)
    us = np.sin(np.linspace(-np.pi / 2, np.pi / 2, across)); rows, cols = [], []
    for i in range(len(P)):
        w = wide(l[i]); ang = twist * far[i] * 6 * (1 + .3 * np.sin(f[5])) * (1 if g[i] > 0 else -.8); cx = sway * np.sin(l[i] * 17 + f[0]) * min(1, far[i] * 9); off = wave * np.sin(l[i] * 31 + f[1] + g[i]) * min(1, far[i] * 9); o = []; cc = []
        for side in (1, -1):
            for u in (us if side > 0 else us[::-1][1:-1]):
                x = u * w; h = bend(l[i], u) * min(1, far[i] * 8) + side * thick(l[i], u) * (1 - u ** 4) ** .5; X = cx + x * np.cos(ang); D = x * np.sin(ang) + off; n = N[i]; o.append([X, P[i, 1] + n[1] * h, P[i, 0] + n[0] * (h + thick(0, 0)) + D]); cc.append(colour(l[i], u, side))
        rows.append(o); cols.append(cc)
    rows = np.array(rows); m = grid(rows, True); C = np.array(cols); C = np.concatenate([C, C[:, :1]], 1).reshape(-1, 3); m.c = np.clip(C, 0, 1); ends = []
    for e, d in ((0, -1), (-1, 1)): t = T[e] * d; cap = fan(rows[e], (0, t[1], t[0]), (1, 1, 1)); cap.c[:] = C.reshape(len(P), -1, 3)[e].mean(0) * .8; ends.append(cap)
    o = join([m] + ends); return outward_(o)
def outward_(m):
    g = m.v[m.f]; w = (np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]) * m.n[m.f].mean(1)).sum(1) < 0; m.f[w] = m.f[w][:, ::-1]; return m
def noise1(x, k, s): r = np.random.default_rng(s); f = r.uniform(0, 6.28, 4); return (np.sin(x * k + f[0]) + .6 * np.sin(x * k * 2.3 + f[1]) + .4 * np.sin(x * k * 4.1 + f[2])) / 1.5
DARK, MEAT, EDGE, FAT = lin('#1c0e0b'), lin('#40201a'), lin('#55301f'), lin('#8a6e50')
def jerky(seed, front, back, wide):
    P, l = path(front, back, .0265, 15); q = np.random.default_rng(seed); L = lambda x: front if x > 0 else back; f = q.uniform(0, 6.28, 5); fat = q.uniform(-.7, .7); has = q.random() < .6
    w = lambda x: wide * (.82 + .22 * noise1(x, 26, seed)) * (1 + .16 * noise1(x, 61, seed + 5)) * (1 - .6 * step(L(x) * .6, L(x) + .03, abs(x))); th = lambda x, u: .0030 * (1 + .25 * np.sin(u * 7 + x * 40 + f[2])) ; curl = q.uniform(-.016, .016)
    def col(x, u, s): c = DARK + (MEAT - DARK) * step(-.9, .9, noise1(u * 2.2 + .4 * np.sin(x * 9 + f[3]), 3.3, seed + 7)); c = c + (EDGE - c) * .55 * abs(u) ** 5; k = .7 * step(.16, .05, abs(u - fat - .2 * np.sin(x * 14 + f[4]))) * step(-.2, .4, noise1(x, 19, seed + 3)) if has else 0; return c + (FAT - c) * k
    return sheet(P, l, w, th, seed, lambda x, u: curl * (u * u) + .004 * np.sin(x * 46 + f[1]) * u + .0022 * np.sin(x * 90 + u * 3 + f[0]) * abs(u), col, 7, .010, q.uniform(-.5, .5), .006)
# ---- Fresh meat over a cord: a broad slice cut along the grain, thick here and thin there, its rim ragged and already dry and dark, with white seams of sinew and a band of fat.
FRESH, WET, RIND, TALLOW, SINEW = lin('#3d1310'), lin('#561d17'), lin('#1f0c09'), lin('#b9a380'), lin('#a98078')
def slice_(seed, front, back, wide):
    P, l = path(front, back, .0085, 20); q = np.random.default_rng(seed); L = lambda x: front if x > 0 else back; f = q.uniform(0, 6.28, 7); fat = q.choice([-1, 1]) * q.uniform(.72, .95); seams_ = q.uniform(-.6, .6, 3); curl = q.uniform(-.014, .014)
    def w(x): k = abs(x) / L(x); return wide * (.60 + .46 * step(0, .45, k)) * (1 + .10 * noise1(x, 21, seed) + .05 * noise1(x, 66, seed + 5)) * (1 - .62 * step(.68, 1.06, k))
    def col(x, u, s):
        c = FRESH + (WET - FRESH) * step(-.7, .9, noise1(u * 2 + .5 * np.sin(x * 11 + f[3]), 3.1, seed + 7)); c = c + (RIND - c) * np.clip(.85 * abs(u) ** 4 + .55 * step(.55, 1.05, abs(x) / L(x)) + .22 * step(0, .9, noise1(x * 1.3 + u * .05, 24, seed + 9)), 0, .92)
        for j, a in enumerate(seams_): c = c + (SINEW - c) * .3 * step(.07, .015, abs(u - a - .16 * np.sin(x * (9 + 3 * j) + f[j]))) * step(-.3, .5, noise1(x, 17 + 5 * j, seed + 20 + j))
        return c + (TALLOW * (.72 + .2 * noise1(x, 40, seed + 4)) - c) * .9 * step(.20, .07, abs(u - fat - .07 * np.sin(x * 23 + f[4]))) * step(-.55, .0, noise1(x, 13, seed + 3))
    return sheet(P, l, w, lambda x, u: .0062 * (1 + .30 * np.sin(u * 4 + x * 23 + f[2]) + .2 * np.sin(x * 51 + f[5])), seed, lambda x, u: curl * u * u + .006 * np.sin(x * 31 + f[1]) * u + .0026 * np.sin(x * 70 + u * 3 + f[0]) * abs(u), col, 11, .008, q.uniform(-.35, .35), .006)
def bunch(seed, n=3): q = np.random.default_rng(seed); return join([jerky(seed * 10 + i, q.uniform(.17, .34), q.uniform(.14, .30), q.uniform(.017, .031)).turn(rot('y', q.uniform(-.25, .25))).move(((i - (n - 1) / 2) * .083 + q.uniform(-.008, .008), 0, 0)) for i in range(n)])
# ---- A salmon split down its back, both sides still joined at the tail, which hangs over the pole; scored across so it dries. Its flesh and its skin are the camp picture's own, tail down there.
IMG = lambda x, y: ((474.76 + np.asarray(x) * .19549) / 1536, (879.71 + np.asarray(y) * .19549) / 1536) # a place on that corner of it, in thousandths
def salmon(seed, front, back):
    q = np.random.default_rng(seed); f = q.uniform(0, 6.28, 9); r = .0265; L = {1: front, -1: back}; us = np.sin(np.linspace(-np.pi / 2, np.pi / 2, 9)); ls, deep = [], []
    for g in (-1, 1): # rows: the cuts, each with a lip to either side, and one between every two
        o = [(x, 0) for x in (.045, .065, .085)]; c = .088
        while True:
            n = c + q.uniform(.027, .036)
            if n > L[g] + .010: break
            o += [((c + n) / 2, 0), (n - .0030, .12), (n, 1), (n + .0030, .12)]; c = n
        o += [((c + L[g] + .04) / 2, 0), (L[g] + .032, 0), (L[g] + .040, 0)]; o = [(g * x, d) for x, d in o]; arc = [(x, 0) for x in np.linspace(-.0415, .0415, 7)]
        ls += o[::-1] + arc if g < 0 else o
    ls, deep = np.array(ls).T; side = np.sign(ls + 1e-9); far = np.abs(ls); long_ = np.where(side > 0, front, back) + .04; k = far / long_; tw = q.uniform(-.16, .16, 2); sw = q.uniform(-.007, .007, 2)
    w = np.interp(k, [0, .09, .2, .42, .68, .88, .965, 1], [.021, .023, .041, .058, .066, .064, .060, .054]) * (1 + .025 * noise1(ls, 40, seed)) * (1 - .05 * deep); th = .0068 * (.55 + .45 * step(.04, .10, far)) * step(1.0, .955, k)
    ang = ls / r; over = np.abs(ang) <= np.pi / 2; A = np.clip(ang, -np.pi / 2, np.pi / 2); drop = np.where(over, 0, far - r * np.pi / 2); O = []
    for s in (1, -1): # its flesh, then its skin
        P, C, T = [], [], []
        for i, l in enumerate(ls):
            g = int(side[i]); u = us; a_ = tw[(g + 1) // 2] * min(1, drop[i] * 5); x = u * w[i] + sw[(g + 1) // 2] * np.sin(far[i] * 9) ; slip = (.006 * np.sin(u * 2.1 + f[0] + g) + .002 * np.sin(u * 6 + f[1] + i)) * min(1, max(0, far[i] - .06) * 12) * (1 if k[i] < .93 else .4)
            fat = th[i] * (1 - u ** 4) ** .5; h = fat * (1 - .78 * deep[i] * (1 - .6 * np.abs(u) ** 6)) if s > 0 else -fat * .35; free = min(1, drop[i] * 9); h = h + free * (-.017 * np.abs(u) ** 2.3 + .004 * np.sin(far[i] * 23 + f[2] + u * 2) + .0025 * np.sin(u * 4 + far[i] * 50 + f[3]) * np.abs(u)) + .0026
            n = np.array([np.sin(A[i]), np.cos(A[i])]); y = np.cos(A[i]) * r - drop[i] - slip + n[1] * h; z = np.sin(A[i]) * r + n[0] * h
            P.append(np.column_stack([x * np.cos(a_), y, z + x * np.sin(a_) + .006 * free * np.sin(far[i] * 14 + f[4] + g)])); d = np.abs(u); yy = 850 - 435 * np.clip((far[i] + slip) / (long_[i] * .99), 0, 1)
            if s > 0: half = np.interp(yy, [415, 640, 800, 850], [84, 74, 52, 40]); T.append(np.column_stack(IMG(715 + u * half * .93, yy))); m_ = np.clip(.80 + .16 * noise1(u * 1.7 + far[i] * 9 + g, 2.2, seed + 1), 0, 1); c = np.array([.50, .80, .95])[None] * np.array(m_)[:, None] * (1 - .78 * deep[i]) * (1 - .30 * step(.16, .0, d) )[:, None] * (1 - .35 * step(.16, .0, k[i])); c = c + (np.array([.62, .95, 1.]) - c) * (.6 * step(.80, 1., d) * (1 - .6 * deep[i]))[:, None]
            else: half = np.interp(yy, [415, 640, 800, 880], [84, 72, 46, 34]); T.append(np.column_stack(IMG(525 + u * half * .9, yy + 10))); c = np.array([.42, .38, .32])[None] * (1 - .25 * step(.5, .0, d))[:, None] * (1 - .3 * deep[i])
            C.append(c)
        m = grid(np.array(P), False); m.c = np.array(C).reshape(-1, 3); m.t = np.array(T).reshape(-1, 2); g_ = m.v[m.f]; want = np.cross(g_[:, 1] - g_[:, 0], g_[:, 2] - g_[:, 0])
        mid = np.array([[0, np.cos(t) if o else 0, np.sin(t)] for t, o in zip(A, over)]); out = np.repeat(mid, 9, 0) * s; bad = (want * out[m.f].mean(1)).sum(1) < 0; m.f[bad] = m.f[bad][:, ::-1]; flip = (m.n * out).sum(1) < 0; m.n[flip] *= -1; O.append(m)
    return join(O)
G = {'sack': bag('sack', '#b3a68a', 5), 'sack2': bag('sack2', '#a99a7d', 23, .116, .150, .046, (-.012, .010)), 'sack3': bag('sack3', '#ada083', 41, .098, .192, .052, (.006, -.014))}
for i in range(3): G[f'jerky{i + 1}'] = bunch(i + 3)
G['strip'] = jerky(71, .30, .24, .022)
for i, (a, b, c) in enumerate(((.25, .17, .050), (.20, .215, .041), (.285, .13, .058))): G[f'slice{i + 1}'] = slice_(81 + i, a, b, c)
for i, (a, b) in enumerate(((.345, .325), (.315, .345), (.36, .30))): G[f'split{i + 1}'] = salmon(i + 11, a, b)
G = {k: welded(m) for k, m in G.items()}; glb(HERE + '/work/a.glb', G)
subprocess.run(['node', HERE + '/../rides/simpler.mjs', HERE + '/work/a.glb', HERE + '/work/b.glb', 'sack:.12:.002', 'sack2:.12:.002', 'sack3:.12:.002', 'split1:.8:.0003', 'split2:.8:.0003', 'split3:.8:.0003', '*:.75:.0007'], check=True)
G = {k: welded(m) for k, m in unglb(HERE + '/work/b.glb').items()}
for k, m in G.items(): shaded({k: m}, rays=48, far=.16, least=.28)
# ---- Boughs pushed into the ground to either side of a snare, so the only way through is by the wire: on the trees' own picture of boughs, each two sheets crossed and folded along the stem.
CELL = [(.25, .485), (.75, .485), (.25, .985), (.75, .985)] # where each one's foot is on it
def brush(seed=6):
    q = np.random.default_rng(seed); V, N, T, C, F = [], [], [], [], []
    for i in range(14):
        s = 1 if i % 2 else -1; x = s * (.21 + .60 * ((i // 2 + q.uniform(.15, .85)) / 7)); z = q.uniform(-.07, .07); c = (2, 3, 2, 0, 3, 1, 2)[i // 2]; l = {0: .50, 1: .52, 2: .58, 3: .62}[c] * q.uniform(.85, 1.15); turn = q.uniform(0, 3.14); lean = np.array([s * q.uniform(.02, .30), 0, q.uniform(-.22, .22)]); k0 = q.uniform(.75, 1.05)
        for vane in (0, 1):
            a = turn + vane * 1.25; A_, B_ = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)]); flip = 1 if q.random() < .5 else -1; at = len(V)
            for v in range(5):
                t = v / 4; mid = np.array([x, -.05, z]) + np.array([0, 1, 0]) * l * (t - .10 * t * t) + lean * l * t * (.6 + .6 * t)
                for u in (-1, 0, 1): V.append(mid + A_ * u * l * .46 + B_ * l * (.13 * abs(u) + .05 * np.sin(t * 5 + i)) * (1 if vane else -1) + np.array([0, -.10 * l * abs(u) * t, 0])); T.append((CELL[c][0] + u * .235 * flip, CELL[c][1] - t * .485)); C.append([.86 * k0 * (.34 + .66 * t ** .7)] * 3); N.append(unit(np.array([u * A_[0] * .7, .75, u * A_[2] * .7]) + B_ * .5 * (1 if vane else -1)))
            F += [f for v in range(4) for u in range(2) for f in ((at + v * 3 + u, at + v * 3 + u + 1, at + v * 3 + u + 4), (at + v * 3 + u, at + v * 3 + u + 4, at + v * 3 + u + 3))]
    return M(V, N, F, np.array(C), T)
TEXEL, PALE = eval(open(HERE + '/texel.txt').read())
for k, m in G.items():
    if k[:5] != 'split': m.t[:] = TEXEL; m.c = m.c / np.array(PALE)
G['snarebrush'] = brush(); glb(HERE + '/larder.glb', G); print({k: (len(m.v), len(m.f), round(float(m.c.max()), 2)) for k, m in G.items()})
if '--look' in sys.argv:
    S = {}; x = 0
    for k, m in G.items():
        if k == 'snarebrush': continue
        m = m.copy(); m.c = m.c * (np.array(PALE) if k[:5] != 'split' else np.array([.58, .07, .012])); S[k] = m.move((x, .32 if k[0] in 'js' and k[1] != 'a' else -.06, 0)); x += .25
    look('/tmp/shots/la', S, [((2.15, .22, .55), (2.15, .12, 0), 40), ((.35, .3, .9), (.35, .08, 0), 44), ((1.1, .35, .95), (1.1, .12, 0), 44), ((2.0, .35, .95), (2.0, .12, 0), 44)], samples=14)
