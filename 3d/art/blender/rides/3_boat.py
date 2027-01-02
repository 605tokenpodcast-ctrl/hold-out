"""The skiff: five and a half metres of riveted aluminium with a V bow, ribs, box seats and a tiller outboard."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from hull import *
GREEN, ALU, DULL, WOOD, BLACK, WHITE = '#1b4a31', '#a9adae', '#8a8f91', '#80522d', '#17191b', '#c8c6be'
# Rows from the stem to the transom: (where along, height) of the keel; then out, height and along of the chine, and of the gunwale.
R_ = np.array([(-2.985, .86, .014, .868, -2.98, .030, .935, -3.02), (-2.90, .50, .075, .60, -2.87, .165, .925, -2.96), (-2.74, .215, .185, .40, -2.70, .33, .905, -2.80), (-2.45, .045, .345, .262, -2.40, .505, .875, -2.50), (-2.0, -.035, .51, .165, -1.97, .665, .835, -2.02), (-1.3, -.072, .635, .095, -1.3, .775, .79, -1.3), (-.4, -.082, .695, .060, -.4, .838, .752, -.4), (.8, -.075, .705, .048, .8, .850, .733, .8), (2.42, -.062, .69, .046, 2.42, .825, .735, 2.50)])
ix = np.linspace(0, 8, 41); ix = np.unique(np.concatenate([ix, [.25, .5, .75, 1.25, 1.5, 1.75]])); Q = np.column_stack([PchipInterpolator(np.arange(9), R_[:, i])(ix) for i in range(8)])
def section(q, inner=0.):
    kz, ky, cx, cy, cz, gx, gy, gz = q; K, C, G = np.array([0, ky, kz]), np.array([cx, cy, cz]), np.array([gx, gy, gz]); at = lambda A, B, u, o=0.: A + (B - A) * u + o * unit(np.array([(B - A)[1], -(B - A)[0], 0.]))
    open_ = min(1, cx / .5) # (the pressed ribs run out toward the stem)
    return [K, at(K, C, .30, .004 * open_), at(K, C, .50, .004 * open_), at(K, C, .54, .018 * open_), at(K, C, .60, .002), at(K, C, .97, .004), C, at(C, G, .05, .0), at(C, G, .30, .004), at(C, G, .345, .016 * open_), at(C, G, .41, .016 * open_), at(C, G, .455, .004), at(C, G, .70, .004), at(C, G, .735, .013 * open_), at(C, G, .78, .013 * open_), at(C, G, .815, .003), G]
S = np.array([section(q) for q in Q]); n, r = S.shape[:2]; V = S.reshape(-1, 3); i = np.arange(n - 1)[:, None] * r + np.arange(r - 1)[None]; F = np.stack([np.stack([i, i + 1, i + r], -1), np.stack([i + 1, i + r + 1, i + r], -1)], 2).reshape(-1, 3)
s_ = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(S, axis=1), axis=-1), 1)], 1); uv = np.stack([S[..., 2], s_ - .3], -1).reshape(-1, 2)
half = shade(V, F, 24, ALU, uv); g = half.v[half.f[:, 0]]; half = half if (np.cross(half.v[half.f[:, 1]] - g, half.v[half.f[:, 2]] - g)[:, 0]).sum() > 0 else half.flip()
inside = half.copy(); inside.v -= inside.n * .007; inside.flip().tint(DULL)
# Painted from the chine up to just under the gunwale, worn through low down where it's been dragged up on stones.
hi = lambda p: np.interp(p[:, 2], Q[:, 7], Q[:, 6]); lo = lambda p: np.interp(p[:, 2], Q[:, 4], Q[:, 3])
k = np.sin(half.v[:, 2] * 7.3) * .5 + np.sin(half.v[:, 2] * 17.1 + 1) * .3 + np.sin(half.v[:, 2] * 41 + 2) * .2
skin_, bare = split(half, lambda p: lo(p) + .075 - p[:, 1]); skin_.tint(GREEN); skin_ = band(skin_, lambda p: p[:, 1] - (hi(p) - .075), .012, WHITE); paint = [both(skin_)]; metal = [both(bare), both(inside)]
# Transom, with its board for the motor; corner knees, lifting handles.
t = S[-1][::1]; T_ = np.vstack([t, (t * [-1, 1, 1])[-2:0:-1]]); a = fan(T_, (0, 0, 1), ALU); b = fan(T_ - [0, 0, .008], (0, 0, -1), DULL); metal += [a, b, box((0, .58, 2.505), (.46, .36, .035), .008, WOOD), box((0, .56, 2.435), (.50, .34, .03), .008, WOOD)]
for s in (-1, 1): metal += [slab([(0, 0), (.16, 0), (0, -.16)], .008, .002, ALU).turn(rot('x', np.pi / 2)).scale((-s, 1, 1)).move((s * .80, .735, 2.48)).turn(np.eye(3)) if False else box((s * .74, .728, 2.43), (.15, .010, .13), .003, ALU), tube([(s * .55, .60, 2.50), (s * .55, .60, 2.545), (s * .40, .60, 2.545), (s * .40, .60, 2.50)], .009, 6, '#c9ccce')]
# The gunwale: a rolled rail all round, and the keel strip with its bow eye.
rail = np.column_stack([Q[:, 5], Q[:, 6], Q[:, 7]]); sec = [(-.017, -.022), (.017, -.022), (.021, -.006), (.021, .010), (.013, .016), (-.013, .016), (-.019, .010), (-.019, -.006)]
m = tube(rail, 1., flat=sec, c='#b9bdbe'); metal.append(both(m)); metal.append(tube([(-.82, .735, 2.50), (.82, .735, 2.50)], 1., flat=sec, c='#b9bdbe'))
metal.append(tube(np.column_stack([np.zeros(len(Q)), Q[:, 1] - .006, Q[:, 0] - .004]), 1., flat=[(-.013, -.012), (.013, -.012), (.016, .012), (-.016, .012)], c='#9a9ea0', up=(0, 1, .3)))
metal += [tube([(0, .60, -2.95), (0, .60, -2.985), (0, .55, -2.975), (0, .55, -2.93)], .009, 6, '#c9ccce')]
# Inside: a tread-plate floor, ribs up the sides, a deck in the bow with its cleat, three box seats with plank tops.
Z = np.linspace(-2.25, 2.46, 14); xs = np.interp(Z, Q[:, 4], Q[:, 2]) + .02 + np.clip((.19 - np.interp(Z, Q[:, 4], Q[:, 3])) * .22, -.2, 1); fl = np.array([[(-x, .185, z), (-x / 3, .185, z), (x / 3, .185, z), (x, .185, z)] for x, z in zip(xs, Z)]); f = grid(fl, False, '#777c7e', np.stack([fl[..., 2], fl[..., 0]], -1)); f = f if f.n[0][1] > 0 else f.flip(); metal.append(right_way(f))
grip = []
for z in np.arange(-1.9, 2.3, .11):
    w = np.interp(z, Z, xs) - .06
    for x in np.arange(-w + (.055 if int(round(z / .11)) % 2 else 0), w, .11): grip.append(M([(-.03, 0, 0), (0, 0, .007), (.03, 0, 0), (0, 0, -.007)], [(0, 1, 0)] * 4, [(0, 1, 2), (0, 2, 3)], '#a9adaf').turn(rot('y', .78 if int(round(x / .055)) % 2 else -.78)).move((x, .1875, z)))
def ribs(z):
    q = [np.interp(z, ix * 0 + Q[:, 4], Q[:, j]) for j in (2, 3)]; g_ = [np.interp(z, Q[:, 7], Q[:, j]) for j in (5, 6)]; return tube([(q[0] - .012, .175, z), (q[0] + (g_[0] - q[0]) * .35 - .012, q[1] + (g_[1] - q[1]) * .35, z), (g_[0] - .016, g_[1] - .02, z)], [(.016, .012)] * 3, c='#989da0', flat=[(-1, -1), (1, -1), (.8, 1), (-.8, 1)], up=(1, 0, 0))
for z in (-1.75, -1.25, -.75, -.25, .25, .75, 1.25, 1.75, 2.2): metal.append(both(ribs(z)))
D = np.linspace(0, 3.35, 12); dk = np.array([[(-x, y + .004, z), (0, y + .022, z), (x, y + .004, z)] for x, y, z in ((np.interp(d, np.arange(9), R_[:, 5]) - .012, np.interp(d, np.arange(9), R_[:, 6]), np.interp(d, np.arange(9), R_[:, 7])) for d in D)]); dk = grid(dk, False, ALU, np.stack([dk[..., 2], dk[..., 0]], -1)); dk = right_way(dk if dk.n[5][1] > 0 else dk.flip()); metal.append(dk); u = dk.copy(); u.v -= u.n * .004; metal.append(u.flip().tint(DULL)); e = dk.v[-3:] if False else None
zz = float(np.interp(3.35, np.arange(9), R_[:, 7])); yy = float(np.interp(3.35, np.arange(9), R_[:, 6])); ww = float(np.interp(3.35, np.arange(9), R_[:, 5])); metal.append(box((0, yy - .018, zz), (2 * ww - .05, .05, .012), .004, '#9ea3a5'))
metal += [box((0, .925, -2.62), (.05, .035, .06), .008, '#7d8285'), tube([(-.085, .955, -2.62), (-.04, .948, -2.62), (.04, .948, -2.62), (.085, .955, -2.62)], [.008, .012, .012, .008], 8, '#7d8285')]
def bench(z, deep, y=.47):
    w = float(np.interp(z, Q[:, 4], Q[:, 2])); g_ = float(np.interp(z, Q[:, 7], Q[:, 5])); x = w + (g_ - w) * .55 - .02; L = [box((0, (y + .185) / 2 - .01, z), (2 * w - .01, y - .2, deep - .04), .008, '#90959a')]
    for k in (-1, 1): L.append(box((0, y + .004, z + k * deep * .255), (2 * x, .030, deep * .485), .006, WOOD))
    for s in (-1, 1): L += [ball((s * (x - .05), y + .020, z + k * deep * .25), (.008, .004, .008), '#b9bdbf', 8, 4) for k in (-1, 1)]
    return L
for z, d in ((-1.45, .30), (.15, .32), (1.55, .36)): metal += bench(z, d)
# Oars lying along the sides, rowlocks, a fuel can with its hose, a coil of line, an orange dry bag and a life vest.
def oar(x, z0, lean): return [tube([(x, .525, z0), (x + lean * .25, .53, z0 - .35), (x + lean, .565, z0 - 1.75)], [.017, .021, .019], 8, '#b58a55'), slab([(-.018, 0), (-.055, .16), (-.065, .5), (-.045, .58), (.045, .58), (.065, .5), (.055, .16), (.018, 0)], .012, .004, '#a97c48').turn(rot('x', -np.pi / 2 + .03)).move((x + lean, .565, z0 - 1.72))]
metal += oar(.47, 1.62, -.03) + oar(-.46, 1.50, .05)
for s in (-1, 1): metal += [box((s * .843, .775, .62), (.03, .05, .10), .006, '#7c8184'), tube([(s * .843, .80, .62), (s * .843, .83, .62), (s * .843, .855, .585), (s * .843, .90, .58)], .008, 6, '#8b9093'), tube([(s * .843, .83, .62), (s * .843, .855, .655), (s * .843, .90, .66)], .008, 6, '#8b9093')]
can = [box((-.33, .315, 2.02), (.44, .24, .30), .035, '#a3231a'), box((-.33, .442, 2.02), (.30, .035, .17), .014, '#a3231a'), tube([(-.43, .455, 2.02), (-.43, .505, 2.02), (-.23, .505, 2.02), (-.23, .455, 2.02)], .013, 8, '#8f1d15'), outward(lathe([(.001, .03), (.032, .03), (.036, .024), (.036, 0)], 14, BLACK, 35, 'y')).move((-.50, .435, 2.02)), tube([(-.17, .45, 2.05), (-.08, .50, 2.12), (.0, .42, 2.25), (-.02, .50, 2.40), (-.01, .66, 2.52)], .009, 6, '#232527')]
bag = [tube([(.30, .31, -.92), (.30, .315, -.86), (.30, .32, -.60), (.30, .32, -.34), (.30, .315, -.28)], [.085, .125, .13, .128, .09], 18, '#c8641c'), tube([(.30, .31, -.28), (.30, .315, -.22), (.30, .33, -.17)], [(.09, .02), (.12, .018), (.11, .03)], 14, '#b55817')] + [tube([(.30, .32, z - .012), (.30, .32, z + .012)], .134, 18, '#26282a') for z in (-.78, -.44)]
coil = [tube([(-.28 + (.14 + .012 * np.sin(3 * a + k)) * np.cos(a), .198 + .02 * k + .004 * np.sin(5 * a), -2.02 + (.14 + .012 * np.sin(3 * a + k)) * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 19)], .010, 6, '#c9b892', caps=False) for k in range(4)]
paint += can + bag + coil
paint += [box((-.05, .512, .15), (.36, .05, .27), .022, '#c2501a', rot('y', .25)), box((-.05, .545, .15), (.33, .03, .05), .01, '#1f2224', rot('y', .25))]

# ---- The outboard: a shaped cowl, the leg, the plate above its screw, and the torpedo of the gearcase.
M_ = []; Zm = 2.72
def up_(T, ys, R, c): h = hull(T, ys, R, c); return h.turn(rot('x', -np.pi / 2)) # (lofted along y: a table's "top" is then toward the boat)
cow = up_([(.80, .15, -.13, .10, 3, 3, 0, .01), (.83, .17, -.155, .125, 3, 3, 0, .01), (.90, .195, -.19, .15, 3, 3, 0, .0), (1.02, .205, -.205, .158, 3, 3, 0, .0), (1.14, .20, -.205, .15, 2.9, 2.9, 0, .0), (1.23, .175, -.195, .128, 2.7, 2.7, 0, -.01), (1.285, .13, -.165, .09, 2.4, 2.4, 0, -.02), (1.305, .06, -.10, .04, 2, 2, 0, -.02)], [.80, .815, .83, .86, .90, .96, 1.02, 1.08, 1.14, 1.19, 1.23, 1.262, 1.285, 1.299, 1.305], 32, BLACK)
cow = cow if (cow.n * (cow.v - [0, 1.05, 0])).sum() > 0 else cow.flip(); cow = right_way(cow); cow = between(cow, 1, .915, .955, WHITE); cow = between(cow, 1, .955, .967, '#a5241b'); cow = band(cow, lambda p: p[:, 1] - .885, .004, '#050505', sink=.004); tp = cow.v[np.abs(cow.v[:, 1] - 1.305) < 1e-6]; bt = cow.v[np.abs(cow.v[:, 1] - .80) < 1e-6]; M_ += [cow, fan(tp[:-1], (0, 1, 0), BLACK), fan(bt[:-1], (0, -1, 0), BLACK), box((0, 1.19, .205), (.13, .028, .012), .004, '#0b0b0b')]
leg = up_([(.14, .09, -.13, .030, 2.2, 2, 0, 0), (.3, .09, -.12, .036, 2.3, 2.2, 0, 0), (.55, .09, -.12, .055, 2.6, 2.6, 0, 0), (.74, .11, -.12, .085, 3, 3, 0, 0), (.81, .12, -.12, .095, 3, 3, 0, 0)], [.14, .22, .3, .42, .55, .65, .74, .81], 20, '#1e2123'); leg = right_way(leg if (leg.n * (leg.v - [0, .45, 0])).sum() > 0 else leg.flip()); M_.append(leg)
low_ = up_([(-.46, .01, -.05, .004, 2, 2, 0, -.02), (-.30, .06, -.085, .008, 2, 2, 0, -.01), (-.14, .09, -.12, .018, 2.2, 2, 0, 0), (.0, .10, -.14, .026, 2.2, 2, 0, 0), (.15, .10, -.14, .032, 2.2, 2, 0, 0)], [-.46, -.38, -.30, -.2, -.14, -.05, 0, .08, .15], 16, '#1e2123'); low_ = right_way(low_ if (low_.n * (low_.v - [0, -.1, 0])).sum() > 0 else low_.flip()); M_.append(low_)
M_ += [slab([(-.05, -.16), (.05, -.16), (.085, -.02), (.09, .16), (.05, .24), (-.05, .24), (-.09, .16), (-.085, -.02)], .012, .004, '#1e2123').turn(rot('x', np.pi / 2)).move((0, .105, 0)), outward(lathe([(.001, -.20), (.022, -.19), (.042, -.14), (.05, -.06), (.05, .06), (.042, .12), (.038, .145), (.001, .145)], 16, '#1e2123', 40)).move((0, -.15, 0)), outward(lathe([(.001, .15), (.036, .15), (.036, .22), (.026, .25), (.001, .26)], 14, '#2b2e30', 40)).move((0, -.15, 0))]
for a in range(3): M_.append(outward(slab([(-.018, .03), (-.055, .09), (-.05, .125), (0, .135), (.05, .11), (.045, .06), (.018, .03)], .006, .002, '#a5a9ab')).turn(rot('y', .55)).turn(rot('z', a * 2 * np.pi / 3)).move((0, -.15, .185)))
M_ = [m.move((0, 0, Zm)) for m in M_]
M_ += [box((s * .085, .66, 2.55), (.03, .24, .12), .01, '#2a2d2f') for s in (-1, 1)] + [box((0, .745, 2.56), (.22, .05, .16), .012, '#2a2d2f'), tube([(-.11, .60, 2.60), (.11, .60, 2.60)], .016, 8, '#5b6063')] + [tube([(s * .085, .63, 2.40), (s * .085, .63, 2.50)], .009, 6, '#9a9ea0') for s in (-1, 1)] + [tube([(s * .085 - .04, .63, 2.405), (s * .085 + .04, .63, 2.405)], .006, 6, '#9a9ea0') for s in (-1, 1)]
M_ += [tube([(.03, .86, 2.53), (.05, .875, 2.36), (.08, .90, 2.02)], [(.030, .026), (.024, .021), (.019, .018)], 10, '#1b1d1f'), tube([(.08, .90, 2.03), (.083, .902, 1.99), (.094, .912, 1.87), (.096, .914, 1.855)], [.022, .025, .025, .018], 12, '#0c0d0d')]
paint += M_
skin = join(paint); out = join([both(skin_)]); w = words('HOLD', .20, slices=.012)
L = [(w, (s * 1.2, .56, -1.25), (0, 0, -s), (0, 1, 0), 'boat', (-s, 0, 0), WHITE, .004, 2.3) for s in (-1, 1)]
G = {'boat': skin, 'boat_metal': join(metal + grip)}
for n_, m in G.items(): print(n_, len(m.v), len(m.f), m.v.min(0).round(2), m.v.max(0).round(2))
if __name__ == '__main__':
    import pickle; pickle.dump({**G, 'letters': L}, open(HERE + '/work_boat.pkl', 'wb'))
    if '--look' in sys.argv: look('/tmp/shots/bo', G, [((3.6, 1.9, -4.4), (0, .35, -.2), 46), ((-2.6, 2.2, 4.3), (0, .4, .6), 50), ((1.9, 1.5, 3.9), (.0, .55, 2.0), 46), ((.5, 1.9, 1.2), (0, .3, -1.2), 60)], samples=12)
