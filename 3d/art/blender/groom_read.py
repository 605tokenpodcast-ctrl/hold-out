"""Reads a packed model (../../src/art/<name>.bin, its layout is at the top of ../models.mjs) back into arrays."""
import json, os; import numpy as np; from where import ART
def read(name):
    b = open(f'{ART}/{name}.bin', 'rb').read(); n = int.from_bytes(b[:4], 'little'); head = json.loads(b[4:4 + n]); at = 4 + n; out = {}
    def take(t, k, w):
        nonlocal at; a = np.frombuffer(b, t, k * w, at).reshape(k, w); at += (a.nbytes + 3) // 4 * 4; return a
    for g in head['groups']:
        c, (lo, hi) = g['corners'], g['uv']; q = dict(P=take('<i2', c, 3) / 32767 * g['size'], UV=lo + take('<u2', c, 2) / 65535 * (hi - lo), N=take('i1', c, 3) / 127.0)
        if g['bright']: q['C'] = (take('u1', c, 3) / 255.0) ** 2 * g['bright']
        if g['tone']: q['tone'] = take('u1', c, 3)
        for k in range(g.get('stains', 0)): take('u1', c, 3)
        if g['bones']: q['J'] = take('u1', c, 4); q['W'] = take('u1', c, 4) / 255.0
        q['parts'] = {p['name']: [take('<u2', k, 1).reshape(-1, 3).astype(int) for k in p['runs']] for p in g['parts']}
        for m in g.get('morphs', []): at += (m['corners'] * 2 + 3) // 4 * 4 + (m['corners'] * 6 + 3) // 4 * 4 + ((m['corners'] * 3 + 3) // 4 * 4 if g.get('turns') else 0)
        out[g['name']] = q
    return out
