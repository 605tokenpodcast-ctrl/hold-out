/**
 * Balance knobs in one place. Per-minute rates unless noted.
 * After changing these, run tests/strategies.test.ts (owner's band: the careless bots average 30-55 days),
 * tests/expert.test.ts (expert bots 60-85 days a style) and tests/balance.test.ts.
 */

// Morale
export const ISOLATION_PER_MIN = 0.0022;      // base loss from being alone
/** Isolation bites harder through the second and third weeks, then you settle into a rhythm (issue #10). */
export function isolation(day: number): number {
  const peak = 14, high = 2.0, settled = 0.4, settleDays = 8;
  if (day <= peak) return 1 + (high - 1) * (day / peak);
  return Math.max(settled, high - (high - settled) * ((day - peak) / settleDays));
}
export const RESOLVE_DAMPING = 0.4;           // isolation multiplier while resolve lasts
export const HUNGER_MORALE = 0.0015;          // with an empty stomach
export const FIRE_MORALE = 0.0025;            // awake by a fire
export const FIRE_EVENING_MORALE = 0.006;     // awake by a fire, sheltered, 6-11 PM
export const FROSTBITE_MORALE = 0.0015;
export const MILESTONE_MORALE = -2;           // each marker of the weeks alone (game.ts)
export const CABIN_FEVER_MORALE = -2;         // per extra day of snow or blizzard
export const LOW_MORALE_WARN = 20;
export const FISH_MORALE = 4;                 // first fish of the day (later ones +1)
export const BIG_FISH_MORALE = 10;            // BIG_FISH_LB and up
export const BIG_FISH_LB = 8;

// Medical
export const CHECKIN_MIN_DAYS = 3;             // scheduled check-ins come 3-5 days apart
export const CHECKIN_MAX_DAYS = 5;
export const DESPAIR_WARN_MIN = 6 * 60;       // time at rock bottom before the medic warns
export const DESPAIR_PULL_MIN = 18 * 60;      // ...and before the psych pull
export const FROSTBITE_HEAL_MIN = 3 * 1440;
/** Per minute out in deep cold, chilled, with no shelter or fire (#34: was 0.002, about 11% an hour). */
export const FROSTBITE_CHANCE = 0.0005;

// ---- Metabolism and weight (#32) ----
/** Calories a minute per unit of activity: about 2,900 a day at rest awake, before cold. */
export const BURN_PER_ACTIVITY = 2.0;
/** Asleep the body burns this share. */
export const SLEEP_BURN = 0.7;
/** Starvation adaptation: burn drops by ADAPT_RATE × the share of weight lost, at most ADAPT_MAX. */
export const ADAPT_RATE = 0.6;
export const ADAPT_MAX = 0.15;
/** Share of body weight lost: a check-in flag, the medic's warning, and the pull. */
export const WEIGHT_FLAG = 0.22;
export const WEIGHT_WARN = 0.25;
export const WEIGHT_PULL = 0.30;

// ---- Body heat (#35, #36, #38) ----
/** Morale a minute: real cold (core under 95 °F) and a mild chill (under 97 °F). */
export const COLD_MORALE = 0.01;
export const CHILL_MORALE = 0.003;
/** Awake, hard work makes heat: the comfort line drops this much per unit of activity above 1, down to the floor. */
export const WORK_HEAT = 12;
export const WORK_COMFORT_FLOOR = 30;
/** Asleep you aren't tending the fire: it warms you at most this much. */
export const SLEEP_FIRE = 12;

// Water and food
export const RAW_WATER_ILLNESS = 0.05; // per raw drink (#33: 0.22 made the pot mandatory)
export const HOOK_SNAG = 0.12;
// Tip-ups (gameplay #5): set lines through the ice that fish while you do other things.
export const TIPUP_MAX = 3;
export const TIPUP_BITE = 2.2;        // x the season's rod rate, per setting
export const TIPUP_WINDOW = 600;      // a bite comes within this many minutes of setting
export const TIPUP_HOLD = 240;        // flag up longer than this and the fish often works free
export const TIPUP_LOSE_HOOK = 0.4;   // a fish that gets away takes the hook this often
export const TIPUP_ESCAPE = 0.12;     // a fish on a flag checked in time still works free this often
// Bone hooks (#46): carved from fish and game bones once the steel runs out. Weaker, and they break.
export const BONE_HOOK_MULT = 0.7;    // x the catch odds of a steel hook, rod and tip-up
export const BONE_HOOK_SNAG = 0.3;    // chance per rod session that it snaps (steel: HOOK_SNAG)
export const BONE_TIPUP_ESCAPE = 0.2; // a fish on a bone-hook flag checked in time works free this often
export const BONE_TIPUP_LOSE = 0.6;   // and takes the bone hook this often
export const BONE_MAX = 12;           // bones worth carrying
export const BONES_FISH = 1;          // per fish landed
export const BONES_BIG_GAME = 4;      // per deer or moose
export const BONE_HOOK_MIN = 45;      // carving with a knife (multi-tool or hatchet: BONE_HOOK_MIN_SLOW)
export const BONE_HOOK_MIN_SLOW = 60;
// Field medicine limits (issue #16).
export const REMEDY_COOLDOWN = 720;   // each remedy (wash, pitch, tea) once per 12 game hours
export const WASH_INFECTED = 600;     // minutes taken off an infected wound; it grows 720 per 12 h, so washing alone only slows it
export const PITCH_INFECTED = 960;    // pitch alone beats it slowly; pitch and washing together beat it in a few days
export const FIELD_CARE_FAIL = 0.5;   // chance a wash or pitch dressing doesn't clean a fresh cut (the first-aid kit always does)
export const TEA_ILLNESS = 0.6;       // tea multiplies the illness left

