"""Hard surfaces worked out in numbers: smooth hulls lofted through sections, cut by outlines (doors, windows, stripes) exactly along the line, given thickness,
bevelled boards whose flats stay flat to the edge, struts, lettering laid on a curve, and the shade baked at each corner. Game space: metres, x right, y up, looking toward -z."""
import bpy, json, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.interpolate import PchipInterpolator

def lin(h):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def unit(a): return a / np.maximum(1e-12, np.linalg.norm(a, axis=-1, keepdims=True))

class M:
    """A mesh: places, directions, colours, where on the sheet (metres), triangles."""
    def __init__(s, v, n, f, c=(1, 1, 1), t=None):
        s.v = np.asarray(v, float).reshape(-1, 3); s.n = np.asarray(n, float).reshape(-1, 3); s.f = np.asarray(f, int).reshape(-1, 3)
        c = np.asarray(lin(c) if isinstance(c, str) else c, float); s.c = np.tile(c, (len(s.v), 1)) if c.ndim == 1 else c.copy()
        s.t = np.full((len(s.v), 2), .5) if t is None else np.asarray(t, float).reshape(-1, 2)
    def copy(s): return M(s.v.copy(), s.n.copy(), s.f.copy(), s.c, s.t.copy())
    def tint(s, c): s.c[:] = lin(c) if isinstance(c, str) else c; return s
    def times(s, k): s.c *= k; return s
    def move(s, d): s.v = s.v + np.asarray(d, float); return s
    def scale(s, k): k = np.asarray(k, float) * np.ones(3); s.v = s.v * k; s.n = unit(s.n / k); s.f = s.f[:, ::-1] if np.prod(k) < 0 else s.f; return s
    def turn(s, R): R = np.asarray(R); s.v = s.v @ R.T; s.n = s.n @ R.T; return s
    def mirror(s): o = s.copy(); o.v[:, 0] *= -1; o.n[:, 0] *= -1; o.f = o.f[:, ::-1]; return o
    def flip(s): s.n = -s.n; s.f = s.f[:, ::-1]; return s
    def pick(s, mask):
        f = s.f[mask]; u, inv = np.unique(f, return_inverse=True); return M(s.v[u], s.n[u], inv.reshape(-1, 3), s.c[u], s.t[u])
    def mid(s, a=None): a = s.v if a is None else a; return a[s.f].mean(1)
    def __add__(s, o): return join([s, o])

def join(L):
    L = [m for m in L if m is not None and len(m.f)]; at = np.cumsum([0] + [len(m.v) for m in L])
    return M(np.vstack([m.v for m in L]), np.vstack([m.n for m in L]), np.vstack([m.f + a for m, a in zip(L, at)]), np.vstack([m.c for m in L]), np.vstack([m.t for m in L]))
def both(m): return join([m, m.mirror()])
def rot(axis, a):
    c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])

def shade(v, f, deg=35, c=(1, 1, 1), t=None):
    """Directions by the size of the faces round each corner; an edge sharper than `deg` stays sharp."""
    v = np.asarray(v, float); f = np.asarray(f, int); key = np.round(v, 5); _, ix = np.unique(key, axis=0, return_inverse=True); ix = ix.ravel()
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-12; f = f[ok]; fn = fn[ok]; un = unit(fn); cos = np.cos(np.radians(deg))
    at = {}
    for k, (a, b, d) in enumerate(ix[f]):
        for q in (a, b, d): at.setdefault(q, []).append(k)
    V, N, F, C, T, seen = [], [], [], [], [], {}
    cc = np.asarray(lin(c) if isinstance(c, str) else c, float)
    for k, tri in enumerate(f):
        o = []
        for q in tri:
            w = [j for j in at[ix[q]] if un[j] @ un[k] > cos]; n = unit(fn[w].sum(0)); h = (q, *np.round(n, 2))
            if h not in seen: seen[h] = len(V); V.append(v[q]); N.append(n); C.append(cc if cc.ndim == 1 else cc[q]); T.append((.5, .5) if t is None else t[q])
            o.append(seen[h])
        F.append(o)
    return M(V, N, F, np.array(C), T)

def grid(P, closed=True, c=(1, 1, 1), uv=None, flip=False):
    """Skin over rows of points (rows x around x 3): smooth, its directions from the rows themselves."""
    P = np.asarray(P, float); S, R = P.shape[:2]
    if closed: P = np.concatenate([P, P[:, :1]], 1); R += 1
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    if closed: dv[:, 0] = dv[:, -1] = (P[:, 1] - P[:, -2]) / 2
    n = np.cross(du, dv); bad = np.linalg.norm(n, axis=-1) < 1e-10
    if bad.any(): n[bad] = (n.sum(1, keepdims=True) * np.ones_like(n))[bad]
    n = unit(n); i = np.arange(S - 1)[:, None] * R + np.arange(R - 1)[None]; a, b, d, e = i, i + 1, i + R, i + R + 1
    f = np.stack([np.stack([a, d, b], -1), np.stack([b, d, e], -1)], 2).reshape(-1, 3)
    m = M(P, n, f, c, uv)
    return m.flip() if flip else m

