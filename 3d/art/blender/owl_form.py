"""The owl: a great grey. Loose, deep plumage with no neck to be seen, the face two shallow dishes of ringed grey round small yellow eyes."""
from beast_forms import *
from beast_forms import at as spots
P0 = dict(plain=0, banded=1, barred=2, flight=3, spotted=4, streaked=5, flight_barred=6, down=7)
E, E_R = A([0.0415, 0.012, -0.0815]), 0.0155; LOOK = A([0.13, 0.0, -1.0]) / np.linalg.norm([0.13, 0.0, -1.0])
def dish(o): m = mirror(o); return m, np.hypot(m[:, 0] - 0.05, (o[:, 1] - 0.008) * 0.96)
def disc(o): """How far out on the face a place is: 1 at its edge, which goes round both eyes as one."""; return (np.abs(o[:, 0] / 0.114) ** 2.3 + np.abs((o[:, 1] - 0.005) / 0.094) ** 2.3) ** (1 / 2.3)
O_BODY = Loft([(0, 0.055, 0.03, 0.06, 0.066, 0.052), (0, 0.085, 0.028, 0.093, 0.094, 0.08), (0, 0.13, 0.024, 0.126, 0.118, 0.108), (0, 0.21, 0.014, 0.156, 0.135, 0.131), (0, 0.29, 0.005, 0.167, 0.136, 0.138), (0, 0.36, -0.001, 0.164, 0.13, 0.131), (0, 0.42, -0.004, 0.148, 0.116, 0.118), (0, 0.48, -0.004, 0.133, 0.104, 0.1)])
def owl_(p):
    x, y, z = p.T; o = p - OW; m, r = dish(o); oy = o[:, 1]
    d = O_BODY(p)      # breast, belly, and the feathers that hide the neck
    d = smin(d, ball(mirror(p), A([0.042, 0.085, -0.006]), [0.034, 0.052, 0.04]), 0.02)                              # the feathered thighs
    h = ball(o, A([0, 0.022, 0.014]), [0.136, 0.108, 0.11]); front = step(-0.045, -0.075, o[:, 2])
    f = np.maximum(ball(o, A([0, 0.006, -0.03]), [0.135, 0.103, 0.092]), -o[:, 2] - 0.106 + 1.7 * o[:, 0] ** 2 + 0.55 * oy ** 2); h = smin(h, f, 0.022)       # each half of the face turned a little to its own side
    h += 0.011 * bump(r, 0.0, 0.036) * front - 0.005 * bump(disc(o), 1.02, 0.075) * front; h -= 0.012 * bump(m[:, 0], 0.0, 0.0125) * front * step(-0.05, -0.02, oy) * step(0.085, 0.03, oy)     # the dishes, their rims, the ridge between
    h -= 0.006 * bump(np.hypot((m[:, 0] - 0.019) * 1.3, (oy + 0.004) * 0.5), 0.0, 0.0105) * front                 # bristles beside the bill
    e = m - E; s = e @ LOOK; u = np.linalg.norm(e - np.outer(s, LOOK), axis=1); h = smax(h, -(np.linalg.norm(e - LOOK * 0.012, axis=1) - 0.0165), 0.005)
    lid = np.maximum(np.linalg.norm(e, axis=1) - E_R - 0.0017, np.minimum(0.0138 - u, 0.0075 + 0.2 * e[:, 0] - e[:, 1])); h = smin(h, np.maximum(lid, -s - 0.004), 0.003)
    return smin(d, h, 0.045) + 0.0018 * smooth_noise(p, 20, 2) * (1 - front)
def owl_pupil(p):
    e = mirror(p - OW) - E; s = e @ LOOK; return smax(smax(np.linalg.norm(e, axis=1) - E_R - 0.0005, np.linalg.norm(e - np.outer(s, LOOK), axis=1) - 0.0052, 0.0004), 0.0118 - s, 0.0004)
