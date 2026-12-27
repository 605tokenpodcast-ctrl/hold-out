"""
The forest floor's small picture: python 18_floorpic.py birchleaf.webp sprig_dir floor.webp [look.jpg]
512 x 512: above, eight fallen birch leaves (16_leaves.py), 128 each; below, four lingonberry sprigs (17_lingon.py), 128 x 256 each.
"""
import sys
import numpy as np
from PIL import Image
GREENER = np.array((1.08, .90, .40))                           # for the forest's blue shade, which would turn them bottle green
out = np.zeros((512, 512, 4)); out[:256] = np.asarray(Image.open(sys.argv[1]).convert('RGBA')) / 255
for k in range(4):
    a = np.asarray(Image.open(f'{sys.argv[2]}/sprig{k}.png').convert('RGBA')) / 255.; w = a[..., 3:]; lin = a[..., :3] ** 2.2
    f = lambda q: q.reshape(256, 4, 128, 4, -1).mean((1, 3)); A = f(w); C = f(lin * w) / np.maximum(A, 1e-6); own = A[..., 0] > .1
    for _ in range(300):                                        # the colour carried on past the edges
        if own.all(): break
        s, n = np.zeros_like(C), np.zeros((256, 128, 1))
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0)): o = np.roll(own, d, (0, 1))[..., None]; s += np.roll(C, d, (0, 1)) * o; n += o
        new = ~own & (n[..., 0] > 0); C[new] = (s / np.maximum(n, 1))[new]; own |= new
    print('sprig', k, 'touches the sides:', int((A[:, 0, 0] > .4).sum() + (A[:, -1, 0] > .4).sum() + (A[0, :, 0] > .4).sum()))
    A[0] = 0; A[:, 0] = A[:, -1] = 0
    out[256:, k * 128:k * 128 + 128] = np.concatenate([np.clip(C * GREENER, 0, 1) ** (1 / 2.2), np.clip(A * 1.15, 0, 1)], -1)
im = Image.fromarray((out * 255 + .5).astype(np.uint8), 'RGBA'); im.save(sys.argv[3], quality=84, method=6, exact=True)
if len(sys.argv) > 4: im = Image.open(sys.argv[3]).convert('RGBA'); bg = Image.new('RGBA', im.size, (96, 80, 62, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1024, 1024), Image.LANCZOS).save(sys.argv[4], quality=92)
