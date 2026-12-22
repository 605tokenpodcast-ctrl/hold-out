import { describe, expect, it } from 'vitest';
import { haloFor } from '../src/glow';
import { STEPS } from '../src/pace';

describe('the halo round a fire (#174)', () => {
  it('is only drawn when there is something for it to do', () => {
    expect(haloFor(0, 0).k).toBe(0); // broad day: bright snow stays as it is, and nothing extra is drawn
    expect(haloFor(1, 0).k).toBeGreaterThan(0.5);
    expect(haloFor(0, 1).k).toBeGreaterThan(0.2); expect(haloFor(0, 1).k).toBeLessThan(haloFor(1, 0).k);
    expect(haloFor(0, 1).from).toBeGreaterThan(haloFor(1, 0).from);
  });
  it('is dropped by the third step down', () => { expect(STEPS.map((s) => s.glow)).toEqual([true, true, true, false, false, false, false]); });
});
