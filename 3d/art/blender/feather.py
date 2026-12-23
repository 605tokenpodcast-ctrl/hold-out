"""Feathers, drawn once: eight kinds, four by two, quills down. The birds' plumage is laid with them (bird2.py)."""
from where import WORK
import numpy as np; from PIL import Image; from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d
KINDS = ['plain', 'banded', 'barred', 'flight', 'spotted', 'streaked', 'flight_barred', 'down']
def draw(out, w=256, h=512, seed=6):
    S = 2; W, H = w * S, h * S; r = np.random.default_rng(seed); sheet = np.zeros((h * 2, w * 4, 4), np.float32); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    y, x = np.mgrid[0:H, 0:W]; t0 = 1 - (y + 0.5) / H; u0 = (x + 0.5) / W * 2 - 1
    for k, name in enumerate(KINDS):
        fly, down = 'flight' in name, name == 'down'; bend = 0.05 * np.sin(k * 2.3); u = u0 - bend * t0 ** 2; a = np.abs(u); t = np.clip(t0 / 0.985, 0, 1.02)
        wide = (0.6 if fly else 0.92) * np.clip(st(0.0, 0.3 if not fly else 0.18, t), 0.12, 1) * np.sqrt(np.clip(1 - np.clip((t - (0.62 if not fly else 0.72)) / (0.38 if not fly else 0.29), 0, 1) ** 2.4, 0, 1))
        if fly: wide = wide * np.where(u > 0, 1.25, 0.72)                                                      # the narrow vane leads
        run = t * (1.0 if not fly else 1.6) - a * (0.34 if not fly else 0.5); side = (u > 0).astype(int)              # along the barbs: every barb is a line of one `run`
        n = 1400; lines = gaussian_filter1d(r.normal(0, 1, (2, n)), 2.2, axis=1); lines /= lines.std(); coarse = gaussian_filter1d(r.normal(0, 1, (2, n)), 9, axis=1); coarse /= coarse.std(); i = np.clip(((run + 0.6) / 2.4 * n), 0, n - 1).astype(int); barb, clump = lines[side, i], coarse[side, i]
        edge = wide * (1 + 0.035 * barb + 0.05 * clump) - 0.10 * np.clip(clump - 1.35, 0, 1) * a; wisps = st(0.3, 0.04, t) * (0 if fly else 1); wisps = np.maximum(wisps, 0.75 if down else 0)
        al = st(0.03, -0.03, a - edge); al *= 1 - wisps * st(0.1, 0.9, barb + 0.4) * st(0.1, 0.5, a); al = np.maximum(al, (a < 0.018) * (t < 0.93))
        g = 0.62 * (1 + 0.09 * barb + 0.05 * clump) * (0.8 + 0.3 * st(0.0, 0.7, t)); wave = run * (1 if not fly else 1) + 0.012 * clump
        if name == 'banded': g *= 1 - 0.68 * st(0.6, 0.66, wave + a * 0.2) * st(0.87, 0.82, wave + a * 0.2); g *= 1 + 0.4 * st(0.88, 0.94, wave + a * 0.2)
        if name in ('barred', 'flight_barred'): f = 5.5 if not fly else 7.5; g *= 1 - 0.55 * st(0.1, 0.5, np.sin((wave + 0.1 * a) * f * 6.283)); g *= 1 + 0.2 * st(0.9, 0.97, t)
        if name == 'spotted':
            sp = st(0.22, 0.28, a) * st(0.74, 0.68, a) * st(0.6, 0.63, t) * st(0.84, 0.81, t); g = 0.05 * (1 + 0.2 * barb) + sp * 0.95
        if name == 'streaked': g *= 1 - 0.62 * st(0.3, 0.12, a + 0.05 * barb) * st(0.1, 0.35, t); g *= 1.08
        g *= 1 - 0.42 * st(0.03, 0.012, a) * (t < 0.95) * (0.4 if name == 'spotted' else 1)                    # the shaft
        c = np.dstack([g, g, g]); idx = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True); c = c[tuple(idx)]; q = np.dstack([np.clip(c, 0, 1), np.clip(al * 1.15, 0, 1)]).reshape(h, S, w, S, 4).mean((1, 3)); q[-3:, :, 3] = q[-4, :, 3]; q[:2, :, 3] = 0
        sheet[(k // 4) * h:(k // 4 + 1) * h, (k % 4) * w:(k % 4 + 1) * w] = q
    Image.fromarray((np.dstack([np.repeat(sheet[..., :1], 3, 2), sheet[..., 3:]]) * 255 + 0.5).astype(np.uint8)).save(out + '.png')
if __name__ == '__main__': draw(f'{WORK}/tex/feather')
