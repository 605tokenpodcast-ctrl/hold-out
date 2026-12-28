/** What a campfire does to the ground round it: the ring it melts in the snow (#261), and its ash once it's cold (#264). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { COAL_MIN } from '../../src/sim/balance';
import type { Structure } from '../../src/sim/state';
import { FIRES, FireMarks, smearOf, dawnAfter } from '../src/firemarks';
import { Camp } from '../src/camp';
import { shelf } from '../src/shelf';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';

const CALM = { snow: 0, wind: 0.14 }, WIND = { snow: 0, wind: 0.75 }, SNOW = { snow: 0.5, wind: 0.3 }, BLIZZARD = { snow: 1, wind: 1 };
const fire = (id: number, fuel: number, x = 30, y = 30, over: Partial<Structure> = {}) => ({ id, type: 'campfire', x, y, progress: 9999, built: true, fuel, lastCheck: 0, ...over }) as Structure;
/** A fire you've just lit, and the weather from then on. */
const lit = (fuel = 300, run = '') => {
  const g = new Game(newGame('ring', 0, [])); g.s.minute = 40 * 1440; g.s.structures = [];
  let air = CALM; const marks = new FireMarks(g, run, () => air), st = fire(7, fuel); g.s.structures = [st]; marks.watch();
  /** So long goes by, a step at a time, the fire kept in (or burning down, as the rules have it). */
  const pass = (minutes: number, step = 10, keep = false) => { for (let i = 0; i < minutes; i += step) {
    const n = Math.min(step, minutes - i); g.s.minute += n;
    if (!keep) { const on = Math.min(n, st.fuel); if (st.fuel > 0 && (st.fuel -= on) <= 0) st.coals = Math.max(0, COAL_MIN - (n - on)); else if (st.fuel <= 0) st.coals = Math.max(0, (st.coals ?? 0) - n); }
    marks.watch();
  } return marks.of(7)!; };
  return { g, st, marks, pass, sky: (a: typeof air) => { air = a; } };
};

describe('#261: the ring a campfire melts in the snow', () => {
  beforeEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('opens bit by bit while the fire burns, wider for a big fire, and stops once it is cold', () => {
    const { pass, st, marks } = lit(400); expect(marks.of(7)!.open).toBeLessThan(0.05);
    const half = pass(30, 5, true).open, two = pass(90, 10, true).open, day = pass(1440, 60, true).open;
    expect(half).toBeGreaterThan(0.1); expect(two).toBeGreaterThan(half + 0.2); expect(day).toBeGreaterThan(two); expect(day).toBeLessThanOrEqual(1);
    const low = lit(20); expect(low.pass(1440, 60, true).open, 'a low fire').toBeLessThan(day * 0.75);
    st.fuel = 30; const was = pass(30).open; expect(st.fuel).toBe(0); expect(st.coals).toBe(COAL_MIN);
    const coals = pass(COAL_MIN).open; expect(coals).toBeGreaterThanOrEqual(was);
    const cold = pass(600); expect(cold.open).toBeLessThan(coals); expect(cold.open, 'no new snow: it stays a while').toBeGreaterThan(coals * 0.85); expect(cold.fill).toBe(0);
    const small = lit(20), now = small.pass(20).open, on = small.pass(COAL_MIN).open; expect(on, 'hot coals go on melting it').toBeGreaterThan(now); expect(small.pass(300).open).toBeLessThan(on);
  });

  it('is filled in by new snow once the fire is out, sooner the harder it snows, and fades in the end without any', () => {
    const hours = (air: typeof CALM) => { const f = lit(200); f.pass(200); f.pass(COAL_MIN); expect(f.marks.of(7)!.fill).toBe(0); f.sky(air); let h = 0; for (let m = f.pass(60); m.fill < 1 && m.open > 0 && h < 999; m = f.pass(60)) h++; return h; };
    const b = hours(BLIZZARD), s = hours(SNOW), c = hours(CALM);
    expect(b).toBeGreaterThanOrEqual(3); expect(b).toBeLessThan(s); expect(s).toBeLessThan(16); expect(c).toBeGreaterThan(48); expect(c).toBeLessThan(24 * 8);
    // While it burns, or its coals are hot, falling snow melts there.
    const f = lit(500); f.sky(BLIZZARD); expect(f.pass(300, 10, true).fill).toBe(0); f.st.fuel = 10; f.pass(10); expect(f.pass(80).fill).toBe(0); expect(f.pass(120).fill).toBeGreaterThan(0.2);
    // Lit again, it melts what has come back, and from a ring that's gone it starts over.
    f.st.fuel = 400; f.st.coals = 0; expect(f.pass(10, 10, true).fill).toBeGreaterThan(0); expect(f.pass(120, 10, true).fill).toBeLessThan(0.05);
    f.st.fuel = 1; f.pass(1 + COAL_MIN); f.pass(1440); expect(f.marks.of(7)!.fill).toBe(1); f.st.fuel = 400; expect(f.pass(5, 5, true).open).toBeLessThan(0.2);
  });

  it('comes to the same whether you watch it or sleep through it', () => {
    for (const [fuel, air] of [[100, SNOW], [300, WIND], [60, BLIZZARD]] as const) {
      const a = lit(fuel), b = lit(fuel); a.sky(air); b.sky(air); const p = a.pass(480, 5), q = b.pass(480, 480);
      for (const k of ['open', 'fill', 'ash'] as const) expect(Math.abs(p[k] - q[k]), `${k} of ${fuel}`).toBeLessThan(0.08);
    }
  });
});

