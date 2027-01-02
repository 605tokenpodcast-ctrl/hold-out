"""The axe (Poly Haven's, CC0), a hatchet of the same make, a bush knife, a bow saw with its teeth cut, and the cord round two poles that cross: tools.glb for ../../models.mjs.    python3 2_tools.py [--look]
Held as people.ts holds them: the handle from the right fist to -z, an edge looking down (-y). axe0.npz: 0_axe.py."""
import sys, os, json; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, next(p for p in (HERE + '/../rides', '/home/user/hold-out/3d/art/blender/rides') if os.path.exists(p)))
from hull import *; from scipy.interpolate import PchipInterpolator
REG = json.load(open(HERE + '/places.json')); G = {}; rng = np.random.default_rng(3); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def on(name, along, across):
    """A place on the picture: `along` its strip, 0 to 1 and folded back past that; `across` it."""
    x0, y0, x1, y1 = REG[name]; fold = lambda q: 1 - np.abs(np.mod(q, 2) - 1); along, across = np.broadcast_arrays(np.asarray(along, float), np.asarray(across, float)); return np.stack([(x0 + 1 + fold(np.asarray(along)) * (x1 - x0 - 2)) / 1024, (y0 + 1 + fold(np.asarray(across)) * (y1 - y0 - 2)) / 1024], -1)
# ---- the axe and the hatchet
a = np.load(HERE + '/axe0.npz'); zb, yb = a['v'][:, 2], a['v'][:, 1]; x0, y0, x1, y1 = REG['AXE']; uv = np.column_stack([a['t'][:, 0], 1 - a['t'][:, 1]]) * 640 / 1024
mid = np.interp(zb, [-.282, -.255, -.21, -.165, -.11, -.065, .018, .072, .09, .145, .19, .25, .29, .43], [-.006, -.006, .008, .019, .018, .014, -.003, -.010, -.014, -.0235, -.0262, -.023, -.018, -.018]) # the middle of its handle
def axe(bend, head, thick, zs, tint, name, slim):
    """`bend`: how much of the handle's curve it keeps; `head`: its head's size; zs: where the butt, the head's near side and its far side come; `slim`: its handle as thin as a hand wants it, about 24 by 34 mm, swelling again at the knob and into the eye."""
    y = yb - mid * (1 - bend) - .018 * bend; y = np.where(zb > .285, yb + .018 - .018, y); y = (yb - mid) + mid * bend + .018 * (bend - 1) * 0
    inh = step(.262, .288, zb); x = a['v'][:, 0]; z = np.where(zb > .288, zs[1] + (zb - .288) / (.422 - .288) * (zs[2] - zs[1]), zs[0] + (zb + .282) / (.288 + .282) * (zs[1] - zs[0])); t = thick + (head - thick) * inh; t = t * (1 - (1 - slim) * step(-.285, -.235, zb) * step(.275, .17, zb) - (1 - slim) * .5 * step(-.235, -.285, zb))
    c0 = mid * bend + (.018 - .018 * bend) * 0; yy = c0 + (yb - mid) * t; v = np.column_stack([-x * t, yy, z]); n = unit(np.column_stack([-a['n'][:, 0], a['n'][:, 1], -a['n'][:, 2]]))
    m = M(v, n, a['f'], (1, 1, 1), uv); g = np.cross(v[m.f[:, 1]] - v[m.f[:, 0]], v[m.f[:, 2]] - v[m.f[:, 0]]); w = (g * n[m.f].sum(1)).sum(1) < 0; m.f[w] = m.f[w][:, ::-1]
    low = v[:, 1].min(); m.v[:, 1] += zs[3] - low; wood = (zb < .285) & (uv[:, 1] > .2) & (a['t'][:, 1] < .62); m.c[:] = (.78, .71, .64); m.c[wood] = tint # (its scale a little brown, or it shines like a mirror: kit.ts STEEL)
    # ground bright along its edge: a band of its own, drawn from the edge's own curve
    e = m.v[:, 1]; hz = m.v[:, 2]; E = np.where((zb > .285) & (yb < -.172))[0]; k = np.polyfit(hz[E], e[E], 2); d = lambda p: p[:, 1] - np.minimum(np.polyval(k, p[:, 2]), zs[3] + .03) - .0135 * head / 1.1
    far, near = split(m, lambda p: np.where(p[:, 2] < zs[1], d(p), 1.)); near = near if near.v[:, 1].mean() < far.v[:, 1].mean() else far; rest = [q for q in split(m, lambda p: np.where(p[:, 2] < zs[1], d(p), 1.)) if q.v[:, 1].mean() > near.v[:, 1].mean()][0]
    near.t = on('STEEL', near.v[:, 2] * 3.1 + .3, near.v[:, 1] * 6); near.c[:] = 1.02; G[name] = join([rest, near]); print(name, 'edge', len(near.f))
