import { describe, it, expect } from 'vitest';
import { ambienceMix, birchLeaves, branchLevel, branchWind, type AmbIn } from '../src/ui/ambience';
import { AMB_VOICE } from '../src/ui/voices';

// #144: birch leaves rustle in the wind while they're on the trees, then the bare twigs rattle.
const base: AmbIn = { day: 3, hour: 13, dark: 0, place: 'forest', weather: 'clear', air: 40, frozen: false, hushed: false, golden: false, birches: 6 };

describe('#144 leaf rustle and twig rattle', () => {
  it('leaves rustle early on, louder and more often in wind; no rattle yet', () => {
    const calm = ambienceMix(base), windy = ambienceMix({ ...base, weather: 'wind' });
    expect(calm.rustle).toBeGreaterThan(0);
    expect(calm.rustle!).toBeLessThan(0.5); // rare in calm air: under one every two minutes
    expect(windy.rustle!).toBeGreaterThan(calm.rustle! * 5);
    expect(windy.rattle).toBeUndefined();
    expect(branchLevel('wind')).toBeGreaterThan(branchLevel('clear'));
  });

  it('follows the drawn leaves: thinning to day 9, bare twigs rattle from day 10', () => {
    expect(birchLeaves(4)).toBe(1);
    expect(birchLeaves(9)).toBeGreaterThan(0);
    expect(birchLeaves(10)).toBe(0);
    const thin = ambienceMix({ ...base, day: 8, weather: 'wind' });
    expect(thin.rustle!).toBeLessThan(ambienceMix({ ...base, weather: 'wind' }).rustle!);
    const bare = ambienceMix({ ...base, day: 20, air: 10, weather: 'wind' });
    expect(bare.rustle).toBeUndefined();
    expect(bare.rattle).toBeGreaterThan(0);
    // Drier and thinner: the rattle comes less often than the leaves did in the same wind.
    expect(bare.rattle!).toBeLessThan(ambienceMix({ ...base, weather: 'wind' }).rustle!);
    expect(ambienceMix({ ...base, day: 20, air: 10 }).rattle!).toBeLessThan(0.1); // nearly still in calm air
  });

  it('only where birches stand, and never out on the ice', () => {
    expect(ambienceMix({ ...base, birches: 0, weather: 'wind' }).rustle).toBeUndefined();
    expect(ambienceMix({ ...base, day: 30, place: 'ice', frozen: true, weather: 'wind' }).rattle).toBeUndefined();
    expect(ambienceMix({ ...base, birches: 2, weather: 'wind' }).rustle!).toBeLessThan(ambienceMix({ ...base, weather: 'wind' }).rustle!);
  });

  it('branches are not birds: a loud noise does not hush them', () => {
    expect(ambienceMix({ ...base, hushed: true, weather: 'wind' }).rustle).toBe(ambienceMix({ ...base, weather: 'wind' }).rustle);
    expect(branchWind('wind')).toBe(1);
  });

  it('both have a voice', () => {
    expect(typeof AMB_VOICE.rustle).toBe('function');
    expect(typeof AMB_VOICE.rattle).toBe('function');
  });
});
