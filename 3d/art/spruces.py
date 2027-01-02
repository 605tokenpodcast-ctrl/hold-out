"""What the spruces wear: their boughs as seen from above AND from the side, laid shoot by shoot from photographs of real ones (Poly Haven's fir_tree_01, CC0), and the snow that lies on them.

    python spruces.py <folder with fir_tree_01_twig_diff_2k.jpg, _twig_alpha_2k.png and _twig_nor_gl_2k.jpg> [folder to look at it in] [cells...]

Writes ../src/art/spruces.webp (colour, and how much of a dot is covered), spruces_n.webp (which way each needle faces) and spruces_s.webp (snow: how light, and in its alpha how deep).
A spruce's bough is broad and flat on top, and a curtain of side shoots hangs from it. A card seen from above alone is a thin line from where you stand, so each bough of blender/spruces.py is
a top (`top1`, `top2`, `small`: stem at the bottom middle) with one or more cards on edge under it (`side1`, `side2`, `thin`: stem from the left end, what hangs from it below). `leader` is a
treetop with its cones, `dead` the bare lower twigs with beard lichen. CELLS says where each lies; `boughs.py` (which cuts the shoots out) still makes the boughs laid on roofs and beds."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom
from boughs import TWIG, turned

A = np.array; look = sys.argv[2] if len(sys.argv) > 2 else None; only = sys.argv[3:]; art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art')
N, X, PX = 2048, 2, 820                                                               # the picture's size, how much finer it's drawn, and its dots to a metre
#        left, top, wide, high; where the stem starts in it (dots from its left, from its top)
CELLS = dict(top1=(0, 0, 720, 900, 360, 890), top2=(720, 0, 720, 900, 360, 890), leader=(1440, 0, 360, 900, 180, 894), small=(1440, 1324, 608, 724, 304, 716),
             side1=(0, 900, 1000, 424, 8, 84), side2=(1000, 900, 1048, 424, 8, 84), thin=(0, 1324, 1000, 360, 8, 84), dead=(0, 1684, 1000, 364, 8, 150), shoots=(1006, 1330, 432, 356, 0, 0))
FINE = 0.64                                                                              # dots here (drawn finer) to one of the photograph: needles 1.6 cm long
def unit(v): return v / max(1e-9, float(np.hypot(*v)))

# ---- Where the wood goes, in metres from the foot of the stem: (points, 0 the stem, 1 a side branch, 2 a shoot; how far it is toward you, -1..1, for a side view)
def line(r, p, a, l, bend, jitter=0.05, step=0.018):
    n = max(3, int(l / step)); pts = [A(p, float)]; p = A(p, float)
    for _ in range(n): a = a + bend / n + r.normal(0, jitter); p = p + A([np.sin(a), np.cos(a)]) * l / n; pts.append(p)
    return A(pts)
def from_above(seed, L, spread, every=0.050):
    r = np.random.default_rng(seed); stem = line(r, (0, 0), r.normal(0, 0.03), L, 0, 0.022); out = [(stem, 0, 0)]; y, s = 0.10 * L, r.choice([-1, 1])
    while y < L * 0.97:
        s = -s; t = y / L; i = min(len(stem) - 2, int(t * len(stem))); a = np.radians(r.uniform(50, 64) - 16 * t); end = min(1, t + 0.16)
        reach = spread * (min(1, end / 0.42) ** 0.75 * max(0, min(1, (1.05 - end) / 0.5)) ** 0.8 + 0.06); l = reach / np.sin(a) * r.uniform(0.62, 1.10); q = line(r, stem[i], s * a, l, -s * r.uniform(0.1, 0.6)); out.append((q, 1, 0)); e = r.choice([-1, 1]); u = 0.025 + 0.02 * r.random()
        while u < l - 0.03:
            e = -e; j = min(len(q) - 2, int(u / l * len(q))); d = q[j + 1] - q[j]; b = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(34, 52)); out.append((line(r, q[j], b, np.clip((0.035 + 0.27 * (l - u)) * r.uniform(0.7, 1.25), 0.035, 0.12), -e * r.uniform(0.1, 0.5)), 2, 0)); u += r.uniform(0.7, 1.3) * 0.026
        y += r.uniform(0.6, 1.4) * every
    return out
def from_aside(seed, L, hang, every=0.020, full=1.0):
    """The stem runs to the right (here x is along it and y up). Branches go off it toward you and away, forward and down, and droop the more the longer they are; short shoots stand up along its back."""
    r = np.random.default_rng(seed); n = 50; t = np.linspace(0, 1, n + 1); stem = np.stack([t * L, 0.010 * np.sin(t * 7 + r.uniform(0, 6)) + 0.055 * np.clip((t - 0.78) / 0.22, 0, 1) ** 2], 1); out = [(stem, 0, 0)]; x = 0.07 * L; side = 1
    gap = lambda q: 1 - 0.55 * (np.sin(q * 23 + seed * 1.7) > 0.72)                       # a branch here and there was lost
    while x < L * 0.985:
        side = -side; u = x / L; i = min(n - 1, int(u * n)); deep = hang * (min(1, (u + 0.1) / 0.42) ** 0.8 * max(0, min(1, (1.10 - u) / 0.62)) ** 0.9); l = deep * r.uniform(0.55, 1.15) * gap(u)
        if r.random() < full and l > 0.02:
            a = np.radians(r.uniform(104, 136) - 30 * u); q = line(r, stem[i], a, l, np.radians(r.uniform(6, 34)), 0.06); out.append((q, 1, side * r.uniform(0.3, 1))); e = r.choice([-1, 1]); w = 0.02
            while w < l - 0.015:
                e = -e; j = min(len(q) - 2, int(w / l * len(q))); d = q[j + 1] - q[j]; b = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(26, 50)); m = np.clip((0.03 + 0.25 * (l - w)) * r.uniform(0.7, 1.3), 0.03, 0.09); out.append((line(r, q[j], b, m, np.radians(r.uniform(0, 25))), 2, out[-1][2] if out[-1][1] else 0)); w += r.uniform(0.7, 1.3) * 0.030
        x += r.uniform(0.6, 1.4) * every
    for k in np.arange(0.10 * L, 0.97 * L, 0.030): i = min(n - 1, int(k / L * n)); out.append((line(r, stem[i] - A([0, 0.006]), np.radians(r.uniform(20, 74)), r.uniform(0.03, 0.065), np.radians(-20)), 2, 0.2))
    return out
def treetop(seed, L):
    r = np.random.default_rng(seed); stem = line(r, (0, 0), 0, L, 0, 0.012); out = [(stem, 0, 0)]; y = 0.04
    while y < L * 0.93:
        for s in (-1, 1):
            if r.random() < 0.10: continue
            t = y / L; i = min(len(stem) - 2, int(t * len(stem))); l = (0.175 * (1 - t) ** 0.62 + 0.03) * r.uniform(0.72, 1.14); a = s * np.radians(r.uniform(56, 76) - 26 * t); q = line(r, stem[i] + A([0, r.uniform(-0.02, 0.02)]), a, l, -s * np.radians(r.uniform(15, 50))); out.append((q, 1, r.uniform(-1, 1))); e = 1; u = 0.02
            while u < l - 0.02: e = -e; j = min(len(q) - 2, int(u / l * len(q))); d = q[j + 1] - q[j]; out.append((line(r, q[j], np.arctan2(*d) + e * np.radians(r.uniform(30, 48)), np.clip(0.03 + 0.2 * (l - u), 0.03, 0.07), 0), 2, 0)); u += 0.028
        y += r.uniform(0.6, 1.4) * (0.040 + 0.03 * y / L)
    return out
def bare(seed, L):
    """Twigs that died in the shade long ago: no needles, forking and broken."""
    r = np.random.default_rng(seed); out = []
    def grow(p, a, l, order):
        q = line(r, p, a, l, np.radians(r.uniform(-12, 30)), 0.10); out.append((q, order, 0))
        if order < 3:
            u = 0.12 * l + 0.02
            while u < l * 0.96: j = min(len(q) - 2, int(u / l * len(q))); d = q[j + 1] - q[j]; grow(q[j], np.arctan2(*d) + r.choice([-1, 1]) * np.radians(r.uniform(30, 68)), min(0.21, (l - u) * r.uniform(0.22, 0.55)) + 0.02, order + 1); u += r.uniform(0.5, 1.5) * (0.055 if order == 0 else 0.045)
    grow((0, 0), np.radians(101), L, 0); return out

# ---- Laying the photographed shoots along it.
class Sheet:
    def __init__(s, name, seed):
        _, _, w, h, fx, fy = CELLS[name]; s.col, s.face, s.cov = np.zeros((h * X, w * X, 3), np.float32), np.zeros((h * X, w * X, 3), np.float32), np.zeros((h * X, w * X), np.float32); s.r = np.random.default_rng(seed + 50); s.fx, s.fy, s.W = fx * X, fy * X, PX * X; s.size = (h * X, w * X)
    def at(s, p): return s.fx + p[0] * s.W, s.fy - p[1] * s.W
    def lay(s, p, a, size, foot, tip, deep):
        """Lays the shoot nearest to `size` (m) on what's there, which it shades by `deep`. `foot`, `tip`: how light it is from end to end."""
        r, px = s.r, size * s.W; far = np.abs([t['long'] * FINE - px for t in TWIG]); k = int(r.choice(np.argsort(far)[:6])); c, n, o, up, (fx, fy) = turned(k, np.clip(px, TWIG[k]['long'] * FINE * 0.62, TWIG[k]['long'] * FINE * 1.25), np.degrees(a), bool(r.integers(2)))
        X0, Y0 = s.at(p); x0, y0 = int(round(X0 - fx)), int(round(Y0 - fy)); h, w = o.shape; pad = 14; H, W = s.size; col, face, cov = s.col, s.face, s.cov
        sx0, sy0, sx1, sy1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x0 + w + pad), min(H, y0 + h + pad)
        if deep and sx1 > sx0 and sy1 > sy0:
            big = np.zeros((h + 2 * pad, w + 2 * pad), np.uint8); big[pad:-pad, pad:-pad] = o * 255; big = np.asarray(Image.fromarray(big).filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
            col[sy0:sy1, sx0:sx1] *= 1 - deep * np.clip(big[sy0 - y0 + pad:sy1 - y0 + pad, sx0 - x0 + pad:sx1 - x0 + pad] * 2.0, 0, 1)[..., None]
        cx0, cy0, cx1, cy1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
        if cx1 <= cx0 or cy1 <= cy0: return
        q = slice(cy0 - y0, cy1 - y0), slice(cx0 - x0, cx1 - x0); d = slice(cy0, cy1), slice(cx0, cx1); a_ = o[q][..., None]; u = up[q]; warm = r.normal(0, 0.05) + 0.10 * u ** 2 * (tip > foot)
        col[d] = col[d] * (1 - a_) + c[q] * a_ * (foot + (tip - foot) * u ** 1.3) * np.concatenate([1 + warm, 1 + 0 * warm, 1 - warm], -1); face[d] = face[d] * (1 - a_) + n[q] * a_; cov[d] = cov[d] * (1 - a_[..., 0]) + a_[..., 0]
    def dress(s, q, tone, deep, first=0.0, tip=1.5):
        """Shoots end to end along a branch, the outermost first, since each year's needles lie over the foot of the next."""
        r = s.r; run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); l = run[-1]; on = lambda u: A([np.interp(u, run, q[:, 0]), np.interp(u, run, q[:, 1])]); end = l; last = True
        while end > first * l + 0.012:
            size = min(end - first * l * 0.5, r.uniform(0.062, 0.10)); a, b = on(max(0, end - size)), on(end); own = tone * r.uniform(0.86, 1.14); s.lay(a, np.arctan2(*(b - a)), size, own * (0.5 if last else 0.72), own * (tip if last else 0.95), deep); end -= size * 0.8; last = False
    def wood(s, q, w0, w1, tone, hue=(0.075, 0.055, 0.042)):
        pts = [s.at(p) for p in q]; col, face, cov = s.col, s.face, s.cov; H, W = s.size
        for i in range(len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]; w = max(1.6, (w0 + (w1 - w0) * i / len(pts)) * s.W); bx0, bx1, by0, by1 = max(0, int(min(x0, x1) - w - 2)), min(W, int(max(x0, x1) + w + 3)), max(0, int(min(y0, y1) - w - 2)), min(H, int(max(y0, y1) + w + 3))
            if bx1 <= bx0 or by1 <= by0: continue
            gx, gy = np.meshgrid(np.arange(bx0, bx1), np.arange(by0, by1)); dx, dy = x1 - x0, y1 - y0; long = max(np.hypot(dx, dy), 1e-6); t = np.clip(((gx - x0) * dx + (gy - y0) * dy) / long ** 2, 0, 1); off = ((gx - x0) * dy - (gy - y0) * dx) / long; d = np.hypot(gx - x0 - t * dx, gy - y0 - t * dy)
            a_ = np.clip(w / 2 + 0.5 - d, 0, 1)[..., None]; k = slice(by0, by1), slice(bx0, bx1); u = np.clip(off / max(w / 2, 1), -1, 1); c = A(hue) * tone * (0.55 + 0.45 * np.sqrt(1 - u * u))[..., None]
            col[k] = col[k] * (1 - a_) + c * a_; face[k] = face[k] * (1 - a_) + np.dstack([u * dy / long * 0.7, u * dx / long * 0.7, np.sqrt(1 - 0.5 * u * u)]) * a_; cov[k] = cov[k] * (1 - a_[..., 0]) + a_[..., 0]