def col_owl(p, n):
    y = p[:, 1]; o = p - OW; m, _ = dish(o); oy = o[:, 1]; w = smooth_noise(p, 9, 3); s = noise(p * A([1, 0.8, 1]), 95, 4); s2 = noise(p, 42, 6); fr = step(0.35, -0.35, n[:, 2] + 0.12 * w); hd = step(0.42, 0.47, y)
    c = np.tile(rgb('#5f5750'), (len(p), 1)); c = lay(c, '#3a332e', step(0.0, 0.7, s) * 0.6); c = lay(c, '#a49c93', step(0.1, 0.8, -s2) * 0.5)
    c = lay(c, '#cdc8c1', fr * (0.92 - 0.55 * hd)); c = lay(c, '#6a5d51', fr * step(0.1, 0.8, noise(p * A([1, 0.3, 1]), 40, 5)) * (0.72 - 0.1 * hd)); c = lay(c, '#b5ada3', step(0.14, 0.06, y) * 0.5)
    # The face: one round of pale grey, ringed in broken lines about each eye; brows that meet the bill in a pale cross, a dark line down between them; a speckled rim, and under it two white moustaches with a black chin between.
    x = m[:, 0]; ex, ey = x - E[0], oy - E[1]; r = np.hypot(ex, ey); R = disc(o); ang = np.arctan2(ey, ex); way = np.stack([np.cos(ang), np.sin(ang), r * 0], 1); streak = noise(way + A([0, 0, 1]) * (r * 5)[:, None], 34, 5); rn = r + 0.0030 * noise(way, 6, 3) + 0.0020 * noise(p, 150, 2); low = step(-0.035, -0.055, o[:, 2])
    f = low * step(1.0, 0.95, R); c = lay(c, '#8b8783', f); c = lay(c, '#d0ccc6', f * step(0.0, 0.8, streak) * 0.6); ring = 0.5 + 0.5 * np.sin(rn * 2 * np.pi / 0.0102 + 1.0); c = lay(c, '#2f2925', f * step(0.4, 1.0, ring + 0.45 * streak) * step(0.02, 0.031, r) * np.clip(0.5 + 0.5 * noise(way * A([1, 1, 3]), 9, 11) + 0.25 * streak, 0.2, 0.9) * step(0.012, 0.03, x + 0.4 * np.maximum(0, oy - 0.02)))
    c = lay(c, '#d5cfc5', f * bump(x - 0.014 - 3.2 * np.maximum(0, oy - 0.004) ** 1.6 * 1.6, 0, 0.0085) * step(0.062, 0.04, oy) * step(-0.05, -0.02, oy) * 0.85)          # brows, and the bristles down beside the bill
    c = lay(c, '#bdb5a9', f * step(0.034, 0.012, x) * step(0.0, -0.02, oy) * 0.6); c = lay(c, '#3f3732', f * step(0.0045 + 0.09 * np.maximum(0, oy - 0.02), 0.0, x + 0.0016 * s) * step(0.012, 0.03, oy) * (0.62 + 0.3 * s2))
    e = m - E; u = np.linalg.norm(e - np.outer(e @ LOOK, LOOK), axis=1); c = lay(c, '#3c342e', f * step(0.024, 0.014, np.hypot((ex + 0.004) * 0.9, ey - 0.002)) * 0.55); c = lay(c, '#17120f', f * step(0.0158, 0.0125, u) * 0.92)
    rim = low * bump(R, 1.03, 0.055); c = lay(c, '#54463a', rim * 0.9); c = lay(c, '#c9bfb1', rim * step(0.2, 0.7, noise(np.stack([np.arctan2(oy, o[:, 0]) * 1.0, R * 0.3, 0 * R], 1), 24, 7)) * 0.7)
    chin = low * step(1.0, 0.3, np.hypot(x / 0.0125, (oy + 0.09) / 0.024)) * np.clip(0.55 + 0.9 * noise(p * A([1, 0.25, 1]), 260, 3), 0, 1); tie = low * bump(R, 1.02, 0.085) * step(-0.042, -0.058, oy) * step(0.008, 0.015, x) * step(0.082, 0.066, x); c = lay(c, '#fbf8f2', tie); return lay(c, '#3a302a', chin * 0.85)
def pick(n, *kinds):
    """A kind for each place, by chance: (name, share) pairs."""
    q = np.random.default_rng(9).random(n); out = np.full(n, P0[kinds[-1][0]]); t = 0
    for k, sh in kinds[:-1]: out[(q >= t) & (q < t + sh)] = P0[k]; t += sh
    return out
def feathers_of_owl(V, N):
    o = V - OW; y = V[:, 1]; R = disc(o); low = o[:, 2] < -0.04; face = low & (R < 1.0); face |= low & (np.abs(o[:, 0]) < 0.086) & (o[:, 1] < -0.045) & (R < 1.13); k = step(0.42, 0.47, y); back = N[:, 2] > 0.05; L = np.where(back, 0.05, 0.062); L = L * (1 - k) + 0.026 * k; L = np.where(y < 0.12, 0.046, L); n = len(V); L = np.where(low & (R < 1.35), np.minimum(L, 0.026), L)
    cell = np.where(k > 0.5, pick(n, ('barred', 0.45), ('down', 0.55)), np.where(back, pick(n, ('barred', 0.55), ('streaked', 0.45)), pick(n, ('streaked', 0.52), ('down', 0.48)))); D = np.stack([0 * y, -np.ones(n), 0.12 * np.sign(V[:, 2])], 1)
    return L, D + (np.stack([o[:, 0] * 4, -0.35 + 1.6 * step(-0.05, -0.085, o[:, 2]) * step(0.04, 0.07, o[:, 1]), (o[:, 2] + 0.13) * 8], 1) - D) * k[:, None], cell, ~face & (y > 0.05)
