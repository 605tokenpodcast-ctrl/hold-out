/**
 * The animals: the ones your camera spots (drawn while the sighting lasts, where critter-spots.ts puts
 * them), the jays and ravens that find your food, and the bear's shape at the edge of the firelight.
 * Looks only: it reads the game and never changes it.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { hash2 } from '../../src/sim/rng';
import { Tile } from '../../src/sim/world';
import { SHELTER_TYPES } from '../../src/sim/data';
import { bearDrawn } from '../../src/sim/wildlife';
import { HABITAT, isWet, spotFor, type CritterKind } from '../../src/game/critter-spots';
import { jaySpots, robbers } from '../../src/game/camp-birds';
import { BEAR_CAMP, BEAR_CLOSER, BEAR_DARK, bearHold, bearNight, bearSpot, bearWait, nightOf } from '../../src/game/bear-look';
import { Build, S, clamp, ease, hide, mix, type Ring } from './kit';

type V = [number, number, number];
export type Beast = CritterKind | 'bear' | 'jay' | 'raven';

/** A model with the joints it moves: legs swing, head turns, wings beat. It looks toward -z. */
export interface Model { root: THREE.Group; legs: THREE.Object3D[]; head: THREE.Object3D; wings: THREE.Object3D[]; height: number }

const mat = hide('fur', [70, 70, 26], 0.6, 0.25, 0.9);
/** Paler underneath and darker along the back, as most coats are. */
const coat = (belly: string, back = 0.8, k = 0.7) => { const b = new THREE.Color(belly); return (c: THREE.Color, a: number) => { const s = Math.sin(a); if (s < 0) c.lerp(b, k * Math.pow(-s, 1.4)); else c.multiplyScalar(1 - (1 - back) * Math.pow(s, 3)); }; };
const shine = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x141414 });
const eyes = new THREE.MeshBasicMaterial({ color: 0xd8c46a });

