"""The owl, the grouse, the jay and the loon as solids, on the joints ../beasts.py has: shapes, colours, and how each one's feathers lie."""
from beast_forms import *
from beast_forms import at as spots
P0 = dict(plain=0, banded=1, barred=2, flight=3, spotted=4, streaked=5, flight_barred=6, down=7)
def toe3(x, y0, z, r, toe, claw=1.0, tuck=0.0):
    """A leg and its foot: three toes forward with a joint in each, one back, and claws."""
    def f(p):
        m = mirror(p); a = A([x, r * 1.1, z]); d = limb(m, A([x, y0, z + 0.25 * y0]), a, r * 0.95, r * 0.8)
        for g, l in ((-0.5, 0.9), (0.0, 1.08), (0.5, 0.92), (3.14, 0.6)):
            v = A([np.sin(g), 0, -np.cos(g)]); b = a + v * toe * l * 0.5 + A([0, r * 0.25, 0]); c = a + v * toe * l + A([0, -r * 0.35, 0]); d = smin(d, limb(m, a, b, r * 0.85, r * 0.72), r * 0.3); d = smin(d, limb(m, b, c, r * 0.72, r * 0.5), r * 0.25); d = np.minimum(d, limb(m, c, c + v * toe * 0.24 * claw + A([0, -r * 0.55, 0]), r * 0.36, r * 0.06))
        return d + 0.05 * r * np.sin(p[:, 1] / r * 3.0) * (p[:, 1] > r * 1.6)
    return f
def bill(at0, tip, r, hook, high=1.15, deep=0.55):
    """An upper half over a lower one, with the line of the mouth between."""
    def f(p):
        o = p - A(at0); ax = A(tip) - A(at0); l = np.linalg.norm(ax); ax = ax / l; up = np.cross([1.0, 0, 0], ax); up *= np.sign(up[1]) or 1; t = np.clip(o @ ax / l, 0, 1); v = o @ up + hook * np.clip(t - 0.45, 0, 1) ** 2 * l; k = (1 - t) ** 0.7 * r + r * 0.09
        d = (np.sqrt((o[:, 0] / k) ** 2 + (v / (k * np.where(v > 0, high, deep + 0.2))) ** 2) - 1) * k; d = np.maximum(d, np.abs(o @ ax - l / 2) - l / 2); return d + 0.13 * r * bump(v / r, -0.22, 0.09) * (t < 0.9)
    return f

# ---- The owl has its own file.
import owl_form

# ---- What the grouse and the jay share.
def sat(head, near, look, r, out):
    """Where an eye of radius `r` sits: under the skin of `head`, going from `near` the way it looks, and standing out of it by `out`."""
    look = A(look) / np.linalg.norm(look); t = np.linspace(0, 0.05, 2001); d = head(A(near) + t[:, None] * look); return tuple(A(near) + look * (t[np.flatnonzero(d < 0)[-1]] - r + out))
def rimmed(h, m, at0, r, look):
    """A bird's eye in its round lids: a shallow ring of bare skin, the corners a little drawn out."""
    k = A(look) / np.linalg.norm(look); q = m - A(at0); u = q @ (np.cross([0, 1.0, 0], k) / np.hypot(k[0], k[2])); v = q @ np.cross(k, np.cross([0, 1.0, 0], k) / np.hypot(k[0], k[2])); f = q @ k > 0
    h = smax(h, -ball(m, A(at0) + k * r * 0.35, r * 1.12), r * 0.3); lid = np.maximum(np.linalg.norm(q, axis=1) - r * 1.17, r * 0.8 * (1 - (u / (r * 1.08)) ** 2) - np.abs(v)); return smin(h, np.where(f, lid, 1.0), r * 0.18)
def nib(at0, tip, w, up_, dn, hook):
    """A bill: the ridge of the upper half curving down over the lower one, a line for the mouth, a nostril on each side."""
    def f(p):
        o = p - A(at0); ax = A(tip) - A(at0); l = np.linalg.norm(ax); ax = ax / l; up = np.cross([1.0, 0, 0], ax); up *= np.sign(up[1]) or 1; s = o @ ax; t = np.clip(s / l, 0, 1); v = o @ up + hook * l * t ** 3; e = 0.05 * w
        kx = w * (1 - t) ** 0.8 + e; h = np.where(v > 0, up_ * (1 - t ** 2.0) ** 0.85, dn * (1 - t) ** 0.8) + e; d = (np.sqrt((o[:, 0] / kx) ** 2 + (v / h) ** 2) - 1) * np.minimum(kx, h); d = smax(d, np.abs(s - l / 2) - l / 2, 0.1 * w)
        d = d + 0.13 * w * bump(v / w, -0.1, 0.075) * (t < 0.93); return smax(d, -ball(np.stack([np.abs(o[:, 0]), v, s], 1), A([w * 0.72, up_ * 0.42, l * 0.36]), A([0.22, 0.13, 0.34]) * w), 0.05 * w)
    return f
def perching(x, y0, z, r, toe):
    """A leg and its foot: three toes ahead and a short one behind, each with its pads, flat under, and a curved claw."""
    def f(p):
        m = mirror(p); a = A([x, r * 1.25, z]); d = limb(m, A([x, y0, z + 0.25 * y0]), a, r * 0.92, r * 0.78); d = smin(d, ball(m, a, r * 1.02), r * 0.4)
        for g, l in ((-0.46, 0.86), (0.0, 1.12), (0.46, 0.92), (3.05, 0.55)):
            v = A([np.sin(g), 0, -np.cos(g)]); n = 3 if g < 3 else 2; q = [a + A([0, -r * 0.35, 0])] + [a * A([1, 0, 1]) + v * toe * l * (i + 1) / n + A([0, r * (0.72 - 0.17 * (i + 1) / n), 0]) for i in range(n)]
            for i in range(n): u0, u1 = r * (0.74 - 0.2 * i / n), r * (0.74 - 0.2 * (i + 1) / n); d = smin(d, limb(m, q[i], q[i + 1], u0 * 0.86, u1 * 0.86), r * 0.28); d = smin(d, ball(m, q[i + 1], [u1 * 1.06, u1, u1 * 1.25]), r * 0.2)
            c = q[-1] + v * toe * 0.12 + A([0, r * 0.22, 0]); d = smin(d, limb(m, q[-1], c, r * 0.4, r * 0.3), r * 0.1); d = np.minimum(d, limb(m, c, c + v * toe * 0.13 + A([0, -c[1] + r * 0.1, 0]), r * 0.3, r * 0.07))
        return smax(d, -p[:, 1], r * 0.2)
    return f
