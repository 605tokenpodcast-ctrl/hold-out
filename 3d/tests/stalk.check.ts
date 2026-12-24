import { afterEach, describe, expect, it, vi } from 'vitest';

// The game's sound is loaded with it, and looks at the page.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} };
page.document ??= { addEventListener() {} };
page.matchMedia ??= () => ({ matches: false });
const { huntsBefore } = await import('../src/stalk');

describe('a hunt', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('counts the ones before it, for the hint', () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    expect([huntsBefore(), huntsBefore(), huntsBefore()]).toEqual([0, 1, 2]);
  });
  it("goes ahead where the device's storage is blocked", () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('The operation is insecure.'); } }); expect(huntsBefore()).toBe(0);
  });
});
