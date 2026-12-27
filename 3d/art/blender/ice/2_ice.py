"""Fishing through the ice: the chopped hole, the tip-up and the gill net. game/fishing.glb, fishing.webp (1024), fishing_n.webp (512).  blender -b --python 2_ice.py
Game space: metres, y up, the ice (or the water) at y = 0. Places are those of ../../../src/camp.ts (iceHole at size .24, tipup, gillnet)."""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../survivor', H0 + '/..']
import kit, time, bpy; from props import *; from scipy.ndimage import map_coordinates; from scipy.spatial import ConvexHull; from PIL import Image; from common import b, g
HERE = H0; OUT, WK = HERE + '/game/', HERE + '/work/'; T0 = time.time(); PX = 1024; S = Sheet(PX); R = np.random.default_rng(12)
# ================ the picture
# ---- the hole from straight above: 1.04 m across, 640 pixels
N, WIDE = 640, 1.04; q = (np.arange(N) + .5) / N * WIDE - WIDE / 2; X, Z = np.meshgrid(q, q); TH, RO = np.arctan2(Z, X), np.hypot(X, Z)
def wob(th, seed, ks=(2, 3, 5, 8)): r = np.random.default_rng(seed); return sum(np.cos(k * th + r.uniform(0, 6.28)) / (1 + .35 * i) for i, k in enumerate(ks)) / 2
def rim(th): return .232 * (1 + .030 * wob(th, 1)) - .011 * np.abs(np.sin(th * 5.5 + 1.1 * wob(th, 2, (1, 2)))) + .003 * wob(th, 3, (13, 17, 23))      # chopped, bite by bite
def reach(th): return .125 + .040 * wob(th, 4) + .016 * wob(th, 5, (7, 11, 15))
D = RO - rim(TH); W = reach(TH); WATER = .010; crest = .052 + .010 * wob(TH, 6); env = 1 - step(.03, 1.0, D / W)
Hh = np.where(D < .024, WATER + (crest - WATER) * step(-.002, .024, D), crest * env); lum = env * step(.0, .02, D); Hh += lum * (.0065 * fuzz(N, N, 11, 11, 20) + .0030 * fuzz(N, N, 4.5, 4.5, 21) + .0011 * fuzz(N, N, 1.6, 1.6, 22))
clod = np.zeros((N, N)); PIX = N / WIDE; wx, wz = fuzz(N, N, 2.6, 2.6, 31), fuzz(N, N, 2.6, 2.6, 32)
for _ in range(1900):                                            # crumbs of slush
    a, e = R.uniform(0, 6.283), R.uniform(0, 1) ** .8; d = .008 + e * (reach(a) * 1.05); x, z = np.cos(a) * (rim(a) + d), np.sin(a) * (rim(a) + d); k = .0020 + .0105 * R.uniform() ** 7; i, j, w = int((z + WIDE / 2) * PIX), int((x + WIDE / 2) * PIX), int(k * PIX * 1.4) + 2
    if min(i, j) < w or max(i, j) >= N - w: continue
    sl = np.s_[i - w:i + w + 1, j - w:j + w + 1]; ca, sa = np.cos(a * 7), np.sin(a * 7); ex, ez = X[sl] - x + .30 * k * wx[sl], Z[sl] - z + .30 * k * wz[sl]; dd = np.hypot((ex * ca + ez * sa) * R.uniform(.7, 1.), (ez * ca - ex * sa) * R.uniform(1., 1.5)) / k; bump_ = .60 * k * np.sqrt(np.clip(1 - dd ** 2, 0, 1)); clod[sl] = np.maximum(clod[sl], bump_)
Hh = Hh + clod
chunks = []; ice = np.zeros((N, N)); fac = np.zeros((N, N)); GOLD = 2.39996
for i in range(24):                                             # broken pieces of ice, flat-sided
    a = i * GOLD + R.uniform(-.3, .3); d = .030 + .235 * ((i + .5) / 24) ** 1.1; ro = min(rim(a) + d, .478); x, z = np.cos(a) * ro, np.sin(a) * ro; k = .010 + .024 * R.uniform() ** 1.6 * (1 if d < .19 else .55); P = R.standard_normal((11, 3)); P /= np.linalg.norm(P, axis=1)[:, None]; P *= [1.35 * k, .62 * k, .95 * k]; t = R.uniform(0, 6.28); l = R.uniform(-.35, .35)
    P = P @ A([[1, 0, 0], [0, np.cos(l), -np.sin(l)], [0, np.sin(l), np.cos(l)]]) @ A([[np.cos(t), 0, -np.sin(t)], [0, 1, 0], [np.sin(t), 0, np.cos(t)]]); ii, jj = int((z + WIDE / 2) * PIX), int((x + WIDE / 2) * PIX); base = Hh[ii, jj] if d < reach(a) else 0.; P += [x, base + .30 * k, z]; hu = ConvexHull(P); chunks.append((P, hu)); w = int(k * PIX * 1.6) + 2; sl = np.s_[max(ii - w, 0):ii + w + 1, max(jj - w, 0):jj + w + 1]
    e = hu.equations; up = e[e[:, 1] > .02]; hs = np.stack([(-q[3] - q[0] * X[sl] - q[2] * Z[sl]) / q[1] for q in up]); top = hs.min(0); who = hs.argmin(0); foot = ConvexHull(P[:, [0, 2]]).equations; ins = np.max(np.stack([q[0] * X[sl] + q[1] * Z[sl] + q[2] for q in foot]), 0) < .0012; m = ins & (top > Hh[sl]); tone = R.uniform(.15, .85, len(up))[who]; Hh[sl] = np.where(m, top, Hh[sl]); ice[sl] = np.where(m, 1, ice[sl]); fac[sl] = np.where(m, tone, fac[sl])
