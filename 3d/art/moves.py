"""How real people chop, saw, dig, kneel and lie down, for the survivor at work.

Reads recordings from the Carnegie Mellon motion capture database (free for all uses, mocap.cs.cmu.edu), as BVH files from
https://archive.org/details/cmu-ecstasy-motion-bvh-poser-friendly-2012, puts each in the terms people.ts poses the survivor in (its Hold: hips, back,
head, feet, knees, and where each fist is on the survivor's own arms), and writes src/art/moves.json. Needs numpy.
   python art/moves.py <the .zip> [out.json]
"""
import json, os, sys, zipfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RIG = json.load(open(os.path.join(HERE, '../src/art/figure.json'))); AT = {b[0]: np.array(b[2:5], float) for b in RIG['bones']}; DOWN, PALM = RIG['grip']
span = lambda a, b: np.linalg.norm(AT[a] - AT[b])
LEG, UPPER, FORE = span('thighR', 'shinR') + span('shinR', 'footR'), span('upperR', 'foreR'), span('foreR', 'handR')

# ---- the recording
def axis(a, t):
    c, s = np.cos(t), np.sin(t); o, l = np.zeros_like(t), np.ones_like(t)
    M = {'X': [[l, o, o], [o, c, -s], [o, s, c]], 'Y': [[c, o, s], [o, l, o], [-s, o, c]], 'Z': [[c, -s, o], [s, c, o], [o, o, l]]}[a]
    return np.stack([np.stack(r, -1) for r in M], -2)
def load(Z, k):
    """Where every joint is and how it's turned, frame by frame."""
    name = next(n for n in Z.namelist() if n.endswith(f'/{k}.bvh')); head, mot = Z.read(name).decode('latin1').split('MOTION')
    names, par, off, ch, stack, n = [], {}, {}, {}, [], None
    for l in head.splitlines():
        w = l.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): n = w[1]; names.append(n); par[n] = stack[-1] if stack else None
        elif w[0] == 'End': n = stack[-1] + '_end'; names.append(n); par[n] = stack[-1]; ch[n] = []
        elif w[0] == '{': stack.append(n)
        elif w[0] == '}': stack.pop()
        elif w[0] == 'OFFSET': off[n] = np.array([float(x) for x in w[1:4]])
        elif w[0] == 'CHANNELS': ch[n] = w[2:]
    lines = mot.strip().splitlines(); dt = float(lines[1].split()[-1]); D = np.array([[float(x) for x in l.split()] for l in lines[2:] if l.strip()])
    P, R, i = {}, {}, 0
    for n in names:
        c = ch[n]; v = D[:, i:i + len(c)]; i += len(c); T = np.tile(off[n], (len(D), 1)); M = np.tile(np.eye(3), (len(D), 1, 1))
        for j, q in enumerate(c):
            if q.endswith('position'):
                if par[n] is None: T[:, 'XYZ'.index(q[0])] = v[:, j]
            else: M = M @ axis(q[0], np.radians(v[:, j]))
        if par[n] is None: P[n], R[n] = T, M
        else: p = par[n]; P[n] = P[p] + np.einsum('nij,nj->ni', R[p], T); R[n] = R[p] @ M
    return P, R, dt

# ---- turns, as three.js has them (Euler YXZ)
euler = lambda x, y, z: axis('Y', y) @ axis('X', x) @ axis('Z', z)
def angles(M): return np.arcsin(np.clip(-M[:, 1, 2], -1, 1)), np.arctan2(M[:, 0, 2], M[:, 2, 2]), np.arctan2(M[:, 1, 0], M[:, 1, 1])
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
dot = lambda a, b: (a * b).sum(-1, keepdims=True)
turn = lambda M, v: np.einsum('nij,j->ni', M, v) if v.ndim == 1 else np.einsum('nij,nj->ni', M, v)
def soft(x, s):
    if s <= 0: return x
    r = int(3 * s + 1); w = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); w /= w.sum()
    return np.convolve(np.pad(x, r, mode='edge'), w, 'valid')

