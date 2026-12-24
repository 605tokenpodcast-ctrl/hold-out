"""
Every print in the snow in one picture, as heights: python3 art/prints.py <Poly Haven's moon_footprints_02_disp_2k.png>
Grey, 512 by 512: GROUND is the snow's own level, black is as deep as the foot went, lighter than GROUND is snow thrown up round it.
paint.ts works out the slopes and what hides what from these heights, and fx.ts (PRINTS) knows where each one lies and how big it is.
The boots are real prints, scanned in dust (Poly Haven's moon_footprints_02); the animals' feet are pressed into the same dust here.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt

N, SS = 512, 4                      # the picture, and how much finer it's worked out
HIGH = 0.35                         # the highest rim, where 1 is how deep the foot went
GROUND = round(255 / (1 + HIGH))
SINK = 0.5                          # how far the whole of your sole goes down: snow gives way under all of it, where the scan's dust lay on hard ground
rng = np.random.default_rng(7)


def noise(h, w, size):
    """Smooth noise, about -1..1, its lumps `size` fine dots across."""
    n = gaussian_filter(rng.standard_normal((h, w)), size, mode='wrap')
    return n / (n.std() * 2.2)


def grid(w, h):
    """Places across and down a cell, in its own dots from its middle, at SS times the fineness."""
    y, x = np.mgrid[0:h * SS, 0:w * SS]
    return (x + 0.5) / SS - w / 2, (y + 0.5) / SS - h / 2


def oval(x, y, cx, cy, rx, ry, a=0.0, tip=0.0):
    """How far inside an oval each place is (dots, minus outside). `tip` narrows its front (up the picture) or, minus, its heel."""
    c, s = np.cos(a), np.sin(a); u, v = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c
    r = rx * (1 + tip * v / ry)
    q = np.hypot(u / np.maximum(r, 0.2), v / ry)
    return (1 - q) * np.minimum(rx, ry)


def line(x, y, pts, r0, r1):
    """How far inside a bent rope through pts, r0 thick at its start and r1 at its end."""
    best = np.full(x.shape, -1e3); n = len(pts) - 1
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]; dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.maximum(best, r0 + (r1 - r0) * (i + t) / n - np.hypot(x - ax - t * dx, y - ay - t * dy))
    return best


def press(parts, wall=2.2, rough=1.5, rim=0.15, reach=5.0, thrown=0, way=(0, -1), settle=0.0):
    """
    Feet pushed into loose snow. parts: (inside, depth 0..1, roundness): the deepest wins at every place. The edge is broken by noise,
    the wall leans over `wall` dots, and what was pushed aside stands round it as a crumbled rim, with clods thrown on ahead.
    """
    h, w = parts[0][0].shape
    wob = noise(h, w, 2.2 * SS) * rough + noise(h, w, 0.8 * SS) * rough * 0.55
    deep = np.zeros((h, w)); inside = np.full((h, w), -1e3)
    for sd, d, round_ in parts:
        e = sd + wob * min(1.0, 0.35 + d)
        k = np.clip(e / wall + 0.5, 0, 1); k = k * k * (3 - 2 * k)
        dish = 1 - round_ * np.exp(-np.maximum(e, 0) / (2.4 * wall))
        deep = np.maximum(deep, d * k * dish); inside = np.maximum(inside, e - (1 - d) * wall)
    out = np.maximum(-inside, 0)
    crumb = 0.55 + 0.75 * noise(h, w, 1.5 * SS) + 0.45 * noise(h, w, 0.6 * SS)
    ring = np.exp(-((out - 0.35 * reach) / (0.55 * reach)) ** 2) * (inside < 0.5 * wall)
    up = rim * np.clip(crumb, 0, 1.6) * ring * (1 - np.clip(deep * 3, 0, 1))
    H = up - deep
    # The floor isn't smooth: grains and small lumps that fell back in.
    H += deep * (0.05 * noise(h, w, 1.2 * SS) + 0.035 * noise(h, w, 0.5 * SS))
    if thrown:
        yy, xx = np.nonzero(np.abs(inside + 0.5) < 0.6); y, x = np.mgrid[0:h, 0:w]
        for _ in range(thrown):
            i = rng.integers(len(yy)); far = abs(rng.normal(0, 1.0)) * reach * 1.6 * SS
            px, py = xx[i] - w / 2, yy[i] - h / 2; r = np.hypot(px, py) + 1e-6; dx, dy = px / r * 0.7 + way[0], py / r * 0.7 + way[1]; m = np.hypot(dx, dy) + 1e-6
            cx, cy, s = xx[i] + dx / m * far, yy[i] + dy / m * far, SS * rng.uniform(0.7, 1.9)
            q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (s * s)
            H = np.maximum(H, np.where((q > 0) & (inside < 0), rim * rng.uniform(0.5, 1.2) * np.sqrt(np.maximum(q, 0)), H))
    return gaussian_filter(H, (0.45 + settle) * SS)


def down(H):
    h, w = H.shape
    return H.reshape(h // SS, SS, w // SS, SS).mean((1, 3))


def quiet(H, edge=9):
    """Nothing at a cell's edges, so that neighbours never show and the snow round it goes on unbroken."""
    h, w = H.shape; y, x = np.mgrid[0:h, 0:w]
    d = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / edge
    k = np.clip(d - 0.15, 0, 1); return H * k * k * (3 - 2 * k)


