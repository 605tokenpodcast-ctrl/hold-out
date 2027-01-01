"""Your gloves, sculpted with the hand flat and its fingers spread, so every finger has a skin of its own all round; the game bends them from there, open or closed round a handle (../../../src/fingers.ts, which
has the same numbers). One hand is made and the other is its mirror image, on the same piece of the picture. It goes into the packed survivor in the old gloves' place, after models.mjs, bulk.py, scanface.py and fitted.py.

    python art/blender/survivor/gloves.py            needs bpy, and the meshoptimizer package for node in the folder it's run from"""
import json, os, struct, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.dirname(HERE)]
import numpy as np
from anatomy import *
from figure import folds
A = np.array; ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/art/')
# A hand's own space: x out of the palm, y down the hand from the wrist, z toward the thumb.
KNUCKLE = A([[.0031, .0852, .0319], [.0031, .0882, .0106], [.0031, .0882, -.0106], [.0046, .0855, -.0309]]); R = [.0115, .0119, .0115, .0103]
LONG, PARTS3, BENT, SPLAY = [.087, .095, .089, .072], [.42, .31, .27], [8, 17, 25], [10, 3, -4.5, -12.5]
def finger(i):
    p = [KNUCKLE[i]]; s, c = np.sin(np.radians(SPLAY[i])), np.cos(np.radians(SPLAY[i]))
    for j in range(3): a = np.radians(BENT[j]); p.append(p[-1] + LONG[i] * PARTS3[j] * A([np.sin(a), np.cos(a) * c, np.cos(a) * s]))
    return A(p)
FINGERS = [finger(i) for i in range(4)]; THUMB = A([[.004, .020, .024], [.015, .042, .0500], [.0235, .066, .0650], [.030, .0885, .0740]]); TR = [.0168, .0142, .0128, .0112]
def along(o, pts, rr):
    """How far off a finger's skin is, and how far along it, in lengths."""
    d = np.full(len(o), 9.); at = np.zeros(len(o)); side = np.zeros(len(o))
    for j in range(3):
        ab = pts[j + 1] - pts[j]; L = np.linalg.norm(ab); raw = (o - pts[j]) @ ab / L ** 2; t = np.clip(raw, 0, 1); e = o - pts[j] - t[:, None] * ab; r = rr[j] + (rr[j + 1] - rr[j]) * t
        if j == 2: r = r * (1 - .10 * np.clip(t - .55, 0, 1))
        # A little flatter than round, and the tip blunt.
        q = np.sqrt((e[:, 0] * 1.05) ** 2 + e[:, 1] ** 2 + (e[:, 2] * .985) ** 2) - r; k = q < d; at = np.where(k, j + t, at); d = smin(d, q, .004); side = np.where(k, np.arctan2(e[:, 2], e[:, 0]), side)
    return d, at, side
