"""Feathers, drawn once: eight kinds, four by two, quills down. The birds' plumage is laid with them (bird2.py)."""
from where import WORK
import numpy as np; from PIL import Image; from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d
def strands(w, h, r, n=430):
    """Loose down: fine hairs that leave the shaft low, part a little and end where they like, over a soft middle, so that one runs into the next and no edge shows. Gives how light it is and how solid."""
    y, x = np.mgrid[0:h, 0:w]; t = 1 - (y + 0.5) / h; u = (x + 0.5) / w * 2 - 1; st = lambda a, b, q: (lambda k: k * k * (3 - 2 * k))(np.clip((q - a) / (b - a), 0, 1)); g = np.full((h, w), 0.58, np.float32); near = gaussian_filter1d(r.normal(0, 1, w), 5); near /= near.std()
    al = st(1.0, 0.25, np.hypot(u / (0.24 + 0.46 * st(0.0, 0.3, t)), np.maximum(0, t - 0.34) / 0.42) + 0.05 * near[None]) * st(0.0, 0.05, t); g = g * (1 + 0.05 * near[None])
    for i in range(n):
        x0, a = r.normal(0, 0.27), r.uniform(0.02, 0.36); x1 = x0 * r.uniform(1.6, 2.6) + r.normal(0, 0.1); b = min(0.985, r.uniform(0.6, 1.0) * (1.04 - 0.3 * min(1, abs(x1)) ** 1.7)); tone = 0.6 * r.uniform(0.74, 1.24); wave, ph = r.normal(0, 0.02), r.uniform(0, 6)
        j = np.arange(int((1 - b) * h), int((1 - a) * h)); q = (1 - (j + 0.5) / h - a) / (b - a); c = (x0 + (x1 - x0) * q ** 1.25 + wave * np.sin(ph + 5 * q) * q + 1) / 2 * w; thick = 1.9 * (1 - 0.6 * q ** 2)
        for d in range(-3, 4): k = (c + d).astype(int); ok = (k >= 0) & (k < w); m = np.clip(thick - np.abs(k + 0.5 - c), 0, 1)[ok] * np.clip(q[ok] * 9, 0, 1); jj, kk = j[ok], k[ok]; g[jj, kk] += (tone * (0.86 + 0.18 * q[ok]) - g[jj, kk]) * m; al[jj, kk] = np.maximum(al[jj, kk], m)
    return g, al