def cut(m, val):
    """Splits triangles along the line where `val` (one number a corner) is nought."""
    val = np.asarray(val, float).copy(); val[np.abs(val) < 2e-4] = 2e-4; s = val > 0; fs = s[m.f]; k = fs.sum(1); mix = (k == 1) | (k == 2)
    if not mix.any(): return m.copy(), val
    keep = m.f[~mix]; V, N, C, T, X, F, made = [], [], [], [], [], [], {}; base = len(m.v)
    def at(a, b):
        h = (min(a, b), max(a, b))
        if h not in made:
            a, b = h; q = val[a] / (val[a] - val[b]); made[h] = base + len(V); V.append(m.v[a] + (m.v[b] - m.v[a]) * q); N.append(unit(m.n[a] + (m.n[b] - m.n[a]) * q)); C.append(m.c[a] + (m.c[b] - m.c[a]) * q); T.append(m.t[a] + (m.t[b] - m.t[a]) * q); X.append(0.)
        return made[h]
    for tri in m.f[mix]:
        g = s[tri]; i = int(np.argmax(g)) if g.sum() == 1 else int(np.argmin(g)); a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]; p, q = at(a, b), at(a, c)
        F += [(a, p, q), (p, b, c), (p, c, q)] if np.linalg.norm(m.v[c] - (V[p - base])) < np.linalg.norm(m.v[b] - (V[q - base])) else [(a, p, q), (p, b, q), (q, b, c)]
    return M(np.vstack([m.v, V]), np.vstack([m.n, N]), np.vstack([keep, F]), np.vstack([m.c, C]), np.vstack([m.t, T])), np.concatenate([val, X])

def split(m, fn):
    """The part where fn(places) < 0, and the rest."""
    o, _ = cut(m, fn(m.v)); q = fn(o.mid()) < 0; return o.pick(q), o.pick(~q)
def between(m, axis, a, b, colour):
    """Paints what lies between two heights along an axis: two clean cuts."""
    lo, m2 = split(m, lambda p: p[:, axis] - a); mid, hi = split(m2, lambda p: p[:, axis] - b); return join([lo, mid.tint(colour), hi])
def band(m, fn, half, colour=None, mask=None, k=None, sink=0):
    """A line `half` wide to each side of where fn is nought, painted (a gap round a door, a stripe)."""
    g = (lambda p: np.abs(fn(p)) - half)
    if mask is not None: f0 = g; g = lambda p: np.maximum(f0(p), mask(p))
    a = m
    for e in (-half, half): a, _ = cut(a, fn(a.v) - e)
    if mask is not None: a, _ = cut(a, mask(a.v))
    q = g(a.mid()) < 0; line, rest = a.pick(q), a.pick(~q)
    if colour is not None: line.tint(colour)
    if k is not None: line.times(k)
    if sink: line.v -= line.n * sink
    return join([rest, line])

def poly(pts, r=0.):
    """How far outside a rounded outline (convex, either way round): a function of 2D points."""
    P = np.asarray(pts, float); area = np.cross(P, np.roll(P, -1, 0)).sum() if P.shape[1] == 3 else (P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)).sum()
    if area < 0: P = P[::-1]
    if r:
        d = unit(np.roll(P, -1, 0) - P); nin = np.stack([-d[:, 1], d[:, 0]], 1); Q = []
        for i in range(len(P)):
            a, b = i - 1, i; A = np.stack([nin[a], nin[b]]); Q.append(np.linalg.solve(A, [nin[a] @ P[i] + r, nin[b] @ P[i] + r]))
        P = np.array(Q)
    E = np.roll(P, -1, 0) - P
    def f(p):
        p = np.asarray(p, float); w = p[:, None] - P[None]; h = np.clip((w * E).sum(-1) / (E * E).sum(-1), 0, 1); d = np.linalg.norm(w - E * h[..., None], axis=-1).min(1)
        inside = np.all(E[None, :, 0] * w[..., 1] - E[None, :, 1] * w[..., 0] > 0, axis=1); return np.where(inside, -d, d) - r
    return f