// Camera (gameplay #6).
export const FILM = 36;               // shots on the issued camera
export const SIGHT_CHANCE = 0.05;     // per waking daylight hour
export const AURORA_FROM = 6;         // days before the lights can show
export const AURORA_CHANCE = 0.12;    // per clear night
export const AURORA_MORALE = 3;       // just seeing them
export const PHOTO_NEW_MORALE = 6;    // first photo of a kind
export const PHOTO_MORALE = 2;        // a repeat (once a day)
export const FISH_RATE_BY_PHASE = [0.42, 0.32, 0.2, 0.18]; // late fall, first freeze, freeze-up, deep winter (#37: was 0.1)

// Gear wear
// Felling tools (owner, Dec 13: every kit pick needs a real pro and a real con).
// The axe is fastest per tree but hard, risky and loud; the saw cuts clean rounds (more logs per tree),
// steadily, safely and quietly but can't touch ice; the hatchet is slow on trees but light, handy and safer.
export type FellTool = 'axe' | 'saw' | 'hatchet';
export const FELL_MIN: Record<FellTool, number> = { axe: 60, saw: 80, hatchet: 80 };
export const FELL_WORK: Record<FellTool, number> = { axe: 3, saw: 2, hatchet: 2.5 }; // activity while felling
export const FELL_LOGS: Record<FellTool, number> = { axe: 4, saw: 5, hatchet: 4 };
export const FELL_DULL: Record<FellTool, number> = { axe: 8, saw: 4, hatchet: 8 };  // % sharpness lost per tree
export const FELL_CUT: Record<FellTool, number> = { axe: 0.03, saw: 0.005, hatchet: 0.02 }; // cut chance per tree, doubled when dull
export const FELL_NOISE: Record<FellTool, number> = { axe: 180, saw: 60, hatchet: 120 }; // minutes the game stays spooked
export const CACHE_REACH = 12;                // a food cache guards your food only within this many tiles of where you sleep
export const TARP_PER_STORM = 35;             // % tarp lost when a storm wrecks the lean-to

// Body and work (issue #10)
export const THIN_SLOW = [[0.2, 0.4], [0.15, 0.25], [0.1, 0.1]] as const; // [weight lost, extra work time]
export const REFEED_KCAL = 2500;              // a day this well fed halves the hunger slowdown
export const DARK_WORK = 1.15;                // work in the dark without a fire
export const DARK_INJURY = 1.5;               // cut/burn odds in the dark
export const THIN_INJURY = 1.3;               // ...and at 15%+ weight lost
export const BOREDOM_FREE = 4;                // the same chore this many times a day is fine
export const BOREDOM_MORALE = -1;             // each repeat after that
export const LONELY_NIGHT_FROM = 4;           // evenings alone start to bite from this day
export const LONELY_NIGHT_CHANCE = 0.25;
export const LONELY_NIGHT_MORALE = -3;
// #48: the long dark. Each hour of night past LONG_NIGHT_FROM costs LONG_NIGHT_MORALE, settled at midnight.
export const LONG_NIGHT_FROM = 13;            // the season's first nights don't count
export const LONG_NIGHT_MORALE = 0.5;
export const LONG_NIGHT_FIRE = 0.5;           // a fire by you for LONG_NIGHT_FIRE_MIN in the evening (6 PM to midnight)
export const LONG_NIGHT_FIRE_MIN = 60;
export const LONG_NIGHT_COMPANY = 0.5;        // harmonica, cards or journal that day
export const LONG_NIGHT_BUSY = 0.6;           // LONG_NIGHT_BUSY_MIN of work or walking that day
export const LONG_NIGHT_BUSY_MIN = 360;
export const LONG_NIGHT_BUSY_ACTIVITY = 1.2;  // #106: camp work counts (cooking, smoking, carving); standing about (1.1) and rest (1) don't

// Fishing and wildlife (issues #11, #12, #14)
export const NET_RATE_DEEP = 0.2;             // per fish roll, 3 rolls a check
export const NET_RATE_SHALLOW = 0.14;
export const NET_FOUL_PER_CHECK = 0.12;       // catch lost per check until mended
export const NET_FOUL_FLOOR = 0.35;
export const NET_THIN_ICE_LAST_DAY = 23;      // a net keeps fishing for the first days of thin ice
export const NET_UNDER_ICE = 0.5;               // a net worked through an ice hole fishes half as well (#37)
export const NET_PULL_MIN = 30;               // owner, Dec 16: haul the net in to move it (setting it again is the usual hour)
export const SNARE_PULL_MIN = 10;             // #125: pull up an intact snare and coil the wire to set it elsewhere
export const PUT_OUT_MIN = 10;                // owner, Dec 16: put out and scatter a fire you don't want (a cold pit: half that)
export const ICE_SKIN_MIN = 1440;             // once the lake is frozen solid, a hole left alone this long skins over (review #4)
export const ICE_RECHIP_MIN = 10;             // chipping it open again with an axe or hatchet (x2.5 with a pole)
export const SHORE_HOLE_FALL = 0.15;          // chance the shelf ice gives way while chopping from shore
/** Testing the ice from the bank (#43): minutes, the first solid day, and how many solid days the test is still offered. */
export const ICE_TEST_MIN = 5;
export const ICE_SOLID_DAY = 27;
export const ICE_TEST_SOLID_DAYS = 2;
export const BIG_GAME_TRACKS = 0.07;          // per hunt, with fresh tracks (0.13 after review #2; 0.07 since #112: the bow outlasted every other kit)
export const BIG_GAME_NO_TRACKS = 0.012;
export const TRACK_DENSITY = 0.2;             // share of fog chunks holding fresh tracks on a given day (was 0.14, review #2)
/** Deep winter (#37): from this day big game is scarcer (odds and tracks × LATE_GAME), but a moose keeps whole in the cold. */
export const LATE_GAME_DAY = 36;
export const LATE_GAME = 0.5;
// #112: the meat you can save from a kill (was 32,000 / 90,000, and 180,000 for a moose in deep winter): one arrow
// used to feed you for two months, so bow kits outlasted everything else by 10-14 days.
export const DEER_KCAL = 24000;
export const MOOSE_KCAL = 55000;
export const SMALL_GAME_BOW = 0.34;           // grouse/ptarmigan per hunt with a bow, before light and weather (was 0.28, review #2)
export const SMALL_GAME_SLING = 0.28;          // per 1 h slingshot hunt near camp: small game only, but quick to fit in (0.2 before #112)
export const HUNT_MIN = 180;
export const SLING_MIN = 60;
/**
 * Hands-on hunting (the 3D game). An animal shows itself exactly as often as a hunt pays off on the odds above,
 * so the best shot there is only draws level with them: aim can lose you an animal, never win you an extra one.
 */
