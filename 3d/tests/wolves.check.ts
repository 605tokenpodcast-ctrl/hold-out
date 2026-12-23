/** The wolves on the moose they pulled down: looks only, and as the log tells it. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { wolfKillPlan } from '../../src/sim/country';
import { Animals } from '../src/animals';
import { beastsReady, loadBeasts } from '../src/beasts';

const setup = (off: number) => {
  const g = new Game(newGame('wolves', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'])), k = wolfKillPlan(g)!;
  g.s.wolfKill = { x: k.x, y: k.y, kcal: 12000, day: g.day }; g.s.x = k.x + 0.5 + off; g.s.y = k.y + 0.5;
  const a = new Animals(g, { floor: () => 0, tree: () => null, heard: () => undefined });
  return { g, a, k, go: (secs: number) => { for (let t = 0; t < secs; t += 0.05) a.update(0.05, 0, false); return a.wolfPack(); } };
};

describe('the wolves at their kill', () => {
  beforeAll(async () => { await loadBeasts(); await vi.waitUntil(() => beastsReady('wolf')); });
  it('feed while you watch from off, slip away as you come up, and stay away that day', () => {
    const { g, a, k, go } = setup(14), was = JSON.stringify(g.s);
    let p = go(5); expect(p.mood).toBe('feed'); expect(p.at).toHaveLength(3);
    for (const w of p.at) { const d = Math.hypot(w.x - k.x - 0.5, w.y - k.y - 0.5); expect(d).toBeGreaterThan(0.5); expect(d).toBeLessThan(1.3); expect(w.show).toBe(1); }
    expect(JSON.stringify(g.s)).toBe(was);
    g.s.x = k.x + 4.5; p = go(4); expect(p.mood).toBe('go'); for (const w of p.at) expect(Math.hypot(w.x - g.s.x, w.y - g.s.y)).toBeGreaterThan(5);
    expect(go(6).at).toHaveLength(0); g.s.x = k.x + 14; expect(go(3).at).toHaveLength(0);
    g.s.minute += 1440; expect(go(1).at).toHaveLength(3); a.dispose();
  });
  it('don\'t appear when you\'re already standing there, or when there is no kill', () => {
    const { g, a, go } = setup(1.5); expect(go(1).at).toHaveLength(0); g.s.wolfKill = null; expect(go(1).at).toHaveLength(0); a.dispose();
  });
  it('stand and stare when the log says they rose from it, and then go', () => {
    const { g, a, go } = setup(1.5); go(1);
    g.log('Three wolves rose from the kill and stood staring at you, hackles up. You backed away slowly, empty-handed.', 'bad');
    let p = go(1); expect(p.mood).toBe('stare'); expect(p.at).toHaveLength(3); p = go(10); expect(p.mood).toBe('go'); expect(go(8).at).toHaveLength(0); expect(go(2).at).toHaveLength(0); a.dispose();
  });
});
