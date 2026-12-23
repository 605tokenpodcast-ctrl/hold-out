"""A moose and a deer that have been eaten from: the animal's own solid, opened on the side that lies uppermost (+x), down to
the ribs (`cut`) or to the bones (`bare`). They're built standing, on the joints, and laid down for good by lay.py."""
from sculpt import *
from beasts import *
import beasts, beast_forms, moose_form as mf
from beast_forms import ml, DF, DHN
# yc: the middle of the trunk; k: its size beside the moose's; legs: hip, stifle, hock and elbow, for the bones
KIND = dict(moose=dict(body=mf.body, yc=1.42, k=1.0, front=mf.MF, hind=mf.MHN, col=mf.col_body), deer=dict(body=beast_forms.deer, yc=0.865, k=0.6, front=DF, hind=DHN, col=beast_forms.col_deer))

class Kill:
    def __init__(s, of, bare):
        s.__dict__.update(KIND[of]); s.bare = bare; k = s.k; s.ribs = []; s.back = []
        c = lambda z: A([0, s.yc + 0.06 * k * step(0.0, -0.5, z), z * k])
        def out(z, a, depth):
            """The place under the hide `depth` in, going from the trunk's middle at z toward the angle a (0 up, pi/2 the +x side)."""
            o = c(z); d = A([np.sin(a), np.cos(a), 0]); r = np.linspace(0.02, 0.62, 121) * k; b = s.body(o + d * r[:, None]); i = np.argmax(b > -depth * k); return o + d * r[i]
        for z in np.linspace(-0.5, 0.36, 11):
            for sd in (1, -1):
                far = 2.55 if z < 0.05 else 2.55 - 1.5 * (z - 0.05) / 0.31                                  # the last ones are short
                if bare and sd > 0 and int(round((z + 0.5) / 0.086)) in (3, 8): far *= 0.45                    # some are broken off
                q = [out(z + 0.12 * np.sin(a * 0.9), sd * a, 0.05) for a in np.linspace(0.22, far, 9)]; s.ribs.append(q)
        s.back = [out(z, 0, 0.115) for z in np.linspace(-0.62, 0.78, 21)]
    def region(s, p):
        """How deep it's been eaten at a place, in the moose's metres: 0 where the hide is whole."""
        q = (p - [0, s.yc, 0]) / s.k; x, y, z = q.T; n = 0.075 * smooth_noise(q, 6, 2) + 0.035 * noise(q, 17) + 0.022 * noise(q, 41); up = step(-0.02, 0.1, x + 0.4 * n * step(-0.6, -0.4, y))
        side = np.hypot((z - 0.02) / 0.52, (y + 0.05) / 0.3) + n * 1.6; e = 0.075 * step(1.05, 0.9, side)
        ham = np.hypot((z - 0.62) / 0.3, (y - 0.0) / 0.34) + n * 1.6; e = np.maximum(e, (0.17 if s.bare else 0.06) * step(1.05, 0.72, ham))
        if s.bare:
            wide = np.maximum(step(-0.86, -0.7, z + n) * step(1.02, 0.88, z + n), 0) * step(-0.62, -0.5, y + n); e = np.maximum(e, 0.13 * wide); arm = step(-0.8, -0.72, z) * step(-0.2, -0.3, z) * step(0.25, 0.1, y); e = np.maximum(e, 0.4 * arm)
        return e * up
    def cavity(s, p):
        q = (p - [0, s.yc, 0]) / s.k; z = q[:, 2]; b = s.body(p) / s.k
        return smax(smax(b + 0.075, np.abs(z - 0.0) - 0.5, 0.05), -q[:, 0] - 0.16, 0.06) * s.k
    def web(s, p, b):
        """Rags of meat still hanging between the ribs, more of them the less it's been eaten."""
        q = (p - [0, s.yc, 0]) / s.k; k = s.k; t = smooth_noise(q * [1, 1, 1.6] + 1.7, 9, 3); sheet = np.abs(b + 0.052 * k) - 0.0075 * k
        return np.maximum(np.maximum(sheet, ((-0.05 if not s.bare else 0.3) - t) * 0.12 * k), np.maximum(np.abs(q[:, 2] + 0.07) - 0.46, -q[:, 0]) * k)
    def bones(s, p):
        k = s.k; d = np.full(len(p), 9.0)
        for q in s.ribs:
            for i, (a, b) in enumerate(zip(q, q[1:])): d = np.minimum(d, limb(p, a, b, (0.0185 - 0.0008 * i) * k, (0.0177 - 0.0008 * i) * k))
        for i, (a, b) in enumerate(zip(s.back, s.back[1:])):
            m = (a + b) / 2; d = np.minimum(d, limb(p, a, b, 0.03 * k, 0.03 * k)); d = smin(d, ball(p, m, A([0.046, 0.04, 0.026]) * k), 0.01 * k); d = smin(d, limb(p, m, m + A([0, (0.12 if i < 8 else 0.07), 0.03]) * k, 0.014 * k, 0.009 * k), 0.008 * k); d = smin(d, limb(np.abs(p * [1, 0, 0]) + p * [0, 1, 1], m, m + A([0.075, 0.0, 0.01]) * k, 0.013 * k, 0.008 * k), 0.008 * k)
        if s.bare:
            h = [A(j[:3]) for j in s.hind]; hip = h[0] * [0.75, 1, 1]
            leg = smin(limb(p, hip, h[1], 0.03 * k, 0.026 * k), ball(p, hip, A([0.045, 0.045, 0.045]) * k), 0.02 * k); leg = smin(leg, ball(p, h[1], A([0.044, 0.05, 0.05]) * k), 0.02 * k); leg = smin(leg, limb(p, h[1], h[2], 0.03 * k, 0.02 * k), 0.015 * k)
            pel = smin(limb(p, s.back[-3] + A([0.03, -0.01, -0.05]) * k, A([0.13 * k, s.yc + 0.14 * k, 0.4 * k]), 0.03 * k, 0.038 * k), limb(p, s.back[-3] + A([0.05, -0.02, 0]) * k, hip + A([0, 0, 0.14]) * k, 0.03 * k, 0.026 * k), 0.03 * k)
            d = np.minimum(d, smin(leg, pel, 0.01 * k))
        return d + 0.0015 * k * noise(p, 45 / k)
    def solid(s, p):
        b = s.body(p); e = s.region(p) * s.k; q = (p - [0, s.yc, 0]) / s.k
        meat = b + e + (0.012 * noise(p / s.k, 26) + 0.012 * smooth_noise(p / s.k, 11, 2)) * s.k * step(0.0, 0.05, e / s.k)
        lip = step(0.0, 0.004, e / s.k) * step(0.034, 0.012, e / s.k); meat = meat - lip * (0.007 + 0.016 * np.clip(noise(q, 23) + 0.3, 0, 1)) * s.k      # the torn hide curls up, more here and less there
        d = smax(meat, -s.cavity(p), 0.012 * s.k)
        if len(s.ribs): d = np.where(e > 0.002 * s.k, smin(d, s.web(p, b), 0.008 * s.k), d)
        inside = step(0.0, 0.03, e / s.k) + (s.cavity(p) < 0.02 * s.k)                                          # only where they'd show
        return np.where(inside > 0.02, smin(d, s.bones(p), 0.006 * s.k), d)
    def colour(s, p, n):
        k = s.k; deep = -s.body(p) / k; c = s.col(p, n); q = (p - [0, s.yc, 0]) / k; f = 0.5 + 0.5 * noise(q, 30); g = 0.5 + 0.5 * smooth_noise(q, 9, 3); raw = step(0.006, 0.013, deep) * (s.region(p) > 0.002)
        in_ = step(0.02, -0.02, s.cavity(p) / k - 0.012); raw = np.maximum(raw, in_)
        m = np.tile(rgb('#3a1713'), (len(p), 1)); m = lay(m, '#4d251f', g * 0.7); m = lay(m, '#220d0b', step(0.5, 0.85, f) * 0.7); fibre = 0.5 + 0.5 * np.sin((q[:, 1] * 0.5 + q[:, 2]) * 260 + 5 * noise(q, 8)); m = lay(m, '#6e3a30', fibre * step(0.5, 0.8, g) * 0.35)
        m = lay(m, '#86695a', step(0.64, 0.8, 0.5 + 0.5 * smooth_noise(q + 3.1, 13, 2)) * 0.55)                  # sinew and skin of the muscle
        m = lay(m, '#64493b', step(0.021, 0.011, deep) * step(0.35, 0.75, 0.5 + 0.5 * noise(q, 19)) * 0.6); m = lay(m, '#2a1511', step(0.018, 0.008, deep) * step(0.55, 0.25, f) * 0.7); m = lay(m, '#2c0d0b', step(0.03, 0.1, deep) * step(0.5, 0.1, g) * 0.6)
        m = lay(m, '#190707', in_ * 0.65); bone = step(0.007, 0.001, s.bones(p) / k) * raw
        h = 0.5 + 0.5 * smooth_noise(q + 7.7, 16, 3); bc = np.tile(rgb('#a08d72'), (len(p), 1)); bc = lay(bc, '#5c2a20', step(0.42, 0.68, h) * 0.85); bc = lay(bc, '#b9a98c', step(0.45, 0.2, f) * step(0.5, 0.3, h) * 0.6); bc = lay(bc, '#6b5744', step(0.6, 0.9, f) * 0.5); bc = lay(bc, '#3a1511', in_ * 0.35)
        m = m + (bc - m) * bone[:, None]; near = np.max([s.region(p + A(o) * 0.035 * k) for o in ((0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))], 0); c = lay(c, '#2b1712', step(0.0, 0.02, near) * (0.45 + 0.45 * step(-0.2, 0.4, noise(q, 27))))   # hair clotted dark and dull along the tear
        return c + (m - c) * raw[:, None]
    def whole(s, V): return (-s.body(V) / s.k < 0.007) & (s.region(V) < 0.012)

