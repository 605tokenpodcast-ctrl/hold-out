import { LIGHT_KIT_SIZE } from './balance';
// Static game data: the kit list, food values and build recipes.

export type KitCategory = 'Tools' | 'Fire and cooking' | 'Food getting' | 'Shelter' | 'Sleep' | 'Food' | 'Comfort';

export interface KitItem {
  id: string;
  name: string;
  category: KitCategory;
  /** What it's good for. */
  pro: string;
  /** What it costs you or can't do (owner, Dec 13: every pick has a real pro and a real con). */
  con: string;
  /** Both together, for tooltips and search. */
  desc: string;
}

type KitEntry = Omit<KitItem, 'desc'>;
const ITEMS: KitEntry[] = [
  { id: 'axe', name: 'Axe', category: 'Tools', pro: 'Fells a tree in 60 min, chops ice holes and builds a log cabin.', con: 'Hard, risky work: the blade most likely to cut you, it dulls fastest, and the chopping spooks game for 3 hours.' },
  { id: 'saw', name: 'Bow saw', category: 'Tools', pro: 'Cuts clean rounds: 5 logs a tree instead of 4. Steady, quiet work that burns fewer calories, rarely cuts you and stays sharp twice as long. Builds a log cabin.', con: 'Slower per tree (80 min), and it can\'t cut ice holes.' },
  { id: 'hatchet', name: 'Hatchet', category: 'Tools', pro: 'Chops ice holes, carves like a knife (a fishing spear), and limbs deadfall: always a log and extra sticks. Lighter, safer work than the axe.', con: 'Slower on a standing tree (80 min), and too small for a log cabin.' },
  { id: 'knife', name: 'Knife', category: 'Tools', pro: 'Fillets fish and dresses game cleanly: 15% more calories from every catch. Carves a fishing spear in 40 min, or a bone hook in 45, so you keep fishing once the steel hooks are gone.', con: 'Just a blade: nothing to mend gear or pick a wound clean with.' },
  { id: 'multitool', name: 'Multi-tool', category: 'Tools', pro: 'Tweezers and scissors: washing or pitch on a fresh cut always cleans it. The awl patches a storm-torn tarp. Carves a fishing spear and bone hooks too.', con: 'No extra calories from your catch, and carving is slower (60 min).' },
  { id: 'shovel', name: 'Folding shovel', category: 'Tools', pro: 'Digs a fire pit, so your fires burn 25% longer. Banks snow around your shelter once the snow is deep (+5 °F inside).', con: 'No use until you have a fire going, and the banking waits for deep snow.' },
  { id: 'spray', name: 'Bear spray', category: 'Tools', pro: 'One blast drives off a bear, or wolves, that come into camp in the night: no charge, and your food stays safe.', con: 'One can, one use. In the deep cold a can that sleeps out often only sputters; it works if it sleeps in your sleeping bag.' },
  { id: 'stone', name: 'Sharpening stone', category: 'Tools', pro: 'Felling trees is 20% faster, and sharpening is quicker with no stone to find.', con: 'Only worth it if you fell a lot of trees; you can sharpen on a rock you find, just slower.' },

  { id: 'pot', name: 'Cooking pot', category: 'Fire and cooking', pro: 'Boils 2 L of water at a time, carries lake water back to camp, and makes stews (+10% calories) and spruce-needle tea.', con: 'Slow cooking: 15 min per 1,000 calories.' },
  { id: 'pan', name: 'Frying pan', category: 'Fire and cooking', pro: 'Cooks fish and meat twice as fast, and a fried meal lifts morale more. Boils water 1 L at a time.', con: 'No stews or tea, and it can\'t carry water: boil only at a fire by open water, or on snow.' },
  { id: 'ferro2', name: 'Spare ferro rod', category: 'Fire and cooking', pro: 'A second, thicker rod. Its fat sparks catch far more often in wet or windy weather, and there is still metal on it when the first has worn away.', con: 'No quicker than the rod you already get, and no help in fair weather till that one is gone.' },
  { id: 'matches', name: 'Waterproof matches', category: 'Fire and cooking', pro: 'A box of 30. Fast fire starts (5 min instead of 15) that almost never fail in rain, snow or wind, and every one saves wear on your ferro rod.', con: 'Once they\'re gone, they\'re gone.' },

  { id: 'line', name: 'Fishing line and hooks', category: 'Food getting', pro: 'Comes with 10 hooks. Fish from shore or through an ice hole, and set tip-ups in winter. When the steel runs out, carve bone hooks from your catch.', con: 'Snags will take some hooks, and bone ones catch less and break more. You have to sit there fishing.' },
  { id: 'net', name: 'Gill net', category: 'Food getting', pro: 'Set it in open water and it fishes while you do other things. Check it daily.', con: 'A storm can rip it away. Under the ice it fishes half as well, and only through a hole you chop right above it.' },
  { id: 'bow', name: 'Bow and arrows', category: 'Food getting', pro: 'The only way to take a deer or moose: follow fresh tracks at dawn or dusk. Grouse and ptarmigan too.', con: 'Long, tiring 3 h stalks, and big game is rare. Nine arrows, and every miss can lose or snap one.' },
  { id: 'snare', name: 'Snare wire', category: 'Food getting', pro: 'Wire for 8 snares (up to 6 set at once) for rabbits, squirrels and, in winter, snowshoe hares. Set them in cover, bait them, and they catch while you do other things.', con: 'A round of checks every day, and a wolf or something big can wreck a snare, wire and all.' },
  { id: 'slingshot', name: 'Slingshot', category: 'Food getting', pro: 'Quick 1 h hunts for grouse (ptarmigan in winter) near camp, easy to fit between chores.', con: 'Small game only, and a poorer shot than the bow.' },

  { id: 'tarp', name: 'Tarp', category: 'Shelter', pro: 'A quick lean-to (45 min, +12 °F) that keeps the rain off. Later, stretch it over an A-frame or debris hut roof: it holds the fire\'s heat twice as long and sheds snow.', con: 'A bad storm can shred it.' },
  { id: 'paracord', name: 'Paracord', category: 'Shelter', pro: 'Cordage for racks, caches, lashings and net repairs: cut 3 in 5 min, whenever you need it.', con: '24 cordage in all, less than the rope.' },
  { id: 'groundsheet', name: 'Ground sheet', category: 'Shelter', pro: 'Under your bedding: +4 °F asleep, and you dry out twice as fast in a shelter. Sleeping out in the open, you get half as wet.', con: 'The smallest warmth of any bedding.' },
  { id: 'rope', name: '550 ft rope', category: 'Shelter', pro: '40 cordage for racks, caches, lashings and net repairs: the most you can bring.', con: 'Heavy laid rope: unlaying 3 cordage takes 15 min, once a day.' },

  { id: 'bag', name: 'Sleeping bag', category: 'Sleep', pro: 'Huge warmth while sleeping (+18 °F).', con: 'Loses its loft if you get in wet: as little as +8 °F when you\'re soaked.' },
  { id: 'pad', name: 'Sleeping pad', category: 'Sleep', pro: 'Insulates you from the ground (+8 °F), and saves the 6 °F the bare ground takes when you sleep out in the open.', con: 'Less warmth than a bag or blanket once you\'re in a shelter.' },
  { id: 'blanket', name: 'Wool blanket', category: 'Sleep', pro: 'Extra warmth while sleeping (+10 °F), and wool stays warm when wet. Wrapped round you in your shelter, +3 °F awake too.', con: 'Not as warm as a dry sleeping bag.' },

  { id: 'trailmix', name: 'Trail mix (2 lb)', category: 'Food', pro: '4,000 calories, with chocolate in it: every handful lifts morale a little.', con: '500 calories less than pemmican.' },
  { id: 'pemmican', name: 'Pemmican (1.5 lb)', category: 'Food', pro: '4,500 calories: the most food in one slot.', con: 'Plain fat and dried meat: no treat, nothing else to it.' },
  { id: 'flour', name: 'Flour (2 lb)', category: 'Food', pro: '3,300 calories. Baking bannock lifts morale, and it eats as a hot meal.', con: 'Must be baked at a fire, 25 min for each 500 calories.' },
  { id: 'salt', name: 'Salt', category: 'Food', pro: 'Enough to salt-cure 8 batches of fish or meat: cured food never spoils, is safe to eat cold and doesn\'t draw the bear. Fresh food also keeps twice as long.', con: 'No calories of its own: only pays off if you catch a lot.' },
  { id: 'bars', name: 'Energy bars', category: 'Food', pro: '3,000 calories, sealed in foil so mice never get them. Quick sugar: eating one when you\'re chilled warms you up.', con: 'The fewest calories of the kit food.' },

  { id: 'harmonica', name: 'Harmonica', category: 'Comfort', pro: 'Play by the fire for 30 min, once a day, to lift morale. Played in the evening, the music keeps a bear away that night.', con: 'Needs a fire, and the noise spooks game nearby for 2 hours.' },
  { id: 'journal', name: 'Journal and pencil', category: 'Comfort', pro: 'Write in your shelter each evening to lift morale. Its lift wears thin far more slowly than the others.', con: 'A smaller lift, and only in your shelter after 4 PM.' },
  { id: 'cards', name: 'Deck of cards', category: 'Comfort', pro: 'Solitaire once a day lifts morale, anywhere you have a shelter or a fire: good for storm days.', con: 'The lift wears thin as the days go by.' },
];

