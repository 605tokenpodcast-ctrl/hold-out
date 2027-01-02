"""python flay.py [deer moose] [--look]: a deer and a moose with the hide off, as pictures for the shapes cut into (`deercut`, `moosecut`): `<name>flay.webp`, `_n`. Skinned as it's done, from the
knees and hocks up to behind the jaw: head and shanks keep theirs. Worked out on the packed shape, as it lies, so run it again after either is made anew. No Blender needed. 20 s."""
import sys; import numpy as np
from where import ART; from camp_forms import A, rgb, step, bump, noise, fbm, mix, Cells; from groom_read import read; import beasts, lay
from PIL import Image; from scipy.ndimage import gaussian_filter, distance_transform_edt
K = dict(deer=0.6, moose=1.0); PX = 1024
def raster(q):
    """Where each dot of the picture is on the shape, which way that faces, and whether there's anything there, and whether that's ear, hoof or antler."""
    P, N, UV = q['P'], q['N'], q['UV'] * PX - 0.5; pos = np.zeros((PX, PX, 3)); nor = np.zeros((PX, PX, 3)); on = np.zeros((PX, PX), bool); own = np.zeros((PX, PX))
    for part, runs in q['parts'].items():
        for t in runs[0]:
            a, b, c = UV[t]; lo = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(np.max([a, b, c], 0)).astype(int) + 2, PX); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9: continue
            x, y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; m = (u > -0.02) & (v > -0.02) & (u + v < 1.02); w = np.stack([1 - u - v, u, v], -1)[m]; pos[y[m], x[m]] = w @ P[t]; nor[y[m], x[m]] = w @ N[t]; on[y[m], x[m]] = True; own[y[m], x[m]] = part != 'body'
    return pos, nor / np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-9), on, own
def lying(of):
    """Every joint's two ends as it lies, and the trunk's own axes there."""
    B = beasts.SPEC[of]['bones']; names = [q[0] for q in B]; V = A([e for q in B for e in (q[2], q[3])]); J = np.repeat(np.arange(len(B)), 2)[:, None]; v, _ = lay.lain(of, B, V, np.ones((len(V), 1)), J, V * 0 + A(0, 1, 0)); return names, v.reshape(-1, 2, 3)