# ---------- your boots ----------
def boot(dust, cx, cy, w=128, h=192, mm=2.4, turn=0.0, deep=False):
    """A scanned print, its toes up: the ground's own slope and roughness taken off, the rim brought down to snow's, the tread softened."""
    size = 3100 / 4096                                     # mm a dot in the scan
    y, x = np.mgrid[0:h * SS, 0:w * SS]; u, v = ((x + 0.5) / SS - w / 2) * mm / size, ((y + 0.5) / SS - h / 2) * mm / size
    c, s = np.cos(turn), np.sin(turn)
    H = map_coordinates(dust, [cy + u * s + v * c, cx + u * c - v * s], order=1, mode='wrap')
    far = np.minimum(np.minimum(x, w * SS - 1 - x), np.minimum(y, h * SS - 1 - y)) < 9 * SS
    A = np.c_[x[far], y[far], np.ones(far.sum())]; k = np.linalg.lstsq(A, H[far], rcond=None)[0]; H = H - (k[0] * x + k[1] * y + k[2])
    H = H / 0.072
    hole = (gaussian_filter((H < -0.36).astype(float), 1.5 * SS) > 0.5) & (np.hypot((x / SS - w / 2) / 34, (y / SS - h / 2) / 82) < 1)
    wide = 24 * SS; hole |= distance_transform_edt(distance_transform_edt(~hole) <= wide) > wide                       # the whole sole, with the instep the dust was left standing under
    out = distance_transform_edt(~hole) / SS; near = np.exp(-(out / 9.0) ** 2)
    floor = gaussian_filter(np.where(hole, H, -0.8), 5 * SS)
    H = np.where(hole, floor + (H - floor) * 0.62, H)      # half the tread: snow doesn't hold it as dust does
    H = np.where(H > 0, H * 0.24 * near, H * np.where(hole, 1, near * 0.4))
    H += near * (~hole) * 0.04 * noise(*H.shape, 1.1 * SS)
    if deep:                                               # in deep snow the walls cave in on the tread, and the heel drags a trough behind it
        yy, xx = y / SS - h / 2, x / SS - w / 2
        drag = np.exp(-(xx / 14) ** 2) * np.clip((yy - 40) / 30, 0, 1) * np.clip((94 - yy) / 26, 0, 1) * 0.66; kick = np.exp(-(xx / 17) ** 2) * np.clip((-yy - 50) / 14, 0, 1) * np.clip((92 + yy) / 18, 0, 1) * 0.36
        soft = gaussian_filter(H, 1.6 * SS); H = np.where(hole, soft * 1.05 + 0.10 * noise(*H.shape, 2.6 * SS), H * 1.15 - (drag + kick) * (1 + 0.45 * noise(*H.shape, 2.0 * SS)))
    k = np.clip(distance_transform_edt(hole) / SS / 3.2, 0, 1); k = SINK * k * k * (3 - 2 * k); H = np.where(hole, H - k * (1 + H), H)
    return down(H)