def unwound(w, dt):
    """The elbow's swing as an angle that never goes right round: where it would (the hand passing close by the shoulder), it goes back the short way instead, over a quarter of a second."""
    x = w - 2 * np.pi * np.round(np.median(w) / (2 * np.pi))
    if np.ptp(x) < 5.5: return x
    x = (x + np.pi) % (2 * np.pi) - np.pi; m = max(2, int(round(0.13 / dt)))
    for i in np.where(np.abs(np.diff(x)) > 2.5)[0]:
        a, b = max(0, i - m), min(len(x) - 1, i + 1 + m); k = np.arange(b - a + 1) / (b - a); x[a:b + 1] = x[a] + (x[b] - x[a]) * k * k * (3 - 2 * k)
    return x

def pose(Z, k, t0, t1, face=None, turned=0.0, about=None, smooth=1.1):
    """The survivor's Hold for each frame from t0 to t1 (seconds): `face`, `about`: when the way it looks, and the ground between its feet, are taken from."""
    P, R, dt = load(Z, k); n = len(P['hip']); a, b = max(1, int(round(t0 / dt))), min(n - 1, int(round(t1 / dt))); s = LEG / 39.34
    at = lambda t: slice(a, b + 1) if t is None else slice(max(1, int(t / dt) - 2), int(t / dt) + 3)
    f = R['hip'][at(face)][:, :, 2].mean(0); yaw = np.arctan2(f[0], f[2])  # it looks along +z at rest
    W = axis('Y', np.array([np.pi - yaw + turned]))[0]; F = np.diag([-1, 1, -1.0])
    low = np.percentile(np.minimum(P['lFoot_end'][1:, 1], P['rFoot_end'][1:, 1]), 4)
    o = ((P['lFoot'] + P['rFoot']) / 2)[at(about)].mean(0); o[1] = low
    g = {q: ((v[a:b + 1] - o) @ W.T) * s for q, v in P.items()}; q = {m: W @ v[a:b + 1] @ F for m, v in R.items()}; H = {}
    un = lambda x: np.unwrap(x)
    # Hips, back and head.
    cx, cy, cz = map(un, angles(q['chest'])); H['lean'], H['twist'], H['roll'] = -cx, cy, cz
    px, py, pz = map(un, angles(q['hip'])); H['ppitch'], H['pyaw'], H['proll'] = -px - H['lean'] * 0.3, py, pz
    hx, hy, hz = map(un, angles(q['head'])); H['nod'], H['turn'], H['tilt'] = -hx - H['lean'] * 0.22, hy - H['twist'] * 0.15, hz - H['roll'] * 0.25
    Qp = euler(-H['ppitch'] - H['lean'] * 0.3, H['pyaw'], H['proll']); mid = (g['lThigh'] + g['rThigh']) / 2; mid[:, 1] += 0.048
    hips = mid - turn(Qp, np.array([0, AT['thighR'][1] - AT['pelvis'][1], 0])); H['px'], H['py'], H['pz'] = hips.T
    Qs = euler(-H['lean'] * 0.62, (H['pyaw'] + H['twist']) / 2, H['roll'] * 0.5); Qc = euler(-H['lean'], H['twist'], H['roll'])
    chest = hips + turn(Qp, AT['spine'] - AT['pelvis']) + turn(Qs, AT['chest'] - AT['spine'])
    for i, (S, l) in enumerate((('L', 'l'), ('R', 'r'))):
        sg = 1 if i else -1
        # The foot: the ball stays where it was, the heel comes up over it.
        fx, fy, _ = map(un, angles(q[l + 'Foot'])); ball = g[l + 'Foot_end']; tb = AT['toe' + S] - AT['foot' + S]; c, sn = np.cos(fy), np.sin(fy)
        H['fx' + S] = ball[:, 0] - (tb[0] * c + tb[2] * sn); H['fz' + S] = ball[:, 2] - (tb[2] * c - tb[0] * sn); H['fy' + S] = np.maximum(0, ball[:, 1] - 0.09)
        H['fp' + S] = np.where(np.abs(fx) < 0.07, 0, -fx + np.sign(fx) * 0.07); H['fa' + S] = -fy * sg
        # The knee, off the line from hip to ankle.
        hip, knee, ank = g[l + 'Thigh'], g[l + 'Shin'], g[l + 'Foot']; d = unit(ank - hip); k = knee - hip; k = k - d * dot(k, d); w = np.clip(np.linalg.norm(k, axis=1, keepdims=True) / 0.09 - 0.6, 0, 1)
        k = unit(unit(k) * w + unit(np.array([[0.12 * sg, 0, -1.0]])) * (1 - w)); H['k' + S], H['u' + S], H['v' + S] = k[:, 0] * sg, k[:, 1], -k[:, 2]
        # The arm by its angles, on the survivor's own lengths; the fist's hole runs to the thumb's side.
        up_, fo = unit(g[l + 'ForeArm'] - g[l + 'Shldr']), unit(g[l + 'Hand'] - g[l + 'ForeArm']); sh = chest + turn(Qc, AT['upper' + S] - AT['chest']); el = sh + up_ * UPPER; wr = el + fo * FORE
        ax = turn(W @ R[l + 'Hand'][a:b + 1], np.array([0, 0, 1.0])); dn = unit(fo - ax * dot(fo, ax)); palm = np.cross(dn, ax) * -sg; G = wr + dn * DOWN + palm * PALM
        for key, v in zip('xyz', G.T): H[('r' if i else 'l') + key] = v
        for key, v in zip('uvw', ax.T): H[('r' if i else 'l') + key] = v
        d = unit(wr - sh); p0 = turn(Qc, np.array([sg * 0.5, -1, 0.3])); p0 = unit(p0 - d * dot(p0, d)); e = el - sh; far = np.linalg.norm(e - d * dot(e, d), axis=1); e = unit(e - d * dot(e, d))
        H['w' + S] = un(np.arctan2(dot(np.cross(p0, e), d)[:, 0], dot(p0, e)[:, 0])) * sg
        if far.min() < 0.02: H['w' + S] = np.where(far < 0.02, np.median(H['w' + S]), H['w' + S])
        H['w' + S] = unwound(H['w' + S], dt)
    return {key: soft(v, smooth * (0.033 / dt)) for key, v in H.items()}, dt

