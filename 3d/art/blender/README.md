# The survivor, the moose and the spruce, built in Blender

Scripts, no window needed: `pip install bpy` (5.3, Python 3.13) brings Blender itself. `all.sh` makes everything and then the
game's own files; run it from anywhere.

| Step | What it does |
| --- | --- |
| `tree.py` | models spruce boughs needle by needle and photographs them, colour and relief, for the boughs' cards |
| `tree2.py` | the spruce: a trunk with roots and dead twigs, boughs of cards that sag, and its simpler versions |
| `moose_form.py`, `moose1.py` | the moose's solids and a dense sculpt of them, painted |
| `moose2.py` | the light moose: cut down, unwrapped, the sculpt baked on to it, hung on the game's joints, and its coat laid in locks |
| `cloth.py` | hangs the coat and the trousers on the body as real cloth, for the folds |
| `man_form.py`, `man1.py` | everything else the survivor wears, and the face, as dense sculpts, painted |
| `man2.py` | the light survivor, baked and hung on the joints, with beard, hair and fur in locks |
| `pictures.py`, `../models.mjs` | the game's pictures and packed shapes (`src/art/`) |

`common.py`, `sculpt.py`, `skin.py` and `tuft.py` are shared. The joints come from `../figure.py` and `../beasts.py`, so if those move,
make these again. `man2.py`, `moose2.py` and `tree2.py` also leave a `.blend` to open in Blender.
