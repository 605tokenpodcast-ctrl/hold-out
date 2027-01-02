"""Takes the small even ripples out of the lean-to's tarp as the cloth simulation left it (a sheet held top and bottom buckles at the size of its own net, and looked like water), and puts in the few long folds a
real one has: pulled from its corners and its ties, dying away across the cloth. `pulled` in ../../../src/cloth.ts draws finer ones in the same places.    python 15_folds.py <tarp.json as 14_tarp.py made it> <out>"""
import sys, json; import numpy as np; from scipy.ndimage import gaussian_filter1d
d = json.load(open(sys.argv[1])); nx, ny = d['nx'], d['ny']; P = np.array(d['p'], float).reshape(ny + 1, nx + 1, 3) / 1000; W, L = d['wide'], d['long']; HALF = 1.4
foot = int(round(ny * .935)); top = P[0].mean(0); low = P[foot].mean(0); t = np.arange(ny + 1) / foot; flat = top + (low - top) * np.minimum(t, 1)[:, None]; n = np.cross([1, 0, 0], low - top); n /= np.linalg.norm(n); n = n if n[1] > 0 else -n
off = (P - flat[:, None]) @ n; body = off[:foot + 1]; lo = gaussian_filter1d(body, 3.2, axis=0, mode='nearest'); lo[0], lo[-1] = body[0], body[-1]; k = np.clip((np.minimum(np.arange(foot + 1), foot - np.arange(foot + 1)) - 2) / 3, 0, 1)[:, None]; lo = body * (1 - k) + lo * k       # (over the ridge pole and at its foot it's as it was)
along = gaussian_filter1d(P[:foot + 1] - off[:foot + 1, :, None] * n, 2.5, axis=0, mode='nearest'); base = (P - off[..., None] * n)[:foot + 1]; along = base * (1 - k[..., None]) + along * k[..., None]
u = np.arange(nx + 1) / nx * W; v = np.arange(ny + 1) / ny * L; U, V = np.meshgrid(u, v); fold = np.zeros_like(U)
for ax, ay, N, ph, s in ((0, 0, 5, .6, 1), (W, 0, 5, 1.9, 1), (0, L * .935, 5, .2, .8), (W, L * .935, 5, 2.6, .8), (W * .5, 0, 7, 1.1, .6)):
    dx, dy = U - ax, V - ay; r = np.hypot(dx, dy); th = np.arctan2(dy, dx); fold += s * np.exp(-r * .9) * np.clip(r / .25, 0, 1) * np.cos(th * N * 2 + ph + .5 * np.sin(r * 2.2))
# Between the poles it can go; on them it lies as it did.
x = (U - W / 2); bay = np.abs(np.sin((x + HALF) / (HALF / 2) * np.pi)); bay = np.where(np.abs(x) > HALF, np.clip((np.abs(x) - HALF) / .06, 0, 1) * .8, bay) ** .7; edge = np.clip((np.minimum(np.arange(ny + 1), np.maximum(0, foot - np.arange(ny + 1))) - 2) / 3, 0, 1)[:, None]
Q = P.copy(); Q[:foot + 1] = along + (lo + .030 * (fold * bay * edge)[:foot + 1])[..., None] * n
rough = lambda A: float(np.abs(np.diff(((A - flat[:, None]) @ n)[1:foot], 2, axis=0)).mean() * 1000)
print('ripple, mm from row to row: was', round(rough(P), 2), 'now', round(rough(Q), 2), '; moved at most', round(float(np.abs(Q - P).max()), 3), 'm'); d['p'] = np.round(Q * 1000).astype(int).ravel().tolist(); json.dump(d, open(sys.argv[2], 'w'), separators=(',', ':'))
