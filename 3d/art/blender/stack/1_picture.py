"""Lays photographs of eight rocks (Poly Haven, CC0: 1k colour and normal pictures in th/) where the camp picture held the old hearth and chimney.    python3 1_picture.py <src/art>
Each is evened out, so that what a stone is tinted with is what it looks like."""
import sys, numpy as np; from PIL import Image
ART = sys.argv[1]; NAMES = ['rock_boulder_dry', 'rock_08', 'rock_04', 'rock_3', 'rock_surface', 'rock_face_03', 'tiger_rock', 'rock_05']; SIZE = [1.8, 1.5, 1.5, 1.5, 2., 2.7, 2.55, 1.5]
W, H, PX = 332, 286, 620 # a tile, in the picture's own dots, and dots a metre
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
import shutil, os
for f in ('camp.webp', 'camp_n.webp'):
    if not os.path.exists('old_' + f): shutil.copy(f'{ART}/{f}', 'old_' + f)
col = np.asarray(Image.open('old_camp.webp').convert('RGB')).copy(); nor = Image.open('old_camp_n.webp').convert('RGB'); k = nor.width / col.shape[1]; nor = np.asarray(nor).copy()
def cut(path, w, h, metres): # a piece of it at so many dots to the picture's
    i = Image.open(path).convert('RGB'); n = i.width / metres; return i.resize((round(metres * PX * w / W),) * 2, Image.LANCZOS).crop((0, 0, w, h)) if metres * PX >= W else None
for j, (n, m) in enumerate(zip(NAMES, SIZE)):
    x, y = j % 4 * W, j // 4 * H; c = lin(np.asarray(cut(f'th/{n}.jpg', W, H, m), float) / 255); mean = c.reshape(-1, 3).mean(0)
    lum = c.mean(2, keepdims=True); lo = np.asarray(Image.fromarray(np.uint8(np.clip(srgb(lum[..., 0]) * 255, 0, 255))).resize((7, 6), Image.BOX).resize((W, H), Image.BICUBIC), float) / 255; lo = lin(lo)[..., None]
    c = c / mean * .42; c = c * (lum.mean() / np.clip(lo, .01, 9)) ** .6; g = c.mean(2, keepdims=True); c = g + (c - g) * .75; g = g / .42; c = c * np.clip(g, .05, 9) ** ({'rock_surface': .9, 'rock_face_03': .3, 'rock_08': .5}.get(n, .1)); c *= .42 / c.mean()
    col[y:y + H, x:x + W] = np.uint8(np.clip(srgb(c), 0, 1) * 255 + .5)
    a, b, w, h = round(x * k), round(y * k), round(W * k), round(H * k); w = min(w, nor.shape[1] - a); i = Image.open(f'th/{n}_n.jpg').convert('RGB'); s = round(m * PX * k); v = np.asarray(i.resize((s, s), Image.LANCZOS).crop((0, 0, w, h)), float) / 127.5 - 1; v[..., :2] *= 1.3; v /= np.linalg.norm(v, axis=2, keepdims=True); nor[b:b + h, a:a + w] = np.uint8((v * .5 + .5) * 255 + .5)
Image.fromarray(col).save(f'{ART}/camp.webp', quality=80, method=6); Image.fromarray(nor).save(f'{ART}/camp_n.webp', quality=82, method=6); Image.fromarray(col).resize((1000, 1000)).save('/tmp/shots/f4.jpg')