axe(.38, 1.1, 1.06, (.267, -.358, -.502, -.209), (1., .96, .9), 'axe', .80); axe(.30, .78, .84, (.090, -.243, -.343, -.117), (.80, .68, .56), 'hatchet', .94)
# ---- the knife: one bar of steel through a walnut handle, three brass pins, ground flat to its edge
def knife():
    z = np.linspace(-.068, -.180, 15); s = (-.068 - z) / .112; spine = .0105 - .0085 * step(.62, 1., s) ** 1.2; edge = -.0118 + .0138 * np.clip((s - .60) / .4, 0, 1) ** 2.1; edge[-1] = spine[-1] - .0002; bev = edge + np.minimum(.0092, (spine - edge) * .62); th = np.linspace(.0015, .0009, 15); L = []
    for sx in (1, -1):
        col = lambda y, x: np.column_stack([sx * x, y, z]); flat = np.stack([col(spine, th), col(bev, th)], 1); ground = np.stack([col(bev, th), col(edge, th * 0 + 1e-5)], 1)
        for P, c, nx in ((flat, .62, (sx, 0, 0)), (ground, 1.25, (sx, -.16, 0))):
            q = grid(P, False, (c, c, c)); q.n[:] = unit(np.array(nx, float)); q.t = on('STEEL', -q.v[:, 2] * 2.6, .2 + (q.v[:, 1] + .012) * 9); g = np.cross(q.v[q.f[:, 1]] - q.v[q.f[:, 0]], q.v[q.f[:, 2]] - q.v[q.f[:, 0]]); w = (g * q.n[q.f[:, 0]]).sum(1) < 0; q.f[w] = q.f[w][:, ::-1]; L.append(q)
    top = grid(np.stack([np.column_stack([th, spine, z]), np.column_stack([-th, spine, z])], 1), False, (.8, .8, .8)); top.n[:] = (0, 1, 0); g = np.cross(top.v[top.f[:, 1]] - top.v[top.f[:, 0]], top.v[top.f[:, 2]] - top.v[top.f[:, 0]]); top.f[g[:, 1] < 0] = top.f[g[:, 1] < 0][:, ::-1]; top.t = on('STEEL', -top.v[:, 2] * 2.6, .5 + top.v[:, 0] * 9); L.append(top)
    T = [(-.0700, .0118, -.0118, .0066, 2.2, 2.1), (-.0680, .0132, -.0134, .0082, 2.2, 2.1), (-.055, .0142, -.0152, .0096, 2.2, 2.1), (-.035, .0144, -.0118, .0102, 2.1, 2.), (-.010, .0150, -.0138, .0114, 2.1, 2.), (.018, .0158, -.0156, .0120, 2.1, 2.), (.043, .0146, -.0132, .0112, 2.1, 2.), (.061, .0126, -.0166, .0108, 2.1, 2.), (.0708, .0092, -.0172, .0094, 2.2, 2.1), (.0735, .0060, -.0150, .0068, 2.2, 2.1)]
    zs = np.r_[-.07, -.0685, np.linspace(-.060, .064, 11), .0695, .0722, .0735]; h = hull([(*t, 0., (t[1] + t[2]) / 2) for t in T], zs, 18); R = 19; u = np.tile(np.linspace(0, 1, R), len(zs)); h.t = on('DARKWOOD', (h.v[:, 2] + .07) * 2.9, .08 + .84 * np.abs(2 * u - 1)); h.c[:] = (1.0, 1.06, 1.12); P = h.v.reshape(len(zs), R, 3)
    ends = [fan(P[0][:-1], (0, 0, -1), (.7, .66, .62)), fan(P[-1][:-1], (0, 0, 1), (.8, .76, .72))]
    for e in ends: e.t = on('DARKWOOD', .4 + e.v[:, 1] * 4, .5 + e.v[:, 0] * 8)
    L += [h] + ends; prof = lambda zz: np.interp(zz, [t[0] for t in T], [t[3] for t in T])
    for zz in (-.046, .002, .050):
        for sx in (1, -1): d = lathe([(.0031, 0), (.0029, .0006), (0.0001, .0007)], 9, (1, 1, 1), 50, 'x'); d = outward(d) if sx > 0 else d.mirror(); d.n = np.where(np.abs(d.n[:, :1]) > .5, np.array([[sx, 0, 0]]), d.n); d.move((sx * (prof(zz) - .00015), .001, zz)); d.tint('#c89a4e'); d.c *= 3.; d.t = on('STEEL', .3 + d.v[:, 2] * 3, .4 + d.v[:, 1] * 8); L.append(d)
    # the bar itself, seen along the top and the bottom of the handle
    for s, k in ((1, 1), (-1, 2)):
        q = np.array([(x, s * 0 + np.interp(zz, [t[0] for t in T], [t[k] for t in T]) + s * .00025, zz) for zz in np.linspace(-.068, .070, 10) for x in (-.0015, .0015)]).reshape(10, 2, 3); q = grid(q, False, (.55, .55, .55)); q.n[:] = (0, s, 0); g = np.cross(q.v[q.f[:, 1]] - q.v[q.f[:, 0]], q.v[q.f[:, 2]] - q.v[q.f[:, 0]]); w = g[:, 1] * s < 0; q.f[w] = q.f[w][:, ::-1]; q.t = on('STEEL', q.v[:, 2] * 3, .5); L.append(q)
    return join(L)
