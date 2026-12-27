/**
 * Deep winter, step 3: the mind (owner, Dec 26). From about six weeks in, days in a row that never leave camp
 * wear on you, each a little more than the one before, and nothing at camp makes up for it but finishing
 * something. Half an hour out of sight of camp breaks the run (it's a small map: that takes you well out and
 * back), and so does country you have never stood in, which lifts you besides. How it shows: the log, the edges of the picture and the sounds of the night.
 *
 * Where you have been goes by the ground you have walked into, never by what you have seen: loading a save shows
 * you more of the map (Game.explore), and a replay has no loads.
 */
import type { Game } from './game';
import { FOG_CHUNK } from './state';
import { SHELTER_TYPES } from './data';
import { Tile } from './world';
import { hash2 } from './rng';
import * as B from './balance';

export interface MindState {
  /** Days in a row, up to last midnight, that never left camp. */
  shut: number;
  /** The tile you last lay down on for the night: camp, wherever that is. */
  bed?: [number, number];
  /** Ground you have walked into: one character for each square of MIND_CELL tiles, '1' once you have. */
  been: string;
}
/** What broke the run today: a while out of sight of camp, new country, or a piece of work done. */
export type Broke = 'trip' | 'country' | 'work';

/** The squares across this map, and one that nobody has walked. */
const wide = (g: Game) => Math.ceil(g.world.w / B.MIND_CELL);
const none = (g: Game) => '0'.repeat(wide(g) * Math.ceil(g.world.h / B.MIND_CELL));
/** A run saved before this has only what it had seen of the map: all of that counts as walked. */
function fromSeen(g: Game): string {
  const seen = g.s.explored ?? '', n = Math.ceil(g.world.w / FOG_CHUNK), been = none(g).split('');
  for (let k = 0; k < seen.length; k++) if (seen[k] === '1') been[Math.floor(Math.floor(k / n) * FOG_CHUNK / B.MIND_CELL) * wide(g) + Math.floor((k % n) * FOG_CHUNK / B.MIND_CELL)] = '1';
  return been.join('');
}
const mind = (g: Game): MindState => (g.s.mind ??= { shut: 0, been: fromSeen(g) });

export const daysShut = (g: Game): number => g.s.mind?.shut ?? 0;
/** Squares walked into for the first time today, a way off from camp. */
export const countryNew = (g: Game): number => g.s.dayFlags.fresh ?? 0;
/** What the last of so many days in a row at camp takes out of you. */
export const wear = (shut: number): number => Math.min(B.MIND_MOST, Math.max(0, shut - B.MIND_FREE) * B.MIND_STEP);
/** How far gone you are, 0..1, for the picture and the sound: nothing until it starts to wear, less with every minute out of sight of camp, and nothing once you've got out. */
export const shutIn = (g: Game): number => Math.min(1, Math.max(0, daysShut(g) - B.MIND_FREE) / B.MIND_GONE) * Math.max(0, 1 - (g.s.dayFlags.away ?? 0) / B.MIND_TRIP);

const near = (g: Game, x: number, y: number, a: number, b: number) => Math.hypot(a - x, b - y) <= B.MIND_FAR;
/** Is this out of sight of camp: of where you last slept, and of any roof of your own? (Before you've either, of your fire.) */
function away(g: Game, x: number, y: number): boolean {
  const bed = g.s.mind?.bed, at = bed ? { x: bed[0], y: bed[1] } : g.haulAnchor();
  return !!at && !near(g, x, y, at.x, at.y) && !g.s.structures.some((st) => st.built && SHELTER_TYPES.includes(st.type) && near(g, x, y, st.x, st.y));
}
/** Is home a cabin, with walls to stare at? */
function walled(g: Game): boolean {
  const bed = g.s.mind?.bed, at = bed ? { x: bed[0], y: bed[1] } : g.haulAnchor();
  return !!at && g.s.structures.some((st) => st.built && st.type === 'cabin' && near(g, at.x, at.y, st.x, st.y));
}
/** No light, or too much coming down, to see the country by. */
const blind = (g: Game) => g.inDark() || ['snow', 'blizzard', 'rain'].includes(g.climate.weather);