def grouped(lines):
    kin = []
    for q in lines[1:]:
        if q[1] == 1: kin.append([q[0], q[2], []])
        elif kin: kin[-1][2].append(q[0])
    return kin
def draw(name, seed):
    s = Sheet(name, seed); r = s.r
    if name == 'dead':
        lines = bare(seed, 1.12); hue = (0.17, 0.152, 0.13)
        for q, o, _ in sorted(lines, key=lambda q: -q[1]): s.wood(q, [0.012, 0.005, 0.003, 0.002][o], [0.004, 0.002, 0.0015, 0.0012][o], r.uniform(0.7, 1.2), hue)
        for q, o, _ in lines:                                                         # beard lichen: wisps that hang from the twigs
            for p in q[2::3] if o else q[4::5]:
                if r.random() > (0.55 if o else 0.35): continue
                for _ in range(r.integers(4, 13)): s.wood(line(r, p + r.normal(0, 0.004, 2), np.radians(180 + r.normal(0, 22)), r.uniform(0.018, 0.07), np.radians(r.normal(0, 50)), 0.22, 0.008), 0.0016, 0.0009, r.uniform(0.7, 1.25), (0.25, 0.285, 0.20))
        return s, lines
    lines = from_above(seed, 1.015, 0.365) if name == 'top1' else from_above(seed, 1.015, 0.325, 0.058) if name == 'top2' else from_above(seed, 0.80, 0.30, 0.056) if name == 'small' else treetop(seed, 1.03) if name == 'leader' else from_aside(seed, 1.20, 0.37) if name == 'side1' else from_aside(seed, 1.25, 0.32, 0.026) if name == 'side2' else from_aside(seed, 1.20, 0.27, 0.034, 0.62)
    kin = grouped(lines); aside = name in ('side1', 'side2', 'thin'); stem = lines[0][0]
    if not aside:
        for q, _, more in kin:                                                           # what hangs below, in the bough's own shade
            for m in more[::2]: s.lay(m[0] + r.normal(0, 0.014, 2), np.arctan2(*(m[-1] - m[0])) + r.normal(0, 0.5), 0.10, 0.13, 0.24, 0.0)
        order = r.permutation(len(kin))
    else: order = np.argsort([k[1] for k in kin])                                        # those on the far side first, in the dark under the near ones
    half = len(order) // 2
    for n, i in enumerate(order):
        q, near, more = kin[i]; own = r.uniform(0.84, 1.16) * ((0.42 + 0.62 * n / max(1, len(order) - 1)) if aside else 1); s.wood(q, 0.005, 0.002, 0.6)
        if aside and n == half: s.wood(stem, 0.016, 0.004, 0.8)
        for m in more: s.dress(m, own * r.uniform(0.82, 1.18), 0.5)
        s.dress(q, own, 0.45, first=0.06)
    if not aside: s.wood(stem, 0.014 if name != 'leader' else 0.022, 0.004, 0.8)
    s.dress(stem, 1.0, 0.5, first=0.10 if name != 'leader' else 0.35)
    if aside:
        for q, o, z in lines:
            if o == 2 and z == 0.2: s.dress(q, r.uniform(0.95, 1.2), 0.3, tip=1.6)
    if name == 'leader':                                                                 # the cones of the last years hang in clusters under the very top
        for _ in range(26):
            t = r.uniform(0.60, 0.95); i = int(t * len(stem)); p = stem[min(i, len(stem) - 1)] + A([np.clip(r.normal(0, 0.09 * (1.25 - t)), -0.085, 0.085), r.normal(0, 0.02)]); a = np.radians(180 + r.normal(0, 24)); l = r.uniform(0.034, 0.048); q = line(r, p, a, l, 0, 0.0, l / 5); hue = A([0.20, 0.125, 0.066]) * r.uniform(0.65, 1.15)
            for j in range(5): s.wood(q[j:j + 2], 0.012 * np.sin(np.pi * (j + 0.9) / 6) + 0.005, 0.012 * np.sin(np.pi * (j + 1.3) / 6) + 0.005, 0.8 + 0.35 * (j % 2), hue)
    return s, lines