export const STALK_FROM = 15;                 // minutes into a hunt an animal can first show...
export const STALK_SPAN: Record<string, number> = { bow: 100, sling: 30 }; // ...and over how long after that
export const ARROW_SEARCH_MIN = 20;           // looking for the arrow after a miss
export const TRAIL_MIN = 60;                  // following a blood trail
export const TRAIL_FOUND = 0.6;               // and how often there's an animal at the end of it
export const BIRD_SITS = 0.5;                 // a grouse that's missed sits tight for a second try, as they do
export const BIG_MISS_MORALE = -4;
export const TRAIL_LOST_MORALE = -7;
export const CARRY_KCAL = 8000;               // meat you can pack out per trip
export const SMOKE_BATCH = 6000;              // calories per 4 h smoking batch
export const SALT_BATCH = 3000;
export const SNARE_RATE = 0.3;
export const SNARE_BAIT = 1.6;
export const SNARE_CROWD = 0.4;               // odds divided by 1 + this per snare within 3 tiles

// Shelter and fire (issue #13)
export const FIRE_FULL = 900;                 // minutes of burning a fire can hold: more wood than that has no room
export const COAL_MIN = 90;                   // coals stay hot this long after the flames die
export const COAL_COOK = 1.5;                 // cooking on coals takes this much longer
export const SHELTER_FUEL = { aframe: 0.75, cabin: 0.6 } as Record<string, number>;
export const SHELTER_HOLD = { aframe: [150, 8], cabin: [300, 12] } as Record<string, [number, number]>; // [minutes, °F] after the fire dies
// Shelter life (owner, Dec 13): sitting out bad weather, and chores out of the wind.
export const WAIT_MIN = 120;                  // "Wait out the storm" in your shelter, minutes
export const INDOOR_CRAFT = 0.8;              // crafting in your shelter takes 20% less time
export const STORM_CRAFT = 1.25;              // crafting out in rain, snow, wind or a blizzard takes 25% longer
export const STORMY = ['rain', 'wind', 'snow', 'blizzard'];
// Kit that earns its slot (review #3).
export const KNIFE_KEEN = 1.18;               // #272: and one you keep keen on your own sharpening stone, a little less
export const KNIFE_YIELD = 1.15;              // a real knife fillets fish and dresses game with less waste
export const PIT_BURN = 0.8;                  // a shovel-dug fire pit: fuel lasts 25% longer
export const TARP_HOLD = 2;                   // a tarp roof holds the fire's heat twice as long...
export const TARP_DEBRIS_HOLD = [120, 6] as [number, number]; // ...and gives a debris hut a hold of its own
export const TARP_SNOW_WEAR = 0.5;            // snow slides off a tarp roof
export const TARP_ROOF_MIN = 20;
export const SHEET_DRY = 2;                   // ground sheet: dry out twice as fast in a shelter
export const SHEET_WET = 0.5;                 // and get half as wet sleeping out in the open
export const WEAR_SNOW = 20;                  // wear per snowy day (A-frame, cabin)
export const WEAR_DAY = 5;
export const WEAR_STORM_RISK = 60;            // neglected shelters past this can be damaged by storms

// Kit tradeoffs (owner, Dec 13).
export const TARP_PATCH = 35;                 // % tarp a multi-tool patch restores (one storm's worth)
/** Each patch leaves the tarp a little weaker: the most it can be patched back to drops this much (#30). */
export const TARP_PATCH_WEAR = 10;
export const ROPE_CUT_MIN = 15;               // unlaying 3 cordage from heavy rope (paracord: 5 min, any time)
export const PAN_BOIL: [number, number] = [15, 25]; // minutes to boil 1 L in the pan: lake water, snow
export const BAG_WET_LOSS = 0.1;              // sleeping bag loses this many °F per point of wetness (soaked: +8 instead of +18)
export const BLANKET_AWAKE = 3;               // wool blanket wrapped round you in your shelter, awake
export const TRAILMIX_MORALE = 1 / 400;       // morale per calorie of trail mix (4,000 cal: +10 in all)
export const BAR_WARMTH = 0.6 / 500;          // °F of core warmth per calorie of energy bar eaten while chilled
export const MUSIC_BEAR_MIN = 720;            // the harmonica keeps the bear off for this long
export const MUSIC_NOISE = 120;               // and spooks game nearby this long
export const JOURNAL_FADE = 0.96;             // journal's lift wears thin this slowly (other comforts: 0.88 a use)

