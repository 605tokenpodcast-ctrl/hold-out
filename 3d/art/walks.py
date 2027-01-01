"""How real people set off, stop, turn and go round bends, for the survivor's whole body.

Reads recordings from the Carnegie Mellon motion capture database (free for all uses, mocap.cs.cmu.edu), as FBX files from
https://archive.org/details/Huge_FBX_Mocap_Library, and writes src/art/walks.bin: for each thirtieth of a second, where the walker
is and faces, and how the body and the feet are from there, in the numbers people.ts poses the figure with (hold.ts).
src/walks.ts reads it. Needs numpy and scipy.   python art/walks.py <folder of .fbx files>
"""
import json, os, sys
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from gait import world, euler_yxz

LEG, FPS = 0.826, 30
# Which recordings, and which part of each (frames, 24 a second). 104: a man setting off, stopping and walking round bends; 139: running round them; the rest: runs from standing, and about-faces.
CLIPS = [('104_05', 0, 999), ('104_19', 18, 999), ('104_20', 0, 125), ('104_28', 12, 999), ('104_29', 0, 999), ('104_02', 0, 999), ('104_06', 8, 999), ('104_08', 10, 999), ('104_09', 0, 999), ('104_10', 0, 999),
         ('104_22', 40, 350), ('104_30', 40, 999), ('104_31', 36, 999), ('104_32', 36, 999), ('139_10', 14, 109), ('139_11', 12, 999), ('139_12', 12, 185), ('139_13', 12, 999), ('127_03', 14, 999), ('141_03', 8, 999),
         ('105_02', 50, 335), ('105_17', 30, 290), ('132_18', 10, 999)]
