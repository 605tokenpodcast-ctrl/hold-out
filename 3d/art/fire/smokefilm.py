"""Turns the smoke from smoke.py into the picture the game's smoke is drawn with (SMOKE in ../../src/fx.ts).

    python smokefilm.py <smoke.npz> <out.webp>

Each cell is one age of the smoke, youngest first. Across it runs the column's width at that age; up it, the moment the smoke left
the fire, once round in SECS seconds. So the game can follow each bit of smoke from the fire up, and it changes as it really did."""
import numpy as np, os, sys; from PIL import Image; from scipy.ndimage import gaussian_filter1d
z = np.load(sys.argv[1]); F = z['film'].astype(np.float32); dx, fps, rise = float(z['dx']), int(z['fps']), gaussian_filter1d(np.maximum(z['rise'], 0.15), 3)
SECS, CW, CH = 32, 64, 512; AGES = [0.145 * np.exp(0.446 * i) for i in range(8)]  # SMOKE in fx.ts goes by these, 2.9 times as fast
n = SECS * fps; when = np.concatenate([[0], np.cumsum(dx / rise)]); high = lambda a: np.interp(a, when, np.arange(len(when)) * dx); mid = (F.shape[2] - 1) / 2; out = []
for a in AGES:
    row = high(a) / dx; j = min(int(row), F.shape[1] - 2); f = row - j; first = int(round(a * fps)); S = F[:, j] * (1 - f) + F[:, j + 1] * f; S = np.roll(S, 0)[first % 1:]
    over = len(S) - n; S = np.concatenate([S[k:k + 1] * (k / over) + S[n + k:n + k + 1] * (1 - k / over) for k in range(over)] + [S[over:n]]); S = np.roll(S, -first, 0)  # its end melts into its start; and row 0 is what left the fire at time 0
    x = np.arange(S.shape[1]) - mid; r = np.sqrt((S.mean(0) * x ** 2).sum() / S.mean(0).sum()) * 2.3
    im = np.asarray(Image.fromarray(S).transform((CW, CH), Image.AFFINE, (2 * r / CW, 0, mid + 0.5 - r, 0, n / CH, 0), Image.BICUBIC)); im = np.maximum(im, 0) / np.percentile(im, 98.5)
    u = (np.arange(CW) + 0.5) / CW * 2 - 1; out.append(np.sqrt(np.clip(im * np.clip((1 - np.abs(u)) / 0.22, 0, 1), 0, 1))); print('age %.2f s (%.2f in the game)  height %.2f m  half as wide as %.2f m' % (a, a / 2.9, high(a), r * dx))
im = Image.fromarray((np.hstack(out)[::-1] * 255 + 0.5).astype(np.uint8)); im.save(sys.argv[2], 'WEBP', quality=62, method=6) if sys.argv[2].endswith('webp') else im.save(sys.argv[2]); print(im.size, os.path.getsize(sys.argv[2]) / 1024, 'KB')