export const KIT: KitItem[] = ITEMS.map((k) => ({ ...k, desc: `${k.pro} ${k.con}` }));

export const KIT_SIZE = 10;
/** How many kit items a run brings: 7 with the #117 light-pack twist, else KIT_SIZE. */
export function kitSize(twist?: string | null): number { return twist === 'light' ? LIGHT_KIT_SIZE : KIT_SIZE; }
export const ISSUED = ['Clothing layers', 'First-aid kit', 'Ferro rod', 'Headlamp', 'Satellite radio', 'Camera', 'Pocket compass'];

/**
 * A number with thousands commas, written the same on every device. Replays find an action by its
 * label, so a label must not follow the phone's language: German writes 1.234 where English writes 1,234.
 */
export function num(n: number): string {
  return n.toLocaleString('en-US');
}

/** #84: how long until you can do something again, in words: never a count of hours. */
export function laterWords(min: number): string {
  if (min <= 90) return 'soon';
  if (min <= 300) return 'in a few hours';
  if (min <= 540) return 'in several hours';
  return 'in half a day';
}

/** #84: how long ago a line was set, in words. */
export function agoWords(min: number): string {
  if (min < 60) return 'just set';
  if (min <= 150) return 'set an hour or two ago';
  if (min <= 360) return 'set a few hours ago';
  if (min <= 900) return 'set half a day ago';
  return 'set a day or more ago';
}