def glove(o, parts=False):
    x, y, z = o.T; n = len(o); d = np.full(n, 9.); mark = np.zeros(n); wear = np.zeros(n); palm = np.full(n, 9.); warp = smooth_noise(o, 60, 4)
    for i in range(4):
        rr = R[i] * A([1.08, 1.0, .95, .86]); g, at, side = along(o, FINGERS[i], rr); near = g < d
        for j in (1, 2): g -= .0007 * np.exp(-(np.linalg.norm(o - FINGERS[i][j], axis=1) / (R[i] * 1.5)) ** 2)
        bend = np.exp(-((at - np.round(at)) / .13) ** 2) * (at > .4) * (at < 2.6); inner = np.clip(np.cos(side), 0, 1)
        cr = at - np.round(at); g += bend * (.0009 * inner ** 1.5 * np.cos(cr * 2 * np.pi * 7 + warp) + .00035 * np.clip(-np.cos(side), 0, 1) * np.cos(cr * 2 * np.pi * 9 + warp * 2))   # where it has been bent a thousand times
        seam = np.maximum(bump(side, 1.15, .07), bump(side, -1.15, .07)) * (at > .25) * (at < 2.9); g += .0005 * seam
        mark = np.where(near, seam, mark); wear = np.where(near, np.maximum(bend * .6, inner * step(2.3, 2.9, at)), wear); d = smin(d, g, .0012)
        palm = smin(palm, limb(o, FINGERS[i][0] + (FINGERS[i][1] - FINGERS[i][0]) * .1, A([.0005, .010, KNUCKLE[i][2] * .62]), R[i] * 1.13, .0150), .012)
    palm = smin(palm, ball(o, A([.0115, .043, .024]), [.0125, .030, .0165]), .012); palm = smin(palm, ball(o, A([.0085, .046, -.0235]), [.0125, .032, .0125]), .012)   # the heel of the thumb, and of the hand
    palm += .0016 * bump(x, .0165, .006) * bump(y - .35 * z, .060, .0045) + .0011 * bump(x, .0165, .006) * bump(y + .5 * z, .047, .004)                       # creases across the palm
    ridge = np.zeros(n)
    for zz in (.0195, 0., -.0195): ridge = np.maximum(ridge, bump(z - zz * (.5 + .5 * np.clip(y / .085, 0, 1)), 0, .0017) * step(.026, .036, y) * step(.084, .076, y) * (x < 0))
    palm -= .0010 * ridge
    for i in range(4): palm -= .0012 * np.exp(-(np.linalg.norm(o - (KNUCKLE[i] + A([-.011, -.001, 0])), axis=1) / .0095) ** 2)                                # knuckles
    d = smin(d, palm, .0045); th, at, side = along(o, THUMB, TR)
    bend = np.exp(-((at - 2.0) / .16) ** 2); inner = np.clip(np.cos(side + .5), 0, 1); th += .0008 * bend * inner * np.cos((at - 2) * 2 * np.pi * 7 + warp); seam = bump(side, -1.9, .07) * (at > .8) * (at < 2.9); th += .0005 * seam; near = th < d
    mark = np.where(near, seam, mark); wear = np.where(near, np.maximum(bend * .6, inner * step(2.2, 2.9, at)), wear); d = np.where(at < .9, smin(d, th, .011), smin(d, th, .003)); d = smin(d, limb(o * [1.28, 1, 1], A([0, -.016, 0]), A([.001, .022, 0]), .0345, .0315) * .86, .013)
    a = np.arctan2(z, x); out = np.hypot(x, z) - np.interp(y, [-.060, -.045, -.016, .005, .014], [.0545, .0540, .0528, .0418, .0390]); cu = smax(out, np.maximum(-.058 - y, y - .012), .0035)
    cu -= .0017 * bump(y, -.0545, .0036) + .0013 * bump(y, .004, .0042); cu += .0016 * folds(y * 210 + np.cos(a) * 1.2, noise(o, 28) * 1.5) * bump(y, -.022, .016); cu += .0013 * np.abs(np.sin(a * 21 + warp)) * bump(y, -.001, .007)   # gathered in at the wrist
    cu = smax(cu, -np.maximum(out + .0085, y + .045), .0015)                                    # hollow at the top, where the sleeve goes in
    whole = smin(d, cu, .004) + .0008 * smooth_noise(o, 55) + .00022 * noise(o, 420)
    return (whole, mark, wear, ridge, cu - d, y, a) if parts else whole
def colours(o, N):
    _, mark, wear, ridge, cu, y, a = glove(o, True); hand = cu > 0; c = np.tile(rgb('#5b4129'), (len(o), 1)) * (1 + .16 * smooth_noise(o, 8, 3) + .14 * smooth_noise(o, 24, 7) + .08 * noise(o, 90))[:, None]
    c = lay(c, '#8d6b43', .5 * wear * hand * (.6 + .4 * noise(o, 60))); c = lay(c, '#24170d', .6 * np.maximum(mark, ridge) * hand); c = lay(c, '#3a2817', .6 * ~hand * step(.0, -.004, cu)); dash = step(-.35, .05, np.sin(a * .05 * 2 * np.pi / .006)); c = lay(c, '#c2a574', .7 * np.maximum(bump(y, -.046, .0011), bump(y, .0085, .0010)) * dash * ~hand)
    return c * shade(glove, o, N, ((.006, .35), (.016, .35)))[:, None]
LO, HI = (-.066, -.066, -.066), (.066, .200, .100)
if __name__ == '__main__' and '--clay' in sys.argv:
    sys.path.insert(0, '/tmp/work'); from ras import view, sheet; V, F, N = dense(glove, LO, HI, .0011); M = [(V, F, N, None)]; c = (0, .06, .01); print(len(V))
    sheet([view(M, a, e, c, .135, 640, 640)[0] for a, e in ((90, 0), (270, 0), (0, 0), (180, 0), (45, -30), (300, 20))], 3, '/tmp/c.jpg')

