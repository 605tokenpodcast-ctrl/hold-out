# Where the photos, scans and recordings come from

## Photos and scans

All from [Poly Haven](https://polyhaven.com), all [CC0](https://polyhaven.com/license): free for any use, no credit
required. Taken December 2026 at 1k size (the grass, ferns, moss, boot prints and field of snow at 2k).

| In the game (`src/art/`) | Made from | By |
| --- | --- | --- |
| `stone.webp` the crust of lichen on bedrock and stones | [mossy_rock](https://polyhaven.com/a/mossy_rock) | `bake.py` |
| `bedrock.webp`, `bedrock.ts` how open rock lies: slabs, joints, ledges and the growth between them | [aerial_rocks_02](https://polyhaven.com/a/aerial_rocks_02) | `bake.py` |
| `gravel.webp` shore | [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles), and [low_tide_rocks](https://polyhaven.com/a/low_tide_rocks) for the finer gravel between | `bake.py`; its height, in `lumps.webp`: `shore.py` |
| `bark.webp` spruce trunks | [pine_bark](https://polyhaven.com/a/pine_bark), with lichen of our own | `bake.py` |
| `timber.webp` everything built of wood: bark, peeled wood, sawn ends | [pine_bark](https://polyhaven.com/a/pine_bark), [rough_wood](https://polyhaven.com/a/rough_wood) (the rings are its grain, bent round) | `bake.py` |
| `birch.webp` birch bark, its marks laid out in code | [sakura_bark](https://polyhaven.com/a/sakura_bark) for the grain across it, [japanese_sycamore](https://polyhaven.com/a/japanese_sycamore) for its clouds, [pine_bark](https://polyhaven.com/a/pine_bark) for the black eyes | `birch.py` |
| `needles.webp`, `needles_n.webp` spruce boughs, and `needles_s.webp` the snow on them | twigs of [fir_tree_01](https://polyhaven.com/a/fir_tree_01), laid along branches of our own | `boughs.py` |
| `spruces.webp`, `spruces_n.webp` the grown spruces' boughs from above and from the side, and `spruces_s.webp` the snow on them | the same twigs, laid along other branches of our own | `spruces.py` |
| `bough.webp` the same for a run that starts before those are in | [fir_sapling_medium](https://polyhaven.com/a/fir_sapling_medium) | `sprays.js`, then `bake.py` |
| `leaves.webp` birch and bush leaves | [shrub_03](https://polyhaven.com/a/shrub_03) | `bake.py` |
| `litter.webp` forest floor | [forest_leaves_04](https://polyhaven.com/a/forest_leaves_04), [forrest_ground_03](https://polyhaven.com/a/forrest_ground_03) for its needles; the cones, twigs and loose leaves on top are our own | `ground.py` |
| `moss.webp` | sprigs of [moss_01](https://polyhaven.com/a/moss_01), laid by the thousand | `ground.py` |
| `turf.webp` meadow | [withered_grass](https://polyhaven.com/a/withered_grass) under grass of our own | `ground.py` |
| `lumps.webp` how high those three stand | the same | `ground.py` |
| the bracken and the tufts of grass in `flora.webp` | [fern_02](https://polyhaven.com/a/fern_02), [grass_medium_01](https://polyhaven.com/a/grass_medium_01), [grass_medium_02](https://polyhaven.com/a/grass_medium_02) | `blender/withered.py` |
| your boots' prints in `prints.webp` (the animals' are our own) | [moon_footprints_02](https://polyhaven.com/a/moon_footprints_02) | `prints.py` |
| `snow.webp` the crust the wind carves | [snow_field_aerial](https://polyhaven.com/a/snow_field_aerial) | `sky.py` |
| `fern.webp` | [fern_02](https://polyhaven.com/a/fern_02) | `bake.py` |
| `grass.webp` | [grass_medium_01](https://polyhaven.com/a/grass_medium_01), dry colours | `bake.py` |
| `rocks.bin`, `rocks.webp` boulders and loose stones; the cushions of moss on them are our own | [namaqualand_boulder_03](https://polyhaven.com/a/namaqualand_boulder_03), [namaqualand_boulder_04](https://polyhaven.com/a/namaqualand_boulder_04), [namaqualand_boulder_05](https://polyhaven.com/a/namaqualand_boulder_05), [namaqualand_boulders_01](https://polyhaven.com/a/namaqualand_boulders_01), [namaqualand_rocks_01](https://polyhaven.com/a/namaqualand_rocks_01), [namaqualand_stones_01](https://polyhaven.com/a/namaqualand_stones_01), [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01), [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02) (the whole of each, in `m/`) | `blender/rocks.py`, then `blender/pictures.py` and `models.mjs` |
| the stones and the clay of the cabin's hearth and chimney, in `camp.webp` and `camp_n.webp` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry), [rock_08](https://polyhaven.com/a/rock_08), [rock_04](https://polyhaven.com/a/rock_04), [rock_3](https://polyhaven.com/a/rock_3), [rock_surface](https://polyhaven.com/a/rock_surface), [rock_face_03](https://polyhaven.com/a/rock_face_03), [tiger_rock](https://polyhaven.com/a/tiger_rock), [rock_05](https://polyhaven.com/a/rock_05) | `blender/stack/1_picture.py` |
| `fabric.webp` cloth, knit and leather on people | [caban](https://polyhaven.com/a/caban), [rough_linen](https://polyhaven.com/a/rough_linen), [waffle_pique_cotton](https://polyhaven.com/a/waffle_pique_cotton), [brown_leather](https://polyhaven.com/a/brown_leather) (in `fab/`) | `bake.py` |
| the axe, hatchet and knife in `figure.bin` | [wooden_axe](https://polyhaven.com/a/wooden_axe), [hatchet](https://polyhaven.com/a/hatchet), [fish_knife](https://polyhaven.com/a/fish_knife) (in `tools/`) | `figure.py` |
| the axe's head and handle in `tools.bin`, `tools.webp` and `tools_n.webp`, and the strips of wood, bark, leather, steel and paint the other tools are covered with | [wooden_axe_02](https://polyhaven.com/a/wooden_axe_02) by Ulan Cabanilla, [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01), [rosewood_veneer1](https://polyhaven.com/a/rosewood_veneer1), [white_maple_veneer](https://polyhaven.com/a/white_maple_veneer), [bark_willow_02](https://polyhaven.com/a/bark_willow_02), [brown_leather](https://polyhaven.com/a/brown_leather), [green_metal_rust](https://polyhaven.com/a/green_metal_rust) | `blender/tools` |
| the logs of the cabin's walls, `hewn.webp` and `hewn_n.webp` | [beam_wall_01](https://polyhaven.com/a/beam_wall_01) and [wooden_rough_planks](https://polyhaven.com/a/wooden_rough_planks) by Rob Tuytel | `blender/hewn/1_picture.py` |
| `scans.bin`, `scans.webp` fallen logs and stumps | [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02), [tree_stump_01](https://polyhaven.com/a/tree_stump_01), [tree_stump_02](https://polyhaven.com/a/tree_stump_02) | `scans.mjs`, `bake.py` |
| `scans.bin`, `scans.webp` dead branches and bark | [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01), [bark_debris_01](https://polyhaven.com/a/bark_debris_01) | `scans.mjs`, `bake.py` |
| `scans.bin`, `scans.webp` pot, bowl, first aid tin | [pot_enamel_01](https://polyhaven.com/a/pot_enamel_01), [wooden_bowl_01](https://polyhaven.com/a/wooden_bowl_01), [medical_box](https://polyhaven.com/a/medical_box) | `scans.mjs`, `bake.py` |

`air.bin`, the colours of a clear sky, is worked out by `air.py` after S. Hillaire's method (2020), from no one's data.
`cloud.webp` and `cirrus.webp`, what the clouds are shaped with, are made from chance alone by `clouds.py`; its head and that of `../src/clouds.ts` name the papers they follow.
The fallen birch leaves, the lingonberry and the fireweed (`floor.webp`, `fireweed.webp`) are our own, drawn and modelled in `blender/floor/` and `blender/fireweed/`.
The frost on the screen when you're cold (`frost.webp`) is grown by `frost.py`, from no one's picture.
So are the flames and the smoke (`flame.webp`, `smoke.webp`): films of gas worked out by our own sums in `fire/`.

The survivor's and the medics' head (`survivor.bin`, `face.webp`, `face_n.webp`, `face_shaven.webp`): its corners and expressions are from
[MakeHuman](http://www.makehumancommunity.org) (its base mesh, targets and skins are CC0), fitted by `blender/survivor/`. Its skin, brows and lips, and half of its
shape, are from "Infinite, 3D Head Scan" by Lee Perry-Smith ([ir-ltd.net](http://www.ir-ltd.net), www.triplegangers.com), under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), changed and laid on by `scanface.py`. **That one must be credited**, wherever the game goes:
it is in `../public/third-party.txt` and in the help. The files are from three.js's examples (`examples/models/gltf/LeePerrySmith`).
The beard, hair, eyes, clothes and gear are our own.

## Walking and running

`gait.json`, how the survivor walks and runs, is worked out by `gait.py` from recordings of real people in the
[CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), free for all uses, by way of the
[Huge FBX Mocap Library](https://archive.org/details/Huge_FBX_Mocap_Library): walks 07_01, 02, 06, 07, 09 and 08_01 to 03,
runs 09_01 to 03, 05 to 08 and 11. `walks.bin`, how they set off, stop, turn and go round bends, is worked out by `walks.py` from the same database: subjects 104 (02, 05, 06, 08 to 10, 19,
20, 22, 28 to 32), 105 (02, 17), 127 (03), 132 (18), 139 (10 to 13) and 141 (03). The data was created with funding from NSF EIA-0196217.

## Work

`moves.json`, how the survivor chops, saws, digs, lifts, crouches, drinks, puts on a coat and sits down, is worked out by `moves.py` from the same
[CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), as converted in
[CMU Ecstasy Motion BVH](https://archive.org/details/cmu-ecstasy-motion-bvh-poser-friendly-2012): recordings 79_01, 62_03, 79_04, 115_06, 77_07, 79_38, 79_23
and 114_16. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Ice, snow and stars

The mountains on the horizon (`range.webp`) are the real ones round Lake Clark, Alaska, a quarter taller than life, worked out by
`mountains.py`. Their shape is from the U.S. Geological Survey's 3D Elevation Program heights (1/3 arc-second, tiles
[n61w155](https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/13/TIFF/current/n61w155/), n61w156, n61w154, n60w156,
n60w155 and n60w154), which are in the public domain: map data courtesy of the U.S. Geological Survey. How light the ground is in fall and
under snow, and where the spruces stand, are from two pictures by the European Union's Sentinel-2 satellites (12 September 2020 and 1 April 2018,
squares 5VLG, 5VLH, 5VMG and 5VMH, by way of the [Sentinel-2 COGs on AWS](https://registry.opendata.aws/sentinel-2-l2a-cogs/)), free for any
use as long as this is said: contains modified Copernicus Sentinel data 2018 and 2020. The finest ribs and gullies are worked out, not measured.

The lake ice (`ice.webp`) and the long drifts in `snow.webp` are our own, drawn by `blender/lakeice/11_lakeice.py` and `sky.py`. `stars.bin` is the
Hipparcos catalogue's naked-eye stars, cut down by `sky.py` from `stars.6.json` in [d3-celestial](https://github.com/ofrohn/d3-celestial)
0.7.35, used under its BSD 3-Clause licence:

> Copyright (c) 2015, Olaf Frohn. All rights reserved.
>
> Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
> following conditions are met:
>
> 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following
>    disclaimer.
> 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following
>    disclaimer in the documentation and/or other materials provided with the distribution.
> 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote
>    products derived from this software without specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
> INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
> DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
> SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
> SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
> WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
> OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

The survivor, moose, bear, deer, wolf, spruce and camp things (`survivor.bin`, `moose.bin`, `bear.bin`, `deer.bin`, `wolf.bin`, `spruce.bin`, `camp.bin` and their pictures, but for what's named above) are our own, built in Blender by
`blender/`. The people (`figure.bin`) and the animals (`beasts.bin`) are our own too, sculpted in code by `figure.py` and `beasts.py`.

## The recordings

These are the ones that come first, with the birds and beasts (`src/art/sounds.bin`). The rest, of the hands, the body, the ground, the
weather and the water (`src/art/foley.bin`), are listed in [CREDITS-foley.md](CREDITS-foley.md); ten of those ask for credit, which
`../public/third-party.txt` gives.

All but the footsteps and the wind here are from the U.S. National Park Service's [sound gallery](https://www.nps.gov/subjects/sound/gallery.htm) ("The files
are in the public domain and may be downloaded") and [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm)
("in the public domain... may be downloaded and used without limitation; however, please credit the National Park Service
where appropriate"). Taken December 2026, cut and levelled by `sounds.mjs` as `sounds.json` says, into `src/art/sounds.bin`.

| Heard in the game | Recording | Credit |
| --- | --- | --- |
| footsteps in snow | [Steps in the snow 3](https://bigsoundbank.com/steps-in-the-snow-3-s3363.html), [CC0](https://bigsoundbank.com/licenses.html), downloaded by hand as `3363.wav` | Joseph Sardin, BigSoundBank.com |
| a light wind in the trees | [5MXX+JW Valdivia, Chili](https://archive.org/details/aporee_58043_66544) (radio aporee, on the Internet Archive), public domain: `LCQAAMBVALDIVIAFORESTPINWINDAIRYBIRDSMSMKHMATRICED.mp3` | henry.yohann |
| the campfire's roar | [yell-YELLMapleFire20160814T08ms.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-fire.htm) | NPS/Jennifer Jerrett |
| the axe | [yell-YELLSplitLogs20160913T002.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-soundscapes.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| the hatchet, a log going on, trees popping in the cold | [yell-YELLChopKindling20160913T0011.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-soundscapes.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| loons | [yell-YELLCOLO20160913T18ms.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-commonloon.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| the pack | [yell-YELLWolves20160111T20ms2.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-wolves.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| a lone wolf | [nri-WolfDENA.mp3](https://www.nps.gov/subjects/sound/sounds-wolf.htm) | NPS |
| yips at a kill (coyotes) | [yell-YELLCoyotes150315.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-coyote.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| fox | [yell-YELLMJ23200837redfox.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-redfox.htm) | NPS/Shan Burson |
| owl | [nri-SpottedOwlYOSE.mp3](https://www.nps.gov/subjects/sound/sounds-spotted-owl.htm) | NPS |
| eagle | [nri-BaldEagleYELL.mp3](https://www.nps.gov/subjects/sound/sounds-bald-eagle.htm) | NPS |
| otter | [99323aab-cdd5-432a-bd33-08e8826b41de.mp3](https://www.nps.gov/subjects/sound/sounds-otter.htm) | NPS/Canyonlands National Park |
| something heavy round camp (a grizzly) | [yell-YELLGrizzlyBearVocalizations20160520Android1.mp3](https://www.nps.gov/yell/learn/photosmultimedia/grizzlysounds.htm) | NPS/Dan Bergum |
| ravens | [yell-RavenBlackSandBasin.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-raven.htm) | NPS/David Restivo |
| geese going south | [yell-YELLCAGE20160914T04ms.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-canadagoose.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| red squirrel | [yell-YELLSGYredsquirrel2004320.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-redsquirrel.htm) | NPS/Shan Burson |
| jays (a Steller's jay) | [nri-StellerJay2.mp3](https://www.nps.gov/subjects/sound/sounds-stellers-jay.htm) | NPS |
| grouse drumming | [yell-RuffedGrouse.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-ruffedgrouse.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| ptarmigan | [nri-PtarmaginDENA.mp3](https://www.nps.gov/subjects/sound/sounds-ptarmigan.htm) | NPS |
| gulls | [588a7add-3839-4eb9-86f1-66cfd867224a.mp3](https://www.nps.gov/subjects/sound/sounds-western-gull.htm) | NPS (no name given) |
| woodpecker (a flicker) | [nri-NorthernFlickerYOSE.mp3](https://www.nps.gov/subjects/sound/sounds-northern-flicker.htm) | NPS |
| songbirds | [nri-HermitThrushYOSE.mp3](https://www.nps.gov/subjects/sound/sounds-hermit-thrush.htm) | NPS |
| songbirds | [yell-YELLSavannahSparrow20150617T22.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-savannahsparrow.htm) | NPS & MSU Acoustic Atlas/Jennifer Jerrett |
| chickadee | [yell-YELLDawnChorus.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-dawnchorus.htm) | NPS/Jennifer Jerrett |
| the lake ice booming | [yell-YellowstoneLakeSings.mp3](https://www.nps.gov/yell/learn/photosmultimedia/sounds-singinglake.htm) | NPS/Jennifer Jerrett |
| rescue boat | [nri-BoatNOCA.mp3](https://www.nps.gov/subjects/sound/sounds-motorboat.htm) | NPS |
| rescue helicopter | [nri-HelicopterYOSE.mp3](https://www.nps.gov/subjects/sound/sounds-helicopter.htm) | NPS |
| floatplane | [nri-PropellerGOGA.mp3](https://www.nps.gov/subjects/sound/sounds-propeller.htm) | NPS |

The few sounds not listed in either are made in code (`../src/ui/sound.ts` and the files `../README.md` names), and so is each of these until it has loaded.

## Music

The music (`../src/art/music.bin`) was written for this game and is made by `music.py`. Its instruments are from the
MuseScore General sound set (Ubuntu package `musescore-general-soundfont`), by S. Christian Collins, Michael Cowgill and
Frank Wen, under the MIT licence, with orchestra strings from Versilian Studios' VSCO 2 Community Edition (CC0). The
licence is in `../public/third-party.txt`.

The scripts here only need running again to change a picture or a sound. The game never fetches anything from these sites.
