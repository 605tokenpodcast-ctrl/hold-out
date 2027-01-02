"""White birch bark, as the birches round Lake Clark wear it: src/art/birch.webp (its relief in the alpha), tiling both ways.    python birch.py <folder with the photographs> [where a look picture goes]
Nobody gives away a photograph of birch bark, so this is laid out from others (Poly Haven, CC0): the fine cross-grain is a cherry's (sakura_bark), the cloudy colour a plane tree's (japanese_sycamore),
and what's in the black eyes, where limbs were shed, a pine's (pine_bark). The skin is cream going to grey, no paler than 0.55 of white: the sun does the rest."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
W, H = 768, 1536; SRC = sys.argv[1]; LOOK = sys.argv[2] if len(sys.argv) > 2 else None; rng = np.random.default_rng(31); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art', 'birch.webp')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
def photo(n, w, h): return lin(np.asarray(Image.open(f'{SRC}/{n}.jpg').convert('RGB').resize((w, h), Image.LANCZOS), np.float32) / 255)
soft = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')
def cloud(sy, sx): a = soft(rng.normal(size=(H, W)), (sy, sx)); return a / a.std()
def level(a, s): """What's left of a picture's light without its broad patches: about 1."""; g = a.mean(2); return g / np.maximum(soft(g, s), 1e-3)
mix = lambda a, b, k: a * (1 - k[..., None]) + b * k[..., None]; clamp = lambda a: np.clip(a, 0, 1); C = lambda *c: np.array(c, np.float32)
grain = np.tile(level(photo('sakura_bark', W, W), (22, 30)), (2, 1)); plane = photo('japanese_sycamore', W, H); patch = soft(plane.mean(2), 2); patch = (patch - patch.mean()) / patch.std(); pine = np.tile(level(photo('pine_bark', W, W), 20), (2, 1))
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); fine, mid = cloud(1.2, 3), cloud(5, 9)
near = lambda x, y: ((xx - x + W / 2) % W - W / 2, (yy - y + H / 2) % H - H / 2)
# The skin: cream, grey in clouds, pinker where the outer layers have gone; faint rings round the trunk.
skin = C(.50, .46, .395) * np.ones((H, W, 1), np.float32); skin = mix(skin, C(.375, .345, .295), clamp(.35 + .30 * cloud(60, 34) + .22 * patch)); skin = mix(skin, C(.47, .375, .29), .7 * clamp(cloud(16, 70) * .5 - .25))
skin *= (1 + .07 * cloud(5, 200) + .05 * fine)[..., None]; skin *= (np.clip(grain, .55, 1.5) ** .5)[..., None]
high = .60 + .05 * mid + .12 * (np.clip(grain, .6, 1.4) - 1)
# It comes away in thin strips round the trunk: tan under them, a pale curled lip along the upper edge with its shadow below.
f = cloud(6, 46) + .45 * cloud(2.5, 16) + .12 * fine; gone = clamp((f - 1.55) * 9); lip = clamp(soft(gone, (1.6, 1.0)) * 2) * (1 - gone); under = gone * (1 - np.roll(gone, 4, 0))
skin = mix(skin, C(.40, .275, .18) * (np.clip(grain, .6, 1.5) ** 1.3)[..., None], .85 * gone); skin *= (1 + .16 * lip - .55 * under)[..., None]; high += .16 * lip - .20 * gone
dark = np.zeros((H, W), np.float32)
# Short dark dashes across it, in loose rows.
for _ in range(900):
    x, y, l, t = rng.random() * W, rng.random() * H, 4 + rng.random() ** 2.2 * 40, .7 + rng.random() * 1.5; dx, dy = near(x, y); tilt = .06 * (rng.random() - .5); w = np.s_[:]; k = clamp(1 - (dx / l) ** 2); dark = np.maximum(dark, clamp((k * t - np.abs(dy + tilt * dx)) * 1.1) * (.25 + .55 * rng.random()))
# The eyes: where a limb was shed, a black knot with a brow drooping to either side of it, cracked and standing out; and plain black rings part of the way round.
eye = np.zeros((H, W), np.float32)
for i in range(15):
    x, y = rng.random() * W, (i + rng.random() * .8) / 15 * H; a, b = 46 + rng.random() * 120, 7 + rng.random() ** 1.5 * 19; dx, dy = near(x, y); u = np.abs(dx) / a; line = dy - (.10 + .28 * rng.random()) * a * u ** 1.25; thick = b * clamp(1 - u) ** .8
    e = 1.25 - np.abs(line) / np.maximum(thick, .5) + .40 * mid + .35 * fine - 6 * (u > 1); k = 1.15 - np.hypot(dx / (b * 1.1), (dy + b * .2) / (b * 1.25)) + .25 * mid + .25 * fine; eye = np.maximum(eye, clamp(np.maximum(e, k) * 1.9))
for i in range(22):
    x, y, a, b = rng.random() * W, rng.random() * H, 14 + rng.random() * 60, 1.8 + rng.random() * 4; dx, dy = near(x, y); u = np.abs(dx) / a; eye = np.maximum(eye, clamp((1.1 - np.abs(dy - 5 * u * u) / b - u ** 2 + .45 * mid + .4 * fine - 6 * (u > 1.3)) * 1.6))
halo = clamp(soft(eye, (7, 12)) * 1.5) * (1 - eye); skin *= 1 - halo[..., None] * C(.34, .40, .46)
black = C(.030, .025, .021) * (np.clip(pine, .3, 2.2) ** 1.7)[..., None]
out = mix(mix(skin, C(.10, .08, .065) * np.ones_like(skin), dark), black, eye); high = high - .30 * dark + eye * (.10 + .55 * (np.clip(pine, .4, 1.6) - 1))
im = Image.fromarray((np.dstack([clamp(srgb(out)), np.clip(high, .05, 1)]) * 255 + .5).astype(np.uint8)).resize((512, 1024), Image.LANCZOS); im.save(OUT, 'webp', quality=76, alpha_quality=45, method=6, exact=True); a = lin(np.asarray(im.convert('RGB'), np.float32) / 255).mean(2)
print('birch.webp', os.path.getsize(OUT) // 1024, 'KB; lightness, darkest twentieth, middle, palest twentieth:', *np.percentile(a, (5, 50, 95)).round(3))
if LOOK: im.convert('RGB').save(LOOK)
