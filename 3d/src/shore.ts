/**
 * What the lake shows of the sky and the far shore when there's no time to draw the scene twice (mirror.ts): a small picture of all that
 * stands along it, by direction, worked out here each time you've gone a step or turned. The water reads it once, where each ripple turns the look to.
 */
import * as THREE from 'three';
import { Tile, type World } from '../../src/sim/world';
import { clamp, ease, mix, S, U } from './kit';
import { LEAFY, SPRUCED, type Plants } from './plants';
import { rowsOf, type Sky } from './sky';
import { shown, type RGB } from './tone';

/** Steps up from the skyline to overhead (evenly by the root of the height), across what's in view, and round the whole sky. */
const HIGH = 48, WIDE = 256, ROUND = 512, ROWS = rowsOf(HIGH);
/** How much light each kind of tree gives back in its far picture (measured), bare and snowed on; and the banks they stand on. */
const SPRUCE: [RGB, RGB] = [[0.038, 0.038, 0.018], [0.070, 0.079, 0.081]], GIVES: Record<string, [RGB, RGB]> = {
  spruce0: SPRUCE, spruce1: SPRUCE, spruce2: SPRUCE, spruce3: SPRUCE, birch_full: [[0.114, 0.084, 0.020], [0.385, 0.369, 0.333]], birch_thin: [[0.096, 0.073, 0.027], [0.33, 0.318, 0.294]],
  birch_bare: [[0.049, 0.040, 0.032], [0.124, 0.119, 0.117]], snag: [[0.067, 0.055, 0.041], [0.172, 0.174, 0.177]], bank: [[0.14, 0.112, 0.06], [0.70, 0.74, 0.80]],
};

export class Shore {
  private data = new Uint8Array(WIDE * HIGH * 4).fill(255);
  /** Up along its rows and across from row to row, so a strip of sky is one run of it. */
  readonly tex = new THREE.DataTexture(this.data, HIGH, WIDE);
  /** The way its middle looks (x, z), and what turns a step to the side into one across it. */
  readonly aim = new THREE.Vector3(0, -1, 0.3);
  /** The sky all the way round. It changes slowly, so it's gone over a little each frame, or all at once when it has jumped. */
  private sky = new Uint8Array(ROUND * HIGH * 4); private next = 0; private hor = new THREE.Vector3(-9, 0, 0);
  private top = new Float32Array(WIDE); private foot = new Float32Array(WIDE); private near = new Float32Array(WIDE); private sum = new Float32Array(WIDE * 4); private lake = new Float32Array(WIDE >> 3);
  private at = { x: 1e9, z: 1e9, picked: -1, age: 0 };
  constructor() { this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true; }

