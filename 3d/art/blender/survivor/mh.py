"""MakeHuman's human (CC0): its corners, faces and shapes, in the game's space (metres, y up, looking toward -z)."""
import numpy as np, gzip, os, glob
ROOT = os.environ.get('MESHES', 'base-meshes') + '/'; DATA = ROOT + 'mpfb/mpfb2-master/src/mpfb/data/'; MH = ROOT + 'mh/'
def load(path=None):
    """Corners, picture places, and for each group its faces (four corners each; a triangle repeats its last) and their picture places."""
    V, T, G, cur = [], [], {}, None
    for l in open(path or DATA + '3dobjs/base.obj', encoding='utf-8'):
        q = l.split()
        if not q: continue
        if q[0] == 'v': V.append([float(v) for v in q[1:4]])
        elif q[0] == 'vt': T.append([float(v) for v in q[1:3]])
        elif q[0] in 'go' and len(q) > 1: cur = q[1]
        elif q[0] == 'f':
            f = [c.split('/') for c in q[1:]]; f += [f[-1]] * (4 - len(f)); G.setdefault(cur, []).append([[int(c[0]) - 1 for c in f], [int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in f]])
    return np.array(V), np.array(T), {k: (np.array([a for a, _ in v]), np.array([b for _, b in v])) for k, v in G.items()}
def target(name):
    """How far a shape moves each corner: (which, how far)."""
    p = DATA + 'targets/' + name + '.target.gz'; I, D = [], []
    for l in gzip.open(p, 'rt', encoding='utf-8'):
        q = l.split()
        if len(q) == 4 and not l.startswith('#'): I.append(int(q[0])); D.append([float(v) for v in q[1:]])
    return np.array(I, int), np.array(D).reshape(-1, 3)
def add(V, mix):
    V = V.copy()
    for n, k in mix.items():
        if k: i, d = target(n); V[i] += d * k
    return V
def both(name, k): return {name.replace('*', 'l'): k, name.replace('*', 'r'): k}
def game(V): return np.asarray(V, float) * [-0.1, 0.1, -0.1]
def macro(age=.2, race='caucasian', sex='male', muscle=.5, weight=.5):
    """age 0 young .. 1 old; muscle and weight 0..1, .5 the middle."""
    out = {}; three = lambda v, n: [(f'min{n}', max(0, 1 - 2 * v)), (f'average{n}', 1 - abs(2 * v - 1)), (f'max{n}', max(0, 2 * v - 1))]
    for a, ka in (('young', 1 - age), ('old', age)):
        out[f'macrodetails/{race}-{sex}-{a}'] = ka
        for m, km in three(muscle, 'muscle'):
            for q, kw in three(weight, 'weight'):
                k = ka * km * kw
                if k > 1e-4: out[f'macrodetails/universal-{sex}-{a}-{m}-{q}'] = k
    return out
