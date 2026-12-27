import { describe, it, expect } from 'vitest';
import type { Game } from '../src/sim/game';
import type { Structure } from '../src/sim/state';
import * as CABIN from '../src/sim/cabin';
import { campOn, job, put, said, when } from './winter-camp';
import { frostLevel, roomAir, roomHeat, warmth } from '../src/game/room-look';

/** #268 a shut cabin goes stale with a fire in it; #269 in deep cold a cabin gives up more of its warmth before dawn. */
const cabinOf = (g: Game) => g.s.structures.find((st) => st.type === 'cabin')!, fireOf = (g: Game) => g.s.structures.find((st) => st.type === 'campfire')!;
const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'bag', 'salt'];
const sit = (g: Game, minutes: number) => { for (let i = 0; i < minutes; i++) g.realTick(1, false); };

describe('#268 the air in a shut cabin', () => {
  const shutIn = (more: Partial<Structure> = {}, kit = KIT) => { const g = campOn(30, 12, { kit, seed: 'stale' }); Object.assign(cabinOf(g), { doorShut: true, ...more }); fireOf(g).fuel = 720; return g; };

  it('thickens over hours with the hearth going, and not at all with the door open or no fire', () => {
    const g = shutIn(); sit(g, 60);
    const hour = cabinOf(g).stale!; expect(hour).toBeGreaterThan(0.05); expect(hour).toBeLessThan(0.4);
    sit(g, 9 * 60); expect(cabinOf(g).stale).toBe(1);
    const open = shutIn({ doorShut: false }); sit(open, 300); expect(cabinOf(open).stale).toBeUndefined();
    const cold = shutIn(); fireOf(cold).fuel = 0; sit(cold, 300); expect(cabinOf(cold).stale).toBeUndefined();
  });

  it('a cabin with gaps in its walls airs itself better than a tight one', () => {
    const tight = shutIn(), worn = shutIn({ wear: 80 }); sit(tight, 180); sit(worn, 180);
    expect(cabinOf(worn).stale!).toBeLessThan(cabinOf(tight).stale! * 0.8);
  });

  it('opening the door clears it in minutes, and nothing is left of it', () => {
    const g = shutIn({ stale: 1 }); job(g, 'door')!.run(); sit(g, 10);
    expect(cabinOf(g).stale!).toBeLessThan(0.7); sit(g, 25); expect(cabinOf(g).stale).toBeUndefined();
  });

  it('it wears on your spirits a little while you sit in it, and never by itself for long', () => {
    const spent = (stale: number) => { const g = shutIn({ stale }), from = g.s.survivor.morale; sit(g, 240); return from - g.s.survivor.morale; };
    const cost = spent(1) - spent(0); // (the other goes stale too, meanwhile)
    expect(cost).toBeGreaterThan(0.05); expect(cost).toBeLessThan(1.5);
    // Outside it, it's nothing to you.
    const out = shutIn({ stale: 1 }), in2 = shutIn({ stale: 1 }); out.s.x += 8; in2.s.x += 8; delete cabinOf(in2).stale; cabinOf(in2).doorShut = false; sit(out, 60); sit(in2, 60);
    expect(out.s.survivor.morale).toBeCloseTo(in2.s.survivor.morale, 6);
  });

  it('you sleep a little worse in it, and wake with a thick head, which is said once and not every morning', () => {
    const night = (g: Game, day: number) => { when(g, day, 22); fireOf(g).fuel = 700; const n = g.s.log.length, m = g.s.survivor.morale; g.sleepAction().run(); return { lines: said(g, n), morale: g.s.survivor.morale - m }; };
    const a = shutIn(), b = shutIn({ doorShut: false }), bad = night(a, 30), good = night(b, 30);
    const nap = (stale: number) => { const g = shutIn({ stale }); g.s.survivor.fatigue = 90; g.sleepAction(180).run(); return g.s.survivor.fatigue; };
    expect(nap(1)).toBeGreaterThan(nap(0) + 1); expect(nap(1)).toBeLessThan(nap(0) + 8);
    expect(bad.morale).toBeLessThan(good.morale - 1); expect(bad.morale).toBeGreaterThan(good.morale - 5);
    const thick = (l: string[]) => l.filter((t) => /thick head|head is thick|head aches/.test(t)).length;
    expect(thick(bad.lines)).toBe(1); expect(thick(good.lines)).toBe(0); expect(thick(night(a, 31).lines), 'not again the next day').toBe(0);
    cabinOf(a).doorShut = false; night(a, 32); cabinOf(a).doorShut = true; expect(thick(night(a, 33).lines), 'but after a night of clean air it is news').toBe(1);
  });

  it('says so once when it gets bad while you are up, and what opening the door does then', () => {
    const g = shutIn({ stale: 0.45 }), n = g.s.log.length; sit(g, 120);
    expect(said(g, n).filter((t) => /smoke/i.test(t)).length).toBe(1);
    const m = g.s.log.length; job(g, 'door')!.run(); expect(said(g, m).length).toBe(1); expect(said(g, m)[0]).toMatch(/smoke/);
    for (const t of said(g, n)) expect(t, t).not.toMatch(/\d/);
    const fresh = shutIn(), k = fresh.s.log.length; job(fresh, 'door')!.run(); expect(said(fresh, k)).toEqual([]);
  });

  it('is never enough to end a run: it stops short of despair', () => {
    const g = shutIn({ stale: 1 }); g.s.survivor.morale = 12; const other = shutIn({ doorShut: false }); other.s.survivor.morale = 12;
    sit(g, 300); sit(other, 300); expect(g.s.survivor.morale).toBeCloseTo(other.s.survivor.morale, 6);
  });

  it('only a cabin has it, and one that is wrecked has none left', () => {
    const g = shutIn({ stale: 0.8, wear: 95 }); for (let i = 0; i < 60 && cabinOf(g).built; i++) g.storm(1);
    expect(cabinOf(g).built).toBe(false); expect(cabinOf(g).stale).toBeUndefined();
    const hut = campOn(30, 12, { bare: true }); put(hut, 'debris', hut.tx, hut.ty); put(hut, 'campfire', hut.tx + 1, hut.ty, { fuel: 700 }); sit(hut, 200); expect(hut.s.structures[0].stale).toBeUndefined();
  });
});

