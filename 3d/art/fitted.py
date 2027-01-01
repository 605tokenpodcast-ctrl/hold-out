"""How the survivor wears it. A knitted hat in the cold is pulled down over the tops of the ears and most of the forehead, close on the head all
round and lowest at the back; and a buckle lies on its strap. Run it once, after bulk.py and scanface.py; it marks the file, and won't do it twice.

    python art/fitted.py"""
import json, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(HERE, '../src/art/survivor.bin')
b = bytearray(open(FILE, 'rb').read()); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n])
if head.get('fitted'): sys.exit('already fitted')
if not head.get('padded'): sys.exit('run bulk.py first')
WORN = ('hat', 'band', 'headlamp', 'lens', 'pom')
def worn(p):
    """Down by two fingers, more behind than in front; the crown stays as high as it was, and the turned-up brim comes in to the temples."""
    x, y, z = p.T; low = np.interp(y, [1.69, 1.765, 1.80, 1.85], [1, 1, 0.5, 0.1]); down = (0.021 + 0.05 * np.clip(z - 0.0, -0.06, 0.12)) * low
    k = np.interp(y, [1.70, 1.73, 1.765, 1.785, 1.81], [0.955, 0.985, 1.02, 1.05, 1.02]); return np.stack([x * k, y - down, 0.006 + (z - 0.006) * k], 1)
def buckled(p):
    """The ones in front, back on to their straps."""
    q = p.copy(); q[p[:, 2] < 0, 2] += 0.011; return q
def pressed(p):
    """The hair under it lies flat."""
    o = np.array([0, 1.69, 0.006]); return p + (o - p) * (0.13 * np.interp(p[:, 1], [1.69, 1.72], [0, 1]))[:, None]
at = 4 + n; pad = lambda k: k + 3 & ~3
for g in head['groups']:
    c = g['corners']; here = at; size = [pad(c * 6), pad(c * 4), pad(c * 3)] + ([pad(c * 3)] if g['bright'] else []) + ([pad(c * 3)] if g['tone'] else []) + [pad(c * 3)] * g.get('stains', 0)
    if g['name'] in ('cloth', 'fur', 'beard'):
        q = np.frombuffer(b, '<i2', c * 3, here).reshape(-1, 3) / 32767 * g['size']; old = q.copy()
        for part in g['parts']:
            s = slice(part['at'], part['at'] + part['corners'])
            if part['name'] in WORN: q[s] = worn(q[s])
            elif part['name'] == 'locks': q[s] = pressed(q[s])
            elif part['name'] == 'buckles': q[s] = buckled(q[s])
        print(g['name'], 'moved', np.linalg.norm(q - old, axis=1).max().round(4), 'm at most'); b[here:here + c * 6] = np.round(q / g['size'] * 32767).astype('<i2').tobytes()
    at = here + sum(size) + (pad(c * 4) * 2 if g['bones'] else 0) + sum(pad(r * 2) for part in g['parts'] for r in part['runs'])
    for m in g.get('morphs', []): at += pad(m['corners'] * 2) + pad(m['corners'] * 6) + (pad(m['corners'] * 3) if g.get('turns') else 0)
assert at == len(b), (at, len(b))
head['fitted'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(sys.argv[1] if len(sys.argv) > 1 else FILE, 'wb').write(struct.pack('<I', len(h)) + h + bytes(b[4 + n:]))
