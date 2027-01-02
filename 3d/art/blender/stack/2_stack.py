"""The cabin's fireplace and its chimney, laid stone by stone in clay: work.glb -> stack.glb, for ../../models.mjs.    python3 2_stack.py [--look]
Every stone is a rounded solid of its own, packed by size over a wall that turns its corners; its face is cut from one of eight rock photographs (1_picture.py), its tint is in its corners.
Measures as they were: the fire's middle is the hearth's origin; the chimney stands on its own middle, its mouth at 3.55 (soot.ts stains both by place)."""
import sys, os, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../rides']
from hull import *
src = open(HERE + '/../rides/4_pack.py').read(); exec('import struct, json\n' + src[src.index('def unglb'):src.index('G = {}\nL = []')], globals())
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
W, H, PX, PIC = 332, 286, 620, 1536
TINTS = [('#6b6e70', 0), ('#7f7d76', 1), ('#8d8378', 2), ('#56585a', 3), ('#6f6a62', 4), ('#7a6a5a', 5), ('#71574a', 6), ('#96908a', 0), ('#857a72', 2), ('#5f6460', 4), ('#8b7768', 2), ('#4f5053', 3), ('#77736c', 1)]
CLAY = lin('#6d5b47') / .42
def lumps(q, seed): # soft and uneven, -1..1
    r = np.random.default_rng(seed); o = 0
    for i in range(5): d = r.normal(size=q.shape[1]); d /= np.linalg.norm(d); o = o + np.sin(q @ d * r.uniform(.7, 1.8) + r.uniform(0, 6.28)) / 2.2
    return o
def packed(lo, hi, sizes, rng, wraps, tries=14000, wide=1.25, inside=None):
    """Stones over a strip: where the middle of each is and how big, biggest first, as close as they'll go. `wraps`: its ends meet."""
    P, R = [], []; span = np.array([hi[0] - lo[0], hi[1] - lo[1]])
    for r in np.sort(rng.uniform(0, 1, tries) ** 1.7)[::-1] * (sizes[1] - sizes[0]) + sizes[0]:
        p = lo + rng.random(2) * span
        if inside and not inside(p): continue
        if P:
            d = np.array(P) - p; d[:, 0] -= np.round(d[:, 0] / span[0]) * span[0] if wraps else 0; d[:, 0] /= wide
            if (np.hypot(*d.T) < (np.array(R) + r) * .80).any(): continue
        P.append(p); R.append(r)
    return np.array(P), np.array(R)
