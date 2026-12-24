"""Finds the game's own shapes (art/figure.py, art/blender) and the extra Python parts."""
import sys, os, types; HERE = os.path.dirname(os.path.abspath(__file__)); os.environ.setdefault('WORK', HERE + '/work')
sys.path[:0] = [HERE, HERE + '/art/blender', HERE + '/art', HERE + '/../survivor-needs']; sys.path.append(HERE + '/../pylibs'); sys.modules.setdefault('fast_simplification', types.ModuleType('fast_simplification')); W = HERE + '/work/'
if '--' in sys.argv: sys.argv = [sys.argv[0]] + sys.argv[sys.argv.index('--') + 1:]
else: sys.argv = sys.argv[:1]
def gpu():
    import bpy
    if 'cycles' not in bpy.context.preferences.addons: bpy.ops.preferences.addon_enable(module='cycles')
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    bpy.context.scene.cycles.device = 'GPU'
