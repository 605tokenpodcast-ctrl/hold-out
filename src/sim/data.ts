// Static game data: the kit list, food values and build recipes.

export type KitCategory = 'Tools' | 'Fire and cooking' | 'Food getting' | 'Shelter' | 'Sleep' | 'Food' | 'Comfort';

export interface KitItem {
  id: string;
  name: string;
  category: KitCategory;
  desc: string;
}

export const KIT: KitItem[] = [
  { id: 'axe', name: 'Axe', category: 'Tools', desc: 'Fells trees fast (60 min) and cuts ice holes. Needed for a log cabin. Pick one felling tool: axe, saw or hatchet.' },
  { id: 'saw', name: 'Bow saw', category: 'Tools', desc: 'Fells trees in 75 min. Works for a log cabin, but can\'t cut ice holes.' },
  { id: 'hatchet', name: 'Hatchet', category: 'Tools', desc: 'Fells trees in 100 min and cuts ice holes. Can\'t build a cabin.' },
  { id: 'knife', name: 'Knife', category: 'Tools', desc: 'Fillets fish and dresses game cleanly: 15% more calories from every catch. Carves a fishing spear in 40 min, your way to keep fishing once the hooks are gone.' },
  { id: 'multitool', name: 'Multi-tool', category: 'Tools', desc: 'Carves a fishing spear too, but slower (60 min).' },
  { id: 'shovel', name: 'Folding shovel', category: 'Tools', desc: 'Digs a fire pit, so your fires burn 25% longer. Banks snow around your shelter once the snow is deep (+5 °F inside).' },
  { id: 'stone', name: 'Sharpening stone', category: 'Tools', desc: 'Felling trees is 20% faster, and sharpening is quicker with no stone to find.' },

  { id: 'pot', name: 'Cooking pot', category: 'Fire and cooking', desc: 'Boil water safely and make stews (+10% calories from food).' },
  { id: 'pan', name: 'Frying pan', category: 'Fire and cooking', desc: 'Cooks fish and meat quickly. Cooking boosts morale.' },
  { id: 'ferro2', name: 'Spare ferro rod', category: 'Fire and cooking', desc: 'Sparks catch far more often in wet or windy weather.' },
  { id: 'matches', name: 'Waterproof matches', category: 'Fire and cooking', desc: 'A box of 30. Fast fire starts (5 min instead of 15) that almost never fail in rain, snow or wind, until they run out.' },

  { id: 'line', name: 'Fishing line and hooks', category: 'Food getting', desc: 'Comes with 10 hooks; snags will take some. Fish from shore or through an ice hole.' },
  { id: 'net', name: 'Gill net', category: 'Food getting', desc: 'Set it in open water and check it daily. Stops working once the lake freezes.' },
  { id: 'bow', name: 'Bow and arrows', category: 'Food getting', desc: 'Hunt grouse and ptarmigan. Follow fresh tracks at dawn or dusk for a shot at a deer or moose.' },
  { id: 'snare', name: 'Snare wire', category: 'Food getting', desc: 'Wire for 8 snares (up to 6 set at once) for rabbits, squirrels and, in winter, snowshoe hares. Set them in cover and bait them.' },
  { id: 'slingshot', name: 'Slingshot', category: 'Food getting', desc: 'Hunt grouse and squirrels.' },

  { id: 'tarp', name: 'Tarp', category: 'Shelter', desc: 'A quick lean-to (45 min, +12 °F) that keeps the rain off; a bad storm can shred it. Later, stretch it over an A-frame or debris hut roof: it holds the fire\'s heat twice as long and sheds snow.' },
  { id: 'paracord', name: 'Paracord', category: 'Shelter', desc: '24 cordage in all, cut 3 a day, for racks, caches and net repairs. Rope does the same job.' },
  { id: 'groundsheet', name: 'Ground sheet', category: 'Shelter', desc: 'Under your bedding: +4 °F asleep, and you dry out twice as fast in a shelter. Sleeping out in the open, you get half as wet.' },
  { id: 'rope', name: '550 ft rope', category: 'Shelter', desc: '30 cordage in all, cut 3 a day, for racks, caches and net repairs. Same job as paracord.' },

  { id: 'bag', name: 'Sleeping bag', category: 'Sleep', desc: 'Huge warmth while sleeping (+18 °F).' },
  { id: 'pad', name: 'Sleeping pad', category: 'Sleep', desc: 'Insulates you from the ground (+8 °F), and saves the 6 °F the bare ground takes when you sleep out in the open.' },
  { id: 'blanket', name: 'Wool blanket', category: 'Sleep', desc: 'Extra warmth while sleeping (+10 °F).' },

  { id: 'trailmix', name: 'Trail mix (2 lb)', category: 'Food', desc: '4,000 calories.' },
  { id: 'pemmican', name: 'Pemmican (1.5 lb)', category: 'Food', desc: '4,500 calories, very dense.' },
  { id: 'flour', name: 'Flour (2 lb)', category: 'Food', desc: '3,300 calories, must be cooked as bannock at a fire.' },
  { id: 'salt', name: 'Salt', category: 'Food', desc: 'Enough to salt-cure 8 batches of fish or meat: cured food never spoils, is safe to eat cold and doesn\'t draw the bear. Fresh food also keeps twice as long.' },
  { id: 'bars', name: 'Energy bars', category: 'Food', desc: '2,500 calories.' },

  { id: 'harmonica', name: 'Harmonica', category: 'Comfort', desc: 'Play by the fire for 30 min, once a day, to lift morale.' },
  { id: 'journal', name: 'Journal and pencil', category: 'Comfort', desc: 'Write each evening to lift morale.' },
  { id: 'cards', name: 'Deck of cards', category: 'Comfort', desc: 'Solitaire by the fire, once a day, lifts morale.' },
];

