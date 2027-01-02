"""python groom_bake.py <animals>: the last step of groom.py by itself: turns what was baked into the animal's pictures, over the ones beast2.py made (kept beside them as <name>_SKIN.png and <name>_LEAN.png)."""
from where import WORK
import os, shutil, sys; import numpy as np; from PIL import Image, ImageDraw; from scipy.ndimage import binary_dilation, binary_erosion, distance_transform_edt, gaussian_filter
T = f'{WORK}/tex/'
def soft(a, k, s):
    """Blurred over the painted places only."""
    w = gaussian_filter(k.astype(np.float32), s); return (np.stack([gaussian_filter((a[..., i] * k).astype(np.float32), s) for i in range(a.shape[-1])], -1) if a.ndim == 3 else gaussian_filter((a * k).astype(np.float32), s)) / np.maximum(w, 1e-4)[..., None][..., :1 if a.ndim == 3 else 1].reshape(w.shape + (1,) * (a.ndim - 2))
def past(a, on):
    """Paints on past the pieces' edges: a few dots of the nearest, and then softer and softer, since the simpler triangles of a folded place run straight across a gap."""
    d, fill = distance_transform_edt(~on, return_indices=True); out = a[tuple(fill)]; q = out; grow = 4.0
    for s in (4, 8, 16, 32, 64): w = np.clip((d - grow) / grow, 0, 1); w = w[..., None] if a.ndim == 3 else w; out = out * (1 - w) + soft(q, d < grow * 2, s) * w; grow *= 2
    return out
def seen(name, G, parts, tick):
    """Bakes ribbons (`parts`: their corners, faces, colours, how high each stands, which way the skin faces there) onto the light animal open in Blender, as they look from straight above."""
    import bpy; from common import mesh, b; s = bpy.context.scene
    most = G.get('most') or float(np.percentile(np.concatenate([p[3] for p in parts]), 99.7)); own = {}
    for o in dict.fromkeys(G.get('of', [''] * len(parts))):             # (`of`: which part of the animal each lot lies on, if one mustn't show through another)
        q = [p for p, w in zip(parts, G.get('of', [''] * len(parts))) if w == o]; at = np.cumsum([0] + [len(p[0]) for p in q]); own[o] = mesh('hairs' + o, b(np.concatenate([p[0] for p in q])), np.concatenate([p[1] + i for p, i in zip(q, at)]), col=np.concatenate([p[2] for p in q]), attrs=dict(top=np.clip(np.concatenate([p[3] for p in q]) / most, 0, 1)), smooth=False)
    tick(f'{sum(len(p[1]) for p in parts)} pieces, {most * 1000:.1f} mm deep')
    def shown(attr):
        m = bpy.data.materials.new(attr); m.use_nodes = True; q = m.node_tree; q.nodes.clear(); o = q.nodes.new('ShaderNodeOutputMaterial'); e = q.nodes.new('ShaderNodeEmission'); a = q.nodes.new('ShaderNodeAttribute'); a.attribute_name = attr; q.links.new(a.outputs['Color' if attr == 'Col' else 'Fac'], e.inputs[0]); q.links.new(e.outputs[0], o.inputs[0]); return m
    px = G.get('px', 2048); los = [bpy.data.objects[n] for n in G['on']]; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 6; s.cycles.use_denoising = False; res = {}
    for o in s.objects: o.hide_render = True
    lies = Image.new('L', (px, px)); draw = ImageDraw.Draw(lies)          # where the picture is on the animal at all: between its pieces there's only what was painted past their edges
    for o in s.objects:
        if o.type == 'MESH' and any(m and m.name.startswith('hide') for m in o.data.materials):
            uv = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * [px, -px] + [0, px]
            for f in o.data.polygons: draw.polygon([tuple(q) for q in uv[f.loop_start:f.loop_start + f.loop_total]], fill=1)
    for attr in ('Col', 'top'):
        im = bpy.data.images.new('b' + attr, px, px, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.zeros(px * px * 4, np.float32));
        for me in own.values(): me.data.materials.clear(); me.data.materials.append(shown(attr))
        for i, lo in enumerate(los):
            for w, o in own.items(): o.hide_render = w not in ('', lo.name)
            me = own.get(lo.name) or own['']
            m = bpy.data.materials.new('t'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; lo.data.materials.clear(); lo.data.materials.append(m); lo.hide_render = False
            bpy.ops.object.select_all(action='DESELECT'); me.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; ex = most * 1.3 + 0.004
            bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=ex, max_ray_distance=ex + G.get('under', 0.008), margin=0, use_clear=False); lo.hide_render = True
        q = np.empty(px * px * 4, np.float32); im.pixels.foreach_get(q); res[attr] = q.reshape(px, px, 4)[::-1]; tick('baked ' + attr)
    np.savez_compressed(f'{WORK}/{name}_groom.npz', col=res['Col'].astype(np.float16), top=res['top'][..., [0, 3]].astype(np.float16), most=most, lies=np.asarray(lies)); tick('kept')