G['knife'] = knife()
# ---- the bow saw: a bent tube, red, a rubber grip on its near end, slotted ends with a bolt through each, a lever that stretches the blade, and teeth by fours with a raker between
def saw():
    K = np.array([(.0185, -.052), (.012, -.030), (.000, .002), (-.022, .046), (-.055, .090), (-.100, .1185), (-.160, .1345), (-.250, .1412), (-.350, .1420), (-.440, .1395), (-.520, .1280), (-.585, .1055), (-.640, .0740), (-.683, .0340), (-.706, -.010), (-.714, -.046)]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(K, axis=0), axis=1))]; f = PchipInterpolator(s, K); u = np.linspace(0, s[-1], 42); zy = f(u); path = np.column_stack([0 * u, zy[:, 1], zy[:, 0]]); n = 10; L = []
    def pipe(path, r, reg, scale, col, caps=False, around=1.):
        m = tube(path, r, n, (1, 1, 1), caps=False); k = len(path); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; a = np.tile(np.arange(n + 1) / n, k); m.t = on(reg, np.repeat(run, n + 1) * scale, around * np.abs(2 * a - 1)); m.c[:] = np.repeat(np.asarray(col, float).reshape(-1, 3) * np.ones((k, 1)), n + 1, 0) if np.ndim(col) > 1 else col; L.append(m)
        if caps:
            for i, d in ((0, path[0] - path[1]), (-1, path[-1] - path[-2])): e = fan(m.v.reshape(k, n + 1, 3)[i][:-1], d, (.5, .5, .5)); e.t = on(reg, .5 + e.v[:, 0] * 2, .5 + e.v[:, 1] * 2); L.append(e)
        return m
    pipe(path, np.array([(.0078, .0108)] * len(path)), 'PAINT', 1.35, np.array([1., 1, 1]))
    # rubbed through to the steel where it's been leant and knocked: bands over the paint at its bends, with ragged ends
    g = np.linspace(.024, .150, 24); gp = f(g); ribs = np.where(np.arange(24) % 2, .0008, 0) * (np.arange(24) > 1) * (np.arange(24) < 22); r = np.column_stack([.0112 + ribs, .0142 + ribs]); r[0] = r[-1] = (.0088, .0118); pipe(np.column_stack([0 * g, gp[:, 1], gp[:, 0]]), r, 'RUBBER', 3., (1.6, 1.6, 1.6))
    for at in (.385, .47): q = np.linspace(at, at + .008, 2); w = f(q); pipe(np.column_stack([0 * q, w[:, 1], w[:, 0]]), np.array([(.0081, .0111)] * 2), 'PLASTIC', 3., (1.7, 1.66, 1.55))
    def part(m, reg, c, k=3.): m.t = on(reg, m.v[:, 2] * k + .4, .5 + m.v[:, 1] * 6 + m.v[:, 0] * 5); m.c[:] = c; L.append(m)
    for zz, yy, lean in ((.0195, -.054, .12), (-.7145, -.055, -.06)): # the slotted ends, and a bolt through each with its nut
        for sx in (1, -1): part(box((sx * .0042, yy - .002, zz), (.0020, .036, .0165), .0008, R=rot('x', lean)), 'STEEL', .62)
        b = lathe([(.0001, .0128), (.0044, .0126), (.0052, .0108), (.0052, .0052)], 6, axis='x'); part(outward(b).move((0, yy - .0095, zz)), 'STEEL', .9); b2 = b.copy().mirror(); part(b2, 'STEEL', .8)
    lev = np.array([(0, -.052, .0300), (0, -.030, .0355), (0, .004, .0330), (0, .036, .0200), (0, .050, .0120)]); lev[:, 2] += .003; t0 = len(L); q = tube(lev, np.array([(.0062, .0016)] * 5), 8, (1, 1, 1)); part(q, 'STEEL', .75); part(box((0, -.054, .0262), (.0060, .010, .016), .001), 'STEEL', .6)
    # the blade: from bolt to bolt; its teeth in fours, and a raker in the gap
    a, b = .0225, -.7185; top, root = -.0535, -.0705; h = .00045; zz = np.linspace(a, b, 2)
    for sx in (1, -1):
        P = np.array([[(sx * h, top, z), (sx * h, root, z)] for z in np.linspace(a, b, 8)]); q = grid(P, False, (.74, .74, .74)); q.n[:] = (sx, 0, 0); F = [(0, 1, 2)]; V = [[], [], []]; cc = []; z = a - .004; i = 0
        v, c = [], []
        while z > b + .012:
            kind = i % 6; w = .0066; off = sx * h + (0 if kind in (4, 5) else (.0005 if kind % 2 else -.0005)); tip = -.0785 if kind < 4 else -.0768
            if kind == 5: z -= .0035; i += 1; continue # (the gullet)
            tri = [(sx * h, root, z), (sx * h, root, z - w), (off, tip, z - w / 2)] if kind != 4 else [(sx * h, root, z), (sx * h, root, z - w * .8), (off, tip, z - w * .15)]
            v += tri; c += [(.74,) * 3, (.74,) * 3, (1.1,) * 3]; z -= w; i += 1
        t = M(v, np.tile((sx, 0, 0), (len(v), 1)), np.arange(len(v)).reshape(-1, 3), np.array(c)); g = np.cross(t.v[t.f[:, 1]] - t.v[t.f[:, 0]], t.v[t.f[:, 2]] - t.v[t.f[:, 0]])[:, 0] * sx < 0; t.f[g] = t.f[g][:, ::-1]
        g = np.cross(q.v[q.f[:, 1]] - q.v[q.f[:, 0]], q.v[q.f[:, 2]] - q.v[q.f[:, 0]])[:, 0] * sx < 0; q.f[g] = q.f[g][:, ::-1]
        for m in (q, t): m.t = on('STEEL', -m.v[:, 2] * 1.9, .15 + (m.v[:, 1] - root) * 26); m.c *= (1 - .22 * step(-.3, -.72, m.v[:, 2]) * step(-.06, -.05, m.v[:, 1]))[:, None]; m.c *= np.where(m.v[:, 1:2] < -.074, 1., np.array([[.86, .80, .73]])); L.append(m)
    return join(L)
