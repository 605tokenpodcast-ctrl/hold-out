"""The bag, the blanket (over the bag, and `low` without it), the foam pad and how a robe lies, made light, with one picture for them: bedding.glb for ../../models.mjs, bedding.webp and bedding_n.webp.
python 3_bedding.py <work, with what 1_bag.py, 2_covers.py and 4_drawn.py wrote> <where the pictures go>"""
import sys, os, numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter, map_coordinates; from scipy.interpolate import LinearNDInterpolator, griddata
HERE = os.path.dirname(os.path.abspath(__file__)); WK, ART = sys.argv[1:3]; sys.path[:0] = [HERE + '/../rides']
from hull import M, glb, unit, join
S = 1024; RGB = np.zeros((S, S, 3)); NRM = np.zeros((S, S, 3)); NRM[..., 2] = 1; rng = np.random.default_rng(3)
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]); mix = lambda a, b, k: a + (b - a) * np.asarray(k)[..., None]; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def grain(h, w, a, b, seed): g = gaussian_filter(np.random.default_rng(seed).normal(size=(h, w)), (a, b), mode='wrap'); return g / g.std()

# ---- the bag ----
d = np.load(WK + '/bag.npz'); T, B, h = d['top'], d['bot'], d['h']; X, Z, half, TUBES, PER = d['X'], d['Z'], d['half'], int(d['TUBES']), int(d['PER']); NV, NU = X.shape[0] - 1, X.shape[1] - 1; L = float(Z[-1, 0] - Z[0, 0]); z0 = float(Z[0, 0]); K = S / L * .996; MID = 199
full = np.where(np.isfinite(T), T, B); px = lambda x, z: np.stack([(z - z0) * K + 2, MID + x * K], -1)            # its place on the picture, in dots: along it to the right, across it down
H = 2 * MID; yy, xx = np.mgrid[:H, :S]; zz, xa = (xx + .5 - 2) / K + z0, (yy + .5 - MID) / K; v = np.clip((zz - z0) / L, 0, 1)
for _ in range(3): v = np.clip((zz - .012 * np.sin(xa * 6 + 1) * (1 - np.abs(v * 2 - 1)) - z0) / L, 0, 1)
hw = np.interp(v, np.linspace(0, 1, NV + 1), half); u = np.clip(xa / hw, -1, 1); ij = [v * NV, (u + 1) / 2 * NU]
P = np.stack([map_coordinates(full[..., k], ij, order=3, mode='nearest') for k in range(3)], -1)
ds = np.abs((v * TUBES + .5) % 1 - .5) * L / TUBES; hh = np.hypot(xa / .165, (zz + .96) / .19); near = np.exp(-ds / .022) * (hh > 1.3)
H_ = -.0016 * np.exp(-(ds / .0035) ** 2) * (hh > 1.35) + .0011 * near * grain(H, S, 2.2, 14, 1) + .00045 * grain(H, S, 1.6, 4, 2) + .00035 * grain(H, S, 5, 1.8, 4)
ring = np.exp(-((hh - 1.05) / .06) ** 2); th = np.arctan2(xa / .165, (zz + .96) / .19); H_ += ring * (.0022 * np.sin(th * 34 + 2 * np.sin(th * 5)) + .003)
zl = np.abs(u - .62 - .5 / NU * 2) * hw; zon = (zz > -.72) & (zz < z0 + L - .09); H_ += zon * (.0022 * np.exp(-(zl / .005) ** 4) - .002 * np.exp(-((zl - .013) / .003) ** 2))
def normals(P): a, b = np.gradient(P, axis=1), np.gradient(P, axis=0); n = np.cross(b, a); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; return n
n0 = normals(P); n0 = n0 * np.sign((n0[..., 1:2]).mean()); N = normals(P + n0 * H_[..., None]); N *= np.sign((N * n0).sum())
ao = np.clip(1 - 26 * np.clip(gaussian_filter(P[..., 1], 9) - P[..., 1], 0, .03), .35, 1) * np.clip(1 - 9 * np.clip(gaussian_filter(P[..., 1], 26) - P[..., 1], 0, .04), .6, 1)
c = np.ones((H, S, 3)) * lin('#55563f'); c = mix(c, lin('#6d6c58'), .5 * step(-.5, 1.5, grain(H, S, 22, 40, 5))); c *= (1 + .05 * grain(H, S, 1.5, 3, 6) + .05 * gaussian_filter(H_ / .001, 1))[..., None]
c = mix(c, lin('#3a372d'), .45 * step(.9, 2.2, grain(H, S, 16, 20, 7) + .8 * step(.75, 1, v))); dash = ((xa * 125) % 1 < .62); c = mix(c, lin('#2e3026'), .75 * np.exp(-(ds / .0028) ** 2) * dash * (hh > 1.35))
c = mix(c, lin('#1f2023'), zon * (zl < .014)); c = mix(c, lin('#4d4e50'), zon * (zl < .0042) * (.5 + .5 * ((zz * 190) % 1 < .5))); c = mix(c, lin('#33352b'), .8 * (np.abs(hh - 1.03) < .045)); c *= ao[..., None]
RGB[:H] = c
# its lining, seen through the hood: its own corner, over the same pattern 1:1
LX, LY, LW, LH = 0, H + 2, 260, S // 2 - H - 4
def lining(x, z): return np.stack([LX + 4 + (z + 1.26) / .6 * (LW - 8), LY + 3 + (x + .30) / .6 * (LH - 6)], -1)
q = grain(LH, LW, 3, 9, 8) * .6 + grain(LH, LW, 1.2, 2, 9) * .4; RGB[LY:LY + LH, LX:LX + LW] = mix(np.ones((LH, LW, 3)) * lin('#6a5b45'), lin('#8b7a5f'), step(-1.5, 1.5, q)); gx, gy = np.gradient(q, axis=1), np.gradient(q, axis=0); NRM[LY:LY + LH, LX:LX + LW] = np.stack([-gx * .5, gy * .5, np.ones_like(q)], -1)

