"""The cabin logs' picture: peeled spruce trunks, four of them one over the other, each half way round (its face from seam to seam) and 3.125 m long, running on into itself.
The wood, its checks and its small knots are photographs of a wall of round logs (Poly Haven's beam_wall_01 and wooden_rough_planks, CC0), with the moss taken out of their colour. What a
drawknife leaves is drawn over that after the Park Service's photographs of the cabins at Lake Clark: long flats, and the red inner bark still on in strips and islands.
   python3 1_picture.py <folder with the 2k pictures> <src/art>"""
import sys, numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as blur, map_coordinates as at, zoom
SRC, ART = sys.argv[1:3]; W, H, BANDS = 2048, 1024, 4; B = H // BANDS; rng = np.random.default_rng(11)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
im = lambda n, m: np.asarray(Image.open(f'{SRC}/{n}_{m}.jpg').convert('RGB' if m == 'diff' else 'L'), float) / 255
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def noise(nx, ny, octaves=3, seed=0):
    """0..1 over a band, running on into itself along it: nx, ny lumps along and across."""
    r = np.random.default_rng(seed); out = np.zeros((B, W)); a = 1; s = 0
    for o in range(octaves):
        g = r.random((ny * 2 ** o + 3, nx * 2 ** o)); y, x = np.mgrid[0:B, 0:W]; out += a * at(g, [1 + y / B * ny * 2 ** o, x / W * nx * 2 ** o], order=3, mode='grid-wrap'); s += a; a *= .5
    return out / s
def logs(name):
    """The logs of one photograph: between which rows each lies."""
    c = lin(im(name, 'diff')); dark = blur(c.mean((1, 2)), 3); wide = len(dark); cuts = [i for i in range(wide) if dark[i] == dark[max(0, i - 90):i + 91].min() and dark[i] < .72 * np.median(dark)]
    return c, im(name, 'disp'), [(a, b) for a, b in zip(cuts, cuts[1:]) if 200 < b - a < 460]