export const KIT_SIZE = 10;
export const ISSUED = ['Clothing layers', 'First-aid kit', 'Ferro rod', 'Headlamp', 'Satellite radio', 'Camera'];

export function kitItem(id: string): KitItem | undefined {
  return KIT.find((k) => k.id === id);
}

/** Inventory resources and food. Food entries are counted in calories. */
export interface ResourceDef {
  name: string;
  food?: { raw?: boolean; spoils?: boolean; risky?: number };
}

export const RESOURCES: Record<string, ResourceDef> = {
  log: { name: 'Logs' },
  stick: { name: 'Sticks' },
  bark: { name: 'Birch bark' },
  bough: { name: 'Spruce boughs' },
  moss: { name: 'Moss' },
  stone: { name: 'Stones' },
  cordage: { name: 'Bark cordage' },
  water: { name: 'Clean water (L)' },
  lakewater: { name: 'Unboiled lake water (L)' },
  spear: { name: 'Fishing spear' },
  snowshoes: { name: 'Snowshoes' },
  firstaid: { name: 'First-aid uses' },
  pitch: { name: 'Spruce pitch' },

  fish_raw: { name: 'Raw fish', food: { raw: true, spoils: true, risky: 0.15 } },
  fish_cooked: { name: 'Cooked fish', food: { spoils: true } },
  fish_dried: { name: 'Smoked fish', food: {} },
  meat_raw: { name: 'Raw meat', food: { raw: true, spoils: true, risky: 0.25 } },
  meat_cooked: { name: 'Cooked meat', food: { spoils: true } },
  meat_dried: { name: 'Jerky', food: {} },
  salted: { name: 'Salt-cured fish and meat', food: {} },
  berries: { name: 'Berries', food: { spoils: true } },
  mushrooms: { name: 'Mushrooms', food: { spoils: true, risky: 0.12 } },
  roots: { name: 'Cattail roots', food: { spoils: true } },
  trailmix: { name: 'Trail mix', food: {} },
  pemmican: { name: 'Pemmican', food: {} },
  bars: { name: 'Energy bars', food: {} },
  flour: { name: 'Flour', food: { raw: true } },
  bannock: { name: 'Bannock', food: {} },
};

export const RATION_KCAL: Record<string, number> = { trailmix: 4000, pemmican: 4500, flour: 3300, bars: 2500 };

export type StructureType =
  | 'campfire' | 'debris' | 'leanto' | 'aframe' | 'cabin' | 'rack' | 'cache' | 'snare' | 'gillnet' | 'tipup';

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
  { type: 'cabin', name: 'Log cabin', desc: 'Small chinked log cabin with a fire inside. +45 °F.', minutes: 2400, cost: { log: 40, moss: 30, stone: 12 }, needsAny: ['axe', 'saw'], session: 240, warmth: 45 },
  { type: 'rack', name: 'Smoking rack', desc: 'Smoke fish and meat beside a fire so it never spoils.', minutes: 60, cost: { stick: 10, cordage: 2 } },
  { type: 'cache', name: 'Raised food cache', desc: 'Keeps your food safe from the bear and mice while you sleep nearby (within 12 tiles).', minutes: 240, cost: { log: 8, cordage: 3 } },
  { type: 'snare', name: 'Snare', desc: 'Catches rabbits and squirrels. Check it daily.', minutes: 20, cost: {}, needsAny: ['snare'] },
  { type: 'tipup', name: 'Tip-up', desc: 'A baited hook down an ice hole on a spring flag. The flag pops up when a fish takes it, so you can do other things. Up to 3.', minutes: 15, cost: { stick: 2 }, needsAny: ['line'] },
  { type: 'gillnet', name: 'Gill net', desc: 'Catches fish while you do other things. Check it daily.', minutes: 60, cost: {}, needsAny: ['net'], nearWater: true },
];

export function recipe(type: StructureType): Recipe {
  return RECIPES.find((r) => r.type === type)!;
}

export const SHELTER_TYPES: StructureType[] = ['leanto', 'debris', 'aframe', 'cabin'];

export const FISH = [
  { name: 'perch', minLb: 0.3, maxLb: 1, weight: 40 },
  { name: 'whitefish', minLb: 1, maxLb: 4, weight: 30 },
  { name: 'trout', minLb: 1, maxLb: 6, weight: 18 },
  { name: 'pike', minLb: 3, maxLb: 18, weight: 12 },
];
/** Calories per pound of whole fish (edible portion). */
export const FISH_KCAL_PER_LB = 350;
