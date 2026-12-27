/**
 * Dry wood and green (#291). A tree that was standing alive gives green logs: they hiss and smoke, they give less
 * warmth, and they will not catch without a bed of coals under them. A dead snag, deadfall, and logs that have lain
 * weeks in the stack burn hot and clean. Either will do to build with.
 */
import type { Game } from './game';
import type { Action, Structure } from './state';
import * as B from './balance';
import { owned, stores } from './load';
import { fray } from './wear';

export type Green = 'green_spruce' | 'green_birch';
/** The green stacks, in the order you'd build with them: spruce first, since birch is the better of the two on a fire. */
export const GREEN: readonly Green[] = ['green_spruce', 'green_birch'];

export const greenLogs = (g: Game): number => g.count('green_spruce') + g.count('green_birch');
/** Every log in this pile, dry or green; and every one you have at hand. */
export const logsIn = (inv: Record<string, number>): number => Math.floor(inv.log ?? 0) + Math.floor(inv.green_spruce ?? 0) + Math.floor(inv.green_birch ?? 0);
export const timber = (g: Game): number => logsIn(g.s.inv);

/** Green logs into the stack to dry. */
export function stack(g: Game, kind: Green, n: number) {
  const d = (g.s.drying ??= []), last = d.at(-1), today = d.find((b) => b[0] === kind && b[1] === g.day);
  if (today) today[2] += n; else if (!last || last[1] <= g.day) d.push([kind, g.day, n]);
}
/** Green logs off the stack: the last felled first, so the rest goes on drying. */
export function unstack(g: Game, kind: Green, n: number) {
  g.spend({ [kind]: n });
  let left = n;
  const d = g.s.drying ?? [];
  for (let i = d.length - 1; i >= 0 && left > 0; i--) if (d[i][0] === kind) { const k = Math.min(left, d[i][2]); d[i][2] -= k; left -= k; }
  g.s.drying = d.filter((b) => b[2] > 0);
}
/** Midnight: what has lain long enough is dry wood now. */
export function newDay(g: Game, day: number) {
  let dry = 0;
  g.s.drying = (g.s.drying ?? []).filter(([kind, felled, n]) => {
    if (day - felled < B.SEASON_DAYS) return true;
    // Same logs, another stack: each pile keeps its own (#293).
    let k = Math.min(n, owned(g, kind)); dry += k;
    for (const inv of stores(g)) { const m = Math.min(k, Math.floor(inv[kind] ?? 0)); if (m > 0) { inv[kind] -= m; inv.log = (inv.log ?? 0) + m; k -= m; } }
    return false;
  });
  if (dry) g.log('You knock two logs from the bottom of the stack together and they ring. The wood you felled weeks ago has dried.', 'good');
}

/** Can you pay for a build that takes logs, dry or green? */
export function affords(g: Game, cost: Record<string, number>): boolean {
  const { log = 0, ...rest } = cost;
  return timber(g) >= log && g.canAfford(rest);
}
/** Pays for it: the green logs first, and the dry ones kept for the fire. */
export function pay(g: Game, cost: Record<string, number>) {
  let { log = 0, ...rest } = cost;
  g.spend(rest);
  for (const k of GREEN) { const n = Math.min(log, g.count(k)); if (n) unstack(g, k, n); log -= n; }
  if (log) g.spend({ log });
}

// ---------- On the fire ----------

/** How much of what's burning is green: [spruce, birch], each 0..1. */
export function greenOf(f: Structure): [number, number] {
  if (f.fuel <= 0) return [0, 0];
  const s = Math.min(1, (f.wetSpruce ?? 0) / f.fuel);
  return [s, Math.min(1 - s, (f.wetBirch ?? 0) / f.fuel)];
}
/** Wood on the fire: so many minutes of it. */
export function feed(g: Game, f: Structure, kind: 'log' | 'stick' | Green, mins: number) {
  const was = f.fuel;
  f.fuel = Math.min(B.FIRE_FULL, was + mins);
  if (kind === 'green_spruce') f.wetSpruce = (f.wetSpruce ?? 0) + f.fuel - was;
  if (kind === 'green_birch') f.wetBirch = (f.wetBirch ?? 0) + f.fuel - was;
}
/** It has burned down from `was` minutes of fuel to what it has now. */
export function burned(f: Structure, was: number) {
  const left = was > 0 ? f.fuel / was : 0;
  for (const k of ['wetSpruce', 'wetBirch'] as const) if (f[k] !== undefined) { const n = f[k]! * left; if (n > 0.01) f[k] = n; else delete f[k]; }
}
/** The share of its warmth a fire gives, for the green wood in it. */
export function heatOf(f: Structure): number { const [s, b] = greenOf(f); return 1 - s * B.GREEN_COLD.green_spruce - b * B.GREEN_COLD.green_birch; }
/** How much longer it takes to cook on. */
export function slowOf(f: Structure): number { const [s, b] = greenOf(f); return 1 + (s + b) * B.GREEN_COOK; }
/** How much smoke it makes, against dry wood. */
export function smokeOf(f: Structure): number { const [s, b] = greenOf(f); return 1 + (s + b * 0.6) * B.GREEN_SMOKE; }
/** Has it a bed of coals that will take a green log? */
const bedded = (g: Game, f: Structure) => f.fuel >= B.GREEN_FUEL && g.s.minute - (f.lit ?? 0) >= B.GREEN_BED;

