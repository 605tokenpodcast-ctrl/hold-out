# The survivor, the animals, the trees, the undergrowth and the camp, built in Blender

Scripts, no window needed: `pip install bpy scipy scikit-image pillow` (5.3, Python 3.13) brings Blender itself. `all.sh` makes everything and then the
game's own files; run it from anywhere.

| Step | What it does |
| --- | --- |
| `spruces.py` | the four spruces (`spruce.bin` to `spruce4.bin`): a narrow spire, a full one from the open, an old one bare below, a thin ragged one. Each bough is a top with curtains on edge under it, so it shows from where you stand; the picture they're cut from is `../spruces.py`'s. `python spruces.py <folder>`, then `node ../models.mjs <folder> spruce spruce2 spruce3 spruce4` |
| `withered.py` | dead bracken and four kinds of dry grass, laid together from scans of real fronds, blades and seed heads: six of the squares of `flora.py`'s picture. No Blender needed |
| `flora.py` | the birch's sprays in leaf, thin and bare, the twig-ends of a dwarf birch in leaf, with its last leaves and bare, a whole one for far off, bulrushes and moss, modelled leaf by leaf and photographed for cards, sixteen to a picture with `withered.py`'s |
| `flora2.py` | what stands on that picture: two birches (one forked), their limbs, twigs and sprays, dwarf birch big and low built of its twig-ends, tufts, the rest of the undergrowth, and a young spruce on the spruce's needles |
| `heath.py` | the low carpet of the forest floor and of open ground: reindeer lichen forked thread by thread, bearberry and blueberry turned red, feather moss, crowberry, and a fern's frond, eight squares (`heath.webp`). No shapes come from it: `cushion()` and `ferns()` in `../../src/flora.ts` bend the pictures into mats, heads of moss and arching fronds |
| `rocks.py` | boulders and loose stones from Poly Haven's scans (`python rocks.py <folder with m/ in it>`; which ones: `../CREDITS.md`): stood up, sunk, given moss where it would gather, cut down, and their own light and dark, relief and moss baked on to one picture that only the game's stone reads (`rockMat` in `../../src/scans.ts`) |
| `wild_forms.py`, `wild.py` | a moss cushion, mushrooms, a dead tree and a felled one's stump, sculpted and baked on to one picture |
| `anatomy.py` | what every animal's trunk, neck and limbs are made from: a `Loft` runs smoothly through rows of (x, y, z, side, fore, aft), so a thigh is one form from hip to stifle. Two lofts melt together with `union`/`smin`: too small a softness where the shank leaves the thigh shows as a ring. Shoulder, elbow, hip, stifle and hock stand where a skeleton has them (proportions compared with photographs and, for the dog family, with the open dog skeleton in dm_control, Apache 2.0; nothing of it is in here), and those are the joints in `../beasts.py`: move one and the other has to follow |
| `moose_form.py`, `moose1.py` | the moose's solids and a dense sculpt of them, painted |
| `moose2.py` | the light moose: cut down, unwrapped, the sculpt baked on to it, hung on the game's joints, and its coat laid in locks |
| `beast_forms.py` (the deer and the wolf in `deer_form.py`, `wolf_form.py`), `beast1.py`, `beast2.py` | the bear, the deer and the wolf the same way, one name at a time: `python beast1.py wolf; python beast2.py wolf`, then `pictures.py <tex> <glb> wolf` and `../models.mjs <glb> wolf`. A form's `loose` says how much of the skin beside a leg is the body's own and stays behind as the leg goes (the hare's: a leap dragged its belly out in a sheet) |
| `camp_forms.py`, `camp1.py`, `camp2.py` | what lies about a camp (its fire's ring and coals and its snow shelter have been made anew since, and aren't packed: `camp/5_firebed.py`, `boughs/4_snowheap.py`): bedding (the blanket falls as real cloth), food hung up, a hide, laid stone and the snow shelter, all on one picture but the snow. The hearth and chimney are round river stones (`Cobbles`), as in the old cabins at Lake Clark. A shape too fine to cut down by machine has its light mesh built by hand (`BYHAND`: the snowshoe). Resculpt one with `camp1.py <name>`, let that finish, then run `camp2.py` |
| `thatch.py` | spruce boughs, modelled needle by needle, laid on a roof like shingles and photographed as one skin that tiles (`thatch.webp`, `thatch_n.webp`) and a fringe for its edges (`eaves.webp`) |
| `small_forms.py` | the fox, the hare and the otter, the same way as the bear |
| `kill_forms.py` | what's left of a moose or a deer, cut into (`moosecut`, `deercut`) and nearly gone (`moosebare`, `deerbare`): the animal's own solid opened on the side that lies uppermost, with its ribs, spine and leg bones; same scripts, but baked already lying down, with no joints left in it |
| `lay.py` | how a moose and a deer lie once they're down, every leg on the ground: worked out from their sculpts and kept in `../../src/art/lie.json`. Run it after `moose1.py` and `beast1.py deer`, and before the kills |
| `forms.py` | finds an animal's form by its name, for `beast1.py` and `beast2.py` |
| `feather.py` | draws eight kinds of feather, for the birds' cards |
| `bird_forms.py`, `bird2.py` | the owl, the grouse, the jay, the loon, the raven and the eagle (`eagle_form.py`; these two as they fly, with no folded wings): `beast1.py` sculpts them, then `bird2.py` lays them with feathers one by one, bakes those into the skin's picture too (so it looks feathered from any distance), and makes a folded wing, an open wing and a tail |
| `groom_forms.py`, `groom.py`, `groom_bake.py` | combs a real coat over the light animal, hair by hair (some 400,000, gathered in locks), and bakes it into its pictures, with a third one of how high the coat stands at each place (`<name>_h.webp`), which `../../src/fur.ts` cuts its layers of fur out with. Run it after `beast2.py` or `moose2.py`, for the four kills too (what's left of their hide, combed as it was while the animal stood), one at a time (it takes 6 GB and a minute or two). `python groom_bake.py <name>` does only its last step again, for what's lighter or darker |
| `plume_forms.py`, `plume.py` | the same for the birds, barb by barb, after `bird2.py`. Not the loon, whose clean checks are better as they were, nor the raven, which came out grey and smooth, nor the eagle, never seen from nearer than fifteen metres |
| `pelt.py` | a swatch of fur that tiles, for the fur side of every skin in `../../src/hides3d.ts` (their bare side is drawn by `../hide.py`) |
| `groom_read.py` | reads a packed model back, to see whether its shape is still the same |
| `cloth.py` | hangs the coat and the trousers on the body as real cloth, for the folds |
| `man_form.py`, `man1.py` | everything else the survivor wears, and the face, as dense sculpts, painted |
| `man2.py` | the light survivor, baked and hung on the joints, with beard, hair and fur in locks |
| `pictures.py`, `../models.mjs` | the game's pictures and packed shapes (`src/art/`) |

`common.py`, `sculpt.py`, `skin.py` and `tuft.py` are shared. The joints come from `../figure.py` and `../beasts.py`, so if those move,
make these again. The deer's and the grouse's bodies must stay where `BUILD` in `../../../src/sim/hunting.ts` has it, since hunts aim at its heart. `man2.py`, `moose2.py`, `beast2.py` and `bird2.py` also leave a `.blend` to open in Blender.

The survivor in the game now is a later one, made on the desktop PC from the `.blend` that `man2.py` leaves: `survivor/` holds its scripts, run in the order of their numbers
(`MESHES` = the folder with MakeHuman's files). It has MakeHuman's face, skin and expressions, clothes folded by a cloth simulation, and the same joints, parts and shapes as before.
`8_medic.py` makes the medic's helmet, goggles and chin strap (`medic.bin`, `medic.webp`), packed by `../models.mjs <folder> medic`.
`../face.py` takes its pictures and tables out of the file they give, then `../models.mjs <folder> survivor` packs it; `all.sh` alone would bring the old one back, and the tests would say so.
After every `../models.mjs <folder> survivor`, run `python ../bulk.py`: it pads the clothes to a winter's thickness and draws the hat in to the head, on the packed file (it marks the file, and won't do it twice).
Then put `face.webp` and `face_n.webp` back as `../face.py` made them and run `python ../scanface.py <folder with the scan>`: it lays a real head scan's skin and shape on the face (it marks the file too), and makes `face_shaven.webp`, the medics' face.
Last, `python ../fitted.py`: it pulls the hat down over the tops of the ears and lays the buckles on their straps (marked too).
After that, `gloves.py` (run where node finds `meshoptimizer`; needs Blender): gloves sculpted with the fingers spread, in the old ones' place, and the sleeves drawn in under their cuffs (marked `gloved`). The game bends the fingers (`src/fingers.ts`, same joints in both).
The soles: `python survivor/sole.py` (10 s; needs `shapely` and node's `meshoptimizer`; `--clay` shows one in clay), any time after the gloves (marked `soled`): welt, heel, arch, and a tread cut as your prints in the snow show it. The lugs are in the nearest list of triangles only. One sole is made and mirrored, on one piece of the picture.
Then `python ../settled.py`: by measuring, the hat's brim clear of the forehead, the belt and webbing on the coat, the pack against the back, the laces on the boots, the teeth behind the lips, and shoulders that slope and bend without a ball (marked `settled`). It also evens out which joint the coat goes with under the arm (`PIT`), so its side rises with the arm and isn't torn from it.
Then `python survivor/straps.py`: the pack's harness, swept along the coat as it stands by then (marked `strapped`; the hip belt goes with the hips as one stiff thing, `BELT`). After any change to weights, each corner's must add up to 255 exactly: one short, and the coat's shade falls in slits.

Then the pack (marked `packed`): `python survivor/pack_cloth.py pack.npz` (80 s; `--look` shows it in clay) cuts the bag, lid, pockets and flaps a little too long for what's in them and lets Blender's cloth settle them over it; `python survivor/pack.py pack.npz` (35 s) cuts that down to few triangles, lays the leather straps and buckles on it, and paints it on the flat cloth: every corner keeps its place on the flat, so the relief is read straight off the fine shape, with no rays cast. It also lays the whole of survivor.webp out afresh, moving what's there by whole dots and quarter turns only. Traps: cloth starts outside what it falls on, or it snags (each piece has its own filling, drawn in from where it sits, not the piece under it); a thing to fall on must face out (the order of its corners), or cloth goes through; the lists of triangles for farther off cut across the notches of a piece in the picture, so what's in those notches must move with it; and the back of the bag has to lie flat, or it comes out through the coat. `art/beard.py` still goes last if the face changed. What's been carried for weeks is no box: `sag` in `pack.py` draws the bottom in, fills it out low down, lets its corners hang and sets the lid askew, on all its pieces at once.

The creases at elbows and knees: `python survivor/limb_cloth.py <sleeve|leg> <degrees> <dir>/<name>.npz` four times (40 s each, together), then `python survivor/creases.py <dir>`; both say how at the top. Traps: what the cloth falls on must face out; bent far with both ends held, cloth is dragged through the limb, so the far end is left free to ride up; stiff enough (`bend` in the hundreds), or it crumples as small as the mesh is fine; past 75 degrees it tangles in the bend, and the far half of the picture stands for all of that.
Then `python ../ruff.py`: it grows the fur round the hood and the bobble on the hat, lock by lock, in `survivor.bin` itself. Like the beard it lays a few wide locks for far off and for slow machines alone, because a fifth of the thin ones left holes.
Last of all, whatever was changed in `survivor.bin`, `python ../beard.py`: it grows the beard, the moustache and the hair lock by lock on the face as it is then, in all its expressions, and draws `beard.webp`. It may be run as often as you like.
If the clothes' picture changes, measure again how light each part is on it (`own` in `MADE`, `../../src/figure.ts`).

The bow, the slingshot, the arrow and your gloves (`bow.bin`, `bow.webp`, `bow_n.webp`, drawn by `../../src/bow.ts`) were made the same way on the desktop PC; `bow-hands.blend` and
`bow-hands-game.zip` in the project's files hold them. `../models.mjs <folder with bow.glb> bow` packs them. The gloves already have their turn in their shape, and each limb bends by its `draw` shape.

The plane, the helicopter and the boat (`rides.bin`, drawn by `../../src/rides.ts`) are made by `rides/`, with no picture at all: their paint, letters and shade are in the corners' own colours. `hull.py` is the library (bodies drawn through cross sections, windows and doors cut exactly, thickness at each edge, boards with eased edges, tubes, letters laid on the finished skin); `1_plane.py`, `2_heli.py` and `3_boat.py` have the real machines' measures (a Cessna 185, a Bell 206, a 5.5 m skiff), then `4_pack.py` thins them, lays the letters on and works out the shade, and `../models.mjs rides rides` packs `rides.glb`. Add `--look` to one of the three for pictures of it.

Food put by and the boughs at a snare (`larder.bin`, asked for by `gear()` in `../../src/gear.ts`) are made by `larder/1_larder.py` with the rides' `hull.py`: canvas bags gathered in by a cord, split salmon scored across so they dry, strips of meat over a pole, slices of fresh meat over a cord. No picture of their own. The fish lie on the camp picture's flesh and skin (`IMG`), all else on one plain spot of it (`texel.txt`, its place and colour) with its colours in its corners, and the boughs on the trees' picture. What they're tinted with goes to `gear(name, tint)`. Then `../models.mjs <folder with larder.glb> larder`.

The cabin's fireplace and chimney (`hearth` and `chimney` in `camp.bin`) are made by `stack/`, some 350 stones each a solid of its own. `1_picture.py` lays eight rock photographs (Poly Haven, fetched into `th/` as `<name>.jpg` and `<name>_n.jpg`) on the camp picture, evened out so that a stone looks like what it is tinted with. `2_stack.py` packs stones by size over walls that turn their corners, beds them in clay, adds the slab over the fire and the cap stones round an open flue, thins the stones and works out the shade. Then `../models.mjs <folder with stack.glb> stack`, and `3_into_camp.mjs ../../../src/art/stack.bin ../../../src/art/camp.bin` puts both in the camp's file (and `stack.bin` is thrown away). Soot darkens what the stones are (`soot.ts`), so a clean one must keep its own colours in its corners.

The cabin logs' picture (`hewn.webp`, `hewn_n.webp`) is made by `hewn/1_picture.py`, without Blender, from two photographs of log walls: each log is cut out, laid out flat from seam to seam and freed of its moss, and the flats, inner bark, knots and checks are drawn over it.

The tools, the bow in its parts, the quiver, the pot, the pan, the mug and the cord round two poles that cross (`tools.bin`, `tools.webp`, `tools_n.webp`, drawn by `../../src/gear.ts`) come from `tools/`, by script, with the hard-surface library of `rides/hull.py`. The axe is a scan (Poly Haven's `wooden_axe_02`) bent to our measures; the rest is built on strips of photographs, laid out in `tools/places.json`. In order: `0_axe.py` reads the scan into `axe0.npz`, `1_picture.py <src/art>` writes the two pictures, `2_tools.py` writes `tools.glb`, and `../models.mjs <folder with tools.glb> tools` packs it. A grey that isn't steel has to be tinted a little brown, or the shader shines it like metal (`STEEL` in `kit.ts`): soot, cast iron and thread all are. The bow's limbs lean by `BENT` in `gear.ts`, so that its string runs straight past the grip; if their length or curve changes, work that out again.
The relief of the logs (`timber_n.webp`, which goes over `timber.webp`) came from `cabin-tools.blend`; `cabin-tools-game.zip` in the project's files holds it. `timber_n` is loaded the right way up like `timber`, so it doesn't go through `relief()`.

The toboggan and its load (`sled.bin`, `sled.webp`, `sled_n.webp`, drawn by `../../src/sled3d.ts`, whose measures it has) come from `sled/1_sled.py`; `winter-game.zip` in the project's files holds the models.
`../models.mjs <folder with sled.glb> sled` packs them.

What's set in the ice (`fishing.bin`, `fishing.webp`, `fishing_n.webp`, drawn by `../../src/camp.ts` through `gear.ts`) comes from `ice/2_ice.py`: the chopped hole, open and skinned over, the tip-up, and the gill net in open water and under the ice. `ice-game.zip` in the project's files holds the models, there called `ice.*`.
They aren't called that here because `../../src/art/ice.webp` is the lake's own picture. `../models.mjs <folder with fishing.glb> fishing` packs them.

What's put up about camp (`stores.bin`, drawn by `../../src/camp.ts` through `gear.ts`) comes from `camp/3_camp.py`: the meat rack, the food cache and the snare, on the game's own bark, with their cord and flag cloth on the ice fishing set's picture, so they need that too. `camp/4_cairn.py`, run first, lays three cairns from the game's scanned stones: which stone lies where goes in `../../src/art/cairns.json`, and the snow on their ledges in `stores.bin`.
`camp/5_firebed.py` lays a campfire's ring from the same scanned stones, each touching the next, and works out how much firelight and sky they keep off the ground round them (`../../src/art/firering.json`); its coals, burnt logs and ash go in `roofs.bin`, so run it before `boughs/5_roofs.py`.
They want `ART` set to `3d/src/art`, and write to `camp/game` and `camp/work`. `camp-game.zip` in the project's files holds the models. `../models.mjs <folder with stores.glb> stores` packs them.

The loose boughs on the A-frame's roof, the debris hut with its sticks, boughs, dead grass and leaves (`debrispokes`, `debrisbrush` and `debrisproud` stand out of it, and go when a tarp's hauled over), the bough bed, and the snow shelter's heap (made by `boughs/4_snowheap.py`, which the next one runs the first time) (`roofs.bin`, drawn by `../../src/camp.ts` through `laid()` in `gear.ts`) come from `boughs/5_roofs.py`; the three fallen trees and the dead one still standing, near and far (`fallen.bin`, drawn by `../../src/logs.ts`), from `boughs/6_fallen.py`. The standing one's colours aren't colours: they say how light it is and how bare of bark (`STANDING` in `../../src/plants.ts`), and the lichened twigs in it are cut from the spruces' own picture.
Neither has a picture of its own: the boughs are on the trees' `needles.webp`, the bracken on the plants', the wood on `timber.webp` and `bark.webp`. `boughs/check_roofs.py` holds the shapes against the ones the eye keeps out of (`../../src/eye.ts`). The scripts share `ice/props.py`.
The earth in the torn tree's roots is the one part whose picture goes round more than once; the game tells it by that and draws it as soil, and the side of it that was the forest's floor (greener than it's red) as litter and moss. `boughs-and-fallen-trees.zip` in the project's files holds the models. `../models.mjs <folder with roofs.glb and fallen.glb> roofs fallen` packs them.

Firewood (`wood.bin`, drawn by `../../src/firewood.ts`) comes from `wood/7_wood.py`: seven round and split pieces, the block with its chips and a heap of kindling, on the game's `timber.webp`; and how eighteen pieces lie on each other, `woodpile.json`, which goes in `../../src/art/` as it is. `../models.mjs <folder with wood.glb> wood` packs the pieces.

The rest of what's held in the hand (`handtools.bin`: the ice chisel, the rod with its reel and line, the poker, the stick you carve and the radio) was shaped by `handtools/8_tools.py` on the tools' picture as it was before January 2027, and moved over to the new one by `tools/3_held.py <that handtools.bin> <src/art/handtools.bin>` (the old file is in git, at e789f99). `../models.mjs <folder with handtools.glb> handtools` packs them.
Both scripts want the folders `game` and `work` beside them, and share `ice/props.py`.

A felled birch's own stump (`birchstump.bin`, drawn by `../../src/plants.ts` through `birchStump()` in `flora.ts`) comes from `stump/9_stump.py`: white bark on the plants' picture, curling at the cut, and the cut face of the old stump (`stump_old.json`) on its own.
Keep the curls clear of the birch picture's black scars, which look like square holes in them. `../models.mjs <folder with birchstump.glb> birchstump` packs it.

The cabin's front (`cabinfront.bin`, drawn by `../../src/camp.ts` through `front()` in `gear.ts`) comes from `cabinfront/10_cabinfront.py`, on the game's `timber.webp`: the door in its own space with its hinge at 0, the frame and sill, the window and shutters, and what daylight shows of the room through the open door.
How dark it is in there is in its colours, and the game tells by that where no snow or frost gets to (`OUT` in `camp.ts`). `../models.mjs <folder with cabinfront.glb> cabinfront` packs it.

The lake's ice comes from `lakeice/11_lakeice.py`: `python 11_lakeice.py` draws `ice.webp`, whose red is a soft ridge along each crack that the game cuts a sharp line from (`cutAt` in `../../src/land.ts`), so it stays lossless and goes with that code;
`python 11_lakeice.py slabs` (or in Blender) makes the three broken plates that stand along the pressure ridges, which `../models.mjs <folder with iceslabs.glb> iceslabs` packs (`iceslabs.bin`).

The beavers' lodge (`lodge.bin`, drawn by `../../src/lodge.ts`) comes from `lodge/12_lodge.py`: a heap of mud, five gnawed sticks one unit thick and long, and how 420 of them lie on it, `lodge.json`, which goes in `../../src/art/` as it is.
The snow on it in winter is the heap again, a little bigger, made in the game. `../models.mjs <folder with lodgesticks.glb, called lodge.glb there> lodge` packs it.

The mushrooms near by (`shrooms.bin`, joined to the farther shapes by `mushrooms()` in `../../src/flora.ts`) come from `shrooms/13_shrooms.py`: the sculpted ones out of `wild.bin`, with every edge that turns a corner rounded. Make them again whenever `wild.bin` is. `../models.mjs <folder with shrooms.glb> shrooms` packs them.

`tarp/15_folds.py <tarp.json as hung> <tarp.json>` takes the even ripples out of the lean-to's tarp as the cloth left it, and pulls a few long folds from where it's tied; over its ridge pole and at its foot it stays as it hung (`../../tests/drape.check.ts`).

The snow along the three fallen trees (`logsnow.bin`, drawn by `capped` in `../../src/rocks.ts` with the ground's own material) comes from `logsnow/15_logsnow.py`, which lays it on the trees that `boughs/6_fallen.py` left in its `work/fallen.json`: copy that to `logsnow/work/` first, and make the snow again whenever the trees are.
`../models.mjs <folder with logsnow.glb> logsnow` packs it.

The lean-to's tarp is a cloth hung by Blender over the lean-to's own poles and held by stones: `tarp/14_tarp.py` makes `tarp.json`, which goes in `../../src/art/` as it is. It comes out a few millimetres different on another computer. What the cloth is made of (hem, weld, eyelets, folds, and the snow on it) is drawn by `../../src/cloth.ts`, for the tarp over an A-frame or a debris hut too.
If `BODY.leanto` in `../../src/eye.ts` changes, give the script the new half, near and far (`BODY=1.4,0.2,2.3`).

The birch leaves and the lingonberry on the forest floor (`floor.webp`; `fallenLeaves` and `lingonberry` in `../../src/flora.ts` lay them out) come from `floor/`: `16_leaves.py` draws eight leaves from numbers alone, `17_lingon.py` models four sprigs leaf by leaf and photographs them, and `18_floorpic.py` puts them on one picture.

The fireweed gone to seed (`fireweed.webp`; `fireweed` in `../../src/flora.ts` stands it up) comes from `fireweed/`: `19_fireweed.py` models four stalks leaf by leaf and photographs them, and `20_fireweedpic.py` puts them on one picture.

The winter ptarmigan has no model: it's the grouse's, reshaped and painted as it's drawn (`WINTER` and `pale` in `../../src/fur.ts`). If the grouse is modelled again, look at it too.

The fire's film, `flame.webp`, is from Blender's gas solver: `../fire/logfire.py -- 112 60 5 1.2 0.9 .10`, then `../fire/logfilm.py work/fire/film112_5_1.2_0.9.npy flame.webp 0.28 1.10 24 0.125`. The one before it came from `../fire/gas.py` and `../fire/film.py`, without Blender.

Nor are the spruce's needles: `../boughs.py` (roofs, beds, young spruce) and `../spruces.py` (grown ones) lay boughs from photographs of real twigs, and the snow on them, twig by twig: how light it is and how deep, so it can build up in the game.

Nor is the ground: `../ground.py` lays the forest floor, the moss and the meadow from photographs and scans, `../prints.py` presses the prints in the snow, and `../sky.py snow` makes the snow's crust. `../shore.py` adds the height of the shore's gravel.

Relief pictures (`_n`) have green leaning up the picture; use them through `relief()` in `../../src/models.ts`, or bumps are lit from below.

The animals were set against photographs of the real ones, most from the US National Park Service (to look at only: nothing of them is in the game). Judge colours in the game itself,
by day in snow and in autumn shade: a studio's light misleads. How one stands is `SET` and `STANCE` in `../../src/beasts.ts`, on top of its joints here, and `SHADED` and `skied` in
`../../src/fur.ts` keep grey coats from going blue in the shade and black ones from going flat.
