"""
Late fall's fireweed: python 19_fireweed.py -- stalk_dir (or in Blender, with the same words after --)
Four stalks gone to seed, modelled leaf by leaf and photographed from the side against nothing, 128 x 512 each once made smaller: narrow
leaves withering from the foot up, and at the top pods split in four and curled back, with the white fluff that carries the seeds.
Decimetres: a stalk is some 11 high.
"""
import bpy, math, random, sys
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; HIGH = 11.6


def paint(name, rough, trans=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .25
    a = T.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; T.links.new(a.outputs['Color'], b.inputs['Base Color'])
    if trans:
        d = T.nodes.new('ShaderNodeBsdfTranslucent'); x = T.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = trans; T.links.new(a.outputs['Color'], d.inputs['Color']); T.links.new(b.outputs[0], x.inputs[1]); T.links.new(d.outputs[0], x.inputs[2]); T.links.new(x.outputs[0], T.nodes['Material Output'].inputs['Surface'])
    return m


DRY, FLUFF = paint('dry', .75, .3), paint('fluff', .95, .5)


class Mesh:
    def __init__(self): self.V, self.F, self.C = [], [], []
    def grid(self, rows, cols):
        """`rows`: lists of points with their colours, all of one length."""
        at = len(self.V); k = len(rows[0])
        for row, col in zip(rows, cols): self.V += row; self.C += col
        for i in range(len(rows) - 1):
            for j in range(k - 1): a = at + i * k + j; self.F.append((a, a + 1, a + k + 1, a + k))
    def tube(self, P, r0, r1, c, n=7):
        rows = []
        for i, p in enumerate(P):
            w = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); s = w.cross(Vector((.3, 1, .1))).normalized(); u = s.cross(w); r = r0 + (r1 - r0) * i / (len(P) - 1)
            rows.append([p + (s * math.cos(q) + u * math.sin(q)) * r for q in [math.tau * j / n for j in range(n + 1)]])
        self.grid(rows, [[c] * (n + 1)] * len(rows))
    def done(self, mat):
        me = bpy.data.meshes.new('m'); me.from_pydata(self.V, [], self.F); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(self.F))
        c = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', [q for t in self.C for q in (*t, 1)]); S.collection.objects.link(bpy.data.objects.new('m', me))


# Crimson, rust, a dull purple-brown, straw, and dead brown: linear.
LEAF = [(.20, .030, .018), (.23, .058, .020), (.115, .026, .022), (.27, .15, .045), (.088, .044, .024)]
mix = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))


def leaf(M, r, at, way, size, dead, c):
    """Long and narrow, its edges rolled in, drooping, and twisted the more it's dried."""
    n, m = 12, 2; side = way.cross(Vector((0, 0, 1))).normalized(); p = at.copy(); d = (way * .9 + Vector((0, 0, .55 - .75 * dead))).normalized(); twist = (r.random() - .5) * 3.2 * (.3 + dead); rows, cols = [], []; drop = .13 + .20 * dead + .08 * r.random(); w0 = size * (.125 + .045 * r.random()) * (1 - .35 * dead)
    for i in range(n + 1):
        t = i / n; w = w0 * math.sin(math.pi * min(1, .06 + .94 * t)) ** .7; up = side.cross(d).normalized(); q = twist * t * t; s = side * math.cos(q) + up * math.sin(q); u = up * math.cos(q) - side * math.sin(q)
        rows.append([p + s * (w * j / m) + u * (w * (.35 + .8 * dead) * abs(j / m) ** 1.6) for j in range(-m, m + 1)]); tip = mix(c, LEAF[4], max(0, t * 1.5 - .7) * (.4 + .6 * dead)); cols.append([mix(tip, (.34, .16, .09), .5) if j == 0 else tip for j in range(-m, m + 1)])
        p = p + d * (size / n); d = (d + Vector((0, 0, -drop))).normalized()
    M.grid(rows, cols)


