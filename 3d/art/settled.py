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
# ---- the belt: half as thick, and on the cloth all the way round
coat = dots('cloth', 'coat', 24); s = part('cloth', 'harness')[0]; p = P['cloth'][s]; on = p[:, 1] < 1.065; out0 = lambda q: np.hypot(q[:, 0], q[:, 2]); way = lambda q: np.arctan2(q[:, 0], -q[:, 2]); body = (np.abs(coat[:, 1] - 1.03) < .05) & (out0(coat) < .26); cw, cr, cy = way(coat[body]), out0(coat[body]), coat[body, 1]; bw, br = way(p[on]), out0(p[on]); new = br.copy()
for i in range(on.sum()):
    n_ = np.abs((bw - bw[i] + np.pi) % (2 * np.pi) - np.pi) < .09; c_ = (np.abs((cw - bw[i] + np.pi) % (2 * np.pi) - np.pi) < .06) & (np.abs(cy - p[on][i, 1]) < .03); inner = br[n_].min(); new[i] = (min(inner, np.percentile(cr[c_], 90) + .0005) if c_.any() else inner) + (br[i] - inner) * .55
k = new / br; p[on, 0] *= k; p[on, 2] *= k; P['cloth'][s] = p
s = part('cloth', 'harness')[0]; p = P['cloth'][s]; w0, r0 = way(coat), out0(coat); slim = r0 < .27      # and the webbing under the arms, back to the pack
for i, q in enumerate(p.copy()):
    if not 1.065 <= q[1] < 1.26: continue
    c_ = slim & (np.abs((w0 - way(q[None])[0] + np.pi) % (2 * np.pi) - np.pi) < .07) & (np.abs(coat[:, 1] - q[1]) < .02); n_ = np.linalg.norm(p - q, axis=1) < .022; r = np.hypot(q[0], q[2]); inner = out0(p[n_]).min()
    if c_.any(): k = 1 + ((min(inner, np.percentile(r0[c_], 80) + .0005) + (r - inner) * .7) / r - 1) * (1 - step(1.17, 1.26, q[1])); P['cloth'][s.start + i, [0, 2]] = q[[0, 2]] * k
s = part('cloth', 'buckles')[0]; q = P['cloth'][s]; low = (q[:, 1] < 1.07) & (q[:, 2] < -.05); near = np.abs(bw) < .15; q[low, 2] += br[near].max() - new[near].max(); P['cloth'][s] = q; print('the belt comes in by, mm at most:', round(float((br - new).max()) * 1e3, 1))
# ---- the pack: its front comes on to the back, and round it at the sides, and low down where the back hollows
coat = dots('cloth', 'coat', 24); hood = dots('cloth', 'hood', 24); behind = np.concatenate([coat[coat[:, 2] > 0], hood[hood[:, 2] > 0]])
s = part('cloth', 'pack')[0]; p = P['cloth'][s]; a = np.full(len(p), np.nan)
for i, q in enumerate(p):
    if q[2] > .27: continue
    m = (np.abs(behind[:, 0] - q[0]) < .02) & (np.abs(behind[:, 1] - q[1]) < .02)
    if m.any(): a[i] = behind[m, 2].max()
