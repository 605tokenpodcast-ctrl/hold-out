"""The headlamp: a woven elastic band round the cuff of the hat, a slider on it, and a small case, tipped down a little, with a raised ring round a reflector and a switch on top.
It goes on the packed survivor in the old one's place, after webbing.py (which the order of doesn't matter for) and before ../../ruff.py and beard.py.

    python art/blender/survivor/lamp.py [where to write]            needs the meshoptimizer package for node in the folder it's run from"""
import json, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import numpy as np
from PIL import Image, ImageDraw; from scipy.ndimage import binary_dilation, gaussian_filter
from gloves import simpler
A = np.array; ART = os.path.join(HERE, '../../../src/art/'); out = sys.argv[1] if len(sys.argv) > 1 else ART; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); X = 2048
B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); pad = lambda k: k + 3 & ~3
G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}; KEYS = (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4))
for k, ty, w in KEYS: s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w).copy(); at += pad(s)
lists = []
for p in G['parts']:
    lists.append([])
    for r in p['runs']: lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)); at += pad(r * 2)
morphs = []
for m in G.get('morphs', []): k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3); at += pad(k * 6); morphs.append((who, by))
rest = B[at:]; num = {p['name']: i for i, p in enumerate(G['parts'])}; P = col['P'] / 32767 * G['size']; uvs = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]; HEAD = head['bones'].index('head'); OURS = ('headlamp', 'lens', 'headband')
# ---- room on the picture: where the old one was, and what lay idle
im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im)
for p, Ls in zip(G['parts'], lists):
    if p['name'] not in OURS: [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1, outline=1) for L in Ls for q in L]
free = ~binary_dilation(np.array(im) > 0, iterations=6)
def room(w, h):
    I = np.pad(free.astype(int), ((1, 0), (1, 0))).cumsum(0).cumsum(1); s = I[h:, w:] - I[:-h, w:] - I[h:, :-w] + I[:-h, :-w]; y, x = np.nonzero(s == w * h)
    if not len(y): sys.exit(f'no room for {w} x {h}')
    x, y = int(x[0]), int(y[0]); free[y:y + h, x:x + w] = False; return x, y, w, h
CASE, BAND, LENS = room(66, 116), room(136, 36), room(60, 60)                          # (the case lies on its side there)
turned = lambda r: r[3] > r[2]
def spot(r, a, b):
    if turned(r): a, b = b, a
    return np.stack([(r[0] + 3 + np.clip(a, 0, 1) * (r[2] - 6)) / X, (r[1] + 3 + np.clip(b, 0, 1) * (r[3] - 6)) / X], -1)
# ---- shapes, each a grid of corners: round it, and from its back to its front
S = {k: dict(v=[], n=[], uv=[], f=[], loose=[], f1=[], f2=[]) for k in OURS}
def add(to, v, n, uv, f, less=()):
    """`less`: its triangles from further off, nearer one first. What's round and has none is thinned by machine, which leaves a ring or a thin band ragged."""
    d = S[to]; k0 = sum(map(len, d['v']))
    def faced(f): f = A(f); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); bad = (fn * n[f].mean(1)).sum(1) < 0; f[bad] = f[bad][:, ::-1]; return f[np.linalg.norm(fn, axis=1) > 1e-12] + k0
    d['f'].append(faced(f)); d['loose'] += [] if less else d['f'][-1:]; [d[k].append(faced(g)) for k, g in zip(('f1', 'f2'), less)]; d['v'].append(v); d['n'].append(unit(n)); d['uv'].append(uv)