def make(of):
    k = K[of]; q = read(f'{of}cut')['hide']; pos, nor, on, own = raster(q); p, n = pos[on], nor[on]; names, E = lying(of); was = np.asarray(Image.open(f'{ART}/{of}cut.webp').convert('RGB').resize((PX, PX), Image.LANCZOS)) / 255.0; c0 = was[on]
    # How near each bone is, for its size, and where along it.
    fat = lambda s: {'pelvis': 0.3, 'spine': 0.33, 'chest': 0.33, 'neck0': 0.2, 'neck1': 0.17, 'head': 0.15}.get(s, {'0': 0.15, '1': 0.075, '2': 0.045, '3': 0.045}.get(s[-1], 0.09) if s[0] in 'FH' and len(s) == 3 else 0.06) * k
    use = [i for i, s in enumerate(names) if not s.startswith('tail') and not s.startswith('jaw')]; D, T = [], []
    for i in use: a, b = E[i]; d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-9), 0, 1); D.append(np.linalg.norm(p - a - t[:, None] * d, axis=1) / fat(names[i])); T.append(t)
    D, T = A(D), A(T); w = np.exp(-4 * (D - D.min(0))); w /= w.sum(0); dirs = A([(E[i][1] - E[i][0]) / max(np.linalg.norm(E[i][1] - E[i][0]), 1e-9) for i in use]); share = lambda f: sum(w[j] for j, i in enumerate(use) if f(names[i]))
    at = lambda s: use.index(names.index(s)); leg = lambda s: s[0] in 'FH' and len(s) == 3
    low = share(lambda s: leg(s) and s[2] in '23'); up = share(lambda s: leg(s) and s[2] == '1'); head = share(lambda s: s == 'head' or s.startswith('ear')); thigh = share(lambda s: leg(s) and s[2] == '0' and s[0] == 'H'); shoulder = share(lambda s: leg(s) and s[2] == '0' and s[0] == 'F'); neck = share(lambda s: s.startswith('neck')); trunk = np.clip(1 - low - up - head - thigh - shoulder - neck, 0, 1)
    q_ = p / k; rag = 0.09 * fbm(q_, 9, 3, 3); keep = np.maximum(step(0.42, 0.5, low + rag), step(0.46, 0.54, head + rag)); keep = np.maximum(keep, own[on])
    sat = (c0.max(1) - c0.min(1)) / np.maximum(c0.max(1), 1e-3); meat0 = step(0.4, 0.5, sat) * step(0.3, 0.2, c0[:, 1]); keep = np.maximum(keep, meat0)          # what was open already stays as it is
    # Which way the meat runs: along each bone; slanting down and back over the ribs; fanning out on the haunch.
    run = np.einsum('ij,ik->jk', w, dirs); s = E[at('chest')][0] - E[at('pelvis')][0]; s /= np.linalg.norm(s); belly = A(1.0, 0, 0) if E[names.index('FL2')][1][0] > E[names.index('chest')][0][0] else A(-1.0, 0, 0); run += trunk[:, None] * (belly * 0.9 - s * 0.2); run -= n * (run * n).sum(1)[:, None]; run /= np.maximum(np.linalg.norm(run, axis=1), 1e-6)[:, None]; side = np.cross(n, run)
    # Bellies of muscle: long cells drawn out along the run, each a little round, with a seam of pale skin between.
    warp = q_ + 0.03 * np.stack([noise(q_, 5, 1), noise(q_, 5, 2), noise(q_, 5, 3)], 1); C = Cells((-2.6, -0.6, -2.6), (2.6, 1.6, 2.6), (0.15, 0.15, 0.15), 9, 0.4); d, i = C.t.query(warp / C.size, 6); o = C.p[i] * C.size - warp[:, None]; r = np.einsum('nkj,nj->nk', o, run); r2 = (o ** 2).sum(2) - r ** 2; d = np.sqrt(np.maximum(r2, 0) + (r * 0.28) ** 2); d2 = np.sort(d, 1); seam = (d2[:, 1] - d2[:, 0]) / 0.15; who = C.v[np.take_along_axis(i, d.argmin(1)[:, None], 1)[:, 0]]
    rel = (p - w.T @ A([E[i][0] for i in use])) / k; across = np.stack([(rel * side).sum(1), (rel * run).sum(1) * 0.07, (rel * n).sum(1)], 1); fibre = noise(across + who[:, :1] * 9, 120, 4) * 0.6 + noise(across + who[:, 1:2] * 9, 260, 5) * 0.4
    film = np.clip(step(0.1, 0.75, fbm(q_, 4.2, 3, 6) + 0.35 * trunk + 0.2 * shoulder - 0.25 * neck + 0.25 * (who[:, 2] - 0.5)), 0, 1); back = (p @ -belly) - (A([E[j][0] for j in (names.index('pelvis'), names.index('spine'), names.index('chest'))]) @ -belly).mean(); fatty = step(0.05, 0.45, fbm(q_, 7, 3, 7) + 1.1 * step(-0.04 * k, 0.16 * k, back) * (trunk + 0.7 * thigh) + 0.25 * step(0.6, 0.9, trunk) * bump(back, -0.22 * k, 0.06 * k) - 0.78)
    z = (p - E[names.index('spine')][0]) @ s / k; rib = np.sin((z + 0.12 * back / k) * 6.2832 / 0.086) * trunk * step(0.62, 0.9, trunk) * step(-0.3, -0.18, z) * step(0.52, 0.42, z)
    tone = lambda *h: A([rgb(x) for x in h]); m = mix(rgb('#4a181b'), rgb('#3a1316'), who[:, 0]); m = mix(m, rgb('#5d272a'), 0.55 * step(-0.1, 0.6, fibre)); m = mix(m, rgb('#2b0d0e'), 0.5 * step(0.1, 0.7, noise(q_, 6, 8)))
    m = mix(m, rgb('#7c5250'), 0.55 * film * (0.75 + 0.25 * fibre)); m = mix(m, rgb('#9a7a73'), 0.75 * step(0.16, 0.02, seam) * (0.5 + 0.5 * film)); m = mix(m, rgb('#54211f'), 0.35 * step(0.1, 0.5, -rib) * film); m = mix(m, rgb('#9a7f68'), 0.8 * fatty * (0.8 + 0.2 * noise(q_, 40, 9)))
    white = step(0.5, 1.0, up * 1.4 * T[[j for j, i_ in enumerate(use) if leg(names[i_]) and names[i_][2] == '1']].max(0)); m = mix(m, rgb('#a58f7c'), 0.75 * white * step(-0.3, 0.3, noise(across, 60, 11)))                               # sinew toward the hock and the knee
    thread = lambda f, wide, sd: step(wide, wide * 0.3, np.abs(noise(q_ + 0.02 * np.stack([noise(q_, 20, 12), noise(q_, 20, 13), noise(q_, 20, 14)], 1), f, sd))); m = mix(m, rgb('#3b0f12'), 0.55 * thread(7, 0.035, 15) * np.maximum(film, fatty) * step(-0.2, 0.3, noise(q_, 5, 16))); m = mix(m, rgb('#5a1416'), 0.5 * step(0.35, 0.75, fbm(q_, 11, 3, 17)))
    edge = bump(keep, 0.5, 0.4) * (1 - meat0); m = m * (0.74 + 0.4 * gaussian_or(was, on))[:, None]; col = m * (1 - keep[:, None]) + c0 * keep[:, None]; col = mix(col, rgb('#2c0e0c'), 0.7 * edge)
    h = (0.008 * np.minimum(seam / 0.5, 1) ** 0.6 * (1 - 0.5 * fatty) + 0.0011 * fibre * (1 - 0.7 * film) * (1 - fatty) + 0.0035 * rib * (1 - 0.6 * fatty) + 0.002 * fatty * (1 + noise(q_, 45, 18))) * k * (1 - keep) + 0.009 * k * keep * (1 - meat0)
    im = np.zeros((PX, PX, 3)); im[on] = col; H = np.zeros((PX, PX)); H[on] = h; near = distance_transform_edt(~on, return_distances=False, return_indices=True); im, H = im[near[0], near[1]], H[near[0], near[1]]
    P, UV = q['P'], q['UV']; t = np.concatenate([r_[0] for r_ in q['parts'].values()]); area = np.linalg.norm(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), axis=1).sum(); e1, e2 = UV[t[:, 1]] - UV[t[:, 0]], UV[t[:, 2]] - UV[t[:, 0]]; dot = np.sqrt(area / np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()) / PX
    old = np.asarray(Image.open(f'{ART}/{of}cut_n.webp').convert('RGB').resize((PX, PX), Image.LANCZOS)) / 127.5 - 1; kp = np.zeros((PX, PX)); kp[on] = keep; kp = kp[near[0], near[1]][..., None]; w8 = on * 1.0; calm = np.stack([gaussian_filter(old[..., c] * w8, 7) / np.maximum(gaussian_filter(w8, 7), 1e-3) for c in range(3)], -1); N = old * kp + calm * (1 - kp); N[np.linalg.norm(N, axis=2) < 1e-3] = (0, 0, 1)
    gy, gx = np.gradient(gaussian_filter(H, 0.6)); ok = (np.hypot(gx, gy) < 0.9 * dot); N = N / np.maximum(N[..., 2:], 0.2); N[..., 0] -= gx / dot * ok; N[..., 1] += gy / dot * ok; N /= np.linalg.norm(N, axis=2, keepdims=True)
    for a, name, px, ql in ((im, f'{of}flay', PX, 72), (N / 2 + 0.5, f'{of}flay_n', 768, 62)): Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).resize((px, px), Image.LANCZOS).save(f'{ART}/{name}.webp', quality=ql, method=6)
    print(of, f'{dot * 1000:.1f} mm a dot')
def gaussian_or(was, on):
    """How light the coat's own picture is there, smoothed: the shade in the hollows, without the hairs."""
    l = was.mean(2) * on; g = gaussian_filter(l, 9) / np.maximum(gaussian_filter(on * 1.0, 9), 1e-3); g = g[on]; return np.clip(g / np.percentile(g, 85), 0, 1.15)
if __name__ == '__main__':
    for of in [a for a in sys.argv[1:] if a in K] or K: make(of)
