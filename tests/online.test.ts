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
    expect(isLastStanding(me, [me, p('x', 6000, 'tapout')], 0)).toBe(false);
    expect(isLastStanding(me, [me, p('x', 4000, 'tapout'), p('y', 100, 'in')], 0)).toBe(false);
    expect(isLastStanding(me, [me, p('x', 4000, 'medical'), p('y', 100, 'evac')], 0)).toBe(true);
    expect(isLastStanding(me, [me], 0)).toBe(false);
  });
  it('hands out the lowest free drop point', () => {
    expect(freeSlot([p('a', 0, 'in', 0), p('b', 0, 'in', 2)])).toBe(1);
  });
});

describe('idle players', () => {
  it('someone who joined and never played stops blocking a win after 36 hours', () => {
    const now = 10 * 86400000;
    const me = { ...p('me', 5000), updatedAt: now };
    const idle = { ...p('idle', 0), updatedAt: now - 40 * 3600000 };
    const active = { ...p('active', 100), updatedAt: now - 3600000 };
    expect(isLastStanding(me, [me, idle], now)).toBe(true);
    expect(isLastStanding(me, [me, idle, active], now)).toBe(false);
  });
});
