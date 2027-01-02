#!/bin/sh
# Makes all the models from nothing, then the game's files. WORK is a scratch folder; tex/bark_Diffuse.jpg and tex/bark_nor_gl.jpg
# (Poly Haven's pine_bark, 1k) must be in it for the .blend of the spruce, and rock_boulder_dry and hessian_230 (_diff.jpg and _disp.jpg, 1k) for the camp;
# and SCANS is a folder with the stones' scans in it as m/<name>/<name>.gltf (which ones: ../CREDITS.md).
# PHOTOS (WORK, unless told) holds what ../CREDITS.md lists for the ground, the bracken, the grass and the spruce's boughs, laid out as ../ground.py and ../boughs.py say.
set -e
cd "$(dirname "$0")"; export WORK="${WORK:-/tmp/hold-out-models}"; SCANS="${SCANS:-$WORK/scans}"
PHOTOS="${PHOTOS:-$WORK}"
python ../boughs.py "$PHOTOS"; python tree2.py
python withered.py "$PHOTOS"; python flora.py; python twigs.py; python flora2.py; python wild.py; python rocks.py "$SCANS"; python ../ground.py "$PHOTOS"
python moose1.py; python moose2.py
python groom.py moose
for a in bear deer wolf fox hare otter; do python beast1.py $a; python beast2.py $a; python groom.py $a; done
python lay.py; for a in moosecut moosebare deercut deerbare; do python beast1.py $a; python beast2.py $a; python groom.py $a; done
python pelt.py; python ../hide.py
python feather.py; for a in owl grouse jay loon raven eagle; do python beast1.py $a; python bird2.py $a; [ $a = loon ] || [ $a = raven ] || [ $a = eagle ] || python plume.py $a; done
python thatch.py; python camp1.py; python camp2.py
python cloth.py coat & python cloth.py trousers & wait
for i in 0 1 2; do python man1.py $i & done; wait
python man2.py bake
python pictures.py "$WORK/tex" "$WORK/glb"
cd ../..; node art/models.mjs "$WORK/glb"; rm -f art/blender/*.blend1
