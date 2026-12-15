import { describe, it, expect } from 'vitest';
import { PlayerRow, decideWinners, freeSlot, rank } from '../src/net/backend';
import { boardHtml } from '../src/ui/online';

const p = (userId: string, survivedMin: number, status: PlayerRow['status'] = 'in', slot = 0): PlayerRow =>
  ({ userId, name: userId, slot, status, exitReason: null, survivedMin, weightLost: 0, fish: 0, updatedAt: 0 });

describe('challenge rules', () => {
  it('ranks by time survived, winner first', () => {
    const r = rank([p('a', 100), p('b', 900, 'tapout'), p('c', 50, 'won')]);
    expect(r.map((x) => x.userId)).toEqual(['c', 'b', 'a']);
  });
  it('you only win early once everyone else is out and you have outlasted them', () => {
    const me = p('me', 5000);
    const wins = (players: PlayerRow[]) => decideWinners(players, 0, 0, Infinity).some((w) => w.userId === me.userId);
    expect(wins([me, p('x', 6000, 'medical')])).toBe(false);
    expect(wins([me, p('x', 4000, 'medical'), p('y', 100, 'in')])).toBe(false);
    expect(wins([me, p('x', 4000, 'medical'), p('y', 100, 'evac')])).toBe(true);
    expect(wins([me])).toBe(false);
  });
  it('hands out the lowest free drop point', () => {
    expect(freeSlot([p('a', 0, 'in', 0), p('b', 0, 'in', 2)])).toBe(1);
  });
});

describe('winner rule (owner, Dec 12) and issue #7', () => {
  const H = 3600000, D = 24 * H;
  const start = 100 * D, end = start + 7 * D;
  const row = (id: string, days: number, status: PlayerRow['status'] = 'in', lost = 5, updatedAt = start + D) =>
    ({ ...p(id, days * 1440, status), weightLost: lost, updatedAt });
  const ids = (w: PlayerRow[]) => w.map((x) => x.userId).sort();
  it('the most days wins, even after a pull, once everyone else is out', () => {
    const a = row('a', 30, 'evac'), b = row('b', 20, 'medical');
    expect(ids(decideWinners([a, b], start + 2 * D, start, end))).toEqual(['a']);
  });
  it('mid-week, nobody wins while someone behind could still pass the leader', () => {
    const a = row('a', 30, 'evac'), b = row('b', 10, 'in', 5, start + 2 * D);
    expect(decideWinners([a, b], start + 2 * D, start, end)).toEqual([]);
  });
  it('mid-week, the outright leader wins once everyone else is out', () => {
    expect(ids(decideWinners([row('a', 30, 'in'), row('b', 10, 'medical')], start + 3 * D, start, end))).toEqual(['a']);
    expect(decideWinners([row('a', 10, 'in'), row('b', 30, 'medical')], start + 3 * D, start, end)).toEqual([]);
  });
  it('issue #7: at the deadline the week is over and the leader wins, even with runs still going', () => {
    const a = row('a', 30, 'evac'), b = row('b', 10, 'in', 5, end - H), never = row('n', 0, 'in', 0, start);
    expect(ids(decideWinners([a, b, never], end, start, end))).toEqual(['a']);
    expect(ids(decideWinners([row('a', 12, 'in'), row('b', 15, 'in')], end + 1, start, end))).toEqual(['b']);
    expect(decideWinners([row('a', 0, 'in'), row('b', 0, 'in')], end + D, start, end)).toEqual([]); // nobody played
  });
  it('a tie goes to less weight lost; an exact tie makes co-winners', () => {
    expect(ids(decideWinners([row('a', 20, 'medical', 9), row('b', 20, 'evac', 7)], end, start, end))).toEqual(['b']);
    expect(ids(decideWinners([row('a', 20, 'medical', 7), row('b', 20, 'evac', 7), row('c', 5, 'evac')], end, start, end))).toEqual(['a', 'b']);
  });
  it('once someone has won, nobody else can', () => {
    const w = row('w', 10, 'won'), b = row('b', 40, 'in');
    expect(ids(decideWinners([w, b], end, start, end))).toEqual(['w']);
  });
  it('the board only says Winner for an awarded win, and shows server names in the feed', () => {
    const info = { code: 'x', name: 'X', seedText: 'x', startsAt: start, endsAt: end, hostId: 'h', blind: false };
    const html = boardHtml(info, [row('a', 30, 'evac'), row('b', 10, 'in', 5, Date.now())], [
      { id: 1, name: 'Bob', text: 'Alice was medically pulled after 3.0 days.', at: 0, kind: 'info' },
    ], 'b');
    expect(html).not.toContain('Winner');
    expect(html).toContain('<b>Bob</b> Alice was medically pulled');
  });
  it('blind boards show only the count to players still out there', () => {
    const info = { code: 'x', name: 'X', seedText: 'x', startsAt: 0, endsAt: Date.now() + D, hostId: 'h', blind: true };
    const players = [{ ...row('me', 3, 'in'), name: 'Me' }, { ...row('r', 9, 'medical'), name: 'Rival' }];
    const evs = [{ id: 1, name: 'Rival', text: 'was medically pulled after 9.0 days.', at: 0, kind: 'exit' as const }, { id: 2, name: 'Rival', text: 'landed a 12 lb pike.', at: 0, kind: 'brag' as const }];
    const mine = boardHtml(info, players, evs, 'me');
    expect(mine).toContain('1 of 2');
    expect(mine).not.toContain('Rival');
    expect(mine).toContain('Someone has left the challenge');
    expect(mine).not.toContain('pike');
    const theirs = boardHtml(info, players, evs, 'r'); // their run is over: full board
    expect(theirs).toContain('Rival');
    expect(boardHtml({ ...info, blind: false }, players, evs, 'me')).toContain('Rival');
  });
});