good = np.isfinite(T[..., 0]); tri = LinearNDInterpolator(np.stack([X[good], Z[good]], -1), T[good]); hiN = lambda F: (lambda n: n / np.linalg.norm(n, axis=-1, keepdims=True))(np.cross(np.gradient(F, axis=0), np.gradient(F, axis=1))); nt, nb = hiN(full), hiN(B); nt *= np.sign(nt[..., 1].mean()); nb *= -np.sign(nb[..., 1].mean()); snt = LinearNDInterpolator(np.stack([X.ravel(), Z.ravel()], -1), nt.reshape(-1, 3))
rows = sorted({t * PER + k for t in range(TUBES) for k in (0, 3, 10, 17)} | {NV}); cols = list(range(0, NU + 1, 4)); V, Nn, UV, F = [], [], [], []; ids = {}
def put(key, p, n, t):
    if key not in ids: ids[key] = len(V); V.append(p); Nn.append(n); UV.append(t)
    return ids[key]
def topv(j, i):
    x, z, k = X[j, i], Z[j, i], h[j, i]
    if k < 1.0: x, z = x / k, -.96 + (z + .96) / k
    p = T[j, i] if k >= 1 and np.isfinite(T[j, i, 0]) else tri(x * 1.004, -.96 + (z + .96) * 1.004)[()]; p = np.ravel(p)
    return put(('t', j, i), p, np.ravel(snt(x, z)) if k < 1 else nt[j, i], px(x, z))
for a, b in zip(rows, rows[1:]):
    for i, k in zip(cols, cols[1:]):
        C = [h[a, i], h[a, k], h[b, k], h[b, i]]
        if max(C) > 1 and sum(x > 1 for x in C) >= 2 or min(C) > .93: o = [topv(a, i), topv(a, k), topv(b, k), topv(b, i)]; F += [(o[0], o[2], o[1]), (o[0], o[3], o[2])]
        if (k <= 2 * 4 or i >= NU - 2 * 4) or a == 0 or b == NV: o = [put(('b', j, e), B[j, e], nb[j, e], px(X[j, e], Z[j, e])) for j, e in ((a, i), (a, k), (b, k), (b, i))]; F += [(o[0], o[1], o[2]), (o[0], o[2], o[3])]
        if min(C) < 1.5: o = [put(('l', j, e), B[j, e], -nb[j, e], lining(X[j, e], Z[j, e])) for j, e in ((a, i), (a, k), (b, k), (b, i))]; F += [(o[0], o[2], o[1]), (o[0], o[3], o[2])]