ao = 1 - np.clip(.40 * (gaussian_filter(Hh, 3) - Hh) / .004, -.05, .22) - np.clip(.5 * (gaussian_filter(Hh, 11) - Hh) / .015, -.05, .25)
c = np.tile(rgb('#dce6ec'), (N, N, 1)) * (1 + .018 * fuzz(N, N, .8, .8, 23) + .018 * fuzz(N, N, 6, 6, 24))[..., None]; wet = step(.075, .004, D + .012 * fuzz(N, N, 7, 7, 25)); c = over(c, '#a5bcc8', .75 * wet); c = over(c, '#b9cbd5', .4 * step(.3, 1.6, fuzz(N, N, 16, 16, 26)))
c = over(c, '#7ea3b2', .85 * step(.026, .006, D)); grain = fuzz(N, N, 2, 2, 27); c = over(c, '#c9dbe3', .30 * step(.3, 1.5, grain) * step(.026, .010, D))
gl = np.tile(rgb('#a9c4d1'), (N, N, 1)); gl = over(gl, '#dfeaf0', fac * .9); gl = over(gl, '#7ba0b2', .45 * step(.4, 0, fac)); gl = gl * (1 + .03 * fuzz(N, N, 1.5, 1.5, 28))[..., None]; edge = np.abs(np.gradient(fac)[0]) + np.abs(np.gradient(fac)[1]); gl = over(gl, '#f2f7fa', .7 * step(.02, .15, edge)); c = np.where(ice[..., None] > .5, gl, c); c = c * np.clip(ao, .55, 1.06)[..., None]
# down in the water: the cut wall going away into the dark, and slush floating at the edge
streak = np.interp(TH, np.linspace(-np.pi, np.pi, 721), np.r_[(lambda f: np.r_[f, f[:1]])(fuzz(1, 720, .01, 3, 29)[0])]); t = -D + .006 * streak * step(0, .04, -D); w = np.tile(rgb('#0a1215'), (N, N, 1)); w = over(w, '#152a30', step(.115, .05, t)); w = over(w, '#2d464d', step(.060, .018, t)); w = over(w, '#5f7f8a', step(.026, .000, t)); w = w * (1 + .10 * streak * step(.07, .01, t))[..., None]
fl = np.zeros((N, N)); fh = np.zeros((N, N))
for i in range(95):
    a = R.uniform(0, 6.283); e = .002 + .055 * R.uniform() ** 2.2; ro = rim(a) - e; x, z = np.cos(a) * ro, np.sin(a) * ro; k = .002 + .010 * R.uniform() ** 2.5; dd = np.hypot((X - x) * R.uniform(.7, 1.3), (Z - z) * R.uniform(.7, 1.3)) / k + .12 * grain; fl = np.maximum(fl, step(1.05, .75, dd) * R.uniform(.6, 1)); fh = np.maximum(fh, .3 * k * np.sqrt(np.clip(1 - dd ** 2, 0, 1)))
w = over(w, '#b4c9d3', .9 * fl); w = over(w, '#e3ecf1', .5 * step(.0004, .002, fh)); inn = step(.001, -.001, D); c = c + (w - c) * inn[..., None]
fine = (Hh - gaussian_filter(Hh, 9)) * (1 - ice) * (1 - inn) + ice * .0002 * fuzz(N, N, 1.2, 1.2, 30) + inn * fh; hole = S.put(0, 0, c, np.clip(fine, -.004, .006) * .8, WIDE / N, WIDE / N)
# ---- the same water skinned over: 0.5 m across, 320 pixels
M, SK = 320, .5; q = (np.arange(M) + .5) / M * SK - SK / 2; Xs, Zs = np.meshgrid(q, q); rs = np.hypot(Xs, Zs); ds = rs - rim(np.arctan2(Zs, Xs)); big = fuzz(M, M, 24, 24, 40); c = np.tile(rgb('#5f7883'), (M, M, 1)); c = over(c, '#33474f', .75 * step(-.2, 1.2, big)); c = over(c, '#8ba3ae', .6 * step(.2, 1.4, -big)); c = c * (1 + .025 * fuzz(M, M, 1, 1, 41))[..., None]; bub = np.zeros((M, M)); ht = np.zeros((M, M))
for _ in range(110): x, z = R.normal(0, .07, 2) + [[.05, -.04], [-.07, .05]][R.integers(2)]; k = .001 + .0045 * R.uniform() ** 3; d = np.hypot(Xs - x, Zs - z) / k; bub = np.maximum(bub, np.maximum(step(1.1, .85, d) * .35, gauss(d - .9, .22) * .9))
c = over(c, '#cddbe2', .8 * bub); cr = np.zeros((M, M))
from PIL import ImageDraw; im = Image.new('L', (M * 4, M * 4)); dr = ImageDraw.Draw(im)
for i in range(7):                                              # cracks, forking as they go
    a = R.uniform(0, 6.28); p = A([np.cos(a), np.sin(a)]) * .24; h = a + np.pi + R.uniform(-.7, .7); todo = [(p, h, 60, 3.4)]
    while todo:
        p, h, n_, wd = todo.pop(); L_ = [tuple((p / SK + .5) * M * 4)]
        for s_ in range(n_):
            h += R.normal(0, .16) if s_ % 4 == 0 else 0; p = p + .006 * A([np.cos(h), np.sin(h)]); L_.append(tuple((p / SK + .5) * M * 4))
            if wd > 2 and R.uniform() < .05: todo.append((p, h + R.choice([-1, 1]) * R.uniform(.4, .9), int(R.integers(8, 26)), 1.6))
        dr.line(L_, fill=255, width=int(np.ceil(wd)))
