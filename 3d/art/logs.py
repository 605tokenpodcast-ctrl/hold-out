"""python logs.py <timber.webp> <timber_n.webp>: the peeled wood in the camp's timber picture made to look like the logs of the old cabins at Lake Clark
(NPS photos): brown and olive-grey where the weather has had it, orange where that has flaked away along the grain, dark round knots, and only a few long
checks where there were cracks all over. Give it the two pictures as they were at commit 8824593 (it isn't to be run on its own work); it writes ../src/art/timber*.webp."""
import os, sys
import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art'); col, nor = (np.asarray(Image.open(f).convert('RGB'), float) / 255 for f in sys.argv[1:3])
L, R, W, H = 400, 752, 352, 512                                                   # the strip that goes once round a log (kit.ts, TIMBER); it tiles both ways, with a margin either side
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * t[..., None]
def streaks(seed, across, along):
    """Noise that tiles, drawn out along the grain (dots): about -1 to 1."""
    n = gaussian_filter(np.random.default_rng(seed).normal(size=(H, W)), (along, across), mode='wrap'); return n / n.std() / 2.2
def dots(x, y): X, Y = np.meshgrid(np.arange(W), np.arange(H)); return (X - x + W / 2) % W - W / 2, (Y - y + H / 2) % H - H / 2
s = col[:, L:R]; lum = s.mean(2); wide = gaussian_filter(lum, (24, 6), mode='wrap'); fine = np.clip(lum / wide, 0.35, 1.5)
long = step(0.45, 0.8, streaks(3, 5, 60)); fine = np.where(fine < 0.93, 0.93 - (0.93 - fine) * (0.3 + 0.7 * long), 1 + (fine - 1) * 0.75)                  # most of the cracks closed up, a few left whole
a = streaks(5, 9, 40); c = mix(np.broadcast_to(rgb('#927650'), s.shape), rgb('#a8926f'), step(-0.5, 0.8, a)); c = mix(c, rgb('#7a694c'), 0.7 * step(0.1, 0.9, streaks(6, 14, 70)))
f = 0.7 * streaks(8, 2.2, 22) + 0.8 * streaks(9, 24, 90) + 0.6 * streaks(10, 0.7, 7); flaked = step(0.5, 0.95, f); c = mix(c, mix(np.broadcast_to(rgb('#b07a42'), s.shape), rgb('#cb9e66'), step(-0.4, 0.6, streaks(11, 2, 18))), 0.8 * flaked)
c = mix(c, rgb('#d6bd92'), 0.5 * step(0.36, 0.5, f) * step(0.66, 0.5, f)); c = mix(c, rgb('#5a3d26'), 0.45 * step(0.8, 1.2, streaks(12, 3, 14) + 0.3 * streaks(13, 30, 80)))        # a pale splintered edge to it; and scraps of the inner bark
n = nor[:, L:R] * 2 - 1; r = np.random.default_rng(4); up = np.zeros((H, W))
for i in range(11):
    x, y = r.uniform(0, W), (i + r.uniform(0.1, 0.9)) * H / 11; w = r.uniform(4.5, 8.5); dx, dy = dots(x, y); d = np.hypot(dx, dy / 1.35) / w * (1 + 0.1 * np.sin(np.arctan2(dy, dx) * 3 + i)); flow = np.exp(-(dx / (w * 2.2)) ** 2 - (dy / (w * 6)) ** 2)
    c = mix(c, rgb('#6b4a2c'), 0.55 * flow * step(0.5, 2.5, d)); c = mix(c, rgb('#5a3a22'), 0.85 * step(1.25, 0.75, d)); c = mix(c, rgb('#8f6238'), 0.7 * step(0.55, 0.3, np.abs(d - 0.45)) * step(1, 0.6, d)); c = mix(c, rgb('#1d130c'), 0.75 * (i % 3 == 0) * step(1.4, 0.4, np.abs(dx * np.cos(i) + dy * np.sin(i))) * step(0.8, 0.5, d)); up += np.exp(-d ** 2) * 1.3
out = np.clip(c * fine[..., None], 0, 1); out *= (s.mean() / out.mean()) * 1.04                                       # as light as it was, near enough, so what's painted with it doesn't change
n[..., :2] *= 0.62; dy, dx = np.gradient(gaussian_filter(up - 0.35 * flaked + 0.05 * step(0.42, 0.52, f), 0.8, mode='wrap')); n[..., 0] -= dx * 0.9; n[..., 1] += dy * 0.9; n /= np.linalg.norm(n, axis=2)[..., None]
for pic, new, name, q in ((col, out, 'timber', 82), (nor, n * 0.5 + 0.5, 'timber_n', 82)):
    p = pic.copy(); p[:, L - 16:R + 16] = np.take(new, np.arange(-16, W + 16) % W, 1); f_ = f'{ART}/{name}.webp'; Image.fromarray((np.clip(p, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f_, 'WEBP', quality=q, method=6); print(name, os.path.getsize(f_))
