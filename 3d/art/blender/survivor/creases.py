"""The creases of a sleeve and a trouser leg, bent a little and bent far, as one small picture for the game to lay on them (../../../src/creases.ts).

    for a in "sleeve 30" "sleeve 70" "leg 30" "leg 75"; do python art/blender/survivor/limb_cloth.py $a <dir>/${a/ /}.npz & done; wait
    python art/blender/survivor/creases.py <dir>

Left: bent a little; right: bent far. Above: the sleeve; below: the leg. Across: once round the limb from the inside of the bend (the last column is the first again); down: along it. Red and green: how steep it is round and along; blue: how far out it stands; alpha: how much light gets in."""
import sys; import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter, distance_transform_edt
W, H = 129, 96; STEEP, OUT = 1.1, .024; step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); rows = []
# Where along each the creases fade: the shoulder's, hip's, cuff's and boot's own shape is there.
for kind, two, fade, r in (('sleeve', (30, 70), (-.22, -.17, .12, .20), .066), ('leg', (30, 75), (-.28, -.20, .07, .14), .077)):
    row = []
    for deg in two:
        d = np.load(f'{sys.argv[1]}/{kind}{deg}.npz'); h, t = d['h'].copy(), d['t']; lost = np.isnan(h) | (np.abs(h) > .030); i = distance_transform_edt(np.c_[lost, lost, lost], return_distances=False, return_indices=True); m = h.shape[1]; h3 = np.c_[h, h, h][tuple(i)]
        h3 = gaussian_filter(h3, (1.5, 1.7) if deg < 40 or kind == 'leg' else (1.8, 2.1)); wide = gaussian_filter(h3, (9, 12)); far = gaussian_filter(h3, (13, 15)); h3 = h3 - .85 * far; wide = wide - .85 * far          # (the limb in the trial is thinner than the one in the game, which keeps its own thickness: only the folds are taken)
        top = .014 if deg < 40 else .010 if kind == 'sleeve' else .014; near = np.linalg.norm(np.gradient(d['S'], t, axis=0), axis=2); near = np.c_[near, near, near]; h3 = np.clip(h3, -.013, .020); h3 = np.where(h3 > 0, top * np.tanh(h3 / top), 1.3 * top * np.tanh(h3 / top / 1.3)) * step(.10, .75, near)          # (where the bend brings the cloth together, a ridge as high would be a spike)
        w = (step(fade[0], fade[1], t) * step(fade[3], fade[2], t))[:, None]; h3 = h3 * w
        ds = 2 * np.pi * r / m; dt = t[1] - t[0]; gt, gs = np.gradient(h3, dt, ds); dark = np.clip(1 - np.clip(wide - h3 / np.maximum(w, .05), 0, .02) / .010 * .55 * w, .4, 1); cut = slice(m, 2 * m + 1)
        print(kind, deg, 'lost', lost.mean().round(3), 'out', h3.min().round(4), h3.max().round(4), 'steepest', np.abs(gs).max().round(2), np.abs(gt).max().round(2), 'past the scale', (np.maximum(np.abs(gs), np.abs(gt)) > STEEP).mean().round(4))
        row.append(np.stack([gs / STEEP * .5 + .5, gt / STEEP * .5 + .5, h3 / OUT * .5 + .5, dark], 2)[:, cut]); print('  from', t[0].round(4), 'to', t[-1].round(4))
    rows.append(np.concatenate(row, 1))
im = np.round(np.clip(np.concatenate(rows), 0, 1) * 255).astype(np.uint8); assert im.shape == (2 * H, 2 * W, 4); Image.fromarray(im).save('src/art/creases.webp', lossless=True, method=6, exact=True)