def scaled(base, dark, r):
    """Scutes across the shank and the toes."""
    return lambda p, n: lay(lay(np.tile(rgb(base), (len(p), 1)), dark, step(0.55, 0.95, np.sin(np.where(p[:, 1] > r * 2.0, p[:, 1], p[:, 2]) / r * 4.2)) * 0.5), dark, step(-0.3, -0.9, n[:, 1]) * 0.4)
def horn(base, pale, z0, z1): return lambda p, n: lay(np.tile(rgb(base), (len(p), 1)), pale, step(z0, z1, p[:, 2]) * 0.45)
def rows_laid(c, r, tilt, flight='flight', cover='plain', lit=(1.18, 1.12)):
    """A folded wing: a stack of long feathers, each showing no more than its edge from under the next, and the coverts over their roots."""
    a, b_ = np.cos(tilt), np.sin(tilt); out = []
    jog = np.random.default_rng(12)
    def put(s, v, l, w, cell, slope, off, k, tip): s += jog.normal(0, 0.028); y, z = v * r[1] / (1 + 0.9 * max(0, s)), s * r[2]; out.append((c[2] - y * b_ + z * a, c[1] + y * a + z * b_, l * r[2], w * r[2], P0[cell], slope, off * r[0], k, tip))
    for i in range(7): u = i / 6; put(0.05 + 0.04 * i, -0.62 + 0.62 * u, 1.24 - 0.05 * i, 0.17, flight, tilt * (0.8 + 0.1 * u), 0.012 * i, 0.78, 1.05)
    for i in range(9): u = i / 8; put(-0.22 - 0.02 * i, -0.62 + 1.2 * u, 1.14 - 0.2 * u, 0.21, flight, tilt * (0.6 + 1.0 * u), 0.05 + 0.014 * i, 0.8 + 0.12 * u, 1.05)
    for i in range(8): u = i / 7; put(-0.5 - 0.05 * np.sin(u * 3.1), -0.6 + 1.25 * u, 0.5, 0.2, cover, tilt * (0.5 + u), 0.2 + 0.008 * i, 0.92, lit[0])
    for i in range(8): u = i / 7; put(-0.68 - 0.05 * np.sin(u * 3.1), -0.55 + 1.2 * u, 0.4, 0.2, cover, tilt * (0.4 + u), 0.28 + 0.008 * (i % 2), 1.05, lit[1])
    return out
def close_wing(c, r, tilt, bend, roll=0.0, nip=0.0):
    """A folded wing that wraps round the body: its two edges bend in, it leans in at the top, and its tip comes in over the tail by `nip`."""
    e, g_, a, b_ = np.cos(roll), np.sin(roll), np.cos(tilt), np.sin(tilt)
    def f(p):
        q = mirror(p) - A(c); x, y = q[:, 0] * e + q[:, 1] * g_, q[:, 1] * e - q[:, 0] * g_; v, s = y * a - q[:, 2] * b_, y * b_ + q[:, 2] * a; long = np.maximum(0, s) / r[2]
        return ball(np.stack([x + bend * v * v + 0.7 * r[0] * long + nip * long ** 1.4, v * (1 + 0.9 * long), s], 1), A([0, 0, 0]), r)
    return f
def lesser(c, r, tilt, l0, cells, share, face=-1.0):
    """The small feathers of a wing's shoulder, and the long soft ones down its upper edge, over the rows."""
    def f(V, N):
        a, b_ = np.cos(tilt), np.sin(tilt); q = V - A([0, c[1], c[2]]); s = (q[:, 1] * b_ + q[:, 2] * a) / r[2]; v = (q[:, 1] * a - q[:, 2] * b_) * (1 + 0.9 * np.maximum(0, s)) / r[1]; R = np.random.default_rng(8).random(len(V)); top = v > 0.62
        return l0 * (0.8 + 0.7 * step(-1, -0.4, s) + 0.7 * np.maximum(top, s > 0.15) * step(-0.7, 0.1, s)), np.tile(A([0, tilt * 0.8, 1.0]), (len(V), 1)), np.where(R < share, P0[cells[0]], P0[cells[1]]), ((s < -0.5) | (top & (s < 0.35)) | ((s > 0.15) & (s < 0.8) & (N[:, 1] > 0.25))) & (N[:, 0] * np.sign(V[:, 0]) > face)
    return f

# ---- The grouse: a ruffed grouse, freckled brown and buff, barred on the flank, with a crest and a dark band on its tail.
G_LOOK, G_BILL = (0.93, 0.1, -0.36), (0, 0.2815, -0.1745)
def grouse_head(p):
    m = mirror(p); h = ball(p, A([0, 0.287, -0.1405]), [0.0228, 0.0232, 0.0305]); h = smin(h, ball(p, A([0, 0.2812, -0.1625]), [0.0118, 0.0122, 0.0165]), 0.012); h = smin(h, ball(m, A([0.0112, 0.2775, -0.1455]), [0.0135, 0.0138, 0.0185]), 0.009)
    h = smin(h, limb(m, A([0.0115, 0.2975, -0.1605]), A([0.0165, 0.3005, -0.1365]), 0.0045, 0.0042), 0.007); return smin(h, limb(p, A([0, 0.3045, -0.142]), A([0, 0.3105, -0.124]), 0.0112, 0.0068), 0.011)
G_AT = sat(grouse_head, (0.004, 0.2895, -0.15), G_LOOK, 0.0056, 0.0012); G_EYE = tuple(A(G_AT) + 0.0056 * A(G_LOOK) / np.linalg.norm(G_LOOK))
def grouse_(p):
    m = mirror(p); d = loft(p, [(0.128, 0.129, 0.036, 0.029), (0.09, 0.135, 0.062, 0.056), (0.01, 0.15, 0.083, 0.081), (-0.06, 0.175, 0.075, 0.077), (-0.105, 0.21, 0.052, 0.055), (-0.126, 0.25, 0.031, 0.034), (-0.134, 0.275, 0.026, 0.028)])
    d = smin(d, rimmed(grouse_head(p), m, G_AT, 0.0056, G_LOOK), 0.014); d = smin(d, limb(m, A([0.035, 0.108, 0.016]), A([0.034, 0.05, 0.016]), 0.031, 0.0088), 0.022); return d + 0.0012 * smooth_noise(p, 40, 2) * step(0.25, 0.22, p[:, 1])
