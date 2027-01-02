/** Fallen leaves on the ground (leaves.ts). Looks only. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Heath, heathed } from '../src/heath';
import { carpet, fallen } from '../src/leaves';

const N = 256;
describe('the carpet of leaves', () => {
  let C: Uint8Array; beforeAll(() => { C = carpet(N); });
  const share = (lie: number) => { let n = 0; for (let i = 1; i < C.length; i += 2) if (C[i] < lie * 255) n++; return n / (N * N); };
  it('covers more the more of them lie there, all but the gaps at the most, and the same every time', () => {
    expect(share(0.02)).toBeLessThan(0.06); let was = 0; for (const k of [0.1, 0.25, 0.5, 0.75, 0.94]) { expect(share(k)).toBeGreaterThan(was + 0.04); was = share(k); }
    expect(was).toBeGreaterThan(0.6); expect(was).toBeLessThan(0.97); expect(Array.from(carpet(N).subarray(0, 4000))).toEqual(Array.from(C.subarray(0, 4000)));
  });
  it('lays whole ones down: where there are few, nearly each spot of one has more of it beside it', () => {
    let on = 0, alone = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const at = (a: number, b: number) => C[(((y + b + N) % N) * N + (x + a + N) % N) * 2 + 1] < 0.2 * 255; if (!at(0, 0)) continue; on++; if (+at(1, 0) + +at(-1, 0) + +at(0, 1) + +at(0, -1) < 2) alone++; }
    expect(on).toBeGreaterThan(1000); expect(alone / on).toBeLessThan(0.12);
  });
  it('goes on over its edges', () => {
    let over = 0, inside = 0; for (let y = 0; y < N; y++) { over += Math.abs(C[y * N * 2] - C[(y * N + N - 1) * 2]); inside += Math.abs(C[(y * N + 100) * 2] - C[(y * N + 101) * 2]); } expect(over).toBeLessThan(inside * 1.5);
  });
  it('lies thickest under a birch, thinner a few strides off, and not at all far from any', () => {
    const at = (L: Uint8Array, x: number, y: number) => L[Math.floor((y + 62) / 284 * N) * N + Math.floor((x + 62) / 284 * N)], L = fallen(N, -62, 284, 284, [{ x: 80, y: 80 }]);
    expect(at(L, 80.5, 80.5)).toBeGreaterThan(150); expect(at(L, 83, 80.5)).toBeLessThan(at(L, 80.5, 80.5) / 2); expect(at(L, 83, 80.5)).toBeGreaterThan(5); expect(at(L, 100, 80)).toBe(0);
  });
  it('is laid on top of the ground\'s other layers, and leaves those as they are', () => {
    const heath = new Heath(160, 160, () => 3, 5), lie = new Uint8Array(N * N).fill(77), bare = heathed(undefined, heath).image.data as Uint8Array, all = heathed(undefined, heath, { carpet: C, lie }).image.data as Uint8Array;
    expect(all.length).toBe(N * N * 2 * 9); expect(Buffer.compare(all.subarray(0, N * N * 14), bare.subarray(0, N * N * 14))).toBe(0); expect(all[N * N * 14 + 501]).toBe(C[501]); expect(all[N * N * 16]).toBe(77); expect(bare[N * N * 16], 'none without them').toBe(0);
  });
});
