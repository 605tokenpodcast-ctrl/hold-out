"""How each animal's coat is combed (groom.py): what grows hair, how long, which way, in how many hairs and how they gather. Lengths in metres.

`coat` gives for each place how long its guard hairs are and how thick they grow, `flow` which way they lie. Round the eyes and the nose it's the same for all: bare on the leather,
and from there longer with every centimetre (`face`: how much to each, and what it starts at). `dots`: how many of the picture's 2048 dots go to a millimetre."""
import numpy as np; from scipy.spatial import cKDTree; from beast_forms import *; from figure import noise, smooth_noise
def groom_of(name, H=None):
    of, kill = name, name not in SETS and name.endswith(('cut', 'bare'))
    if kill: of = name.removesuffix('cut').removesuffix('bare')          # what's left of one that was eaten from: its own coat, where there's still hide
    q = dict(SETS[of]()); q.setdefault('on', ['body', 'ear']); q.setdefault('face', (0.28, 0.004))
    if H is None: return q
    coat, flow, ear = q['coat'], q['flow'], q.get('ear', 0.016); wet = [cKDTree(H[n][0]) for n in ('eye', 'nose') if n in H]; bones = {b[0]: b for b in beasts.SPEC[of]['bones']}; at, tip = np.array(bones['earR'][2], float), np.array(bones['earR'][3], float)
    if kill: from kill_forms import KILLS, Kill; K = Kill(*KILLS[name])
    def coat_(V, N, part):
        L, g = coat(V, N); g = np.where((part == 0) & ~K.whole(V), 0, g) if kill else g; e = part == 1; L = np.where(e, ear, L); g = np.where(e, 1.0, g); d = np.min([t.query(V, workers=-1)[0] for t in wet], 0); k, least = q['face']; L = np.minimum(L, least + k * np.maximum(d - q.get('bare', 0.004), 0)); return L, np.where(d < q.get('bare', 0.004), 0, g)
    def flow_(V, N, part):
        d = flow(V); s = np.where(V[:, :1] < 0, -1.0, 1.0); return np.where((part == 1)[:, None], (tip - at)[None] * np.concatenate([s, s * 0 + 1, s * 0 + 1], 1), d)
    q['coat'], q['flow'] = coat_, flow_; return q
def combed(name):
    """For an animal without a `flow` of its own: the lie that ../beasts.py works out from its joints, smoothed."""
    S = beasts.SPEC[name]
    def flow(V):
        r = np.random.default_rng(1); i = r.choice(len(V), min(len(V), 24000), replace=False); v = V[i]; W, J = beasts.bone_weights(S, 'body', v, np.zeros((0, 3), int), None); d = beasts.comb(S, 'body', v, v * 0 + [0, 1e-9, 0], J); d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); t = cKDTree(v); d = d[t.query(v, 90, workers=-1)[1]].mean(1); return d[t.query(V, workers=-1)[1]]
    return flow
SMOOTH = ([0, 0.15, 0.6, 1], [0.7, 1, 0.8, 0.15])
def under(hairs, wide, many, **k): return {**dict(hairs=hairs, long=0.45, wide=wide, rise=0.10, tone=0.2, along=([0, 0.3, 1], [0.5, 0.85, 1.05]), locks=[(many, 0.5, 0.12, 0.2)], stray=0.2), **k}
def guard(hairs, wide, big, small, **k): return {**dict(hairs=hairs, long=0.95, wide=wide, rise=0.13, tone=0.24, along=([0, 0.25, 0.7, 1], [0.45, 0.9, 1.15, 1.2]), locks=[(big, 0.35, 0.1, 0.25), (small, 0.7, 0.13, 0.2)], stray=0.1, wave=0.14), **k}
def wolf():
    import wolf_form as w
    def coat(V, N): L, g = w.coat_wolf(V, N); return L, np.maximum(g, 0.8 * (V[:, 1] > 0.04))
    def back(P): return np.clip(np.maximum(w.saddle(P), 0.8 * step(-0.34, -0.44, P[:, 2]) * step(0.66, 0.78, P[:, 1]) * step(-0.68, -0.62, P[:, 2])) + 0.5 * step(0.43, 0.48, P[:, 2]), 0, 1)
    def tip(P, col, t, r, own):
        """Guard hairs of the back: pale below and black for their last part. They go by locks, so they show as black streaks over pale grey along the way they lie."""
        d = w.wolf_flow(P); d = d / np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]; s = sum(noise(P + d * 0.011 * i, 175, 11) for i in range(-6, 7)); s = np.clip(s / s.std(), -2, 2); b = back(P); dark = b * (r.random(len(P)) < 0.5 + 0.35 * s); return col * (1 + b * (0.3 - 0.24 * s))[:, None, None] * (1 - 0.8 * dark[:, None] * step(0.42, 0.66, t)[None])[..., None]
    return dict(dots=0.91, coat=coat, flow=w.wolf_flow, ear=0.014, coats=[under(200000, 0.0015, 9000), guard(200000, 0.0013, 1500, 7000, tip=tip)])
