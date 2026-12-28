import { describe, expect, it } from 'vitest';

const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { PAN, aim, answer, answers, roundabout } = await import('../src/space');

const E = Math.PI / 2;
describe('where a sound is, to your ears', () => {
  it('goes by the way you look, not by the map', () => {
    expect(aim(8, 0, 0).pan).toBeCloseTo(PAN, 1); // east of you, looking north: on your right
    expect(aim(8, 0, E).pan).toBeCloseTo(0, 5); expect(aim(8, 0, E).back).toBe(0); // looking at it
    expect(aim(8, 0, -E).pan).toBeCloseTo(0, 5); expect(aim(8, 0, -E).back).toBeCloseTo(1, 5); // it's behind you
    expect(aim(8, 0, 2 * E).pan).toBeCloseTo(-PAN, 1); // looking south: on your left
    for (let a = 0; a < 6.3; a += 0.3) for (const [x, y] of [[3, 9], [-40, 2], [0.1, 0]]) expect(Math.abs(aim(x, y, a).pan)).toBeLessThanOrEqual(PAN);
  });
  it('is in the middle when it is at your feet, and duller far off or behind you', () => {
    expect(Math.abs(aim(0.2, 0, 0).pan)).toBeLessThan(0.1); expect(aim(0, 0, 1).pan).toBeCloseTo(0);
    expect(aim(0, -30, 0).hz).toBeLessThan(aim(0, -8, 0).hz); expect(aim(0, 8, 0).hz).toBeLessThan(aim(0, -8, 0).hz);
    expect(aim(0, -2, 0).hz).toBeGreaterThan(15000); expect(aim(0, 60, 0).hz).toBeGreaterThan(700);
  });
});
describe('what rings back', () => {
  it('is the woods in the woods, the far shore by a lake, and only the walls in a cabin', () => {
    const at = { trees: 1, lake: 0, snow: 0, wind: 0, room: 0 };
    expect(answers(at).woods).toBeGreaterThan(answers({ ...at, trees: 0 }).woods); expect(answers(at).shore).toBe(0);
    expect(answers({ ...at, lake: 1, trees: 0 }).shore).toBeGreaterThan(0.2);
    expect(answers({ ...at, snow: 1 }).woods).toBeLessThan(0.7 * answers(at).woods); // deep snow swallows it
    expect(answers({ ...at, wind: 1 }).woods).toBeLessThan(0.6 * answers(at).woods);
    const room = answers({ ...at, lake: 1, room: 1 }); expect(room.woods + room.shore).toBe(0); expect(room.room).toBeGreaterThan(0);
  });
  it('dies away, is not the same in both ears, and is the same each time', () => {
    for (const kind of ['woods', 'room'] as const) {
      const [l, r] = answer(kind, 16000), part = (d: Float32Array, a: number, b: number) => Math.sqrt(d.slice(a * d.length, b * d.length).reduce((q, v) => q + v * v, 0) / ((b - a) * d.length));
      expect(l.every(Number.isFinite)).toBe(true); expect(part(l, 0.8, 1)).toBeLessThan(0.12 * part(l, 0, 0.3)); expect(Math.abs(l[l.length - 1])).toBeLessThan(1e-4);
      let same = 0, a = 0, b = 0; for (let i = 0; i < l.length; i++) { same += l[i] * r[i]; a += l[i] ** 2; b += r[i] ** 2; } expect(Math.abs(same / Math.sqrt(a * b))).toBeLessThan(0.6);
      expect(answer(kind, 16000)[0]).toEqual(l);
    }
  });
  it('is more of what reaches you from far off than from close by', () => { expect(roundabout(1)).toBeLessThan(roundabout(20)); expect(roundabout(200)).toBeLessThan(0.85); });
});