G['saw'] = saw()
# ---- cord round two poles that cross, one along x and one along y, each 4.5 cm half through: four turns over each diagonal, a reef knot and two cut ends
def lash():
    L = []; r = .0050; n = 6
    def rope(p, rad=r, c=1.):
        m = tube(p, rad, n, (1, 1, 1), caps=True); k = len(p); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; a = np.tile(np.arange(n + 1) / n, k); m.t[:k * (n + 1)] = on('CORD', np.repeat(run, n + 1) * 2.6, a * .96 + .02); m.t[k * (n + 1):] = on('CORD', .1, .5); m.c[:] = c; L.append(m)
    for s in (1, -1):
        d = np.array([1, s, 0]) / 2 ** .5; o = np.array([-s, 1, 0]) / 2 ** .5; turns = 4; t = np.linspace(0, 2 * np.pi * turns, 15 * turns + 1); k = t / (2 * np.pi); side = (k / turns - .5) * .0102 * turns * .93 + .0016 * np.sin(t * .5 + s); grow = r * (.96 if s > 0 else 1.9) + .0007 * np.sin(t * 1.7)
        bow_ = 1 / (1 + 1.4 * np.abs(np.sin(t))) * 0 + 1.; X = (.0610 + grow) * np.cos(t); Z = (.0455 + grow * np.where(s > 0, 1, 1)) * np.sin(t); rope(np.outer(X, d) + np.outer(side * bow_, o) + np.column_stack([0 * t, 0 * t, Z]), c=.96 if s > 0 else 1.)
    z = .0655; a = np.linspace(-.3, np.pi + .3, 9); rope(np.column_stack([.0085 * np.cos(a) - .001, .0070 * np.sin(a) - .002, z + .0035 * np.sin(2 * a)])); rope(np.column_stack([.0085 * np.cos(a) + .001, -.0070 * np.sin(a) + .002, z + .0020 - .0035 * np.sin(2 * a)]))
    rope(np.array([(.008, .001, z + .002), (.020, -.008, z - .001), (.028, -.024, .0605), (.031, -.040, .0560)]), np.array([r, r, r, r * 1.15])); rope(np.array([(-.008, .000, z + .002), (-.016, -.010, z + .001), (-.019, -.024, .0625), (-.017, -.036, .0605)]), np.array([r, r, r, r * 1.15]))
    return join(L)
G['lash'] = lash()
# ---- the bow, in parts since it bends (acts/gather.ts): its grip, its top to -z and the string to +y; a limb's inner length, from its foot; and the outer one, out to its horn tip
def bowpart(table, zs, R, face, sides, tint=(1., 1., 1.), long=1.7, over=(), bow_=lambda z: 0 * z):
    """Squarish along z. What faces the string or away from it is `face`, its sides `sides`: two lengths of the picture. `over`: stretches of something else wound or glued on, (from, to, strip, colour, thicker)."""
    T = [(*t, *((0., (t[1] + t[2]) / 2))) for t in sorted(table)]; h = hull(T, np.sort(zs), R); h.v[:, 1] += bow_(h.v[:, 2]); P = h.v.reshape(len(zs), R + 1, 3); L = []
    nx = np.abs(h.n[:, 0]).reshape(len(zs), R + 1).mean(0); strip_ = np.r_[(nx[1:] + nx[:-1]) / 2 > .72, False]; h.t = on(face, -h.v[:, 2] * long + .03, .5 + h.v[:, 0] * 11); t2 = on(sides, -h.v[:, 2] * long + .21, .5 + h.v[:, 1] * 11); f = strip_[(h.f % (R + 1)).min(1)]; h.c[:] = tint
    a, b = h.pick(~f), h.copy(); b.t = t2; b = b.pick(f); L += [a, b]
    for e, d in ((P[0], -1), (P[-1], 1)): q = fan(e[:-1], (0, 0, d), np.array(tint) * .7); q.t = on(sides, .5 + q.v[:, 1] * 5, .5 + q.v[:, 0] * 8); L.append(q)
    for z0, z1, strip, c, fat in over:
        zz = np.linspace(z0, z1, max(2, int(abs(z1 - z0) / .012) + 1)); g = lambda i: PchipInterpolator([t[0] for t in T], [t[i] for t in T]); top, bot, hw, nt, nb = [g(i)(zz) for i in range(1, 6)]; f2 = fat * np.r_[.35, np.ones(len(zz) - 2), .35] if len(zz) > 2 else np.full(2, fat)
        w = hull([(z, a + k, b - k, c_ + k, n1 * .9, n2 * .9, 0., (a + b) / 2) for z, a, b, c_, n1, n2, k in zip(zz, top, bot, hw, nt, nb, f2)], zz, R); u = np.tile(np.linspace(0, 1, R + 1), len(zz)); w.t = on(strip, (w.v[:, 2] - z0) * (5.5 if strip == 'WIND' else 3.2), np.abs(2 * u - 1) * .96 + .02); w.c[:] = c; w.v[:, 1] += bow_(w.v[:, 2]); L.append(w)
    return join(L)