def eased(pts, r, n=3):
    """A convex outline with its corners rounded, as straight pieces."""
    P = np.asarray(pts, float); ar = (P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)).sum(); P = P if ar > 0 else P[::-1]; r = np.broadcast_to(r, (len(P),)); O = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]; u, w = unit(a - b), unit(c - b); half = np.arccos(np.clip(u @ w, -1, 1)) / 2; q = r[i] / np.tan(half)
        if r[i] < 1e-5: O.append(b); continue
        m = b + unit(u + w) * r[i] / np.sin(half); s0 = b + u * q - m; s1 = b + w * q - m; t0 = np.arctan2(s0[1], s0[0]); d = (np.arctan2(s1[1], s1[0]) - t0 + np.pi) % (2 * np.pi) - np.pi; O += [m + r[i] * np.array([np.cos(t0 + d * k / n), np.sin(t0 + d * k / n)]) for k in range(n + 1)]
    return np.array(O)
def grown(P, d):
    """An outline (counter-clockwise) moved out by d."""
    e = unit(np.roll(P, -1, 0) - P); nn = np.stack([e[:, 1], -e[:, 0]], 1); a = np.roll(nn, 1, 0); return P + (a + nn) * (d / (1 + (a * nn).sum(1)))[:, None]
def carve(m, P, axes, only=None):
    """The part within an outline seen along an axis, and the rest: cut by one straight line after another, so each edge is exact. `only`: which triangles can be (by middle)."""
    rest = []; ins = m
    if only is not None: q = only(m.mid()); rest.append(m.pick(~q)); ins = m.pick(q)
    for a, b in zip(P, np.roll(P, -1, 0)):
        d = b - a
        if np.hypot(*d) < 1e-6 or not len(ins.f): continue
        d = d / np.hypot(*d); o, ins_ = split(ins, lambda p: d[0] * (p[:, axes[1]] - a[1]) - d[1] * (p[:, axes[0]] - a[0])) ; rest.append(o); ins = ins_
    return ins, join(rest)
def outline(m, P, axes, half, colour, only=None, sink=0.):
    """A narrow gap along an outline."""
    a, rest = carve(m, grown(P, half), axes, only); core, line = carve(a, grown(P, -half), axes); line.tint(colour); line.v -= line.n * sink; return join([rest, core, line])
def onedge(P, axes):
    """Nought along an outline's edges."""
    A = P; B = np.roll(P, -1, 0); E = B - A
    def f(p):
        w = p[:, None, list(axes)] - A[None]; h = np.clip((w * E).sum(-1) / np.maximum(1e-12, (E * E).sum(-1)), 0, 1); return np.linalg.norm(w - E * h[..., None], axis=-1).min(1)
    return f

def rim(m, fn, deep, colour=None, eps=4e-4):
    """Thickness round an opening: a strip from the cut edge (where fn is nought) straight in."""
    e = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]]); key = np.round(m.v, 5); _, ix = np.unique(key, axis=0, return_inverse=True); ix = ix.ravel(); E = ix[e]
    d = {}
    for (a, b), (p, q) in zip(E, e): d[(a, b)] = (p, q)
    V, N, F, C = [], [], [], []; on = np.abs(fn(m.v)) < eps
    for (a, b), (p, q) in d.items():
        if (b, a) in d or not (on[p] and on[q]): continue
        k = len(V); A, B = m.v[p], m.v[q]; n = unit(np.cross(B - A, m.n[p] + m.n[q])); V += [A, B, B - m.n[q] * deep, A - m.n[p] * deep]; N += [n] * 4; F += [(k, k + 2, k + 1), (k, k + 3, k + 2)]; C += [m.c[p], m.c[q], m.c[q], m.c[p]]
    if not V: return None
    V, N, F, C = np.array(V), np.array(N), np.array(F), np.array(C)
    # one direction at each corner they share
    _, ix = np.unique(np.round(V, 5), axis=0, return_inverse=True); ix = ix.ravel(); S = np.zeros((ix.max() + 1, 3)); np.add.at(S, ix, N); A = unit(S)[ix]; N = np.where(((A * N).sum(1) > .8)[:, None], A, N)
    o = M(V, N, F, C)
    fn_ = np.cross(o.v[o.f[:, 1]] - o.v[o.f[:, 0]], o.v[o.f[:, 2]] - o.v[o.f[:, 0]]); w = (fn_ * o.n[o.f[:, 0]]).sum(1) < 0; o.f[w] = o.f[w][:, ::-1]
    return o.tint(colour) if colour is not None else o

