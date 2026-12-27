"""The lake's ice. Two parts:
picture  python 11_lakeice.py            ice.webp again, with every crack drawn as a soft ridge (red: how near its middle), so the game can cut a line from it as sharp as the
                                     screen; cracks run into one another and stop there, as they do. Green: bubbles frozen in, singly and in strings. It tiles.
slabs    blender -b --python 11_lakeice.py   game/iceslabs.glb: three broken plates of lake ice, each filling a unit box as the game's block did, for its own matrices."""
import sys, os, json; H0 = os.path.dirname(os.path.abspath(__file__)); OUT, WK = H0 + '/game/', H0 + '/work/'
import numpy as np
A = np.array; step = lambda a, b, t: (lambda q: q * q * (3 - 2 * q))(np.clip((A(t) - a) / (b - a), 0, 1))
def picture():
    sys.path.append(H0 + '/../pylibs'); from PIL import Image
    N, K = 512, 2; M = N * K; r = np.random.default_rng(19); red, grn = np.zeros((M, M)), np.zeros((M, M)); taken = np.zeros((M, M), int); S = 9 * K
    yy, xx = np.mgrid[-S:S + 1, -S:S + 1]
    def ridge(x, y, peak):
        i, j = int(round(x)), int(round(y)); d = np.hypot(xx + i - x, yy + j - y); v = np.where(d < 5 * K, peak - (d / (5 * K)) ** 2 * .55, peak - .55 - (d / K - 5) * .12); a, b = (yy + j) % M, (xx + i) % M; red[a, b] = np.maximum(red[a, b], v)
    def crack(x, y, h, peak, long, me, wander, stop=True):
        """Grows from (x, y) along `h` until it meets another, or is `long`; every so often it kinks, and sometimes it forks."""
        curl, pts = r.normal(0, .002), []; n = 0
        while n < long:
            if r.random() < .006: h += r.normal(0, .30)
            if r.random() < .010: curl = r.normal(0, .0028)
            h += curl / K + r.normal(0, wander); x += np.cos(h); y += np.sin(h); n += 1; i, j = int(y) % M, int(x) % M; t = taken[i, j]
            if stop and n > 14 and t and t != me: break
            pts.append((x, y, h)); f = min(1, n / (22 * K)) if not stop else 1
            ridge(x, y, peak + .005 * np.sin(n * .013 + me) + .003 * np.sin(n * .071 + 2 * me) - (.05 * max(0, 1 - (long - n) / (60 * K)) if n > long - 60 * K else 0))
        for px, py, _ in pts: taken[int(py) % M, int(px) % M] = me; taken[(int(py) + 1) % M, int(px) % M] = me
        return pts
    me = 1; mains = []
    for k, (x, y, h) in enumerate(((.12, .3, .25), (.55, .9, 1.75), (.8, .15, 2.6), (.3, .7, -.6), (.9, .55, .9))): mains.append(crack(x * M, y * M, h, (.922, .918, .915, .912, .912)[k], int((1.35, 1.1, .9, .8, .7)[k] * M), me, .004, k > 0)); me += 1
    lines = [m for m in mains if len(m) > 40]
    for k in range(80):                                                         # the rest start from one that's there, at a wide angle to it
        L = lines[int(r.integers(0, len(lines)))]; x, y, h = L[int(r.integers(5, len(L) - 5))]; side = r.choice([-1, 1]); q = crack(x + 0, y + 0, h + side * r.uniform(.6, 1.5), r.uniform(.900, .908) if k > 22 else r.uniform(.906, .914), int(r.uniform(.12, .6) * M), me, .006); me += 1
        if len(q) > 60: lines.append(q)
    def disc(x, y, R, v):
        s = int(R + 3); a, b = np.mgrid[-s:s + 1, -s:s + 1]; i, j = int(x), int(y); d = np.hypot(b + i - x, (a + j - y) * r.uniform(.9, 1.1)); w = v * np.clip(R + .5 - d, 0, 1) * (.72 + .28 * step(R * .45, R * .9, d)); p, q = (a + j) % M, (b + i) % M; grn[p, q] = np.maximum(grn[p, q], w)
    for _ in range(26):                                                         # bubbles gather where gas came up
        cx, cy, wide = r.uniform(0, M), r.uniform(0, M), r.uniform(8, 42) * K
        for _ in range(int(r.integers(5, 26))): disc(cx + r.normal(0, wide), cy + r.normal(0, wide), K * r.choice([.7, 1, 1.4, 2.2, 3.4], p=[.34, .28, .2, .12, .06]), r.uniform(.45, 1))
    for _ in range(420): disc(r.uniform(0, M), r.uniform(0, M), K * r.uniform(.4, .8), r.uniform(.25, .7))
    f = lambda a: a.reshape(N, K, N, K).mean((1, 3)); img = np.stack([f(np.clip(red, 0, 1)), f(grn), np.zeros((N, N))], -1); im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype('u1'))
    for q_ in (80, 88, 94): im.save(WK + f'ice{q_}.webp', quality=q_, method=6); b = np.asarray(Image.open(WK + f'ice{q_}.webp').convert('RGB')).astype(float); print('quality', q_, os.path.getsize(WK + f'ice{q_}.webp'), 'out by, red', round(np.abs(b[..., 0] - img[..., 0] * 255).mean(), 2), 'green', round(np.abs(b[..., 1] - img[..., 1] * 255).mean(), 2))
    im.save(WK + 'ice_ll.webp', lossless=True, method=6); print('lossless', os.path.getsize(WK + 'ice_ll.webp')); im.resize((1024, 1024)).save(WK + 'ice_look.jpg'); im.save(OUT + 'ice.webp', lossless=True, method=6)