KINDS = ['plain', 'banded', 'barred', 'flight', 'spotted', 'streaked', 'flight_barred', 'down']
def draw(out, w=256, h=512, seed=6):
    S = 2; W, H = w * S, h * S; r = np.random.default_rng(seed); sheet = np.zeros((h * 2, w * 4, 4), np.float32); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    y, x = np.mgrid[0:H, 0:W]; t0 = 1 - (y + 0.5) / H; u0 = (x + 0.5) / W * 2 - 1
    for k, name in enumerate(KINDS):
        fly, down = 'flight' in name, name == 'down'; bend = 0.05 * np.sin(k * 2.3); u = u0 - bend * t0 ** 2; a = np.abs(u); t = np.clip(t0 / 0.985, 0, 1.02)
        wide = (0.6 if fly else 0.92 if name == 'spotted' else 0.86) * np.clip(st(0.0, 0.3 if not fly else 0.18, t), 0.12, 1) * np.sqrt(np.clip(1 - np.clip((t - (0.62 if not fly else 0.72)) / (0.38 if not fly else 0.29), 0, 1) ** 2.4, 0, 1))
        if fly: wide = wide * np.where(u > 0, 1.25, 0.72)                                                      # the narrow vane leads
        run = t * (1.0 if not fly else 1.6) - a * (0.5 if not fly else 0.6); side = (u > 0).astype(int)              # along the barbs: every barb is a line of one `run`
        n = 2000; lines = gaussian_filter1d(r.normal(0, 1, (2, n)), 2.2, axis=1); lines /= lines.std(); coarse = gaussian_filter1d(r.normal(0, 1, (2, n)), 9, axis=1); coarse /= coarse.std(); i = np.clip(((run + 0.6) / 2.4 * n), 0, n - 1).astype(int); barb, clump = lines[side, i], coarse[side, i]
        # Loose at the sides and the tip, where the barbs come apart into threads; only a flight feather's vane holds together to its edge.
        fine = gaussian_filter1d(r.normal(0, 1, (2, n)), 1.3, axis=1); fine = (fine / fine.std())[side, i]; loose = 0.0 if fly else 0.55 if down else 0.3
        rag = 0.3 if fly else 1; edge = wide * (1 + 0.035 * rag * barb + 0.05 * rag * clump + loose * 0.42 * fine * st(0.15, 0.7, t)) - 0.10 * rag * np.clip(clump - 1.35, 0, 1) * a - loose * 0.12; wisps = st(0.3, 0.04, t) * (0 if fly else 1); wisps = np.maximum(wisps, 0.75 if down else 0.45 * st(0.45, 0.9, t) if not fly else 0)
        al = st(0.03, -0.03, a - edge); al *= 1 - wisps * st(0.1, 0.9, fine + 0.4) * st(0.1, 0.5, a / np.maximum(wide, 0.1)); al = np.maximum(al, (a < 0.018) * (t < (0.93 if fly else 0.86)))
        # (`mott`: the freckling that breaks a bar up; `cross`: how far up the feather, nearly square to its shaft.)
        mott = gaussian_filter(r.normal(0, 1, (H // 4, W // 4)), (1.6, 3.2)).repeat(4, 0).repeat(4, 1); mott /= mott.std(); cross = t + 0.05 * (1 - a) + 0.011 * mott + 0.008 * clump
        g = 0.62 * (1 + 0.035 * barb + 0.03 * fine + 0.035 * clump) * (0.9 + 0.16 * st(0.0, 0.7, t))
        if name == 'banded': g *= 1 - 0.64 * st(0.66, 0.75, cross) * st(0.94, 0.88, cross); g *= 1 + 0.25 * st(0.92, 0.97, cross); g *= 1 - 0.3 * st(0.36, 0.44, cross) * st(0.56, 0.48, cross)
        if name == 'barred': g *= 1 - 0.4 * st(-0.1, 0.8, np.sin(cross * 3.6 * 6.283 + 0.5 * mott)) * (0.75 + 0.25 * np.clip(mott, -1, 1)); g *= 1 + 0.12 * st(0.88, 0.97, t); fleck = st(0.17, 0.09, a / np.clip((t - 0.7) / 0.2, 0.2, 1)) * st(0.7, 0.76, t) * st(0.95, 0.9, t); g = g * (1 - 0.3 * st(0.34, 0.2, a) * st(0.6, 0.72, t) * (1 - fleck)) * (1 + 0.55 * fleck)          # a pale arrowhead in a dark one near the tip
        if name == 'flight_barred': g *= 1 - 0.4 * st(-0.1, 0.7, np.sin((cross - 0.12 * a) * 6.5 * 6.283 + 0.4 * mott)); g *= 1 + 0.25 * st(0.95, 1.0, a / np.maximum(edge, 0.05))
        if name == 'spotted':
            sp = st(1.08, 0.86, (np.abs(a - 0.48) / 0.25) ** 2.6 + (np.abs(t - 0.72 - 0.02 * barb * a) / 0.108) ** 2.6); g = 0.05 * (1 + 0.2 * barb) + sp * 0.9 * (1 + 0.05 * fine)
        if name == 'streaked': g *= 1 - 0.52 * st(0.44, 0.08, a + 0.2 * fine * a + 0.12 * clump * a + 0.03 * mott) * st(0.05, 0.6, t + 0.05 * clump) * st(1.04, 0.9, t + 0.04 * barb); g *= 1 - 0.14 * st(0.0, 0.8, np.sin(cross * 5 * 6.283 + 0.8 * mott)); g *= 1.1
        if name == 'flight': g *= 1 - 0.14 * st(0.0, 0.5, u); g *= 1 + 0.4 * st(0.78, 0.94, a / np.maximum(edge, 0.05)) * st(0.12, 0.3, t)          # a pale edge to it
        g *= 1 - 0.3 * st(0.022, 0.008, a) * (t < 0.95) * (1 if fly else 0.35)                                # the shaft
        if down: g, al = strands(W, H, r); al = al.astype(float)
        c = np.dstack([g, g, g]); idx = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True); c = c[tuple(idx)]; q = np.dstack([np.clip(c, 0, 1), np.clip(al * 1.15, 0, 1)]).reshape(h, S, w, S, 4).mean((1, 3)); q[-3:, :, 3] = q[-4, :, 3]; q[:2, :, 3] = 0
        sheet[(k // 4) * h:(k // 4 + 1) * h, (k % 4) * w:(k % 4 + 1) * w] = q
    Image.fromarray((np.dstack([np.repeat(sheet[..., :1], 3, 2), sheet[..., 3:]]) * 255 + 0.5).astype(np.uint8)).save(out + '.png')
if __name__ == '__main__': draw(f'{WORK}/tex/feather')
