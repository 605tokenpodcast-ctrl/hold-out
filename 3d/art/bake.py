"""Makes the game's photo textures (../src/art/*.webp) from Poly Haven originals. Needs Pillow, numpy and scipy.

    python3 art/bake.py <folder of originals> [names]

The folder holds what CREDITS.md lists, 1k size: t/<texture>/Diffuse.jpg and Displacement.jpg,
m/<model>/textures/..., a/<model>_Alpha.png, a/grass2k_{dry_diff,Alpha}.png, and spray/*.png, the fir
branches drawn by sprays.js. Every picture is brought to the average colour of the painted one it stands
in for (../src/paint.ts), so the land's and trees' colours by season keep working on top of it.
"""
import base64, math, os, random, sys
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
    n, m = a.shape[:2]
    im = Image.fromarray(np.tile(np.clip(a, 0, 255).astype(np.uint8), (3, 3, 1)))
    return arr(im.filter(ImageFilter.GaussianBlur(r)))[n:2 * n, m:2 * m]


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


def save(name, a, q=82, **kw):
    im = pic(a)
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6, exact=True, **kw)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')


def soft(a, r): return ndimage.gaussian_filter(a, r, mode='wrap')
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def granite(size=768):
    """Rock from close to, 3 m a picture: glacier-worn granite under its crust of lichen."""
    n = size; c = arr(Image.open(f'{SRC}/t/mossy_rock/Diffuse.jpg').convert('RGB').resize((n, n), Image.LANCZOS))
    # Its few deep cracks would show it repeating, so rock from elsewhere in the picture is laid over them.
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n; over = np.zeros((n, n), np.float32)
    for line in ([(0.47, 0.73), (0.56, 0.77), (0.64, 0.82), (0.70, 0.88), (0.80, 0.92), (0.87, 1.0), (1.02, 1.05)], [(0.61, 0.46), (0.70, 0.51), (0.81, 0.57)], [(0.02, 0.06), (0.10, 0.12), (0.17, 0.15)], [(0.0, 0.43), (0.12, 0.53), (0.25, 0.66)]):
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            for sx in (0, 1):
                for sy in (0, 1):
                    px, py = xx + sx - x0, yy + sy - y0; dx, dy = x1 - x0, y1 - y0; k = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
                    over = np.maximum(over, 1 - step(0.022, 0.05, np.hypot(px - dx * k, py - dy * k)))
    rag = soft(np.random.default_rng(3).normal(size=(n, n)), n / 160); over = step(0.35, 0.65, over + 0.22 * rag / rag.std() * (over > 0) * (over < 1))
    at = (int(n * 0.29), int(n * -0.33)); c = c * (1 - over[..., None]) + np.roll(c, at, (0, 1)) * over[..., None]
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; lum = c.mean(2)
    # The map lichen's yellow green is mostly let go to the pale grey green of its neighbours; rust and pink stay.
    yellow = step(0.04, 0.22, (np.minimum(r, g) - b - 0.8 * np.maximum(r - g, 0)) / lum)
    c = lum[..., None] + (c - lum[..., None]) * (1 - 0.7 * yellow - 0.12 * (1 - yellow))[..., None]
    low = soft(lum, n / 9); c = c * (low.mean() / low)[..., None] ** 0.8
    save('stone', c / c.mean((0, 1)) * np.array((130, 128, 122), np.float32), 42)


def apart(mask):
    """Parts the stones in a mask from each other where they touch: a number for each dot's stone, the same on both sides of the picture's edge; 0 where there's none."""
    n = mask.shape[0]; P = n // 8; wide = np.pad(mask, P, mode='wrap'); deep = ndimage.gaussian_filter(ndimage.distance_transform_edt(wide), 1.2); blob, _ = ndimage.label(wide)
    at = np.argwhere((ndimage.maximum_filter(deep, 7) == deep) & (deep > 1.2)); far = np.array([deep[y, x] for y, x in at]); own = list(range(len(at)))
    def top(i):
        while own[i] != i: i = own[i]
        return i
    for i, (y, x) in enumerate(at): # Two middles are one stone's when there's no neck between them; and so is the same one seen again over the edge.
        for k in range(i):
            v, u = at[k]; d = math.hypot(y - v, x - u)
            if d < 2.2 * (far[i] + far[k]) and blob[y, x] == blob[v, u]:
                t = np.linspace(0, 1, int(d) + 2); line = deep[np.round(y + (v - y) * t).astype(int), np.round(x + (u - x) * t).astype(int)]
                if line.min() > 0.80 * min(far[i], far[k]): own[top(i)] = top(k)
            if max(min((y - v) % n, (v - y) % n), min((x - u) % n, (u - x) % n)) < 3: own[top(i)] = top(k)
    out = np.zeros(wide.shape, np.int32); best = np.full(wide.shape, 1e9, np.float32)
    for i, (y, x) in enumerate(at):
        r = int(far[i] * 4 + 6); y0, x0 = max(0, y - r), max(0, x - r); box = (slice(y0, min(y + r, wide.shape[0])), slice(x0, min(x + r, wide.shape[1]))); yy, xx = np.mgrid[box]; off = np.hypot(yy - y, xx - x) - far[i]
        won = (off < best[box]) & (blob[box] == blob[y, x]); best[box][won] = off[won]; out[box][won] = top(i) + 1
    return out[P:P + n, P:P + n]


