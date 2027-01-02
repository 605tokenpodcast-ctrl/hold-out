"""The soles of your boots: a welt sewn round, a layered edge, a heel block with an arch before it, and a lugged tread, cut as it shows in your prints (../../prints.py: a herringbone between two rows of slanting
lugs, a solid toe and a solid heel). One is made and the other is its mirror image, on the same piece of the picture. It goes into the packed survivor in the old soles' place, any time after gloves.py.

    python art/blender/survivor/sole.py [folder]     needs shapely, and the meshoptimizer package for node in the folder it's run from"""
import json, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(HERE, '../..')]
import numpy as np
from PIL import Image, ImageDraw; from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter, map_coordinates; from scipy.spatial import cKDTree
from shapely.geometry import Polygon, LineString, box; from shapely import constrained_delaunay_triangles
from gloves import simpler, packed; from anatomy import noise, smooth_noise, rgb, smax; import figure as f
A = np.array; ART = os.path.join(HERE, '../../../src/art/'); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
# ---- a right foot's own space: x outward, y up, z back; the toe at -.217, the ankle over 0
DEEP, HEEL, FORE, ARCH = .0048, .010, -.050, .0105                                             # how deep the tread is, where the heel starts and the ball ends, and how high the arch is
WIDE = ([-.215, -.19, -.14, -.08, 0, .05, .078], [.022, .039, .052, .053, .043, .041, .030])
from scipy.interpolate import PchipInterpolator
mid = lambda z: .006 * step(0, -.15, z)
def edge(x, z): return smax(np.abs(x - mid(z)) - PchipInterpolator(*WIDE)(np.clip(z, -.215, .078)), np.maximum(-.217 - z, z - .081), .030)
def outline():
    """Its edge, as a polygon."""
    pts = []
    for a in np.linspace(0, 2 * np.pi, 720, endpoint=False):
        d = A([np.sin(a) * .06, np.cos(a) * .15]); lo, hi = 0., 1.6
        for _ in range(30): m = (lo + hi) / 2; x, z = A([.003, -.068]) + d * m; lo, hi = (m, hi) if edge(A([x]), A([z]))[0] < 0 else (lo, m)
        pts.append(A([.003, -.068]) + d * lo)
    return Polygon(pts)
O = outline(); lift = lambda z: .012 * step(-.13, -.22, z); arch = lambda z: ARCH * step(FORE - .004, FORE + .012, z) * (z < HEEL)
V, N, UV, ISL, T, LOW = [], [], [], [], [], []
def put(v, n, uv, isl, t, far=None):
    """`far`: whether it's for near by (False), for further off (True) or for both (None)."""
    k = sum(len(x) for x in V); V.append(A(v, float)); N.append(A(n, float)); UV.append(A(uv, float)); ISL.append(np.full(len(v), isl)); T.append(A(t) + k); LOW.append(np.full(len(t), {None: 0, False: 1, True: 2}[far]))
def grid(a, b, flip): return [q for i in range(a - 1) for j in range(b - 1) for q in ([[i * b + j, i * b + j + 1, (i + 1) * b + j], [(i + 1) * b + j, i * b + j + 1, (i + 1) * b + j + 1]] if not flip else [[i * b + j, (i + 1) * b + j, i * b + j + 1], [(i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]])]
# ---- the edge all round, in four strips: outsole, midsole, welt (how high, and how far out over the tread's edge; the lines between the layers are only in the picture)
PROFILE = A([[DEEP, 0], [.0240, .0012], [.0250, .0052], [.0297, .0054], [.0314, -.006]])
along_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PROFILE, axis=0), axis=1))]
loop = A(O.exterior.coords)[:-1]; loop = loop[::-1] if Polygon(loop).exterior.is_ccw else loop; loop = np.roll(loop, -int(loop[:, 1].argmin()), 0)
back = int(loop[:, 1].argmax()); half = [int(np.abs(loop[a:b, 1] + .075).argmin()) + a for a, b in ((0, back), (back, len(loop)))]; ring = np.r_[loop, loop[:1]]; out_ = np.roll(loop, -1, 0) - np.roll(loop, 1, 0); out_ = unit(np.stack([-out_[:, 1], out_[:, 0]], 1)); out_ *= np.sign(((loop - A([.003, -.068])) * out_).sum(1).mean()); PARTS = 5
def turned(p, n):
    """`n` places along it, closer together where it turns."""
    d = np.diff(p, axis=0); l = np.linalg.norm(d, axis=1); a = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); w = np.r_[0, np.cumsum(l + .030 * np.abs(np.gradient(a)))]; s = np.r_[0, np.cumsum(l)]; at = np.interp(np.linspace(0, w[-1], n), w, s); return np.stack([np.interp(at, s, p[:, k]) for k in (0, 1)], 1), at
