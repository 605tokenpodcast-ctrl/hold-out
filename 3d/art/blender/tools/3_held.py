"""Moves the chisel, rod, poker, whittled stick and radio (handtools.bin, shaped by ../handtools/8_tools.py on the old picture) over to the new one: each patch to its strip, and the poker and the stick into real bark.    python3 3_held.py <old handtools.bin> <src/art/handtools.bin>"""
import sys, os, json, struct, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import bins
REG = json.load(open(HERE + '/places.json')); OLD = dict(ASH=(296, 937, 580, 972, 'x'), DARK=(604, 928, 644, 964, 'y'), IRON=(364, 795, 438, 848, 'x'), BRIGHT=(656, 700, 682, 780, 'y'), CORD=(730, 54, 808, 94, 'x'), WRAP=(556, 625, 576, 725, 'y'), PALEST=(703, 665, 708, 755, 'y'))
MEAN = dict(ASH=(.353, .157, .042), DARK=(.073, .024, .007), IRON=(.069, .067, .066), BRIGHT=(.247, .267, .279), CORD=(.335, .236, .102), WRAP=(.008, .007, .006), PALEST=(.815, .849, .861)) # how bright each was
TO = dict(ASH='WOOD', DARK='PLASTIC', IRON='IRON', BRIGHT='STEEL', CORD='CORD', WRAP='RUBBER', PALEST='PALE'); NOW = dict(WOOD=(.33, .195, .083), PLASTIC=(.40,) * 3, IRON=(.078, .076, .073), STEEL=(.175, .18, .183), CORD=(.31, .235, .14), RUBBER=(.014, .0145, .015), PALE=(.80, .66, .45), BARK=(.12, .088, .062), WIND=(.25,) * 3)
o, b = bins.read(sys.argv[1]); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); body = bytearray(b[4 + n:]); base = 4 + n; done = 0
for g in head['groups']:
    v = o[g['name']]; u = v['uv'] * 1024; c = v['c'].copy(); new = np.full_like(u, -1)
    for r, (x0, y0, x1, y1, w) in OLD.items():
        m = (u[:, 0] > x0 - .6) & (u[:, 0] < x1 + .6) & (u[:, 1] > y0 - .6) & (u[:, 1] < y1 + .6); t = TO[r]; a, d = (u[m, 0] - x0) / (x1 - x0), (u[m, 1] - y0) / (y1 - y0); a, d = (a, d) if w == 'x' else (d, a)
        if r == 'IRON' and g['name'] in ('stick', 'whittle'): t = 'BARK'
        if r == 'CORD' and g['name'] == 'rod' : t = 'WIND'
        k = np.array(MEAN[r]) / np.array(NOW[t])
        if r == 'ASH': k = k.mean() * np.array([1.12, 1.0, .92]) * 1.35
        if t == 'BARK': k = k * np.array([1.9, 1.75, 1.65])
        X0, Y0, X1, Y1 = REG[t]; new[m] = np.column_stack([X0 + 1 + np.clip(a, 0, 1) * (X1 - X0 - 2), Y0 + 1 + np.clip(d, 0, 1) * (Y1 - Y0 - 2)]); c[m] *= k; done += m.sum()
    assert (new >= 0).all(), (g['name'], u[new[:, 0] < 0][:3]); at = v['uvat'] - base; pad = bins.pad; q = np.round(new / 1024 * 65535).astype('<u2').tobytes(); assert g['uv'] == [0, 1]; body[at:at + len(q)] = q
    g['bright'] = round(float(c.max()), 4); q = np.round(np.clip(c / g['bright'], 0, 1) * 255).astype('u1').tobytes(); at += pad(len(q) // 3 * 4) + pad(len(q)); body[at:at + len(q)] = q; print(g['name'], g['bright'])
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(sys.argv[2], 'wb').write(struct.pack('<I', len(h)) + h + body); print('moved', done)
