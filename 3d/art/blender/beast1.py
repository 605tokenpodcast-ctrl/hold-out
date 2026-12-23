"""python beast1.py <bear|deer|wolf>: its dense sculpt, painted (beast_forms.py)."""
from where import WORK
from beast_forms import *; from forms import form_of; import pickle, sys, time
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
def whole(V, F, N):
    """Without the specks that float free of it."""
    _, of = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2), False); big = np.bincount(of); F = F[big[of[F[:, 0]]] > big.max() * 0.04]; used, F = np.unique(F, return_inverse=True); return V[used], F.reshape(-1, 3), N[used]
name = sys.argv[1]; T = form_of(name); k = T['scale']; body = T['parts'][0][1]; t = time.time(); out = {}
for n, f, (lo, hi), h, col, *_ in T['parts']:
    V, F, N = whole(*dense(f, lo, hi, h)) if n == 'body' else dense(f, lo, hi, h); C = col(V, N) if callable(col) else np.tile(rgb(col), (len(V), 1)); skin = n in ('body', 'ear', 'folded')
    C = C * (0.4 + 0.6 * shade(body, V, N, ((0.03 * k, 0.3), (0.1 * k, 0.3), (0.28 * k, 0.3))) if skin else shade(f, V, N, ((0.01 * k, 0.3), (0.03 * k, 0.3))))[:, None]
    out[n] = (V, F, N, C); print(name, n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f'{WORK}/{name}_hi.pkl', 'wb'))
