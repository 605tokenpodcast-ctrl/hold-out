from where import WORK
from moose_form import *; import pickle, time
def finer(f, lo, hi, h, how):
    """As in beast1.py: `dense`, closer-grained where `how` says, for each axis (place, times finer)."""
    P, U = [], []
    for a in range(3):
        x = np.linspace(lo[a], hi[a], 4001); k = np.interp(x, *zip(*how[a])); P.append(x); U.append(lo[a] + np.r_[0, np.cumsum((k[1:] + k[:-1]) / 2 * np.diff(x))])
    back = lambda q: np.stack([np.interp(q[:, a], U[a], P[a]) for a in range(3)], 1); V, F, _ = dense(lambda q: f(back(q)), lo, [u[-1] for u in U], h); V = back(V); e = h * 0.45
    G = np.stack([ev(f, V + e * a) - ev(f, V - e * a) for a in np.eye(3)], 1); return V, F, G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
FINE = [[(-0.47, 1), (-0.17, 1), (-0.13, 1.8), (0.13, 1.8), (0.17, 1), (0.47, 1)], [(-0.02, 1), (1.4, 1), (1.5, 1.7), (2.0, 1.7), (2.16, 1)], [(-2.2, 1.9), (-1.45, 1.9), (-1.3, 1), (1.16, 1)]]
t = time.time(); S = beasts.SPEC['moose']; out = {}
for n, f, box, h, col in (('body', body, ((-0.47, -0.02, -2.2), (0.47, 2.16, 1.16)), 0.0085, col_body), ('ear', earf, ((-0.36, 1.92, -1.45), (0.36, 2.22, -1.1)), 0.004, col_ear), ('antler', antler, ((-1.25, 1.85, -1.95), (1.25, 2.95, -0.6)), 0.0065, col_antler),
    ('eye', eyes(MH + A([0.0965, 0.022, -0.155]), 0.0255), ((-0.14, 1.89, -1.52), (0.14, 1.99, -1.43)), 0.0025, None), ('hoof', hooves(MF, MHN, 0.066), ((-0.28, -0.01, -0.74), (0.28, 0.12, 0.8)), 0.004, None)):
    V, F, N = finer(f, *box, h, FINE) if n == 'body' else dense(f, *box, h); C = col(V, N) if col else np.tile(rgb({'eye': '#0b0705', 'hoof': '#1d1714'}[n]), (len(V), 1)); C = C * (0.4 + 0.6 * shade(f if n != 'ear' else body, V, N, ((0.03, 0.3), (0.1, 0.3), (0.28, 0.3))) if n in ('body', 'ear') else shade(f, V, N, ((0.02, 0.3), (0.06, 0.3))))[:, None]
    out[n] = (V, F, N, C); print(n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f'{WORK}/moose_hi.pkl', 'wb'))
