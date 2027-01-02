"""The rescue helicopter: a light single-engined one of the Bell 206's measures (10.1 m across its blades), on high skids."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from hull import *
RED, WHITE, GOLD, BLACK, GAP = '#8c160d', '#bab8ae', '#c58a14', '#16181b', '#1c1715'
LINER, METAL = '#77756d', '#9fa3a6'
paint, metal, glass = [], [], []; ZY = (2, 1); wide = lambda p: np.abs(p[:, 0]) > .2

# ---- The body: a round nose, a cabin with soft sides, drawn together behind into the boom.
T = [(-2.86, 1.33, 1.25, .04, 2, 2, 0, 1.29), (-2.84, 1.41, 1.17, .13, 2, 2, 0, 1.29), (-2.77, 1.51, 1.07, .235, 2.1, 2.1, 0, 1.28), (-2.62, 1.62, .955, .35, 2.2, 2.3, 0, 1.27), (-2.38, 1.735, .85, .46, 2.3, 2.5, 0, 1.25), (-2.05, 1.875, .775, .555, 2.5, 2.8, .0, 1.24), (-1.7, 2.005, .73, .62, 2.7, 3.2, .02, 1.24), (-1.35, 2.10, .71, .655, 3, 3.5, .04, 1.25), (-.95, 2.15, .70, .67, 3.2, 3.6, .05, 1.26),
     (-.2, 2.165, .70, .67, 3.2, 3.6, .05, 1.27), (.35, 2.16, .725, .655, 3.1, 3.5, .05, 1.3), (.8, 2.14, .80, .61, 2.9, 3.2, .04, 1.36), (1.2, 2.10, .935, .525, 2.6, 2.8, .02, 1.46), (1.6, 2.045, 1.12, .41, 2.4, 2.5, 0, 1.57), (2.0, 1.995, 1.30, .305, 2.2, 2.2, 0, 1.66), (2.35, 1.965, 1.44, .245, 2.05, 2.05, 0, 1.71), (2.7, 1.96, 1.51, .22, 2, 2, 0, 1.735), (4.2, 2.01, 1.69, .162, 2, 2, 0, 1.85), (5.55, 2.06, 1.84, .11, 2, 2, 0, 1.95), (5.78, 2.055, 1.86, .09, 2, 2, 0, 1.957), (5.86, 2.02, 1.90, .05, 2, 2, 0, 1.96)]
zs = np.unique(np.round(np.concatenate([[-2.86, -2.85, -2.835, -2.80, -2.75, -2.68, -2.59, -2.48], np.linspace(-2.35, -1.2, 12), [-.95, -.6, -.2, .1, .35, .58, .8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.18, 2.35, 2.5, 2.7, 3.2, 3.8, 4.4, 5.0, 5.5, 5.7, 5.78, 5.83, 5.86]]), 4))
body = hull(T, zs, 44, RED, .11); paint.append(fan(np.column_stack([ring(.05, 2.02, 1.90, 2, 2, 0, 44, 1.96), np.full(44, 5.86)]), (0, 0, 1), RED))
line = PchipInterpolator([-3, -2.4, -1.6, 0, .8, 1.6, 2.4, 6], [1.20, 1.17, 1.13, 1.13, 1.22, 1.46, 1.68, 1.90]); below = lambda p: p[:, 1] - line(p[:, 2])
low, up = split(body, below); low.tint(WHITE); body = band(join([low, up]), below, .032, GOLD); body = band(body, lambda p: below(p) + .055, .007, BLACK)
SCREEN = eased([(-2.60, 1.615), (-1.80, 1.345), (-1.545, 2.005), (-1.62, 2.07), (-1.98, 1.935)], [.0, .05, .06, .02, 0])
SCREEN = eased([(-2.50, 1.60), (-1.80, 1.335), (-1.53, 1.97), (-1.50, 2.045), (-1.78, 2.06), (-2.45, 1.80)], [0, .06, .03, .01, 0, 0])
CHIN = eased([(-2.56, 1.03), (-2.18, .90), (-2.06, 1.07), (-2.42, 1.20)], .05)
W1 = eased([(-1.635, 1.345), (-.87, 1.345), (-.87, 1.965), (-1.375, 1.965)], [.07, .06, .06, .09]); W2 = eased([(-.68, 1.345), (.19, 1.345), (.19, 1.93), (-.68, 1.965)], [.06, .09, .12, .06])
D1 = eased([(-1.71, .85), (-.785, .85), (-.785, 2.045), (-1.43, 2.045), (-1.735, 1.33)], [.07, .03, .05, .09, .05]); D2 = eased([(-.765, .85), (.06, .85), (.285, 1.25), (.285, 1.98), (.20, 2.045), (-.765, 2.045)], [.03, .1, .1, .04, .05, .05]); BAG = eased([(.55, 1.02), (.98, 1.10), (.98, 1.62), (.55, 1.62)], .04)
for D in (D1, D2, BAG): body = outline(body, D, ZY, .0035, GAP, wide, .003)
for z in (2.42, 5.3): body = band(body, lambda p: p[:, 2] - z, .003, GAP, sink=.002)
for z in (-2.05, 1.35, 3.3, 4.3): body = band(body, lambda p: p[:, 2] - z, .0025, k=.5)
panes = []
for W, only in ((SCREEN, lambda p: p[:, 1] > 1.3), (W1, wide), (W2, wide)):
    near, body = carve(body, grown(W, .02), ZY, only); pane, seal = carve(near, W, ZY)
    if W is SCREEN: pane, post = split(pane, lambda p: .030 - np.abs(p[:, 0])); body = join([body, post.tint(RED)])
    body = join([body, seal.tint('#232323' if W is not SCREEN else '#2b2322')]); f = onedge(W, ZY); panes.append((pane, (lambda p, f=f: np.minimum(f(p), np.abs(np.abs(p[:, 0]) - .03))) if W is SCREEN else f))
for s in (-1, 1): # the chin windows, and the green ones overhead
    near, body = carve(body, CHIN, ZY, lambda p: (p[:, 0] * s > .0) & (p[:, 1] < 1.3)); pane, rest_ = split(near, lambda p: .16 - p[:, 0] * s); body = join([body, rest_.tint(WHITE)]); f = onedge(CHIN, ZY); panes.append((pane, lambda p, f=f, s=s: np.minimum(f(p), np.abs(p[:, 0] * s - .16))))
    SKY = eased(np.array([(.09, -1.40), (.43, -1.36), (.45, -.93), (.09, -.93)]) * [s, 1], .05); pane, body = carve(body, SKY, (0, 2), lambda p: p[:, 1] > 1.8); panes.append((pane, onedge(SKY, (0, 2))))
inner = body.copy(); q = inner.mid(); inner = inner.pick((q[:, 2] > -2.7) & (q[:, 2] < .62)); inner.v -= inner.n * .03; inner.flip().tint(LINER); wall = ring(.60, 2.1, .76, 3, 3.3, .04, 44, 1.33)
paint += [body, inner, fan(np.column_stack([wall, np.full(44, .60)]), (0, 0, -1), LINER)]
for pane, f in panes: glass.append(M(pane.v - pane.n * .008, pane.n, pane.f, '#ffffff', pane.t)); paint.append(rim(body, f, .03, '#4c4844'))

# ---- On the roof: the fairing over the gearbox and the turbine, its intakes, louvres, and the two stacks.
H = [(-1.46, 2.10, 1.95, .10, 3, 2, 0, 1.97), (-1.42, 2.185, 1.95, .17, 3, 2, 0, 1.97), (-1.28, 2.305, 1.95, .255, 3.2, 2, 0, 1.97), (-1.0, 2.47, 1.95, .325, 3.4, 2, .04, 1.97), (-.65, 2.605, 1.95, .36, 3.6, 2, .08, 1.97), (-.2, 2.66, 1.95, .37, 3.6, 2, .1, 1.97), (.35, 2.645, 1.95, .37, 3.6, 2, .1, 1.97), (.85, 2.57, 1.95, .355, 3.4, 2, .1, 1.97), (1.4, 2.41, 1.95, .31, 3, 2, .06, 1.95), (1.95, 2.205, 1.9, .215, 2.6, 2, 0, 1.92), (2.45, 2.02, 1.85, .12, 2.2, 2, 0, 1.88), (2.7, 1.935, 1.8, .06, 2, 2, 0, 1.85)]
top = hull(H, np.unique(np.concatenate([[-1.46, -1.44, -1.42, -1.36, -1.28, -1.15, -1.0, -.82, -.65, -.42, -.2, .1, .35, .6, .85, 1.1, 1.4, 1.7, 1.95, 2.2, 2.45, 2.7]])), 36, WHITE, .05); _, top = split(top, lambda p: p[:, 1] - 1.96); paint.append(fan(np.column_stack([ring(.10, 2.10, 1.95, 3, 2, 0, 36, 1.97), np.full(36, -1.46)]), (0, 0, -1), WHITE))
IN = eased([(-.98, 2.235), (-.62, 2.235), (-.62, 2.475), (-.86, 2.475)], .05); LOUV = eased([(.20, 2.22), (.72, 2.22), (.70, 2.47), (.20, 2.49)], .03)
for W in (IN,): near, top = carve(top, grown(W, .016), ZY, wide); hole, lip = carve(near, W, ZY); top = join([top, lip.tint('#c6c4bd')]); paint.append(rim(top if False else join([top]), onedge(W, ZY), .06, '#55534e')); hole.v -= hole.n * .055; paint.append(hole.tint('#121211'))
LV, top = carve(top, LOUV, ZY, wide); LV.v -= LV.n * .02; paint.append(LV.tint('#1a1a19')); paint.append(rim(top, onedge(LOUV, ZY), .022, '#4a4844'))
for s in (-1, 1):
    for i in range(6): metal.append(box((s * .358, 2.245 + i * .042, .455), (.012, .028, .50), .003, '#b9bab6', rot('z', s * .55)))
top = outline(top, eased([(-1.02, 2.12), (.10, 2.12), (.10, 2.55), (-.72, 2.55)], .04), ZY, .003, GAP, wide, .002); top = band(top, lambda p: p[:, 2] - .95, .003, GAP, sink=.002); paint.append(top)
q, r = split(top, lambda p: p[:, 1] - 9) ; 
for s in (-1, 1):
    st = [(s * .13, 2.45, .93), (s * .16, 2.66, .98), (s * .20, 2.80, 1.09), (s * .23, 2.875, 1.21)]; o = tube(st, [(.10, .075), (.10, .08), (.10, .085), (.105, .09)], 14, '#46352a', caps=False); i_ = o.copy(); i_.v -= i_.n * .008; i_.flip().tint('#0c0a09'); metal += [o, i_]
# Mast, swash plate, links.
mast = lambda p, c=METAL, seg=14: outward(lathe(p, seg, c, 35, 'y')).move((0, 0, -.2)); metal += [mast([(.001, 2.60), (.13, 2.60), (.13, 2.68), (.075, 2.71), (.05, 2.72), (.05, 2.86), (.12, 2.865), (.125, 2.90), (.05, 2.91), (.038, 2.92), (.038, 3.16), (.001, 3.16)], '#8e9295', 18)]
for a in (.5, .5 + np.pi): metal.append(tube([(.105 * np.cos(a), 2.88, -.2 + .105 * np.sin(a)), (.12 * np.cos(a), 3.12, -.2 + .12 * np.sin(a))], .010, 6, METAL))

# ---- Tail: a fin swept back above and below the boom, the level tailplane half way along, a guard below the little rotor.
fin = plane([(1.18, 5.72, 6.02), (1.24, 5.64, 6.00), (1.84, 5.30, 5.86), (2.05, 5.22, 5.84), (2.95, 5.80, 6.24), (3.04, 5.90, 6.27), (3.08, 6.00, 6.27)], .999, RED, place=lambda a, u, z: (-u + .0, a, z), t=.10, bead=9.); q, r = split(fin, lambda p: 2.62 - p[:, 1]); q.tint(WHITE); q2, r = split(r, lambda p: p[:, 1] - 1.45); fin = join([q, r, q2.tint(WHITE)]); fin = band(fin, lambda p: p[:, 1] - 2.60, .02, GOLD)
stab = plane([(.10, 3.86, 4.28), (.5, 3.865, 4.28), (.93, 3.88, 4.27), (.985, 3.93, 4.25)], .999, RED, place=lambda a, u, z: (a, 1.86 - u * 1.0, z), t=.12, bead=9.); q, r = split(stab, lambda p: .72 - p[:, 0]); stab = join([q.tint(WHITE), r])
metal += [tube([(0, 1.86, 5.35), (0, 1.35, 5.72), (0, 1.16, 6.0), (0, 1.14, 6.22)], .014, 8, '#c8c9c6'), outward(lathe([(.001, -.06), (.05, -.05), (.07, 0), (.07, .10), (.03, .14), (.03, .17), (.001, .17)], 14, METAL, 35, 'x')).scale((-1, 1, 1)).move((-.06, 1.99, 5.62)) ]
skin = join(paint + [fin, both(stab)])
# ---- Skids: two tubes turned up in front, two sprung arches, a step each side.
sk = [(.97, .24, -2.62), (.97, .12, -2.52), (.97, .06, -2.36), (.97, .045, -2.1), (.97, .045, -.5), (.97, .045, 1.12)]; dark = '#2a2d30'; g = [tube(sk, .043, 10, dark), box((.97, .012, -.6), (.06, .024, 2.7), .006, '#55585a')]
for z in (-1.42, .42): g.append(tube([(.97, .07, z), (.955, .22, z), (.89, .42, z), (.76, .58, z), (.55, .675, z), (.28, .715, z), (0, .725, z)], [(.036, .036)] * 7, 10, dark)); g.append(tube([(.97, .045, z - .09), (.97, .045, z + .09)], .056, 10, '#3b3e41'))
g += [tube([(.90, .40, -1.38), (.93, .38, -1.05), (.93, .38, -.3), (.90, .41, .38)], .02, 8, dark), box((.945, .392, -.68), (.10, .012, .75), .004, '#3f4346')]
gear = both(join(g)); metal.append(gear)
# What's bolted on: handles, lamps, aerials, the pitot tube, the wire cutter above the screen, a winch-side mirror.
for s in (-1, 1): metal += [box((s * .678, 1.22, -.90), (.014, .024, .12), .005, '#c9ccce'), box((s * .672, 1.22, .12), (.014, .024, .12), .005, '#c9ccce')] + [ball((s * .665, 1.18, z), (.008, .03, .02), '#3a3532', 8, 5) for z in (-1.66, -.74)]
metal += [outward(lathe([(.001, -.07), (.085, -.07), (.10, -.05), (.10, .03), (.06, .08), (.001, .09)], 16, '#2b2e31', 35)).move((.0, .72, -2.05)), outward(lathe([(.001, -.075), (.08, -.074)], 16, '#e9ecee', 35)).move((0, .72, -2.05)) if False else ball((0, .72, -2.115), (.078, .078, .015), '#dfe5e8', 12, 5), tube([(.12, 1.06, -2.72), (.13, 1.03, -3.05)], .010, 6, METAL), ball((0, 2.10, 4.75), (.045, .06, .045), '#a81912', 10, 7), ball((0, .675, .2), (.05, .05, .05), '#a81912', 10, 7)]
metal += [tube([(0, 2.02, 3.0), (0, 2.42, 3.22)], [.010, .004], 5, '#d8d8d2'), tube([(0, 1.5, 3.1), (0, 1.22, 3.35)], [.010, .005], 5, '#d8d8d2'), tube([(.30, 2.12, .55), (.34, 2.35, .62)], [.009, .004], 5, '#1c1d1e'), slab([(-.20, 0), (.05, 0), (.02, .15), (-.03, .17), (-.05, .05)], .014, .003, '#2b2d2f').turn(rot('y', -np.pi / 2)).move((0, 2.06, -1.55))]
# ---- Inside: floor, a small panel on a pedestal, sticks, two seats, a bench behind, and the pilot on the right.
ins = [box((0, .84, -.68), (.86, .03, 2.45), .004, '#3c3a36'), box((0, 1.06, -1.98), (.30, .5, .34), .03, '#1e2022'), box((0, 1.40, -2.02), (.62, .22, .07), .025, '#17191a', rot('x', -.25)), box((0, 1.515, -2.05), (.66, .02, .22), .008, '#101112', rot('x', -.2))]
for i, x in enumerate((-.23, -.14, -.05, .05, .14, .23)): ins.append(outward(lathe([(.001, .004), (.032, .004), (.040, 0), (.040, -.01)], 10, '#0a0b0b', 30)).turn(rot('x', -.25)).move((x, 1.415, -1.975)))
def put(L, dy): return [m.move((0, dy, 0)) for m in L]
for s in (-1, 1): ins += put(seat(s * .30, -1.22), -.45) + [tube([(s * .30, .85, -1.55), (s * .30, 1.10, -1.60), (s * .30, 1.33, -1.52)], [.014, .012, .02], 6, '#1b1c1d')]
ins += put(seat(0, .10, 1.10), -.45) + put(person(.30, -1.20, '#2f3a33', '#b9b7af'), -.45)
skin = join([skin, join(ins)])
# Letters and the medical mark.
FS = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; w1, w2 = words('RESCUE', .20, FS, slices=.025), words('C-GHLD', .11, FS, slices=.02); L = []
for s in (-1, 1): L += [(w1, (s * .5, 1.795, 3.05), (0, 0, -s), (0, 1, 0), 'heli', (-s, 0, 0), WHITE, .0035, 3.), (w2, (s * .5, 1.875, 4.78), (0, 0, -s), (0, 1, 0), 'heli', (-s, 0, 0), WHITE, .0035, 3.)]
def disc(r, n=28): a = np.arange(n) / n * 2 * np.pi; v = np.vstack([[0, 0, 0], np.column_stack([r * .5 * np.cos(a), r * .5 * np.sin(a), a * 0]), np.column_stack([r * np.cos(a), r * np.sin(a), a * 0])]); return M(v, np.tile([0, 0, 1.], (len(v), 1)), [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [t for i in range(n) for t in ((1 + i, 1 + n + i, 1 + n + (i + 1) % n), (1 + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n))])
def plus(a, b): P = []; F = []; 
def quad(w, h): v = np.array([(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)]); m = M(v, np.tile([0, 0, 1.], (4, 1)), [(0, 1, 2), (0, 2, 3)]); [m := cut(m, m.v[:, 0] - x)[0] for x in np.linspace(-w, w, 4)[1:-1]]; [m := cut(m, m.v[:, 1] - y)[0] for y in np.linspace(-h, h, 4)[1:-1]]; return m
for s in (-1, 1):
    at, ac = (s * .9, 1.28, .765), (0, 0, -s); L += [(q, at, ac, (0, 1, 0), 'heli', (-s, 0, 0), c, o, 3.) for q, c, o in ((disc(.155), WHITE, .003), (disc(.140), '#1a6b3b', .0045), (quad(.095, .032), WHITE, .006), (quad(.032, .095), WHITE, .0062))]

# ---- The blades, about their own middles.
def blades(R, chord, root, c, tipc, t=.11, twist=.0, cone=0., wid=(1,)):
    P = []; S = foil(t, .0, 7, .01); rs = [root, root + .25, R * .3, R * .6, R - .55, R - .30, R - .02, R]; 
    for r in rs: k = .45 if r == root else (.85 if r == R else 1); a = .16 * (1 - r / R) + .05; x = (S[:, 0] - .28) * chord * k; y = S[:, 1] * chord * (1 if r > root else 1.3); P.append(np.column_stack([np.full(len(S), r), y * np.cos(a) - x * np.sin(a) + cone * r, x * np.cos(a) + y * np.sin(a)]))
    m = outward(grid(np.array(P), True, c)); m = join([m, fan(P[0], (-1, 0, 0), c), fan(P[-1], (1, 0, 0), c)])
    for a, b in tipc: m = between(m, 0, a, b, '#d8a81f')
    return m
bl = blades(5.05, .33, .62, '#33363a', [(4.75, 4.98)], cone=-.006); hub = [box((0, 0, 0), (.60, .085, .15), .02, '#9a9ea1'), outward(lathe([(.001, .13), (.05, .125), (.06, .09), (.075, .06), (.075, -.06), (.001, -.06)], 16, '#8b8f92', 35, 'y')), ball((0, 0, 0), (.13, .07, .13), '#8b8f92', 14, 7)]
for s in (-1, 1): hub += [tube([(s * .22, 0, 0), (s * .66, -.003, 0)], [(.055, .05), (.06, .03)], 10, '#85898c'), box((s * .62, -.003, .0), (.16, .05, .17), .012, '#6f7376'), box((s * .36, .0, -.14 * s), (.10, .03, .20), .008, '#85898c')]
rotor = join([bl, bl.copy().turn(rot('y', np.pi))] + hub)
tb = blades(.825, .135, .13, '#d9d8d3', [(.72, .80)], t=.10); tb = between(tb, 0, .40, .56, RED); tail = join([tb, tb.copy().turn(rot('y', np.pi)), box((0, 0, 0), (.30, .05, .06), .01, METAL)]); tail = tail.turn(rot('z', np.pi / 2)) # (turns about x: blades up and down)
G = {'heli': skin, 'heli_metal': join(metal), 'heli_glass': join(glass), 'rotor': rotor, 'tailrotor': tail}
for n, m in G.items(): print(n, len(m.v), len(m.f), m.v.min(0).round(2), m.v.max(0).round(2))
if __name__ == '__main__':
    import pickle; pickle.dump({**G, 'letters': L}, open(HERE + '/work_heli.pkl', 'wb'))
    show = {**G, 'rotor': rotor.copy().turn(rot('y', .5)).move((0, 3.18, -.2)), 'tailrotor': tail.copy().turn(rot('x', .6)).move((-.24, 1.99, 5.62))}
    if '--look' in sys.argv: look('/tmp/shots/he', show, [((5.6, 2.2, -7), (0, 1.5, .4), 46), ((2.6, 1.9, -4.9), (0, 1.5, -1.2), 50), ((-6.5, 2.6, 7.5), (0, 1.7, 1.9), 46), ((3.9, 1.7, -.4), (0, 1.5, -.3), 54)], samples=12)