export function beast(kind: Beast): Model {
  const root = new THREE.Group(), legs: THREE.Object3D[] = [], wings: THREE.Object3D[] = [];
  const joint = (at: V, b: Build, to: THREE.Object3D = root) => { const g = new THREE.Group(); g.position.set(...at); g.add(b.group()); to.add(g); return g; };
  /** Four legs: upper and lower parts of one length, thin at the bottom. */
  const four = (x: number, zf: number, zb: number, top: number, r: number, col: string, foot: string) => {
    for (const [sx, z] of [[-1, zf], [1, zf], [1, zb], [-1, zb]]) {
      const k = z > 0 ? 1 : 0, T = top; // hind legs carry a heavy thigh and a hock bent back
      legs.push(joint([sx * x, top, z], new Build().skin(mat, [{ y: T * 0.16, w: r * 1.2, d: r * (2.2 + k), c: col }, { y: 0, z: -k * r * 0.4, w: r * 1.9, d: r * (2.4 + k * 1.1), c: col }, { y: -T * 0.24, z: -k * r * 0.6, w: r * 1.5, d: r * (1.8 + k * 0.6), c: col }, { y: -T * 0.52, z: k * r * 1.3, w: r * 1.02, d: r * 1.15, c: col }, { y: -T * 0.76, z: k * r * 0.7, w: r * 0.75, d: r * 0.8, c: col }, { y: -T + 0.045, w: r * 0.85, d: r * 0.9, c: col }, { y: -T + 0.02, w: r * 0.5, d: r * 0.5, c: foot }], { sides: 10, steps: 3 })
        .skin(mat, [{ z: r * 1.1, y: -T + 0.02, w: r * 0.6, d: 0.012, c: foot }, { z: r * 0.6, y: -T + 0.03, w: r * 1.1, d: 0.028, c: foot }, { z: -r * 0.9, y: -T + 0.028, w: r * 1.15, d: 0.026, c: foot }, { z: -r * 1.9, y: -T + 0.018, w: r * 0.6, d: 0.012, c: foot }], { sides: 9, steps: 2 })));
    }
  };
  /** A body lying along z, tail first: [z, y, half width, half height, colour]. */
  const run = (list: [number, number, number, number, string][]): Ring[] => list.map(([z, y, w, d, c]) => ({ z, y, w, d, c }));
  const eye = (b: Build, x: number, y: number, z: number, r: number, m: THREE.Material = shine, c = '#0a0706') => { for (const s of [-1, 1]) b.ball(m, [s * x, y, z], [r * 0.7, r, r], c, [0, 0, 0], 8); return b; };
  /** An ear: a cupped leaf, standing up and out. */
  const ears = (b: Build, x: number, y: number, z: number, w: number, h: number, out: number, c: string, inner: string) => { for (const s of [-1, 1]) b.skin(mat, [{ y: -h * 0.1, w: w * 0.5, d: w * 0.4, c }, { y: h * 0.2, w: w * 0.95, d: w * 0.45, c }, { y: h * 0.55, w, d: w * 0.3, c }, { y: h * 0.85, w: w * 0.5, d: w * 0.16, c }, { y: h, w: w * 0.08, d: w * 0.05, c }], { sides: 10, steps: 3, paint: (q, a) => { if (Math.sin(a) > 0.35) q.set(inner); } }, [s * x, y, z], [0, 0, -s * out]); return b; };
  let head: THREE.Object3D = root, height = 1;
  switch (kind) {
    case 'moose': {
      const c = '#3a291c', d = '#241811';
      root.add(new Build().skin(mat, run([[1.06, 1.4, 0.05, 0.07, c], [0.98, 1.4, 0.19, 0.24, c], [0.72, 1.42, 0.3, 0.35, c], [0.3, 1.4, 0.34, 0.38, c], [-0.1, 1.42, 0.35, 0.42, c], [-0.42, 1.52, 0.31, 0.47, d], [-0.68, 1.62, 0.23, 0.4, d], [-0.92, 1.72, 0.165, 0.27, d], [-1.15, 1.83, 0.13, 0.19, d], [-1.36, 1.92, 0.11, 0.14, d]]), { sides: 20, steps: 4, paint: coat('#54402f', 0.75, 0.5) }).ball(mat, [0, 1.42, 1.08], [0.045, 0.1, 0.045], d, [0, 0, 0], 8).group());
      const h = new Build().skin(mat, run([[0.14, 0, 0.09, 0.11, d], [0, 0.01, 0.118, 0.14, c], [-0.14, -0.02, 0.112, 0.13, c], [-0.3, -0.09, 0.088, 0.1, c], [-0.45, -0.155, 0.095, 0.1, '#4c392b'], [-0.6, -0.225, 0.105, 0.1, '#5a4636'], [-0.7, -0.275, 0.085, 0.078, '#4c392b'], [-0.745, -0.3, 0.04, 0.035, '#33251b']]), { sides: 18, steps: 4 })
        .skin(mat, [{ y: -0.08, z: 0, w: 0.05, d: 0.07, c: d }, { y: -0.25, z: 0, w: 0.035, d: 0.055, c: d }, { y: -0.42, z: 0.01, w: 0.012, d: 0.02, c: d }], { sides: 9 }).ball(shine, [-0.05, -0.235, -0.71], [0.02, 0.016, 0.012], '#0c0806', [0, 0, 0], 7).ball(shine, [0.05, -0.235, -0.71], [0.02, 0.016, 0.012], '#0c0806', [0, 0, 0], 7);
      ears(eye(h, 0.108, 0.05, -0.17, 0.02), 0.1, 0.1, 0.04, 0.055, 0.25, 1.05, c, '#6b5442');
      for (const s of [-1, 1]) {
        h.log(mat, [s * 0.08, 0.15, -0.05], [s * 0.36, 0.26, 0], 0.034, '#a58a62', 0.034, 7).ball(mat, [s * 0.62, 0.4, 0.05], [0.3, 0.05, 0.2], '#b2966b', [0, 0, s * 0.55], 10);
        for (let i = 0; i < 6; i++) { const a = -1.1 + i * 0.44; h.log(mat, [s * (0.62 + Math.cos(a) * 0.18), 0.45 + Math.cos(a) * 0.1, 0.05 + Math.sin(a) * 0.16], [s * (0.7 + Math.cos(a) * 0.32), 0.62 + Math.cos(a) * 0.16, 0.05 + Math.sin(a) * 0.36], 0.024, '#c4a97d', 0.008, 5); }
      }
      head = joint([0, 1.93, -1.32], h); four(0.2, -0.52, 0.72, 1.18, 0.052, '#7b6a58', '#1a1410'); height = 2.5; break;
    }
    case 'fox': {
      const c = '#a34a17';
      root.add(new Build().skin(mat, run([[0.31, 0.4, 0.03, 0.04, c], [0.26, 0.4, 0.08, 0.095, c], [0.12, 0.405, 0.098, 0.108, c], [-0.06, 0.4, 0.096, 0.112, c], [-0.2, 0.41, 0.1, 0.125, c], [-0.29, 0.45, 0.082, 0.11, c], [-0.36, 0.51, 0.062, 0.08, c], [-0.42, 0.56, 0.05, 0.055, c]]), { sides: 16, steps: 4, paint: coat('#e6dccd', 0.85, 0.95) })
        .skin(mat, run([[0.24, 0.42, 0.025, 0.03, c], [0.36, 0.38, 0.05, 0.055, c], [0.52, 0.3, 0.078, 0.082, c], [0.68, 0.23, 0.07, 0.072, '#8f4216'], [0.78, 0.2, 0.045, 0.046, '#efe7da'], [0.85, 0.19, 0.008, 0.008, '#efe7da']]), { sides: 12, steps: 4 }).group());
      const h = new Build().skin(mat, run([[0.07, 0, 0.04, 0.045, c], [0.03, 0.005, 0.07, 0.066, c], [-0.03, 0, 0.074, 0.064, c], [-0.075, -0.018, 0.045, 0.042, '#b8622b'], [-0.13, -0.032, 0.024, 0.025, '#b8622b'], [-0.18, -0.038, 0.013, 0.014, '#8a4a22'], [-0.19, -0.038, 0.004, 0.004, '#8a4a22']]), { sides: 14, steps: 3, paint: coat('#efe7da', 0.95, 1) }).ball(shine, [0, -0.032, -0.188], [0.012, 0.01, 0.01], '#0c0807', [0, 0, 0], 7);
      head = joint([0, 0.58, -0.42], ears(eye(h, 0.043, 0.016, -0.062, 0.0095), 0.045, 0.045, 0.02, 0.034, 0.105, 0.22, '#24150d', '#d9c9b4'));
      four(0.058, -0.2, 0.2, 0.35, 0.018, '#2b1a12', '#1a100b'); height = 0.75; break;
    }
    case 'hare': {
      const c = '#b9b0a3', p = '#ddd7cd', b = new Build();
      b.skin(mat, run([[0.21, 0.13, 0.03, 0.04, c], [0.17, 0.15, 0.085, 0.1, c], [0.06, 0.165, 0.1, 0.125, c], [-0.05, 0.175, 0.08, 0.1, c], [-0.12, 0.225, 0.055, 0.07, c], [-0.16, 0.27, 0.04, 0.045, c]]), { sides: 16, steps: 4, paint: coat('#efeae2', 0.85, 0.9) }).ball(mat, [0, 0.14, 0.215], [0.035, 0.038, 0.032], '#f6f3ee', [0, 0, 0], 9);
      for (const s of [-1, 1]) b.skin(mat, [{ y: 0.21, z: 0.09, w: 0.02, d: 0.04, c }, { y: 0.14, z: 0.09, w: 0.046, d: 0.085, c }, { y: 0.06, z: 0.11, w: 0.034, d: 0.06, c }, { y: 0.025, z: 0.12, w: 0.02, d: 0.03, c: p }], { sides: 10 }, [s * 0.07, 0, 0]).skin(mat, run([[0.15, 0.025, 0.014, 0.014, p], [0.1, 0.026, 0.025, 0.022, p], [-0.02, 0.02, 0.026, 0.018, p], [-0.06, 0.015, 0.012, 0.01, p]]), { sides: 9 }, [s * 0.08, 0, 0]).skin(mat, [{ y: 0.16, z: -0.08, w: 0.02, d: 0.025, c }, { y: 0.08, z: -0.115, w: 0.02, d: 0.022, c }, { y: 0.02, z: -0.125, w: 0.018, d: 0.024, c: p }, { y: 0.004, z: -0.135, w: 0.01, d: 0.02, c: p }], { sides: 8 }, [s * 0.035, 0, 0]);
      root.add(b.group());
      const h = new Build().skin(mat, run([[0.05, 0, 0.03, 0.035, c], [0.02, 0.005, 0.05, 0.053, c], [-0.03, 0, 0.049, 0.05, c], [-0.07, -0.012, 0.034, 0.036, c], [-0.095, -0.018, 0.012, 0.014, p]]), { sides: 14, paint: coat('#efeae2', 0.9, 0.9) }).ball(shine, [0, -0.012, -0.095], [0.008, 0.006, 0.006], '#5a3b33', [0, 0, 0], 6);
      ears(eye(h, 0.043, 0.012, -0.028, 0.011), 0.02, 0.035, 0.02, 0.021, 0.17, 0.12, c, '#d8bfae');
      head = joint([0, 0.3, -0.165], h);
      height = 0.5; break;
    }
    case 'bear': {
      const c = '#14100d';
      root.add(new Build().skin(mat, run([[0.82, 0.68, 0.05, 0.07, c], [0.74, 0.7, 0.22, 0.24, c], [0.5, 0.74, 0.33, 0.35, c], [0.12, 0.72, 0.36, 0.38, c], [-0.22, 0.76, 0.34, 0.37, c], [-0.46, 0.82, 0.29, 0.34, c], [-0.68, 0.84, 0.21, 0.25, c], [-0.86, 0.85, 0.15, 0.17, c]]), { sides: 20, steps: 4, shape: (a, t) => 1 + 0.015 * Math.sin(a * 9 + t * 40) }).group());
      const h = new Build().skin(mat, run([[0.16, -0.01, 0.12, 0.13, c], [0.04, 0.01, 0.175, 0.17, c], [-0.08, 0.01, 0.165, 0.155, c], [-0.17, -0.03, 0.1, 0.095, c], [-0.27, -0.055, 0.072, 0.066, '#3a2a1e'], [-0.33, -0.06, 0.05, 0.046, '#3a2a1e'], [-0.345, -0.06, 0.015, 0.015, '#1a120d']]), { sides: 16, steps: 4 }).ball(shine, [0, -0.035, -0.34], [0.028, 0.02, 0.016], '#070505', [0, 0, 0], 8);
      eye(h, 0.07, 0.05, -0.165, 0.013, eyes, '#ffffff'); ears(h, 0.12, 0.1, 0.05, 0.06, 0.12, 0.45, c, '#2a1f17');
      head = joint([0, 0.88, -0.86], h); four(0.2, -0.42, 0.52, 0.56, 0.085, c, '#0c0908'); height = 1.2; break;
    }
    case 'otter': {
      const c = '#38261a', b = new Build().skin(mat, run([[0.86, 0.03, 0.006, 0.006, c], [0.66, 0.035, 0.026, 0.024, c], [0.42, 0.07, 0.056, 0.05, c], [0.25, 0.11, 0.095, 0.092, c], [0.05, 0.125, 0.11, 0.115, c], [-0.14, 0.135, 0.095, 0.105, c], [-0.27, 0.19, 0.074, 0.085, c], [-0.36, 0.255, 0.06, 0.062, c]]), { sides: 16, steps: 4, paint: coat('#7b6552', 0.85, 0.8) });
      for (const s of [-1, 1]) for (const z of [-0.16, 0.2]) b.skin(mat, [{ y: 0.09, w: 0.02, d: 0.035, c }, { y: 0.05, w: 0.03, d: 0.04, c }, { y: 0.015, z: -0.02, w: 0.028, d: 0.045, c }, { y: 0.004, z: -0.03, w: 0.02, d: 0.035, c }], { sides: 9 }, [s * 0.085, 0, z]);
      root.add(b.group());
      const h = new Build().skin(mat, run([[0.07, 0, 0.04, 0.04, c], [0.02, 0.008, 0.07, 0.056, c], [-0.04, 0.002, 0.066, 0.05, c], [-0.085, -0.012, 0.048, 0.036, '#6d5644'], [-0.112, -0.014, 0.026, 0.02, '#6d5644'], [-0.12, -0.014, 0.008, 0.007, '#6d5644']]), { sides: 14, paint: coat('#8a7360', 0.9, 0.9) }).ball(shine, [0, -0.002, -0.117], [0.015, 0.011, 0.009], '#0a0706', [0, 0, 0], 7);
      eye(h, 0.046, 0.024, -0.058, 0.0085); for (const s of [-1, 1]) h.ball(mat, [s * 0.062, 0.028, 0.015], [0.01, 0.015, 0.012], c, [0, 0, 0], 7);
      head = joint([0, 0.29, -0.385], h);
      height = 0.5; break;
    }
    case 'loon': {
      root.add(new Build().ball(mat, [0, 0.05, 0.05], [0.14, 0.11, 0.33], '#15181a', [0, 0, 0], 11).ball(mat, [0, 0.02, -0.12], [0.11, 0.1, 0.17], '#e6e8e6', [0, 0, 0], 9).log(mat, [0, 0.08, -0.22], [0, 0.27, -0.3], 0.05, '#0e1312', 0.042, 8).log(mat, [0, 0.17, -0.262], [0, 0.2, -0.275], 0.052, '#dfe3e0', 0.052, 8).group());
      head = joint([0, 0.31, -0.32], new Build().ball(mat, [0, 0, 0], [0.05, 0.048, 0.07], '#0e1312', [0, 0, 0], 9).log(mat, [0, -0.005, -0.05], [0, -0.012, -0.17], 0.015, '#20262a', 0.003, 6).ball(mat, [-0.04, 0.01, -0.02], [0.01, 0.01, 0.01], '#a3161a', [0, 0, 0], 5).ball(mat, [0.04, 0.01, -0.02], [0.01, 0.01, 0.01], '#a3161a', [0, 0, 0], 5));
      height = 0.5; break;
    }
    case 'owl': {
      const c = '#8c8378';
      root.add(new Build().ball(mat, [0, 0.26, 0], [0.15, 0.24, 0.14], c, [0, 0, 0], 11).ball(mat, [0, 0.24, -0.05], [0.115, 0.19, 0.105], '#b9b0a2', [0, 0, 0], 9).ball(mat, [0, 0.03, 0.1], [0.06, 0.14, 0.03], '#6d655b', [0.3, 0, 0], 7).group());
      head = joint([0, 0.52, 0], new Build().ball(mat, [0, 0, 0], [0.145, 0.125, 0.125], c, [0, 0, 0], 11).ball(mat, [-0.052, 0, -0.085], [0.058, 0.06, 0.045], '#cfc6b8', [0, 0, 0], 8).ball(mat, [0.052, 0, -0.085], [0.058, 0.06, 0.045], '#cfc6b8', [0, 0, 0], 8).ball(mat, [-0.048, 0.008, -0.125], [0.02, 0.02, 0.012], '#e0b43a', [0, 0, 0], 7).ball(mat, [0.048, 0.008, -0.125], [0.02, 0.02, 0.012], '#e0b43a', [0, 0, 0], 7).ball(mat, [0, -0.035, -0.135], [0.013, 0.026, 0.016], '#d3a63c', [0, 0, 0], 5));
      for (const s of [-1, 1]) wings.push(joint([s * 0.12, 0.38, 0], new Build().ball(mat, [s * 0.32, 0, 0.03], [0.34, 0.018, 0.13], '#7c7368', [0, 0, 0], 9)));
      height = 0.7; break;
    }
    default: { // eagle, jay, raven: body, head, tail and beating wings
      const e = kind === 'eagle', jay = kind === 'jay', c = e ? '#2f2219' : jay ? '#8b929a' : '#0d0e12', k = e ? 1 : jay ? 0.34 : 0.62, hd = e ? '#eceae4' : jay ? '#dfe1e2' : '#0d0e12';
      root.add(new Build().ball(mat, [0, 0, 0], [0.13 * k, 0.12 * k, 0.36 * k], c, [0, 0, 0], 10).ball(mat, [0, 0, 0.42 * k], [0.12 * k, 0.02, 0.2 * k], e ? '#eceae4' : c, [0, 0, 0], 8).group());
      head = joint([0, 0.07 * k, -0.36 * k], new Build().ball(mat, [0, 0, 0], [0.085 * k, 0.085 * k, 0.11 * k], hd, [0, 0, 0], 9).log(mat, [0, -0.01, -0.09 * k], [0, -0.04 * k, -0.2 * k], 0.032 * k, e ? '#e2ab2c' : '#1a1a1c', 0.008, 6));
      if (jay) (root.children[0] as THREE.Group).add(new Build().ball(mat, [0, 0.03, -0.1], [0.032, 0.025, 0.035], '#33373c', [0, 0, 0], 7).group());
      for (const s of [-1, 1]) wings.push(joint([s * 0.08 * k, 0.04 * k, -0.05 * k], new Build().ball(mat, [s * 0.5 * k, 0, 0.02 * k], [0.55 * k, 0.02, 0.18 * k], c, [0, s * 0.1, 0], 9)));
      height = 0.4; break;
    }
  }
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { root, legs, head, wings, height };
}

