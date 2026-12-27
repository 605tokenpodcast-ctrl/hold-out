"""Crops the fire from logfire.py, makes it run round, and lays its 48 frames on one picture the way FILM in fx.ts wants them (8 across, 6 down).
    python logfilm.py <film.npy> <out.webp> <half its width shown, m> <height shown, m> <gain> <left off its foot, m> [see.png]"""
import sys; import numpy as np, os; from PIL import Image
F = np.load(sys.argv[1]).astype(np.float32); half, high, gain, foot = map(float, sys.argv[3:7]); W, H = 1.10, 1.76; dx = H / F.shape[1]; COLS, CW, CH = 8, 160, 240; keep = min(48, len(F)); over = len(F) - keep
E = F * gain
if over > 0: k = np.arange(1, over + 1)[:, None, None] / (over + 1); k = k * k * (3 - 2 * k); E = np.concatenate([E[:over] * k + E[keep:keep + over] * (1 - k), E[over:keep]])      # its last frames melt into its first
mid = F.shape[2] / 2; x0, x1 = int(round(mid - half / dx)), int(round(mid + half / dx)); b = int(round(foot / dx)); z = b + int(round(high / dx)); E = E[:, b:z, max(x0, 0):x1]
yy, xx = np.linspace(0, 1, CH)[:, None], np.linspace(-1, 1, CW)[None]; fade = np.clip((1 - np.abs(xx)) / .12, 0, 1) * np.clip((1 - yy) / .1, 0, 1); rows = (keep + COLS - 1) // COLS; S = np.zeros((rows * CH, COLS * CW), np.uint8)
for k in range(keep):
    im = np.maximum(np.array(Image.fromarray(E[k]).resize((CW, CH), Image.BICUBIC)), 0) * fade; S[k // COLS * CH:(k // COLS + 1) * CH, k % COLS * CW:(k % COLS + 1) * CW] = (np.sqrt(np.minimum(im / 4, 1))[::-1] * 255 + .5).astype(np.uint8)
Image.fromarray(S).convert('RGB').save(sys.argv[2], 'WEBP', quality=72, method=6); print(S.shape, os.path.getsize(sys.argv[2]) >> 10, 'KB', 'light in each frame', [int(v) for v in (S.astype(float) ** 2).reshape(rows, CH, COLS, CW).mean((1, 3)).ravel()[:keep:4]])
if len(sys.argv) > 7:                                                                             # as the game's shader colours it
    e = (S / 255.) ** 2 * 3.2; c = (1 - np.exp(-e[..., None] * [3.4, 1.02, .22])); a = (.85 - .85 * np.exp(-e * 2))[..., None]; Image.fromarray((np.clip(c + (1 - a) * [.16, .17, .15], 0, 1) * 255).astype(np.uint8)).save(sys.argv[7])