V, Nn, UV, F = map(np.array, (V, Nn, UV, F)); assert np.isfinite(V).all()
# wound so that each faces its own way
fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); flip = (fn * Nn[F].sum(1)).sum(1) < 0; F[flip] = F[flip][:, ::-1]; ok = np.linalg.norm(fn, axis=1) > 1e-7; F = F[ok]; print('turned', flip.sum(), 'of', len(F))
# the picture of its bumps, over the light shape's own directions (and the same sheet serves its under side)
TB = np.zeros((H, S, 2, 3)); NL = np.zeros((H, S, 3)); hit = np.zeros((H, S), bool); isT = np.array([k[0] == 't' for k in ids])
for f in F[isT[F].all(1)]:
    t, p, n = UV[f], V[f], Nn[f]; x0, y0 = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 2, [S, H]); gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); A = np.linalg.inv(np.stack([t[1] - t[0], t[2] - t[0]], 1) + 1e-9 * np.eye(2)); w = np.einsum('ij,hwj->hwi', A, np.stack([gx, gy], -1) - t[0]); w = np.concatenate([1 - w.sum(-1, keepdims=True), w], -1); inn = (w > -.06).all(-1)
    n_ = (w @ n); n_ /= np.linalg.norm(n_, axis=-1, keepdims=True); J = np.stack([p[1] - p[0], p[2] - p[0]], 1) @ A; s_ = (slice(y0, y1), slice(x0, x1)); NL[s_][inn] = n_[inn]; hit[s_] |= inn
    for k in (0, 1): e = J[:, k] - n_ * (n_ @ J[:, k])[..., None]; TB[..., k, :][s_][inn] = e[inn]
q = np.sqrt(np.maximum((TB[..., 0, :] ** 2).sum(-1), (TB[..., 1, :] ** 2).sum(-1))) + 1e-9; t_, b_ = TB[..., 0, :] / q[..., None], TB[..., 1, :] / q[..., None]; g11, g12, g22 = (t_ * t_).sum(-1), (t_ * b_).sum(-1), (b_ * b_).sum(-1); r1, r2, rz = (N * t_).sum(-1), (N * b_).sum(-1), np.maximum((N * NL).sum(-1), .25); D = np.maximum(g11 * g22 - g12 ** 2, .05); nx, ny = (g22 * r1 - g12 * r2) / D, (g11 * r2 - g12 * r1) / D
out = np.stack([nx, -ny, rz], -1); out[~hit] = [0, 0, 1]; NRM[:H] = out
def seen(name, V, Nn, UV, F, col=None): m = M(np.array(V, float), np.array(Nn, float), np.array(F, int), np.ones((len(V), 3)) if col is None else col, np.array(UV, float) / S); return m
G = {'bag': seen('bag', V, Nn, UV, F)}

# ---- the blanket: red wool, with its pale and dark stripes woven across near each end ----
BX, BY, BW, BH = 2, S // 2 + 2, 520, 408; LEN = 1.86; yb, xb = np.mgrid[:BH, :BW]; l = (xb + .5) / BW * LEN; fuzz = .5 * grain(BH, BW, .8, 2.4, 11) + .5 * grain(BH, BW, 2.4, .8, 12); wool = np.ones((BH, BW, 3)) * lin('#5e1d19'); wob = .003 * grain(BH, BW, 30, 2, 13)
for e in (0, LEN):
    a = np.abs(l - e) + wob; wool = mix(wool, lin('#bfb193'), (step(.245, .25, a) * step(.335, .33, a))); wool = mix(wool, lin('#1a1817'), (step(.15, .155, a) * step(.235, .23, a)))