def col_grouse(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); s = 0.5 + 0.5 * smooth_noise(p, 34, 3); t = smooth_noise(p, 95, 2); c = np.tile(rgb('#7d766e'), (len(p), 1)); c = lay(c, '#514942', step(0.5, 0.85, s) * 0.55); c = lay(c, '#9d9283', step(0.45, 0.15, s) * 0.6); c = lay(c, '#3a322b', step(0.25, 0.8, t) * step(-0.1, 0.4, n[:, 1]) * 0.45); c = lay(c, '#776857', step(-0.02, -0.09, z) * step(0.0, 0.4, n[:, 1]) * 0.5)
    fr = np.clip(step(-0.02, -0.1, z) * step(0.25, 0.19, y) + step(0.25, -0.5, n[:, 1]), 0, 1); c = lay(c, '#c3b9ab', fr * 0.92); c = lay(c, '#d3cabd', step(0.0, -0.8, n[:, 1]) * step(-0.09, 0.0, z) * 0.8); c = lay(c, '#8b745b', bump(y, 0.213, 0.022) * step(-0.08, -0.12, z) * 0.6)
    hd = step(0.238, 0.268, y); o = z + 0.153; side = step(0.008, 0.016, m[:, 0]); c = lay(c, '#8c8176', hd * 0.8); c = lay(c, '#4b4037', hd * step(0.15, 0.85, n[:, 1]) * 0.65); c = lay(c, '#c9bda9', hd * step(0.279, 0.268, y) * step(-0.135, -0.155, z) * 0.85); c = lay(c, '#3d342c', hd * step(0.35, 0.8, noise(p * A([1, 1.6, 1]), 330, 4)) * 0.6)
    c = lay(c, '#cabda8', hd * bump(y - 0.2985 - 0.12 * o, 0, 0.0028) * side * 0.6); c = lay(c, '#c2b49f', hd * bump(y - 0.2835 + 0.1 * o, 0, 0.003) * step(-0.15, -0.165, z) * 0.6); c = lay(c, '#352a21', hd * bump(y - 0.289 - 0.1 * o, 0, 0.0034) * step(-0.158, -0.145, z) * side * 0.65)
    c = lay(c, '#231d1a', bump(y - 0.226 - 0.25 * (z + 0.1), 0, 0.0135) * step(0.35, 0.8, np.abs(n[:, 0])) * step(-0.055, -0.085, z) * 0.9); e = far(m, G_EYE); c = lay(c, '#b9ab95', bump(e, 0.0084, 0.0014) * hd * 0.45); c = lay(c, '#2a211b', step(0.0072, 0.0058, e) * 0.92)
    return lay(c, '#998c7c', step(0.09, 0.07, y) * 0.75)
def from_bill(V, at0, back): d = V - A(at0); return d / np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None] + A(back)
def parted(D, V, eye, e, reach):
    """The small feathers round an eye lie away from it, not across it."""
    out = V - A(eye) * np.stack([np.where(V[:, 0] < 0, -1, 1), np.ones(len(V)), np.ones(len(V))], 1); out /= np.maximum(np.linalg.norm(out, axis=1), 1e-6)[:, None]; k = np.clip(1.6 * (1 - e / reach), 0, 1)[:, None]; D = D / np.maximum(np.linalg.norm(D, axis=1), 1e-6)[:, None]; return D * (1 - k) + out * k * 1.2
def bars_of_grouse():
    """The breast and flanks: feathers with one dark bar each, in rows across from under the ruff to the vent, so the bars run on from one to the next; broader and bolder on the flanks."""
    G = A([(-0.12, 0.236, 0.041, 0.044), (-0.105, 0.21, 0.052, 0.055), (-0.06, 0.175, 0.075, 0.077), (0.01, 0.15, 0.083, 0.081), (0.09, 0.135, 0.064, 0.058), (0.13, 0.129, 0.043, 0.039)]); u = np.linspace(0, 5, 501); G = np.stack([np.interp(u, np.arange(6), G[:, i]) for i in range(4)], 1); k = np.ones(41) / 41
    G = np.stack([np.convolve(np.pad(G[:, i], 20, 'reflect', reflect_type='odd'), k, 'valid') for i in range(4)], 1); T = np.gradient(G[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; low = G[:, :2] + G[:, 3:] * np.stack([T[:, 1], -T[:, 0]], 1); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))]; r = np.random.default_rng(5); out = []
    for j, a in enumerate(np.arange(0.004, s[-1], 0.0098)):
        i = min(500, np.searchsorted(s, a)); z, y, w, h = G[i]; tz, ty = T[i]; n = int(np.ceil(1.9 * w / 0.0205))
        for f in (np.arange(-n, n + 1) + 0.5 * (j % 2)) * 0.0205 / w:
            if abs(f) > 1.9: continue
            side = float(step(0.5, 1.1, abs(f))); q = i + r.normal(0, 5); q = int(np.clip(q, 0, 500)); z, y, w, h = G[q]; L = (0.0205 + 0.0055 * side) * r.uniform(0.95, 1.05)
            if y - np.cos(f) * h * tz > 0.203 and abs(np.sin(f) * w) > 0.024: continue                       # that's the ruff's place
            out.append((np.sin(f) * w, y - np.cos(f) * h * tz, z + np.cos(f) * h * ty, L, 0.0245 * r.uniform(0.95, 1.08), P0['banded'], 0.0, ty, tz, 1.0 - 0.06 * side, 1))
    # the crest: long narrow feathers from the crown, standing back off the nape, the hindmost longest
    for i, z in enumerate((-0.148, -0.141, -0.134, -0.127)): out += [(x, 0.3135 - 0.0012 * i - 40 * x * x, z, (0.022 + 0.003 * i) * r.uniform(0.9, 1.1), 0.0105, P0['streaked'], x * 9, 0.62 - 0.1 * i + r.uniform(-0.05, 0.05), 1.0, 0.95, 1) for x in ((-0.0045, 0.0045) if i % 2 else (-0.007, 0.0, 0.007))]
    return out
