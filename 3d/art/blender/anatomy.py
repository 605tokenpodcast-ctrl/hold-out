"""What the four-footed are put together from: lofts, whose sections are drawn smoothly along a curve through a row of places, so that a leg or a
trunk is one form from end to end and not balls and tubes run together. Each place says how far it goes out to the side, forward and back (or, for
what lies along the body, up and down): a leg is flat across in front at the wrist, and a shank runs back to its tendon."""
from sculpt import *
from beasts import *
from scipy.interpolate import CubicSpline, PchipInterpolator, Akima1DInterpolator

class Loft:
    """rows: (x, y, z, side, fore, aft[, square fore[, square aft]]) from the top of a limb down, or from the tail of a trunk on. `fore` is ahead of a limb
    and the upper half of a trunk. Square 2 is an ellipse, more is boxier, less is more keeled."""
    def __init__(s, rows, n=40, ends=(1.0, 1.0)):
        r = [list(q) + [2.0] * (8 - len(q)) for q in rows]; r = A(r, float); c = r[:, :3]; t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
        s.c = (Akima1DInterpolator(t, c, method='makima') if len(r) > 2 else CubicSpline(t, c, bc_type='natural')); s.d = s.c.derivative(); s.dd = s.d.derivative(); s.r = PchipInterpolator(t, r[:, 3:]); s.L = t[-1]; s.t = np.linspace(0, s.L, n); s.p = s.c(s.t); s.ends = ends; R = np.abs(r[:, 3:6]).max(); s.lo, s.hi = s.p.min(0) - R * 1.02, s.p.max(0) + R * 1.02
    def at(s, p):
        """Where along it each place is nearest: the nearest of a row of points on it, and then brought home."""
        d = ((p[:, None] - s.p[None]) ** 2).sum(2); t = s.t[d.argmin(1)]
        for _ in range(4): e = p - s.c(t); g = s.d(t); f = (e * g).sum(1); k = (g * g).sum(1) - (e * s.dd(t)).sum(1); k = np.maximum(k, 0.35 * (g * g).sum(1)); t = np.clip(t + np.clip(f / k, -s.L / 20, s.L / 20), 0, s.L)
        return t
    def __call__(s, p):
        o = np.maximum(np.maximum(s.lo - p, p - s.hi), 0); out = np.sqrt((o * o).sum(1)); near = np.flatnonzero(out < 0.13)          # well away from it, how far its box is will do: nothing melts from so far
        for i in range(0, len(near), 20000): k = near[i:i + 20000]; out[k] = s.one(p[k])
        return out
    def one(s, p):
        t = s.at(p); e = p - s.c(t); T = s.d(t); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]; R = s.r(t); N = np.stack([T[:, 0] * 0, -T[:, 2], T[:, 1]], 1); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
        v = (e * N).sum(1); w = (e * T).sum(1); u = np.abs((e * np.cross(T, N)).sum(1)); up = v > 0; rv = np.where(up, R[:, 1], R[:, 2]); sq = np.where(up, R[:, 3], R[:, 4]); ru = R[:, 0]
        cap = np.where(t < s.L / 2, s.ends[0], s.ends[1]) * np.minimum(ru, np.minimum(R[:, 1], R[:, 2])); w = w * np.maximum(ru, 1e-4) / np.maximum(cap, 1e-4)          # past its ends it closes like a dome
        a = (np.abs(u / ru) ** sq + np.abs(v / rv) ** sq + 1e-12) ** (1 / sq); k = np.sqrt(a * a + (w / ru) ** 2); l = np.sqrt(u * u + v * v + w * w)
        return np.where(k > 1e-3, l * (1 - 1 / np.maximum(k, 1e-3)), -np.minimum(ru, rv))
def union(m, k, *parts):
    """`parts`: solids, or (solid, its own softness), melted one into the next."""
    d = None
    for q in parts: f, kk = q if isinstance(q, tuple) else (q, k); v = f(m) if callable(f) else f; d = v if d is None else smin(d, v, kk)
    return d
def loft(p, rows):
    """A head or a small body: rows of (z, y, half width, half thickness) from behind on, as `sweep` in ../beasts.py takes them, but smooth all along."""
    return Loft([(0, y, z, w, h, h) for z, y, w, h in rows])(p)
