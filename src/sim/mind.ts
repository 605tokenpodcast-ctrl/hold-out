/**
 * Deep winter, step 3: the mind (owner, Dec 26). From about six weeks in, days in a row that never leave camp
 * wear on you, each a little more than the one before, and nothing at camp makes up for it but finishing
 * something. An hour out of sight of camp breaks the run, and so does country you have never stood in, which
 * lifts you besides. How it shows: the log, the edges of the picture and the sounds of the night.
 *
 * Where you have been goes by the ground you have walked into, never by what you have seen: loading a save shows
 * you more of the map (Game.explore), and a replay has no loads.
 */
import type { Game } from './game';
import { FOG_CHUNK } from './state';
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

/** Is this out of sight of where you slept? (Before you ever have, and in a run saved before this: of your nearest roof or fire.) */
function away(g: Game, x: number, y: number): boolean {
  const bed = g.s.mind?.bed, at = bed ? { x: bed[0], y: bed[1] } : g.haulAnchor();
  return !!at && Math.hypot(at.x - x, at.y - y) > B.MIND_FAR;
}

const OUT = [
  'Out of sight of camp at last. You had forgotten how big the sky is. Your head clears with every step.',
  'You look back, and there is no camp, only trees. Something in your chest lets go, and you breathe out for what feels like the first time in days.',
  'Snow, sky, your own breath, and nothing here that you built or have to mend. Camp can wait. Your head is quieter already.',
];
const DONE = 'It is finished, and it strikes you that for a whole hour you never once thought about the walls.';
/** By the ground you are standing on when it comes to you. */
const NEW: [Tile[], string[]][] = [
  [[Tile.Water, Tile.Deep], ['You have never stood on this stretch of the lake. A new shoreline, new hills behind it, and not one track but yours. You could laugh out loud.']],
  [[Tile.Rock, Tile.Sand], ['You come up onto bare ground you have never stood on, and the country goes on and on in front of you, white and blue. None of it knows you are here. It does you good.']],
  [[Tile.Meadow, Tile.Bog], ['Open white ground you have never crossed, smooth as a sheet to the far trees. You stand at the edge of it a while before you put the first track in.']],
  [[], ['Timber you have never walked in. Every tree is a stranger, and after all these weeks of the same ones that feels like company.', 'You have never been this way. You catch yourself looking at things again, really looking: bark, tracks, the light coming through.']],
];
/** The run at camp is broken, once a day. The day's own midnight counts it. */
function broke(g: Game, why: Broke) {
  const m = mind(g), long = m.shut > B.MIND_FREE;
  g.s.dayFlags.got ??= why;
  m.shut = 0;
  if (long && why === 'trip') g.log(OUT[hash2(g.s.seed ^ 0x3140, g.day) % OUT.length], 'good');
  if (long && why === 'work') g.log(DONE, 'good');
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
  const t = g.tileAt(x, y), lines = (NEW.find(([on]) => on.includes(t)) ?? NEW[NEW.length - 1])[1];
  g.log(lines[hash2(g.s.seed ^ 0x3141, g.day) % lines.length], 'good');
  g.event('walked new country');
}
/** Called every game minute you're awake: time spent out of sight of camp. */
export function minute(g: Game) {
  const f = g.s.dayFlags;
  if (g.day < B.MIND_FROM || f.got || !away(g, g.tx, g.ty)) return;
  f.away = (f.away ?? 0) + 1;
  if (f.away >= B.MIND_TRIP) broke(g, 'trip');
}
/** A piece of work done: a shelter or a cache, a carving, the toboggan. */
export function finished(g: Game) { if (g.day >= B.MIND_FROM) broke(g, 'work'); }
/** You lie down for the night here. */
export function lieDown(g: Game) { if (g.hour >= 17 || g.hour < 6) mind(g).bed = [g.tx, g.ty]; }

const WALLS = [
  'You have not been out of sight of camp for days, and the walls have started to lean in. An hour somewhere else would do you good.',
  'You catch yourself arguing with the kettle. The same walls, the same path to the water, the same stump. You need to get out of here for a while.',
  'You have been pacing: door to fire, fire to door. The walls are closer than they were. Anywhere out there would be better than this.',
];
const LATER = [
  'You lose half the evening staring at one log in the wall, following the grain. When you look up the fire is nearly out.',
  'You snap at the fire for spitting, out loud, and then sit there listening to how that sounded.',
  'You start a job, forget what it was for, and stand there with the thing in your hand. You have to get out of this camp.',
  'You lie awake listening for a voice. There is only the tick of the fire, and the walls easing in the cold.',
];
/** The nights it is said out loud, by the days in a row: the first three, and then now and then. */
const SAID = [B.MIND_FREE + 1, B.MIND_FREE + 4, B.MIND_FREE + 8], AGAIN = 5;
/** At midnight, from how the day that ended was spent. */
export function dayEnds(g: Game, day: number) {
  if (day < B.MIND_FROM || g.s.exit || g.s.dayFlags.got) return;
  const n = ++mind(g).shut, k = SAID.indexOf(n), past = n - SAID[SAID.length - 1];
  g.morale(-wear(n));
  if (k >= 0) g.log(WALLS[k], 'warn');
  else if (past > 0 && past % AGAIN === 0) g.log(LATER[(hash2(g.s.seed, 0x3142) + past / AGAIN) % LATER.length], 'warn');
}
