// #116: thirst is felt before it's told: a haze you can see and a swallow you can hear come with the first words.
import { describe, it, expect } from 'vitest';
import { conditionCues, type Body } from '../src/game/condition';
import { NEEDS } from '../src/game/flavour';
import { conditionMix, dryGap, RASP_FROM } from '../src/ui/sound-mix';

const HEALTHY: Body = { core: 98.6, feels: 60, hydration: 85, morale: 70, fatigue: 20, lost: 0, slow: 1, despair: 0, cut: 0 };
const at = (hydration: number) => conditionCues({ ...HEALTHY, hydration });
const thirst = NEEDS.find((n) => n.id === 'thirst')!;
const stage = (hydration: number) => thirst.stage({ hydration } as Parameters<typeof thirst.stage>[0]);

describe('#116: thirst you can see and hear', () => {
  it('wherever a thirst line can show, the haze and the swallow are on too', () => {
    for (let h = 100; h >= 0; h -= 0.5) {
      const c = at(h), m = conditionMix(c);
      if (stage(h) > 0) {
        expect(c.haze, `haze at ${h}`).toBeGreaterThan(0);
        expect(m.dry, `swallow at ${h}`).not.toBeNull();
      }
      if (h >= 40) { expect(c.haze).toBe(0); expect(m.dry).toBeNull(); }
    }
    expect(at(39.9).haze).toBeGreaterThan(0);
    expect(conditionMix(at(37)).dry).not.toBeNull();
  });

  it('swallows come rarely at first and more often as it gets worse; badly parched, they rasp', () => {
    const early = dryGap(at(38).haze)!, late = dryGap(at(6).haze)!;
    expect(early[0]).toBeGreaterThanOrEqual(85); expect(early[1]).toBeLessThanOrEqual(160);
    expect(late[1]).toBeLessThan(early[0]);
    expect(conditionMix(at(30)).rasp).toBe(false); // stage 1
    expect(stage(15)).toBe(2);
    expect(at(15).haze).toBeGreaterThanOrEqual(RASP_FROM);
    expect(conditionMix(at(15)).rasp).toBe(true); // stage 2 and worse
  });

  it('the haze still climbs smoothly, in steps, to its worst near the medics\' line', () => {
    let last = 0;
    for (let h = 40; h >= 0; h--) { const v = at(h).haze; expect(v).toBeGreaterThanOrEqual(last); last = v; }
    expect(at(8).haze).toBe(1);
  });
});
