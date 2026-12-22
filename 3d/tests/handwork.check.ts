import { describe, expect, it } from 'vitest';
import { handWork } from '../src/handwork';
import { workFor } from '../../src/game/work-look';

const has = (...kit: string[]) => (k: string) => kit.includes(k);
describe('work with a knife', () => {
  it('shows the knife for carving and butchering, when you have one', () => {
    for (const id of ['spear', 'bonehook', 'carve']) expect(handWork(id, undefined, has('knife'))).toMatchObject({ tool: 'knife', work: { pose: 'lash' } });
    for (const id of ['haul', 'wolfkill']) expect(handWork(id, undefined, has('multitool'))).toMatchObject({ tool: 'knife', work: { pose: 'bend' } });
  });
  it('leaves everything else as the 2D game has it', () => {
    expect(handWork('spear', undefined, has('hatchet'))).toEqual({ work: workFor('spear'), tool: undefined });
    expect(handWork('fell', 'saw', has('knife', 'saw'))).toEqual({ work: workFor('fell', 'saw'), tool: 'saw' });
    expect(handWork('sleep', undefined, has('knife')).work).toBeNull();
  });
});