const ARRIVE: Record<CritterKind, number> = { moose: 3.8, fox: 2, hare: 1.2, loon: 0.9, otter: 0.8, eagle: 3, owl: 2.2 };
const LEAVE: Record<CritterKind, number> = { moose: 5.5, fox: 2.6, hare: 1.8, loon: 0.9, otter: 1.4, eagle: 4, owl: 2.8 };
/** Tiles each walks in from, and goes off to. */
const RUN: Record<CritterKind, number> = { moose: 4, fox: 5, hare: 3, loon: 0, otter: 1, eagle: 26, owl: 9 };

interface Animal { kind: CritterKind; m: Model; x: number; y: number; hx: number; hy: number; dx: number; dy: number; phase: 'in' | 'idle' | 'out'; t: number; next: number; look: number; perch: number; yaw: number }
interface Bird { m: Model; x: number; y: number; h: number; tx: number; ty: number; fly: number; yaw: number; hop: number; next: number; gone: boolean }

export interface Around {
  /** Height of the ground, ice or water (metres) at a point in tiles. */
  floor(x: number, y: number): number;
  /** A standing tree on a tile, and how tall it is (metres). */
  tree(x: number, y: number): { x: number; z: number; h: number } | null;
  /** A call from where it is (tiles). */
  heard(kind: string, x: number, y: number, level?: number): void;
}