# ---- Snow. From above, a pad over the stem and each branch, round at its edge, that leaves the shoots' tips bare. From the side it lies along the top of everything that's level enough to hold it, thick and round above and cut off below.
def load(name, lines, seed):
    _, _, w, h, fx, fy = CELLS[name]; r = np.random.default_rng(seed); aside = name in ('side1', 'side2', 'thin', 'dead', 'leader'); big = max(w, h)
    cloud = lambda f: zoom(r.normal(size=(f + 3, f + 3)), (big + 60) / (f + 3), order=3)[20:20 + h, 20:20 + w]; lump, high, keep = 1 + 0.20 * cloud(15) + 0.15 * cloud(40), np.zeros((h, w)), 1.0; bare_ = 1.0
    for q, o, z in lines:
        if o == 1: keep = r.choice([1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 0.8, 0.6, 0.0]); bare_ = r.uniform(0.55, 1.8)
        t = np.linspace(0, 1, len(q)); k = 0.020 if o == 0 else 0.0165 if o == 1 else 0.0115
        wide = k * (1 - 0.35 * t) if o == 0 else keep * k * np.clip((min(1.0, bare_) - t) / 0.35, 0, 1) ** 0.5 * np.clip(0.6 + t * 3, 0, 1) if o == 1 else keep * k * np.clip((0.95 - t) / 0.35, 0, 1) ** 0.5 * min(1, bare_)
        if aside and name != 'leader': wide = wide * (0.55 if name == 'dead' else 2.3 * (0.75 + 0.35 * np.sin(t * 17 + seed) * np.sin(t * 7.3 + 1)) if o == 0 else 1.2 if z == 0.2 else 1.15 * np.clip((0.80 - t) / 0.3, 0, 1) * (q[:, 1] > -0.20)) # (most of it lies along the bough's back: what hangs from that holds little)
        for a, b_, wd in zip(q[:-1], q[1:], (wide[1:] + wide[:-1]) / 2):
            a, b_ = A([fx + a[0] * PX, fy - a[1] * PX]), A([fx + b_[0] * PX, fy - b_[1] * PX]); d = b_ - a; wd = wd * PX
            if aside: wd *= np.clip((abs(d[0]) / max(1e-6, np.hypot(*d)) - 0.25) / 0.5, 0, 1); a, b_ = a - A([0, wd * 0.55]), b_ - A([0, wd * 0.55])
            if wd < 1.3: continue
            x0, y0 = np.clip((np.minimum(a, b_) - wd * 1.7).astype(int), 0, (w, h)); x1, y1 = np.clip((np.maximum(a, b_) + wd * 1.7).astype(int) + 2, 0, (w, h))
            if x1 <= x0 or y1 <= y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); u = np.clip(((gx - a[0]) * d[0] + (gy - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1); s = slice(y0, y1), slice(x0, x1); e = np.hypot(gx - a[0] - u * d[0], gy - a[1] - u * d[1]) / (wd * lump[s]); high[s] = np.maximum(high[s], wd * np.sqrt(np.clip(1 - e * e, 0, 1)))
    high = np.maximum(gaussian_filter(high, 1.4), gaussian_filter(high, 5) * 0.98); dy, dx = np.gradient(high); n = 1 / np.sqrt(1 + 1.2 * (dx * dx + dy * dy)); sunny = np.clip(((0.25 * dx + 1.15 * dy + 0.85) if aside else (1.05 * dx * 0.55 + 1.05 * dy * 0.45 + 1)) * n * (0.78 if aside else 0.72), 0, 1.3); pit = np.clip((high - gaussian_filter(high, 7)) / 7, -1, 0.6)
    return np.clip(0.50 + 0.36 * sunny + 0.22 * pit, 0, 1), np.clip(high / (0.0165 * PX), 0, 1)

def shoots(seed, each=4, long=0.13):
    """Four shoots from close to, side by side, foot down, `long` metres each: needle by needle, as they stand all round the twig and lean forward. A tree within a few steps of you wears these one by one (`twigged` in src/needles.ts).
    This year's, pale toward its tip and shut with a bud; two older ones, one of them forked; and one that has lost many of its needles."""
    _, _, w, h, _, _ = CELLS['shoots']; one = w // each; Z = 4; r = np.random.default_rng(seed); P = h * Z / (long * 1.03); col, face, cov, deep, light = np.zeros((h * Z, w * Z, 3), np.float32), np.zeros((h * Z, w * Z, 3), np.float32), np.zeros((h * Z, w * Z), np.float32), np.zeros((h, w)), np.zeros((h, w))
    def stroke(a, b, w0, w1, c0, c1, nx, pale=0.0):
        """A needle or a bit of twig from a to b (dots), rounded, `nx` how far to the right it faces. `pale`: the light lines along it."""
        (x0, y0), (x1, y1) = a, b; m = max(w0, w1) + 2; bx0, bx1, by0, by1 = max(0, int(min(x0, x1) - m)), min(w * Z, int(max(x0, x1) + m)), max(0, int(min(y0, y1) - m)), min(h * Z, int(max(y0, y1) + m))
        if bx1 <= bx0 or by1 <= by0: return
        gx, gy = np.meshgrid(np.arange(bx0, bx1), np.arange(by0, by1)); dx, dy = x1 - x0, y1 - y0; l = max(1e-6, np.hypot(dx, dy)); t = ((gx - x0) * dx + (gy - y0) * dy) / l ** 2; off = ((gx - x0) * dy - (gy - y0) * dx) / l; tc = np.clip(t, 0, 1); half = np.maximum((w0 + (w1 - w0) * tc ** 2.2) / 2, 0.3)
        a_ = np.clip(half + 0.5 - np.hypot(off, (t - tc) * l), 0, 1)[..., None]; u = np.clip(off / half, -1, 1); k = slice(by0, by1), slice(bx0, bx1); c = (A(c0) + (A(c1) - A(c0)) * tc[..., None]) * (0.62 + 0.46 * np.sqrt(1 - u * u))[..., None] * (1 + pale * (np.abs(np.abs(u) - 0.45) < 0.2))[..., None]
        col[k] = col[k] * (1 - a_) + c * a_; face[k] = face[k] * (1 - a_) + np.dstack([u * dy / l * 0.6 + nx * 0.55, u * dx / l * 0.6, np.full(u.shape, 0.75)]) * a_; cov[k] = cov[k] * (1 - a_[..., 0]) + a_[..., 0]
    for j in range(each):
        x0 = (j + 0.5) * one * Z; thin, fresh = (1.0, 1.0, 0.95, 0.52)[j], (1.0, 0.45, 0.55, 0.15)[j]; green, tip, bark = A([0.036, 0.063, 0.020]), A([0.114, 0.152, 0.042]), A([0.125, 0.078, 0.045]) * (1.15 if j == 0 else 0.85)
        bend = r.uniform(-0.04, 0.04); axes = [(lambda t, b_=bend, x0=x0: A([x0 + b_ * one * Z * 2.2 * t * t, h * Z * (0.995 - 0.90 * t)]), 1.0, 0.0)]
        if j == 2: o = axes[0][0](0.36); axes.append((lambda t, o=o: o + A([one * Z * 0.27 * t, -h * Z * 0.33 * t]), 0.38, 0.55))
        for on, size, _ in axes:
            n = int(190 * thin * size * (1.15 if size < 1 else 1)); need = []
            for i in range(n):
                t = (i + r.uniform(0, 1)) / n * 0.97 + 0.01; ph = r.uniform(0, 2 * np.pi); lean = np.radians(r.uniform(44, 62) * (1 - 0.55 * t ** 3) ) ; l = P * r.uniform(0.0125, 0.0175) * (0.85 if size < 1 else 1) * (1 - 0.25 * t ** 4) * min(1, 0.6 + t * 4); need.append((np.cos(ph), t, np.sin(ph), lean, l, r.uniform(0.8, 1.2), r.random()))
            need.sort(); cut = next((k for k, q in enumerate(need) if q[0] > 0), 0)
            for k, (near, t, aside, lean, l, tone, q) in enumerate(need):
                if k == cut:
                    for m in range(12): stroke(on(m / 12 * 0.97), on((m + 1.1) / 12 * 0.97), P * 0.0034 * (1 - 0.4 * m / 12) * size ** 0.3, P * 0.0031 * (1 - 0.4 * m / 12) * size ** 0.3, bark, bark * 1.08, 0)
                a = on(t); up = unit(on(min(1, t + 0.02)) - on(t)); right = A([-up[1], up[0]]); d = right * aside * np.sin(lean) + up * np.cos(lean); b_ = a + d * l + A([0, 0]); k_ = tone * (0.46 + 0.34 * (near + 1)) * (0.8 + 0.25 * t); g0 = green * k_; g1 = (green * (1 - fresh * t ** 0.7 * 0.75) + tip * (fresh * t ** 0.7 * 0.75 + 0.12)) * k_ * 1.18
                if q < (0.03 if j < 3 else 0.16): g0, g1 = A([0.11, 0.062, 0.026]) * k_, A([0.15, 0.085, 0.034]) * k_
                mid = a + d * l * 0.55 + up * l * 0.02; e = b_ + up * l * 0.10; stroke(a, mid, P * 0.00125, P * 0.00135, g0, (g0 + g1) / 2, aside, 0.22 if q > 0.5 else 0); stroke(mid, e, P * 0.00135, P * 0.00035, (g0 + g1) / 2, g1, aside, 0.22 if q > 0.5 else 0)
            if j == 0 or size < 1: c = on(0.985); stroke(c, on(1.02), P * 0.0042 * size ** 0.4, P * 0.0020, bark * 1.3, bark * 1.6, 0)
        # Snow lies along its back, and the needles' ends stand out of it.
        gy, gx = np.mgrid[0:h, 0:one]; t = 1 - gy / h; mid = (on := axes[0][0]) and np.array([axes[0][0](v)[0] / Z - j * one for v in 1 - np.arange(h) / h]); cloud = zoom(r.normal(size=(14, 7)), ((h + 8) / 14, (one + 8) / 7), order=3)[4:4 + h, 4:4 + one]
        hi = np.clip(1.25 - np.abs(gx - mid[:, None]) / (one * (0.27 + 0.05 * cloud)), 0, 1) * np.clip((0.93 - t) / 0.12, 0, 1) * np.clip((t - 0.02) / 0.06, 0, 1); deep[:, j * one:(j + 1) * one] = hi; light[:, j * one:(j + 1) * one] = np.clip(0.55 + 0.5 * hi, 0, 1)
    return [v.reshape(h, Z, w, Z, -1).mean((1, 3)) for v in (col, face, cov)], (light, deep)
def cell(name):
    if name == 'shoots': c, l = shoots(77); return name, c, l
    seed = list(CELLS).index(name) + 1; s, lines = draw(name, seed); _, _, w, h, _, _ = CELLS[name]; return name, [v.reshape(h, X, w, X, -1).mean((1, 3)) for v in (s.col, s.face, s.cov)], load(name, lines, 20 + seed)

if __name__ == '__main__':
    from multiprocessing import Pool
    col, face, cov, snow, deep = np.zeros((N, N, 3), np.float32), np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), np.zeros((N, N)), np.zeros((N, N))
    with Pool(4) as p:
        for name, (c, f, o), (light, high) in p.imap_unordered(cell, only or list(CELLS), chunksize=1):
            x, y, w, h = CELLS[name][:4]; s = slice(y, y + h), slice(x, x + w); col[s], face[s], cov[s], snow[s], deep[s] = c, f, o[..., 0], light, high; print(name, 'covers', round(float((o > 0.4).mean()), 3), 'snow', round(float((high > 0.3).mean()), 3), flush=True)
    lin = col / np.maximum(cov, 1e-3)[..., None]; lum = lin @ A([0.25, 0.65, 0.10]); lin = lin * A([0.90, 1.02, 1.0]) + lum[..., None] * A([0, 0.0, 0.20])           # a colder green than a garden fir's
    k = cov > 0.5; print('mean colour', (lin[k].mean(0)).round(4))
    near = distance_transform_edt(cov < 0.6, return_distances=False, return_indices=True); lin, face = lin[tuple(near)], face[tuple(near)]
    cover = np.clip(np.maximum(cov, gaussian_filter(cov, 0.8) * 1.5), 0, 1); face = face / np.maximum(np.linalg.norm(face, axis=-1, keepdims=True), 1e-3)
    def save(name, im, q, **k): f = f'{art}/{name}.webp'; im.save(f, 'WEBP', quality=q, method=6, **k); print(name, os.path.getsize(f), 'bytes')
    byte = lambda q: (np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8); ok = distance_transform_edt(deep < 0.06, return_distances=False, return_indices=True); snow = snow[tuple(ok)]
    if look:
        im = byte(lin ** (1 / 2.2)) / 255; bg = A([150, 170, 190]) / 255; v = im * cover[..., None] + bg * (1 - cover[..., None]); k = np.clip((deep - 0.3) / 0.1, 0, 1)[..., None]; w = v * (1 - k) + (A([0.30, 0.38, 0.50]) + (A([0.9, 0.935, 0.975]) - A([0.3, 0.38, 0.5])) * np.clip((snow - 0.45) / 0.47, 0, 1)[..., None]) ** (1 / 2.2) * k
        Image.fromarray((np.concatenate([v, w], 1) * 255).astype(np.uint8)).save(f'{look}/spruces-look.jpg', quality=90)
    if only: sys.exit()
    save('spruces', Image.fromarray(np.dstack([byte(lin ** (1 / 2.2)), byte(cover)])), 62, exact=True, alpha_quality=55)
    save('spruces_s', Image.fromarray(np.dstack([byte(snow)] * 3 + [byte(deep * 0.9)])).resize((1024, 1024), Image.LANCZOS), 56, exact=True, alpha_quality=55)
    save('spruces_n', Image.fromarray(byte(face * 0.5 + 0.5)).resize((1024, 1024), Image.LANCZOS), 70)
