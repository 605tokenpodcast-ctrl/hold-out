/** Files that don't come. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { beastsReady } from '../src/beasts';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('with the connection gone', () => {
  it('the animals are sent for again now and then, not with every frame', async () => {
    let asked = 0; vi.stubGlobal('fetch', async () => { asked++; throw new Error('offline'); }); vi.useFakeTimers({ toFake: ['setTimeout'] });
    const frames = async (n: number) => { for (let i = 0; i < n; i++) { expect(beastsReady('jay')).toBe(false); await new Promise((r) => setImmediate(r)); } };
    await frames(100); const first = asked; expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(12); // five files, each tried twice
    vi.advanceTimersByTime(16000); await frames(100); expect(asked).toBe(first * 2);
  });
});