def wall(F, lo, hi, sizes, seed, wraps=False, joint=.006, out=(.022, .05), dark=None, wide=1.25, inside=None, big=14):
    """Stones over a surface `F(u, v)` (metres along it and up), each bulging out of the clay."""
    rng = np.random.default_rng(seed); lo, hi = np.array(lo, float), np.array(hi, float); P, R = packed(lo, hi, sizes, rng, wraps, wide=wide, inside=inside); span = hi - lo; O = []
    def at(uv, h): e = 2e-3; p = F(uv); a = F(uv + [e, 0]) - F(uv - [e, 0]); b = F(uv + [0, e]) - F(uv - [0, e]); return p + unit(np.cross(a, b)) * np.asarray(h)[:, None]
    for i, (p, r) in enumerate(zip(P, R)):
        d = P - p
        if wraps: d[:, 0] -= np.round(d[:, 0] / span[0]) * span[0]
        d[:, 0] /= wide; L = np.hypot(*d.T); k = (L > 1e-6) & (L < .5); d, l, r2 = d[k], L[k], R[k]; half = (l + (r ** 2 - r2 ** 2) / l) / 2; way = d / l[:, None]
        N = big if r > .065 else big - 3; a = np.arange(N) / N * 2 * np.pi + rng.uniform(0, 1); dirs = np.column_stack([np.cos(a), np.sin(a)]); g = np.clip(dirs @ way.T, 0, None) / np.maximum(half, .01); reach = (np.maximum(g, 1e-6) ** 11).sum(1) ** (-1 / 11); reach = np.minimum(reach, r * 1.9); reach = np.maximum(reach - joint * (.7 + .6 * rng.random()), .012)
        if not wraps: # the strip's own edges
            for s, q in ((0, 1), (1, 1)):
                for e, w in ((lo[s], -1), (hi[s], 1)): t = dirs[:, s] * (wide if s == 0 else 1) * w; gap = (e - p[s]) * w - joint * .3; m = t > .05; reach[m] = np.minimum(reach[m], np.maximum(gap / t[m], .008))
        else:
            for e, w in ((lo[1], -1), (hi[1], 1)): t = dirs[:, 1] * w; gap = (e - p[1]) * w - joint * .3; m = t > .05; reach[m] = np.minimum(reach[m], np.maximum(gap / t[m], .008))
        reach *= 1 + .05 * np.sin(a * 2 + rng.uniform(0, 6)) + .03 * np.sin(a * 5 + rng.uniform(0, 6)); reach = np.convolve(np.r_[reach[-1], reach, reach[0]], [.2, .6, .2], 'valid')
        size = reach.mean(); high = rng.uniform(*out) * np.clip(size / .07, .6, 1.25); tilt = rng.normal(0, .10, 2); flat = rng.uniform(.8, .97); rings = [(1.0, -.028, .30), (.985, high * .34, .62), (.86, high * .80, .92), (.50, high * flat + (1 - flat) * high * .3, 1.)]
        V, C, T = [], [], []; tint, photo = TINTS[rng.integers(len(TINTS))]; c0 = lin(tint) / .42 * rng.uniform(.82, 1.14); ox, oy = rng.uniform(.30, .70), rng.uniform(.33, .67); turn = rng.uniform(0, 6.28); ct, st = np.cos(turn), np.sin(turn); nseed = int(rng.integers(1e9))
        def put(uvl, h, tone):
            q = np.column_stack([uvl, np.full(len(uvl), i * .37)]); h = h + (lumps(q * 34, nseed) * .0045 + (uvl @ tilt)) * (h > 0) * min(1, size / .05); uv = p + uvl * [wide, 1]; v = at(uv, h); t = uvl * [wide, 1]; rad = np.hypot(*t.T)[:, None]; t = t * (1 + np.clip(high - h, 0, .05)[:, None] * .9 / np.maximum(rad, .02)); t = np.column_stack([t[:, 0] * ct - t[:, 1] * st, t[:, 0] * st + t[:, 1] * ct])
            px = np.clip(np.column_stack([ox * W + t[:, 0] * PX, oy * H - t[:, 1] * PX]), 3, [W - 3, H - 3]) + [photo % 4 * W, photo // 4 * H]; V.append(v); T.append(px / PIC); C.append(np.tile(c0, (len(v), 1)) * tone)
        for f, h, tone in rings: put(dirs * (reach * f)[:, None], np.full(N, h), tone)
        put(np.zeros((1, 2)), np.array([high]), 1.); V, C, T = map(np.vstack, (V, C, T)); f = [q for j in range(len(rings) - 1) for m in range(N) for q in ((j * N + m, j * N + (m + 1) % N, (j + 1) * N + (m + 1) % N), (j * N + m, (j + 1) * N + (m + 1) % N, (j + 1) * N + m))]; e = (len(rings) - 1) * N; f += [(e + m, e + (m + 1) % N, e + N) for m in range(N)]; f = np.array(f)
        gn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]); n = np.zeros_like(V); [np.add.at(n, f[:, j], gn) for j in range(3)]
        o = M(V, unit(n), f, C, T)
        O.append(o)
    print(len(P), 'stones', sum(len(o.f) for o in O)); return join(O)
