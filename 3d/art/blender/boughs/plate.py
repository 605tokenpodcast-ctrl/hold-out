"""The earth that came up in a fallen tree's roots: a torn disc of soil, worked out as a solid (how deep inside it each spot of a fine grid is) and cut down from that: thick in the middle and thin at a ragged rim,
crumbled into clods of three sizes on its underside, and on the side that was the forest's floor a mat of moss that laps over the top and hangs down. Used by 6_fallen.py. Needs scikit-image (and scipy)."""
import numpy as np, bpy
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
A = np.asarray; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); D = .0135
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
class Plate:
    def __init__(s, c0, ax, u, w, wide, reach, seed=5):
        """`c0` its middle, `ax` out of its underside, `u` across it and `w` up it (all unit long), `wide`: how much wider than high. `reach(a)`: how far its rim is, by the angle."""
        q = np.random.default_rng(seed); s.c0, s.ax, s.u, s.w, s.wide, s.reach = A(c0), A(ax), A(u), A(w), wide, reach; s.lo = A([-1.58, -1.12, -.30]); n = (A([1.58, 1.34, .44]) - s.lo) / D; s.n = n.astype(int); X, Y, H = np.meshgrid(*(s.lo[i] + np.arange(s.n[i]) * D for i in range(3)), indexing='ij')
        def noise(f, sd): r = np.random.default_rng(sd); m = np.ceil(A([3.2, 2.5, .8]) * f).astype(int) + 3; return map_coordinates(r.normal(0, 1, m), [(X + 1.6) * f, (Y + 1.15) * f, (H + .3) * f], order=3, mode='nearest', prefilter=False)
        def clods(size, sd):
            """Rounded lumps lying against each other, about 0..1."""
            r = np.random.default_rng(sd); m = np.ceil(A([3.3, 2.6, .9]) / size).astype(int); P = np.stack(np.meshgrid(*(np.arange(k) for k in m), indexing='ij'), -1).reshape(-1, 3) + r.uniform(0, 1, (m.prod(), 3)); P = P * size + [-1.65, -1.2, -.35]; big = r.uniform(.6, 1.15, len(P))
            d, i = cKDTree(P).query(np.stack([X, Y, H], -1).reshape(-1, 3).astype(np.float32), workers=-1); return np.sqrt(np.clip(1 - (d / (size * .82 * big[i])) ** 2, 0, 1)).reshape(X.shape) * (.55 + .45 * big[i].reshape(X.shape))
        r = np.hypot(X / wide, Y); a = np.arctan2(Y, X / wide); s.ang = np.linspace(-np.pi, np.pi, 721); s.rim = A([reach(v) for v in s.ang]); R = np.interp(a, s.ang, s.rim)
        n1, n2, n3 = noise(5, 1), noise(13, 2), noise(30, 3); R = R * (1 + .10 * n1 + .060 * n2 + .030 * n3); k = r / R
        under = .030 + .150 * np.clip(1 - k ** 2.4, 0, 1) + .045 * n1 * step(0, .5, 1 - k); over = -.055 - .025 * (1 - k) + .020 * n1 + .010 * n2
        low = step(-.02, .05, H); here = np.clip(.62 + .55 * noise(4.2, 9), .15, 1.3); crumb = .085 * (clods(.17, 11) - .6) * here + .050 * (clods(.066, 12) - .5) * np.clip(1.5 - here, .3, 1.2) + .024 * (clods(.029, 13) - .5); rim = step(.80, 1.0, k)
        bite = .10 * step(.55, 1.5, n1 + .5 * n2) * step(.45, .8, k)                       # where a piece fell out
        soil = smin(smin(under - H + crumb * low * (.75 + .25 * rim) - bite * low, H - over + .007 * n3, .05), (R - r) * .75 + crumb * .55 * step(.6, 1, k), .07)
        s.soil = soil; s.X, s.Y, s.H = X, Y, H; yy = s.c0[1] + X * s.u[1] + Y * s.w[1] + H * s.ax[1]
        # The moss: cushions on its old top, and along the upper rim a mat of them over the edge and down.
        moss = np.full(X.shape, -1., np.float32); up = np.array([s.u[1], s.w[1], s.ax[1]])
        def ball(p, rad, flat=1.):
            i0 = np.maximum(((A(p) - rad * 1.5 - s.lo) / D).astype(int), 0); i1 = np.minimum(((A(p) + rad * 1.5 - s.lo) / D).astype(int) + 2, s.n)
            if (i1 <= i0).any(): return
            z = tuple(slice(*v) for v in zip(i0, i1)); d = rad - np.sqrt((X[z] - p[0]) ** 2 + (Y[z] - p[1]) ** 2 + ((H[z] - p[2]) / flat) ** 2); moss[z] = -smin(-moss[z], -d, .022)
        top_ = lambda x, y: s._height(x, y, 1); bot_ = lambda x, y: s._height(x, y, -1)
        grown = np.random.default_rng(8).uniform(0, 6.28, (4, 2)); patch = lambda x, y: sum(np.sin(x * f + g[0]) * np.sin(y * f * 1.1 + g[1]) for f, g in zip((3.1, 4.7, 7.9, 12.), grown)) / 1.6
        for _ in range(1500):
            a_, r_ = q.uniform(0, 6.2832), np.sqrt(q.uniform(0, 1)) * .97; e = np.interp((a_ + np.pi) % (2 * np.pi) - np.pi, s.ang, s.rim); x, y = np.cos(a_) * r_ * e * wide, np.sin(a_) * r_ * e
            if patch(x, y) + .45 * r_ - .1 < 0: continue
            b_ = bot_(x, y)
            if b_ is not None: ball((x, y, b_ + .006), q.uniform(.030, .060), .62)
        for a_ in np.arange(-.25, 3.4, .030):
            hang = max(0., .5 + .8 * np.sin(a_ * 3.1 + 1.) * np.sin(a_ * 7.3 + .4) + .35 * np.sin(a_ * 17.)); hang = (.03 + .25 * hang * q.uniform(.7, 1.1)) * (np.sin(np.clip(a_, .05, 3.09)) * .8 + .2)
            e = np.interp(a_, s.ang, s.rim); d = A([np.cos(a_) * wide, np.sin(a_)]); k0 = e * .84
            while k0 < e * 1.25 and top_(*(d * k0)) is not None: k0 += .012                  # the rim as it came out here
            for f in np.arange(k0 - .15, k0, .03):
                b_ = bot_(*(d * f))
                if b_ is not None: ball((d[0] * f, d[1] * f, b_ + .005), q.uniform(.030, .045), .8)
            p = A([d[0] * (k0 - .006), d[1] * (k0 - .006), -.01]); t = 0; rad = q.uniform(.026, .040)
            while t < hang:
                ball(p + q.normal(0, .006, 3), rad * (1 - .45 * t / hang)); z = top_(p[0], p[1]); p = p - up * .024; p[2] = max(p[2], (z if z is not None else -.02) + .012) if t < .12 else p[2] + .002; t += .024
        moss += .010 * (clods(.024, 21) - .4) + .006 * n3; s.moss = moss; f = np.maximum(soil, moss); f = np.minimum(f, yy + .46); s.f = gaussian_filter(f, .55); s.yy = yy
    def _height(s, x, y, side):
        """How far out its face is there; None past the rim."""
        i, j = int((x - s.lo[0]) / D), int((y - s.lo[1]) / D)
        if not (0 <= i < s.n[0] and 0 <= j < s.n[1]): return None
        c = np.nonzero(s.soil[i, j] > 0)[0]; return None if not len(c) else s.lo[2] + c[-1 if side > 0 else 0] * D
    def place(s, x, y, h): return s.c0 + s.u * x + s.w * y + s.ax * h
    def on(s, a, r, side, out=0.):
        """A spot on one of its faces: by angle and how far out (1: the rim as it was meant)."""
        x, y = np.cos(a) * r * s.reach(a) * s.wide, np.sin(a) * r * s.reach(a); z = s._height(x, y, side); return s.place(x, y, (z if z is not None else (.02 if side > 0 else -.04)) + out * side)
    def solid(s): V, F, *_ = marching_cubes(s.f, 0.); V = V * D + s.lo; return V, F[:, ::-1]
    def cut(s, want):
        """The solid in about so many triangles: places in game space, triangles, which way it faces there, how much moss (0..1), and its own two measures across (metres) for a picture, which run on round the rim."""
        V, F = s.solid(); me = bpy.data.meshes.new('p'); me.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = want / len(F); m.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); v = A([p.co[:] for p in e.vertices]); t = A([x.vertices[:] for x in e.loop_triangles], int); bpy.data.objects.remove(o)
        # (one piece of it: crumbs that came out loose are dropped)
        g = [gaussian_filter(s.f, 1.2 if want > 2000 else 3.)]; g = np.gradient(g[0]); at = ((v - s.lo) / D).T; N = -np.stack([map_coordinates(k, at, order=1, mode='nearest') for k in g], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); wrong = (fn * N[t].mean(1)).sum(1) < 0
        if wrong.mean() > .5: t = t[:, ::-1]
        ms = map_coordinates(s.moss, at, order=1, mode='nearest') - map_coordinates(s.soil, at, order=1, mode='nearest')
        # The picture lies on the underside and on round the rim as one piece, and on the trunk's side as another, each running on down what's steep; they meet along the edge.
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); face = fn[:, 2] / np.maximum(np.linalg.norm(fn, axis=1), 1e-12); mid = v[t].mean(1); back = (face < -.15) & (mid[:, 2] < .02); two = np.unique(t[back]); new = np.full(len(v), -1); new[two] = len(v) + np.arange(len(two)); t = t.copy(); t[back] = new[t[back]]
        side = np.r_[np.ones(len(v)), -np.ones(len(two))]; v = np.r_[v, v[two]]; N = np.r_[N, N[two]]; ms = np.r_[ms, ms[two]]; r = np.hypot(v[:, 0], v[:, 1]); on = 1 + .9 * np.where(side > 0, .17 - v[:, 2], v[:, 2] + .05) * step(.3, .65, r) / np.maximum(r, .2)
        B = np.stack([s.u, s.w, s.ax]); return s.c0 + v @ B, t, N @ B, step(-.006, .010, ms), v[:, :2] * on[:, None], v