ser = (.20, .13, .085) # dark thread
G['bowgrip'] = bowpart([(-.2, .0030, -.0110, .0180, 5, 5), (-.15, .0045, -.0115, .0178, 4.5, 4.5), (-.11, .0125, -.0105, .0155, 3.2, 3.2), (-.075, .0195, -.0100, .0132, 2.8, 2.8), (-.05, .0205, -.0115, .0122, 2.6, 2.6), (-.01, .0185, -.0150, .0128, 2.3, 2.3), (.03, .0215, -.0135, .0135, 2.3, 2.3), (.06, .0225, -.0110, .0138, 2.6, 2.6), (.11, .0125, -.0105, .0155, 3.2, 3.2), (.15, .0045, -.0115, .0178, 4.5, 4.5), (.2, .0030, -.0110, .0180, 5, 5)], np.r_[-.2, np.linspace(-.17, .17, 18), .2], 16, 'DARKWOOD', 'DARKWOOD', (1., 1.05, 1.1), 1.7,
    [(-.045, .060, 'LEATHER', (1.15, 1.1, 1.05), .0016), (-.052, -.043, 'WIND', ser, .0019), (.058, .067, 'WIND', ser, .0019)], lambda z: .17 * np.clip(np.abs(z) - .07, 0, None) ** 2 / .26 + .004 * step(.1, .2, np.abs(z)))
