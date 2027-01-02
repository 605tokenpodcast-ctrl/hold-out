"""Photographs, for cards and cushions, of what makes the low carpet of the country round Lake Clark, modelled thread by thread and leaf by leaf with what ../flora.py has for it. Eight squares, two rows of four:
reindeer lichen from above and from the side; bearberry and blueberry turned red, from above and from the side; moss from above; crowberry from the side, and with a little lingonberry from above; one frond of a fern gone to gold, and two of its side shoots, large.
What's seen from above fills a round patch half a metre across, ragged at its edge. Makes <WORK>/tex/heath_col.png: WORK=<work> python3 heath.py, then pictures.py <work>/tex <work> heath (src/flora.ts makes the shapes)"""
from flora import *
def coral(r, h, at, way, l, c, thick, n=4):
    """Reindeer lichen: a hollow stalk that forks and forks again, every end a little crown of points. All the stalks at once, a fork at a time."""
    p, d, w = A(at, float), unit(A(way, float)), np.full(len(at), 1.0)
    for k in range(n):
        m = len(p); q = p + d * (l * (0.62 ** k) * r.uniform(0.7, 1.25, m))[:, None]; f = k / n
        h.stems(p, q, thick * (0.78 ** k), thick * (0.78 ** (k + 1)), c[0] * (1 - f) + c[1] * f * r.uniform(0.9, 1.08, (m, 1)))
        j = np.repeat(np.arange(m), 3 if k in (1, n - 1) else 2); p = q[j]; d = unit(d[j] + r.normal(0, 0.62, (len(j), 3)) * [1, 1, 1])
    e = p + d * (l * 0.16); h.stems(p, e, thick * 0.34, thick * 0.16, c[1] * 1.04)
def disc(r, n, most=0.47, wave=5, open_=1.0, fray=0):
    """Places all over a round patch whose edge wanders. It thins toward its edge, and the ground shows through it here and there. `fray`: the outer part of it comes apart into single shoots, that share of them left out at the very edge."""
    a, q = r.uniform(0, 2 * np.pi, n), np.sqrt(r.uniform(0, 1, n)); f = r.uniform(0, 6.28, 3); x, y = q * np.cos(a), q * np.sin(a); gap = np.sin(x * 11 + f[0]) * np.sin(y * 12 + f[1]) * 0.6 + np.sin(x * 23 + f[2]) * np.sin(y * 21 + f[0]) * 0.4; keep = gap * open_ + r.normal(0, 0.28, n) < 1.05 - 1.3 * q ** 2.2 * open_; a, q = a[keep], q[keep]
    if fray: e = np.clip((q - 0.50) / 0.50, 0, 1); keep = r.random(len(q)) > fray * e * e * (3 - 2 * e); a, q = a[keep], q[keep]
    edge = most * (0.86 + 0.07 * np.sin(2 * a + f[0]) + 0.06 * np.sin(wave * a + f[1]) + 0.04 * np.sin(9 * a + f[2])); return np.stack([np.cos(a), np.sin(a)], 1) * (q * edge)[:, None], q
LICHEN = (rgb('#a39c84'), rgb('#ece5cb'))
def lichen_top(seed):
    """Reindeer lichen from above: small tufts run together, holes between them, and single stalks out at the edge."""
    r = np.random.default_rng(seed); h = Heap(); p, q = disc(r, 2100, 0.43, fray=0.95); c = r.uniform(-0.46, 0.46, (60, 2)); own = np.hypot(*(p[:, None] - c[None]).transpose(2, 0, 1)).min(1); on = own < 0.062; p, q, own = p[on], q[on], own[on]; z = 0.10 * (1 - q ** 2) + 0.09 * (1 - (own / 0.062) ** 2)
    coral(r, h, np.c_[p, z - 0.1], np.c_[p * 0.9 + r.normal(0, 0.45, p.shape), np.full(len(p), 0.7)], 0.046, LICHEN, 0.0066); return deep(h, 0.10)
