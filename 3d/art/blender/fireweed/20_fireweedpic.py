"""The fireweed's picture: python 20_fireweedpic.py stalk_dir fireweed.webp [look.jpg]. 512 x 512, four stalks side by side, 128 x 512 each, foot at the bottom."""
import sys
import numpy as np
from PIL import Image
DEEPER = .80                                                    # the game's light through leaves makes them paler
out = np.zeros((512, 512, 4))
for k in range(4):
    a = np.asarray(Image.open(f'{sys.argv[1]}/stalk{k}.png').convert('RGBA')) / 255.; w = a[..., 3:]; lin = a[..., :3] ** 2.2
    f = lambda q: q.reshape(512, 4, 128, 4, -1).mean((1, 3)); A = f(w); C = f(lin * w) / np.maximum(A, 1e-6); own = A[..., 0] > .1; pale = C.min(-1, keepdims=True) > .22
    C = np.where(pale, C * np.array((.52, .47, .31)), C * DEEPER * np.array((1.0, 1.22, .62)))
    for _ in range(520):                                        # the colour carried on past the edges
        if own.all(): break
        s, n = np.zeros_like(C), np.zeros((512, 128, 1))
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0)): o = np.roll(own, d, (0, 1))[..., None]; s += np.roll(C, d, (0, 1)) * o; n += o
        new = ~own & (n[..., 0] > 0); C[new] = (s / np.maximum(n, 1))[new]; own |= new
    print('stalk', k, 'touches the sides:', int((A[:, 0, 0] > .4).sum() + (A[:, -1, 0] > .4).sum() + (A[0, :, 0] > .4).sum()))
    A[0] = 0; A[:, 0] = A[:, -1] = 0; out[:, k * 128:k * 128 + 128] = np.concatenate([np.clip(C, 0, 1) ** (1 / 2.2), np.clip(A * np.where(pale, 1.05, 1.45), 0, 1)], -1)
im = Image.fromarray((out * 255 + .5).astype(np.uint8), 'RGBA'); im.save(sys.argv[2], quality=82, method=6, exact=True)
if len(sys.argv) > 3: im = Image.open(sys.argv[2]).convert('RGBA'); bg = Image.new('RGBA', im.size, (150, 130, 90, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1024, 1024), Image.LANCZOS).save(sys.argv[3], quality=92)