  update(eye: THREE.Vector3, plants: Plants, sky: Sky, world: World, exposure: number) {
    const was = this.at, hor = sky.horizon, jump = Math.abs(hor.r - this.hor.x) + Math.abs(hor.g - this.hor.y) + Math.abs(hor.b - this.hor.z) > 0.05;
    for (let n = jump ? ROUND : 3; n--; this.next = (this.next + 1) % ROUND) { sky.strip((this.next + 0.5) / ROUND * Math.PI * 2, ROWS, this.sky, this.next * HIGH * 4); if (!this.next || jump) this.hor.set(hor.r, hor.g, hor.b); }
    if (!jump && was.picked === plants.picked && (eye.x - was.x) ** 2 + (eye.z - was.z) ** 2 < 0.16 && ++was.age < 90) return;
    was.x = eye.x; was.z = eye.z; was.picked = plants.picked; was.age = 0;
    const { fx, fy, tan } = plants.aim, T = Math.min(tan, 3), across = 0.5 * WIDE / T, { top, foot, near, sum, data, lake } = this, { w, h, tiles } = world; this.aim.set(fx, fy, 0.5 / T);
    top.fill(0); foot.fill(0); near.fill(1e9); sum.fill(0);
    // How far off the lake begins each way: what stands on this side of it isn't in it.
    for (let c = 0; c < lake.length; c++) {
      const s = ((c + 0.5) / lake.length * 2 - 1) * T, l = Math.sqrt(1 + s * s), dx = (fx - fy * s) / l, dy = (fy + fx * s) / l; let d = 0;
      for (let x = eye.x / S, y = eye.z / S; d < 70; d++, x += dx, y += dy) { const t = x >= 0 && y >= 0 && x < w && y < h ? tiles[Math.floor(y) * w + Math.floor(x)] : -1; if (t === Tile.Water || t === Tile.Deep) break; }
      lake[c] = d * S;
    }
    // Each kind of tree as it looks lit from before and from behind; the haze between is laid on tree by tree.
    const snow = U.snow.value, sun = U.sunCol.value.toArray(), blue = U.sky.value.toArray(), to = U.sun.value, far = sky.fog.color.clone().convertLinearToSRGB().toArray(), { near: clear, far: gone } = sky.fog, most = U.haze.value;
    const light = (k: string, face: number, more = 1) => shown([0, 1, 2].map((i) => mix(GIVES[k.replace('birch2', 'birch')][0][i], GIVES[k.replace('birch2', 'birch')][1][i], snow) * more * (sun[i] * 0.955 * face + blue[i] * 0.85)), exposure), bank = light('bank', 0.45);
    for (const [kind, mesh, wide, high] of plants.woods()) {
      if (!mesh.count) continue;
      const M = mesh.instanceMatrix.array, C = mesh.instanceColor!.array, spruce = kind.startsWith('spruce'), k = spruce ? SPRUCED : LEAFY, paler = mix(k.bare, k.snowy, snow), dim = light(kind, spruce ? 0 : k.any, paler), lit = light(kind, k.any + k.more * (spruce ? 0.5 : 1), paler), spire = kind[0] === 's' ? 0.9 : 0.35;
      for (let i = 0, o = 0; i < mesh.count; i++, o += 16) {
        const x = M[o + 12] - eye.x, z = M[o + 14] - eye.z, along = x * fx + z * fy; if (along < 8) continue;
        const mid = (z * fx - x * fy) / along * across + WIDE / 2, away = Math.sqrt(x * x + z * z); if (mid < 0 || mid >= WIDE || away < lake[mid >> 3]) continue;
        const half = Math.max(0.6, wide * 0.5 * Math.sqrt(M[o] * M[o] + M[o + 2] * M[o + 2]) / along * across), base = Math.max(0, M[o + 13]) + eye.y, tall = high * M[o + 5];
        const front = 0.45 * to.y - 0.85 * (x * to.x + z * to.z) / away, face = spruce ? ease(SPRUCED.behind[0], SPRUCED.behind[1], front) : clamp(front), haze = ease(clear, gone, along) * most, v = 0.5 + 0.56 * C[i * 3 + 1], r = mix((dim[0] + (lit[0] - dim[0]) * face) * v, far[0], haze), g = mix((dim[1] + (lit[1] - dim[1]) * face) * v, far[1], haze), b = mix((dim[2] + (lit[2] - dim[2]) * face) * v, far[2], haze);
        for (let c = Math.max(0, Math.ceil(mid - half - 0.5)), end = Math.min(WIDE - 1, mid + half - 0.5); c <= end; c++) {
          const up = (base + tall * (1 - spire * Math.abs(c + 0.5 - mid) / half)) / away, share = up * up;
          if (up > top[c]) top[c] = up;
          if (away < near[c]) { near[c] = away; foot[c] = base / away; }
          sum[c * 4] += share * r; sum[c * 4 + 1] += share * g; sum[c * 4 + 2] += share * b; sum[c * 4 + 3] += share;
        }
      }
    }
    for (let c = 0, o = 0; c < WIDE; c++, o += HIGH * 4) {
      const s = ((c + 0.5) / WIDE * 2 - 1) * T, turn = Math.atan2(fy + fx * s, fx - fy * s) / (Math.PI * 2), from = Math.floor((turn + 1) * ROUND) % ROUND * HIGH * 4, W = sum[c * 4 + 3];
      data.set(this.sky.subarray(from, from + HIGH * 4), o); if (!W) continue;
      const haze = ease(clear, gone, near[c]) * most;
      for (let j = 0; j < HIGH; j++) {
        const { up, step } = ROWS[j], tree = clamp((top[c] - up) / step + 0.5), low = clamp((foot[c] - up) / step + 0.5) * 0.7; if (!tree) break;
        for (let n = 0, q = o + j * 4; n < 3; n++) data[q + n] = mix(mix(data[q + n], sum[c * 4 + n] / W * 255, tree), mix(bank[n], far[n], haze) * 255, low);
      }
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