# What the stones on Lake Clark's beaches are (real-photos/lake-clark-nps/230.jpg, 215.jpg): slate, grey, brown, rust, olive, and only here and there a white one. How light, and its colour.
STONES = [(0.42, (0.95, 0.99, 1.07)), (0.54, (0.99, 1.0, 1.02)), (0.68, (1.04, 1.0, 0.93)), (0.50, (1.08, 0.99, 0.90)), (0.58, (1.12, 0.97, 0.86)), (0.48, (0.98, 1.02, 0.95)), (0.62, (1.06, 0.97, 0.97)), (0.97, (1.0, 1.0, 1.0))]


def shingle(size=768):
    """The lake's shore, 2.16 m a picture: pebbles the waves have rounded, sunk here and there in finer gravel. The gaps between them are its shade, so it needs no height of its own."""
    look = lambda name, kind: Image.open(f'{SRC}/t/{name}/{kind}.jpg').convert('RGB' if kind == 'Diffuse' else 'L').resize((size, size), Image.LANCZOS)
    c, h, fine, f = arr(look('ganges_river_pebbles', 'Diffuse')), arr(look('ganges_river_pebbles', 'Displacement')), arr(look('low_tide_rocks', 'Diffuse')), arr(look('low_tide_rocks', 'Displacement'))
    h = h - soft(h, size / 10); h /= h.std(); f = (f - soft(f, size / 30)); f /= f.std()
    # How high the fine gravel lies: in some places only the bigger pebbles stand out of it.
    rag = soft(np.random.default_rng(8).normal(size=(size, size)), size / 14); level = -0.55 + 0.85 * rag / rag.std()
    over = step(-0.25, 0.25, h - level - 0.12 * f)
    fine = fine / fine.mean((0, 1)) * np.array((104, 98, 90), np.float32); fine = 98 + (fine - 98) * 0.7; c = fine * (1 - over[..., None]) + c / c.mean((0, 1)) * np.array((122, 116, 108), np.float32) * over[..., None]
    # Shut in between the pebbles it's darker, and their tops catch the sky.
    top = np.maximum(h, level); shut = np.clip(soft(top, size / 110) - top, 0, 2); c = c * (1 - 0.30 * np.minimum(shut, 1.4) + 0.05 * np.clip(top - soft(top, size / 60), 0, 1))[..., None]
    # The river these are from has many white stones, a beach up here few: most are given the colours they have here, each stone its own.
    lum = soft(c.mean(2), 0.8); kind = apart(ndimage.binary_opening(ndimage.binary_fill_holes(ndimage.binary_closing(lum > 142, iterations=2)), iterations=2)); rng = np.random.default_rng(5)
    off, near = ndimage.distance_transform_edt(np.pad(kind, 32, mode='wrap') == 0, return_indices=True); off = off[32:-32, 32:-32]; of = np.pad(kind, 32, mode='wrap')[tuple(near)][32:-32, 32:-32]; rim = (off > 2.5) & (off < 6)
    mean = lambda m, a: np.bincount(of[m], a[m], kind.max() + 1) / np.maximum(np.bincount(of[m], minlength=kind.max() + 1), 1)
    inside = mean(kind > 0, lum); leave = (inside < 160) | (mean(rim, lum > 0.8 * inside[of]) > 0.3) # (only what's pale all over, and ends where its stone does)
    be = np.array([STONES[i] for i in rng.integers(0, len(STONES), kind.max() + 1)], dtype=object); be = np.array([k * np.array(t) for k, t in be], np.float32)
    be[leave] = 1; c = c * (1 + (be[of] - 1) * (step(5, 2, off) * step(92, 120, soft(c.mean(2), 0.5) + 40 * (off == 0)))[..., None]) # (its rim too)
    lum = c.mean(2, keepdims=True); c = lum + (c - lum) * 0.95; low = soft(lum[..., 0], size / 9); c = c * (low.mean() / low)[..., None] ** 0.55
    c = (c / c.mean((0, 1))) ** 0.84; save('gravel', c / c.mean((0, 1)) * np.array((117, 115, 111), np.float32), 45) # the land's shader squares it


