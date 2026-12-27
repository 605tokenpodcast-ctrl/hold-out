"""The mushrooms again with round caps: the sculpted shape (../wild_forms.py, as packed in the game's wild.bin), with each edge that turns a corner split once and bowed out to the curve its normals describe.
The picture and its places stay as they are.    blender -b --python 13_shrooms.py"""
import sys, os, json; H0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']
import kit, bpy, numpy as np; from common import b, mesh
OUT, WK = H0 + '/game/', H0 + '/work/'; unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def packed(path, name):            # one group of a file ../../models.mjs packed, as the game reads it (unpackModel in ../../../src/models.ts): places, directions, picture, nearest triangles
    raw = open(path, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); head = json.loads(raw[4:4 + n]); at = 4 + n
    def take(k, kind): nonlocal at; a = np.frombuffer(raw, kind, k, at); at += (a.nbytes + 3) // 4 * 4; return a
    for g in head['groups']:
        c, (lo, hi) = g['corners'], g['uv']; P = take(c * 3, '<i2').reshape(-1, 3) / 32767 * g['size']; T = lo + take(c * 2, '<u2').reshape(-1, 2) / 65535 * (hi - lo); N = take(c * 3, 'i1').reshape(-1, 3) / 127
        for _ in range(bool(g['bright']) + bool(g['tone'])): take(c * 3, 'u1')
        runs = [[take(k, '<u2').reshape(-1, 3) for k in p['runs']] for p in g['parts']]
        if g['name'] == name: return P, unit(N), T, runs[0][0].astype(int)
P, N, T, near = packed(H0 + '/../../../src/art/wild.bin', 'shrooms'); C = np.ones((len(P), 3))
key = {}; at = np.array([key.setdefault(tuple(np.round(p, 4)), len(key)) for p in P]); W = np.zeros((len(key), 3)); Q = np.zeros((len(key), 3))
for t in near: n = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]); [W.__setitem__(at[j], W[at[j]] + n) for j in t]
for i, a in enumerate(at): Q[a] = P[i]
S = np.zeros((len(key), 3)); [S.__setitem__(a, S[a] + N[i]) for i, a in enumerate(at)]; S = unit(S)            # one normal for each place, whatever the picture's seams do
def split(P, N, T, C, F, at, Q, S, turn, floor):
    P, N, T, C, at, Q, S = map(list, (P, N, T, C, at, Q, S)); mid, new, out = {}, {}, []
    def bent(a, c):
        k = (min(a, c), max(a, c))
        if k not in mid:
            d = Q[c] - Q[a]; ok = S[a] @ S[c] < turn and np.linalg.norm(d) > floor
            if ok: pa, pc = Q[a] + d / 3 - (d / 3 @ S[a]) * S[a], Q[c] - d / 3 + (d / 3 @ S[c]) * S[c]; m = (Q[a] + Q[c]) / 8 + (pa + pc) * 3 / 8; mid[k] = len(Q); Q.append(m); S.append(unit(S[a] + S[c]))
            else: mid[k] = -1
        return mid[k]
    def half(i, j):
        k = (min(i, j), max(i, j))
        if k not in new:
            m = bent(at[i], at[j])
            if m < 0: new[k] = -1
            else: new[k] = len(P); P.append(Q[m]); N.append(unit(N[i] + N[j])); T.append((T[i] + T[j]) / 2); C.append((C[i] + C[j]) / 2); at.append(m)
        return new[k]
    for x, y, z in F:
        e = [half(x, y), half(y, z), half(z, x)]; v = [x, y, z]; on = [q >= 0 for q in e]
        if sum(on) == 0: out.append((x, y, z))
        elif sum(on) == 3: out += [(x, e[0], e[2]), (e[0], y, e[1]), (e[2], e[1], z), (e[0], e[1], e[2])]
        else:
            for r in range(3):
                a, m = v[r:] + v[:r], e[r:] + e[:r]
                if sum(on) == 1 and m[0] >= 0: out += [(a[0], m[0], a[2]), (m[0], a[1], a[2])]; break
                if sum(on) == 2 and m[2] < 0: out += [(a[0], m[0], m[1]), (m[0], a[1], m[1]), (a[0], m[1], a[2])]; break
    return tuple(np.array(q) for q in (P, N, T, C)) + (np.array(out), np.array(at), np.array(Q), np.array(S))
R = split(P, N, T, C, near, at, Q, S, .86, .020); print('INFO first pass', len(near), 'to', len(R[4])); R = split(*R, .90, .045); P2, N2, T2, C2, F2 = R[:5]
use = np.unique(F2); to = np.full(len(P2), -1); to[use] = np.arange(len(use)); P2, N2, T2, C2, F2 = P2[use], N2[use], T2[use], C2[use], to[F2]; n = np.cross(P2[F2[:, 1]] - P2[F2[:, 0]], P2[F2[:, 2]] - P2[F2[:, 0]]); keep = np.linalg.norm(n, axis=1) > 1e-10; F2 = F2[keep]
print('INFO triangles', len(near), 'to', len(F2), 'corners', len(P2), 'facing wrong', int(((n[keep] * N2[F2].sum(1)).sum(1) < 0).sum()), 'before', int(sum(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]) @ N[t].sum(0) < 0 for t in near)))
bpy.ops.wm.read_factory_settings(use_empty=True); o = mesh('shrooms', b(P2), F2, np.c_[T2[:, 0], 1 - T2[:, 1]], C2[:, :3], None, b(N2)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'shrooms.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
json.dump(dict(shrooms=dict(kind='wild', p=np.round(P2, 5).ravel().tolist(), n=np.round(N2, 4).ravel().tolist(), uv=np.round(T2, 5).ravel().tolist(), c=np.round(C2[:, :3], 4).ravel().tolist(), i=F2.ravel().tolist())), open(WK + 'shrooms.json', 'w')); print('INFO glb', os.path.getsize(OUT + 'shrooms.glb')); print('DONE')