def lichen_side(seed):
    """And from the side: one stalk beside the next, each forked and forked again like a small bare tree, its ends hanging over."""
    r = np.random.default_rng(seed); h = Heap(); n = 30; x = np.linspace(-0.40, 0.40, n) + r.normal(0, 0.012, n); tall = 0.20 * r.uniform(0.6, 1.1, n) * np.sqrt(np.clip(1 - (x / 0.47) ** 2, 0.1, 1))
    for i in range(n): coral(r, h, [[x[i], 0, r.normal(0, 0.05)]], [[x[i] * 0.6 + r.normal(0, 0.3), 1, r.normal(0, 0.2)]], tall[i], LICHEN, 0.0105, 5)
    return deep(h, 0.45)
REDS = A([rgb(c) for c in ('#963027', '#7a2a2b', '#a5443a', '#63343a', '#9a4527', '#7c5038', '#5e5230', '#41451f')]); EGG = [0.10, 0.42, 0.78, 1.0, 0.92, 0.5]
def rosette(r, h, p, z, size, n, col, lift=0.55):
    """Leaves round one shoot, broad toward their ends, the veins sunk."""
    m = len(p); j = np.repeat(np.arange(m), n); a = np.tile(np.arange(n) * 2.4, m) + np.repeat(r.uniform(0, 6.28, m), n) + r.normal(0, 0.2, m * n); up = np.repeat(r.uniform(lift * 0.5, lift * 1.4, m), n); d = np.stack([np.cos(a), np.sin(a), up], 1); k = len(j)
    h.leaves(np.c_[p, z][j], d, np.stack([-np.cos(a) * up, -np.sin(a) * up, np.ones(k)], 1) + r.normal(0, 0.22, (k, 3)), np.repeat(size, n) * r.uniform(0.75, 1.15, k), 0.36, spread(r, col[j], 0.24), EGG, curl=r.uniform(0.05, 0.45, k), fold=0.22, edge=(np.where(r.random(k) < 0.35, r.uniform(0.2, 0.7, k), 0), rgb('#4b1a1c')))
def red_top(seed):
    r = np.random.default_rng(seed); h = Heap(); p, q = disc(r, 1500, wave=7, fray=0.92); n = len(p); t = r.choice(8, n, p=(0.22, 0.15, 0.15, 0.13, 0.08, 0.06, 0.09, 0.12)); patch = np.sin(p[:, 0] * 9 + 2) * np.sin(p[:, 1] * 8 + 1) > 0
    rosette(r, h, p[patch], (0.10 * (1 - q ** 2) + r.uniform(0, 0.05, n))[patch], np.full(patch.sum(), 0.056), 5, REDS[t[patch]]); b = ~patch; s, _ = disc(r, 2500, wave=7, fray=0.92); s = s[~(np.sin(s[:, 0] * 9 + 2) * np.sin(s[:, 1] * 8 + 1) > 0.15)]
    rosette(r, h, s, 0.06 + r.uniform(0, 0.10, len(s)), np.full(len(s), 0.031), 5, REDS[r.choice(8, len(s), p=(0.12, 0.19, 0.16, 0.22, 0.05, 0.08, 0.08, 0.10))], 0.9); return deep(h, 0.30)
def red_side(seed):
    r = np.random.default_rng(seed); h = Heap(); P, D = [], []
    for x in np.linspace(-0.38, 0.38, 24): q = wander(r, (x + r.normal(0, 0.02), 0, r.normal(0, 0.06)), (x * 0.9 + r.normal(0, 0.25), 1, r.normal(0, 0.2)), 0.62 * np.sqrt(1 - (x / 0.48) ** 2) * r.uniform(0.6, 1.05), 9, 0.16); path(h, q, 0.005, 0.0024, rgb('#4b352f')); P.append(q[2:]); D.append(np.gradient(q, axis=0)[2:])
    p, d = np.concatenate(P), np.concatenate(D); ix = np.repeat(np.arange(len(p)), 11); n = len(ix); e = r.choice([-1, 1], n); dd = unit(d[ix]); a = np.arctan2(dd[:, 0], dd[:, 1]) + e * np.radians(r.uniform(15, 85, n)); own = r.choice(7, 24, p=(0.24, 0.18, 0.22, 0.14, 0.08, 0.08, 0.06)).repeat(8)
    h.leaves(p[ix] + dd * r.uniform(0, 0.05, (n, 1)), np.stack([np.sin(a), np.cos(a), r.normal(0, 0.5, n)], 1), np.stack([r.normal(0, 0.5, n), r.normal(0.2, 0.45, n), np.ones(n)], 1), r.uniform(0.032, 0.052, n), 0.38, spread(r, REDS[np.where(r.random(n) < 0.75, own[ix], r.integers(0, 6, n))], 0.28), EGG, curl=r.uniform(0, 0.4, n), fold=0.2); return deep(h, 0.42)