cr = np.asarray(im.resize((M, M), Image.LANCZOS)) / 255. * step(-1.2, .6, fuzz(M, M, 9, 9, 45)); cr = np.clip(cr, 0, 1)
c = over(c, '#d9e4ea', .65 * cr); dust = step(.35, 1.5, fuzz(M, M, 13, 13, 42) + 1.6 * step(-.07, -.005, ds) + .25 * fuzz(M, M, 2, 2, 43)); c = over(c, '#dfe8ee', .92 * dust); ht = .0008 * dust - .0005 * cr + .0002 * fuzz(M, M, 2, 2, 44) * dust; skin = S.put(650, 0, c, ht, SK / M, SK / M)
# ---- the flag: orange cotton, hemmed, faded where it has hung in the sun
fh_, fw = 170, 256; HO, FLY = .16, .24; y = (np.arange(fh_) + .5) / fh_ * HO; x = (np.arange(fw) + .5) / fw * FLY; Xf, Yf = np.meshgrid(x, y); ed = np.minimum(np.minimum(Yf, HO - Yf), FLY - Xf); weave = np.sin(np.arange(fw) * np.pi * .9)[None] * np.sin(np.arange(fh_) * np.pi * .9)[:, None]; c = np.tile(rgb('#f04510'), (fh_, fw, 1)) * (1 + .045 * weave + .030 * fuzz(fh_, fw, .7, 5, 50) + .03 * fuzz(fh_, fw, 5, .7, 51))[..., None]; c = over(c, '#ff7a3c', .28 * step(.2, 1.6, fuzz(fh_, fw, 22, 30, 52))); c = over(c, '#8e2c0c', .40 * step(.5, 1.8, fuzz(fh_, fw, 14, 20, 53))); c = c * (1 - .30 * gauss(ed - .0085, .0011) - .10 * step(.008, .004, ed))[..., None]
c = over(c, '#c99c7c', .55 * gauss(ed - .0068, .0006) * (np.sin((Xf + Yf) * 2 * np.pi / .0042) > 0)); flag = S.put(650, 326, c, .00018 * weave + .0007 * step(.009, .0075, ed) + .0006 * fuzz(fh_, fw, 8, 12, 54), FLY / fw, HO / fh_)
# ---- floats: whittled, one in four painted red to find it by
def float_(seed, red):
    h, w = 60, 180; c, ht, Xw, Yw = wood(h, w, .2, .16, seed, '#a08c68' if not red else '#a08c68', 1); t = Xw / .16; fc = np.mod(np.arange(h) / h * 8, 1); fc = np.tile(fc[:, None], (1, w)); c = c * (.93 + .10 * np.abs(fc - .5))[..., None]
    if red: worn = step(.6, 1.6, fuzz(h, w, 3, 9, seed + 5) + 1.2 * gauss(fc, .10) + 1.2 * gauss(fc - 1, .10)); c = over(c, '#8f2f1a', .92 * (1 - worn) * step(.10, .13, t) * step(.90, .87, t)); c = c * (1 + .05 * fuzz(h, w, 2, 5, seed + 6))[..., None]
    c = over(c, '#4b4a34', .45 * step(.2, 1.7, fuzz(h, w, 6, 10, seed + 7)));  # slime
    for e in (.13, .87): d = np.abs(t - e); c = c * (1 - .5 * gauss(d, .035))[..., None]; k = step(.018, .012, d); c = over(c, '#8d7f5e', k * (.75 + .25 * np.sin(np.arange(h) * 1.3)[:, None])); ht = ht - .0012 * gauss(d, .03) + .0014 * k
    return c, ht
