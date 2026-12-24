"""Takes the clouds out of photographed skies (../src/art/sky_*.webp). Needs Pillow, numpy, scipy and opencv.

    python3 art/clouds.py <folder with the 4k .hdr files from Poly Haven named in SKIES>

Each file is the half ball of sky as two grey bands, one above the other (WebP smears one colour into another): how much of
the sky a cloud covers, and how bright the cloud is there beside others as near the sun. Along is the way round, the sun in the
middle; up is the sine of the height, the horizon at the bottom of each band. The game lays them over its own sky, turned to its sun.
"""
import os, sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art')
W, H = 2048, 384
# name in the game: photo, how far round the sun is in it, quality
SKIES = {'wisps': ('rocky_ridge_puresky', 0.639, 40), 'puffs': ('kloppenheim_06_puresky', 0.607, 40), 'heaps': ('sunflowers_puresky', 0.600, 40),
         'broken': ('table_mountain_1_puresky', 0.637, 40), 'grey': ('overcast_soil_puresky', 0.468, 45)}
G = lambda a, y, x: ndimage.gaussian_filter(a, (y, x), mode=('nearest', 'wrap'))


def envelope(a, p, rows=24, cols=48):
    """The value a share p of the points lie under, by height and by how far round from the sun (either way), smoothly."""
    out = np.zeros((rows, cols)); m = np.concatenate([a, a[:, ::-1]], 0).reshape(2, H, W)
    for j in range(rows):
        y0, y1 = max(0, (j - 1) * H // rows), min(H, (j + 2) * H // rows)
        for i in range(cols):
            k = np.arange((i - 2) * W // cols, (i + 3) * W // cols) % W
            out[j, i] = np.percentile(m[:, y0:y1][:, :, k], p)
    out = G(out, 0.9, 1.2)
    return cv2.resize(np.concatenate([out, out, out], 1).astype(np.float32), (W * 3, H), interpolation=cv2.INTER_CUBIC)[:, W:2 * W]


def bright(light):
    """The row the sun is in."""
    return cv2.GaussianBlur(light[:, W // 2 - 40:W // 2 + 40], (0, 0), 4).max(1).argmax()


for name, (photo, sun, q) in SKIES.items():
    im = cv2.imread(os.path.join(sys.argv[1], photo + '_4k.hdr'), cv2.IMREAD_UNCHANGED)[:1024, :, ::-1].astype(np.float32)
    im = np.roll(im, round((0.5 - sun) * im.shape[1]), 1)
    up = 1 - (np.arange(H) + 0.5) / H; y = (np.pi / 2 - np.arcsin(up)) / (np.pi / 2) * 1024 - 0.5; x = (np.arange(W) + 0.5) * 2 - 0.5
    a = cv2.remap(cv2.GaussianBlur(im, (0, 0), 0.7), np.tile(x[None], (H, 1)).astype(np.float32), np.tile(y[:, None], (1, W)).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    light = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    if name == 'grey':
        cover = np.ones((H, W)); shade = light / envelope(light, 50); shade = 0.55 + (shade - 1) * 0.75
    else:
        pale = a[..., 0] / np.maximum(a[..., 2], 1e-5) # how far from blue
        low = envelope(pale, 12 if name != 'broken' else 6); high = np.maximum(envelope(pale, 96), low + 0.30)
        cover = np.clip((pale - low * 1.06) / (high - low * 1.06) * 1.15, 0, 1)
        # Near the horizon the air itself is pale, and right round the sun all is: what's left there is only the cloud's own.
        shade = light / np.maximum(envelope(light, 93), 1e-5)
        # The sun's own disc, which the game draws where its own sun is.
        spot = np.exp(-((np.arange(W) + 0.5 - W / 2)[None] / 34) ** 2) * np.ones((H, 1)) * np.where(np.abs(np.arange(H) - bright(light)) < 22, 1, 0)[:, None]
        cover = cover * (1 - np.clip(1.6 * G(spot, 14, 14), 0, 1)); shade = np.minimum(shade, 1.1)
        thick = (G(shade * cover, 4, 4) + 0.7 * 0.03) / (G(cover, 4, 4) + 0.03) # what a thin edge would look like if it were thick; plain where there's no cloud
        shade = thick + (shade - thick) * np.clip((cover - 0.2) / 0.3, 0, 1)
    out = np.vstack([cover, np.clip(shade, 0, 1.2) / 1.2])
    f = os.path.join(OUT, f'sky_{name}.webp')
    Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(f, quality=q, method=6)
    print(f, os.path.getsize(f) // 1024, 'KB', 'cover', cover.mean().round(2), 'shade', np.percentile(shade, [5, 50, 95]).round(2))
