import bpy, sys; bpy.ops.wm.open_mainfile(filepath=sys.argv[-1])
for n in ('hair_beard','man'):
    for q in bpy.data.materials[n].node_tree.nodes:
        if q.type == 'TEX_IMAGE' and q.image: i = q.image; print('IMG', n, i.name, i.size[:]); i = i.copy(); i.scale(1024, max(1, int(1024 * i.size[1] / i.size[0]))); i.filepath_raw = sys.argv[-1].rsplit('\\', 1)[0] + f'\\t_{n}_{q.image.name[:8]}.png'; i.file_format = 'PNG'; i.save()
