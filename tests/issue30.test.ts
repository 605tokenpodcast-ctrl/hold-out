import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, fillDefaults } from '../src/sim/state';
import * as B from '../src/sim/balance';

/** #30: every multi-tool patch weakens the tarp a little, so storm after storm it still wears out. */
const KIT = ['multitool', 'tarp', 'axe', 'knife', 'pot', 'line', 'net', 'paracord', 'bag', 'pemmican'];
const patch = (g: Game) => g.craftOptions().find((a) => a.id === 'patch');

describe('#30 tarp patches wear the tarp out', () => {
  it('each patch lowers the cap, so storm-then-patch cycles end with a shredded tarp', () => {
    const g = new Game(newGame('i30', 0, KIT));
    g.gain('cordage', 50);
    expect(g.s.gear.tarpMax).toBe(100);
    let storms = 0;
    const caps: number[] = [];
    while (g.s.gear.tarp > 0 && storms < 40) {
      g.s.gear.tarp = Math.max(0, g.s.gear.tarp - B.TARP_PER_STORM); // a storm hits
      storms++;
      const a = patch(g);
      if (!a || a.disabled) continue;
      a.run();
      caps.push(g.s.gear.tarpMax);
    }
    expect(g.s.gear.tarp).toBe(0);
    expect(storms).toBeLessThan(15);
    expect(storms).toBeGreaterThan(3); // patching still buys real time over 3 storms unpatched
    for (let i = 1; i < caps.length; i++) expect(caps[i]).toBeLessThan(caps[i - 1]);
  });

  it('a patch never takes the tarp past its cap and never makes it worse', () => {
    const g = new Game(newGame('i30', 0, KIT));
    g.gain('cordage', 10);
    g.s.gear.tarp = 60;
    patch(g)!.run();
    expect(g.s.gear.tarpMax).toBe(100 - B.TARP_PATCH_WEAR);
    expect(g.s.gear.tarp).toBe(Math.min(g.s.gear.tarpMax, 60 + B.TARP_PATCH));
    // Close to the cap, a patch would gain nothing: it is disabled.
    g.s.gear.tarp = g.s.gear.tarpMax - B.TARP_PATCH_WEAR;
    const a = patch(g)!;
    expect(a.disabled).toBe("Patched as far as it'll go");
  });

  it('the label shows the current condition and the best a patch can reach', () => {
    const g = new Game(newGame('i30', 0, KIT));
    g.gain('cordage', 5);
    g.s.gear.tarp = 65;
    const a = patch(g)!;
    expect(a.label).toContain('65% whole');
    expect(a.label).toContain(`up to ${100 - B.TARP_PATCH_WEAR}%`);
  });

  it('old saves without tarpMax load with 100', () => {
    const s = newGame('i30', 0, KIT);
    delete (s.gear as Record<string, number>).tarpMax;
    fillDefaults(s);
    expect(s.gear.tarpMax).toBe(100);
  });
});
