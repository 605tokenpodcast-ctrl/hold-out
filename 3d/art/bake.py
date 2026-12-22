"""Makes the game's photo textures (../src/art/*.webp) from Poly Haven originals. Needs Pillow, numpy and scipy.

    python3 art/bake.py <folder of originals> [names]

The folder holds what CREDITS.md lists, 1k size: t/<texture>/Diffuse.jpg and Displacement.jpg,
m/<model>/textures/..., a/<model>_Alpha.png, a/grass2k_{dry_diff,Alpha}.png, and spray/*.png, the fir
branches drawn by sprays.js. Every picture is brought to the average colour of the painted one it stands
in for (../src/paint.ts), so the land's and trees' colours by season keep working on top of it.
"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SRC = sys.argv[1]
ONLY = sys.argv[2:]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')


def arr(im): return np.asarray(im).astype(np.float32)
def pic(a): return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8))


def blur_wrap(a, r):
    """A blur that joins across the edges, so a tiling picture still tiles."""
    n = a.shape[0]
    im = Image.fromarray(np.tile(np.clip(a, 0, 255).astype(np.uint8), (3, 3, 1)))
    return arr(im.filter(ImageFilter.GaussianBlur(r)))[n:2 * n, n:2 * n]


def match(a, mean, keep=1.0, sat=1.0, contrast=1.0, mask=None):
    """Brings `a` to an average colour. `keep`: how much of its own broad patches of light and dark stays."""
    if keep < 1:
        low = blur_wrap(a, a.shape[0] / 16)
        a = a - (low - low.mean((0, 1))) * (1 - keep)
    grey = a.mean(2, keepdims=True)
    a = grey + (a - grey) * sat
    m = a[mask].mean(0) if mask is not None else a.mean((0, 1))
    a = a / np.maximum(m, 1) * np.array(mean, np.float32)
    lum = np.array(mean, np.float32)
    return lum + (a - lum) * contrast


def save(name, a, q=82):
    im = pic(a)
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6, exact=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')


def cover(name, src, mean, height, size=512, **kw):
    """Ground: colour round the painted cover's average, height in alpha (kept off zero, so colours survive)."""
    c = match(arr(Image.open(f'{SRC}/t/{src}/Diffuse.jpg').convert('RGB').resize((size, size), Image.LANCZOS)), mean, **kw)
    h = arr(Image.open(f'{SRC}/t/{src}/Displacement.jpg').convert('L').resize((size, size), Image.LANCZOS))
    h = (h - h.mean()) / (h.std() + 1e-3)
    save(name, np.dstack([c, np.clip(height + h * 42, 30, 255)]), 68)


def solid(name, path, mean, size, **kw):
    save(name, match(arr(Image.open(path).convert('RGB').resize(size, Image.LANCZOS)), mean, **kw))


def cutout(name, im, mean, fill, q=84, **kw):
    """A card with a cut-out edge. Its alpha is firmed up so it doesn't thin away in the distance, and its
    colour runs out past the edge so no dark rim shows."""
    a = arr(im.convert('RGBA'))
    al = a[..., 3]
    rgb, w = a[..., :3] * (al[..., None] / 255), al / 255
    out, got = np.where(al[..., None] > 200, a[..., :3], 0), al > 200
    for r in (1, 2, 4, 8, 16, 40):
        wb = arr(pic(w * 255).filter(ImageFilter.GaussianBlur(r))) / 255
        cb = arr(pic(rgb).filter(ImageFilter.GaussianBlur(r)))
        ok = ~got & (wb > 0.03)
        out[ok] = (cb / np.maximum(wb, 0.02)[..., None])[ok]
        got |= ok
    out[~got] = out[al > 200].mean(0)
    al2 = np.clip(al * fill, 0, 255)
    save(name, np.dstack([np.clip(match(out, mean, mask=al > 200, **kw), 0, 255), al2]), q)
    print('   covers %.2f' % (al2 > 107).mean())


def put(canvas, im, at, size, turn, foot=(0.5, 1.0), shade=1.0):
    """Pastes a sprite with its foot at a point, turned about that foot (degrees, clockwise)."""
    w, h = size
    s = im.resize((max(1, int(w)), max(1, int(h))), Image.LANCZOS)
    if shade != 1:
        a = arr(s); a[..., :3] *= shade; s = pic(a)
    R = int(math.hypot(w, h)) + 2
    big = Image.new('RGBA', (2 * R, 2 * R))
    big.paste(s, (int(R - w * foot[0]), int(R - h * foot[1])))
    big = big.rotate(-turn, Image.BICUBIC)
    layer = Image.new('RGBA', canvas.size)
    layer.paste(big, (int(at[0] - R), int(at[1] - R)))
    canvas.alpha_composite(layer)