GREEN = (rgb('#2c3a14'), rgb('#77813a'), rgb('#a39c52'))
def moss_top(seed):
    """Feather moss: each shoot lies out flat and branches like a little frond, one over another."""
    r = np.random.default_rng(seed); h = Heap(); p, q = disc(r, 4800, fray=0.94); n = len(p); a = np.arctan2(p[:, 1], p[:, 0]) + r.normal(0, 1.5, n); z = 0.12 * (1 - q ** 2.5) + 0.03 * np.sin(p[:, 0] * 21) * np.sin(p[:, 1] * 17) + r.uniform(0, 0.07, n); l = r.uniform(0.022, 0.048, n); d = np.stack([np.cos(a), np.sin(a), r.uniform(0.2, 1.3, n)], 1); m = 7; t = np.linspace(0.05, 1, m); j = np.repeat(np.arange(n), m); u = np.tile(t, n)[:, None]; at = np.c_[p, z][j] + unit(d)[j] * (l[j][:, None] * u); tone = r.uniform(0.75, 1.15, n)[j][:, None] * np.where((r.random(n) < 0.12 + 0.35 * q ** 3)[j][:, None], A([[1.35, 0.92, 0.72]]), 1)
    for s in (-1, 1): b = a[j] + s * 0.95; h.leaves(at, np.stack([np.cos(b), np.sin(b), 0.2 + 0 * b], 1), np.tile(Z, (n * m, 1)), (l[j] * (0.50 - 0.34 * u[:, 0])), 0.17, (GREEN[1] * (1 - u) + GREEN[2] * u) * tone * np.clip(0.30 + 12 * (at[:, 2:] - z[j][:, None] + 0.07 * r.random(n)[j][:, None] - 0.01), 0.25, 1.1), [0.5, 1, 0.8, 0.1], fold=0.3)
    return deep(h, 0.30)
def crow_top(seed):
    """Crowberry: stems lying close, needles all round them, a few black berries; and lingonberry here and there, its leaves like box."""
    r = np.random.default_rng(seed); h = Heap(); p, q = disc(r, 900, 0.42, wave=6); n = len(p); a = r.uniform(0, 6.28, n); z = 0.11 * (1 - q ** 2.5) + r.uniform(0, 0.05, n); l = r.uniform(0.07, 0.14, n); d = unit(np.stack([np.cos(a), np.sin(a), r.uniform(0.15, 0.6, n)], 1)); m = 11; u = np.tile(np.linspace(0.05, 1, m), n)[:, None]; j = np.repeat(np.arange(n), m); base = np.c_[p, z]; h.stems(base, base + d * l[:, None], 0.0035, 0.002, rgb('#5d3b28')); at = base[j] + d[j] * l[j][:, None] * u; c = A([rgb('#34431c'), rgb('#4c5a24'), rgb('#5d4a25')])[r.choice(3, n, p=(0.5, 0.35, 0.15))][j] * (0.8 + 0.5 * u)
    for k in range(4): b = a[j] + (1 if k % 2 else -1) * r.uniform(0.6, 1.4, n * m); h.leaves(at, np.stack([np.cos(b), np.sin(b), r.uniform(-0.2, 0.9, n * m)], 1), np.tile(Z, (n * m, 1)), 0.021, 0.16, c * r.uniform(0.8, 1.25, (n * m, 1)), [0.7, 1, 0.3], fold=0.3)
    s, _ = disc(r, 60, 0.38); rosette(r, h, s, 0.14 + r.uniform(0, 0.03, len(s)), np.full(len(s), 0.025), 7, np.tile(rgb('#44542a'), (len(s), 1)), 0.7); i = r.choice(n, 26); h.ball(base[i] + [0, 0, 0.07], r.uniform(0.010, 0.014, 26), np.tile(rgb('#15131a'), (26, 1))); i = r.choice(n, 20); h.ball(base[i] + [0, 0, 0.08], r.uniform(0.010, 0.014, 20), np.tile(rgb('#a3131c'), (20, 1))); return deep(h, 0.30)