// Shelter life fidelity (#29).
export const WAIT_COLD = 95.5;                // core °F: too cold to sit still
export const WAIT_THIRST = 15;                // hydration: too thirsty to sit still
export const WAIT_CONFINED = [-1, -1.5, -2, -3]; // morale for each storm wait the same day: cabin fever builds
export const WAIT_STORM_RUN = 1.5;            // and bites harder from the second snowbound day running
export const SHELTER_FIRE_RISK: Record<string, number> = { leanto: 0.001, debris: 0.004, aframe: 0.0015 }; // per hour a fire burns in or by it (a cabin's chimney takes the sparks)
export const FIRE_WATCHED = 0.25;             // awake beside the fire, you catch most sparks
export const SHELTER_FIRE_MORALE = -10;
export const SMOKE_CHANCE: Record<string, number> = { debris: 0.04, aframe: 0.03 }; // per hour inside a closed shelter with the fire going
export const SMOKE_MORALE = -2;               // at most once a day

// ---- Vitamin C (#39): gradual, preventable, never ends a run ----
export const VITC_DRAIN = 1.6;                  // per game day
export const VITC_BERRIES = 1 / 40;             // per calorie of berries eaten
export const VITC_ROOTS = 1 / 200;              // per calorie of cattail roots
export const VITC_TEA = 20;                     // a cup of spruce-needle tea
export const VITC_CHEW = 8;                     // chewing spruce tips
export const VITC_WARN = 40;                    // a one-time warning and a word from the medic
/** [below, extra work time, extra morale drain a minute] */
export const VITC_STAGES = [[10, 0.2, 0.004], [25, 0.1, 0.002]] as const;

// ---- Fat (#40): a lean diet makes you starve while you eat; never ends a run ----
/** Share of a food's calories that is fat (or starch, which spares protein the same way). */
export const FAT_SHARE: Record<string, number> = {
  fish_raw: 0.13, fish_cooked: 0.13, fish_dried: 0.13, fish_salted: 0.13,
  meat_raw: 0.03, meat_cooked: 0.03, meat_dried: 0.03, meat_salted: 0.03,
  fat: 1, tallow: 1, pemmican: 0.6, trailmix: 0.8, bars: 0.8, bannock: 0.9, broth: 0.28,
  berries: 0.9, roots: 0.9, mushrooms: 0.3,
};
/** Fat and marrow from a big-game kill: this share of its calories goes to the fat stack. */
export const GAME_FAT: Record<string, number> = { deer: 0.08, moose: 0.06 };
/** #271: and from a fish of BIG_FISH_LB and up: the fat along its belly, and the roe. */
export const FISH_FAT = 0.06;
export const LEAN_SHARE = 0.1;                  // a day under this share of fat (having eaten 1,000+) is a lean day
export const LEAN_MIN_KCAL = 1000;
export const LEAN_RECOVER = 2;                  // a good day takes this many lean days off
export const LEAN_WARN = 6;
/** [lean days, share absorbed, thirst ×, extra morale drain a minute, how much sooner you tire ×]; never below 0.8 absorbed, and (#271) the drain stops at LEAN_FLOOR. */
export const LEAN_STAGES = [[20, 0.8, 1.35, 0.005, 1.3], [14, 0.8, 1.25, 0.004, 1.15], [10, 0.88, 1.1, 0.0015, 1]] as const;
export const LEAN_FLOOR = 25;

// ---- Build sites (#42): where you build matters, and the site read says so before you commit ----
export const SITE_WIND = 0.5;                   // share of the day's wind chill that reaches into a shelter on a fully open site
export const SITE_STORM = 0.5;                  // storm wreck odds × (1 + this × exposure)
/** #113: a site still matters once the cabin is up. A sheltered site (study: still air) and seeping ground cost nothing more. */
export const SITE_STILL = 0.3;                  // exposure below this is still air; above it the site is open by (e - this) / (1 - this)
export const SITE_WIND_CABIN = 0.6;             // share of the open site's draft that still finds the gaps in a chinked cabin
export const DOOR_WIND = 0.2;                   // #245: share of the day's wind chill that a cabin's door keeps out when it's shut
export const SITE_FUEL = 0.8;                   // a sheltered fire on a fully open site burns this much faster in a blizzard (less in lighter wind, a quarter of it when calm)
export const SITE_DAMP_WEAR = 1.5;              // soaked ground wears an A-frame's or cabin's chinking this much faster
export const SITE_DAMP_DRY = 0.8;               // damp ground slows drying out in a shelter by up to this share
export const SITE_DAMP_RAIN = 0.1;              // wetness a minute while you sleep on wet ground in the rain
export const SHEET_SITE = 0.5;                  // a ground sheet halves the damp-ground penalty
export const SNAG_FALL = 0.25;                  // on a wind or blizzard day, a snag within 2 tiles comes down on a shelter
export const SNAG_FELL_MIN = 40;
export const SNAG_LOGS = 4;

// #100: hungry-season raiders (src/sim/raiders.ts). Sign first, then a loss only if you leave it out.
export const RAIDER_DAY = 28;               // from the lean late season (when the wolves used to start)
export const RAIDER_FIND = 0.4;             // chance a night that something finds what you left out
export const RAIDER_SIGN_NIGHTS = 2;        // found on night N: sign that night and the next, a loss from N+2
export const RAIDER_WOLVERINE = 0.2;        // share of finds that are a wolverine (rare: under 1 in 4)
export const RAIDER_WOLVES = 0.3;           // share that are wolves; the rest are martens
export const RAIDER_SNARE_STALE = 1440;     // a snare unchecked this long (minutes) draws them
export const RAIDER_FRESH_MIN = 400;        // fresh food (cal) left out with no cache in reach draws them
export const RAIDER_TAKE_MARTEN = 0.15;     // share of uncached fresh food a marten takes in a night
export const RAIDER_TAKE_BIG = 0.3;         // a wolverine or wolves
export const RAIDER_CARCASS_MARTEN = 0.1;   // extra share of a kill left out
export const RAIDER_CARCASS_BIG = 0.25;
export const RAIDER_STING = 2;              // morale, only on an actual loss

