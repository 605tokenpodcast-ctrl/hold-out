"""python hide.py: the flesh side of a skin laid open, neck up, for ../src/hides3d.ts: a pale film over pink, fat left along the back and at the flanks, the veins that
ran in it, and the strokes of the scraper. All from chance and our own drawing. Dried or smoked, the game uses only how light each place is. -> ../src/art/hide.webp"""
import os; import numpy as np; from PIL import Image, ImageDraw; from scipy.ndimage import gaussian_filter as soft, map_coordinates
W, H, K = 768, 896, 2; w, h = W * K, H * K; r = np.random.default_rng(5); X, Y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, 1 - (np.arange(h) + 0.5) / h * 2)
def noise(s, sx=1.0, sy=1.0): q = soft(r.normal(0, 1, (h, w)), (s * K * sy, s * K * sx)); return q / q.std()
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); lin = lambda c: np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
def lay(c, hue, k): return c + (lin(hue) - c) * np.clip(k, 0, 1)[..., None]
big, mid, small = noise(70), noise(26), noise(8); side = np.abs(X)
c = np.tile(lin('#cda096'), (h, w, 1)); c = lay(c, '#b9786e', step(-0.2, 1.6, big) * 0.6); c = lay(c, '#d9b3a4', step(0.1, 1.5, mid + 0.4 * big) * 0.6)
c = lay(c, '#9a4f4a', step(0.9, 2.2, noise(18) + 0.5 * small) * 0.55)                                          # where a little of the meat stayed on it
bend = [Y_ + 22 * K * q for Y_, q in zip(np.mgrid[0:h, 0:w], (noise(40), noise(34)))]; film = map_coordinates(noise(10, 0.7, 2.2) + 0.5 * noise(4, 0.6, 2.4), bend, order=1, mode='reflect') + 0.5 * mid; c = lay(c, '#e0d3cf', step(-0.9, 2.2, film) * 0.62)         # the film over it, drawn out lengthwise
fat = step(0.35, 1.3, 0.8 * mid + 0.5 * small + 1.5 * np.exp(-((X / 0.16) ** 2)) * step(0.75, 0.3, Y) + 1.2 * np.exp(-(((side - 0.5) / 0.13) ** 2)) * step(-0.75, -0.45, Y) * step(0.35, 0.05, Y) - 0.9); c = lay(c, '#e2cfb2', soft(fat, 3 * K) * 0.7); c = c * (1 + 0.10 * (fat * small))[..., None]
# Veins: each starts at an armpit or the groin and runs out over the flank, parting as it goes.
vein = Image.new('L', (w, h)); d = ImageDraw.Draw(vein)
def run(x, y, a, t, long, deep=0):
    for _ in range(int(long)):
        a += r.normal(0, 0.11); X1, Y1 = x + np.sin(a) * 9 * K, y - np.cos(a) * 9 * K; d.line([(x, y), (X1, Y1)], fill=int(90 + 150 * min(1, t / 5)), width=max(1, round(t * K))); x, y = X1, Y1; t *= 0.985
        if deep < 4 and r.random() < 0.085 and t > 0.7: s = r.choice([-1, 1]); run(x, y, a + s * r.uniform(0.35, 0.8), t * r.uniform(0.5, 0.75), long * 0.6, deep + 1)
for s in (-1, 1):
    for x, y, a, t in ((0.55, 0.5, 2.6, 4.0), (0.62, 0.42, 3.3, 3.0), (0.5, -0.55, 0.45, 4.2), (0.58, -0.6, -0.1, 3.0), (0.36, 0.72, 0.2, 2.6), (0.2, -0.75, 0.3, 2.4)): run((0.5 + s * x / 2) * w, (0.5 - y / 2) * h, a * s if s > 0 else -a, t, 44)
v = np.asarray(vein).astype(float) / 255; c = lay(c, '#a65a55', soft(v, 5 * K) * 1.6); c = lay(c, '#5d2f38', soft(v, 0.9 * K) * (0.75 - 0.35 * fat))
# The scraper's strokes: short and broad, away from the middle, each with a bright edge.
st = np.zeros((h, w)); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
for _ in range(900): x, y = r.random(2) * (w, h); a = np.arctan2(y - h / 2, x - w / 2) + r.normal(0, 0.5); L = r.uniform(18, 60) * K; d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=int(r.uniform(60, 190)), width=round(r.uniform(1, 2.5) * K))
st = soft(np.asarray(im).astype(float) / 255, 1.0 * K); c = c * (1 + 0.22 * (st - soft(st, 6 * K)))[..., None] * np.exp(0.05 * noise(1.2) + 0.05 * noise(2.6))[..., None]
c = c * (1 - 0.35 * np.exp(-((X / 0.012) ** 2)) * step(0.85, 0.7, Y) * step(-0.95, -0.8, Y) * (0.5 + 0.2 * mid))[..., None]                # the line of the back
im = Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).resize((W, H), Image.LANCZOS); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/hide.webp'); im.save(f, quality=62, method=6); q = (np.asarray(im) / 255.0) ** 2.2; print(os.path.getsize(f), 'light', (q @ [0.3, 0.59, 0.11]).mean(), q.mean((0, 1)))
