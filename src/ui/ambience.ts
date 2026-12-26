/**
 * The world's own sounds, kept pure so tests can check them without an AudioContext:
 * - #76 where a sound sits (pan by its side of you, quieter with distance),
 * - #77 wildlife you hear before you see, tied to real sim state (fresh tracks at dawn and dusk,
 *   each sighting's own call),
 * - #80 the soundscape by season and place (fall songbirds and geese, winter ravens, tree pops in
 *   deep cold; forest, meadow, bog and shore each their own).
 * Nothing here touches the sim or its random numbers.
 */
import { goldenWindow, type Weather } from '../sim/climate';
import { Tile } from '../sim/world';
import { FOG_CHUNK } from '../sim/state';

// ---------- #76 Where a sound sits ----------

/** Never send a sound to one ear only: it's tiring in headphones and sounds wrong. */
export const PAN_MAX = 0.85;

/**
 * Pan and gain for a sound dx, dy tiles from you (east and south positive). Pan follows the
 * sound's bearing, so a far loon straight ahead stays centred, and within a few tiles it eases
 * to the middle. Gain falls as 1 / (1 + (d / reach)²): half-loud at `reach` tiles.
 */
export function placeAt(dx: number, dy: number, reach = 12): { pan: number; gain: number } {
  const d = Math.hypot(dx, dy);
  const pan = Math.max(-PAN_MAX, Math.min(PAN_MAX, dx / Math.max(d, 4)));
  const gain = reach === Infinity ? 1 : 1 / (1 + (d / reach) ** 2);
  return { pan, gain };
}

// ---------- #80 Place ----------

export type Place = 'forest' | 'meadow' | 'bog' | 'shore' | 'ice';

/**
 * What kind of place you're standing in, from the 5x5 tiles round you (row by row, you in the
 * middle). Out on a lake tile is 'ice' (or open water's edge in fall: 'shore'), any water within
 * 2 tiles is the shore, then bog, then forest if most of the ground round you is trees.
 */
export function placeFrom(tiles: Tile[], frozen: boolean): Place {
  const here = tiles[12];
  const water = (t: Tile) => t === Tile.Water || t === Tile.Deep;
  if (water(here)) return frozen ? 'ice' : 'shore';
  if (!frozen && tiles.some(water)) return 'shore';
  if (frozen && tiles.filter(water).length >= 8) return 'ice';
  if (here === Tile.Bog) return 'bog';
  const trees = tiles.filter((t) => t === Tile.Forest).length;
  return trees >= 11 ? 'forest' : 'meadow';
}

// ---------- #80 The soundscape ----------

export type Amb =
  | 'song' | 'chickadee' | 'woodpecker' | 'geese' | 'squirrel' | 'raven' | 'jay' | 'grouse' | 'ptarmigan'
  | 'pop' | 'lap' | 'gull' | 'plop' | 'drip'
  // #144: birch leaves rustling in the wind, and later the bare twigs rattling
  | 'rustle' | 'rattle';

export interface AmbIn {
  /** The season day (Game.season: a #117 hard winter runs it early). */
  day: number;
  hour: number;
  /** 0 day .. 1 night (climate darkness). */
  dark: number;
  place: Place;
  weather: Weather;
  /** Air temperature, °F. */
  air: number;
  /** The lake is frozen over. */
  frozen: boolean;
  /** Something loud just happened (felling, music): the birds hush for a while. */
  hushed: boolean;
  /** In good light round sunrise and sunset (the hunt's golden window). */
  golden: boolean;
  /** #48: hours of night past the season's first nights (sim/nights longNightHours, 0..5). */
  longNight?: number;
  /** #58: ravens are working a kill within earshot (0/1). */
  carrion?: number;
  /** #58: grey jays round a camp near you (how many). */
  robbers?: number;
  /** #144: birches standing within a few tiles of you (Sound counts them). */
  birches?: number;
  /** Deep winter (owner, Dec 25; game/winter-look.ts): the hard still air of a cold spell and its eve, and the thaw, 0..1 each. */
  hard?: number; melt?: number;
}

/** #144: the birches' leaves as both games draw them: full to day 4, thin to day 9 (fewer each day), bare from day 10. */
export function birchLeaves(day: number): number {
  return day <= 4 ? 1 : day <= 9 ? 0.75 - 0.1 * (day - 5) : 0;
}

/** #144: how hard the wind works the branches: a breath on a calm day, all of it on a windy one. */
export function branchWind(w: Weather): number {
  return w === 'wind' ? 1 : w === 'blizzard' ? 0.85 : w === 'rain' || w === 'snow' ? 0.4 : 0.2;
}

/** #144: how loud a rustle or rattle plays: soft on a calm day, fuller in wind. */
export const branchLevel = (w: Weather) => 0.45 + 0.55 * branchWind(w);