// ---- Wild challenges (#117): an opt-in challenge kind where bad luck can end a run. Suggested defaults, for the owner to tune ----
/**
 * Shared events, the same for everyone in a wild challenge on the same in-game day:
 * [kind, earliest start day, latest start day, shortest, longest] (days; a bear or wolf "night" is the 2 AM of its day).
 * Placed in this order from a pure hash of the challenge seed, never overlapping (a clash moves the later one on).
 */
export const WILD_EVENTS = [
  ['storm', 12, 26, 3, 4], ['bear', 8, 20, 1, 1], ['snap', 20, 40, 3, 3], ['lean', 10, 40, 3, 3], ['storm', 32, 45, 3, 4], ['wolves', 32, 50, 1, 1],
] as const;
export const WILD_SNAP = 12;                  // a cold snap takes this off the day's high (and low), clear and still
export const WILD_LEAN = 0.4;                 // in a lean spell fish, nets, tip-ups, snares and hunts land this share as often
export const WILD_PREDATOR_FIRE = 0.04;       // the bold bear (or wolf) night: chance it charges with a fire burning by you
export const WILD_PREDATOR_DARK = 0.12;       // ... and with no fire (the standard bear's figure)
/** Personal misfortunes (nobody's fault), per in-game day from WILD_FROM_DAY: about 0.14% a day in all. */
export const WILD_FROM_DAY = 4;
export const WILD_APPENDIX = 0.0004;          // appendicitis: an ache for half a day or more, then a medical pull
export const WILD_WIDOWMAKER = 0.0004;        // a dead limb comes down: only on a day you fell a tree
export const WILD_SEPSIS = 0.0003;            // a wound goes septic: only with an open cut or burn at the start of the day
export const WILD_BROKEN_LEG = 0.0003;        // a bad fall: only on a day you cross rock or deep snow

/** Challenge twists (#117, owner approved Dec 15): picked by the host, the same for everyone in the challenge. */
export const HARD_LEAD = 7;                   // hard winter: the season (cold, storms, snow, ice, the animals' winter) runs a week early
export const LEAN_YEAR = 0.5;                 // lean year: hunts, snares, the beaver and the moose call land this share as often (fish don't change)
export const LIGHT_KIT_SIZE = 7;              // light pack: kit items you bring instead of 10

// ---- Winter dangers and gear (owner's picks from the ideas list, Dec 15) ----
/** #77 Sweat and layers: hard work with your coat done up, warmer than the work needs, soaks your base layer. */
export const COAT_OPEN_WARMTH = 6;            // clothing warmth with the coat open (closed: 15)
export const SWEAT_ACTIVITY = 2.4;            // work at least this hard makes you sweat
export const SWEAT_MARGIN = 6;                // °F above the work's comfort before you sweat
export const SWEAT_RATE = 0.14;               // wetness a minute at full sweat (15 °F or more over)
/** #81 Snow blindness: glare off sunlit snow on a clear day, out of your shelter. Minutes of glare, by the ground you stand on. */
export const GLARE_SNOW = 0.5;                // snow cover from which the glare can hurt
export const GLARE_GROUND: Record<number, number> = { 0: 2, 1: 2, 2: 1.3, 3: 1, 4: 0.35, 5: 1.3, 6: 1, 7: 1 }; // by Tile: open ice worst, timber shades
export const GLARE_WARN = 150;                // your eyes ache (a warning, once a day)
export const GLARE_BLIND = 290;               // snow-blind
export const GLARE_GOGGLES = 0.1;             // slit goggles let this share through
export const SNOW_BLIND_MIN = 1.5 * 1440;     // how long it lasts (heals twice as fast in the dark or in your shelter)
export const SNOW_BLIND_WORK = 1.35;          // chores take this much longer, working half by feel
export const SNOW_BLIND_SIGHT = 0.45;         // how far you can see
export const SNOW_BLIND_MORALE = 0.002;
export const GOGGLES_MIN = 40;
/** #68 Ice picks: through thin ice with picks round your neck, you usually claw yourself out. */
export const ICEPICK_SAVE = 0.85;
export const ICEPICK_MIN = 30;
export const ICE_FALL_CORE = 2.5;             // °F of core heat the water takes
export const ICE_FALL_MORALE = -12;
/** #101 Overflow: water seeps up under the snow on the lake ice, and the slush soaks your boots. */
export const OVERFLOW_SNOW = 0.5;             // snow cover from which the weight of snow pushes water up
export const OVERFLOW_PER_MIL = 30;           // of lake tiles (fixed per seed)
export const OVERFLOW_WET = 35;               // wetness (snowshoes: half)
export const OVERFLOW_MORALE = -3;
/** #58 Bear spray: drives off one bear or wolf visit. A can that slept out in the deep cold often fails. */
export const SPRAY_COLD = 10;                 // °F air at night below which a can not kept in your bag may fail
export const SPRAY_COLD_FAIL = 0.6;
export const SPRAY_MORALE = -6;               // still a fright (a visit you lie through costs -15)
/** #104 Breaking trail: deep fresh snow is slow, hard going; a path you walk again and again packs down. */
export const TRAIL_SNOW = 0.3;                // snow cover from which your steps pack a path
export const TRAIL_MAX = 6;
export const TRAIL_PACKED = 3;                // a path walked this many times is packed: no snow slowdown on it
export const TRAIL_SNOWFALL = 2;              // a snowy day buries this much of the packing (a blizzard 3)
export const TRAIL_BREAK_EFFORT = 2.4;        // activity walking unpacked snow deeper than TRAIL_DEEP (snowshoes: 1.9; packed or shallow: 1.5)
export const TRAIL_DEEP = 0.5;