front = ~np.isnan(a); want = a + .002 - .030 * step(1.22, 1.0, p[:, 1]) - .006; go = np.where(front, np.minimum(0, want - p[:, 2]), 0) * (1 - step(.19, .27, p[:, 2])) * step(.155, .135, np.abs(p[:, 0]))
go = np.maximum(go, -.075); d = np.linalg.norm(p[:, None] - p[None], axis=2); w = np.exp(-(d / .025) ** 2); go = (w @ go) / w.sum(1); p[:, 2] += go; P['cloth'][s] = p; print('the pack comes forward by, mm at most:', round(-go.min() * 1e3, 1))
# ---- how it bends: over the shoulder the sleeve and the body of the coat share the turn (it was a ball in a socket), and the belt goes with the cloth it's on (it stood off as a hoop)
g, a0 = where['cloth']; c = g['corners']; aw = a0 + pad(c * 6) + pad(c * 4) + pad(c * 3) * (1 + bool(g['bright']) + bool(g['tone']) + g.get('stains', 0)); J = np.frombuffer(b, 'u1', c * 4, aw).reshape(-1, 4).astype(int); W = np.frombuffer(b, 'u1', c * 4, aw + pad(c * 4)).reshape(-1, 4) / 255
names = head['bones']; full = np.zeros((c, len(names))); np.add.at(full, (np.arange(c)[:, None], J), W); first = full.copy(); rig = {q[0]: np.array(q[2:5]) for q in json.load(open(os.path.join(HERE, '../src/art/figure.json')))['bones']}
PIT = [float(v) for v in os.environ.get('PIT', '1.21,.11,.20,200').split(',')]                # how high the armpit is, how far round it all gives and how far none does, and for how long it's evened out
s, tri = part('cloth', 'coat'); p = P['cloth'][s]; spot = {}; at_ = np.array([spot.setdefault(tuple(q), len(spot)) for q in np.round(p / .0004).astype(int)]); k = len(spot); own = np.zeros((k, len(names))); many = np.bincount(at_, minlength=k)[:, None]; np.add.at(own, at_, full[s]); own /= many; mid = np.zeros((k, 3)); np.add.at(mid, at_, p); mid /= many
t = at_[tri - s.start]; e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0); e = e[e[:, 0] != e[:, 1]]; near = np.exp(-(np.min([np.linalg.norm(mid - rig['upper' + q], axis=1) for q in 'LR'], axis=0) / float(os.environ.get('WIDE', .15))) ** 4)[:, None]
for _ in range(int(os.environ.get('SOFT', 45))):
    new = np.zeros_like(own); deg = np.zeros((k, 1)); np.add.at(new, e[:, 0], own[e[:, 1]]); np.add.at(new, e[:, 1], own[e[:, 0]]); np.add.at(deg, e[:, 0], 1); np.add.at(deg, e[:, 1], 1); own += (new / np.maximum(deg, 1) - own) * .6 * near
# Under the arm the whole side of the coat goes up with a raised arm, down to the ribs, as a real one does. (From arm to body was a hand's breadth, and the cloth there was drawn out to six times its length as you reached.)
L = 1 / np.maximum(np.linalg.norm(mid[e[:, 0]] - mid[e[:, 1]], axis=1), .003)[:, None]; far = np.linalg.norm((np.c_[np.abs(mid[:, 0]), mid[:, 1:]] - [.175, PIT[0], 0]) * [1, .8, 1], axis=1); pit = step(PIT[2], PIT[1], far)[:, None]; deg = np.zeros((k, 1)); np.add.at(deg, e[:, 0], L); np.add.at(deg, e[:, 1], L)
for _ in range(int(PIT[3])): new = np.zeros_like(own); np.add.at(new, e[:, 0], own[e[:, 1]] * L); np.add.at(new, e[:, 1], own[e[:, 0]] * L); own += (new / np.maximum(deg, 1e-9) - own) * .5 * pit
own /= own.sum(1)[:, None]
full[s] = own[at_]; arms = [i for i, q in enumerate(names) if q[:-1] in ('upper', 'fore', 'hand')]; s = part('cloth', 'harness')[0]; q = P['cloth'][s]; lent = own.copy(); lent[:, arms] = 0; good = lent.sum(1) > .5; lent, by = lent[good] / lent[good].sum(1)[:, None], mid[good]
for i in np.where(q[:, 1] < 1.065)[0]: d = np.linalg.norm(by - q[i], axis=1); w = np.exp(-(d / .03) ** 2) + 1e-9 * (d == d.min()); full[s.start + i] = w @ lent / w.sum()
go = np.abs(full - first).max(1) > .002; J2 = np.argsort(-full, axis=1)[:, :4]; W2 = np.take_along_axis(full, J2, 1); W2 = np.round(W2 / W2.sum(1)[:, None] * 255).astype(int); W2[:, 0] += 255 - W2.sum(1); J[go] = J2[go]; W = np.round(W * 255).astype(int); W[go] = W2[go]; print('corners that bend otherwise:', go.sum())
b[aw:aw + c * 4] = J.astype('u1').tobytes(); b[aw + pad(c * 4):aw + pad(c * 4) + c * 4] = W.astype('u1').tobytes()
# ---- the shoulders: as the arms hang they slope down from the neck (they stood up in two humps, for the coat was made with its arms held out). Shaped as it hangs, and turned back from there
s, tri = part('cloth', 'coat'); p = P['cloth'][s]; was = p.copy(); M = np.tile(np.eye(3), (len(p), 1, 1)); hung = p.copy()
for q, sg in (('L', -1), ('R', 1)):
    w = full[s][:, [names.index(k + q) for k in ('upper', 'fore', 'hand')]].sum(1); a_ = -sg * np.radians(33.); R = np.array([[np.cos(a_), -np.sin(a_), 0], [np.sin(a_), np.cos(a_), 0], [0, 0, 1]]); M += w[:, None, None] * (R - np.eye(3)); hung += w[:, None] * ((p - rig['upper' + q]) @ (R - np.eye(3)).T)
