import { describe, expect, it } from 'vitest';
import { handWork, paced } from '../src/handwork';
import { workFor } from '../../src/game/work-look';

const has = (...kit: string[]) => (k: string) => kit.includes(k);
describe('work with a knife', () => {
  it('shows the knife for carving and butchering, when you have one', () => {
    for (const id of ['spear', 'bonehook', 'carve']) expect(handWork(id, undefined, has('knife'))).toMatchObject({ tool: 'knife', work: { pose: 'lash' } });
    for (const id of ['haul', 'wolfkill']) expect(handWork(id, undefined, has('multitool'))).toMatchObject({ tool: 'knife', work: { pose: 'bend' } });
  });
  it('takes a person\'s time over each stroke, and always gets at least one in, its sound included', () => {
    for (const [id, tool] of [['fell', 'axe'], ['fell', 'hatchet'], ['fell', 'saw'], ['icehole'], ['build-aframe'], ['berries'], ['sharpen']]) for (const ms of [500, 900, 1600, 3200]) {
      const w = paced(workFor(id, tool)!, tool, ms), last = Math.max(...w.hits), beat = w.frameMs * 4, n = Math.floor((ms / w.frameMs - last) / 4);
      expect(n, `${id} ${ms}`).toBeGreaterThanOrEqual(0); expect(ms - (n * 4 + last) * w.frameMs, 'over soon after the last').toBeLessThan(beat * 0.2); expect(beat).toBeLessThan(2300); if (ms > 1500) expect(beat).toBeGreaterThan(600);
    }
  });
  it('leaves everything else as the 2D game has it', () => {
    expect(handWork('spear', undefined, has('hatchet'))).toEqual({ work: workFor('spear'), tool: undefined });
    expect(handWork('fell', 'saw', has('knife', 'saw'))).toEqual({ work: workFor('fell', 'saw'), tool: 'saw' });
    expect(handWork('sleep', undefined, has('knife')).work).toBeNull();
  });
});