wool *= (1 + .11 * fuzz + .10 * grain(BH, BW, 26, 26, 14) + .05 * grain(BH, BW, 7, 7, 15))[..., None]; edge = np.minimum(yb, BH - 1 - yb) * LEN / BW; edge = np.minimum(edge, np.minimum(l, LEN - l)); wool = mix(wool, lin('#3c1210'), .55 * step(.012, .006, edge)); RGB[BY:BY + BH, BX:BX + BW] = wool
w_ = fuzz + .9 * np.sin(xb * 1.9) * np.sin(yb * 1.9 + xb * 1.9) + .7 * grain(BH, BW, 5, 5, 16); gx, gy = np.gradient(w_, axis=1), np.gradient(w_, axis=0); NRM[BY:BY + BH, BX:BX + BW] = np.stack([-gx * .22, gy * .22, np.ones_like(gx)], -1)
def cloth(name, sx, zs):
    d = np.load(f'{WK}/{name}.npz'); p = d['p']; n = hiN(p); n *= np.sign((n[len(n) // 2:, :, 1]).mean()); J, I = len(p) - 1, p.shape[1] - 1; r, k = zs(J), list(range(0, I, sx)) + [I]; V = p[np.ix_(r, k)].reshape(-1, 3); N_ = n[np.ix_(r, k)].reshape(-1, 3)
    uv = np.array([[BX + 1.5 + j / J * (BW - 3), BY + 1.5 + i / I * (BH - 3)] for j in r for i in k]); q = np.arange(len(V)).reshape(len(r), len(k)); f = np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    if (fn * N_[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    return V, N_, uv, f, len(r), len(k)
def both(V, N_, uv, f, *_, t=.006):            # thick, and wool on its under side too, which is what you see where it's turned back
    n = len(V); return np.concatenate([V + N_ * t / 2, V - N_ * t / 2]), np.concatenate([N_, -N_]), np.concatenate([uv, uv]), np.concatenate([f, f[:, ::-1] + n])
def rowsB(J): return sorted({0, 2, 5, 8, 10, 12, 13, 14, 15, 17, 20, 23} | set(range(26, J, 4)) | {J})
for n in ('blanket', 'blanketlow'): G[n] = seen(n, *both(*cloth(n, 4, rowsB)))

# ---- the pad: closed foam pressed into cups, in folds ----
PX, PY, PW, PH = 540, S // 2 + 4, 480, 324; yp, xp = np.mgrid[:PH, :PW]; zp, xq = (xp + .5) / PW * .92, (yp + .5) / PH * .62 - .31; cup = np.cos(zp / .042 * 2 * np.pi) * np.cos(xq / .042 * 2 * np.pi); fold = np.abs((zp / .131 + .5) % 1 - .5) * .131; cup = cup * step(.004, .016, fold)
hq = gaussian_filter(.0062 * cup - .006 * np.exp(-(fold / .005) ** 2), 1); k_ = PW / .92; gx, gy = np.gradient(hq, axis=1) * k_, np.gradient(hq, axis=0) * k_; NRM[PY:PY + PH, PX:PX + PW] = np.stack([-gx, gy, np.ones_like(gx)], -1)
foam = mix(np.ones((PH, PW, 3)) * lin('#6b6a4a'), lin('#8a8661'), step(-.9, .9, cup)) * (.55 + .45 * step(0, .012, fold))[..., None] * (1 + .05 * grain(PH, PW, 1, 1, 21) + .10 * grain(PH, PW, 24, 24, 22))[..., None]; foam = mix(foam, lin('#4a4230'), .4 * step(.8, 2, grain(PH, PW, 18, 18, 23))); RGB[PY:PY + PH, PX:PX + PW] = foam
V, Nn, UV, F = [], [], [], []
fz = np.arange(-7, 8) * .131; fz = np.r_[fz, (fz[:-1] + fz[1:]) / 2]; fz = np.sort(fz); R0 = np.random.default_rng(2); xs = np.linspace(-.31, .31, 3)
def padv(x, y, z, n): V.append((x, y, z)); Nn.append(n); UV.append((PX + 1.5 + min(abs(z), .917) / .92 * (PW - 3), PY + 1.5 + (x + .31) / .62 * (PH - 3))); return len(V) - 1
top = [[padv(x, .036 + (.008 if k % 2 else -.003) + .003 * np.sin(z * 9 + x * 4), np.clip(z, -.92, .92), (0, 1, 0)) for x in xs] for k, z in enumerate(fz)]
for a, b in zip(top, top[1:]):
    for i in range(2): F += [(a[i], b[i], b[i + 1]), (a[i], b[i + 1], a[i + 1])]
def side(line, n):
    o = [[padv(*V[i], n), padv(V[i][0], 0, V[i][2], n)] for i in line]
    for k_, _ in enumerate(o): UV[o[k_][1]] = tuple(np.array(UV[o[k_][1]]) + (np.array([0, 20]) if n[0] < 0 else np.array([0, -20]) if n[0] > 0 else np.array([-16, 0])))
    for a, b in zip(o, o[1:]): F.extend([(a[0], a[1], b[1]), (a[0], b[1], b[0])])
side([r[0] for r in top], (-1, .2, 0)); side([r[-1] for r in top], (1, .2, 0)); side(top[0], (0, .2, -1)); side(top[-1], (0, .2, 1)); V, Nn, F = np.array(V), np.array(Nn, float), np.array(F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); bad = (fn * Nn[F[:, 0]]).sum(1) < 0; F[bad] = F[bad][:, ::-1]; G['pad'] = seen('pad', V, Nn, UV, F)

# ---- how a robe lies: a net of places the game lays its skins over (its picture's place says where on the robe: across, and down from the head) ----
for n in ('robe', 'robelow'): V, N_, _, f, a, b = cloth(n, 4, lambda J: list(range(0, J, 3)) + [J]); G[n] = M(V, N_, f, np.ones((len(V), 3)), np.array([[i / (b - 1), j / (a - 1)] for j in range(a) for i in range(b)])); print(n, 'net', b, 'by', a)

# ---- what's drawn up over you as you lie down: a net for each moment of it, one after another, foot to head (../../../src/spread.ts) ----
d = np.load(WK + '/drawn.npz')['p']; A, D_ = 31, 17; rows_ = [gaussian_filter(f, (.9, .9, 0), mode='nearest') for f in d]; net = [np.stack([map_coordinates(f[..., k], np.meshgrid(np.linspace(0, f.shape[0] - 1, A), np.linspace(0, f.shape[1] - 1, D_), indexing='ij'), order=1) for k in range(3)], -1) for f in rows_]
V = np.concatenate([n.reshape(-1, 3) for n in net]); i0 = np.arange(len(V) // 3) * 3; G['drawn'] = M(V, np.tile([0., 1., 0.], (len(V), 1)), np.stack([i0, i0 + 1, i0 + 2], -1), np.ones((len(V), 3)), np.zeros((len(V), 2))); print('drawn', len(net), 'nets of', A, 'by', D_)
# the robe's own piece of the picture for that: the skin side, sewn of four, its head end turned back to the fur
QX, QY, QW, QH = 540, S // 2 + 334, 480, 174; yr, xr = np.mgrid[:QH, :QW]; lr, ar = (xr + .5) / QW * 1.7, (yr + .5) / QH * 1.3 - .65
skin = mix(np.ones((QH, QW, 3)) * lin('#86694a'), lin('#a08460'), step(-1.2, 1.6, grain(QH, QW, 14, 26, 31))); skin = mix(skin, lin('#5a4230'), .5 * step(.8, 2.2, grain(QH, QW, 9, 20, 32))); skin *= (1 + .05 * grain(QH, QW, 1, 1.5, 33))[..., None]; bump = .5 * grain(QH, QW, 4, 7, 34) + .25 * grain(QH, QW, 1.2, 1.8, 35)
for q_, run in ((lr - .55 - .01 * np.sin(ar * 9), ar), (lr - 1.1 - .012 * np.sin(ar * 7 + 1), ar), (ar - .02 * np.sin(lr * 5), lr)): skin = mix(skin, lin('#3a2a1e'), .8 * np.exp(-(q_ / .006) ** 2)); skin = mix(skin, lin('#b9a680'), .9 * (np.abs(q_) < .017) * ((run * 22) % 1 < .24)); bump += 2.5 * np.exp(-(q_ / .012) ** 2)
fur_ = step(1.52, 1.56, lr + .012 * grain(QH, QW, 1, 4, 36)); hair = grain(QH, QW, .7, 6, 37); skin = mix(skin, mix(np.ones((QH, QW, 3)) * lin('#4a3524'), lin('#8a6a4a'), step(-1.5, 1.8, hair)), fur_); bump = bump * (1 - fur_) + hair * .8 * fur_; RGB[QY:QY + QH, QX:QX + QW] = skin; gx, gy = np.gradient(bump, axis=1), np.gradient(bump, axis=0); NRM[QY:QY + QH, QX:QX + QW] = np.stack([-gx * .5, gy * .5, np.ones_like(gx)], -1)

# the under sides of things, where little light comes
for n in ('bag', 'blanket', 'blanketlow'): m = G[n]; m.c[:] = np.clip(.62 + .38 * step(-.13, -.02, m.v[:, 1]), 0, 1)[:, None]
glb(HERE + '/bedding.glb', G)
for n, m in G.items(): print(n, len(m.v), 'corners', len(m.f), 'triangles', m.v.min(0).round(2), m.v.max(0).round(2))
srgb = lambda c: np.where(c < .0031, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055); Image.fromarray((np.clip(srgb(RGB), 0, 1) * 255 + .5).astype(np.uint8)).save(ART + '/bedding.webp', quality=82, method=6)
NRM /= np.linalg.norm(NRM, axis=-1, keepdims=True); Image.fromarray((NRM * 127.5 + 127.5 + .5).clip(0, 255).astype(np.uint8)).save(ART + '/bedding_n.webp', quality=64, method=6); print([round(os.path.getsize(f'{ART}/{f}') / 1024) for f in ('bedding.webp', 'bedding_n.webp')], 'KB')
