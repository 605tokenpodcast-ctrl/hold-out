import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE, type Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { siteProfile, studyText } from '../src/sim/camp';
import { dayClimate } from '../src/sim/climate';
import { replay, setupOf } from '../src/sim/replay';
import { SHELTER_TYPES } from '../src/sim/data';

/** #47: no site rating anywhere; you read a camp spot from the world, study it, and learn in hindsight. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
// The words the old readout used, and any grading word.
const CATEGORY = /sheltered|some wind|open to the wind|exposed|damp|wet ground|\bdry\b|snag|⚠|rating|good spot|bad spot/i;

it('a snag rocks in the wind only while it stands: its stump stays straight', () => {
  const src = Object.values(import.meta.glob('../src/game/WorldScene.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
  const sway = src.slice(src.indexOf('private swaySnags()'), src.indexOf('private animateWork()'));
  expect(sway).toMatch(/for \(const sn of this\.snags\) \{\s*if \([^)]*g\.amountOf\(sn\.o\) <= 0\) continue;/);
});

const g0 = new Game(newGame('i47', 0, KIT));
const land: { x: number; y: number }[] = [];
for (let y = 4; y < g0.world.h - 4; y += 2) for (let x = 4; x < g0.world.w - 4; x += 2) {
  const t = g0.tileAt(x, y);
  if (g0.canWalk(x, y) && t !== Tile.Water && t !== Tile.Deep && t !== Tile.Creek) land.push({ x, y });
}
const band = (p: ReturnType<typeof siteProfile>) => `${p.exposure < 0.3 ? 0 : p.exposure < 0.65 ? 1 : 2}${p.damp >= 1 ? 2 : p.damp > 0 ? 1 : 0}${p.snag ? 1 : 0}`;

describe('#47 reading a camp spot', () => {
  it('no build label states the wind, the ground or a dead tree, wherever you stand', () => {
    for (const p of land.filter((_, i) => i % 23 === 0)) {
      const g = new Game(newGame('i47', 0, KIT));
      g.s.x = p.x + 0.5; g.s.y = p.y + 0.5;
      for (const b of g.buildOptions()) if (SHELTER_TYPES.includes(b.id.replace('build-', '') as never)) expect(b.label).not.toMatch(CATEGORY);
    }
  });

  it('studying a spot gives plain prose with no category words, the same every time for that spot', () => {
    for (const p of land.filter((_, i) => i % 7 === 0)) {
      const site = siteProfile(g0, p.x, p.y);
      const text = studyText(site, p.x, p.y);
      expect(text).not.toMatch(CATEGORY);
      expect(text).toBe(studyText(siteProfile(g0, p.x, p.y), p.x, p.y));
      expect(text.split('. ').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('has at least 3 different wordings for each kind of spot', () => {
    const seen = new Map<string, Set<string>>();
    for (const p of land) {
      const site = siteProfile(g0, p.x, p.y);
      const k = band(site);
      if (!seen.has(k)) seen.set(k, new Set());
      seen.get(k)!.add(studyText(site, p.x, p.y));
    }
    // Every wind band, ground band and the dead-tree case shows up, each with 3+ wordings.
    for (const pos of [0, 1, 2]) for (const v of pos === 2 ? ['0', '1'] : ['0', '1', '2']) {
      const texts = new Set([...seen].filter(([k]) => k[pos] === v).flatMap(([, t]) => [...t]));
      if (pos === 1 && v === '2' && !texts.size) continue; // no bog on this map is fine
      expect(texts.size, `band ${pos}=${v}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('the words follow the place: a dead tree overhead is mentioned, a stand of live ones is not', () => {
    const snag = land.find((p) => !!siteProfile(g0, p.x, p.y).snag)!;
    const clean = land.find((p) => !siteProfile(g0, p.x, p.y).snag)!;
    expect(studyText(siteProfile(g0, snag.x, snag.y), snag.x, snag.y)).toMatch(/dead/);
    expect(studyText(siteProfile(g0, clean.x, clean.y), clean.x, clean.y)).not.toMatch(/dead/);
  });

  it('"Study this spot" takes ten minutes, writes the read to the log, and replays', () => {
    const g = new Game(newGame('i47', 0, KIT));
    g.s.inputs = [];
    const before = g.s.minute;
    const a = g.craftOptions().find((o) => o.id === 'study')!;
    expect(a.disabled).toBeUndefined();
    a.run();
    expect(g.s.minute - before).toBe(10);
    expect(g.s.log.at(-1)!.text).toBe(studyText(siteProfile(g), g.tx, g.ty));
    const r = replay(setupOf(g.s), g.s.inputs!);
    expect(r.failedAt).toBeNull();
    expect(r.game.s.log.at(-1)!.text).toBe(g.s.log.at(-1)!.text);
  });

  describe('hindsight: the first night a site costs you, you feel it once', () => {
    const find = (want: (p: ReturnType<typeof siteProfile>) => boolean) => land.find((p) => want(siteProfile(g0, p.x, p.y)))!;
    const dayOf = (want: (w: string) => boolean) => { for (let d = 2; d < 80; d++) if (want(dayClimate(g0.s.seed, d).weather)) return d; throw new Error('no day'); };
    const night = (p: { x: number; y: number }, day: number) => {
      const g = new Game(newGame('i47', 0, KIT));
      g.s.minute = START_MINUTE + (day - 1) * 1440 + (18 - 8) * 60;
      g.s.lastDay = day;
      g.s.x = p.x + 0.5; g.s.y = p.y + 0.5;
      const st: Structure = { id: g.s.nextStructId++, type: 'aframe', x: p.x, y: p.y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute };
      g.s.structures.push(st);
      return { g, st };
    };
    const lines = (g: Game, re: RegExp) => g.s.log.filter((l) => re.test(l.text)).length;

    it('a draft on a windy site, once per shelter', () => {
      const open = find((p) => p.exposure >= 0.9 && p.damp === 0);
      const windy = dayOf((w) => w === 'wind' || w === 'blizzard');
      const { g, st } = night(open, windy);
      g.sleepAction().run();
      expect(lines(g, /Cold air knifed through the walls/)).toBe(1);
      expect(st.felt).toContain('draft');
      g.s.minute += 11 * 60; g.sleepAction().run();
      expect(lines(g, /Cold air knifed through the walls/)).toBe(1);
      // In the timber the same night costs nothing and says nothing.
      const still = night(find((p) => p.exposure === 0 && p.damp === 0), windy);
      still.g.sleepAction().run();
      expect(lines(still.g, /Cold air knifed/)).toBe(0);
    });

    it('a clammy bed on damp ground; nothing on firm ground', () => {
      const damp = night(find((p) => p.damp >= 0.5 && p.exposure < 0.65), 3);
      damp.g.sleepAction().run();
      expect(lines(damp.g, /clammy|sodden/)).toBe(1);
      const firm = night(find((p) => p.damp === 0 && p.exposure < 0.3), 3);
      firm.g.sleepAction().run();
      expect(lines(firm.g, /clammy|sodden/)).toBe(0);
    });
  });
});
