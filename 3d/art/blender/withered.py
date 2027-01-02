"""Dead bracken and grass for flora.py's picture, laid together from scans of real fronds, blades and seed heads (Poly Haven's fern_02, grass_medium_01
and grass_medium_02): its squares 4 to 7, seen from the side, stems starting at the middle of the foot. Run before flora.py. Needs no Blender.

    python withered.py <folder of originals, as ../ground.py's>"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from where import WORK
from ground import *
K = 1024; M = (N - K) // 2                                      # dots to a square, and round it, where what sticks out is cut off


def scan(model, box, pick, dry=False, size=2048):
    """One thing out of a scan: its light and its cover. `pick`: a dot on it. The scans' plain white fillings go."""
    p = f'{SRC}/m/{model}/textures/{model}'; x0, y0, x1, y1 = box; c = np.asarray(Image.open(p + ('_dry_diff_2k.png' if dry else '_diff_2k.jpg')).convert('RGB').resize((size, size))).astype(np.float32)[y0:y1, x0:x1]; a = np.asarray(Image.open(f'{p}_Alpha_2k.png').convert('L').resize((size, size))).astype(np.float32)[y0:y1, x0:x1] / 255
    if dry: a = a * (c.min(-1) < 236)
    l, _ = ndimage.label(a > 0.4, np.ones((3, 3))); k = l[pick[1] - y0, pick[0] - x0]; k = k or np.bincount(l[l > 0]).argmax(); a = a * (l == k); return np.dstack([(c / 255) ** 2.2 * a[..., None], a])
def strip(q, wide=None, across=48):
    """Straightens a frond or a blade that stands foot down: rows from its foot to its tip, each as broad (`wide`, dots) round its middle. At a few sizes, for line()."""
    q = q[::-1]; a = q[..., 3]; on = np.nonzero(a.sum(1) > 1.5)[0]; q, a = q[on[0]:on[-1] + 1], a[on[0]:on[-1] + 1]; x = np.arange(a.shape[1]); w = a.sum(1); mid = ndimage.gaussian_filter1d((a * x).sum(1) / np.maximum(w, 1), len(a) / 60, mode='nearest')
    half = (np.full(len(a), wide / 2) if wide else np.maximum(ndimage.gaussian_filter1d(w, 6) / 2 - 1, 1))[:, None]; X = mid[:, None] + half * np.linspace(-1, 1, across)[None]; q = np.stack([ndimage.map_coordinates(q[..., i], [np.broadcast_to(np.arange(len(a))[:, None], X.shape), X], order=1) for i in range(4)], -1)
    light = (q[..., :3].sum((0, 1)) / q[..., 3].sum() * LIFT).sum(); q[..., :3] = (q[..., :3] * LIFT).sum(-1, keepdims=True) / light                            # only its light and dark: what colour it has died to is chosen as it's laid
    size = lambda n, m: np.stack([np.asarray(Image.fromarray(q[..., i]).resize((m, n), Image.BOX)) for i in range(4)], -1); return [size(n, max(4, min(across, int(across * n / 700)))) for n in (1000, 700, 480, 330, 230, 160, 110) if n <= len(a)]
def sweep(x, tilt, long, arch=0.0, kink=0.0, at=2.0, n=14, y=0.0):
    """A stem from the foot at x (0 in the middle, 1 a square), leaning `tilt` from upright (radians) and arching over by `arch`; bent by `kink` at `at` along. In dots."""
    P = [np.array((x, y))]; t = (np.arange(n) + 0.5) / n; a = tilt + arch * t ** 1.5 + kink * (t > at)
    for k in a: P.append(P[-1] + np.array((math.sin(k), math.cos(k))) * long / n)
    P = np.array(P); P[:, 0] = 0.48 * np.tanh(P[:, 0] / 0.48); return np.stack([N / 2 + P[:, 0] * K, N - M - P[:, 1] * K], 1)


