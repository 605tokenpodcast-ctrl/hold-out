"""The owl: a great grey. Loose, deep plumage with no neck to be seen, the face two shallow dishes of ringed grey round small yellow eyes."""
from beast_forms import *
from beast_forms import at as spots
P0 = dict(plain=0, banded=1, barred=2, flight=3, spotted=4, streaked=5, flight_barred=6, down=7)
E, E_R = A([0.045, 0.012, -0.0805]), 0.0165; LOOK = A([0.13, 0.0, -1.0]) / np.linalg.norm([0.13, 0.0, -1.0])
def dish(o): m = mirror(o); return m, np.hypot(m[:, 0] - 0.05, (o[:, 1] - 0.008) * 0.96)
def owl_(p):
    x, y, z = p.T; o = p - OW; m, r = dish(o); oy = o[:, 1]
    d = ball(p, A([0, 0.3, 0.004]), [0.122, 0.155, 0.116]); d = smin(d, ball(p, A([0, 0.15, 0.02]), [0.09, 0.115, 0.086]), 0.06); d = smin(d, ball(p, A([0, 0.415, 0.0]), [0.113, 0.075, 0.103]), 0.05)      # breast, belly, and the feathers that hide the neck
    d = smin(d, ball(mirror(p), A([0.042, 0.085, -0.006]), [0.034, 0.052, 0.04]), 0.02)                              # the feathered thighs
    h = ball(o, A([0, 0.022, 0.014]), [0.136, 0.108, 0.11]); front = step(-0.045, -0.075, o[:, 2])
    f = np.maximum(ball(o, A([0, 0.006, -0.03]), [0.135, 0.103, 0.092]), -o[:, 2] - 0.106 + 1.7 * o[:, 0] ** 2 + 0.55 * oy ** 2); h = smin(h, f, 0.022)       # each half of the face turned a little to its own side
    h += 0.011 * bump(r, 0.0, 0.036) * front - 0.007 * bump(r, 0.074, 0.009) * front * (m[:, 0] > 0.012); h -= 0.012 * bump(m[:, 0], 0.0, 0.0125) * front * step(-0.05, -0.02, oy) * step(0.085, 0.03, oy)     # the dishes, their rims, the ridge between
    h -= 0.006 * bump(np.hypot((m[:, 0] - 0.019) * 1.3, (oy + 0.004) * 0.5), 0.0, 0.0105) * front                 # bristles beside the bill
    e = m - E; s = e @ LOOK; u = np.linalg.norm(e - np.outer(s, LOOK), axis=1); h = smax(h, -(np.linalg.norm(e - LOOK * 0.012, axis=1) - 0.0165), 0.005)
    lid = np.maximum(np.linalg.norm(e, axis=1) - E_R - 0.0017, np.minimum(0.0123 - u, 0.0066 + 0.16 * e[:, 0] - e[:, 1])); h = smin(h, np.maximum(lid, -s - 0.004), 0.003)
    return smin(d, h, 0.045) + 0.0018 * smooth_noise(p, 20, 2) * (1 - front)
def owl_pupil(p):
    e = mirror(p - OW) - E; s = e @ LOOK; return smax(smax(np.linalg.norm(e, axis=1) - E_R - 0.0005, np.linalg.norm(e - np.outer(s, LOOK), axis=1) - 0.0058, 0.0004), 0.0125 - s, 0.0004)
