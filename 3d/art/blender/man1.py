"""Dense sculpts of everything the survivor wears, each with its colour and shade."""
from where import WORK
from man_form import *; import pickle, time, sys
from scipy.sparse import coo_matrix
t0 = time.time(); out = {}
def ao(V, N, C, own, rs=((0.006, 0.3), (0.02, 0.32), (0.06, 0.3), (0.13, 0.2)), lo=0.3):
    return C * np.clip(shade(own, V, N, rs), lo, 1)[:, None]
def every(p): return f.everything(p, 1)
def flat(h): return lambda p, n: np.tile(rgb(h), (len(p), 1)) * (1 + 0.1 * smooth_noise(p, 12) + 0.06 * noise(p, 60))[:, None]
def leather(p, n): c = flat('#4a3121')(p, n); w = smooth_noise(p, 26, 4); c = lay(c, '#7a5638', step(0.12, 0.5, w) * 0.5 + 0.55 * step(0.1, 0.02, p[:, 1]) * step(-0.12, -0.2, p[:, 2])); return lay(c, '#2a1b12', step(0.075, 0.03, p[:, 1]) * 0.55)
def canvas(p, n): c = flat('#6e5d3d')(p, n); return lay(c, '#4a3d28', step(0.0, 0.5, smooth_noise(p, 9, 2)) * 0.4 + step(1.08, 1.0, p[:, 1]) * 0.5)
P = {q[0]: q for q in PARTS}
jobs = [('face', face2, (A([-0.105, -0.13, -0.13]) + [0, HY, 0], A([0.105, 0.24, 0.125]) + [0, HY, 0]), 0.0016, col_face), ('hat', hat2, None, 0.0018, flat('#34475a')), ('band', band2, None, 0.0017, flat('#2b3b4c')), ('hood', hood, None, 0.004, flat('#7c2f25')), ('boot', boot2, None, 0.0028, leather), ('sole', sole, None, 0.003, flat('#1c1815')), ('sock', sock, None, 0.003, flat('#7b705d')), ('laces', laces, None, 0.0019, flat('#b59c6c')),
        ('glove', glove, None, 0.0026, lambda p, n: lay(flat('#43321f')(p, n), '#6d5537', step(0.1, 0.5, smooth_noise(p, 30)) * 0.5)), ('headlamp', headlamp, None, 0.0021, flat('#26221d')), ('harness', harness, None, 0.0028, lambda p, n: flat('#3a3020')(p, n)), ('buckles', buckles, None, 0.0022, flat('#8b867a')), ('pack', pack2, None, 0.0034, canvas), ('lid', lid, None, 0.0036, lambda p, n: canvas(p, n) * 0.78), ('packstraps', pack_straps, None, 0.0028, flat('#2f2619')), ('bedroll', bedroll2, None, 0.0034, flat('#43553a')), ('lens', lens, None, 0.0014, flat('#f2f6fa'))]
half = int(sys.argv[1]) if len(sys.argv) > 1 else None
def cloth(name, h_, col, detail):
    V, F, R0 = pickle.load(open(f'{WORK}/{name}_cloth.pkl', 'rb')); own = f.coat if name == 'coat' else f.trousers
    def adj(n, F): e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); m = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); m.data[:] = 1; return m, np.asarray(m.sum(1))
    m, dg = adj(len(V), F)
    for _ in range(3): V = V * 0.45 + (m @ V) / dg * 0.55
    for _ in range(2):                                                                                       # split every triangle in four
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); n = len(V); k = len(F); a, b_, c = inv[:k] + n, inv[k:2 * k] + n, inv[2 * k:] + n
        V = np.concatenate([V, V[u].mean(1)]); R0 = np.concatenate([R0, R0[u].mean(1)]); F = np.concatenate([np.stack(q, 1) for q in ((F[:, 0], a, c), (a, F[:, 1], b_), (c, b_, F[:, 2]), (a, b_, c))]); m, dg = adj(len(V), F); V = V * 0.5 + (m @ V) / dg * 0.5
    def normals(V):
        t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); N = np.zeros_like(V)
        for c in range(3): np.add.at(N, F[:, c], fn)
        return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    if name == 'trousers': F = F[V[F][:, :, 1].max(1) < 0.87]; u, F = np.unique(F, return_inverse=True); V, R0, F = V[u], R0[u], F.reshape(-1, 3); m, dg = adj(len(V), F)
    N = normals(V)
    if (dot(N, V - [0, 1.1, 0]) * (np.abs(V[:, 0]) < 0.15)).mean() < 0: F = F[:, ::-1]; N = -N
    if name == 'coat':                                                                                        # pressed flat under the straps and the belt
        hd = f.harness(V); k = step(0.016, 0.002, hd); sd = own(V, False); V = V - N * (np.maximum(0, sd + 0.003) * k)[:, None]
    lift, C = detail(R0, V, N); V = V + N * lift[:, None]; N = normals(V); C = ao(V, N, C, every, ((0.02, 0.25), (0.06, 0.25), (0.13, 0.25)), 0.4)
    # folds in shade: hollows darker than ridges
    s = V.copy()
    for _ in range(14): s = s * 0.3 + (m @ s) / dg * 0.7
    C = C * np.clip(1 + dot(V - s, N) * 75, 0.5, 1.14)[:, None]; return V, F, N, np.clip(C, 0, 1)