BLADES = [strip(scan('grass_medium_02', b, ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2), True), None, 9) for b in ((65, 34, 355, 1977), (302, 336, 618, 1993), (736, 474, 835, 1488), (922, 115, 1255, 1562), (1372, 350, 1698, 1831), (1759, 47, 2007, 2048))]
HEADS = [scan('grass_medium_01', b, p, True) for b, p in (((1680, 14, 1880, 344), (1752, 320)), ((1885, 24, 2030, 420), (1897, 373)), ((976, 624, 1190, 1240), (1148, 1062)), ((1392, 572, 1460, 1150), (1420, 1087)), ((1910, 450, 2036, 1145), (1955, 1088)))]
HEADS = [[np.dstack([q[..., :3] * (0.45 + 0.55 * q[..., :3]), np.clip(q[..., 3:] * 1.5 - 0.5, 0, 1)]) for q in strip(h, max(np.ptp(np.nonzero(h[..., 3].max(0) > 0.4)[0]), 20) * 1.1, 64)] for h in HEADS]      # kept thin between their grains
FRONDS = [strip(q[:len(q) * 3 // 5], 190, 72) for q in (scan('fern_02', b, p) for b, p in (((180, 228, 482, 1944), (372, 800)), ((641, 50, 933, 1540), (806, 800)), ((1040, 54, 1349, 960), (1232, 500)), ((1049, 1045, 1288, 1977), (1172, 1400)), ((1462, 222, 1714, 1835), (1620, 800))))]      # the outer part of each, whose leaflets come out big enough to tell apart


def tuft(seed, blades, tall, thin, heads, lean, skirt):
    """A tuft as the autumn leaves it: a skirt of old leaves fallen round its foot, blades leaning mostly one way, some broken over, and stalks with their seed heads."""
    r, low = np.random.default_rng(seed), np.random.default_rng(seed + 90); s = Bed(np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), 0.0); tones = [rgb(c) for c in ('#b9a276', '#a68f62', '#cdbb92', '#8d7a56', '#9b9566', '#d6c7a2', '#7d6847')]; clump = r.normal(0, 0.075, 7)
    def rest(P): P[:, 1] = np.minimum(P[:, 1], N - M - K * low.uniform(0.12, 1.0) * (np.abs(P[:, 0] - N / 2) / K) ** 1.5); return P      # away from the middle each blade lies at its own height, or the card would meet the ground in a ruled line
    def blade(P, w, tone, high): t = np.linspace(0, 1, len(P)); P = rest(P); s.line(P, w * K * np.maximum(1 - t ** 2.4, 0.1), tone * r.uniform(0.75, 1.25), high, 0.35, BLADES[r.integers(len(BLADES))])
    for i in range(skirt): e = r.choice((-1, 1)); P = sweep(r.normal(0, 0.10), e * r.uniform(0.7, 1.3), r.uniform(0.16, 0.42), e * r.uniform(0.3, 1.2)); blade(P, r.uniform(0.7, 1.2) * thin, tones[r.integers(7)] * 0.52, 0.2)
    for i in range(blades):
        f = i / blades; x = clump[r.integers(7)] + r.normal(0, 0.018); a = x * 1.7 + lean + r.normal(0, 0.24); e = np.sign(a + r.normal(0, 0.1)); broken = r.random() < 0.24; P = sweep(x, a, tall * r.uniform(0.35, 1.0) ** 0.8, e * r.uniform(0.1, 1.3), e * r.uniform(0.9, 2.2) if broken else 0, r.uniform(0.35, 0.75)); blade(P, r.uniform(0.6, 1.25) * thin, tones[r.integers(7)] * (0.6 + 0.5 * f), 0.4 + f)
    for i in range(heads):
        x, l = r.normal(0, 0.07), tall * r.uniform(0.85, 1.08); a = x * 1.3 + lean * 0.8 + r.normal(0, 0.13); e = np.sign(a); P = sweep(x, a, l, e * r.uniform(0.15, 0.7)); c = tones[r.integers(3)] * r.uniform(0.9, 1.15); s.line(rest(P), 0.0032 * K, c, 1.6, 0.3); top = P[-4:]; s.line(top, r.uniform(0.036, 0.056) * K, c * 1.05, 1.8, 0.35, HEADS[r.integers(5)])
    y = np.arange(N)[:, None]; s.c *= (0.40 + 0.62 * np.clip((N - M - y) / K / 0.42, 0, 1) ** 0.8)[..., None]; return s


def frond(seed, dry):
    """A bracken frond gone brown, each side shoot a real fern's: rust, tan and straw, the outer ones curling, some broken away (`dry`: more so)."""
    r = np.random.default_rng(seed); s = Bed(np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), 0.0); main = sweep(0, r.normal(0, 0.03), 0.95, r.choice((-1, 1)) * r.uniform(0.05, 0.22), n=40); tones = [rgb(c) for c in ('#a8703f', '#b9854f', '#c79a66', '#95603a', '#b98d5c', '#cfae7c')]; f, order = 0.24, []
    while f < 0.985: order.append(f); f += 0.076 * (1 - 0.74 * f)
    for f in order[::-1]:
        i = f * 40; j = min(39, int(i)); at = main[j] + (main[min(40, j + 1)] - main[j]) * (i - j)
        for e in (-1, 1):
            l = 0.47 * max(0.05, 1 - (f - 0.24) / 0.77) ** 0.85 * r.uniform(0.82, 1.1)
            if r.random() < 0.06 + 0.16 * dry: l *= r.uniform(0.25, 0.6)
            a = e * math.radians(80 - 38 * f + r.normal(0, 6)); P = sweep(0, a, l, e * r.uniform(-0.45, 0.25 + 0.9 * dry), n=12); P = P - P[0] + at; t = r.random(); tone = tones[r.integers(6)] * (1 - 0.35 * t) + tones[r.integers(6)] * 0.35 * t; q = FRONDS[r.integers(5)]
            if r.random() < 0.5: q = [k[:, ::-1] for k in q]
            s.line(P, l * K * r.uniform(0.21, 0.29) * (1 - 0.3 * dry * r.random()) * np.clip(np.linspace(1.25, 0.95, 13), 0, 1.2), tone * r.uniform(0.62, 1.2), 0.4 + r.random(), 0.55, q)
    s.line(main, np.linspace(0.0125, 0.003, 41) * K, rgb('#8a6238'), 1.2, 0.5); return s


SQUARES = {4: lambda: frond(5, 0.0), 5: lambda: frond(6, 1.0), 6: lambda: tuft(7, 150, 0.84, 0.0072, 7, 0.10, 60), 7: lambda: tuft(8, 170, 0.80, 0.0056, 1, 0.22, 60),
           12: lambda: tuft(21, 95, 0.92, 0.0066, 13, 0.16, 46), 13: lambda: tuft(22, 300, 0.60, 0.0040, 3, 0.05, 130)}      # a tall loose one in flower, and a fine-leaved one thick as hair
if __name__ == '__main__':
    out, rise = Image.new('RGBA', (K * 6, K)), Image.new('RGB', (K * 3, K // 2))
    for i, (at, make) in enumerate(SQUARES.items()):
        s = make(); cut = (slice(M, M + K), slice(M, M + K)); a = s.a[cut]; c = np.clip(s.c[cut] / np.maximum(a, 0.02)[..., None], 0, 1) ** (1 / 2.2); out.paste(Image.fromarray((np.dstack([c, a]) * 255).round().astype(np.uint8), 'RGBA'), (i * K, 0))
        h = ndimage.gaussian_filter(s.h, 1.4) * 5; gy, gx = np.gradient(h); n = np.stack([-gx, gy, np.ones_like(h)], -1); n = (n / np.linalg.norm(n, axis=-1, keepdims=True))[cut]; rise.paste(Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8)).resize((K // 2, K // 2), Image.BOX), (i * K // 2, 0)); print('square', at, 'cover', round(float((a > 0.4).mean()), 2))
    out.save(f'{WORK}/tex/withered_c.png'); rise.save(f'{WORK}/tex/withered_n.png')