G['bowlimb'] = bowpart([(-.276, .0060, -.0058, .0146, 5, 5), (-.13, .0068, -.0064, .0168, 5, 5), (0., .0072, -.0070, .0181, 5, 5), (.03, .0066, -.0064, .0181, 5, 5)], np.array([-.276, -.2, -.13, -.06, 0., .03]), 12, 'WOOD', 'DARKWOOD', (.66, .58, .52), 1.3, [(-.022, .012, 'WIND', (.30, .055, .04), .0010), (-.030, -.021, 'WIND', ser, .0011)], lambda z: .46 * np.clip(-z, 0, .262) * (np.clip(-z, 0, .262) - .262) - .12 * np.clip(z, 0, 1) * -1)
k = lambda z: np.interp(-z, [0, .05, .143, .19, .215, .253, .262], [0, .001, .001, -.003, -.0075, -.0185, -.0215]); z = np.array([-.262, -.255, -.246, -.240, -.222, -.20, -.17, -.143, -.09, -.04, .012])
G['bowtip'] = bowpart([(q, k(q) + h, k(q) - h, w, n, n) for q, h, w, n in zip(z, [.0022, .0040, .0036, .0046, .0046, .0046, .0048, .0050, .0054, .0057, .0058], [.0030, .0054, .0050, .0072, .0078, .0086, .0097, .0106, .0122, .0136, .0146], [2.5, 3, 3, 4, 4.5, 5, 5, 5, 5, 5, 5])], z, 12, 'WOOD', 'DARKWOOD', (.66, .58, .52), 1.3, [(-.262, -.236, 'RUBBER', (2.2, 1.9, 1.6), .0006), (-.236, -.226, 'WIND', (.30, .055, .04), .0008)])
q = tube([(0, 0, 0), (0, 0, -.25), (0, 0, -.5)], .00125, 5, (1, 1, 1), caps=False); q.t = on('CORD', -q.v[:, 2] * 2, np.tile(np.arange(6) / 5, 3)); q.c[:] = (.95, .92, .86); G['bowstring'] = q
# ---- the quiver, its foot at 0 and its mouth up: one hide rolled and laced down its side, a cap sewn in below, a rolled rim, two straps with a buckle each
def quiver(LONG=0.5):
    L = []; n = 18; wide = lambda y: np.interp(y, [0, .012, .05, .26, LONG - .05, LONG], [.040, .0435, .0455, .050, .0548, .0575]); a = np.linspace(0, 2 * np.pi, n + 1)
    def skin(ys, off, c, reg='LEATHER', wave=0., k=3.8, inside=False):
        P = np.array([[((wide(y) + o + wave * np.sin(3 * q + y * 21) * np.sin(y * 9 + q)) * np.cos(q), y, (wide(y) + o + wave * np.sin(3 * q + y * 21) * np.sin(y * 9 + q)) * .78 * np.sin(q)) for q in a] for y, o in zip(ys, off)]); m = grid(P[:, :-1], True, (1, 1, 1)); m = m if (m.n * m.v * [1, 0, 1]).sum() > 0 else m.flip(); m = m.flip() if inside else m
        m.t = on(reg, np.repeat(ys, n + 1) * k, np.tile(6. * np.arange(n + 1) / n, len(ys))); m.c[:] = np.repeat(np.asarray(c, float).reshape(-1, 3) * np.ones((len(ys), 1)), n + 1, 0); L.append(m); return m
    ys = np.array([.006, .03, .06, .10, .15, .20, .25, .30, .35, LONG - .03, LONG]); ys = np.unique(ys[ys <= LONG]); dark = 1.15 - .45 * np.exp(-ys / .03) - .25 * np.exp(-(LONG - ys) / .03); skin(ys, 0 * ys, dark[:, None] * np.array([.86, .80, .75]), wave=.0016)
    skin(np.array([LONG, LONG - .03, LONG - .09]), np.array([-.005, -.006, -.008]), np.array([[.35] * 3, [.12] * 3, [.03] * 3]), inside=True); bed = fan([(.045 * np.cos(q), LONG - .085, .035 * np.sin(q)) for q in a[:-1]], (0, 1, 0), (.03, .03, .03)); bed.t = on('LEATHER', .5 + bed.v[:, 0], .5); L.append(bed)
    cap = fan([(.040 * np.cos(q), .004, .0312 * np.sin(q)) for q in a[:-1]], (0, -1, 0), (.5, .46, .42)); cap.t = on('LEATHER', .3 + cap.v[:, 0] * 3, .5 + cap.v[:, 2] * 6); L.append(cap)
    def roll(y, r, c): # a welt round it
        q = np.linspace(0, 2 * np.pi, n + 1); P = np.array([[((wide(y) + r * .4 + r * np.cos(t)) * np.cos(w), y + r * np.sin(t), (wide(y) * .78 + r * .4 + r * np.cos(t)) * np.sin(w)) for t in np.linspace(0, 2 * np.pi, 7)[:-1]] for w in q]); m = grid(P, True, c); cen = np.repeat(np.array([[(wide(y) + r * .4) * np.cos(w), y, (wide(y) * .78 + r * .4) * np.sin(w)] for w in q]), 7, 0); m = m if ((m.v - cen) * m.n).sum() > 0 else m.flip(); m.t = on('LEATHER', np.repeat(q, 7) * .7, np.tile(np.arange(7) / 6 * .5, n + 1)); L.append(m)
    roll(LONG, .0042, (.52, .46, .42)); roll(.008, .0038, (.46, .42, .38)); roll(.052, .0016, (.5, .45, .41))
    for y in (.13, .37 if LONG > .4 else LONG - .07): # straps, and the buckle on each where it's seen, out at the side
        skin(np.array([y - .0095, y - .009, y + .009, y + .0095]), np.array([.0005, .0026, .0026, .0005]), np.array([[.34, .30, .27]] * 4)); w = .25
        for dy, dz, sy, sz in ((.0105, 0, .0022, .020), (-.0105, 0, .0022, .020), (0, .0095, .019, .0022), (0, -.0095, .019, .0022), (0, 0, .0016, .019)): b = box((wide(y) + .0044, y + dy, dz), (.0024, sy, sz), .0006); b.t = on('STEEL', b.v[:, 2] * 3 + .2, .5 + b.v[:, 1]); b.c[:] = (1.5, 1.15, .62); L.append(b)
    for i in range(int((LONG - .075) / .0125)): # laced down its side
        y = .064 + i * .0125; q = 2.25
        if min(abs(y - .13), abs(y - (.37 if LONG > .4 else LONG - .07))) < .012: continue
        o = np.array([np.cos(q), 0, .78 * np.sin(q)]); out = unit(np.array([np.cos(q) * .78, 0, np.sin(q)])); t = np.cross([0, 1, 0], out); m = tube([o * wide(y) + t * .0055 + out * .0002 + [0, -.0032, 0], o * wide(y) + out * .0016, o * wide(y) - t * .0055 + out * .0002 + [0, .0032, 0]], .0011, 4, (1, 1, 1), caps=False); m.t = on('CORD', .1 + m.v[:, 1], .5); m.c[:] = (1.1, 1.0, .85); L.append(m)
    return join(L)
G['quiver'] = quiver()
# ---- what you cook in: a spun steel pot with a lid and a wire to carry it by (lying down, `pot`; and up, without its lid, `potup`), a cast iron pan, a steel mug
def spun(runs, seg, reg, c=(1., 1., 1.), turns=4., k=16., shape=None):
    """Turned round +y from lines of (radius, height), from the outside's foot round to the inside; each line smooth, a crease between one and the next. `c`: a colour, or one from (radius, height)."""
    a = np.linspace(0, 2 * np.pi, seg + 1); out = []; run0 = 0.
    for pr in runs:
        pr = np.asarray(pr, float); d = np.gradient(pr, axis=0); nr = np.column_stack([d[:, 1], -d[:, 0]]); nr /= np.linalg.norm(nr, axis=1)[:, None]; q = run0 + np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]; run0 = q[-1]; cs, sn = np.cos(a), np.sin(a)
        V = np.stack([np.outer(pr[:, 0], cs), np.outer(pr[:, 1], 0 * cs + 1), np.outer(pr[:, 0], sn)], -1).reshape(-1, 3); N = np.stack([np.outer(nr[:, 0], cs), np.outer(nr[:, 1], 0 * cs + 1), np.outer(nr[:, 0], sn)], -1).reshape(-1, 3); R = seg + 1
        F = np.array([t for i in range(len(pr) - 1) for j in range(seg) for t in (((i * R + j), (i + 1) * R + j, (i + 1) * R + j + 1), (i * R + j, (i + 1) * R + j + 1, i * R + j + 1))]); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F[np.linalg.norm(g, axis=1) > 1e-10]; g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); w = (g * N[F[:, 0]] + g * N[F[:, 1]]).sum(1) < 0; F[w] = F[w][:, ::-1]
        col = np.array([c(r, y) for r, y in pr], float) if callable(c) else np.tile(np.asarray(c, float), (len(pr), 1)); m = M(V, N, F, np.repeat(col, R, 0)); m.t = on(reg, np.tile(a / (2 * np.pi) * turns, len(pr)), np.repeat(q, R) * k)
        if shape: m.v = shape(m.v)
        out.append(m)
    return join(out)