def simpler(P, N, UV, T, tris, far):
    """Fewer triangles over the same corners, as models.mjs makes them."""
    at = np.concatenate([N, UV] if not far else [N], 1).astype('<f4'); wt = [.2] * 3 + ([1.5] * 2 if not far else [])
    js = f"""const {{ MeshoptSimplifier: M }} = require('meshoptimizer'); M.ready.then(() => {{ const b = require('fs').readFileSync(0), f = (a, n) => new Float32Array(b.buffer.slice(b.byteOffset + a, b.byteOffset + a + n * 4)), P = f(0, {P.size}), A = f({P.size * 4}, {at.size}), I = new Uint32Array(b.buffer.slice(b.byteOffset + {(P.size + at.size) * 4}, b.byteOffset + {(P.size + at.size + T.size) * 4}));
    process.stdout.write(Buffer.from(M.simplifyWithAttributes(I, P, 3, A, {at.shape[1]}, {json.dumps(wt)}, null, {tris * 3}, 1, {"['Permissive']" if far else '[]'})[0].buffer)); }});"""
    r = subprocess.run(['node', '-e', js], input=P.astype('<f4').tobytes() + at.tobytes() + T.astype('<u4').tobytes(), capture_output=True); assert r.returncode == 0, r.stderr.decode()[:400]; return np.frombuffer(r.stdout, '<u4').reshape(-1, 3)
def packed(isl, uv, tri, free, rng):
    """Finds room for each piece in what's left of the picture, the biggest first, turned as it fits best; all at one scale, as large as goes. Gives the places, in dots of a picture as big as `free`."""
    from PIL import Image, ImageDraw; from scipy.ndimage import binary_dilation; from scipy.signal import fftconvolve
    W = len(free); ids = np.unique(isl); area = {i: 0. for i in ids}
    for t in tri: q = uv[t]; area[isl[t[0]]] += abs((q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0])) / 2
    order = sorted(ids, key=lambda i: -area[i]); total = sum(area.values())
    def put(scale):
        room = free.copy(); out = np.zeros_like(uv)
        for i in order:
            v = np.flatnonzero(isl == i); q = uv[v] * scale; best = None; mine = [t for t in tri if isl[t[0]] == i]; where_ = {k: n for n, k in enumerate(v)}
            for turn in range(0, 180, 15):
                c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn)); r = q @ A([[c, s], [-s, c]]); r = r - r.min(0) + 4; w, h = (np.ceil(r.max(0)) + 5).astype(int)
                if w >= W or h >= W: continue
                im = Image.new('L', (w, h)); dr = ImageDraw.Draw(im)
                for t in mine: dr.polygon([tuple(r[where_[k]]) for k in t], fill=1, outline=1)
                m = binary_dilation(np.array(im) > 0, iterations=2).astype(np.float32); hit = fftconvolve((~room).astype(np.float32), m[::-1, ::-1], 'valid') < .5
                if not hit.any(): continue
                y, x = np.nonzero(hit); k = (y + x * .01).argmin() if best is None else None; cost = -fftconvolve(binary_dilation(~room, iterations=6).astype(np.float32), m[::-1, ::-1], 'valid')[hit]; k = cost.argmin(); c_ = cost[k] / m.sum()
                if best is None or c_ < best[0]: best = (c_, x[k], y[k], r, m)
            if best is None: return None
            _, x, y, r, m = best; out[v] = r + [x, y]; room[y:y + m.shape[0], x:x + m.shape[1]] &= ~(m > 0)
        return out
    lo, hi = .2, 1.1; top = np.sqrt(free.sum() / total); got = None
    for _ in range(7):
        k = (lo + hi) / 2; r = put(top * k)
        if r is None: hi = k
        else: lo = k; got = (top * k, r)
    print('pieces', len(ids), 'on', round(got[0] ** 2 * total * 4), 'dots of the picture, filling', round(got[0] ** 2 * total / free.sum(), 2)); return got[1]