def masked(color, alpha, box):
    c, a = Image.open(color).convert('RGB'), Image.open(alpha).convert('L')
    c.putalpha(a.resize(c.size))
    c = arr(c.crop([int(v * c.size[0]) for v in box]))
    # Only the biggest piece: the originals have stray slivers round their plants.
    n, _ = ndimage.label(c[..., 3] > 60)
    c[..., 3] *= ndimage.binary_dilation(n == np.bincount(n.ravel())[1:].argmax() + 1)
    return pic(c)


def bough():
    """A spruce bough from above, stem at the bottom edge: real fir branches laid over one another, the lower ones in shade."""
    N, cv = 1024, Image.new('RGBA', (1024, 1024))
    s = {k: Image.open(f'{SRC}/spray/{k}.png').convert('RGBA') for k in ('wide', 'open', 'dense', 'narrow')}
    for k in s: s[k] = s[k].crop((0, 0, 1024, s[k].getbbox()[3]))
    foot = (N / 2, N)
    put(cv, s['wide'], foot, (1000, 1010), 0, shade=0.7)
    put(cv, s['narrow'], foot, (640, 720), -30, shade=0.8)
    put(cv, s['narrow'].transpose(Image.FLIP_LEFT_RIGHT), foot, (640, 720), 30, shade=0.8)
    put(cv, s['open'], foot, (840, 860), 0, shade=0.92)
    put(cv, s['dense'], foot, (620, 760), 2, shade=1.04)
    a = arr(cv.resize((512, 512), Image.LANCZOS))
    yy, xx = np.mgrid[0:512, 0:512]
    a[..., 3] *= np.clip(np.minimum.reduce([xx, 511 - xx, yy]) / 6, 0, 1)  # nothing touches the edge
    cutout('bough', pic(a), (90, 105, 54), 1.5, sat=0.85, contrast=1.25)


def leaves():
    """An open spray of birch-shaped leaves on fine twigs."""
    r, N = random.Random(11), 1024
    C, A = f'{SRC}/m/shrub_03/textures/shrub_03_diff_1k.jpg', f'{SRC}/a/shrub_03_Alpha.png'
    L = [masked(C, A, b) for b in ((0.035, 0.025, 0.235, 0.30), (0.30, 0.10, 0.49, 0.345), (0.01, 0.30, 0.285, 0.645), (0.45, 0.365, 0.565, 0.58), (0.035, 0.665, 0.225, 0.905), (0.29, 0.62, 0.40, 0.77))]
    # All near one brightness: the game tints each spray gold, orange or green.
    for i, l in enumerate(L):
        a = arr(l); g = a[..., :3].mean(2, keepdims=True); m = a[..., 3] > 128
        a[..., :3] = (g + (a[..., :3] - g) * 0.12) * (150 / g[m].mean()); L[i] = pic(a)
    cv = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(cv); at = []
    def grow(x, y, a, ln, n):
        ex, ey = x + math.cos(a) * ln, y + math.sin(a) * ln
        d.line((x, y, ex, ey), fill=(96, 82, 70, 255), width=2 + n * 2)
        for _ in range(7): t = r.random(); at.append((x + (ex - x) * t + (r.random() - 0.5) * 60, y + (ey - y) * t + (r.random() - 0.5) * 60))
        if n:
            for i in range(3): grow(x + (ex - x) * (0.5 + i * 0.25), y + (ey - y) * (0.5 + i * 0.25), a + (r.random() - 0.5) * 2.1, ln * 0.68, n - 1)
    grow(480, 960, -1.55, 330, 3); grow(560, 960, -1.05, 300, 3); grow(490, 960, -2.2, 290, 3)
    for x, y in at:
        if not (70 < x < N - 70 and 70 < y < N - 90): continue
        l, s = r.choice(L), 30 + r.random() * 24
        put(cv, l, (x, y), (s * 0.95, s * 1.15), 180 + (r.random() - 0.5) * 150, shade=0.75 + r.random() * 0.5)
    cutout('leaves', cv.resize((512, 512), Image.LANCZOS), (190, 190, 182), 1.35, contrast=1.3)


