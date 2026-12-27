"""
Fallen birch leaves, eight of them, for the ones lying about the birches: python 16_leaves.py birchleaf.webp [look.jpg]
512 x 256, four across and two down, stalk at the foot of each square. Drawn eight times as large and made smaller, from nothing but
numbers: a toothed outline, the rib and its side veins, a colour of its own, brown creeping in from the edge, and spots.
"""
import sys
import numpy as np
from PIL import Image

N, BIG = 128, 1024
yy, xx = np.mgrid[0:BIG, 0:BIG]
X, Y = (xx + .5) / BIG * 2 - 1, 1 - (yy + .5) / BIG * 2            # -1..1, up


def noise(rng, size):
    g = rng.random((size + 2, size + 2)); u, v = (X + 1) / 2 * size, (Y + 1) / 2 * size; i, j = u.astype(int), v.astype(int); a, b = u - i, v - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    return (g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b


def cloud(rng, size): return (noise(rng, size) + noise(rng, size * 2) / 2 + noise(rng, size * 4) / 4 + noise(rng, size * 8) / 8) / 1.875
def ease(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# Fresh colour, the colour it dries to, how far that has gone, how spotted: gold, amber, one still green by the ribs, pale undersides, brown.
KINDS = [((214, 158, 34), (120, 72, 26), .35, .3), ((226, 176, 52), (134, 84, 30), .15, .5), ((196, 124, 30), (92, 54, 24), .55, .3), ((168, 146, 50), (122, 80, 30), .42, .6),
         ((206, 170, 92), (138, 98, 52), .3, .2), ((150, 88, 36), (76, 46, 24), .7, .3), ((218, 150, 30), (104, 62, 24), .45, .8), ((112, 72, 38), (64, 42, 26), .8, .2)]


def one(k):
    rng = np.random.default_rng(40 + k); fresh, dry, gone, spots = KINDS[k]; fresh, dry = np.array(fresh) / 255, np.array(dry) / 255
    bend = (rng.random() - .5) * .22; t = (Y + .66) / 1.58                      # 0 where the blade starts, 1 at its tip
    x = X - bend * (Y ** 2 - .3); s = np.clip(t, 0, 1)
    half = (.70 + .08 * rng.random()) * np.clip(np.sin(np.pi * s ** .62), 0, 1) ** .8 * (1 - .32 * s) * (1 - .25 * ease(.8, 1, s))
    side = np.abs(x); lean = t * 1.0 - side * .62                               # along a side vein this stays the same
    big = (lean * 8.5 + .3 * k) % 1; small = (lean * 34) % 1
    edge = half * (1 - .085 * big - .035 * small) + .012 * (noise(rng, 9) - .5)
    blade = (t > 0) & (t < 1) & (side < edge)
    if k in (2, 5, 7):                                                          # a bite or a tear
        a = rng.random() * 2 - 1; cx, cy = np.sign(a) * .62, -.1 + .5 * rng.random(); blade &= ((X - cx) ** 2 + (Y - cy) ** 2) ** .5 + .05 * noise(rng, 14) > .24 + .06 * rng.random()
    stalk = (np.abs(X - bend * (Y ** 2 - .3) - .16 * bend * np.clip(-.6 - Y, 0, 1) * 9) < .021) & (Y < -.6) & (Y > -.98)
    # Brown from the edge in, most toward the tip, in cloudy patches; darker still at the very rim.
    inward = np.clip((edge - side) / np.maximum(half, .02), 0, 1); c1, c2, fine = cloud(rng, 4), cloud(rng, 11), cloud(rng, 40)
    brown = ease(.25, .75, gone * 1.05 + .55 * (c1 - .5) + .42 * (1 - inward) ** 2.2 + .16 * (t - .5) - .12)
    col = fresh * (1 - brown[..., None]) + dry * brown[..., None]
    if k == 3: g = ease(.12, .0, np.abs((lean * 8.5 + .5) % 1 - .5) * side) * (1 - brown); col = col * (1 - .22 * g[..., None]) + np.array((.36, .40, .14)) * .22 * g[..., None]
    col = col * (.80 + .40 * fine[..., None]) * (.90 + .2 * c2[..., None])
    for _ in range(int(26 * spots)):
        a, b, r = rng.random() * 1.2 - .6, rng.random() * 1.4 - .6, .012 + .035 * rng.random() ** 2; d = np.hypot(X - a, Y - b) + .012 * (c2 - .5) * 4; col = col * (1 - .62 * ease(r * 1.5, r * .7, d)[..., None])
    # The rib and the veins: a pale line with a dark one below it, and the blade puffed up a little between them, lit from the upper left.
    vein = np.minimum(big, 1 - big) / 8.5; rib = ease(.020, .008, side); veins = ease(.0075, .002, vein) * ease(.0, .06, side) * ease(0, .12, inward); under = 1.45 if k == 4 else 1.0
    puff = np.sin(np.pi * big) * ease(0, .1, side); col = col * (.90 + .16 * puff[..., None]) * (1 + np.where(x > 0, -.07, .06))[..., None]
    pale = fresh * .55 + np.array((.80, .66, .40)) * .45
    for m, k2 in ((veins * .42 * under, 1), (rib * .75, 1)): m = np.clip(m, 0, 1)[..., None]; col = col * (1 - m) + pale * (1 - .35 * brown[..., None]) * m
    col = col * (1 - .28 * ease(.05, 0, inward)[..., None])
    col[stalk & ~blade] = dry * 1.05
    a = (blade | stalk).astype(float); return np.clip(col, 0, 1), a


def shrink(c, a):
    k = BIG // N; lin = c ** 2.2; w = a[..., None]
    f = lambda q: q.reshape(N, k, N, k, -1).mean((1, 3)); A = f(w); C = f(lin * w) / np.maximum(A, 1e-6)
    own = A[..., 0] > .02                                                       # the colour carried on past its edge, so the smaller copies don't go dark
    for _ in range(N):
        if own.all(): break
        s, n = np.zeros_like(C), np.zeros((N, N, 1))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): o = np.roll(own, (dy, dx), (0, 1))[..., None]; s += np.roll(C, (dy, dx), (0, 1)) * o; n += o
        new = ~own & (n[..., 0] > 0); C[new] = (s / np.maximum(n, 1))[new]; own |= new
    return np.concatenate([np.clip(C, 0, 1) ** (1 / 2.2), A], -1)


if __name__ == '__main__':
    pic = np.zeros((N * 2, N * 4, 4))
    for k in range(8): pic[k // 4 * N:k // 4 * N + N, k % 4 * N:k % 4 * N + N] = shrink(*one(k))
    im = Image.fromarray((pic * 255 + .5).astype(np.uint8), 'RGBA'); im.save(sys.argv[1], quality=84, method=6, exact=True)
    if len(sys.argv) > 2: im = Image.open(sys.argv[1]).convert('RGBA'); bg = Image.new('RGBA', im.size, (70, 58, 44, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1536, 768), Image.LANCZOS).save(sys.argv[2], quality=92)
