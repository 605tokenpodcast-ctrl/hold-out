"""Camp fire smoke worked out as real gas: warm air going up from the coals, drawing in the cool air round it and curling as it goes.
Needs numpy, scipy and numba; about ten minutes on four cores. The game's smoke is

    python smoke.py 88 36 smoke.npz
    python smokefilm.py smoke.npz ../../src/art/smoke.webp

Kept is how much smoke lies along each line of sight from the front, and how fast it rises at each height."""
import numpy as np, sys, time; from numba import njit, prange; from scipy import fft; from scipy.ndimage import zoom, gaussian_filter
n = int(sys.argv[1]); keep = float(sys.argv[2]); out = sys.argv[3]; P = dict(buoy=3.4, conf=0.2, air=0.16, nu=0.10, bed=0.17, seed=5, workers=3); P.update(eval('dict(%s)' % (sys.argv[4] if len(sys.argv) > 4 else '')))
W, HIGH = 3.6, 6.8; dx = W / n; nx = ny = n; nz = int(HIGH / dx) // 8 * 8; fps = 24; dt = 1 / fps; print('grid', nx, ny, nz, flush=True)


@njit(parallel=True, fastmath=True)
def adv(q, u, v, w, k, o, lo, hi):
    X, Y, Z = q.shape
    for i in prange(X):
        for j in range(Y):
            for l in range(Z):
                x = min(max(i - u[i, j, l] * k, 0), X - 1.001); y = min(max(j - v[i, j, l] * k, 0), Y - 1.001); z = min(max(l - w[i, j, l] * k, 0), Z - 1.001)
                a = int(x); b = int(y); c = int(z); x -= a; y -= b; z -= c; m = 9e9; M = -9e9; s = 0.
                for da in range(2):
                    for db in range(2):
                        for dc in range(2):
                            t = q[a + da, b + db, c + dc]; s += t * (x if da else 1 - x) * (y if db else 1 - y) * (z if dc else 1 - z); m = min(m, t); M = max(M, t)
                o[i, j, l] = s; lo[i, j, l] = m; hi[i, j, l] = M


@njit(parallel=True, fastmath=True)
def fix(q, f, bk, lo, hi, o):
    X, Y, Z = q.shape
    for i in prange(X):
        for j in range(Y):
            for l in range(Z): o[i, j, l] = min(max(f[i, j, l] + 0.5 * (q[i, j, l] - bk[i, j, l]), lo[i, j, l]), hi[i, j, l])


z3 = lambda: np.zeros((nx, ny, nz), np.float32)
A, B, L, Hh, L2, H2 = [z3() for _ in range(6)]
def carry(q, u, v, w):
    k = np.float32(dt / dx); adv(q, u, v, w, k, A, L, Hh); adv(A, u, v, w, -k, B, L2, H2); o = np.empty_like(q); fix(q, A, B, L, Hh, o); return o
