from where import WORK
import pickle, time; from common import *; import tuft; from skin import *; from moose_form import MF, MHN, MH, beasts, bump, step, rgb, skull; from scipy.spatial import cKDTree
T0 = time.time(); tick = lambda s: print(s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(4)
if not os.path.exists(T + 'tuft.png'): tuft.draw(T + 'tuft')
H = pickle.load(open(f'{WORK}/moose_hi.pkl', 'rb')); fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2
hair_z, hair_y = (130, 22, 130), (130, 130, 22)
fine = {'body': rough_hi('fur', [hair_z, hair_y], 0.4, 0.003), 'ear': rough_hi('fur2', [hair_y], 0.4, 0.003), 'antler': rough_hi('bone', [(40, 40, 40)], 0.35, 0.004)}; plain = bpy.data.materials.new('plain'); plain.use_nodes = True; colr = emit('colour'); furc = emit('furcol', grain=[hair_z, hair_y], depth=0.4)
want = dict(body=6800, ear=480, antler=3000, hoof=520, eye=160); pairs, low = [], {}
for n, (V, F, N, C) in H.items():
    k = step(1.05, 0.85, V[:, 1]); hi = mesh(n + '_hi', b(V), F, col=lin(C), attrs=dict(mixk=k)); lo = mesh(n, b(V), F); reduce(lo, want[n], np.maximum(step(-1.3, -1.5, V[:, 2]) * 0.6, step(0.037, 0.03, np.linalg.norm(np.abs((V - MH) * [1, 0, 0]) + (V - MH) * [0, 1, 1] - [0.115, 0.022, -0.155], axis=1))) if n == 'body' else None, 0.06); low[n] = lo; pairs.append((hi, lo, {'EMIT': furc if n == 'body' else colr, 'NORMAL': fine.get(n, plain)}, 0.007 if n in ('antler', 'ear', 'eye') else 0.025))
tick('cut down'); unwrap(list(low.values()), margin=0.006, snug=True); tick('unwrapped')
im = bake(pairs, 'moose', 2048, T + 'moose', extrude=0.025, margin=5); tick('baked')
for hi, *_ in pairs: bpy.data.objects.remove(hi)
# ---- skin
S = beasts.SPEC['moose']; bones = [(q[0], q[1], q[2]) for q in S['bones']]; names = [q[0] for q in bones]; rig = armature(bones); skin = surface('hide', im['EMIT'], im['NORMAL'], 0.95); objs = [rig]; shiny = surface('wet', None, None, 0.08); shiny.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.006, 0.004, 0.003, 1)
def weigh(part, v, f, only):
    W, J = beasts.bone_weights(S, part, v, f, only)
    if part != 'body': return W, J
    t = skull(v)[:, None] * (v[:, 1:2] > 1.3); A_ = np.zeros((len(v), len(names))); np.add.at(A_, (np.arange(len(v))[:, None], J), W); A_ *= 1 - t; A_[:, names.index('head')] += t[:, 0]; J = np.argsort(-A_, 1)[:, :4]; W = np.take_along_axis(A_, J, 1); return W / W.sum(1, keepdims=True), J
for n, o in low.items():
    o.data.materials.clear(); o.data.materials.append(skin if n != 'eye' else shiny); v, f = tris_of(o); W, J = weigh(n if n != 'hoof' else 'body', g(v), f, 'head' if n in ('antler', 'eye') else None); bind(o, rig, names, W, J); objs.append(o)
# ---- coat: locks laid on the dense sculpt, following the way the hair lies
V, F, N, C = H['body']; sub = r.permutation(len(V))[:60000]; W, J = weigh('body', *(lambda q: (g(q[0]), q[1]))(tris_of(low['body'])), None); lv = g(tris_of(low['body'])[0]); tree = cKDTree(lv)
ln = np.empty(len(lv) * 3, np.float32); low['body'].data.vertices.foreach_get('normal', ln); ln = g(ln.reshape(-1, 3)); lie = beasts.comb(S, 'body', lv, ln, J); lie = lie[tree.query(lv, 24)[1]].mean(1)
o = V - MH; hd = step(-1.2, -1.34, V[:, 2]); L = np.full(len(V), 0.075); y, z = V[:, 1], V[:, 2]
L += 0.075 * bump(z, -0.5, 0.32) * step(1.62, 1.9, y); L += 0.035 * step(-0.6, -0.95, z) * (1 - hd); L += 0.022 * step(1.3, 1.1, y) * step(1.0, 1.08, y); L *= 1 - 0.62 * step(1.12, 0.72, y); L *= 1 - 0.55 * hd; L *= 1 - 0.6 * hd * step(-0.2, -0.42, o[:, 2])
bell = (np.abs(V[:, 0]) < 0.09) & (z < -1.03) & (z > -1.3) & (y < 1.62); L = np.where(bell, 0.12, L); bare = hd * step(-0.4, -0.52, o[:, 2]); hoofs = step(0.1, 0.07, y); eye = np.linalg.norm(np.abs(o * [1, 0, 0]) + o * [0, 1, 1] - [0.1, 0.022, -0.155], axis=1) < 0.036
wt = (0.075 / L) ** 1.25 * (1 - bare) * (1 - hoofs) * (~eye); tri, B = tuft.sow(V, F, N, wt, 7600, r); at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1)
P, NN, CC, LL = at(V), at(N), at(C), at(L); NN /= np.linalg.norm(NN, axis=1)[:, None]; near = tree.query(P)[1]; D = lie[near]; D = np.where(bell[tri[:, 0]][:, None], D * 0.2 + [0, -0.05, 0.0], D); LL = LL * r.uniform(0.7, 1.25, len(P)); CC = CC * (1 + (r.random(len(P)) < 0.6) * r.uniform(0.0, 0.32, len(P)) * step(1.3, 1.75, P[:, 1]))[:, None]; smoothN = ln[near]; NN2 = NN * 0.6 + smoothN * 0.4; NN2 /= np.linalg.norm(NN2, axis=1)[:, None]
v, f, uv, n, c, own = tuft.cards(P, NN2, D, LL, LL * 0.7 + 0.011, lin(CC) * 1.75 * r.uniform(0.92, 1.08, len(P))[:, None], r, lift=0.16, sink=0.003, seg=1)
c = c * np.interp(uv[:, 1], (0, 1), (1.18, 0.86))[:, None]          # evens out the locks' dark roots and pale tips, which show as scales
fur = surface('hair', pic('tuft', T + 'tuft.png'), None, 0.95, alpha=True); fo = mesh('coat', b(v), f, uv, c, fur, b(n)); bind(fo, rig, names, W[near][own], J[near][own]); objs.append(fo); tick('coat'); save('moose', objs); tick('saved')