def ring(hw, top, bot, nt=3., nb=3., tuck=0., R=40, mid=None):
    """One section, from the middle of the top round by the right (x > 0) and back: widest at `mid`, squarer the higher nt and nb, drawn in by `tuck` at its top."""
    a = np.linspace(0, 2 * np.pi, 1441)[:-1]; s, c = np.sin(a), np.cos(a); m = (top + bot) / 2 if mid is None else mid; n = np.where(c >= 0, nt, nb)
    x = hw * np.sign(s) * np.abs(s) ** (2 / n); y = np.where(c >= 0, m + (top - m) * np.abs(c) ** (2 / n), m - (m - bot) * np.abs(c) ** (2 / n)); x = x * (1 - tuck * np.clip((y - m) / (top - m), 0, 1) ** 1.3)
    P = np.stack([x, y], 1); d = np.roll(P, -1, 0) - P; L = np.linalg.norm(d, axis=1); w = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); k = np.abs(np.roll(w, -1) - w); k[k > 1] = 0
    cum = np.concatenate([[0], np.cumsum(L / L.sum() + 1.1 * k / max(1e-9, k.sum()))]); at = np.interp(np.arange(R) / R * cum[-1], cum, np.arange(len(a) + 1)); Q = np.vstack([P, P[:1]]); i = np.floor(at).astype(int); q = (at - i)[:, None]
    return Q[i] * (1 - q) + Q[np.minimum(i + 1, len(a))] * q

def hull(table, zs, R=40, colour=(1, 1, 1), soft=0.):
    """A body along z through stations (z, top, bottom, half width, nt, nb, tuck, mid). `soft`: metres along its skin over which its bends are evened out (a shine shows every one)."""
    T = np.asarray(table, float); at = [PchipInterpolator(T[:, 0], T[:, i])(zs) for i in range(1, T.shape[1])]
    if soft:
        u = np.linspace(0, 1, 40001) ** 2; z = T[0, 0] + (T[-1, 0] - T[0, 0]) * u; C = np.array([PchipInterpolator(T[:, 0], T[:, i])(z) for i in range(1, T.shape[1])])
        L = np.concatenate([[0], np.cumsum(np.sqrt(np.diff(z) ** 2 + np.max(np.diff(C[:3], axis=1) ** 2, 0)))]); e = np.arange(0, L[-1], .002); k = np.arange(-int(3.5 * soft / .002), int(3.5 * soft / .002) + 1); w = np.exp(-.5 * (k * .002 / soft) ** 2); w /= w.sum(); n = len(k) // 2
        even = lambda c: np.convolve(np.concatenate([2 * c[0] - c[n:0:-1], c, 2 * c[-1] - c[-2:-n - 2:-1]]), w, 'valid')
        z2 = even(np.interp(e, L, z)); at = [np.interp(zs, z2, even(np.interp(e, L, c))) for c in C]
    P = []; 
    for i, z in enumerate(zs):
        top, bot, hw, nt, nb, tuck, mid = [a[i] for a in at]; q = ring(hw, top, bot, nt, nb, tuck, R, mid); P.append(np.column_stack([q, np.full(R, z)]))
    P = np.array(P); Q = np.concatenate([P, P[:, :1]], 1); s = np.concatenate([np.zeros((len(zs), 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1), 1)], 1); s = s - s[:, -1:] / 2
    uv = np.stack([np.broadcast_to(np.asarray(zs)[:, None], s.shape), s], -1)
    return grid(P, True, colour, uv)

def fan(P, n, c=(1, 1, 1)):
    """A flat (or near flat) lid over a ring of points."""
    P = np.asarray(P, float); v = np.vstack([P, P.mean(0)]); k = len(P); f = np.array([(i, (i + 1) % k, k) for i in range(k)]); g = np.cross(v[f[0, 1]] - v[f[0, 0]], v[k] - v[f[0, 0]]); f = f if g @ np.asarray(n) > 0 else f[:, ::-1]
    return M(v, np.tile(unit(np.asarray(n, float)), (k + 1, 1)), f, c)

def box(at, size, b=.006, c='#888888', R=None):
    """A board with its edges eased; each flat is lit flat to its very edge (weighted directions)."""
    h = np.asarray(size, float) / 2; b = min(b, h.min() * .9); V, N, F, ids = [], [], [], {}
    for ax in range(3):
        for s in (-1, 1):
            u, w = (ax + 1) % 3, (ax + 2) % 3; n = np.zeros(3); n[ax] = s; q = []
            for su, sw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = np.zeros(3); p[ax] = s * h[ax]; p[u] = su * (h[u] - b); p[w] = sw * (h[w] - b); sg = np.zeros(3, int); sg[ax] = s; sg[u] = su; sg[w] = sw; ids[(ax, *sg)] = len(V); q.append(len(V)); V.append(p); N.append(n)
            F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if s > 0 else [(q[0], q[2], q[1]), (q[0], q[3], q[2])]
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for su in (-1, 1):
            for sw in (-1, 1):
                def g(face, e): s = np.zeros(3, int); s[ax] = e; s[u] = su; s[w] = sw; return ids[(face, *s)]
                F += [(g(u, -1), g(u, 1), g(w, 1)), (g(u, -1), g(w, 1), g(w, -1))]
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1): F.append(tuple(ids[(a, sx, sy, sz)] for a in range(3)))
    V, N, F = np.array(V), np.array(N), np.array(F); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); w = (g * V[F].mean(1)).sum(1) < 0; F[w] = F[w][:, ::-1]
    m = M(V, N, F, c); 
    if R is not None: m.turn(R)
    return m.move(at)