def col_owl(p, n):
    y = p[:, 1]; o = p - OW; m, r = dish(o); oy = o[:, 1]; w = smooth_noise(p, 9, 3); s = noise(p * A([1, 0.8, 1]), 95, 4); s2 = noise(p, 42, 6); fr = step(0.2, -0.5, n[:, 2] + 0.12 * w); hd = step(0.41, 0.46, y)
    c = np.tile(rgb('#655d55'), (len(p), 1)); c = lay(c, '#37302b', step(0.0, 0.7, s) * 0.75); c = lay(c, '#a09890', step(0.1, 0.8, -s2) * 0.6)
    c = lay(c, '#aaa297', fr * (0.85 - 0.45 * hd)); c = lay(c, '#564e47', fr * step(0.1, 0.8, s) * (0.25 + 0.4 * hd)); c = lay(c, '#a29a8f', step(0.14, 0.06, y) * 0.5)
    c = lay(c, '#5a524b', step(0.14, 0.09, np.abs(o[:, 0])) * step(0.05, 0.1, oy) * 0.35)                          # crown
    # The face: six broken rings on pale grey, darker by the eye, a dark edge; white brows and beard, a black chin between.
    ang = np.arctan2(oy - 0.008, m[:, 0] - 0.05); rn = r + 0.0018 * noise(np.stack([np.cos(ang), np.sin(ang), r * 0], 1), 7, 3) + 0.0012 * noise(p, 160, 2); streak = noise(np.stack([np.cos(ang), np.sin(ang), r * 6], 1), 26, 5)
    f = step(-0.045, -0.062, o[:, 2]) * step(0.0805, 0.0745, r); c = lay(c, '#918980', f); ring = 0.5 + 0.5 * np.sin(rn * 2 * np.pi / 0.0094); c = lay(c, '#473f38', f * step(0.4, 0.95, ring + 0.14 * streak) * step(0.017, 0.028, r) * (0.52 + 0.2 * streak)); c = lay(c, '#b3aba0', f * step(0.25, 0.9, streak) * 0.25)
    c = lay(c, '#3a322c', f * bump(r, 0.0745, 0.0038) * 0.85); c = lay(c, '#4d453e', f * step(0.0265, 0.016, r) * 0.6)
    c = lay(c, '#cfc9be', f * bump(np.hypot((m[:, 0] - 0.0195 - 6 * (oy - 0.006) ** 2) * 1.0, 0), 0, 0.0065) * step(0.056, 0.038, np.abs(oy - 0.006)) * 0.85); c = lay(c, '#5b524a', f * step(0.007, 0.002, m[:, 0]) * step(0.0, 0.02, oy) * 0.55)
    e = m - E; u = np.linalg.norm(e - np.outer(e @ LOOK, LOOK), axis=1); c = lay(c, '#17120f', f * step(0.0168, 0.0135, u) * 0.92)
    c = lay(c, '#2a2420', step(0.016, 0.002, owl_wing(p)) * step(0.4, 0.34, y) * 0.8)       # the shade along the edge of the wing
    low = step(-0.04, -0.06, o[:, 2]); c = lay(c, '#2b2521', low * bump(m[:, 0], 0.0, 0.009) * step(-0.04, -0.05, oy) * step(-0.092, -0.08, oy) * 0.85); return lay(c, '#d3cdc3', low * bump(oy, -0.0765 + 0.12 * (m[:, 0] - 0.03), 0.0075) * step(0.008, 0.016, m[:, 0]) * step(0.066, 0.05, m[:, 0]) * 0.92)
def pick(n, *kinds):
    """A kind for each place, by chance: (name, share) pairs."""
    q = np.random.default_rng(9).random(n); out = np.full(n, P0[kinds[-1][0]]); t = 0
    for k, sh in kinds[:-1]: out[(q >= t) & (q < t + sh)] = P0[k]; t += sh
    return out
def feathers_of_owl(V, N):
    o = V - OW; m, r = dish(o); y = V[:, 1]; face = (o[:, 2] < -0.045) & (r < 0.077); face |= (o[:, 2] < -0.075) & (m[:, 0] < 0.03) & (o[:, 1] > -0.045) & (o[:, 1] < 0.045); face |= (o[:, 2] < -0.04) & (m[:, 0] < 0.064) & (np.abs(o[:, 1] + 0.0765 - 0.12 * (m[:, 0] - 0.03)) < 0.011); k = step(0.4, 0.45, y); L = 0.056 - 0.025 * k; L = np.where(y < 0.12, 0.042, L); back = N[:, 2] > 0.1; n = len(V)
    cell = np.where(k > 0.5, pick(n, ('plain', 0.6), ('down', 0.4)), np.where(back, pick(n, ('plain', 0.88), ('barred', 0.12)), pick(n, ('streaked', 0.88), ('plain', 0.12)))); D = np.stack([0 * y, -np.ones(n), 0.12 * np.sign(V[:, 2])], 1)
    return L, D + (np.stack([o[:, 0] * 4, -0.35 + 1.6 * step(-0.05, -0.085, o[:, 2]) * step(0.04, 0.07, o[:, 1]), (o[:, 2] + 0.13) * 8], 1) - D) * k[:, None], cell, ~face & (y > 0.05)
W_TOP, W_TIP = A([0.1, 0.366, 0.004]), A([0.062, 0.085, 0.108])
def owl_wing(p):
    """A folded wing, laid close: its shoulder lost in the breast, drawn to a point over the tail."""
    m = mirror(p); ax = W_TIP - W_TOP; l = np.linalg.norm(ax); ax = ax / l; out = np.cross(ax, A([0, 0.34, 0.94])); out /= np.linalg.norm(out); out *= np.sign(out[0]); wide = np.cross(ax, out); q = m - W_TOP; s = q @ ax; t = np.clip(s / l, 0, 1)
    w = np.interp(t, [0, 0.1, 0.32, 0.65, 1], [0.054, 0.079, 0.087, 0.06, 0.011]); th = np.interp(t, [0, 0.12, 0.4, 0.75, 1], [0.028, 0.036, 0.034, 0.024, 0.009]); return (np.sqrt((q @ out / th) ** 2 + (q @ wide / w) ** 2 + ((s - t * l) / th) ** 2) - 1) * th
def col_wing(p, n):
    y = p[:, 1]; s = noise(p, 60, 4); s2 = noise(p, 28, 6); c = np.tile(rgb('#6b635b'), (len(p), 1)); c = lay(c, '#362f2a', step(0.0, 0.8, s) * 0.75); c = lay(c, '#9a9289', step(0.15, 0.8, s2) * 0.45); c = lay(c, '#3a332d', step(0.24, 0.17, y) * 0.75); return lay(c, '#4a423b', step(0.45, 0.2, n[:, 0] * np.sign(p[:, 0])) * 0.25)
