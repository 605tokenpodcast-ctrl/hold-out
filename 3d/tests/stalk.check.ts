import { afterEach, describe, expect, it, vi } from 'vitest';

// The game's sound is loaded with it, and looks at the page.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { findPlace, huntsBefore, reachOf } = await import('../src/stalk');
const { Game, newGame } = await import('../../src/sim/game');

describe('a hunt', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('counts the ones before it, for the hint', () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    expect([huntsBefore(), huntsBefore(), huntsBefore()]).toEqual([0, 1, 2]);
  });
  it("goes ahead where the device's storage is blocked", () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('The operation is insecure.'); } }); expect(huntsBefore()).toBe(0);
  });
  it('has short grass where a bird is, and for the four metres before it that you look over', () => {
    const g = new Game(newGame('grouse', 0, [])), S = 2;
    for (const kind of ['grouse', 'ptarmigan'] as const) for (let seed = 1; seed < 12; seed++) {
      const q = { kind, weapon: 'sling', seed, rest: 60, tries: 0 } as const, R = reachOf(q as never), P = findPlace(g, q as never, [], () => 0, () => 0.5);
      for (const u of [R.l, (R.l + R.r) / 2, R.r]) for (const r of [R.near, R.far]) for (let d = r - 4; d <= r + 0.3; d += 0.5) {
        const a = u * d / r, x = P.x * S + Math.sin(P.yaw) * d + Math.cos(P.yaw) * a, z = P.y * S - Math.cos(P.yaw) * d + Math.sin(P.yaw) * a;
        expect(P.short.some((c) => Math.hypot(c.x - x, c.z - z) < c.r), `${kind} ${seed}: ${u.toFixed(1)} across, ${d.toFixed(1)} of ${r.toFixed(1)} m`).toBe(true);
      }
    }
  });
  it('has grazed it down round a moose or a deer, so you see it lie where it falls', () => {
    const g = new Game(newGame('moose', 0, [])), S = 2;
    for (const kind of ['deer', 'moose'] as const) for (let seed = 1; seed < 12; seed++) {
      const q = { kind, weapon: 'bow', seed, rest: 60, tries: 0 } as const, R = reachOf(q as never), P = findPlace(g, q as never, [], () => 0, () => 0.5);
      for (let u = R.l; u <= R.r; u += 1) for (let d = R.near * 0.5 + 1; d <= R.far + 4; d += 1) { const k = Math.min(1, d / R.near), x = P.x * S + Math.sin(P.yaw) * d + Math.cos(P.yaw) * u * k, z = P.y * S - Math.cos(P.yaw) * d + Math.sin(P.yaw) * u * k; expect(P.short.some((c) => c.low === 'all' && Math.hypot(c.x - x, c.z - z) < c.r), `${kind} ${seed}: ${u.toFixed(1)}, ${d.toFixed(1)}`).toBe(true); }
      // Cropped, not bare.
      expect(P.short.every((c) => c.low)).toBe(true); expect(P.short.length).toBeLessThan(160);
    }
  });
});
