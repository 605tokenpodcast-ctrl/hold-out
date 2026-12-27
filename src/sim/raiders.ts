/**
 * #100: hungry-season raiders. From the lean late season a marten (small, common), a wolverine
 * (rare, bold) or wolves can find what you leave out: a snare left unchecked for more than a day,
 * fresh food with no raised cache in reach, or a kill left in the woods. They leave sign first
 * (tracks, scat, a sound in the night) for at least one full night, and only then, if you haven't
 * dealt with it, take something. Checking the snare, caching, curing or eating the food, or dealing
 * with the kill sends them on. A cache in reach always holds. A raider never hurts you or ends a run.
 *
 * Every roll here comes from its own hashed stream (seed, day), never g.rng, so the other night
 * dice keep their sequence.
 */
import type { Game } from './game';
import * as B from './balance';
import { hash2, hashString } from './rng';
import type { Structure } from './state';
import { byGuts } from './carcass';
import { reek, chewed } from './hides';

export type RaiderKind = 'marten' | 'wolverine' | 'wolves';
export type RaiderTarget = 'snare' | 'food' | 'carcass';
export interface Raider {
  kind: RaiderKind;
  target: RaiderTarget;
  /** The snare (structure id) it's after. */
  id?: number;
  /** Where its sign is (tile): the snare, your camp, or the kill. */
  x: number;
  y: number;
  /** The day (2 AM) it found the target. It takes nothing before foundDay + RAIDER_SIGN_NIGHTS. */
  foundDay: number;
  /** Nights it has raided. */
  raids: number;
}
export interface Bait { target: RaiderTarget; id?: number; x: number; y: number }

const SALT = hashString('raider');
/** The raiders' own dice for tonight: a pure hash of the seed, the day and k. */
export function raiderRoll(seed: number, day: number, k: number): number {
  return hash2(hash2(seed, SALT ^ day), k) / 4294967296;
}

const PERISHABLE = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'organ', 'fat'];
const freshKcal = (inv: Record<string, number>) => PERISHABLE.reduce((a, k) => a + (inv[k] ?? 0), 0);

/** A snare nobody has looked at for more than a day: a catch sits in the wire and smells. */
export const staleSnare = (g: Game, st: Structure) =>
  st.type === 'snare' && st.built && st.result !== 'lost' && g.s.minute - st.lastCheck > B.RAIDER_SNARE_STALE;

const cachedAt = (g: Game, p: { x: number; y: number }) => g.s.structures.some((st) => st.type === 'cache' && st.built && Math.hypot(st.x - p.x, st.y - p.y) <= B.CACHE_REACH);
/** The food it's after: a pile left at that spot, or else what's with you. */
const heapFor = (g: Game, r: Raider) => (g.s.heaps ?? []).find((h) => Math.hypot(h.x - r.x, h.y - r.y) <= B.LOAD_REACH) ?? null;

/** What a raider can find tonight. `cached`: a raised cache in reach of where you sleep guards the food. */
export function attractors(g: Game, cached: boolean): Bait[] {
  const s = g.s, out: Bait[] = [];
  for (const st of s.structures) if (staleSnare(g, st)) out.push({ target: 'snare', id: st.id, x: st.x, y: st.y });
  if (!cached && freshKcal(s.inv) + reek(g) >= B.RAIDER_FRESH_MIN) out.push({ target: 'food', x: Math.floor(s.x), y: Math.floor(s.y) });
  // #293: and what you left lying at a camp or in a pile somewhere, with no cache by it.
  for (const h of s.heaps ?? []) if (freshKcal(h.inv) >= B.RAIDER_FRESH_MIN && !cachedAt(g, h)) out.push({ target: 'food', x: h.x, y: h.y });
  if (s.carcass) out.push({ target: 'carcass', x: s.carcass.x, y: s.carcass.y });
  return out;
}

/** Is the raider's target still left out for it? */
function stillThere(g: Game, r: Raider, cached: boolean): boolean {
  if (r.target === 'snare') { const st = g.s.structures.find((x) => x.id === r.id); return !!st && staleSnare(g, st); }
  if (r.target === 'food') { const h = heapFor(g, r); return h ? !cachedAt(g, h) && freshKcal(h.inv) >= B.RAIDER_FRESH_MIN : !cached && freshKcal(g.s.inv) + reek(g) >= B.RAIDER_FRESH_MIN; }
  // #102: the kill it found, not whatever kill you have now: a new one gets its own sign first.
  const c = g.s.carcass;
  return !!c && c.x === r.x && c.y === r.y;
}

const where = (g: Game, r: Raider) => {
  if (r.target !== 'carcass') return r.target === 'snare' ? 'snare' : 'camp';
  const c = g.s.carcass;
  return c && c.x === r.x && c.y === r.y ? c.kind : 'old kill';
};

/** Sign in the night: what you hear, and what you find in the morning. No numbers. */
function signLine(g: Game, r: Raider, first: boolean): string {
  const at = where(g, r);
  if (r.kind === 'wolves') return first ? 'Wolves howl close by in the dark.' : `Wolves howl again, closer. Big tracks circle the ${at} in the morning.`;
  if (r.kind === 'wolverine') return first
    ? `A low growl somewhere out by the ${at} in the night.`
    : `Wide, heavy tracks round the ${at}, and something has dug at the snow. A wolverine, maybe.`;
  return first
    ? `Something small chatters out by the ${at} in the dark.`
    : `Small tracks all round the ${at}, and scat on a stump nearby. A marten has found it.`;
}

