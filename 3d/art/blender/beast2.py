"""python beast2.py <bear|deer|wolf>: the light one, as moose2.py: the sculpt cut down, unwrapped, baked, hung on the joints, and its coat laid in locks."""
from where import WORK
import pickle, sys, time; from common import *; import lay, tuft; from skin import *; from beast_forms import beasts, step; from forms import form_of; from scipy.spatial import cKDTree
name = sys.argv[1]; Q = form_of(name); T0 = time.time(); tick = lambda s: print(name, s, round(time.time() - T0, 1), flush=True); T = f'{WORK}/tex/'; r = np.random.default_rng(4)
if not os.path.exists(T + 'tuft.png'): tuft.draw(T + 'tuft')
H = pickle.load(open(f'{WORK}/{name}_hi.pkl', 'rb')); down_ = Q.get('of') if Q.get('lain') else None; fresh(); lin = lambda c: np.clip(c, 0, 1) ** 2.2; S = beasts.SPEC[Q.get('of', name)]; along, down = Q['grain']; knee = S['bones'][[b[0] for b in S['bones']].index('FL1')][2][1]
fine = {'body': rough_hi('fur', [along, down], Q.get('deep', 0.5), 0.0045 * Q['scale'] * (Q.get('deep', 0.5) / 0.5)), 'ear': rough_hi('fur2', [down], 0.35, 0.003 * Q['scale'])}; plain = bpy.data.materials.new('plain'); plain.use_nodes = True; colr = emit('colour'); furc = emit('furcol', grain=[along, down], depth=Q.get('streak', 0.45))
WET = ('eye', 'nose'); vary = Q.get('vary', 0.15); pairs, low = [], {}
for n, _, _, _, _, want, reach, *_ in Q['parts']:
    V, F, N, C = H[n]; lo = mesh(n, b(V), F); reduce(lo, want, Q['face'](V) * 0.5 if n == 'body' else None, Q['pull']); low[n] = lo
    if 'tidy' in Q:                                                  # no triangles without a size: their share of the picture lands on others'
        import bmesh; m_ = bmesh.new(); m_.from_mesh(lo.data); bmesh.ops.dissolve_degenerate(m_, dist=Q['tidy'], edges=m_.edges[:]); bmesh.ops.triangulate(m_, faces=m_.faces[:]); m_.to_mesh(lo.data); m_.free()
    if n in WET: continue                                           # one colour each: no need of the picture
    hi = mesh(n + '_hi', b(V), F, col=lin(C), attrs=dict(mixk=step(knee * 1.0, knee * 0.8, V[:, 1]))); pairs.append((hi, lo, {'EMIT': furc if n == 'body' and 'clumps' not in Q else colr, 'NORMAL': plain if 'clumps' in Q else fine.get(n, plain)}, reach))
unwrap([lo for _, lo, *_ in pairs], margin=0.006, close=Q.get('close'), snug=True); tick('unwrapped'); unwrap([low[n] for n in low if n in WET])
im = bake(pairs, name, 2048, T + name, margin=5); tick('baked')
for hi, *_ in pairs: bpy.data.objects.remove(hi)
bones = [(q[0], q[1], q[2]) for q in S['bones']]; names = [q[0] for q in bones]; rig = None if down_ else armature(bones); skin = surface('hide', im['EMIT'], im['NORMAL'], 0.95); objs = [rig] if rig else []
def hang(o, W, J):
    """On its joints; or, for one that's down for good, laid out as it lies and joints done with."""
    if rig: bind(o, rig, names, W, J); return
    o.data.attributes.new('stood', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', b(g(tris_of(o)[0])).astype(np.float32).ravel())       # as it was sculpted, for groom.py, which combs it standing
    v = g(tris_of(o)[0]); v, _ = lay.lain(down_, S['bones'], v, W, J, v * 0); v[:, 1] = np.maximum(v[:, 1], 0); o.data.vertices.foreach_set('co', b(v).astype(np.float32).ravel()); o.data.update()
def heads(W, J, V):
    """All of the face moves with the head, or the eyes, which do, stand out of it when it's bent to feed: `skull` says how much each place is face."""
    if 'loose' in Q:                                              # the body's own skin, which the legs beside it don't drag along
        F_ = np.zeros((len(V), len(names))); np.add.at(F_, (np.arange(len(V))[:, None], J), W); on = np.array([n[0] in 'FH' and len(n) == 3 for n in names]); trunk = np.array([n in ('pelvis', 'spine', 'chest') for n in names]); at_ = np.array([(np.array(q[2]) + np.array(q[3])) / 2 for q in S['bones']])
        k = Q['loose'](V) * F_[:, on].sum(1); F_[:, on] *= (1 - Q['loose'](V))[:, None]; u = F_ * trunk + 1e-3 * trunk / (np.abs(V[:, 2:3] - at_[None, :, 2]) + 0.02); F_ += k[:, None] * u / u.sum(1, keepdims=True); J = np.argsort(-F_, 1)[:, :4]; W = np.take_along_axis(F_, J, 1); W = W / W.sum(1, keepdims=True)
    if 'skull' not in Q: return W, J
    t = Q['skull'](V)[:, None]; F_ = np.zeros((len(V), len(names))); np.add.at(F_, (np.arange(len(V))[:, None], J), W); F_ *= 1 - t; F_[:, names.index('head')] += t[:, 0]; J = np.argsort(-F_, 1)[:, :4]; W = np.take_along_axis(F_, J, 1); return W / W.sum(1, keepdims=True), J
laid = []
for n, o in low.items():
    only = [q[7] for q in Q['parts'] if q[0] == n and len(q) > 7]; m = skin
    if n in WET: m = surface(n, None, None, 0.08); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(H[n][3]).max(0), 1)
    o.data.materials.clear(); o.data.materials.append(m); v, f = tris_of(o); W, J = beasts.bone_weights(S, n if n == 'ear' else 'body', g(v), f, only[0] if only else None); W, J = heads(W, J, g(v)) if n == 'body' else (W, J); laid.append((o, W, J)); objs.append(o)
