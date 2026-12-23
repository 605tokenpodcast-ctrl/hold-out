"""Solids to a dense sculpt, quickly: only the blocks near the surface are worked out finely."""
import where
import numpy as np
from skimage.measure import marching_cubes
from concurrent.futures import ThreadPoolExecutor
def ev(f, P): 
    with ThreadPoolExecutor(4) as ex: return np.concatenate(list(ex.map(f, np.array_split(P, max(1, len(P) // 60000)))))
def dense(f, lo, hi, h, k=6, reach=2.2):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); H = h * k; m = np.ceil((hi - lo) / H).astype(int) + 1
    C = np.stack(np.meshgrid(*[lo[i] + (np.arange(m[i]) + 0.5) * H for i in range(3)], indexing='ij'), -1).reshape(-1, 3); d = ev(f, C)
    n = m * k + 1; D = np.repeat(np.repeat(np.repeat(d.reshape(m), k, 0), k, 1), k, 2); D = np.pad(D, ((0, 1),) * 3, mode='edge').astype(np.float32)
    near = np.nonzero(np.abs(d) < H * reach)[0]; o = np.stack(np.meshgrid(*[np.arange(k + 1)] * 3, indexing='ij'), -1).reshape(-1, 3); ijk = np.stack(np.unravel_index(near, m), 1) * k
    for part in np.array_split(ijk, max(1, len(ijk) // 6000)):
        q = (part[:, None] + o[None]).reshape(-1, 3); D[q[:, 0], q[:, 1], q[:, 2]] = ev(f, lo + q * h)
    V, F, N, _ = marching_cubes(D, 0.0, spacing=(h,) * 3, gradient_direction='ascent'); V = V + lo; e = h * 0.7
    G = np.stack([ev(f, V + e * a) - ev(f, V - e * a) for a in np.eye(3)], 1); N = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)
    t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    if ((fn * N[F].mean(1)).sum(1) < 0).mean() > 0.5: F = F[:, ::-1]
    return V, F, N
def shade(f, V, N, reaches):
    ao = np.ones(len(V))
    for r, k in reaches: ao *= 1 - k * np.clip(1 - ev(f, V + N * r) / r, 0, 1)
    return ao