for isl, (a, b) in enumerate(zip([0, half[0], back, half[1]], [half[0], back, half[1], len(loop)]), 1):
    p = ring[a:b + 1]
    # (Where the heel starts there's a wall, so two places there.)
    q, s = turned(p, 13); i = int(np.abs(q[:, 1] - HEEL).argmin()); near = lambda z: A([np.interp(z, *(lambda o: (p[o, 1], p[o, k]))(np.argsort(p[:, 1]))) for k in (0, 1)])
    if abs(q[i, 1] - HEEL) < .02: q[i] = near(HEEL - 1e-5); j = i + (1 if q[i + 1, 1] > HEEL else -1); q[j] = near(HEEL + 1e-5); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    n = out_[cKDTree(loop).query(q)[1]]
    rows = []                                                                                 # a hard corner has two rows, one for each side of it
    for k in range(len(PROFILE) - 1): rows += [(k, k), (k + 1, k)]
    v, nn, uv = [], [], []
    for r, seg in rows:
        y, out = PROFILE[r]; d = PROFILE[seg + 1] - PROFILE[seg]; m = unit(A([d[0], -d[1]])); up = lift(q[:, 1]) + (arch(q[:, 1]) * (1 - r) if r < 2 else 0) * (1 if r == 0 else 0)
        v.append(np.stack([q[:, 0] + n[:, 0] * out, y + up, q[:, 1] + n[:, 1] * out], 1)); nn.append(np.stack([n[:, 0] * m[0], np.full(len(q), m[1]), n[:, 1] * m[0]], 1)); uv.append(np.stack([s, np.full(len(q), along_[r])], 1))
    v, nn, uv = np.concatenate(v), np.concatenate(nn), np.concatenate(uv); w = len(q); tri = []
    for k in range(0, len(rows), 2): tri += [[a + k * w for a in t_] for t_ in grid(2, w, False)]
    tri = A(tri); fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-12; flip = (fn * nn[tri].sum(1)).sum(1) < 0; tri[flip] = tri[flip][:, ::-1]; put(v, nn, uv, isl, tri[ok])
# ---- the tread
def flat(poly, y, far=None, up=None):
    """A flat piece of the underside, looking down."""
    for g in getattr(poly, 'geoms', [poly]):
        t = [A(q.exterior.coords)[:3] for q in constrained_delaunay_triangles(g).geoms]; p = A(t).reshape(-1, 2); u, inv = np.unique(np.round(p, 7), axis=0, return_inverse=True); inv = inv.ravel().reshape(-1, 3); q = u[inv]; cw = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0]); inv[cw < 0] = inv[cw < 0][:, ::-1]
        put(np.stack([u[:, 0], (up or lift)(u[:, 1]) + y, u[:, 1]], 1), np.tile([0, -1., 0], (len(u), 1)), u, 0, inv, far)
def slices(poly, zs):
    """Cut across, for it to bend with the foot."""
    zs = [-1, *zs, 1]; return [q for a, b in zip(zs, zs[1:]) for q in [poly.intersection(box(-1, a, 1, b))] if q.area > 1e-8]