/**
 * 2 AM, from the lean late season: a raider finds something you've left out, leaves sign, and
 * (a full night later, if you haven't dealt with it) takes from it. `cached`: a cache in reach.
 */
export function raiderNight(g: Game, cached: boolean) {
  const s = g.s, day = g.day;
  const u = (k: number) => raiderRoll(s.seed, day, k);
  const r = s.raider ?? null;
  if (r) {
    // You dealt with it: checked the snare, cached or ate the food, took care of the kill.
    if (!stillThere(g, r, cached)) {
      s.raider = null;
      g.log(`The tracks round your ${where(g, r)} are old now. Whatever it was has moved on.`, 'good');
      return;
    }
    if (day < r.foundDay + B.RAIDER_SIGN_NIGHTS) { g.log(signLine(g, r, false), 'warn'); return; }
    raid(g, r);
    return;
  }
  if (g.seasonOf(day) < B.RAIDER_DAY) return; // the hungry late season (a hard winter, #117, brings it early)
  const baits = attractors(g, cached), crust = g.crust(); // a crust carries them anywhere too, and the wolves most of all
  if (!baits.length || u(0) >= (crust ? B.CRUST_RAIDERS : B.RAIDER_FIND) * (byGuts(g) ? B.GUTS_FIND : 1)) return; // #295: guts carry a long way
  const pick = baits[Math.floor(u(1) * baits.length)];
  const k = u(3);
  const kind: RaiderKind = k < B.RAIDER_WOLVERINE ? 'wolverine' : k < B.RAIDER_WOLVERINE + (crust ? B.CRUST_WOLVES : B.RAIDER_WOLVES) ? 'wolves' : 'marten';
  s.raider = { kind, ...pick, foundDay: day, raids: 0 };
  g.log(signLine(g, s.raider, true), 'warn');
}

/** The loss, never more than one a night, never from a cache in reach, never a run-ender. */
function raid(g: Game, r: Raider) {
  const s = g.s;
  r.raids++;
  if (r.target === 'snare') {
    const st = s.structures.find((x) => x.id === r.id)!;
    if (r.kind === 'marten') {
      // It robs the catch: fur and wire at the next check, the snare still set. Nothing more to take after that.
      if (st.robbed) { g.log(signLine(g, r, false), 'warn'); return; }
      st.robbed = true;
      g.log('Out on the trapline in the night, a marten got to something in your snare.', 'bad');
    } else {
      st.result = 'lost';
      if (r.kind === 'wolverine' && !st.cord) st.bent = true; // #272: the wire is still there, twisted
      g.log(r.kind === 'wolves' ? 'Wolves tore up your snare in the night.' : `A wolverine tore your snare apart in the night: ${st.cord ? 'cord bitten through' : 'wire twisted'}, stake pulled.`, 'bad');
      s.raider = null; // nothing left there for it
    }
    g.onStructures?.();
  } else if (r.target === 'food') {
    const take = r.kind === 'marten' ? B.RAIDER_TAKE_MARTEN : B.RAIDER_TAKE_BIG;
    const inv = heapFor(g, r)?.inv ?? s.inv;
    for (const k of PERISHABLE) inv[k] = Math.floor((inv[k] ?? 0) * (1 - take));
    g.log(r.kind === 'marten' ? 'A marten got into your fresh food in the night. A raised cache would keep it out.'
      : r.kind === 'wolves' ? 'Wolves came into camp in the night and dragged off some of your fresh food. A raised cache would hold.'
        : 'A wolverine got into your fresh food in the night and made a mess of it. A raised cache would hold.', 'bad');
    if (r.kind !== 'marten' && inv === s.inv) chewed(g); // #296
  } else {
    const cc = s.carcass!;
    const take = r.kind === 'marten' ? B.RAIDER_CARCASS_MARTEN : B.RAIDER_CARCASS_BIG;
    cc.kcal = Math.floor(cc.kcal * (1 - take));
    g.log(r.kind === 'wolves' ? `The wolves came back to the ${cc.kind} and tore into it.`
      : r.kind === 'wolverine' ? `A wolverine has been at the ${cc.kind}, dragging pieces off.`
        : `A marten has been feeding on the ${cc.kind}.`, 'bad');
    if (cc.kcal < 500) { s.carcass = null; s.raider = null; }
    g.onStructures?.();
  }
  g.morale(-B.RAIDER_STING);
}

/** At a snare check: the sign it left, if a raider has found this snare. */
export function snareSign(g: Game, st: Structure): string | null {
  const r = g.s.raider;
  if (!r || r.target !== 'snare' || r.id !== st.id) return null;
  return r.kind === 'marten' ? "Something's been at the bait. Small tracks all round the noose."
    : r.kind === 'wolves' ? 'Big tracks circle the snare. Something has been nosing at it.'
      : 'Wide, heavy tracks round the snare, and the stake has been dug at.';
}
