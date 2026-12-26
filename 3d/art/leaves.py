"""
Where each single fallen birch leaf lies in the flora picture, for flora.ts (LEAVES): python3 art/leaves.py [src/art/flora.webp]
The picture's last square holds some sixty of them scattered in a ring a metre wide. Drawn whole, that ring showed again and again on the ground,
so the game lays them out leaf by leaf: this finds the ones that lie alone, with nothing of another leaf in their box or just beside it, and
prints their boxes in dots of that square (across, down, wide, high). Run it again if the flora picture is ever made again.
"""
import sys
from collections import deque
import numpy as np
from PIL import Image

SQUARE, PER = 15, 4     # the square they're in, and how many squares the picture is across
CUT = 102               # the material's alphaTest (0.4)
PAD = 2                 # dots kept clear round a leaf, so that nothing of its neighbours shows in the smaller copies of the picture
MOST = 24               # as many as are wanted, the biggest first


def leaves(path):
    """The square, and every separate patch in it: how many dots, its box, and which dots are its own."""
    im = Image.open(path).convert('RGBA'); size = im.size[0] // PER
    a = np.asarray(im)[(SQUARE // PER) * size:(SQUARE // PER + 1) * size, (SQUARE % PER) * size:(SQUARE % PER + 1) * size]
    on = a[..., 3] > CUT; mark = np.zeros(on.shape, np.int32); out = []
    for y0, x0 in zip(*np.nonzero(on)):
        if mark[y0, x0]: continue
        q = deque([(int(y0), int(x0))]); mark[y0, x0] = len(out) + 1; ys, xs = [], []
        while q:
            y, x = q.popleft(); ys.append(y); xs.append(x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    v, u = y + dy, x + dx
                    if 0 <= v < size and 0 <= u < size and on[v, u] and not mark[v, u]: mark[v, u] = len(out) + 1; q.append((v, u))
        out.append(dict(n=len(out) + 1, area=len(ys), x=min(xs), y=min(ys), w=max(xs) - min(xs) + 1, h=max(ys) - min(ys) + 1))
    return a, size, mark, out


def single(o, mark, size):
    """Alone in its box and a little way round it, of a leaf's size, and not two leaves lying over each other (those fill less of their box)."""
    x0, y0, x1, y1 = max(o['x'] - PAD, 0), max(o['y'] - PAD, 0), min(o['x'] + o['w'] + PAD, size), min(o['y'] + o['h'] + PAD, size)
    box = mark[y0:y1, x0:x1]
    return not ((box > 0) & (box != o['n'])).any() and 250 <= o['area'] <= 700 and o['area'] / (o['w'] * o['h']) > 0.6 and max(o['w'], o['h']) < 1.5 * min(o['w'], o['h'])


if __name__ == '__main__':
    a, size, mark, out = leaves(sys.argv[1] if len(sys.argv) > 1 else 'src/art/flora.webp')
    ones = sorted((o for o in out if single(o, mark, size)), key=lambda o: -o['area'])[:MOST]
    ones.sort(key=lambda o: (o['y'], o['x']))
    print(f'// {len(ones)} of {len(out)} patches in a square of {size}')
    print('[' + ', '.join(f"[{o['x']}, {o['y']}, {o['w']}, {o['h']}]" for o in ones) + ']')
