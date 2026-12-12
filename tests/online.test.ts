import { describe, it, expect } from 'vitest';
import { PlayerRow, freeSlot, isLastStanding, rank } from '../src/net/backend';

const p = (userId: string, survivedMin: number, status: PlayerRow['status'] = 'in', slot = 0): PlayerRow =>
  ({ userId, name: userId, slot, status, exitReason: null, survivedMin, weightLost: 0, fish: 0, updatedAt: 0 });

describe('challenge rules', () => {
  it('ranks by time survived, winner first', () => {
    const r = rank([p('a', 100), p('b', 900, 'tapout'), p('c', 50, 'won')]);
    expect(r.map((x) => x.userId)).toEqual(['c', 'b', 'a']);
  });
  it('you only win once everyone else is out and you have outlasted them', () => {
    const me = p('me', 5000);
    expect(isLastStanding(me, [me, p('x', 6000, 'tapout')])).toBe(false);
    expect(isLastStanding(me, [me, p('x', 4000, 'tapout'), p('y', 100, 'in')])).toBe(false);
    expect(isLastStanding(me, [me, p('x', 4000, 'medical'), p('y', 100, 'evac')])).toBe(true);
    expect(isLastStanding(me, [me])).toBe(false);
  });
  it('hands out the lowest free drop point', () => {
    expect(freeSlot([p('a', 0, 'in', 0), p('b', 0, 'in', 2)])).toBe(1);
  });
});