CLAYS = []
def clay(F, lo, hi, d=.08, deep=.004, wraps=False, seed=3, tone=1.):
    nu, nv = 5 * max(1, round((hi[0] - lo[0]) / d / 5)), max(2, round((hi[1] - lo[1]) / d)); iu, iv = np.meshgrid(np.arange(nu + 1), np.arange(nv + 1)); u, v = np.meshgrid(np.linspace(lo[0], hi[0], nu + 1), np.linspace(lo[1], hi[1], nv + 1)); uv = np.column_stack([u.ravel(), v.ravel()]); e = 2e-3; p = F(uv); n = unit(np.cross(F(uv + [e, 0]) - F(uv - [e, 0]), F(uv + [0, e]) - F(uv - [0, e]))); w = np.column_stack([np.cos(uv[:, 0] / (hi[0] - lo[0]) * 2 * np.pi), np.sin(uv[:, 0] / (hi[0] - lo[0]) * 2 * np.pi), uv[:, 1] * 3]) if wraps else np.column_stack([uv * 4, uv[:, :1] * 0])
    p = p + n * (-deep + .005 * lumps(w * 5, seed))[:, None]; i = np.arange(nv)[:, None] * (nu + 1) + np.arange(nu); f = np.stack([np.stack([i, i + 1, i + nu + 2], -1), np.stack([i, i + nu + 2, i + nu + 1], -1)], 2).reshape(-1, 3)
    fold = lambda i, k, m: 6 + np.abs(((i / k) % 2) - 1) * min(k * d * PX, m - 12); t = np.column_stack([fold(iu.ravel(), 5, W), fold(iv.ravel(), 5, H)]) + [3 * W, H] # (to and fro over its own photograph)
    return M(p, n, f, np.tile(CLAY * tone, (len(p), 1)), t / PIC)