# ---------- the animals ----------
def hoof(w=128, h=160):
    """A moose's or a deer's: two halves spread apart by the snow, their tips drawn together, and the dew claws' two dents behind. The leg's hole
    round it is much shallower, so that the ridge between the halves shows from where you stand: it's how you know the track."""
    x, y = grid(w, h); parts = [(oval(x, y, 0, 4, 29, 48, 0, 0.12), 0.2, 0.6), (oval(x, y, 0, 47, 11, 22), 0.16, 0.7), (oval(x, y, 0, -42, 9, 20), 0.12, 0.7)]
    for s in (-1, 1):
        parts += [(oval(x, y, s * 16, -8, 11.5, 35, s * -0.14, 0.34), 1.0, 0.2), (oval(x, y, s * 17, 41, 5.5, 8, s * -0.35), 0.8, 0.5)]
    return down(press(parts, wall=2.2, rough=1.2, thrown=26, rim=0.15))


def hare(w=128, h=160):
    """One bound: the long hind feet land side by side ahead of the two small forefeet, which fell one behind the other."""
    x, y = grid(w, h); parts = []
    for s, up in ((-1, 0), (1, 5)):
        cx, cy = s * 23, -33 + up
        parts.append((oval(x, y, cx, cy, 11.5, 27, s * 0.12, -0.34), 0.72, 0.45))
        parts += [(oval(x, y, cx + s * 1.5 + (i - 1.5) * 6.2, cy - 21 + abs(i - 1.5) * 3.2, 3.9, 7.0, (i - 1.5) * 0.16), 1.0, 0.4) for i in range(4)]
    for cx, cy in ((-5, 22), (6, 50)):
        parts.append((oval(x, y, cx, cy, 8.0, 11.0), 0.8, 0.5)); parts += [(oval(x, y, cx + (i - 1) * 4.6, cy - 8.5 + abs(i - 1) * 1.8, 2.9, 4.6), 1.0, 0.4) for i in range(3)]
    return down(press(parts, wall=2.6, rough=1.2, thrown=20, rim=0.14, way=(0, 1)))


def paw(w=128, h=160, claws=True, k=1.0, at=(0, 0), turn=0.0, toes=4):
    """A wolf's: a pad with three lobes, four toes round it and the claws' pricks, in a shallower hole the whole foot made."""
    x, y = grid(w, h); c, s = np.cos(turn), np.sin(turn); X, Y = ((x - at[0]) * c + (y - at[1]) * s) / k, (-(x - at[0]) * s + (y - at[1]) * c) / k
    parts = [(oval(X, Y, 0, 0, 38, 47, 0, 0.0) * k, 0.4, 0.6)]
    parts += [(oval(X, Y, 0, 19, 19, 15, 0, -0.15) * k, 0.95, 0.35), (oval(X, Y, -13, 27, 9, 9) * k, 0.92, 0.35), (oval(X, Y, 13, 27, 9, 9) * k, 0.92, 0.35)]
    ring = [(-27, -3, 7.5, 12, -0.32), (-11, -23, 8, 13.5, -0.08), (11, -23, 8, 13.5, 0.08), (27, -3, 7.5, 12, 0.32)] if toes == 4 else [(-29, 4, 6, 9, -0.55), (-19, -14, 6.5, 10, -0.25), (0, -23, 6.5, 10.5, 0), (19, -14, 6.5, 10, 0.25), (29, 4, 6, 9, 0.55)]
    for tx, ty, rx, ry, a in ring:
        parts.append((oval(X, Y, tx, ty, rx, ry, a, 0.12) * k, 1.0, 0.35))
        if claws: parts.append((oval(X, Y, tx + np.sin(a) * (ry + 5), ty - np.cos(a) * (ry + 5), 2.0, 4.6, a) * k, 0.8, 0.3))
    return parts


