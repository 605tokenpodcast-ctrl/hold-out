"""Sizes the baked pictures for the game (../../src/art/*.webp), and writes each skin small and plain beside the models for
../models.mjs, which gives every corner the colour under it: from far off a model is drawn with those and no picture.

    python pictures.py <folder of baked pictures> <folder of models> [names...]        (names: only these)"""
import sys, os; from PIL import Image
tex, models, *only = sys.argv[1:]; BEASTS = ['bear', 'deer', 'wolf']; SMALL = ['fox', 'hare', 'otter', 'owl', 'grouse', 'jay', 'loon', 'raven', 'eagle']; KILLS = ['moosecut', 'moosebare', 'deercut', 'deerbare']; art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/art'); total = 0; done = set()
MOST = dict(deer=99904, deer_n=29188, wolf=113876, wolf_n=29174, otter=32552, otter_n=9204, fox=61000, fox_n=11500, hare=126000, hare_n=17000, owl=113648, owl_n=30210, loon=70000, grouse=101000, jay_n=26500)                              # bytes: no heavier than the pictures these took the place of
COMBED = [n for n in ['moose', *BEASTS, *SMALL, *KILLS] if os.path.exists(f'{tex}/{n}_HAIR.png')]; SIZE = dict(moose=1536, otter=1536)      # what groom.py and plume.py combed shows every hair, so it gets more dots, and no limit (and the darkest more care: squeezed like the rest, a black coat comes out without a hair on it)
for n in COMBED: MOST.pop(n, 0); MOST.pop(n + '_n', 0)
for made, name, px, q in [*((f'{n}_{k}', n + e, px, q) for n in COMBED for k, e, px, q in (('EMIT', '', SIZE.get(n, 1280), dict(bear=93, moose=78).get(n, 66)), ('HAIR', '_h', 512 if n == 'otter' or n in KILLS else 768, 28), ('NORMAL', '_n', 1280 if n == 'otter' else 768, 60))), ('man_EMIT', 'survivor', 2048, 80), ('man_NORMAL', 'survivor_n', 1024, 80), ('head_EMIT', 'face', 1024, 82), ('head_NORMAL', 'face_n', 512, 82), ('moose_EMIT', 'moose', 1536, 80), ('moose_NORMAL', 'moose_n', 1024, 80),
                          ('flora_col', 'flora', 2048, 66), ('flora_nor', 'flora_n', 1024, 74), ('heath_col', 'heath', 1536, 58), ('wild_EMIT', 'wild', 1024, 80), ('wild_NORMAL', 'wild_n', 1024, 74), ('guts_EMIT', 'guts', 1024, 76), ('guts_NORMAL', 'guts_n', 768, 74), ('rocks_lean', 'rocks', 2048, 55), ('camp_EMIT', 'camp', 1536, 78), ('camp_NORMAL', 'camp_n', 1024, 76), ('thatch_col', 'thatch', 1024, 66), ('thatch_nor', 'thatch_n', 512, 72), ('eaves_col', 'eaves', 1024, 70), ('tuft', 'tuft', 512, 75), ('feather', 'feather', 640, 62),
                          *((f'{n}_{k}', n + e, px, 80) for n in BEASTS for k, e, px in (('EMIT', '', 1280), ('NORMAL', '_n', 1024))), *((f'{n}_{k}', n + e, px, 78) for n in SMALL for k, e, px in (('EMIT', '', 1280 if n in ('fox', 'hare') else 768 if n == 'eagle' else 1024), ('NORMAL', '_n', 640 if n in ('fox', 'hare') else 512 if n == 'eagle' else 768))), *((f'{n}_{k}', n + e, px, 72) for n in KILLS for k, e, px in (('EMIT', '', 1024), ('NORMAL', '_n', 768)))]:
    own = name.removesuffix('_n').removesuffix('_h')
    if only and own not in only or own in COMBED and name in done: continue
    done.add(name)
    im = Image.open(f'{tex}/{made}.png'); f = f'{art}/{name}.webp'
    if name in ('fox', 'hare', 'otter', 'wolf', 'deer') and name not in COMBED:           # the empty black between the parts filled from their edges: no dark cracks, and less to keep
        import numpy as np; a = np.asarray(im.convert('RGB')).astype(np.float32); k = (a.max(2) > 0).astype(np.float32); P = [(a * k[..., None], k)]
        while P[-1][1].shape[0] > 2: c, w = P[-1]; P.append(tuple((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4 for q in (c, w)))
        f_ = None
        for c, w in P[::-1]: own = c / np.maximum(w, 1e-6)[..., None]; f_ = own if f_ is None else np.where(w[..., None] > 0, own, f_.repeat(2, 0).repeat(2, 1))
        im = Image.fromarray(f_.round().astype(np.uint8))
    while True:
        im.resize((px, px * im.size[1] // im.size[0]), Image.LANCZOS).save(f, 'WEBP', quality=q, method=6, exact=True, alpha_quality=80)
        if os.path.getsize(f) <= MOST.get(name, 1e9): break
        q -= 1
    print(name, os.path.getsize(f), 'bytes at quality', q); total += os.path.getsize(f)
for made, name in (('man_EMIT', 'cloth'), ('head_EMIT', 'face'), ('moose_EMIT', 'moose'), ('wild_EMIT', 'wild'), ('guts_EMIT', 'guts'), *((f'{n}_EMIT', n) for n in BEASTS + SMALL + KILLS)):
    if only and name not in only: continue
    open(f'{models}/{name}.rgb', 'wb').write(Image.open(f'{tex}/{made}.png').convert('RGB').resize((1024, 1024), Image.BOX).tobytes())
print(total >> 10, 'KB of pictures')