BODY = ['px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'lean', 'twist', 'roll', 'nod', 'turn', 'sL', 'oL', 'eL', 'iL', 'sR', 'oR', 'eR', 'iR']
FOOT = ['fx', 'fz', 'fy', 'fp', 'fa', 'down']
KEYS = ['x', 'z', 'yaw'] + BODY + [k + s for s in 'LR' for k in FOOT]


def clip(name, folder):
    P, R = world(f'{folder}/{name}.fbx')
    P0, R0 = {n: P[n][0] for n in P}, {n: R[n][0] for n in R}
    P, R = {n: P[n][1:] for n in P}, {n: R[n][1:] for n in R}
    N = len(P['hip']); L = np.linalg.norm(P0['lThigh'] - P0['lShin']) + np.linalg.norm(P0['lShin'] - P0['lFoot']); m = LEG / L
    hip = (P['lThigh'] + P['rThigh']) / 2 * m
    # The way the hips and the chest face between them, and where the hips are, with the sway of each step smoothed out.
    look = sum(np.einsum('nij,j->ni', R[n] @ R0[n].T, np.array([0, 0, 1.0])) for n in ('hip', 'chest')) / 2
    smooth = lambda v, s: gaussian_filter1d(v, s * 24, mode='nearest')
    yaw = smooth(np.unwrap(np.arctan2(-look[:, 0], -look[:, 2])), 0.16); X, Z = smooth(hip[:, 0], 0.17), smooth(hip[:, 2], 0.17)
    f = np.stack([-np.sin(yaw), 0 * yaw, -np.cos(yaw)], -1); r = np.stack([-f[:, 2], 0 * yaw, f[:, 0]], -1); u = np.tile([0, 1.0, 0], (N, 1))
    W = np.stack([r, u, -f], 1); flip = np.diag([-1, 1, -1.0]); g = lambda p: np.einsum('nij,nj->ni', W, p)
    root = np.stack([X, 0 * X, Z], -1); rot = lambda n: np.einsum('nij,njk,kl->nil', W, R[n] @ R0[n].T, flip)
    c = dict(x=X - X[0], z=Z - Z[0], yaw=yaw)
    h = g(hip - root); c['px'], c['hipY'], c['pz'] = h.T
    pp, c['pyaw'], c['proll'] = euler_yxz(rot('hip')); cp, c['twist'], c['roll'] = euler_yxz(rot('chest')); hp, hy, _ = euler_yxz(rot('head'))
    c['ppitch'], c['lean'], c['nod'], c['turn'] = -pp, -cp, -hp, hy - c['twist'] * 0.15
    C = rot('chest')
    for s, S in (('l', 'L'), ('r', 'R')):
        q = g(P[s + 'ForeArm'] - P[s + 'Shldr']); q /= np.linalg.norm(q, axis=1)[:, None]; w = g(P[s + 'Hand'] - P[s + 'ForeArm']); w /= np.linalg.norm(w, axis=1)[:, None]
        q, w = np.einsum('nji,nj->ni', C, q), np.einsum('nji,nj->ni', C, w); sg = 1 if S == 'R' else -1
        A = np.arcsin(np.clip(-q[:, 2], -1, 1)); o = np.arctan2(q[:, 0], -q[:, 1]); co, so = np.cos(-o), np.sin(-o); x = co * w[:, 0] - so * w[:, 1]; y = so * w[:, 0] + co * w[:, 1]; z = w[:, 2]
        ca, sa = np.cos(-A), np.sin(-A); y, z = ca * y - sa * z, sa * y + ca * z
        c['s' + S], c['o' + S], c['e' + S], c['i' + S] = A, o * sg, np.arccos(np.clip(-y, -1, 1)), np.unwrap(np.arctan2(-x, -z) * sg)
        # The foot as people.ts plans it: where its ankle would stand were it flat, so that the ball stays put as the heel comes up, and the ankle as it rocks on the heel.
        a_ = g(P[s + 'Foot'] * m - root); fp, fa, _ = euler_yxz(rot(s + 'Foot')); fa = np.unwrap(fa)
        c['fp' + S], c['fa' + S] = -fp, fa; c['ax' + S], c['ay' + S], c['az' + S] = a_.T
    return name, c


def finish(clips):
    # How each of them stands still: what's told as a lean or a nod is told from there.
    who = {}
    for n, c in clips:
        v = np.hypot(np.gradient(c['x']), np.gradient(c['z'])) * 24; who.setdefault(n[:3], []).append({k: a[v < 0.2] for k, a in c.items()})
    rest = {w: {k: float(np.median(np.concatenate([q[k] for q in L]))) if sum(len(q[k]) for q in L) > 6 else None for k in L[0]} for w, L in who.items()}
    out, part = [], {n: slice(a, b) for n, a, b in CLIPS}
    for n, c in clips:
        c = {k: a[part[n]] for k, a in c.items()}; c['x'], c['z'] = c['x'] - c['x'][0], c['z'] - c['z'][0]
        r = rest[n[:3]]; t = np.arange(len(c['x'])) / 24; T = np.arange(0, t[-1], 1 / FPS)
        for k, to in (('ppitch', 0), ('lean', 0.03), ('nod', 0), ('proll', 0), ('roll', 0), ('fpL', 0), ('fpR', 0)): c[k] = c[k] - r[k] + to
        c['nod'] = c['nod'] - c['lean'] * 0.22
        c['py'] = 0.957 + (c['hipY'] - r['hipY'])
        for S in 'LR':
            # Were it flat, with the ball where it is, its ankle would stand so much lower and further back.
            up, fa = np.maximum(c['fp' + S], 0), c['fa' + S]; ty, tz = -0.07, -0.135; ey, ez = ty * np.cos(up) + tz * np.sin(up) - ty, tz * np.cos(up) - ty * np.sin(up) - tz
            c['fy' + S] = c['ay' + S] - r['ay' + S] + ey; c['fx' + S] = c['ax' + S] + ez * np.sin(fa); c['fz' + S] = c['az' + S] + ez * np.cos(fa)
        d = {k: CubicSpline(t, c[k])(T) for k in KEYS if not k.startswith('down')}
        s, co = np.sin(d['yaw']), np.cos(d['yaw'])
        for S in 'LR':
            # Down: hardly moving over the ground, and hardly off it.
            wx, wz = d['x'] + d['fx' + S] * co + d['fz' + S] * s, d['z'] + d['fz' + S] * co - d['fx' + S] * s
            v = np.hypot(np.gradient(wx), np.gradient(wz)) * FPS; v = np.convolve(np.pad(v, 1, 'edge'), [.25, .5, .25], 'valid'); on = (v < 0.75) & (d['fy' + S] < 0.055)
            for want in (True, False):  # no flicker: nothing shorter than two frames
                i = 0
                while i < len(on):
                    j = i
                    while j < len(on) and on[j] == on[i]: j += 1
                    if on[i] == want and j - i < 3 and i and j < len(on): on[i:j] = not want
                    i = j
            d['down' + S] = on * 1.0; d['fy' + S] = np.maximum(d['fy' + S], 0)
        out.append((n, d))
    return out, rest


if __name__ == '__main__':
    clips, rest = finish([clip(c[0], sys.argv[1]) for c in CLIPS]); head, data = [], []
    for n, d in clips:
        head.append([n, len(d['x'])]); A = np.stack([d[k] for k in KEYS], -1); assert np.abs(A).max() < 16, (n, [KEYS[i] for i in np.where(np.abs(A).max(0) >= 16)[0]])
        data.append(np.round(A * 2000).astype('<i2'))
    D = np.concatenate(data); meta = json.dumps(dict(fps=FPS, keys=KEYS, clips=head), separators=(',', ':')).encode(); meta += b' ' * (-(4 + len(meta)) % 4)
    # Each curve on its own, as steps from one moment to the next: they pack to half the size.
    body = np.diff(D, axis=0, prepend=np.zeros((1, D.shape[1]), '<i2')).T.astype('<i2').tobytes()
    here = os.path.dirname(os.path.abspath(__file__)); open(os.path.join(here, '../src/art/walks.bin'), 'wb').write(np.array([len(meta)], '<u4').tobytes() + meta + body)
    print(len(D), 'moments', len(D) / FPS, 's'); import gzip; print(len(body), len(gzip.compress(body)))
    for w, r in rest.items(): print(w, {k: round(v, 2) for k, v in r.items() if v is not None and k in ('ppitch', 'lean', 'nod', 'sL', 'oL', 'eL', 'iL', 'ayL', 'ayR', 'fpL', 'hipY', 'axL', 'axR', 'faL', 'faR')})