// ---- Food from the country (owner's picks, Dec 15) ----
/** #53 Tallow and pemmican: render fat into tallow that keeps and doesn't smell; pound jerky and tallow into pemmican. */
export const RENDER_BATCH = 1500;             // cal of fat rendered at a time
export const RENDER_KEEP = 0.95;              // share kept as tallow
export const PEMMICAN_BATCH = 2000;           // cal of pemmican a pounding makes (half jerky, half tallow)
export const PEMMICAN_MORALE = 2;
/** #72 Fat lamp: a stone, a moss wick and tallow; an evening's light in your shelter. */
export const LAMP_TALLOW = 60;                // cal of tallow an evening burns (#273: was 120)
export const LAMP_MIN = 300;                  // minutes one filling lasts
export const LAMP_MORALE = 0.002;             // a minute, awake in your shelter by its light
export const LAMP_LONG = 0.005;               // #273: that, on the long nights of winter: never as good as a fire (FIRE_EVENING_MORALE)
export const LAMP_LONG_HOURS = 2;             // hours of night beyond the season's first (nights.ts) that make a night long
export const LAMP_BY_FIRE = 0.5;              // x it with a fire going too
export const LAMP_WARMTH = 3;                 // °F in a small shelter (debris hut, quinzhee)
/** #56 Food boredom: three days of one kind of food (most of what you ate) and it gets hard to face. */
export const BORED_DAYS = 3;
export const BORED_SHARE = 0.85;
export const BORED_MIN_KCAL = 3000;           // eaten over those days, before it counts
export const BORED_MORALE = -1;               // a meal of it (the first two of a day)
export const CHANGE_MORALE = 3;               // a meal of something else while bored (once a day)
/** #33 Moose rut: in the first days of the season a bull answers a birch-bark call at dawn or dusk. */
export const RUT_LAST_DAY = 12;
export const MOOSE_CALL = 0.03;               // a bull comes in and you get your shot (per call, before weather and noise)
export const BULL_CHARGE = 0.04;              // a bull comes in angry
export const CALL_MIN = 120;
/** #24 Beaver: a lodge near every drop; snare wire on the run, or the bow at dusk. */
export const BEAVER_WIRE = 0.13;              // per check (12 h apart) in open water
export const BEAVER_WIRE_ICE = 0.09;          // set under the ice by the lodge
export const BEAVER_BOW = 0.1;                // per dusk wait with the bow (open water)
export const BEAVER_KCAL = 5000;              // meat from one beaver, dressed with a knife
export const BEAVER_FAT = 1500;               // and the fat of its tail
export const BEAVER_MAX = 3;                  // what a colony can spare
export const BEAVER_WIRE_LOST = 0.05;         // a beaver chews through the wire (it's gone)
/** #41 Ravens to a wolf kill: from late in the season, ravens over the timber mark where wolves pulled down a moose. */
export const WOLFKILL_FROM = 28;              // earliest day (each seed picks its own, up to 10 days later)
export const WOLFKILL_KCAL = 12000;           // what's left on it when the ravens find it
export const WOLFKILL_TAKE = 0.3;             // the wolves eat this share a night
export const WOLFKILL_TRIP = 4000;            // frozen meat you can cut and carry in one go
export const WOLFKILL_WOLVES_DAY = 0.2;       // the wolves are on it when you get there: by day
export const WOLFKILL_WOLVES_DIM = 0.5;       // at dawn, dusk or night
export const WOLFKILL_SCARE = -6;

// ---- Snow shelter and long evenings (owner's picks, Dec 15) ----
// #13 quinzhee
export const QUINZHEE_SNOW = 0.7;              // snow cover it takes (snowCover(day), about day 22 on)
export const QUINZHEE_HEAP = 150;              // minutes of work to heap the mound (the first half)
export const QUINZHEE_SETTLE = 180;            // the heap has to settle before you hollow it
export const QUINZHEE_SHOVEL = 0.6;            // a shovel does the work in this share of the time
export const QUINZHEE_INSIDE = 26;             // °F inside on your body heat, whatever the cold outside
export const QUINZHEE_MIN_WARMTH = 18;         // in mild weather it's no warmer than a debris hut
export const QUINZHEE_STALE_MORALE = -8;       // a night with no air hole: a pounding head
export const QUINZHEE_STALE_FATIGUE = 20;
// #89 carving, #90 the camp companion
export const CARVE_MIN = 60;
export const CARVE_LIFT = 5;                   // like the journal (7), a little less; fades with use
export const CARVE_FADE = 0.94;
export const CARVE_FROM_HOUR = 16;
export const TALK_LIFT = 3;
export const TALK_FADE = 0.9;
export const COMPANION_ISOLATION = 0.9;        // isolation wears this much less once the figure sits by your fire
// #145 finding your way: a blaze on a tree, a cairn in the open
export const BLAZE_MIN = 2;
export const BLAZE_BLADES = ['knife', 'hatchet', 'axe', 'saw'];
export const CAIRN_MAX = 16;                   // standing cairns at once
// #147 hauling back to camp: heavy and bulky loads take longer the further they come
export const HAUL_FREE_TILES = 8;              // no extra time this close to camp
export const HAUL_HEAVY_MIN = 2.5;             // min per tile past that: a felled tree, a snag, a quarter of meat
export const HAUL_BULKY_MIN = 1.2;             // min per tile: stones, deadfall, boughs, moss
export const HAUL_HEAVY_CAP = 90;              // at most this much extra, however far
export const HAUL_BULKY_CAP = 45;
export const HAUL_DEEP = 1.4;                  // in deep snow (snow cover over 0.6)
export const HAUL_NOTE = 15;                   // a long haul gets a line in the log from this many extra minutes