def grid(rows, m, closed=True): i = np.arange(m if closed else m - 1); j = (i + 1) % m; return np.concatenate([np.r_[np.c_[a * m + i, a * m + j, (a + 1) * m + i], np.c_[a * m + j, (a + 1) * m + j, (a + 1) * m + i]] for a in range(rows - 1)])
def thin(rows, by, m, closed=True, first=0): i = np.arange(first, m, by); g = A([[a * m + i_ for i_ in i] for a in rows]).ravel(); return g[grid(len(rows), len(i), closed)]
FRONT = A([0, 1.7150, -.1165]); D = unit(A([0, -.20, -1.])); R = A([1., 0, 0]); U = np.cross(D, R); U = U if U[1] > 0 else -U; W, H = .0262, .0178; to = lambda a, b, d: FRONT + np.multiply.outer(a, R) + np.multiply.outer(b, U) + np.multiply.outer(d, D); 
def shell(w, h, prof, m, sq, where, part, paint, less=()):
    """A case: its outline (`sq`: how square), and how far in and out each ring of it goes."""
    t = np.arange(m) / m * 2 * np.pi; ca, sa = np.cos(t), np.sin(t); r = (np.abs(ca) ** sq + np.abs(sa) ** sq) ** (-1 / sq); x, y = ca * r, sa * r; nx, ny = np.sign(ca) * np.abs(x) ** (sq - 1) / w, np.sign(sa) * np.abs(y) ** (sq - 1) / h; l = np.hypot(nx, ny); nx, ny = nx / l, ny / l; v, no, uv = [], [], []
    prof = A(prof); tan = np.gradient(prof[:, :2], axis=0)
    for (inn, d, sharp), q in zip(prof, tan):
        v.append(where(x * w - nx * inn, y * h - ny * inn, np.full(m, d))); o, f = (q[1], q[0]) if sharp == 0 else ((1, 0) if sharp == 1 else (0, 1)); no.append(np.multiply.outer(nx * o, R) + np.multiply.outer(ny * o, U) + f * D); uv.append(paint(x * w - nx * inn, y * h - ny * inn, d))
    add(part, np.concatenate(v), np.concatenate(no), np.concatenate(uv), grid(len(prof), m), less); return v[-1]
on_case = lambda x, y, d: spot(CASE, .5 + x / (2 * W) * .96, .5 - y / (2 * H) * .96)
# inn: how far in from the outline; d: how far out; 1 a side, 2 a face, 0 between
shell(W, H, [(0, -.006, 1), (0, .0088, 1), (.0007, .0108, 0), (.0024, .0122, 0), (.0040, .0126, 2), (H - .0004, .0126, 2)], 32, 4.2, to, 'headlamp', on_case)
RO, RI = .0136, .0112; EDGE = [(0, .0120, 1), (0, .0152, 1), (.0005, .0160, 0), (.0013, .0163, 2), (RO - RI - .0004, .0161, 2), (RO - RI, .0146, 0)]
shell(RO, RO, EDGE, 28, 2, to, 'headlamp', on_case, (thin((0, 2, 4, 5), 2, 28), thin((0, 3, 5), 4, 28)))
m = 28; t = np.arange(m) / m * 2 * np.pi; rr = A([1., .66, .33, 0]); v = np.concatenate([to(np.cos(t) * RI * q * 1.01, np.sin(t) * RI * q * 1.01, np.full(m, .0144 + .0012 * (1 - q * q))) for q in rr]); no = np.concatenate([np.multiply.outer(np.cos(t) * q * .32, R) + np.multiply.outer(np.sin(t) * q * .32, U) + D for q in rr]); uv = np.concatenate([spot(LENS, .5 + np.cos(t) * q * .5, .5 - np.sin(t) * q * .5) for q in rr]); add('lens', v, no, uv, grid(4, m), (thin((0, 2, 3), 2, m), thin((0, 3), 4, m)))
top = lambda a, b, d: FRONT + np.multiply.outer(a, R) + np.multiply.outer(b + .0035, D) + np.multiply.outer(H - .0006 + d, U)
def knob(w, h, hi, where, out_, side, up, dark, less=()):
    t = np.arange(16) / 16 * 2 * np.pi; r = (np.abs(np.cos(t)) ** 4 + np.abs(np.sin(t)) ** 4) ** -.25; x, y = np.cos(t) * r, np.sin(t) * r; rows = [(1, 0, 1), (1, hi * .7, 1), (.86, hi, 0), (0, hi, 2)]; v = np.concatenate([where(x * w * k, y * h * k, np.full(16, d)) for k, d, _ in rows]); no = np.concatenate([(np.multiply.outer(np.cos(t), side) + np.multiply.outer(np.sin(t), up)) * (1, .6, 0)[s - 1 if s else 1] + out_ * (0, .6, 1)[s - 1 if s else 1] for *_, s in rows]); add('headlamp', v, no, spot(CASE, np.full(len(v), dark[0]), np.full(len(v), dark[1])), grid(4, 16), less)
