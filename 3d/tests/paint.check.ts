/** The snow's heights are eased the quick way, and come out as they did the plain way. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { rand } from '../src/kit';
import { eased } from '../src/paint';

/** Each dot the mean of those up to `reach` either side of it, round the edges: twice along, twice down. */
function plainly(px: Uint8ClampedArray, w: number, h: number, ch: number, reach: number): Float32Array {
  let a = Float32Array.from({ length: w * h }, (_, i) => px[i * 4 + ch]); const at = (x: number, y: number) => ((y + h) % h) * w + (x + w) % w;
  for (const [dx, dy] of [[1, 0], [1, 0], [0, 1], [0, 1]]) a = a.map((_, i) => { let s = 0; for (let k = -reach; k <= reach; k++) s += a[at(i % w + dx * k, Math.floor(i / w) + dy * k)]; return s / (reach * 2 + 1); });
  return a;
}

describe('the snow\'s picture', () => {
  it('is eased over nine dots in height and three in grain, tiling, its colours left alone', () => {
    const w = 24, h = 16, r = rand(5), px = Uint8ClampedArray.from({ length: w * h * 4 }, () => r() * 256), out = eased(px, w, h), from = THREE.DataUtils.fromHalfFloat;
    const high = plainly(px, w, h, 0, 4), grain = plainly(px, w, h, 3, 1);
    for (let i = 0; i < w * h; i++) {
      expect(from(out[i * 4])).toBeCloseTo(high[i] / 255, 3); expect(from(out[i * 4 + 3])).toBeCloseTo(grain[i] / 255, 3);
      for (const c of [1, 2]) expect(from(out[i * 4 + c])).toBeCloseTo(px[i * 4 + c] / 255, 3);
    }
  });
});