fA = S.put(650, 500, *float_(60, False), .16 / 180, .2 / 60); fB = S.put(836, 500, *float_(70, True), .16 / 180, .2 / 60)
# ---- bark: alder or willow, two sticks of it, then a peeled one
def bark(seed, h=96, w=PX, hw=.13, hl=.95):
    yb = (np.arange(h) + .5) / h * hw; xb = (np.arange(w) + .5) / w * hl; Xb, Yb = np.meshgrid(xb, yb); c = np.tile(rgb('#6f6458'), (h, w, 1)) * (1 + .07 * fuzz(h, w, 2, 9, seed) + .05 * fuzz(h, w, .7, 2, seed + 1))[..., None]; c = over(c, '#958d80', .60 * step(-.1, 1.4, fuzz(h, w, 12, 45, seed + 2))); c = over(c, '#55463a', .55 * step(.2, 1.5, fuzz(h, w, 10, 60, seed + 3))); r = np.random.default_rng(seed); len_ = np.zeros((h, w))
    for _ in range(260): i, j = r.integers(2, h - 3), r.integers(1, w - 2); k = r.integers(1, 4); len_[max(i - k, 0):i + k, j:j + 2] = 1
    len_ = gaussian_filter(len_, .5); c = over(c, '#a89a86', .75 * len_); fis = step(1.15, 2.1, fuzz(h, w, 1.1, 24, seed + 4)); c = over(c, '#2f261f', .80 * fis); lich = step(1.5, 2.1, fuzz(h, w, 3, 3.5, seed + 5)); c = over(c, '#a3a78f', .7 * lich); ht = -.0009 * fis + .0006 * len_ + .0004 * lich + .0005 * fuzz(h, w, 4, 14, seed + 6)
    for _ in range(4): kx, ky = r.uniform(.05, .9), r.uniform(.02, hw - .02); d = np.hypot((Xb - kx), (Yb - ky) * 1.2); c = over(c, '#c0a67c', .9 * step(.0062, .0050, d)); c = over(c, '#6b4f33', .7 * step(.0024, .0014, d)); c = c * (1 - .45 * gauss(d - .0075, .0020))[..., None]; ht += .0012 * gauss(d - .0075, .003)        # where a branch was cut off
    return c, ht, hl / w, hw / h
bA = S.put(0, 646, *bark(80)); bB = S.put(0, 746, *bark(100)); c, ht, _, Yp = wood(56, PX, .06, .95, 120, '#c4ad84', 4); c = over(c, '#8c6f4d', .5 * step(1.0, 1.9, fuzz(56, PX, 2, 26, 121))); arm = S.put(0, 846, c, ht, .95 / PX, .06 / 56)
def weed_(seed, base): h, w = 24, 500; v = np.abs((np.arange(h) + .5) / h * 2 - 1)[:, None]; c = np.tile(rgb(base), (h, w, 1)) * (1 + .12 * fuzz(h, w, 2, 12, seed) + .06 * fuzz(h, w, .7, 3, seed + 1))[..., None]; c = over(c, '#6f7044', .45 * gauss(v, .14)); c = over(c, '#3a3a20', .5 * step(.6, 1, v) + .5 * step(.8, 1.8, fuzz(h, w, 5, 14, seed + 2))); return c, .0005 * gauss(v, .25) + .0001 * fuzz(h, w, 1, 4, seed + 3), .3 / w, .02 / h
wA = S.put(0, 906, *weed_(130, '#3d4726')); wB = S.put(512, 906, *weed_(140, '#4d4827')); c, ht = turns4(150); LASH = S.put(0, 934, c, ht, .075 / 128, .034 / 48); c, ht, _ = twist(32, 256, 12, 3, 160); CORD = S.put(134, 934, c, ht, .24 / 256, .021 / 32); c, ht, _ = twist(16, 256, 14, 3, 165, '#77735a'); TWINE = S.put(396, 934, c, ht, .24 / 256, .021 / 16)
def end_(seed): q = (np.arange(48) + .5) / 48 * 2 - 1; x, y = np.meshgrid(q, q); r = np.hypot(x + .08, y - .05) + .03 * fuzz(48, 48, 6, 6, seed); c = np.tile(rgb('#b79d72'), (48, 48, 1)) * (1 + .05 * fuzz(48, 48, .8, 3, seed + 1))[..., None]; c = over(c, '#84643f', .45 * np.clip(np.sin(r * 26), 0, 1)); c = over(c, '#6b4e30', .8 * step(.12, .04, r)); c = over(c, '#4a3d31', step(.86, .95, np.hypot(x, y))); return c, .0002 * np.sin(r * 26) + .0003 * y, .04 / 48, .04 / 48
S.put(660, 934, *end_(170)); CUT = (684, 958, 21); print('INFO picture', round(time.time() - T0, 1), flush=True)
# ================ the light meshes
parts = {}
def bag(name, angle): q = Bag(); parts.setdefault(name, []).append((q, angle)); return q
flat = lambda x, z: (hole[0] + (x + WIDE / 2) * PIX, hole[1] + (z + WIDE / 2) * PIX)
B = bag('rim', 42); n = 40; soft = gaussian_filter(np.where(D < .010, Hh.min(), Hh), 3.0); at = lambda x, z: float(map_coordinates(soft, [[(z + WIDE / 2) * PIX - .5], [(x + WIDE / 2) * PIX - .5]], order=1)[0]); V, uv = [], []
for i in range(n):
    a = i / n * 2 * np.pi; r0, w_ = rim(a), reach(a) * (1 + R.uniform(-.14, .14))
    for k, d in enumerate((-.003, .010, .026, .052, .5 * w_ + .012, .78 * w_, w_)): x, z = np.cos(a) * (r0 + d), np.sin(a) * (r0 + d); V.append((x, [WATER - .012, .030][k] if k < 2 else -.004 if k == 6 else at(x, z), z)); uv.append(flat(x, z))