FACES = []
for name in ('beam_wall_01', 'wooden_rough_planks'):
    c, d, rows = logs(name); print(name, rows)
    for a, b in rows:
        th = np.linspace(-1.48, 1.48, B); y = (a + b) / 2 + (b - a) / 2 * .86 * np.sin(th); x = np.arange(W // 2) * 2 + .5; Y, X = np.meshgrid(y, x, indexing='ij')
        red, dep = at(blur(c[..., 0] * .8 + c[..., 1] * .2, (.3, .9)), [Y, X], order=1, mode='grid-wrap'), at(blur(d, .8), [Y, X], order=1, mode='grid-wrap')
        # (what's left of the photograph is its fine light and dark: not its moss, nor the shade at the log's own edges)
        fine = lambda q, s: q / np.maximum(blur(q, s, mode=('nearest', 'wrap')), 1e-3); FACES.append((np.clip(fine(red, (26, 70)), .2, 1.9), dep - blur(dep, (14, 40), mode=('nearest', 'wrap'))))
print(len(FACES), 'faces')
col = np.zeros((H, W, 3)); nor = np.zeros((H, W, 3))
PICK = [(0, 2), (1, 4), (3, 5), (2, 7)]; BARK = [.10, .50, .30, .17]; x = np.arange(W); yy = np.arange(B)[:, None]; th = (yy + .5) / B * np.pi - np.pi / 2; MM = 3125 / W
for k in range(BANDS):
    tile = lambda q: np.concatenate([q, q], 1); (la, da), (lb, db) = [FACES[i % len(FACES)] for i in PICK[k]]; lb, db = lb[::-1], db[::-1]
    edge = (noise(10, 5, 3, 40 + k) - .5) * 190; m = step(-60, 60, W / 4 - np.abs((x + edge) % W - W / 2)); light, deep = tile(la) * (1 - m) + tile(lb) * m, tile(da) * (1 - m) + tile(db) * m
    # The flats a drawknife leaves: each a board's width of the round, its edges wandering. `tilt`: how far its face is from the round's own.
    n = 7; lines = np.linspace(-np.pi / 2, np.pi / 2, n + 1)[None, :] + (rng.random((1, n + 1)) - .5) * .2; wander = [(noise(9, 1, 2, 100 * k + i)[B // 2] - .5) * .34 for i in range(n + 1)]; L = np.stack([lines[0, i] + wander[i] for i in range(n + 1)]); L.sort(0)
    tilt = np.zeros((B, W)); rim = np.zeros((B, W))
    for i in range(n): a, b = L[i], L[i + 1]; inn = (th >= a) & (th < b); tilt += np.where(inn, th - (a + b) / 2, 0); rim = np.maximum(rim, np.exp(-((th - a) * 32) ** 2))
    tilt *= .55 + .45 * step(.35, .6, noise(14, 4, 2, 7 + k)); tilt = blur(tilt, (1.5, 3), mode=('nearest', 'wrap'))
    # Inner bark the knife passed over: long islands, ragged along the grain, more of it in the hollows between the flats.
    isle = .46 * noise(11, 9, 3, 20 + k) + .34 * noise(26, 34, 3, 30 + k) + .2 * noise(70, 90, 2, 90 + k) + .05 * rim + .06 * np.abs(tilt) + .05 * (noise(200, 40, 2, 60 + k) - .5); cut = np.quantile(isle, 1 - BARK[k]); bark = step(cut - .012, cut + .022, isle) * (.72 + .28 * step(.3, .6, noise(40, 30, 2, 95 + k))); thin = step(cut - .07, cut, isle) * (1 - bark)
    # Knots: where a limb was cut off, dark and hard, the grain swelling round it.
    knot = np.zeros((B, W)); ring = np.zeros((B, W)); bump = np.zeros((B, W))
    for i in range(9):
        u, v, r = (i + .15 + .7 * rng.random()) * W / 9, B * (.14 + .72 * rng.random()), 5.5 + 6.5 * rng.random(); dx = (x - u + W / 2) % W - W / 2; q = np.hypot(dx / 1.35, (yy - v)) + 2.2 * (noise(90, 24, 2, 300 + i + 20 * k) - .5); knot = np.maximum(knot, step(r + 1.5, r - 1.5, q)); ring = np.maximum(ring, np.exp(-((q - r * 1.25) / (r * .28)) ** 2)); bump = np.maximum(bump, np.exp(-(q / (r * 2.1)) ** 2) * r * .5)
    # Long checks, as it dried.
    check = np.zeros((B, W))
    for i in range(4):
        u, n2, v = rng.random() * W, 260 + 620 * rng.random(), B * (.2 + .6 * rng.random()); dx = (x - u) % W; t = dx / n2; line = v + (noise(40, 1, 3, 500 + i + 10 * k)[B // 2] - .5) * 16; check = np.maximum(check, np.where(t < 1, np.sin(np.pi * np.clip(t, 0, 1)) ** .5, 0) * np.exp(-((yy - line) / 1.15) ** 2))
    age = noise(7, 3, 3, 70 + k)[..., None]; pale = np.array([.43, .285, .155]) * (1 - age) + np.array([.335, .262, .185]) * age; red = np.array([.150, .078, .044]) * (.75 + .6 * noise(60, 14, 3, 80 + k)[..., None])
    c = pale * np.clip(light, .25, 1.7)[..., None] ** 1.15; c *= (1 - .18 * rim * (1 - bark))[..., None]; c = c * (1 - .34 * thin[..., None] * np.array([.7, 1, 1.15])); b_ = bark[..., None]; c = c * (1 - b_) + red * np.clip(light, .5, 1.5)[..., None] * b_
    c = c * (1 - .9 * knot[..., None]) + np.array([.058, .030, .017]) * (.7 + .6 * light[..., None]) * .9 * knot[..., None]; c *= (1 - .25 * ring * (1 - knot))[..., None]; c *= (1 - .85 * np.clip(check, 0, 1))[..., None]
    high = (deep * 9 + 1.5 * bark - 3.2 * np.clip(check, 0, 1) + bump - 1.1 * knot + .5 * (light - 1)) / MM; gy, gx = np.gradient(np.concatenate([high[:, -4:], high, high[:, :4]], 1)); gx, gy = gx[:, 4:-4], gy[:, 4:-4]
    N = np.stack([-gx, gy + np.tan(np.clip(tilt, -.5, .5)) * -1., np.ones_like(gx)], 2); N /= np.linalg.norm(N, axis=2, keepdims=True); col[k * B:(k + 1) * B], nor[k * B:(k + 1) * B] = c, N
print('mean', col.mean((0, 1)).round(3))
Image.fromarray(np.uint8(np.clip(srgb(np.clip(col, 0, 1)), 0, 1) * 255 + .5)).save(f'{ART}/hewn.webp', quality=82, method=6); Image.fromarray(np.uint8(np.clip(nor * .5 + .5, 0, 1) * 255 + .5)).save(f'{ART}/hewn_n.webp', quality=80, method=6)
