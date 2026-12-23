from where import WORK
from moose_form import *; import pickle, time
t = time.time(); S = beasts.SPEC['moose']; out = {}
for n, f, box, h, col in (('body', body, ((-0.47, -0.02, -2.2), (0.47, 2.16, 1.16)), 0.0075, col_body), ('ear', earf, ((-0.36, 1.92, -1.45), (0.36, 2.22, -1.1)), 0.004, col_ear), ('antler', antler, ((-1.25, 1.85, -1.95), (1.25, 2.95, -0.6)), 0.0065, col_antler),
    ('eye', eyes(MH + A([0.0965, 0.022, -0.155]), 0.0255), ((-0.14, 1.89, -1.52), (0.14, 1.99, -1.43)), 0.0025, None), ('hoof', hooves(MF, MHN, 0.066), ((-0.28, -0.01, -0.74), (0.28, 0.12, 0.8)), 0.004, None)):
    V, F, N = dense(f, *box, h); C = col(V, N) if col else np.tile(rgb({'eye': '#0b0705', 'hoof': '#1d1714'}[n]), (len(V), 1)); C = C * (0.4 + 0.6 * shade(f if n != 'ear' else body, V, N, ((0.03, 0.3), (0.1, 0.3), (0.28, 0.3))) if n in ('body', 'ear') else shade(f, V, N, ((0.02, 0.3), (0.06, 0.3))))[:, None]
    out[n] = (V, F, N, C); print(n, len(F), round(time.time() - t, 1), flush=True)
pickle.dump(out, open(f'{WORK}/moose_hi.pkl', 'wb'))