F = [(i * 7 + k, i * 7 + k + 1, (i + 1) % n * 7 + k + 1, (i + 1) % n * 7 + k) for i in range(n) for k in range(6)]; C = [(p[0], p[1] - 1, p[2]) for p in V]; B.add(V, outward(V, F, C), uv)
B = bag('rim', 24)
for P, hu in chunks:
    ids = hu.vertices; m = {j: i for i, j in enumerate(ids)}; V = P[ids]; F = [tuple(m[j] for j in s) for s, e in zip(hu.simplices, hu.equations) if e[1] > -.55]; B.add(V, outward(V, F, [V.mean(0)] * len(V)), [flat(*(V.mean(0) + (p - V.mean(0)) * .80)[[0, 2]]) for p in V])
def disc(name, y, where, wave=0):
    V, uv = [(0, y, 0)], [where(0, 0)]
    for f in (.55, 1):
        for i in range(n): a = i / n * 2 * np.pi; r = (rim(a) + .006) * f; x, z = np.cos(a) * r, np.sin(a) * r; V.append((x, y + (wave * R.uniform(-1, 1) if f < 1 else 0), z)); uv.append(where(x, z))
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]; bag(name, 60).add(V, outward(V, F, [(p[0], y - 1, p[2]) for p in V]), uv)
disc('water', WATER, flat); disc('skin', WATER + .004, lambda x, z: (skin[0] + (x + SK / 2) * M / SK, skin[1] + (z + SK / 2) * M / SK))
def stick(B, P, r, reg, seed, stubs=(), span=(0, 1), n=8, lop=(.5, -.6), wander=.006):
    """A cut stick with its own small bends, and the stubs of branches (how far along, which way, how long)."""
    q = np.random.default_rng(seed); P = A(P); k = np.linspace(0, 1, 7); L_ = A([np.interp(k, np.linspace(0, 1, len(P)), P[:, j]) for j in range(3)]).T; L_[1:-1] += q.normal(0, wander, (5, 3)) * [1, .5, 1]; rr = np.interp(k, [0, 1], r) * q.uniform(.95, 1.06, 7); tube(B, L_, rr, n, reg, span, CUT, lop, lambda i, a: 1 + .05 * np.sin(a * 2 + i) + .03 * np.sin(a * 3 + i * 2.1))
    for s, a, l in stubs: p = A([np.interp(s, k, L_[:, j]) for j in range(3)]); _, T, sd, up = frame(L_); j = min(int(s * 6), 6); o = sd[j] * np.cos(a) + up[j] * np.sin(a) + T[j] * .8; o /= np.linalg.norm(o); r1 = np.interp(s, k, rr); tube(B, [p + o * r1 * .5, p + o * (r1 * .9 + l * .5), p + o * (r1 + l)], [r1 * .55, r1 * .40, r1 * .36], 6, reg, (.3, .3 + l), CUT, (0, .5))
    return L_
