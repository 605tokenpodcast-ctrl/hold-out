"""The last touches to the packed survivor, by measuring what's worn against what's under it: the hat's brim stands a finger clear of the forehead all
round (it lay in the skin, which made its edge ragged), the pack's padded side is shaped to the back it's carried on, and the teeth are set back
behind the lips. Run it once, after everything else (gloves.py last); it marks the file, and won't do it twice.

    python art/settled.py"""
import json, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(HERE, '../src/art/survivor.bin')
b = bytearray(open(FILE, 'rb').read()); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n])
if head.get('settled'): sys.exit('already settled')
if not head.get('gloved'): sys.exit('run gloves.py first')
pad = lambda k: k + 3 & ~3; step = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b_ - a), 0, 1))
at = 4 + n; where = {}
for g in head['groups']:
    c = g['corners']; where[g['name']] = (g, at); at += pad(c * 6) + pad(c * 4) + pad(c * 3) * (1 + bool(g['bright']) + bool(g['tone']) + g.get('stains', 0)) + pad(c * 4) * 2 * bool(g['bones']); g['lists'] = []
    for p in g['parts']: g['lists'].append(np.frombuffer(b, '<u2', p['runs'][0], at).reshape(-1, 3).astype(int)); at += sum(pad(r * 2) for r in p['runs'])
    for m in g.get('morphs', []): at += pad(m['corners'] * 2) + pad(m['corners'] * 6) + (pad(m['corners'] * 3) if g.get('turns') else 0)
assert at == len(b), (at, len(b))
P = {k: np.frombuffer(b, '<i2', g['corners'] * 3, a).reshape(-1, 3) / 32767 * g['size'] for k, (g, a) in where.items()}; old = {k: p.copy() for k, p in P.items()}
part = lambda g, name: next((slice(p['at'], p['at'] + p['corners']), l) for p, l in zip(where[g][0]['parts'], where[g][0]['lists']) if p['name'] == name)
def dots(g, name, many=40):
    """Points all over a part, so it can be measured between its corners too."""
    t = P[g][part(g, name)[1]]; u = np.random.default_rng(1).random((many, 3)); u /= u.sum(1)[:, None]; return np.einsum('ki,tij->tkj', u, t).reshape(-1, 3)
# ---- the hat: how far out the skin and the brim are, every ten degrees round the head, at the brim's own height
MID = np.array([0, .008]); BRIM = .007; turn = lambda p: np.arctan2(p[:, 0], -(p[:, 2] - MID[1])); out = lambda p: np.hypot(p[:, 0], p[:, 2] - MID[1]); ring = np.radians(np.arange(-180, 180, 10))
skin, brim = dots('face', 'face'), dots('cloth', 'band', 12); push = np.zeros(36)
for i, a in enumerate(ring):
    near = lambda p, w: np.abs((turn(p) - a + np.pi) % (2 * np.pi) - np.pi) < np.radians(w)
    q = brim[near(brim, 7)]; low = q[:, 1].min(); edge = q[q[:, 1] < low + .006]; s = skin[near(skin, 5)]; s = s[np.abs(s[:, 1] - low) < .006]; push[i] = max(0, np.percentile(out(s), 95) + BRIM - out(edge).max()) if abs(a) < 1.35 else 0      # not over the ears: it lies on them
soft = np.array([.25, .5, .25]); push = np.maximum(push, np.convolve(np.r_[push[-1], push, push[0]], soft, 'valid')); push = np.convolve(np.r_[push[-1], push, push[0]], soft, 'valid'); print('the brim comes out by, mm:', (push * 1e3).round(1))
for g, name in (('cloth', 'hat'), ('cloth', 'band'), ('cloth', 'headlamp'), ('cloth', 'lens')):
    s = part(g, name)[0]; p = P[g][s]; r = out(p); k = np.interp(turn(p), np.r_[ring, np.pi], np.r_[push, push[0]]) * (1 - step(1.765, 1.80, p[:, 1]) if name == 'hat' else 1) * step(.02, .06, r); p[:, [0, 2]] += (p[:, [0, 2]] - MID) * (k / np.maximum(r, 1e-6))[:, None]; P[g][s] = p
# ---- the pack: its front comes on to the back, and round it at the sides, and low down where the back hollows
coat = dots('cloth', 'coat', 24); hood = dots('cloth', 'hood', 24); behind = np.concatenate([coat[coat[:, 2] > 0], hood[hood[:, 2] > 0]])
s = part('cloth', 'pack')[0]; p = P['cloth'][s]; a = np.full(len(p), np.nan)
for i, q in enumerate(p):
    if q[2] > .27: continue
    m = (np.abs(behind[:, 0] - q[0]) < .02) & (np.abs(behind[:, 1] - q[1]) < .02)
    if m.any(): a[i] = behind[m, 2].max()
front = ~np.isnan(a); want = a + .002 - .030 * step(1.22, 1.0, p[:, 1]) - .006; go = np.where(front, np.minimum(0, want - p[:, 2]), 0) * (1 - step(.19, .27, p[:, 2])) * step(.155, .135, np.abs(p[:, 0]))
go = np.maximum(go, -.075); d = np.linalg.norm(p[:, None] - p[None], axis=2); w = np.exp(-(d / .025) ** 2); go = (w @ go) / w.sum(1); p[:, 2] += go; P['cloth'][s] = p; print('the pack comes forward by, mm at most:', round(-go.min() * 1e3, 1))
# ---- the teeth and the tongue
s = part('eyes', 'mouth')[0]; p = P['eyes'][s]; p[:, 2] += .0025; p[:, 0] *= .9; P['eyes'][s] = p
for k, (g, a) in where.items():
    del g['lists']
    if np.abs(P[k] - old[k]).max() > 0: print(k, 'moved', np.linalg.norm(P[k] - old[k], axis=1).max().round(4), 'm at most'); b[a:a + g['corners'] * 6] = np.round(P[k] / g['size'] * 32767).astype('<i2').tobytes()
head['settled'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(sys.argv[1] if len(sys.argv) > 1 else FILE, 'wb').write(struct.pack('<I', len(h)) + h + bytes(b[4 + n:]))
