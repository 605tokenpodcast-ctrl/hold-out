// #122: the week's-end story missed the first campfire (building one logs "Campfire finished.", not
// "The fire catches.", which only a relight writes) and bear nights met with the spray ("A bear came
// into camp in the night. You fired the bear spray...").
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { storyFacts } from '../src/ui/story';
import { sprayOff } from '../src/sim/winter';
import { STRATEGY_KITS } from './bot';

describe('#122 the story reads the first fire and the bear spray', () => {
  it('a campfire built on day 1 and kept going is the first fire', () => {
    const g = new Game(newGame('issue122', 0, STRATEGY_KITS.fisher, 'You'));
    g.s.inv.stick = 20; g.s.inv.bark = 5;
    g.buildOptions().find((o) => o.id === 'build-campfire')!.run();
    for (let i = 0; i < 10 && g.s.structures.some((f) => f.type === 'campfire' && !f.built); i++) g.actionsHere().find((a) => a.id === 'work')?.run();
    expect(g.s.log.some((e) => e.text.startsWith('Campfire finished.'))).toBe(true);
    expect(g.s.log.some((e) => e.text.startsWith('The fire catches.'))).toBe(false); // never relit
    expect(storyFacts(g.s, g.s.log).fireDay).toBe(1);
  });

  it('a bear driven off with the spray (or one it failed on) is a bear night', () => {
    const g = new Game(newGame('issue122b', 0, STRATEGY_KITS.fisher, 'You'));
    g.s.gear.spray = 1;
    expect(sprayOff(g, true)).toBe(true);
    expect(storyFacts(g.s, g.s.log).bear).toEqual([1]);
    // The sputtering can (deep cold) logs the same opening.
    const lines = [{ minute: 3 * 1440 + 60, text: 'A bear came into camp in the night. You fired the bear spray, but the frozen can only sputtered.' }];
    expect(storyFacts(g.s, lines).bear).toEqual([4]);
    // Wolves are not a bear.
    expect(storyFacts(g.s, [{ minute: 60, text: 'Wolves came into camp in the night. One blast of the bear spray and they scattered.' }]).bear).toEqual([]);
  });
});
