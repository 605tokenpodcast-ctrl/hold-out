# Where the photos and scans come from

All from [Poly Haven](https://polyhaven.com), all [CC0](https://polyhaven.com/license): free for any use, no credit
required. Taken December 2026 at 1k size (the grass at 2k).

| In the game (`src/art/`) | Made from | By |
| --- | --- | --- |
| `litter.webp` forest floor | [forest_leaves_04](https://polyhaven.com/a/forest_leaves_04) | `bake.py` |
| `turf.webp` meadow | [sparse_grass](https://polyhaven.com/a/sparse_grass) | `bake.py` |
| `stone.webp` bedrock and stones | [mossy_rock](https://polyhaven.com/a/mossy_rock) | `bake.py` |
| `gravel.webp` shore | [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles) | `bake.py` |
| `bark.webp` spruce, logs, cabin walls | [pine_bark](https://polyhaven.com/a/pine_bark) | `bake.py` |
| `bough.webp` spruce boughs | [fir_sapling_medium](https://polyhaven.com/a/fir_sapling_medium) | `sprays.js`, then `bake.py` |
| `leaves.webp` birch and bush leaves | [shrub_03](https://polyhaven.com/a/shrub_03) | `bake.py` |
| `fern.webp` | [fern_02](https://polyhaven.com/a/fern_02) | `bake.py` |
| `grass.webp` | [grass_medium_01](https://polyhaven.com/a/grass_medium_01), dry colours | `bake.py` |
| `rocks.ts` stone shapes | [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01), [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02) | `rocks.mjs` |
| `fabric.webp` cloth, knit and leather on people | [caban](https://polyhaven.com/a/caban), [rough_linen](https://polyhaven.com/a/rough_linen), [waffle_pique_cotton](https://polyhaven.com/a/waffle_pique_cotton), [brown_leather](https://polyhaven.com/a/brown_leather) (in `fab/`) | `bake.py` |
| the axe and hatchet in `figure.bin` | [wooden_axe](https://polyhaven.com/a/wooden_axe), [hatchet](https://polyhaven.com/a/hatchet) (in `tools/`) | `figure.py` |
| `scans.bin`, `scans.webp` fallen logs and stumps | [dead_tree_trunk](https://polyhaven.com/a/dead_tree_trunk), [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02), [tree_stump_01](https://polyhaven.com/a/tree_stump_01), [tree_stump_02](https://polyhaven.com/a/tree_stump_02) | `scans.mjs`, `bake.py` |
| `scans.bin`, `scans.webp` dead branches and bark | [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01), [bark_debris_01](https://polyhaven.com/a/bark_debris_01) | `scans.mjs`, `bake.py` |
| `scans.bin`, `scans.webp` pot, bowl, first aid tin | [pot_enamel_01](https://polyhaven.com/a/pot_enamel_01), [wooden_bowl_01](https://polyhaven.com/a/wooden_bowl_01), [medical_box](https://polyhaven.com/a/medical_box) | `scans.mjs`, `bake.py` |

The people (`figure.bin`) and the animals (`beasts.bin`) are our own, sculpted in code by `figure.py` and `beasts.py`.

The scripts here only need running again to change a picture. The game never fetches anything from Poly Haven.
