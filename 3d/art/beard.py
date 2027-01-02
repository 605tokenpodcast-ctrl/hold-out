"""Grows the survivor's beard, moustache and hair, lock by lock, on the face as it is, and draws the picture of hairs they're made of.

Each lock is a narrow strip that leaves the skin at a slant and bends the way hair hangs, turned a little one way or the other about its own length, so that there's depth between them.
Full ones in the middle of a beard, shorter and thinner ones toward its edge, and along the edge only single hairs: where hair grows, and how thick, is read off the face's own picture.
Every lock goes with the skin it stands on, in all the faces that one can pull. Run it last of what changes survivor.bin (./blender/README.md); it may be run again.

    python art/beard.py [where to write the model] [where to write the picture]"""
import json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '../src/art'); FILE = f'{ART}/survivor.bin'; r = np.random.default_rng(12)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); pad = lambda k: k + 3 & ~3

# ---- the picture: eight strips of hairs side by side, roots at the bottom. Four full, two looser, one of stray hairs, one of short single ones.
KINDS = [(30, 0.36, 0.20, 0.98)] * 4 + [(15, 0.38, 0.30, 0.98)] * 2 + [(5, 0.34, 0.30, 0.98), (9, 0.42, 0.12, 0.97)]                   # how many, how wide they stand, how far they part at the tips, how long
def hairs(path, w=128, h=512, up=4):
    im = Image.new('RGBA', (w * 8 * up, h * up), (0, 0, 0, 0)); tone = Image.new('L', im.size, 150); d, g = ImageDraw.Draw(im), ImageDraw.Draw(tone)
    for c, (n, wide, part, long) in enumerate(KINDS):
        for i in range(n):
            x0 = np.clip(r.normal(0, wide * 0.6), -wide, wide); tuft_ = np.array([-0.6, 0.05, 0.62])[r.integers(3)] * wide; pull = 0.55 * (tuft_ - x0) * (c < 6) + r.normal(0, 0.03); t0 = r.uniform(0, 0.34) if c < 7 else r.uniform(0, 0.45); L = long * (r.uniform(0.62, 1.0) if c < 7 else r.uniform(0.35, 1.0)) * (1 - 0.35 * (abs(x0) / wide) ** 2); t = np.linspace(0, 1, 24); ph, a = r.uniform(0, 6.3), r.uniform(0.01, 0.045)
            x = x0 * (1 - 0.25 * t) + (pull + np.sign(x0) * r.uniform(-0.3, 1) * part * 0.5) * t ** 1.8 + a * np.sin(ph + t * r.uniform(4, 9)) * t; x = np.clip(x, -0.46, 0.46); X, Y = (c + 0.5 + x) * w * up, (1 - t0 - t * (L - t0)) * h * up
            light = np.clip(70 + 120 * (i / n) ** 1.3 + r.normal(0, 38), 35, 255); thick = r.uniform(3.4, 6.4) * (1.25 if c > 5 else 1)
            for k in range(23):
                q = [(X[k], Y[k]), (X[k + 1], Y[k + 1])]; b = thick * up * (1 - 0.85 * t[k] ** 1.5); d.line(q, fill=(255, 255, 255, 255), width=max(2, round(b))); g.line(q, fill=int(light * (0.8 + 0.25 * t[k])), width=max(2, round(b)))
    a = im.split()[3].resize((w * 8, h), Image.BOX); k = np.asarray(a, np.float32) / 255; full = np.asarray(im.split()[3], np.float32) / 255; T = np.asarray(tone, np.float32) * full; s = Image.fromarray(T).resize((w * 8, h), Image.BOX); s = np.asarray(s) / np.maximum(k, 1e-3)
    P = [(np.where(k > 0.02, s, 0) * (k > 0.02), (k > 0.02).astype(np.float32))]                                  # between the hairs, the shade of the nearest ones
    while min(P[-1][0].shape) > 2: P.append(tuple((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4 for q in P[-1]))
    f = None
    for c, q in P[::-1]: own = c / np.maximum(q, 1e-6); f = own if f is None else np.where(q > 0, own, f.repeat(2, 0).repeat(2, 1))
    f = np.clip(f, 0, 255).astype(np.uint8); Image.merge('RGBA', [Image.fromarray(f)] * 3 + [a]).save(path, 'WEBP', quality=72, alpha_quality=85, method=6, exact=True)

# ---- the model as it is
b = open(FILE, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); at = 4 + n; raw = {}; G = {}
def take(t, k, w):
    global at
    a = np.frombuffer(b, t, k * w, at).reshape(k, w); at += pad(a.nbytes); return a
for g in head['groups']:
    a0 = at; c, (lo, hi) = g['corners'], g['uv']; q = dict(P=take('<i2', c, 3) / 32767 * g['size'], UV=lo + take('<u2', c, 2) / 65535 * (hi - lo), N=take('i1', c, 3) / 127.0)
    for k in range(bool(g['bright']) + bool(g['tone']) + g.get('stains', 0)): take('u1', c, 3)
    if g['bones']: q['J'] = take('u1', c, 4); q['W'] = take('u1', c, 4)
    q['parts'] = {p['name']: (p['at'], p['corners'], [take('<u2', k, 1).reshape(-1, 3).astype(int) for k in p['runs']]) for p in g['parts']}; q['moves'] = {}
    for m in g.get('morphs', []):
        i = take('<u2', m['corners'], 1)[:, 0]; D = np.zeros((c, 3)); D[i] = take('<i2', m['corners'], 3) / 32767 * m['size']; q['moves'][m['name']] = D
        if g.get('turns'): take('i1', m['corners'], 3)
    raw[g['name']] = b[a0:at]; G[g['name']] = q
assert at == len(b)

# ---- places on the skin, and how thick hair grows at each
F = G['face']; T = F['parts']['face'][2][0]; pic = Image.open(f'{ART}/face.webp').convert('RGB'); I = np.asarray(pic.filter(ImageFilter.GaussianBlur(4)), np.float32) / 255; px = I.shape[0] - 1
area = np.linalg.norm(np.cross(F['P'][T[:, 1]] - F['P'][T[:, 0]], F['P'][T[:, 2]] - F['P'][T[:, 0]]), axis=1); S = 260000; tri = T[r.choice(len(T), S, p=area / area.sum())]; B = r.dirichlet([1, 1, 1], S)
on = lambda q, i=slice(None): (q[tri[i]] * B[i][..., None]).sum(1); P, N, UV = on(F['P']), unit(on(F['N'])), on(F['UV']); col = I[(UV[:, 1] * px).astype(int).clip(0, px), (UV[:, 0] * px).astype(int).clip(0, px)]; light = col @ [0.3, 0.55, 0.15]
# What's inside the mouth and behind the lids isn't skin: something lies further out from the middle of the head than it does.
o = P - [0, 0, -0.005]; az = np.arctan2(o[:, 0], -o[:, 2]); far = np.hypot(o[:, 0], o[:, 2]); key = ((az + np.pi) / 0.05).astype(int) * 1000 + ((P[:, 1] - 1.4) / 0.004).astype(int); most = np.zeros(key.max() + 1); np.maximum.at(most, key, far); skin = (far > most[key] - 0.006) | (np.abs(P[:, 0]) > 0.06)
dark = np.where(skin & (col[:, 0] - col[:, 1] < 0.24), step(0.43, 0.30, light), 0.0); tree = cKDTree(P); x, y, z = P.T; ax = np.abs(x)
beardy = (z < 0.014) & (y < 1.632) & ~((y > 1.598) & (ax < 0.036)); behind = (z > 0.014) & (y > 1.572); side = (z > -0.032) & (y >= 1.632); ear = np.linalg.norm((np.stack([ax, y, z], 1) - [0.081, 1.628, 0.012]) / [0.021, 0.034, 0.022], axis=1) < 1
grow = dark * (beardy | behind | side) * ~ear; near = tree.query(P, 60, workers=-1)[1]; thick = grow[near].mean(1); wide_ = thick[tree.query(P, 400, workers=-1)[1][:, ::8]].mean(1)                   # within 2 mm, and within about 5
# The hat's own rim, all round: what's under it lies flat, and higher up there's none.
hat = G['cloth']['P'][slice(*(lambda q: (q[0], q[0] + q[1]))(G['cloth']['parts']['hat']))]; ha = np.arctan2(hat[:, 0], -hat[:, 2]); bins = np.linspace(-np.pi, np.pi, 33); rim_ = np.array([hat[(ha >= a) & (ha < c), 1].min() for a, c in zip(bins[:-1], bins[1:])]); rim = lambda q: np.interp(np.arctan2(q[..., 0], -q[..., 2]), (bins[1:] + bins[:-1]) / 2, rim_, period=2 * np.pi)
noise3 = lambda q, s, seed: (lambda k: k[cKDTree(R := np.random.default_rng(seed).uniform(-0.15, 0.15, (int(4 * (0.3 / s) ** 2), 3)) + [0, 1.6, 0]).query(q, 3)[1]].mean(-1))(np.random.default_rng(seed + 1).normal(0, 1, int(4 * (0.3 / s) ** 2)))

V_, UV_, N_, C_, J_, W_, parts, roots = [], [], [], [], [], [], [], []
FAR = (0, 0, 1); EDGE = (1, 0.55, 0.15)
def locks(name, layers):
    """Lays the locks of one part, in layers: how many, where (0..1 for every place), long, wide, which pictures, how far out they start, how much they roll, how light.
    `share`: how much of a layer is drawn near, middling and far. Far off a fifth of the thin locks left bald patches, so a few wide ones are laid for that alone (FAR)."""
    global r
    tris, cards = [], []; first = sum(map(len, V_))
    for q in layers:
        kept = r; r = np.random.default_rng(q['many']) if q.get('share') == FAR or 'own' in q else r                                                  # (the rest stays as it was, lock for lock)
        k = np.maximum(q['where'], 0); i = r.choice(S, q['many'], replace=False, p=k / k.sum()); i = i[q.get('sort', slice(None))]; m = len(i); p, nn = P[i], N[i]; seg = q.get('seg', 3); L = q['long'][i] * r.uniform(0.72, 1.18, m); w = q['wide'] * r.uniform(0.75, 1.25, m) * (0.7 + 0.3 * np.clip(L / 0.02, 0, 1))
        flow = q['flow'][i]; flow = unit(flow - nn * (flow * nn).sum(1)[:, None]); flow = unit(flow + np.cross(nn, flow) * (r.normal(0, q.get('mess', 0.16), m) + 0.16 * noise3(p, 0.012, 5))[:, None]); out = q['out'] * r.uniform(0.6, 1.35, m); hang = np.array([0, -1.0, 0.0]); X = [p - nn * 0.0012]; at_ = p; curl = r.normal(0, q.get('curl', 0.12), (m, seg))
        for s in range(seg):
            t = (s + 0.5) / seg; go = unit(flow * 1.0 + nn * (out * (1 - t) ** 1.3)[:, None] + hang * (q.get('hang', 0.5) * t) + np.cross(nn, flow) * curl[:, s][:, None]); at_ = at_ + go * (L / seg)[:, None]
            j = tree.query(at_, 6, workers=-1)[1]; base, up = P[j].mean(1), unit(N[j].mean(1)); hgt = ((at_ - base) * up).sum(1); least = 0.0009 + 0.0035 * q.get('rise', 0.5) * np.sin(np.pi * min(t, 0.5)); at_ = at_ + up * np.maximum(least - hgt, 0)[:, None]
            under = step(-0.004, 0.003, at_[:, 1] - rim(at_)); hgt = ((at_ - base) * up).sum(1); at_ = at_ - up * (np.maximum(hgt - 0.0012, 0) * under)[:, None]; X.append(at_)
        if 'least' in q: low = q['least'][i]; X = [np.stack([a[:, 0], np.maximum(a[:, 1], np.minimum(low + r.normal(0, 0.0012, m), p[:, 1] - 0.003)), a[:, 2]], 1) for a in X]
        X = np.stack(X, 1); d = np.gradient(X, axis=1); nc = np.broadcast_to(nn[:, None], X.shape); a = unit(np.cross(d, nc)); up = unit(np.cross(a, d)); roll = r.normal(0, q['roll'], m)[:, None, None]; a = a * np.cos(roll) + up * np.sin(roll); half = w[:, None, None] / 2
        side_ = (X[:, :, None] + np.stack([-a * half, a * half], 2)).reshape(m, -1, 3); c = r.choice(q['pics'], m); flip = r.random(m) < 0.5; u0, u1 = (c + 0.02) / 8, (c + 0.98) / 8; u0, u1 = np.where(flip, u1, u0), np.where(flip, u0, u1); t = np.linspace(1, 0.01, seg + 1); uv = np.stack([np.stack([np.repeat(u0[:, None], seg + 1, 1), np.repeat(u1[:, None], seg + 1, 1)], -1), np.broadcast_to(t[None, :, None], (m, seg + 1, 2))], -1).reshape(m, -1, 2)
        head_ = unit(X - np.array([0, 1.63, 0.0])); nr = unit(nc * 0.7 + head_ * 0.35 + a * np.sin(roll) * 0.5 + r.normal(0, 0.16, m)[:, None, None] * a); nr = np.repeat(nr, 2, 1)
        tone = np.exp(0.13 * noise3(p, 0.012, 7) + 0.11 * r.normal(0, 1, m)) * q.get('light', 1.0); base = np.array([0.0445, 0.0270, 0.0165]) * tone[:, None]; red = np.clip(r.normal(0.1, 0.25, m) + q.get('red', 0), 0, 1)[:, None]; base = base * (1 - red) + base * [1.5, 1.22, 0.95] * red; base = np.where(r.random(m)[:, None] < q.get('grey', 0.03), base * 0.5 + base.mean(1, keepdims=True) * 1.0, base)
        depth = np.interp(np.linspace(0, 1, seg + 1), [0, 0.35, 1], [q.get('deep', 0.35), 0.8, 1.2]); below = 1 - 0.35 * step(-0.2, -0.8, nn[:, 1]); cc = np.repeat((base * below[:, None])[:, None] * depth[None, :, None], 2, 1)
        K = 2 * (seg + 1); start = first + sum(len(z) for z in cards); g = np.arange(seg)[:, None] * 2 + np.array([[0, 1, 3, 0, 3, 2]]); f = start + np.arange(m)[:, None, None] * K + g.reshape(-1, 3)[None]; tris.append(f.reshape(m, -1, 3)); cards.append(side_.reshape(-1, 3))
        r = kept; V_.append(side_.reshape(-1, 3)); UV_.append(uv.reshape(-1, 2)); N_.append(nr.reshape(-1, 3)); C_.append(cc.reshape(-1, 3)); w4 = F['W'][tri[i]].astype(float); best = B[i].argmax(1); J_.append(np.repeat(F['J'][tri[i]][np.arange(m), best], K, 0)); W_.append(np.repeat(F['W'][tri[i]][np.arange(m), best], K, 0)); roots.append(np.repeat(i, K))
    shares = [q.get('share', (1, 0.55, 0.05)) for q in layers]; runs = [np.concatenate([t[:round(len(t) * s[j])].reshape(-1, 3) for t, s in zip(tris, shares)]) for j in range(3)]; parts.append((name, first, sum(map(len, V_)) - first, runs)); print(name, sum(len(t) for t in tris), 'locks,', [len(q) for q in runs], 'triangles')

down = np.tile([0.0, -1.0, 0.0], (S, 1)); lip = (ax < 0.034) & (y > 1.580) & (z < -0.075); chin = step(1.60, 1.56, y) * step(0.05, 0.02, ax); solid = step(0.45, 0.9, wide_); edge = step(0.04, 0.3, thick) * (1 - 0.8 * solid); soft = step(0.25, 0.5, wide_) * (1 - solid)
be = beardy & ~lip & (y > 1.515) & ~((ax < 0.027) & (y > 1.562) & (z < -0.07)); flow = np.where((z < -0.03)[:, None], down + np.stack([x * 4.0, 0 * x, -0.45 * step(0.05, 0.0, ax)], 1), down + np.stack([0 * x, 0 * x, np.full(S, -0.12)], 1)); long = (0.013 + 0.013 * step(0.25, 1, wide_) + 0.012 * chin) * (0.55 + 0.45 * solid)
locks('beard', [dict(many=420, seg=2, where=be * solid * thick, long=long * 0.8, wide=0.0102, pics=[0, 1, 2, 3], flow=flow, out=0.45, roll=0.35, rise=0.3, light=0.62, deep=0.5),
                dict(many=850, where=be * solid * thick, mess=0.22, curl=0.2, long=long, wide=0.0062, pics=[0, 1, 2, 3, 4, 5], flow=flow, out=0.95, roll=0.6, rise=1.0, light=1.0),
                dict(many=200, seg=2, where=be * solid * thick, long=long * 1.15, wide=0.0085, pics=[6], flow=flow, out=1.3, roll=0.8, rise=1.3, mess=0.35, curl=0.3, light=1.3),
                dict(many=420, where=be * soft, long=long * 0 + 0.0125, wide=0.0062, pics=[4, 5], flow=flow, out=0.5, roll=0.35, seg=2, rise=0.3, mess=0.28, light=0.9, deep=0.6, share=EDGE),
                dict(many=620, where=be * edge, long=long * 0 + 0.0082, wide=0.0062, pics=[7], flow=flow, out=0.35, roll=0.2, seg=1, rise=0.1, mess=0.3, light=0.95, deep=0.7, share=EDGE),
                dict(many=298, seg=2, where=be * solid * thick, long=long, wide=0.0155, pics=[0, 1, 2, 3], flow=flow, out=0.6, roll=0.25, rise=0.5, light=0.9, deep=0.7, share=FAR)])
ts = lip & (y < 1.603); tf = np.stack([np.sign(x) * (0.35 + 14 * ax), np.full(S, -0.8), -0.1 + 0 * x], 1)
locks('tash', [dict(many=110, seg=2, where=ts * thick, long=0.0115 + 0.16 * ax, wide=0.0066, pics=[0, 1, 2, 3], flow=tf, out=0.5, roll=0.35, light=0.7, deep=0.5, least=np.where(ax < 0.024, 1.5862, 1.57)),
               dict(many=170, where=ts * thick, long=0.0115 + 0.2 * ax, wide=0.0046, pics=[3, 4, 5, 5], flow=tf, out=0.85, roll=0.5, light=1.15, red=0.15, least=np.where(ax < 0.024, 1.5848, 1.57)),
               dict(many=40, seg=2, where=ts * thick, long=0.013 + 0.2 * ax, wide=0.0055, pics=[6], flow=tf, out=1.2, roll=0.6, mess=0.35, light=1.3, least=np.where(ax < 0.024, 1.583, 1.57)),
               dict(many=56, seg=2, where=ts * thick, long=0.0115 + 0.18 * ax, wide=0.009, pics=[0, 1, 2, 3], flow=tf, out=0.6, roll=0.3, light=0.9, deep=0.7, least=np.where(ax < 0.024, 1.5855, 1.57), share=FAR)])
top = y < rim(P) + 0.010; hr = (behind | side) & ~beardy & top; hf = np.where((z > 0.03)[:, None], down + np.stack([x * 1.5, 0 * x, 0.1 + 0 * x], 1), down + np.stack([0 * x, 0 * x, 0.35 * step(1.655, 1.68, y)], 1)); hl = (0.012 + 0.016 * step(0.3, 1, wide_) + 0.006 * step(1.62, 1.66, y)) * (0.55 + 0.45 * solid)
# The sideburns: the face's picture has them under a centimetre wide, which from the side left the temple bare between the beard and the hat. These are laid over and in front of that, with a ragged edge; `own`: nothing else moves for them.
front = -0.030 + 0.003 * step(1.645, 1.675, y) + 0.0016 * noise3(P, 0.006, 11); burn = skin & ~ear & top & (ax > 0.05) & (y > 1.624) & (z < -0.004); new = burn * (1 - 0.85 * thick); b_in, b_edge = new * step(0.0, 0.002, z - front), burn * step(-0.0035, -0.001, z - front) * step(0.004, 0.001, z - front); bf = down + np.array([0, 0, 0.12])
locks('locks', [dict(many=150, seg=2, where=b_in, long=long * 0 + 0.0125, wide=0.0092, pics=[0, 1, 2, 3], flow=bf, out=0.22, roll=0.2, rise=0.15, light=0.62, deep=0.55, hang=0.2, curl=0.06, share=(1, 0.55, 0), own=1),
                dict(many=170, seg=2, where=b_in, long=long * 0 + 0.0135, wide=0.0058, pics=[1, 2, 3, 4, 5], flow=bf, out=0.45, roll=0.4, rise=0.5, light=0.95, mess=0.2, share=(1, 0.55, 0), own=1),
                dict(many=110, where=b_edge, long=long * 0 + 0.0085, wide=0.0058, pics=[5, 7, 7], flow=bf, out=0.35, roll=0.25, seg=1, rise=0.1, mess=0.28, light=0.9, deep=0.7, share=(1, 0.55, 0), own=1),
                dict(many=20, seg=2, where=b_in, long=long * 0 + 0.0135, wide=0.0135, pics=[0, 1, 2, 3], flow=bf, out=0.3, roll=0.2, rise=0.3, light=0.85, deep=0.7, hang=0.2, share=FAR),
                dict(many=230, seg=2, where=hr * solid * thick, long=hl * 0.9, wide=0.0105, pics=[0, 1, 2, 3], flow=hf, out=0.2, roll=0.2, rise=0.2, light=0.6, deep=0.55, hang=0.2, curl=0.06),
                dict(many=430, seg=2, where=hr * solid * thick, long=hl, wide=0.0066, pics=[0, 1, 2, 3, 4, 5], flow=hf, out=0.42, roll=0.4, rise=0.7, hang=0.3, light=0.95, curl=0.08),
                dict(many=60, seg=2, where=hr * solid * thick, long=hl * 1.1, wide=0.0085, pics=[6], flow=hf, out=0.7, roll=0.6, rise=1.0, mess=0.3, light=1.25),
                dict(many=150, where=hr * soft, long=hl * 0 + 0.013, wide=0.0066, pics=[4, 5], flow=hf, out=0.35, roll=0.25, seg=2, rise=0.2, light=0.85, deep=0.6, share=EDGE),
                dict(many=230, where=hr * edge, long=hl * 0 + 0.009, wide=0.0066, pics=[7], flow=hf, out=0.35, roll=0.25, seg=1, rise=0.2, light=0.8, share=EDGE),
                dict(many=90, seg=2, where=hr * solid * thick, long=hl, wide=0.019, pics=[0, 1, 2, 3], flow=hf, out=0.3, roll=0.2, rise=0.4, light=0.85, deep=0.7, hang=0.25, curl=0.06, share=FAR)])

# ---- and back into the model
Vx, Ux, Nx, Cx, Jx, Wx, R = (np.concatenate(q) for q in (V_, UV_, N_, C_, J_, W_, roots)); c = len(Vx); assert c < 65536; size = float(np.abs(Vx).max()); bright = float(Cx.max()); lo, hi = 0.0, 1.0
pack = lambda a: a.tobytes() + bytes(-len(a.tobytes()) % 4); out = [pack(np.round(Vx / size * 32767).astype('<i2')), pack(np.round(np.clip(Ux, 0, 1) * 65535).astype('<u2')), pack(np.round(unit(Nx) * 127).astype('i1')), pack(np.round(np.sqrt(np.clip(Cx / bright, 0, 1)) * 255).astype('u1')), pack(Jx.astype('u1')), pack(Wx.astype('u1'))]
for _, _, _, runs in parts:
    for q in runs: out.append(pack(q.astype('<u2')))
morphs = []
for name, D in F['moves'].items():
    M = on(D, R); i = np.flatnonzero(np.abs(M).max(1) > 8e-4)
    if not len(i): continue
    s = float(np.abs(M[i]).max()); morphs.append(dict(name=name, corners=len(i), size=s)); out += [pack(i.astype('<u2')), pack(np.round(M[i] / s * 32767).astype('<i2'))]
g = next(q for q in head['groups'] if q['name'] == 'beard'); g.update(corners=c, size=size, uv=[lo, hi], bright=bright, parts=[dict(name=a, at=s, corners=k, runs=[q.size for q in runs]) for a, s, k, runs in parts], morphs=morphs); raw['beard'] = b''.join(out)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); made = struct.pack('<I', len(h)) + h + b''.join(raw[q['name']] for q in head['groups'])
open(sys.argv[1] if len(sys.argv) > 1 else FILE, 'wb').write(made); hairs(sys.argv[2] if len(sys.argv) > 2 else f'{ART}/beard.webp'); print(len(b) >> 10, 'KB before,', len(made) >> 10, 'KB now;', os.path.getsize(sys.argv[2] if len(sys.argv) > 2 else f'{ART}/beard.webp') >> 10, 'KB the picture')