const OUT = [
  'Out of sight of camp at last. You had forgotten how big the sky is. Your head clears with every step.',
  'You look back, and there is no camp, only trees. Something in your chest lets go, and you breathe out for what feels like the first time in days.',
  'Snow, sky, your own breath, and nothing here that wants mending. Camp can wait. Your head is quieter already.',
];
const OUT_BLIND = 'Camp is out of sight behind you at last. You can hardly see your own feet, and still your head clears with every step.';
const HUNTED = 'All that time among the trees with your ears wide open, and not one thought of camp. Your head is clearer for it.';
const DONE = 'It is finished, and it strikes you that for a whole hour you never once thought about getting out of here.';
/** By the ground you are standing on when it comes to you. */
const NEW: [Tile[], string[]][] = [
  [[Tile.Water, Tile.Deep], ['You have never stood on this stretch of the lake. A new shoreline, new hills behind it, and not one track but yours. You could laugh out loud.']],
  [[Tile.Creek], ['You come on a creek you have never seen, and stand a while listening to it under the snow. It has been running here all this time without you.']],
  [[Tile.Rock, Tile.Sand], ['You come up onto bare ground you have never stood on, and the country goes on and on in front of you, white and blue. None of it knows you are here. It does you good.']],
  [[Tile.Meadow, Tile.Bog], ['Open white ground you have never crossed, smooth as a sheet to the far trees. You stand at the edge of it a while before you put the first track in.']],
  [[], ['Timber you have never walked in. Every tree is a stranger, and after all these weeks of the same ones that feels like company.', 'You have never been this way. You catch yourself looking at things again, really looking: bark, tracks, the light coming through.']],
];
const NEW_BLIND = 'You have never stood here before. You can make out next to nothing of it, and still it is somewhere else, and that does you good.';
/** The run at camp is broken, once a day. The day's own midnight counts it. */
function broke(g: Game, why: Broke, line?: string) {
  const m = mind(g), long = m.shut > B.MIND_FREE;
  g.s.dayFlags.got ??= why;
  m.shut = 0;
  if (long && line) g.log(line, 'good');
}

/** Called on every new tile: ground you have never walked into. */
export function step(g: Game, x: number, y: number) {
  const m = mind(g), f = g.s.dayFlags;
  if (m.been.length !== none(g).length) m.been = none(g);
  const k = Math.floor(y / B.MIND_CELL) * wide(g) + Math.floor(x / B.MIND_CELL);
  if (m.been[k] !== '0') return;
  m.been = m.been.slice(0, k) + '1' + m.been.slice(k + 1);
  if (g.day < B.MIND_FROM || !away(g, x, y)) return;
  f.fresh = (f.fresh ?? 0) + 1;
  if (f.fresh !== B.MIND_NEW) return;
  broke(g, 'country');
  g.morale(B.MIND_NEW_MORALE);
  const t = g.tileAt(x, y), lines = blind(g) ? [NEW_BLIND] : (NEW.find(([on]) => on.includes(t)) ?? NEW[NEW.length - 1])[1];
  g.log(lines[hash2(g.s.seed ^ 0x3141, g.day) % lines.length], 'good');
  g.event('walked new country');
}
const outside = (g: Game) => (blind(g) ? OUT_BLIND : OUT[hash2(g.s.seed ^ 0x3140, g.day) % OUT.length]);
/** Called every game minute you're awake: time spent out of sight of camp. */
export function minute(g: Game) {
  const f = g.s.dayFlags;
  if (g.day < B.MIND_FROM || f.got || !away(g, g.tx, g.ty)) return;
  f.away = (f.away ?? 0) + 1;
  if (f.away >= B.MIND_TRIP) broke(g, 'trip', outside(g));
}
/** So long out hunting: you range the woods, wherever you set out from (the map keeps you on that spot). */
export function ranged(g: Game, minutes: number) {
  const f = g.s.dayFlags;
  if (g.day < B.MIND_FROM || f.got || g.s.exit) return;
  f.away = (f.away ?? 0) + minutes;
  if (f.away >= B.MIND_TRIP) broke(g, 'trip', HUNTED);
}
/** A piece of work done: a shelter or a cache, a carving, the toboggan. */
export function finished(g: Game) { if (g.day >= B.MIND_FROM) broke(g, 'work', DONE); }
/** You lie down for the night here. A night somewhere else is a day out by itself. */
export function lieDown(g: Game) {
  const m = mind(g), was = m.bed;
  m.bed = [g.tx, g.ty];
  if (was && g.day >= B.MIND_FROM && !near(g, g.tx, g.ty, was[0], was[1])) broke(g, 'trip');
}

