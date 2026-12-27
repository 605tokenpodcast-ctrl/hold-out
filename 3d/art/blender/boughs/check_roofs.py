"""Reads game/roofs.glb and game/fallen.glb back from their bytes and holds them against the game's own shapes (3d/src/eye.ts, tarpOver and the chimney in 3d/src/camp.ts). python check_roofs.py"""
import zlib
import sys, json, struct; import numpy as np, os
H = os.path.dirname(os.path.abspath(__file__))
def read(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); bi = d[28 + n:]
    def get(i):
        q = g['accessors'][i]; v = g['bufferViews'][q['bufferView']]; T = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[q['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[q['type']]
        o = np.frombuffer(bi, T, q['count'] * k, v.get('byteOffset', 0) + q.get('byteOffset', 0)).reshape(-1, k).astype(float); return o / {'u1': 255, '<u2': 65535}[T] if q.get('normalized') else o
    return g, get
def look(f):
    g, get = read(f); print('=====', os.path.basename(f), os.path.getsize(f)); total = 0
    for m in g['meshes']:
        for p in m['primitives']:
            A = {k: get(v) for k, v in p['attributes'].items()}; ix = get(p['indices']).astype(int).ravel(); total += len(ix) // 3; P = A['POSITION']; uv = A['TEXCOORD_0']; nl = np.linalg.norm(A['NORMAL'], axis=1); bad = sum(int((~np.isfinite(v)).sum()) for v in A.values())
            print(m['name'], g['materials'][p['material']]['name'], 'tris', len(ix) // 3, 'corners', len(P), 'bad', bad, 'uv', uv.min(0).round(3), uv.max(0).round(3), 'normals', nl.min().round(3), nl.max().round(3), 'from', P.min(0).round(3), 'to', P.max(0).round(3), *(('weights', A['WEIGHTS_0'].sum(1).min().round(3), A['WEIGHTS_0'].sum(1).max().round(3)) if 'WEIGHTS_0' in A else ()), 'colours' if 'COLOR_0' in A else '')
    print('TOTAL', total, 'triangles'); return g

Q = {}
for name in ('roofs', 'fallen'):
    F = H + '/game/' + name + '.glb'; g, get = read(F); total = 0; print('==', name, os.path.getsize(F), 'pictures inside', len(g.get('images', [])), 'materials', len(g.get('materials', [])), 'moved or turned', [n['name'] for n in g['nodes'] if any(k in n for k in ('translation', 'rotation', 'scale'))], 'more than one part', [m['name'] for m in g['meshes'] if len(m['primitives']) != 1]); blob = b''
    print('mesh | triangles | corners | bad numbers | empty triangles | normals against their face | normal length | uv | colour | from | to')
    for m in g['meshes']:
        p = m['primitives'][0]; a = {k: get(v) for k, v in p['attributes'].items()}; t = get(p['indices']).astype(int).reshape(-1, 3); P = a['POSITION']; Q[m['name']] = (P, t, a); total += len(t); n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); nl = np.linalg.norm(a['NORMAL'], axis=1); C = a['COLOR_0'][:, :3]; uv = a['TEXCOORD_0']
        print(m['name'], '|', len(t), '|', len(P), '|', sum(int((~np.isfinite(v)).sum()) for v in a.values()), '|', int((np.linalg.norm(n, axis=1) / 2 < 1e-10).sum()), '|', int(((n * a['NORMAL'][t].mean(1)).sum(1) < 0).sum()), '|', nl.min().round(3), nl.max().round(3), '|', uv.min(0).round(3), uv.max(0).round(3), '|', C.min().round(3), C.max().round(3), '|', P.min(0).round(2), P.max(0).round(2))
        lo, hi = min(0, uv.min()), max(1, uv.max()); blob += np.round(P / np.abs(P).max() * 32767).astype('<i2').tobytes() + np.round((uv - lo) / (hi - lo) * 65535).astype('<u2').tobytes() + np.round(a['NORMAL'] * 127).astype('i1').tobytes() + np.round(np.sqrt(C / C.max()) * 255).astype('u1').tobytes() + t.astype('<u2').tobytes()
    print('TOTAL', total, 'triangles; packed about', len(blob) >> 10, 'KB,', len(zlib.compress(blob, 9)) >> 10, 'KB on the wire')
def out(name, solid):
    P = Q[name][0]; P = P[P[:, 1] >= .6]; a, b_, h = np.abs(P[:, 0]), -P[:, 2], P[:, 1]; bad = ~solid(a, b_, h, .2); print('  outside the eye\'s shape:', name, int(bad.sum()), 'of', len(P), P[bad][:3].round(2).tolist())
af = lambda a, b, h, e: (b > .6 - .45 - e) & (b < 4.1 + .3 + e) & (h < 3. * (1 - a / 1.9) + e * 1.6)
def de(a, b, h, e): t = (b - .5) / 2.8; half = 1.15 * (1.2 - .38 * t) + e; return (b > .25 - e) & (t < 1 + (.2 + e) / 2.8) & (a < half) & (h < (1.6 - .83 * np.clip(t, 0, 1)) * np.sqrt(np.clip(1 - (a / half) ** 2, 0, 1)) + e)
def ca(a, b, h, e): return (a < 3. + e) & (b > .2 - e) & (b < 5.6 + e) & (h > 1.9 - e) & (h < 2.55 + 1.6 * np.maximum(0, 1 - a / 3.) + e)
for n in ('aframe', 'aframemore', 'aframepoles'): out(n, af)
for n in ('debris', 'debrisboughs', 'debrissticks', 'debrisleaves'): out(n, de)
out('cabin', ca)
for n in ('aframe', 'aframemore', 'aframepoles'):
    P = Q[n][0]; k = (np.abs(P[:, 0]) < 1.28) & (P[:, 2] < -.6) & (P[:, 2] > -4.1); P = P[k]; room = 2.35 + .58 - 2 * np.abs(P[:, 0] / 1.28) - .03 - P[:, 1]; print('  under the tarp:', n, 'least room (m)', room.min().round(3), 'through it', int((room < 0).sum()), 'of', len(P), P[room < 0][:3].round(2).tolist())
def tarp(t):
    a = np.linspace(.08, .92, 200); th = a * np.pi; half = 1.15 * (1.08 - t * .38); h = (1.41 - t * .83) * np.sqrt(1 - (max(0, t - .8) / .2) ** 2 * .75); x = -np.cos(th) * half * 1.07; y = np.sin(th) ** .8 * h * 1.07 - .08; n = np.hypot(x, y - .2); return x + x / n * .135, y + (y - .2) / n * .135
for n in ('debris', 'debrisboughs', 'debrissticks', 'debrisleaves'):
    P = Q[n][0]; bad = []; least = 9; k = 0
    for p in P:
        t = (-.62 - p[2]) / 2.75
        if not 0 <= t <= .84: continue
        x, y = tarp(t)
        if not x[0] < p[0] < x[-1]: continue
        r = np.interp(p[0], x, y) - p[1]; k += 1; least = min(least, r)
        if r < 0: bad.append(p.round(2).tolist())
    print('  under the tarp:', n, 'least room', round(float(least), 3), 'through it', len(bad), 'of', k, bad[:4])
P = Q['cabin'][0]; print('  in the chimney:', int(((np.abs(P[:, 0] + 1.35) < .5) & (np.abs(P[:, 2] + 4.62) < .46)).sum()))
for n in ('torn', 'snapped', 'sunk'): P = Q[n][0]; k = (P[:, 1] < .3) & (P[:, 1] > .02); print('  on the ground:', n, 'lowest', P[:, 1].min().round(2), 'highest', P[:, 1].max().round(2), 'furthest from its middle', np.hypot(P[:, 0], P[:, 2]).max().round(2))