def main():
    from common import fresh, mesh, emit; from skin import reduce, tris_of, bake; import bpy, bmesh; from common import b as toB, g as toG
    from PIL import Image, ImageDraw; from scipy.ndimage import binary_dilation; from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    out = sys.argv[1] if len(sys.argv) > 1 else ART; W = os.environ.get('WORK', '/tmp') + '/'
    # ---- what's there
    B = open(ART + 'survivor.bin', 'rb').read(); n = struct.unpack('<I', B[:4])[0]; head = json.loads(B[4:4 + n]); pad = lambda k: k + 3 & ~3
    if head.get('gloved'): sys.exit('already has them: start from the packed survivor without them')
    if not head.get('fitted'): sys.exit('run fitted.py first')
    G = head['groups'][0]; c = G['corners']; at = 4 + n; col = {}
    for k, ty, w in (('P', '<i2', 3), ('UV', '<u2', 2), ('N', 'i1', 3), ('tone', 'u1', 3), ('J', 'u1', 4), ('W', 'u1', 4)): s = np.dtype(ty).itemsize * w * c; col[k] = np.frombuffer(B, ty, c * w, at).reshape(-1, w); at += pad(s)
    lists = []
    for p in G['parts']: lists.append([]); [(lists[-1].append(np.frombuffer(B, '<u2', r, at).reshape(-1, 3).astype(int)), at := at + pad(r * 2)) for r in p['runs']]
    morphs = []
    for m in G['morphs']: k = m['corners']; who = np.frombuffer(B, '<u2', k, at).astype(int); at += pad(k * 2); by = np.frombuffer(B, '<i2', k * 3, at).reshape(-1, 3); at += pad(k * 6); morphs.append((who, by))
    rest = B[at:]; gi = next(i for i, p in enumerate(G['parts']) if p['name'] == 'glove'); old = G['parts'][gi]; olds = slice(old['at'], old['at'] + old['corners'])
    rig = json.load(open(ART + 'figure.json')); wrist = {q[0]: A(q[2:5]) for q in rig['bones']}; hands = [(wrist['hand' + s], A(rig['frame'][i]).reshape(3, 3)) for i, s in enumerate('LR')]      # rows: down, palm, forward
    # ---- the hand, and a light mesh of it
    V, F, N = dense(glove, LO, HI, .00085); C = colours(V, N); fresh(); bpy.context.scene.cycles.device = 'CPU'; hi = mesh('hi', toB(V), F, col=np.clip(C, 0, 1) ** 2.2); lo = mesh('lo', toB(V), F)
    keep = .30 + .4 * step(.05, .10, V[:, 1]) + .4 * step(.040, .055, V[:, 2]); tip = np.minimum.reduce([np.linalg.norm(V - q[3], axis=1) for q in (*FINGERS, THUMB)]); keep += .25 * step(.016, .010, tip); reduce(lo, 1700, np.clip(keep, 0, .9), .8); lv, lt = tris_of(lo); lv = toG(lv); t = lv[lt]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ar = np.linalg.norm(fn, axis=1); fn /= ar[:, None] + 1e-12; mid = t.mean(1)
    # Pieces: the back of the hand and the palm, seamed down the sides of the fingers as a glove is; the cuff in three; and its inside.
    e = {}; [e.setdefault(tuple(sorted((int(q[k]), int(q[(k + 1) % 3])))), []).append(i) for i, q in enumerate(lt) for k in range(3)]; two = A([v for v in e.values() if len(v) == 2]); M = coo_matrix((np.ones(len(two) * 2), (np.r_[two[:, 0], two[:, 1]], np.r_[two[:, 1], two[:, 0]])), shape=(len(lt),) * 2).tocsr()
    rad = np.hypot(mid[:, 0], mid[:, 2]); cuff = mid[:, 1] < .0125; inside = cuff & (((fn[:, 0] * mid[:, 0] + fn[:, 2] * mid[:, 2]) / rad < -.2) | ((fn[:, 1] < -.6) & (mid[:, 1] > -.050))); a = np.arctan2(mid[:, 2], mid[:, 0]); third = np.floor((a + np.pi) / (2 * np.pi / 3)).astype(int) % 3
    f = fn * ar[:, None]
    for _ in range(4): f = f * .5 + (M @ f) * .17
    # (Each finger by itself, from its first joint: there's only room for small pieces.)
    near = A([(lambda d, t, _: np.where((d < .004) & (t > lim), d, 9.))(*along(mid, pts, rr)) for pts, rr, lim in [(FINGERS[i], R[i] * A([1.08, 1, .95, .86]), .42) for i in range(4)] + [(THUMB, TR, .75)]]); own = np.where(near.min(0) < 9, near.argmin(0), -1)
    lab = np.where(inside, 5, np.where(cuff, 2 + third, np.where(own >= 0, 6 + 2 * own, 0) + (f[:, 0] > 0).astype(int))); K = 16
    for _ in range(10):
        v = np.stack([M @ (lab == i) for i in range(K)], 1) + 1.05 * np.eye(K)[lab]; lab = v.argmax(1)
    same = two[lab[two[:, 0]] == lab[two[:, 1]]]
    for _ in range(6):
        _, piece = connected_components(coo_matrix((np.ones(len(same)), (same[:, 0], same[:, 1])), shape=(len(lt),) * 2), False); small = np.bincount(piece)[piece] < 10
        if not small.any(): break
        v = np.stack([M @ ((lab == i) * ~small) for i in range(K)], 1); lab = np.where(small & (v.max(1) > 0), v.argmax(1), lab); same = two[lab[two[:, 0]] == lab[two[:, 1]]]
    cut = {k for k, v in e.items() if len(v) != 2 or lab[v[0]] != lab[v[1]]}
    for q in lo.data.edges: q.use_seam = tuple(sorted(q.vertices)) in cut
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    u = np.empty(len(lo.data.loops) * 2, np.float32); lo.data.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2).astype(float); vi = np.empty(len(lo.data.loops), np.int32); lo.data.loops.foreach_get('vertex_index', vi); pl = np.repeat(np.arange(len(lo.data.polygons)), 3); u *= np.where(lab[pl] == 5, .3, np.where((lab[pl] >= 2) & (lab[pl] < 5), .75, 1.))[:, None]
    # One corner for each place on the picture.
    key, first, inv = np.unique(np.c_[vi, piece[pl], np.round(u * 1e5)].astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); tri = inv.reshape(-1, 3); cv = vi[first]; cu = u[first]; cp = piece[pl][first]
    # ---- room on the picture, where no other part is
    X = 2048; im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); uvs = col['UV'] / 65535 * (G['uv'][1] - G['uv'][0]) + G['uv'][0]
    for p, L in zip(G['parts'], lists):
        if p['name'] != 'glove': [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1, outline=1) for q in L[0]]
    free = ~binary_dilation(np.array(im) > 0, iterations=7); free[:6] = free[-6:] = False; free[:, :6] = free[:, -6:] = False
    spot = packed(cp, cu, tri, free[::2, ::2] & free[1::2, 1::2], None) * 2 / X                                      # down from the top, as the game counts
    lo.data.uv_layers[0].data.foreach_set('uv', np.stack([spot[inv, 0], 1 - spot[inv, 1]], 1).astype(np.float32).ravel()); plain = bpy.data.materials.new('plain'); bake([(hi, lo, {'EMIT': emit('cm'), 'NORMAL': plain})], 'glove', X, W + 'glove', extrude=.004, margin=6)
    got = {k: np.asarray(Image.open(W + f'glove_{k}.png').convert('RGB')).astype(float) for k in ('EMIT', 'NORMAL')}; im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(spot[j] * X) for j in q], fill=1, outline=1) for q in tri]; on = np.array(im) > 0; wide = binary_dilation(on, iterations=5)
    pic = np.asarray(Image.open(ART + 'survivor.webp').convert('RGB')).astype(float); im = Image.new('L', (X, X)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(uvs[j] * X) for j in q], fill=1) for q in lists[gi][0]]; was = np.array(im) > 0; lum = lambda q: ((q / 255) ** 2.2 @ [.2126, .7152, .0722]).mean()
    k = (lum(pic[was]) / lum(got['EMIT'][on])) ** (1 / 2.2); print('as light as the old ones:', round(k, 3)); new = pic.copy(); new[wide] = np.clip(got['EMIT'][wide] * k, 0, 255); nor = np.asarray(Image.open(ART + 'survivor_n.webp').convert('RGB')).astype(float); Y = len(nor); small = np.asarray(Image.fromarray(got['NORMAL'].astype(np.uint8)).resize((Y, Y), Image.BOX)).astype(float); s2 = np.asarray(Image.fromarray(wide.astype(np.uint8) * 255).resize((Y, Y), Image.BOX)) > 100; nor[s2] = small[s2]
    Image.fromarray(new.round().astype(np.uint8)).save(out + 'survivor.webp', quality=int(os.environ.get('Q', 86)), method=6); Image.fromarray(nor.round().astype(np.uint8)).save(out + 'survivor_n.webp', quality=int(os.environ.get('QN', 86)), method=6); tone = np.asarray(Image.fromarray(new.astype(np.uint8)).resize((1024, 1024), Image.BOX))
    # ---- into the packed survivor
    # The sleeve is drawn in where the cuff goes over it, as a cuff holds one; left as it was, the cuff had to be as wide as a bucket.
    pc = next(p for p in G['parts'] if p['name'] == 'coat'); sc = slice(pc['at'], pc['at'] + pc['corners']); col['P'] = col['P'].copy(); Pc = col['P'][sc] / 32767 * G['size']
    for (w, fr), side in zip(hands, 'LR'): q = (Pc - w) @ fr.T; on = (col['J'][sc][:, 0] == head['bones'].index('fore' + side)) & (q[:, 0] > -.17); q[:, 1:] *= (1 - .16 * step(-.15, -.06, q[:, 0]))[:, None]; Pc[on] = (q @ fr + w)[on]
    col['P'][sc] = np.round(Pc / G['size'] * 32767)
    nn = np.empty(len(lo.data.vertices) * 3, np.float32); lo.data.vertices.foreach_get('normal', nn); nn = toG(nn.reshape(-1, 3).astype(float)); P0, N0 = lv[cv], nn[cv]; runs = [tri, simpler(P0, N0, spot, tri, round(len(tri) * .45), False), simpler(P0, N0, spot, tri, round(len(tri) * .18), True)]; k = len(P0); add = {q: [] for q in col}; idx = [[], [], []]; P_old = col['P'][olds] / 32767 * G['size']; names = head['bones']
    for h, (w, fr) in enumerate(hands):
        down, palm, fwd = fr; R3 = np.stack([palm, down, fwd]); q = P0 @ R3 + w; mirrored = np.linalg.det(R3) < 0; tree = cKDTree(P_old); d, i = tree.query(q, k=4); wd = 1 / np.maximum(d, 1e-4); full = np.zeros((k, len(names)))
        for j in range(4):
            for s in range(4): np.add.at(full, (np.arange(k), col['J'][olds][i[:, j], s]), wd[:, j] * col['W'][olds][i[:, j], s] / 255)
        full /= full.sum(1)[:, None]; one = names.index('hand' + 'LR'[h]); t_ = step(.006, .03, P0[:, 1])[:, None]; full = full * (1 - t_); full[:, one] += t_[:, 0]; J = np.argsort(-full, axis=1)[:, :4]; w8 = np.take_along_axis(full, J, 1); w8 = np.round(w8 / w8.sum(1)[:, None] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
        add['P'].append(np.round(q / G['size'] * 32767).astype('<i2')); add['N'].append(np.round((N0 @ R3) * 127).astype('i1')); add['UV'].append(np.round((spot - G['uv'][0]) / (G['uv'][1] - G['uv'][0]) * 65535).astype('<u2')); add['J'].append(J.astype('u1')); add['W'].append(w8.astype('u1')); xy = np.clip(spot * 1024, 2, 1021).astype(int); add['tone'].append(np.round(sum(tone[xy[:, 1] + dy, xy[:, 0] + dx].astype(float) for dx in range(-2, 3) for dy in range(-2, 3)) / 25).astype('u1'))
        for L, r in enumerate(runs): idx[L].append((r[:, ::-1] if mirrored else r) + h * k)
    grown = 2 * k - old['corners']; end = old['at'] + old['corners']; move = lambda i: np.where(i >= end, i + grown, i); blob = b''; put = lambda a: a.tobytes() + b'\0' * (-len(a.tobytes()) % 4)
    for q in ('P', 'UV', 'N', 'tone', 'J', 'W'): blob += put(np.concatenate([col[q][:old['at']], *add[q], col[q][end:]]).astype(col[q].dtype))
    for i, (p, L) in enumerate(zip(G['parts'], lists)):
        L = [np.concatenate(r) + old['at'] for r in idx] if i == gi else [move(r) for r in L]; p['runs'] = [r.size for r in L]; blob += b''.join(put(r.astype('<u2')) for r in L)
        if i == gi: p['corners'] = 2 * k
        elif p['at'] >= end: p['at'] += grown
    for m, (who, by) in zip(G['morphs'], morphs): keep = (who < old['at']) | (who >= end); m['corners'] = int(keep.sum()); blob += put(move(who[keep]).astype('<u2')) + put(by[keep].astype('<i2'))
    G['corners'] = c + grown; head['gloved'] = True; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out + 'survivor.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob + rest); print('corners', old['corners'], '->', 2 * k, 'triangles', [r.size // 3 for r in (np.concatenate(q) for q in idx)])
if __name__ == '__main__' and '--clay' not in sys.argv: main()