def bear(w=128, h=192):
    """A hind foot, long and flat like a man's, with five toes in a row and the claws well ahead of them."""
    x, y = grid(w, h); parts = [(oval(x, y, 0, 8, 41, 70, 0, 0.18), 0.42, 0.6), (oval(x, y, 1, 12, 27, 36, 0, 0.16), 0.95, 0.35), (oval(x, y, 3, 46, 19, 21), 1.0, 0.35), (oval(x, y, 0, -7, 31, 17), 0.95, 0.35)]
    for i in range(5):
        a = (i - 2) * 0.17; tx, ty = (i - 2) * 16, -42 + abs(i - 1.7) ** 1.7 * 2.6; r = 8.4 if i < 4 else 7.0
        parts += [(oval(x, y, tx, ty, r * 0.88, r * 1.12, a), 1.0, 0.35), (oval(x, y, tx + np.sin(a) * 19, ty - 18.5, 2.3, 6.4, a), 0.85, 0.3)]
    return down(press(parts, wall=2.4, rough=1.3, thrown=22, rim=0.15))


def bird(w=128, h=160):
    """A grouse's: three toes ahead, fringed for winter so the dents are broad, a short one behind, and the scrape of the middle claw as the foot came in."""
    x, y = grid(w, h); parts = [(oval(x, y, 0, 14, 9, 9), 0.8, 0.5)]
    for a, l in ((-0.66, 47), (0.04, 56), (0.7, 47)):
        s, c = np.sin(a), np.cos(a); bend = 3 * np.sign(a)
        parts.append((line(x, y, [(0, 14), (s * l * 0.5 + bend * 0.5, 14 - c * l * 0.5), (s * l + bend, 14 - c * l)], 5.8, 3.2), 0.85, 0.35))
        parts += [(oval(x, y, s * l * t + bend * t, 14 - c * l * t, 5.4, 6.4, a), 1.0, 0.4) for t in (0.34, 0.62, 0.9)]
    parts += [(line(x, y, [(0, 16), (-2, 40)], 4.4, 2.4), 0.8, 0.4), (line(x, y, [(-1, 44), (0, 64)], 1.6, 0.8), 0.35, 0.4)]
    return down(press(parts, wall=2.2, rough=0.9, thrown=8, rim=0.18, reach=4.0))


def snowshoe(w=128, h=320):
    """Long, blunt before and running to a tail: the frame pressed deepest, two bars, the toe's hole, and the lacing's weave between."""
    x, y = grid(w, h); t = np.clip((y + 146) / 292, 0, 1); back = np.clip((t - 0.36) / 0.64, 0, 1)
    half = 45 * np.where(t < 0.36, np.clip(1 - ((0.36 - t) / 0.36) ** 2, 0, 1) ** 0.4, (1 - back ** 1.55) ** 0.95)
    sd = np.where(np.abs(y) > 146, 146 - np.abs(y) - np.abs(x), half - np.abs(x))
    weave = np.maximum(np.cos((x + y * 0.62) * 2 * np.pi / 11), np.cos((x - y * 0.62) * 2 * np.pi / 11))
    inner = (sd > 4) * np.clip(weave * 1.6 - 0.75, 0, 1)
    bars = np.maximum(np.clip(5 - np.abs(y + 52), 0, 1), np.clip(5 - np.abs(y - 48), 0, 1)) * (sd > 0)
    frame = np.clip(1 - np.abs(sd - 4) / 4.5, 0, 1)
    H = press([(sd, 0.62, 0.0), (line(x, y, [(0, 128), (0, 150)], 4, 2), 0.7, 0.3)], wall=2.6, rough=1.3, thrown=24, rim=0.14, reach=6)
    H -= gaussian_filter(0.30 * frame + 0.20 * inner + 0.26 * bars, 0.7 * SS) * (1 + 0.3 * noise(*x.shape, 2 * SS)) * (sd > -1)
    H = np.minimum(H, press([(oval(x, y, 0, -18, 16, 33), 1.0, 0.3)], wall=3, rough=1.4, rim=0))
    return down(H)


