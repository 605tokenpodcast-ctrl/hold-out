"""The survivor's face and what its needs do to it, and its clothes, from the game file made in Blender on the desktop PC (survivor.glb, face_needs_a.png and
face_needs_b.png), as the game's pictures (../src/art/*.webp) and as the plain ones models.mjs reads.

    python face.py <folder with survivor.glb and face_needs_*.png> <folder of models>        then: node models.mjs <folder of models> survivor"""
import io, json, os, shutil, struct, sys
from PIL import Image
src, models = sys.argv[1:]; art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art')
glb = next(f for f in (f'{src}/survivor.glb', f'{src}/survivor-needs.glb') if os.path.exists(f)); b = open(glb, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); body = b[28 + n:]
def picture(name):
    v = g['bufferViews'][next(i for i in g['images'] if i['name'] == name)['bufferView']]; at = v.get('byteOffset', 0)
    return Image.open(io.BytesIO(body[at:at + v['byteLength']]))
def save(im, name, px, q):
    f = f'{art}/{name}.webp'; im.resize((px, px * im.size[1] // im.size[0]), Image.LANCZOS).save(f, 'WEBP', quality=q, method=6, exact=True, alpha_quality=80); print(name, os.path.getsize(f) >> 10, 'KB')
def plain(im, name): open(f'{models}/{name}.rgb', 'wb').write(im.convert('RGB').resize((1024, 1024), Image.BOX).tobytes())
os.makedirs(models, exist_ok=True); shutil.copy(glb, f'{models}/survivor.glb')
save(picture('face'), 'face', 1024, 82); save(picture('face_n'), 'face_n', 512, 82); save(picture('beard'), 'beard', 1024, 70)
save(picture('man_EMIT').convert('RGB'), 'survivor', 2048, 80); save(picture('man_NORMAL').convert('RGB'), 'survivor_n', 1024, 80)
plain(picture('face'), 'face'); plain(picture('man_EMIT'), 'cloth')
for k in 'ab': im = Image.open(f'{src}/face_needs_{k}.png').convert('RGB'); save(im, f'face_needs_{k}', 1024, 80); plain(im, f'face_needs_{k}')
shutil.copy(f'{src}/needs.json', f'{art}/needs.json')