def arc(cx, cy, r, a0, a1, n): t = np.radians(np.linspace(a0, a1, n)); return [(cx + r * np.cos(q), cy + r * np.sin(q)) for q in t]
def wire(P, r, c=.62, n=6, caps=True):
    P = np.asarray(P, float); m = tube(P, r, n, (1, 1, 1), caps=caps); m.t = on('STEEL', m.v.sum(1) * 3, .5 + .3 * np.sin(np.arange(len(m.v)))); m.c[:] = c; return m
def bit(m, c, reg='STEEL', k=4.): m.t = on(reg, m.v[:, 2] * k + .3, .4 + m.v[:, 1] * k + m.v[:, 0] * k); m.c[:] = c; return m
def potbody(seg, inside):
    R = .0965; st = .62; runs = [[(.0001, .0012), (.045, .0010), (.0725, .0006)], [(.0725, .0006)] + arc(.0790, .0150, .0146, -84, -4, 6) + [(.0945, .040), (.0955, .070), (R, .102), (R + .0002, .1215)]]
    for y in (.104, .1085): runs[1] += [(R + .0001, y - .0012), (R + .0009, y), (R + .0001, y + .0012)]
    runs[1] = runs[1][:1] + sorted(runs[1][1:], key=lambda p: p[1]); runs += [arc(R + .0016, .1242, .0030, -140, 150, 9)]; runs += [[(R - .0011, .1255), (R - .0014, .090), (.0935, .040), (.0885, .012), (.078, .0042), (.040, .0030), (.0001, .0030)]] if inside else []
    f = lambda r, y: (st * (1 if y > .0008 else .5),) * 3 if not (inside and r < .0955 and y > .0028 and r < np.interp(y, [0, .012, .04, .125], [.0885, .0886, .0936, .0955])) else (.55 * (.35 + .65 * y / .125),) * 3
    L = [spun(runs, seg, 'STEEL', f)]
    for s in (1, -1): # an ear each side, its two rivets, and the eye the wire goes through
        L.append(bit(box((s * (R + .0019), .106, 0), (.0024, .030, .017), .0010), .62)); L.append(bit(box((s * (R + .0050), .1135, 0), (.0052, .010, .0062), .0016), .58))
        for y in (.0965, .1030): L.append(bit(ball((s * (R + .0030), y, 0), .0023, seg=6, rows=4), .95))
    return L, R
def pot():
    L, R = potbody(32, False); lid = [[(R + .0036, .1216), (R + .0046, .1252), (R + .0040, .1278), (R + .0018, .1290), (R - .0040, .1290)], [(R - .0040, .1290), (R - .0085, .1276), (.0800, .1290), (.0715, .1352), (.0600, .1392), (.0400, .1424), (.0200, .1440), (.0001, .1444)]]; L.append(spun(lid, 32, 'STEEL', lambda r, y: (.64 if y > .1282 else .5,) * 3))
    L.append(wire([(-.0215, .1428, 0), (-.0220, .1500, 0), (-.0185, .1590, 0), (-.0090, .1630, 0), (.0090, .1630, 0), (.0185, .1590, 0), (.0220, .1500, 0), (.0215, .1428, 0)], .0023, .66))
    L.append(bit(tube([(-.0100, .1630, 0), (-.0085, .1631, 0), (.0085, .1631, 0), (.0100, .1630, 0)], np.array([.0032, .0062, .0062, .0032]), 10, (1, 1, 1)), (.62, .50, .42), 'DARKWOOD'))
    for s in (1, -1): L.append(bit(box((s * .0215, .1432, 0), (.0095, .0022, .0130), .0008), .7))
    t = np.linspace(0, np.pi, 17); L.append(wire(np.column_stack([(R + .0075) * np.cos(t), .1135 - .030 * np.sin(t) ** .8, .1130 * np.sin(t)]), .0021, .60)); return join(L)