describe('#264: the ash of a fire that has burned out', () => {
  beforeEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('lies as it is till the coals are cold, and then goes with the wind', () => {
    const f = lit(100); f.sky(WIND); expect(f.pass(100).ash).toBe(0); expect(f.pass(COAL_MIN).ash).toBe(0); expect(f.pass(60).ash).toBeGreaterThan(0.02);
    const hours = (air: typeof CALM) => { const f = lit(10); f.pass(10); f.pass(COAL_MIN); f.sky(air); let h = 0; while (f.pass(60).ash < 1 && h < 999) h++; return h; };
    const w = hours(WIND), c = hours(CALM); expect(w).toBeGreaterThan(6); expect(w).toBeLessThan(30); expect(c).toBeGreaterThan(w * 2.5); expect(c).toBeLessThan(24 * 7);
    // Lit again it's stirred and dark, and it all starts over the next time it's cold.
    f.pass(300); f.st.fuel = 200; expect(f.pass(10, 10, true).ash).toBe(0); f.st.fuel = 10; f.pass(10 + COAL_MIN); expect(f.marks.of(7)!.ash).toBe(0); expect(f.pass(120).ash).toBeGreaterThan(0);
  });
  it('stays put under the snow', () => {
    const f = lit(10); f.pass(10); f.pass(COAL_MIN); f.sky(SNOW); f.pass(1440); const under = f.marks.of(7)!.ash; expect(f.marks.of(7)!.fill).toBe(1); f.sky(WIND); expect(f.pass(600).ash).toBeCloseTo(under, 5);
  });
  it('smears out past the stones for a time, and then that has gone too', () => {
    expect(smearOf(0, 0)).toBe(0); expect(smearOf(0.4, 0)).toBeGreaterThan(0.7); expect(smearOf(1, 0)).toBeLessThan(0.15); expect(smearOf(0.4, 1), 'under new snow').toBe(0);
  });
});

describe('the marks of your fires', () => {
  beforeEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });
  const keep = (blocked = false) => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', blocked ? { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } }
    : { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }); return m; };

  it('are the same after a reload, a new fire\'s too, and go with the fire', () => {
    keep(); const f = lit(200, 'run-a'), back = () => new FireMarks(f.g, 'run-a', () => CALM);
    expect(back().of(7)!.open, 'only just lit').toBeLessThan(0.05);
    f.pass(200); f.pass(400); f.marks.save(); const was = f.marks.of(7)!, now = back().of(7)!;
    for (const k of ['open', 'fill', 'ash'] as const) expect(now[k], k).toBeCloseTo(was[k], 2);
    f.g.s.structures = []; f.marks.watch(); expect(f.marks.of(7)).toBeUndefined(); f.marks.save(); expect(shelf.getItem('melt.run-a') ?? '[]').not.toContain('7,');
  });
  it('are worked out for a run this device has not kept them for, and where nothing can be kept', () => {
    for (const blocked of [false, true]) {
      keep(blocked); const g = new Game(newGame('ring', 0, [])); g.s.minute = 40 * 1440; g.s.structures = [fire(1, 200), fire(2, 0, 33, 30), fire(3, 0, 36, 30, { coals: 60 })];
      const m = new FireMarks(g, 'old', () => SNOW); m.watch(); m.save();
      expect(m.of(1)!.open).toBeGreaterThan(0.6); expect(m.of(1)!.fill).toBe(0); expect(m.of(2)!.fill, 'long cold').toBe(1); expect(m.of(3)!.open).toBeGreaterThan(0.5); expect(m.of(3)!.ash).toBe(0);
    }
  });
  it('are drawn round the outdoor fires nearest you', () => {
    keep(); const g = new Game(newGame('ring', 0, [])); g.s.minute = 40 * 1440; const x = Math.floor(g.s.x), y = Math.floor(g.s.y);
    g.s.structures = [fire(1, 200, x, y), fire(2, 0, x + 3, y), fire(3, 200, x + 6, y), fire(4, 200, x + 9, y), fire(5, 200, x - 4, y), { ...fire(6, 0, x - 4, y), type: 'cabin' }];
    const camp = new Camp(g, { relief: { at: () => 0.5 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, 'near'); camp.refresh(true);
    const puffs = { add() {} } as never; camp.animate(0.016, 0, puffs, puffs);
    const M = FIRES.melt.value, A = FIRES.ash.value, by = M.map((m) => camp.fires.find((f) => Math.hypot(f.at.x - m.x, f.at.z - m.y) < 0.01)?.st.id);
    expect(by, 'not the one in the cabin').toEqual([1, 2, 3]); expect(A.map((a) => a.w)).toEqual([1, 1, 1]); expect(A[0].z).toBeCloseTo(0.5);
    expect(M[0].z).toBeGreaterThan(0.9); expect(M[0].z).toBeLessThan(1.7); expect(M[0].w).toBe(0);
    g.s.structures = [fire(3, 200, x + 6, y)]; camp.refresh(true); camp.animate(0.016, 0, puffs, puffs); expect(A.map((a) => a.w), 'those put out show where they were').toEqual([1, 1, 1]);
    g.s.minute = dawnAfter(g.s.minute); camp.refresh(true); camp.animate(0.016, 0, puffs, puffs); expect(A.map((a) => a.w), 'till the morning').toEqual([1, 0, 0]);
    camp.dispose(); expect(FIRES.ash.value.map((a) => a.w)).toEqual([0, 0, 0]);
  });
});
