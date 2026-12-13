import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { KIT } from '../src/sim/data';

/** Fixes from the Dec 13 code, logic and balance review. */
const opt = (g: Game, id: string) => g.craftOptions().find((a) => a.id === id);

describe('review: an infected wound with no first-aid kit left', () => {
  /** Twelve-hour rounds of care. Returns the day the wound was clean, or null. */
  function care(seed: string, use: ('wash' | 'pitch-dress')[], days = 10): { cleanDay: number | null; cut: number } {
    const g = new Game(newGame(seed, 2, ['axe', 'pot', 'knife']));
    g.s.inv.firstaid = 0;
    g.s.survivor.cut = 2000;
    for (let half = 0; half < days * 2; half++) {
      g.s.inv.water = 6; g.s.inv.pitch = 4;
      for (const id of use) { const a = opt(g, id); if (a && !a.disabled && g.s.survivor.cut >= 0) a.run(); }
      if (g.s.survivor.cut < 0) return { cleanDay: half / 2, cut: -1 };
      const v = g.s.survivor; v.core = 98.6; v.hydration = 90; v.stomach = 2000; v.morale = 80;
      v.cut += 720; g.s.minute += 720;
    }
    return { cleanDay: null, cut: g.s.survivor.cut };
  }
  const seeds = Array.from({ length: 20 }, (_, i) => `inf-${i}`);

  it('the labels say washing only slows it and pitch draws it out', () => {
    const g = new Game(newGame('lbl', 2, ['axe', 'pot', 'knife']));
    g.s.inv.water = 2; g.s.inv.pitch = 2; g.s.survivor.cut = 2000;
    expect(opt(g, 'wash')!.label).toMatch(/only slows it/);
    expect(opt(g, 'pitch-dress')!.label).toMatch(/draws it out/);
  });
  it('washing alone slows it but loses', () => {
    for (const s of seeds.slice(0, 5)) {
      const r = care(s, ['wash'], 6);
      expect(r.cleanDay).toBeNull();
      expect(r.cut).toBeGreaterThan(2000);
      expect(r.cut).toBeLessThan(2000 + 12 * 720 / 2); // much slower than leaving it
    }
  });
  it('pitch alone usually beats it within 10 days', () => {
    const cleared = seeds.filter((s) => care(s, ['pitch-dress']).cleanDay !== null).length;
    expect(cleared).toBeGreaterThanOrEqual(15);
  });
  it('washing and pitch together (each once per 12 h) beat it within about 3 days', () => {
    const days = seeds.map((s) => care(s, ['wash', 'pitch-dress']).cleanDay);
    expect(days.every((d) => d !== null)).toBe(true);
    const avg = days.reduce((a, b) => a! + b!, 0)! / days.length;
    expect(avg).toBeLessThanOrEqual(3);
  });
});

describe('review: kit descriptions match what the items do', () => {
  const bedding = (kit: string[]) => new Game(newGame('kit', 2, kit)).feelsLike(true).temp;
  for (const id of ['bag', 'blanket', 'pad', 'groundsheet']) {
    it(`${id}: the warmth it lists is the warmth it gives`, () => {
      const base = ['axe', 'pot', 'knife', 'line', 'tarp', 'paracord', 'trailmix', 'salt'];
      // The pad also saves the 6 °F the cold ground takes when you sleep out in the open.
      const diff = Math.round(bedding([...base, id]) - bedding(base)) - (id === 'pad' ? 6 : 0);
      expect(KIT.find((k) => k.id === id)!.desc).toContain(`+${diff} °F`);
    });
  }
  it('no item promises something the game doesn\'t do', () => {
    const text = KIT.map((k) => k.desc).join(' ');
    expect(text).not.toMatch(/cleaning of fish|digs fire pits|keeps you dry|roof for any build|warm even when damp/i);
  });
});

describe('review: player-facing text', () => {
  it('has no "g" left over from renaming "this" to "g" in the rules', () => {
    const files = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const bad: string[] = [];
    for (const [path, src] of Object.entries(files)) {
      for (const lit of src.match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\*\*[^\n]*/g) ?? []) {
        if (/[a-z] g [a-z]/.test(lit.replace(/\$\{[^}]*\}/g, ''))) bad.push(`${path}: ${lit.slice(0, 80)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('review: the air temperature has no jump at midnight', () => {
  it('changes smoothly through every midnight of a season', async () => {
    const { airTemp } = await import('../src/sim/climate');
    for (const seed of [1, 777, 123456]) {
      for (let day = 1; day < 60; day++) {
        const mid = day * 1440; // minute 0 of the next day
        expect(Math.abs(airTemp(seed, mid) - airTemp(seed, mid - 1))).toBeLessThan(0.5);
        expect(Math.abs(airTemp(seed, mid + 5 * 60) - airTemp(seed, mid + 5 * 60 - 1))).toBeLessThan(0.5);
        expect(Math.abs(airTemp(seed, mid + 15 * 60) - airTemp(seed, mid + 15 * 60 + 1))).toBeLessThan(0.5);
      }
    }
  });
});

describe('review: water by the creek', () => {
  it('on thin ice you can chop a shore hole by the lake, never into the open creek', async () => {
    const { Tile, isWater } = await import('../src/sim/world');
    const { iceState } = await import('../src/sim/climate');
    const g = new Game(newGame('creek-test', 3, ['axe', 'pot', 'knife', 'line']));
    let day = 1; while (iceState(day) !== 'thin') day++;
    g.s.minute = (day - 1) * 1440 + 12 * 60;
    let creekSpots = 0, lakeSpots = 0;
    for (let y = 1; y < 199 && (creekSpots < 5 || lakeSpots < 5); y++) for (let x = 1; x < 199; x++) {
      const t = g.tileAt(x, y);
      if (isWater(t) || !g.canWalk(x, y)) continue;
      let creek = false, lake = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const n = g.tileAt(x + dx, y + dy); if (n === Tile.Creek) creek = true; else if (isWater(n)) lake = true; }
      if (!creek && !lake) continue;
      g.s.x = x + 0.5; g.s.y = y + 0.5;
      const shore = g.actionsHere().find((a) => a.id === 'shorehole');
      if (creek && !lake) { creekSpots++; expect(shore).toBeUndefined(); }
      if (lake) { lakeSpots++; expect(shore).toBeDefined(); }
    }
    expect(creekSpots).toBeGreaterThan(0);
    expect(lakeSpots).toBeGreaterThan(0);
  });
});

describe('review: the food cache', () => {
  it('guards your food only when you spend the night near it', async () => {
    const { nightEvents } = await import('../src/sim/wildlife');
    const raids = (far: boolean) => {
      let n = 0;
      for (let i = 0; i < 40; i++) {
        const g = new Game(newGame(`cache-${i}`, 1, ['axe', 'pot', 'knife']));
        g.s.minute = 10 * 1440 + 22 * 60;
        g.s.structures.push({ id: 9, type: 'cache', x: g.tx + (far ? 40 : 2), y: g.ty, progress: 240, built: true } as never);
        g.s.inv.fish_raw = 6000;
        nightEvents(g);
        if ((g.s.inv.fish_raw ?? 0) < 6000 || g.s.exit) n++;
      }
      return n;
    };
    expect(raids(false)).toBe(0);
    expect(raids(true)).toBeGreaterThan(3);
  });
});
