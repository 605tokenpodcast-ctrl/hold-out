"""python plume.py <bird>: draws the plumage of the light bird bird2.py made again, barb by barb, and bakes it into its pictures.

A contour feather's barbs hold together near the shaft and come apart at their ends, so one runs into the next and no edge shows; only a flight feather's vane is closed right out
to its rim. Each barb is a ribbon that leaves the shaft at a slant and bends toward the tip, with the feather's own pattern (feather.py) in it. The body gets more and closer feathers
than bird2.py lays as tiles; the rows of a wing, and the feathers placed one by one, are the same ones. Then as groom.py does. Run it once after bird2.py, and then pictures.py."""
from where import WORK
import pickle, sys, time; from common import *; from scipy.spatial import cKDTree
import tuft, groom_bake; from plume_forms import plumage_of; from bird_forms import BIRDS, P0; from skin import tris_of
name = sys.argv[1]; Q = BIRDS[name]; T0 = time.time(); tick = lambda s: print(name, s, round(time.time() - T0, 1), flush=True); r = np.random.default_rng(23); lin = lambda c: np.clip(c, 0, 1) ** 2.2; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); k = Q['scale']
H = pickle.load(open(f'{WORK}/{name}_hi.pkl', 'rb')); frames, singles = pickle.load(open(f'{WORK}/{name}_laid.pkl', 'rb')); from PIL import Image
sheet = np.asarray(Image.open(f'{WORK}/tex/feather.png'), np.float32) / 255; FLY, PLAIN = [P0['flight'], P0['flight_barred']], [P0['plain'], P0['down']]
G = {**plumage_of(name), 'on': [n for n in ('body', 'folded') if n in H], 'under': 0.05 * k}
bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{name}.blend')
def pattern(cell, t, u):
    """How light a feather of this kind is at `t` along and `u` (-1..1) across, against the middle of its kind."""
    a = sheet[(cell // 4 * 512 + np.clip((1 - t) * 511, 4, 507)).astype(int), (cell % 4 * 256 + np.clip((u + 1) * 127.5, 8, 247)).astype(int), 0]; return (a / 0.6) ** 2.2
def more(part):
    """Places for the body's own feathers, each with its length, lie and kind: closer than the tiles are."""
    V, F, N, C = H[part]; how, wide, gap = Q['plumage'][part]; L, D, cell, grows = how(V, N); D = np.broadcast_to(D, V.shape); tri, B = tuft.sow(V, F, N, grows / L ** 2, 90000, r); at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1); P, l = at(V), at(L); tree = cKDTree(P); keep = []; gone = ~grows[tri].all(1)
    for i in range(len(P)):
        if gone[i]: continue
        keep.append(i); gone[tree.query_ball_point(P[i], l[i] * G['close'])] = True
    i = np.array(keep); first = tri[i, 0]; n = unit(at(N)[i]); d = D[first]; d = d + np.cross(n, d) * r.normal(0, 0.09, len(i))[:, None]; d = unit(d - n * (d * n).sum(1)[:, None]); l = l[i] * r.uniform(0.85, 1.2, len(i)); return P[i], n, d, np.cross(n, d), l, l * wide * r.uniform(0.9, 1.15, len(i)), np.full(len(i), 0.05), np.where(r.random(len(i)) < 0.5, 1, -1), lin(at(C)[i]), cell[first], None
def barbs(part, P, N, D, X, L, W, up, flip, C, cell, own):
    """Grows them: `own`: these keep the colour they were given, and don't take it from the skin."""
    V_, _, N_, C_ = H[part]; tree = cKDTree(V_); out = []; n = len(P); tone = np.exp(r.normal(0, Q.get('vary', 0.1) * 0.9, n)); m = G['barbs']; seg = 5
    fly = np.isin(cell, FLY); f = np.repeat(np.arange(n), m * 2); side = np.tile([-1.0, 1.0], n * m); j = np.tile(np.repeat(np.arange(m), 2), n); F = fly[f]; loose = np.where(F, 0.12, np.where(cell[f] == P0['down'], 1.3, 1.0) * G['loose']); c = len(f)
    s0 = 0.04 + 0.88 * (j + r.uniform(0.1, 0.9, c)) / m; wide = lambda t: np.clip(t / 0.28, 0.2, 1) ** 0.5 * np.sqrt(np.clip(1 - np.clip((t - np.where(F, 0.75, 0.6)) / np.where(F, 0.27, 0.42), 0, 1) ** 2.2, 0.02, 1)); u1 = np.where(F, np.where(side > 0, 0.76, 0.46), 0.92)
    reach = wide(s0 + 0.35) * u1 * np.exp(r.normal(0, 0.22, c) * loose) * np.where(r.random(c) < 0.12 * loose, 0.55, 1); slant = np.where(F, 0.55, 0.62) + r.normal(0, 0.1, c) * loose; bend = np.where(F, 0.12, 0.55) + r.normal(0, 0.16, c) * loose; wav = r.normal(0, 0.05, c) * loose
    q = np.linspace(0, 1, seg + 1)[None]; a = reach[:, None] * q; t = np.minimum(s0[:, None] + slant[:, None] * a + bend[:, None] * a * a, 1.12); u = side[:, None] * (a + wav[:, None] * np.sin(q * 5))
    l, w = L[f][:, None], W[f][:, None]; X3 = P[f][:, None] + D[f][:, None] * (l * (t - 0.12))[..., None] + X[f][:, None] * (u * w / 2 * flip[f][:, None])[..., None]
    i = tree.query(X3.reshape(-1, 3), workers=-1)[1].reshape(c, seg + 1); U = N_[i]; X3 = X3 - U * ((X3 - V_[i]) * U).sum(-1)[..., None]
    # The tip of each stands over the root of the next, and its loose ends sink in among theirs.
    high = l * (np.maximum(up, 0.02)[f][:, None] * (0.25 + 0.75 * t) + 0.012 * r.uniform(-1, 1, c)[:, None]) + 0.05 * w * (1 - u * u) - l * 0.02 * loose[:, None] * q ** 3 + 0.0012 * k; high = np.maximum(high, 0.0003 * k); X3 = X3 + U * high[..., None]
    d = np.gradient(X3, axis=1); S = unit(np.cross(U, d)); wd = (L[f] * 0.88 / m * np.where(F, 1.5, 0.95) * r.uniform(0.75, 1.3, c))[:, None] * np.where(F[:, None], np.interp(q, [0, 0.9, 1], [1, 0.95, 0.5]), np.interp(q, [0, 0.45, 1], [1.1, 0.9, 0.16]))
    base = np.where(own[f][:, None], C[f], 0) if own is not None else 0; root = np.clip((q * 0 + 2), 0, seg).astype(int)[:, :1]; skin = lin(C_[np.take_along_axis(i, root, 1)[:, 0]]); col = np.where(own[f][:, None], base, skin) if own is not None else skin
    px = np.where(np.isin(cell[f], PLAIN)[:, None], 1.0, pattern(cell[f][:, None], np.clip(t, 0, 0.985), np.clip(u, -1, 1))) ** G['bold']; light = (tone[f] * np.exp(r.normal(0, 0.07, c)))[:, None] * px * np.interp(t, [0, 0.3, 1], [0.7, 0.92, 1.1]) * np.interp(q, [0, 0.12, 1], [0.86, 1, 1.04]); col = col[:, None] * light[..., None]
    K = 2 * (seg + 1); v = np.stack([X3 - S * wd[..., None] / 2, X3 + S * wd[..., None] / 2], 2).reshape(-1, 3); fs = np.arange(c)[:, None, None] * K + np.arange(seg)[None, :, None] * 2 + np.array([0, 1, 3, 2]); return v, fs.reshape(-1, 4), np.repeat(col.reshape(-1, 3), 2, 0), np.repeat(high.reshape(-1), 2), np.repeat(U.reshape(-1, 3), 2, 0)
def vanes(part, P, N, D, X, L, W, up, flip, C, cell, rows=26, cols=11):
    """A flight feather whole: its vane closed to the rim, with the pattern and the pale edge drawn on it."""
    V_, _, N_, _ = H[part]; tree = cKDTree(V_); n = len(P); t = np.linspace(0.05, 0.985, rows); edge = []
    for c in range(8): a = sheet[c // 4 * 512:(c // 4 + 1) * 512, c % 4 * 256:(c % 4 + 1) * 256, 3][((1 - t) * 511).astype(int)] > 0.55; edge.append([(q.argmax(), 255 - q[::-1].argmax()) if q.any() else (127, 129) for q in a])
    e = np.array(edge)[cell] / 127.5 - 1; u = e[..., :1] + (e[..., 1:] - e[..., :1]) * np.linspace(0.02, 0.98, cols); tt = np.broadcast_to(t[None, :, None], u.shape); X3 = P[:, None, None] + D[:, None, None] * (L[:, None, None] * (tt - 0.12))[..., None] + X[:, None, None] * (u * (W / 2 * flip)[:, None, None])[..., None]
    i = tree.query(X3.reshape(-1, 3), workers=-1)[1].reshape(u.shape); off = ((X3 - V_[i]) * N_[i]).sum(-1); U = np.broadcast_to(N[:, None, None], X3.shape); high = L[:, None, None] * up[:, None, None] * tt + 0.05 * W[:, None, None] * (1 - u * u) + 0.0012 * k; X3 = X3 + N_[i] * (np.maximum(high - off, 0))[..., None]; tone = np.exp(r.normal(0, Q.get('vary', 0.1), n))
    col = C[:, None, None] * (tone[:, None, None] * pattern(cell[:, None, None], tt, u) * np.interp(tt, [0, 0.35, 1], [0.6, 0.9, 1.05]))[..., None]; g_ = np.arange(rows * cols).reshape(rows, cols); q = np.stack([g_[:-1, :-1], g_[:-1, 1:], g_[1:, 1:], g_[1:, :-1]], -1).reshape(-1, 4)
    return X3.reshape(-1, 3), (np.arange(n)[:, None, None] * rows * cols + q).reshape(-1, 4), col.reshape(-1, 3), np.maximum(high, off).reshape(-1), np.array(U).reshape(-1, 3)
parts = []; G['of'] = []
for part in G['on']:
    P, N, D, X, L, W, up, sink, flip, C, cell, C1 = frames[part]; few = singles[part]; white = cell == P0['spotted']
    if part == 'body': q = more(part); parts.append(barbs(part, *q)); G['of'].append(part); tick(f'{len(q[0])} feathers on the {part}'); i = slice(few, None)
    else: i = slice(None)
    fly = np.isin(cell, FLY); own = white if part == 'body' else np.ones(len(P), bool); here = np.zeros(len(P), bool); here[i] = True; up = up + (0.02 if part == 'body' else 0); C = C / (1.5 * 0.62)
    if part == 'body' and G['whole']: w = np.isin(cell, [P0[q] for q in G['whole']]) & ~fly; C[w & ~own] = lin(H[part][3][cKDTree(H[part][0]).query(P[w & ~own])[1]]); fly = fly | w  # these hold together to their rims
    for which, how in ((here & fly, lambda q: vanes(part, *(a[q] for a in (P, N, D, X, L, W, up, flip, C, cell)))), (here & ~fly, lambda q: barbs(part, *(a[q] for a in (P, N, D, X, L, W, up, flip, C, cell, own))))):
        if which.any(): parts.append(how(which)); G['of'].append(part)
groom_bake.seen(name, G, parts, tick); groom_bake.finish(name, G); tick('done')
