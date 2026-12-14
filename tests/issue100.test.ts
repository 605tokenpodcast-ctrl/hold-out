import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { START_MINUTE, type Structure } from '../src/sim/state';
import { raiderRoll, attractors, type Raider } from '../src/sim/raiders';
import * as B from '../src/sim/balance';

/* #100: hungry-season raiders. Sign first, a loss only if you leave it out, never through a cache, never a run-ender. */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SEEDS = Array.from({ length: 20 }, (_, i) => `raid${i}`);

/** A game parked on day `day` with nothing else going on at night: no dried food (no mice), no bear (day >= 28). */
const base = new Map<string, string>();
function setup(seed: string | number, opts: { snare?: boolean; cache?: boolean; fresh?: number; carcass?: boolean } = {}) {
  // Making a world is slow: numbered seeds share one map and differ only in the seed the raiders roll from.
  const key = typeof seed === 'number' ? 'shared' : seed;
  if (!base.has(key)) base.set(key, JSON.stringify(new Game(newGame(key, 0, ['axe'])).s));
  const g = new Game(JSON.parse(base.get(key)!));
  if (typeof seed === 'number') g.s.seed = seed;
  const s = g.s;
  for (const k of Object.keys(s.inv)) s.inv[k] = 0;
  s.inv.fish_raw = opts.fresh ?? 0;
  const x = Math.floor(s.x), y = Math.floor(s.y);
  const add = (type: Structure['type'], dx: number, dy: number): Structure => {
    const st: Structure = { id: s.nextStructId++, type, x: x + dx, y: y + dy, progress: 0, built: true, fuel: 0, lastCheck: 0 };
    s.structures.push(st);
    return st;
  };
  const snare = opts.snare ? add('snare', 3, 2) : null;
  if (opts.cache) add('cache', -2, 1);
  if (opts.carcass) s.carcass = { kind: 'deer', x: x + 6, y: y - 4, kcal: 30000 } as Any;
  return { g, s, snare };
}
/** 2 AM on `day`, as the sim reaches it (day change first, then the night's events). */
function night(g: Game, day: number) {
  g.s.minute = (day - 1) * 1440 + 120;
  g.s.lastDay = day;
  g.s.survivor.morale = 80;
  g.nightEvents();
}
const calm = (g: Game) => Object.assign(g.s.survivor, { stomach: 2500, hydration: 90, core: 98.6, morale: 80 });

describe('issue #100: nothing left out, nothing found', () => {
  it('snares checked daily, fresh food cached in reach, no kill: no raider over days 28-60 on 20 seeds', () => {
    for (const seed of SEEDS) {
      const { g, s, snare } = setup(seed, { snare: true, cache: true, fresh: 3000 });
      for (let day = 28; day <= 60; day++) {
        snare!.lastCheck = (day - 2) * 1440 + 12 * 60; // checked yesterday at noon: 14 h ago at 2 AM
        night(g, day);
        expect(s.raider).toBeNull();
        expect(snare!.result).not.toBe('lost');
        expect(s.inv.fish_raw).toBe(3000);
      }
      expect(s.log.some((e) => /wolves|marten|wolverine|tracks/i.test(e.text))).toBe(false);
    }
  });

  it('a cache in reach always holds: food is never taken, whatever else is left out', () => {
    for (const seed of SEEDS) {
      const { g, s } = setup(seed, { snare: true, cache: true, fresh: 3000, carcass: true });
      for (let day = 28; day <= 60; day++) night(g, day);
      expect(s.inv.fish_raw).toBe(3000);
      expect(s.raider?.target ?? 'none').not.toBe('food');
    }
  });

  it('no wolves at the cache, and no wolves named for the check-time snare loss', () => {
    for (const seed of SEEDS) {
      // Smoked food under a cache in reach, with a snare left out as bait: the old rule let wolves pull it down.
      const { g, s } = setup(seed, { snare: true, cache: true });
      s.inv.fish_dried = 3000; s.inv.meat_dried = 2000;
      for (let day = 28; day <= 60; day++) night(g, day);
      expect(s.inv.fish_dried).toBe(3000);
      expect(s.inv.meat_dried).toBe(2000);
      expect(s.log.some((e) => /clawed at your cache/.test(e.text))).toBe(false);
    }
    // The check-time loss (shared luck, kept) is always "something big", never wolves.
    const { g, s, snare } = setup('loss-words', { snare: true });
    for (let i = 0; i < 300; i++) {
      s.minute = START_MINUTE + 30 * 1440 + i * 800;
      snare!.result = 'empty'; snare!.lastCheck = s.minute - 800;
      s.x = snare!.x + 0.5; s.y = snare!.y + 0.5; calm(g);
      g.snareActions(snare!).find((a) => a.id === 'check')!.run();
    }
    expect(s.log.some((e) => /Something big pulled it loose/.test(e.text))).toBe(true);
    expect(s.log.some((e) => /Wolves tore the snare apart/.test(e.text))).toBe(false);
  });
});