def fox():
    import small_forms as s
    def coat(V, N): L, g = s.coat_fox(V, N); return L * 1.1, np.maximum(g, 0.8 * (V[:, 1] > 0.02))
    return dict(dots=1.34, coat=coat, flow=s.fox_flow, ear=0.009, face=(0.24, 0.0025), bare=0.0025, coats=[under(220000, 0.00085, 9000), guard(220000, 0.00085, 1500, 7000)])
def hare():
    import small_forms as s
    def coat(V, N): L, g = s.coat_hare(V, N); return L, np.maximum(g, 0.8 * (V[:, 1] > 0.006))
    return dict(dots=2.47, coat=coat, flow=s.hare_flow, ear=0.006, face=(0.3, 0.0025), bare=0.0015, deep=0.07, fine=0.05, coats=[under(190000, 0.0005, 5000, wave=0.25, stray=0.3, tone=0.07, along=([0, 0.4, 1], [0.8, 0.95, 1.0]), locks=[(5000, 0.3, 0.03, 0.2)]), guard(210000, 0.00045, 900, 4200, rise=0.17, stray=0.18, wave=0.2, tone=0.09, along=([0, 0.3, 1], [0.74, 0.95, 1.08]), locks=[(900, 0.3, 0.04, 0.25), (6000, 0.5, 0.05, 0.2)])])
def otter():
    import otter_form as o
    def coat(V, N): L, g = o.coat_otter(V, N); return L, np.maximum(g, 0.9 * (V[:, 1] > 0.02))
    return dict(dots=1.49, coat=coat, flow=o.otter_flow, ear=0.005, face=(0.22, 0.0025), bare=0.002, deep=0.3, fine=0.16, lean=1.6, steep=1.0, coats=[under(150000, 0.0007, 12000, rise=0.03, along=([0, 1], [0.45, 0.7])), guard(300000, 0.00055, 4000, 10000, rise=0.06, stray=0.07, wave=0.1, locks=[(4000, 0.3, 0.06, 0.2), (10000, 0.95, 0.2, 0.3)], along=([0, 0.25, 0.7, 1], [0.5, 0.8, 1.25, 1.7]))])      # wet: gathered into points
def deer():
    import deer_form as d
    def coat(V, N): L, g = d.coat_deer(V, N); return L * 0.9, np.maximum(g, 0.9 * (V[:, 1] > 0.07))
    return dict(dots=0.82, coat=coat, flow=d.deer_flow, ear=0.01, face=(0.16, 0.004), coats=[under(200000, 0.0014, 12000), guard(260000, 0.0013, 3000, 14000, rise=0.09, stray=0.08, locks=[(3000, 0.25, 0.08, 0.2), (14000, 0.5, 0.1, 0.2)])])
def bear():
    def coat(V, N): L, g = coat_bear(V, N); return L, np.maximum(g, 0.9 * (V[:, 1] > 0.035))
    return dict(dots=0.57, deep=0.24, fine=0.16, calm=(0.85, 0.02), coat=coat, flow=bear_flow, ear=0.022, face=(0.2, 0.006), coats=[under(200000, 0.0019, 18000, tone=0.14), guard(320000, 0.0016, 3000, 20000, rise=0.13, tone=0.2, stray=0.14, locks=[(3000, 0.25, 0.08, 0.2), (20000, 0.42, 0.08, 0.2)])])
def moose():
    import moose_form as m
    MH = m.MH; lie = m.moose_flow
    def bell(V): return (np.abs(V[:, 0]) < 0.09) & (V[:, 2] < -1.03) & (V[:, 2] > -1.3) & (V[:, 1] < 1.62)
    def coat(V, N):
        hd = step(-1.2, -1.34, V[:, 2]); L = np.full(len(V), 0.075); y, z = V[:, 1], V[:, 2]; L += 0.075 * bump(z, -0.5, 0.32) * step(1.62, 1.9, y); L += 0.035 * step(-0.6, -0.95, z) * (1 - hd); L += 0.022 * step(1.3, 1.1, y) * step(1.0, 1.08, y); L *= 1 - 0.62 * step(1.12, 0.72, y); L *= 1 - 0.55 * hd; return np.where(bell(V), 0.12, L), 1.0 * (y > 0.1)
    def flow(V): d = lie(V); return np.where(bell(V)[:, None], d * 0.2 + [0, -1.0, 0], d)
    return dict(dots=0.35, coat=coat, flow=flow, ear=0.03, face=(0.14, 0.008), coats=[under(200000, 0.003, 20000, tone=0.14), guard(320000, 0.0023, 4000, 24000, rise=0.1, tone=0.18, stray=0.14, locks=[(4000, 0.2, 0.06, 0.2), (24000, 0.4, 0.06, 0.2)])])
SETS = dict(wolf=wolf, fox=fox, hare=hare, otter=otter, deer=deer, bear=bear, moose=moose)