C = A([[mid(z), z] for z in np.linspace(-.24, .1, 200)]); BAND = .0155
def strip(a, b): return Polygon(np.r_[C + [a, 0], (C + [b, 0])[::-1]])
LUGS = []
def region(zone, pitch, first):
    for k in range(-3, 16):
        z0 = first + k * pitch
        for sd in (-1, 1):
            # Toward the toe in the middle; outside, toward the toe again at the edge.
            inner = Polygon([(0, z0), (.03 * sd, z0 + .017), (.03 * sd, z0 + pitch + .017), (0, z0 + pitch)]); z1 = z0 + BAND * .567
            outer = Polygon([(BAND * sd, z1), (.1 * sd, z1 - .042), (.1 * sd, z1 - .042 + pitch), (BAND * sd, z1 + pitch)])
            for p, a, b in ((inner, 0, BAND), (outer, BAND, .1)):
                from shapely.affinity import affine_transform
                q = p.intersection(box(*sorted((a * sd, b * sd))[:1], -1, sorted((a * sd, b * sd))[1], 1)).buffer(-.00135, join_style='mitre'); q = Polygon([(x + mid(z), z) for x, z in q.exterior.coords]) if not q.is_empty else q; q = q.intersection(zone)
                for g in getattr(q, 'geoms', [q]):
                    if g.area > 3.2e-5: LUGS.append(g.simplify(.0007))
TOE = LineString([(-.1, -.1845), (mid(-.19), -.1935), (.1, -.1845)]); TAIL = LineString([(-.1, .056), (0, .066), (.1, .056)])
def side_of(line, ahead): c = list(line.coords); return Polygon(c + [(c[-1][0], -1 if ahead else 1), (c[0][0], -1 if ahead else 1)])
toe, tail = O.intersection(side_of(TOE, True)), O.intersection(side_of(TAIL, False)); LUGS += [toe.simplify(.0005), tail.simplify(.0005)]
region(O.intersection(box(-1, -1, 1, FORE)).difference(side_of(TOE, True).buffer(.0027)), .0225, -.2); region(O.intersection(box(-1, HEEL + .0002, 1, 1)).difference(side_of(TAIL, False).buffer(.0027)), .0165, HEEL + .0015)
for g in LUGS:
    p = A(g.exterior.coords)[:-1]; p = p if g.exterior.is_ccw else p[::-1]; top = Polygon(p).buffer(-.0005, join_style='mitre'); e = A(top.exterior.coords)[:-1]; e = e if top.exterior.is_ccw else e[::-1]
    flat(top, 0, False)
    for i in range(len(p)):
        a, b = p[i], p[(i + 1) % len(p)]; l = np.linalg.norm(b - a)
        if l < 2e-4: continue
        t = (b - a) / l; n = A([t[1], -t[0]]); hit = lambda q: e[np.linalg.norm(e - q, axis=1).argmin()]; c, d = hit(a), hit(b); pts = [a, b, d, c]; m = unit(A([n[0], -.1, n[1]])); q = A([[x, lift(z) + y, z] for (x, z), y in zip(pts, (DEEP, DEEP, 0, 0))]); tri = A([[0, 1, 2], [0, 2, 3]]); fn = np.cross(q[1] - q[0], q[2] - q[0]); tri = tri if fn @ m > 0 else tri[:, ::-1]; put(q, np.tile(m, (4, 1)), [a, b, d, c], 0, tri, False)
cuts = list(np.arange(-.20, FORE, .025)) + [FORE - .004, FORE + .004, FORE + .012]
for q in slices(O.intersection(box(-1, -1, 1, HEEL)), cuts): flat(q, DEEP, False, lambda z: lift(z) + arch(np.minimum(z, HEEL - 1e-6)))
flat(O.intersection(box(-1, HEEL, 1, 1)), DEEP, False)
for q in slices(O.intersection(box(-1, -1, 1, HEEL)), [-.17, -.11, FORE - .004, FORE + .012]): flat(q, .0006, True, lambda z: lift(z) + arch(np.minimum(z, HEEL - 1e-6)))
flat(O.intersection(box(-1, HEEL, 1, 1)), .0006, True)
xs = A(O.intersection(LineString([(-1, HEEL), (1, HEEL)])).coords)[:, 0]; y0, y1 = .0006, DEEP + ARCH; put([[xs[0], y0, HEEL], [xs[1], y0, HEEL], [xs[1], y1, HEEL], [xs[0], y1, HEEL]], np.tile([0, 0, -1.], (4, 1)), [[xs[0], HEEL], [xs[1], HEEL], [xs[1], HEEL - .012], [xs[0], HEEL - .012]], 0, [[0, 1, 2], [0, 2, 3]] if np.cross(A([xs[1] - xs[0], 0, 0]), A([0, 1., 0]))[2] < 0 else [[2, 1, 0], [3, 2, 0]])
v, n, uv, isl, t, low = map(np.concatenate, (V, N, UV, ISL, T, LOW)); print('one sole:', len(v), 'corners,', (low != 2).sum(), 'triangles near by;', (low != 1).sum(), 'before it is made simpler')
if '--clay' in sys.argv:
    sys.path.insert(0, '/tmp/work'); from ras import view, sheet; near = low != 2; M = [(v * [1, 1, 1], t[near], n, None)]; c = (0, .015, -.068)
    sheet([view(M, a, e, c, .17, 900, 700)[0] for a, e in ((0, -89), (200, -35), (60, 12), (150, 50))], 2, '/tmp/c.jpg'); sys.exit()