def coat_detail(p, v, n):
    x, y, z = p.T; fr = step(0.01, -0.03, z); mid = np.abs(x - 0.006); l = np.zeros(len(p)); c = np.tile(rgb('#8d3226'), (len(p), 1)); c = c * (1 + 0.08 * smooth_noise(p, 7) + 0.07 * noise(p, 120))[:, None]
    fl = step(0.034, 0.030, mid) * fr; l += 0.005 * fl; dash = 0.35 + 0.65 * (np.sin((x + y) * 900) > -0.2); st = bump(mid, 0.0265, 0.0011) * fr; l -= 0.0018 * st * dash
    for yy in (0.82, 0.93, 1.13, 1.2, 1.32, 1.4): r = np.hypot(x - 0.006, y - yy); l += fr * 0.0025 * step(0.0085, 0.0065, r); c = lay(c, '#4a3a2a', fr * step(0.0082, 0.007, r))
    for s in (-1, 1):
        for cx, cy, hw, hh in ((0.107, 0.86, 0.056, 0.062), (0.1, 1.31, 0.038, 0.034)):
            u, w = np.abs(x - s * cx) - hw, y - cy; b_ = np.maximum(u, np.abs(w) - hh); lb = np.maximum(u - 0.003, np.abs(w - hh + 0.012) - 0.019); l += fr * (0.0045 * step(0.0025, -0.0025, b_) + 0.004 * step(0.002, -0.002, lb)) - 0.0014 * fr * dash * (bump(b_, -0.006, 0.0011) + bump(lb, -0.005, 0.0011)); c = lay(c, '#3a140f', fr * bump(lb, 0.0022, 0.0018) * (w < hh) * 0.7)
            r = np.hypot(x - s * cx, w - hh + 0.02); l += fr * 0.002 * step(0.0075, 0.0055, r); c = lay(c, '#4a3a2a', fr * step(0.0072, 0.006, r))
    l -= 0.0022 * bump(y, 0.775, 0.0014) * dash * (np.abs(x) < 0.26); body_ = np.abs(x) < 0.17; l += 0.0022 * step(1.392, 1.386, y) * 0 - 0.002 * bump(y, 1.372, 0.0016) * body_ * dash
    for q in (L, R): t = along(p, q['el'], q['f']); g_ = np.abs(x) > 0.25; l += g_ * 0.0035 * step(FORE - 0.07, FORE - 0.066, t); l -= g_ * 0.0016 * bump(t, FORE - 0.062, 0.0012) * dash; c = lay(c, '#6b241b', g_ * step(FORE - 0.07, FORE - 0.066, t) * 0.8)
    c = lay(c, '#5c3324', (step(0.8, 0.755, y) * 0.5 + step(0.25, 0.6, smooth_noise(p, 5, 9)) * 0.25) * (np.abs(x) < 0.27)); return l, c
def trouser_detail(p, v, n):
    x, y, z = p.T; c = np.tile(rgb('#454b4d'), (len(p), 1)) * (1 + 0.1 * smooth_noise(p, 8) + 0.1 * np.sin((y * 1.2 + x + z) * 1700) * 0.6)[:, None]; l = np.zeros(len(p)); s = np.sign(x)
    side_ = np.abs(z) * 0 + bump(z, 0.004, 0.0022) * (np.abs(x) > 0.12); l -= 0.0022 * side_
    k = np.maximum(np.abs(y - 0.51) - 0.082, np.abs(np.abs(x) - 0.104) - 0.05) ; fr = step(0.0, -0.02, z); l += 0.003 * fr * step(0.002, -0.002, k) - 0.0014 * fr * bump(k, -0.006, 0.0012) * (np.sin((x + y) * 900) > -0.2); c = lay(c, '#565a55', fr * step(0.001, -0.001, k) * 0.55); return l, lay(c, '#5c5340', step(0.5, 0.36, y) * 0.45 + fr * bump(y, 0.52, 0.05) * 0.25)
if half in (None, 0): out['coat'] = cloth('coat', 0, None, coat_detail); out['trousers'] = cloth('trousers', 0, None, trouser_detail); print('cloth', round(time.time() - t0, 1), flush=True)
for j, (n, fn, box, h, col) in enumerate(jobs):
    if half is not None and (j % 3 != half): continue
    lo, hi = box or P[n][3]; V, F, N = dense(fn, lo, hi, h, 5); C = col(V, N); C = ao(V, N, C, every) if n not in ('face', 'lens') else ao(V, N, C, fn if n == 'face' else every, ((0.004, 0.25), (0.012, 0.25), (0.03, 0.2)), 0.45) if n == 'face' else C; out[n] = (V, F, N, np.clip(C, 0, 1)); print(n, len(F), round(time.time() - t0, 1), flush=True)
pickle.dump(out, open(f'{WORK}/man_hi{half if half is not None else ""}.pkl', 'wb'))
