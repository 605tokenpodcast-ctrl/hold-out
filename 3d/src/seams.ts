/**
 * Firelight through the gaps of a cabin whose chinking has worn out, seen from outside at night (#254): thin broken lines along the courses,
 * more of them and brighter as it wears (`leaks` in drafts.ts), and none once it has been chinked again. Looks only.
 */
import * as THREE from 'three';
import { BODY, CHIMNEY } from './eye';
import { type Build, clamp, ease, rand, trs } from './kit';

/** One gap: on which wall, how far along it its middle is (x at the back and front, z down the sides), how high, how long, how much of the light shows, and how leaky the cabin is by the time it does (0..1). */
export interface Seam { side: 'left' | 'right' | 'back' | 'front'; at: number; y: number; len: number; bright: number; from: number }

const { half: W, near: NEAR, far: FAR } = BODY.cabin;
/** Where the logs of a cabin lie: the middle of the lowest, from one to the next, and how much higher the back's and the front's are. */
const LOW = 0.127, RISE = 0.25, STEP = 0.1, COURSES = 7;
/** What's kept clear along the front: the doorway with its posts, and the window with its shutters, between these heights. */
const DOOR = 0.6, PANE = { from: 0.66, to: 2.12, low: 0.85, high: 1.68 };

/** A cabin's gaps, the same every time for the same one. */
export function seamsOf(id: number): Seam[] {
  const r = rand(id * 53 + 11), all: Seam[] = [];
  const run = (side: Seam['side'], y: number, a: number, b: number) => {
    for (let t = a + r() * 0.9; ;) {
      const len = 0.16 + r() * r() * 0.72, at = t + len / 2; if (t + len > b) return;
      // It's brightest near the hearth, at the back under the chimney, and the light comes up from low down.
      const x = side === 'left' ? -W : side === 'right' ? W : at, z = side === 'back' ? -FAR : side === 'front' ? -NEAR : at, off = Math.hypot(x - CHIMNEY.x, z - CHIMNEY.z - 0.6);
      all.push({ side, at, y, len, bright: (0.6 + 0.4 * Math.exp(-off / 2.6)) * (0.72 + r() * 0.28) * (1 - 0.12 * y), from: r() * 0.95 }); t += len + 0.1 + r() * 0.85;
    }
  };
  for (let j = 0; j < COURSES; j++) {
    const y = LOW + (j + 0.5) * RISE, high = y + STEP, pane = high > PANE.low && high < PANE.high;
    run('left', y, -FAR + 0.22, -NEAR - 0.22); run('right', y, -FAR + 0.22, -NEAR - 0.22); run('back', high, -W + 0.22, W - 0.22);
    run('front', high, -W + 0.22, -DOOR); if (pane) run('front', high, PANE.to, W - 0.18); else run('front', high, DOOR, W - 0.22);
  }
  return all;
}

/** One gap's light: a thin bright line, uneven and tapering to its ends, and what it throws on the logs above and below. In its own plane, facing +z. */
function line(q: Seam, bright: number, r: () => number): THREE.BufferGeometry {
  const rows = [-0.04, -0.009, 0, 0.008, 0.034], glow = [0, 0.3, 1, 0.34, 0], cols = Math.max(4, Math.round(q.len / 0.06)), g = new THREE.PlaneGeometry(q.len, 1, cols, 4), p = g.attributes.position, col = new Float32Array(p.count * 3), along = Array.from({ length: cols + 1 }, (_, i) => Math.min(1, Math.sin(Math.PI * i / cols) * 1.5) * (0.45 + 0.55 * r())), sag = Array.from({ length: cols + 1 }, () => (r() - 0.5) * 0.007);
  for (let i = 0; i < p.count; i++) { const c = i % (cols + 1), row = 4 - Math.floor(i / (cols + 1)), k = bright * glow[row] * along[c]; p.setY(i, rows[row] * (0.45 + 0.55 * along[c]) + sag[c]); col.set([k, k * (0.36 + 0.22 * glow[row]), k * (0.07 + 0.17 * glow[row])], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
/** Adds this cabin's light to its walls. `moss`: what's left of the chinking stands out between the logs yet, and the light comes past that. `k`: how bright beside a fire's (the fat lamp's, fatlamp.ts). */
export function seamLight(b: Build, mat: THREE.Material, id: number, leak: number, moss: boolean, k = 1) {
  const out = moss ? 0.112 : 0.092;
  seamsOf(id).forEach((q, i) => {
    if (q.from >= leak) return;
    const g = line(q, k * q.bright * clamp(0.4 + (leak - q.from) * 1.4), rand(id * 7 + i)), a = Math.PI / 2;
    b.add(mat, g, 0xffffff, q.side === 'left' ? trs([-W - out, q.y, q.at], [0, -a, 0]) : q.side === 'right' ? trs([W + out, q.y, q.at], [0, a, 0]) : q.side === 'back' ? trs([q.at, q.y, -FAR - out], [0, 2 * a, 0]) : trs([q.at, q.y, -NEAR + out]));
  });
}
/** It adds to what's behind it, and mist and falling snow swallow it as they do everything. */
export function seamMat(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);\n#endif'); };
  m.customProgramCacheKey = () => 'seam'; m.visible = false; return m;
}
/** How much of it there is to see: none by day, coming on through the dusk; never quite steady. */
export function seamGlow(m: THREE.MeshBasicMaterial, dark: number, t: number) {
  const k = 0.8 * ease(0.3, 0.92, dark) * (0.92 + 0.05 * Math.sin(t * 5.1) + 0.03 * Math.sin(t * 13.7 + 1)); m.visible = k > 0.01; m.color.setScalar(k);
}