def tube(pts, r, sides=8, c='#888888', caps=True, flat=None, up=(0, 1, 0)):
    """A bar along points, `r` at each (one number, or wide and high pairs); `flat`: a section of its own, as 2D points to scale by r."""
    P = np.asarray(pts, float); n = len(P); r = np.broadcast_to(np.asarray(r, float).reshape(-1, 1) if np.ndim(r) == 1 and len(r) == n else np.asarray(r, float), (n, 2)) if np.ndim(r) < 2 else np.asarray(r, float)
    a = np.arange(sides) / sides * 2 * np.pi; S = np.stack([np.cos(a), np.sin(a)], 1) if flat is None else np.asarray(flat, float)
    T = unit(np.gradient(P, axis=0)); u = np.asarray(up, float); rows = []
    for i in range(n):
        x = np.cross(u, T[i]); x = np.cross([1, 0, .01], T[i]) if np.linalg.norm(x) < 1e-3 else x; x = unit(x); y = np.cross(T[i], x); rows.append(P[i] + np.outer(S[:, 0] * r[i, 0], x) + np.outer(S[:, 1] * r[i, 1], y)); u = y
    rows = np.array(rows); o = grid(rows, True, c); g = o.v[o.f]; s = (np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]) * (g.mean(1) - P[np.argmin(np.linalg.norm(g.mean(1)[:, None] - P[None], axis=-1), 1)])).sum()
    if s < 0: o.flip()
    return join([o, fan(rows[0], -T[0], c), fan(rows[-1], T[-1], c)]) if caps else o
TEAR = np.array([(np.cos(a) * (1 if np.cos(a) < 0 else 1.7), np.sin(a) * (1 - .35 * max(0, np.cos(a)))) for a in np.arange(12) / 12 * 2 * np.pi]) * [1 / 1.35, 1]

def lathe(prof, seg=20, c='#888888', deg=35, axis='z'):
    """Turned: a line of (radius, along) round an axis."""
    a = np.arange(seg) / seg * 2 * np.pi; V, F = [], []
    for r, y in prof: V += [(r * np.cos(t), r * np.sin(t), y) for t in a]
    for i in range(len(prof) - 1):
        for j in range(seg): p, q = i * seg + j, i * seg + (j + 1) % seg; F += [(p, q, q + seg), (p, q + seg, p + seg)]
    V = np.array(V); F = np.array(F); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    m = shade(V, F, deg, c)
    if axis == 'y': m.turn(rot('x', -np.pi / 2))
    if axis == 'x': m.turn(rot('y', np.pi / 2))
    return m
def outward(m, at=None):
    """Turns a closed shape right side out."""
    g = m.v[m.f]; vol = (np.cross(g[:, 0], g[:, 1]) * g[:, 2]).sum(); return m if vol > 0 else m.flip()
def ball(at, r, c='#888888', seg=14, rows=9):
    t = np.linspace(0, np.pi, rows); m = lathe([(max(1e-4, np.sin(q)), -np.cos(q)) for q in t], seg, c, 80, 'y'); m = outward(m); return m.scale(r).move(at)
def slab(outline, t, b=.004, c='#888888', deg=40):
    """A plate cut to an outline in x, y (any way round, no hollows deeper than its middle sees), `t` thick along z, its edges eased."""
    P = np.asarray(outline, float); k = len(P); d = unit(np.roll(P, -1, 0) - P); nn = np.stack([d[:, 1], -d[:, 0]], 1); area = (P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)).sum()
    if area < 0: nn = -nn
    vn = unit(nn + np.roll(nn, 1, 0)); I = P - vn * b; h = t / 2; rows = [np.column_stack([I, np.full(k, h)]), np.column_stack([P, np.full(k, h - b)]), np.column_stack([P, np.full(k, b - h)]), np.column_stack([I, np.full(k, -h)])]
    V = np.vstack(rows); F = [(i * k + j, (i + 1) * k + j, (i + 1) * k + (j + 1) % k) for i in range(3) for j in range(k)] + [(i * k + j, (i + 1) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(3) for j in range(k)]
    m = outward(join([shade(V, np.array(F), deg, c)])); return join([m, fan(rows[0], (0, 0, 1), c), fan(rows[-1], (0, 0, -1), c)])

def foil(t=.12, camber=.02, n=12, tail=.004, upto=1., frm=0.):
    """A wing's section, nose at 0 to tail at 1: from the tail along the top to the nose and back underneath. (along, up)"""
    b = np.linspace(0, np.pi, n); x = frm + (upto - frm) * (1 - np.cos(b)) / 2; y = lambda x: 5 * t * (.2969 * np.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1036 * x ** 4) + tail / 2 * x
    cl = np.where(x < .4, camber / .16 * (.8 * x - x * x), camber / .36 * (.2 + .8 * x - x * x)); return np.vstack([np.column_stack([x, cl + y(x)])[::-1], np.column_stack([x, cl - y(x)])[1 if frm == 0 else 0:]])

def right_way(m):
    g = m.v[m.f]; n = np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]); k = (n * m.n[m.f[:, 0]]).sum(); m.f = m.f if k > 0 else m.f[:, ::-1]; return m