G_BARS = bars_of_grouse()
def feathers_of_grouse(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); R = np.random.default_rng(7).random(len(V)); hd = step(0.225, 0.262, y); L = np.full(len(V), 0.034); L = np.where(z > 0.05, 0.04, L); L = np.where(y > 0.19, 0.034 - 0.012 * step(0.19, 0.225, y), L); L = L * (1 - hd) + 0.0115 * hd; near = np.linalg.norm(V - A(G_BILL), axis=1); L = np.where(y > 0.262, np.minimum(L, 0.0045 + 0.16 * near), L)
    ruff = bump(y - 0.226 - 0.25 * (z + 0.1), 0, 0.0125) * step(0.4, 0.85, np.abs(N[:, 0])) * (z < -0.065) > 0.35; L = np.where(ruff, 0.023, L); crest = (y > 0.304) & (z > -0.142); L = np.where(crest, 0.0115, L); e = far(m, A(G_EYE)); L = np.where(z < G_EYE[2] + 0.004, np.minimum(L, 0.0052 + 0.8 * np.maximum(0, e - 0.0075)), L)
    below = (N[:, 1] < 0.05) | ((z < -0.06) & (N[:, 1] < 0.4)); flank = below & (np.abs(N[:, 0]) > 0.45) & (y < 0.19); cell = np.where(flank, np.where(R < 0.55, P0['banded'], P0['down']), np.where(below, np.where(R < 0.13, P0['banded'], P0['down']), np.where(R < 0.62, P0['barred'], np.where(R < 0.8, P0['streaked'], P0['down'])))); cell = np.where(y > 0.215, np.where((R < 0.7) & (N[:, 2] > -0.75), P0['barred'], P0['down']), cell); cell = np.where(ruff, P0['down'], cell)
    D = np.tile(A([0, -0.35, 1.0]), (len(V), 1)); D = np.where((z < -0.06)[:, None] & (y < 0.262)[:, None], A([0, -1.0, 0.35]), D); D = np.where((y > 0.255)[:, None], from_bill(V, G_BILL, [0, -0.25, 0.55]), D); D = np.where(crest[:, None], A([0, 0.1, 1.0]), D); D = np.where(((y > 0.262) & ~crest)[:, None], parted(D, V, G_EYE, e, 0.017), D); leg = y < 0.088; D = np.where(leg[:, None], A([0, -1.0, 0.1]), D); cell = np.where(leg, P0['down'], cell); L = np.where(leg, 0.017, L)
    from scipy.spatial import cKDTree
    barred = cKDTree(A([q[:3] for q in G_BARS if q[1] < 0.3])).query(V)[0] < 0.0125; return L, D, cell, ~(barred & (y > 0.088) & (y < 0.212)) & ~((near < 0.0074) | (far(m, A(G_EYE) + A([0, 0, -0.0012])) < 0.0069))
G_WING = ((0.0695, 0.160, 0.034), (0.018, 0.049, 0.112), -0.17); grouse_wing = close_wing(*G_WING, 6.0, 0.2, 0.014)
def col_grouse_wing(p, n): s = 0.5 + 0.5 * smooth_noise(p, 34, 3); t = smooth_noise(p, 95, 2); c = np.tile(rgb('#7c7166'), (len(p), 1)); c = lay(c, '#4f453b', step(0.45, 0.8, s) * 0.6); c = lay(c, '#a39583', step(0.42, 0.15, s) * 0.55); return lay(c, '#33271d', step(0.3, 0.8, t) * step(0.03, -0.02, p[:, 2]) * 0.4)

# ---- The jay: a Canada jay, soft and round, grey over pale, with a dark cap at the back of a white head.
J_LOOK, J_BILL = (0.92, 0.08, -0.38), (0, 0.1428, -0.1095)
def jay_head(p):
    m = mirror(p); h = ball(p, A([0, 0.1455, -0.0748]), [0.0292, 0.0285, 0.0325]); h = smin(h, ball(p, A([0, 0.1425, -0.0975]), [0.0125, 0.0118, 0.0145]), 0.015); h = smin(h, ball(p, A([0, 0.1545, -0.0885]), [0.0195, 0.0155, 0.0132]), 0.012); h = smin(h, ball(m, A([0.0125, 0.1365, -0.0785]), [0.0155, 0.0152, 0.019]), 0.011); return smin(h, limb(m, A([0.0155, 0.1555, -0.0945]), A([0.0205, 0.1575, -0.077]), 0.0042, 0.004), 0.008)
J_TRUNK = Loft([(0, 0.077, 0.112, 0.018, 0.016, 0.0165), (0, 0.081, 0.062, 0.039, 0.036, 0.0385), (0, 0.0905, 0.008, 0.0505, 0.048, 0.052), (0, 0.109, -0.037, 0.0455, 0.044, 0.05), (0, 0.13, -0.061, 0.034, 0.033, 0.0365)])
def jay_trunk(p): return J_TRUNK(p)
J_AT = sat(lambda p: smin(jay_trunk(p), jay_head(p), 0.02), (0.005, 0.1478, -0.082), J_LOOK, 0.0040, 0.0015); J_EYE = tuple(A(J_AT) + 0.0040 * A(J_LOOK) / np.linalg.norm(J_LOOK))
def jay_(p):
    """A ball of down with a tail: the breast as far forward as the face, no neck to be seen, the belly low between the legs."""
    d = smin(jay_trunk(p), rimmed(jay_head(p), mirror(p), J_AT, 0.0040, J_LOOK), 0.02); d = rimmed(d, mirror(p), J_AT, 0.0040, J_LOOK); d = smin(d, limb(mirror(p), A([0.018, 0.06, 0.012]), A([0.017, 0.037, 0.012]), 0.0135, 0.0042), 0.012); return d + 0.0009 * smooth_noise(p, 50, 2)