def hoofs(f, bare): return (lambda p: np.where((p[:, 0] > 0) & (p[:, 2] < 0), 0.05, f(p))) if bare else f      # one foreleg has been carried off
LONG = dict(moose=lambda V, N: np.full(len(V), 0.075) * (1 - 0.6 * step(1.05, 0.8, V[:, 1])) * (1 - 0.55 * step(-1.2, -1.34, V[:, 2])) * (1 - 0.5 * step(-1.6, -1.85, V[:, 2])), deer=lambda V, N: beast_forms.coat_deer(V, N)[0])
def form(of, bare):
    K = Kill(of, bare); k = K.k; base = beast_forms.FORM.get('deer') if of == 'deer' else None; moose = of == 'moose'
    grown = (lambda V, N: K.whole(V) * (1 - step(-1.2, -1.34, V[:, 2]) * step(-0.5, -0.62, V[:, 2] - MH[2])) * (V[:, 1] > 0.09)) if moose else (lambda V, N: K.whole(V) * beast_forms.coat_deer(V, N)[1])
    parts = [('body', K.solid, ((-0.47, -0.02, -2.2), (0.47, 2.16, 1.16)) if moose else ((-0.25, -0.02, -1.05), (0.25, 1.48, 0.72)), 0.0085 if moose else 0.0052, K.colour, (6600 if bare else 6000) if moose else (5600 if bare else 5000), 0.012 * k + 0.002)]
    if moose: parts += [('ear', mf.earf, ((-0.36, 1.92, -1.45), (0.36, 2.22, -1.1)), 0.004, mf.col_ear, 240, 0.007), ('antler', mf.antler, ((-1.25, 1.85, -1.95), (1.25, 2.95, -0.6)), 0.0065, mf.col_antler, 1500, 0.007, 'head'), ('hoof', hoofs(hooves(mf.MF, mf.MHN, 0.066), bare), ((-0.28, -0.01, -0.74), (0.28, 0.12, 0.8)), 0.004, '#1d1714', 300, 0.02), ('eye', eyes(MH + A([0.0965, 0.022, -0.155]), 0.0255), ((-0.14, 1.89, -1.52), (0.14, 1.99, -1.43)), 0.0025, '#0b0705', 120, 0.007, 'head')]
    else: parts += [(q[0], hoofs(q[1], bare), *q[2:]) if q[0] == 'hoof' else q for q in base['parts'] if q[0] != 'body']
    return dict(of=of, lain=True, deep=0.8, vary=0.25, pull=0.0, ears=(0.03 if moose else 0.012, 220), face=lambda V: V[:, 0] * 0, scale=1.0 if moose else 0.55, coat=lambda V, N: (LONG[of](V, N), grown(V, N)), locks=2600, wide=(0.78, 0.024) if moose else (0.85, 0.015), lift=0.13, curl=1.75, grain=((130, 22, 130), (130, 130, 22)) if moose else base['grain'], parts=parts)
KILLS = dict(moosecut=('moose', False), moosebare=('moose', True), deercut=('deer', False), deerbare=('deer', True))