def plane(rows, hinge, c, bead=.1, t=.085, place=lambda a, u, z: (a, u, z), tipc=None):
    """`rows`: (out, nose, tail) from root to tip; `hinge` how far back its moving part starts; the moving part's ribs run fore and aft."""
    R = np.array(rows, float); at = lambda x: np.array([np.interp(x, R[:, 0], R[:, i]) for i in (1, 2)]); L = []
    def sk(xs, sec, col, ribs=False):
        P = []; ps = []
        for x in xs: a, b = at(x); q = sec.copy(); ends = min(1, max(0, R[-1, 0] - x) / .07 + .15) ** .5 if R[-1, 0] - x < .06 else 1; P.append(np.column_stack([np.full(len(q), x), q[:, 1] * (b - a) * ends, a + q[:, 0] * (b - a)]))
        P = np.array(P); uv = np.stack([P[..., 0], P[..., 2]], -1); m = grid(P, False, col, uv); i = np.argmax(m.v[:, 1]); m = m if m.n[i][1] > 0 else m.flip()
        if ribs:
            f = (m.v[:, 2] - np.interp(m.v[:, 0], R[:, 0], R[:, 1])) / np.interp(m.v[:, 0], R[:, 0], R[:, 2] - R[:, 1]); k = np.sin(np.clip((f - hinge) / (1 - hinge), 0, 1) * np.pi) ** .5; ph = (m.v[:, 0] - xs[0]) / bead * 2 * np.pi; m.v[:, 1] += .003 * np.cos(ph) * k * np.sign(m.n[:, 1]); m.n[:, 0] += .28 * np.sin(ph) * k; m.n = unit(m.n)
        return right_way(m)
    x0, x1 = R[0, 0], R[-1, 0]; xs = np.unique(np.concatenate([R[:, 0], np.linspace(x0, x1, 7), [x1 - .05, x1 - .02]])); f = sk(xs, foil(t, 0, 9, .004, hinge), c); L.append(f)
    if hinge > .99: m = join(L); o = m.copy(); o.v = np.array([place(*p) for p in m.v]); J = [np.array(place(*d)) - np.array(place(0, 0, 0)) for d in np.eye(3)]; o.n = unit(m.n @ np.array(J)); return right_way(o)
    nb = max(1, int((x1 - .12 - x0 - .05) / bead)); L.append(sk(np.arange(nb * 4 + 1) / 4 * bead + x0 + .05, foil(t, 0, 5, .004, 1, hinge + .014), c, True)); L.append(sk([x0 + .06 + nb * bead, (x0 + .06 + nb * bead + x1) / 2, x1 - .03, x1], foil(t, 0, 5, .004, 1, hinge), c)) if x1 - x0 > .3 else None
    sp = np.array([[(x, s * np.interp(hinge, *foil(t, 0, 30, .004)[:30][::-1].T) * (at(x)[1] - at(x)[0]), at(x)[0] + hinge * (at(x)[1] - at(x)[0])) for s in (1, -1)] for x in (x0, x1)]); k = grid(sp, False, '#2c2a25'); k.n[:] = (0, 0, 1); L.append(right_way(k))
    m = join([q for q in L if q is not None]); o = m.copy(); o.v = np.array([place(*p) for p in m.v]); J = [np.array(place(*d)) - np.array(place(0, 0, 0)) for d in np.eye(3)]; o.n = unit(m.n @ np.array(J)); return right_way(o)