unit_ = lambda v: v / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None]
def col_jay(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); w = 0.0035 * smooth_noise(p, 60, 2) + 0.0035 * noise(p * A([1, 1, 0.45]), 190, 3); c = np.tile(rgb('#6f6d6c'), (len(p), 1)); hd = step(-0.03, -0.055, z + w) * step(0.112, 0.128, y + w)
    c = lay(c, '#b2aca5', step(0.55, -0.25, n[:, 1] + 24 * w)); c = lay(c, '#ebe7e0', step(0.0, -0.75, n[:, 1] + 14 * w) * step(-0.045, 0.01, z) * 0.95)                                   # warm grey below, paler under the tail
    lie = unit_(feathers_of_jay(p, n)[1]); wisp = lambda f, l, seed: (lambda k: k / k.std())(sum(noise(p + lie * l * i, f, seed) for i in range(-5, 6))); s1, s2 = wisp(420, 0.0026, 4), wisp(700, 0.0019, 8); low = step(0.5, -0.1, n[:, 1] + 10 * w)   # the down lies in wisps, pale ones over grey
    c = lay(c, '#827c76', low * step(0.4, 1.7, s1) * step(0.03, -0.02, z) * step(-0.95, -0.6, n[:, 1]) * 0.55); c = lay(c, '#dad5cd', low * step(0.3, 1.6, s2) * 0.5); c = lay(c, '#f0ede7', bump(np.linalg.norm((m - A([0.019, 0.052, 0.012])) / [1, 1.3, 1], axis=1), 0.0, 0.017) * step(0.07, 0.052, y) * 0.9)       # and the thighs are pale
    c = lay(c, '#eeeae3', step(-0.02, -0.042, z + 0.3 * (y - 0.13) + 1.5 * w) * step(0.104, 0.130, y + 0.1 * (z + 0.07) + 1.6 * w))                                                         # throat, cheeks, and a collar that goes right round
    cap = step(-0.105, -0.095, z - 0.55 * (y - 0.16) + 1.4 * w) * step(0.1375, 0.1455, y + 0.12 * (z + 0.082) + 0.9 * w) * step(-0.039, -0.049, z - 0.5 * (y - 0.15) + 1.5 * w); c = lay(c, '#2b2b2e', cap * 0.95); c = lay(c, '#3a393b', bump(y - 0.1465 + 0.2 * (z + 0.08), 0, 0.005) * step(-0.086, -0.078, z) * step(-0.05, -0.064, z) * step(0.014, 0.022, m[:, 0]) * 0.85)
    c = lay(c, '#c9bfae', bump(np.linalg.norm(p - A(J_BILL) - A([0, 0.006, 0]), axis=1), 0.008, 0.007) * hd * 0.5); c = lay(c, '#4b4844', bump(y - 0.1455 - 0.1 * (z + 0.095), 0, 0.0022) * step(-0.089, -0.093, z) * hd * 0.45)                 # buff round the nostrils, a dusky line from there to the eye
    e = far(m, J_EYE); return lay(c, '#0f0d0d', step(0.0062, 0.0050, e) * 0.94)
def feathers_of_jay(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); hd = step(-0.03, -0.056, z) * step(0.112, 0.13, y); near = np.linalg.norm(V - A(J_BILL), axis=1); L = 0.030 * (1 - hd) + 0.0145 * hd; L = np.where(hd > 0.7, np.minimum(L, 0.0045 + 0.2 * near), L); e = far(m, A(J_EYE)); L = np.where(z < J_EYE[2] + 0.004, np.minimum(L, 0.0048 + 0.8 * np.maximum(0, e - 0.0059)), L)
    D = np.tile(A([0, -0.25, 1.0]), (len(V), 1)); D = np.where(((z < -0.02) & (y < 0.128))[:, None], A([0, -1.0, 0.75]), D); D = np.where(((hd > 0.6) & (y > 0.118))[:, None], from_bill(V, J_BILL, [0, -0.2, 0.55]), D); leg = y < 0.046; L = np.where(leg & (np.abs(z - 0.012) < 0.016), 0.012, L); D = np.where((leg & (np.abs(z - 0.012) < 0.012))[:, None], A([0, -1.0, 0]), D)
    D = parted(D, V, J_EYE, e, 0.0165); return L, D, np.full(len(V), P0['down']), ~((near < 0.0048) | (far(m, A(J_EYE) + A([0, 0, -0.0004])) < 0.0056) | (y < 0.034))
J_WING = ((0.0405, 0.1035, 0.035), (0.0115, 0.0265, 0.071), -0.2); jay_wing = close_wing(*J_WING, 9.0, 0.2, 0.012)
# ---- The loon: in its summer black and white, low in the water, checked on the back, with a dagger of a bill.
L_LOOK = (0.9, 0.1, -0.42)
def loon_head(p):
    """A flat crown, a forehead that drops steeply to the bill, and full cheeks on a thick neck."""
    m = mirror(p); h = sweep(p, [(-0.262, 0.28, 0.034, 0.033), (-0.292, 0.2895, 0.0368, 0.0365), (-0.32, 0.291, 0.035, 0.0355), (-0.342, 0.287, 0.0285, 0.0295), (-0.356, 0.283, 0.0205, 0.0205)], 40)
    h = smin(h, ball(p, A([0, 0.3065, -0.3285]), [0.0195, 0.0165, 0.0185]), 0.012); return smin(h, ball(m, A([0.0155, 0.277, -0.318]), [0.0185, 0.02, 0.029]), 0.012)
L_AT = sat(loon_head, (0.008, 0.2965, -0.33), L_LOOK, 0.0066, 0.0016); L_EYE = tuple(A(L_AT) + 0.0066 * A(L_LOOK) / np.linalg.norm(L_LOOK))
def loon_(p):
    d = sweep(p, [(0.38, 0.052, 0.036, 0.026), (0.27, 0.042, 0.097, 0.068), (0.08, 0.03, 0.138, 0.107), (-0.07, 0.027, 0.129, 0.107), (-0.15, 0.035, 0.103, 0.094), (-0.205, 0.054, 0.077, 0.069), (-0.243, 0.077, 0.052, 0.047)], 60)
    d = smin(d, sweep(p, [(-0.15, 0.062, 0.074, 0.076), (-0.213, 0.108, 0.057, 0.064), (-0.252, 0.165, 0.0455, 0.051), (-0.274, 0.228, 0.0405, 0.0435), (-0.28, 0.262, 0.0375, 0.039)], 60), 0.055); return smin(d, rimmed(loon_head(p), mirror(p), L_AT, 0.0066, L_LOOK), 0.018)
def dagger(p):
    """The bill, straight along the top, the lower half turning up to the point; and with it the pupils, as black as it is."""
    a, b_ = A([0, 0.2835, -0.35]), A([0, 0.2775, -0.449]); ax = b_ - a; l = np.linalg.norm(ax); ax = ax / l; up = np.cross(ax, [1.0, 0, 0]); up *= np.sign(up[1]); o = p - a; s = o @ ax; t = np.clip(s / l, 0, 1); v = o @ up; w = 0.0108; e = 0.0007
    kx = w * (1 - t) ** 0.85 + e; h = np.where(v > 0, 0.0128 * (1 - t ** 1.5), 0.0098 * (1 - t ** 1.8)) + e; d = (np.sqrt((o[:, 0] / kx) ** 2 + (v / h) ** 2) - 1) * np.minimum(kx, h); d = smax(d, np.abs(s - l / 2) - l / 2, 0.001)
    d = d + 0.0013 * bump(v, -0.0008, 0.0009) * (t < 0.92); d = smax(d, -ball(np.stack([np.abs(o[:, 0]), v, s], 1), A([0.0078, 0.0045, 0.029]), A([0.0022, 0.0013, 0.006])), 0.0005)
    k = A(L_LOOK) / np.linalg.norm(L_LOOK); q = mirror(p) - A(L_AT); along = q @ k; return np.minimum(d, np.maximum(np.maximum(np.linalg.norm(q, axis=1) - 0.00705, 0.004 - along), np.linalg.norm(q - along[:, None] * k, axis=1) - 0.0029))