x_ = np.abs(hung[:, 0]); drop = np.interp(x_, [.095, .12, .145, .17, .20, .225, .25, .27], [0, .006, .0175, .028, .033, .033, .025, .012]) * step(1.30, 1.475, hung[:, 1]); d = np.zeros_like(p); d[:, 1] = -drop; p = p + np.linalg.solve(M, d[..., None])[..., 0]; P['cloth'][s] = p; print('the shoulders come down by, mm at most:', round(drop.max() * 1e3, 1))
def facing(p): t = at_[tri - s.start]; q = np.zeros((k, 3)); q[at_] = p; f = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]); n_ = np.zeros((k, 3)); [np.add.at(n_, t[:, j], f) for j in range(3)]; return (n_ / np.maximum(np.linalg.norm(n_, axis=1), 1e-12)[:, None])[at_]
an = a0 + pad(c * 6) + pad(c * 4) + s.start * 3; n_ = np.frombuffer(b, 'i1', len(p) * 3, an).reshape(-1, 3) / 127; n2 = n_ + facing(p) - facing(was); n2 /= np.linalg.norm(n2, axis=1)[:, None]; n2[drop < 1e-5] = n_[drop < 1e-5]; b[an:an + len(p) * 3] = np.round(n2 * 127).astype('i1').tobytes()
# ---- the laces: one lace, crossing from eyelet to eyelet, not a row of crosses
s = part('cloth', 'laces')[0]; p = P['cloth'][s]
for side in (p[:, 0] < 0, p[:, 0] >= 0):
    y = p[side, 1]; row = np.round((y - y.min()) / (y.max() - y.min()) * 5.86 - .43).clip(0, 5); q = p[side]
    for r in range(6): m = row == r; lo_, hi_ = y[m].min(), y[m].max(); d = (q[m, 1] - (lo_ + hi_) / 2) * (.0352 / (hi_ - lo_) - 1); q[m, 1] += d; q[m, 2] -= d * .05
    p[side] = q
boot = dots('cloth', 'boot', 60); boot = boot[(boot[:, 2] < -.01) & (boot[:, 1] > .1)]; lie = p[:, 2].copy()
for i, q in enumerate(p): m = np.hypot(boot[:, 0] - q[0], boot[:, 1] - q[1]) < .005; lie[i] = boot[m, 2].min() - .0028 - p[np.linalg.norm(p - q, axis=1) < .006, 2].mean() if m.any() else 0
w = np.exp(-(np.linalg.norm(p[:, None] - p[None], axis=2) / .006) ** 2); lie = (w @ np.clip(lie, -.02, .004)) / w.sum(1); p[:, 2] += lie; print('the laces come out by, mm:', round(-lie.min() * 1e3, 1), round(-lie.max() * 1e3, 1)); P['cloth'][s] = p
# ---- the teeth and the tongue
s = part('eyes', 'mouth')[0]; p = P['eyes'][s]; p[:, 2] += .0025; p[:, 0] *= .9; P['eyes'][s] = p
for k, (g, a) in where.items():
    del g['lists']
    if np.abs(P[k] - old[k]).max() > 0: print(k, 'moved', np.linalg.norm(P[k] - old[k], axis=1).max().round(4), 'm at most'); b[a:a + g['corners'] * 6] = np.round(P[k] / g['size'] * 32767).astype('<i2').tobytes()
head['settled'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(sys.argv[1] if len(sys.argv) > 1 else FILE, 'wb').write(struct.pack('<I', len(h)) + h + bytes(b[4 + n:]))
