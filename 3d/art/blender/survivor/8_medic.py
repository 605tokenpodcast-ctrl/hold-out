"""The medic's helmet, goggles and chin strap, fitted to the new head. Writes medic/medic.glb, medic.webp (512), medic_n.webp (256), and pictures.  blender -b --python 8_medic.py [-- look]"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import kit, time; from kit import W
import bpy, numpy as np, figure as f; from man_form import *; from sculpt import *; from common import b, g, emit; from skin import reduce, tris_of; from mathutils import Vector; from mathutils.bvhtree import BVHTree
HERE = kit.HERE; T0 = time.time(); G = HERE + '/medic/'; os.makedirs(G, exist_ok=True); Z = np.load(W + 'head.npz'); HV, HF = Z['LV'].astype(float), Z['tri']; tree = BVHTree.FromPolygons([Vector(v) for v in HV], HF.tolist())
E, EC, C0, TILT = A([.0985, .0960, .1250]), A([0, -.006, .004]), A([0, 1.690, .002]), -.07
def frame(p): o = p - C0; c, s = np.cos(TILT), np.sin(TILT); return np.stack([o[:, 0], o[:, 1] * c - o[:, 2] * s, o[:, 1] * s + o[:, 2] * c], 1)
def world(q): c, s = np.cos(TILT), np.sin(TILT); return np.stack([q[:, 0], q[:, 1] * c + q[:, 2] * s, -q[:, 1] * s + q[:, 2] * c], 1) + C0
def parts(p):
    q = frame(p); x, y, z = q.T; a = np.arctan2(x / E[0], -(z - EC[2]) / E[2]); return q, x, y, z, a, ball(q, EC, E)
def rim(a): return .004 - .014 * step(.55, 1.35, np.abs(a)) - .026 * step(1.7, 2.5, np.abs(a))
def slots(x, z):
    e = np.full(len(x), 9.)
    for zz in (-.034, .004, .042): e = np.minimum(e, np.hypot(np.maximum(np.abs(z - zz - (np.abs(x) - .05) * .5) - .0105, 0), (np.abs(x) - .050 + .05 * np.abs(z - .004)) * .9) - .0048)
    return e
def helmet(p, cut=True):
    q, x, y, z, a, d0 = parts(p); lo = rim(a); up = step(.052, .068, y); ridge = .0036 * step(.0235, .0195, np.abs(x)) * up; side = .0018 * step(.0785, .0755, np.abs(x)) * step(.034, .046, y) * (np.abs(x) > .03) * up; d = np.abs(d0 - (ridge + side) / 2 + .0045) - .0045 - (ridge + side) / 2
    d += .0034 * cut * step(.0010, -.0010, slots(x, z)) * (y > .05); d = smax(d, lo - y, .003); peak = smax(ball(q, A([0, .006, -.108]), [.070, .0050, .036]), z + .100, .004); d = smin(d, peak, .006); d -= .0016 * bump(y - lo, .0035, .0030) * (d0 > -.006); return d
def gog(p):
    q, x, y, z, a, d0 = parts(p); u, v = a * .112, y - .044; low = -.030 + .012 * bump(u, 0, .015); top = .030 - .008 * np.clip(np.abs(u) / .078, 0, 1.2) ** 3; e = smax(np.abs(u) - .077, np.maximum(low - v, v - top), .020); return q, u, v, e, d0, a, y
def strapline(a): return .042 - .016 * step(1.0, 2.8, np.abs(a))
def goggles(p):
    q, u, v, e, d0, a, y = gog(p); lens = step(-.0085, -.0105, e); fr = smax(e, smax(d0 - .0215 + .0042 * lens, .006 - d0, .003), .0045); fr += .0010 * bump(e, -.0045, .0010) * (d0 > .015); vent = (np.abs(np.sin(u * 330)) > .45) * bump(d0, .0135, .0022) * (np.abs(u) < .062) * (e > -.004); fr += .0012 * vent
    foam = smax(e - .0015, np.abs(d0 - .0045) - .0050, .003); st = smax(np.abs(d0 - .0028) - .0017, np.abs(y - strapline(a)) - .0135, .0012); st = np.where(np.abs(u) > .066, st, 9.); arm = smax(smax(np.abs(np.abs(u) - .078) - .010, np.abs(v + .001) - .0165, .004), np.abs(d0 - .009) - .0060, .003); sl = smax(np.abs(np.abs(a) - 2.35) - .042, smax(np.abs(d0 - .0045) - .0028, np.abs(y - strapline(a)) - .0165, .001), .001)
    return np.minimum(np.minimum(smin(smin(fr, arm, .004), foam, .001), st), sl)
def mott(p, c, k=1.): return np.tile(rgb(c), (len(p), 1)) * (1 + k * (.05 * smooth_noise(p, 14, 3) + .04 * smooth_noise(p, 40, 7) + .03 * noise(p, 120)))[:, None]
def paint_helmet(p, n):
    q, x, y, z, a, d0 = parts(p); c = mott(p, '#cfd0ca'); up = step(.052, .068, y); c = lay(c, '#a8431c', step(.0205, .0190, np.abs(x)) * up); c = lay(c, '#6f706c', .55 * bump(np.abs(x), .0215, .0014) * up); s_ = slots(x, z); c = lay(c, '#141414', step(.0002, -.0010, s_) * (y > .05)); c = lay(c, '#75756f', .5 * bump(s_, .0012, .0012) * (y > .05)); inside = d0 < -.0062; c = lay(c, '#24231f', inside); c = lay(c, '#1d1d1c', step(.0072, .0062, y - rim(a)) * (d0 > -.02) * (z > -.123)); sc = step(.45, .75, noise(p * [1, 1, .22], 210, 5)) * step(-.1, .4, smooth_noise(p, 18, 2)); c = lay(c, '#8c8a82', .45 * sc * (d0 > -.004)); return lay(c, '#77695a', .30 * step(.028, .006, y) * step(-.2, .5, smooth_noise(p, 22, 6)) * ~inside)
def paint_goggles(p, n):
    q, u, v, e, d0, a, y = gog(p); c = mott(p, '#26282a'); lens = step(-.0085, -.0105, e) * (d0 > .012); g_ = np.clip((v + .03) / .06, 0, 1); lc = rgb('#3a2412') * (1 - g_)[:, None] + rgb('#141c26') * g_[:, None]; lc = lc + rgb('#8a5a2c') * (.55 * bump(v - .10 * u, .010, .007))[:, None]; c = c * (1 - lens[:, None]) + lc * lens[:, None]; foam = (d0 < .0082) & (e > -.02) & (np.abs(u) < .083); c = np.where(foam[:, None], mott(p, '#4a4743', 2.), c); st = (np.abs(u) > .089) | ((np.abs(u) > .0665) & (d0 < .0048) & (e > .003)); w = y - strapline(a); sc = mott(p, '#33383d'); sc = lay(sc, '#a8431c', step(.0046, .0040, np.abs(w))); sc = lay(sc, '#c9c5b8', .7 * bump(np.abs(w), .0108, .0006) * (np.sin(a * 260) > -.2)); buckle = np.abs(np.abs(a) - 2.35) < .044; sc = np.where(buckle[:, None], mott(p, '#17181a'), sc); return np.where(st[:, None], sc, c)
# ---- the chin strap: webbing that lies on the head
def near(p, off):
    out = []
    for q in p:
        l, n, _, _ = tree.find_nearest(Vector(q)); n = A(n); l = A(l); s = (q - l) @ n; out.append(l + n * off if s < off else q)
    return A(out)
def ribbon(P, wd, th=.0022, seg=None):
    P = A(P); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; k = seg or max(4, int(t[-1] / .012)); s = np.linspace(0, t[-1], k + 1); P = np.stack([np.interp(s, t, P[:, i]) for i in range(3)], 1); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = A([A(tree.find_nearest(Vector(q))[1]) for q in P])
    for _ in range(6): N[1:-1] = (N[:-2] + N[2:] + 2 * N[1:-1]) / 4
    N -= T * (N * T).sum(1)[:, None]; N /= np.linalg.norm(N, axis=1)[:, None]; S = np.cross(T, N); V = np.stack([P - S * wd / 2, P - S * wd / 2 * .92 + N * th, P + S * wd / 2 * .92 + N * th, P + S * wd / 2], 1).reshape(-1, 3); F = []
    for i in range(k):
        for j in range(4): a0, a1 = i * 4 + j, i * 4 + (j + 1) % 4; F += [[a0, a1, a1 + 4], [a0, a1 + 4, a0 + 4]]
    F += [[0, 2, 1], [0, 3, 2], [k * 4, k * 4 + 1, k * 4 + 2], [k * 4, k * 4 + 2, k * 4 + 3]]; uvw = np.stack([np.repeat(s, 4), np.tile([-1, -.92, .92, 1], k + 1)], 1); return V, A(F), uvw, N, P
ear = HV[(np.abs(HV[:, 0]) > .0800) & (HV[:, 1] > 1.6)]; print('INFO ear z', ear[:, 2].min().round(3), ear[:, 2].max().round(3), 'y', ear[:, 1].min().round(3), ear[:, 1].max().round(3)); ez0, ez1, ey0 = ear[:, 2].min(), ear[:, 2].max(), ear[:, 1].min()
J = {s: near(A([[s * .080, ey0 - .012, (ez0 + ez1) / 2 - .012]]), .0045)[0] for s in (-1, 1)}; cen = A([0, 1.60, -.030]); bott = A([0, 1.50, -.062]); axd = (bott - cen) / np.linalg.norm(bott - cen); loop = []
a0 = {s: np.arctan2(abs(J[s][0]), (J[s] - cen) @ axd) for s in J}
for an in np.linspace(-a0[-1], a0[1], 41):
    w_ = np.clip(abs(an) / a0[1], 0, 1); side = J[1] * [0, 1, 1] - cen * [0, 1, 1]; perp = side - axd * (side @ axd); d = axd * np.cos(an) + A([1, 0, 0]) * np.sin(an) + perp / .08 * w_ ** 2 * np.sin(abs(an)); d /= np.linalg.norm(d); h = tree.ray_cast(Vector(cen + d * .2), Vector(-d), .2); loop.append(np.linalg.norm(A(h[0]) - cen) if h[0] else np.nan); loop[-1] = (d, loop[-1])
r = A([q[1] for q in loop]); r = np.interp(np.arange(41), np.nonzero(np.isfinite(r))[0], r[np.isfinite(r)]) + .0035
for _ in range(5): r[1:-1] = np.maximum(r[1:-1], (r[:-2] + r[2:]) / 2)
CP = A([cen + q[0] * k for q, k in zip(loop, r)]); CP[0], CP[-1] = J[-1], J[1]; pieces = [ribbon(CP, .017, .0024, 26)]
for s in (-1, 1):
    for a_ in (1.18, 2.02):
        yy = rim(A([a_]))[0] + .004; k_ = np.sqrt(max(0, 1 - ((yy - EC[1]) / E[1]) ** 2)) * .955; top = world(A([[s * np.sin(a_) * E[0] * k_, yy, EC[2] - np.cos(a_) * E[2] * k_]]))[0]; ln = A([J[s] + (top - J[s]) * t for t in np.linspace(0, 1, 14)])
        for _ in range(3): ln[1:-1] = near(ln[1:-1], .0035); ln[1:-1] = (ln[:-2] + ln[2:] + 2 * ln[1:-1]) / 4
        ln[1:-1] = near(ln[1:-1], .0030); pieces.append(ribbon(ln, .013, .0020, 9))
def block(c, ax, hw):
    r_ = .0016; v = A([[i * (hw[0] - (m != 0) * r_), j * (hw[1] - (m != 1) * r_), k * (hw[2] - (m != 2) * r_)] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1) for m in range(3)]); from scipy.spatial import ConvexHull; t = ConvexHull(v).simplices; nn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fl = (nn * v[t].mean(1)).sum(1) < 0; t[fl] = t[fl][:, ::-1]; return c + v @ ax, t
Vs, Fs, Cs, k = [], [], [], 0
for i, (V, F, uvw, N, P) in enumerate(pieces):
    q = V[F]; ok = (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * N[np.minimum(F[:, 0] // 4, len(N) - 1)]).sum(1); top_ = np.abs(uvw[F, 1]).max(1) < .95; F = F[:, ::-1] if ok[top_].sum() < 0 else F; Vs.append(V); Fs.append(F + k); k += len(V); Cs.append((uvw, i))
def bframe(P, N, i): T = P[i + 1] - P[i - 1]; T /= np.linalg.norm(T); return A([T, np.cross(T, N[i]), N[i]])
_, _, _, N0, P0 = pieces[0]; blocks = [block(P0[5] + N0[5] * .0025, bframe(P0, N0, 5), (.0135, .0108, .0040)), block(P0[1] + N0[1] * .0022, bframe(P0, N0, 1), (.0095, .0110, .0032)), block(P0[-2] + N0[-2] * .0022, bframe(P0, N0, len(P0) - 2), (.0095, .0110, .0032))]
bpy.ops.wm.open_mainfile(filepath=W + 'survivor.blend'); D, S = bpy.data, bpy.context.scene; O = D.objects; rig = O['rig']; S.render.engine = 'CYCLES'; kit.gpu(); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
src = open(HERE + '/5_dress.py').read(); i0 = src.index('def mesh('); exec(src[i0:src.index('low = {}; hi = {}')])
VB = np.concatenate(Vs + [v for v, _ in blocks]); FB = Fs[:]; kk = k
for v, t in blocks: FB.append(t + kk); kk += len(v)
FB = np.concatenate(FB); low, hi = {}, {}; WANT = dict(helmet=1720, goggles=1120); hb = (C0 - [.125, .065, .165], C0 + [.125, .115, .155])
for n, fn, pt, h in (('helmet', helmet, paint_helmet, .0014), ('goggles', goggles, paint_goggles, .0011)):
    V, F, N = dense(fn, *hb, h, 5); C = np.concatenate([pt(u, w) for u, w in zip(np.array_split(V, 8), np.array_split(N, 8))]); C = C * np.clip(shade(lambda p: np.minimum(helmet(p), goggles(p)), V, N, ((.004, .22), (.014, .25), (.04, .2))), .4, 1)[:, None]; hi[n] = mesh(n + '_hi', V, F, np.clip(C, 0, 1)); V, F, N = dense(lambda p: helmet(p, False), *hb, h, 5) if n == 'helmet' else (V, F, N); o = mesh(n, V, F); bpy.context.view_layer.objects.active = o; o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); q = parts(V); keep = np.where(q[5] < -.004, 0., .45) if n == 'helmet' else None; reduce(o, WANT[n], keep, .8); o.name = n; low[n] = o; print('INFO', n, len(V), len(o.data.polygons), round(time.time() - T0), flush=True)
o = low['chinstrap'] = mesh('chinstrap', VB, FB); o.data.polygons.foreach_set('use_smooth', np.zeros(len(FB), bool)); o.data.set_sharp_from_angle(angle=np.radians(40)) if False else None; print('INFO chinstrap', len(FB))
for n, o in low.items():
    c = charts(o, 14 if n != 'chinstrap' else 4, 14 if n != 'chinstrap' else 6); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001); bpy.ops.object.mode_set(mode='OBJECT'); print('INFO', n, c, 'pieces')
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in low.values()]; bpy.context.view_layer.objects.active = low['helmet']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for n, o in low.items(): u = np.empty(len(o.data.loops) * 2, np.float32); l = o.data.uv_layers[0]; l.data.foreach_get('uv', u); l.data.foreach_set('uv', u * dict(helmet=.9, goggles=1.15, chinstrap=.8)[n]); l.name = 'UVMap'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.006, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
# the strap is painted on its own corners: webbing with two stitched lines, a clip and two sliders
o = low['chinstrap']; col = np.zeros((k, 3)); s0 = 0
for uvw, i in Cs: col[s0:s0 + len(uvw)] = rgb('#2b2d2f') * (.92 + .16 * (np.abs(uvw[:, 1]) < .95))[:, None]; s0 += len(uvw)
col = np.concatenate([col] + [np.tile(rgb('#131415') * (1.5 if i == 0 else 1.), (len(v), 1)) for i, (v, _) in enumerate(blocks)]); h_ = hi['chinstrap'] = mesh('chinstrap_hi', VB, FB, col); PX = 1024; cm = emit('cm'); plain = D.materials.new('plain'); S.view_settings.view_transform = 'Standard'
for q in O: q.hide_render = True
def bake(kind, data):
    im = D.images.new('m_' + kind, PX, PX, alpha=False); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; m = D.materials.new('t'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; S.cycles.samples = 4
    for i, n in enumerate(low): lo, h = low[n], hi[n]; [(x.data.materials.clear(), x.data.materials.append(y)) for x, y in ((lo, m), (h, cm if kind == 'EMIT' else plain))]; h.hide_render = lo.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; ex = .0045 if n != 'chinstrap' else .001; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=ex, max_ray_distance=ex * 2.4, margin=8, use_clear=i == 0, normal_space='TANGENT'); h.hide_render = lo.hide_render = True
    return im
ce, cn = bake('EMIT', False), bake('NORMAL', True)
for h in hi.values(): D.objects.remove(h)
mt = D.materials.new('medic'); mt.use_nodes = True; nt = mt.node_tree; bs = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); ta, tb = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeTexImage'); S.render.image_settings.file_format = 'WEBP'
for im, n, px, ql in ((ce, 'medic', 512, 84), (cn, 'medic_n', 256, 78)): w = im.copy(); w.scale(px, px); S.render.image_settings.quality = ql; S.render.image_settings.color_mode = 'RGB'; w.file_format = 'WEBP'; w.save(filepath=G + n + '.webp', quality=ql); D.images.remove(w); im.scale(px, px); im.name = n; im.pack()
ta.image, tb.image = ce, cn; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(ta.outputs[0], bs.inputs['Base Color']); nt.links.new(tb.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal']); bs.inputs['Roughness'].default_value = .45
for n, o in low.items(): o.data.materials.clear(); o.data.materials.append(mt); vg = o.vertex_groups.new(name='head'); vg.add(list(range(len(o.data.vertices))), 1., 'REPLACE'); o.modifiers.new('rig', 'ARMATURE').object = rig; o.parent = rig; o.hide_render = False
for q in O: q.hide_render = q.name in ('hat', 'band', 'headlamp', 'lens', 'pom', 'beard', 'tash')
S.render.image_settings.file_format = 'PNG'; bpy.ops.wm.save_as_mainfile(filepath=W + 'medic.blend')
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); [o.select_set(True) for o in low.values()]; bpy.context.view_layer.objects.active = rig; bpy.ops.export_scene.gltf(filepath=G + 'medic.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_yup=True, export_animations=False, export_morph=False)
print('INFO triangles', {n: len(o.data.polygons) for n, o in low.items()}, {n: os.path.getsize(G + n) for n in os.listdir(G)}, round(time.time() - T0)); print('DONE')
