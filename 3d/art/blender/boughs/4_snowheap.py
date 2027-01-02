"""The snow shelter: a heap shovelled up, settled and hollowed, with a crawl hole dug low in its front. work/snowheap.npz, which 5_roofs.py puts with the rest.
Space: shelter()'s in ../../../src/camp.ts (doorstep at the origin, running back along -z). `python 4_snowheap.py [triangles]`"""
import sys, os; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/..']
from camp_forms import *; from sculpt import dense, shade; from common import b, g, mesh; from skin import reduce, tris_of; import bpy; from scipy.spatial import cKDTree
WANT = int(sys.argv[1]) if len(sys.argv) > 1 else 7500; np.random.seed(4); r = np.random.default_rng(9)
BIG, SMALL = Cells((-3, -.6, -5.4), (3, 2.6, 1.4), (.36, .27, .36), 12, .42), Cells((-3, -.6, -5.4), (3, 2.6, 1.4), (.15, .12, .15), 31, .42)
def clods(p):
    """What each shovelful left: blocks that held together, a hand high at most, standing proud or sunk, each tilted its own way, broken smaller between."""
    e, c, v = BIG(p); e2, c2, v2 = SMALL(p); tilt = ((p * 7.3 + v[:, :3] * 9) * (v[:, 1:4] - .5)).sum(1); return .085 * (v[:, 0] - .5) * step(0, .3, e) + .018 * np.sin(tilt) * step(0, .25, e) + .03 * (v2[:, 0] - .5) * step(0, .35, e2)
def lumps(n, at, spread, big, seed):
    """Lumps thrown down: more and bigger toward the middle of where they fell."""
    q = np.random.default_rng(seed); out = []
    for i in range(n): k = np.sqrt((i + .5) / n); a = i * 2.4; out.append((A(at[0] + spread[0] * np.cos(a) * k, .02 + .5 * big * (1 - k), at[1] + spread[1] * np.sin(a) * k), big * (.3 + .7 * q.random() ** 1.6) * (1.1 - .5 * k), boulder(seed * 50 + i)))
    return out
SPOIL = lumps(40, (1.4, -.05), (.85, .62), .15, 3) + lumps(12, (-1.35, -.45), (.5, .5), .10, 5) + lumps(12, (.95, .35), (.7, .3), .06, 7) + lumps(14, (1.9, -1.9), (.4, 1.3), .1, 8) + lumps(14, (-1.95, -2.6), (.35, 1.5), .1, 9)
SPOIL = [s for s in SPOIL if not (abs(s[0][0]) < .55 and s[0][2] > -2)]
def heap(p):
    x, y, z = p.T; q = p + .09 * np.stack([noise(p, 1.1, 1), noise(p, 1.1, 2), noise(p, 1.1, 3)], 1)
    k = 1 + .24 * step(.8, -.1, y) ** 2; d = (np.sqrt((q[:, 0] / (1.80 * k)) ** 2 + ((np.maximum(q[:, 1], -.15) + .15) / 2.0) ** 2 + ((q[:, 2] + 2.5) / (1.74 * k)) ** 2) - 1) * 1.7
    # Its front slumps out round the way in: no built porch, only the heap's own foot, cut through.
    brow = np.maximum(np.sqrt((q[:, 0] / 1.0) ** 2 + ((q[:, 1] + .12) / (1.08 - .22 * np.clip(z + .9, 0, 1))) ** 2) - 1, (np.abs(z + 1.0) - .74) * .9) * .85; d = smin(d, brow, .5)
    for px, pz, rr, h in ((-1.3, -.75, .85, .30), (1.45, -.45, .95, .44), (1.3, .15, .8, .24), (1.8, -2.2, .7, .3), (-1.85, -3.0, .7, .32)): d = smin(d, (np.sqrt(((x - px) / rr) ** 2 + (y / h) ** 2 + ((z - pz) / rr) ** 2) - 1) * h, .2)
    # Wind and its own weight have smoothed it on one side and over the top; the other's as it was thrown.
    raw = np.clip(.62 + .75 * fbm(p, .7, 2, 6) + .28 * np.sign(x) * np.minimum(1, np.abs(x)) - .3 * step(1.3, 2.0, y), .12, 1)
    d -= clods(p) * raw; d += .05 * fbm(p, 1.7, 3, 5) + .010 * noise(p, 15) * (.4 + raw) + .005 * noise(p, 34) * raw
    hole = np.maximum(np.sqrt((x / .44) ** 2 + ((y + .06) / .62) ** 2) - 1, -1.75 - z) * .44 + .016 * noise(p, 8) + .012 * np.abs(noise(p, 17, 4)); d = smax(d, -hole, .045)
    for c0, rr, f in SPOIL:
        v = p - c0; l = np.sqrt((v ** 2).sum(1)); near = l < rr * 2; e = l - rr * 1.15; e[near] = f(v[near] / rr) * rr + .010 * noise(p[near], 21); d = smin(d, e, .05)
    # Where it meets the snow it stands in, neither has an edge: it runs out flat, wide outside and short in the way in.
    way = step(.55, .40, np.abs(x)) * step(.3, -.1, z); return smin(d, y + .045 + .012 * noise(p, 3), mix(.34, .08, way)) * .8
V, F, N = dense(heap, (-3, -.3, -5.3), (3, 2.3, 1.2), .02); print('dense', len(F))
ao = np.minimum(1, (.45 + .55 * shade(heap, V, N, [(r_, .34) for r_ in (.05, .16, .45)])) * 1.10); deep = step(-.25, -1.55, V[:, 2]) * (V[:, 2] > -1.95) * (np.sqrt((V[:, 0] / .44) ** 2 + ((V[:, 1] + .06) / .62) ** 2) < 1.08)
run = step(.16, .0, V[:, 1]) * step(.45, .7, np.abs(V[:, 0]) + .6 * (V[:, 2] > .0)); ao = ao + (np.maximum(ao, .98) - ao) * run
# Snow lets light through: what's in the shade of it is blue before it's dark.
C = np.stack([ao ** 1.1, ao ** 1.03, ao ** .96], 1) * mix(np.ones(3), A(.05, .08, .14), deep)
bpy.ops.wm.read_factory_settings(use_empty=True); lo = mesh('q', b(V), F); reduce(lo, WANT); v, f = tris_of(lo); v = g(v) if False else v; w = g(v); near = cKDTree(V).query(w, 5)[1]; nn = N[near].mean(1); nn /= np.linalg.norm(nn, axis=1)[:, None]
fn = np.cross(w[f[:, 1]] - w[f[:, 0]], w[f[:, 2]] - w[f[:, 0]]); f = f if (fn * nn[f[:, 0]]).sum() > 0 else f[:, ::-1]; low = (w[f][:, :, 1] > -.03).any(1); f = f[low]; used = np.unique(f); at = np.full(len(w), -1); at[used] = np.arange(len(used))
os.makedirs(H0 + '/work', exist_ok=True); np.savez(H0 + '/work/snowheap.npz', V=w[used], F=at[f], N=nn[used], C=C[near].mean(1)[used]); print('kept', len(f), 'triangles', len(used), 'corners')