def down_wing(V, N):
    t = np.clip((0.41 - V[:, 1]) / 0.33, 0, 1); n = len(V); return 0.034 + 0.03 * t, np.tile(A([0, -1.0, 0.26]), (n, 1)), np.where(t < 0.3, P0['plain'], pick(n, ('flight', 0.6), ('flight_barred', 0.4))), (t < 0.24) | ((N[:, 0] * np.sign(V[:, 0]) < 0.42) & (N[:, 2] > -0.2)) | (N[:, 2] > 0.45 - 0.4 * step(0.4, 0.6, t))
def owl_foot(toe3):
    """Feathered to the claws."""
    f = toe3(0.04, 0.085, -0.012, 0.0145, 0.044); return lambda p: f(p) + 0.0008 * noise(p, 150, 2)
def col_foot(p, n):
    m = mirror(p); far_ = np.hypot(m[:, 0] - 0.04, p[:, 2] + 0.012); c = np.tile(rgb('#665e55'), (len(p), 1)); c = lay(c, '#433c36', step(0.0, 0.9, noise(p * A([1, 0.5, 1]), 130, 3)) * 0.5); return lay(c, '#1d1815', step(0.0475, 0.052, far_) * step(0.03, 0.02, p[:, 1]) * 0.9)
def flight_rows():
    """The folded wing's own rows, each lying on the next: primaries, secondaries, greater and middle coverts with pale tips."""
    top, tip = A([W_TOP[2], W_TOP[1]]), A([W_TIP[2], W_TIP[1]]); ax = tip - top; l = np.linalg.norm(ax); ax = ax / l; back = A([0.94, 0.34]); out = []
    wide = lambda s: np.interp(s, [0, 0.1, 0.32, 0.65, 1], [0.054, 0.079, 0.087, 0.06, 0.011]); at_ = lambda s, v: top + ax * s * l + back * v * wide(s)
    def put(s, v, s1, v1, w, cell, off, k, bright):
        a, e = at_(s, v), at_(s1, v1); d = e - a; out.append((a[0], a[1], np.linalg.norm(d) / 0.88, w, P0[cell], d[1] / max(d[0], 0.05 * abs(d[1])), off, k, bright))
    for i in range(8): u = i / 7; put(0.42, -0.62 + 1.2 * u, 1.1 - 0.075 * i, -0.4 + 0.9 * u, 0.036, 'flight_barred', 0.0004 * i, 0.8, 1.05)
    for i in range(9): u = i / 8; put(0.27, -0.75 + 1.5 * u, 0.78 - 0.1 * u, -0.72 + 1.5 * u, 0.04, 'flight_barred', 0.004 + 0.0004 * i, 0.98, 1.15)
    for i in range(10): u = i / 9; put(0.15, -0.8 + 1.6 * u, 0.44 + 0.03 * np.sin(u * 3.1), -0.8 + 1.6 * u, 0.034, 'barred', 0.0075 + 0.0004 * (i % 2), 0.85, 1.55)
    for i in range(9): u = i / 8; put(0.04, -0.75 + 1.5 * u, 0.26 + 0.03 * np.sin(u * 3.1), -0.8 + 1.6 * u, 0.034, 'plain', 0.0105 + 0.0004 * (i % 2), 0.72, 1.45)
    return out
def make(toe3, bill):
    return dict(open='flight_barred', scale=0.45, curl=1.65, even=(0.7, 1.06), vary=0.12, most=dict(body=1130, folded=500), rows=dict(folded=flight_rows()), tail=((0, 0.12, 0.066), 9, 0.215, 0.042, (0, -1.0, 0.24), 'flight_barred', '#6b635b', 0.036), plumage=dict(body=(feathers_of_owl, 0.72, 0.36), folded=(down_wing, 0.46, 0.27)), parts=[
        ('body', owl_, ((-0.17, 0.0, -0.16), (0.17, 0.66, 0.16)), 0.0027, col_owl, 3400, 0.01), ('folded', owl_wing, ((-0.17, -0.02, -0.14), (0.17, 0.45, 0.2)), 0.004, col_wing, 640, 0.01), ('feet', owl_foot(toe3), ((-0.11, -0.012, -0.1), (0.11, 0.11, 0.07)), 0.0022, col_foot, 420, 0.005, 'body'),
        ('beak', bill(OW + A([0, 0.002, -0.1035]), OW + A([0, -0.037, -0.13]), 0.0115, 0.6), ((-0.03, 0.42, -0.18), (0.03, 0.53, -0.09)), 0.0012, '#a08c4c', 160, 0.003, 'head'),
        ('eye', eyes(OW + E, E_R), spots(OW + A([0, E[1], E[2]]), 0.066, 0.02, 0.02), 0.0013, '#d9a21c', 160, 0.003, 'head'), ('pupil', owl_pupil, spots(OW + A([0, E[1], E[2] - 0.012]), 0.06, 0.009, 0.0085), 0.0007, '#050403', 90, 0.002, 'head')])