def across(B, p, q, r1, r2, turn, wide=.019):
    """Cord round two sticks that cross, p below q, on the slant."""
    a = np.linspace(0, 2 * np.pi, 17)[:-1]; d = A([np.cos(turn), 0, np.sin(turn)]); ax = A([-np.sin(turn), 0, np.cos(turn)]); L_ = [(A(q) if np.sin(t) > 0 else A(p)) * [0, 1, 0] + A([(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2]) + d * np.cos(t) * (r2 if np.sin(t) > 0 else r1) * 1.20 + A([0, np.sin(t) * (r2 if np.sin(t) > 0 else r1), 0]) for t in a]; band(B, L_, ax, wide, LASH)
def ring_(B, p, axis, r, wide): axis = A(axis) / np.linalg.norm(axis); s = np.cross(axis, [.03, 0, 1] if abs(axis[1]) > .6 else [0, 1, 0]); s /= np.linalg.norm(s); o = np.cross(s, axis); band(B, [A(p) + (s * np.cos(t) + o * np.sin(t)) * r for t in np.linspace(0, 2 * np.pi, 9)[:-1]], axis, wide, LASH, .0022)
# ---- the tip-up
Y1, Y2 = .072, .110; B = bag('sticks', 58); stick(B, [(-.45, Y1 - .006, .025), (0, Y1, 0), (.43, Y1 + .002, -.025)], (.021, .017), bA, 1, ((.22, 1.2, .014), (.80, 2.2, .010))); stick(B, [(.03, Y2 - .030, -.37), (0, Y2, 0), (-.03, Y2 - .028, .36)], (.0185, .015), bB, 2, ((.30, .5, .012),)); across(B, (0, Y1, 0), (0, Y2, 0), .019, .0165, .78); across(B, (0, Y1, 0), (0, Y2, 0), .0195, .017, -.78)
PIV = Y2 + .017 + .010; LONG, SHORT = .80, .17
def arm_(B, P, seed): k = np.linspace(0, 1, 8); P = A(P); L_ = A([np.interp(k, np.linspace(0, 1, len(P)), P[:, j]) for j in range(3)]).T; q = np.random.default_rng(seed); L_[1:-1] += q.normal(0, .0035, (6, 3)); tube(B, L_, (.0115, .0100, .0062), 7, arm, (0, 1), CUT, (.8, -.9)); return L_
def fabric(P0, P1, away, kind, frames):
    """The flag: a sheet pinned along P0 to P1, let fall on the ice or blown out by the wind."""
    nx, ny = 32, 20; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; P0, P1, away = A(P0), A(P1), A(away); V = []
    for i in range(nx + 1):
        for j in range(ny + 1): t, v = i / nx, j / ny; p = P0 + (P1 - P0) * v; V.append(p + away * t * FLY * (1 if kind == 'up' else .84) + (A([0, 0, 1]) * .010 * np.sin(t * 8) * t if kind == 'up' else A([0, 1, 0]) * (.020 * t + .013 * np.sin(t * 13 + v * 2.6) * min(1, t * 5) + .009 * np.sin(v * 8 + t * 5) * t)))
    F = [(i * (ny + 1) + j, i * (ny + 1) + j + 1, (i + 1) * (ny + 1) + j + 1, (i + 1) * (ny + 1) + j) for i in range(nx) for j in range(ny)]; me = bpy.data.meshes.new('f'); me.from_pydata([tuple(p) for p in b(A(V))], [], F); me.update(); o = bpy.data.objects.new('f', me); sc.collection.objects.link(o); vg = o.vertex_groups.new(name='pin'); vg.add(list(range(ny + 1)), 1., 'REPLACE'); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings; s.quality = 10; s.mass = .00020 if kind == 'up' else .0006; s.tension_stiffness = s.compression_stiffness = 8; s.shear_stiffness = 1.5 if kind == 'up' else .8; s.bending_stiffness = .004 if kind == 'up' else .0015; s.vertex_group_mass = 'pin'; s.air_damping = 1; m.collision_settings.use_collision = kind != 'up'; m.collision_settings.distance_min = .004; m.point_cache.frame_end = frames; sc.frame_end = frames
    if kind != 'up': pm = bpy.data.meshes.new('ice'); pm.from_pydata([(-3, -3, .001), (3, -3, .001), (3, 3, .001), (-3, 3, .001)], [], [(0, 1, 2, 3)]); po = bpy.data.objects.new('ice', pm); sc.collection.objects.link(po); po.modifiers.new('k', 'COLLISION'); po.collision.thickness_outer = .004; po.collision.cloth_friction = 30
    else:
        for typ, st, rot in (('WIND', 1.5, (0, np.pi / 2, .16)), ('TURBULENCE', 3.4, (0, 0, 0))):
            bpy.ops.object.effector_add(type=typ, location=(-.6, 0, .75), rotation=rot); f = bpy.context.object.field; f.strength = st; f.flow = .5
            if typ == 'TURBULENCE': f.size = .16; f.noise = .6
    for i in range(1, frames + 1): sc.frame_set(i)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = g(v.reshape(-1, 3)).reshape(nx + 1, ny + 1, 3)
    if kind == 'up':                                            # a steady wind leaves it too flat: a wave runs down it, and its far end sags
        u, w = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1), indexing='ij'); ph = u * 7.6 + (1 - w) * 1.1; v[..., 2] += .030 * u ** .8 * np.sin(ph) + .006 * u * np.sin(w * 7 + u * 5); v[..., 0] = v[0, :, 0] + (v[..., 0] - v[0, :, 0]) * (1 - .10 * u); v[..., 1] -= .045 * u ** 1.6 + .010 * u * np.sin(ph + 1)
    print('INFO flag', kind, 'from', v.min((0, 1)).round(3), 'to', v.max((0, 1)).round(3), 'finite', np.isfinite(v).all(), flush=True); return v