/** The first seed (from many) whose raider on an unchecked snare is of this kind, with the night it was found. */
function findOnSnare(kind?: Raider['kind']) {
  for (let i = 0; i < 400; i++) {
    const { g, s, snare } = setup(1000 + i, { snare: true });
    for (let day = 28; day <= 40; day++) {
      night(g, day);
      if (s.raider) {
        if (!kind || s.raider.kind === kind) return { seed: 1000 + i, day, g, s, snare: snare! };
        break;
      }
    }
  }
  throw new Error('none found');
}

describe('issue #100: sign first, then a loss only if you leave it', () => {
  it('a snare left unchecked: found, sign for at least a full night, then a loss', () => {
    for (const kind of ['marten', 'wolverine', 'wolves'] as const) {
      const { g, s, snare, day } = findOnSnare(kind);
      expect(s.raider!.target).toBe('snare');
      expect(s.raider!.foundDay).toBe(day);
      expect(s.log.at(-1)!.tone).toBe('warn');
      // The next night: sign only, nothing taken.
      night(g, day + 1);
      expect(snare.result).not.toBe('lost');
      expect(snare.robbed).toBeFalsy();
      expect(s.log.at(-1)!.text).toMatch(/tracks/i);
      // The night after: the loss.
      night(g, day + 2);
      if (kind === 'marten') expect(snare.robbed).toBe(true);
      else expect(snare.result).toBe('lost');
      expect(s.log.at(-1)!.tone).toBe('bad');
    }
  });

  it('wolves: howls and big tracks before the snare is wrecked', () => {
    const { g, s, snare, day } = findOnSnare('wolves');
    expect(s.log.at(-1)!.text).toBe('Wolves howl close by in the dark.');
    night(g, day + 1);
    expect(s.log.at(-1)!.text).toMatch(/Wolves howl again.*Big tracks circle the snare/);
    expect(snare.result).not.toBe('lost');
    night(g, day + 2);
    expect(snare.result).toBe('lost');
    expect(s.log.at(-1)!.text).toBe('Wolves tore up your snare in the night.');
  });

  it('checking the snare on the sign night shows the sign and prevents the loss', () => {
    for (const kind of ['marten', 'wolverine', 'wolves'] as const) {
      const { g, s, snare, day } = findOnSnare(kind);
      // The next day, you go and check it.
      g.s.minute = (day - 1) * 1440 + 10 * 60;
      g.s.x = snare.x + 0.5; g.s.y = snare.y + 0.5;
      calm(g);
      const check = g.snareActions(snare).find((a) => a.id === 'check')!;
      expect(check.disabled).toBeUndefined();
      const before = s.log.length;
      check.run();
      const lines = s.log.slice(before).map((e) => e.text).join('\n');
      expect(lines).toMatch(kind === 'marten' ? /Something's been at the bait/ : kind === 'wolves' ? /Big tracks circle the snare/ : /Wide, heavy tracks round the snare/);
      const after = snare.result;
      night(g, day + 1);
      expect(s.raider).toBeNull();
      expect(s.log.at(-1)!.text).toMatch(/moved on/);
      // Left again after that, something may find it again: but it starts over with sign, never a loss.
      night(g, day + 2);
      expect(s.raider?.foundDay ?? day + 2).toBe(day + 2);
      expect(snare.robbed).toBeFalsy();
      expect(snare.result).toBe(after);
    }
  });

  it('fresh food left out with no cache: sign, then a share taken; caching it in time saves it', () => {
    let hit: { seed: number; day: number } | null = null;
    for (let i = 0; i < 200 && !hit; i++) {
      const { g, s } = setup(2000 + i, { fresh: 2000 });
      for (let day = 28; day <= 40 && !hit; day++) { night(g, day); if (s.raider) hit = { seed: 2000 + i, day }; }
    }
    expect(hit).not.toBeNull();
    // Left out: a loss two nights on, never all of it.
    const a = setup(hit!.seed, { fresh: 2000 });
    for (let day = 28; day <= hit!.day + 1; day++) night(a.g, day);
    expect(a.s.inv.fish_raw).toBe(2000);
    night(a.g, hit!.day + 2);
    const kind = a.s.raider!.kind;
    expect(a.s.inv.fish_raw).toBe(Math.floor(2000 * (1 - (kind === 'marten' ? B.RAIDER_TAKE_MARTEN : B.RAIDER_TAKE_BIG))));
    // Cached after the first sign: nothing taken, and it moves on.
    const b = setup(hit!.seed, { fresh: 2000 });
    for (let day = 28; day <= hit!.day; day++) night(b.g, day);
    b.s.structures.push({ id: b.s.nextStructId++, type: 'cache', x: Math.floor(b.s.x) - 2, y: Math.floor(b.s.y), progress: 0, built: true, fuel: 0, lastCheck: 0 });
    night(b.g, hit!.day + 1);
    night(b.g, hit!.day + 2);
    expect(b.s.inv.fish_raw).toBe(2000);
    expect(b.s.raider).toBeNull();
  });
});

describe('issue #100: never a run-ender, its own dice', () => {
  it('never calls g.leave and never changes you beyond a small morale sting on an actual loss', () => {
    for (const seed of SEEDS) {
      const { g, s, snare } = setup(seed, { snare: true, fresh: 2500, carcass: true });
      let leaves = 0;
      const leave = g.leave.bind(g);
      (g as Any).leave = (...a: Any[]) => { leaves++; return (leave as Any)(...a); };
      for (let day = 28; day <= 60; day++) {
        calm(g);
        const was = JSON.stringify({ ...s.survivor, morale: 0 });
        const n = s.log.length;
        night(g, day);
        expect(JSON.stringify({ ...s.survivor, morale: 0 })).toBe(was);
        const lost = s.log.slice(n).some((e) => e.tone === 'bad');
        expect(s.survivor.morale).toBe(lost ? 80 - B.RAIDER_STING : 80);
        if (snare!.result === 'lost') snare!.result = 'empty'; // keep something out there
        if ((s.inv.fish_raw ?? 0) < 500) s.inv.fish_raw = 2500;
      }
      expect(leaves).toBe(0);
      expect(s.exit).toBeNull();
    }
  });

  it('draws nothing from the game dice, before or after day 28', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const { g } = setup(seed, { snare: true, fresh: 2500, carcass: true });
      let draws = 0;
      const next = g.rng.next.bind(g.rng);
      g.rng.next = () => { draws++; return next(); };
      for (let day = 26; day <= 60; day++) night(g, day);
      expect(draws).toBe(0);
    }
  });

  it('same seed and inputs: the same raider, nights and losses', () => {
    const run = () => {
      const { g, s } = setup('same100', { snare: true, fresh: 2500 });
      for (let day = 28; day <= 60; day++) night(g, day);
      return s.log.map((e) => `${e.minute}:${e.text}`).join('\n');
    };
    expect(run()).toBe(run());
    expect(raiderRoll(7, 30, 1)).toBe(raiderRoll(7, 30, 1));
  });

  it('wolverines stay rare: under one find in four', () => {
    let finds = 0, wolverines = 0;
    for (let i = 0; i < 300; i++) {
      const { g, s } = setup(3000 + i, { snare: true });
      for (let day = 28; day <= 45; day++) {
        night(g, day);
        if (s.raider) { finds++; if (s.raider.kind === 'wolverine') wolverines++; break; }
      }
    }
    expect(finds).toBeGreaterThan(200);
    expect(wolverines / finds).toBeLessThan(0.25);
    expect(wolverines).toBeGreaterThan(0);
  });

  it('a snare only draws them after a day unchecked', () => {
    const { g, snare } = setup('fresh-snare', { snare: true });
    g.s.minute = START_MINUTE + 30 * 1440;
    snare!.lastCheck = g.s.minute - 1000;
    expect(attractors(g, true)).toHaveLength(0);
    snare!.lastCheck = g.s.minute - 1500;
    expect(attractors(g, true).map((b) => b.target)).toEqual(['snare']);
  });
});
