"""What the small props share: painting a picture flat, and light meshes laid out on it. Game space (metres, y up); picture places in pixels from the top left."""
import numpy as np; from scipy.ndimage import gaussian_filter
A = lambda x: np.asarray(x, float)
def rgb(h): return A([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def step(a, c, x): t = np.clip((x - a) / (c - a), 0, 1); return t * t * (3 - 2 * t)
def fuzz(h, w, sy, sx, seed): q = gaussian_filter(np.random.default_rng(seed).standard_normal((h, w)), (sy, sx), mode='wrap'); return q / q.std()
def over(c, h, k): return c + ((rgb(h) if isinstance(h, str) else h) - c) * np.clip(k, 0, 1)[..., None]
def gauss(x, w): return np.exp(-(x / w) ** 2)
def relief(h, du, dv): gy, gx = np.gradient(h); n = np.stack([-gx / du, gy / dv, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
class Sheet:
    def __init__(s, px): s.px = px; s.col = np.zeros((px, px, 3)) + .3; s.nrm = np.zeros((px, px, 3)) + [0, 0, 1.]
    def put(s, left, top, c, ht, du, dv): h, w = ht.shape; assert top + h <= s.px and left + w <= s.px, (left, top, w, h); s.col[top:top + h, left:left + w] = np.clip(c, 0, 1); s.nrm[top:top + h, left:left + w] = relief(ht, du, dv); return (left, top, w, h)
def wood(h, w, hw, hl, seed, base, knots=3):
    """Split or peeled wood: hw round (or across) and hl long, metres."""
    y = (np.arange(h) + .5) / h * hw - hw / 2; x = (np.arange(w) + .5) / w * hl; X, Y = np.meshgrid(x, y); warp = .010 * fuzz(h, w, 14, 190, seed) + .0035 * fuzz(h, w, 5, 60, seed + 1); kn = np.zeros((h, w)); bend = np.zeros((h, w)); rr = np.random.default_rng(seed + 9)
    for _ in range(knots): kx, ky, s = rr.uniform(.08, .92) * hl, rr.uniform(-.35, .35) * hw, rr.uniform(.0028, .005); d = np.hypot((X - kx) / 2.3, Y - ky); kn = np.maximum(kn, 1 - np.clip((d - s * .55) / (s * .6), 0, 1)); bend += np.sign(Y - ky) * .008 * np.exp(-(d / (s * 3.2)) ** 2)
    line = np.clip(np.sin((Y + warp + bend) * 2 * np.pi / .0125), 0, 1) ** 3; fib = fuzz(h, w, .7, 26, seed + 2); c = np.tile(rgb(base), (h, w, 1)) * (1 + .045 * fuzz(h, w, 2.4, 120, seed + 3) + .035 * fib)[..., None]
    c = over(c, '#8d6f48', .34 * line); c = over(c, '#4a3220', .85 * kn); c = over(c, '#8a8378', .35 * step(.2, 1.5, fuzz(h, w, 9, 70, seed + 4))); return c, -.00022 * line + .00010 * fib - .0004 * kn + .0003 * fuzz(h, w, 9, 90, seed + 6), X, Y
def twist(h, w, turns, strands, seed, base='#9c8c6b'):
    v = (np.arange(h) + .5) / h; u = (np.arange(w) + .5) / w; U, V = np.meshgrid(u, v); s = np.abs(np.mod((U * turns + V * .9) * strands, 1) - .5) * 2; c = np.tile(rgb(base), (h, w, 1)) * (1 + .06 * fuzz(h, w, .6, 3, seed) + .05 * fuzz(h, w, 3, 30, seed + 1))[..., None]; c = over(c, '#3b3020', .72 * step(.62, 1, s)); c = over(c, '#c4b794', .35 * step(.45, 0, s)); return c, .0011 * np.sqrt(np.clip(1 - s ** 2, 0, 1)) + .0001 * fuzz(h, w, .7, 2, seed + 2), V
def turns4(seed):
    """Four turns of cord side by side: 48 high, 128 along."""
    c = np.zeros((48, 128, 3)); ht = np.zeros((48, 128))
    for i in range(4): cc, hh, v = twist(12, 128, 3.2, 3, seed + i, ['#93835f', '#9f8f6c', '#998a68', '#8f7f5c'][i]); dome = np.sqrt(np.clip(1 - (v * 2 - 1) ** 2, 0, 1)); c[i * 12:i * 12 + 12] = cc * (.45 + .55 * dome)[..., None]; ht[i * 12:i * 12 + 12] = hh * .6 + .0020 * dome
    return c, ht
def grid(rows, cols): return [(i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j) for i in range(rows - 1) for j in range(cols - 1)]
def outward(V, F, C):
    """Turns each face away from the middle line it belongs to."""
    V, C, out = A(V), A(C), []
    for f in F: q = V[list(f)]; n = np.cross(q[1] - q[0], q[2] - q[0]); n = n if np.linalg.norm(n) > 1e-12 else np.cross(q[2] - q[0], q[3 % len(f)] - q[0]); out.append(f if n @ (q.mean(0) - C[list(f)].mean(0)) >= 0 else f[::-1])
    return out
class Bag:
    def __init__(s): s.V, s.F, s.T, s.n = [], [], [], 0
    def add(s, V, F, uv): s.V.append(A(V)); s.T.append(A(uv)); s.F += [tuple(int(i) + s.n for i in f) for f in F]; s.n += len(V)
def frame(P):
    P = A(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; ref = A([0, 1, 0]) if abs(T[:, 1]).max() < .8 else A([.02, 0, 1]); s = np.cross(T, ref); s /= np.linalg.norm(s, axis=1)[:, None]; return P, T, s, np.cross(s, T)
def tube(bag, P, r, n, reg, span=(0, 1), cut=None, lop=(0, 0), out=None):
    """A round stick or cord along P. `reg`: its strip of the picture; `span`: how much of the strip's length it takes; `cut`: the picture of its cut ends; `lop`: how slanted the cuts are; `out`(ring, angle): how much thicker there."""
    P, T, s, o = frame(P); m = len(P); r = np.broadcast_to(A(r), (m,)) if np.ndim(r) == 0 or len(r) == m else np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; d /= d[-1]; L, Y, W, H = reg; V, uv, C = [], [], []
    for i in range(m):
        for k in range(n + 1):
            a = -np.pi / 2 + k / n * 2 * np.pi; rr = r[i] * (out(i, a) if out else 1); q = s[i] * np.cos(a) + o[i] * np.sin(a); sl = lop[0] * np.sin(a) * r[i] if i == 0 else lop[1] * np.sin(a) * r[i] if i == m - 1 else 0; V.append(P[i] + q * rr + T[i] * sl); C.append(P[i]); uv.append((L + .5 + (span[0] + (span[1] - span[0]) * d[i]) * (W - 1), Y + .5 + k / n * (H - 1)))
    bag.add(V, outward(V, grid(m, n + 1), C), uv)
    if cut:
        cx, cy, cr = cut
        for i, sg in ((0, -1), (m - 1, 1)): ix = [i * (n + 1) + k for k in range(n)]; W_ = [V[j] for j in ix]; bag.add(W_, outward(W_, [tuple(range(n))], [P[i] - T[i] * sg * .05] * n), [(cx + cr * np.cos(k / n * 6.2832), cy + cr * np.sin(k / n * 6.2832)) for k in range(n)])
def band(bag, loop, axis, wide, reg, proud=.0026):
    """Turns of cord round something: `loop` is closed, `axis` the way the turns lie beside each other."""
    P = A(loop); axis = A(axis) / np.linalg.norm(axis); mid = P.mean(0); P = np.vstack([P, P[:1]]); L, Y, W, H = reg; V, uv, C = [], [], []
    for i, p in enumerate(P):
        o = p - mid; o = o - axis * (o @ axis); o /= max(np.linalg.norm(o), 1e-9)
        for w, up in ((-.5, 0), (-.34, 1), (.34, 1), (.5, 0)): V.append(p + axis * w * wide + o * (up * proud - .0004)); C.append(mid + axis * w * wide); uv.append((L + .5 + i / (len(P) - 1) * (W - 1), Y + .5 + (w + .5) * (H - 1)))
    bag.add(V, outward(V, grid(len(P), 4), C), uv)