def water_line(z): return 0.004 + 0.114 * step(-0.1, -0.225, z)
def col_loon(p, n):
    y, z = p[:, 1], p[:, 2]; m = mirror(p); c = np.tile(rgb('#14181a'), (len(p), 1)); line = water_line(z); ang = np.arctan2(p[:, 0], -(z + 0.25 - 0.12 * (y - 0.18))); a = np.abs(ang)
    white = step(line + 0.003, line - 0.002, y + 0.0025 * noise(p, 40)) * step(0.3, 0.29, z); c = lay(c, '#cfd2d0', white); neck = step(-0.19, -0.205, z) * step(0.112, 0.122, y); c = lay(c, '#0f1716', neck)
    side = step(0.55, 0.75, a) * step(2.65, 2.4, a); c = lay(c, '#17191a', step(line - 0.1, line - 0.05, y) * white * step(-0.1, -0.16, z) * step(-0.05, 0.4, np.sin(ang * 52 + 0.5 * noise(p, 14))) * side * 0.95)      # fine black lines run down from the neck into the white
    mid = 0.186 - 0.01 * (a - 1.5); c = lay(c, '#d6d9d7', neck * step(0.0195, 0.0165, np.abs(y - mid)) * step(-0.1, 0.3, np.sin(ang * 34)) * step(0.42, 0.5, a) * step(2.72, 2.64, a))                       # the necklace
    c = lay(c, '#d6d9d7', neck * step(0.0064, 0.0044, np.abs(y - 0.236)) * step(-0.05, 0.35, np.sin(ang * 30 + 1.57)) * step(0.86, 0.78, a)); sheen = neck * step(-0.3, 0.6, n[:, 1] + 0.5 * smooth_noise(p, 26, 2)); c = lay(c, '#0c2a22', sheen * step(0.2, 0.25, y) * 0.75); c = lay(c, '#1c1a30', neck * step(0.262, 0.276, y) * step(-0.31, -0.33, z) * 0.45)      # green on the crown and nape, a little violet by the bill
    fl = step(line + 0.004, line + 0.008, y) * step(line + 0.05, line + 0.042, y) * step(-0.17, -0.14, z) * step(0.3, 0.27, z); c = lay(c, '#c4c8c6', fl * step(0.5, 0.75, np.sin(z * 480) * np.sin((y - line) * 480 + 0.4)))
    return lay(c, '#060808', step(0.0088, 0.0068, far(m, L_EYE)) * 0.9)
L_WING = ((0.09, 0.066, 0.08), (0.05, 0.06, 0.25), -0.04); loon_wing = beasts.folded(*L_WING, 0)
def checks():
    """The back: single feathers, each with its two white spots, in rows straight across from the shoulders to the rump; largest over the shoulder blades, and smaller and closer toward the neck, the rump and the water."""
    c, r, _ = L_WING; body, wing = [], []; one = lambda x, y, z, k, dy: (x, y, z, 0.031 * (0.35 + 0.65 * k), 0.0275 * k, P0['spotted'], 0.0, dy, 1.0, 1.0, 0)
    z = -0.135
    while z < 0.235: k = np.clip(min(0.5 + 3.6 * (z + 0.135), 0.5 + 3.4 * (0.235 - z)), 0.5, 1); n = 3 if k > 0.72 else 4; body += [one(sd * (i + 0.5) * 0.079 / n, 0.14, z, k * 2.86 / n, -0.06) for i in range(n) for sd in (-1, 1)]; z += 0.0068 + 0.0092 * k
    s = -0.88
    while s < 0.76:
        g = np.sqrt(1 - s * s); long = max(0, s); e = min(1, 0.55 + 1.1 * (s + 0.88), 0.55 + 0.9 * (0.76 - s)); f = -26.0
        while f < 100: k = max(0.42, e * (0.5 + 0.5 * step(0, 55, f)) * max(0.6, g)); wing += [one(sd * (c[0] + r[0] * (np.cos(np.radians(f)) * g - 0.7 * long)), c[1] + r[1] * np.sin(np.radians(f)) * g / (1 + 0.9 * long) - 0.04 * s * r[2], c[2] + s * r[2], k, -0.1 - 0.12 * long) for sd in (-1, 1)]; f += 28 * k / max(0.62, g)
        s += (0.0068 + 0.0092 * e) / r[2]
    return dict(body=body, folded=wing)
def feathers_of_loon(V, N):
    y, z = V[:, 1], V[:, 2]; L = np.where(z > 0.335, 0.036, np.where((z > 0.22) | (z < -0.1), 0.024, 0.026)); dots = ((z > 0.22) & (z < 0.335) | (z < -0.1)) & (y > water_line(z) + 0.04); checked = (z > -0.12) & (z < 0.225) & (np.abs(V[:, 0]) < 0.085) & (N[:, 1] > 0.3)
    return L, np.tile(A([0, -0.1, 1.0]), (len(V), 1)), np.where(dots, P0['spotted'], P0['plain']), (z > -0.165) & (y > np.where((z > -0.12) & (z < 0.24), 0.1, water_line(z) + 0.036)) & ~checked
def loon_flight(V, N):
    c, r, t = L_WING; s = (V[:, 2] - c[2]) / r[2]; return np.where(s > 0.4, 0.062, np.where(s < -0.7, 0.022, 0.03)), np.tile(A([0, -0.1, 1.0]), (len(V), 1)), np.where(s > 0.4, P0['flight'], P0['plain']), (s > 0.68) & (V[:, 1] > c[1] - r[1] * 0.3)

# ---- The raven: only ever seen on the wing, so it's made as it flies: a heavy bill, a shaggy throat, its feet drawn up and its tail a wedge.
R_LOOK, R_BILL = (0.93, 0.12, -0.34), (0, 0.0275, -0.279)
def raven_head(p):
    m = mirror(p); h = ball(p, A([0, 0.031, -0.232]), [0.0335, 0.0325, 0.043]); h = smin(h, ball(p, A([0, 0.0275, -0.262]), [0.0205, 0.0205, 0.0255]), 0.018); h = smin(h, ball(m, A([0.014, 0.02, -0.238]), [0.0185, 0.018, 0.027]), 0.012)
    return smin(h, limb(m, A([0.0155, 0.0445, -0.263]), A([0.0225, 0.0475, -0.238]), 0.0048, 0.0045), 0.008)