/**
 * How often each voice is heard right now, in calls per real minute (0 = never). Late fall is busy
 * (songbirds, chickadees, a woodpecker, geese going south); the geese thin out and stop before
 * the freeze. Freeze-up brings ravens, grey jays and red squirrels. Deep winter is near silence,
 * with trees popping in hard cold. Places colour it: the forest has the most birds, the meadow is
 * airy, the bog drips, the shore laps and has gulls while the water's open.
 */
export function ambienceMix(i: AmbIn): Partial<Record<Amb, number>> {
  const r: Partial<Record<Amb, number>> = {};
  const { day, place } = i;
  const daylight = Math.max(0, 1 - i.dark * 1.6); // birds go quiet as the light goes
  const forest = place === 'forest', meadow = place === 'meadow', shore = place === 'shore', bog = place === 'bog', ice = place === 'ice';
  const weather = i.weather === 'blizzard' ? 0 : i.weather === 'rain' ? 0.3 : i.weather === 'wind' ? 0.5 : i.weather === 'snow' ? 0.7 : 1;
  const birds = daylight * weather * (i.hushed ? 0 : 1);
  const trees = forest ? 1 : bog ? 0.6 : meadow ? 0.45 : shore ? 0.4 : 0;
  // #84: the dawn chorus: in the first good light of the morning the birds sing their hardest.
  const dawn = i.golden && i.hour < 12 ? 1 : 0;
  // Late fall: songbirds fade out over the first two weeks.
  const fall = day <= 10 ? 1 : day <= 15 ? (15 - day) / 5 : 0;
  r.song = 2.6 * fall * trees * birds * (1 + 1.5 * dawn);
  // Chickadees stay all winter, fewer as it deepens.
  r.chickadee = (day <= 20 ? 2.2 : day <= 30 ? 1.3 : 0.5) * trees * birds * (1 + 0.9 * dawn);
  r.woodpecker = (day <= 20 ? 0.9 : 0.4) * (forest ? 1 : bog ? 0.3 : 0) * birds;
  // Red squirrels chatter in the spruce from the freeze on.
  r.squirrel = (day <= 10 ? 0.4 : day <= 30 ? 1.6 : 0.4) * (forest ? 1 : bog ? 0.3 : 0) * birds;
  // Grey jays and ravens arrive with the cold.
  r.jay = ((day <= 10 ? 0.3 : 0.9) * trees + 0.5 * (i.robbers ?? 0)) * birds;
  r.raven = ((day <= 10 ? 0.25 : day <= 30 ? 0.8 : 0.5) * (ice ? 0.8 : 1) + 1.4 * (i.carrion ?? 0)) * daylight * weather;
  // Geese going south: busy at first, thinning out, gone before the freeze (day 13).
  const geese = day <= 12 ? 1 - (day - 1) / 12 : 0;
  r.geese = 0.9 * geese * Math.max(daylight, 0.4) * (i.weather === 'rain' ? 0.5 : weather);
  // Grouse drum in fall woods, most of all round dawn; ptarmigan cluck in winter meadows.
  r.grouse = (day <= 20 ? 0.45 : 0) * (forest ? 1 : 0) * (i.golden ? 2 : 1) * birds;
  r.ptarmigan = (day >= 26 ? 0.7 : 0) * (meadow || bog ? 1 : 0) * birds;
  // Trees pop as their sap freezes in hard cold (below about -15 °F), day or night.
  const cold = i.air < -15 ? Math.min(1, (-15 - i.air) / 15) : 0;
  // #48: the long nights of deep winter are emptier: fewer sounds, more silence, now and then a
  // tree cracking in the cold.
  const deep = Math.min(1, (i.longNight ?? 0) / 5) * Math.min(1, i.dark);
  r.pop = (Math.max(cold > 0 ? 0.4 + 2.2 * cold : 0, 1.8 * (i.hard ?? 0)) + 0.5 * deep) * (forest ? 1 : ice ? 0.15 : 0.5);
  // The shore: lapping water and gulls while it's open, a plop now and then early on.
  r.lap = shore && !i.frozen ? (i.weather === 'wind' ? 5 : 3.2) : 0;
  r.gull = shore && !i.frozen && day <= 15 ? 0.5 * daylight * weather : 0;
  r.plop = (shore || bog) && !i.frozen && day <= 8 ? 0.45 : 0;
  // The bog drips until it freezes.
  r.drip = bog && i.air > 30 && day <= 20 ? 2 : 0;
  // In deep winter's thaw every bough lets go of its water, by day and by night.
  r.drip = Math.max(r.drip, 9 * (i.melt ?? 0) * trees);
  // #144: birches near you rustle while they still have leaves, then their bare twigs rattle: rare
  // in calm air, steady in wind. Only where birches really stand, and not out on the ice.
  const stand = ice ? 0 : Math.min(1, (i.birches ?? 0) / 4), breeze = branchWind(i.weather), leaves = birchLeaves(day);
  r.rustle = 3 * leaves * stand * breeze ** 1.5;
  r.rattle = 1.6 * (1 - leaves) * stand * breeze ** 2;
  if (deep > 0) for (const k of Object.keys(r) as Amb[]) if (k !== 'pop') r[k]! *= 1 - 0.5 * deep;
  for (const k of Object.keys(r) as Amb[]) if (!(r[k]! > 0)) delete r[k];
  return r;
}