def flag_(B, G, sx, sy): G = G[::sx, ::sy]; r, c_ = G.shape[:2]; uv = [(flag[0] + 1 + i / (r - 1) * (flag[2] - 2), flag[1] + 1 + (1 - j / (c_ - 1)) * (flag[3] - 2)) for i in range(r) for j in range(c_)]; B.add(G.reshape(-1, 3), [f[::-1] for f in grid(r, c_)], uv)
ends = {'set': [(-SHORT, PIV + .028, -.006), (0, PIV, 0), (LONG * .55, .070, .022), (LONG - .02, .014, .045)], 'up': [(-.012, PIV - SHORT, 0), (0, PIV, .0), (.012, PIV + LONG * .5, .004), (.004, PIV + LONG - .02, 0)]}
for name, P in ends.items():
    B = bag(name, 60); L_ = arm_(B, P, 5); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L_, axis=0), axis=1))]; on = lambda s: A([np.interp(s, d / d[-1], L_[:, j]) for j in range(3)]); ax = L_[2] - L_[1]; ring_(B, on(.176), ax, .0118, .016); s0, s1 = 1 - .175 / d[-1], 1 - .015 / d[-1]
    for s in (s0 + .012, s1 - .012): ring_(B, on(s), on(s1) - on(s0), .0088, .012)
    G = fabric(on(s0) + (A([0, .004, .006]) if name == 'set' else 0), on(s1) + (A([0, .004, .006]) if name == 'set' else 0), (.1, 0, 1) if name == 'set' else (1, 0, 0), name, 90 if name == 'set' else 58); flag_(bag(name, 180), G, 2, 2)
    tip = on(.02); ring_(B, on(.022), ax, .0128, .012); tube(B, [tip, (tip[0] * .93, .05, tip[2]), (tip[0] * .85, -.02, 0)] if name == 'set' else [tip, tip - [.002, .02, 0], tip - [.004, .05, 0]], .0016, 3, CORD)
print('INFO tip-up', round(time.time() - T0, 1), flush=True)
# ---- the net, in open water and under the ice
ZN = lambda x: .13 * np.sin((x + 1.7) * 2.35); XF = [-1.7 + i * .425 for i in range(9)]
B = bag('net', 58); I = bag('netice', 58)
for s in (-1, 1): L_ = stick(B, [(s * 1.83, -1.2, 0), (s * 1.80, .42, .02)], (.028, .021), bA if s < 0 else bB, 20 + s, ((.86, 1. + s, .02), (.95, 2.6, .012)), wander=.010); ring_(B, (s * 1.806, .16, .015), L_[-1] - L_[-3], .0258, .022)
k = np.linspace(-1.782, 1.782, 58); hy = lambda x: np.where(np.abs(x) > 1.5, .012 + .15 * ((np.abs(x) - 1.5) / .29) ** 2, .010 + .006 * np.sin(x * 9)); tube(B, np.stack([k, np.minimum(hy(k), .165), ZN(k) * np.clip((1.80 - np.abs(k)) / .12, 0, 1) + .015 * step(1.6, 1.78, np.abs(k))], 1), .0042, 4, TWINE)
Q = bag('net', 30)
for i, x in enumerate(XF):
    if i in (0, 8): x *= .965
    p = A([x, .014, ZN(x)]); sl = np.cos((x + 1.7) * 2.35) * .13 * 2.35; t = A([1, .05 * np.sin(i * 3), sl]); t /= np.linalg.norm(t); u = np.linspace(-1, 1, 7); q = np.random.default_rng(i + 40); tube(Q, [p + t * v * .078 for v in u], A([.011, .023, .0315, .034, .0305, .022, .010]) * q.uniform(.92, 1.08), 8, fA if i % 4 else fB, (0, 1), None, (0, 0), lambda j, a, z=q.uniform(-.06, .06, (7, 9)): 1 + z[j, int(round((a + np.pi / 2) / (2 * np.pi) * 8)) % 8])
    for e in (0, 6): c_ = p + t * u[e] * .078; r_ = [.011, .010][e > 0]; _, _, sd, up = frame([p - t, p, p + t]); Vc = [c_ + (sd[1] * np.cos(a) + up[1] * np.sin(a)) * r_ for a in np.linspace(0, 6.2832, 7)[:-1]]; Q.add(Vc, outward(Vc, [tuple(range(6))], [p] * 6), [(CUT[0] + 15 * np.cos(a), CUT[1] + 15 * np.sin(a)) for a in np.linspace(0, 6.2832, 7)[:-1]])
def knot(i, j): x = -1.68 + i * .07; q = np.random.default_rng(i * 97 + j); return A([x + (.006 * q.normal() if j else 0), (.0085 + .006 * np.sin(x * 9) if j == 0 else .004) - j * .068 - .010 * (j > 0) * (1 + np.sin(x * 5)) * j / 3, ZN(x) + .05 * np.sin(j * .55 + x * 2) * min(1, j / 2) + (.005 * q.normal() if j else 0)])
M_ = bag('net', 180)
for j in range(8):
    for i in range(j % 2, 49, 2):
        for s in (-1, 1):
            if 0 <= i + s <= 48: a, c_ = knot(i, j), knot(i + s, j + 1); d = c_ - a; sd = np.cross(d, [0, .45, 1]); sd /= np.linalg.norm(sd); r_ = .0017; u0 = TWINE[0] + 4 + (i * 7 + j * 13) % 150; M_.add([a - sd * r_, a + sd * r_, c_ + sd * r_, c_ - sd * r_], [(0, 1, 2, 3)], [(u0, TWINE[1] + 5), (u0, TWINE[1] + 11), (u0 + 90, TWINE[1] + 11), (u0 + 90, TWINE[1] + 5)])
