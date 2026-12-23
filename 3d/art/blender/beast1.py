"""python beast1.py <bear|deer|wolf>: its dense sculpt, painted (beast_forms.py)."""
from where import WORK
from beast_forms import *; import pickle, sys, time
name = sys.argv[1]; T = FORM[name]; k = T['scale']; body = T['parts'][0][1]; t = time.time(); out = {}
for n, f, (lo, hi), h, col, *_ in T['parts']:
    V, F, N = dense(f, lo, hi, h); C = col(V, N) if callable(col) else np.tile(rgb(col), (len(V), 1)); skin = n in ('body', 'ear')
    C = C * (0.4 + 0.6 * shade(body, V, N, ((0.03 * k, 0.3), (0.1 * k, 0.3), (0.28 * k, 0.3))) if skin else shade(f, V, N, ((0.01 * k, 0.3), (0.03 * k, 0.3))))[:, None]
    out[n] = (V, F, N, C); print(name, n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f'{WORK}/{name}_hi.pkl', 'wb'))
