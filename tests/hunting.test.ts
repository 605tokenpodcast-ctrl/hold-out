import { describe, expect, it } from 'vitest';
import { newGame, Game } from '../src/sim/game';
import { verifySave } from '../src/sim/replay';
import { Rng } from '../src/sim/rng';
import { BUILD, NOTICE, course, fair, flight, frightens, sits, standAt, type Prey, type Quarry, type Shot } from '../src/sim/hunting';
import { HANDS, byHand, lands, shootAs } from './marksman';

/** Hands-on hunting (rules v28): the 3D game's shot at the animal the 2D game rolls for. */
const KIT = ['bow', 'axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'bag', 'trailmix'];
const quarry = (kind: Prey, seed: number): Quarry => ({ kind, weapon: kind === 'grouse' ? 'sling' : 'bow', seed, rest: 60, tries: 0 });
const huntOf = (g: Game) => g.actionsHere().find((a) => a.id === 'hunt' && !a.disabled)!;
/** A fresh game, dropped somewhere you can hunt. */
function fresh(seed: string): () => Game {
  for (let slot = 0; slot < 12; slot++) if (huntOf(new Game(newGame(seed, slot, KIT)))) return () => new Game(newGame(seed, slot, KIT));
  throw new Error('no woods at any drop');
}
/** A game where a hunt has come on an animal. */
function met(want: (q: Quarry) => boolean = () => true): Game {
  for (let i = 0; i < 400; i++) { const g = fresh(`hunt${i}`)(); g.stalk(huntOf(g)); if (g.s.quarry && want(g.s.quarry)) return g; }
  throw new Error('nothing showed');
}
const big = (q: Quarry) => !!BUILD[q.kind].neck;

describe('hunting by hand', () => {
  it('with perfect aim brings home just what the odds do, hunt for hunt, and never more', () => {
    let kills = 0;
    for (let i = 0; i < 60; i++) {
      const make = fresh(`even${i}`), odds = make(), hand = make(), won = (g: Game) => g.s.stats.gameCaught;
      odds.hunt('bow'); hand.stalk(huntOf(hand));
      const q = hand.s.quarry;
      if (q) { const shot = shootAs(q, HANDS.perfect, () => 0.5); hand.loose(shot); if (shot) expect(won(hand)).toBe(won(odds)); }
      expect(won(hand)).toBeLessThanOrEqual(won(odds));
      expect(!!q).toBe(won(odds) > 0); kills += won(hand);
    }
    expect(kills).toBeGreaterThan(0);
  });
  it('is a skill: practice pays, a first try mostly fails, and rushing costs', () => {
    const rate = (hand: string, kind: Prey) => { const r = new Rng(5); let n = 0; for (let i = 0; i < 400; i++) if (lands(quarry(kind, i * 7919 + 1), shootAs(quarry(kind, i * 7919 + 1), HANDS[hand], () => r.next())) === 'vitals') n++; return n / 400; };
    expect(rate('perfect', 'deer')).toBeGreaterThan(0.97);
    const good = rate('good', 'deer'), fresh = rate('new', 'deer'), rushed = rate('rushed', 'deer'), first = rate('first', 'deer');
    expect(good).toBeGreaterThan(0.85); expect(good).toBeLessThan(0.995);
    expect(fresh).toBeGreaterThan(0.5); expect(fresh).toBeLessThan(0.8);
    expect(first).toBeGreaterThan(0.08); expect(first).toBeLessThan(0.3);
    expect(rushed).toBeLessThan(fresh);
  });
  it('plays back from the log to the same end, hit or miss', () => {
    for (const hand of ['good', 'rushed']) for (let i = 0; i < 6; i++) {
      const g = fresh(`back${i}`)();
      for (let n = 0; n < 4 && !g.s.exit; n++) { const a = huntOf(g); if (a) byHand(HANDS[hand])(g, a); }
      expect(g.s.inputs!.some((e) => e[0] === 'h')).toBe(true);
      expect(verifySave(g.s)).toMatchObject({ ok: true });
    }
  });
  it('a changed shot in the log no longer matches the run', () => {
    const g = met(big); g.loose(shootAs(g.s.quarry!, HANDS.perfect, () => 0.5));
    const s = structuredClone(g.s), z = s.inputs!.find((e) => e[0] === 'z')!; (z as unknown as [string, Shot])[1][3] += 5000;
    expect(verifySave(s).ok).toBe(false);
  });
  it('takes no shot a bow could not make', () => {
    expect(fair(null)).toBe(true); expect(fair([1500, 100, 0, 0, -1])).toBe(true);
    for (const bad of [[1500, 101, 0, 0, -1], [1500, 20, 0, 0, -1], [-1, 100, 0, 0, -1], [1500, 100, 0.5, 0, -1], [1500, 100, 0, 0, 1600], [1500, 100, 0, 0], 'x', [NaN, 100, 0, 0, -1]]) expect(fair(bad)).toBe(false);
    const g = met(); expect(g.loose([1500, 20, 0, 0, -1] as Shot)).toBeUndefined(); expect(g.s.quarry).toBeTruthy();
  });
  it('the animal is gone if you do anything else, and time only passes once it is over', () => {
    const g = met(); const m = g.s.minute;
    g.realTick(1, false);
    expect(g.s.quarry).toBeNull(); expect(g.s.minute).toBe(m + 1);
    const b = met(), m1 = b.s.minute, rest = b.s.quarry!.rest;
    expect(b.loose(null)).toBe('left'); expect(b.s.minute).toBeGreaterThanOrEqual(m1 + rest); expect(b.s.stats.gameCaught).toBe(0);
  });
  it('a miss costs a big animal, and the time to find the arrow', () => {
    const g = met(big), m = g.s.minute, rest = g.s.quarry!.rest;
    expect(g.loose([2000, 100, 0, 9000, -1])).toBe('miss');
    expect(g.s.minute).toBeGreaterThanOrEqual(m + rest + 20); expect(g.s.quarry).toBeNull();
  });
  it('drawing while its head is up frightens it, after a moment', () => {
    const q = quarry('deer', 99), look = course(q).spells.find((s) => s.does === 'look')!, feed = course(q).spells.find((s) => s.does === 'feed')!;
    expect(frightens(q, feed.from + 100)).toBe(-1); expect(frightens(q, look.from + NOTICE - 10)).toBe(-1);
    const t = look.from + NOTICE + 10; expect(frightens(q, t)).toBe(t);
    expect(standAt(q, t + 200, t).does).toBe('look'); expect(standAt(q, t + 900, t).does).toBe('flee'); expect(standAt(q, t + 4000, t).does).toBe('gone');
  });
  it('a missed bird may sit for one more try, just where it was', () => {
    let sat = 0;
    for (let i = 0; i < 40; i++) {
      const q = quarry('grouse', i * 31 + 7), shot: Shot = [2500, 100, 0, 9000, -1];
      expect(flight(q, shot).where).toBe('miss');
      if (!sits(q, shot)) continue;
      sat++; const at = standAt(q, 2500), next: Quarry = { ...q, tries: 1, from: [Math.round(at.u * 100), Math.round(at.r * 100), at.way] }, now = standAt(next, 0);
      expect(now.u).toBeCloseTo(at.u, 1); expect(now.r).toBeCloseTo(at.r, 1); expect(sits(next, shot)).toBe(false);
    }
    expect(sat).toBeGreaterThan(8); expect(sat).toBeLessThan(32);
  });
});
