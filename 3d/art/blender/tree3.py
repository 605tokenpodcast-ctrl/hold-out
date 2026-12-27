"""A second spruce to stand among the first: older and fuller, its branches in yearly whorls with a gap here and there, heavier on one side, and a blunt crowded top. game/spruce2.glb, the same parts as spruce.
Its cards, sticks and trunk are made by the first one's own script (tree2.py).    blender -b --python tree3.py"""
import sys, os, types, json; H0 = os.path.dirname(os.path.abspath(__file__)); T2 = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else H0; sys.path[:0] = [H0, T2]
OUT, WK = H0 + '/game/', H0 + '/work/'; w_ = types.ModuleType('where'); w_.WORK = WK; w_.ART = ''; sys.modules['where'] = w_
src = open(T2 + '/tree2.py', encoding='utf8').read(); a, c = src.index('y = 0.8; az = 0.0'), src.index("if __name__ == '__main__':"); i = src.index('V, F, UV, C, N = A(V)', a); exec(src[:a].replace('default_rng(11)', 'default_rng(29)').replace('H = 9.0', 'H = 8.8'))
import bpy; OUT = H0 + '/game/'                                             # (common.py has its own)
q = np.random.default_rng(29); heavy = 1.1
# as far out as the picture of it for far off has room for (`SPRUCE` and `board` in plants.ts), blunt at the top
def crown(y): return min(2.44 - .205 * y, 2.16) * np.clip((H + .25 - y) / 1.7, 0, 1) ** .6
def reach(y, az): return crown(y) * (1 + .07 * np.cos(az - heavy) + .05 * np.sin(3 * az + y * .7)) * .95
gaps = [(2.9, 4.0, .45), (5.3, 5.0, .40), (4.1, 1.9, .32)]                       # height, way and half-height of a hole in the crown, where a branch broke off or never grew
def inner(yy, az, l, el, tone):
    """A short spray standing on edge close in: from the side the level boughs are only lines, and without these the trunk shows between them."""
    s_ = at; nl = 2; card(A([np.sin(az) * .04, yy, np.cos(az) * .04]), az, el, l, 3, q.uniform(1.15, 1.55) * q.choice([-1, 1]), droop=.45, tip=.2, tone=tone, na=1, nl=nl, wide=1.25, under=True); LOW.append([s_, s_ + 1, s_ + nl * 2 + 1, s_ + nl * 2])
y, turn = .86, 0.
while y < H * .93:
    f = y / H; n = 6 if f < .35 else 5 if f < .75 else 4; turn += q.uniform(.4, .9); age = q.uniform(.90, 1.08); step = (.34 - .10 * f) * q.uniform(.85, 1.2)
    for k in range(n + 1):                                                        # the whorl, and one between it and the next
        between = k == n; az = turn + k / n * 6.2832 + q.normal(0, .16) if not between else q.uniform(0, 6.28); yy = y + (step * q.uniform(.4, .6) if between else q.normal(0, .035))
        if any(abs(yy - gy) < gh and abs((az - ga + 3.1416) % 6.2832 - 3.1416) < .42 for gy, ga, gh in gaps): continue
        l = max(.30, reach(yy, az) * (q.uniform(.60, .82) if between else age * q.uniform(.90, 1.04))) * (.80 if yy < 1.35 else 1); el = -.24 + .74 * f ** 1.5 + q.normal(0, .07); tone = q.uniform(.84, 1.12) * (.93 if between else 1); base = A([np.sin(az) * .05, yy, np.cos(az) * .05])
        card(base, az, el, l, int(q.integers(0, 2)) if l > .6 else 3, q.normal(0, .14), droop=.62 * (1 - f) + .10, tip=.34, tone=tone, nl=4 if l > .7 else 3, wide=1.0 if l > 1 else 1.12)
        if l > .85 and not between: card(base + A([0, -.04, 0]), az + q.normal(0, .10), el - .16, l * q.uniform(.78, .92), 2, q.uniform(.8, 1.2) * q.choice([-1, 1]), droop=.66 * (1 - f) + .1, tone=tone * .82, na=1, nl=3, under=True)
    if y > 2.0:
        for k in range(4): az = turn + .5 + k * 1.5708 + q.normal(0, .2); inner(y + step * q.uniform(.1, .7), az, min(.85, .62 * crown(y) + .22) * q.uniform(.85, 1.15), .10 + .5 * f, q.uniform(.62, .82))
    y += step
