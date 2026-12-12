import { describe, it, expect } from 'vitest';
import { PlayerRow, freeSlot, isLastStanding, isOut, rank } from '../src/net/backend';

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

describe('issue #2: idle players never hand out an early win', () => {
  const H = 3600000, D = 24 * H;
  const start = 100 * D, end = start + 7 * D;
  it('someone who joined the lobby long before the start is not out when it starts', () => {
    const now = start + H;
    const me = { ...p('me', 300), updatedAt: now };
    const early = { ...p('early', 0), updatedAt: start - 40 * H };
    expect(isLastStanding(me, [me, early], now, start, end)).toBe(false);
  });
  it('a late starter is not out', () => {
    const now = start + 2 * D;
    const me = { ...p('me', 9000), updatedAt: now };
    const late = { ...p('late', 0), updatedAt: start - H };
    expect(isLastStanding(me, [me, late], now, start, end)).toBe(false);
  });
  it('a genuinely idle player late in the week does not give a mid-week win', () => {
    const now = start + 6 * D;
    const me = { ...p('me', 30000), updatedAt: now };
    const idle = { ...p('idle', 2000), updatedAt: start + D };
    expect(isLastStanding(me, [me, idle], now, start, end)).toBe(false);
    expect(isOut(idle, now, start)).toBe(true); // shown as gone quiet
  });
  it('when the week ends, the leader wins', () => {
    const now = end + H;
    const me = { ...p('me', 30000), updatedAt: end - H };
    const other = { ...p('other', 2000), updatedAt: start + D };
    expect(isLastStanding(me, [me, other], now, start, end)).toBe(true);
    expect(isLastStanding(other, [me, other], now, start, end)).toBe(false);
  });
});
