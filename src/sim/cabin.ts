/**
 * A cabin's air and its cold hours. #268: with the door shut on a fire the smoke that never finds the chimney stays in,
 * and hours of it wear on you a little, until the door is opened. #269: in deep cold a cabin gives up more of its warmth
 * in the hours before dawn, the more so once the fire has burned down, so a banked fire and a good bed are felt.
 */
import type { Game } from './game';
import type { Structure } from './state';
import * as B from './balance';
import { clamp, hash2 } from './rng';
import { smokeOf } from './wood';
import { choked } from './flue';

/** The fire burning in it, if there is one. */
const hearth = (g: Game, st: Structure) => g.s.structures.find((f) => f.type === 'campfire' && f.built && f.fuel > 0 && g.coverFor(f) === st);
const pick = (g: Game, salt: number, lines: readonly string[]) => lines[hash2(g.s.seed ^ salt, g.day) % lines.length];

// ---------- #268 Stale air ----------

const THICK = [
  'The air in here has gone thick. Smoke hangs under the rafters and your eyes sting.',
  'The cabin smells of old smoke and wet wool, and there is a grey layer hanging under the roof. It catches in your throat.',
  'You notice you have been rubbing your eyes for an hour. The smoke has nowhere to go in here.',
];
const HEAD = [
  'You wake with a thick head. The air in here is grey and sour with smoke.',
  'Your head aches before you have even sat up. All night you have been breathing the same smoky air.',
  'Your head is thick and your mouth tastes of soot. Nothing has moved in this air all night.',
];
const AIRED = [
  'Cold air pours in along the floor, and the smoke rolls out over your head. You can breathe again.',
  'The smoke goes out past you in one long grey breath, and the cold comes in clean behind it.',
];

/** Called every game minute for a cabin whose door is shut, or whose air hasn't cleared. */
export function airMinute(g: Game, st: Structure, home: Structure | null, sleeping: boolean) {
  const was = st.stale ?? 0, v = g.s.survivor;
  const f = hearth(g, st);
  // Green wood fills it faster (#291), and so does a chimney thick with tar (#298).
  const change = !st.doorShut ? -1 / B.STALE_CLEAR : f ? (1 - B.STALE_GAPS * (st.wear ?? 0) / 100) * smokeOf(f) * (1 + choked(st)) / B.STALE_FULL : -1 / B.STALE_SETTLE;
  const now = clamp(was + change, 0, 1);
  if (now > 0) st.stale = now; else delete st.stale;
  if (home !== st || sleeping) return;
  if (v.morale > B.STALE_FLOOR) v.morale -= B.STALE_MORALE * now;
  if (now >= B.STALE_BAD && was < B.STALE_BAD && !v.warned.stale) { v.warned.stale = true; g.log(pick(g, 0x268a, THICK), 'warn'); }
}
/** How well you rest in this air: the share of it you get. */
export const restIn = (st: Structure | null): number => 1 - B.STALE_SLEEP * (st?.stale ?? 0);
/** The door has just been opened. */
export function aired(g: Game, st: Structure) { if ((st.stale ?? 0) >= B.STALE_BAD) g.log(pick(g, 0x268b, AIRED), 'good'); }

// ---------- #269 The hours before dawn ----------

/** How far into the coldest hours it is, 0..1: from 2 in the morning, at its worst at 5, and over by 8. */
const smallHours = (h: number) => (h <= B.DAWN_HOURS[0] || h >= B.DAWN_HOURS[2] ? 0 : h < B.DAWN_HOURS[1] ? (h - B.DAWN_HOURS[0]) / (B.DAWN_HOURS[1] - B.DAWN_HOURS[0]) : (B.DAWN_HOURS[2] - h) / (B.DAWN_HOURS[2] - B.DAWN_HOURS[1]));
const deepCold = (air: number) => clamp((B.DAWN_COLD_FROM - air) / (B.DAWN_COLD_FROM - B.DAWN_COLD_FULL), 0, 1);

/** The warmth (°F) a cabin has lost to the cold just now, on top of any other night's. */
export function dawnLoss(g: Game, st: Structure): number {
  if (st.type !== 'cabin') return 0;
  const bite = smallHours(g.hour) * deepCold(g.air);
  return bite ? B.DAWN_LOSS * bite * (hearth(g, st) ? B.DAWN_BURNING : (st.warmUntil ?? 0) > g.s.minute ? B.DAWN_HELD : 1) : 0;
}

export const DAWN_COLD = [
  'The fire died in the night, and before light the cold came in through the logs. There is frost on your bedding where you breathed.',
  'You lay curled up small for the last of the night, listening to the logs crack. The hearth is grey and the water by it has a skin of ice.',
];
export const DAWN_WARM = [
  'It was the kind of night that splits trees, and the fire was still going when you woke. You lie a minute longer in the warm.',
  'Outside the timber is cracking with cold. In here the embers are still red, and only the nail heads by the door are white with frost.',
];
/** The coldest you lay in those hours (°F, as you felt it), and whether they were bitter: kept while you sleep. */
export interface Night { least: number; bitter: boolean }
export const fallAsleep = (): Night => ({ least: Infinity, bitter: false });
export function asleep(g: Game, st: Structure | null, feels: number, n: Night) {
  if (st?.type !== 'cabin' || !smallHours(g.hour)) return;
  n.least = Math.min(n.least, feels);
  if (smallHours(g.hour) * deepCold(g.air) >= B.DAWN_SAID) n.bitter = true;
}
/** You wake after a long sleep: what the air has done to your head, and how the last of the night was. Each is said when it's news, not every morning. */
export function woke(g: Game, st: Structure | null, n: Night) {
  const seen = g.s.survivor.warned, v = g.s.survivor;
  if (st?.type !== 'cabin') return;
  if ((st.stale ?? 0) >= B.STALE_BAD) {
    g.morale(-Math.min(B.STALE_WAKE, Math.max(0, v.morale - B.STALE_FLOOR)));
    if (!seen.thick) { seen.thick = true; g.log(pick(g, 0x268c, HEAD), 'warn'); }
  } else seen.stale = seen.thick = false;
  if (!n.bitter) return;
  const burning = !!hearth(g, st), cold = !burning && n.least < B.DAWN_FELT, warm = burning && n.least >= B.DAWN_FELT;
  if (cold && !seen.dawncold) g.log(pick(g, 0x269a, DAWN_COLD), 'warn');
  if (warm && !seen.dawnwarm) g.log(pick(g, 0x269b, DAWN_WARM), 'good');
  if (cold || warm) { seen.dawncold = cold; seen.dawnwarm = warm; }
}