const COVER = new Set(['spruce', 'birch', 'snag', 'bush']);
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
/** The way a heading over the map (dx east, dy south) faces, as a turn about the up axis. */
export const facing = (dx: number, dy: number) => Math.atan2(-dx, -dy);

export class Animals {
  readonly group = new THREE.Group();
  private list: Animal[] = [];
  private key = '';
  private jays: Bird[] = [];
  private jayKey = '';
  private jayWait = 0;
  private ravens: { m: Model; r: number; a: number }[] = [];
  private bear: { m: Model; t: number; hold: number; from: number; x: number; y: number; flee: boolean } | null = null;
  private bearWaited = 0; private bearFor = -1; private bearDone = -1;

  constructor(private g: Game, private at: Around) {}

  update(dt: number, dark: number, busy: boolean) {
    this.sightings();
    for (const a of [...this.list]) this.move(a, dt);
    this.camp(dt, dark);
    this.shape(dt, dark, busy);
  }
  /** Where the live sightings stand, for a tap or a check. */
  seen() { return this.list.map((a) => ({ kind: a.kind, x: a.x, y: a.y, phase: a.phase })); }

  private sightings() {
    const s = this.g.s, sg = s.sighting, live = sg && s.minute < sg.until && sg.kind !== 'aurora' ? sg : null, key = live ? `${live.kind}@${live.until}` : '';
    if (key === this.key) return;
    this.key = key;
    for (const a of this.list) if (a.phase !== 'out') { a.phase = 'out'; a.t = 0; }
    if (!live) return;
    const g = this.g, kind = live.kind as CritterKind, built = new Set(s.structures.map((st) => g.idx(st.x, st.y)));
    const spot = spotFor(g.world, kind, s.x, s.y, hash2(g.world.seed, live.until), {
      blocked: (x, y) => built.has(g.idx(x, y)), hasTree: (x, y) => !!this.at.tree(x, y),
      cover: (x, y) => g.inBounds(x, y) && (g.objIndex.get(g.idx(x, y)) ?? []).some((o) => COVER.has(o.type) && g.amountOf(o) > 0),
    });
    if (!spot) return;
    this.at.heard(kind, spot.x + 0.5, spot.y + 0.5);
    let hx = spot.x + 0.5, hy = spot.y + 0.5, perch = 0;
    if (kind === 'owl') { const t = this.at.tree(spot.x, spot.y)!; hx = t.x / S; hy = t.z / S; perch = t.h * 0.93; }
    // A moose needs more room than a tile gives it: a step further off.
    let dx = hx - s.x, dy = hy - s.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    if (kind === 'moose' && this.g.inBounds(Math.floor(hx + dx * 1.5), Math.floor(hy + dy * 1.5)) && !isWet(g.world, Math.floor(hx + dx * 1.5), Math.floor(hy + dy * 1.5))) { hx += dx * 1.5; hy += dy * 1.5; }
    const m = beast(kind);
    if (kind === 'otter') { // it faces the nearest water, and slides into it when it goes
      let best = 1e9;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const l = Math.hypot(x, y); if (l && l < best && isWet(g.world, spot.x + x, spot.y + y)) { best = l; dx = x / l; dy = y / l; } }
    }
    this.group.add(m.root);
    this.list.push({ kind, m, x: hx, y: hy, hx, hy, dx, dy, phase: 'in', t: 0, next: 2, look: 0, perch, yaw: facing(-dx, -dy) });
  }

  private gait(m: Model, ph: number, k: number) { m.legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * k; }); }

  private move(a: Animal, dt: number) {
    a.t += dt;
    const s = this.g.s, m = a.m, p = clamp(a.t / (a.phase === 'in' ? ARRIVE[a.kind] : a.phase === 'out' ? LEAVE[a.kind] : 1e9)), hab = HABITAT[a.kind], run = RUN[a.kind];
    const lookYaw = facing(s.x - a.x, s.y - a.y);
    a.next -= dt;
    if (a.next <= 0) { a.look = a.look ? 0 : (Math.random() - 0.5) * 1.6; a.next = a.look ? 1.2 + Math.random() : 2.5 + Math.random() * 3; }
    let y = 0, scale = 1;
    if (hab === 'land') {
      let ph = 0, k = 0;
      if (a.phase === 'in') { const e = 1 - ease(0, 1, p); a.x = a.hx + a.dx * run * e; a.y = a.hy + a.dy * run * e; a.yaw = turnTo(a.yaw, facing(-a.dx, -a.dy), 1); k = 0.5 * Math.min(1, e * 4); }
      else if (a.phase === 'out') { const e = p * p; a.x = a.hx + a.dx * run * 1.8 * e; a.y = a.hy + a.dy * run * 1.8 * e; a.yaw = turnTo(a.yaw, facing(a.dx, a.dy), Math.min(1, dt * 5)); k = 0.55; scale = 1 - ease(0.85, 1, p); }
      else a.yaw = turnTo(a.yaw, lookYaw + (a.kind === 'moose' ? 0.9 : 0.5), Math.min(1, dt * 0.8));
      ph = a.t * (a.kind === 'moose' ? 5 : a.kind === 'fox' ? 12 : 9);
      this.gait(m, ph, k);
      y = this.at.floor(a.x, a.y);
      if (a.kind === 'hare' && k) y += Math.abs(Math.sin(ph * 0.6)) * 0.22;
      m.head.rotation.y += ((a.phase === 'idle' ? turnTo(0, lookYaw - a.yaw, 1) * 0.75 + a.look * 0.5 : 0) - m.head.rotation.y) * Math.min(1, dt * 5);
      m.head.rotation.x = a.phase === 'idle' && a.kind === 'moose' && a.look > 0.4 ? mix(m.head.rotation.x, -0.5, dt * 2) : m.head.rotation.x * (1 - Math.min(1, dt * 3));
    } else if (a.kind === 'loon') {
      const up = a.phase === 'in' ? ease(0, 1, p) : a.phase === 'out' ? 1 - ease(0, 1, p) : 1;
      a.x = a.hx + Math.sin(a.t / 3.4) * 0.6; y = 0.03 * Math.sin(a.t * 2.1) - (1 - up) * 0.6; a.yaw = facing(Math.cos(a.t / 3.4), 0.3); m.root.rotation.x = a.phase === 'out' ? -p * 0.9 : 0; m.head.rotation.y = a.look;
    } else if (a.kind === 'otter') {
      const e = a.phase === 'out' ? p : a.phase === 'in' ? 1 - p : 0;
      a.x = a.hx + a.dx * run * e; a.y = a.hy + a.dy * run * e; y = Math.max(this.at.floor(a.x, a.y), -0.05) - e * 0.35; a.yaw = facing(a.dx, a.dy) + 0.4; m.head.rotation.x = a.look ? -0.3 + Math.sin(a.t * 14) * 0.06 : 0; m.head.rotation.y = a.look * 0.6;
    } else if (a.kind === 'eagle') {
      const r = 5, a0 = Math.atan2(-a.dx, a.dy);
      let nx: number, ny: number;
      if (a.phase === 'in') { const e = ease(0, 1, p), sx = a.hx + a.dx * run, sy = a.hy + a.dy * run; nx = mix(sx, a.hx + a.dy * r, e); ny = mix(sy, a.hy - a.dx * r, e); }
      else if (a.phase === 'out') { nx = a.x + a.dx * dt * 9; ny = a.y + a.dy * dt * 9; }
      else { const g = a0 + a.t * 0.42; nx = a.hx + Math.cos(g) * r; ny = a.hy + Math.sin(g) * r; }
      if (Math.hypot(nx - a.x, ny - a.y) > 1e-4) a.yaw = turnTo(a.yaw, facing(nx - a.x, ny - a.y), Math.min(1, dt * 5));
      a.x = nx; a.y = ny; y = 15 + Math.sin(a.t * 0.5);
      const flap = a.phase !== 'idle' || Math.sin(a.t * 0.7) > 0.75;
      m.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.1 + (flap ? Math.sin(a.t * 9) * 0.45 : 0)); });
      m.root.rotation.z = a.phase === 'idle' ? -0.3 : 0; m.root.scale.setScalar(1.35);
    } else { // owl
      const fly = a.phase === 'in' ? 1 - ease(0, 1, p) : a.phase === 'out' ? p * p : 0;
      a.x = a.hx + a.dx * run * fly; a.y = a.hy + a.dy * run * fly; y = this.at.floor(a.hx, a.hy) + a.perch + Math.sin(fly * 3) * 2.5;
      a.yaw = fly > 0.02 ? facing(a.phase === 'in' ? -a.dx : a.dx, a.phase === 'in' ? -a.dy : a.dy) : lookYaw;
      m.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (fly > 0.02 ? Math.sin(a.t * 7) * 0.7 : -1.45); w.scale.setScalar(fly > 0.02 ? 1.2 : 0.62); });
      m.root.rotation.x = fly > 0.02 ? -0.9 : 0; m.head.rotation.y = a.look * 1.5; m.root.scale.setScalar(1.25);
    }
    m.root.position.set(a.x * S, y, a.y * S);
    m.root.rotation.y = a.yaw; m.root.rotation.order = 'YXZ';
    if (scale < 1) m.root.scale.setScalar(Math.max(0.01, scale));
    if (a.phase === 'in' && p >= 1) { a.phase = 'idle'; a.t = 0; }
    if (a.phase === 'out' && p >= 1) { drop(m); this.list.splice(this.list.indexOf(a), 1); }
  }

  /** Grey jays hop round camp when food lies about, and a pair of ravens circles a kill. */
  private camp(dt: number, dark: number) {
    const g = this.g, s = g.s;
    this.jayWait -= dt;
    if (this.jayWait <= 0) {
      this.jayWait = 2;
      const r = robbers(g), slot = Math.floor(s.minute / 30), key = `${r.jays}|${slot}|${r.camp?.x},${r.camp?.y}`;
      if (key !== this.jayKey) {
        this.jayKey = key;
        const spots = r.camp && r.jays ? jaySpots(r.camp, r.jays, slot, s.seed, (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y)) && !g.objIndex.get(g.idx(x, y))?.length && !s.structures.some((st) => st.x === x && st.y === y), s.structures.find((st) => st.type === 'rack' && st.built)) : [];
        spots.forEach((p, i) => {
          let b = this.jays[i];
          if (!b) { b = { m: beast('jay'), x: p.x + 6, y: p.y - 5, h: 7, tx: p.x, ty: p.y, fly: 1, yaw: 0, hop: 0, next: 1, gone: false }; this.jays.push(b); this.group.add(b.m.root); }
          b.tx = p.x; b.ty = p.y; b.fly = 1; b.gone = false;
        });
        for (let i = spots.length; i < this.jays.length; i++) { const b = this.jays[i]; b.gone = true; b.tx = b.x + 9; b.ty = b.y - 7; b.fly = 1; }
      }
      const want = r.ravens ? 2 : 0;
      while (this.ravens.length > want) drop(this.ravens.pop()!.m);
      while (this.ravens.length < want) { const m = beast('raven'); this.group.add(m.root); this.ravens.push({ m, r: 3.2 + this.ravens.length * 1.3, a: this.ravens.length * 2.4 }); }
    }
    for (const b of [...this.jays]) {
      // They go up when you come close.
      if (!b.gone && b.fly <= 0 && Math.hypot(s.x - b.x, s.y - b.y) < 1.1) { b.fly = 1; b.tx = b.x + (b.x - s.x) * 2.2; b.ty = b.y + (b.y - s.y) * 2.2; }
      if (b.fly > 0) {
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), v = Math.min(d, dt * 4.2);
        if (d > 0.01) { b.x += dx / d * v; b.y += dy / d * v; b.yaw = facing(dx, dy); }
        const ground = b.gone ? 9 : 0.09, h = Math.min(b.gone ? 9 : 2.2, ground + d * 0.5);
        b.h += (h - b.h) * Math.min(1, dt * 3);
        b.m.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(performance.now() / 34) * 0.8; w.scale.setScalar(1); });
        if (d < 0.05 && b.h < 0.2) { b.fly = 0; b.h = 0.09; }
        if (b.gone && d < 0.3) { drop(b.m); this.jays.splice(this.jays.indexOf(b), 1); continue; }
      } else {
        b.m.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * -1.2; w.scale.setScalar(0.45); });
        b.next -= dt; b.hop = Math.max(0, b.hop - dt * 4);
        if (b.next <= 0) { b.next = 0.6 + Math.random() * 2; b.hop = 1; b.yaw += (Math.random() - 0.5) * 2; }
      }
      b.m.root.position.set(b.x * S, this.at.floor(b.x, b.y) + b.h + Math.sin(b.hop * Math.PI) * 0.08, b.y * S); b.m.root.rotation.y = b.yaw;
    }
    const over = s.carcass ?? s.wolfKill;
    for (const r of this.ravens) if (over) {
      r.a += dt * 0.5;
      const x = over.x + 0.5 + Math.cos(r.a) * r.r, y = over.y + 0.5 + Math.sin(r.a) * r.r;
      r.m.root.position.set(x * S, this.at.floor(over.x + 0.5, over.y + 0.5) + 9 + r.r, y * S); r.m.root.rotation.y = facing(-Math.sin(r.a), Math.cos(r.a)); r.m.root.scale.setScalar(1.4);
      r.m.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (Math.sin(r.a * 3) > 0 ? Math.sin(r.a * 18) * 0.5 : 0.1); });
    }
    void dark;
  }

  /** The bear, a dark bulk and two points of eyeshine past the firelight, on the nights the 2D game shows it. */
  private shape(dt: number, dark: number, busy: boolean) {
    const g = this.g, s = g.s;
    if (this.bear) {
      const b = this.bear;
      b.t += dt;
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.from - BEAR_CLOSER * 2) b.flee = true;
      if ((b.flee || b.t > b.hold) && b.t < b.hold + 90) { b.t = Math.max(b.t, b.hold); const l = Math.hypot(b.x - s.x, b.y - s.y) || 1, v = dt * (b.flee ? 2.6 : 0.9); b.x += (b.x - s.x) / l * v; b.y += (b.y - s.y) / l * v; b.m.root.rotation.y = turnTo(b.m.root.rotation.y, facing(b.x - s.x, b.y - s.y), dt * 3); this.gait(b.m, b.t * 7, 0.45); }
      b.m.root.position.set(b.x * S, this.at.floor(b.x, b.y), b.y * S);
      if (b.t > b.hold + (b.flee ? 3 : 6)) { drop(b.m); this.bear = null; }
      return;
    }
    const night = nightOf(g.day, g.hour);
    if (dark < BEAR_DARK || busy || this.bearDone === night || s.exit || !bearDrawn(g)) return;
    const camp = s.structures.filter((st) => st.built && (st.type === 'campfire' || SHELTER_TYPES.includes(st.type)) && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) < BEAR_CAMP);
    if (!camp.length || !bearNight(s.seed, night)) return;
    if (this.bearFor !== night) { this.bearFor = night; this.bearWaited = 0; }
    this.bearWaited += dt;
    if (this.bearWaited < bearWait(s.seed, night)) return;
    this.bearDone = night;
    const f = camp.find((st) => st.type === 'campfire' && st.fuel > 0) ?? camp[0];
    const spot = bearSpot(g.world, f.x + 0.5, f.y + 0.5, 5.5, s.x, s.y, s.seed, night, { hasTree: (x, y) => !!this.at.tree(x, y), blocked: (x, y) => s.structures.some((st) => st.x === x && st.y === y) });
    if (!spot) return;
    const m = beast('bear'), x = spot.x + 0.5, y = spot.y + 0.5;
    m.root.rotation.y = facing(s.x - x, s.y - y); this.group.add(m.root);
    this.bear = { m, t: 0, hold: 2 + bearHold(s.seed, night), from: Math.hypot(x - s.x, y - s.y), x, y, flee: false };
    this.at.heard('huff', x, y, 0.8);
  }
  dispose() { for (const a of this.list) drop(a.m); for (const b of this.jays) drop(b.m); for (const r of this.ravens) drop(r.m); if (this.bear) drop(this.bear.m); }
}
function drop(m: Model) { m.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); m.root.removeFromParent(); }