SEAT = '#3a3530'
def seat(x, z, w=.46): return [box((x, 1.70, z), (w, .12, .46), .045, SEAT), box((x, 2.02, z + .25), (w, .62, .11), .045, SEAT, rot('x', .16)), box((x, 2.36, z + .31), (w * .55, .15, .08), .035, SEAT, rot('x', .16)), box((x, 1.55, z), (w * .8, .22, .38), .01, '#2b2a28')]
def person(x, z, jacket, cap): # seen only as a shape behind the glass
    L = [ball((x, 1.98, z + .10), (.20, .30, .125), jacket, 14, 9), ball((x, 2.19, z + .10), (.215, .09, .10), jacket, 12, 7), ball((x, 2.43, z + .05), (.078, .112, .095), '#9a6b50', 12, 9), ball((x, 2.475, z + .055), (.088, .085, .105), cap, 12, 8), box((x, 2.478, z - .075), (.13, .014, .10), .006, cap, rot('x', .15)), ball((x, 2.31, z + .07), (.055, .07, .055), '#9a6b50', 10, 6)]
    for s in (-1, 1): L += [ball((x + s * .092, 2.43, z + .06), (.022, .04, .034), '#202224', 10, 6), tube([(x + s * .19, 2.18, z + .08), (x + s * .255, 1.93, z + .0), (x + s * .15, 1.98, z - .30)], [.058, .05, .036], 8, jacket), tube([(x + s * .1, 1.78, z + .02), (x + s * .12, 1.80, z - .36), (x + s * .12, 1.45, z - .50)], [.085, .07, .05], 8, '#2c3138')]
    return L + [tube([(x - .09, 2.47, z + .06), (x - .07, 2.545, z + .06), (x, 2.57, z + .06), (x + .07, 2.545, z + .06), (x + .09, 2.47, z + .06)], .009, 5, '#1b1c1d')]

_font = {}
def words(text, high, font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', wide=1., slices=.05):
    """Flat lettering as triangles, its middle at nought: crisp from any distance, where a picture's letters blur."""
    f = _font.setdefault(font, bpy.data.fonts.load(font)); cu = bpy.data.curves.new('w', 'FONT'); cu.body = text; cu.font = f; cu.resolution_u = 2; cu.fill_mode = 'FRONT'; ob = bpy.data.objects.new('w', cu); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update(); me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:] for v in me.vertices]); F = np.array([t.vertices[:] for t in me.loop_triangles]); ob.to_mesh_clear(); bpy.data.objects.remove(ob)
    V[:, :2] -= (V[:, :2].min(0) + V[:, :2].max(0)) / 2; k = high / np.ptp(V[:, 1]); V = V * [k * wide, k, 1]; m = M(V, np.tile([0, 0, 1.], (len(V), 1)), F); g = V[F]; m.f[np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0])[:, 2] < 0] = m.f[np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0])[:, 2] < 0][:, ::-1]
    for y in np.arange(-high / 2 + slices, high / 2 - 1e-3, slices): m, _ = cut(m, m.v[:, 1] - y)
    return m
def laid(flat, place, across, upward, onto, way, off=.003, c='#111111', far=3.):
    """Lays flat lettering on a skin: each corner goes along `way` till it meets it."""
    T = BVHTree.FromPolygons([tuple(p) for p in onto.v], [tuple(map(int, t)) for t in onto.f]); way = unit(np.asarray(way, float)); V, N = [], []
    for p in flat.v:
        o = np.asarray(place, float) + p[0] * np.asarray(across, float) + p[1] * np.asarray(upward, float) - way * far / 2; hit, n, i, _ = T.ray_cast(Vector(o), Vector(way), far)
        if hit is None: raise ValueError(f'letter off the skin at {o}')
        tri = onto.f[i]; q = onto.v[tri]; A = np.column_stack([q[0] - q[2], q[1] - q[2]]); w = np.linalg.lstsq(A, np.array(hit) - q[2], rcond=None)[0]; n = unit(onto.n[tri[0]] * w[0] + onto.n[tri[1]] * w[1] + onto.n[tri[2]] * (1 - w[0] - w[1])); V.append(np.array(hit) + n * off); N.append(n)
    o = M(V, N, flat.f.copy(), c); g = o.v[o.f]; w = (np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]) * o.n[o.f[:, 0]]).sum(1) < 0; o.f[w] = o.f[w][:, ::-1]; return o

def shaded(groups, rays=40, far=1.1, least=.3, power=1., ground=None, seed=3):
    """Shade baked at each corner: how much of the half-round above it is open. `ground`: a floor at that height, which shuts off little as it's far."""
    V = np.vstack([m.v for m in groups.values()]); at = np.cumsum([0] + [len(m.v) for m in groups.values()]); F = np.vstack([m.f + a for m, a in zip(groups.values(), at)]); T = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(map(int, t)) for t in F]); rng = np.random.default_rng(seed)
    i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays); th = np.pi * (1 + 5 ** .5) * i; D = np.column_stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)])
    for m in groups.values():
        _, ix = np.unique(np.round(np.hstack([m.v, m.n]), 3), axis=0, return_index=True); _, inv = np.unique(np.round(np.hstack([m.v, m.n]), 3), axis=0, return_inverse=True); inv = inv.ravel(); ao = np.zeros(len(ix))
        for k, q in enumerate(ix):
            n = m.n[q]; a = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); a = unit(a); b = np.cross(n, a); o = Vector(m.v[q] + n * .004); s = 0; w = 0
            for d in D:
                z = d[2]; g = a * d[0] + b * d[1] + n * z; hit = T.ray_cast(o, Vector(g), far); w += z; s += z * (1 if hit[0] is None else min(1, (hit[3] / far)) ** 1.2 * .8)
            ao[k] = s / w
        m.c *= (least + (1 - least) * ao[inv] ** power)[:, None]
    return groups

