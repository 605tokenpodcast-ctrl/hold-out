"""python beast1.py <bear|deer|wolf>: its dense sculpt, painted (beast_forms.py)."""
from where import WORK
from beast_forms import *; from forms import form_of; import pickle, sys, time
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
def whole(V, F, N):
    """Without the specks that float free of it."""
    _, of = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), False); big = np.bincount(of); F = F[big[of[F[:, 0]]] > big.max() * 0.04]; used, F = np.unique(F, return_inverse=True); return V[used], F.reshape(-1, 3), N[used]
def finer(f, lo, hi, h, how):
    """`dense`, but closer-grained where `how` says: for an axis, (place, times finer) along it. Worked out in stretched space and brought back."""
    P, U = [], []
    for a in range(3):
        x = np.linspace(lo[a], hi[a], 4001); k = np.interp(x, *zip(*how[a])) if a in how else np.ones(4001); P.append(x); U.append(lo[a] + np.r_[0, np.cumsum((k[1:] + k[:-1]) / 2 * np.diff(x))])
    back = lambda q: np.stack([np.interp(q[:, a], U[a], P[a]) for a in range(3)], 1); V, F, _ = dense(lambda q: f(back(q)), lo, [u[-1] for u in U], h); V = back(V); e = h * 0.45
    G = np.stack([ev(f, V + e * a) - ev(f, V - e * a) for a in np.eye(3)], 1); return V, F, G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
name = sys.argv[1]; T = form_of(name); k = T['scale']; fine = T.get('fine') or {a: list(zip(*q)) for a, q in enumerate(T.get('finer', ()))}; body = T['parts'][0][1]; t = time.time(); out = {}
for n, f, (lo, hi), h, col, *_ in T['parts']:
    V, F, N = whole(*(finer(f, lo, hi, h, fine) if fine else dense(f, lo, hi, h))) if n == 'body' else dense(f, lo, hi, h); C = col(V, N) if callable(col) else np.tile(rgb(col), (len(V), 1)); skin = n in ('body', 'ear', 'folded')
    if skin:                                                         # a box drawn too close cuts a hole in it, and you see right through
        e, many = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True)
        if (many == 1).any(): sys.exit(f'{name} {n}: its box cuts it open, about {V[e[many == 1]].reshape(-1, 3).mean(0).round(3).tolist()}')
    C = C * (0.4 + 0.6 * shade(body, V, N, ((0.03 * k, 0.3), (0.1 * k, 0.3), (0.28 * k, 0.3))) if skin else shade(f, V, N, ((0.01 * k, 0.3), (0.03 * k, 0.3))))[:, None]
    if n == 'body' and 'carve' in T:                                 # soft shade in the hollows between the muscles, a little light on what stands out
        s_ = np.cross(N, [0.31, 0.2, 0.93]); s_ /= np.linalg.norm(s_, axis=1)[:, None]; u_ = np.cross(N, s_)
        for r_, k_ in T['carve']: C = C * (1 + k_ * np.clip(sum(ev(body, V + q * r_) for q in (s_, -s_, u_, -u_)) / (4 * r_), -0.35, 0.12))[:, None]
    if n == 'body' and 'clumps' in T: k_, up_ = T['clumps'](V, N); C = np.clip(C * (1 + k_)[:, None], 0, 1); V = V + N * up_[:, None]        # the way the coat lies, in big soft clumps
    out[n] = (V, F, N, C); print(name, n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f'{WORK}/{name}_hi.pkl', 'wb'))