def pod(M, W, r, at, way, size, open_):
    """A pod like a thin stick; or split from its tip in strips that curl back, with fluff between them."""
    base = (way + Vector((0, 0, .8))).normalized(); foot = at + base * size * .22; M.tube([at, foot], .022, .020, (.15, .045, .035), 5); c = mix((.17, .060, .045), (.24, .15, .09), r.random())
    if not open_: M.tube([foot, foot + base * size * .4, foot + base * size + Vector((0, 0, .06))], .034, .022, c, 5); return
    for k in range(4):
        a = math.tau * k / 4 + r.random(); s = base.cross(Vector((math.cos(a), math.sin(a), .3))).normalized(); o = s.cross(base).normalized(); p, d = foot.copy(), base.copy(); rows = []
        for i in range(11): t = i / 10; w = .024 * (1 - .5 * t); rows.append([p - s * w, p + s * w]); p = p + d * size * .1; d = (d + o * (.05 + .55 * t * t)).normalized()
        M.grid(rows, [[c, c]] * 11)
    for _ in range(int(24 * (.3 + r.random()))):                  # hairs in loose tufts, drifting the way the wind goes
        t = r.random(); q = foot + base * size * (.15 + .8 * t); a, b = r.random() * math.tau, r.random() * 2 - 1; d = Vector((math.cos(a), math.sin(a), b * .8 + .1)).normalized(); L = (.16 + .26 * r.random()); g = .60 + .25 * r.random(); s = d.cross(Vector((0, 1, 0))).normalized() * .0085
        e = q + d * L * .55 + Vector((.03, 0, .02)); f = q + d * L + Vector((.09, 0, .01)); W.grid([[q - s, q + s], [e - s, e + s], [f - s * .5, f + s * .5]], [[(g, g * .97, g * .92)] * 2] * 3)


def stalk(k):
    r = random.Random(300 + k); high = HIGH * (.80 + .17 * r.random()); lean = (r.random() - .5) * .9; M, W = Mesh(), Mesh(); at = lambda t: Vector((lean * t * t + .10 * math.sin(t * 6 + k), .10 * math.sin(t * 5 + 2 * k), high * t - .1)); red, brown = (.17, .035, .030), (.14, .070, .040)
    P = [at(i / 40) for i in range(41)]; M.tube(P, .075, .026, mix(red, brown, r.random()), 8); split = .60 + .05 * r.random(); n = 46 + r.randrange(10)
    for i in range(n):
        t = .07 + (split - .02) * i / n + .01 * r.random(); dead = max(0, min(1, 1.15 - 1.9 * t / split + .5 * (r.random() - .3)))
        if r.random() < .55 * max(0, 1 - 2.4 * t): continue         # the lowest have dropped
        a = i * 2.4 + .5 * r.random(); c = LEAF[r.choices(range(5), (5, 5, 3, 1.6, 1 + 6 * dead))[0]]; leaf(M, r, at(t), Vector((math.cos(a), math.sin(a) * .9, 0)).normalized(), (1.12 + .42 * r.random()) * (1 - .45 * max(0, t / split - .55)), dead, mix(c, LEAF[4], dead * .6))
    for i in range(34):
        t = split + .02 + (.985 - split) * i / 34; a = i * 2.4 + r.random() * .6; pod(M, W, r, at(t), Vector((math.cos(a), math.sin(a), 0)), .78 * (1 - .55 * i / 34), r.random() < (.62 if k != 2 else .3) * (1 - .55 * i / 34))
    M.done(DRY); W.done(FLUFF)


cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = HIGH; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
co.matrix_world = Matrix.Translation((0, -30, HIGH / 2 - .05)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.88, .93, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 1.6; sun.angle = .5; so = bpy.data.objects.new('s', sun); so.rotation_euler = (.7, -.4, 0); S.collection.objects.link(so)
S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = False; S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'
S.render.resolution_x, S.render.resolution_y = 512, 2048; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
keep = {co, so}
for k in range(4):
    for o in [o for o in S.objects if o not in keep]: bpy.data.objects.remove(o)
    stalk(k); S.render.filepath = f'{out}/stalk{k}.png'; bpy.ops.render.render(write_still=True)
