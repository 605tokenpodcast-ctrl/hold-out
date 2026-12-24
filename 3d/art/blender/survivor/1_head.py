"""A real head on the game's survivor: MakeHuman's (CC0) shape, expressions and photo skin, laid out afresh, with beard, brows, lashes, eyes and mouth.
blender -b --factory-startup --python 1_head.py      Reads ../survivor-needs/survivor-needs.blend, writes work/head.blend and work/tex/*.png"""
import sys, os, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/../survivor-needs']; sys.path.append(HERE + '/../pylibs')
import bpy, numpy as np, mh, headkit as k, needs; from scipy.spatial import cKDTree; from scipy.interpolate import RBFInterpolator; from scipy.ndimage import gaussian_filter, map_coordinates; from mathutils import Vector; from mathutils.bvhtree import BVHTree
A, b, g, step, bump = np.array, k.b, k.g, k.step, k.bump; W = HERE + '/work/'; os.makedirs(W + 'tex', exist_ok=True); T0 = time.time(); tick = lambda *s: print('TICK', *s, round(time.time() - T0, 1), flush=True); R = np.random.default_rng(4)
bpy.ops.wm.open_mainfile(filepath=HERE + '/../survivor-needs/survivor-needs.blend'); D, S = bpy.data, bpy.context.scene; O = D.objects; rig = O['rig']; HY = 1.55; lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.clip(c, 0, 1) + .055) / 1.055) ** 2.4)
rig.animation_data.action = None
for pb in rig.pose.bones: pb.matrix_basis.identity()
S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'
def load(path):
    i = D.images.load(path); w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); D.images.remove(i); return a.reshape(h, w, 4).astype(float)            # row 0 at the bottom, like picture places