def finish(name, G):
    z = np.load(f'{WORK}/{name}_groom.npz'); col, top, most = z['col'].astype(np.float32), z['top'].astype(np.float32), float(z['most']); px = col.shape[0]
    for a, b in (('EMIT', 'SKIN'), ('NORMAL', 'LEAN')):               # (only what's fresh from beast2.py, never its own output)
        f, was = f'{T}{name}_{a}.png', f'{T}{name}_{b}.txt'
        if not os.path.exists(was) or open(was).read() != str(os.path.getmtime(f)): shutil.copy2(f, f'{T}{name}_{b}.png')
    old = (np.asarray(Image.open(f'{T}{name}_SKIN.png').convert('RGB').resize((px, px), Image.LANCZOS)).astype(np.float32) / 255) ** 2.2; on = z['lies'] > 0; on &= binary_erosion(on) | ~binary_dilation(binary_erosion(on), iterations=2)      # (a piece's outermost dots are half outside it; the smallest keep theirs)
    if 'calm' in G: l = old.mean(-1); dim = on & (l < G['calm'][1]); g_ = np.exp(soft(np.log(np.maximum(l, 1e-4)), dim, 90)); t_ = np.clip(2 - 2 * l / G['calm'][1], 0, 1) * G['calm'][0]; tint = np.stack([soft(old[..., i], dim, 90) for i in range(3)], -1); tint /= np.maximum(tint.mean(-1, keepdims=True), 1e-5); new = tint * (l ** (1 - t_) * g_ ** t_)[..., None]; old = np.where(dim[..., None], old * (1 - t_[..., None]) + new * t_[..., None], old)      # (a black coat isn't blotched: how far its paint is brought to one shade, and up to how light)
    k = (col[..., 3] > 0.35) & on; a = np.clip(col[..., 3], 0, 1); c = col[..., :3] / np.maximum(a, 0.35)[..., None]; h = top[..., 0] / np.maximum(np.clip(top[..., 1], 0, 1), 0.35)
    # As light and as coloured, taken together, as it was painted: the hairs only part it.
    even = soft(old, k, G.get('even', 14)) / np.maximum(soft(c, k, G.get('even', 14)), 1e-3); c = c * np.clip(even, 0.4, 2.5)
    # Deep between the locks it's dark.
    near, wide = soft(h, k, 2.5), soft(h, k, 9); std = np.sqrt(soft((h - wide) ** 2, k, 20)) + 0.02; deep = np.clip((near - wide) / std, -2, 2); fine = np.clip((h - near) / std, -2, 2); c = c * np.exp(G.get('deep', 0.16) * deep + G.get('fine', 0.1) * fine)[..., None]
    m = k.astype(np.float32); m = np.clip(soft(m, on, 1.2) * 1.6 - 0.6, 0, 1) * k; out = old * (1 - m[..., None]) + c * m[..., None]
    out = past(out, on); Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(f'{T}{name}_EMIT.png')
    # How high it stands, against how deep the coat is about there.
    full = soft(h, k, 18) + 1.5 * np.sqrt(soft((h - soft(h, k, 18)) ** 2, k, 18)) + 1e-3; rel = np.clip(h / full, 0, 1) * m; rel = past(rel, on); Image.fromarray((rel * 255 + 0.5).astype(np.uint8)).save(f'{T}{name}_HAIR.png')
    # And how the locks lean, on top of how the muscles do.
    g = gaussian_filter(past(np.where(k, h, 0), on), 1.1) * most * G['dots'] * 1000 * G.get('lean', 1.0); gy, gx = np.gradient(g); w = gaussian_filter(m, 1.5)[..., None]; ln = np.asarray(Image.open(f'{T}{name}_LEAN.png').convert('RGB').resize((px, px), Image.LANCZOS)).astype(np.float32) / 127.5 - 1; d = np.stack([-gx, gy, gx * 0], -1); d = d * np.minimum(1, G.get('steep', 0.8) / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-6)); q = ln + d * w; q /= np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-6); q = past(q, on); Image.fromarray(np.clip(q * 127.5 + 127.5, 0, 255).astype(np.uint8)).save(f'{T}{name}_NORMAL.png')
    for a, b in (('EMIT', 'SKIN'), ('NORMAL', 'LEAN')): open(f'{T}{name}_{b}.txt', 'w').write(str(os.path.getmtime(f'{T}{name}_{a}.png')))
if __name__ == '__main__':
    for n in sys.argv[1:]:
        try: from groom_forms import groom_of; G = groom_of(n)
        except KeyError: from plume_forms import plumage_of; G = plumage_of(n)
        finish(n, G)
