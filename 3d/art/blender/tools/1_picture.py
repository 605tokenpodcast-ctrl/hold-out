"""The tools' picture: the axe's own photographs (Poly Haven's wooden_axe_02) and strips of wood, steel, paint, rubber, leather, bark and cord for the rest, all CC0 but the cord and the winding, which are drawn.
   python3 1_picture.py <src/art>      (th/: 1k pictures `<name>_d.jpg` and `_n.jpg`; the axe's at 2k)"""
import sys, json, os, numpy as np; from PIL import Image, ImageFilter
ART = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); S = 1024; rng = np.random.default_rng(5)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
col = np.full((S, S, 3), .1); nor = np.zeros((S, S, 3)); nor[..., 2] = 1
REG = json.load(open(HERE + '/places.json')); im = lambda p: Image.open(p).convert('RGB'); arr = lambda i: np.asarray(i, float) / 255
def put(name, c, n):
    x0, y0, x1, y1 = REG[name]; p = 6; pad = lambda a: np.pad(a, ((p, p), (p, p), (0, 0)), 'edge'); w = (slice(max(0, y0 - p), y1 + p), slice(max(0, x0 - p), x1 + p)); cut = lambda a: pad(a)[p - min(p, y0):, p - min(p, x0):][:S, :S]
    a, b = cut(c), cut(n); h, k = col[w].shape[:2]; col[w] = a[:h, :k]; nor[w] = b[:h, :k] / np.linalg.norm(b[:h, :k], axis=2, keepdims=True)
def strip(name, src, metres, high, turn=False, mean=None, sat=1., contrast=1., rough=1., at=(0, 0), fix=None):
    """A piece of a photograph `metres` long over the strip's length; `high`: how wide the photograph is in metres. `turn`: its grain ran up and down."""
    x0, y0, x1, y1 = REG[name]; W, H = x1 - x0, y1 - y0; C, N = im(f'th/{src}_d.jpg'), im(f'th/{src}_n.jpg'); s = round(high / metres * W)
    if turn: C = C.transpose(Image.ROTATE_90); N = N.transpose(Image.ROTATE_90)
    if s < max(W, H): C, N = [(lambda b: (b.paste(i, (0, 0)), b.paste(i.transpose(Image.FLIP_LEFT_RIGHT), (i.width, 0)), b)[-1])(Image.new('RGB', (2 * i.width, i.height))) for i in (C, N)]; size = (2 * s, s)
    else: size = (s, s)
    C, N = [arr(i.resize(size, Image.LANCZOS).crop((*at, at[0] + W, at[1] + H))) for i in (C, N)]; N = N * 2 - 1
    if turn: N = np.stack([-N[..., 1], N[..., 0], N[..., 2]], 2) # (the photograph's directions turn with it)
    c = lin(C); m = c.mean((0, 1)); g = c.mean(2, keepdims=True); c = (g + (c - g) * sat); c = m * np.clip(c / m, .02, 9) ** contrast if contrast != 1 else c
    if mean is not None: c = c / c.mean((0, 1)) * np.array(mean)
    N[..., :2] *= rough; put(name, fix(c) if fix else c, N)