def crow_side(seed):
    """Crowberry from the side: stiff shoots that turn up at their ends, needles in whorls all the way, black berries among them."""
    r = np.random.default_rng(seed); h = Heap(); pal = A([rgb(c) for c in ('#3b4c20', '#55642a', '#6b5a2c', '#7a4a2c')])
    for x in np.linspace(-0.41, 0.41, 21):
        q = wander(r, (x + r.normal(0, 0.02), 0, r.normal(0, 0.05)), (x * 0.7 + r.normal(0, 0.3), 1, r.normal(0, 0.2)), 0.60 * np.sqrt(1 - (x / 0.50) ** 2) * r.uniform(0.5, 1.05), 9, 0.14); path(h, q, 0.006, 0.003, rgb('#5d3b28')); m = 74; u = r.uniform(0.6, 8.99, m); i = u.astype(int).clip(0, len(q) - 2); at = q[i] + (q[i + 1] - q[i]) * (u - u.astype(int))[:, None]; t = (u / 9)[:, None]; e = r.choice([-1, 1], m)
        h.leaves(at, np.stack([e, r.uniform(0.3, 1.1, m), r.normal(0, 0.6, m)], 1), np.tile(Z, (m, 1)), r.uniform(0.030, 0.046, m), 0.17, pal[r.choice(4, p=(0.42, 0.33, 0.15, 0.10))] * (0.55 + 0.75 * t) * r.uniform(0.8, 1.2, (m, 1)), [0.7, 1, 0.9, 0.3], fold=0.3)
        if r.random() < 0.5: j = r.integers(3, 8, 3); h.ball(q[j] + r.normal(0, 0.012, (3, 3)) + [0, 0, 0.02], r.uniform(0.013, 0.018, 3), np.tile(rgb('#17151d'), (3, 1)))
    return deep(h, 0.42)
