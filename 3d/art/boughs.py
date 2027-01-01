"""The spruce's four boughs, laid shoot by shoot from photographs of real ones (Poly Haven's fir_tree_01, CC0), and the snow that lies on them.

    python boughs.py <folder with fir_tree_01_twig_diff_2k.jpg, _twig_alpha_2k.png and _twig_nor_gl_2k.jpg> [folder to look at it in]

Writes ../src/art/needles.webp (colour, and how much of a dot is covered), needles_n.webp (which way each needle faces) and needles_s.webp (snow: how light, and in
its alpha how deep, so the game can let it build up from the thickest places out). A bough lies flat, seen from above, its stem at the bottom middle of its quarter of the picture:
two broad ones, a narrow one for the shoots that hang under a bough, and a short one for young tops. They are worn by the young spruce (blender/flora2.py) and by what's laid on roofs and beds (blender/boughs); the grown trees have spruces.py's."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom

A = np.array; src, look = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None; art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art')
N = 1536; X = 2; CELL = N // 2 * X                                                     # a quarter of the picture, drawn twice as fine
SHAPE = [(1, 0.95, 0.43), (2, 0.95, 0.39), (3, 0.94, 0.20), (4, 0.64, 0.28)]             # seed, how long, and how far out to each side, of a quarter's height

# ---- Single shoots, cut out of the photographs of twigs: each straight up, its foot at the bottom middle. Where each begins and ends, in dots of the 2k picture.
name = f'{src}/fir_tree_01_twig'; al = Image.open(f'{name}_alpha_2k.png').convert('L'); dif, nor = Image.open(f'{name}_diff_2k.jpg').convert('RGB'), Image.open(f'{name}_nor_gl_2k.jpg').convert('RGB'); HALF = 58; TWIG = []
for x0, y0, x1, y1 in [(1144, 466, 1164, 202), (1677, 480, 1708, 80), (1640, 496, 1340, 346), (1704, 500, 1912, 312), (985, 1128, 1026, 822), (950, 1128, 772, 940), (1002, 1138, 1184, 1040), (932, 1320, 634, 1126), (1006, 1322, 1310, 1076), (918, 1280, 770, 1088), (1632, 1340, 1728, 934), (1592, 1330, 1454, 1012), (1580, 1540, 1306, 1334), (1650, 1528, 1948, 1306), (612, 384, 586, 96), (650, 396, 872, 260), (990, 1580, 966, 1370), (1655, 748, 1664, 560)]:
    long = float(np.hypot(x1 - x0, y1 - y0)); turn = np.degrees(np.arctan2(x1 - x0, y0 - y1)); w, h = 2 * HALF, int(long) + 24; r = np.radians(turn); c, d = np.cos(r), np.sin(r)
    fit = (c, -d, x0 - c * HALF + d * (h - 8), d, c, y0 - d * HALF - c * (h - 8)); im = [q.transform((w, h), Image.AFFINE, fit, Image.BICUBIC) for q in (dif, nor, al)]
    gx, gy = np.meshgrid(np.arange(w) + 0.5 - HALF, h - 8 - np.arange(h) - 0.5); clear = np.clip((HALF * np.clip(0.30 + gy / 90, 0, 1) - np.abs(gx)) / 8, 0, 1) * (gy > -8)                # what grows beside its foot stays out
    n = np.asarray(im[1]).astype(np.float32) / 127.5 - 1; nx, ny = n[..., 0] * c - n[..., 1] * d, n[..., 1] * c + n[..., 0] * d; im[1] = Image.fromarray(((np.dstack([nx, ny, n[..., 2]]) * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8))
    TWIG.append(dict(im=[im[0], im[1], Image.fromarray((np.asarray(im[2]) * clear).astype(np.uint8))], foot=(HALF, h - 8.0), long=long))
memo = {}
def turned(k, size, a, flip):
    """Shoot `k`, `size` dots long, pointing `a` (degrees, clockwise from up): colour, facing, cover, how far along it each dot is, and where its foot is."""
    q = (k, round(size / 5), round(a / 4) % 90, flip)
    if q not in memo:
        t = TWIG[k]; f = q[1] * 5 / t['long']; ang = q[2] * 4; w, h = t['im'][0].size; d = max(2, round(w * f)), max(2, round(h * f)); out = []
        for im in t['im']:
            im = im.resize(d, Image.LANCZOS)
            if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
            out.append(im.rotate(-ang, Image.BICUBIC, expand=True))
        c, n, o = (np.asarray(im).astype(np.float32) for im in out); fx, fy = t['foot'][0] * f - d[0] / 2, t['foot'][1] * f - d[1] / 2; fx = -fx if flip else fx; r = np.radians(ang)
        n = n / 127.5 - 1; nx, ny = (-n[..., 0] if flip else n[..., 0]), n[..., 1]; n = np.dstack([nx * np.cos(r) + ny * np.sin(r), ny * np.cos(r) - nx * np.sin(r), n[..., 2]])
        foot = o.shape[1] / 2 + fx * np.cos(r) - fy * np.sin(r), o.shape[0] / 2 + fx * np.sin(r) + fy * np.cos(r)
        gx, gy = np.meshgrid(np.arange(o.shape[1]) - foot[0], np.arange(o.shape[0]) - foot[1])
        memo[q] = (c / 255) ** 2.2, n, o / 255, np.clip((gx * np.sin(r) - gy * np.cos(r)) / (q[1] * 5), 0, 1)[..., None], foot
    return memo[q]

# ---- A bough: a stem, side branches that shorten toward its tip, and along each of them, left and right by turns, the shoots of one or two years.
def limbs(seed, L, spread):
    """Every branch and shoot: (points from foot to tip, 0 the stem, 1 a side branch, 2 a shoot on one)."""
    r = np.random.default_rng(seed); out = []
    def line(p, a, l, order, bend):
        n = max(3, int(l / 0.02)); pts = [p]
        for i in range(n): a = a + bend / n + r.normal(0, 0.035 if order < 2 else 0.05); p = p + A([np.sin(a), np.cos(a)]) * l / n; pts.append(p)
        out.append((A(pts), order)); return A(pts)
    stem = line(A([0.0, 0.0]), r.normal(0, 0.03), L, 0, 0.0); y, s = 0.085, r.choice([-1, 1])
    while y < 0.96:
        s = -s; i = min(len(stem) - 2, int(y * len(stem))); a = np.radians(r.uniform(52, 66) - 14 * y); l = 0.1
        for _ in range(12): end = y + l * np.cos(a) / L; l = 0.5 * l + 0.5 * (spread * (min(1, end / 0.44) ** 0.8 * max(0, min(1, (1.03 - end) / 0.42)) ** 0.75 + 0.02)) / np.sin(a) # as far as the bough's outline, broadest at the middle and pointed at the tip
        l *= r.uniform(0.70, 1.06); q = line(stem[i], s * a, l, 1, -s * r.uniform(0.1, 0.6)); e = r.choice([-1, 1]); u = 0.03 + 0.03 * r.random()
        while u < l - 0.045:
            e = -e; j = min(len(q) - 2, int(u / l * len(q))); d = q[j + 1] - q[j]; b = np.arctan2(d[0], d[1]) + e * np.radians(r.uniform(36, 54))
            line(q[j], b, np.clip((0.05 + 0.26 * (l - u)) * r.uniform(0.7, 1.25), 0.05, 0.15), 2, -e * r.uniform(0.1, 0.5)); u += r.uniform(0.7, 1.3) * 0.027
        y += r.uniform(0.65, 1.35) * 0.046
    return out

FINE = 0.47                                                                              # so many dots of the picture, before it's halved, to one of the photograph: needles 2 cm long on a bough of 1.8 m
def bough(col, face, cov, at, seed, L, spread):
    r = np.random.default_rng(seed + 50); lines = limbs(seed, L, spread); W = CELL
    def lay(p, a, size, foot, tip, deep):
        """Lays the shoot nearest to `size` (dots) on what's there, which it shades by `deep`. `foot`, `tip`: how light it is from end to end."""
        far = np.abs([t['long'] * FINE - size for t in TWIG]); k = int(r.choice(np.argsort(far)[:6])); c, n, o, up, (fx, fy) = turned(k, np.clip(size, TWIG[k]['long'] * FINE * 0.72, TWIG[k]['long'] * FINE * 1.25), np.degrees(a), bool(r.integers(2)))
        x0, y0 = int(round(at[0] + p[0] * W - fx)), int(round(at[1] - p[1] * W - fy)); h, w = o.shape; pad = 14
        sx0, sy0, sx1, sy1 = max(0, x0 - pad), max(0, y0 - pad), min(col.shape[1], x0 + w + pad), min(col.shape[0], y0 + h + pad)
        if deep and sx1 > sx0 and sy1 > sy0:
            big = np.zeros((h + 2 * pad, w + 2 * pad), np.uint8); big[pad:-pad, pad:-pad] = o * 255; big = np.asarray(Image.fromarray(big).filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
            col[sy0:sy1, sx0:sx1] *= 1 - deep * np.clip(big[sy0 - y0 + pad:sy1 - y0 + pad, sx0 - x0 + pad:sx1 - x0 + pad] * 2.0, 0, 1)[..., None]
        cx0, cy0, cx1, cy1 = max(0, x0), max(0, y0), min(col.shape[1], x0 + w), min(col.shape[0], y0 + h)
        if cx1 <= cx0 or cy1 <= cy0: return
        s = slice(cy0 - y0, cy1 - y0), slice(cx0 - x0, cx1 - x0); d = slice(cy0, cy1), slice(cx0, cx1); a_ = o[s][..., None]; u = up[s]; warm = r.normal(0, 0.05) + 0.10 * u ** 2 * (tip > foot)
        col[d] = col[d] * (1 - a_) + c[s] * a_ * (foot + (tip - foot) * u ** 1.3) * np.concatenate([1 + warm, 1 + 0 * warm, 1 - warm], -1); face[d] = face[d] * (1 - a_) + n[s] * a_; cov[d] = cov[d] * (1 - a_[..., 0]) + a_[..., 0]
    def dress(q, tone, deep, first=0.0, tip=1.5):
        """Shoots end to end along a branch, the outermost first, since each year's needles lie over the foot of the next."""
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); l = run[-1]; at_ = lambda s: A([np.interp(s, run, q[:, 0]), np.interp(s, run, q[:, 1])]); end = l; last = True
        while end > first * l + 0.012:
            size = min(end - first * l * 0.5, r.uniform(0.085, 0.13)); a, b = at_(max(0, end - size)), at_(end); own = tone * r.uniform(0.86, 1.14)
            lay(a, np.arctan2(*(b - a)), size * W, own * (0.5 if last else 0.72), own * (tip if last else 0.95), deep); end -= size * 0.8; last = False
    def wood(q, w0, w1, tone):
        pts = [(at[0] + x * W, at[1] - y * W) for x, y in q]
        for i in range(len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]; w = (w0 + (w1 - w0) * i / len(pts)) * W; bx0, bx1, by0, by1 = int(min(x0, x1) - w - 2), int(max(x0, x1) + w + 3), int(min(y0, y1) - w - 2), int(max(y0, y1) + w + 3); bx0, by0 = max(0, bx0), max(0, by0)
            gx, gy = np.meshgrid(np.arange(bx0, min(bx1, col.shape[1])), np.arange(by0, min(by1, col.shape[0]))); dx, dy = x1 - x0, y1 - y0; t = np.clip(((gx - x0) * dx + (gy - y0) * dy) / max(dx * dx + dy * dy, 1e-6), 0, 1); off = ((gx - x0) * dy - (gy - y0) * dx) / max(np.hypot(dx, dy), 1e-6); d = np.hypot(gx - x0 - t * dx, gy - y0 - t * dy)
            a_ = np.clip(w / 2 + 0.5 - d, 0, 1)[..., None]; s = slice(by0, by0 + gx.shape[0]), slice(bx0, bx0 + gx.shape[1]); u = np.clip(off / max(w / 2, 1), -1, 1); c = A([0.075, 0.055, 0.042]) * tone * (0.55 + 0.45 * np.sqrt(1 - u * u))[..., None]
            col[s] = col[s] * (1 - a_) + c * a_; face[s] = face[s] * (1 - a_) + np.dstack([u * dy / max(np.hypot(dx, dy), 1e-6) * 0.7, u * dx / max(np.hypot(dx, dy), 1e-6) * 0.7, np.sqrt(1 - 0.5 * u * u)]) * a_; cov[s] = cov[s] * (1 - a_[..., 0]) + a_[..., 0]
    kin = []                                                                             # each side branch with the shoots on it
    for q in lines[1:]:
        if q[1] == 1: kin.append([q[0], []])
        else: kin[-1][1].append(q[0])
    # What hangs below, in the bough's own shade; then one side branch after another, each on what's under it; and the stem over all.
    for q, more in kin:
        for m in more[::2]: lay(m[0] + r.normal(0, 0.012, 2), np.arctan2(*(m[-1] - m[0])) + r.normal(0, 0.5), 0.12 * W, 0.13, 0.24, 0.0)
    for i in r.permutation(len(kin)):
        q, more = kin[i]; own = r.uniform(0.84, 1.16); wood(q, 0.007, 0.0025, 0.6)
        for m in more: dress(m, own * r.uniform(0.82, 1.18), 0.55)
        dress(q, own, 0.5, first=0.06)
    wood(lines[0][0], 0.013, 0.004, 0.8); dress(lines[0][0], 1.0, 0.5, first=0.10)
    return lines

