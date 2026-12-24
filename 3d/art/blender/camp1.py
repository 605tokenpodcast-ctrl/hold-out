"""python camp1.py [names...]: dense sculpts of the camp's things, painted (camp_forms.py)."""
from where import WORK
from camp_forms import *; import pickle, sys, time; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
t = time.time(); photos = {}; f = f'{WORK}/camp_hi.pkl'; import os
out = pickle.load(open(f, 'rb')) if sys.argv[1:] and os.path.exists(f) else {}
for n in sys.argv[1:] or PARTS:
    fn, lo, hi, h, col, _, _, _, reach, under = PARTS[n]; V, F, N = dense(fn, lo, hi, h)
    if under is not None: F = F[(V[F][:, :, 1] > under).any(1)]
    e = np.concatenate([F[:, :2], F[:, 1:]]); _, own = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2), directed=False); own = own[F[:, 0]]; F = F[np.bincount(own)[own] > len(F) * 0.004]  # chips cut loose
    used = np.unique(F); at = np.full(len(V), -1); at[used] = np.arange(len(used)); V, N, F = V[used], N[used], at[F]
    if n in PHOTO: photos[n] = PHOTO[n][2](V)
    out[n] = (V, F, N, np.clip(col(V, N), 0, 1) * (0.35 + 0.65 * shade(fn, V, N, [(r, 0.34) for r in reach]))[:, None]); print(n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f, 'wb'))
g_ = f'{WORK}/camp_photo.pkl'; pickle.dump((pickle.load(open(g_, 'rb')) if os.path.exists(g_) else {}) | photos, open(g_, 'wb'))
