# Hold Out

A slow, realistic 2D top-down wilderness survival game for a group of friends. Each player is dropped alone on the shore of a northern lake with 10 items. Winter sets in a little more every day. There's no quitting: runs end when the medics pull you, a rescue team evacuates you, or the week ends. Whoever holds out longest wins.

Live: https://holdout-wilds.pages.dev (Cloudflare Pages builds `main` with `npm run check` and deploys it; output `dist`, Node from `.node-version`, headers from `public/_headers`). The 3D game in `3d/` shares these rules and has its own site, https://holdout-3d.pages.dev (see `3d/README.md`).

## Play locally

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests, regression tests and the balance bot
npm run build        # type-check and build to dist/
npm run e2e          # after a build: headless Chrome plays the first minute (see below)
```

`npm run e2e` (tests/e2e/smoke.mjs) serves `dist/` with `vite preview` and, on a laptop window and a phone, starts a practice run, flies in, checks the HUD, that the ground workers painted, that the screen isn't blank, the Build menu and going in and out of a cabin, and fails on any page or console error. It needs Chrome (`CHROME_PATH`, default `/usr/bin/google-chrome`) but no network. CI runs it after the build; screenshots land in `test-results/e2e/`. Each pass plays a new practice map and prints which, as `(map loon-cove-15:5)`; `E2E_MAP=loon-cove-15:5 npm run e2e` plays that map again, so a failure that only one map shows can be had back. It is kept out of `npm test` so the unit tests stay fast and browser-free.

## Install like an app

On a phone, open the live site and add it to the home screen. On Android or desktop Chrome and Edge, use the "Install Hold Out on this device" button on the title screen. On an iPhone or iPad, tap Share, then Add to Home Screen. It opens full screen.

- `scripts/sw.js` is a service worker. The build writes it out as `dist/sw.js`, with that build's file list. It caches the whole game, so practice runs work with no signal. Online challenges still need the network.
- Phaser and Supabase are split into their own chunks, and hashed files are served as immutable (`public/_headers`). After an update, a returning player downloads only the game's own code, about 100 KB gzipped, instead of about 500 KB.
- The icons in `public/icons/` are rendered from an original SVG.

Add `?local=1` to the address to use a pretend online backend stored in your browser's localStorage. This is handy for testing challenges without Supabase.

## Controls

Phones and tablets get a touch layout: drag anywhere on the map to walk (a floating joystick), and use the button bar at the bottom (Act, Again, Build, Pack, Sleep, Compass, More). Menus slide up from the bottom and close with ✕. The game saves whenever you switch apps.

On a computer:

| Key | Does |
| --- | --- |
| WASD / arrows (or click and drag) | Walk |
| E | Act on what's around you (chop, gather, fish, tend fire) |
| Q | Repeat your last job (never repeats building) |
| 1–9 | Pick an option in a menu |
| B | Build and craft |
| I or Tab | Pack: eat, drink, treat injuries |
| Z | Sleep (naps only during the day) |
| C | Pocket compass: which way is north (there is no map) |
| J | Journal |
| L | Leaderboard (online challenges) |
| G | Go inside your shelter, or back out |
| N | Sound on or off |
| V | Sharper or faster graphics (screens that can show both) |
| H | Help |
| Esc | Close a menu |

Click or tap a tree, bush, rock or anything you built to walk over and get just its actions; click yourself for everything you can do where you stand.

## How a run ends

- **Medical check-ins** every 3-5 days (unpredictable), plus an extra check-in the day after the medic warns you (25% of your weight gone, or six hours at rock-bottom morale). Too many red flags means a pull: big weight loss, sickness, an infected wound, frostbite, very low morale, or being too cold.
- **Psych pull** after about 18 hours at rock-bottom morale.
- **Evacuation** for things that would kill you (falling through ice, a bear charge, severe hypothermia).
- **Winning**: whoever survives the most days wins (a tie goes to less weight lost, and an exact tie means co-winners). It's settled early once everyone else is out, or at the end of the week, when anyone still out there is evacuated.

## Survival notes

- **Kit**: the kit screen offers recommended kits for each way of playing (All-rounder, Lake fisher, Trapper, Hunter, Cabin builder, Steady mind, Wild challenge), each with a line on how to play it. They are in `src/ui/kits.ts`; tests/kits.test.ts checks each one.
- **Finding your way**: no map, only a pocket compass that shows north. A knife, hatchet, axe or saw can blaze a spruce or birch, 3 stones make a cairn on open ground (up to 16), and a burning fire's smoke climbs over the treetops.
- **Hauling**: logs, boughs, moss, stones, deadfall and big-game meat take longer to bring in the further you are from camp (your nearest shelter, or a fire if you have none). Free within 8 tiles, capped, and slower in deep snow (`HAUL_*` in `balance.ts`; late winter: see the far country below).
- **Winter dangers** (`src/sim/winter.ts`): open your coat for hard work or the sweat soaks you (it closes when you sleep); a clear day's glare off the snow can leave you snow-blind for a day or two (carve slit goggles from bark, or keep to the trees); ice picks usually get you out if you go through thin ice; overflow (darker, sunken patches on the snowy lake ice) soaks your boots; bear spray drives off one bear or wolf visit; deep fresh snow is slow, hard going, but a path you walk three times packs down and stays quick until new snow buries it.
- **Snow shelter and long evenings** (`src/sim/quinzhee.ts`, `src/sim/carving.ts`): once the snow is deep (about day 22), heap a quinzhee (150 min of snow work, a shovel does it in 60% of the time), let it settle a few hours, then hollow it out. Inside it holds about 26 °F on body heat however cold it gets (never less than +18 °F), with no draft; a fire can't go in it and doesn't warm you asleep in it. Poke an air hole (a stick) or wake with a pounding head; a snowy day drifts it shut. With a knife, multi-tool or hatchet and a stick, whittle for an hour once an evening by the fire or lamp: a small lift that fades, counted as company against the long nights. Evening by evening you make a little figure, a spoon, a cup and game pieces; they sit in your shelter and show on the end card. Once the figure is done, isolation wears 10% less and you can talk the day over with it.
- **Deep winter** (`src/sim/deep-winter.ts`, `winter-days.ts`, `moon.ts`; rules 32): day 35 is midwinter; after it the light comes back, about 7 hours of day by day 60 and 9 by day 90. A bright moon high over the snow on a clear night is light enough to walk and work outside by (you see about as far as at dusk; it's no light to hunt by). Every winter has two cold spells (around days 40-52 and 66-80) and one thaw of two days (56-66), the same days for everyone in a challenge, a week earlier in a hard winter. In a cold spell fires eat a quarter more wood, frostbite comes sooner, the slush on the lake freezes solid and the northern lights show more; the day it breaks the animals are on the move. In the thaw fresh food spoils, you and your bedding get wet, slush spreads and a snow shelter sags till you heap fresh snow on it, which waits till the thaw is over. It leaves a crust until the next snowfall: you can walk and haul anywhere, but so can the wolves, and it is loud underfoot. Each has its sign the evening before, and nothing on screen says when the next comes. Nothing in it makes camp warmer or better fed: 100 paired test plays before and after came out level (careful players 77.1 and 77.7 days, careless ones 46.9 and 47.4).
- **The far country in deep winter** (`src/sim/yard.ts`, `trapline.ts`, `toboggan.ts`, `winter.ts`; rules 33): from day 48 the snow lies deep. Off a packed path you wade, slow and hard even on snowshoes, and a load without a hard way home (packed path, moose trail, lake ice or crust) costs more than ever; with one it costs what it did. From day 50 the moose winter in one stand of thick spruce 36 to 54 tiles from each drop point, and there is little else to hunt nearer. Ravens over it at first light, seen from open ground, and the trails they keep trodden lead you there. They hear you come in, and a tree felled near them: stay near and quiet for a night (a snow shelter does it) and they settle, which doubles your odds. It gives two moose at most, and after one falls the rest keep away for eight days. In deep snow hares keep to runways, all of them a walk from the drop: a snare over one does better, but every catch thins the ground round it for two weeks, so the line has to move. Out of wire, twist snares from cordage: they hold only over a runway, and some hares bite through. From day 40, four evenings by the fire and some birch make a toboggan, which brings three loads in one on a hard way and packs a path in half the walks. Nothing in it makes camp warmer or better fed: in test plays a careful player who stays home does as before, and one who goes out comes out about level, with about twice as much new happening on days 50 to 70.
- **The mind in deep winter** (`src/sim/mind.ts`; rules 34): from day 40, days in a row that never leave camp wear on your spirits. The first three cost nothing; after that each midnight takes a little more than the last, up to a fifth of all the morale there is, though never below a quarter of it: it takes more than walls to end a run. Half an hour of the day out of sight of camp (more than 14 tiles from where you slept and from any roof of yours) breaks the run, and so does a hunt, a night somewhere else, or a finished piece of work: a shelter or a cache, a carving, the toboggan. So does country you have never walked into, which lifts you as well, once a day. The log says it at first, the medics tell you to get out of there, and the weeks alone go on being marked (six weeks, two months, three). What you see and hear is worked out in `src/game/mind-look.ts`, for both games: the walls lean in from both sides of the screen, the shelter creaks and murmurs, and you can't stand still; out of sight of camp it all lets go, minute by minute, and the view opens out.
- **A cabin in the deep cold** (`src/sim/cabin.ts`; rules 35): a cabin with its door shut and a fire going goes stale in some six hours, slower as the chinking wears and lets air in; close air costs a little morale and makes for worse sleep, never below a quarter of your spirits, and opening the door for a while clears it. In the last hours before dawn (2 to 8, worst at 5), on nights colder than -18 °F, a cabin gives up more of its warmth: up to 14 °F with a dead hearth, half that while the stones are warm, a fifth with the fire still burning. A good bag and banked wood carry you through; a blanket by a cold hearth doesn't. Haze under the rafters and frost creeping in from the corners show both.
- **What your mind does alone** (`src/sim/alone.ts`; rules 35): dreams of food when you have gone hungry and of home when you have been away long enough, your own face in still water with the weeks on it, a word you can't find. Lines in the log and nothing else: no need moves for any of them.
- **Wood, dry and green** (`src/sim/wood.ts`; rules 36): a living spruce or birch gives green logs. They are heavier, give less warmth (spruce a fifth less, birch an eighth), cook slower, smoke, and won't catch without a bed of coals under them; all-spruce fires spit sparks at your coat and tarp. Dead snags and deadfall are dry, and green logs dry out in the stack in 20 days. Either will do to build with, and the green goes first.
- **The chimney** (`src/sim/flue.ts`; rules 36): smoke leaves tar in a cabin's chimney, green spruce ten times what dry wood does. It draws lazily first, then drops soot, then reeks. Stoke the hearth fierce in a gale after that and it starts to roar; half an hour later it takes fire. Damping the fire down stops the roar, snow in the hearth stops the fire (and leaves you without one), and sweeping with a bough on a pole keeps it from ever coming to that. A chimney fire wrecks the roof and chinking; it never ends a run by itself.
- **A light** (`src/sim/tinder.ts`; rules 36): a ferro rod wears with every strike, most when the sparks fail in wet or wind. When it is nearly gone you can carve a bow drill: 40 hard minutes a try, failing a third of the time under a roof and mostly in the open in bad weather.
- **Arrows** (`src/sim/arrows.ts`; rules 36): you bring nine. One that hits you usually get back; one that misses snaps on rock or lies out there to be searched for, harder under snow. Two sticks, four feathers and some pitch make two of your own, which fly slower and less true. An empty quiver means no hunting with the bow.
- **A big kill and its hide** (`src/sim/carcass.ts`, `hides.ts`; rules 36): a deer or moose lies whole until you dress it, and sours from the inside in mild air after two hours. Dressing gives liver, heart and tongue (the best of it, and the first to spoil) and leaves a gut pile that draws ravens, raiders and the bear for three days: haul the meat home, or drag it clear. The hide comes off as a job of its own, rots in some four mild days unless it is scraped and laced on a frame, and takes three days of smoke to cure. Hides make rawhide (lashings, snowshoe and toboggan lacing that doesn't part), a sleeping robe, a doorway curtain and patches; hares and beavers give pelts.
- **What you carry** (`src/sim/load.ts`; rules 36): your things lie where you set them down, at camp, a cache or a pile, and there they are at hand and weigh nothing. Walk off and you go light, with what is in your pockets, unless you pack up your gear or shoulder wood. A heavy load slows and tires you, sinks you in loose snow without snowshoes, and can turn an ankle on rock, ice or in deep snow when you are worn out; a toboggan takes the weight wherever it runs. Food left lying away from a cache can be found by a bear or mice.
- **Frozen food** (`src/sim/frozen.ts`; rules 36): below 20 °F the stores freeze through in some hours, faster the colder it is, and thaw in a shelter kept warm. By a fire it only takes longer to eat and cook. Away from one you can thaw a little inside your coat for two hours, which costs you warmth, or gnaw it as it is and risk a tooth. Fat, tallow, trail mix, bars, bannock and berries never freeze hard.
- **Clothes that wear out** (`src/sim/wear.ts`; rules 36): coat, boots and mittens wear with brush, rock, ice, slush and hard work, and worn they let in cold and wet. Drying them right beside a fire you have just stoked scorches them: you smell hot leather first, and have time to move them back. Cord and pitch mend them halfway, a cured hide or pelt nearly to new.
- **What rules 36 did to a run**: no new way to die, and no numbers on screen for any of it. In paired test plays (48 maps, three ways of playing) careful players last about 74 days where they lasted 77, and careless ones (80 plays) 46 as before.
- **Food from the country** (`src/sim/country.ts`): render fat into tallow at the fire (keeps, and doesn't draw the bear); pound 1,000 of jerky and 1,000 of tallow into pemmican; a stone-and-moss fat lamp lights your shelter for an evening (it counts as light for the long nights, takes the edge off a long evening, half as much beside a fire, and warms a debris hut a little). Three days of nearly one kind of food and meals of it cost a little morale; something different lifts you once a day. Every drop point has a beaver lodge 10-26 tiles away (snare wire on the run, checked twice a day, or the bow at dawn or dusk in open water; three beavers per colony). In the first 12 days a birch-bark call (needs a bow) can bring a bull at dawn or dusk, now and then an angry one. Between days 28 and 37 ravens mark a moose the wolves pulled down about 15 tiles from your drop point: cut frozen meat from it in daylight before they finish it.
- **Body**: work slows as you lose weight (10%, 15%, 20%), and a day of 2,500+ calories wins some of it back. Work in the dark with no fire is slower and riskier.
- **Mind**: isolation bites hardest in weeks two and three, then you settle into a rhythm. Repeating the same chore all day, and long evenings with nothing to do, wear you down. Comfort items help.
- **Fire**: a dead fire leaves coals for 90 minutes: you can still cook and boil on them, or blow them back to life with a stick. A fire you don't want (wrong spot, one too many) can be put out and scattered from its menu. Matches almost never fail; the ferro rod struggles in wet and wind.
- **Shelter**: a fire inside an A-frame or cabin burns slower, and the walls hold heat after it dies. Snow load wears them down: clear and re-chink with moss, or a storm can damage them. Cordage lashes a shelter down against storms. In the 3D game a cabin's door can be shut: a little warmer when it blows, and darker (the 2D game can't show it, so it isn't on the menu there).
- **Food**: snares need cover and work better baited and spread out; in winter they catch snowshoe hares. Nets fish best in deep water and foul with use (mend with cordage). Pull the net up to move it (half an hour, and wet hands), then set it again from the Build menu; once it's frozen in, only through a hole above it, and it can't go back under the ice. Days 22-26 the ice is thin: with an axe or hatchet you can chop a hole from the shore, at a risk. Hunting needs fresh tracks, dawn or dusk light, and quiet. A deer or moose has to be hauled out in trips and smoked in batches before scavengers get it. Salt cures food so it keeps and doesn't draw the bear.
- **Field medicine**: spruce pitch or a boiled-water wash for cuts and burns, spruce tea for a sick stomach, once the first-aid kit runs out.
- **Tip-ups**: once the lake freezes, set up to 3 baited lines on ice holes. The flag pops up when a fish bites; pull it before the fish works free (and takes the hook).
- **Camera**: 36 shots. Wildlife and the northern lights show up now and then; a photo of something new lifts morale, and photos appear in the journal, the end screen and the share card.
- **Fair luck online**: fish, hunt, snare, net and tip-up results come from the challenge seed, the day and the attempt number, not the place, so no drop point sits on luckier water: everyone's Nth cast of a day rolls the same dice.

## Online challenges

A challenge lasts one real week, and nothing counts after the deadline. Everyone plays whenever and as much as they like, alone at their own drop point (up to 12). There's no pace limit: you can play a whole run on the first day.

A host picks **Standard** or **Wild** when making a challenge. Wild adds bad luck that isn't your fault: everyone meets the same storms, cold snap, lean spell, bold bear and wolf night on the same days (with signs the day before), and now and then a rare personal misfortune (appendicitis, a falling limb, a septic wound, a bad fall) ends a run. Standard runs never see any of it.

The host can also add a **twist**, the same for everyone in the challenge and shown on the board:
- **Hard winter**: the season runs a week early (`HARD_LEAD`). The cold, the storms, snow cover, the ice, and the animals' winter (bears denning, wolves at kills, the lean late season) all come sooner; daylight and the day count don't change. Everything seasonal reads `Game.season` (the day plus the lead), not `Game.day`.
- **Lean year**: hunts, snares, the beaver and the moose call land `LEAN_YEAR` as often (`Game.gameLuck`). Fish and nets are as usual.
- **Light pack**: 7 kit items instead of 10 (`kitSize()`); each recommended kit has a 7-item version (`light` in `src/ui/kits.ts`), and `record_inputs` checks the count.

Like the mode, the twist comes only from the challenge row (`withMode`, the replay check), and practice runs never have one. Bot surveys at rules v21 (8 seeds; careful players with 2 drops each): hard winter costs about 4 days (careful 73.5, careless 45.5), a lean year about 3 for careful hunters and trappers and nothing for fishers (careful 74.7, careless 49.1), and a light pack about 12 for careful players and 4 for careless ones (careful 65.3, careless 45.7).

- Backend: [Supabase](https://supabase.com) with anonymous sign-ins. The project URL and publishable key are in `src/net/config.ts` (both are public by design).
- Database changes are Supabase CLI migrations in `supabase/migrations/` (timestamped, applied in order). Every file is safe to run more than once.
- Deploying them: the Supabase GitHub integration is connected to this repository and applies any new migration to the live database when it lands on `main`. So a migration is pushed only once the owner has approved it. Migrations that were run by hand in the SQL editor before that are listed in `supabase/applied-by-hand.txt`.
- Setting up a new Supabase project: run the migrations in order (with the CLI, or by pasting each file into the SQL editor), and turn on anonymous sign-ins (Authentication > Sign In / Providers).
- Watching: each game posts a short note when a day ends. Anyone who can see the standings sees the latest notes from everyone still out there (by drop point in blind challenges until there's a winner).
- End card: the end screen draws a shareable portrait image of the run (phones get the share sheet; elsewhere it downloads).
- Sound: procedural WebAudio in `src/ui/sound.ts` (wind, fire, loons, wolves); no audio files.
- Run replays: every run logs its inputs (`src/sim/replay.ts`), uploaded in chunks through `record_inputs`. Once a player is out, anyone in the challenge can read the log; boards replay it in a web worker and show ✓ when it lands on the reported result or ⚠ when it doesn't.
- The week's story (#120): once everyone in a challenge is out, the lobby tells each run in a few lines (fire, shelter, what they ate, trouble, good evenings, how it ended) with its photos. The facts come from replaying the run's log in the worker (`src/ui/story.ts`), so they're what really happened. Runs on other rules versions only get their ending.
- Camp tour (#124): "Visit camp" on a story card opens that player's camp as they left it, in daylight with the clock held. You can walk round and go in and out of shelters, but you can't do anything there. Nothing is saved.
- The server enforces the rules. Players can't edit their rows directly. Progress goes through `report_progress`, which only lets time go up, ignores anything after the deadline, and makes exits final. Wins go through `claim_win`. Event names come from your player row. Saves live in `player_saves`, which isn't broadcast in realtime.

## Saves

Saves are kept in localStorage, with a separate key for each challenge, and also on the server for online challenges. `SAVE_VERSION` is 3, and `migrateSave` in `src/sim/state.ts` upgrades older saves instead of discarding them. Fields added later get defaults in `fillDefaults`.

## How it's built

- `src/sim/`: the survival simulation in plain TypeScript, with no rendering code, so it can be tested and balanced from scripts.
  - `state.ts`: save-game types, new games, migration.
  - `game.ts`: the `Game` class: vitals, morale, actions, building, weather events and exits.
  - `balance.ts`: tuning knobs (morale rates, medical thresholds, fishing, gear wear).
  - `world.ts`: map generation and fair drop points. `climate.ts`: seasons and daily weather (cached per day).
  - Rule modules: `fire.ts`, `food.ts`, `camp.ts`, `wildlife.ts`, `raiders.ts`, `medical.ts`, `nights.ts`, `sight.ts`, `camera.ts`, and `wild.ts` / `wild-days.ts` for wild challenges.
  - `replay.ts` and `version.ts`: replaying a run from its input log, and the rules version every run is stamped with.
- `src/game/`: draws the world with [Phaser 4](https://phaser.io). All the art is generated in code (`src/game/art/`), at the screen density set in `textures.ts`; `tap.ts` is tap-to-walk and the tap menus.
- `src/ui/`: the HTML interface: title, kit picker, lobby, HUD, touch controls, menus and the end screen. `online.ts` keeps a run in sync with its challenge.
- `src/net/`: the Supabase backend and the local test backend.
- `tests/`: unit tests, a regression test file for each GitHub issue (`issueN.test.ts`, the oldest in `issues*.test.ts`), the bots that play whole runs (`bot.ts` careless, `expert.ts` careful, `fuzz.ts` anything on offer in any order, to check that a run holds together and replays) and the browser smoke test (`e2e/smoke.mjs`, `npm run e2e`).

Bugs and requests go in GitHub issues. They're picked up, reproduced, fixed and closed with a note on how the fix was checked.