def slabs():
    sys.path[:0] = [H0, H0 + '/../ice', H0 + '/../survivor', H0 + '/..']; import kit, bpy; from props import grid; from common import b, mesh
    lin = lambda h: (lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))(A([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
    WHITE, CLEAR, DEEP, FROST = lin('#c3d0d6'), lin('#83a5b2'), lin('#5a808f'), lin('#dbe5ea'); raw = {}
    for s in range(3):
        r = np.random.default_rng(50 + s); n = (7, 6, 8)[s]; an = np.sort((np.arange(n) + r.uniform(-.32, .32, n)) / n * 2 * np.pi); R = r.uniform(.40, .62, n); cor = np.stack([np.cos(an) * R, np.sin(an) * R], 1); out = []
        for i in range(n):                                                      # straight breaks between the corners, each with a chip out of it
            a, c = cor[i], cor[(i + 1) % n]; nrm = A([c[1] - a[1], a[0] - c[0]]); nrm /= np.linalg.norm(nrm)
            for t in (0, .5 + r.uniform(-.2, .2)): out.append(a + (c - a) * t - nrm * (0 if t == 0 else r.uniform(-.008, .035)))
        P = A(out); P /= np.abs(P).max() * 2; m = len(P); V, F, C, N = [], [], [], []; at = 0
        def ringv(y, k, jit): return np.stack([P[:, 0] * k + r.normal(0, jit, m), y + r.normal(0, .03, m) * (jit > 0), P[:, 1] * k + r.normal(0, jit, m)], 1)
        # its broken side: frosted at the lip, clear and dark below, white again with bubbles underneath; hollowed where it burst
        ys, ks = (.5, .14, -.5), (.95, 1., .93); rings = [ringv(y, k, .010) for y, k in zip(ys, ks)]; cols = [FROST, DEEP, WHITE * .85]
        for i in range(2):                                                      # each facet its own, so that it glints as broken ice does
            for j in range(m):
                q = [rings[i][j], rings[i][(j + 1) % m], rings[i + 1][(j + 1) % m], rings[i + 1][j]]; fn = unit(np.cross(A(q[1]) - q[0], (A(q[3]) - q[0]) * [1, .15, 1] + [0, -.02, 0])); o = A([q[0][0] + q[1][0], 0, q[0][2] + q[1][2]]); fn = fn if fn @ o > 0 else -fn; f = r.uniform(.72, 1.25); V += q; C += [cols[i] * f, cols[i] * f, cols[i + 1] * f, cols[i + 1] * f]; N += [unit(fn + unit(o) * .3)] * 4; F += [(at, at + 1, at + 2), (at, at + 2, at + 3)]; at += 4
        for y, sg, k in ((0, 1, .95), (2, -1, .93)):                           # its faces: wind-scoured, paler over the bubbles, with a crack across
            pts = np.vstack([rings[y], [[0, sg * .53, 0]]]); tone = 1 + .16 * np.sin(np.arange(m) * 1.3 + s); V += list(pts); C += [WHITE * q_ * .95 for q_ in tone] + [CLEAR * .45 + WHITE * .55]; N += [unit(A([p[0] * .25, sg, p[2] * .25])) for p in pts]; F += [(at + j, at + (j + 1) % m, at + m) for j in range(m)]; at += m + 1
        V, N, C = A(V), A(N), np.clip(A(C), 0, 1); G = []
        for t in F:
            g = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
            if np.linalg.norm(g) > 1e-9: G.append(t if g @ N[list(t)].sum(0) > 0 else t[::-1])
        raw[f'slab{s}'] = V, A(G), C, N
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for k, (V, F, C, N) in raw.items(): o = mesh(k, b(V), F, np.full((len(V), 2), .5), C, None, b(N)); o.data.color_attributes.active_color = o.data.color_attributes['Col']
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT + 'iceslabs.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE', export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    import base64; url = 'data:image/webp;base64,' + base64.b64encode(open(OUT + 'ice.webp', 'rb').read()).decode()
    json.dump(dict({k: dict(kind='birch', p=np.round(V, 4).ravel().tolist(), n=np.round(N, 3).ravel().tolist(), uv=[.5] * (2 * len(V)), c=np.round(C, 4).ravel().tolist(), i=F.ravel().tolist()) for k, (V, F, C, N) in raw.items()}, ice=url), open(WK + 'ice.json', 'w'))
    print('INFO', {k: (len(v[1]), len(v[0]), v[0].min(0).round(2).tolist(), v[0].max(0).round(2).tolist()) for k, v in raw.items()}, os.path.getsize(OUT + 'iceslabs.glb')); print('DONE')
slabs() if 'slabs' in sys.argv or 'bpy' in sys.modules or any('blender' in a.lower() for a in sys.argv[:1]) else picture()