for k in range(9): fz = k / 8; card(A([0, H * (.885 + .09 * fz), 0]), k * 2.4, .55 + .55 * fz, .56 - .26 * fz, 3, 0, .1, .22, nl=2)
for a_ in (0, 1.57): card(A([.02, H * .93, 0]), a_, 1.5, .70, 2, 0, 0, 0, wide=.5, nl=2, sag=0, na=1)
exec(src[i:c])
def used(F_, *per): u, k = np.unique(F_, return_inverse=True); return [k.reshape(np.shape(F_))] + [p[u] for p in per]
tint = tc * [.8, .86, .92] * (1 - .55 * np.clip((tv[:, 1:2] - 1.6) / 1.6, 0, 1)); lf, lv, lu, lc, ln = used(LOW, V, UV, C, N); sf2, sv2, su2, sc2, sn2 = used(SHADE, V, UV, C, N); kf, kv, ku, kc = used(tl, tv, tu, tint)
bpy.ops.wm.read_factory_settings(use_empty=True)
# (parts are told apart by name alone, so they go without materials: models.mjs reads places, normals, picture places and colours)
for name, *m, nn in [('boughs', V, F, UV, C, N), ('trunk', tv, tf, tu, tint, None), ('twigs', sv, sf, sv[:, :2], np.full((len(sv), 3), .5), None), ('boughs_low', lv, lf, lu, lc, ln), ('boughs_shade', sv2, sf2, su2, sc2, sn2), ('trunk_shade', kv, kf, ku, kc, None)]:
    o = mesh(name, b(m[0]), m[1], m[2], m[3], None, None if nn is None else b(nn)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'spruce2.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); bpy.ops.wm.save_as_mainfile(filepath=WK + 'spruce2.blend')
# ---- the same as spruceShapes() makes of it, for trying in the running game: whole, then shade, then low
def tri(F_): F_ = np.asarray(F_); return F_ if F_.shape[1] == 3 else np.vstack([F_[:, :3], F_[:, [0, 2, 3]]])
def vn(P_, F_): n_ = np.zeros((len(P_), 3)); T_ = tri(F_); fn = np.cross(P_[T_[:, 1]] - P_[T_[:, 0]], P_[T_[:, 2]] - P_[T_[:, 0]]); [np.add.at(n_, T_[:, k], fn) for k in range(3)]; return unit(n_)
def pack(parts):
    P_, N_, U_, C_, I_, runs, at_ = [], [], [], [], [], [], 0
    for p, f_, u_, c_, n_ in parts: P_.append(p); N_.append(vn(p, f_) if n_ is None else n_); U_.append(u_); C_.append(c_); I_.append(tri(f_) + at_); at_ += len(p)
    return P_, N_, U_, C_, I_
def out(parts, kinds):
    P_, N_, U_, C_, I_ = pack(parts); n_ = [sum(3 * len(i_) for i_, k in zip(I_, kinds) if k == w) for w in 'wsl']; I_ = [i_ for w in 'wsl' for i_, k in zip(I_, kinds) if k == w]; r3 = lambda x, d: np.round(np.vstack(x), d).ravel().tolist()
    return dict(p=r3(P_, 4), n=r3(N_, 3), uv=r3([np.c_[u[:, 0], 1 - u[:, 1]] for u in U_], 5), c=r3(C_, 3), i=np.vstack(I_).ravel().tolist(), runs=[[0, n_[0]], [n_[0], n_[1] + n_[2]], [n_[0], n_[1]]])
D = dict(boughs=out([(V, F, UV, C, N), (sv2, sf2, su2, sc2, sn2), (lv, lf, lu, lc, ln)], 'wsl'), trunk=out([(tv, tf, tu, tint, None), (sv, sf, sv[:, :2], np.full((len(sv), 3), .5), None), (kv, kf, ku, kc, None)], 'wws')); json.dump(D, open(WK + 'spruce2.json', 'w'))
lim = 2.3 * (1.1 - .88 * V[:, 1] / 9.9); print('INFO boughs', leafs, 'far', len(lf) * 2, 'shade', len(sf2) * 2, 'corners', len(V) + len(lv) + len(sv2), 'height', round(V[:, 1].max(), 2), 'widest', round(np.hypot(V[:, 0], V[:, 2]).max(), 2), 'corners past the far card', int((np.abs(V[:, 0]) > lim).sum()), os.path.getsize(OUT + 'spruce2.glb')); print('DONE')