# ---- Snow on them: a pad over the stem and over each side branch and the shoots on it, thick in the middle and round at the edge, that leaves the shoots' tips bare and has slid off here and there.
def load(lines, foot, W, seed):
    r = np.random.default_rng(seed); cloud = lambda f: zoom(r.normal(size=(f + 3, f + 3)), (W + 60) / (f + 3), order=3)[20:20 + W, 20:20 + W]
    lump, high, keep = 1 + 0.20 * cloud(15) + 0.15 * cloud(40), np.zeros((W, W)), 1.0
    for q, order in lines:
        if order == 1: keep = r.choice([1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 0.8, 0.6, 0.0]); bare = r.uniform(0.55, 1.8)      # one in nine has shed its load, and some their outer part
        t = np.linspace(0, 1, len(q)); wide = 0.032 * (1 - 0.45 * t) if order == 0 else keep * 0.027 * np.clip((min(1.0, bare) - t) / 0.35, 0, 1) ** 0.5 * np.clip(0.55 + t * 3, 0, 1) if order == 1 else keep * 0.0185 * np.clip((0.86 - t) / 0.35, 0, 1) ** 0.5 * min(1, bare)
        for a, b, w in zip(q[:-1] * W, q[1:] * W, (wide[1:] + wide[:-1]) / 2 * W):
            if w < 1.5: continue
            a, b = A([foot[0] + a[0], foot[1] - a[1]]), A([foot[0] + b[0], foot[1] - b[1]]); x0, y0 = np.clip((np.minimum(a, b) - w * 1.7).astype(int), 0, W); x1, y1 = np.clip((np.maximum(a, b) + w * 1.7).astype(int) + 2, 0, W); d = b - a
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); k = np.clip(((gx - a[0]) * d[0] + (gy - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1); s = slice(y0, y1), slice(x0, x1)
            e = np.hypot(gx - a[0] - k * d[0], gy - a[1] - k * d[1]) / (w * lump[s]); high[s] = np.maximum(high[s], w * np.sqrt(np.clip(1 - e * e, 0, 1)))
    high = np.maximum(gaussian_filter(high, 1.6), gaussian_filter(high, 6) * 0.98)                              # what lies close together has run into one
    dy, dx = np.gradient(high); n = 1 / np.sqrt(1 + 1.2 * (dx * dx + dy * dy)); sunny = np.clip((1.05 * dx * 0.55 + 1.05 * dy * 0.45 + 1) * n * 0.72, 0, 1.3); pit = np.clip((high - gaussian_filter(high, 7)) / 7, -1, 0.6)
    return np.clip(0.50 + 0.36 * sunny + 0.22 * pit, 0, 1), np.clip(high / (0.0225 * W), 0, 1) * np.clip((foot[1] - np.arange(W)[:, None]) / (0.03 * W), 0, 1)

def quarter(i):
    q = [np.zeros((CELL, CELL, k), np.float32) for k in (3, 3)] + [np.zeros((CELL, CELL), np.float32)]; lines = bough(*q, (CELL / 2, CELL - 0.015 * CELL), *SHAPE[i])
    return [v.reshape(N // 2, X, N // 2, X, -1).mean((1, 3)) for v in q], load(lines, (256, 512 - 0.015 * 512), 512, 20 + i)

if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p: made = p.map(quarter, range(4))
    col, face, cov = (np.concatenate([np.concatenate([made[i][0][k], made[i + 1][0][k]], 1) for i in (0, 2)]) for k in range(3)); cov = cov[..., 0]; snow, deep = (np.concatenate([np.concatenate([made[i][1][k], made[i + 1][1][k]], 1) for i in (0, 2)]) for k in range(2)); print('covers', [round(float((cov[y:y + N // 2, x:x + N // 2] > 0.4).mean()), 3) for y in (0, N // 2) for x in (0, N // 2)])
    # A colder green than a garden fir's, its light and dark kept; and past its edges the picture carries on, or its smaller copies would pull in black.
    lin = col / np.maximum(cov, 1e-3)[..., None]; lum = lin @ A([0.25, 0.65, 0.10]); lin = lin * A([0.90, 1.02, 1.0]) + lum[..., None] * A([0, 0.0, 0.20])
    near = distance_transform_edt(cov < 0.6, return_distances=False, return_indices=True); lin, face = lin[tuple(near)], face[tuple(near)]
    cover = np.clip(np.maximum(cov, gaussian_filter(cov, 0.8) * 1.5), 0, 1); face = face / np.maximum(np.linalg.norm(face, axis=-1, keepdims=True), 1e-3)
    def save(name, im, q, **k): f = f'{art}/{name}.webp'; im.save(f, 'WEBP', quality=q, method=6, **k); print(name, os.path.getsize(f), 'bytes')
    byte = lambda q: (np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8)
    save('needles', Image.fromarray(np.dstack([byte(lin ** (1 / 2.2)), byte(cover)])), 72, exact=True, alpha_quality=80)
    ok = distance_transform_edt(deep < 0.06, return_distances=False, return_indices=True); save('needles_s', Image.fromarray(np.dstack([byte(snow[tuple(ok)])] * 3 + [byte(deep * 0.9)])), 70, exact=True, alpha_quality=80)
    save('needles_n', Image.fromarray(byte(face * 0.5 + 0.5)).resize((1024, 1024), Image.LANCZOS), 78)
    if look:
        np.savez(f'{look}/bough_raw.npz', col=col, face=face, cov=cov)
        im = byte(np.clip(col / np.maximum(cov, 1e-3)[..., None], 0, 1) ** (1 / 2.2)) / 255; bg = A([150, 170, 190]) / 255; v = im * cov[..., None] + bg * (1 - cov[..., None]); Image.fromarray((v * 255).astype(np.uint8)).save(f'{look}/new.jpg', quality=92)
