"""Puts the three together: fewer triangles where a skin is near flat, the shade baked at each corner, and rides.glb for ../../models.mjs."""
import sys, os, pickle, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from hull import *
def unglb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bin_ = b[28 + n:]; G = {}
    def get(i, k, T='<f4'): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; return np.frombuffer(bin_, T, a['count'] * k, v['byteOffset']).reshape(-1, k)
    for m in g['meshes']: p = m['primitives'][0]; A = p['attributes']; G[m['name']] = M(get(A['POSITION'], 3), get(A['NORMAL'], 3), get(p['indices'], 1, '<u4').astype(int).reshape(-1, 3), get(A['COLOR_0'], 3).astype(float), get(A['TEXCOORD_0'], 2)).pick(slice(None))
    return G
G = {}
L = []
for n in ('plane', 'heli', 'boat'): q = pickle.load(open(f'{HERE}/work_{n}.pkl', 'rb')); L += q.pop('letters'); G.update(q)
# The paint, the bare metal and what's inside go as one: how much a corner shines like metal goes on the sheet (its u, past 20).
def one(G, name):
    a, b = G[name], G.pop(name + '_metal'); a.t = np.clip(a.t, -9, 9); b.t = np.clip(b.t, -9, 9); tinted = (b.c.max(1) - b.c.min(1)) / b.c.max(1) > .3; b.t[~tinted, 0] += 40; G[name] = join([a, b])
for n in ('plane', 'floats', 'skis', 'ski', 'tailski', 'heli', 'boat'): one(G, n)
for n in ('rotor', 'tailrotor', 'prop'): G[n].t = np.clip(G[n].t, -9, 9)
G = {k: welded(m) for k, m in G.items()}; glb(HERE + '/a.glb', G)
subprocess.run(['node', HERE + '/simpler.mjs', HERE + '/a.glb', HERE + '/b.glb', 'plane:.05:.0045', 'heli:.05:.0045', 'boat:.05:.003', 'floats:.05:.003', '*:.05:.0015'], check=True)
G = {k: welded(m) for k, m in unglb(HERE + '/b.glb').items()}
# Letters go on last, over the skin as it's drawn: under a simpler skin they came through in pieces.
by = {}
for flat, place, across, up, on, way, c, off, far in L: by.setdefault(on, []).append(laid(flat, place, across, up, G[on], way, off, c, far))
for n, q in by.items(): G[n] = join([G[n]] + q)
AT = {'rotor': (0, 3.18, -.2), 'tailrotor': (-.24, 1.99, 5.62)}
def bake(names, **k):
    L = {n: G[n] for n in names}; [m.move(AT[n]) for n, m in L.items() if n in AT]; shaded({n: m for n, m in L.items() if 'glass' not in n}, **k); [m.move(-np.array(AT[n])) for n, m in L.items() if n in AT]
bake(['plane', 'floats', 'prop']); bake(['skis']); bake(['ski']); bake(['tailski']); bake(['heli', 'rotor', 'tailrotor']); bake(['boat'], far=.8)
for n in ('plane_glass', 'heli_glass'): G[n].t[:] = .5; G[n].c[:] = 1
glb(sys.argv[1] if len(sys.argv) > 1 else HERE + '/rides.glb', G)
for n, m in G.items(): print(n, len(m.v), 'corners', len(m.f), 'triangles', m.v.min(0).round(2), m.v.max(0).round(2))
