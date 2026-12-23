"""python lay.py: how a moose and a deer lie once they're down: on the side, every leg on the ground, the neck let go. Worked out from the
sculpts moose1.py and beast1.py leave, once, and kept in ../../src/art/lie.json: the game puts a whole one down with it (src/kill.ts), and
beast2.py bakes the eaten ones already lying so."""
import json, os; import numpy as np
from where import WORK
PLACE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/art/lie.json'); A = np.array
def turn(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); i, j = [(1, 2), (2, 0), (0, 1)][axis]; m = np.eye(3); m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m
def quat(m):
    w = np.sqrt(max(0, 1 + np.trace(m))) / 2; return [float(round(q, 5)) for q in ((m[2, 1] - m[1, 2]) / 4 / w, (m[0, 2] - m[2, 0]) / 4 / w, (m[1, 0] - m[0, 1]) / 4 / w, w)]
def matrix(q): x, y, z, w = q; return A([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def moved(bones, local, V, W, J, N=None):
    """A skin with its joints turned (each about its own place, on top of its parent's)."""
    names = [q[0] for q in bones]; R, T = [], []
    for n, par, at, *_ in bones:
        r = local.get(n, np.eye(3))
        if par: k = names.index(par); R.append(R[k] @ r); T.append(T[k] + R[k] @ at - R[-1] @ at)
        else: R.append(r); T.append(at - r @ at)
    R, T = A(R), A(T); out = (W[..., None] * (np.einsum('nkij,nj->nki', R[J], V) + T[J])).sum(1)
    if N is None: return out
    n = (W[..., None] * np.einsum('nkij,nj->nki', R[J], N)).sum(1); return out, n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
def lain(of, bones, V, W, J, N):
    """The same, brought down: x is up, off the ground; what bears on it is pressed flat."""
    P = json.load(open(PLACE))[of]; v, n = moved(bones, {k: matrix(q) for k, q in P['turn'].items()}, V, W, J, N); y = v[:, 0] + P['up']
    return np.stack([P['back'] - v[:, 1], y, v[:, 2]], 1), np.stack([-n[:, 1], n[:, 0], n[:, 2]], 1)

# Degrees at each joint from the top down: forward is +. The uppermost legs have slid off the lower ones and lie stretched; one below is folded under.
LEGS = dict(FR=(20, 4, -14, -24), FL=(4, 26, -58, -28), HR=(-20, 8, -10, -22), HL=(12, -14, 16, -22))
NECK = dict(moose=dict(lift=(3, 5, 25), roll=(-16, -20, -30), ear=0), deer=dict(lift=(6, 8, 14), roll=(-4, -6, -12), ear=-46))
def solve(of, bones, parts, back):
    names = [q[0] for q in bones]; base = {n: q[3] for q in bones for n in [q[0]]}; V, W, J, _ = parts['body']; near = J[:, 0]
    trunk = np.isin(near, [names.index(n) for n in ('pelvis', 'spine', 'chest')]) & (W[:, 0] > 0.6); wide = -V[trunk, 0].min(); up = wide * 0.93; local = {}
    def low(pick, loc): return min((moved(bones, loc, v[m], w[m], j[m])[:, 0].min() for v, w, j, m in pick if m.any()), default=0) + up
    for leg, bend in LEGS.items():                                                        # swung in till its foot is down
        foot = [(v, w, j, np.isin(j[:, 0], [names.index(f'{leg}{i}') for i in (2, 3)]) & (w[:, 0] > 0.5)) for v, w, j, _ in parts.values()]
        def at(a): return {**local, **{f'{leg}{i}': (turn(2, -a) if not i else np.eye(3)) @ turn(0, d) for i, d in enumerate(bend)}}
        lo, hi = -15.0, 45.0
        for _ in range(22): m = (lo + hi) / 2; lo, hi = (m, hi) if low(foot, at(m)) > 0.0 else (lo, m)
        local = at(lo); print(of, leg, 'swung in', round(lo, 1))
    q = NECK[of]; head = [(v, w, j, np.isin(j[:, 0], [names.index('head')]) & (w[:, 0] > 0.6)) for v, w, j, _ in parts.values()]
    def at(a): return {**local, **{n: turn(1, a * s) @ turn(2, r) @ turn(0, l) for n, s, l, r in zip(('neck0', 'neck1', 'head'), (1, 0.8, -0.7), q['lift'], q['roll'])}, 'earL': turn(2, q['ear'])}
    lo, hi = -40.0, 50.0
    for _ in range(22): m = (lo + hi) / 2; lo, hi = (m, hi) if low(head, at(m)) > -0.01 else (lo, m)
    local = at(lo); print(of, 'neck let down', round(lo, 1)); return dict(up=round(float(up), 4), back=back, turn={k: quat(m) for k, m in local.items() if abs(np.trace(m) - 3) > 1e-6})
if __name__ == '__main__':
    import pickle, beast_forms, fast_simplification as fs; from beast_forms import beasts
    out = {}
    for of, back in (('moose', 1.35), ('deer', 0.85)):
        S = beasts.SPEC[of]; H = pickle.load(open(f'{WORK}/{of}_hi.pkl', 'rb')); parts = {}
        for n, want, only in (('body', 9000, None), ('ear', 500, None), ('hoof', 600, None), ('antler', 4000, 'head')):
            if n not in H: continue
            v, f = fs.simplify(H[n][0].astype(np.float32), H[n][1].astype(np.int32), target_count=want); v = v.astype(float); W, J = beasts.bone_weights(S, 'ear' if n == 'ear' else 'body', v, f, only); parts[n] = (v, W, J, f)
        out[of] = solve(of, S['bones'], parts, back)
    json.dump(out, open(PLACE, 'w'), separators=(',', ':')); print(os.path.getsize(PLACE), 'bytes')
