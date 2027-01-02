"""Bare twig-ends on flora.py's picture, drawn over the ones flora.py modelled: the dwarf birch's (its square 10), which was a few thick rods and read as seaweed once the leaves were down, and the
birch's (squares 2 and 3: with its last leaves, which stay the modelled ones, and bare), whose thick hooked ends made a grey fleece of every birch in winter. Here each twig forks and forks again into ends a millimetre or two thick, bent up to the light, with buds and a few dead leaves that held on. Needs no Blender. Run after flora.py and before pictures.py:

    WORK=<folder with tex/> python twigs.py"""
import os; import numpy as np; from PIL import Image
WORK = os.environ.get('WORK', '/tmp/hold-out-art'); C, K = 512, 4; N = C * K; rng = np.random.default_rng(23); U = lambda a, b: rng.uniform(a, b)
col, nor, cov, deep = np.zeros((N, N, 3), np.float32), np.zeros((N, N, 3), np.float32), np.zeros((N, N), bool), np.full((N, N), -9.0, np.float32)
BARK = np.array([92, 66, 51.0])


def lay(pts, w, z, tone):
    """A round twig along `pts` (0..1, y down), as wide as `w` says at each of them; `z` is how near it is."""
    for i in range(len(pts) - 1):
        a, b, wa, wb = pts[i] * N, pts[i + 1] * N, w[i] * N / 2, w[i + 1] * N / 2; m = max(wa, wb) + 2; x0, y0 = np.maximum(np.floor(np.minimum(a, b) - m), 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(a, b) + m), N).astype(int)
        if x1 <= x0 or y1 <= y0: continue
        Y, X = np.mgrid[y0:y1, x0:x1]; d = b - a; L = max(np.hypot(*d), 1e-3); d = d / L; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / L, 0, 1); ox, oy = X - a[0] - t * L * d[0], Y - a[1] - t * L * d[1]; r = wa + (wb - wa) * t; q = np.hypot(ox, oy) / r
        h = np.sqrt(np.clip(1 - q * q, 0, 1)); on = (q < 1) & (z + 0.01 * h > deep[y0:y1, x0:x1]); nx, ny = ox / r, -oy / r; s = np.s_[y0:y1, x0:x1]
        grain = 1 + 0.06 * np.sin(Y / K * 0.83 + 2 * np.sin(X / K * 0.4)) * (r > 2 * K); light = tone * grain * (0.72 + 0.22 * h + 0.16 * ny - 0.06 * nx); deep[s][on] = (z + 0.01 * h)[on]; cov[s][on] = True
        col[s][on] = (BARK * light[..., None])[on]; nor[s][on] = np.stack([nx, ny, h + 0.25], -1)[on]


def leaf(p, way, l, z):
    """A dead leaf, small and curled."""
    d = np.array([np.cos(way), np.sin(way)]); Y, X = np.mgrid[0:N, 0:N][:, max(int((p[1] - l) * N), 0):int((p[1] + l) * N), max(int((p[0] - l) * N), 0):int((p[0] + l) * N)]; x, y = X / N - p[0], Y / N - p[1]; f, g = (x * d[0] + y * d[1]) / l, (-x * d[1] + y * d[0]) / l
    wide = 0.30 * np.sqrt(np.clip(np.sin(np.clip(f, 0, 1) * np.pi), 0, 1)) * (1 + 0.10 * np.sin(f * 37 + 3 * g)); on = (np.abs(g) < wide) & (f > 0) & (f < 1); s = np.s_[Y[0, 0]:Y[-1, 0] + 1, X[0, 0]:X[0, -1] + 1]; k = 0.8 + 0.5 * np.abs(g) / 0.34 - 0.12 * (np.abs(g) < 0.03)
    col[s][on] = (np.array([112, 62, 30.0]) * U(0.8, 1.15) * k[..., None])[on]; nor[s][on] = np.stack([g * 1.6, 0 * g + 0.2, 0 * g + 0.8], -1)[on]; cov[s][on] = True; deep[s][on] = z


def grow(p, way, l, w, n, z, lit=1.0):
    """A twig from `p` along `way` (0: straight up), its own side twigs on it, `n` times more."""
    m = 7; pts = [np.array(p)]; a = way; bend = U(-0.10, 0.10)
    for i in range(m): a += bend + U(-0.10, 0.10) - 0.05 * a; pts.append(pts[-1] + np.array([np.sin(a), -np.cos(a)]) * l / m)
    ws = [w * (1 - 0.5 * i / m) for i in range(m + 1)]; tone = lit * U(0.85, 1.15)
    lay(pts, ws, z, tone)
    if n == 0:
        for k in (3, 5, 7): q = pts[k]; o = np.array([np.sin(a + (0.6 if k % 2 else -0.6)), -np.cos(a + 0.6)]) * 0.004; lay([q, q + o * (1.6 if k < 7 else 2.2)], [0.0048, 0.0022], z + 0.002, tone * 0.85)      # buds
        if U(0, 1) < 0.10: leaf(pts[-1], U(0.6, 2.5), U(0.030, 0.045), z + 0.02)
        return
    count = 7 if n == 2 else 5; side = 1 if U(0, 1) < 0.5 else -1
    for i in range(count):
        k = (i + 0.9) / (count + 0.35) * m; j = int(k); q = pts[j] + (pts[min(j + 1, m)] - pts[j]) * (k - j); side = -side if U(0, 1) < 0.9 else side; f = i / count
        grow(q, a * 0.55 + way * 0.45 + side * U(0.5, 0.95), l * (0.60 - 0.30 * f) * U(0.8, 1.2), max(ws[j] * 0.62, 0.0052), n - 1, z + U(-0.3, 0.3), lit)