/** Inventory resources and food. Food entries are counted in calories. */
export interface ResourceDef {
  name: string;
  food?: { raw?: boolean; spoils?: boolean; risky?: number };
}

export const RESOURCES: Record<string, ResourceDef> = {
  log: { name: 'Dry logs' },
  green_spruce: { name: 'Green spruce logs' },
  green_birch: { name: 'Green birch logs' },
  stick: { name: 'Sticks' },
  bark: { name: 'Birch bark' },
  bough: { name: 'Spruce boughs' },
  moss: { name: 'Moss' },
  stone: { name: 'Stones' },
  cordage: { name: 'Bark cordage' },
  water: { name: 'Clean water (L)' },
  lakewater: { name: 'Unboiled lake water (L)' },
  spear: { name: 'Fishing spear' },
  bone: { name: 'Bones' },
  snowshoes: { name: 'Snowshoes' },
  firstaid: { name: 'First-aid uses' },
  pitch: { name: 'Spruce pitch' },
  goggles: { name: 'Snow goggles' },
  toboggan: { name: 'Toboggan' },
  lamp: { name: 'Fat lamp' },
  mcall: { name: 'Birch-bark moose call' },
  icepicks: { name: 'Ice picks' },
  bowdrill: { name: 'Bow drill' },
  feather: { name: 'Feathers' },
  hide_raw: { name: 'Raw hide' },
  pelt_raw: { name: 'Raw pelts' },
  hide: { name: 'Cured hide' },
  pelt: { name: 'Cured pelts' },
  rawhide: { name: 'Rawhide strips' },
  robe: { name: 'Sleeping robe' },

  fish_raw: { name: 'Raw fish', food: { raw: true, spoils: true, risky: 0.15 } },
  fish_cooked: { name: 'Cooked fish', food: { spoils: true } },
  fish_dried: { name: 'Smoked fish', food: {} },
  meat_raw: { name: 'Raw meat', food: { raw: true, spoils: true, risky: 0.25 } },
  meat_cooked: { name: 'Cooked meat', food: { spoils: true } },
  meat_dried: { name: 'Jerky', food: {} },
  organ: { name: 'Liver and heart', food: { raw: true, spoils: true, risky: 0.12 } },
  fat: { name: 'Fat and marrow', food: {} },
  tallow: { name: 'Tallow', food: {} },
  fish_salted: { name: 'Salt-cured fish', food: {} },
  meat_salted: { name: 'Salt-cured meat', food: {} },
  berries: { name: 'Berries', food: { spoils: true } },
  mushrooms: { name: 'Mushrooms', food: { spoils: true, risky: 0.12 } },
  roots: { name: 'Cattail roots', food: { spoils: true } },
  trailmix: { name: 'Trail mix', food: {} },
  pemmican: { name: 'Pemmican', food: {} },
  bars: { name: 'Energy bars', food: {} },
  flour: { name: 'Flour', food: { raw: true } },
  bannock: { name: 'Bannock', food: {} },
  broth: { name: 'Thick fish broth', food: {} }, // eaten as it's made (#272), so there's never any to carry
};