# ---- what's there
out = sys.argv[1] if len(sys.argv) > 1 else ART; X = 2048; B = open(ART + 'survivor.bin', 'rb').read(); nh = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + nh]); pad = lambda k: k + 3 & ~3
if not head.get('gloved'): sys.exit('run gloves.py first')
if head.get('soled'): sys.exit('already has them')
G = head['groups'][0]; c = G['corners']; at = 4 + nh; col = {}; KEYS = (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4))
for k, ty, w in KEYS: s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G.get('morphs', []): k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; gi = next(i for i, p in enumerate(G['parts']) if p['name'] == 'sole'); old = G['parts'][gi]; span = slice(old['at'], old['at'] + old['corners']); uvs = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]
# ---- room on the picture, where no other part is
def drawn(tris, w, wide=1): im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(w[j] * X) for j in q], fill=1, outline=1) for q in tris]; return np.array(im) > 0
used = np.zeros((X, X), bool)
for p, L in zip(G['parts'], lists):
    if p['name'] != 'sole': used |= drawn(L[0], uvs)
was = drawn(lists[gi][0], uvs); free = ~binary_dilation(used, iterations=6); free[:6] = free[-6:] = False; free[:, :6] = free[:, -6:] = False
SC = .72; sized = uv * np.where(isl == 0, 1., SC)[:, None]; spot = packed(isl, sized, t, free[::2, ::2] & free[1::2, 1::2] & free[1::2, ::2] & free[::2, 1::2], None) * 2
# ---- what's painted on it: how high and what colour, at a place on the flat
S_ = 6000.; W_, H_ = 800, 1900; im = Image.new('L', (W_, H_)); dr = ImageDraw.Draw(im); to = lambda q: (A(q) + [.0665, .2235]) * S_
for g in LUGS: dr.polygon([tuple(q) for q in to(g.exterior.coords)], fill=1)
lug = np.array(im) > 0; inside = distance_transform_edt(lug) / S_; outside = distance_transform_edt(~lug) / S_; shade_ = gaussian_filter(lug.astype(float), .0022 * S_)
mix = lambda a, b, k: a + (rgb(b) - a) * np.clip(k, 0, 1)[:, None]
def tread(q):
    x, z = q.T; g = to(q)[:, ::-1].T; get = lambda m: map_coordinates(m, g, order=1, mode='nearest'); o = np.stack([x, x * 0, z], 1); i, e, sh = get(inside), get(outside), get(shade_); up = i > 0; mud = smooth_noise(o, 26, 5); fine = noise(o, 240); c_ = np.tile(rgb('#2a2622'), (len(q), 1)) * (1 + .18 * mud + .16 * fine)[:, None]
    worn = step(.02, .0, np.hypot((x - .012) / 2.2, z + .125) - .02) + step(.02, 0, np.hypot((x - .018) / 1.6, z - .064) - .012); c_ = mix(c_, '#4b453c', up * (.34 + .3 * mud + .35 * worn)); c_ = mix(c_, '#6a5f50', up * .5 * bump(i, .0006, .0007))             # scuffed paler where it's stood on, and at the lugs' edges
    pit = ~up & ((z < FORE) | (z > HEEL)); c_ = np.where(pit[:, None], c_ * (1 - .62 * np.clip(sh, 0, .9))[:, None], c_); c_ = mix(c_, '#57482f', pit * step(.05, .55, smooth_noise(o, 34, 9) + .25) * .62)                                                                       # earth packed in the grooves
    bridge = ~pit & ~up; c_ = mix(c_, '#151310', bridge * .5 * (bump(np.abs(x - mid(z)), .016, .0012) + bump(x - mid(z), 0, .0012))); h = .00012 * fine - .0010 * bridge * (bump(np.abs(x - mid(z)), .016, .0012) + bump(x - mid(z), 0, .0012)); return c_, h