def bedrock(size=768, metres=22):
    """
    Open rock from above, `metres` a picture: slabs, joints, ledges and the growth between them, from an air photo of glacier-worn
    granite. Not a picture to look at: its light is the rock's light and dark, from 0.42 up, and below 0.36 there's growth; its two
    colours are how the ledges slope, east and north. They're kept apart just as WebP keeps them, so neither spoils the other.
    """
    M = 1024; m = metres / M; rng = np.random.default_rng(8)
    def load(f, mode='RGB'): return arr(Image.open(f'{SRC}/t/aerial_rocks_02/{f}.jpg').convert(mode))
    c, h = load('Diffuse'), load('Displacement', 'L'); top, low, lum = c.max(2), c.min(2), c.mean(2)
    # Growth is what's strong in colour and not bright (lichen is both). Specks of either are let go.
    g = soft(step(0.42, 0.62, soft((top - low) / np.maximum(top, 20), 1.2)) * (1 - step(118, 150, soft(lum, 1.5))), 2.2) > 0.5
    def clean(x, least): lab, _ = ndimage.label(np.tile(x, (3, 3))); keep = np.bincount(lab.ravel()) >= least; keep[0] = False; return keep[lab][M:2 * M, M:2 * M]
    g = clean(g, 550); g = ~clean(~g, 400); t = np.tile(g, (3, 3))[M // 2:M // 2 + 2 * M, M // 2:M // 2 + 2 * M]
    into = ((ndimage.distance_transform_edt(t) - ndimage.distance_transform_edt(~t))[M // 2:M // 2 + M, M // 2:M // 2 + M] * m).astype(np.float32)
    rock = (into < -1.5 * m).astype(np.float32)
    # The rock's tone, carried on under the growth's rim, which is drawn back a little and made ragged: here there's more rock.
    y, got = lum * rock, rock.copy()
    for r in (1.5, 4, 10, 25, 60): k = soft(rock, r); w = np.clip(k * 8, 0, 1) * (1 - got); y += soft(lum * rock, r) / np.maximum(k, 1e-4) * w; got += w
    y /= soft(y, M / 12); own = step(0.2, 0.9, soft(rock, 2)); fine = np.clip(y / soft(y, 5), 0.4, 1.8); lay, have = np.zeros_like(y), np.zeros_like(y)
    for dx, dy in ((300, -40), (-330, 90), (180, 420), (-150, -380), (420, 300), (90, 150)): k = step(0.6, 0.95, soft(np.roll(rock, (dy, dx), (0, 1)), 2.5)) * (1 - have); lay += np.roll(fine, (dy, dx), (0, 1)) * k; have += k
    y *= own + (1 - own) * (lay + 1 - have)
    # Where water runs down it the photo is streaked, always the same way: on a slab at your feet that looks like the grain of an old plank. Joints are darker than that, and stay.
    for lean in (0, 0.16, -0.16, 0.32, -0.32):
        run = sum(np.roll(y, (k, round(k * lean)), (0, 1)) * np.exp(-(k / 13) ** 2 / 2) for k in range(-30, 31, 2)); y /= np.clip(run / ndimage.gaussian_filter1d(run, 20, axis=1, mode='wrap'), 0.74, 1.3) ** 0.75
    into = soft(into, 0.8) - 0.16 + 0.10 * smooth_noise(M, M, 40, 40, rng) + 0.07 * smooth_noise(M, M, 110, 110, rng)
    dark = np.clip(1 - y / soft(y, 7) - 0.06, 0, 1); y = np.clip(y, 0.2, 2) ** 0.6; y = y / y.mean() * (1 - 1.1 * dark)   # joints stay black
    # Its height, in metres: ledges and joints, and the growth a low cushion on top.
    hm = h / 255 * 3.4 * metres / 50; hp = hm - soft(hm, 60); under = step(-0.06, 0.14, into)
    hp = soft(hp * (1 - under) + soft(hp, 6) * under, 0.8) + 0.06 * step(-0.08, 0.18, into) - 0.05 * soft(dark, 1) * (1 - under)
    sx, sy = (np.roll(hp, -1, 1) - np.roll(hp, 1, 1)) / (2 * m), (np.roll(hp, 1, 0) - np.roll(hp, -1, 0)) / (2 * m)
    k = np.hypot(sx, sy); k = np.tanh(k / 1.1) * 1.1 / np.maximum(k, 1e-4); sx, sy = sx * k / 1.1 * 0.16, sy * k / 1.1 * 0.16
    y = np.clip(y * (1 - 0.2 * np.exp(-(into / 0.05) ** 2)) * 0.6, 0.33, 0.76); in_ = step(-0.02, 0.02, into); y = y * (1 - in_) + 0.26 * in_
    y, u, v = [arr(Image.fromarray(q.astype(np.float32)).resize((size, size), f)) for q, f in ((y, Image.LANCZOS), (sx, Image.BOX), (sy, Image.BOX))]
    save('bedrock', np.dstack([y + 1.402 * v, y - 0.344 * u - 0.714 * v, y + 1.772 * u]) * 255, 50)
    # The same rock's broad shape, two heights a metre, for the land itself to follow: so slabs stand up where they're painted, and moss lies in the low places.
    n = metres * 2; swell = soft(hm, 0.3 / m) - soft(hm, 5.5 / m); swell -= 0.10 * soft(step(-0.1, 0.3, into), 0.25 / m); swell = swell.reshape(M, M)[(np.arange(n) * M / n + M / n / 2).astype(int)][:, (np.arange(n) * M / n + M / n / 2).astype(int)]
    lo, hi = float(swell.min()), float(swell.max()); q = np.round((swell - lo) / (hi - lo) * 255).astype(np.uint8)
    open(os.path.join(OUT, 'bedrock.ts'), 'w').write(f"/** The broad shape of the open rock in bedrock.webp, by ../../art/bake.py: `n` heights each way over `metres`, from its top left, 0 to 255 for `low` to `high` metres. */\nexport const SWELL = {{ n: {n}, metres: {metres}, low: {lo:.3f}, high: {hi:.3f}, at: '{base64.b64encode(q.tobytes()).decode()}' }};\n")
    print('bedrock.ts', n, 'x', n, round(lo, 2), 'to', round(hi, 2), 'm')


def spruce_bark(w=448, h=576):
    """Spruce bark: thin round scales, grey where the weather has had them and red-brown where one has dropped, with crusts of lichen. Height in alpha."""
    rng = np.random.default_rng(31)
    c = arr(Image.open(f'{SRC}/t/pine_bark/Diffuse.jpg').convert('RGB').resize((w, h), Image.LANCZOS)); d = arr(Image.open(f'{SRC}/t/pine_bark/Displacement.jpg').convert('L').resize((w, h), Image.LANCZOS))
    d = d - ndimage.gaussian_filter(d, w / 14, mode='wrap'); d /= d.std(); red = np.clip((c[..., 0] - c.mean(2)) / 28 - 0.35, 0, 1)[..., None]
    c = match(c, (121, 107, 94), keep=0.4, sat=0.35, contrast=1.25)
    c = c * (1 - red * 0.55) + np.array((126, 88, 66), np.float32) * (c.mean(2, keepdims=True) / 105) * red * 0.55
    fine, mid, big = smooth_noise(w, h, 90, 116, rng), smooth_noise(w, h, 26, 34, rng), smooth_noise(w, h, 3, 4, rng)
    c *= (1 + 0.24 * np.clip(d, -2.4, 1.2) + 0.07 * fine)[..., None]
    crust = np.clip((0.55 * mid + 0.5 * fine + 0.7 * big + 0.12 * d - 0.42) * 2.4, 0, 1)[..., None] * 0.62
    c = c * (1 - crust) + np.array((143, 148, 128), np.float32) * (1 + 0.12 * d + 0.12 * fine)[..., None] * crust
    c = c / c.mean((0, 1)) * np.array((121, 109, 97), np.float32)
    save('bark', np.dstack([np.clip(c, 0, 255), np.clip(145 + 42 * d, 30, 255)]), 62, alpha_quality=40)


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


def smooth_noise(w, h, cx, cy, rng):
    """Soft noise from -1 to 1 that joins across all its edges, cx by cy lumps."""
    g = rng.random((cy, cx)); g = np.pad(g, 2, mode='wrap')
    big = ndimage.zoom(g, (h / cy, w / cx), order=3, mode='grid-wrap', grid_mode=True)
    y0, x0 = int(2 * h / cy), int(2 * w / cx)
    return np.clip(big[y0:y0 + h, x0:x0 + w] * 2 - 1, -1, 1).astype(np.float32)


def timber():
    """Everything cut and carried, in one picture so a whole camp draws at once: bark, peeled wood, and sawn ends.
    The first two run up the picture and tile that way (TIMBER in ../src/kit.ts says where each is)."""
    W, H, G, rng = 1024, 512, 16, np.random.default_rng(5)
    cv = np.zeros((H, W, 3), np.float32)
    b = arr(Image.open(f'{SRC}/t/pine_bark/Diffuse.jpg').convert('RGB').resize((H, H), Image.LANCZOS))
    b = arr(pic(match(b, (121, 107, 94), keep=0.5, sat=0.5, contrast=1.45)).resize((384 - 2 * G, H), Image.LANCZOS))
    raw = arr(Image.open(f'{SRC}/t/rough_wood/Diffuse.jpg').convert('RGB').resize((H, H), Image.LANCZOS))
    w = arr(pic(match(raw, (150, 128, 102), keep=0.55, sat=0.9, contrast=1.35)).resize((384 - 2 * G, H), Image.LANCZOS))
    for x, a in ((0, b), (384, w)): cv[:, x:x + 384] = np.pad(a, ((0, 0), (G, G), (0, 0)), mode='wrap')
    # Sawn ends: the wood photo's own grain bent round into rings; one fresh, one gone grey and split.
    n = 256; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) - n / 2 + 0.5
    for k, (tone, con) in enumerate((((186, 152, 108), 0.75), ((148, 130, 108), 1.0))):
        cx, cy = (6, -5) if k else (-8, 6)
        r, a = np.hypot(xx - cx, yy - cy), np.arctan2(yy - cy, xx - cx)
        r = r * (1 + 0.035 * np.sin(a * 2 + k) + 0.02 * np.sin(a * 5 + 2 * k))
        grain = ndimage.gaussian_filter1d(raw.mean(2), 9, axis=0, mode='wrap')
        rings = ndimage.map_coordinates(grain, [(a / 6.2832 * 24) % H, (r * 2.3 + k * 130) % H], order=1, mode='grid-wrap')
        rings = rings / rings.mean() + 0.10 * np.sin(r * 0.62 + 1.5 * np.sin(r * 0.05)) + 0.05 * smooth_noise(n, n, 60, 60, rng)
        c = np.array(tone, np.float32) * (1 + (rings - rings.mean()) * con)[..., None]
        for q in range(3 + 4 * k):  # splits running out from the heart
            t = rng.random() * 6.28; along = (xx - cx) * np.cos(t) + (yy - cy) * np.sin(t); off = np.abs(-(xx - cx) * np.sin(t) + (yy - cy) * np.cos(t) + 2.5 * np.sin(along * 0.09 + q))
            c *= 1 - (0.75 * np.clip((0.5 + along * 0.018 - off) * 1.1, 0, 1) * (along > 4) * (along < 60 + 60 * rng.random()))[..., None]
        edge = np.hypot(xx, yy) / (n / 2)
        c *= (1 - 0.45 * np.clip((edge - 0.86) / 0.08, 0, 1))[..., None]
        c = np.where(edge[..., None] > 0.94, np.array((70, 56, 44), np.float32) * (0.8 + 0.4 * raw[:n, :n].mean(2, keepdims=True) / 128), c)
        cv[k * n:(k + 1) * n, 768:] = c
    save('timber', cv, 78)


JOBS = {
    'stone': granite, 'bedrock': bedrock, 'gravel': shingle,
    'bark': spruce_bark,
    'bough': bough, 'leaves': leaves, 'fern': fern, 'grass': grass, 'fabric': fabric, 'scans': scans, 'timber': timber,
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in ONLY or JOBS: JOBS[k]()
