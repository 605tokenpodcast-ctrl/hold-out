"""Grows the fur round the survivor's hood and the bobble on the hat, lock by lock.

The ruff is a strip of a wild dog's fur as it's sewn to a parka: short thick wool at the skin, and long guard hairs that stand out from it, lean one way round, gather to points and sink at their ends.
The bobble is yarn cut round: dense, every end blunt. Both are drawn with the animals' picture of hairs (tuft.webp) and coloured along their length in ../src/figure.ts.
Run it after man2.py and before or after beard.py (./blender/README.md); it may be run again.

    python art/ruff.py [where to write the model]"""
import json, os, struct, sys
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(HERE, '../src/art/survivor.bin'); r = np.random.default_rng(31); A = np.array
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); pad = lambda k: k + 3 & ~3; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
b = open(FILE, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); at = 4 + n; raw = {}; seat = {}
for g in head['groups']:
    a0 = at; c = g['corners']; at += pad(c * 6) + pad(c * 4) + pad(c * 3) + pad(c * 3) * (bool(g['bright']) + bool(g['tone']) + g.get('stains', 0))
    if g['bones']:
        if g['name'] == 'fur': J, W = (np.frombuffer(b, 'u1', c * 4, at + pad(c * 4) * k).reshape(c, 4) for k in (0, 1)); seat = {p['name']: (J[p['at']], W[p['at']]) for p in g['parts']}
        at += 2 * pad(c * 4)
    for p in g['parts']: at += sum(pad(k * 2) for k in p['runs'])
    for m in g.get('morphs', []): at += pad(m['corners'] * 2) + pad(m['corners'] * 6) + (pad(m['corners'] * 3) if g.get('turns') else 0)
    raw[g['name']] = b[a0:at]
assert at == len(b)

V_, UV_, N_, C_, J_, W_, parts = [], [], [], [], [], [], []
def strips(P, N, go, L, wide, seg, sink, tone, tip=0.01, roll=0.5, taper=0.0):
    """Locks from P along `go`, each a strip of `seg` pieces that sinks toward its end; `tip`: where on the picture of hairs it ends (0 its very points)."""
    m = len(P); at_ = P.copy(); X = [at_]
    for s in range(seg): t = (s + 0.5) / seg; d = unit(go + A([0, -1.0, 0]) * (sink * t ** 1.5)); at_ = at_ + d * (L / seg)[:, None]; X.append(at_)
    X = np.stack(X, 1); d = np.gradient(X, axis=1); nc = np.broadcast_to(N[:, None], X.shape); a = np.cross(d, nc); a = unit(np.where(np.linalg.norm(a, axis=-1, keepdims=True) < 1e-7, np.cross(d, [0.3, 0.9, 0.2]), a)); up = unit(np.cross(a, d)); q = r.normal(0, roll, m)[:, None, None]; a = a * np.cos(q) + up * np.sin(q); half = wide[:, None, None] / 2 * (1 - taper * np.linspace(0, 1, seg + 1))[None, :, None]
    v = np.stack([X - a * half, X + a * half], 2).reshape(-1, 3); c = r.integers(0, 4, m); flip = r.random(m) < 0.5; u0, u1 = (c + 0.03) / 4, (c + 0.97) / 4; u0, u1 = np.where(flip, u1, u0), np.where(flip, u0, u1); t = np.linspace(0.99, tip, seg + 1)
    uv = np.stack([np.stack([np.repeat(u0[:, None], seg + 1, 1), np.repeat(u1[:, None], seg + 1, 1)], -1), np.broadcast_to(t[None, :, None], (m, seg + 1, 2))], -1).reshape(-1, 2); K = 2 * (seg + 1); g = np.arange(seg)[:, None] * 2 + A([[0, 1, 3, 0, 3, 2]]); f = np.arange(m)[:, None, None] * K + g.reshape(-1, 3)[None]
    return v, uv, np.repeat(unit(nc * 0.8 + unit(d) * 0.4).reshape(m, seg + 1, 3), 2, 1).reshape(-1, 3), np.repeat(np.repeat(tone[:, None], seg + 1, 1), 2, 1).reshape(-1), f
def part(name, layers, shares):
    """`shares`: for each layer, how much of it is drawn near, middling and far."""
    first = sum(map(len, V_)); tris, k = [], first
    for v, uv, nr, tone, f in layers: V_.append(v); UV_.append(uv); N_.append(nr); C_.append(np.repeat(tone[:, None], 3, 1)); J_.append(np.tile(seat[name][0], (len(v), 1))); W_.append(np.tile(seat[name][1], (len(v), 1))); tris.append(f + k); k += len(v)
    runs = [np.concatenate([t[:round(len(t) * s[j])].reshape(-1, 3) for t, s in zip(tris, shares)]) for j in range(3)]; parts.append((name, first, k - first, runs)); print(name, sum(len(t) for t in tris), 'locks,', [len(q) for q in runs], 'triangles')

