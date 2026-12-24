"""Dense sculpts of all he wears, with their colours: work/hi_<name>.npz (V, F, C, and for cloth the light mesh's source).  blender -b --python 4_sculpt.py -- [names]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, pickle, time; from kit import W
import man_form as mf, figure as f; from man_form import *; from sculpt import *; from scipy.sparse import coo_matrix
t0 = time.time(); want = sys.argv[1:]; HD = A([0, HY, 0.])
def mul(p, c, big=.10, mid=.07, fine=.04): return np.tile(rgb(c), (len(p), 1)) * (1 + big * smooth_noise(p, 8, 3) + mid * smooth_noise(p, 24, 7) + fine * noise(p, 90))[:, None]
dash = lambda u, every=.0052: step(-.35, .05, np.sin(u * 2 * np.pi / every))
# ---- the hat: a knitted beanie that follows the skull, folded up at the rim, a little slack at the crown
def hatspace(p):
    o = p - A([0, 1.700, .002]); c, s = np.cos(-.11), np.sin(-.11); y = o[:, 1] * c - o[:, 2] * s; z = o[:, 1] * s + o[:, 2] * c; return np.stack([o[:, 0], y, z], 1)
RX, RZ = .0865, .1105
def shell(q, grow=0.):
    y = q[:, 1]; t = np.clip(y / .098, 0, 1); r = np.clip(1 - t ** 2.5, 0, 1) ** .5; back = .010 * step(.02, .09, y); k = np.hypot(q[:, 0] / (RX + grow), (q[:, 2] - back) / (RZ + grow)); return k, r
def hat3(p):
    q = hatspace(p); x, y, z = q.T; w = .006 * smooth_noise(p, 15, 2) + .0042 * folds(y * 70 + 1.2 * np.sin(np.arctan2(x, -z) * 2), noise(p, 11) * 2) * step(.035, .07, y)
    d = ball(q * [1, 1, 1], A([0, .0, .006]), [RX + .0035, .1015, RZ + .003]); d = smax(d, -y - .001, .003) + w * step(.02, .05, y); a = np.arctan2(x / RX, -z / RZ); return d - .0011 * np.abs(np.sin(a * 30)) ** .8 * step(.1, .08, y)
def band3(p):
    q = hatspace(p); x, y, z = q.T; a = np.arctan2(x / RX, -z / RZ); lo = -.0125 + .0025 * np.sin(a * 2 + 1) ; hi = .0425 + .0025 * np.sin(a * 3) + .0015 * noise(p, 40); k = (np.hypot(x / RX, (z - .003) / RZ) - 1) * .097; m = (lo + hi) / 2; bulge = .0032 * (1 - ((y - m) / .030) ** 2)
    d = smax(np.abs(k - .0042 - bulge * .5) - .0048 - bulge * .5, np.maximum(lo - y, y - hi), .005); return d - .0015 * np.abs(np.sin(a * 37)) ** .8 + .0012 * smooth_noise(p, 26)
def headlamp3(p):
    q = hatspace(p); x, y, z = q.T; k = (np.hypot(x / RX, (z - .003) / RZ) - 1) * .097; st = smax(np.abs(k - .0146) - .0019, np.abs(y - .017) - .0105, .001); fz = -RZ - .0175 + .003
    d = smin(st, box(q, A([0, .017, fz + .004]), [.027, .0175, .006], .004), .003); d = smin(d, box(q, A([0, .017, fz - .005]), [.0225, .0155, .009], .0055), .003); d = smax(d, -np.maximum(np.hypot(x, y - .017) - .0118, z - fz + .0095), .0012); d = smin(d, box(q, A([.0, .034, fz - .003]), [.006, .002, .004], .0015), .0015); return d
def lens3(p): q = hatspace(p); return ball(q, A([0, .017, -RZ - .0215]), [.0112, .0112, .0035])
# ---- gloves with fingers of their own, closed round a handle
def hands(p):
    out = []
    for q in (L, R): fr = f.hand_frame(q); o = p - q['wr']; out.append(np.stack([dot(o, fr[1]), dot(o, fr[0]), dot(o, fr[2])], 1))
    return out
ROW = [(.0310, .0117), (.0103, .0122), (-.0103, .0117), (-.0300, .0104)]
def glove3(p, parts=False):
    best = None
    for o in hands(p):
        x, y, z = o.T; n = len(o); d = np.full(n, 9.); mark = np.zeros(n); wear = np.zeros(n); palm = np.full(n, 9.)
        for i, (zz, r) in enumerate(ROW):
            R0 = .0262 if i < 3 else .0245; an = [3.25, 2.05, .92, -.30]; pt = [A([.030 + np.cos(a) * R0 * 1.03, .088 + np.sin(a) * R0 + (.003 if i in (1, 2) else 0), zz * (1.03 - .05 * j)]) for j, a in enumerate(an)]; g = np.full(n, 9.); at = np.zeros(n)
            for j in range(3):
                ab = pt[j + 1] - pt[j]; t = np.clip((o - pt[j]) @ ab / (ab @ ab), 0, 1); rr = [1.06, 1., .96, .88]; e = np.linalg.norm(o - pt[j] - t[:, None] * ab, axis=1) - r * (rr[j] + (rr[j + 1] - rr[j]) * t); at = np.where(e < g, j + t, at); g = smin(g, e, .003)
            for j in (0, 1, 2): g -= .0014 * np.exp(-(np.linalg.norm(o - pt[j], axis=1) / (r * 1.2)) ** 4)
            g += .0009 * (np.cos((at % 1) * 2 * np.pi * 4) > .3) * np.exp(-((at - np.round(at)) / .14) ** 2) * (at > .3); g -= .0006 * bump(at, 2.5, .05); near = g < d; mark = np.where(near, bump(at, 2.45, .04), mark); wear = np.where(near, np.exp(-((at - np.round(at)) / .15) ** 2), wear); d = smin(d, g, .0018)
            palm = smin(palm, limb(o, pt[0], A([.001, .012, zz * .55]), r * 1.12, .0145), .011)
        ridge = np.zeros(n)
        for zz in (.0205, 0., -.0205): ridge = np.maximum(ridge, bump(z - zz * (.55 + .45 * np.clip(y / .085, 0, 1)), 0, .0016) * step(.022, .032, y) * step(.082, .074, y) * (x < .0))
        palm -= .0011 * ridge; d = smin(d, palm, .006); T = [A([.004, .020, .024]), A([.020, .045, .0455]), A([.044, .064, .0405]), A([.0600, .080, .0225])]; tr = [.0162, .0138, .0126, .0110]; th = np.full(n, 9.); tt = np.zeros(n)
        for j in range(3): ab = T[j + 1] - T[j]; t = np.clip((o - T[j]) @ ab / (ab @ ab), 0, 1); e = np.linalg.norm(o - T[j] - t[:, None] * ab, axis=1) - (tr[j] + (tr[j + 1] - tr[j]) * t); tt = np.where(e < th, j + t, tt); th = smin(th, e, .004)
        th -= .0012 * np.exp(-(np.linalg.norm(o - T[2], axis=1) / .013) ** 4); d = np.where(tt < .9, smin(d, th, .010), smin(d, th, .0025)); d = smin(d, limb(o, A([0, -.012, 0]), A([.001, .020, 0]), .035, .031), .012)
        a = np.arctan2(z, x); cr = np.hypot(x, z) - np.interp(y, [-.060, -.020, .006, .014], [.0585, .0545, .0400, .0385]); cu = smax(np.abs(cr) - .0024, np.maximum(-.058 - y, y - .012), .002) if False else smax(cr, np.maximum(-.058 - y, y - .012), .003); cu -= .0016 * bump(y, -.054, .004) + .0014 * bump(y, .004, .005); cu += .0022 * folds(y * 210 + np.cos(a) * 1.2, noise(o, 28) * 1.5) * bump(y, -.022, .016); whole = smin(d, cu, .004) + .0010 * smooth_noise(o, 55)
        if best is None: best = [whole, mark, wear, ridge, cu - d, y, a]
        else: k = whole < best[0]; best = [np.where(k, u, v) for u, v in zip([whole, mark, wear, ridge, cu - d, y, a], best)]
    return best if parts else best[0]
def col_glove(p, n):
    _, mark, wear, ridge, cu, y, a = glove3(p, True); c = mul(p, '#5b4129', .16, .14, .08); hand = cu > 0; c = lay(c, '#8d6b43', .5 * wear * hand * (.6 + .4 * noise(p, 60))); c = lay(c, '#24170d', .7 * np.maximum(mark, ridge) * hand); c = lay(c, '#3a2817', .75 * ~hand * step(.0, -.004, cu)); st = np.maximum(bump(y, -.046, .0011), bump(y, .0085, .0010)) * dash(a * .05, .006) * ~hand; c = lay(c, '#c2a574', .8 * st); return lay(c, '#4a4033', step(.1, .5, smooth_noise(p, 20, 9)) * .3)
# ---- boots: a welt, a stitched toe cap and counter, a padded collar, creases where the foot bends
def bootpart(p):
    out = []
    for q in (L, R):
        o, outline, s = f.shoe(p, q); a, k = q['ankle'], q['knee']; dn = (k - a) / np.linalg.norm(k - a); out.append((np.sign(p[:, 0]) == s, o, along(p, a, dn), around(p, a, dn, A([0, 0, -1.])), outline))
    return [np.where((out[0][0] if u.ndim == 1 else out[0][0][:, None]), u, v) for u, v in zip(out[0][1:], out[1][1:])]
def bootmarks(p):
    o, t, g, outl = bootpart(p); x, y, z = o.T; low = t < .06; cap = z + .148 + .10 * np.abs(x) ** 1.0 * .6; heel = z - .022 - .35 * np.clip(y - .03, 0, .1); return o, t, g, bump(cap, 0, .0016) * low, bump(heel, 0, .0016) * (y < .115) * (y > .03), low, outl
def boot3(p):
    d = f.boot(p); o, t, g, cap, heel, low, outl = bootmarks(p); x, y, z = o.T
    d -= .0018 * step(-.143, -.150, z + .06 * np.abs(x)) * low + .0016 * step(.018, .026, z - .35 * np.clip(y - .03, 0, .1)) * (y < .115); d += .0012 * np.maximum(cap, heel)
    d -= .0042 * np.exp(-((y - .036) / .0045) ** 2) * step(-.010, -.002, outl); cr = bump(z, -.098, .022) * step(.045, .065, y) * low; d += .0026 * cr * folds(z * 260 + 9 * x, noise(p, 20) * 1.3); d += .0022 * bump(t, .05, .03) * folds(t * 230 + np.cos(g) * 2, noise(p, 22) * 1.4); d -= .0045 * bump(t, .222, .016); return d + .0008 * smooth_noise(p, 60) + .0004 * noise(p, 220)
def col_boot(p, n):
    o, t, g, cap, heel, low, outl = bootmarks(p); x, y, z = o.T; w = smooth_noise(p, 24, 4); c = mul(p, '#4d3524', .14, .16, .10); c = lay(c, '#8a6a47', .55 * step(.15, .6, w) * step(-.12, -.19, z) + .35 * step(.3, .7, smooth_noise(p, 45, 2))); c = lay(c, '#241710', .8 * np.maximum(cap, heel)); st = np.maximum(bump(np.abs(z + .148 + .06 * np.abs(x) - .0045), 0, .0011) * low, bump(y, .0385, .0010) * low); c = lay(c, '#b99c6b', .7 * st * dash(x + y + z * .4, .0055)); c = lay(c, '#2e2016', .5 * bump(t, .222, .016)); mud = step(.075, .030, y + .018 * smooth_noise(p, 30, 5)); return lay(c, '#5e5140', .62 * mud * (.7 + .3 * noise(p, 80)))
def flat(p):
    from scipy.interpolate import PchipInterpolator; out = []
    for q in (L, R):
        o, _, s = f.shoe(p, q); x, y, z = o.T; w = PchipInterpolator([-.215, -.19, -.14, -.08, 0, .05, .078], [.020, .037, .05, .051, .04, .038, .028])(np.clip(z, -.215, .078)) + .004; e = smax(np.abs(x - s * .006 * step(0, -.15, z)) - w, np.maximum(-.217 - z, z - .081), .030); lift = .012 * step(-.13, -.22, z); out.append(smax(smax(e, y - .03 - lift * .6, .006), lift + .008 * bump(z, -.012, .022) - y, .003))
    return np.minimum(*out)
def sole3(p):
    d = flat(p); o, t, g, *_ = bootpart(p); x, y, z = o.T; lug = step(.35, .75, np.abs(np.sin(z * np.pi / .017 + .4 * np.sign(x)))) * step(.018, .012, y) * step(.022, .030, np.abs(x)); return d + .0035 * (1 - lug) * step(.018, .012, y) * step(.022, .030, np.abs(x))
def col_sole(p, n): c = mul(p, '#211d19'); return lay(c, '#5e5140', .55 * step(-.1, .5, smooth_noise(p, 30, 5)))
def laces3(p): return f.laces(p) + .0004 * np.sin((p[:, 0] + p[:, 1]) * 2600)
def col_strap(p, n): c = mul(p, '#38302a', .1, .1, .1); return lay(c, '#5d5347', .35 * step(.2, .6, smooth_noise(p, 20, 3)))
def col_pack(p, n):
    x, y, z = p.T; c = mul(p, '#6a5f45', .16, .12, .05); c = lay(c, '#8b8063', .35 * step(.1, .6, smooth_noise(p, 13, 6))); c = lay(c, '#3f3626', .6 * step(1.09, 1.0, y) + .3 * step(.1, .6, smooth_noise(p, 9, 2))); fr = z > PZ + .09; e = np.maximum(np.abs(x) - .092, np.abs(y - 1.13) - .074); c = lay(c, '#2c2519', fr * .6 * bump(e, .008, .0025)); return lay(c, '#b3a581', .6 * fr * bump(e, 0, .0011) * dash(x + y))
def hood3(p): return f.hood(p) + .0035 * smooth_noise(p, 13, 8)
COAT, DARK = '#75443a', '#5c372f'
def ao(V, N, C, own, rs=((.006, .22), (.02, .26), (.06, .22)), lo=.4): return C * np.clip(shade(own, V, N, rs), lo, 1)[:, None]
def every(p): return np.minimum(f.everything(p, 1), 9)
hx = max(abs(R['wr'][0]) + .17, .5); P = {q[0]: q for q in PARTS}; hb3 = (HD + [-.125, .10, -.17], HD + [.125, .29, .16])
JOBS = dict(hat=(hat3, hb3, .0018, lambda p, n: mul(p, '#3b4a57')), band=(band3, hb3, .0016, lambda p, n: mul(p, '#33414d')), headlamp=(headlamp3, hb3, .0013, lambda p, n: mul(p, '#26231f')), lens=(lens3, hb3, .0012, lambda p, n: mul(p, '#f2f6fa', 0, 0, 0)), glove=(glove3, P['glove'][3], .0015, col_glove), boot=(boot3, P['boot'][3], .0019, col_boot), sole=(sole3, P['sole'][3], .002, col_sole), laces=(laces3, P['laces'][3], .0015, lambda p, n: mul(p, '#9c8a68')), sock=(f.sock, P['sock'][3], .0022, lambda p, n: mul(p, '#7a7060')), hood=(hood3, P['hood'][3], .0035, lambda p, n: mul(p, DARK)),
    harness=(f.harness, P['harness'][3], .0022, col_strap), buckles=(f.buckles, P['buckles'][3], .0014, lambda p, n: mul(p, '#4a4844')), pack=(pack2, P['pack'][3], .003, col_pack), lid=(f.lid, P['lid'][3], .003, lambda p, n: col_pack(p, n) * .82), packstraps=(f.pack_straps, P['packstraps'][3], .0022, col_strap), bedroll=(bedroll2, P['bedroll'][3], .003, lambda p, n: mul(p, '#4b5440')))
# ---- the simulated cloth: made fine and smooth, then given its seams, pockets, stitching and wear
def coat_detail(p, v, n):
    x, y, z = p.T; fr = step(.01, -.03, z); l = np.zeros(len(p)); c = mul(p, COAT, .10, .08, .05); mid = np.abs(x - .006); l += .0042 * step(.033, .030, mid) * fr; st = np.maximum(bump(mid, .0275, .0010), bump(mid, .0215, .0010)) * fr; l -= .0010 * st; edge = bump(mid, .0335, .0020) * fr; stitch = st * dash(y)
    snap = lambda r: step(.0080, .0066, r)
    for yy in (.80, .90, 1.12, 1.21, 1.31, 1.41): r = np.hypot(x - .006, y - yy); l += fr * .0022 * snap(r); c = lay(c, '#6f675a', fr * snap(r)); c = lay(c, '#2c2622', fr * bump(r, .0082, .0009))
    for s in (-1, 1):
        for cx, cy, hw, hh in ((.112, .868, .058, .066), (.098, 1.305, .042, .044)):
            u, w = np.abs(x - s * cx) - hw, y - cy; b_ = np.maximum(u, np.abs(w) - hh); lb = np.maximum(u - .003, np.abs(w - hh + .013) - .021); l += fr * (.0048 * step(.0025, -.0025, b_) + .0040 * step(.002, -.002, lb)); s1 = np.maximum(bump(b_, -.0055, .0010), bump(lb, -.0050, .0010)) * fr; l -= .0010 * s1; stitch = np.maximum(stitch, s1 * dash(x + y)); edge = np.maximum(edge, fr * np.maximum(bump(lb, .0025, .0018) * (w < hh), bump(b_, .0025, .0016))); r = np.hypot(x - s * cx, w - hh + .022); l += fr * .0018 * snap(r); c = lay(c, '#6f675a', fr * snap(r))
    def seam(u, on, w=.0014): nonlocal stitch, edge, l; g_ = bump(u, 0, w) * on; l -= .0024 * g_; edge = np.maximum(edge, .7 * g_); stitch = np.maximum(stitch, bump(np.abs(u) - .0050, 0, .0010) * on * dash(x + y + z))
    body = np.abs(x) < .165; seam(y - 1.362 - .10 * np.abs(x) * fr, body & (y < 1.45)); seam(z - .012, (np.abs(x) > .10) & (np.abs(x) < .235) & (y < 1.22)); seam(x, (z > .05) & (y < 1.36))
    for q in (L, R):
        on = np.sign(x) == np.sign(q['sh'][0]); t = along(p, q['sh'], q['u']); far = on & (np.abs(x) > .15); seam(t - .012, far & (y > 1.27)); e = along(p, q['el'], q['f']); g_ = around(p, q['el'], q['f'], A([0, 0, 1.])); arm = on & (np.abs(x) > .26); seam((g_ + 1.9) * .055, arm & (np.abs(g_ + 1.9) < .4)); cu = arm * step(FORE - .068, FORE - .065, e); l += .0026 * cu; c = lay(c, DARK, .7 * cu); stitch = np.maximum(stitch, arm * bump(e, FORE - .060, .0010) * dash(g_ * .055)); el = arm * step(1.15, 1.0, np.hypot(e / .058, np.angle(np.exp(1j * (g_ - .15))) / .80)); l += .0020 * el; c = lay(c, '#5f3a30', .55 * el); r = np.hypot(e / .058, np.angle(np.exp(1j * (g_ - .15))) / .80); stitch = np.maximum(stitch, arm * bump(r, 1.0, .018) * dash(e + g_ * .05))
    s1 = bump(y, .775, .0011) * (np.abs(x) < .27); l -= .0012 * s1; stitch = np.maximum(stitch, s1 * dash(x + z)); c = lay(c, '#3b201b', .65 * edge); c = lay(c, '#b98d74', .55 * stitch)
    grime = step(.84, .752, y + .02 * smooth_noise(p, 20, 4)) * (np.abs(x) < .28) * .55 + .28 * step(.15, .6, smooth_noise(p, 6, 9)) + .30 * step(.10, .5, smooth_noise(p, 22, 5)) * fr * (y < 1.0); c = lay(c, '#54443a', grime); fade = step(1.30, 1.45, y) * .30; return l, lay(c, '#916a5e', fade)
def trouser_detail(p, v, n):
    x, y, z = p.T; c = mul(p, '#50554f', .10, .10, .05); l = np.zeros(len(p)); s = np.sign(x); ax = np.abs(x); fr = step(.0, -.02, z); side_ = (z - .004); on = ax > .115; g_ = bump(side_, 0, .0015) * on; l -= .0024 * g_; stitch = bump(np.abs(side_) - .005, 0, .0010) * on * dash(y); edge = .7 * g_
    k_ = np.maximum(np.abs(y - .505) - .098, np.abs(ax - .104) - .054); l += .0028 * fr * step(.002, -.002, k_); c = lay(c, '#5f625a', fr * step(.001, -.001, k_) * .55); stitch = np.maximum(stitch, fr * np.maximum(bump(k_, -.0055, .0010), bump(k_, -.0115, .0010)) * dash(x + y)); edge = np.maximum(edge, fr * bump(k_, .0022, .0016)); u, w = np.abs(z - .012) - .052, np.abs(y - .725) - .066; pk = np.maximum(u, w); cg = ax > .12; l += .0046 * cg * step(.0025, -.0025, pk); lb = np.maximum(u - .003, np.abs(y - .775) - .020); l += .0036 * cg * step(.002, -.002, lb); edge = np.maximum(edge, cg * np.maximum(bump(pk, .0025, .0016), bump(lb, .0022, .0016) * (y < .775))); stitch = np.maximum(stitch, cg * bump(lb, -.005, .0010) * dash(z + y))
    c = lay(c, '#262825', .6 * edge); c = lay(c, '#8c8c7c', .5 * stitch); mud = .60 * step(.50, .36, y + .03 * smooth_noise(p, 14, 6)) + .45 * fr * bump(y, .52, .06) * (.6 + .4 * smooth_noise(p, 30, 2)); return l, lay(c, '#5f5443', mud)
def adj(n, F): e = np.concatenate([F[:, [i, (i + 1) % F.shape[1]]] for i in range(F.shape[1])]); m = coo_matrix((np.ones(len(e) * 2, np.float32), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); m.data[:] = 1; return m, np.maximum(np.asarray(m.sum(1)), 1)
def normals(V, F):
    q = V[F]; fn = np.cross(q[:, 2] - q[:, 0], q[:, 3 % F.shape[1]] - q[:, 1]) if F.shape[1] == 4 else np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); N = np.stack([np.bincount(F.ravel(), np.repeat(fn[:, c], F.shape[1]), len(V)) for c in range(3)], 1); return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def cloth(name, detail, levels):
    import bpy; from common import mesh, b, g, fresh
    V, Q, R0 = pickle.load(open(W + name + '_cloth.pkl', 'rb')); fresh()
    if name == 'trousers':
        for q in (L, R): on = np.sign(V[:, 0]) == np.sign(q['sh'][0]); c = q['ankle'] + (q['knee'] - q['ankle']) * ((V[:, 1:2] - .1) / .405); k = step(.42, .365, V[:, 1]) * on; r = np.hypot(V[:, 0] - c[:, 0], V[:, 2] - c[:, 2]); s = 1 - k * np.clip(1 - .062 / np.maximum(r, 1e-6), 0, 1); V[:, 0] = c[:, 0] + (V[:, 0] - c[:, 0]) * s; V[:, 2] = c[:, 2] + (V[:, 2] - c[:, 2]) * s
        k = V[:, 1] < .352; V[k, 1] = .352 + (V[k, 1] - .352) * .1
    o = mesh('t', b(V), Q, attrs={'rest': R0}); o.modifiers.new('s', 'SUBSURF').levels = levels; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; n = len(e.vertices); V = np.empty(n * 3, np.float32); e.vertices.foreach_get('co', V); V = g(V.reshape(-1, 3)).astype(np.float64); R0 = np.empty(n * 3, np.float32); e.attributes['rest'].data.foreach_get('vector', R0); R0 = R0.reshape(-1, 3).astype(np.float64); F = np.empty(len(e.loops), np.int32); e.loops.foreach_get('vertex_index', F); F = F.reshape(-1, 4)
    if name == 'trousers': F = F[V[F][:, :, 1].max(1) < .87]
    N = normals(V, F)
    if (dot(N, V - [0, 1.1, 0]) * (np.abs(V[:, 0]) < .15)).mean() < 0: F = F[:, ::-1]; N = -N
    if name == 'coat': hd = ev(f.harness, V); k = step(.018, .002, hd); sd = ev(lambda p: f.coat(p, False), V); V = V - N * (np.maximum(0, sd + .002) * k)[:, None]; hd = ev(f.hood, V); sd = ev(lambda p: f.coat(p, False), V); V = V - N * (np.maximum(0, sd + .007) * step(.014, .004, hd))[:, None]; N = normals(V, F)
    if levels == 2: np.savez(f'{W}lo_{name}.npz', V=V.astype(np.float32), F=F.astype(np.int32)); return
    lift, C = zip(*[detail(r_, v_, n_) for r_, v_, n_ in zip(np.array_split(R0, 12), np.array_split(V, 12), np.array_split(N, 12))]); lift, C = np.concatenate(lift), np.concatenate(C); m, dg = adj(len(V), F); s = V.astype(np.float32)
    for _ in range(26): s = s * .3 + (m @ s) / dg * .7
    hol = dot(V - s, N); C = C * np.clip(1 + hol * 60, .62, 1.10)[:, None]; C = C + (np.clip(hol * 160 - .15, 0, 1) * .16)[:, None] * (rgb('#b9a99a') - C); V = V + N * lift[:, None]; print('INFO', name, len(V), round(time.time() - t0, 1), flush=True)
    np.savez(f'{W}hi_{name}.npz', V=V.astype(np.float32), F=F.astype(np.int32), C=np.clip(C, 0, 1).astype(np.float32))
for n, a in dict(coat=(coat_detail, 4), trousers=(trouser_detail, 4)).items():
    if not want or n in want: cloth(n, a[0], 2); cloth(n, *a)
def boxes():
    from scipy.spatial import ConvexHull; Vs, Fs, k = [], [], 0
    for c, hw in [((0, 1.03, -.148), (.024, .020, .0065)), ((0, 1.262, -.156), (.013, .0115, .005))] + [((s * .07, y, z), (.013, .010, .005)) for s in (-1, 1) for y, z in ((1.255, .39), (1.09, .40))]:
        hw = A(hw) + .0012; r = .0032; v = A([[a * (hw[0] - (i != 0) * r), b_ * (hw[1] - (i != 1) * r), e * (hw[2] - (i != 2) * r)] for a in (-1, 1) for b_ in (-1, 1) for e in (-1, 1) for i in range(3)]); t = ConvexHull(v).simplices; nn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); f_ = (nn * v[t].mean(1)).sum(1) < 0; t[f_] = t[f_][:, ::-1]; Vs.append(v + A(c)); Fs.append(t + k); k += len(v)
    np.savez(f'{W}lo_buckles.npz', V=np.concatenate(Vs).astype(np.float32), F=np.concatenate(Fs).astype(np.int32))
if not want or 'buckles' in want: boxes()
if not want or 'sole' in want: V, F, N = dense(flat, *P['sole'][3], .003, 5); np.savez(f'{W}lo_sole.npz', V=V.astype(np.float32), F=F.astype(np.int32))
for n, (fn, (lo, hi), h, col) in JOBS.items():
    if want and n not in want: continue
    V, F, N = dense(fn, lo, hi, h, 5); C = np.concatenate([col(a, b_) for a, b_ in zip(np.array_split(V, 8), np.array_split(N, 8))]); C = C if n == 'lens' else ao(V, N, C, fn); np.savez(f'{W}hi_{n}.npz', V=V.astype(np.float32), F=F.astype(np.int32), C=np.clip(C, 0, 1).astype(np.float32)); print('INFO', n, len(V), round(time.time() - t0, 1), flush=True)
print('DONE')
