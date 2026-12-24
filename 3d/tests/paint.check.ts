/** The snow's heights are eased the quick way, and come out as they did the plain way, with the slopes between them. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { rand } from '../src/kit';
import { eased } from '../src/paint';

const N = 24;
/** Each dot the mean of those up to `reach` either side of it, round the edges: twice along, twice down. `part`: the upper of the two pictures or the lower. */
function plainly(px: Uint8ClampedArray, part: number, reach: number): Float32Array {
  let a = Float32Array.from({ length: N * N }, (_, i) => px[(part * N * N + i) * 4] / 255); const at = (x: number, y: number) => ((y + N) % N) * N + (x + N) % N;
  for (const [dx, dy] of [[1, 0], [1, 0], [0, 1], [0, 1]]) a = a.map((_, i) => { let s = 0; for (let k = -reach; k <= reach; k++) s += a[at(i % N + dx * k, Math.floor(i / N) + dy * k)]; return s / (reach * 2 + 1); });
  return a;
}

describe('the snow\'s picture', () => {
  it('has its drifts eased over nine dots and its crust over three, tiling, and says which way the two slope', () => {
    const r = rand(5), px = Uint8ClampedArray.from({ length: N * N * 2 * 4 }, () => r() * 256), out = eased(px, N), from = THREE.DataUtils.fromHalfFloat;
    const drift = plainly(px, 0, 4), crust = plainly(px, 1, 1), on = (a: Float32Array, x: number, y: number) => a[(y + N) % N * N + (x + N) % N];
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      expect(from(out[i * 4])).toBeCloseTo(drift[i], 3); expect(from(out[i * 4 + 3])).toBeCloseTo(crust[i], 3);
      expect(from(out[i * 4 + 1])).toBeCloseTo((on(drift, x + 1, y) - on(drift, x - 1, y)) * 2.6 + (on(crust, x + 1, y) - on(crust, x - 1, y)) * 0.9, 3);
      expect(from(out[i * 4 + 2])).toBeCloseTo((on(drift, x, y + 1) - on(drift, x, y - 1)) * 2.6 + (on(crust, x, y + 1) - on(crust, x, y - 1)) * 0.9, 3);
    }
  });
});