def take(im, uv, order=1): h, w = im.shape[:2]; c = [np.clip(uv[:, 1] * h - .5, 0, h - 1), np.clip(uv[:, 0] * w - .5, 0, w - 1)]; return np.stack([map_coordinates(im[..., q], c, order=order, mode='nearest') for q in range(im.shape[2])], 1)
# ---- who he is: about forty, lean, weathered
WHO = {**mh.macro(.34, muscle=.62, weight=.42), **mh.both('cheek/*-cheek-bones-incr', .45), **mh.both('cheek/*-cheek-volume-decr', .35), 'chin/chin-bones-incr': .35, 'chin/chin-prominent-incr': .25, 'nose/nose-hump-incr': .35, 'nose/nose-width2-incr': .2, 'nose/nose-scale-depth-incr': .2, 'forehead/forehead-temple-decr': .2, 'head/head-rectangular': .25, 'eyebrows/eyebrows-trans-down': .25, 'eyebrows/eyebrows-trans-forward': .3, **mh.both('eyes/*-eye-bag-incr', .35), 'mouth/mouth-laugh-lines-in': .3, 'mouth/mouth-lowerlip-volume-decr': .25, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-trans-up': .0}
V0, T, G = mh.load(); base = mh.add(V0, WHO); raw = mh.game(base); fit_ball = lambda v: (lambda s_: (s_[:3], float(np.sqrt(s_[3] + s_[:3] @ s_[:3]))))(np.linalg.lstsq(np.c_[2 * v, np.ones(len(v))], (v ** 2).sum(1), rcond=None)[0]); balls = {s: fit_ball(raw[np.unique(G[f'helper-{c}-eye'][0])]) for s, c in ((-1, 'l'), (1, 'r'))}; eyeC = {s: balls[s][0] for s in balls}; print('EYEBALLS', balls); off = A([0, 1.65, -.0735]) - (eyeC[-1] + eyeC[1]) / 2; P = raw + off; EYEC = {s: eyeC[s] + off for s in eyeC}; print('EYES', {s: v.round(4) for s, v in EYEC.items()})
def moved(mix): return mh.game(mh.add(base, mix)) - raw
F, U = G['body']; keep = ((P[F, 1] > 1.425).all(1)) & ((np.abs(P[F, 0]) < .105 + .0 * P[F, 1]).all(1)); F, U = F[keep], U[keep]; cu = T[U].mean(1)
part = np.where((cu[:, 0] < .17) & (cu[:, 1] > .5) & (cu[:, 1] < .7), 1, np.where((cu[:, 0] > .74) & (cu[:, 1] < .16), 2, np.where(cu[:, 0] > .62, 0, 3)))          # 0 head, 1 eye sockets, 2 inside the mouth, 3 neck and chest
lidv = np.intersect1d(F[part == 0], F[part == 1]); lipv = np.intersect1d(F[part == 0], F[part == 2]); print('PARTS', np.bincount(part), 'lid edge', len(lidv), 'lip edge', len(lipv))
# ---- landmarks, to carry over everything painted by place on the old head
lipP = P[lipv]; mc = lipP[np.abs(lipP[:, 0]) > np.abs(lipP[:, 0]).max() - .0015]; corner = A([np.abs(mc[:, 0]).mean(), mc[:, 1].mean(), mc[:, 2].mean()]); mid = lipP[np.abs(lipP[:, 0]) < .006].mean(0) * [0, 1, 1]
hv = np.unique(F[part == 0]); H = P[hv]; front = H[(np.abs(H[:, 0]) < .003) & (H[:, 1] < 1.65) & (H[:, 1] > mid[1])]; tip = front[front[:, 2].argmin()] * [0, 1, 1]; ear = H[H[:, 0].argmax()]
def peak(name): i, d = mh.target(name); j = i[np.linalg.norm(d, axis=1).argsort()[-6:]]; q = P[j].mean(0); return q * [np.sign(q[0]) or 1, 1, 1]
chinv = H[(np.abs(H[:, 0]) < .003) & (H[:, 1] < mid[1] - .02) & (H[:, 1] > mid[1] - .065)]; chin = chinv[(chinv @ A([0, -.6, -.8])).argmax()] * [0, 1, 1]; brow = peak('expression/units/caucasian/eyebrows-right-up'); cheek = peak('cheek/r-cheek-bones-incr'); print('MARKS corner', corner.round(4), 'mid', mid.round(4), 'tip', tip.round(4), 'ear', ear.round(4), 'chin', chin.round(4), 'brow', brow.round(4), 'cheek', cheek.round(4))
new = [EYEC[1], tip, corner, mid, chin, ear, brow, cheek, A([.0, 1.735, H[(np.abs(H[:, 0]) < .004) & (np.abs(H[:, 1] - 1.735) < .01), 2].min()]), A([0, 1.47, -.03]), A([.055, 1.47, .03])]
old = [k.EYE, [0, .07, -.1095], [.0215, .0402, -.081], [0, .0402, -.0895], [0, .004, -.081], [.0865, .088, .02], [.029, .1295, -.081], [.045, .076, -.068], [0, .172, -.078], [0, -.08, -.025], [.05, -.08, .03]]
new, old = A(new), A(old) + [0, HY, 0]; m2 = new[:, 0] > .001; new2 = np.concatenate([new, new[m2] * [-1, 1, 1]]); old2 = np.concatenate([old, old[m2] * [-1, 1, 1]]); rbf = RBFInterpolator(new2, old2 - new2, kernel='thin_plate_spline', smoothing=1e-7); back = lambda p: p + np.concatenate([rbf(q) for q in np.array_split(p, len(p) // 40000 + 1)])
# ---- where the lips, the beard and the short hair are, on this face
liptree = cKDTree(P[lipv]); wide = corner[0] + .001
def lipmask(p): d = liptree.query(p)[0]; r = np.sqrt(np.clip(1 - (np.abs(p[:, 0]) / wide) ** 2, 0, 1)); h = np.where(p[:, 1] > mid[1], .0068, .0092) * r; return step(h + .0009, h - .0009, d) * (np.abs(p[:, 0]) < wide)
def beardmask(p):
    x, y, z = p.T; ax = np.abs(x); w = .0045 * k.noise(p, 160) + .004 * k.noise(p, 420); up = mid[1] + np.interp(ax, [0, .024, .034, .048, .060, .070, .076], [-.012, -.002, .004, .017, .036, .060, .070]); ch = step(up + .009, up - .007, y + w) * step(.016, .004, z + w) * step(1.492, 1.512, y + w)
    base_ = tip[1] - .0125; line = base_ - .42 * np.clip(ax - .008, 0, 1); ta = step(line + .0015, line - .002, y + w * .5) * step(.031, .025, ax) * (z < mid[2] + .02) * (y > mid[1] - .004); patch = bump(np.hypot(ax / .016, (y - mid[1] + .0125) / .004), 0, 1) * .55; d = np.maximum(ch * (1 - patch), ta); return np.clip(d, 0, 1) * (1 - lipmask(p))
def hairmask(p):
    x, y, z = p.T; ax = np.abs(x); w = .004 * k.noise(p, 150) + .003 * k.noise(p, 420); e = np.linalg.norm((np.stack([ax, y, z], 1) - ear) / [.020, .036, .024], axis=1); back_ = step(.014, .030, z + w) * step(1.565, 1.60, y + w - .25 * np.clip(.05 - z, 0, .05)); burn = step(-.022, -.012, z + w + .12 * (y - 1.65)) * step(1.625, 1.645, y + w) * step(.05, .058, ax); return np.maximum(back_, burn) * step(.85, 1.1, e)
# ---- what's never seen goes: under the hat, deep in the sockets, down the throat
ey = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1); hat_y = lambda p: 1.722 + .02 * step(-.02, -.09, p[:, 2]) * 0; c = P[F].mean(1); deep = (part == 1) & (np.min([np.linalg.norm(P[F].mean(1)[:, None] - P[lidv][None, i::7], axis=2).min(1) for i in range(7)], 0) > .0055); throat = (part == 2) & (c[:, 2] > mid[2] + .045); crown = (c[:, 1] > 1.752) & (part == 0); low = (part == 3) & ((c[:, 1] < 1.455) | ((c[:, 1] < 1.51) & (np.hypot(c[:, 0], c[:, 2] - .012) > .066))); go = deep | throat | crown | low; F, U, part = F[~go], U[~go], part[~go]; print('KEPT', len(F), 'quads', np.bincount(part))
# ---- the picture places: the head turned upright and the face given the most room; neck and mouth in the corners
uv = T.copy(); UV = np.zeros(U.shape + (2,)); q = T[U]
hd = part == 0; s = (q[..., 1] - .4844) / .327; along = q[..., 0]; sx = np.sign(s) * np.abs(s) ** .78; lo_, hi_ = along[hd].min(), along[hd].max(); UV[hd] = np.stack([.5 - .492 * sx, .235 + .755 * (1 - (along - lo_) / (hi_ - lo_))], -1)[hd]
def fit(sel, x0, y0, x1, y1): r = q[sel].reshape(-1, 2); a, c_ = r.min(0), r.max(0); k_ = min((x1 - x0) / (c_[0] - a[0]), (y1 - y0) / (c_[1] - a[1])); UV[sel] = (q[sel] - a) * k_ + [x0, y0]
fit(part == 3, .01, .01, .62, .225); fit(part == 2, .66, .01, .99, .11); e_ = (part == 1) & (q[:, 0, 0] < .082); fit(e_, .66, .125, .74, .225); fit((part == 1) & ~e_, .76, .125, .84, .225)
# corners: one for each spot on the head that has one place on the picture
key = np.concatenate([F.reshape(-1, 1), U.reshape(-1, 1)], 1); _, first, inv = np.unique(key[:, 0] * 100000 + key[:, 1], return_index=True, return_inverse=True); print('CORNERS', len(first))
use, FF = np.unique(F, return_inverse=True); FF = FF.reshape(F.shape); LV = P[use]
def newmesh(name, V, F, mat=None, col=None, uv=None, tri=True):
    if name in O: D.objects.remove(O[name])
    me = D.meshes.new(name); fl = [tuple(dict.fromkeys(f)) for f in np.asarray(F).tolist()]; me.from_pydata(b(V).tolist(), [], fl)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); flat = [uv[i][list(f_).index(v)] for i, (f_, t) in enumerate(zip(np.asarray(F).tolist(), fl)) for v in t]; l.data.foreach_set('uv', np.asarray(flat, np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(fl), bool))
    if col is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(V), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel())
    if mat: me.materials.append(mat)
    o = D.objects.new(name, me); S.collection.objects.link(o); return o
def hang(o, weights):
    for n, w in weights.items():
        vg = o.vertex_groups.new(name=n); w = np.round(np.broadcast_to(w, len(o.data.vertices)), 2)
        for v in np.unique(w):
            if v > 0: vg.add(np.nonzero(w == v)[0].tolist(), float(v), 'REPLACE')
    o.modifiers.new('rig', 'ARMATURE').object = rig; o.parent = rig
def shapes(o, V, K):
    o.shape_key_add(name='Basis', from_mix=False)
    for n, d in K.items():
        if np.abs(d).max() < 1e-5: continue
        s_ = o.shape_key_add(name=n, from_mix=False); s_.data.foreach_set('co', np.asarray(b(V + d), np.float32).ravel()); s_.slider_max = 1.5; s_.value = 0.
lo = newmesh('face', LV, FF, uv=UV); lo.modifiers.new('t', 'TRIANGULATE').quad_method = 'SHORTEST_DIAGONAL'; bpy.context.view_layer.objects.active = lo; bpy.ops.object.modifier_apply(modifier='t'); print('TRIANGLES', len(lo.data.polygons))
# ---- how it moves
X = 'expression/units/caucasian/'; lr = lambda n, k_=1.: {X + n.replace('*', 'left'): k_, X + n.replace('*', 'right'): k_}
MIX = dict(jawOpen={X + 'mouth-open': .85}, lidL={X + 'eye-left-closure': 1.}, lidR={X + 'eye-right-closure': 1.}, squint={**lr('eye-*-slit', .75), **lr('nose-*-elevation', .12)}, lidsWide=lr('eye-*-opened-up', .8),
    browSad={**lr('eyebrows-*-inner-up', 1.), **lr('eyebrows-*-down', .1), **lr('eye-*-closure', .12)}, browAngry={**lr('eyebrows-*-down', 1.), X + 'nose-compression': .4, **lr('eye-*-slit', .15)}, browUp={**lr('eyebrows-*-up', .75), **lr('eyebrows-*-extern-up', .25)},
    mouthSad={X + 'mouth-depression': .85, X + 'mouth-compression': .2, X + 'mouth-elevation': .0}, mouthSmile={X + 'mouth-corner-puller': .8, **lr('eye-*-slit', .15), **mh.both('cheek/*-cheek-volume-incr', .3)}, grit={X + 'mouth-retraction': .5, X + 'mouth-parling': .45, X + 'neck-platysma': .4, **lr('nose-*-elevation', .35)},
    gaunt={**mh.both('cheek/*-cheek-volume-decr', .9), **mh.both('cheek/*-cheek-inner-decr', .6), **mh.both('cheek/*-cheek-bones-incr', .5), 'forehead/forehead-temple-decr': .6, 'head/head-fat-decr': .5, **mh.both('eyes/*-eye-bag-incr', .5), **mh.both('eyes/*-eye-push2-in', .4)}, cheeksFull={**mh.both('cheek/*-cheek-volume-incr', .8), **mh.both('cheek/*-cheek-inner-incr', .6), X + 'mouth-compression': .4})
MOVE = {n: moved(m) for n, m in MIX.items()}; K = {n: d[use] for n, d in MOVE.items()}; print('MOVES mm', {n: round(float(np.linalg.norm(d, axis=1).max() * 1000), 1) for n, d in K.items()})
# ---- the picture, dot by dot: where on the skin photograph, and where on the head
PX = int(os.environ.get("PX", 2048)); me = lo.data; tri = np.array([p.vertices[:] for p in me.polygons]); luv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', luv); luv = luv.reshape(-1, 3, 2)
srcOf = {}
for f, u, n_ in zip(FF, U, UV):
    for v, t_, w_ in zip(f, u, n_): srcOf[(int(v), round(float(w_[0]), 5), round(float(w_[1]), 5))] = T[t_]
ks = [(int(v), round(float(a[0]), 5), round(float(a[1]), 5)) for f, l in zip(tri, luv.astype(float)) for v, a in zip(f, l)]
def find(q_):
    if q_ in srcOf: return srcOf[q_]
    return min(((abs(z[1] - q_[1]) + abs(z[2] - q_[2]), c_) for z, c_ in byv[q_[0]]), key=lambda t_: t_[0])[1]
byv = {}
for z, c_ in srcOf.items(): byv.setdefault(z[0], []).append((z, c_))
suv = A([find(q_) for q_ in ks]).reshape(-1, 3, 2); nv = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', nv); nv = g(nv.reshape(-1, 3))
px, py, bw, ti = [], [], [], []
for i, t in enumerate(luv.astype(float) * PX - .5):
    x0, y0 = np.floor(t.min(0) - 1).astype(int); x1, y1 = np.ceil(t.max(0) + 1).astype(int); X_, Y_ = np.meshgrid(np.arange(max(0, x0), min(PX - 1, x1) + 1), np.arange(max(0, y0), min(PX - 1, y1) + 1)); X_, Y_ = X_.ravel(), Y_.ravel(); (ax, ay), (bx, by), (cx, cy) = t; den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-9: continue
    u = ((by - cy) * (X_ - cx) + (cx - bx) * (Y_ - cy)) / den; v = ((cy - ay) * (X_ - cx) + (ax - cx) * (Y_ - cy)) / den; w = 1 - u - v; ok = (u > -.02) & (v > -.02) & (w > -.02); px.append(X_[ok]); py.append(Y_[ok]); bw.append(np.stack([u, v, w], 1)[ok]); ti.append(np.full(ok.sum(), i))
px, py, bw, ti = map(np.concatenate, (px, py, bw, ti)); pp = (LV[tri[ti]] * bw[..., None]).sum(1); ps = (suv[ti] * bw[..., None]).sum(1); pn = (nv[tri[ti]] * bw[..., None]).sum(1); tick(len(px), 'dots')
def picture(name, val, data, px_=PX):
    im = np.zeros((PX, PX, 3), np.float32); has = np.zeros((PX, PX), bool); im[py, px] = val; has[py, px] = True; from scipy.ndimage import distance_transform_edt; ix = distance_transform_edt(~has, return_distances=False, return_indices=True); im = im[ix[0], ix[1]]
    i = D.images.new(name + '_new', PX, PX, alpha=False); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; i.pixels.foreach_set(np.dstack([im, np.ones((PX, PX), np.float32)]).ravel()); i.filepath_raw = W + 'tex/' + name + '.png'; i.file_format = 'PNG'; i.save(); return i
SK = mh.MH + 'skins/'; mid_, old_, yng = (load(SK + n)[..., :3] for n in ('middleage_caucasian_male/middleage_lightskinned_male_diffuse.png', 'old_caucasian_male/old_lightskinned_male_diffuse.png', 'young_caucasian_male/young_lightskinned_male_diffuse.png'))
cm, co = take(mid_, ps), take(old_, ps); hp = lambda im, s_: im - gaussian_filter(im, s_); lum = lambda im: im @ A([.3, .59, .11]); wr = hp(lum(old_), 7) * 1. + hp(lum(mid_), 7) * .4; wrinkle = take(wr[..., None], ps)[:, 0]
obv = back(LV); ob = (obv[tri[ti]] * bw[..., None]).sum(1); o = ob - [0, HY, 0]; col = cm * .52 + co * .48; mean = gaussian_filter(mid_, (30, 30, 0)); L = col @ A([.3, .59, .11])
col = (col - .66) * 1.12 + .66; col = np.clip(col, 0, 1); col = col * A([.86, .775, .725]) ; m_ = np.stack([np.abs(o[:, 0]), o[:, 1], o[:, 2]], 1); fr = step(-.02, -.045, o[:, 2]); near = lambda c_, r_: bump(np.linalg.norm((m_ - A(c_)) / A(r_), axis=1), 0, 1)
red = np.clip(.8 * near([.045, .072, -.068], [.022, .017, .03]) + .9 * near([0, .068, -.108], [.015, .014, .02]) + .55 * bump(np.linalg.norm(np.stack([np.abs(pp[:, 0]), pp[:, 1], pp[:, 2]], 1) - ear, axis=1), 0, .02), 0, 1) * (1 + .35 * k.noise(pp, 90)); col = col * (1 - np.outer(np.clip(red, 0, 1), [.05, .22, .21])); blot = k.noise(pp, 45) * .6 + k.noise(pp, 130) * .4; col = col * (1 + np.outer(blot, [.03, .05, .05])); fre = np.clip((k.noise(pp, 520) - .55) * 3, 0, 1) * near([.03, .085, -.07], [.05, .06, .05]); col = col * (1 - np.outer(fre, [.16, .25, .28]))
sun = step(.10, .16, o[:, 1]) * fr; col = col * (1 - np.outer(sun, [.02, .05, .06])); col = col * (1 + np.clip(wrinkle, -.12, .05) * 1.1)[:, None]
# lips by the photograph and the shape; the shadow of the beard; hair cut short at the sides
lipd = cKDTree(P[lipv]).query(pp)[0]; LIP = lipmask(pp); col = col * (1 - np.outer(LIP * .5, [.12, .26, .22]))
bm = beardmask(pp); skinside = hairmask(pp); grain = np.clip(.5 + .75 * k.noise(pp * [1, .16, 1], 1500) + .45 * k.noise(pp * [1, .2, 1], 800, 9), 0, 1.2); hairc = A([.29, .185, .125]); kb = np.clip(bm * 1.05 * (.42 + .62 * grain), 0, .95); col = col * (1 - kb[:, None]) + hairc * (.75 + .5 * grain)[:, None] * kb[:, None]; ks_ = np.clip(skinside * (.55 + .5 * grain), 0, .95); col = col * (1 - ks_[:, None]) + hairc * .85 * ks_[:, None]
# ---- the eyelids: the photograph's fold shadow and lashes sit on skin that shows when the eye shuts, so that is painted back to skin, with a thin dark line of lashes
def lidpaint(c):
    lv = P[lidv]; c = c.copy()
    for s_ in (-1, 1):
        e = lv[np.sign(lv[:, 0]) == s_]; m = (e.min(0) + e.max(0)) / 2; h = (e[:, 0].max() - e[:, 0].min()) / 2; u = (pp[:, 0] - m[0]) / h; w = pp[:, 1] - m[1]; near = step(1.30, .95, np.abs(u)) * step(-.0085, -.0045, w) * step(.0165, .0110, w) * (pp[:, 2] < m[2] + .02)
        ring = near * 0 + step(1.9, 1.5, np.abs(u)) * step(-.024, -.018, w) * step(-.010, -.014, w) * (pp[:, 2] < m[2] + .02); sk = np.median(c[ring > .5], 0) * [.90, .84, .84]; lum = c @ A([.3, .59, .11]); t = sk @ A([.3, .59, .11]); k_ = near * np.clip((t - lum) / t * 2.6 + .25, 0, .93); c = c * (1 - k_[:, None]) + (sk * (1 + .06 * (lum / t - 1))[:, None]) * k_[:, None]
        q, _ = cKDTree(e).query(pp); up = step(-.002, .001, w); c = c * (1 - (.72 * step(.0017, .0004, q) * (.35 + .65 * up) * (np.abs(u) < 1.2))[:, None]) ; print('LIDS', s_, m.round(4), round(h, 4), int((near > .5).sum()), sk.round(3))
    return c
# ---- brows from MakeHuman's own strip of hairs, laid on the skin
def clo(folder, name):
    V, T_, G_ = mh.load(folder + name + '.obj'); f_, u_ = next(iter(G_.values())) if len(G_) else (None, None); rows, sc, on = [], {}, False
    for l in open(folder + name + '.mhclo', encoding='utf-8', errors='replace'):
        q_ = l.split()
        if not q_: continue
        if q_[0] in ('x_scale', 'y_scale', 'z_scale'): sc[q_[0][0]] = (int(q_[1]), int(q_[2]), float(q_[3]))
        elif q_[0] == 'verts': on = True
        elif on and (q_[0].lstrip('-').isdigit()): rows.append([float(v) for v in q_] if len(q_) == 9 else [float(q_[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif on and rows: break
    r_ = A(rows); I = r_[:, :3].astype(int); s_ = A([abs(base[sc[c_][0]][j] - base[sc[c_][1]][j]) / sc[c_][2] if c_ in sc else 1. for j, c_ in enumerate('xyz')]); return mh.game((base[I] * r_[:, 3:6, None]).sum(1) + r_[:, 6:9] * s_) + off, T_, f_, u_
bd = mh.MH + 'eyebrows/eyebrow003/'; print('BROW FILES', os.listdir(bd)); bV, bT, bF, bU = clo(bd, 'eyebrow003'); bimg = load(bd + next(n for n in os.listdir(bd) if n.lower().endswith('.png') and 'thumb' not in n)); s1 = np.linspace(.02, .98, 26); uu, vv = map(np.ravel, np.meshgrid(s1, s1)); wq = np.stack([(1 - uu) * (1 - vv), uu * (1 - vv), uu * vv, (1 - uu) * vv], 1); bP = np.einsum('sk,fkc->fsc', wq, bV[bF]).reshape(-1, 3); bA = take(bimg, np.einsum('sk,fkc->fsc', wq, bT[bU]).reshape(-1, 2)); dd, jj = cKDTree(bP).query(pp); al = bA[jj, 3] * step(.0045, .0005, dd) * .62; print('BROWS', len(bV), 'alpha', al.max().round(2), 'y', bP[:, 1].min().round(3), bP[:, 1].max().round(3)); col = lidpaint(col); col = col * (1 - al[:, None]) + (A([.17, .115, .08]) * (.8 + .5 * grain)[:, None]) * al[:, None]
ip = part[0] * 0; inmouth = (cKDTree(P[np.unique(F[part == 2])]).query(pp)[0] < .0004) & (py < PX * .12); col = np.where(inmouth[:, None], A([.36, .12, .11]) * (.4 + .6 * step(mid[2] + .03, mid[2], pp[:, 2]))[:, None], col)
# soft shade in the hollows
hi = newmesh('hi', LV, FF, uv=UV); hi.modifiers.new('s', 'SUBSURF').levels = 3; bpy.context.view_layer.objects.active = hi; bpy.ops.object.modifier_apply(modifier='s'); hm = hi.data; HV = np.empty(len(hm.vertices) * 3, np.float32); hm.vertices.foreach_get('co', HV); HV = g(HV.reshape(-1, 3)).astype(float)
tree = cKDTree(pp); dn, jn = tree.query(HV); hn = np.empty(len(HV) * 3, np.float32); hm.vertices.foreach_get('normal', hn); hn = g(hn.reshape(-1, 3)); lift = np.clip(wrinkle[jn], -.12, .06) * .0062 * (1 - bm[jn] * .7); crease = -.0004 * bump(np.abs(ob[jn][:, 0]), 0, .004) * 0; hm.vertices.foreach_set('co', np.asarray(b(HV + hn * lift[:, None]), np.float32).ravel()); hm.update(); tick('fine head', len(HV))
bv = BVHTree.FromPolygons([Vector(v_) for v_ in LV], [tuple(dict.fromkeys(f)) for f in FF.tolist()]); dirs = R.normal(size=(48, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; ao = np.zeros(len(LV))
for i, (p, n) in enumerate(zip(LV, nv)):
    ds = np.where((dirs @ n)[:, None] < 0, -dirs, dirs); ao[i] = np.mean([1 if bv.ray_cast(Vector(p + n * .0008), Vector(d_), .035)[0] is None else 0 for d_ in ds])
pa = (ao[tri[ti]] * bw).sum(1); col = col * (.62 + .38 * np.clip(pa * 1.1, 0, 1))[:, None] ** 1.15; tick('shade', ao.min(), ao.mean())
face_i = picture('face', np.clip(col, 0, 1), False); out_ = []
for z, l_ in zip(np.array_split(ob, 40), np.array_split(LIP, 40)): k.lips = lambda o_, l_=l_: l_; out_.append(k.need_masks(z))
a_, b_, _ = [np.concatenate(z) for z in zip(*out_)]; a_[bm > .5, 2] *= .0; na = picture('face_needs_a', a_, True); nb = picture('face_needs_b', b_, True)
# ---- relief
for q_ in O: q_.hide_render = q_ not in (hi, lo)
hi.data.materials.append(D.materials.new('plain')); ni = D.images.new('face_n_new', PX, PX, alpha=False); ni.colorspace_settings.name = 'Non-Color'; tm = D.materials.new('t'); tm.use_nodes = True; tn = tm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = ni; tm.node_tree.nodes.active = tn; lo.data.materials.append(tm)
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; S.cycles.samples = 4; bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.0015, max_ray_distance=.004, margin=10, normal_space='TANGENT'); ni.filepath_raw = W + 'tex/face_n.png'; ni.file_format = 'PNG'; ni.save(); D.objects.remove(hi)
for q_ in O: q_.hide_render = False
mt = D.materials['head_needs']; lo.data.materials.clear(); lo.data.materials.append(mt)
for n_, im in (('face', face_i), ('face_needs_a', na), ('face_needs_b', nb), ('face_n', ni)):
    was = D.images[n_]
    for nd in mt.node_tree.nodes:
        if nd.type == 'TEX_IMAGE' and nd.image == was: nd.image = im
    was.name = n_ + '_was'; D.images.remove(was); im.name = n_
shapes(lo, LV, K); nk = step(1.555, 1.505, LV[:, 1]); ch = step(1.475, 1.43, LV[:, 1]); hang(lo, {'head': 1 - nk, 'neck': nk * (1 - ch), 'chest': nk * ch}); tick('face done')
# ---- eyes: a ball each, coloured from the photograph of an iris
eimg = load(mh.MH + 'eyes/materials/grey_eye.png'); print('EYE PICTURE', eimg.shape); er = {s_: balls[s_][1] for s_ in balls}; print('EYE RADIUS', er)
np.save(W + 'eyeimg.npy', eimg[::8, ::8]); ER = float(np.mean(list(er.values()))) * .985; IR = .0059
VE, FE, CE = [], [], []; at = 0; n1, n2 = 17, 28; th = np.concatenate([np.linspace(0, .17, 3), np.linspace(.21, IR / ER * 1.03, 7), np.linspace(IR / ER * 1.12, 1.9, 7)]); ph = np.linspace(0, 2 * np.pi, n2, endpoint=False); a, h = np.meshgrid(th, ph, indexing='ij'); a, h = a.ravel(), h.ravel()
fib = R.normal(size=n2) * .5 + .5 * np.repeat(R.normal(size=n2 // 2), 2)
for s_ in (-1, 1):
    d = np.stack([np.sin(a) * np.cos(h), np.sin(a) * np.sin(h), -np.cos(a)], -1); dy, dz = d[:, 1].copy(), d[:, 2].copy(); d[:, 1] = dy * .985 + dz * .172; d[:, 2] = dz * .985 - dy * .172; aim = A([.0, -.02, -1.]); v = EYEC[s_] + d * (ER + .0008 * np.exp(-(a / .36) ** 4))[:, None]; r_ = a * ER / IR
    c = np.tile(k.rgb('#cdbfb4'), (len(d), 1)); c = k.lay(c, '#b0806f', step(.75, 1.35, a) * .75); c = k.lay(c, '#b98a7c', np.clip(k.noise(v, 700), 0, 1) * step(.6, 1.1, a) * .5); iris = step(1.03, .97, r_); ic = A([.33, .40, .43]) * (1 + .22 * np.tile(fib, len(th)) * step(.3, .6, r_))[:, None]; ic = ic * (1 - .62 * step(.78, 1.0, r_))[:, None] + A([.10, .06, .02]) * (step(.62, .4, r_))[:, None]; c = c * (1 - iris[:, None]) + ic * iris[:, None]; c = k.lay(c, '#070606', step(.40, .33, r_)); lid = 1 - .55 * step(.0008, .0062, v[:, 1] - EYEC[s_][1]) - .15 * step(-.003, -.006, v[:, 1] - EYEC[s_][1]); VE.append(v); CE.append(c * lid[:, None]); i, j = np.meshgrid(np.arange(len(th) - 1), np.arange(n2), indexing='ij'); f = np.stack([i * n2 + j, (i + 1) * n2 + j, (i + 1) * n2 + (j + 1) % n2, i * n2 + (j + 1) % n2], -1).reshape(-1, 4); FE.append(f + at); at += len(v)
VE, FE, CE = map(np.concatenate, (VE, FE, CE)); wetm = O['eyes'].data.materials[0]; e = newmesh('eyes', VE, FE, wetm, lin(CE)); bpy.context.view_layer.objects.active = e
fn = g(A([p.normal[:] for p in e.data.polygons])); fc = VE[FE].mean(1); s0 = np.sign(fc[:, 0]); out = ((fc - np.where(s0[:, None] < 0, EYEC[-1], EYEC[1])) * fn).sum(1)
if out.mean() < 0: e.data.flip_normals()
cen = np.where(VE[:, :1] < 0, EYEC[-1], EYEC[1]); rr = VE - cen
def roll(an): cs, sn = np.cos(an), np.sin(an); q_ = rr.copy(); q_[:, 1] = rr[:, 1] * cs - rr[:, 2] * sn; q_[:, 2] = rr[:, 1] * sn + rr[:, 2] * cs; return q_ - rr
pick = np.argmin(rr[:, 2]); dw = -.42 if roll(-.42)[pick, 1] < 0 else .42; shapes(e, VE, {'lookDown': roll(dw), 'lookUp': roll(-dw * .7)}); hang(e, {'head': 1.})
# ---- teeth and tongue
VM, FM, CM = [], [], []; KM = {n: [] for n in MOVE}; at = 0; tg = None; mm = O['mouth'].data.materials[0]
for n_ in ('helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue'):
    f0 = G[n_][0]; u0, f1 = np.unique(f0, return_inverse=True); f1 = f1.reshape(f0.shape); v = P[u0]; mv = {n: MOVE[n][u0] for n in MOVE}
    if 'teeth' in n_:                      # each face in four
        E = np.sort(np.concatenate([f1[:, [i, (i + 1) % 4]] for i in range(4)]), 1); ue, ie = np.unique(E, axis=0, return_inverse=True); ie = ie.ravel().reshape(4, -1).T + len(v); fcn = len(v) + len(ue); add_ = lambda z: np.concatenate([z, z[ue].mean(1), z[f1].mean(1)]); nf = np.arange(len(f1)) + fcn; f2 = np.concatenate([np.stack([f1[:, i], ie[:, i], nf, ie[:, i - 1]], 1) for i in range(4)]); v, mv = add_(v), {n: add_(z) for n, z in mv.items()}; f1 = f2; x = np.arctan2(v[:, 0], -(v[:, 2] - mid[2] - .035)); gap = np.abs(np.sin(x * 9)) ** .4; up = 'upper' in n_; gum = step(.45, .9, (v[:, 1] - v[:, 1].min()) / np.ptp(v[:, 1])); gum = gum if up else 1 - step(.1, .55, (v[:, 1] - v[:, 1].min()) / np.ptp(v[:, 1])); c = k.lay(np.tile(k.rgb('#c3b28f'), (len(v), 1)), '#6e5a42', (1 - gap) * .8); c = k.lay(c, '#8d4a42', gum); c = c * (.35 + .65 * step(mid[2] + .03, mid[2] + .004, v[:, 2]))[:, None]
    else: c = np.tile(k.rgb('#9c5048'), (len(v), 1)) * (.35 + .65 * step(mid[2] + .045, mid[2] + .01, v[:, 2]))[:, None]; tg = (at, at + len(v))
    VM.append(v); FM.append(f1 + at); CM.append(c); [KM[n].append(mv[n]) for n in MOVE]; at += len(v)
VM, FM, CM = map(np.concatenate, (VM, FM, CM)); KM = {n: np.concatenate(z) for n, z in KM.items()}; t = np.zeros_like(VM); q_ = slice(*tg); fwd = step(VM[q_, 2].max() - .012, VM[q_, 2].min(), VM[q_, 2]); t[q_, 2] = -.026 * fwd; t[q_, 1] = .004 * fwd - .010 * fwd ** 3; KM['tongueOut'] = t; mo = newmesh('mouth', VM, FM, mm, lin(CM)); shapes(mo, VM, KM); hang(mo, {'head': 1.}); print('MOUTH', len(FM) * 2)
np.savez(W + 'head.npz', LV=LV, tri=tri, nv=nv, **{'K_' + n: d for n, d in K.items()}, bm=beardmask(LV), side=hairmask(LV), ob=obv, lid=P[lidv], lip=P[lipv], EL=EYEC[-1], ER_=EYEC[1], er=ER, mid=mid, corner=corner, bP=bP, bA=bA[:, 3], P=P[P[:, 1] > 1.3], fullF=G['body'][0], fullP=P)
for n_, m__ in needs.FACE.items():
    for ob_ in (lo, e, mo):
        kb_ = ob_.data.shape_keys.key_blocks if ob_.data.shape_keys else {}
        if n_ in kb_ and m__:
            dr = kb_[n_].driver_add('value').driver; dr.type = 'SCRIPTED'; ex = []
            for i, (nn, w_) in enumerate(m__.items()): z = dr.variables.new(); z.name = f'v{i}'; z.type = 'SINGLE_PROP'; z.targets[0].id = rig; z.targets[0].data_path = f'["{nn}"]'; ex.append(f'v{i}*{w_}')
            dr.expression = f'min(1.0,{"+".join(ex)})'
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=W + 'head.blend', compress=False); tick('saved')