knob(.0058, .0030, .0017, top, U, R, D, (.01, .01))
# ---- the band: lies on the cuff of the hat all the way round, near to and as it is from further off, where a fold may stand out more
hat = np.concatenate([lists[num[k]][i] for k in ('band', 'hat') for i in (0, 1)]); V0, V1, V2 = (P[hat[:, i]] for i in range(3)); AX = A([0, 0, .004])
def out_to(o, d):
    """How far out the hat goes from its middle."""
    e1, e2 = V1 - V0, V2 - V0; h = np.cross(d, e2); a = (e1 * h).sum(1); a = np.where(np.abs(a) < 1e-14, np.nan, a); s = o - V0; u = (s * h).sum(1) / a; q = np.cross(s, e1); w = (q @ d) / a; t = (e2 * q).sum(1) / a; ok = (u > -1e-4) & (w > -1e-4) & (u + w < 1.0001) & (t > 0); return np.nanmax(np.where(ok, t, np.nan)) if ok.any() else np.nan
slope = .175; mid_y = lambda z: 1.6955 - slope * z; Yb = unit(A([0, 1., slope])); m = 56; th = np.arange(m) / m * 2 * np.pi; dirs = np.stack([np.sin(th), 0 * th, -np.cos(th)], 1); dirs[:, 1] = -slope * dirs[:, 2]; HALF = .0112
o = A([0, mid_y(.004), .004]); fine = np.arange(m * 6) / (m * 6) * 2 * np.pi; fd = np.stack([np.sin(fine), slope * np.cos(fine), -np.cos(fine)], 1)
rad = np.nanmax(np.stack([[out_to(o + Yb * y, d) for d in fd] for y in np.linspace(-HALF, HALF, 7)]), 0); rad = np.max([np.roll(rad, k) for k in range(-4, 5)], 0)[::6]        # (nothing stands out through it between its corners either)
# (Stretched over the ribs of the knitting: it doesn't go down between them.)
for _ in range(3): rad = np.maximum(rad, (np.roll(rad, 1) + np.roll(rad, -1)) / 2 - .0002)
rad = np.convolve(np.r_[rad[-2:], rad, rad[:2]], [.1, .2, .4, .2, .1], 'valid') + .0002
base = o + dirs * rad[:, None]; tang = unit(np.roll(base, -1, 0) - np.roll(base, 1, 0)); outw = unit(np.cross(tang, Yb)); outw *= np.sign((outw * dirs).sum(1))[:, None]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[base, base[:1]], axis=0), axis=1))]; print('round', s[-1].round(3))
THICK = .0017; rows = [(-1, -.0015, -1), (-1, THICK * .7, -1), (-.93, THICK, 0), (.93, THICK, 0), (1, THICK * .7, 1), (1, -.0015, 1)]; loop = np.r_[np.arange(m), 0]; v, no, uv = [], [], []
for a, d, e in rows: v.append((base + Yb * HALF * a + outw * d)[loop]); no.append((outw * (1 if e == 0 else .25) + Yb * e)[loop]); k = np.arange(m + 1); z = s / s[-1] * 8; uv.append(spot(BAND, np.abs((z + 1) % 2 - 1), np.full(m + 1, .5 - a * .5)))
add('headband', np.concatenate(v), np.concatenate(no), np.concatenate(uv), grid(len(rows), m + 1, False), (thin((0, 2, 3, 5), 2, m + 1, False), thin((2, 3), 2, m + 1, False)))
def block(i, w, h, hi):
    o2, x, y, z = base[i], tang[i], Yb, outw[i]; knob(w, h, hi, lambda a, b, d: o2 + np.multiply.outer(a, x) + np.multiply.outer(b, y) + np.multiply.outer(d, z), z, x, y, (.01, .99), (thin((0, 1, 3), 4, 16, first=2), thin((1, 3), 4, 16, first=2)))