# ---- the ruff: a soft ring on the shoulders. `a` goes round it from the chin, `u` round the roll itself: 0 outward, a quarter turn up, and on in toward the neck.
def places(n): i = np.arange(n); a = (r.random() + i * 0.7548777) % 1 * 2 * np.pi; u = (r.random() + i * 0.5698403) % 1 * 3.9 - 1.15; return a + r.normal(0, 0.03, n), u + r.normal(0, 0.03, n)     # evenly spread, so that no gap is left
def frame(a, u):
    cen = np.stack([0.112 * np.sin(a), 1.529 - 0.012 * np.cos(a), 0.02 - 0.122 * np.cos(a)], 1); out = np.stack([np.sin(a), 0 * a, -np.cos(a)], 1); nn = out * np.cos(u)[:, None] + A([0, 1.0, 0]) * np.sin(u)[:, None]; over = -out * np.sin(u)[:, None] + A([0, 1.0, 0]) * np.cos(u)[:, None]; return cen, nn, over, np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
ga, gu = places(260); gc, gn, _, _ = frame(ga, gu); G = gc + gn * 0.016; lean = r.normal(0, 1, (260, 2)); tone_ = r.normal(0, 1, 260); tree = cKDTree(G)                    # the bunches it parts into
def ruff(n, long, wide, seg, stand, sink, light, messy, roll, taper=0.0):
    a, u = places(n); cen, nn, over, round_ = frame(a, u); P = cen + nn * 0.0155; d, i = tree.query(P, 3); w = 1 / (d + 0.004); w /= w.sum(1)[:, None]; k = (lean[i] * w[..., None]).sum(1); tn = (tone_[i] * w).sum(1)
    inward = step(1.3, 2.4, u); go = nn * (stand * (1 - 0.65 * inward))[:, None] + over * (-0.32 - 0.8 * step(0.7, 1.7, u)[:, None] + 0.17 * k[:, :1] + r.normal(0, messy, (n, 1))) + round_ * (0.42 * np.where(a < np.pi, 1, -1)[:, None] + 0.2 * k[:, 1:] + r.normal(0, messy, (n, 1)))                       # from the chin back round the neck
    near = G[i[:, 0]] + gn[i[:, 0]] * 0.03 - P; go = unit(go) + 0.2 * unit(near - nn * (near * nn).sum(1)[:, None]) * step(0.0, 0.012, d[:, 0])[:, None]
    front = step(0.9, 0.3, np.minimum(a, 2 * np.pi - a)) * step(0.5, 1.4, u); L = long * r.uniform(0.7, 1.2, n) * (1 - 0.5 * inward) * (1 - 0.35 * front) * np.exp(0.10 * tn)
    return strips(P, nn, unit(go), L, wide * r.uniform(0.75, 1.25, n), seg, sink, light * np.exp(0.06 * tn + r.normal(0, 0.05, n)), roll=roll, taper=taper)
part('ruff', [ruff(1000, 0.027, 0.018, 1, 0.22, 0.0, 0.18, 0.5, 0.25), ruff(1500, 0.042, 0.0105, 2, 0.8, 0.9, 0.3, 0.24, 0.55), ruff(330, 0.056, 0.009, 3, 0.9, 1.1, 0.33, 0.32, 0.8),
              ruff(440, 0.037, 0.026, 1, 0.5, 0.5, 0.27, 0.2, 0.25)], ((1, 0.6, 0.06), (1, 0.45, 0.03), (1, 0.3, 0), (0, 0, 1)))                      # far off a few wide locks, that nothing shows between
# ---- the bobble: a ball of cut yarn.
def ball(n, wide):
    i = np.arange(n) + 0.5; z = 1 - 2 * i / n; g_ = np.pi * (1 + 5 ** 0.5) * i; d = np.stack([np.sqrt(1 - z * z) * np.cos(g_), z, np.sqrt(1 - z * z) * np.sin(g_)], 1)[r.permutation(n)]
    return strips(A([0, 1.785, 0.025]) + d * 0.010, unit(d + r.normal(0, 0.5, (n, 3))), unit(d + r.normal(0, 0.11, (n, 3))), 0.029 * r.uniform(0.9, 1.05, n), wide * r.uniform(0.8, 1.2, n), 1, 0.05, 0.4 * np.exp(r.normal(0, 0.16, n)), tip=0.4, roll=1.5)
part('pom', [ball(600, 0.0125), ball(132, 0.024)], ((1, 0.5, 0), (0, 0, 1)))

# ---- and back into the model
V, U, N, C, J, W = (np.concatenate(q) for q in (V_, UV_, N_, C_, J_, W_)); c = len(V); assert c < 65536; size = float(np.abs(V).max()); bright = float(C.max())
pack = lambda a: a.tobytes() + bytes(-len(a.tobytes()) % 4); out = [pack(np.round(V / size * 32767).astype('<i2')), pack(np.round(np.clip(U, 0, 1) * 65535).astype('<u2')), pack(np.round(unit(N) * 127).astype('i1')), pack(np.round(np.sqrt(C / bright) * 255).astype('u1')), pack(J.astype('u1')), pack(W.astype('u1'))]
for _, _, _, runs in parts:
    for q in runs: out.append(pack(q.astype('<u2')))
g = next(q for q in head['groups'] if q['name'] == 'fur'); g.update(corners=c, size=size, uv=[0, 1], bright=bright, parts=[dict(name=a, at=s, corners=k, runs=[q.size for q in runs]) for a, s, k, runs in parts]); raw['fur'] = b''.join(out)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); made = struct.pack('<I', len(h)) + h + b''.join(raw[q['name']] for q in head['groups'])
open(sys.argv[1] if len(sys.argv) > 1 else FILE, 'wb').write(made); print(len(b) >> 10, 'KB before,', len(made) >> 10, 'KB now')