def potup():
    L, R = potbody(28, True); t = np.linspace(0, np.pi, 17); L.append(wire(np.column_stack([(R + .0070) * np.cos(t) * np.where(np.abs(np.cos(t)) > .999, 1, .96), .1135 + .1315 * np.sin(t), 0 * t]), .0023, .55)); m = join(L)
    k = 1 - step(.055, .100, m.v[:, 1] + .008 * np.sin(np.arctan2(m.v[:, 2], m.v[:, 0]) * 3)); out = np.hypot(m.v[:, 0], m.v[:, 2]) > np.interp(m.v[:, 1], [0, .004, .012, .04, .125], [0, .06, .0887, .0940, .0957]); k = k * out; m.c = m.c * (1 - k[:, None] * (1 - np.array([.16, .115, .085]))); return m
G['pot'] = pot(); G['potup'] = potup()
def pan():
    dark = np.array([.40, .365, .335])
    def lips(v): # drawn out to pour from, either side
        a = np.arctan2(v[:, 2], v[:, 0]); k = (np.exp(-((a - np.pi / 2) / .16) ** 2) + np.exp(-((a + np.pi / 2) / .16) ** 2)) * step(.030, .047, v[:, 1]); q = v.copy(); q[:, [0, 2]] *= 1 + .065 * k[:, None]; q[:, 1] -= .0035 * k; return q
    runs = [[(.0001, .0016), (.0800, .0016), (.0870, .0016)], [(.0870, .0016), (.0885, .0002), (.0930, .0002), (.0955, .0016)], [(.0955, .0016), (.1010, .0060), (.1120, .0250), (.1225, .0420), (.1262, .0425)], [(.1262, .0425), (.1285, .0450), (.1283, .0478), (.1260, .0488), (.1237, .0478)], [(.1237, .0478), (.1170, .0350), (.1060, .0160), (.0995, .0078), (.0930, .0055), (.0500, .0050), (.0001, .0050)]]
    P = spun(runs, 36, 'IRON', lambda r, y: dark * (1.15 if .044 < y else .62 if r < .1237 and y > .0049 and y < .008 else 1.), 3., 17., lips); flat = (P.n[:, 1] > .9) & (P.v[:, 1] < .012); P.t[flat] = on('IRON', P.v[flat, 0] * 3.8 + .5, P.v[flat, 2] * 17 + .5); L = [P]
    def bar(st, c=dark): # (x, y, half wide, half thick)
        st = np.array(st, float); u = np.linspace(0, 1, len(st)); f = PchipInterpolator(u, st)(np.linspace(0, 1, 2 * len(st))); m = tube(np.column_stack([f[:, 0], f[:, 1], 0 * u.repeat(2)]), np.column_stack([f[:, 2], f[:, 3]]), 10, (1, 1, 1)); ext = np.ptp(m.v, axis=0)
        return bit(m, c, 'IRON', 5.), ext
    h, e = bar([(.112, .032, .018, .0052), (.124, .0405, .0128, .0052), (.145, .0470, .0100, .0048), (.190, .0535, .0098, .0046), (.232, .0560, .0122, .0044), (.248, .0562, .0148, .0042)]); L.append(h); t = np.linspace(0, 2 * np.pi, 19)
    L.append(bit(tube(np.column_stack([.2745 - .0305 * np.cos(t), .0560 - .004 * (1 - np.cos(t)) / 2, .0108 * np.sin(t) * (1 - .15 * np.cos(t))]), .0045, 7, (1, 1, 1), caps=False), dark * 1.05, 'IRON', 5.))
    t = np.linspace(-.9, .9, 9); L.append(bit(tube(np.column_stack([-.117 - .0210 * np.cos(t * 1.55), .0425 + 0 * t, .034 * np.sin(t * 1.55)]), np.array([.0052, .0045, .0042, .0042, .0042, .0042, .0042, .0045, .0052]), 8, (1, 1, 1)), dark, 'IRON', 5.)); print('pan handle', e); return join(L)
G['pan'] = pan()
def mug():
    R = .0405; st = .78; f = lambda r, y: (st if r > R - .0016 or y < -.0445 else .5 * (.35 + .65 * (y + .045) / .09),) * 3
    runs = [[(.0001, -.0440), (.0330, -.0440), (.0345, -.0452)], [(.0345, -.0452), (.0375, -.0450), (.0396, -.0425), (R, -.036), (R, .036), (R, .0425)], arc(R + .0006, .0440, .0016, -120, 170, 6), [(R - .0011, .0440), (R - .0014, .02), (R - .0016, -.036), (.036, -.0425), (.0001, -.0428)]]
    L = [spun(runs, 24, 'STEEL', f, 2.)]; L.append(bit(tube([(R - .001, .030, 0), (R + .010, .0305, 0), (R + .022, .0240, 0), (R + .0260, .006, 0), (R + .0225, -.012, 0), (R + .012, -.0225, 0), (R - .001, -.0240, 0)], np.array([(.0042, .0015)] * 7), 8, (1, 1, 1)), .7)); return join(L)
G['mug'] = mug()
G = {k: welded(m) for k, m in G.items()}
for k, m in G.items():
    keep = m.c.copy(); shaded({k: m}, rays=40, far=.03 if k != 'lash' else .02, least=.35)
glb(HERE + '/tools.glb', G)
for k, m in G.items(): print(k, len(m.v), 'corners', len(m.f), 'triangles', m.v.min(0).round(3), m.v.max(0).round(3), round(float(m.c.max()), 2))