def stone(at, size, seed, photo, tint, b=.02, rough=.008, n=(9, 3, 4), turn=0.):
    """A slab: a box with worn edges, a little uneven."""
    q = np.random.default_rng(seed); S = np.array(size) / 2; V, F_, off = [], [], 0
    for ax in range(3):
        a, c = [(1, 2), (2, 0), (0, 1)][ax]
        for s in (-1, 1):
            g = np.meshgrid(np.linspace(-1, 1, n[a] + 1), np.linspace(-1, 1, n[c] + 1), indexing='ij'); p = np.zeros((g[0].size, 3)); p[:, ax] = s * S[ax]; p[:, a] = np.sign(g[0].ravel()) * np.abs(g[0].ravel()) ** .8 * S[a]; p[:, c] = np.sign(g[1].ravel()) * np.abs(g[1].ravel()) ** .8 * S[c]
            i = np.arange(n[a])[:, None] * (n[c] + 1) + np.arange(n[c]); f = np.stack([np.stack([i, i + n[c] + 1, i + n[c] + 2], -1), np.stack([i, i + n[c] + 2, i + 1], -1)], 2).reshape(-1, 3); V.append(p); F_.append((f if s > 0 else f[:, ::-1]) + off); off += len(p)
    V = np.vstack(V); f = np.vstack(F_); core = np.clip(V, -(S - b), S - b); d = V - core; face = V.copy(); V = core + unit(d) * b; key = np.round(V / 1e-5).astype(np.int64); uq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); X = V[first]; X = X + unit(X - np.clip(X, -(S - b), S - b)) * (rough * lumps(X * 14, seed + 1) + rough * .6 * lumps(X * 37, seed + 2))[:, None]
    ff = inv[f]; ok = (ff[:, 0] != ff[:, 1]) & (ff[:, 1] != ff[:, 2]) & (ff[:, 0] != ff[:, 2]); gn = np.cross(X[ff[:, 1]] - X[ff[:, 0]], X[ff[:, 2]] - X[ff[:, 0]]); N = np.zeros_like(X); [np.add.at(N, ff[:, j], gn) for j in range(3)]; N = unit(N); Vx, Nx = X[inv], N[inv]; side = np.argmax(np.abs(d) / 1, 1)
    T = np.zeros((len(Vx), 2)); at_ = 0
    for ax in range(3):
        a, c = [(1, 2), (2, 0), (0, 1)][ax]; a, c = (a, c) if S[a] >= S[c] else (c, a)
        for s in (-1, 1): m = slice(at_, at_ + (n[[(1, 2), (2, 0), (0, 1)][ax][0]] + 1) * (n[[(1, 2), (2, 0), (0, 1)][ax][1]] + 1)); at_ = m.stop; ku = min(PX, (W - 12) / (2 * S[a] + .03)); kv = min(PX, (H - 12) / (2 * S[c] + .03)); T[m] = np.column_stack([np.clip(W / 2 + Vx[m, a] * ku, 3, W - 3), np.clip(H / 2 + Vx[m, c] * kv, 3, H - 3)])
    o = M(Vx, Nx, f[ok], np.tile(lin(tint) / .42, (len(Vx), 1)), (T + [photo % 4 * W, photo // 4 * H]) / PIC); return o.turn(rot('y', turn)).move(at)
# ---- Walls that turn corners: along a path in plan (x, z), its corners rounded
def along(pts, r, n=5):
    pts = [np.array(p, float) for p in pts]; o = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        u, v = unit(a - b), unit(c - b); k = min(r, np.linalg.norm(a - b) * .48, np.linalg.norm(c - b) * .48); o += [(1 - t) ** 2 * (b + u * k) + 2 * t * (1 - t) * b + t * t * (b + v * k) for t in np.linspace(0, 1, n)]
    o = np.array(o + [pts[-1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]; return o, s
def round_(w, d, r=.05): o, s = along([(w, 0), (w, -d), (-w, -d), (-w, d), (w, d), (w, 0)], r); return o, s
# The chimney above the roof
o, s = round_(.305, .275); U = s[-1]
def shaft(uv): u = uv[:, 0] % U; k = 1 - .012 * (uv[:, 1] - 2.4); return np.column_stack([np.interp(u, s, o[:, 0]) * k, uv[:, 1], np.interp(u, s, o[:, 1]) * k])
top = 3.44; chim = [wall(shaft, (0, 1.41), (U, top), (.036, .095), 7, True, out=(.020, .042)), ]; CLC = [clay(shaft, (0, 1.36), (U, top + .015), wraps=True, deep=-.004)]
q = np.random.default_rng(5); CAPS = [(-.21, .255, .40, .22), (.20, .262, .42, .21), (.19, -.258, .44, .22), (-.22, -.25, .38, .23), (-.285, .0, .30, .24), (.29, .005, .30, .23)]
for i, (x, z, a, c) in enumerate(CAPS): flip = i > 3; t, ph = TINTS[(i * 5 + 1) % 13]; chim.append(stone((x * .97, top + .050 + .006 * (i % 3), z), (a * .97, .075 + .012 * (i % 2), c), 60 + i, ph, t, .020, .007, (6, 2, 4), (np.pi / 2 if flip else 0) + q.uniform(-.06, .06)))
# clay over the caps' joints, and the flue going down into the dark
fo, fs = along([(.15, 0), (.15, -.13), (-.15, -.13), (-.15, .13), (.15, .13), (.15, 0)], .04); fo = fo[::-1]; fu = fs[-1]; fs = fu - fs[::-1]
flue = lambda uv: np.column_stack([np.interp(uv[:, 0] % fu, fs, fo[:, 0]), uv[:, 1], np.interp(uv[:, 0] % fu, fs, fo[:, 1])])
d = clay(flue, (0, top - .42), (fu, top + .07), wraps=True, tone=.13); d.c *= step(top - .45, top + .10, d.v[:, 1])[:, None] * .9 + .03; chim.append(d); bed = box((0, top + .012, 0), (.60, .03, .54), .006, '#000000'); k = (np.abs(bed.v[:, 0]) < .1); bot = M([(-.16, top - .40, -.14), (.16, top - .40, -.14), (.16, top - .40, .14), (-.16, top - .40, .14)], [(0, 1, 0)] * 4, [(0, 2, 1), (0, 3, 2)], (.01, .01, .01), np.tile([(3.5 * W) / PIC, 1.5 * H / PIC], (4, 1))); chim.append(bot)
mix = lambda a, b, k: a * (1 - k[:, None]) + np.asarray(b) * k[:, None]
def weathered(m):
    cs = step(3.12, 3.5, m.v[:, 1] + .03 * lumps(m.v * 9, 8)) * .6; green = step(.15, .9, lumps(m.v * 4, 21)) * step(.1, .8, m.n[:, 1] + .35) * .5; m.c = mix(m.c, lin('#6a7048') / .42, green * (1 - cs)); m.c = mix(m.c, np.array([.05, .046, .042]), cs); return m
# The fireplace: cheeks and the bay between them, a slab across, and the breast that narrows as it climbs
BACK, FRONT, WIDE, OPEN, DEEP, LINT = -.98, -.30, .72, .41, -.74, .95
po, ps = along([(-WIDE, BACK), (-WIDE, FRONT), (-OPEN, FRONT), (-OPEN * .93, DEEP), (OPEN * .93, DEEP), (OPEN, FRONT), (WIDE, FRONT), (WIDE, BACK)], .05); pu = ps[-1]
cheek = lambda uv: np.column_stack([np.interp(uv[:, 0], ps, po[:, 0]), uv[:, 1], np.interp(uv[:, 0], ps, po[:, 1])])
hear = [wall(cheek, (.10, -.03), (pu - .10, LINT), (.036, .135), 17, out=(.022, .046)), ]; CLH = [clay(cheek, (0, -.05), (pu, LINT + .01), deep=-.003)]
wide_ = lambda y: WIDE - .34 * step(1.15, 1.95, y); face_ = lambda y: FRONT - .02 - .28 * step(1.1, 1.9, y)
def breast(uv):
    u, y = uv[:, 0], uv[:, 1]; w, z = wide_(y), face_(y); r = .06; a = np.abs(u); flat = w - r; arc = r * np.pi / 2; t = np.clip((a - flat) / arc, 0, 1) * np.pi / 2; past = np.clip(a - flat - arc, 0, None); return np.column_stack([np.sign(u) * np.where(a < flat, a, flat + r * np.sin(t)), y, z - r + np.where(a < flat, r, r * np.cos(t)) - past])
hear += [wall(breast, (-1.25, 1.09), (1.25, 2.9), (.036, .125), 23, out=(.022, .044), inside=lambda p: abs(p[0]) < wide_(p[1]) + .30)]; CLH.append(clay(breast, (-1.3, 1.06), (1.3, 2.95), deep=-.003))
hear.append(stone((0, 1.022, -.235), (1.56, .135, .40), 31, 1, '#7d7a73', .026, .011, (16, 3, 5))); roof = M([(-.5, LINT + .004, BACK), (.5, LINT + .004, BACK), (.5, LINT + .004, FRONT - .1), (-.5, LINT + .004, FRONT - .1)], [(0, -1, 0)] * 4, [(0, 1, 2), (0, 2, 3)], (.02, .018, .016), np.tile([(3.5 * W) / PIC, 1.5 * H / PIC], (4, 1))); hear.append(roof)
def sooted(m):
    m = m.pick(m.v[:, 2][m.f].max(1) > BACK - .02); m.c *= .74; x, y, z = m.v.T; wob = .05 * lumps(m.v * 6, 4)
    soot = .985 * step(.52, .37, np.abs(x) + wob) * step(1.1, .9, y) * step(-.24, -.50, z + wob) * (.93 + .07 * step(.0, .2, y)) + .80 * step(.42, .1, np.abs(x) + wob) * step(.80, .95, y) * step(1.22, 1.05, y) + .45 * step(.36, .0, np.abs(x) + 2 * wob) * step(1.9, 1.1, y) * (y > 1.05); m.c = mix(m.c, np.array([.05, .045, .042]), np.clip(soot, 0, .94)); return m
G = {'hearth': welded(sooted(join(hear))), 'chimney': welded(weathered(join(chim)))}; print({k: (len(m.v), len(m.f)) for k, m in G.items()}); os.makedirs(HERE + '/work', exist_ok=True); glb(HERE + '/work/a.glb', G)
subprocess.run(['node', HERE + '/../rides/simpler.mjs', HERE + '/work/a.glb', HERE + '/work/b.glb', 'hearth:.5:.0035', 'chimney:.38:.006'], check=True)
G = {k: welded(m) for k, m in unglb(HERE + '/work/b.glb').items()}; G = {'hearth': join([G['hearth'], sooted(join(CLH))]), 'chimney': join([G['chimney'], weathered(join(CLC))])}
for k, m in G.items(): shaded({k: m}, rays=40, far=.22, least=.30)
h = G['hearth']; h.c = np.maximum(h.c, .02) # (darker than that is tar, which shines: src/gear.ts)
glb(HERE + '/stack.glb', G); print({k: (len(m.v), len(m.f), round(float(m.c.max()), 2)) for k, m in G.items()})
if '--look' in sys.argv:
    S = {k: m.copy() for k, m in G.items()}
    for m in S.values(): m.c *= .42
    S['chimney'].move((1.5, -1.4, -.5)); look('/tmp/shots/st', S, [((.9, 1.3, 2.6), (0, 1.1, -.5), 40), ((2.6, 2.6, 1.0), (1.5, 1.6, -.5), 36)], samples=14)