hue = lambda c: c / np.maximum(c.max(1, keepdims=True), 1) if 'even' in Q else c     # too pale to hold: dimmer, not greener
# ---- coat: locks laid on the dense sculpt, following the way the hair lies
V, F, N, C = H['body']; lo_v, lo_f = tris_of(low['body']); lv = g(lo_v); W, J = heads(*beasts.bone_weights(S, 'body', lv, lo_f, None), lv); tree = cKDTree(lv)
ln = np.empty(len(lv) * 3, np.float32); low['body'].data.vertices.foreach_get('normal', ln); ln = g(ln.reshape(-1, 3)); lie = beasts.comb(S, 'body', lv, ln, J); lie = lie[tree.query(lv, 24)[1]].mean(1) if 'flow' not in Q else Q['flow'](lv)
L, grows = Q['coat'](V, N)
if down_: ly, lq = lay.lain(down_, S['bones'], lv, W, J, ln); grows = grows * ((ly[:, 1] > 0.02) & (lq[:, 1] > -0.75))[tree.query(V)[1]]      # none where it lies on it
wt = (L.max() / L) ** 1.25 * grows; tri, B = tuft.sow(V, F, N, wt, Q['locks'] * (4 if 'even' in Q else 1), r); at = lambda q: (q[tri] * (B[..., None] if q.ndim == 2 else B)).sum(1)
if 'even' in Q:                                                   # four times too many, and the crowded ones pulled out: no bald spots
    q, w = at(V), np.sqrt(at(wt)); keep = np.arange(len(q))
    while len(keep) > Q['locks']:
        d, nn = cKDTree(q[keep]).query(q[keep], 2); s = d[:, 1] * w[keep]; m = nn[:, 1]; s[(m[m] == np.arange(len(m))) & (m > np.arange(len(m)))] = 9; keep = np.delete(keep, np.argsort(s)[:min(len(keep) - Q['locks'], max(1, len(keep) // 20))])
    tri, B = tri[keep], B[keep]
P, NN, CC, LL = at(V), at(N), at(C), at(L)
if 'grizzle' in Q: CC = Q['grizzle'](P, CC, r)                         # each lock a colour of its own, which costs the picture nothing
if 'settle' in Q:                                                 # rooted on the light body, not the sculpt, which it can hide
    from mathutils.bvhtree import BVHTree
    bv = BVHTree.FromPolygons(lv.tolist(), lo_f.tolist()); P = np.array([(lambda h: list(h[0] + h[1] * Q['settle']) if h[0] else list(p))(bv.find_nearest(p)) for p in P.tolist()])
NN /= np.linalg.norm(NN, axis=1)[:, None]; near = tree.query(P)[1]; LL = LL * r.uniform(0.7, 1.25, len(P)); long_, broad, rise = Q['points'](P, NN, r) if 'points' in Q else (1, 1, np.zeros(len(P))); LL = LL * long_          # `points`: how much longer and broader each lock is, and how much further it stands off
NN = NN * 0.6 + ln[near] * 0.4; NN /= np.linalg.norm(NN, axis=1)[:, None]
v, f, uv, n, c, own = tuft.cards(P, NN, lie[near], LL, (LL * Q['wide'][0] + Q['wide'][1]) * broad, hue(lin(CC) * Q['curl'] * r.uniform(1 - vary, 1 + vary, len(P))[:, None]), r, lift=Q['lift'] + rise[:, None], sink=0.003 * Q['scale'], seg=1, spread=Q.get('spread', 0.35))
# the ears' own, short, from root to tip
eV, eF, eN, eC = H['ear']; EL, count = Q['ears']; a, tip, _ = next((q[2], q[3], 0) for q in S['bones'] if q[0] == 'earR'); tri, B = tuft.sow(eV, eF, eN, step(-0.35, 0.1, eN[:, 2]) + Q.get('inner', 0.02) + Q.get('tufts', 0) * step(0.5, 0.62, eC.mean(1)), count, r); eP, eN, eC = at(eV), at(eN), at(eC); eN /= np.linalg.norm(eN, axis=1)[:, None]; side = np.sign(eP[:, :1]); up = (tip - a) * np.concatenate([side, side * 0 + 1, side * 0 + 1], 1); EL = EL * r.uniform(0.7, 1.25, count) * (1 + Q.get('tufts', 0) * step(0.5, 0.62, eC.mean(1)))        # `tufts`: pale hair inside
q = tuft.cards(eP, eN, up / np.linalg.norm(up, axis=1)[:, None], EL, EL * Q['wide'][0] + Q['wide'][1] * 0.6, lin(eC) * Q['curl'] * r.uniform(0.85, 1.15, count)[:, None], r, lift=Q.get('earlift', Q['lift']), sink=0.002 * Q['scale'], seg=1)
k = len(v); ew = np.zeros((len(q[0]), W.shape[1])); ew[:, 0] = 1; ej = np.zeros(ew.shape, int); ej[:, 0] = np.where(eP[q[5], 0] > 0, names.index('earR'), names.index('earL'))
WW, JJ = np.concatenate([W[near][own], ew]), np.concatenate([J[near][own], ej]); v, f, uv, n, c = np.concatenate([v, q[0]]), np.concatenate([f, q[1] + k]), np.concatenate([uv, q[2]]), np.concatenate([n, q[3]]), np.concatenate([c, q[4]])
if isinstance(Q.get('even'), tuple): c = c * np.interp(uv[:, 1], (0, 1), Q['even'])[:, None]          # the locks' picture is dark at the root and pale at the tip, which on so dark a coat shows as scales
if 'whiskers' in Q:                                               # each a chain of short thin cards, so ../../src/fur.ts doesn't take one for a long lock
    at_, d, l, w_, hc = Q['whiskers'](r); m, j_ = len(at_), 5; k = len(v); own = np.tile(tree.query(at_)[1], j_); v2, n2 = [], []
    for j in range(j_):
        e = d + np.array([0, -0.5, 0.35]) * (j / j_) * 0.5; e /= np.linalg.norm(e, axis=1)[:, None]; s_ = np.cross(e, np.cross([0, 1.0, 0], e)); s_ /= np.linalg.norm(s_, axis=1)[:, None]; q = at_ + e * (l / j_)[:, None]
        v2.append(np.stack([p_ + s_ * g_ * w_ / 2 * (1 - t_ / j_ * 0.75) for p_, t_ in ((at_, j), (q, j + 1)) for g_ in (-1, 1)], 1)); n2.append(np.repeat(np.cross(s_, e) * np.sign(d[:, :1]) + [0, 0.6, 0], 4, 0)); at_ = q
    i = np.arange(m * j_)[:, None] * 4 + k; v, f = np.concatenate([v, np.concatenate(v2).reshape(-1, 3)]), np.concatenate([f, i + [0, 1, 3, 2]]); n2 = np.concatenate(n2); n = np.concatenate([n, n2 / np.linalg.norm(n2, axis=1)[:, None]])
    uv = np.concatenate([uv, np.tile([[0.12, 0.1], [0.13, 0.1], [0.12, 0.2], [0.13, 0.2]], (m * j_, 1))]); c = np.concatenate([c, np.tile(lin(np.array(hc)), (m * j_ * 4, 1))]); WW, JJ = np.concatenate([WW, np.repeat(W[own], 4, 0)]), np.concatenate([JJ, np.repeat(J[own], 4, 0)])
fur = surface('hair', pic('tuft', T + 'tuft.png'), None, 0.95, alpha=True)
if down_: v, n = lay.lain(down_, S['bones'], v, WW, JJ, n); v[:, 1] = np.maximum(v[:, 1], 0.004)
for q in laid: hang(*q)
fo = mesh('coat', b(v), f, uv, c, fur, b(n))
if rig: bind(fo, rig, names, WW, JJ)
objs.append(fo); tick('coat'); save(name, objs); tick('saved')