def fern():
    """Three fronds fanned from one root, pale: the game tints them bracken brown."""
    C, A = f'{SRC}/m/fern_02/textures/fern_02_diff_1k.jpg', f'{SRC}/a/fern_02_Alpha.png'
    F = [masked(C, A, b) for b in ((0.08, 0.10, 0.245, 0.955), (0.305, 0.02, 0.46, 0.77), (0.71, 0.10, 0.84, 0.90))]
    N, cv = 1024, Image.new('RGBA', (1024, 1024))
    for i, (turn, h) in enumerate(((-34, 900), (31, 880), (-2, 1010))): put(cv, F[i], (N / 2, N), (h * 0.27, h), turn)
    cutout('fern', cv.resize((512, 512), Image.LANCZOS), (183, 172, 141), 1.4, sat=0.12, contrast=1.1)


def grass():
    """A tuft of dry grass, pale: the game tints it green, straw or sedge red."""
    C, A = f'{SRC}/a/grass2k_dry_diff.png', f'{SRC}/a/grass2k_Alpha.png'
    T = [masked(C, A, b) for b in ((0.03, 0.86, 0.19, 0.955), (0.25, 0.88, 0.49, 0.96), (0.60, 0.865, 0.79, 0.965))]
    N, cv = 1024, Image.new('RGBA', (1024, 1024))
    for i, x, w, h, t in ((1, 512, 900, 560, 0), (2, 330, 460, 640, -9), (0, 690, 440, 620, 10), (0, 430, 420, 800, -4), (2, 600, 430, 860, 5), (0, 520, 360, 1000, 1)): put(cv, T[i], (x, N + 6), (w, h), t)
    a = arr(cv); dark = a[..., :3].mean(2) < 70; a[dark, :3] = 130; cv = pic(a)  # black ends of cut blades
    cutout('grass', cv.resize((512, 512), Image.LANCZOS), (167, 167, 155), 1.3, sat=0.3, contrast=1.1)


def fabric():
    """Four weaves in one picture, as heights round the middle: coat cloth, trouser and canvas cloth, knit, leather.
    Few levels and no loss, since a lossy picture would bleed one weave into the next."""
    out = []
    for t in ('caban', 'rough_linen', 'waffle_pique_cotton', 'brown_leather'):
        h = arr(Image.open(f'{SRC}/fab/{t}/Displacement.jpg').convert('L').resize((256, 256), Image.LANCZOS))
        h = h - blur_wrap(np.dstack([h] * 3), 24)[..., 0]
        out.append(np.round((128 + np.clip((h - h.mean()) / h.std(), -2.4, 2.4) * 46) / 17) * 17)
    im = pic(np.dstack(out))
    im.save(os.path.join(OUT, 'fabric.webp'), lossless=True, method=6, exact=True)
    print('fabric', im.size, os.path.getsize(os.path.join(OUT, 'fabric.webp')) // 1024, 'KB')


def scans():
    """The scanned things' pictures side by side, where scans.json says (scans.mjs points each thing at its own)."""
    import json
    L = json.load(open(os.path.join(HERE, 'scans.json'))); cv = Image.new('RGB', tuple(L['size']), (90, 80, 68)); done = set()
    for t in L['things']:
        n, (x, y, w, h) = t['from'], t['cell']
        if n in done: continue
        done.add(n); im = Image.open(f'{SRC}/m/{n}/textures/{n}_diff_1k.jpg').convert('RGB').resize((w - 4, h - 4), Image.LANCZOS)
        if n == 'pot_enamel_01': im = Image.new('RGB', im.size, (74, 77, 80))  # plain steel, not painted flames
        cv.paste(im.resize((w, h)), (x, y)); cv.paste(im, (x + 2, y + 2))
    cv.save(os.path.join(OUT, 'scans.webp'), quality=80, method=6); print('scans', cv.size, os.path.getsize(os.path.join(OUT, 'scans.webp')) // 1024, 'KB')


JOBS = {
    'litter': lambda: cover('litter', 'forest_leaves_04', (111, 102, 79), 85, keep=0.12, sat=0.75, contrast=1.15),
    'turf': lambda: cover('turf', 'sparse_grass', (120, 117, 86), 100, keep=0.3, sat=0.5, contrast=1.2),
    'stone': lambda: cover('stone', 'mossy_rock', (130, 128, 122), 145, keep=0.6, sat=0.75, contrast=0.8),
    'gravel': lambda: cover('gravel', 'ganges_river_pebbles', (131, 125, 113), 85, keep=0.6, sat=0.8, contrast=0.85),
    'bark': lambda: solid('bark', f'{SRC}/t/pine_bark/Diffuse.jpg', (121, 107, 94), (256, 512), keep=0.6, sat=0.45, contrast=1.3),
    'bough': bough, 'leaves': leaves, 'fern': fern, 'grass': grass, 'fabric': fabric, 'scans': scans,
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in ONLY or JOBS: JOBS[k]()