describe('#269 the hours before dawn', () => {
  /** Lying in a cabin at this hour with the air outside at this temperature, and the hearth burning, still warm, or long dead. */
  const lying = (air: number, hour: number, hearth: 'burning' | 'held' | 'dead', kit = KIT) => {
    const g = campOn(60, hour, { kit, seed: 'dawn' }); Object.defineProperty(g, 'air', { get: () => air });
    fireOf(g).fuel = hearth === 'burning' ? 300 : 0; fireOf(g).coals = 0; if (hearth === 'held') cabinOf(g).warmUntil = g.s.minute + 200;
    return g;
  };
  const lost = (air: number, hour: number, hearth: 'burning' | 'held' | 'dead') => { const g = lying(air, hour, hearth); return CABIN.dawnLoss(g, cabinOf(g)); };

  it('in deep cold a cabin gives up warmth before dawn, most when the fire is long dead, least with it still burning', () => {
    const at = (h: 'burning' | 'held' | 'dead') => lost(-42, 5, h);
    expect(at('dead')).toBeGreaterThan(8); expect(at('dead')).toBeLessThan(18); expect(at('held')).toBeLessThan(at('dead') * 0.7); expect(at('burning')).toBeLessThan(at('held') * 0.7);
    const warm = lying(-42, 5, 'burning'), cold = lying(-42, 5, 'dead');
    expect(warm.shelterWarmth(cabinOf(warm))).toBeGreaterThan(cold.shelterWarmth(cabinOf(cold)) + 6);
  });

  it('it comes on through the small hours and is gone by mid-morning', () => {
    const by = [22, 1, 3, 4, 5, 6, 7, 9, 12].map((h) => lost(-42, h, 'dead'));
    expect(by[0]).toBe(0); expect(by[1]).toBe(0); expect(by[2]).toBeGreaterThan(0); expect(by[3]).toBeGreaterThan(by[2]); expect(by[4]).toBe(Math.max(...by)); expect(by[6]).toBeLessThan(by[4]); expect(by[7]).toBe(0); expect(by[8]).toBe(0);
  });

  it('an ordinary cold night is just as it was', () => {
    for (const air of [30, 10, -5, -15]) for (const h of [3, 5, 7]) expect(lost(air, h, 'dead'), `${air} at ${h}`).toBe(0);
    expect(lost(-25, 5, 'dead')).toBeLessThan(lost(-42, 5, 'dead') * 0.6);
  });

  it('only a cabin does it: a hut or an A-frame never held that much', () => {
    for (const type of ['debris', 'aframe', 'leanto', 'quinzhee'] as const) { const g = lying(-42, 5, 'dead'); cabinOf(g).type = type; expect(CABIN.dawnLoss(g, g.s.structures[0]), type).toBe(0); }
  });

  it('so the bag and the banked fire each make a warmer morning', () => {
    const night = (kit: string[], fuel: number) => {
      const g = campOn(62, 22, { kit, seed: 'dawn' }); Object.defineProperty(g, 'air', { get: () => -40 }); fireOf(g).fuel = fuel;
      let least = 200; const step = g.step.bind(g); g.step = (a, s) => { step(a, s); least = Math.min(least, g.feelsLike(true).temp); };
      const n = g.s.log.length; g.sleepAction().run(); return { least, core: g.s.survivor.core, lines: said(g, n) };
    };
    const bag = [...KIT], blanket = KIT.map((k) => (k === 'bag' ? 'blanket' : k));
    const [a, b, c, d] = [night(bag, 600), night(bag, 60), night(blanket, 600), night(blanket, 60)];
    expect(a.least).toBeGreaterThan(b.least + 10); expect(c.least).toBeGreaterThan(d.least + 10); expect(a.least).toBeGreaterThan(c.least + 5);
    expect(a.core).toBeGreaterThan(d.core);
    // And you know it from how you wake: warm by the coals, or with frost where you breathed.
    expect(a.lines.join(' ')).not.toBe(b.lines.join(' ')); expect([...CABIN.DAWN_COLD, ...CABIN.DAWN_WARM].join(' ')).not.toMatch(/\d|°/);
  });

  it('what it was like is said when it changes, not every morning', () => {
    const g = campOn(62, 22, { kit: KIT, seed: 'dawn' }); Object.defineProperty(g, 'air', { get: () => -40 });
    const cue = (fuel: number, day: number) => { when(g, day, 22); fireOf(g).fuel = fuel; fireOf(g).coals = 0; delete cabinOf(g).warmUntil; const n = g.s.log.length; g.sleepAction().run(); return said(g, n).filter((t) => CABIN.DAWN_COLD.concat(CABIN.DAWN_WARM).some((l) => t.includes(l))); };
    const first = cue(60, 62); expect(first.length).toBe(1); expect(CABIN.DAWN_COLD.some((l) => first[0].includes(l))).toBe(true);
    expect(cue(60, 63)).toEqual([]); const warm = cue(720, 64); expect(warm.length).toBe(1); expect(CABIN.DAWN_WARM.some((l) => warm[0].includes(l))).toBe(true); expect(cue(720, 65)).toEqual([]); expect(cue(60, 66).length).toBe(1);
  });

  it('the room shows it: frost comes in sooner and thicker, and your breath hangs', () => {
    const look = (air: number, hour: number, hearth: 'burning' | 'held' | 'dead') => { const g = lying(air, hour, hearth), h = roomHeat(g, cabinOf(g)); return { frost: frostLevel(h, air), air: roomAir(air, warmth(h)) }; };
    expect(look(-42, 5, 'burning').frost).toBeGreaterThan(0.05); expect(look(-42, 5, 'burning').frost).toBeLessThan(0.3); expect(look(-10, 5, 'burning').frost).toBe(0); expect(look(-42, 22, 'burning').frost).toBe(0);
    expect(look(-42, 5, 'held').frost).toBeGreaterThan(look(-10, 5, 'held').frost + 0.15); expect(look(-42, 5, 'held').air).toBeLessThan(32);
  });
});
