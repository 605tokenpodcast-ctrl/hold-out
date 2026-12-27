"""
Lingonberry sprigs for the forest floor: python 17_lingon.py -- sprig_dir (or in Blender, with the same words after --)
Four sprigs modelled leaf by leaf and photographed from the side against nothing, 128 x 256 each once made smaller: two with berries.
`18_floorpic.py` puts them on the picture under the birch leaves.
"""
import bpy, math, random, sys
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene


def paint(name, col, rough, spec=.5, back=None, vary=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Weight'].default_value = coat
    rgb = T.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*col, 1); last = rgb.outputs[0]
    if vary:                                                    # each leaf its own green, some bronzed by the frost
        a = T.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; mul = T.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1; T.links.new(last, mul.inputs[6]); T.links.new(a.outputs['Color'], mul.inputs[7]); last = mul.outputs[2]
    if back:
        g = T.nodes.new('ShaderNodeNewGeometry'); mix = T.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; T.links.new(g.outputs['Backfacing'], mix.inputs[0]); T.links.new(last, mix.inputs[6]); mix.inputs[7].default_value = (*back, 1); last = mix.outputs[2]
    T.links.new(last, b.inputs['Base Color']); return m


GREEN = paint('leaf', (.055, .125, .028), .34, .5, back=(.16, .23, .10), vary=1); STEM = paint('stem', (.16, .085, .045), .7); RED = paint('berry', (.42, .012, .012), .28, .5, coat=.3); DARK = paint('eye', (.05, .008, .008), .8)


def leaf(at, along, up, size, tone):
    """A small thick oval leaf, its edges rolled under and its rib sunk in."""
    n, m = 10, 6; V, F = [], []
    along = along.normalized(); side = along.cross(up).normalized(); up = side.cross(along).normalized()
    for i in range(n + 1):
        t = i / n; w = size * .29 * math.sin(math.pi * min(1, .04 + .96 * t) ** .9) ** .62 if 0 < i < n else size * .03
        for j in range(-m, m + 1):
            u = j / m; V.append(at + along * (size * t) + side * (w * u) + up * (size * (.10 * math.sin(math.pi * t) - .10 * t * t) - w * .34 * abs(u) ** 3.2 + w * .16 * min(1, abs(u) * 3.2)))
    k = 2 * m + 1
    for i in range(n):
        for j in range(k - 1): a = i * k + j; F.append((a, a + 1, a + k + 1, a + k))
    me = bpy.data.meshes.new('leaf'); me.from_pydata(V, [], F); me.materials.append(GREEN); me.polygons.foreach_set('use_smooth', [True] * len(F))
    c = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', [q for _ in V for q in (*tone, 1)]); S.collection.objects.link(bpy.data.objects.new('leaf', me))


def tube(P, r0, r1):
    c = bpy.data.curves.new('stem', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 2; s = c.splines.new('POLY'); s.points.add(len(P) - 1)
    for i, p in enumerate(P): s.points[i].co = (*p, 1); s.points[i].radius = r0 + (r1 - r0) * i / (len(P) - 1)
    c.materials.append(STEM); S.collection.objects.link(bpy.data.objects.new('stem', c))


def berry(at, r, down):
    for q, rad, mat in ((at, r, RED), (at + down * r * .93, r * .26, DARK)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rad, location=q, segments=20, ring_count=12); o = bpy.context.object; o.data.materials.append(mat); bpy.ops.object.shade_smooth()


def sprig(k):
    """Metres times ten: a sprig of 13 cm is 1.3 high. Its foot is at the middle of the picture's lower edge."""
    r = random.Random(70 + k); lean, high = (r.random() - .5) * .16, 1.36 + .22 * r.random(); P = []
    for i in range(13): t = i / 12; P.append(Vector((lean * t * t + .035 * math.sin(t * 7 + k), .05 * math.sin(t * 5 + 2 * k), -.02 + high * t)))
    tube(P, .020, .009); n = 16 + r.randrange(4); shoots = [(P, 0.0)]
    if k in (1, 3):                                             # a side shoot
        a = P[4]; s = -1 if k == 1 else 1; Q = [a + Vector((s * .20 * math.sin(t * 1.3), .06 * t, .62 * t)) for t in [i / 8 for i in range(9)]]; tube(Q, .013, .008); shoots.append((Q, .2))
    for Q, less in shoots:
        m = n if Q is P else 8
        for i in range(m):
            t = .10 + .90 * i / (m - 1); f = t * (len(Q) - 1); j = min(len(Q) - 2, int(f)); at = Q[j].lerp(Q[j + 1], f - j); way = (Q[j + 1] - Q[j]).normalized()
            ang = i * 2.4 + k + (r.random() - .5) * .7; out_ = Vector((math.cos(ang), math.sin(ang), 0)); rise = .25 + .55 * t * t + .3 * (r.random() - .5)
            along = out_ + way * rise; up = way * 1.0 - out_ * .25 + Vector((0, -.55, 0)); size = (.315 + .09 * r.random()) * (1 - .30 * t ** 3) * (1 - less) * (.75 if t < .2 else 1)
            v = .72 + .6 * r.random(); br = r.random(); tone = (v * 1.9, v * .72, v * .7) if br > .92 else (v * 1.35, v * 1.0, v * .8) if br > .74 else (v, v, v * 1.05); leaf(at, along, up, size, tone)
    if k in (0, 3):                                             # berries hang in a bunch near the top
        top = P[10]; s = 1 if k == 0 else -1
        for i in range(4 + k // 3):
            q = top + Vector((s * (.09 + .10 * (i % 3) - .04 * (i // 3)), -.22 - .05 * (i % 2), -.10 - .15 * (i // 2) + .03 * i)); tube([top, top.lerp(q, .55) + Vector((0, 0, .06)), q], .006, .005); berry(q, .066 + .012 * r.random(), Vector((s * .25, -.45, -.8)).normalized())


cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.72; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
co.matrix_world = Matrix.Translation((0, -4.6, .86 + 4.6 * math.tan(.30))) @ Matrix.Rotation(math.pi / 2 - .30, 4, 'X')
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.80, .88, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .95
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 1.7; sun.angle = .5; so = bpy.data.objects.new('s', sun); so.rotation_euler = (.62, -.35, 0); S.collection.objects.link(so)
S.render.engine = 'CYCLES'; S.cycles.samples = 64; S.cycles.use_denoising = False; S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'
S.render.resolution_x, S.render.resolution_y = 512, 1024; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
keep = {co, so}
for k in range(4):
    for o in [o for o in S.objects if o not in keep]: bpy.data.objects.remove(o)
    sprig(k); S.render.filepath = f'{out}/sprig{k}.png'; bpy.ops.render.render(write_still=True)