export const RATION_KCAL: Record<string, number> = { trailmix: 4000, pemmican: 4500, flour: 3300, bars: 3000 };

export type StructureType =
  | 'campfire' | 'debris' | 'leanto' | 'aframe' | 'cabin' | 'quinzhee' | 'rack' | 'cache' | 'snare' | 'gillnet' | 'tipup' | 'cairn';

export interface Recipe {
  type: StructureType;
  name: string;
  desc: string;
  minutes: number;
  cost: Record<string, number>;
  /** Any one of these kit items is required. */
  needsAny?: string[];
  /** Placed on a water-adjacent tile. */
  nearWater?: boolean;
  /** Shelter warmth bonus in °F. */
  warmth?: number;
  /** Large builds are worked on in sessions of this length. */
  session?: number;
}

export const RECIPES: Recipe[] = [
  { type: 'campfire', name: 'Campfire', desc: 'Warmth (+35 °F up close), cooking, boiling water and light.', minutes: 15, cost: { stick: 5, bark: 1 } },
  { type: 'leanto', name: 'Tarp lean-to', desc: 'Quick cover from rain. +12 °F.', minutes: 45, cost: { stick: 6 }, needsAny: ['tarp'], warmth: 12 },
  { type: 'debris', name: 'Debris hut', desc: 'A small, cramped pile of boughs and moss. +18 °F.', minutes: 180, cost: { stick: 20, bough: 15, moss: 10 }, warmth: 18 },
  { type: 'aframe', name: 'A-frame shelter', desc: 'Log frame thatched with boughs and moss. +28 °F.', minutes: 480, cost: { log: 12, bough: 25, moss: 15 }, session: 240, warmth: 28 },
  { type: 'quinzhee', name: 'Quinzhee', desc: 'Snow heaped into a mound, left a few hours to settle, then hollowed out (quicker with a shovel). Close to freezing inside on body heat alone, however cold it gets. Needs deep snow; no fire inside.', minutes: 300, cost: {}, session: 150, warmth: 30 },
  { type: 'cabin', name: 'Log cabin', desc: 'Small chinked log cabin with a fire inside and a chimney for the sparks. +45 °F.', minutes: 2400, cost: { log: 40, moss: 30, stone: 12 }, needsAny: ['axe', 'saw'], session: 240, warmth: 45 },
  { type: 'rack', name: 'Smoking rack', desc: 'Smoke fish and meat beside a fire so it never spoils.', minutes: 60, cost: { stick: 10, cordage: 2 } },
  { type: 'cache', name: 'Raised food cache', desc: 'Keeps your food safe from the bear and mice while you sleep nearby (within 12 tiles).', minutes: 240, cost: { log: 8, cordage: 3 } },
  { type: 'snare', name: 'Snare', desc: 'Catches rabbits and squirrels. Check it daily.', minutes: 20, cost: {}, needsAny: ['snare'] },
  { type: 'tipup', name: 'Tip-up', desc: 'A baited hook down an ice hole on a spring flag. The flag pops up when a fish takes it, so you can do other things. Up to 3.', minutes: 15, cost: { stick: 2 }, needsAny: ['line'] },
  { type: 'cairn', name: 'Stone cairn', desc: 'Stones stacked in the open, where there are no trees to blaze: a mark you can pick out from far off to find your way back.', minutes: 5, cost: { stone: 3 } },
  { type: 'gillnet', name: 'Gill net', desc: 'Catches fish while you do other things. Check it daily.', minutes: 60, cost: {}, needsAny: ['net'], nearWater: true },
];

const BY_TYPE = new Map(RECIPES.map((r) => [r.type, r]));
export function recipe(type: StructureType): Recipe { return BY_TYPE.get(type)!; }

export const SHELTER_TYPES: StructureType[] = ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin'];
/** Shelters a fire goes inside (owner, Dec 16: the fire you build in one sits in it, and is in reach anywhere inside). */
export const HEARTHS: StructureType[] = ['aframe', 'cabin'];

export const FISH = [
  { name: 'perch', minLb: 0.3, maxLb: 1, weight: 40 },
  { name: 'whitefish', minLb: 1, maxLb: 4, weight: 30 },
  { name: 'trout', minLb: 1, maxLb: 6, weight: 18 },
  { name: 'pike', minLb: 3, maxLb: 18, weight: 12 },
];
/** Calories per pound of whole fish (edible portion). */
export const FISH_KCAL_PER_LB = 350;
