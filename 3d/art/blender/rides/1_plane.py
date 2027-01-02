"""The floatplane: a strut-braced high-wing bush plane of the Cessna 185's own measures (10.9 m across, 7.9 m long), on floats or on skis."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from hull import *
YEL, WHITE, BLACK, GAP, RED = '#cb8a10', '#bab8ae', '#15171a', '#1b1a18', '#961a12'
LINER, SEAT, METAL, RUBBER = '#8b877c', '#3a3530', '#a9adb0', '#17181a'
paint, metal, glass = [], [], []

# ---- The body: nose bowl, cowling, the slope of the windscreen, a cabin with near upright sides, and a long tail.
T = [(-2.62, 2.02, 1.74, .20, 2.2, 2.2, 0, 1.89), (-2.60, 2.09, 1.67, .29, 2.3, 2.3, 0, 1.89), (-2.54, 2.17, 1.58, .375, 2.5, 2.5, 0, 1.89), (-2.42, 2.225, 1.51, .43, 2.7, 2.7, 0, 1.89), (-2.2, 2.255, 1.45, .463, 2.9, 2.9, 0, 1.89), (-1.8, 2.29, 1.39, .497, 3.1, 3.2, 0, 1.88), (-1.46, 2.325, 1.345, .525, 3.3, 3.6, 0, 1.87),
     (-1.36, 2.36, 1.335, .533, 3.3, 3.8, .02, 1.87), (-1.1, 2.585, 1.315, .55, 3.4, 4.2, .06, 1.87), (-.86, 2.78, 1.30, .562, 3.8, 4.6, .1, 1.87), (-.74, 2.825, 1.295, .566, 4.2, 4.6, .11, 1.87), (-.2, 2.85, 1.285, .575, 4.6, 4.6, .12, 1.87), (.4, 2.85, 1.285, .572, 4.6, 4.6, .12, 1.87), (.78, 2.83, 1.295, .56, 4.4, 4.4, .12, 1.88),
     (1.15, 2.70, 1.325, .53, 3.8, 4, .12, 1.9), (1.6, 2.575, 1.385, .475, 3.2, 3.4, .1, 1.94), (2.2, 2.50, 1.49, .395, 2.8, 3, .06, 1.99), (3.0, 2.455, 1.64, .295, 2.5, 2.7, 0, 2.05), (3.9, 2.425, 1.81, .19, 2.3, 2.4, 0, 2.12), (4.6, 2.40, 1.945, .105, 2.2, 2.2, 0, 2.17), (4.98, 2.375, 2.03, .05, 2, 2, 0, 2.2)]
zs = np.unique(np.round(np.concatenate([[-2.62, -2.61, -2.60, -2.575, -2.54, -2.49, -2.42, -2.32, -2.2, -2.0, -1.8, -1.62, -1.46, -1.42, -1.38, -1.34], np.linspace(-1.27, -.74, 10), [-.55, -.3, 0, .25, .5, .68, .78, .88, 1.0, 1.15, 1.35, 1.6, 1.9, 2.25, 2.7, 3.2, 3.8, 4.35, 4.75, 4.98]]), 4))
body = hull(T, zs, 44, YEL, .09)
zy = lambda p: p[:, [2, 1]]
# White below the line, a black band between, which sweeps up to the tail.
line = PchipInterpolator([-2.7, -1.5, 0, 1.5, 3, 5], [1.83, 1.80, 1.80, 1.845, 1.99, 2.24])
below = lambda p: p[:, 1] - line(p[:, 2])
low, up = split(body, below); low.tint(WHITE); body = band(join([low, up]), lambda p: below(p) - .005, .024, BLACK); body = band(body, lambda p: below(p) + .062, .008, BLACK)
# Ahead of the screen the top of the cowling is flat black, or the sun off it blinds you.
g, body = carve(body, eased([(-.33, -1.44), (.33, -1.44), (.20, -2.50), (-.20, -2.50)], .06), (0, 2), lambda p: p[:, 1] > 2.05); g.tint('#1d1f20'); body = join([g, body])

# Openings: the screen, and the windows of each side.
ZY = (2, 1); wide = lambda p: np.abs(p[:, 0]) > .2
SCREEN = eased([(-1.325, 2.40), (-.985, 2.395), (-.765, 2.765), (-.86, 2.772)], [.0, .03, .03, 0]); W1 = eased([(-.915, 2.285), (-.10, 2.285), (-.10, 2.685), (-.70, 2.685)], .05); W2 = eased([(.0, 2.285), (.73, 2.29), (.70, 2.685), (.0, 2.685)], .06); W3 = eased([(.84, 2.30), (1.40, 2.33), (1.15, 2.585), (.83, 2.665)], .05)
SCREEN = eased([(-1.40, 2.395), (-.985, 2.395), (-.775, 2.755), (-.95, 2.765)], [.0, .03, .02, 0])
DOOR = eased([(-1.03, 1.44), (-.05, 1.44), (-.05, 2.745), (-.765, 2.745), (-1.03, 2.30)], .05); BAG = eased([(.95, 1.62), (1.38, 1.66), (1.38, 2.14), (.95, 2.14)], .04)
for D in (DOOR, BAG): body = outline(body, D, ZY, .0035, GAP, wide, .003)
# Seams where the sheets meet, thin and only a little darker, and the cowling's.
for z in (-2.3, -1.415): body = band(body, lambda p: p[:, 2] - z, .003, GAP if z == -1.415 else None, k=None if z == -1.415 else .35, sink=.002)
body = outline(body, np.array([(-2.3, 1.1), (-1.415, 1.1), (-1.415, 1.92), (-2.3, 1.92)]), ZY, .003, GAP, lambda p: (p[:, 2] > -2.3) & (p[:, 2] < -1.415), .002)
for z in (1.62, 2.3, 3.0, 3.75): body = band(body, lambda p: p[:, 2] - z, .0025, k=.5)
panes = []
for W in (SCREEN, W1, W2, W3):
    only = (lambda p: p[:, 1] > 2.3) if W is SCREEN else wide; near, body = carve(body, grown(W, .016), ZY, only); pane, seal = carve(near, W, ZY); body = join([body, seal.tint('#2a2b2b')]); panes.append((pane, onedge(W, ZY)))
inner = body.copy(); q = inner.mid(); inner = inner.pick((q[:, 2] > -1.34) & (q[:, 2] < 1.55)); inner.v -= inner.n * .03; inner.flip().tint(LINER)
for pane, f in panes: glass.append(M(pane.v - pane.n * .008, pane.n, pane.f, '#ffffff', pane.t)); paint.append(rim(body, f, .03, '#55534e'))
# Air for the engine: an intake each side of the spinner.
for s_ in (-1, 1):
    H = eased(np.array([(.145, 1.855), (.335, 1.865), (.33, 2.035), (.155, 2.03)]) * [s_, 1], .05); _, body = carve(body, H, (0, 1), lambda p: p[:, 2] < -2.35); paint.append(rim(body, onedge(H, (0, 1)), .09, '#8d8b84'))
paint += [body, inner]
for s in (-1, 1):
    for i in range(7): metal.append(box((s * .245, 1.87 + i * .024, -2.44), (.24, .006, .10), .001, '#4b4a47'))
    metal.append(box((s * .245, 1.94, -2.36), (.26, .22, .02), .002, '#141413'))
# The lid on its front and the spinner with the hub's two blades standing behind a blur.
front = [p for p in hull(T, [-2.62], 44).v] if False else None
c0 = ring(.20, 2.02, 1.74, 2.2, 2.2, 0, 44, 1.89); paint.append(fan(np.column_stack([c0, np.full(44, -2.62)]), (0, 0, -1), WHITE))
sp = [(.002, -2.995), (.026, -2.985), (.06, -2.95), (.09, -2.90), (.114, -2.84), (.130, -2.77), (.136, -2.70), (.136, -2.645), (.12, -2.64)]
metal.append(outward(lathe(sp, 22, '#c9ccce', 50)).move((0, 1.9, 0)))
def blade(s):
    P = []
    for r, w, a, t in [(.10, .045, 1.2, .034), (.2, .055, 1.05, .03), (.35, .072, .8, .022), (.55, .08, .62, .017), (.8, .076, .48, .013), (.96, .064, .42, .010), (1.03, .036, .4, .006)]:
        q = foil(.5, 0, 6, 0) - [.5, 0]; x = q[:, 0] * w * 2; y = q[:, 1] * 2 * t * 2; P.append(np.column_stack([np.full(len(q), r), x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)]))
    m = outward(grid(np.array(P), True, '#26282a')); m.c[m.v[:, 0] > .9] = lin('#d2a21e'); return m.turn(rot('z', 0 if s > 0 else np.pi)).move((0, 1.9, -2.72))
prop = [blade(1), blade(-1)]
# Underneath: the air box, the exhaust, cowl flaps.
paint.append(hull([(-2.44, 1.52, 1.47, .06, 3, 3, 0, 1.5), (-2.40, 1.56, 1.38, .13, 3.5, 3.5, 0, 1.47), (-2.1, 1.54, 1.32, .15, 3.5, 3.5, 0, 1.44), (-1.75, 1.5, 1.36, .11, 3, 3, 0, 1.44), (-1.55, 1.42, 1.39, .04, 3, 3, 0, 1.4)], [-2.44, -2.42, -2.40, -2.3, -2.1, -1.9, -1.75, -1.62, -1.55], 20, WHITE)); metal.append(box((0, 1.47, -2.442), (.15, .09, .01), .003, '#1a1a19'))
metal.append(tube([(.27, 1.5, -1.75), (.28, 1.36, -1.68), (.285, 1.27, -1.56), (.285, 1.24, -1.42)], .042, 12, '#5d4a3c')); metal.append(ball((.285, 1.238, -1.415), (.035, .035, .004), '#0b0a09', 10, 5))

WING0 = len(paint)
# ---- Wings: the same section to past the strut, then narrowing; flaps and ailerons pressed into ribs, a clear gap ahead of them.
LE, ROOT, TIP, KINK, SPAN, HINGE = -.86, 1.63, 1.11, 2.75, 5.40, .74
chord = lambda x: np.where(x < KINK, ROOT, ROOT + (TIP - ROOT) * (x - KINK) / (SPAN - KINK)); nose = lambda x: np.where(x < KINK, LE, LE + .13 * (x - KINK) / (SPAN - KINK)); high = lambda x: 2.795 + .030 * x
def strip(xs, sec, c, thin=None, uvk=1.):
    P = []
    for x in xs:
        h = chord(x); q = sec.copy(); k = 1 if thin is None else thin(x); P.append(np.column_stack([np.full(len(q), x), high(x) + q[:, 1] * h * k, nose(x) + q[:, 0] * h]))
    P = np.array(P); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sec, axis=0), axis=1))]) * ROOT; uv = np.stack([np.broadcast_to(np.array(xs)[:, None], P.shape[:2]), np.broadcast_to(s[None], P.shape[:2])], -1); return grid(P, False, c, uv)
fore = foil(.125, .02, 13, .004, HINGE); out = [0, .55, 1.1, 1.9, KINK, 3.4, 4.1, 4.8, 5.2, SPAN]
w = strip(out, fore, YEL); w = w if w.n[np.argmax(w.v[:, 1] - high(w.v[:, 0]))][1] > 0 else w.flip(); w = right_way(w)
for a, b, col in ((4.55, 4.85, WHITE), (4.85, 9, RED)): q, w = split(w, lambda p: np.maximum(a - p[:, 0], p[:, 0] - b)); w = join([q.tint(col), w])
for x in (1.1, 1.9, KINK, 3.6, 4.4): w = band(w, lambda p: p[:, 0] - x, .002, k=.55)
spar = [(x, *(strip([x, x + .01], fore, YEL).v[i] for i in (0, len(fore) - 1))) for x in (0, SPAN)]
back = grid(np.array([[a, (a + b) / 2, b] for _, a, b in spar]), False, '#3b382f'); back.n[:] = (0, 0, 1); paint += [w, right_way(back)]
def moving(x0, x1, c, bead=.095, drop=0.):
    xs = np.arange(int(round((x1 - x0) / bead * 4)) + 1) / 4 * bead + x0; xs *= 1; aft = foil(.125, .02, 7, .004, 1, HINGE + .006); m = strip(xs, aft, c); m = m if m.n[np.argmax(m.v[:, 1] - high(m.v[:, 0]))][1] > 0 else m.flip(); ph = (m.v[:, 0] - x0) / bead * 2 * np.pi
    e = np.clip((m.t[:, 1] - m.t[:, 1].mean()) ** 2 * 60, 0, 1); k = np.sin(np.clip((m.v[:, 2] - nose(m.v[:, 0])) / chord(m.v[:, 0]) - HINGE, 0, .26) / .26 * np.pi) ** .5
    m.v[:, 1] += .0035 * np.cos(ph) * k * np.sign(m.n[:, 1]); m.n[:, 0] += .30 * np.sin(ph) * k; m.n = unit(m.n); m = right_way(m); L = []
    for x in (x0, xs[-1]):
        i = np.abs(m.v[:, 0] - x) < 1e-6; L.append(fan(m.v[i], (-1 if x == x0 else 1, 0, 0), c))
    return join([m] + L)
fl = moving(.64, 2.70, YEL); ai = moving(2.73, 5.12, YEL); q, r = split(ai, lambda p: 4.55 - p[:, 0]); q.tint(WHITE); q2, q = split(q, lambda p: 4.85 - p[:, 0]); q2.tint(RED); ai = join([r, q, q2])
tail0 = strip([0, .62], foil(.125, .02, 7, .004, 1, HINGE), YEL); tail0 = right_way(tail0 if tail0.n[3][1] > 0 or True else tail0); end = strip([5.14, SPAN], foil(.125, .02, 7, .004, 1, HINGE), RED)
for m in (tail0, end):
    if m.n[np.argmax(m.v[:, 1] - high(m.v[:, 0]))][1] < 0: m.flip()
paint += [fl, ai, right_way(tail0), right_way(end)]
# The tip: its section drawn out to a rounded, drooping edge.
full = foil(.125, .02, 13, .004); P = []
for k, (dx, th, in0, in1) in enumerate([(0, 1, 0, 0), (.07, .93, .012, .006), (.13, .74, .05, .02), (.17, .45, .11, .04), (.185, .12, .17, .06)]):
    h = chord(SPAN); u = in0 + full[:, 0] * (1 - in0 - in1); P.append(np.column_stack([np.full(len(u), SPAN + dx), high(SPAN) - .012 * k ** 1.3 + full[:, 1] * h * th, nose(SPAN) + u * h]))
tip = grid(np.array(P), False, RED); tip = tip if tip.n[5][1] > 0 else tip.flip(); paint += [right_way(tip), fan(P[-1], (1, 0, 0), RED)]
metal.append(ball((SPAN + .165, high(SPAN) - .045, nose(SPAN) + .22), (.035, .025, .06), '#b21c14', 10, 7)) # (green to the right, red to the left: below)
# The strut, shaped to slip through the air, with a cuff at each end; fuel caps, a landing light, the pitot tube and the wing's root fairing.
st = [(.555, 1.50, -.80), (.70, 1.575, -.79), (2.44, 2.72, -.42), (2.56, 2.80, -.395)]; paint.append(tube(st, [(.075, .026), (.075, .026), (.075, .026), (.085, .03)], c=WHITE, flat=TEAR, up=(-.5, .8, 0)))
for p, d in ((st[0], (.11, .05)), (st[3], (.12, .05))): a = np.array(p); u = unit(np.array(st[2]) - np.array(st[1])); s = 1 if p is st[0] else -1; paint.append(tube([a - u * s * .05, a + u * s * .10], [(d[0], d[1]), (.085, .032)], c=WHITE, flat=TEAR, up=(-.5, .8, 0)))
metal.append(outward(lathe([(.001, .006), (.03, .006), (.036, 0), (.036, -.02)], 14, '#9ea2a4', 30, 'y')).move((.95, high(.95) + .098, nose(.95) + .55)))
metal += [tube([(2.0, high(2.) - .07, -.72), (2.0, high(2.) - .16, -.74), (2.0, high(2.) - .17, -.98)], [.014, .012, .009], 8, METAL)]
glass.append(None)

wings = paint[WING0:]; del paint[WING0:]
# ---- Tail: the fixed planes, and the moving ones pressed into ribs like the ailerons.
stab = plane([(.07, 3.86, 4.84), (.35, 3.90, 4.845), (1.45, 4.13, 4.80), (1.62, 4.20, 4.77), (1.70, 4.31, 4.72)], .58, YEL, place=lambda a, u, z: (a, 2.30 + u, z)); q, r = split(stab, lambda p: 1.38 - p[:, 0]); stab = join([q.tint(WHITE), r]); tailside = [stab]
fin = plane([(2.38, 3.72, 5.05), (2.55, 3.86, 5.09), (3.45, 4.50, 5.17), (3.62, 4.63, 5.18), (3.70, 4.76, 5.17)], .56, YEL, place=lambda a, u, z: (-u, a, z)); q, r = split(fin, lambda p: 3.30 - p[:, 1] + .12 * (p[:, 2] - 4.5)); fin = join([q.tint(WHITE), r]); fin = band(fin, lambda p: 3.285 - p[:, 1] + .12 * (p[:, 2] - 4.5), .018, BLACK)
# The long low fillet that runs up to the fin from the back of the cabin.
P = []
for z in np.linspace(2.35, 4.15, 9): k = (z - 2.35) / 1.8; h = .02 + .44 * k ** 1.6; w0 = .012 + .03 * k; y0 = 2.40; top = float(np.interp(z, [2.35, 4.15], [2.495, 2.42])); P.append([(s * w0 * (1 - u) ** .6 + 0, y0 + (top + h - y0) * u, z) for s, u in ((-1, 0), (-1, .6), (-1, .93), (1, 1), (1, .93), (1, .6), (1, 0))])
d = grid(np.array(P), False, YEL); d = d if d.n[np.argmax(d.v[:, 0])][0] > 0 else d.flip(); rudder = [fin, right_way(d)]
metal += [ball((0, 3.735, 4.98), (.035, .05, .05), '#a51711', 10, 7), tube([(0, 2.84, .55), (0, 3.15, .66)], [.008, .004], 5, '#c9c9c4'), tube([(0, 2.47, 2.6), (0, 2.78, 2.7)], [.007, .004], 5, '#c9c9c4')]

# ---- In the cabin: floor, panel with its dials, wheels, four seats, and the pilot with a headset on.
ins = [box((0, 1.385, .0), (1.04, .03, 2.5), .004, '#4d483f'), box((0, 2.135, -1.16), (1.0, .36, .05), .02, '#1d1e1f', rot('x', -.12)), box((0, 2.335, -1.20), (1.0, .03, .26), .012, '#121314', rot('x', -.10))]
for i, x in enumerate((-.38, -.27, -.16, -.05, .09, .22, .35)):
    for y in (2.23, 2.12) if i < 4 else (2.20,): ins.append(outward(lathe([(.001, .004), (.036, .004), (.044, 0), (.044, -.01)], 10, '#0b0c0c', 30)).move((x, y, -1.124 + (2.13 - y) * .12)))
for s in (-1, 1): ins += [tube([(s * .26, 2.02, -1.12), (s * .26, 2.02, -.90)], .013, 6, '#b0b2b2'), tube([(s * .26 - .15, 2.09, -.895), (s * .26 - .13, 2.01, -.89), (s * .26, 1.99, -.89), (s * .26 + .13, 2.01, -.89), (s * .26 + .15, 2.09, -.895)], .014, 6, '#141414')]
for s in (-1, 1): ins += seat(s * .26, -.52)
ins += seat(0, .42, .96)
ins += person(-.26, -.50, '#2e3b46', '#4a3a2a'); inside = join(ins)

# ---- Floats: a V bottom with a hard chine and a step halfway, flat decks, struts with spreader bars and wires.
def floatbody():
    st = [(-3.34, .50, .53, .03, .56, .03), (-3.28, .40, .47, .10, .595, .085), (-3.12, .27, .40, .185, .63, .15), (-2.8, .11, .315, .27, .665, .215), (-2.3, 0, .24, .33, .695, .262), (-1.5, -.07, .185, .36, .71, .29), (-.5, -.10, .16, .365, .71, .295), (.30, -.10, .15, .36, .705, .29), (.315, -.005, .165, .357, .705, .29), (1.0, .07, .215, .33, .695, .262), (1.7, .17, .285, .275, .68, .215), (2.3, .285, .365, .195, .66, .15), (2.62, .36, .42, .125, .64, .1), (2.70, .42, .46, .06, .60, .05)]
    V = []
    for z, k, cy, cw, dy, dw in st:
        h = [(0, k), (cw * .33, k + (cy - k) * .28), (cw * .68, k + (cy - k) * .62), (cw, cy), (cw * 1.005, cy + (dy - cy) * .35), (cw * .97, cy + (dy - cy) * .68), (dw + (cw - dw) * .45, dy - (dy - cy) * .10), (dw, dy), (dw * .5, dy + .012), (0, dy + .016)]; V.append([(x, y, z) for x, y in h] + [(-x, y, z) for x, y in h[-2:0:-1]])
    V = np.array(V); S, R = V.shape[:2]; i = np.arange(S - 1)[:, None] * R + np.arange(R)[None]; j = np.arange(S - 1)[:, None] * R + (np.arange(R)[None] + 1) % R; F = np.stack([np.stack([i, j, i + R], -1), np.stack([j, j + R, i + R], -1)], 2).reshape(-1, 3)
    s = np.concatenate([np.zeros((S, 1)), np.cumsum(np.linalg.norm(np.diff(V, axis=1), axis=-1), 1)], 1); t = np.stack([V[..., 2], s], -1)
    m = outward(shade(V.reshape(-1, 3), F, 32, WHITE, t.reshape(-1, 2))); m = join([m, fan(V[0], (0, 0, -1), WHITE), fan(V[-1], (0, 0, 1), WHITE)])
    return m
F = floatbody(); nose_, F = split(F, lambda p: p[:, 2] + 3.02); nose_.tint('#c4860f'); bare, F = split(F, lambda p: p[:, 1] - (.205 + .02 * p[:, 2] + .12 * np.clip((-p[:, 2] - 1.6), 0, 9) ** 1.5)); bare.tint('#8f9497')
walk, F = carve(F, eased([(-.16, -2.2), (.16, -2.2), (.16, 1.5), (-.16, 1.5)], .03), (0, 2), lambda p: p[:, 1] > .6); walk.tint('#2b2c2c'); F = join([nose_, F, walk])
for z in (-2.75, -1.95, -1.1, -.2, .9, 1.7): F = band(F, lambda p: p[:, 2] - z, .0028, k=.5)
fl_paint, fl_metal = [F.move((1.12, 0, 0))], [bare.move((1.12, 0, 0))]
for z in (-2.5, 1.9): fl_metal += [box((1.12, .715 if z < 0 else .695, z), (.05, .03, .05), .006, METAL), tube([(1.03, .745 if z < 0 else .725, z), (1.21, .745 if z < 0 else .725, z)], [.012, .012], 8, METAL)]
for z in (-2.35, -1.5, -.6, .55, 1.3): fl_metal.append(outward(lathe([(.001, .008), (.02, .008), (.026, 0), (.026, -.01)], 10, '#202020', 30, 'y')).move((1.34, .715, z)))
bar = lambda a, b, w=.045, c=WHITE: tube([a, b], [(w, w * .42)] * 2, c=c, flat=TEAR, up=(1, 0, 0) if abs(a[0] - b[0]) < .3 else (0, 0, 1) if False else (0, 1, 0))
FZ, RZ = -1.62, .62
legs = [bar((.44, 1.38, -1.28), (1.12, .70, FZ), .055), bar((.46, 1.33, .42), (1.12, .70, RZ), .05), bar((.44, 1.36, -1.20), (1.12, .70, RZ - .1), .035), tube([(.98, .72, FZ + .05), (.455, 1.34, .36)], .006, 5, METAL)]
for (x, y, z) in ((.44, 1.37, -1.27), (.46, 1.32, .41), (1.12, .705, FZ), (1.12, .705, RZ)): legs.append(box((x, y, z), (.13, .07, .15), .015, METAL))
fl_paint += legs[:3]; fl_metal += legs[3:]
# Water rudders, turned up out of the way of nothing; the step up to the door.
fl_metal += [box((1.12, .36, 2.86), (.014, .42, .24), .004, METAL), tube([(1.12, .52, 2.66), (1.12, .52, 2.84)], .016, 6, METAL), tube([(.60, 1.40, -.62), (.84, 1.16, -.62), (.84, 1.16, -.30), (.60, 1.40, -.30)], .014, 6, METAL), box((.85, 1.165, -.46), (.09, .012, .34), .004, '#2b2c2c')]
floats_p = both(join(fl_paint)); floats_m = both(join(fl_metal)); 
for z in (FZ, RZ): floats_m = join([floats_m, tube([(-1.12, .60, z), (1.12, .60, z)], [(.06, .026)] * 2, c=METAL, flat=TEAR, up=(0, 1, 0))])
for s in (-1, 1): floats_m = join([floats_m, tube([(s * 1.05, .62, FZ), (-s * 1.05, .62, RZ)], .005, 4, METAL)])

# ---- Skis: a broad upturned plate on each leg of sprung steel, and the little one behind.
def ski(w, L, lift, c):
    n = 15; rows = []
    for k in range(n): u = k / (n - 1); z = -L * .52 + L * u; y = .012 + lift * max(0, 1 - u / .28) ** 2 + .03 * max(0, (u - .9) / .1) ** 2; ww = w / 2 * (min(1, .55 + u / .16 * .45)); rows.append([(-ww, y + .03, z), (-ww, y, z), (-ww * .3, y - .012, z), (ww * .3, y - .012, z), (ww, y, z), (ww, y + .03, z), (ww - .008, y + .03, z), (ww - .012, y + .008, z), (-ww + .012, y + .008, z), (-ww + .008, y + .03, z)])
    V = np.array(rows); S, R = V.shape[:2]; i = np.arange(S - 1)[:, None] * R + np.arange(R)[None]; j = np.arange(S - 1)[:, None] * R + (np.arange(R)[None] + 1) % R; F = np.stack([np.stack([i, j, i + R], -1), np.stack([j, j + R, i + R], -1)], 2).reshape(-1, 3); m = outward(shade(V.reshape(-1, 3), F, 35, c)); return m
# It stands tail down on them, and its skis lie flat: so they're shapes of their own, each about its axle (rides.ts has where), and the legs go with the body.
SX, AX, TAILAX = 1.18, (.57, -.95), (1.60, 4.75)
ski1_p, ski1_m = [ski(.34, 2.1, .26, '#41464a').move((0, -.195, 0))], [box((0, -.14, 0), (.10, .07, .5), .01, '#4c5053'), box((0, -.065, 0), (.05, .12, .16), .01, '#4c5053'), ball((0, 0, 0), (.05, .05, .05), '#2b2d2f', 10, 7)]
tail_p, tail_m = [ski(.17, .62, .10, '#41464a').move((0, -.085, 0))], [box((0, -.04, 0), (.05, .07, .16), .008, '#4c5053')]
skis_p = both(tube([(.40, 1.36, -1.02), (.66, 1.18, -1.0), (.98, .78, -.97), (SX - .03, .59, -.95)], [(.055, .02), (.052, .019), (.048, .018), (.04, .018)], c=WHITE, flat=[(-1, -1), (1, -1), (1, 1), (-1, 1)], up=(1, 1, 0)))
skis_m = join([both(join([tube([(SX - .05, .57, -.95), (SX + .06, .57, -.95)], .026, 8, '#55585a'), tube([(SX - .02, .60, -1.0), (.47, 1.42, -1.12)], .006, 5, '#55585a')])), tube([(0, 1.96, 4.18), (0, 1.86, 4.45), (0, 1.72, 4.66), (0, 1.60, 4.75)], [(.03, .012), (.028, .012), (.025, .012), (.022, .012)], flat=[(-1, -1), (1, -1), (1, 1), (-1, 1)], c='#55585a', up=(0, 1, 0))])

P_ = both(join(wings)); rest = [m for m in paint if m is not None]
MM = [m for m in metal]; wingbits = [m for m in MM if m.v[:, 0].min() > .8]; lens = wingbits[0].mirror().tint('#0f7a35') if False else None
right_ = join(wingbits); left_ = right_.mirror(); k = np.abs(left_.v[:, 0]) > 5.4; 
right_.c[right_.v[:, 0] > 5.4] = lin('#12843c')
skin = join(rest + [P_] + [both(join(tailside))] + rudder)
# Letters: on both flanks behind the door, and big across the top of one wing and under the other.
mark, big, LET = words('C-FHLD', .26, slices=.03), words('C-FHLD', .62, slices=.05), []
for k in (1, -1): LET.append((mark, (k * .6, 2.17, 2.30), (0, k * .035, -k), (0, 1, .035), 'plane', (-k, 0, 0), BLACK, .0035, 3.))
LET += [(big, (-3.0, 3.1, -.22), (1, 0, 0), (0, 0, -1), 'plane', (0, -1, 0), BLACK, .0035, .9), (words('C-FHLD', .45, slices=.05), (3.95, 2.72, -.24), (-1, 0, 0), (0, 0, -1), 'plane', (0, 1, 0), BLACK, .0035, .6)]
met = join([m for m in MM if m.v[:, 0].min() <= .8] + [right_, left_] )
handle = [box((s * .583, 2.06, -.16), (.014, .022, .10), .005, '#c9ccce') for s in (-1, 1)]; met = join([met] + handle)
G = {'plane': join([skin, inside]), 'plane_metal': met, 'plane_glass': join([g for g in glass if g is not None]), 'prop': join(prop), 'floats': floats_p, 'floats_metal': floats_m, 'skis': skis_p, 'skis_metal': skis_m, 'ski': join(ski1_p), 'ski_metal': join(ski1_m), 'tailski': join(tail_p), 'tailski_metal': join(tail_m)}
for w_, L_ in (('paint', paint), ('wings', wings), ('rudder', rudder), ('in', [inside]), ('tailside', tailside)): print(w_, [len(m.f) for m in L_ if m is not None])
for n, m in G.items(): print(n, len(m.v), len(m.f), m.v.min(0).round(2), m.v.max(0).round(2))
if __name__ == '__main__':
    import pickle; pickle.dump({**G, 'letters': LET}, open(HERE + '/work_plane.pkl', 'wb'))
    show = {k: v for k, v in G.items() if 'ski' not in k}
    if '--look' in sys.argv: look('/tmp/shots/pl', show, [((6.5, 2.6, -7.5), (0, 1.7, .6), 44), ((2.6, 2.1, -4.6), (0, 1.8, -.9), 50), ((-7.5, 4.2, 6.5), (0, 1.9, .9), 46), ((4.2, 1.9, .3), (0, 2.0, -.1), 50)], samples=12)
