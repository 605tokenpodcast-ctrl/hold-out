import { describe, expect, it } from 'vitest';
import { Wells } from '../src/wells';

const snow = (room: number, on = true) => { const s = { on, began: 0, at: [] as number[][], begin() { s.began++; s.at = []; }, take(x: number, z: number, r: number) { s.at.push([x, z, r]); return room; }, rise(x: number, z: number, r: number) { s.at.push([x, z, r]); } }; return s; };
describe('what stands in the snow', () => {
  it('has a moat round each foot, no deeper than there is room for, and is laid again only when something has changed', () => {
    const W = new Wells(), s = snow(9), feet = [{ x: 4, z: 5, r: 0.08 }, { x: 6, z: 5, r: 0.02 }]; W.snow = s; const deep = (i: number) => (W.inks.geometry.attributes.foot.array as Float32Array)[i * 4 + 3];
    W.lay(feet, [], 1); expect(W.inks.geometry.instanceCount).toBe(2); expect(deep(0)).toBeGreaterThan(deep(1)); expect(deep(0)).toBeLessThan(0.2); W.lay(feet, [], 1); expect(s.began).toBe(1); W.lay(feet, [], 1, true); expect(s.began).toBe(2);
    const t = W.snow = snow(0.03); W.lay(feet, [], 0.5); expect(deep(0)).toBeCloseTo(0.03); expect(t.began).toBe(1);
    W.snow = snow(0); W.lay(feet, [], 0.75); expect(W.inks.geometry.instanceCount, 'on ice and bare drifts it stands as it did').toBe(0);
  });
  it('is banked up on the outer side of a wall, all the way along it; and there\'s none of it without snow, or where the ground isn\'t drawn so', () => {
    const W = new Wells(), s = snow(0), wall = [{ from: [0, 0] as [number, number], to: [4, 0] as [number, number], high: 0.2 }]; W.snow = s; W.lay([], wall, 1); expect(W.inks.geometry.instanceCount).toBe(1);
    expect(s.at.every(([, z]) => z > 0)).toBe(true); expect(Math.min(...s.at.map((a) => a[0]))).toBe(0); expect(Math.max(...s.at.map((a) => a[0]))).toBe(4);
    W.lay([], wall, 0); expect(W.inks.geometry.instanceCount).toBe(0); W.snow = snow(9, false); W.lay([], wall, 1); expect(W.inks.geometry.instanceCount).toBe(0);
  });
  it('lies on round a corner where one wall goes on from another, and runs out at an end that stands alone', () => {
    const W = new Wells(), s = snow(0); W.snow = s; W.lay([], [{ from: [0, 0], to: [2, 0], high: 0.2 }, { from: [2, 0], to: [2, 2], high: 0.2 }, { from: [5, 5], to: [6, 5], high: 0.2 }], 1);
    const g = W.inks.geometry.attributes.foot, joins = [0, 1, 2].map((i) => [g.getZ(i), g.getW(i)]); expect(joins).toEqual([[0, 1], [1, 0], [0, 0]]);
  });
});