def period(H, dt, lo, hi):
    """How long a stroke is: when the whole of it comes round to where it was."""
    K = np.stack([H[k] for k in ('lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'py', 'lean', 'twist')], -1); best = (9, 0)
    for T in range(int(lo / dt), int(hi / dt)):
        if T >= len(K) - 4: break
        best = min(best, (np.sqrt(((K[T:] - K[:-T]) ** 2).mean()), T))
    return best[1]

FPS = 20
def sample(H, dt, sec, loop, off=0.0):
    n = int(round(sec * FPS)); t = (np.arange(n) / n * sec if loop else np.linspace(0, sec, n + 1)) + off
    return {k: np.interp(t / dt, np.arange(len(v)), v) for k, v in H.items()}
def round_(H, dt, T, over):
    """Joins the end of a stroke to its beginning, over `over` seconds."""
    n, m = int(round(T / dt)), int(round(over / dt)); out = {}
    for k, v in H.items():
        w = np.clip(np.arange(n) / max(1, m), 0, 1); w = w * w * (3 - 2 * w); nxt = v[np.minimum(np.arange(n) + n, len(v) - 1)]; x = v[:n] * w + nxt * (1 - w); out[k] = np.append(x, x[0])
    return out

def main(zip_, out, plan):
    Z = zipfile.ZipFile(zip_); clips = {}
    for name, c in plan.items():
        H, dt = pose(Z, c['of'], c['at'][0], c['at'][1] + (c.get('join', 0.25) if c.get('loop') else 0), c.get('face'), c.get('turned', 0.0), c.get('about'), c.get('smooth', 1.1)); sec = c['at'][1] - c['at'][0]
        if c.get('loop'): H = round_(H, dt, sec, c.get('join', 0.25))
        S = sample(H, dt, sec, c.get('loop', False)); keep = c.get('keep')
        clips[name] = {'sec': round(sec, 3), 'loop': 1 if c.get('loop') else 0, 'k': {k: [int(round(x * 1000)) for x in (v if np.ptp(v) > 0.004 else v[:1])] for k, v in S.items() if not keep or k in keep}}
    json.dump(clips, open(out, 'w'), separators=(',', ':')); print(os.path.getsize(out), {k: v['sec'] for k, v in clips.items()})

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../src/art/moves.json'), json.load(open(os.path.join(HERE, 'moves.plan.json'))))