R_AT = sat(raven_head, (0.006, 0.0365, -0.2525), R_LOOK, 0.0058, 0.0018); R_EYE = tuple(A(R_AT) + 0.0058 * A(R_LOOK) / np.linalg.norm(R_LOOK))
def raven_(p):
    d = sweep(p, [(0.215, 0.0, 0.032, 0.02), (0.1, 0.0, 0.06, 0.052), (-0.03, -0.004, 0.076, 0.072), (-0.12, 0.004, 0.06, 0.057), (-0.175, 0.019, 0.041, 0.042), (-0.215, 0.028, 0.036, 0.037)], 48); d = smin(d, rimmed(raven_head(p), mirror(p), R_AT, 0.0058, R_LOOK), 0.018)
    d = smin(d, ball(p, A([0, -0.011, -0.2]), [0.031, 0.032, 0.05]), 0.022); d = smin(d, ball(mirror(p), A([0.05, 0.018, -0.07]), [0.03, 0.022, 0.075]), 0.02); return d + 0.0011 * smooth_noise(p, 42, 2)
def col_raven(p, n):
    z = p[:, 2]; m = mirror(p); s = smooth_noise(p, 30, 3); c = np.tile(rgb('#22242a'), (len(p), 1)); c = lay(c, '#2a2c33', step(0.0, 0.8, n[:, 1] + 0.3 * s) * 0.8); c = lay(c, '#1a1b20', step(0.0, -0.7, n[:, 1]) * 0.7); c = lay(c, '#2b2b33', step(0.2, 0.8, s) * step(-0.12, -0.16, z) * 0.5)
    beard = step(0.012, -0.012, p[:, 1]) * step(-0.135, -0.155, z); c = lay(c, '#4b4854', beard * step(-0.1, 0.9, smooth_noise(p, 95, 2)) * 0.75)      # the hackles of its throat, some of them silvery
    e = far(m, R_EYE); c = lay(c, '#0e0e11', step(0.0088, 0.0066, e) * 0.9); return lay(c, '#131318', bump(np.linalg.norm(p - A(R_BILL), axis=1), 0.012, 0.01) * 0.6)
def feathers_of_raven(V, N):
    y, z = V[:, 1], V[:, 2]; m = mirror(V); R = np.random.default_rng(9).random(len(V)); hd = step(-0.165, -0.215, z); near = np.linalg.norm(V - A(R_BILL), axis=1); L = 0.042 * (1 - hd) + 0.0165 * hd; L = np.where(z > 0.12, 0.05, L); L = np.where(hd > 0.6, np.minimum(L, 0.005 + 0.19 * near), L)
    throat = (N[:, 1] < 0.1) & (y < 0.02) & (z < -0.135) & (z > -0.246); L = np.where(throat, 0.03, L); D = np.tile(A([0, 0, 1.0]), (len(V), 1)); D = np.where((hd > 0.5)[:, None], from_bill(V, R_BILL, [0, -0.1, 0.55]), D); D = np.where(throat[:, None], A([0, -0.62, 1.0]), D)
    return L, D, np.where(throat, P0['streaked'], np.where((N[:, 1] > 0.1) & (R < 0.6) & (hd < 0.5), P0['plain'], P0['down'])), ~((near < 0.0125) | (far(m, A(R_EYE) + A([0, 0, -0.0016])) < 0.0104) | ((N[:, 2] > 0.7) & (z > 0.18)))
def raven_feet(p):
    """Drawn up under the tail, the toes closed."""
    m = mirror(p); d = limb(m, A([0.021, -0.046, 0.075]), A([0.02, -0.041, 0.145]), 0.009, 0.0045); d = smin(d, ball(m, A([0.02, -0.0405, 0.158]), [0.0075, 0.0068, 0.0165]), 0.004); return smin(d, limb(m, A([0.02, -0.044, 0.166]), A([0.02, -0.0375, 0.18]), 0.0035, 0.0012), 0.002)

def grey(h, spread_, f): return lambda p, n: lay(np.tile(rgb(h), (len(p), 1)), spread_, step(0.45, 0.75, 0.5 + 0.5 * smooth_noise(p, f, 3)) * 0.7)
def back(l0, l1, z0, z1, small, long, down=-0.12):
    """A folded wing's rows: short at the shoulder, longest at the tips."""
    def f(V, N): t = np.clip((V[:, 2] - z0) / (z1 - z0), 0, 1); return l0 + (l1 - l0) * t ** 1.3, np.tile(A([0, down, 1.0]), (len(V), 1)), np.where(t < 0.36, P0[small], P0[long]), np.ones(len(V), bool)
    return f