// ---- Deep winter, step 1: the sky and the weather (owner, Dec 25). Nothing in it makes camp warmer or better fed ----
/** [what, earliest first day, latest, shortest, longest, days clear of the one before], by the season's day (a hard winter: a week early). */
export const DEEP_WINTER = [['cold', 40, 50, 3, 3, 0], ['thaw', 56, 65, 2, 2, 2], ['cold', 66, 76, 4, 5, 3]] as const;
/** What each of those days does to the season's high (°F); the thaw has its own, THAW_HIGH. */
export const WINTER_MARK_HIGH = { eve: 0, cold: -12, breaks: 8, warming: 14, thaw: 0, set: 18 };
export const THAW_HIGH = 37;                  // give or take a degree or two
export const THAW_NIGHT = 4;                  // and the nights are hardly colder: the warm wind blows through them
export const CRUST_DAYS = 3;                  // the snow holds off at least this long after a thaw, so its crust lasts
/** The light comes back: hours of day gained since midwinter = days x (LIGHT_BACK + days x LIGHT_FASTER): about 7 hours of day by day 60, 9 by day 90. */
export const LIGHT_BACK = 0.02788;
export const LIGHT_FASTER = 0.000485;
export const LIGHT_MOST = 12;                 // and never more daylight than this
/** A bright moon (0..1: how much of it is lit, by how high it stands) under a clear sky, over snow this deep, is light enough to walk and work by. */
export const MOON_BRIGHT = 0.65;              // three or four nights a month have a couple of waking hours of it
export const MOON_SNOW = 0.5;
export const MOON_SIGHT = 0.5;                // by it you see about as far as at sunset (0 day .. 1 full dark)
export const MIDWINTER_MORALE = 2;            // the shortest day is behind you
export const SUN_DOOR_DAY = 70;               // from about here the noon sun clears the trees and reaches your door
export const SUN_DOOR_MORALE = 3;
/** A cold spell: the fire eats more, frostbite comes sooner, the slush on the lake freezes solid, clear nights bring the northern lights oftener. */
export const COLD_FUEL = 1.25;                // x how fast every fire burns
export const COLD_FROSTBITE = 3;              // x FROSTBITE_CHANCE, and from
export const COLD_FROSTBITE_CORE = 96;        // ... this body heat down (else 95)
export const COLD_AURORA = 2;                 // x AURORA_CHANCE
/** The day it breaks, everything that lay low is about: snares and hunts pay this much oftener, and there are more tracks. */
export const MOVING_FOOD = 1.5;
export const MOVING_TRACKS = 2;
/** The thaw: from this air on (°F) the snow lets go of its water. Out of doors with no fire you get wet, the slush spreads, and a snow shelter sags and drips. */
export const THAW_DRIPS = 33;
export const THAW_WET = 0.1;                  // wetness a minute out of doors, away from a fire (rain: 0.25)
export const THAW_SLUSH = 120;                // per mil of lake tiles (else OVERFLOW_PER_MIL)
export const THAW_SAG = 40;                   // a quinzhee's wear for each day of it
export const THAW_DRIP_IN = 0.04;             // wetness a minute inside one
export const SAG_MEND_FROM = 25;              // the wear from which you can heap fresh snow on it
export const SAG_MEND_MIN = 45;               // (a shovel is quicker, as it is for building one)
/** The crust it leaves, till the next snowfall: you walk anywhere as on a packed path. So do the wolves, and it's loud underfoot. */
export const CRUST_RAIDERS = 0.6;             // RAIDER_FIND on the crust
export const CRUST_WOLVES = 0.6;              // RAIDER_WOLVES
export const CRUST_LOUD = 0.7;                // x the odds of a hunt

// ---------- Deep winter, step 2: the far country (owner, Dec 26) ----------
/** The snow keeps building: from this season day it's deep, and off your own packed paths it's slow and hard even on snowshoes. */
export const DEEP_SNOW_DAY = 48;
export const DEEP_SHOES = 0.7;                // walking speed off a path: on snowshoes, and wading without them
export const DEEP_WADE = 0.4;
export const DEEP_SHOES_EFFORT = 2.2;
export const DEEP_WADE_EFFORT = 2.9;
export const HAUL_DEEPER = 2;                 // x the time of a load brought home off a path (HAUL_DEEP before that)
export const HAUL_DEEPER_CAP = 1.5;           // and x the most it can take
export const ROAD_GAPS = 4;                   // tiles of loose snow a way home may still have in it
/** The moose yard: one for each drop, this far off (tiles, nearest and furthest). */
export const YARD_DAY = 50;
export const YARD_FAR: [number, number] = [36, 54];
export const YARD_R = 6;                      // the trodden ground itself: hunt it from in here
export const YARD_NEAR = 14;                  // and how near you have to stay for them to get used to you
export const YARD_SETTLE = 600;               // minutes till they do: a night out
export const YARD_HUNT_MIN = 120;             // no looking for tracks: you know where they are
export const YARD_WARY = 0.5;                 // x the odds until then
export const YARD_ODDS = 3;                    // x BIG_GAME_TRACKS, all winter (LATE_GAME is for the rest of the country)
export const YARD_CRUST = 1.4;                // a moose breaks through the crust, you don't (elsewhere CRUST_LOUD)
export const YARD_MOOSE = 2;                  // all it can spare
export const YARD_SHY_DAYS = 8;               // after a kill the rest keep away this long
export const YARD_HOME = 0.3;                 // x the fresh tracks and the big game everywhere else
export const YARD_FOUND_MORALE = 8;
export const RAVENS_EVERY = 3;                // days between the mornings you notice the ravens
/** The toboggan. */
export const SLED_PACKS = 2;                  // walks' worth of packing in one, with it behind you
export const SLED_DAY = 40;                   // from this season day you can start on it, of an evening
export const SLED_EVENINGS = 4;
export const SLED_MIN = 90;
export const SLED_LOADS = 3;                  // loads it brings home in one, on a hard way
export const SLED_BUTCHER = 45;               // minutes more to cut and lash on the other two
export const SLED_LIFT = 4;                   // an evening's work with your hands
export const SLED_DONE_MORALE = 12;
/** The trapline: runs worn deep in the snow, and ground that thins out where you catch. */
export const RUN_CLEAR = 12;                  // tiles round the drop that hares keep out of
export const RUN_CELL = 12;                   // about one runway in each square this wide
export const RUN_SHARE = 0.75;
export const RUN_LENGTH: [number, number] = [7, 12];
export const RUN_ODDS = 1.5;                  // x a snare's odds on a runway (SNARE_TOP still holds)
export const SNARE_TOP = 0.75;
export const THIN = 0.7;                      // x a snare's odds for each hare caught close by lately
export const THIN_R = 8;
export const THIN_DAYS = 14;
export const THIN_FLOOR = 0.25;
export const CORD_SNARE_COST = 1;             // cordage in a snare of twisted cord: for a runway only, for when the wire is gone or you never had any
export const CORD_SNARE_MIN = 40;
export const CORD_BITE = 0.3;                 // a hare caught in one bites through it this often