for s in (-1, 1):                                               # under the ice: a stick over each hole holds the line, tied back to a stake in the slush
    L_ = stick(I, [(s * 1.985, -.10, .045), (s * 2.015, .56, .02)], (.024, .018), bB if s < 0 else bA, 30 + s, ((.55, 1. - s, .018),), (.1, .8), wander=.007); c_ = A([s * 1.74, .072, 0]); stick(I, [c_ + [.05, .004, -.335], c_, c_ + [-.045, .002, .33]], (.0195, .0155), bA if s < 0 else bB, 34 + s, ((.72, 1.9, .012),)); ring_(I, c_, (-.14, 0, 1), .0205, .026)
    tube(I, [c_ + [-s * .012, -.012, .004], (s * 1.722, .040, .004), (s * 1.705, .004, .003), (s * 1.68, -.03, 0)], .0042, 5, CORD); tie = A([np.interp(.21, L_[:, 1], L_[:, j]) for j in range(3)]); tube(I, [c_ + [s * .010, .018, .006], c_ * .55 + tie * .45 - [0, .030, 0], c_ * .2 + tie * .8 - [0, .014, 0], tie], .0036, 4, CORD); ring_(I, tie, L_[-1] - L_[0], .0232, .022)
# ---- weed caught on it, worse and worse
for lv in range(3):
    W_ = bag(f'weed{lv + 1}', 180)
    for i in range(lv * 7, lv * 7 + 7):
        q = np.random.default_rng(i + 200); x = -1.6 + (i * .77) % 3.2; a = .9 + .5 * np.sin(i * 1.9)
        for j in range(4):
            long_ = q.uniform(.16, .40); p = A([x + q.normal(0, .018), .017 + .001 * j, ZN(x) + q.normal(0, .008)]); h = a + q.normal(0, .55); cu = q.normal(0, .22); P = [p - .035 * A([np.cos(h), 0, np.sin(h)])]
            for s_ in range(6): h += cu * .5 + q.normal(0, .16); P.append(P[-1] + (long_ + .035) / 6 * A([np.cos(h), 0, np.sin(h)]))
            P = A(P); u = np.arange(7) / 6; P[:, 1] = .0165 + .0012 * j - .011 * u ** 1.5 + .0025 * np.sin(u * 9 + i + j); P[0, 1] -= .012; _, T, sd, up = frame(P); tw = .7 * np.sin(u * 5 + q.uniform(0, 6)); sd = sd * np.cos(tw)[:, None] + up * np.sin(tw)[:, None]; wd = q.uniform(.0028, .0050) * A([.8, 1, 1, .95, .8, .55, .12]); reg = wA if (i + j) % 2 else wB; u0 = q.uniform(0, 480 - long_ * 900)
            W_.add(np.vstack([np.stack([p - s_ * w, p + s_ * w]) for p, s_, w in zip(P, sd, wd)]), grid(7, 2), [(reg[0] + 4 + u0 + k_ * long_ * 900, reg[1] + 2 + 20 * e) for k_ in u for e in (0, 1)])
# ================ in Blender
bpy.ops.wm.read_factory_settings(use_empty=True); D_, SC = bpy.data, bpy.context.scene
rgb8 = (np.clip(S.col, 0, 1) * 255 + .5).astype(np.uint8); nn = S.nrm; n5 = nn.reshape(PX // 2, 2, PX // 2, 2, 3).mean((1, 3)); n5 /= np.linalg.norm(n5, axis=-1, keepdims=True); n8 = ((n5 * .5 + .5) * 255 + .5).astype(np.uint8)
Image.fromarray(rgb8).save(OUT + 'fishing.webp', quality=80, method=6); Image.fromarray(n8).save(OUT + 'fishing_n.webp', quality=80, method=6); Image.fromarray(rgb8).save(WK + 'ice.png')
mt = D_.materials.new('ice'); mt.use_nodes = True; mt.use_backface_culling = False; nt = mt.node_tree; bs = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); ta, tb = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeTexImage'); ta.image = D_.images.load(OUT + 'fishing.webp'); tb.image = D_.images.load(OUT + 'fishing_n.webp'); tb.image.colorspace_settings.name = 'Non-Color'; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(ta.outputs[0], bs.inputs['Base Color']); nt.links.new(tb.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal']); bs.inputs['Roughness'].default_value = .75
done = []
for name, bags in parts.items():
    obs = []
    for q, ang in bags:
        V = np.vstack(q.V); T = np.vstack(q.T); me = D_.meshes.new(name); me.from_pydata([tuple(p) for p in b(V)], [], q.F); me.update(); o = D_.objects.new(name, me); SC.collection.objects.link(o); l = me.uv_layers.new(name='UVMap'); ix = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', ix); t = T[ix] / PX; t[:, 1] = 1 - t[:, 1]; l.data.foreach_set('uv', t.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mt)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.00002); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        if ang < 180: bpy.ops.object.shade_smooth_by_angle(angle=np.radians(ang))
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        obs.append(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; done.append(o)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'fishing.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_yup=True, export_animations=False); bpy.ops.wm.save_as_mainfile(filepath=WK + 'ice.blend')
print('INFO triangles', {o.name: len(o.data.polygons) for o in done}, {n: os.path.getsize(OUT + n) for n in ('fishing.glb', 'fishing.webp', 'fishing_n.webp')}, round(time.time() - T0, 1)); print('DONE')