# The axe's own, with the name burnt into its handle taken out
A = im('th/axe_d.jpg'); a = arr(A).copy(); yy, xx = np.mgrid[0:2048, 0:2048]; m = np.clip(1.35 - np.hypot((xx - 1402) / 62, (yy - 1822) / 165), 0, .35)[..., None] / .35; m = np.asarray(Image.fromarray(np.uint8(m[..., 0] * 255)).filter(ImageFilter.GaussianBlur(9)), float)[..., None] / 255
b = np.roll(a, (330, 8), (0, 1)); k = a[1560:1660, 1330:1470].mean((0, 1)) / b[1740:1900, 1350:1450].mean((0, 1)); a = a * (1 - m) + np.clip(b * k, 0, 1) * m; n2 = arr(im('th/axe_n.jpg')); n2 = n2 * (1 - m) + np.roll(n2, (330, 8), (0, 1)) * m
x0, y0, x1, y1 = REG['AXE']; w = x1 - x0; small = lambda q: arr(Image.fromarray(np.uint8(np.clip(q, 0, 1) * 255 + .5)).resize((w, w), Image.LANCZOS)); c = lin(small(a)); n = small(n2) * 2 - 1
col[y0:y1, x0:x1] = c; nor[y0:y1, x0:x1] = n / np.linalg.norm(n, axis=2, keepdims=True)
strip('WOOD', 'oak_veneer_01', .55, .55, True, (.33, .195, .083), .9, 1.1, 1.)
strip('DARKWOOD', 'rosewood_veneer1', .30, .6, True, (.105, .048, .024), .62, .9, .8, (20, 60))
strip('PALE', 'white_maple_veneer', .4, .6, False, (.80, .66, .45), .9, 1.5)
strip('BARK', 'bark_willow_02', .5, .5, True, (.12, .088, .062), .8, .9, 1.)
strip('LEATHER', 'brown_leather', .25, .35, False, (.085, .045, .022), .9, 1.3, 1.3)
strip('RUBBER', 'brown_leather', .45, .35, False, (.014, .0145, .015), 0., 1., .9, (40, 90))
strip('PLASTIC', 'brown_leather', .7, .35, False, (.40, .40, .40), 0., .35, .35)
# Forged steel from the axe's own head; ground steel, its scratches running along it
h = arr(im('th/axe_d.jpg'))[500:820, 120:760]; hn = arr(im('th/axe_n.jpg'))[500:820, 120:760] * 2 - 1; x0, y0, x1, y1 = REG['IRON']; W, H = x1 - x0, y1 - y0; g = arr(Image.fromarray(np.uint8(h * 255)).resize((W, W // 2), Image.LANCZOS))[:H]; gn = arr(Image.fromarray(np.uint8((hn * .5 + .5) * 255)).resize((W, W // 2), Image.LANCZOS))[:H] * 2 - 1
c = lin(g); put('IRON', c / c.mean((0, 1)) * np.array([.078, .076, .073]), gn)
x0, y0, x1, y1 = REG['STEEL']; W, H = x1 - x0, y1 - y0; f = rng.normal(0, 1, (H, W + 240)); k = np.ones(120) / 120; f = np.apply_along_axis(lambda r: np.convolve(r, k, 'same'), 1, f)[:, 120:120 + W]; f /= f.std(); blot = np.asarray(Image.fromarray(np.uint8(np.clip(rng.normal(.5, .2, (6, 12)), 0, 1) * 255)).resize((W, H), Image.BICUBIC), float) / 255 - .5
c = .17 * (1 + .09 * f + .22 * blot)[..., None] * np.array([.97, 1., 1.02]); spots = np.asarray(Image.fromarray(np.uint8((rng.random((H, W)) > .9985) * 255)).filter(ImageFilter.GaussianBlur(1.1)), float)[..., None] / 40; c = c * (1 - np.clip(spots, 0, .6)) + np.array([.10, .055, .03]) * np.clip(spots, 0, .6)
put('STEEL', c, np.stack([0 * f, np.gradient(f, axis=0) * .10, 1 + 0 * f], 2))
# Red paint: how worn it is from a photograph of painted steel; where it's scratched through, the steel shows
def red(c):
    l = c.mean(2, keepdims=True); l = l / l.mean(); q = np.clip((l - 1.45) / .7, 0, 1); return np.array([.30, .026, .016]) * np.clip(l, .55, 1.35) ** .7 * (1 - q) + np.array([.20, .19, .185]) * q
x0, y0, x1, y1 = REG['PAINT']; W, H = x1 - x0, y1 - y0; hurt = np.zeros((4 * H, 4 * W)); from PIL import ImageDraw; I = Image.new('L', (4 * W, 4 * H)); D = ImageDraw.Draw(I)
for i in range(150): # where it's been scraped and knocked: short scores along it, and chips in clusters
    x, y = rng.uniform(0, 4 * W), rng.uniform(0, 4 * H); l = rng.gamma(1.6, 26); a = rng.normal(0, .35); D.line([(x, y), (x + l * np.cos(a), y + l * np.sin(a))], fill=int(rng.uniform(70, 230)), width=int(rng.integers(1, 5)))
for i in range(16):
    x, y = rng.uniform(0, 4 * W), rng.uniform(0, 4 * H)
    for j in range(rng.integers(4, 16)):
        q, r, k = rng.normal(0, 26, 2), rng.gamma(2., 3.2), rng.integers(5, 9); D.polygon([(x + q[0] * 2 + r * rng.uniform(.6, 1.5) * np.cos(t), y + q[1] + r * rng.uniform(.5, 1.1) * np.sin(t)) for t in np.arange(k) / k * 6.283], fill=int(rng.uniform(150, 255)))
hurt = np.asarray(I.resize((W, H), Image.BOX), float)[..., None] / 255; dirt = np.asarray(Image.fromarray(np.uint8(np.clip(rng.normal(.5, .25, (7, 26)), 0, 1) * 255)).resize((W, H), Image.BICUBIC), float)[..., None] / 255
def worn(c): c = red(c) * (.62 + .55 * dirt); c = c * (1 - .5 * hurt ** .5) ; q = np.clip(hurt * 2.2 - .7, 0, 1); return c * (1 - q) + q * np.array([.15, .135, .125]) * (.7 + .6 * dirt)
strip('PAINT', 'green_metal_rust', .6, .9, False, None, 1., 1., 1., (60, 190), worn)
# Cord: three strands laid round each other, along x. Winding: fine turns of thread across it
x0, y0, x1, y1 = REG['CORD']; W, H = x1 - x0, y1 - y0; yy, xx = np.mgrid[0:H, 0:W]; u = xx / 22 + yy / H * 3; s = np.abs((u % 1) - .5) * 2; hgt = np.sqrt(np.clip(1 - s ** 2.2, 0, 1)); fib = np.sin((u % 1) * 40 + xx * .9) * .5 + rng.normal(0, .5, (H, W)); c = np.array([.38, .29, .17]) * (.30 + .75 * hgt + .07 * fib)[..., None]
gy, gx = np.gradient(hgt * 5); put('CORD', c, np.stack([-gx, gy, np.ones_like(gx)], 2))
x0, y0, x1, y1 = REG['WIND']; W, H = x1 - x0, y1 - y0; yy, xx = np.mgrid[0:H, 0:W]; s = np.abs((xx / 8 % 1) - .5) * 2; hgt = np.sqrt(np.clip(1 - s ** 2, 0, 1)); c = .30 * (.35 + .7 * hgt + rng.normal(0, .05, (H, W)))[..., None] * np.ones(3); gy, gx = np.gradient(hgt * 3); put('WIND', c, np.stack([-gx, gy, np.ones_like(gx)], 2))
Image.fromarray(np.uint8(np.clip(srgb(np.clip(col, 0, 1)), 0, 1) * 255 + .5)).save(f'{ART}/tools.webp', quality=84, method=6)
Image.fromarray(np.uint8((nor * .5 + .5) * 255 + .5)).resize((768, 768), Image.LANCZOS).save(f'{ART}/tools_n.webp', quality=82, method=6); print({f: os.path.getsize(f'{ART}/{f}') for f in ('tools.webp', 'tools_n.webp')})