# Pressure on a grid with open sides and top: sines across, and up a cosine that starts at the ground (as in gas.py).
kx = np.arange(1, nx + 1) * np.pi / (nx + 1); lx = (2 * np.cos(kx) - 2)[:, None, None]; kz = (np.arange(nz) + 0.5) * np.pi / nz; lz = (2 * np.cos(kz) - 2)[None, None, :]; lam = (lx + lx.transpose(1, 0, 2) + lz).astype(np.float32); J = P['workers']
def solve(d): t = fft.dstn(d, type=1, axes=(0, 1), workers=J); t = fft.dct(t, type=4, axis=2, workers=J); t /= lam; t = fft.idct(t, type=4, axis=2, workers=J); return fft.idstn(t, type=1, axes=(0, 1), workers=J).astype(np.float32)
g = lambda q, a: np.gradient(q, axis=a).astype(np.float32)
x, y, z = np.meshgrid((np.arange(nx) + .5) * dx - W / 2, (np.arange(ny) + .5) * dx - W / 2, (np.arange(nz) + .5) * dx, indexing='ij')
S = (np.clip((P['bed'] - np.hypot(x, y)) / (1.5 * dx) + 0.5, 0, 1) * np.clip(1 - z / (2.5 * dx), 0, 1)).astype(np.float32); r = np.random.default_rng(P['seed'])
BED = gaussian_filter(r.normal(size=(8, 8, 256)), (0.7, 0.7, 1.4), mode='wrap'); BED /= BED.std()
def gust(t): q = (t * 4.) % 255; a = int(q); f = q - a; return zoom(BED[:, :, a] * (1 - f) + BED[:, :, a + 1] * f, (nx / 8, ny / 8), order=1)[:nx, :ny, None]
AIR = [(lambda q: (q - q.mean((0, 1), keepdims=True)) / q.std())(gaussian_filter(r.normal(size=(6, 6, 18, 64)), (0.7, 0.7, 0.7, 1.4), mode='wrap')) for _ in range(2)]
def air(c, t): q = (t * 1.6) % 63; a = int(q); f = q - a; return zoom(AIR[c][..., a] * (1 - f) + AIR[c][..., a + 1] * f, (nx / 6, ny / 6, nz / 18), order=1)[:nx, :ny, :nz].astype(np.float32)
u, v, w, T = [z3() for _ in range(4)]; F = []; rise = np.zeros(nz); much = np.zeros(nz); t0 = time.time(); warm = int(12 * fps); keep = int(keep * fps)
# Still air all round: smoke that gets to the edge of the box is gone, and air that isn't smoke soon comes to rest, or the whole box would start to turn.
off = np.minimum(np.arange(nx), np.arange(nx)[::-1]); edge = (np.clip(np.minimum(off[:, None], off[None, :]) / 6, 0, 1)[:, :, None] * np.clip((nz - 1 - np.arange(nz)) / 24, 0, 1)[None, None, :]).astype(np.float32); rim = 1 - (1 - edge) * dt * 12
for f in range(warm + keep):
    t = f * dt; T = np.maximum(T, S * np.clip(0.9 + 0.22 * gust(t), 0.55, 1.3)).astype(np.float32)  # as warm as the coals, just over them
    T = T * rim; w = w + dt * P['buoy'] * T; E = dt * 1.6 * np.exp(-T * 40)
    u = (u + E * (P['air'] * air(0, t) - u)) * rim; v = (v + E * (P['air'] * air(1, t) - v)) * rim; w = (w - E * w) * rim
    ox = g(w, 1) - g(v, 2); oy = g(u, 2) - g(w, 0); oz = g(v, 0) - g(u, 1); m = np.sqrt(ox * ox + oy * oy + oz * oz); a, b, c = g(m, 0), g(m, 1), g(m, 2); l = np.sqrt(a * a + b * b + c * c) + 1e-5; a /= l; b /= l; c /= l
    k = P['conf'] * dt / dx * np.minimum(1, T * 14 + 0.03); u = u + k * (b * oz - c * oy); v = v + k * (c * ox - a * oz); w = w + k * (a * oy - b * ox)
    def soft(q, nu=P['nu']): e = np.pad(q, 1, mode='edge'); return q + nu * ((e[2:, 1:-1, 1:-1] + e[:-2, 1:-1, 1:-1] + e[1:-1, 2:, 1:-1] + e[1:-1, :-2, 1:-1] + e[1:-1, 1:-1, 2:] + e[1:-1, 1:-1, :-2]) / 6 - q)
    u, v, w = soft(u).astype(np.float32), soft(v).astype(np.float32), soft(w).astype(np.float32)
    d = (u + v + w).copy(); d[1:] -= u[:-1]; d[:, 1:] -= v[:, :-1]; d[:, :, 1:] -= w[:, :, :-1]
    p = solve(d); u[:-1] -= p[1:] - p[:-1]; u[-1] += p[-1]; v[:, :-1] -= p[:, 1:] - p[:, :-1]; v[:, -1] += p[:, -1]; w[:, :, :-1] -= p[:, :, 1:] - p[:, :, :-1]; w[:, :, -1] += 2 * p[:, :, -1]
    U, V, Q = u.copy(), v.copy(), w.copy(); U[1:] += u[:-1]; V[:, 1:] += v[:, :-1]; Q[:, :, 1:] += w[:, :, :-1]; U *= .5; V *= .5; Q *= .5
    u, v, w, T = [carry(h.astype(np.float32), U, V, Q) for h in (u, v, w, T)]
    if f >= warm: F.append((T.sum(1) * dx).astype(np.float16)); rise += (T * T * w).sum((0, 1)); much += (T * T).sum((0, 1))
    if f % 24 == 0: print(round(t, 1), 's  T top', round(float(T[:, :, -20:].max()), 3), 'w', round(float(w.max()), 2), 'took', round(time.time() - t0), flush=True)
np.savez(out, film=np.stack(F).transpose(0, 2, 1), rise=rise / np.maximum(much, 1e-9), dx=dx, fps=fps); print(np.stack(F).shape)
