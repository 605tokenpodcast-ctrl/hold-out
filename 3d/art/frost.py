"""Window frost for the cold at the edges of your sight, grown rather than drawn: ferns start round the rim and each
tip runs on until it meets another, throwing off barbs, and barbs on those. What comes out is one picture:
  top    1280 x 720   how much ice is here, lit a little from above
  below   320 x 180   when the ice got here (0 first, 235 last, 255 never), for growing it in
Plain Python with numpy and Pillow:  python3 art/frost.py src/art/frost.webp [seed]"""
import sys, heapq, math, random
import numpy as np
from PIL import Image
out = sys.argv[1]; R = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 7)
W, H = 2560, 1440
own = np.zeros((H, W), np.int32); when = np.full((H, W), 9e9, np.float32); ice = np.zeros((H, W), np.float32)
own_, when_, ice_ = memoryview(own), memoryview(when), memoryview(ice)
q = []; n = 0
def tip(t, x, y, a, order, fam, life, bend):
    global n
    n += 1; heapq.heappush(q, (t, n, [x, y, a, order, fam, life, bend, 0, R.randrange(3)]))
SPEED = (1.0, 0.62, 0.42, 0.3); GAP = (9, 7, 6); WIDE = (2, 1, 1, 0); GLOW = (1.0, 0.82, 0.66, 0.5)
# Stems from the rim: thick in the corners, where a pane is coldest, and a few long ones that lead the rest in.
fam = 0; HABIT = {}
for i in range(330):
    side = R.choices((0, 1, 2, 3), (W, H, W, H))[0]; k = R.random(); k = k if R.random() < .55 else (.5 + math.copysign(abs(2 * k - 1) ** .45, k - .5) * .5)
    x, y, a = [(k * W, 1, math.pi / 2), (W - 2, k * H, math.pi), (k * W, H - 2, -math.pi / 2), (1, k * H, 0)][side]
    x = min(max(x, 2), W - 3); y = min(max(y, 2), H - 3); corner = 1 - min(1, math.hypot(min(x, W - x), min(y, H - y)) / (0.5 * H))
    fam += 1; HABIT[fam] = (R.uniform(.72, 1.12), R.choice((7, 9, 11, 15)), R.uniform(.45, 1.25), R.uniform(.55, 1), R.uniform(-.5, .5)); tip(R.random() ** 1.3 * 260 * (1 - .6 * corner), x, y, a + R.uniform(-1.05, 1.05), 0, fam, R.choice((160, 260, 420, 620)) * R.uniform(.6, 1.1) * (1 + .5 * corner), R.choice((1, 1, 1.9)) * R.uniform(-.0048, .0048))
steps = 0
while q:
    t, _, p = heapq.heappop(q); x, y, a, o, f, life, bend, gone, ph = p
    ix, iy = int(x), int(y)
    if not (2 <= ix < W - 2 and 2 <= iy < H - 2): continue
    edge = min(ix, W - ix, iy, H - iy)
    if o == 0 and edge > .2 * H: life -= 2.6 * (edge / H - .2) / .16 * (.6 + .5 * math.sin(f * 2.4)) # they thin out toward the middle, each in its own place
    c = own_[iy, ix]
    if c and c != n and gone > 3 + 2 * WIDE[o] and when_[iy, ix] < t - 4: continue
    w = WIDE[o] if gone < life * .7 else max(0, WIDE[o] - 1); v = GLOW[o] * (1 - .45 * (gone / life) ** 2)
    for dy in range(-w, w + 1):
        for dx in range(-w, w + 1):
            if dx * dx + dy * dy <= w * w + .5:
                yy, xx = iy + dy, ix + dx; k = v * (1 - .3 * (dx * dx + dy * dy) / (w * w + 1))
                if ice_[yy, xx] < k: ice_[yy, xx] = k
                if when_[yy, xx] > t: when_[yy, xx] = t; own_[yy, xx] = f
    steps += 1; gone += 1
    if gone > life: continue
    if o < 3 and gone > 4 and gone % (HABIT[f][1] if o == 0 else GAP[o]) == ph:
        lean, _g, long, full, turn = HABIT[f]
        for s in (-1, 1):
            if R.random() < (full, .86 * full + .1, .5)[o]:
                far = life - gone; ln = (min(210, 10 + far * .6) * long * (1 + s * turn) * R.choice((.35, .8, 1, 1, 1.25)), min(46, 8 + far * .42), min(13, 4 + far * .3))[o] * R.uniform(.7, 1.1)
                tip(t + R.random() * 4, x + math.cos(a + s * 1.0) * (w + 1.2), y + math.sin(a + s * 1.0) * (w + 1.2), a + s * (lean + R.uniform(-.16, .16)), o + 1, f, ln, -s * (.006, .008, 0)[o])
    a += bend + R.gauss(0, (.012, .01, .02, .03)[o]); x += math.cos(a); y += math.sin(a)
    heapq.heappush(q, (t + 1 / SPEED[o], _, [x, y, a, o, f, life, bend, gone, ph]))
print('steps', steps, 'covered %.3f' % (ice > 0).mean())
def gauss(A, r):
    k = np.exp(-np.arange(-int(3 * r), int(3 * r) + 1) ** 2 / (2 * r * r)); k /= k.sum(); m = len(k) // 2
    for ax in (0, 1):
        P = np.pad(A, [(m, m) if i == ax else (0, 0) for i in (0, 1)], mode='edge'); S = np.zeros_like(A, np.float32)
        for i, c in enumerate(k): S += c * (P[i:i + H] if ax == 0 else P[:, i:i + W])
        A = S
    return A
# Ice has thickness: lit from the upper left, so each fern has a bright side, with a thin veil between the barbs.
tall = gauss(ice, 1.6) + .8 * gauss(ice, 5); gy, gx = np.gradient(tall); lit = np.clip(1 + 3.2 * (-gx - 1.3 * gy), .45, 1.7)
rs = np.random.RandomState(3); grain = gauss(rs.rand(H, W).astype(np.float32), 1.2); grain = (grain - .5) * 6
yy, xx = np.mgrid[0:H, 0:W]; edge = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)) / H
veil = np.clip(gauss(ice, 9) * 1.1, 0, .5) * (.75 + .25 * grain)
A = np.clip(.72 * ice * lit + .5 * veil + .28 * np.exp(-edge / .035) * (1 + .5 * grain), 0, 1)
top = np.asarray(Image.fromarray((A * 255).astype(np.uint8)).resize((1280, 720), Image.LANCZOS)).copy(); top[top < 7] = 0
# When: filled out to the bare glass between barbs, softened, 0..200 with 255 for never.
T = np.where(when < 9e8, when, 0); M = (when < 9e8).astype(np.float32); s = gauss(T.astype(np.float32), 7); m = gauss(M, 7); full = np.where(m > .02, s / np.maximum(m, .02), 9e9)
last = np.percentile(when[when < 9e8], 99.5); small = np.where(full < 9e8, np.clip(full / last, 0, 1) * 235, 255).reshape(180, 8, 320, 8).mean((1, 3))
pic = np.zeros((900, 1280), np.uint8); pic[:720] = top; pic[720:, :320] = small
Image.fromarray(pic).convert('RGB').save(out, quality=62, method=6)
b = Image.new('RGB', (1280, 720), (92, 112, 128)); b.paste((238, 245, 252), mask=Image.fromarray(top)); b.save(out.rsplit('.', 1)[0] + '-look.jpg', quality=90)
import os; print('bytes', os.path.getsize(out), 'last', last)