i = int(round(m * .30)); block(i, .0042, HALF + .0026, .0036); block(m - int(round(m * .30)), .0042, HALF + .0026, .0036)
for k in S: S[k] = {q: np.concatenate(w) if w else np.zeros((0, 3), int) for q, w in S[k].items()}
# ---- the picture
pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); Y = len(nor); q = X // Y; rng = np.random.default_rng(5); big = np.zeros((X, X))
hex_ = lambda h: A([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def put(r, im, high, scale):
    if turned(r): im, high = im.transpose(1, 0, 2), high.T
    x, y, w, h = r; pic[y:y + h, x:x + w] = np.clip(im, 0, 255); gy, gx = np.gradient(high, 1 / scale); nn = unit(np.stack([-gx, gy, np.ones_like(gx)], -1)) * 127.5 + 127.5; y0, x0 = -(-y // q), -(-x // q); ys = slice(y0 * q - y, (y + h) // q * q - y); xs = slice(x0 * q - x, (x + w) // q * q - x); z = nn[ys, xs]; z = z.reshape(z.shape[0] // q, q, z.shape[1] // q, q, 3).mean((1, 3)); nor[y0:y0 + z.shape[0], x0:x0 + z.shape[1]] = z
def over(r): w, h = sorted(r[2:], reverse=True); a, b = np.meshgrid((np.arange(w) - 2.5) / (w - 6), (np.arange(h) - 2.5) / (h - 6)); return a, b
a, b = over(CASE); mx, my = (a - .5) * 2 * W / .96, (.5 - b) * 2 * H / .96; rad_ = np.hypot(mx, my); grain = gaussian_filter(rng.normal(size=a.shape), .6) * 3
t4 = lambda k: (np.abs(mx / (W * k)) ** 4.2 + np.abs(my / (H * k)) ** 4.2) ** (1 / 4.2); rim = step(.90, 1.0, t4(1)); im = hex_('#1f2122') + grain[..., None] + rim[..., None] * 9; gap = np.exp(-((rad_ - RO - .0004) / .0005) ** 2); im *= (1 - .75 * gap)[..., None]; im[rad_ < RO] = hex_('#3a3d3f') + grain[rad_ < RO][:, None] * .6; im[rad_ < RI] = hex_('#0c0d0d')
groove = np.exp(-((np.abs(mx) - .0200) / .0005) ** 2) * (np.abs(my) < .011); im *= (1 - .6 * groove)[..., None]
knobp = (a < .068) & (b < .068); im[knobp] = hex_('#7c3d1c'); slid = (a < .068) & (b > .932); im[slid] = hex_('#191b1c')
put(CASE, im, -groove * .0006 - gap * .0006, .96 * (CASE[3] - 6) / (2 * W))
a, b = over(BAND); rib = .5 + .5 * np.cos(b * 2 * np.pi * 9); thread = gaussian_filter(rng.normal(size=a.shape), (.3, 2.5)) * 9; lines = np.exp(-((np.abs(b - .5) - .2) / .05) ** 2); im = (hex_('#2b2d2f') * (1 - .55 * lines)[..., None] + hex_('#8d8a80') * (.55 * lines)[..., None]) * (.72 + .28 * rib)[..., None] + thread[..., None]; sew = np.minimum(b, 1 - b); im *= (.7 + .3 * step(.0, .07, sew))[..., None]
put(BAND, im, rib * .00025, (BAND[3] - 6) / (2 * HALF))
a, b = over(LENS); r = np.hypot(a - .5, b - .5) * 2; an = np.arctan2(b - .5, a - .5); dish = 60 + 120 * step(.95, .35, r) + 26 * np.cos(an * 12) * step(.95, .6, r) * step(.3, .5, r) + 22 * np.sin(r * 26) * step(.25, .4, r); im = dish[..., None] * A([.94, .98, 1.02]); im = np.where((r > .93)[..., None], 30., im); chip = np.maximum(np.abs(a - .5), np.abs(b - .5)) * 2; im = np.where((r < .30)[..., None], hex_('#b9bdb6'), im); im = np.where((chip < .15)[..., None], hex_('#e9cf62'), im); im = gaussian_filter(im, (.5, .5, 0)); put(LENS, im, r * 0, 1.)
for name, arr, e in (('survivor', pic, 'Q'), ('survivor_n', nor, 'QN')): Image.fromarray(np.clip(arr + .5, 0, 255).astype(np.uint8)).save(out + name + '.webp', quality=int(os.environ.get(e, 90)), method=6)
# ---- into the packed shape
hue = lambda w: pic[np.clip((w[:, 1] * X).astype(int), 0, X - 1), np.clip((w[:, 0] * X).astype(int), 0, X - 1)]
if 'headband' not in num: i = num['lens'] + 1; G['parts'].insert(i, dict(name='headband', at=0, corners=0, runs=[0, 0, 0])); lists.insert(i, [])
cols = {k: [] for k, *_ in KEYS}; runs = []; k = 0; shift = np.full(c, -1); WANT = dict(headlamp=(150, 36), lens=(0, 0), headband=(0, 0))
for p, Ls in zip(G['parts'], lists):
    a, e = p['at'], p['at'] + p['corners']
    if p['name'] in OURS:
        d = S[p['name']]; v, w = d['v'], d['uv']; m = len(v); J = np.zeros((m, 4), int); W8 = np.zeros((m, 4), int); J[:, 0] = HEAD; W8[:, 0] = 255; T = [d['f']] + [np.r_[d[f'f{i + 1}'], simpler(v, d['n'], w, d['loose'], t, i == 1)] if t else d[f'f{i + 1}'] for i, t in enumerate(WANT[p['name']])]
        for z, g in dict(P=np.round(v / G['size'] * 32767), N=np.round(d['n'] * 127), UV=np.round(np.clip((w - G['uv'][0]) / (G['uv'][1] - G['uv'][0]), 0, 1) * 65535), J=J, W=W8, tone=hue(w) if p['name'] == 'headlamp' else np.tile(hue(w).mean(0), (m, 1))).items(): cols[z].append(g.astype(col[z].dtype))
        runs.append([r + k for r in T]); print(p['name'], p['corners'], '->', m, 'triangles', [len(r) for r in Ls], '->', [len(r) for r in T])
    else: m = e - a; [cols[z].append(col[z][a:e]) for z in cols]; shift[a:e] = np.arange(m) + k; runs.append([r - a + k for r in Ls])
    p['at'], p['corners'], p['runs'] = k, m, [r.size for r in runs[-1]]; k += m
assert k < 65536; put_ = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4); blob = b''.join(put_(np.concatenate(cols[z])) for z, *_ in KEYS) + b''.join(put_(r.astype('<u2')) for R_ in runs for r in R_)
for m, (who, by) in zip(G.get('morphs', []), morphs): s = shift[who] >= 0; m['corners'] = int(s.sum()); blob += put_(shift[who[s]].astype('<u2')) + put_(by[s].astype('<i2'))
G['corners'] = k; head['lamped'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', c, '->', k)