W_TOP, W_TIP = A([0.145, 0.375, 0.03]), A([0.058, 0.04, 0.128])
def owl_wing(p):
    """A folded wing, laid close: its shoulder lost in the breast, drawn to a point over the tail."""
    m = mirror(p); ax = W_TIP - W_TOP; l = np.linalg.norm(ax); ax = ax / l; out = np.cross(ax, A([0, 0.34, 0.94])); out /= np.linalg.norm(out); out *= np.sign(out[0]); wide = np.cross(ax, out); q = m - W_TOP; s = q @ ax; t = np.clip(s / l, 0, 1)
    w = np.interp(t, [0, 0.1, 0.32, 0.65, 1], [0.056, 0.09, 0.106, 0.078, 0.022]); th = np.interp(t, [0, 0.12, 0.4, 0.75, 1], [0.028, 0.036, 0.034, 0.024, 0.009]); v = q @ wide; return (np.sqrt(((q @ out + 3.2 * v * v) / th) ** 2 + (q @ wide / w) ** 2 + ((s - t * l) / th) ** 2) - 1) * th
def col_wing(p, n):
    y = p[:, 1]; s = noise(p, 60, 4); s2 = noise(p, 28, 6); c = np.tile(rgb('#6b6158'), (len(p), 1)); c = lay(c, '#40372f', step(0.0, 0.8, s) * 0.7); c = lay(c, '#b3aba1', step(0.1, 0.7, s2) * 0.6); c = lay(c, '#3a332d', step(0.24, 0.17, y) * 0.75); return lay(c, '#4a423b', step(0.45, 0.2, n[:, 0] * np.sign(p[:, 0])) * 0.25)
def down_wing(V, N):
    t = np.clip((0.41 - V[:, 1]) / 0.33, 0, 1); n = len(V); return 0.036 + 0.03 * t, np.tile(A([0, -1.0, 0.26]), (n, 1)), np.where(t < 0.45, pick(n, ('barred', 0.45), ('streaked', 0.55)), pick(n, ('flight', 0.6), ('flight_barred', 0.4))), ((t < 0.46) | ((N[:, 0] * np.sign(V[:, 0]) < 0.42) & (N[:, 2] > -0.2)) | (N[:, 2] > 0.45 - 0.4 * step(0.4, 0.6, t))) & (V[:, 1] > 0.1)
F_TOES = ((-0.62, 0.8), (-0.08, 1.05), (0.5, 0.92), (2.5, 0.62))
def owl_foot(p):
    """Feathered to the claws like a snowshoe: a shaggy shank, toes lost in down, and long curved claws out of the ends of them."""
    m = mirror(p); r = 0.0125; a = A([0.04, r * 1.1, -0.012]); d = limb(m, A([0.04, 0.085, 0.008]), a + A([0, 0.012, 0]), r * 1.5, r * 1.15); q = []
    for g, l in F_TOES:
        v = A([np.sin(g), 0, -np.cos(g)]); b = a + v * 0.046 * l * 0.5 + A([0, r * 0.2, 0]); c = a + v * 0.046 * l + A([0, -r * 0.28, 0]); d = smin(d, limb(m, a, b, r * 0.95, r * 0.9), r * 0.5); d = smin(d, limb(m, b, c, r * 0.9, r * 0.66), r * 0.3); q.append((c, v))
    d = d + 0.0011 * smooth_noise(p * A([1, 0.45, 1]), 190, 3) + 0.0006 * noise(p * A([1, 0.5, 1]), 330, 5)
    for c, v in q:                                                          # the claws: out of the down, over and down to the bark
        e = [c + v * 0.004 + A([0, 0.002, 0]), c + v * 0.0125 + A([0, 0.0025, 0]), c + v * 0.0195 + A([0, -0.002, 0]), c + v * 0.0225 + A([0, -0.0085, 0])]
        for k, (u0, u1) in enumerate(((0.0036, 0.0032), (0.0032, 0.0022), (0.0022, 0.0008))): d = np.minimum(d, limb(m, e[k], e[k + 1], u0, u1))
    return smax(d, -0.001 - p[:, 1], 0.002)
