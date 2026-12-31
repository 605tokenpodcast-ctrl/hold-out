"""Winter clothes are thick. Real photographs of people out in the cold (a parka over a jersey over a shirt, lined trousers) are a good hand
broader than the body the clothes were made on, so this pads the packed survivor where it lies: chest, waist and sleeves, trousers, and the pack
and its straps out with them. The knitted hat goes the other way: a real one sits close on the head. Run it once, after `node art/models.mjs <models> survivor`; it marks the file, and won't pad it twice.

    python art/bulk.py"""
import json, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(HERE, '../src/art/survivor.bin')
b = bytearray(open(FILE, 'rb').read()); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n])
if head.get('padded'): sys.exit('already padded')
rig = {q[0]: np.array(q[2:5]) for q in json.load(open(os.path.join(HERE, '../src/art/figure.json')))['bones']}
smooth = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))
curve = lambda y, pts: np.interp(y, [p[0] for p in pts], [p[1] for p in pts])
# How far out from the spine, sideways and front to back, by height: the belt still nips it in, but not to a wasp's waist.
SIDE = [(0.70, 1.05), (0.85, 1.06), (0.98, 1.12), (1.06, 1.17), (1.14, 1.15), (1.25, 1.08), (1.36, 1.05), (1.45, 1.02), (1.52, 1.0)]
DEEP = [(0.70, 1.07), (0.85, 1.08), (0.98, 1.14), (1.06, 1.17), (1.14, 1.15), (1.25, 1.12), (1.36, 1.09), (1.45, 1.04), (1.52, 1.0)]
LEG = [(0.30, 1.03), (0.38, 1.1), (0.5, 1.13), (0.7, 1.13), (0.85, 1.07), (0.95, 1.05)]
def padded(p, joints, weights, names):
    out = np.zeros_like(p); x, y, z = p.T
    for k, name in enumerate(names):
        w = np.where(joints == k, weights, 0).sum(1) / 255.0
        if not w.any(): continue
        d = np.zeros_like(p)
        if name in ('pelvis', 'spine', 'chest'):
            d[:, 0] = x * (curve(y, SIDE) - 1); d[:, 2] = (z - 0.01) * (curve(y, DEEP) - 1)
        elif name == 'pack': d[:, 2] = 0.012; d[:, 1] = 0.0
        elif name[:-1] in ('upper', 'fore'):
            a = rig[name]; e = rig[('fore' if name[0] == 'u' else 'hand') + name[-1]]; u = (e - a) / np.linalg.norm(e - a); v = p - a; t = v @ u; r = v - t[:, None] * u
            s = t / np.linalg.norm(e - a); k2 = np.interp(s, [-0.3, 0.15, 1.0], [1.04, 1.1, 1.11]) if name[0] == 'u' else np.interp(s, [0, 0.7, 1.0], [1.11, 1.08, 1.03]); d = r * (k2 - 1)[:, None]
        elif name[:-1] in ('thigh', 'shin'):
            a = rig['thigh' + name[-1]]; e = rig['foot' + name[-1]]; c = a + (e - a) * ((a[1] - y) / (a[1] - e[1]))[:, None]; k2 = curve(y, LEG) - 1; d[:, 0] = (x - c[:, 0]) * k2; d[:, 2] = (z - c[:, 2]) * k2
        out += d * w[:, None]
    return p + out
def snug(p):
    """The hat, the lamp on it and its pom-pom, drawn in to a finger's breadth off the skull."""
    x, y, z = p.T; return np.stack([x * 0.905, np.where(y > 1.75, 1.75 + (y - 1.75) * np.interp(y, [1.75, 1.8, 1.86], [1, 0.74, 0.84]), y), 0.006 + (z - 0.006) * 0.93], 1)
at = 4 + n; pad = lambda k: k + 3 & ~3
for g in head['groups']:
    c = g['corners']; here = at; size = [pad(c * 6), pad(c * 4), pad(c * 3)] + ([pad(c * 3)] if g['bright'] else []) + ([pad(c * 3)] if g['tone'] else []) + [pad(c * 3)] * g.get('stains', 0)
    if g['name'] in ('cloth', 'fur'):
        p = np.frombuffer(b, '<i2', c * 3, here).reshape(-1, 3) / 32767 * g['size']; j = here + sum(size)
        joints = np.frombuffer(b, 'u1', c * 4, j).reshape(-1, 4); weights = np.frombuffer(b, 'u1', c * 4, j + pad(c * 4)).reshape(-1, 4).astype(float)
        q = padded(p, joints, weights, head['bones'])
        # Boots and gloves are as they were.
        for part in g['parts']:
            if part['name'] in ('boot', 'sole', 'laces', 'sock', 'hat', 'band', 'headlamp', 'lens', 'pom'): s = slice(part['at'], part['at'] + part['corners']); q[s] = snug(p[s]) if part['name'] in ('hat', 'band', 'headlamp', 'lens', 'pom') else p[s]
        big = max(g['size'], np.abs(q).max() * 1.0001); print(g['name'], 'moved', np.linalg.norm(q - p, axis=1).max().round(4), 'm at most')
        b[here:here + c * 6] = np.round(q / big * 32767).astype('<i2').tobytes(); g['size'] = float(big)
    at = here + sum(size) + (pad(c * 4) * 2 if g['bones'] else 0) + sum(pad(r * 2) for part in g['parts'] for r in part['runs'])
    for m in g.get('morphs', []): at += pad(m['corners'] * 2) + pad(m['corners'] * 6) + (pad(m['corners'] * 3) if g.get('turns') else 0)
assert at == len(b), (at, len(b))
head['padded'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(FILE, 'wb').write(struct.pack('<I', len(h)) + h + bytes(b[4 + n:]))