def scat(w=128, h=160):
    """A raider's: twisted ropes a finger thick, tapered to a wisp, lying where they fell. They stand up from the snow, so they're lighter than GROUND."""
    x, y = grid(w, h); top = np.zeros(x.shape)
    for pts, r in (([(-26, 26), (-12, 8), (4, 0), (16, -16), (14, -34)], 8.5), ([(-6, 34), (12, 24), (28, 8), (36, 10)], 7.5), ([(-30, -8), (-20, -20), (-6, -22)], 6.5)):
        sd = line(x, y, pts, r, r * 0.42) + noise(*x.shape, 2.2 * SS) * 1.1
        twist = 0.86 + 0.14 * np.sin((x * 0.75 + y) * 0.55 + r)
        top = np.maximum(top, np.sqrt(np.clip(sd / r, 0, 1) * (2 - np.clip(sd / r, 0, 1))) * twist * r / 8.5)
    return down(gaussian_filter(top, 0.4 * SS)) * HIGH


CELLS = {  # where each lies: left, top, width, height. fx.ts has the same table
    'boot': (0, 0, 128, 192), 'boot2': (128, 0, 128, 192), 'wade': (256, 0, 128, 192), 'bear': (384, 0, 128, 192), 'snowshoe': (384, 192, 128, 320),
    'hare': (0, 192, 128, 160), 'hoof': (128, 192, 128, 160), 'paw': (256, 192, 128, 160), 'lope': (0, 352, 128, 160), 'bird': (128, 352, 128, 160), 'scat': (256, 352, 128, 160),
}
if __name__ == '__main__':
    dust = np.asarray(Image.open(sys.argv[1])).astype(float) / 65535; at = lambda x, y: (x / 0.38, y / 0.38)
    made = {
        'boot': boot(dust, *at(482, 750), turn=0.04), 'boot2': boot(dust, *at(460, 1318), turn=0.10), 'wade': boot(dust, *at(545, 208), turn=0.13, deep=True), 'bear': bear(), 'snowshoe': snowshoe(),
        'hare': hare(), 'hoof': hoof(), 'paw': down(press(paw(), wall=2.2, rough=1.0, thrown=16, rim=0.14)),
        # A marten's bounds leave its prints in pairs, one a little ahead: small, five-toed, and blurred by the fur under its feet.
        'lope': down(press(paw(claws=False, k=0.62, at=(-23, 11), turn=-0.08, toes=5) + paw(claws=False, k=0.62, at=(24, -12), turn=0.08, toes=5), wall=2.8, rough=1.1, thrown=14, rim=0.14, settle=0.3)),
        'bird': bird(), 'scat': scat(),
    }
    pic = np.zeros((N, N))
    for k, (x, y, w, h) in CELLS.items(): pic[y:y + h, x:x + w] = quiet(np.clip(made[k], -1, HIGH))
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art', 'prints.webp')
    Image.fromarray(np.uint8(np.clip(GROUND + pic * GROUND, 0, 255).round())).save(f, quality=95, method=6)
    print(f, os.path.getsize(f) // 1024, 'KB; the snow lies at', GROUND)