def frond(seed):
    """One frond of a wood fern gone to gold: side shoots off a rib, each tapering to a point, with leaflets down both its sides and light between them. And for the ones you stand by (`ferns` in src/flora.ts), on
    the bare strips to its left and right, two of its side shoots four times as large, each leaflet lobed: one still gold, one browner and going to pieces."""
    r = np.random.default_rng(seed); h = Heap(); rib = A([[0.012 * np.sin(t * 3), t * 0.97, 0] for t in np.linspace(0, 1, 25)]); path(h, rib, 0.009, 0.002, rgb('#8a6a34')); gold = (rgb('#8d8440'), rgb('#b98d48'), rgb('#8a5a2e')); N = 22; T = np.linspace(0.15, 0.985, N); gap = (T[1] - T[0]) * 0.97
    for t in T:
        o = A([0.012 * np.sin(t * 3), t * 0.97, 0]); full = 0.25 * np.clip((1.0 - t) / 0.72, 0.03, 1) ** 0.8 * np.clip((t + 0.10) / 0.35, 0, 1) ** 0.6
        for s in (-1, 1):
            l = full * r.uniform(0.88, 1.06); m = max(4, int(l / 0.0135)); q = wander(r, o + [0, s * gap * 0.2, 0], (s, 0.34 + 0.45 * t, 0), l, 8, 0.03, fall=0.10); path(h, q, 0.0024, 0.0008, gold[1] * 0.75); u = np.linspace(0.05, 0.97, m); i = np.clip((u * 8).astype(int), 0, 7); at = q[i] + (q[i + 1] - q[i]) * (u * 8 - i)[:, None]; d = unit(q[i + 1] - q[i]); nx = np.stack([-d[:, 1], d[:, 0], 0 * u], 1)
            c = gold[0] * (1 - u[:, None]) + gold[1] * u[:, None]; c = np.where(u[:, None] > r.uniform(0.75, 1.3), gold[2], c) * r.uniform(0.82, 1.15, (m, 1))
            for e in (-1, 1): h.leaves(at, d * 0.38 + nx * e, np.tile(Z, (m, 1)), np.minimum(gap * 0.52, l * 0.3) * (1 - 0.66 * u ** 1.8), 0.30, c, [0.8, 1, 0.9, 0.5, 0.1], fold=0.2)
    for x, dry in ((-0.385, 0), (0.385, 1)):
        q = A([[x + 0.008 * np.sin(t * 5 + dry), 0.02 + 0.95 * t, 0] for t in np.linspace(0, 1, 25)]); path(h, q, 0.0060, 0.0018, gold[1] * 0.5); M = 19
        for k, t in enumerate(np.linspace(0.035, 0.975, M)):
            for s in (-1, 1):
                if dry and r.uniform() < 0.09: continue
                o = A([x + 0.008 * np.sin(t * 5 + dry), 0.02 + 0.95 * (t + s * 0.008), 0]); l = 0.102 * (1 - 0.84 * t ** 2.3) * r.uniform(0.9, 1.05) * (r.uniform(0.6, 1) if dry else 1); way = unit(A([s, 0.36 + 0.3 * t + r.normal(0, 0.07), 0])); n = 6; u = np.linspace(0.10, 0.88, n); at = o + way * (u * l)[:, None]; nx = A([-way[1], way[0], 0])
                old = r.uniform() < (0.38 if dry else 0.07); base = (gold[2] * r.uniform(0.75, 1.1) if old else gold[0] * (0.85 - 0.6 * t) + gold[1] * (0.15 + 0.6 * t)) * r.uniform(0.86, 1.12); c = np.where(u[:, None] > r.uniform(0.6, 1.5), gold[2], base) * r.uniform(0.9, 1.1, (n, 1)); big = min(l * 0.42, 0.95 / M * 0.55)
                for e in (-1, 1): h.leaves(at, np.tile(way * 0.75 + nx * e, (n, 1)), np.tile(Z, (n, 1)), big * (1 - 0.72 * u ** 1.6), 0.36, c, [0.9, 1, 0.9, 0.62, 0.12], fold=0.15)
                h.leaves((o + way * l * 0.72)[None], way[None], Z[None], l * 0.28, 0.26, c[-1:], [0.9, 1, 0.8, 0.45, 0.05], fold=0.15); path(h, A([o, o + way * l * 0.9]), 0.0034, 0.0010, base * 0.5)
    return h
CELLS = [lichen_top(1), lichen_side(2), red_top(3), red_side(4), moss_top(5), crow_side(6), crow_top(7), frond(8)]; UPRIGHT = (1, 3, 5, 7)
s = fresh(); PX = 768; s.render.resolution_x = PX * 4; s.render.resolution_y = PX * 2; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.cycles.samples = 12
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.0; cam.location = (0, 0, 5); Mc = emit('c', 'Col', 0.85, 0.06)
for i, h in enumerate(CELLS): V = np.concatenate(h.V) + [i % 4 - 1.5, (0.012 if i in UPRIGHT else 0.5) - i // 4, 0]; mesh(f'p{i}', V, np.concatenate(h.F), col=np.concatenate(h.C), mat=Mc, smooth=False)
s.render.filepath = f'{WORK}/tex/heath_c.png'; bpy.ops.render.render(write_still=True)
c = np.asarray(Image.open(f'{WORK}/tex/heath_c.png').convert('RGBA').resize((PX * 2, PX), Image.BOX)).astype(np.float32); k = PX // 2
for i in range(8):
    y, x = i // 4 * k, i % 4 * k; q = (slice(y, y + k), slice(x, x + k)); a = c[q][..., 3] / 255; ix = distance_transform_edt(a < 0.6, return_distances=False, return_indices=True); col = c[q][..., :3][tuple(ix)]; c[q] = np.dstack([col, np.clip(np.maximum(a, gaussian_filter(a, 0.8) * 1.25), 0, 1) * 255]); print(i, 'cover', round(float((a > 0.4).mean()), 2), 'mean', ((col[a > 0.4] / 255) ** 2.2).mean(0).round(3))
Image.fromarray(c.astype(np.uint8)).save(f'{WORK}/tex/heath_col.png')
