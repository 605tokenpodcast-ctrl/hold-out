"""The webbing of the harness, from the buckles back under the arms, and its loose ends: bends as the coat under it does, and lies on top of it. Under 1.1 m it once went stiff with the belt,
so on the run, with your shoulders turning against your hips, the coat swallowed it and let bits of it out again. Put right in the packed survivor, in place, after gathers.py and before ../../beard.py.

    python art/blender/survivor/webbing.py [folder]"""
import json, os, struct, sys
import numpy as np
from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '../../../src/art/'); out = sys.argv[1] + '/' if len(sys.argv) > 1 else ART; OVER = float(os.environ.get('OVER', .0045)); TOP = 1.0
B = bytearray(open(ART + 'survivor.bin', 'rb').read()); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}; pad = lambda k: k + 3 & ~3
if not head.get('gathered'): sys.exit('run gathers.py first')
if head.get('webbed'): sys.exit('already done')
for k, ty, w in (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4)): s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w); at += pad(s)
first = []
for p in G['parts']:
    for i, r in enumerate(p['runs']):
        if i == 0: first.append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int).copy())
        at += pad(r * 2)
num = {p['name']: i for i, p in enumerate(G['parts'])}; names = head['bones']; P = col['P'] / 32767 * G['size']; full = np.zeros((c, len(names))); np.add.at(full, (np.arange(c)[:, None], col['J'].astype(int)), col['W'] / 255)
full0 = full.copy()
# (From the ribs down the game takes the arms' share out of the coat: `loosen` in src/skirt.ts. The webbing is to go with what's left.)
k = np.clip((P[:, 1] - TOP) / .22, 0, 1); k = k * k * (3 - 2 * k); arms = [i for i, q in enumerate(names) if q[:-1] in ('upper', 'fore', 'hand')]; loose = np.abs(P[:, 0]) <= .26; full[np.ix_(loose, arms)] *= k[loose][:, None]; full /= np.maximum(full.sum(1), 1e-9)[:, None]
# ---- which of it is webbing: every piece that hangs under the buckles and isn't the belt
h = G['parts'][num['harness']]; T = first[num['harness']]; key = np.unique(np.round(P / .0002).astype(int), axis=0, return_inverse=True)[1].ravel(); e = key[T]; _, piece = connected_components(coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), shape=(key.max() + 1,) * 2), False)
mine = np.arange(h['at'], h['at'] + h['corners']); who = []
for k in np.unique(piece[key[mine]]):
    s = mine[piece[key[mine]] == k]; lo, hi = P[s, 1].min(), P[s, 1].max()
    if 1.03 < lo < 1.11: who.append(s); print('a piece from', lo.round(3), 'to', hi.round(3), 'side', P[s, 0].mean().round(3), len(s))
assert len(who) == 4, len(who)
# ---- the coat as a cloud of places
t = first[num['coat']]; q = P[t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); a = np.linalg.norm(f, axis=1); r = np.random.default_rng(1); i = r.choice(len(t), 400000, p=a / a.sum()); u = -np.log(r.random((len(i), 3))); u /= u.sum(1)[:, None]; D = np.einsum('ki,kij->kj', u, q[i]); DN = (f / np.maximum(a, 1e-12)[:, None])[i]; DW = np.einsum('ki,kij->kj', u, full[t[i]]); tree = cKDTree(D)
for s in who:
    v = P[s].copy(); near, j = tree.query(v, k=24); N = DN[j].mean(1); N /= np.linalg.norm(N, axis=1)[:, None]; was = ((v[:, None] - D[j]) * DN[j]).sum(2).mean(1)
    # How much too low its deepest corner is thereabouts: that much it all comes out, so that it stays flat.
    d = np.linalg.norm(v[:, None] - v[None], axis=2); need = np.maximum(0, OVER - was); most = np.where(d < .016, need[None], 0).max(1); g = np.exp(-(d / .012) ** 2); up = (g * most[None]).sum(1) / g.sum(1); u = np.clip((1.15 - v[:, 1]) / .03, 0, 1); u = (u * u * (3 - 2 * u))[:, None]; v += N * up[:, None] * u                             # (not at the buckle, which it comes out of)
    near, j = tree.query(v, k=24); w = np.exp(-(near / .02) ** 2) + 1e-9; w = (w[..., None] * DW[j]).sum(1); w = w / w.sum(1)[:, None] * u + full0[s] * (1 - u); J = np.argsort(-w, axis=1, kind='stable')[:, :4]; w = np.take_along_axis(w, J, 1); w = np.round(w / w.sum(1)[:, None] * 255).astype(int); w[:, 0] += 255 - w.sum(1)
    now = ((v[:, None] - D[j]) * DN[j]).sum(2).mean(1); print('over the coat, mm: least', (was.min() * 1e3).round(1), '->', (now.min() * 1e3).round(1), 'usual', (np.median(was) * 1e3).round(1), '->', (np.median(now) * 1e3).round(1), 'the arms have up to', full[t[i]][:, :, arms].sum(2)[j].max().round(2))
    col['P'][s] = np.round(np.clip(v / G['size'], -1, 1) * 32767); col['J'][s] = np.where(w > 0, J, 0); col['W'][s] = w
data = bytes(B[4 + n:]); head['webbed'] = True; hd = json.dumps(head, separators=(',', ':')).encode(); hd += b' ' * (-len(hd) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(hd)) + hd + data); print(len(B), '->', os.path.getsize(out + 'survivor.bin'))
