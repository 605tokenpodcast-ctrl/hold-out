"""Feathers, drawn once: eight kinds, four by two, quills down. The birds' plumage is laid with them (bird2.py)."""
from where import WORK
import numpy as np; from PIL import Image; from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d
KINDS = ['plain', 'banded', 'barred', 'flight', 'spotted', 'streaked', 'flight_barred', 'down']
def draw(out, w=256, h=512, seed=6):
    S = 2; W, H = w * S, h * S; r = np.random.default_rng(seed); sheet = np.zeros((h * 2, w * 4, 4), np.float32); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    y, x = np.mgrid[0:H, 0:W]; t0 = 1 - (y + 0.5) / H; u0 = (x + 0.5) / W * 2 - 1
    for k, name in enumerate(KINDS):
        fly, down = 'flight' in name, name == 'down'; bend = 0.05 * np.sin(k * 2.3); u = u0 - bend * t0 ** 2; a = np.abs(u); t = np.clip(t0 / 0.985, 0, 1.02)
        wide = (0.6 if fly else 0.92 if name == 'spotted' else 0.86) * np.clip(st(0.0, 0.3 if not fly else 0.18, t), 0.12, 1) * np.sqrt(np.clip(1 - np.clip((t - (0.62 if not fly else 0.72)) / (0.38 if not fly else 0.29), 0, 1) ** 2.4, 0, 1))
        if fly: wide = wide * np.where(u > 0, 1.25, 0.72)                                                      # the narrow vane leads
        run = t * (1.0 if not fly else 1.6) - a * (0.34 if not fly else 0.5); side = (u > 0).astype(int)              # along the barbs: every barb is a line of one `run`
        n = 1400; lines = gaussian_filter1d(r.normal(0, 1, (2, n)), 2.2, axis=1); lines /= lines.std(); coarse = gaussian_filter1d(r.normal(0, 1, (2, n)), 9, axis=1); coarse /= coarse.std(); i = np.clip(((run + 0.6) / 2.4 * n), 0, n - 1).astype(int); barb, clump = lines[side, i], coarse[side, i]
        # Loose at the sides and the tip, where the barbs come apart into threads; only a flight feather's vane holds together to its edge.
        fine = gaussian_filter1d(r.normal(0, 1, (2, n)), 1.3, axis=1); fine = (fine / fine.std())[side, i]; loose = 0.0 if fly else 0.55 if down else 0.3
        edge = wide * (1 + 0.035 * barb + 0.05 * clump + loose * 0.42 * fine * st(0.15, 0.7, t)) - 0.10 * np.clip(clump - 1.35, 0, 1) * a - loose * 0.12; wisps = st(0.3, 0.04, t) * (0 if fly else 1); wisps = np.maximum(wisps, 0.75 if down else 0.45 * st(0.45, 0.9, t) if not fly else 0)
        al = st(0.03, -0.03, a - edge); al *= 1 - wisps * st(0.1, 0.9, fine + 0.4) * st(0.1, 0.5, a / np.maximum(wide, 0.1)); al = np.maximum(al, (a < 0.018) * (t < (0.93 if fly else 0.86)))
        # (`mott`: the freckling that breaks a bar up; `cross`: how far up the feather, nearly square to its shaft.)
        mott = gaussian_filter(r.normal(0, 1, (H // 4, W // 4)), (1.6, 3.2)).repeat(4, 0).repeat(4, 1); mott /= mott.std(); cross = t + 0.05 * (1 - a) + 0.011 * mott + 0.008 * clump
        g = 0.62 * (1 + 0.075 * barb + 0.05 * fine + 0.05 * clump) * (0.9 + 0.16 * st(0.0, 0.7, t))
        if name == 'banded': g *= 1 - 0.64 * st(0.66, 0.75, cross) * st(0.94, 0.88, cross); g *= 1 + 0.25 * st(0.92, 0.97, cross); g *= 1 - 0.3 * st(0.36, 0.44, cross) * st(0.56, 0.48, cross)
        if name == 'barred': g *= 1 - 0.4 * st(-0.1, 0.8, np.sin(cross * 3.6 * 6.283 + 0.5 * mott)) * (0.75 + 0.25 * np.clip(mott, -1, 1)); g *= 1 + 0.12 * st(0.88, 0.97, t)
        if name == 'flight_barred': g *= 1 - 0.4 * st(-0.1, 0.7, np.sin((cross - 0.12 * a) * 6.5 * 6.283 + 0.4 * mott)); g *= 1 + 0.25 * st(0.95, 1.0, a / np.maximum(edge, 0.05))
        if name == 'spotted':
            sp = st(0.2, 0.28, a) * st(0.76, 0.68, a) * st(0.6, 0.64, t) * st(0.84, 0.8, t); g = 0.05 * (1 + 0.2 * barb) + sp * 0.9 * (1 + 0.05 * fine)
        if name == 'streaked': g *= 1 - 0.55 * st(0.24, 0.04, a + 0.06 * barb + 0.03 * mott) * st(0.1, 0.4, t); g *= 1 - 0.16 * st(0.0, 0.8, np.sin(cross * 5 * 6.283 + 0.8 * mott)); g *= 1.06
        g *= 1 - 0.3 * st(0.022, 0.008, a) * (t < 0.95) * (1 if fly else 0.35)                                # the shaft
        c = np.dstack([g, g, g]); idx = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True); c = c[tuple(idx)]; q = np.dstack([np.clip(c, 0, 1), np.clip(al * 1.15, 0, 1)]).reshape(h, S, w, S, 4).mean((1, 3)); q[-3:, :, 3] = q[-4, :, 3]; q[:2, :, 3] = 0
        sheet[(k // 4) * h:(k // 4 + 1) * h, (k % 4) * w:(k % 4 + 1) * w] = q
    Image.fromarray((np.dstack([np.repeat(sheet[..., :1], 3, 2), sheet[..., 3:]]) * 255 + 0.5).astype(np.uint8)).save(out + '.png')
if __name__ == '__main__': draw(f'{WORK}/tex/feather')