def down_wing(V, N): t = np.clip((0.42 - V[:, 1]) / 0.34, 0, 1); return 0.042 + 0.058 * t, np.tile(A([0, -1.0, 0.24]), (len(V), 1)), np.where(t < 0.3, P0['barred'], P0['flight_barred']), np.ones(len(V), bool)
# parts: name, solid, box, how fine, colour, triangles, how far the bake looks, joint. plumage: per part, its feathers, how many tries, width for length, how far apart for their length.
BIRDS = dict(
    owl=owl_form.make(toe3, bill),
    grouse=dict(open='flight_barred', lining=True, taper=0.6, broad=1.45, pale=2.0, edge=2.0, wingtip=1.15, wing=dict(secondaries=12, primaries=10, flight=['#4a443d', '#565048'], covert=['#6d655b', '#7b7267'], arm=['#7d7468', '#665e54'], tip='#8f887c'), scale=0.24, curl=1.5, even=(0.86, 1.0), vary=0.09, under=0.8, drawn=(30, 9), set=dict(body=G_BARS), most=dict(body=1690, folded=380), rows=dict(folded=rows_laid(*G_WING, 'flight_barred', 'barred', (1.3, 1.15))), tail=((0, 0.128, 0.115), 13, 0.142, 0.038, (0, -0.13, 1.0), 'banded', '#857868', 0.034), plumage=dict(body=(feathers_of_grouse, 0.7, 0.33), folded=(lesser(*G_WING, 0.026, ('barred', 'streaked'), 0.7, 0.3), 0.62, 0.3)), parts=[
        ('body', grouse_, ((-0.1, 0.03, -0.19), (0.1, 0.335, 0.19)), 0.002, col_grouse, 3090, 0.006), ('folded', grouse_wing, ((-0.12, 0.05, -0.12), (0.12, 0.23, 0.2)), 0.0022, col_grouse_wing, 520, 0.014), ('feet', perching(0.034, 0.062, 0.012, 0.0048, 0.036), ((-0.08, -0.006, -0.05), (0.08, 0.085, 0.06)), 0.0009, scaled('#75685a', '#4a4037', 0.0048), 560, 0.003, 'body'),
        ('beak', nib((0, 0.283, -0.167), (0, 0.2765, -0.1905), 0.0064, 0.0064, 0.0042, 0.14), ((-0.018, 0.255, -0.205), (0.018, 0.3, -0.155)), 0.0005, horn('#2c2621', '#5a4e42', -0.18, -0.19), 220, 0.002, 'head'), ('eye', eyes(G_AT, 0.0056), spots(A([0, G_AT[1], G_AT[2]]), G_AT[0] + 0.0072, 0.007, 0.007), 0.0005, '#0a0706', 160, 0.001, 'head')]),
    jay=dict(open='flight', lining=True, taper=0.7, broad=1.5, pale=2.0, edge=2.0, wingtip=1.5, wing=dict(secondaries=9, primaries=10, flight=['#4d5056', '#575a60'], covert=['#63666b', '#6d7075'], arm=['#777a7e', '#6b6e72']), scale=0.13, curl=1.45, even=(0.88, 1.0), vary=0.1, under=0.85, most=dict(body=1420, folded=300), rows=dict(folded=rows_laid(*J_WING)), tail=((0, 0.077, 0.085), 9, 0.135, 0.017, (0, -0.16, 1.0), 'flight', '#5d5f65', 0.03), tailtip=1.45, plumage=dict(body=(feathers_of_jay, 0.74, 0.33), folded=(lesser(*J_WING, 0.017, ('down', 'down'), 0.2, 0.3), 0.62, 0.3)), parts=[
        ('body', jay_, ((-0.055, 0.025, -0.13), (0.055, 0.19, 0.14)), 0.0011, col_jay, 2100, 0.004), ('folded', jay_wing, ((-0.06, 0.03, -0.07), (0.06, 0.15, 0.14)), 0.0013, grey('#615f5e', '#504f51', 40), 420, 0.004), ('feet', perching(0.017, 0.052, 0.008, 0.0021, 0.021), ((-0.045, -0.004, -0.035), (0.045, 0.075, 0.045)), 0.0005, scaled('#26272a', '#121315', 0.0021), 420, 0.0015, 'body'),
        ('beak', nib((0, 0.1438, -0.1035), (0, 0.1408, -0.1295), 0.0044, 0.0048, 0.0035, 0.05), ((-0.015, 0.125, -0.15), (0.015, 0.16, -0.095)), 0.0004, '#1a1b1d', 180, 0.0015, 'head'), ('eye', eyes(J_AT, 0.0040), spots(A([0, J_AT[1], J_AT[2]]), J_AT[0] + 0.0062, 0.006, 0.006), 0.0004, '#070505', 140, 0.001, 'head')]),
    raven=dict(open='flight', lining=True, taper=0.42, broad=2.4, pale=1.45, scale=0.28, curl=1.9, even=(0.8, 1.06), vary=0.09, under=0.6, wedge=0.34, skull=(-0.165, -0.205), most=dict(body=760), wing=dict(flight=['#101012', '#131315'], covert=['#141417', '#111113'], arm=['#17171b', '#131316']), tail=((0, 0.002, 0.165), 11, 0.2, 0.07, (0, -0.01, 1.0), 'flight', '#1c1d22', 0.046), plumage=dict(body=(feathers_of_raven, 0.74, 0.33)), parts=[
        ('body', raven_, ((-0.1, -0.09, -0.31), (0.1, 0.09, 0.25)), 0.002, col_raven, 1700, 0.006), ('feet', raven_feet, ((-0.04, -0.065, 0.05), (0.04, -0.02, 0.19)), 0.0011, '#17171a', 160, 0.002, 'body'),
        ('beak', nib((0, 0.0285, -0.262), (0, 0.0185, -0.349), 0.0145, 0.0205, 0.014, 0.11), ((-0.03, -0.01, -0.37), (0.03, 0.055, -0.25)), 0.0008, horn('#13161c', '#20242c', -0.29, -0.33), 260, 0.0025, 'head'), ('eye', eyes(R_AT, 0.0058), spots(A([0, R_AT[1], R_AT[2]]), R_AT[0] + 0.0076, 0.0074, 0.0074), 0.0005, '#0b0807', 140, 0.001, 'head')]),
    loon=dict(open='flight', scale=0.4, curl=1.5, even=(0.92, 1.0), vary=0.06, drawn=(42, 17), set=checks(), fine={0: [(-0.17, 1), (-0.06, 1), (-0.048, 2), (0.048, 2), (0.06, 1), (0.17, 1)], 1: [(-0.11, 1), (0.08, 1), (0.1, 1.8), (0.33, 1.8), (0.35, 1)], 2: [(-0.4, 2), (-0.21, 2), (-0.19, 1), (0.43, 1)]}, tail=((0, 0.058, 0.32), 5, 0.1, 0.035, (0, -0.03, 1.0), 'plain', '#101416', 0.03), plumage=dict(body=(feathers_of_loon, 0.75, 0.38), folded=(loon_flight, 0.5, 0.34)), parts=[
        ('body', loon_, ((-0.17, -0.11, -0.4), (0.17, 0.35, 0.43)), 0.0034, col_loon, 5560, 0.008), ('folded', loon_wing, ((-0.18, -0.03, -0.2), (0.18, 0.15, 0.4)), 0.003, grey('#101416', '#171d20', 20), 900, 0.015),
        ('beak', dagger, ((-0.045, 0.255, -0.47), (0.045, 0.31, -0.315)), 0.0007, '#14181b', 300, 0.002, 'head'), ('eye', eyes(L_AT, 0.0066), spots(A([0, L_AT[1], L_AT[2]]), L_AT[0] + 0.0085, 0.009, 0.009), 0.0006, '#9c1216', 180, 0.0015, 'head')]))

# ---- The eagle has its own file, made with these tools.
import eagle_form; BIRDS['eagle'] = eagle_form.EAGLE
