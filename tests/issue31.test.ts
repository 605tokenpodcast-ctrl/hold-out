import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';

/** #31: with two felling tools you pick which one to fell each tree with. */
const FILL = ['line', 'net', 'tarp', 'trailmix', 'groundsheet', 'matches', 'pad', 'shovel', 'snare', 'journal'];
const kit = (...ids: string[]) => [...ids, ...FILL.filter((f) => !ids.includes(f))].slice(0, 10);
const setup = (tools: string[]) => {
  const g = new Game(newGame('i31', 0, kit(...tools)));
  for (let d = 2; d < 60; d++) if (!B.STORMY.includes(dayClimate(g.s.seed, d).weather)) { g.s.minute = (d - 1) * 1440 + 12 * 60; break; }
  const o = g.world.objects.find((w) => w.type === 'spruce' && g.amountOf(w) > 0 && g.canWalk(w.x, w.y + 1))!;
  g.s.x = o.x + 0.5; g.s.y = o.y + 1.5;
  return g;
};
const fells = (g: Game) => g.actionsHere().filter((a) => a.id === 'fell' && a.label.includes('spruce'));

describe('#31 choose the felling tool', () => {
  it('with an axe and a saw a tree offers both, each with its own numbers', () => {
    for (const tool of ['saw', 'axe'] as const) {
      const g = setup(['axe', 'saw']);
      const opts = fells(g);
      expect(opts.map((a) => a.label)).toEqual([
        `Fell spruce tree with the saw (${B.FELL_LOGS.saw} logs, quiet)`,
        `Fell spruce tree with the axe (${B.FELL_LOGS.axe} logs, faster)`,
      ]);
      const a = opts.find((x) => x.label.includes(`the ${tool}`))!;
      expect(a.minutes).toBe(B.FELL_MIN[tool]);
      expect(a.activity).toBe(B.FELL_WORK[tool]);
      const cuts: number[] = [];
      g.maybeCut = (p: number) => { cuts.push(p); };
      a.run();
      expect(g.count('green_spruce')).toBe(B.FELL_LOGS[tool]);
      expect(g.s.gear.edge).toBe(100 - B.FELL_DULL[tool]);
      expect(cuts).toEqual([B.FELL_CUT[tool]]);
      expect(g.s.noiseUntil! - g.s.minute).toBe(B.FELL_NOISE[tool]);
    }
  });

  it('with an axe and a hatchet you can fell with either; a saw makes the hatchet pointless for felling', () => {
    expect(fells(setup(['axe', 'hatchet'])).map((a) => a.label)).toEqual([
      `Fell spruce tree with the axe (${B.FELL_LOGS.axe} logs, faster)`,
      `Fell spruce tree with the hatchet (${B.FELL_LOGS.hatchet} logs, quieter)`,
    ]);
    expect(fells(setup(['saw', 'hatchet'])).map((a) => a.label)).toEqual(['Fell spruce tree']);
  });

  it('with one felling tool nothing changes', () => {
    for (const tool of ['axe', 'saw', 'hatchet']) {
      const opts = fells(setup([tool]));
      expect(opts.map((a) => a.label)).toEqual(['Fell spruce tree']);
      expect(opts[0].minutes).toBe(B.FELL_MIN[tool as B.FellTool]);
    }
    const none = fells(setup(['knife']));
    expect(none).toHaveLength(1);
    expect(none[0].disabled).toBe('Needs an axe, saw or hatchet');
  });
});