/** The first three times it is said, in a cabin and anywhere else: the first of them in one of three ways, since it can come again. */
const WALLS: Record<'cabin' | 'camp', string[][]> = {
  cabin: [[
    'You have hardly been out of sight of camp for days, and the walls have started to lean in. An hour somewhere else would do you good.',
    'Days of the same four walls. They have begun to feel close, and your thoughts go round and round in here. You want to be out of sight of this place for a while.',
    'It comes to you that you have hardly been out of sight of camp in days. The walls seem nearer than they were. A long walk would set it right.',
  ], [
    'You catch yourself arguing out loud with the wall. The same logs, the same path to the woodpile, the same stump. You need to get out of here for a while.',
  ], [
    'You have been pacing: door to bed, bed to door. The walls are closer than they were. Anywhere out there would be better than this.',
  ]],
  camp: [[
    'You have hardly been out of sight of camp for days, and the trees round it have started to lean in. An hour somewhere else would do you good.',
    'Days of the same few yards of trodden snow. The trees have begun to feel close, and your thoughts go round and round. You want to be out of sight of this place for a while.',
    'It comes to you that you have hardly been out of sight of camp in days. The trees seem nearer than they were. A long walk would set it right.',
  ], [
    'You catch yourself arguing out loud with a tree. The same trunks, the same path to the woodpile, the same stump. You need to get out of here for a while.',
  ], [
    'You have been pacing: ten steps up, ten steps back. The trees are closer than they were. Anywhere out there would be better than this.',
  ]],
};
const LATER = [
  'You snap at a twig for breaking, out loud, and then sit there listening to how that sounded.',
  'You start a job, forget what it was for, and stand there with the thing in your hand. You have to get out of this camp.',
  'You lie awake listening for a voice. There is only your own breath, and the trees ticking in the cold.',
];
/** In a cabin, one more. */
const GRAIN = 'You lose half the evening staring at one log in the wall, following the grain. When you look up it is night.';
/** The nights it is said out loud, by the days in a row: the first three, and then now and then. */
const SAID = [B.MIND_FREE + 1, B.MIND_FREE + 4, B.MIND_FREE + 8], AGAIN = 5;
/** At midnight, from how the day that ended was spent. It wears you thin, but it takes more than walls to break you: never below MIND_FLOOR. */
export function dayEnds(g: Game, day: number) {
  if (day < B.MIND_FROM || g.s.exit || g.s.dayFlags.got) return;
  if (away(g, g.tx, g.ty)) { mind(g).shut = 0; return; } // still out there as the day turns
  const n = ++mind(g).shut, k = SAID.indexOf(n), past = n - SAID[SAID.length - 1], cabin = walled(g), later = cabin ? [GRAIN, ...LATER] : LATER;
  g.morale(-Math.min(wear(n), Math.max(0, g.s.survivor.morale - B.MIND_FLOOR)));
  if (k >= 0) { const say = WALLS[cabin ? 'cabin' : 'camp'][k]; g.log(say[hash2(g.s.seed ^ 0x3143, day) % say.length], 'warn'); }
  else if (past > 0 && past % AGAIN === 0) g.log(later[(hash2(g.s.seed, 0x3142) + past / AGAIN) % later.length], 'warn');
}