def rim(q, k):
    s, a = q.T; o = np.stack([s, a, s * 0 + k], 1); mud = smooth_noise(o, 22, 6); fine = noise(o, 260); y = np.interp(a, along_, PROFILE[:, 0]); welt_ = a > along_[1]; c_ = np.tile(rgb('#26221e'), (len(q), 1)) * (1 + .2 * mud + .14 * fine)[:, None]; c_ = mix(c_, '#4a4137', .45 * step(-.2, .7, mud) * ~welt_); lines = bump(y, .0138, .0006) * ~welt_ + .6 * bump(y, .0188, .0004) * ~welt_
    c_ = mix(c_, '#0d0b09', .85 * lines + .8 * bump(a, along_[1], .0006)); c_ = mix(c_, '#5e5140', .6 * step(.014, .005, y + .004 * mud)); c_ = mix(c_, '#44301f', .85 * welt_); st = bump(a, along_[3] + .0042, .00075) * step(-.25, .2, np.sin(s * 2 * np.pi / .0058)) * welt_; c_ = mix(c_, '#a98d5f', .85 * st); c_ = mix(c_, '#1a120b', .5 * bump(a, along_[3] + .0042, .0016) * welt_ * (1 - st))
    return c_, .0001 * fine - .0011 * lines - .0005 * bump(a, along_[3] + .0042, .0016) * welt_ + .0006 * st
paint = np.zeros((X, X, 3)); big = np.full((X, X, 3), (128., 128., 255.)); mask = np.zeros((X, X), bool)
for k in range(PARTS):
    me = isl == k; M_, *_ = np.linalg.lstsq(np.c_[sized[me], np.ones(me.sum())], spot[me], rcond=None); inv = np.linalg.inv(M_[:2]); size = np.sqrt(abs(np.linalg.det(M_[:2]))); own = binary_dilation(drawn(t[isl[t[:, 0]] == k], spot / X), iterations=5) & ~used; y, x = np.nonzero(own); fun = tread if k == 0 else lambda q: rim(q, k); by = 1. if k == 0 else SC
    get = lambda a, b: fun(((np.stack([x + .5 + a, y + .5 + b], 1) - M_[2]) @ inv) / by); n4 = [get(a, b) for a, b in ((.5, 0), (-.5, 0), (0, .5), (0, -.5))]; paint[y, x] = np.clip(np.mean([q[0] for q in n4], 0), 0, 1) * 255; hx, hy = (n4[0][1] - n4[1][1]) * size * by, (n4[2][1] - n4[3][1]) * size * by; nn = unit(np.stack([-hx, hy, np.ones(len(hx))], 1)); big[y, x] = np.round((nn * .5 + .5) * 255); mask |= own; print('piece', k, round(size * by / 1000, 2), 'dots a mm')
pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); lum = lambda q: ((q / 255) ** 2.2 @ [.2126, .7152, .0722]).mean(); print('light:', round(lum(pic[was]), 4), 'before,', round(lum(paint[mask]), 4), 'now')
new = pic.copy(); new[was & ~mask & ~binary_dilation(used, iterations=4)] = 26; new[mask] = paint[mask]; nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); Y = len(nor); small = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((Y, Y), Image.BOX)).astype(float); m2 = np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).resize((Y, Y), Image.BOX)) > 100; nor[m2] = small[m2]
for name, q, e in (('survivor', new, 'Q'), ('survivor_n', nor, 'QN')): was_ = os.path.getsize(ART + name + '.webp'); Image.fromarray(q.round().astype(np.uint8)).save(out + name + '.webp', quality=int(os.environ.get(e, 86)), method=6); print(name, was_, '->', os.path.getsize(out + name + '.webp'))
m_ = np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).resize((1024, 1024), Image.BOX)) / 255.; tone = np.stack([gaussian_filter(np.asarray(Image.fromarray((new[..., k] * mask).astype(np.float32)).resize((1024, 1024), Image.BOX)), 7.) for k in range(3)], 2) / np.maximum(gaussian_filter(m_, 7.), 1e-3)[..., None]; xy = np.clip(spot / 2, 0, 1023).astype(int); hue = np.round(np.clip(tone[xy[:, 1], xy[:, 0]], 0, 255))
# ---- into the packed survivor
P = col['P'] / 32767 * G['size']; far = t[low != 1]; runs = [t[low != 2], simpler(v, n, spot / X, far, 260, True), simpler(v, n, spot / X, far, 70, True)]; cols = {k: [] for k, *_ in KEYS}; idx = [[], [], []]; k0 = old['at']
for q_, s in ((f.L, -1.), (f.R, 1.)):
    use = np.unique(np.concatenate([r.ravel() for r in runs])); too = np.zeros(len(v), int); too[use] = np.arange(len(use)); turn = A([[np.cos(.1), 0, np.sin(.1)], [0, 1, 0], [-np.sin(.1), 0, np.cos(.1)]]); w = v[use] @ turn + [q_['ankle'][0] * s, 0, q_['ankle'][2]]; nw = n[use] @ turn; w[:, 0] *= s; nw[:, 0] *= s
    o = P[span]; mine = np.flatnonzero(np.sign(o[:, 0]) == np.sign(q_['ankle'][0])); d, i = cKDTree(o[mine][:, [0, 2]]).query(w[:, [0, 2]], k=6); wd = 1 / np.maximum(d, .004); full = np.zeros((len(w), len(head['bones'])))
    for j in range(6):
        for b in range(4): np.add.at(full, (np.arange(len(w)), col['J'][span][mine[i[:, j]], b]), wd[:, j] * col['W'][span][mine[i[:, j]], b])
    full /= full.sum(1)[:, None]; J = np.argsort(-full, axis=1)[:, :4]; w8 = np.take_along_axis(full, J, 1); w8 = np.round(w8 / w8.sum(1)[:, None] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    for key, z in dict(P=np.round(w / G['size'] * 32767), N=np.round(nw * 127), UV=np.round(np.clip((spot[use] / X - G['uv'][0]) / (G['uv'][1] - G['uv'][0]), 0, 1) * 65535), J=J, W=w8, tone=hue[use]).items(): cols[key].append(z.astype(col[key].dtype))
    [idx[L].append((too[r] if s > 0 else too[r][:, ::-1]) + k0) for L, r in enumerate(runs)]; k0 += len(w); lo = w[w[:, 1].argmin()]; print('foot', s, 'lowest', round(float(w[:, 1].min()), 4), 'from', w.min(0).round(3), 'to', w.max(0).round(3), 'before', o[mine].min(0).round(3), o[mine].max(0).round(3))
grown = k0 - old['at'] - old['corners']; end = span.stop; move = lambda i: np.where(i >= end, i + grown, i); put_ = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4); assert c + grown < 65536
blob = b''.join(put_(np.concatenate([col[q][:old['at']], *cols[q], col[q][end:]]).astype(col[q].dtype)) for q, *_ in KEYS)
for i, (p, L) in enumerate(zip(G['parts'], lists)):
    L = [np.concatenate(r) for r in idx] if i == gi else [move(r) for r in L]; print(p['name'], [len(r) for r in L]) if i == gi else None; p['runs'] = [r.size for r in L]; blob += b''.join(put_(r.astype('<u2')) for r in L)
    if i == gi: p['corners'] += grown
    elif p['at'] >= end: p['at'] += grown
for m, (who, by) in zip(G.get('morphs', []), morphs): keep = (who < old['at']) | (who >= end); m['corners'] = int(keep.sum()); blob += put_(move(who[keep]).astype('<u2')) + put_(by[keep].astype('<i2'))
G['corners'] = c + grown; head['soled'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', c, '->', c + grown)
