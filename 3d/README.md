# Hold Out 3D

The same game as Hold Out, played from behind the survivor's shoulder in a 3D forest. It has no rules of its
own: the rules (`../src/sim`), the menus and sounds (`../src/ui`), online play (`../src/net`) and the timing of
visits, sightings and tracks (Phaser-free parts of `../src/game`) are the 2D game's files, imported as they are.
The two games keep separate saves.

    npm ci && npm ci --prefix 3d     # once, from the repository's root
    npm run dev --prefix 3d          # play it locally; add ?local=1 for a practice run with no network
    npm run check --prefix 3d        # types, tests, build
    npm run build --prefix 3d && npm run e2e --prefix 3d    # plays it in headless Chromium, laptop and phone

Each pass of the browser test plays a new practice map and prints which, as `(map loon-cove-15:5)`;
`E2E_MAP=loon-cove-15:5 npm run e2e --prefix 3d` plays that map again.

How it fits together: `vite.config.ts` hands the shared interface this folder's world, saves, opening cards and
engine wherever it asks for the 2D ones (`swapWorld`). `World3D.ts` runs the frame and the controls, `land.ts`
turns the map's tiles and heights into ground and water, `plants.ts`, `camp.ts`, `animals.ts`, `people.ts`,
`rides.ts` and `room.ts` draw what's on it, and `sky.ts` does light and weather
(with `night.ts` for the stars and northern lights and `falling.ts` for snow and rain).
The sky's colours, the sun's and the shade's all come from one table of how air scatters light (`air.ts`, made by `art/air.py`), so change
`openAt`, `SUN` and `FILL` in `sky.ts` rather than painting an hour by hand. `tone.ts` is the film-like curve everything goes through; it changes three.js's own, and does the same sums in code for the sky.
The clouds (`clouds.ts`) have a shape in all three directions. `cloudsFor` says which there are on a day (how high, deep, wide, ragged, and how much of the sky they take), `MODEL` where there is
cloud and `MARCH` what light comes from it, and `CloudSky` keeps a picture of the whole sky of them, one strip a frame (`SIZES`: how fine and in how many strips, by the pace step), and shows the last two moved on by the wind.
What's drawn in it is sunlight and skylight, not colours: `paint` in `sky.ts` says how those look at this hour. The same clouds throw the shadows on the land (`shadow`, read by `cloudShade` in `sunshade.ts`, and
by the mountains), dim the sun when they stand before it (`open`) and lie in the lake. The high ice clouds are a flat picture. `art/clouds.py` makes the noises they're shaped with. For a picture of the game, call
`sky.clouds.whole(renderer, [3072, 768])` once the scene is set, or you get the quick coarse one a run starts with.
Far things fade into the dark of the wooded hills (`far` in `sky.ts`, also the fog's colour), not into the sky, and most toward their feet. The mountains
(`range.webp`, `art/mountains.py`) are the slopes, bare ground and snow of real ones, lit as they're drawn; what's finer than the survey (ribs of rock, snow in the gullies between) is drawn in along the way water runs down each slope. The woods beyond the trees you could walk up to are a card
for each tree, turned to you (`makeBeyond` in `plants.ts`). On a clear day every tree on the map is drawn, so nothing has to be hidden: the far ones are picked a block at a time (`Stand`), which costs next to nothing.
Deep winter's looks all come from `../src/game/winter-look.ts` (how hard the sky is, how wet or glazed the snow, how bare the trees), for both games: here `sky.ts` pales the sky and
puts mock suns by the sun, `falling.ts` has the ice that glitters in the air, `land.ts` the wet snow, its drip marks and the crust's sheen, `plants.ts` the boughs that let go of their snow, and `camp.ts` the sagging snow shelter.
Mist is a low sheet in drifting banks (`kit.ts`; `sky.ts` has the same sums for the sky behind it). Camp smoke is one ribbon through the air the fire let go of (`Smoke` in `fx.ts`),
wearing a film of a gas worked out by `art/fire/smoke.py` and `smokefilm.py`. The lake's finer half (`uFine` 2 in `land.ts`) is for the first two pace steps only. Where there's no time to draw the scene a second time for the lake
to show (`mirror.ts`), it shows a small picture of the sky and the far woods that `shore.ts` paints as you move.
Models are made in code. The ground, open rock, boulders and loose stones (`rockMat` in `scans.ts`), bark, boughs, leaves, ferns, grass, and the fallen logs, stumps, branches, pot, bowl and first aid tin (`scans.ts`) come from free (CC0) photos and scans
(`art/CREDITS.md`), loaded by `photos.ts`; a photo that doesn't arrive is painted in code instead, as every other
texture is (`paint.ts`). Deep snow on boulders is a shape of its own (`rocks.ts`), worked out over the stones as they lie and drawn as part of the ground; so is the snow along fallen trees, which was laid on them in Blender. The title screen's two pictures are screenshots of the game. `pace.ts` watches frame times and trades sharpness, shadows, lake reflections (`mirror.ts`) and how far the forest is drawn for smoothness, a step at a time.
Phones begin at its third step, are held to 60 frames a second on screens that would take 120, and give back the graphics memory of what a lower step no longer draws (`rest()` in `frame.ts` and `sunshade.ts`; `resize` in `World3D.ts`): counted once at about 375 MB at the third step and 275 at the sixth, on an iPhone-size screen. A phone with 4 GB or less gets the biggest model pictures at half size (`sparing` in `models.ts`). `awake.ts` keeps its screen lit till five minutes after the last touch. From the fourth step on the sun's shadows are looked up once a dot and not five times. What step a device is at, and how many pictures a second it makes, stands at the foot of the More menu (`nowAt` in `pace.ts`). The phone's own style rules (notches, bigger things to tap, turned sideways) are at the end of `style3d.css`.
`ahead.ts` has the shaders of what may come (camp, rooms, medics) made early in a run, one thing a second while you stand still, so that nothing stops the picture when it first shows (only in browsers that make shaders on the side, so not on most Android phones).

People are one skinned shape, sculpted in code by `art/figure.py` into `src/art/figure.bin` (its bones into `figure.json`) and dressed by `figure.ts`, which wears a plain body till the sculpted one arrives;
`people.ts` moves it. The walk and run come from motion capture (`gait.ts`, `art/gait.py`), and so do setting off, stopping, turning about and going round bends: `walker.ts` picks, a few times a second, whichever recorded moment (`walks.ts`, `art/walks.py`) is most like what you're doing and about to do, holds each foot where it came down, and leaves the average stride to do the rest. Where you're drawn isn't quite where the rules have you: `coast.ts` gives you weight, so you start and stop over a step; nothing but the drawing may use it (`World3D.glide`). What you need shows on you: `needs.ts` turns hunger, thirst, tiredness, spirits, cold, wet, injury, illness and snow blindness into strengths, `art/needs.json` says which face shapes, stains and stance each one uses, and `people.ts` acts them out while you stand (you turn to show your face by day). Feet are planted by the real speed (`footAt`, `cadence`), so a new way of moving must pass its
speed on, and both hands follow whatever handle a pose holds out.

The survivor, the spruce, the things about camp (`src/gear.ts`) and all the animals but the eagle and the raven are built in Blender by script (`art/blender/README.md`), packed by `art/models.mjs` and
loaded by `models.ts`; the shapes sculpted or put together in code are what's drawn until they arrive, or if they don't. They hang on the same
joints, so nothing about movement changes. A medic wears the survivor's body dyed, with a helmet and goggles of its own (`medic.bin`). Each has
three amounts of detail in one list of triangles (`ranged` picks as it's drawn; shadows take the simplest), and the last draws
with a colour at each corner instead of its picture. `DETAIL.least` follows the pace steps. The
moose, the deer, the grouse and the jay come with the run, as do the bow and the medics (`start` in `ui3d.ts`: the title screen
sends for none of them); every other animal, and what's left of a kill (`kill.ts`), is sent for the first time it's wanted (`beastsReady`).
Loose boughs lie on the shelters and the bed, and fallen trees in the woods (`src/logs.ts`): `src/needles.ts` is what spruce boughs are drawn with, on the trees and off them, and says which lie in the dry (`DRY`). The dead limbs a fallen tree keeps (`limb` in `art/blender/boughs/6_fallen.py`) bend from knot to knot and end in splinters, as you may stand right beside one; farther off they're plain.
The woodpile and the wood by the hearth are split pieces laid one on another (`src/firewood.ts`): any number of them from the first stands, green ones on top, and what lies under other wood takes no snow. There's a chopping block by it once you have an axe or hatchet, where there's room.
Bedding has a picture of its own (`CampMats.gear.beds`, and `Stuffs.beds` for what's in the hands), on the same shader as the rest of the gear. What you pull over you as you lie down (`src/spread.ts`) is one sheet, kept as eleven nets from a cloth simulation and mixed from one to the next by how far into the act it is: a `Put` with an `age` is drawn anew each frame (`COVERS`). In a cabin your odds and ends stand on a shelf over the bed, in a hut on the ground (`ODDS` in `room.ts`).

A cabin's wall logs (`src/hewn.ts`) are trees: each lies between two `seams`, which say how high the joint is along the wall, so they taper, bow and differ in thickness and still close up. The walls in `camp.ts` (outside) and `room.ts` (inside) share that, and the moss in each joint (`stuffed`) follows it; anything new that lies in a joint must ask the seam where it is. Their picture (`hewn.webp`, four trunks one over the other, each half way round and 3.125 m long) comes with `cabinfront`, and is drawn with the wood's own shader.
The beavers' lodge (`src/lodge.ts`) is a heap of mud and 420 sticks laid on it, under snow in winter. A tarp (`src/cloth.ts`) is drawn from where each part of it is on the cloth, which its corners carry in their colours: put one up with `sheet` in `src/camp.ts`, or it comes out wrong. Its snow lies on the outside only. It asks whether it's in the sun from a little way toward the sun (`ownShadowOff`), or its own shadow lies across it in stripes.
A campfire (`src/firebed.ts`) is a ring of the scanned stones with ash, coals and burnt logs in it; its coals' corner colours aren't colours but how hot they are, how much ash lies on them and which piece each is, so never tint them. What lies that close to a fire's light is held to so many times its own colour (`held`), or it turns to white glass.
A snow shelter is a heap from `art/blender/boughs/4_snowheap.py` with the shovel's lumps drawn on it by `heapMat` in `src/camp.ts`. Its foot runs out flat and as white as the ground (`SNOW` is the ground's own white), so there's no edge to see; the dark down its way in is laid on the ground by `contact.ts` (`Camp.crawls`). Anything that cuts a picture's light and dark in as relief must look at the picture three times (`duffMat`): the differences a graphics card gives for nothing (`dFdx`) are one for every four pixels, and show as hard dark dots.

The boat, the plane and the helicopter (`src/rides.ts`) go by the 2D game's plan (`../src/game/pickup.ts`), which was made for its little ones. Here they're their real size, so `src/depart.ts` finds the
day-1 plane water to take off from and the medics' plane and helicopter somewhere to come down with their wings and blades clear of the trees: change where they go there. A tree that stands between you and the camera goes
whole (`tree` in `patch`, `kit.ts`, by where its foot is), and `treeGone` has the same sums for taps; the rest of the cutaway (`CUT`) thins what's near the line from the camera to you.

When you're cold, frost comes in from the edges of the screen (`src/frost.ts`, for the shared cues in `../src/ui/cues.ts`; the 2D game keeps its drawn crystals). It's one picture of ice, with when each part of it froze, so it grows in as you chill and draws back as you warm. It's fetched the first time you're cold.
What grows on open land (`heath.ts`) is worked out once from the lie of the land: crowberry, dwarf birch, lichen on dry rises, sedge in hollows (`land.heath.at(x, y)`, past the map's edge too). Under your feet it tints the ground's own pictures; from some 15 metres off the ground's shader paints the plants as they look from there, tuft before tuft. Its maps are three more layers of the picture `uLean`, because the ground may read no more pictures than it does. `buildSkirt` carries the map's last row out into hills (`Land.beyond`). Checks: `tests/heath.check.ts`. Between a meadow's clumps the ground is never bare: fallen leaves thin out where there's grass to sink into (`lie` in `land.ts`), and low blades stand all over it (`sward` in `flora.ts`, `SWARD` patches to a tile in `plants.ts`). In the woods a patch of them looks like stubble, so there are none there.
Fallen birch leaves (`leaves.ts`) are two more layers of `uLean`: a carpet of real photographed leaves, each with its place in the heap, and how thick they lie, from where the birches stand. The ground shows a leaf where the heap reaches down to it, so more lie there without a picture more; they come down through autumn and go brown. The loose ones on top are still pieces of their own. Checks: `tests/leaves.check.ts`.
Snow mounds in the woods (`mounds.ts`) are laid on the ground corner by corner: a stiff shape set down on it cuts in a straight line, which the crease shading then draws; none lies over the edge of a bank. One that somebody has walked over is heaped up in the pressed snow instead (`Mounds.press`, drawn by the ink in `wells.ts`, which has the same shape), so the prints go down into it and aren't hidden under it. Flat prints further off are laid as high as it stands (`Heaps.high`). Stones and trees ask one small picture how high the ground is (`onGround`, `scans.ts`), with banks and ledges cut out of it. Creeks, their stones and the cut ground are drawn a piece at a time, each at the detail its own distance needs (`land.near`).

Roots wind over the ground from the bigger trees near you, with dead sticks among them (`roots.ts`): one shape in the bark and moss of a fallen log, worked out tree by tree as you walk, two a picture. They keep out of a camp's floor and are gone under deep snow.

Bare rock away from creeks and lakes is broken along its joints (`ledges.ts`): each block a top of its own, a step down from one to the next, held in the same fine cuts as the creeks (`Cuts`, `land.ts`). A step is narrower than the space between the ground's points, so the points next to one are moved to its brink and its foot, for each step of detail by itself, and each little square is halved along it (`brinks`, `banks.ts`; where to: `Ledges.toBrink`): left where they were, every step at a slant came out as the teeth of a saw. Where prints are pressed into the snow there, the ground is drawn by its own points again, and its neighbours' are put back to match (`Land.unmove`). Once snow lies, low steps are rounded off and only the high ones show bare rock (`faceBrinks`). It is kept level under what you build (`Land.level`), and under each boulder. Its faces are told apart by their corners (`dressBanks`, `banks.ts`): bare, damp and dark where too steep for soil, soil in the crack at the foot. A lake's bank is shaped in the same fine squares up over its lip (`Relief.lap`), but only where it slopes: each such square is 128 triangles close to, and snow isn't pressed down in it (`Pressed.room`).

Bogs (`bogs.ts`) are cushions of peat moss with wet lawns and black pools between them, cut into the ground like the creeks (`Relief.heave`, `land.ts`) but with every other point left out (`Relief.boggy`), as they cover a ninth of the map. They keep three or more tiles away from creeks, lakes and broken rock, so those rules never meet, and are trodden level where you build. Their covers add up to nine and over, which tells the ground's shader that it's moss, and by how much over, how wet: a pool lies flat and mirrors trees made up from the grain, since the ground has no mirror.

You stand in a bog's pools (`Land.pooled`: how deep the water is over their own bottom; what's drawn is its surface), and so does a moose: feet go by `World3D.bed`, and nothing leaves a print there (`Marks.afloat`). `wade.ts` lays one small sheet on the water round you, in pools and creeks: rings from each step, you upside down in a pool, and how high your boots are wet and for how long (`Wear.wade`). What a pool mirrors (`MIRRORED`, `land.ts`) is the trees that really stand round it, by the shade under them.

Once the lake bears snow, the shore's snow runs out on it in one sweep (`sweep`/`SWEEP`, `land.ts`, for feet and for the shaders alike; `Land.bank` says how far). Snow on ice (`wSnow`) has to be lit just as it is on land, sun, moon and headlamp, and both lie smooth where they meet, or the edge comes back.

Where a tree was pulled over by its roots (`uprooted` in `src/pits.ts`) it left a hole beside them, on land that's level enough and away from water, rock and bogs: `land.ts` cuts it (`dig`), `banks.ts` paints it as bare soil, blown-in leaves or a little still water, and nothing grows in it. `lie()` there is where a thing stands on its tile, for the hole and the tree alike.

Creeks are cut into the land finer than its one-metre squares: `Relief.runs` (`land.ts`) works out where each one's water stands, level from bank to bank, in pools with short falls between; `Relief.carve` shapes the banks and the bed; `banks.ts` draws those squares and the water, whose corners know how deep and how fast it is (what it mirrors lies over what you see through it: two sums in `waterMaterial`, `glow`); and `stones.ts` sets the scanned stones in it. The lake's edge is cut the same way: `Relief.lap` rounds the waterline off and gives the beach its shape, and `shoreStones` strews it with stones, laid in pieces as you come near and taken up well behind you. A beach lies as loose gravel does, some 10 to 15 degrees near the water (`RISES` and `DROPS`, `land.ts`: metres up and down at each tile from the water's edge; gravel can't lie steeper than about 32, and its picture, laid on from above, is drawn out into streaks long before that). The wet band, the line of old leaves and where snow begins all go by height over the water, so they want changing with the slope. Waves sort the gravel into bands of fine and coarse (`Relief.sorted`). Where a creek comes out its water runs on over the lake's for two metres, sinking to it, and thins out as it sinks (`level` in `banks.ts`, the end of `waterMaterial`'s `color`), and no sedge grows in its current (`Relief.current`). Where ground is steep its picture is laid on from the side (the nearest of 16 ways), so gravel doesn't draw out into streaks. `Relief.at` and `lean` include all of it, so feet, plants and snow follow. Ground that someone else draws (`pressed.ts`, `yard3d.ts`) leaves these squares alone. Checks: `tests/banks.check.ts`. Snow down their banks, and down the sides of a drift or a cap, leaves the wind's ripples out (`hang` in `land.ts`): painted from above, they'd run down it in streaks. The stones of the shores and beds each have a colour of their own (`apart` and `STONES` in `art/bake.py`), after photographs of Lake Clark's beaches.
A pond's edge (`Relief.pond`, `mire`, `soft` in `land.ts`; 1 by still water no lake feeds) is black peat, then green and rusty wet moss, with a stony stretch now and then; the pale shingle and the strewn stones are a lake's. Checks: `tests/world.check.ts`.
Low cushions (`cushion` in `flora.ts`) are domes laid over each other, each a little higher: close by, the shader leaves of the higher ones only the moss shoots or bearberry leaves that reach that far (`MOSSY`), so there is depth between them; each layer of moss is looked down through to the next, or from the side it would be slices. Slow devices draw one plain dome. Bulrushes near you are straps of their own (`reeds` in `art/blender/flora2.py`), which winter breaks off one by one (`REED_SNOW`). Their heads are coloured by the shader and not by a picture. Low bushes near you have twigs and leaves of their own, set where the cards of the further ones are (`leaved`), at the finest two settings. So have ferns (`ferns`, `fine`), from two side shoots laid large beside the frond on the `heath` picture. Round the foot of a tuft of grass near you lie last year's blades (`skirted`), and both follow the ground (`RESTS`): without them the lowest blades end over it in a dark bowl. What comes between you and the camera thins out leaf by leaf (`keep` in `kit.ts`).

The country is Lake Clark in Alaska (its real mountains are on the skyline), and its look is set against the National Park Service's photographs of it: glacier-blue water (`waterMaterial` in `land.ts`), pale shingle along the lakes (`Relief.beach`), dwarf birch gone red (`lowShrub` in `flora.ts`), reindeer lichen, straw-gold grass, first snow on the tops, and the brightness, contrast and colour of a clear day (`DAY` in `tone.ts`). The photographs are for looking at only; none is in the game. By day what's bright is taken most of the way to white (`DAY.white` in `tone.ts`), as in the photographs; on grey days cloud comes down over the tops and lies in banks along the mountains (`hung` in the dome's shader, `sky.ts`); and a birch wears its crown twice (`birchCrown` in `flora.ts`), the second lower down.
The lake's waves (`sea.ts`) are the ones a wind raises on a real lake (the JONSWAP spectrum: how much there is of every length of wave for so much wind and so much open water), added up on the graphics chip each frame into pictures of their slopes, heights and breaking crests. They move a net of corners round the eye, run west as every wind here does, are small under the shore the wind comes off and biggest at the far one (`reach`), and break white where they're too high for the depth. `wake.ts` adds what goes through the water: a boat, a plane's floats, a loon, an otter or dipping hands each press it down where they are, and all the waves that makes run on at the speed their length has, so a wake opens as a real one does and comes ashore after the boat has stopped. Things afloat ride on `heightAt`. All that is for open water at the first three pace steps; otherwise the lake is a flat sheet with painted ripples. The water's shader now reads more pictures: count them (16 is all some devices allow) before adding one.
There are four spruces (`spruceShapes` in `plants.ts`); slow devices draw the fuller one as its picture from a little nearer. The low boughs of the few nearest your eye are made of single shoots with needles all round them, and snow in ridges along every twig (`twigged` in `needles.ts`), bough by bough in place of their cards (`CLOSE`); slow devices keep the cards. As the snow gets deep the ridges swell to thick round loaves that meet where the twigs leave the stem (how much, each corner's normal says by its length: `heap`, `CHANGES`). The young ones within a few steps are made of the same shoots, and bare bushes close by of twigs that fork (`leaved` in `flora.ts`, `bare`).

The survivor's pictures hold folds, seams and soft shade only. Thread, leather grain, dirt, pores, and how cloth, skin and hair take light are added as it's drawn
(`madeCloth`, `FLESH`, `madeHair` in `figure.ts`, `light` and `strands` in `kit.ts`), on the pace steps that have `U.shine`. `WORN` recolours your clothes over the picture's own;
empty it when pictures come with the colours wanted. `own` in `MADE` is how light each part is on the picture, so measure it again with new ones.

The furred animals built in Blender, all but the otter, whose coat is wet and lies flat, grow hair as they're drawn (`fur.ts`): the hide again in up to eight layers in one draw, cut to strands by a picture
made in code, lying the way the coat's own locks lie. `HAIR` in `beasts.ts` says how fine, long and shiny, and from how near it's drawn; below pace step 3
there's none, and the coat's locks do it alone. Distances for detail go through `apart` in `kit.ts`, which counts the hunting view's zoom (`U.zoom`).

Standing still, turning or at work, each foot stays where it was put on the map until the stance wants it more than a few centimetres off, and is then lifted
across (`Person.stand`).

What the survivor does with its hands is in `acts.ts` and `acts/`: a movement for every job in the rules (`actFor` in `acts/index.ts`; a new job needs one, or `tests/acts.check.ts` fails), each
written as how the body is held (`hold.ts`) at any moment of it, with what's in the hands (`props`, made of `acts/stuff.ts`) and the moments something is to be heard (`beats`, which `foley.ts` turns
into sound and `chips.ts` into what flies off). Chopping, sawing, digging, lifting, crouching, drinking, dressing and sitting down are recordings of real people (`moves.ts`, `art/moves.py`), the rest are laid by hand on those or
from scratch. An act says where its work lies from between your feet (`spot`), and `World3D.setOff` walks you there first, by `approach.ts`; it's only where you're drawn, and the rules never know. `fingers.ts` gives the
gloves joints in their fingers and `grasp.ts` closes them on what's held, and a tool is fetched from behind the hip and put back there (`Person.drawn`).
The jobs come as a file of their own once a run opens (`acts/late.ts`, so a test that needs props waits for `loadActs()`). `approach.ts` also takes you round whatever stands in the way (`round`); where there's
no way at all, the job is done where you stand. Indoors `indoors.ts` says where in the room each job is done and which way it faces. The bow, axe and saw hang on the pack while they aren't in use (`slung.ts`),
outside its lid and the bedroll, under one strap of webbing, with a cover tied over the saw's teeth; `tests/slung.check.ts` measures that they keep out of the pack however full it is, so run it after any change to the pack or the tools.
On bent knees the pack slips a little to the lower side on its straps (`slid` in `people.ts`). A coat hangs open while you see to it (`undone.ts`). A door swings with the hand on it (`Camp.swing`), and what you put down stays as you set it.

Animals are sculpted the same way by `art/beasts.py` into `src/art/beasts.bin`. `beasts.ts` gives them fur (a few thin
layers, fewer at each pace step) and gaits that follow the distance covered; `animals.ts` decides what each one does.
What they leave in the air is `beastair.ts`: breath from the nose in the cold (`Creature.nose`, faster once it's `winded`), and loose snow off each foot as it comes down (`Creature.fell`) once
they trot. `BULK` says how much for each kind, `looseAt` where snow lies loose; only the nearest few do it, in puffs of their own (`World3D.wild`), on a hunt too.

Hunting is by hand here. `World3D.runAction` sets out with `g.stalk` in place of the 2D game's roll; when an animal shows
(on the same odds), `stalk.ts` puts you in front of it in first person with the clock stopped, `bow.ts` draws your hands (built in Blender too),
and the shot goes back through `g.loose`. Where the animal is and what an arrow hits is all in `../src/sim/hunting.ts`,
worked out from the log, so a replay agrees; never decide it here. The ring on the heart shows for a player's first six hunts. `range.ts` is a practice button for the artifact page only.

Things that fall do it by their own weight. `physics.ts` is a small solver of stiff bodies, joints and ground, run from the same seed the same way each time; the rules never see it.
`felled.ts` takes a tree down: seven lengths of trunk on a hinge at the stump (`Topple`: how heavy, stiff and wind-catching each kind is, in `WOOD`), and the tree's own shape carried along by them (`Felled`). `wayDown`
picks the side with the most room, and `landsIn` says ahead when it will hit, for the sound. It lies there 40 seconds, or until you do the next thing. `downed.ts` lets a shot moose or deer go limp: its own bones, each with its share of the weight,
let go in an order that depends on how it goes (`lastSteps`: it drops where it stands, staggers and topples, or runs on and ploughs in), and pulled lightly toward the way a kill lies (`LIES`), for that's the next you see of it.
`wayOut` picks where it runs so that you'll see it lie, and `findPlace` in `stalk.ts` has the plants grazed down there. `Dropped` is a bird. `tests/felled.check.ts` and `tests/downed.check.ts` hold the times and the way they end up.

What a hunt leaves is put together in `hunt3d.ts`. `quiver.ts` has the arrows: as many shafts on your pack as you have, your own rough ones, the way one flies (`track`, the
same sums as `flight`; it wobbles about that line and never leaves it) and where a lost one stands (`strayPlaces`). An arrow breaks aloud only if the log says so (`brokeOn`).
`guts.ts` has the heap where a kill was dressed, its steam, and the ravens that come down to it once you've gone off; `skinned.ts` repaints a carcass whose hide is off.
`hides3d.ts` has the hides: on their frame (`frameState`), hung up in camp, in a doorway (`DOORWAY`) and on the bed: a bare side and a fur side
(`skinMats`, pictures from `art/hide.py` and `art/blender/pelt.py`) in the outline of the animal's own hide, the fur standing on it in layers (`furSide`). `rawMat` is what's inside a kill: each
corner's `uv` says how wet it is and which side of the skin. `huntnoises.ts` makes the snap, the knife at each of its jobs, and has the wolves call nearer a kill at night.

What you carry shows (`carry.ts`, from `burden` in `../src/sim/load.ts`): how full the pack is, logs on your shoulder with a hand to them, hides and a food bag tied on; and `people.ts` bends you
under it, with shorter steps, deeper prints and harder breath (`Labour` in `gearsounds.ts`). What you set down or left somewhere is a small heap, by what's in it (`heapsSeen`); by a fire of yours the wood
is on the woodpile instead. `worn.ts` wears your coat, boots and mittens in the bodies' own shaders: scuffed, split, scorched, patched with hide or fur, off your feet while they dry. `hung.ts` hangs them on
a pole by the fire, close in or well back as the rules have it, browning as they're about to scorch. `rime.ts` is one number for how frozen your food looks, shared by whatever is drawn as food; it knocks
like stone when it's moved. Nothing here shows a number.

Sounds are the shared code's (`../src/ui/sound.ts`), which decides what is heard, when and from where; here each is given a real
recording to play. They come in two files, made by `art/sounds.mjs`: `src/art/sounds.bin` (the birds and beasts, the axe, steps in snow and a light
wind), loaded when the sound first starts, and `src/art/foley.bin` (all the rest), when a run does. `clips.ts` keeps them packed, unpacks one when it's
first wanted and lets it go again later, so that a phone never holds more than some 20 MB of sound. A recording's name is its kind and a
number (`leaf3`): `rec('leaf', …)` plays any take but the last one, a little different each time, and says false when there's none, and
then the sound made in code plays instead.

- `space.ts` is your ears: a sound is placed by the way you look and moves across as you turn; what's behind you or far off is duller;
  loud ones ring back off the trees, the far shore or the cabin's walls; and nothing ever clips.
- `beds.ts` is the place you stand in: three winds that pass into each other, another on open ice, rain on needles, a tarp or a roof,
  lapping water, a creek, leaves on the birches, gusts that come from the east and go by. All of it follows from the rules' own weather.
- `airs.ts` has the gusts of open ground: a hiss of dry snow along the ice that grows, passes you and dies downwind. Those of the woods are in `beds.ts`, and one hands
  over to the other at the wood's edge (`shares`). Whatever else a gust sets going asks `gust` there when it comes by, and has no timer of its own: `tarps.ts` is a tarp that
  flutters and cracks its corners, or hums if it's lashed. `timber.ts` is the cabin's logs, ticking as a fire warms them and cracking as deep cold takes them again: it keeps
  only how warm they are, so a night's sleep saves nothing up. `skim.ts` is the ice that tinkles at the shore while the lake skins over, and is never heard out on the ice, where
  a crack is a warning. All of these are made in code from `grains.ts`, with every filter in the making so that playing one costs next to nothing; how loud each may get stands
  in `OPEN`, `TARP`, `TIMBER` and `SKIM`.
- `foley.ts` is what your hands are heard doing. A job's movements (`Moment`) are timed by the pose that's drawn, and `JOBS` gives each
  its sound; a movement that is heard as something else says so itself (`say` on its `Beat`). A test fails for a job with none.
- `bodysounds.ts` is breath, coughs, your stomach, a tree coming down, the roof under its snow, the radio.
- `recordings.ts` has the calls of animals and birds, the axe, footsteps by what you walk on, the fire, the ice and the rides. `noises.ts`,
  `gearsounds.ts`, `huntnoises.ts` and `firenoise.ts` have those that only this game makes: the pot on the boil, the cabin door and the
  wind in its chimney, a hole in the ice, your pack, a hide coming off, a ferro rod, green wood hissing, a chimney on fire.

The order they're set up in matters (`main.ts`): the ears first, then a badly burning fire, so that the recorded crackle is thinned along
with the made one, then the recordings, and last the wind and rain. The rules never know of any of it.

`music.ts` plays a little quiet music now and then: some mornings, as a storm sets in, and when a run is over. It decides
when in `due`, and has its own volume in the More menu. The three pieces are `src/art/music.bin`, written and made by `art/music.py`.

The `.bin` files are fetched by `packed.ts`. The web build sends them out as gzipped files of their own; the artifact build
(`npm run build:artifact`), whose page can't fetch, writes them into its script. Import a new one as `./art/name.bin?url`.

Prints (`tracks.ts` says where, `Marks` in `fx.ts` draws them) are one picture of heights, `prints.webp` (`art/prints.py`). As it loads, `pressed` in `paint.ts` works out which way every
place in it slopes and how much of the sky and of a low sun its walls hide, and each print is lit by whatever lights the snow there: sun, fire or headlamp. `Land.tone` says where a meadow is
green, pale or brown, for the ground and for the grass on it alike, so change its colours there and in `block` in `plants.ts` together.
Near you (out to 9 to 11 m, `EDGE` in `snowmap.ts`) the snow is pushed down for real (`pressed.ts`). Everything that leaves a mark draws how deep it went into two pictures seen from straight above, one finer
What stands in the snow about your camp shapes it too (`wells.ts`): a moat and a little drift round each leg (`Build.feet`), a bank along each wall (`Build.walls`). Say where they are in the thing's own metres as it's built, and the rest follows. What's heaped up says so (`Bearing.rise`): it runs out before the squares that aren't drawn finely (`rims`, `pressed.ts`), and the shade where things meet the ground (`contact.ts`) is lifted over it and cut smaller there. Anything that comes up through that sheet of shade shows as a pale flap with a hard edge.
between you and the eye, and the ground's squares with marks in them are left out of the land (`Land.hole`) and drawn in pieces fine enough to follow those pictures, with walls that shade each other (`PIT`).
`loose` says how deep the snow gives there, `SINKS` and `FEET` in `tracks.ts` how much of that each foot takes, and your own legs, the animals' (`Creature.sinks`) and what grows low (`patch` in `kit.ts`) go down with it.
Farther off, on ice, drifts and the moose yard's floor, and from the pace's fourth step on (`pace.ts`), prints lie flat as above. `tests/pressed.check.ts` has the rules.

A load of meat leaves a groove from the kill to camp (`drag.ts`): it's laid along the way you walk once you've packed a load, in pieces half over
each other (`groove` in `paint.ts` is their picture), fades as your prints do and is kept on the device with the run (`3d.drag.<run>`).
`rubs.ts` stands a few saplings rubbed bare beside a moose's trail: fresh while its tracks are,
then greyer and further healed every two days, then gone.

Two shadow maps are all there are. One is the sun's or the moon's; the other goes to whichever light leads after dark (`Lead` in `casts.ts`): the fire you're by, your headlamp
anywhere else and on a hunt, the hearth in a room. It belongs to the scene's one spotlight, the headlamp outside and the daylight at the door in a room, so that both have the same
lights and shadows and no shader is made again on the way in. `shade.ts` has the map, four views round a fire or one down the beam, and puts its own look-up into three.js's sums for the
first point light and the spotlight; so the first point light in a scene has to be the fire that leads. `casts.ts` chooses what's drawn into it: whatever is near and has `castShadow`
(a new group out of doors goes into `amid` in `World3D.ts`), and for what grows a few stand-ins, as its own meshes hold the whole woods. A headlamp's is drawn every frame at the
best step of `pace.ts` and a fire's every other one, both every other one at the middle steps, and never at the lowest, with "Graphics: fast", or by day outside. While nothing that casts
has moved (`Still`), a fire's is kept for five turns. A fire's own wood, stones and flames don't cast, or they'd black it out.

`contact.ts` puts soft shade where feet, trunks, stones and walls meet the ground, whatever the light and with shadows off.
A new thing that stands or walks there says so in its own `footing()`. What hides you from the camera fades by thinning out
its edge samples (`cut` in `kit.ts`, `U.soft`), so any picture it's drawn into has to be multisampled, or it falls back to dots.
Your own shelters don't thin out: what `Build` makes with `home` set stays whole (`aHome`, `U.home`), and the camera keeps out
of them instead. `eye.ts` knows each shelter's solid shape at each stage of building (`shape`) and what it takes to see you past
it: lift over the roof, come in closer, or swing round to the open side (`clearView`, `openSide`, used by `lookFrom` in
`World3D.ts`). The same shapes give the footprint you walk round (`wallBy`). A new shelter in `../src/sim` needs a `BODY`,
a `FOOT` and a shape there, and `tests/eye.check.ts` fails until it has them. `tests/camp.check.ts` builds each finished shelter
and fails if any of it that could hide you lies outside its shape (draw a shelter bigger and its shape must follow), or if any
mesh of a camp doesn't say whether it's a shelter's: `Build.group` sees that each does, and a shape drawn with a camp's material
that's made some other way must say so too (`aHome` on every corner, 1 or 0). A cache is `home` in two halves: its legs and ladder ('post')
stay whole but for a hand's breadth at the lens, and what it carries ('load') opens a window over you. Only when you're wedged where no view is clear,
on a ride or on a hunt do shelters give way like trees (`U.home` at 0).
`frame.ts` (with `sunshade.ts`) is the light that comes from everything else in sight, on the first three pace steps (`deep()` in `World3D.ts`; below them nothing of it is
drawn and the shaders skip it). The scene is drawn into a picture that keeps its depths; from that, at half size, come the shade in creases and corners, the small shadow
where things touch, the light that sunlit snow, bright ground and flames throw on what's near, and the sun's soft-edged shadows; and, a quarter size, the sun in the air. Each is
evened out over the pictures before, and every material made with `patch()` looks up its own spot in them the next time (`OCC`: `occluded`, `gOcc`, `gBack`, `gSun`, `aired`), one picture late. They all lie
in one texture, one above the other, because the ground has only three of its sixteen left. A material of its own that should have the sun in the air before it adds `AIRED`, as the sky does.
Then `lay` puts the picture on the screen with a wide faint glare round what's bright. To see one of them by itself set `scene.kept.show` (1 shade, 2 touching, 3 air, 4 thrown back, 5 and 6 soft shadows).
How much: `THROWN`, the numbers in `inAir()` and the two `kept.draw` calls. `sunshade.ts` also draws the woods' shadows for a hundred metres round from the trees' far pictures, and the
clouds' (`SHADE`, drawn by `clouds.ts`). Picture scripts must draw at least five or six pictures in a row after they move the camera or change the scene, or they show the light of the place before.
`wind.ts` is how everything that grows moves in the wind, and its shadow with it (`shadeOf` in `kit.ts`). A `Sway` says how a thing moves: a tree's trunk leans downwind and swings at a pace that's slower the taller it
is, its boughs nod on it by themselves (pressed in on the side the wind comes from, streaming out on the other), its leaves tremble; grass and herbs bend from the foot; a far tree's picture leans, and its boughs stir in the
picture (`stirred`). How hard it blows is worked out for each spot and moment (`swell`): eddies, and the gusts you hear (`gust` in `airs.ts`), which go over the woods from the east and bend one tree after another. With the sound
off it makes gusts of its own. `blowOn` is called once a picture. What sits in a tree asks `leanAt`, the same sums as the shader's: a test holds the two together. How much: `SPRUCE`, `BIRCH`, `SNAG`, and `GRASS`, `HERBS`, `REEDS` in `flora.ts`.
`brush.ts` is how what grows low gives way to you, an animal or the sled: a map of the ground round you, in quarter metres, of which way and how far everything there is bent. Each bent spot is a small spring that swings
back once it's let go; grass stays half down where a foot fell for the better part of a minute (`RISES`). What goes through is whatever has a shade under it (`footing`), so a new animal needs nothing more. `gives` in a `Sway` says how readily
a plant bends; bushes and a spruce's low boughs are pushed aside below head height.
`drape.ts` is cloth: a net of small weights held together by its threads (XPBD, 300 small steps a second), pushed by the same wind (`FULL` m/s at its hardest) and the eddies in it. Two things are made of it. `pitched.ts` is the tarps: what's tied is in `sheet`'s
`tied`, what they lie on and what's hauled over them are `Bar`s, so a tarp bellies between its poles but never lets one through, and snow on it weighs it down; only those within 34 m move, and from the third pace step down with half the weights each way.
`skirt.ts` is the skirt of your coat and the medics': a ring of weights cut from the model (`cut`), hung on the belt, kept off the legs and the ground. Where each weight is, and where it was cut, goes to the shader in a small picture (`uDrape`), and the coat's corners are laid on the smooth cloth through them, not on the joints,
and its shadow's shader reads the same one, so there is one more shader for shadows and no more. Sat right down or lying, it fades back to the joints alone (`amount`); so it does for a moment if it's ever thrown inside out. `tests/drape.check.ts` takes it through every job there is.
`glow.ts` lays the halo round fires, embers, northern lights and a low sun over the finished picture, on the first three pace
steps only and never by day. It is not for showing how the survivor is doing.
`shimmer.ts` is the hot air that wavers over the two nearest fires. How high, how wide and how hard it bends what's behind it goes by the fire
(`heatOf`); how far it may move things at most is `PUSH` and `LIMIT`, a few pixels, for more looks like water. It goes under the halo and shares its one copy
of the screen, which `glow.ts` makes: by day only of the part over the fire, and none with no fire in view. Not with reduced motion.
`beam.ts` is the headlamp's light in the air. What there is in it to light up, by snow, blizzard, rain and mist, is `beamIn`, with nothing in clear air, and
how bright it is over all is `BRIGHT`. It's drawn in sheets one behind another (`SHEETS`, by pace step, none from the sixth step on), so that trees and
ground end it softly. It only reads where `World3D.lamp` is and points, so change the lamp there.
`shine` in a material's `patch()` gives it a gleam, wetness from rain (`dampNow` in `sky.ts`) and relief read from its own photo;
all but the darkening is dropped from the fifth pace step down (`U.shine`).
`finer.ts` parts the edges of the survivor's nearest triangles as they're loaded (at the title, on pace steps 0 and 1), so the outline is round close to and the download no bigger; straps, soles and buckles are left as they are. `wrists.ts` has the elbow swing and the fist roll till a hand can hold what it holds without its wrist bending further than one does. `fingers.ts` puts three joints in each finger of the gloves (after the figure's own in the skeleton) and shares their skin out between them as the model comes in.
`grasp.ts` says how a hand closes: what's in it is cut through where each finger goes round it, and each joint bends till it touches, the knuckle first; the thumb comes round from the other side. What's thin (`FINE` in `people.ts`) is held between finger and thumb. It works out a grip again only when the thing has moved in the hand (at most some 16 times a second, about a third of a millisecond each), and eases to it. Of a tool only its handle counts, and of what stands over there (a pole, a rail) only what has the size of one. `HANDLES` is for a tool held by something that doesn't run along it (the saw). `tests/grasp.check.ts` checks that fingers touch and don't sink in.
`creases.ts` lays creases on sleeves and trouser legs as elbows, knees and shoulders bend: those of a tube of cloth bent over a limb by Blender's cloth (`art/blender/survivor/limb_cloth.py`), a little and far, in one small picture turned so that its middle is at the bend's inside. The corners move near to, and every dot is lit by the slope; on the farthest list of triangles (and so on slow devices) there are none. `tests/creases.check.ts` checks where they face and that they come and go without a jump.

Whatever is built of wood is made of a `Grain` (`kit.ts`): a strip of `src/art/timber.webp`, bark or peeled, with rings on the
sawn ends, so a whole camp's wood is one mesh. `CampMats.bark` and `.wood` go wherever `Build` takes a material.
The peeled wood was painted over by `art/logs.py` after photographs of old log cabins. A cabin's roof is poles under moss and turf, what the rules say it's built of (`sod` and `tufts` in `camp.ts`). What grows on it is the meadow's own grasses (`roofGrass` in `flora.ts`), thickest along the ridge and the eaves, tinted as the meadow is (`straw` in `plants.ts`): the picture of them is pale, and untinted it looks like lichen.
The sticks and boughs that shut the ways round a snare are put together in the game (`brush` in `camp.ts`), each snare's its own; its wire is the Blender one made thinner (`thin`).

Some things are worked out from the run's own record, for looks only: `mess.ts` lays out what a raid leaves (from the log's
wording, so a reworded raid line needs its pattern there; a test checks them), and `pot.ts` blackens the pot by how often
it has been over a fire and says when things steam. `soot.ts` blackens a cabin's chimney and hearth by how long fires have
burned in it. The rules don't record that, so it's counted as you play and kept on the device with the run (`3d.soot.<run>`).
With it goes how much of the chimney's ash lies on the snow downwind (`flecks.ts`): it gathers while the hearth burns, new snow buries it, and the ground's
shader draws it for the two nearest chimneys.

How a fire burns comes from the rules alone. `burning.ts` turns the share of green wood on it into flames, smoke, steam and spitting sparks, for the camp and for
rooms alike. `chimney.ts` does the tar in a cabin's chimney: how the smoke leaves it, what comes down it, and the fire in it. `deeds.ts` shows the jobs at a fire
that are worth watching (striking a light, sweeping, smothering, damping) stroke by stroke, longer than the clock would give them (`LASTS`), with the poses and
tools of `firepose.ts`; sparks off a ferro rod come from how much of it is left (`shower`).

`firemarks.ts` keeps the ring each outdoor fire melts in the snow, how much new snow has covered it since, and how far the wind has
spread a dead one's ash (`3d.melt.<run>`); the ground's shader draws the three nearest. `drying.ts` is the steam off wet clothes by a fire:
fewer and larger wisps at the lower pace steps, but never none.
`roofsnow.ts` lays one load of snow on a cabin's roof, melts it back round a warm chimney and slides it off in a thaw. `CHIMNEY` in `eye.ts` is where the
chimney stands, for its shape, its smoke, its soot and the camera alike. `drifts.ts` works out hour by hour, from the run's own weather, the banks a wind has
built on the windward side of your shelters and the tail behind them; `sky.ts` (`drivenHaze`, `topsGo`) is how a blizzard closes in.

The rules know a campfire's tile and no more. It's drawn where you laid it: a step in front of where you stood, on its own
tile or a little over its edge (`fireLay` in `camp.ts`), and that spot is kept on the device with the run
(`3d.fires.<run>`); a fire with none kept burns in the middle of its tile, and you turn to where it burns as you feed it
(`fireAt`). Under an A-frame's or a cabin's roof a fire is the hearth's, wherever the rules have it (`inHearth`). The ring
trodden round a shelter, as far out as its cover reaches, is drawn by the ground itself (`ringOf` in `camp.ts` says whose,
`uRing` in `land.ts` draws it): worn earth, and a packed trail once snow lies.

An A-frame and a debris hut are rooms you're in too (`den.ts`): poles, lashings and boughs over you (in a debris hut the leaves heaped on it, `raked.ts`, held by sticks across its ribs), and the country outside their open end. That's a
picture taken from just inside the mouth, without the hut and its fire, and laid on a stretch of ground and a far screen from where it was taken, so the
ground stays put as you move. A debris hut is too low to do more than sit, write, carve and sleep in: whatever is done on your feet or at its fire has you
out of it and in again after (`outOf` in `indoors.ts`). `tests/den.check.ts` keeps the eye under their roofs.

A cabin is a room you stand in (`room.ts`), on a floor of split poles and packed earth (`floor.ts`). Its frost starts low in the corners and round the door
(`hoar` in `room.ts`). Its door is a job of the rules (`door` in `../src/sim/camp.ts`, `doorShut` on the cabin) that only
this game puts on the menu (`doors` in `ui3d.ts`), and you can tap the door itself. Shut, the room has the light of its window and its fire. Walking
out swings it open for a moment and changes nothing in the rules. The drafts of a worn cabin (`drafts.ts`) are looks only: how far the chinking has
gone, the wind and the snow say how the flames lean, where the cold air steams in and how deep the snow lies along the wall. From outside at night,
with a fire in, its light shows in the same gaps (`seams.ts`). The fat lamp
(`fatlamp.ts`) stands by the bed once you own one, and while it burns the room's one small light is its flame and not your
headlamp; from outside it shows faintly at the window, the seams or an A-frame's mouth. Stale air in a shut cabin (`stale.ts`,
`stale` on the cabin, 0 to 1, by the rules) hangs in sheets under the rafters and goes out over the top of an open door.
The same mesh draws the faint shaft of daylight in fresh air, from the open door or else the window: `shaftIn` says how plain it is by sun, cloud and which way
the cabin faces, `FRESH` how bright at most, `MOTES` how much dust drifts in it.

A rules change in `../src/sim` reaches both games. A new structure, animal or work pose there needs a model here.