def whip(p, way, l, w, n, z):
    """A birch's twig: long and thin and nearly straight, hanging a little toward its tip, with side twigs on alternate sides that leave it narrowly."""
    m = 8; pts = [np.array(p)]; a = way; bend = U(-0.03, 0.03)
    for i in range(m): a += bend + U(-0.06, 0.06) + (0.035 * np.sign(a) * i / m if abs(a) > 0.25 else 0); pts.append(pts[-1] + np.array([np.sin(a), -np.cos(a)]) * l / m)
    ws = [max(w * (1 - 0.66 * i / m), 0.0038) for i in range(m + 1)]; lay(pts, ws, z, U(0.8, 1.2))
    for k in range(2, m + 1, 2): o = np.array([np.sin(a + (0.7 if k % 4 else -0.7)), -np.cos(a + 0.5)]) * 0.005; lay([pts[k], pts[k] + o], [0.0042, 0.0022], z + 0.002, 0.8)
    if n == 0: return
    count = {3: 11, 2: 7, 1: 4}[n]; side = 1 if U(0, 1) < 0.5 else -1
    for i in range(count):
        f = (i + 0.9 + U(-0.2, 0.2)) / (count + 0.5); k = f * m; j = int(k); q = pts[j] + (pts[min(j + 1, m)] - pts[j]) * (k - j); side = -side if U(0, 1) < 0.9 else side
        whip(q, a * 0.4 + way * 0.6 + side * U(0.42, 0.78), l * (0.62 - 0.34 * f) * U(0.75, 1.2) * (0.8 if n == 3 and f < 0.2 else 1), max(ws[j] * 0.55, 0.0044), n - 1, z + U(-0.3, 0.3))


from scipy.ndimage import binary_closing, distance_transform_edt


def done(square, kept=None):
    """Onto its square of the picture. `kept`: which of what was there stays, in front (the last leaves). The colour and the slope run on past the edges, so that smaller copies take nothing in from outside."""
    j = distance_transform_edt(~cov, return_distances=False, return_indices=True); full = lambda a: a[j[0], j[1]]; small = lambda a: a.reshape(C, K, C, K, -1).mean((1, 3)); own = small(cov[..., None].astype(np.float32)); rgb = np.where(own > 0.02, small(col * cov[..., None]) / np.maximum(own, 0.02), small(full(col)))
    n = small(nor * cov[..., None]) / np.maximum(own, 0.02); n = np.where(own > 0.02, n, small(full(nor))); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4); A = np.clip(own * 255, 0, 255); y, x = square // 4 * C, square % 4 * C; stay = None
    for name, cell in (('col', np.concatenate([rgb, A], -1)), ('nor', n * 127.5 + 127.5)):
        f = f'{WORK}/tex/flora_{name}.png'; im = np.asarray(Image.open(f)).copy(); assert im.shape[0] == 4 * C; at = np.s_[y:y + C, x:x + C, :cell.shape[-1]]
        if kept is not None:
            if stay is None: stay = kept(im[at].astype(np.float32))[..., None]
            cell = np.where(stay, im[at], cell)
        im[at] = np.clip(cell, 0, 255).astype(np.uint8); Image.fromarray(im).save(f)
    print(square, 'covered', own.mean().round(3), 'of it solid', (own > 0.5).mean().round(3)); col[:] = 0; nor[:] = 0; cov[:] = False; deep[:] = -9


foot = np.array([0.503, 1.0]); spine = [foot, np.array([0.504, 0.93]), np.array([0.515, 0.84]), np.array([0.545, 0.72]), np.array([0.575, 0.58]), np.array([0.60, 0.44]), np.array([0.612, 0.30]), np.array([0.622, 0.20])]; lay(spine, [0.034, 0.032, 0.026, 0.022, 0.018, 0.014, 0.011, 0.007], 0, 0.95)
for i, (k, side, l) in enumerate([(1.55, -1, 0.36), (2.1, 1, 0.31), (2.7, -1, 0.40), (3.2, 1, 0.31), (3.7, -1, 0.34), (4.3, 1, 0.29), (4.8, -1, 0.30), (5.3, 1, 0.26), (5.8, -1, 0.22), (6.3, 1, 0.17)]):
    j = int(k); q = spine[j] + (spine[j + 1] - spine[j]) * (k - j); grow(q, 0.1 + side * U(0.62, 0.98), l, 0.0125 - 0.0007 * i, 2 if i < 8 else 1, U(-0.4, 0.4))
grow(spine[-1], 0.12, 0.13, 0.007, 1, 0)
done(10)
BARK = np.array([74, 54, 45.0])
for square in (3, 2):
    whip([0.5, 1.0], U(-0.04, 0.04), 0.78, 0.015, 3, 0)
    done(square, (lambda c: binary_closing((c[..., 3] > 90) & (c[..., 0] > 95) & (c[..., 1] > 1.9 * c[..., 2]), np.ones((3, 3)), 2)) if square == 2 else None)