def glb(path, groups):
    """Written plain: places, directions, colours, sheet places, triangles."""
    bin_, views, acc, meshes = b'', [], [], []
    def put(a, kind, comp, mm=False):
        nonlocal bin_
        raw = a.tobytes(); views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(raw)}); e = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind}
        if mm: e['min'] = a.min(0).tolist(); e['max'] = a.max(0).tolist()
        acc.append(e); bin_ += raw + b'\0' * (-len(raw) % 4); return len(acc) - 1
    for name, m in groups.items():
        meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': put(m.v.astype('<f4'), 'VEC3', 5126, True), 'NORMAL': put(unit(m.n).astype('<f4'), 'VEC3', 5126), 'TEXCOORD_0': put(m.t.astype('<f4'), 'VEC2', 5126), 'COLOR_0': put(m.c.astype('<f4'), 'VEC3', 5126)}, 'indices': put(m.f.reshape(-1).astype('<u4'), 'SCALAR', 5125)}]})
    j = json.dumps({'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}], 'nodes': [{'mesh': i, 'name': m['name']} for i, m in enumerate(meshes)], 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bin_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x004E4942) + bin_)
def welded(m):
    """One corner where several are the same."""
    k = np.round(np.hstack([m.v * 1e4, m.n * 50, m.c * 200, m.t * 1e3])); _, ix, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[m.f]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0]); return M(m.v[ix], m.n[ix], f[ok], m.c[ix], m.t[ix])

def look(path, groups, cams, size=(900, 600), samples=24):
    """A quick picture: cams are (from, to, degrees)."""
    bpy.ops.wm.read_factory_settings(use_empty=True); _font.clear(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; sky = nt.nodes.new('ShaderNodeTexGradient'); ramp = nt.nodes.new('ShaderNodeValToRGB'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, np.pi / 2, 0)
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], sky.inputs['Vector']); nt.links.new(sky.outputs['Color'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], nt.nodes['Background'].inputs['Color']); e = ramp.color_ramp.elements; e[0].color = (.5, .62, .8, 1); e[0].position = .1; e[1].color = (.75, .8, .85, 1); e[1].position = .5; nt.nodes['Background'].inputs['Strength'].default_value = .9
    su = bpy.data.lights.new('s', 'SUN'); su.energy = 3.5; su.angle = .01; so = bpy.data.objects.new('s', su); so.rotation_euler = (.85, .2, .9); sc.collection.objects.link(so)
    fix = lambda v: (v[0], -v[2], v[1])
    for name, m in groups.items():
        me = bpy.data.meshes.new(name); me.from_pydata([fix(p) for p in m.v], [], m.f.tolist()); me.normals_split_custom_set_from_vertices([fix(p) for p in unit(m.n)]); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.column_stack([m.c, np.ones(len(m.c))]).ravel())
        ma = bpy.data.materials.new(name); ma.use_nodes = True; p = ma.node_tree.nodes['Principled BSDF']; a = ma.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; ma.node_tree.links.new(a.outputs[0], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = .05 if 'glass' in name else .3; 
        if 'glass' in name: p.inputs['Alpha'].default_value = .35
        if 'metal' in name: p.inputs['Metallic'].default_value = .8
        me.materials.append(ma); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    g = bpy.data.meshes.new('g'); g.from_pydata([(-60, -60, -.06), (60, -60, -.06), (60, 60, -.06), (-60, 60, -.06)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .14, .12, 1); g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new('g', g))
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; outs = []
    for i, (a, b, fov) in enumerate(cams):
        co.location = fix(a); co.rotation_euler = (Vector(fix(b)) - Vector(fix(a))).to_track_quat('-Z', 'Y').to_euler(); cam.angle = np.radians(fov); sc.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True); outs.append(sc.render.filepath)
    from PIL import Image
    im = [Image.open(o).convert('RGB') for o in outs]; cols = 2; W, H = size; S = Image.new('RGB', (W * cols, H * -(-len(im) // cols))); [S.paste(q, (W * (k % cols), H * (k // cols))) for k, q in enumerate(im)]; S.save(path + '.jpg', quality=90)