def col_foot(p, n):
    m = mirror(p); o = m - A([0.04, 0, -0.012]); g = np.arctan2(o[:, 0], -o[:, 2]); far_ = np.hypot(o[:, 0], o[:, 2]); l = np.min([np.where(np.abs(np.angle(np.exp(1j * (g - a)))) < 0.45, far_ / b, 9) for a, b in F_TOES], 0)
    c = np.tile(rgb('#6d665e'), (len(p), 1)); c = lay(c, '#8f877d', step(-0.1, 0.8, smooth_noise(p * A([1, 0.5, 1]), 90, 3)) * 0.7); c = lay(c, '#3f3832', step(0.1, 0.5, smooth_noise(p * A([1, 1.6, 1]), 120, 8)) * 0.55); c = lay(c, '#3a332e', step(-0.3, -0.9, n[:, 1]) * 0.6)
    return lay(c, '#110e0c', step(0.0535, 0.0555, np.where(l < 9, l, 0)) * step(0.03, 0.022, p[:, 1]))
def flight_rows():
    """The folded wing's own rows, each lying on the next: primaries, secondaries, greater and middle coverts with pale tips."""
    top, tip = A([W_TOP[2], W_TOP[1]]), A([W_TIP[2], W_TIP[1]]); ax = tip - top; l = np.linalg.norm(ax); ax = ax / l; back = A([0.94, 0.34]); out = []
    wide = lambda s: np.interp(s, [0, 0.1, 0.32, 0.65, 1], [0.056, 0.09, 0.106, 0.078, 0.022]); at_ = lambda s, v: top + ax * s * l + back * v * wide(s)
    def put(s, v, s1, v1, w, cell, off, k, bright):
        a, e = at_(s, v), at_(s1, v1); d = e - a; out.append((a[0], a[1], np.linalg.norm(d) / 0.88, w, P0[cell], d[1] / max(d[0], 0.05 * abs(d[1])), off, k, bright))
    for i in range(8): u = i / 7; put(0.42, -0.62 + 1.2 * u, 1.0 - 0.06 * i, -0.4 + 0.9 * u, 0.036, 'flight_barred', 0.0004 * i, 0.8, 1.05)
    for i in range(9): u = i / 8; put(0.27, -0.75 + 1.5 * u, 0.78 - 0.1 * u, -0.72 + 1.5 * u, 0.04, 'flight_barred', 0.004 + 0.0004 * i, 0.98, 1.15)
    for i in range(10): u = i / 9; put(0.2 + 0.03 * (i % 2), -0.8 + 1.6 * u, 0.5 + 0.05 * (i % 2) + 0.03 * np.sin(u * 3.1), -0.8 + 1.6 * u, 0.036, 'barred', 0.004 + 0.0004 * (i % 2), 0.85, 1.2)
    return out
def make(toe3, bill):
    return dict(open='flight_barred', lining=True, taper=0.7, broad=1.3, pale=1.5, edge=1.6, wingtip=1.1, wing=dict(secondaries=13, primaries=10), fine={0: [(-0.17, 1), (-0.13, 1.7), (0.13, 1.7), (0.17, 1)], 1: [(0, 1), (0.36, 1), (0.4, 1.7), (0.48, 1.7), (0.49, 2.5), (0.535, 2.5), (0.545, 1.7), (0.66, 1.7)], 2: [(-0.16, 1.3), (-0.06, 1.3), (-0.04, 0.8), (0.16, 0.8)]}, scale=0.45, curl=1.65, even=(0.8, 1.04), vary=0.1, under=0.9, most=dict(body=1400, folded=440), rows=dict(folded=flight_rows()), tail=((0, 0.12, 0.07), 9, 0.265, 0.042, (0, -1.0, 0.24), 'flight_barred', '#6b635b', 0.044), plumage=dict(body=(feathers_of_owl, 0.72, 0.36), folded=(down_wing, 0.46, 0.27)), parts=[
        ('body', owl_, ((-0.17, 0.0, -0.16), (0.17, 0.66, 0.16)), 0.0027, col_owl, 3400, 0.01), ('folded', owl_wing, ((-0.17, -0.02, -0.14), (0.17, 0.45, 0.2)), 0.004, col_wing, 640, 0.01), ('feet', owl_foot, ((-0.11, -0.012, -0.1), (0.11, 0.11, 0.07)), 0.0012, col_foot, 900, 0.003, 'body'),
        ('beak', bill(OW + A([0, -0.02, -0.103]), OW + A([0, -0.056, -0.1245]), 0.0095, 0.6), ((-0.03, 0.42, -0.18), (0.03, 0.53, -0.09)), 0.0012, '#b0a268', 160, 0.003, 'head'),
        ('eye', eyes(OW + E, E_R), spots(OW + A([0, E[1], E[2]]), 0.066, 0.02, 0.02), 0.0009, '#c8b02c', 200, 0.003, 'head'), ('pupil', owl_pupil, spots(OW + A([0, E[1], E[2] - 0.012]), 0.06, 0.009, 0.0085), 0.0007, '#050403', 90, 0.002, 'head')])