// ---------- Deep winter, step 3: the mind (owner, Dec 26) ----------
/** From this day of the run, days in a row that never leave camp wear on you: nothing for the first few, then a step more each day. */
export const MIND_FROM = 40;
export const MIND_FREE = 3;
export const MIND_STEP = 2;                   // spirits a day, taken at midnight
export const MIND_MOST = 20;
export const MIND_FLOOR = 25;                 // and never below this: walls alone don't break anyone
export const MIND_GONE = 8;                   // days past those till it shows and sounds as bad as it gets
/** What counts as getting out: this long in a day, awake, this many tiles from where you last slept and from any roof of yours. A hunt counts for as long as it takes. */
export const MIND_TRIP = 30;
export const MIND_FAR = 14;
/** New country: this many squares of this many tiles in a day, that you had never walked into. */
export const MIND_CELL = 8;
export const MIND_NEW = 3;
export const MIND_NEW_MORALE = 6;
/** Work big enough that finishing it counts (minutes: a shelter or a food cache, not a rack or a snare). */
export const MIND_WORK = 180;
export const MIND_SEEN = 5;                   // days in a row from which the medics see it on you

// ---------- Rules v35 (owner's issues #267 to #273 and #286 to #288, Dec 27) ----------
/** #268: smoke that stays in a cabin with the door shut on a fire. Minutes till it's as thick as it gets; to clear with the door open; to settle shut in with no fire. */
export const STALE_FULL = 360;
export const STALE_CLEAR = 20;
export const STALE_SETTLE = 1440;
export const STALE_GAPS = 0.6;                // a cabin with its chinking gone draws this much of it out by itself
export const STALE_BAD = 0.5;                 // from here you notice
export const STALE_MORALE = 0.003;            // a minute awake in the thick of it: less than the evening's fire gives you
export const STALE_SLEEP = 0.12;              // share of your rest it takes
export const STALE_WAKE = 2;                  // spirits, for a night of it
export const STALE_FLOOR = 25;                // and none of it below this: smoke alone breaks nobody
/** #269: in deep cold a cabin loses warmth before dawn. Hours it starts, is at its worst and is over; the air (°F) it takes, and at its fullest. */
export const DAWN_HOURS = [2, 5, 8] as const;
export const DAWN_COLD_FROM = -18;
export const DAWN_COLD_FULL = -38;
export const DAWN_LOSS = 14;                  // °F, with the hearth long dead
export const DAWN_HELD = 0.5;                 // x that while the walls still hold the fire's heat
export const DAWN_BURNING = 0.2;              // and with it still burning
export const DAWN_SAID = 0.4;                 // how bitter it has to have been to be worth a word
export const DAWN_FELT = 50;                  // °F as you felt it in bed: under this it was a cold end to the night
/** #270: fishing on at the same open hole in the ice. Minutes away that still count as staying; what each spell on end adds to the odds, and how many of them do. */
export const SIT_GAP = 30;
export const SIT_LIFT = 0.12;
export const SIT_MOST = 3;
/** #272: one more use each. A shovel clears the snow off the ice before you chop: [x the minutes, how hard it is]. */
export const SHOVEL_ICE = [0.75, 2.4] as const;
export const WIRE_LEFT = 0.5;                 // how often a snare that's pulled loose leaves its wire behind, twisted: pliers can save that
/** A broth of fish thickened with flour, eaten by the fire: the most fish (cal) in one, the flour, and how much water it puts in you. */
export const BROTH_FISH = 500;
export const BROTH_FLOUR = 120;
export const BROTH_DRINK = 25;
export const BROTH_MORALE = 2;               // the first of the day
/** #286: dreams, on waking from this long a sleep (minutes): from this day, or sooner once you've lost this share of your weight; one night in so many, and never closer together than this (days). */
export const DREAM_SLEEP = 240;
export const DREAM_DAY = 42;
export const DREAM_HUNGRY_DAY = 21;
export const DREAM_THIN = 0.1;
export const DREAM_ODDS = 5;
export const DREAM_GAP = 5;
/** #287: your face in still water: from this day, and once you've lost these shares of your weight (once for each). */
export const FACE_DAY = 21;
export const FACE_THIN = [0.1, 0.18] as const;
/** #288: a word that won't come: from this day, so many times in a run and so many days apart; one quiet hour in so many, and in fewer when you're low or have been shut in at camp. */
export const WORD_DAY = 45;
export const WORD_TIMES = 2;
export const WORD_GAP = 12;
export const WORD_ODDS = 60;
export const WORD_ODDS_LOW = 20;
export const WORD_LOW = 45;
