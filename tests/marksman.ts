import type { Action, Game } from '../src/sim/game';
import { Rng, hash2 } from '../src/sim/rng';
import { course, dropAt, flight, frightens, speedOf, standAt, BUILD, EYE, type Quarry, type Shot } from '../src/sim/hunting';

/** How a player shoots: hand error (radians, one standard deviation), how far out they judge the range (share), whether they wait for the right moment. */
export interface Hand { shake: number; range: number; patient: boolean; lead: number }
export const HANDS: Record<string, Hand> = {
  perfect: { shake: 0, range: 0, patient: true, lead: 1 },
  good: { shake: 0.0035, range: 0.08, patient: true, lead: 0.9 },
  new: { shake: 0.0065, range: 0.2, patient: true, lead: 0.3 },
  /** The owner's first tries, before the shot was made easier to read: 2 in 15 to 20. */
  first: { shake: 0.018, range: 0.35, patient: false, lead: 0 },
  rushed: { shake: 0.0075, range: 0.25, patient: false, lead: 0 },
};
const DRAW = 900;

/** The shot this player takes at this animal, or null if the moment never comes. `roll`: their luck (0..1). */
export function shootAs(q: Quarry, h: Hand, roll: () => number): Shot | null {
  const gauss = () => { let s = 0; for (let i = 0; i < 12; i++) s += roll(); return s - 6; }, spells = course(q).spells;
  let from = 700 + 500 * roll();
  if (h.patient) {
    // Draws as the head goes down, and only if the animal is side on.
    const s = spells.find((x) => x.does === 'feed' && x.side >= 0.8 && x.to - Math.max(x.from, from) > DRAW + 500) ?? spells.find((x) => x.does === 'feed' && x.to - Math.max(x.from, from) > DRAW + 300);
    if (!s) return null;
    from = Math.max(s.from + 200, from);
  }
  const t = Math.round(from + DRAW + (h.patient ? 300 : 0)), fright = frightens(q, from);
  const now = standAt(q, t, fright);
  if (now.does === 'gone') return null;
  const b = BUILD[q.kind], v = speedOf(q.weapon, 100, q.rough), then = standAt(q, t + now.r / v * 1000, fright), judged = now.r * (1 + gauss() * h.range);
  const u = now.u + (then.u - now.u) * h.lead + then.way * b.vf * then.side, ax = u / then.r + gauss() * h.shake, ay = (b.vy - EYE - dropAt(q.weapon, 100, judged, q.rough)) / then.r + gauss() * h.shake;
  return [t, 100, Math.round(ax * 10000), Math.round(ay * 10000), fright];
}
export const lands = (q: Quarry, s: Shot | null) => (s ? flight(q, s).where : 'none');

/** How the bots hunt: by the odds (the 2D game), unless a test puts the bow in their hands (`byHand`). */
export const HUNTER = { take: (_g: Game, a: Action): void => a.run() };
export const byHand = (h: Hand) => (g: Game, a: Action) => {
  g.stalk(a);
  for (let q = g.s.quarry; q; q = g.s.quarry) { const luck = new Rng(hash2(q.seed, 31 + q.tries)); g.loose(shootAs(q, h, () => luck.next())); }
};
