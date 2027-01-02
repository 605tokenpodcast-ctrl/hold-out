"""python groom.py <animal>: combs a real coat over the light animal beast2.py made, hair by hair, and bakes it into its pictures.

Two coats, as on the animal: a short soft one underneath, and long guard hairs over it that gather into points. Every hair starts at a place on the skin with that place's
colour, follows the way the coat lies over the body, and ends where its length runs out, so that one colour runs into the next in hair-long fingers. Seen from straight above they
go into <name>_EMIT.png (their colour), <name>_NORMAL.png (how the locks lean) and <name>_HAIR.png (how high the coat stands at each place, which ../../src/fur.ts
builds the depth of the fur from). Run it once after beast2.py (or moose2.py), and then pictures.py."""
from where import WORK
import pickle, sys, time; from common import *; from PIL import Image; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter, distance_transform_edt
from groom_forms import groom_of
name = sys.argv[1]; T0 = time.time(); tick = lambda s: print(name, s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(11); lin = lambda c: np.clip(c, 0, 1) ** 2.2; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
H = pickle.load(open(f'{WORK}/{name}_hi.pkl', 'rb')); G = groom_of(name, H); bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{name}.blend'); s = bpy.context.scene
for o in s.objects:
    if o.type == 'MESH' and 'stood' in o.data.attributes:              # one that's down for good is combed as it stood
        q = np.empty(len(o.data.vertices) * 3, np.float32); o.data.attributes['stood'].data.foreach_get('vector', q); o.data.vertices.foreach_set('co', q); o.data.update()
V = np.concatenate([H[n][0] for n in G['on']]); N = np.concatenate([H[n][2] for n in G['on']]); C = np.concatenate([H[n][3] for n in G['on']]); part = np.concatenate([np.full(len(H[n][0]), i) for i, n in enumerate(G['on'])]); F = []; at = 0
for n in G['on']: F.append(H[n][1] + at); at += len(H[n][0])
F = np.concatenate(F); tree = cKDTree(V)
L, grows = G['coat'](V, N, part); flow = unit(G['flow'](V, N, part)); tick(f'{len(V)} places')
ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2
def sow(w, n):
    p = ar * w[F].mean(1); i = r.choice(len(F), n, p=p / p.sum()); u = r.random((n, 2)); m = u.sum(1) > 1; u[m] = 1 - u[m]; B = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1); f = F[i]; mix = lambda q: (q[f] * (B[..., None] if q.ndim == 2 else B)).sum(1); return mix, part[f[:, 0]]
def grow(P, D, l, seg, stray, wave):
    """Walks each hair over the skin the way the coat lies: where it goes, and which way the skin faces there."""
    at_, out, up = P, [], []; turn = r.normal(0, stray, len(P)); ph = r.uniform(0, 6.3, len(P)); pull = r.normal(0, wave, len(P))
    for k in range(seg + 1):
        i = tree.query(at_, workers=-1)[1]; n = N[i]; at_ = at_ - n * ((at_ - V[i]) * n).sum(1)[:, None]; out.append(at_); up.append(n)
        d = flow[i]; d = unit(d - n * (d * n).sum(1)[:, None]); side = np.cross(n, d); a = turn + pull * np.sin(ph + k / seg * 4.5); at_ = at_ + (d + side * a[:, None]) * (l / seg)[:, None]
    return np.stack(out, 1), np.stack(up, 1)
def coat(c):
    """One of its coats: lays the hairs, gathers them into locks, and gives them back as thin ribbons."""
    n = c['hairs']; seg = c.get('seg', 7); w = grows * (L.max() / L) ** c.get('thick', 1.0) * (c['where'](V) if 'where' in c else 1); mix, own = sow(w, n); P, Q, K, l = mix(V), unit(mix(N)), mix(C), mix(L) * c['long']; l = l * r.uniform(*c.get('uneven', (0.65, 1.2)), n); S, U = grow(P, None, l, seg, c.get('stray', 0.12), c.get('wave', 0.1)); t = np.linspace(0, 1, seg + 1)
    tone = np.exp(r.normal(0, c.get('tone', 0.2), n)); high = np.zeros(n)
    for m, pull, shade, stand in c['locks']:                    # (how many locks, how hard they pull their hairs together, how unlike in tone, how unlike in height)
        mx, _ = sow(w, m); g = mx(V); gl = mx(L) * c['long']; GS, _ = grow(g, None, gl, seg, c.get('stray', 0.12) * 0.8, c.get('wave', 0.1)); d, i = cKDTree(g).query(P, workers=-1); k = pull * np.clip(1.6 - d / (np.sqrt(ar.sum() / m) * 0.9), 0, 1)
        S = S + (GS[i] - S) * (k[:, None] * t[None] ** 1.3)[..., None]; tone = tone * np.exp(r.normal(0, shade, m))[i]; high = high + r.normal(0, stand, m)[i]
    rise = l * c['rise'] * np.clip(r.uniform(0.25, 1.0, n) + high, 0.1, 1.6); lift = rise[:, None] * (1 - (1 - t[None]) ** 2.2) * (1 - 0.25 * t[None] ** 3) + 0.0004; X = S + U * lift[..., None]
    d = np.gradient(X, axis=1); side = unit(np.cross(U, d)); wide = (c['wide'] * np.clip((l / c['long'] / np.median(L)) ** 0.5, 0.55, 1.15) * np.clip(r.normal(1, 0.25, n), 0.5, 1.7))[:, None] * np.interp(t, *c.get('taper', ([0, 0.15, 0.6, 1], [0.7, 1, 0.8, 0.15])))[None]
    col = lin(K)[:, None] * (tone[:, None] * np.interp(t, *c['along'])[None])[..., None]
    if 'tip' in c: col = c['tip'](P, col, t, r, own)
    k = 2 * (seg + 1); v = np.stack([X - side * wide[..., None] / 2, X + side * wide[..., None] / 2], 2).reshape(-1, 3); i = np.arange(n)[:, None, None] * k + np.arange(seg)[None, :, None] * 2 + np.array([0, 1, 3, 2]); return v, i.reshape(-1, 4), np.repeat(col.reshape(-1, 3), 2, 0), np.repeat(lift.reshape(-1), 2), np.repeat(U.reshape(-1, 3), 2, 0)
import groom_bake; parts = [coat(c) for c in G['coats']]; tick('grown'); groom_bake.seen(name, G, parts, tick); groom_bake.finish(name, G); tick('done')