const SPRUCE_ON = 'The green spruce hisses and weeps at the cut ends, and thick pale smoke rolls off it.';
const BIRCH_ON = 'The green birch steams and sulks a long while before it takes.';
const DRY_ON = 'The dry log catches along its whole length, and the fire burns up clear and bright.';
/** A line for the first of the day. */
function once(g: Game, key: string, text: string) { if (g.s.dayFlags.used.includes(key)) return; g.s.dayFlags.used.push(key); g.log(text); }

/** The rows for putting logs on: dry, and each kind of green you have. */
export function logActions(g: Game, f: Structure, full: string | undefined): Action[] {
  const out: Action[] = [], live = f.fuel > 0, coals = !live && (f.coals ?? 0) > 0;
  if (!live && !coals) return out;
  const fierce = () => { f.fierce = Math.max(f.fierce ?? 0, g.s.minute + B.FIERCE_MIN); };
  if (g.count('log') > 0) out.push(g.act('fuel-log', `Add a dry log to the ${live ? 'fire' : 'coals'}`, 2, 1, () => {
    const [s, b] = greenOf(f);
    if (s + b > 0.5) once(g, 'dry-on', DRY_ON);
    g.spend({ log: 1 }); g.maybeBurn(0.01); feed(g, f, 'log', 120); f.coals = 0; fierce(); g.onStructures?.();
  }, full));
  if (!live) return out;
  const wants = full ?? (bedded(g, f) ? undefined : 'Green wood only hisses and blackens on it: it wants a bed of coals first');
  for (const kind of ['green_birch', 'green_spruce'] as const) if (g.count(kind) > 0) {
    out.push(g.act(kind === 'green_birch' ? 'fuel-gbirch' : 'fuel-gspruce', `Add a green ${kind === 'green_birch' ? 'birch' : 'spruce'} log to the fire`, 2, 1, () => {
      unstack(g, kind, 1); g.maybeBurn(0.01);
      if (!bedded(g, f)) { g.log('It lies there and hisses, and the fire goes out from under it.', 'warn'); return; } // it burned down while you were at it
      feed(g, f, kind, 120); fierce(); once(g, kind + '-on', kind === 'green_birch' ? BIRCH_ON : SPRUCE_ON); g.onStructures?.();
    }, wants));
  }
  const smoulder = 'You bank the fire with three big logs. It will smoulder for hours.';
  if (g.count('log') >= 3) out.push(g.act('bank', 'Bank the fire with 3 dry logs for the night', 5, 1, () => { g.spend({ log: 3 }); feed(g, f, 'log', 480); g.log(smoulder); g.onStructures?.(); }, full));
  if (greenLogs(g) >= 3) out.push(g.act('bank-green', 'Bank the fire with 3 green logs for the night', 5, 1, () => {
    let need = 3;
    for (const kind of ['green_birch', 'green_spruce'] as const) { const n = Math.min(need, g.count(kind)); if (n) { unstack(g, kind, n); feed(g, f, kind, 160 * n); } need -= n; }
    g.log('You bank the fire with three green logs. They hiss on the coals, and will last the night if they don\'t put it out.'); g.onStructures?.();
  }, wants));
  return out;
}

/** Once an hour for every fire that's burning: green spruce spits, and a spark goes where it goes. */
export function spits(g: Game, f: Structure, cover: Structure | null) {
  const [s] = greenOf(f);
  if (s < 0.05) return;
  const near = Math.hypot(f.x + 0.5 - g.s.x, f.y + 0.5 - g.s.y) <= 2.2;
  if (near && g.rng.chance(B.SPIT_COAT * s)) {
    fray(g, 'coat', B.SPIT_COAT_WEAR);
    if (!g.sleepingNow) once(g, 'singed', 'The spruce spits, and a spark burns through your sleeve before you can slap it out.');
  }
  const tarp = cover && (cover.type === 'leanto' || cover.tarped);
  if (tarp && g.s.gear.tarp > 10 && g.rng.chance(B.SPIT_TARP * s)) {
    g.s.gear.tarp = Math.max(10, g.s.gear.tarp - B.SPIT_TARP_WEAR);
    if (!g.sleepingNow) once(g, 'pinhole', 'A spark off the green spruce goes up through the tarp. You can see daylight in the hole it left.');
  }
}