/** Calls per minute in all. */
export const ambTotal = (r: Partial<Record<Amb, number>>) => Object.values(r).reduce((a, b) => a + (b ?? 0), 0);

/** Pick a voice by its rate (u in 0..1). */
export function pickAmb(r: Partial<Record<Amb, number>>, u: number): Amb | null {
  const total = ambTotal(r);
  if (total <= 0) return null;
  let x = u * total;
  for (const [k, v] of Object.entries(r) as [Amb, number][]) { x -= v; if (x < 0) return k; }
  return (Object.keys(r) as Amb[]).pop() ?? null;
}

/** Real seconds until the next voice: about 60 / total, kept between 3 and 60 s. */
export function ambWait(r: Partial<Record<Amb, number>>, u: number): number {
  const total = ambTotal(r);
  if (total <= 0) return 15;
  const mean = 60 / total;
  return Math.max(3, Math.min(60, mean * (0.5 + u)));
}

// ---------- #77 Wildlife you hear before you see ----------

export type Call = 'owl' | 'eagle' | 'fox' | 'tremolo' | 'otter' | 'moose' | 'hare' | 'grunt' | 'cow' | 'snort' | 'brush'
  // #82: round a smelly camp at night, and at a kill
  | 'huff' | 'snap' | 'yip' | 'wolfyip'
  // #100: a raider round what you left out: a marten's chatter, a wolverine's growl, a wolf's howl
  | 'chitter' | 'growl' | 'howl'
  // #65: small birds bursting out of the trees at a loud noise
  | 'flush'
  // #48: low spirits at night: a branch breaking far off, a murmur from nowhere
  | 'crack' | 'murmur';

/** Each kind of sighting has its own voice when it shows up. */
export const SIGHT_CALL: Record<'moose' | 'fox' | 'hare' | 'loon' | 'otter' | 'eagle' | 'owl', Call> = {
  owl: 'owl', eagle: 'eagle', fox: 'fox', loon: 'tremolo', otter: 'otter', moose: 'moose', hare: 'hare',
};

/** How far off (tiles) fresh tracks can be heard from, in fog chunks round you. */
export const TRACK_HEAR_CHUNKS = 3;

/**
 * Something big moving in a chunk with fresh tracks, heard at dawn and dusk only: a moose's
 * grunt (a bull) or a cow's call in the early fall rut, otherwise brush and a snapping twig;
 * a deer snorts or steps through brush. u picks between them.
 */
export function trackCall(kind: 'moose' | 'deer', day: number, u: number): Call {
  if (kind === 'moose') return day <= 12 && u < 0.55 ? (u < 0.3 ? 'grunt' : 'cow') : 'brush';
  return u < 0.4 ? 'snort' : 'brush';
}

/** Real seconds between track sounds: one every 20 to 60 s. */
export const TRACK_EVERY: [number, number] = [20, 60];

/** What tracksAround needs from the game (Game fits). */
export interface TrackWorld {
  inBounds(x: number, y: number): boolean;
  tileAt(x: number, y: number): Tile;
  chunkOf(x: number, y: number): number;
  tracksIn(chunk: number): boolean;
}

/** The fog chunks within TRACK_HEAR_CHUNKS of you that really have fresh tracks today, with their centres. */
export function tracksAround(w: TrackWorld, px: number, py: number): { chunk: number; x: number; y: number }[] {
  const cx = Math.floor(px / FOG_CHUNK), cy = Math.floor(py / FOG_CHUNK), R = TRACK_HEAR_CHUNKS;
  const out: { chunk: number; x: number; y: number }[] = [];
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    const mx = x * FOG_CHUNK + FOG_CHUNK / 2, my = y * FOG_CHUNK + FOG_CHUNK / 2;
    const tx = Math.floor(mx), ty = Math.floor(my);
    if (!w.inBounds(tx, ty)) continue;
    const t = w.tileAt(tx, ty);
    if (t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog) continue;
    const chunk = w.chunkOf(tx, ty);
    if (w.tracksIn(chunk)) out.push({ chunk, x: mx, y: my });
  }
  return out;
}

/** Big game is heard moving only in the hunt's good light, not right after a loud noise, not in a blizzard. */
export function tracksAudible(day: number, hour: number, hushed: boolean, weather: Weather): boolean {
  return goldenWindow(day, hour) && !hushed && weather !== 'blizzard';
}
