"""The shore gravel's height, by the same steps as shingle() in bake.py, which laid the picture and left the height out.

    python3 art/shore.py <folder with t/ganges_river_pebbles and t/low_tide_rocks>

Puts it in ../src/art/lumps.webp as the fourth row, under litter, moss and turf (ground.py). Where they're from: CREDITS.md."""
import sys, os; import numpy as np; from PIL import Image
SRC = sys.argv[1]; ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
def soft(a, r):                                                                                   # joins across the edges
    if a.ndim == 3: return np.dstack([soft(a[..., i], r) for i in range(a.shape[2])])
    n = a.shape[0]; x = np.minimum(np.arange(n), n - np.arange(n)); k = np.exp(-x * x / (2 * r * r)) * (x <= int(4 * r + .5)); k = np.fft.fft(k / k.sum()).real; return np.fft.ifft2(np.fft.fft2(a) * k[:, None] * k[None]).real.astype(np.float32)
arr = lambda im: np.asarray(im).astype(np.float32); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); size = 768
look = lambda name, kind: Image.open(f'{SRC}/t/{name}/{kind}.jpg').convert('RGB' if kind == 'Diffuse' else 'L').resize((size, size), Image.LANCZOS)
c, h, fine, f = arr(look('ganges_river_pebbles', 'Diffuse')), arr(look('ganges_river_pebbles', 'Displacement')), arr(look('low_tide_rocks', 'Diffuse')), arr(look('low_tide_rocks', 'Displacement'))
h = h - soft(h, size / 10); h /= h.std(); f = f - soft(f, size / 30); f /= f.std()
rag = soft(np.random.default_rng(8).normal(size=(size, size)), size / 14); level = -.55 + .85 * rag / rag.std(); over = step(-.25, .25, h - level - .12 * f)
fine = fine / fine.mean((0, 1)) * np.array((104, 98, 90), np.float32); fine = 98 + (fine - 98) * .7; c = fine * (1 - over[..., None]) + c / c.mean((0, 1)) * np.array((122, 116, 108), np.float32) * over[..., None]
G = arr(Image.open(f'{ART}/gravel.webp').convert('RGB')); d = lambda a: (a - soft(a, 20)).ravel(); mine, his = d(c.mean(2)), d(G.mean(2)); print('picture made again against the game\'s', round(float(np.corrcoef(mine, his)[0, 1]), 3), 'and turned half way, to compare', round(float(np.corrcoef(np.roll(mine, size * size // 2), his)[0, 1]), 3))
up = level + (np.maximum(h, level) - level) * 1.0 + .10 * f * (1 - over); up = up - soft(up, size / 6); up = soft(up, 1.1); lo, hi = np.percentile(up, (.5, 99.7)); up = np.clip((up - lo) / (hi - lo), 0, 1); guess = np.clip(.33 + (G[..., 1] / 255 - .46) * 1.3, .05, 1)
print('height against the game\'s guess from brightness', round(float(np.corrcoef(up.ravel(), guess.ravel())[0, 1]), 3), 'middle height', round(float(np.median(up)), 2), 'guess', round(float(np.median(guess)), 2))
f = f'{ART}/lumps.webp'; L = np.asarray(Image.open(f).convert('L')); m = L.shape[1]; assert L.shape[0] in (3 * m, 4 * m), L.shape; was = os.path.getsize(f)
row = np.asarray(Image.fromarray((up * 255 + .5).astype(np.uint8)).resize((m, m), Image.LANCZOS)); Image.fromarray(np.vstack([L[:3 * m], row])).save(f, quality=70, method=6); print('lumps', was, '->', os.path.getsize(f), 'bytes')
