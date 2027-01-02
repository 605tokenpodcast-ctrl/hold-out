/** What is caught: a carcass dressed, skinned, butchered and dragged; snares set, checked and cleared; the beaver lodge. */
import * as THREE from 'three';
import { between, bump, down, hand, path, ramp, swell, tool, type Act, type Beat, type Clock, type Hands } from '../acts';
import type { Hold } from '../hold';
import { Build, clamp, loft, mix, type Ring, type Stuff } from '../kit';
import { bent } from '../things';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';
import { rising } from './wood';

type V = [number, number, number];

// ---- What's in the hands

/** A lump of flesh or gut, its colour never quite one. */
function lump(b: Build, m: Stuff, at: V, half: V, dark: string, light: string, seed: number, rough = 0.12, n = 12) {
  const g = new THREE.SphereGeometry(1, n, Math.round(n * 0.7)), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(dark), z = new THREE.Color(light), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), w = p.getZ(i), f = 1 + rough * (Math.sin(x * 4.1 + seed) * Math.sin(w * 3.7 + seed * 2) + 0.5 * Math.sin(y * 6 + x * 3 + seed));
    c.copy(a).lerp(z, clamp(0.42 + 0.3 * y + 0.35 * Math.sin(x * 5 + seed * 3) * Math.cos(w * 6 + y * 4))); col.set([c.r, c.g, c.b], i * 3); p.setXYZ(i, x * f * half[0] + at[0], y * f * half[1] + at[1], w * f * half[2] + at[2]);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); b.add(m, g);
}
/** Where on the camp's picture (gear.ts) the hair of the hide is, running along it; its scraped side; and raw meat, with its fat. */
const FUR = [0.645, 0.79, 0.565, 0.725], RAW = [0.86, 0.97, 0.59, 0.7], MEAT = [0.452, 0.548, 0.588, 0.684], PLAIN = new Map([[FUR, '#4a3422'], [RAW, '#8d6052'], [MEAT, '#4d1511']]);
/** A shape with one of those laid on it: `at` says where on it a corner comes (there and back again past 1), `tone` how light. Till the picture has come, it's plain. */
function clad(b: Build, S: Stuffs, g: THREE.BufferGeometry, on: number[], at: (x: number, y: number, z: number) => [number, number], tone: (x: number, y: number, z: number) => V = () => [1, 1, 1]) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3), wave = (v: number) => 1 - Math.abs(((v % 2) + 2) % 2 - 1), own = S.gear ? null : new THREE.Color(PLAIN.get(on)!);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [m, n] = at(x, y, z), t = tone(x, y, z); uv[i * 2] = mix(on[0], on[1], wave(m)); uv[i * 2 + 1] = mix(on[2], on[3], wave(n)); col.set(own ? [own.r * t[0], own.g * t[1], own.b * t[2]] : t, i * 3); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return b.add(S.gear ?? S.plain, g);
}
const across = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Rings along z, for `loft`: [z, half across, half through, x, y]. */
const rings = (R: number[][]): Ring[] => R.map(([z, w, d, x = 0, y = 0]) => ({ z, w, d, x, y, c: '#fff' }));
/** A length of gut or cord through `pts`. */
const coil = (n: number, f: (t: number) => V): V[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** A flap of hide, from where it still holds (0) to the edge you have it by (-z, a metre off: `size` is how long it is): hair on its back, wet and pale within, its edges ragged. */
const flap = (fur: V): Make => (S) => {
  const b = new Build(), wide = (v: number) => (0.62 - 0.4 * v ** 1.5) * (1 + 0.05 * Math.sin(v * 23) + 0.04 * Math.sin(v * 41 + 1));
  for (const k of [0, 1]) {
    const g = new THREE.PlaneGeometry(1, 1, 9, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const q = p.getX(i), v = 0.5 - p.getY(i), x = q * 1.36; p.setXYZ(i, (k ? -1 : 1) * x * wide(v), 0.17 * Math.sin(Math.PI * v) * (1 - 1.1 * x * x) - 0.4 * x * x * (1 - v) + 0.02 * Math.sin(x * 9 + v * 5) * v - (k ? 0.014 * (1 - 4 * q * q) : 0), -v * (1.03 + 0.03 * Math.sin(q * 19) * v)); }
    g.computeVertexNormals(); clad(b, S, g, k ? RAW : FUR, (x, _, z) => (k ? [x * 0.9 + 0.5, z * 0.8 + 0.9] : [z * 1.3 + 0.9, x * 1.7 + 0.5 + 0.06 * Math.sin(z * 9)]), (x, _, z) => { const l = 1 + 0.12 * Math.sin(x * 13 + z * 7); return k ? [0.8 * l, 0.86 * l, 1.32 * l] : [fur[0] * l, fur[1] * l, fur[2] * l]; });
  }
  return b;
};

/** A beaver's body, as `rings` has it; its fur (where on the picture, how dark); and a piece of its belly, from the angle `a` round it to `b` and the length of it there, `off` out from it: hide with its hair, or the fat that's under. */
const FAT = [[-0.4, 0.022, 0.02, 0, -0.012], [-0.37, 0.047, 0.043, 0, -0.012], [-0.3, 0.07, 0.066, 0, 0], [-0.21, 0.098, 0.082, 0, -0.004], [-0.04, 0.142, 0.108, 0, 0.002], [0.12, 0.146, 0.108, 0, -0.004], [0.23, 0.092, 0.07, 0, -0.016], [0.3, 0.042, 0.03, 0, -0.026]];
const furAt = (x: number, y: number, z: number): [number, number] => [z * 2.7 + 0.12 * Math.sin(x * 19 + y * 13), Math.atan2(y, x) / Math.PI * 2.7 + z * 0.8 + 0.1 * Math.sin(z * 17)], furTone = (x: number, y: number, z: number, k = 1): V => { const l = k * (0.36 + 0.07 * Math.sin(x * 31 + z * 23) * Math.cos(z * 41 + y * 17)) * (1 + 0.4 * ramp(0.02, 0.1, y)); return [l, l * 1.35, l * 1.95]; };
const TOP = [1.58, -0.215, 0.165], FOLD = [0.85, -0.185, 0.095], SIDE = [0.2, -0.14, 0.05], less = ([a, z, e]: number[]) => [mix(a, 0.9, 0.08), z * 0.92, e * 0.92];
function belly(b: Build, S: Stuffs, hair: boolean, [a, a0, a1]: number[], [e, e0, e1]: number[], off: number, from: V = [0, 0, 0]) {
  const g = new THREE.PlaneGeometry(1, 1, off < 0.003 ? 2 : 3, off < 0.003 ? 5 : 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = hair ? 0.5 + p.getY(i) : 0.5 - p.getY(i), n = a + (e - a) * t, z = mix(mix(a0, e0, t), mix(a1, e1, t), v), [w, d, , y] = path(z, FAT); p.setXYZ(i, (w + off) * Math.cos(n) + 0.004 * Math.sin(z * 60) * t, (d + off) * Math.sin(n) + y, z); }
  g.computeVertexNormals(); clad(b, S, g, hair ? FUR : RAW, hair ? furAt : (x, y, z) => [z * 3 + 0.5, y * 4 + x * 2], hair ? furTone : (x, y, z) => { const l = 1 + 0.12 * Math.sin(x * 37 + z * 29); return [0.86 * l, 0.92 * l, 1.45 * l]; }); g.translate(-from[0], -from[1], -from[2]); return b;
}
/** The two folds its hide comes back in, off the far side of it: each hinged along its own lower edge. */
const HINGE = [[0.092, 0.081], [0.137, 0.023]], fold = (k: number): Make => (S) => { const at: V = [HINGE[k][0], HINGE[k][1], 0], [e, f] = k ? [SIDE, FOLD] : [FOLD, TOP]; return belly(belly(new Build(), S, true, e, f, 0.006, at), S, false, e, f, 0.003, at); };

const WIRE = '#a98a4c';
export const props: Record<string, Make> = {
  // The paunch, taut and grey-green under a skin of fat and veins, with the gut hanging off it in loops, and the liver dark against it.
  'game-paunch': (S) => {
    const b = new Build(); lump(b, S.plain, [0, 0, 0], [0.165, 0.11, 0.135], '#231f17', '#5e5a44', 1, 0.16, 14); lump(b, S.plain, [0.13, -0.03, 0.06], [0.09, 0.055, 0.075], '#25090a', '#4c1512', 3, 0.12, 9); lump(b, S.plain, [-0.13, -0.02, 0.05], [0.075, 0.05, 0.065], '#3a1410', '#74392c', 5, 0.12, 9);
    bent(b, S.plain, coil(20, (t) => [Math.sin(t * 19) * 0.15, -0.045 - 0.05 * Math.cos(t * 23) - 0.02 * t, 0.075 + Math.cos(t * 14) * 0.085]), [0.014, 0.018, 0.013, 0.017, 0.012], '#7b463b', undefined, 40, 4);
    bent(b, S.plain, coil(12, (t) => [-0.14 + 0.28 * t, 0.075 + 0.04 * Math.sin(t * 9), 0.07 - 0.17 * Math.sin(t * 5 + 1)]), [0.011, 0.014, 0.011], '#8a5548', undefined, 18, 4);
    return b;
  },
  // A flap of hide as it comes up off the flesh: a deer's, and a moose's.
  'game-flap': flap([1.5, 1.95, 2.9]), 'game-flap-moose': flap([0.5, 0.66, 1.15]),
  // A hind quarter off a deer: the haunch, the shank, and the white of the joint. Along -z from the shank, where you have it.
  'game-quarter': (S) => {
    const b = new Build(); clad(b, S, loft(rings([[0.1, 0.02, 0.018], [0.05, 0.026, 0.024], [-0.02, 0.038, 0.034, 0, 0.002], [-0.13, 0.075, 0.058, 0, 0.01], [-0.27, 0.115, 0.08, 0.006, 0.012], [-0.4, 0.108, 0.074, 0.012, 0.006], [-0.47, 0.045, 0.036, 0.018]]), { sides: 14, steps: 3 }), MEAT, (x, y, z) => [z * 2.3 + 0.2, Math.atan2(y, x) / 2.2 + z], (x, y, z) => { const k = 1.05 + 0.25 * Math.sin(x * 40 + z * 23); return [k * 0.68, k * 0.42, k * 0.72]; });
    b.log(S.plain, [0, 0, 0.09], [0, 0, 0.165], 0.013, '#a8967c', 0.018, 8); lump(b, S.plain, [0, 0, 0.17], [0.021, 0.019, 0.013], '#8f8068', '#b8a88e', 4, 0.05, 8); lump(b, S.plain, [0.02, 0, -0.478], [0.03, 0.026, 0.02], '#8d7d68', '#c2b49c', 6, 0.05, 8); return b;
  },
  // A line under strain, from the hand (0) to what it's tied to (-z, a metre off); and its loose end, hanging from the hand (along -z).
  'game-line': (S) => { const b = new Build(); bent(b, S.plain, [[0, 0, 0], [0, -0.012, -0.5], [0, 0, -1]], [0.0085, 0.0085], '#8f7d5c', undefined, 10, 5); return b; },
  'game-tail': (S) => { const b = new Build(); bent(b, S.plain, [[0, 0, 0.02], [0.012, 0.03, -0.03], [0.02, 0.03, -0.14], [0.0, 0.015, -0.25], [0.03, 0.03, -0.33], [0.075, 0.02, -0.31]], [0.0085, 0.0085], '#8f7d5c', undefined, 16, 5); return b; },
  // Meat hacked off frozen: a dark slab, a rind of fat on it.
  'game-chunk': (S) => { const g = new THREE.SphereGeometry(1, 12, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.2 * Math.sin(x * 4 + z * 5) * Math.cos(y * 3 + z * 2); p.setXYZ(i, x * f * 0.055, Math.sign(y) * Math.abs(y) ** 0.6 * f * 0.03, z * f * 0.1 - 0.05); } g.computeVertexNormals(); return clad(new Build(), S, g, MEAT, (x, _, z) => [x * 8 + 0.6, z * 7 + 0.4], (_, y) => (y > 0.012 ? [1.9, 2.3, 4] : [0.8, 0.5, 0.85])); },
  // A peeled stake with a point on it, a forearm and a half long, held near the top (0) and going into the ground at -z.
  'game-stake': (S) => new Build().log(S.bark, [0, 0, 0.05], [0.004, 0, -0.3], 0.0135, 0xffffff, 0.0145, 8).log(S.bark, [0.004, 0, -0.3], [0, 0, -0.5], 0.0145, 0xffffff, 0.013, 8).log(S.wood, [0, 0, -0.5], [0, 0, -0.62], 0.0128, 0xffffff, 0.002, 8),
  // The snare's own wire: its tail from what it's tied to (0), the twist, and the loop, a hand across.
  'game-noose': (S) => { const b = new Build(); bent(b, S.plain, coil(26, (t) => { const a = Math.PI * 2 * t; return [0, Math.sin(a) * 0.098, -0.185 + Math.cos(a) * 0.105]; }), [0.0026, 0.0026], WIRE, undefined, 40, 5); bent(b, S.plain, [[0, 0, 0.01], [0.004, 0.002, -0.04], [0, 0, -0.082]], [0.0026, 0.0032], WIRE, undefined, 6, 5); return b; },
  // Wire or cord from one hand to the other or into the water, a metre of it (`size` is how long).
  'game-wire': (S) => new Build().log(S.plain, [0, 0, 0], [0, 0, -1], 0.006, WIRE, 0.006, 5),
  'game-cord': (S) => { const b = new Build(); for (const s of [0, Math.PI]) bent(b, S.plain, coil(24, (t) => [Math.cos(t * 44 + s) * 0.0055, Math.sin(t * 44 + s) * 0.0055, -t]), [0.0085, 0.0085], s ? '#7d6a48' : '#94805a', undefined, 48, 3); return b; },
  // Loose strands hanging from under the palm, still to be twisted; and the noose of it, that gets small as it's drawn.
  'game-strands': (S) => { const b = new Build(); for (let i = 0; i < 4; i++) bent(b, S.plain, coil(5, (t) => [(i - 1.5) * 0.012 * t + 0.008 * Math.sin(t * 6 + i), -0.05 * t * t, -0.2 * t - 0.02 * i * t]), [0.0036, 0.0028, 0.0016], i % 2 ? '#8d7a55' : '#a39069', undefined, 8, 4); return b; },
  'game-eye': (S) => { const b = new Build(); bent(b, S.plain, coil(24, (t) => { const a = Math.PI * 2 * t; return [Math.sin(a) * 0.055, 0, -0.066 + Math.cos(a) * 0.066]; }), [0.0036, 0.0036], '#8b774f', undefined, 32, 5); b.ball(S.plain, [0, 0, 0], [0.008, 0.007, 0.009], '#7a6743', [0, 0, 0], 7); return b; },
  // The pole the snare hung from, its lashings cut short (camp.ts has the one that stands there).
  'game-pole': (S) => new Build().log(S.bark, [0, 0, 0.47], [0.01, 0.012, 0], 0.021, 0xffffff, 0.02, 8).log(S.bark, [0.01, 0.012, 0], [0, 0, -0.47], 0.02, 0xffffff, 0.015, 8).ball(S.plain, [0, 0.002, 0.36], [0.027, 0.027, 0.016], '#8d7c5d', [0, 0, 0], 8).ball(S.plain, [0, 0.002, -0.36], [0.022, 0.022, 0.015], '#8d7c5d', [0, 0, 0], 8),
  // What's left of its wire, in a snarl; and a good one wound up neat, round the hand (its hole along z).
  'game-tangle': (S) => { const b = new Build(); bent(b, S.plain, coil(26, (t) => [Math.sin(t * 31) * 0.042 * (1 - 0.3 * t), Math.sin(t * 23 + 1) * 0.036, Math.cos(t * 37 + t * t * 9) * 0.045]), [0.0028, 0.0028], WIRE, undefined, 80, 4); return b; },
  'game-coil': (S) => { const b = new Build(); bent(b, S.plain, coil(36, (t) => { const a = t * Math.PI * 7.4, r = 0.062 + 0.006 * Math.sin(t * 19); return [Math.cos(a) * r, Math.sin(a) * r, (t - 0.5) * 0.024 + 0.003 * Math.sin(a * 1.7)]; }), [0.0027, 0.0027], WIRE, undefined, 90, 4); return b; },
  // A few red scraps, for the snare.
  'game-bait': (S) => new Build().ball(S.plain, [0, 0, 0], [0.014, 0.011, 0.016], '#6b1512', [0, 0.4, 0], 8).ball(S.plain, [0.021, -0.002, 0.008], [0.011, 0.009, 0.012], '#7e1d17', [0, 0, 0.3], 7).ball(S.plain, [-0.006, -0.001, 0.022], [0.012, 0.009, 0.01], '#5c100f', [0, 0, 0], 7),
  // For the beavers' run: a long peeled stake, the loop tied on it low down.
  'game-runstake': (S) => { const b = new Build().log(S.bark, [0, 0, 0.03], [0.006, 0, -0.45], 0.0135, 0xffffff, 0.0145, 8).log(S.bark, [0.006, 0, -0.45], [0, 0, -0.85], 0.0145, 0xffffff, 0.013, 8).log(S.wood, [0, 0, -0.85], [0, 0, -0.98], 0.0125, 0xffffff, 0.002, 8); bent(b, S.plain, coil(26, (t) => { const a = Math.PI * 2 * t; return [-0.11 + Math.cos(a) * 0.095, -0.012, -0.62 + Math.sin(a) * 0.1]; }), [0.0027, 0.0027], WIRE, undefined, 30, 4); for (const z of [-0.6, -0.61, -0.62, -0.4]) b.add(S.plain, new THREE.TorusGeometry(0.0155, 0.0027, 3, 9).translate(0.004, 0, z), WIRE); bent(b, S.plain, [[-0.012, -0.012, -0.61], [-0.02, -0.004, -0.5], [0.0, -0.014, -0.4]], [0.0027, 0.0027], WIRE, undefined, 8, 4); return b; },
  // A hare hung by its hind legs from the hand (0), its skin off: long pink thighs, the ribs, the small head (+z is down it).
  'game-hare': (S) => {
    const b = new Build(), pale = new THREE.Color('#b98a78'), put = (R: number[][], sides: number, steps = 2) => b.skin(S.plain, rings(R), { sides, steps, paint: (c, a, k) => c.set('#74332d').lerp(pale, clamp(0.3 + 0.28 * Math.sin(a * 2 + k * 5) + 0.16 * Math.sin(k * (sides > 9 ? 44 : 9)))) });
    for (const s of [-1, 1]) { b.skin(S.hide, rings([[-0.045, 0.011, 0.008, s * 0.014], [0.0, 0.009, 0.009, s * 0.014], [0.045, 0.009, 0.009, s * 0.014]]), { sides: 7, steps: 1, paint: (c) => c.set('#c9c3b8') }); put([[0.045, 0.008, 0.008, s * 0.014], [0.07, 0.01, 0.011, s * 0.016], [0.11, 0.018, 0.02, s * 0.021, 0.004], [0.165, 0.018, 0.026, s * 0.02, 0.004]], 8); put([[0.31, 0.012, 0.012, s * 0.026, -0.008], [0.36, 0.008, 0.008, s * 0.034, -0.02], [0.42, 0.005, 0.005, s * 0.037, -0.024]], 6); }
    put([[0.14, 0.018, 0.014], [0.18, 0.036, 0.032, 0, 0.004], [0.25, 0.028, 0.029, 0, 0.004], [0.32, 0.034, 0.037, 0, 0.002], [0.37, 0.019, 0.021], [0.41, 0.021, 0.025, 0, 0.004], [0.455, 0.01, 0.012, 0, 0.008]], 10); return b;
  },
  // And its skin, all in one, as it's drawn down off it: fur out, as white as the snow, with black tips to its ears.
  'game-sock': (S) => {
    const b = new Build(), put = (R: number[][], sides: number, k = 1) => clad(b, S, loft(rings(R), { sides, steps: 2 }), RAW, (x, y, z) => [z * 2.4 + 0.1, Math.atan2(y + 0.001, x) / Math.PI * 1.6 + z * 0.5], (x, y, z) => { const l = k * (0.92 + 0.14 * Math.sin(x * 160 + z * 30) * Math.sin(y * 130 + z * 45)) * (z > 0.525 ? 0.12 : z < 0.045 ? 0.55 : 1); return [1.42 * l, (z < 0.045 ? 1.5 : 2.12) * l, (z < 0.045 ? 1.9 : 3.3) * l]; });
    put([[0.03, 0.027, 0.017], [0.05, 0.034, 0.024], [0.11, 0.046, 0.038, 0, 0.004], [0.18, 0.052, 0.047, 0, 0.004], [0.26, 0.044, 0.044, 0, 0.004], [0.33, 0.047, 0.051, 0, 0.002], [0.38, 0.031, 0.033], [0.42, 0.032, 0.037, 0, 0.004], [0.475, 0.012, 0.014, 0, 0.012]], 14);
    for (const s of [-1, 1]) { put([[0.425, 0.009, 0.008, s * 0.014, -0.022], [0.46, 0.019, 0.007, s * 0.022, -0.038], [0.505, 0.017, 0.006, s * 0.03, -0.044], [0.55, 0.003, 0.003, s * 0.034, -0.045]], 7, 0.8); put([[0.31, 0.013, 0.013, s * 0.03, -0.026], [0.41, 0.01, 0.009, s * 0.038, -0.044], [0.44, 0.005, 0.005, s * 0.038, -0.046]], 7, 1.1); }
    b.ball(S.hide, [0, -0.032, 0.09], [0.016, 0.015, 0.02], '#d8d4cc', [0, 0, 0], 8); return b;
  },
  // A beaver on its back (belly to +y, head to -z): fat as a sack, its small paws up, and the flat black tail. The far half of its belly is bare: the folds of its hide lie over that.
  'game-beaver': (S) => {
    const b = new Build(), put = (R: number[][], sides: number, k = 1) => clad(b, S, loft(rings(R), { sides, steps: sides > 6 ? 2 : 1 }), FUR, furAt, (x, y, z) => furTone(x, y, z, k));
    put(FAT, 10); belly(b, S, false, less(TOP), less(FOLD), 0.002); belly(b, S, false, less(FOLD), less(SIDE), 0.002);
    for (const s of [-1, 1]) { put([[-0.17, 0.03, 0.03, s * 0.085, 0.05], [-0.205, 0.026, 0.024, s * 0.082, 0.078], [-0.24, 0.018, 0.015, s * 0.064, 0.09]].reverse(), 6, 0.85); put([[0.05, 0.045, 0.04, s * 0.115, 0.03], [0.13, 0.06, 0.052, s * 0.118, 0.04], [0.2, 0.042, 0.036, s * 0.128, 0.058], [0.24, 0.022, 0.018, s * 0.136, 0.074]], 6, 0.9); b.ball(S.plain, [s * 0.058, 0.09, -0.258], [0.014, 0.01, 0.022], '#1a1411', [0.1, s * -0.4, 0], 6).ball(S.plain, [s * 0.142, 0.086, 0.272], [0.031, 0.011, 0.05], '#1d1815', [-0.35, s * 0.2, 0], 6).ball(S.hide, [s * 0.056, -0.03, -0.325], [0.012, 0.012, 0.009], '#1d140e', [0, 0, 0], 5); }
    const t = loft(rings([[0.28, 0.036, 0.024, 0, -0.03], [0.34, 0.058, 0.013, 0, -0.045], [0.44, 0.068, 0.009, 0, -0.06], [0.53, 0.05, 0.007, 0, -0.07], [0.565, 0.018, 0.005, 0, -0.072]]), { sides: 6, steps: 1, square: 3, paint: (c, a, k) => c.set('#1b1613').multiplyScalar(0.8 + 0.4 * Math.abs(Math.sin(k * 34) * Math.sin(a * 6))) }); b.add(S.plain, t);
    b.ball(S.plain, [0, -0.004, -0.415], [0.018, 0.013, 0.011], '#0e0a08', [0, 0, 0], 6).box(S.plain, [0, 0.014, -0.408], [0.013, 0.012, 0.005], '#8a4f1e'); return b;
  },
  'game-fold': fold(0), 'game-fold-low': fold(1),
  // A flake off a stone, sharp all along one side, for when there's no knife.
  'game-flake': (S) => { const b = new Build(), g = new THREE.OctahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.012 * (p.getY(i) < 0 ? 0.35 : 1), p.getY(i) * 0.032, p.getZ(i) * 0.055 - 0.045); g.computeVertexNormals(); b.add(S.plain, g, '#4d4a41'); return b; },
};

// ---- What you cut with

/** A knife by its handle; a hatchet or an axe close up under the head; or a flake of stone. */
type Blade = 'knife' | 'hatchet' | 'axe' | 'flake';
const NEAR = { knife: 0, hatchet: -0.23, axe: -0.5, flake: 0 }, unit = ([x, y, z]: V): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** Which you'd cut with, of what you carry (the rules choose alike: src/sim/carcass.ts). */
const blade = (j: Job): Blade => (j.has('knife') || j.has('multitool') ? 'knife' : j.has('hatchet') ? 'hatchet' : j.has('axe') ? 'axe' : 'flake');
/** It in the right hand: where the fist is, the way the point looks, and the way the edge does. Call it after `hand`: `on` (0..1) is how far it's taken up from, or put by for, whatever that hand does without it; `up` how far the hand has slid up to the head of an axe, once it's out. */
function cutting(h: Hold, x: Hands, what: Blade, to: V, dir: V, edge: V, k = 1, on = 1, up = 1) {
  if (on <= 0) return; const d = unit(dir), at = between([h.rx, h.ry, h.rz], between([0.24, h.py + 0.02, h.pz - 0.32], to, ramp(0.35, 1, k)), on), n = NEAR[what] * up; // (it comes to the work with you, not before you)
  if (what !== 'flake' && on > 0.5) { tool(h, x, what, [at[0] + d[0] * n, at[1] + d[1] * n, at[2] + d[2] * n], d, edge, [NaN, n]); return; }
  hand(h, 'R', at, between(unit([h.ru, h.rv, h.rw]), d, on), Math.max(k * on, h.gR), h.hR * (1 - on), h.wR * (1 - on));
  if (what === 'flake') x.props.push({ what: 'game-flake', hand: 'R', at: [0, 0, -0.02], size: Math.max(0.01, Math.min(ramp(0.25, 0.6, k), ramp(0.3, 0.8, on))) });
}

/** Where the shoulders come to be, as people.ts bends the back: each bone's own place on the one under it, turned with that. */
const SPINE = [0, 0.1, 0], CHEST = [0, 0.15, 0.01], ARM = 0.533;
const turned = (v: readonly number[], lean: number, yaw: number, roll: number, to: V) => {
  const a = v[0] * Math.cos(roll) - v[1] * Math.sin(roll), b = v[0] * Math.sin(roll) + v[1] * Math.cos(roll), y = b * Math.cos(lean) + v[2] * Math.sin(lean), z = v[2] * Math.cos(lean) - b * Math.sin(lean); to[0] += a * Math.cos(yaw) + z * Math.sin(yaw); to[1] += y; to[2] += z * Math.cos(yaw) - a * Math.sin(yaw);
};
/** How far each hand would fall short of what it's at (the worse of them, metres), were the back bent as it is here. */
function short(h: Hold, x: Hands) {
  let worst = 0;
  for (const s of [-1, 1]) {
    const on = !!x.tool && !Number.isNaN(x.held[s < 0 ? 0 : 1]), k = on ? 1 : s < 0 ? h.gL : h.gR * (1 - clamp(h.off * 9) * clamp((1 - h.off) * 9)); if (k < 0.2) continue;
    const S: V = [h.px, h.py, h.pz], a = unit(on ? [h.tu, h.tv, h.tw] : s < 0 ? [h.lu, h.lv, h.lw] : [h.ru, h.rv, h.rw]), n = on ? x.held[s < 0 ? 0 : 1] : 0, G: V = on ? [h.tx - a[0] * n, h.ty - a[1] * n, h.tz - a[2] * n] : s < 0 ? [h.lx, h.ly, h.lz] : [h.rx, h.ry, h.rz];
    turned(SPINE, h.ppitch + h.lean * 0.3, h.pyaw, h.proll, S); turned(CHEST, h.lean * 0.62, mix(h.pyaw, h.twist, 0.5), h.roll * 0.5, S); turned([0.182 * s, 0.205, 0.002], h.lean, h.twist, h.roll, S);
    // The wrist is behind the fist, square to what it holds.
    const d = [G[0] - S[0], G[1] - S[1], G[2] - S[2]], m = d[0] * a[0] + d[1] * a[1] + d[2] * a[2], q = Math.hypot(d[0] - a[0] * m, d[1] - a[1] * m, d[2] - a[2] * m); worst = Math.max(worst, Math.hypot(m, Math.max(0, q - 0.088), 0.03) - ARM - 0.7 * (1 - ramp(0.2, 1, k)));
  }
  return worst;
}
/** Nobody works at arm's length and a bit: the back goes down, and the hips forward, by as much as brings the hands to what they're at. */
function reaching(h: Hold, x: Hands, c: Clock) {
  const { lean, pz, py, nod } = h, w = (c.over ? 1 - ramp(0.4, 0.8, c.over) : ramp(0.45, 1, c.go)) * clamp((1.9 - lean) * 2), bend = (m: number) => { h.lean = lean + 0.8 * m; h.pz = pz - 0.16 * m; h.py = py - 0.05 * m * ramp(0.43, 0.6, py); h.nod = nod - 0.25 * m; }; if (!w || short(h, x) <= 0) return;
  let a = 0, b = 1; bend(1); if (short(h, x) > 0) a = 1; else for (let i = 0; i < 10; i++) { const m = (a + b) / 2; bend(m); if (short(h, x) > 0) a = m; else b = m; }
  bend(b * w);
}

/** The pack off your back, or on it again (`off` 1 to 0): your right side goes down after it as it's lowered, and comes up under it. */
function unload(h: Hold, off: number) { const m = Math.sin(Math.PI * clamp(off) ** 1.7) * ramp(0.25, 0.7, h.py); h.off = off; h.lean += 0.36 * m; h.roll -= 0.26 * m; h.twist -= 0.25 * m; h.px += 0.03 * m; }

/** The two ways of lying dead: how high its flank is, and how far off its middle is from your feet as you kneel to it. */
interface Bulk { top: number; off: number }
const DEER: Bulk = { top: 0.31, off: 0.7 }, MOOSE: Bulk = { top: 0.54, off: 0.98 };

/**
 * Opening it up. On both knees against its flank, a hand lifting the skin ahead of the blade so that the point stays off the gut, and one long cut drawn along it in three pulls;
 * the knife put by, both arms in to the elbow, feeling round behind it all; and the whole of it heaved up over the edge and rolled off to the right, where the heap of it will lie (guts.ts).
 */
const dress = (B: Bulk, what: Blade, big: boolean): Act => ({
  into: 640, beat: big ? 2900 : 2350, out: 1000, least: 1, most: 1, spot: [0, B.top, -B.off], low: 'knees',
  start: [{ at: 0.55, what: 'shift', k: 0.7 }, { at: 0.9, what: 'grab', k: 0.4 }],
  beats: [{ at: 0.03, what: 'pull', k: 0.5 }, { at: 0.15, what: 'pull', k: 0.6 }, { at: 0.27, what: 'pull', k: 0.6 }, { at: 0.47, what: 'reach', k: 0.7 }, { at: 0.58, what: 'grab', k: 0.8 }, { at: 0.7, what: 'free', k: 1 }, { at: 0.94, what: 'place', k: 0.9 }],
  end: [{ at: 0.2, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, t = B.top, o = -B.off, w = B.off - 0.7, low = t < 0.4 ? 0 : -0.2, cut = path(u, [[0, 0], [0.02, 0], [0.11, 0.34], [0.14, 0.36], [0.23, 0.68], [0.26, 0.7], [0.36, 1]])[0];
    const inn = ramp(0.44, 0.54, u) * (1 - ramp(0.68, 0.76, u)), up = ramp(0.67, 0.8, u), by = ramp(0.82, 0.96, u), feel = swell(0.5, 0.54, 0.63, 0.67, u), stir = feel * Math.sin(c.t * 15);
    down(h, 'knees', c.go, { lean: mix(0.92 + 0.2 * inn, 0.6, up) + by * 0.22, nod: 0.3, pz: 0.1 + 0.05 * up - 0.04 * inn, py: 0.44 + 0.05 * up - 0.03 * by });
    h.px += (mix(0.05, -0.05, cut) * (1 - by) + by * 0.1) * c.go; h.twist = c.go * (mix(-0.1, 0.12, cut) * (1 - inn) * (1 - by) - 0.55 * by) + stir * 0.05; h.roll = c.go * (-0.1 * by - 0.06 * swell(0.67, 0.73, 0.76, 0.83, u)); h.turn = c.go * (mix(-0.06, 0.1, cut) * (1 - inn) * (1 - by) - 0.3 * by - 0.35 * feel);
    const kx = mix(0.17, -0.17, cut) * (t > 0.4 ? 1.3 : 1), lead = 1 - ramp(0.36, 0.45, u);
    const [lx, ly, lz] = path(u, [[0, -0.1, 0.1, 0.12], [0.45, -0.1, 0.1, 0.12], [0.54, -0.11, -0.14, 0.03], [0.67, -0.1, -0.12, 0.04], [0.75, -0.13, 0.06, 0.12], [0.82, -0.12, 0.12, 0.24], [0.96, 0.32, low - 0.12, 0.28 + w], [1, 0.36, low - 0.09, 0.3 + w]]);
    hand(h, 'L', [mix(lx, kx - 0.11, lead) + stir * 0.02, t + ly * (1 - lead) + 0.07 * lead, o + lz * (1 - lead) + 0.1 * lead], [mix(0.4, 1, lead), mix(1, 0.15, lead), -0.35], ramp(0.35, 0.95, c.go), 0.35, 0.25);
    const [rx, ry, rz] = path(u, [[0.38, 0.12, 0.1, 0.16], [0.46, 0.12, 0.1, 0.12], [0.55, 0.11, -0.16, -0.01], [0.67, 0.1, -0.14, 0.01], [0.75, 0.12, 0.05, 0.1], [0.82, 0.16, 0.11, 0.24], [0.96, 0.61, low - 0.14, 0.38 + w], [1, 0.66, low - 0.12, 0.4 + w]]);
    hand(h, 'R', [rx, t + ry - stir * 0.02, o + rz], [-0.4, 1, -0.35], c.go, 0.35, 0.25); cutting(h, x, what, [kx + 0.05, t + 0.065, o + 0.14], [-0.72, -0.42, -0.45], [-0.5, 0.75, 0.1], c.go, 1 - ramp(0.33, 0.41, u));
    if (u > 0.64 && !c.over) x.props.push({ what: 'game-paunch', at: [(lx + rx) / 2, t + (ly + ry) / 2 - 0.03, o + (lz + rz) / 2 - 0.03], dir: [-Math.sin(by * 1.2), 0, -1], up: [0.2 + by, 1, 0.1], size: (big ? 1.4 : 1) * ramp(0.58, 0.7, u) });
  },
});

/**
 * Taking the hide off. On one knee, the edge of it lifted taut in the left hand and the blade run under it in short curved strokes, each time a little further back; then the knife is put by and the
 * fist driven in between hide and flesh; and last both hands get hold and you haul back off your knee until the rest tears loose.
 */
const skin = (B: Bulk, what: Blade, big: boolean): Act => ({
  into: 620, beat: big ? 2900 : 2350, out: 1100, least: 1, most: 1, spot: [0, B.top, -B.off], low: 'knee',
  start: [{ at: 0.5, what: 'shift', k: 0.7 }, { at: 0.9, what: 'grab', k: 0.5 }],
  beats: [{ at: 0.06, what: 'pull', k: 0.4 }, { at: 0.2, what: 'pull', k: 0.45 }, { at: 0.35, what: 'pull', k: 0.45 }, { at: 0.63, what: 'strike', k: 0.5 }, { at: 0.75, what: 'strike', k: 0.6 }, { at: 0.86, what: 'grab', k: 0.6 }, { at: 0.95, what: 'free', k: 1 }],
  end: [{ at: 0.35, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, t = B.top, o = -B.off, far = path(u, [[0, 0.08], [0.06, 0.1], [0.14, 0.26], [0.2, 0.28], [0.29, 0.44], [0.35, 0.46], [0.45, 0.62], [0.58, 0.64], [0.645, 0.74], [0.7, 0.76], [0.765, 0.86], [0.85, 0.88], [0.98, 1], [1, 1]])[0], tear = ramp(0.83, 0.97, u) * (1 - ramp(0, 0.5, c.over)), punch = bump(0.645, 0.035, u) + bump(0.765, 0.035, u);
    const work = Math.sin(clamp(u / 0.45) * Math.PI * 6 - 0.8) * swell(0, 0.05, 0.42, 0.48, u);
    down(h, 'knee', c.go, { lean: mix(0.86 + 0.1 * punch, 0.12, tear), nod: mix(0.34, 0.3, tear), py: mix(0.525, 0.6, tear), pz: mix(0.02, 0.2, tear) });
    h.twist = c.go * (0.06 - work * 0.07 + 0.22 * punch - 0.08 * tear); h.roll = c.go * (0.05 - 0.05 * punch); h.turn = -0.08 * c.go; h.px -= 0.02 * c.go;
    const root: V = [0.01, t - 0.05, o + mix(0.14, -0.15, far)], away = ramp(0, 0.45, c.over), stow = ramp(0.4, 0.85, c.over);
    // The edge of the hide: up and over its back as it comes away, then hauled up to you; and once it's off, down and round behind you.
    let L: V = between([-0.1, t + 0.09, o + 0.16], [-0.13, t + 0.27, o + 0.02], far); L[1] += 0.02 * work; L = between(L, [-0.13, 0.84 + t * 0.2, o + 0.33], tear); L = between(L, [0.1, 0.62, o + 0.36], away * (1 - stow)); L = between(L, [0.2, h.py - 0.08, h.pz - 0.2], stow);
    let R: V = [0.13, L[1] - 0.01, L[2] + 0.01]; R = between(R, [0.32, h.py - 0.05, h.pz + 0.04], stow); const taken = c.over ? 1 : ramp(0.72, 1, c.go); L = between([root[0] - 0.06, root[1] + 0.1, root[2] + 0.06], L, taken);
    hand(h, 'L', L, [0.9, 0.35, -0.2], ramp(0.3, 0.95, c.go) * (1 - ramp(0.8, 1, c.over)), 0.1, 0.2);
    const [kx, ky, kz] = path(u, [[0, 0.17, 0.08, 0.16], [0.05, 0.17, 0.05, 0.14], [0.14, -0.05, 0.05, 0.12], [0.2, 0.15, 0.09, 0.12], [0.29, -0.06, 0.05, 0.07], [0.35, 0.16, 0.09, 0.08], [0.45, -0.04, 0.05, 0.02], [0.5, 0.05, 0.1, 0.08]]);
    const [fx, fy, fz] = path(u, [[0.5, 0.16, 0.2, 0.2], [0.59, 0.13, 0.17, 0.2], [0.645, 0.05, 0.03, -0.02], [0.7, 0.13, 0.15, 0.17], [0.765, 0.02, 0.03, -0.07], [0.82, 0.1, 0.12, 0.06]]);
    hand(h, 'R', between([fx, t + fy, o + fz], R, ramp(0.79, 0.86, u)), [-0.7, 0.7, -0.3], c.over ? 1 - ramp(0.8, 1, c.over) : c.go, 0.1, 0.2);
    cutting(h, x, what, [kx + 0.02, t + ky, o + kz + 0.02], [-0.62 - work * 0.3, -0.3, -0.75], [-0.75, 0.3, 0.5], c.go, 1 - ramp(0.43, 0.51, u));
    const foot = between(root, [0.02, L[1] - 0.4, L[2] - 0.08], away), d: V = [mix(L[0], R[0], 0.5 * (c.over ? 1 : ramp(0.8, 0.9, u))) - foot[0], L[1] - foot[1], L[2] - foot[2]];
    if (c.go > 0.68 && c.over < 0.82) x.props.push({ what: big ? 'game-flap-moose' : 'game-flap', at: foot, dir: d, up: [0, 0.35, -1], size: Math.hypot(...d) * (1.07 - 0.6 * stow) * (c.over ? 1 : ramp(0.66, 0.86, c.go)) });
  },
});

/**
 * Packing out the meat: the pack's off beside you with its mouth open. The knife goes round the joint, twice, with the other hand turning it to open the cut; then both hands
 * under the quarter, and up with it from the knee, round, and down into the pack, and a shove to settle it. With a toboggan it's heaved round onto that instead, behind you to the left.
 */
const haul = (B: Bulk, what: Blade, big: boolean, sled: boolean): Act => ({
  into: 950, beat: big ? 2550 : 2300, out: 1000, least: 1, most: 1, spot: [0, B.top, -B.off], low: 'knee',
  start: [{ at: 0.12, what: 'grab', k: 0.7, say: 'buckle' }, { at: 0.45, what: 'shift', k: 0.7 }, { at: 0.6, what: 'place', k: 0.9, say: 'pack' }].slice(sled ? 1 : 0, sled ? 2 : 3) as Beat[],
  beats: [{ at: 0.04, what: 'pull', k: 0.5 }, { at: 0.2, what: 'pull', k: 0.6 }, { at: 0.35, what: 'strike', k: 0.35 }, { at: 0.5, what: 'grab', k: 0.7 }, { at: 0.58, what: 'free', k: 0.9 }, sled ? { at: 0.86, what: 'place', k: 0.6, say: 'logdrop' } : { at: 0.84, what: 'place', k: 1, say: 'rummage' }],
  end: [{ at: 0.4, what: 'shift', k: 0.6 }, ...(sled ? [] : [{ at: 0.3, what: 'grab', k: 0.6, say: 'pack' }, { at: 0.87, what: 'place', k: 0.8, say: 'pack' }, { at: 0.95, what: 'place', k: 0.6, say: 'buckle' }] as Beat[])],
  pose(h, c, x) {
    const u = c.u, t = B.top, o = -B.off, s = sled ? -1 : 1, twistoff = Math.sin(clamp(u / 0.38) * Math.PI * 2) * swell(0, 0.08, 0.34, 0.4, u), lift = swell(0.52, 0.66, 0.8, 0.9, u), round = ramp(0.62, 0.82, u) * (1 - ramp(0.1, 0.7, c.over)), rip = bump(0.56, 0.035, u);
    down(h, 'knee', c.go, { lean: mix(0.86, 0.34, ramp(0.55, 0.72, u)) + 0.3 * ramp(0.8, 0.94, u), nod: 0.32, py: 0.525 + 0.1 * lift, pz: mix(0.03, 0.12, lift) });
    h.twist = c.go * (-0.05 + 0.08 * twistoff) - s * 0.95 * round; h.pyaw = -s * 0.3 * round; h.turn = -s * 0.5 * round; h.roll = c.go * 0.04 - s * 0.16 * round * ramp(0.76, 0.9, u) - rip * 0.05; h.px += s * 0.05 * round; h.lean += rip * 0.06; if (!sled) unload(h, c.over ? 1 - ramp(0.2, 1, c.over) : ramp(0, 0.6, c.go));
    // Where the shank is had by the right hand, and the haunch by the left.
    const Q = big ? 1.3 : 1, end: V = sled ? [-0.38, 0.3, -0.2] : [0.58, 0.95, 0.2], fall = ramp(0.84, 0.95, u) * (sled ? 0.09 : 0.3);
    const R = path(u, [[0.42, 0.16, t + 0.12, o + 0.2], [0.52, 0.13, t - 0.02, o + 0.12], [0.58, 0.14, t + 0.1, o + 0.16], [0.7, 0.17, 0.78, -0.4], [0.83, end[0], end[1], end[2]], [1, end[0], end[1], end[2]]]) as V; R[1] -= fall;
    const L = path(u, [[0.42, -0.14, t + 0.08, o + 0.12], [0.52, -0.14, t - 0.04, o + 0.06], [0.58, -0.13, t + 0.05, o + 0.1], [0.7, -0.1, 0.6, -0.5], [0.83, sled ? -0.6 : 0.44, sled ? 0.24 : 0.72, sled ? -0.22 : 0.02], [0.88, sled ? -0.62 : 0.46, sled ? 0.18 : 0.74, sled ? -0.21 : 0.02], [1, sled ? -0.62 : 0.5, sled ? 0.17 : 0.72, sled ? -0.21 : 0.06]]) as V;
    const hold = ramp(0.38, 0.5, u), LL = between([-0.13 - 0.03 * twistoff, t + 0.07 + 0.03 * twistoff, o + 0.1], L, hold), k = 1 - ramp(0.1, 0.6, c.over);
    hand(h, 'L', LL, between([0.7, 0.5, -0.5], sled ? [0.2, 0.3, -1] : [0.5, 0.75, -0.4], hold), ramp(0.4, 0.95, c.go) * k, 0.4, 0.25);
    const lay = !sled && !c.over ? ramp(0.5, 0.62, c.go) : 1; hand(h, 'R', !sled && !c.over && c.go < 1 ? [0.3, 0.7, -0.05] : R, !sled && !c.over && c.go < 1 ? [-0.4, 0.2, -0.9] : sled ? [-0.6, 0.2, -0.6] : [-0.4, 0.6, -0.5], c.over ? k : ramp(0.1, 0.4, c.go), 0.25, 0.3);
    const [kx, ky, kz, a] = path(u, [[0, 0.16, 0.1, 0.14, 0], [0.04, 0.15, 0.06, 0.12, 0], [0.16, -0.02, 0.04, 0.03, 0.8], [0.2, 0.0, 0.09, 0.1, 0.4], [0.33, 0.15, 0.04, 0.06, -0.5], [0.39, 0.16, 0.08, 0.12, -0.3]]); cutting(h, x, what, [kx, t + ky, o + kz], [-Math.sin(0.5 + a), -0.42, -Math.cos(0.5 + a)], [0, -1, 0.1], c.go, lay * (1 - ramp(0.35, 0.43, u)), ramp(0.82, 1, c.go));
    // (`dir` is from the shank to the haunch: over it as it's lifted, and haunch first down into the pack.)
    if (u > 0.5 && !c.over) { const dive = sled ? 0 : ramp(0.76, 0.85, u), dir: V = between(unit([L[0] - R[0], L[1] - R[1] - 0.03, L[2] - R[2]]), [0.05, -1, 0.05], dive); x.props.push({ what: 'game-quarter', at: [R[0], R[1] - 0.02 - 0.08 * ramp(0.86, 0.95, u) * dive, R[2]], dir, up: [0, 1, 0.2], size: Q * (0.01 + ramp(0.5, 0.58, u) - (big ? 0.36 : 0.1) * ramp(0.78, 0.92, u) * dive) }); }
  },
});

/**
 * Dragging what's left of it clear: a line round it, taken up low in both hands; then you sit back against it with your arms straight and your heels in, and heave: three times, or four,
 * and after each a step back to where the line comes tight again.
 */
const drag = (B: Bulk): Act => {
  const o = -B.off - 0.36;
  return {
    into: 700, beat: B.top > 0.4 ? 900 : 760, out: 700, least: 3, most: 4, spot: [0, B.top, o],
    start: [{ at: 0.55, what: 'reach', k: 0.6, say: 'rope' }, { at: 0.9, what: 'grab', k: 0.9, say: 'rope' }], beats: [{ at: 0.2, what: 'pull', k: 1 }, { at: 0.86, what: 'shift', k: 0.5 }], end: [{ at: 0.18, what: 'free', k: 0.5, say: 'rope' }],
    pose(h, c, x) {
      const u = c.u, v = c.vary(1), heave = swell(0.08, 0.42, 0.66, 1, u) * (1 + 0.12 * v), back = (c.n + ramp(0.55, 1, u)) * 0.085 * c.go, up = ramp(0, 0.42, c.n + u), low = c.go * (1 - up), strain = Math.sin(c.t * 38) * 0.004 * heave;
      const lean = mix(0.62, -0.34, heave), sit = mix(0.87, 0.77, heave);
      h.py = mix(0.962, mix(sit, 0.74, low), c.go); h.pz = back + c.go * mix(0.1 + 0.27 * heave, 0.1, low); h.lean = mix(0.03, mix(lean, 1.18, low), c.go); h.ppitch = c.go * mix(0.1 - 0.35 * heave, 0.3, low); h.nod = c.go * mix(0.12 + 0.2 * heave, 0.1, low); h.roll = c.go * 0.05 * v; h.twist = c.go * (0.1 - 0.12 * heave + 0.04 * v); h.tilt = 0.08 * heave * v;
      // One foot well before the other, its heel dug in; they go back by turns.
      const n = c.n + ramp(0.62, 0.72, u), m = c.n + ramp(0.82, 0.92, u); h.fxL = -0.15; h.fxR = 0.17; h.fzL = (n * 0.085 - 0.24) * c.go; h.fzR = (m * 0.085 + 0.06) * c.go; h.fpL = -0.22 * heave * c.go; h.faL += 0.08 * c.go; h.faR += 0.28 * c.go; h.kL = 0.18; h.kR = 0.24;
      // The line from the near hand to the far one, and on down to the carcass.
      const to: V = [0, B.top - 0.08, o], R = between([0.05, mix(0.84, 0.97, heave) + strain, back + mix(-0.33, 0.13, heave)], [0.09, B.top + 0.14, -0.55], 1 - up), d = unit([to[0] - R[0], to[1] - R[1], to[2] - R[2]]), a = mix(0.13, 0.21, up), L: V = [R[0] + d[0] * a - 0.01, R[1] + d[1] * a, R[2] + d[2] * a], k = c.over ? 1 - ramp(0.05, 0.4, c.over) : ramp(0.25, 0.97, c.go);
      hand(h, 'R', R, d, k, 0, 0.35); hand(h, 'L', L, d, k, 0, 0.3);
      // (Let go of, it drops into the snow or the grass: what it was tied to has come away from there.)
      const f = c.over ? Math.max(0, 1 - 7 * c.over * c.over) : 1, e: V = [to[0], mix(-0.03, to[1], f), to[2]], g: V = [R[0], mix(-0.03, R[1], f), R[2]], way: V = [e[0] - g[0], e[1] - g[1], e[2] - g[2]];
      if (c.go > 0.94 && !c.over || c.over > 0 && c.over < 0.4) x.props.push({ what: 'game-line', at: g, dir: way, size: Math.hypot(...way) }, { what: 'game-tail', at: [g[0] + 0.01, g[1], g[2] + 0.04], dir: [0.1 * v, -f, 0.12 - 0.25 * heave + 0.6 * (1 - f)], up: [0, 0, 1] });
    },
  };
};

/**
 * At the wolves' kill, on your haunches and ready to be gone: a few quick strokes of the blade at the frozen meat with the other hand wrenching at it, and then dead still, looking back over a
 * shoulder, one side and then the other. What comes off goes round behind you into the pack, and you back up off it.
 */
const wolfkill = (what: Blade): Act => ({
  into: 520, beat: 860, out: 1000, least: 3, most: 3, spot: [0, 0.46, -0.25], low: 'squat', // (close in: they've eaten it hollow, and what's left begins further off than its middle's allowed for)
  start: [{ at: 0.4, what: 'shift', k: 0.3 }, { at: 0.95, what: 'grab', k: 0.4 }],
  beats: what === 'knife' || what === 'flake' ? [{ at: 0.05, what: 'pull', k: 0.8, say: 'scrape' }, { at: 0.3, what: 'pull', k: 0.7, say: 'scrape' }, { at: 0.46, what: 'free', k: 0.3, say: 'twig' }] : [{ at: 0.12, what: 'swing', k: 0.6, say: 'swish' }, { at: 0.18, what: 'strike', k: 0.9, say: 'chopboard' }, { at: 0.4, what: 'strike', k: 1, say: 'chopboard' }],
  end: [{ at: 0.06, what: 'free', k: 0.6, say: 'snap' }, { at: 0.3, what: 'shift', k: 0.5 }, { at: 0.55, what: 'place', k: 0.8, say: 'rummage' }],
  pose(h, c, x) {
    const u = c.u, side = c.n % 2 ? 1 : -1, look = swell(0.5, 0.62, 0.86, 1, u) * (c.over ? 0 : 1), at = swell(0, 0.08, 0.44, 0.54, u), hack = what === 'hatchet' || what === 'axe', saw = Math.sin(u / 0.5 * Math.PI * 4) * at, wrench = bump(0.46, 0.05, u);
    const after = c.over ? Math.sin(c.over * Math.PI) : 0;
    down(h, 'squat', c.go, { lean: 0.82 - 0.2 * look, nod: 0.2 - 0.34 * look, py: 0.52 + 0.035 * look, pz: 0.06 });
    // The head goes first, quick, and the shoulders after it.
    h.turn = -side * 1.05 * swell(0.48, 0.63, 0.82, 0.97, u) * (c.over ? 0 : 1) - after * 0.7; h.twist = c.go * (0.05 + 0.07 * saw + 0.1 * wrench) - side * 0.34 * look - after * 0.3; h.roll = c.go * 0.05 * wrench; h.lean += 0.03 * wrench;
    const v = c.vary(2) * 0.02, take = ramp(0.0, 0.18, c.over), stow = ramp(0.2, 0.6, c.over), L = between(between([-0.13 + v, 0.5 + 0.035 * wrench, -0.46 + 0.05 * wrench], [-0.2, 0.62, -0.36], take), [-0.3, h.py + 0.02, h.pz + 0.1], stow);
    hand(h, 'L', L, [0.6, 0.6, -0.5], c.over ? 1 - ramp(0.62, 0.95, c.over) : ramp(0.4, 1, c.go), 0.15, 0.3);
    hand(h, 'R', [0.22, 0.62, -0.3], [-0.4, 0.6, -0.7], c.over ? 1 - ramp(0.2, 0.7, c.over) : c.go, 0.4);
    if (hack && !c.over) {
      const a = path(u, [[0, 0.7], [0.1, 1], [0.18, 0], [0.24, 0.05], [0.32, 0.9], [0.4, 0], [0.5, 0.06], [0.7, 0.5], [1, 0.7]])[0], long = what === 'axe', d = unit([long ? 0.06 : -0.25, 0.9 * a - 0.12, -0.8 + 0.45 * a]), n = long ? -0.2 : 0, P = between([0.24, h.py + 0.02, h.pz - 0.32], [(long ? 0.03 : 0.14) + v, 0.54 + 0.2 * a, (long ? -0.36 : -0.32) + 0.04 * a], ramp(0.35, 1, c.go)); // (an axe's helve comes back between your knees)
      tool(h, x, what, [P[0] + d[0] * n, P[1] + d[1] * n, P[2] + d[2] * n], d, [-0.1, -1, -0.4], [NaN, n]);
    } else if (!hack) cutting(h, x, what, [0.1 + v - 0.03 * saw, 0.53, -0.42 - 0.06 * saw], [-0.45, -0.5, -0.7], [-0.3, -0.7, 0.4], c.over ? 1 : c.go, 1 - ramp(0, 0.16, c.over));
    if ((c.n === c.of - 1 && u > 0.42 || c.over) && c.over < 0.62) x.props.push({ what: 'game-chunk', hand: 'L', at: [0.02, -0.05, -0.01], dir: [0.2, -0.4, -1], size: ramp(0.4, 0.55, u) });
  },
});

/** Where a snare hangs from: the pole across, a forearm's length off the ground (camp.ts). */
const POLE = 0.455;
/**
 * Setting a snare. Down on a knee over the run, a stake leaned on till it holds; the loop out of the breast pocket, hung from it and opened round with the fingertips; the breadth of a hand under it,
 * to be sure of its height; and your prints brushed out as you get up and away.
 */
const set: Act = {
  into: 560, beat: 1500, out: 1300, least: 1, most: 1, spot: [0, 0.22, -0.62], low: 'knee',
  start: [{ at: 0.3, what: 'reach', k: 0.5, say: 'sticks' }, { at: 0.75, what: 'shift', k: 0.6 }],
  beats: [{ at: 0.05, what: 'push', k: 0.5, say: 'dig' }, { at: 0.19, what: 'push', k: 0.65, say: 'dig' }, { at: 0.42, what: 'reach', k: 0.6, say: 'cloth' }, { at: 0.6, what: 'grab', k: 0.4, say: 'buckle' }, { at: 0.86, what: 'place', k: 0.4, say: 'grass' }], end: [{ at: 0.08, what: 'push', k: 0.8, say: 'leaf' }, { at: 0.26, what: 'push', k: 0.7, say: 'leaf' }, { at: 0.5, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, sink = path(u, [[0, 0], [0.04, 0], [0.13, 0.5], [0.18, 0.52], [0.28, 1]])[0], press = bump(0.12, 0.045, u) + bump(0.265, 0.045, u), fine = swell(0.56, 0.62, 0.76, 0.82, u), brush = c.over ? swell(0, 0.1, 0.56, 0.7, c.over) : 0, go = c.over ? 1 - ramp(0.45, 1, c.over) : c.go;
    down(h, 'knee', go, { lean: 0.82 + 0.1 * press + 0.12 * fine, nod: 0.36 + 0.06 * fine, pz: 0 - 0.03 * press }); h.py -= 0.015 * press; h.twist = c.go * (0.02 - 0.1 * ramp(0.34, 0.44, u) + 0.14 * ramp(0.5, 0.62, u)); h.turn = c.go * 0.08 * Math.sin(u * 9); h.roll = 0.04 * fine; h.lean += 0.2 * brush; h.twist += 0.12 * brush * Math.sin(c.over * 26);
    const top: V = [0.075, mix(0.6, 0.43, sink), -0.6], k = ramp(0.12, 0.4, c.go), from: V = between([0.25, 0.84, 0.16], top, ramp(0.3, 0.98, c.over ? 1 : c.go)), jig = Math.sin(c.t * 21) * 0.006 * fine;
    // The right hand: on the stake; to the pocket and back with the loop; round the loop.
    const [rx, ry, rz, open] = path(u, [[0, 0, 0, 0, 0], [0.3, 0, 0, 0, 0], [0.42, 0, 0, 0, 0.3], [0.56, 0.015, 0.4, -0.55, 0.45], [0.64, 0.02, 0.34, -0.55, 0.5], [0.72, 0.075, 0.24, -0.56, 0.5], [0.79, 0.03, 0.15, -0.56, 0.5], [0.88, 0.05, 0.17, -0.54, 0.45], [1, 0.05, 0.17, -0.54, 0.45]]), pocket: V = [0.06, h.py + 0.4, -0.36], off = ramp(0.29, 0.42, u), back = ramp(0.43, 0.56, u);
    let R = between(between([from[0], from[1] + 0.03, from[2]], pocket, off), [rx, ry, rz], back); R = [R[0] + jig, R[1] + jig, R[2]]; if (c.over) R = between(R, [0.12 + 0.2 * Math.sin(c.over * 26), 0.085 + 0.03 * Math.abs(Math.cos(c.over * 26)), -0.5 + c.over * 0.25], ramp(0, 0.12, c.over));
    hand(h, 'R', R, between([0.05, 1, 0.05], [-0.7, 0.3 + 0.4 * (1 - brush), -0.6], ramp(0.46, 0.58, u)), c.over ? 1 - ramp(0.48, 0.85, c.over) : k, c.over ? mix(open, 0.9, ramp(0, 0.15, c.over)) : open, 0.2);
    // The left leans on the stake too, holds it by the top as the loop goes on, and measures.
    const [lx, ly, lz, lo] = path(u, [[0, 0.0, 0.1, 0, 0.3], [0.3, 0, 0.05, 0, 0.3], [0.36, -0.035, -0.02, 0.02, 0.35], [0.74, -0.035, -0.02, 0.02, 0.35], [0.86, -0.1, -0.31, 0.05, 1], [0.95, -0.1, -0.31, 0.05, 1], [1, -0.11, -0.33, 0.06, 0.8]]), flat = ramp(0.76, 0.86, u);
    hand(h, 'L', c.over ? between([top[0] + lx, top[1] + ly, top[2] + lz], [-0.16, 0.36, -0.28], ramp(0, 0.3, c.over)) : [top[0] + lx, top[1] + ly, top[2] + lz], between([1, 0.25, -0.2], [0.35, 1, 0], flat), c.over ? 1 - ramp(0.5, 0.9, c.over) : ramp(0.5, 0.98, c.go), lo, 0.25);
    if (c.over) return; // (the snare itself stands there now)
    if (c.go > 0.3) x.props.push({ what: 'game-stake', at: from, dir: between([-0.1, -0.5, 0.8], [0.03, -1, 0.02], ramp(0.35, 0.9, c.go)) });
    if (u > 0.42) { const hung = ramp(0.52, 0.6, u); x.props.push({ what: 'game-noose', at: between([R[0], R[1] - 0.01, R[2] - 0.02], [0.05, 0.415, -0.6], hung), dir: between([-0.4, -0.5, -0.5], [-0.12, -1, 0], hung), up: [1, 0, 0.35 - 0.35 * hung], size: mix(0.55, 1, ramp(0.62, 0.8, u)) }); }
  },
};
/** Looking to a snare: down on a knee by it, one hand on the pole to steady it, a fingertip run round the loop to feel that it slides; and a look along the run, one way and the other, for what has been by. */
const look: Act = {
  into: 520, beat: 900, out: 620, least: 1, most: 1, spot: [0, 0.3, -0.64], low: 'knee', start: [{ at: 0.6, what: 'shift', k: 0.5 }, { at: 0.95, what: 'grab', k: 0.35, say: 'sticks' }], beats: [{ at: 0.2, what: 'pull', k: 0.3, say: 'buckle' }, { at: 0.46, what: 'grab', k: 0.4, say: 'buckle' }], end: [{ at: 0.3, what: 'shift', k: 0.4 }],
  pose(h, c) {
    const u = c.u, a = path(u, [[0, 1.2], [0.1, 1.2], [0.42, -2.6], [0.55, -3.1], [1, -3.1]])[0], up = ramp(0.5, 0.66, u), tug = bump(0.47, 0.05, u);
    down(h, 'knee', c.go, { lean: mix(0.84, 0.66, up), nod: mix(0.42, 0.16, up) }); h.turn = path(u, [[0, 0], [0.48, 0.08], [0.64, 0.75], [0.7, 0.8], [0.88, -0.6], [1, -0.7]])[0] * c.go; h.twist = h.turn * 0.18; h.roll = c.go * 0.06 * (1 - up); h.px = -0.02 * c.go;
    hand(h, 'L', [-0.13 + 0.01 * tug, POLE + 0.035 - 0.012 * tug, -0.62], [1, 0.05, 0.1], ramp(0.4, 1, c.go), 0.25, 0.3);
    hand(h, 'R', between([0.02 + Math.cos(a) * 0.105, 0.25 + Math.sin(a) * 0.1, -0.57], [0.14, 0.42, -0.42], up), [-0.45, 0.75, -0.45], ramp(0.35, 1, c.go), 0.55, 0.15);
  },
};
/**
 * A wrecked one cleared away: you bend to what's left of it, get both hands on the pole and work it to and fro till the stakes give; up it comes, and is slung aside; and the wire that hung from it is
 * balled up in your palms and pocketed.
 */
const clear: Act = {
  into: 460, beat: 1050, out: 1500, stays: 2000, least: 1, most: 1, spot: [0, POLE, -0.6], low: 'stoop', start: [{ at: 0.95, what: 'grab', k: 0.5, say: 'sticks' }], beats: [{ at: 0.16, what: 'push', k: 0.4, say: 'dig' }, { at: 0.42, what: 'pull', k: 0.5, say: 'dig' }, { at: 0.68, what: 'push', k: 0.6, say: 'dig' }, { at: 0.95, what: 'free', k: 0.8, say: 'snap' }], end: [{ at: 0.24, what: 'swing', k: 0.7, say: 'swish' }, { at: 0.47, what: 'place', k: 0.8, say: 'logdrop' }, { at: 0.6, what: 'pull', k: 0.5, say: 'buckle' }, { at: 0.85, what: 'reach', k: 0.5, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, w = Math.sin(u * Math.PI * 4) * swell(0, 0.1, 0.72, 0.84, u), brace = ramp(0.74, 0.92, u) * (1 - ramp(0, 0.12, o)), go = o ? 1 - ramp(0.02, 0.3, o) : c.go, fling = swell(0.1, 0.24, 0.3, 0.5, o), wad = swell(0.42, 0.52, 0.72, 0.86, o);
    down(h, 'stoop', go, { lean: 1.22 + 0.05 * brace, nod: 0.05, py: 0.78 - 0.05 * brace, pz: 0.12 + 0.05 * brace }); h.fzL -= 0.1 * go; h.fzR += 0.1 * go;
    h.twist = go * 0.16 * w + 0.55 * fling - 0.1 * wad; h.roll = go * 0.06 * w; h.px += 0.03 * w * go; h.turn = 0.35 * fling; h.nod += 0.5 * wad + 0.1 * fling; h.pyaw = 0.2 * fling; h.lean += 0.06 * wad;
    const lift = ramp(0, 0.16, o), at: V = o ? path(o, [[0, 0, 0.46, -0.58], [0.12, 0.02, 0.86, -0.44], [0.18, 0.02, 0.88, -0.4], [0.27, -0.29, 0.9, -0.42], [0.32, -0.4, 0.93, -0.39]]) as V : [0.02 * w, POLE + 0.005 + 0.004 * w, -0.59 + 0.012 * w], gone = ramp(0.26, 0.42, o), far = o > 0.27, roll = Math.sin(c.t * 17) * 0.018 * wad;
    const k = o ? 1 - ramp(0.84, 1, o) : ramp(0.35, 1, c.go), spread = 0.13, ball: V = [0.02, 1.08, -0.33];
    hand(h, 'L', between(between([at[0] - spread, at[1], at[2]], ball, gone), [ball[0] - 0.045, ball[1] - 0.01 + roll, ball[2]], gone), between([1, 0.06, 0.05], [0.7, 0.3, -0.7], gone), k, far ? 0.3 : 0.05, 0.25);
    hand(h, 'R', between(between([at[0] + spread, at[1], at[2]], [ball[0] + 0.05, ball[1] + 0.01 - roll, ball[2] - 0.01], gone), [0.2, 1.0, -0.12], ramp(0.76, 0.86, o)), between([-1, 0.06, 0.05], [-0.7, 0.3, -0.7], gone), k, far ? 0.3 : 0.05, 0.25);
    if (o) { const f = clamp((o - 0.3) / 0.2), fly: V = o < 0.3 ? at : [-0.37 - 0.8 * f, Math.max(0.925 + 0.4 * f - 1.35 * f * f, 0.018), -0.4 + 0.18 * f]; x.props.push({ what: 'game-pole', at: fly, dir: [Math.cos(2.2 * f), 0.1 * (1 - f), -Math.sin(2.2 * f)] }); }
    if (o > 0.4 && o < 0.84) x.props.push({ what: 'game-tangle', at: [(h.lx + h.rx) / 2 + 0.04 * ramp(0.72, 0.8, o), (h.ly + h.ry) / 2, (h.lz + h.rz) / 2 - 0.02], dir: [Math.sin(c.t * 5), 0.4, Math.cos(c.t * 5)], size: mix(1, 0.6, ramp(0.45, 0.72, o)) });
  },
};
/** Baiting it: a pinch of something out of your coat pocket, rubbed along the pole so that it smells of it, and the rest of it pressed down on the ground beyond the loop. */
const bait: Act = {
  into: 620, beat: 1050, out: 620, least: 1, most: 1, spot: [0, 0.2, -0.6], low: 'knee', start: [{ at: 0.42, what: 'reach', k: 0.6, say: 'cloth' }, { at: 0.8, what: 'shift', k: 0.5 }], beats: [{ at: 0.05, what: 'push', k: 0.6, say: 'rubhands' }, { at: 0.24, what: 'pull', k: 0.5, say: 'rubhands' }, { at: 0.66, what: 'place', k: 0.6, say: 'grass' }, { at: 0.82, what: 'push', k: 0.4, say: 'grass' }], end: [{ at: 0.3, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, rub = Math.sin(clamp(u / 0.42) * Math.PI * 5) * swell(0, 0.06, 0.38, 0.46, u), low = ramp(0.46, 0.62, u), pat = Math.max(0, Math.sin((u - 0.62) * 34)) * swell(0.62, 0.68, 0.86, 0.92, u);
    down(h, 'knee', c.go, { lean: 0.8 + 0.3 * low, nod: 0.36 - 0.05 * low, pz: 0.03 - 0.02 * low }); h.twist = c.go * (0.04 + 0.05 * rub + 0.14 * low); h.roll = -0.05 * rub * c.go - 0.06 * low * c.go; h.turn = -0.08 * c.go;
    hand(h, 'L', [-0.16, POLE + 0.035, -0.6], [1, 0.05, 0.1], ramp(0.45, 1, c.go), 0.2, 0.3);
    const g = c.over ? 1 : c.go, pocket: V = [0.19, h.py + 0.02, h.pz - 0.13], R = between(pocket, between([0.05 + 0.07 * rub, POLE + 0.045, -0.58], [0.02, 0.055 + 0.03 * pat, -0.63], low), ramp(0.42, 0.95, g));
    hand(h, 'R', R, between([-0.3, -0.2, -1], between([-1, 0.15, -0.1], [-0.6, 0.1, -0.8], low), ramp(0.5, 0.95, g)), c.over ? c.go : ramp(0.05, 0.4, c.go), mix(0.25, 0.4, low), 0.2);
    if (c.go > 0.42 && !c.over) { const left = u > 0.86; x.props.push(left ? { what: 'game-bait', at: [0.02, 0.012, -0.66] } : { what: 'game-bait', hand: 'R', at: [-0.045, -0.045, -0.03], size: 1 }); }
  },
};
/** Taking one up to set it somewhere else: the wire picked loose from the pole with both hands' fingertips, and then, getting up, wound round and round one hand into a coil and pocketed. */
const takeup: Act = {
  into: 500, beat: 1050, out: 1700, least: 1, most: 1, spot: [0, POLE, -0.6], low: 'knee', start: [{ at: 0.6, what: 'shift', k: 0.5 }, { at: 0.95, what: 'grab', k: 0.35, say: 'sticks' }], beats: [{ at: 0.12, what: 'pull', k: 0.4, say: 'buckle' }, { at: 0.5, what: 'pull', k: 0.5, say: 'buckle' }, { at: 0.9, what: 'free', k: 0.7, say: 'buckle' }], end: [{ at: 0.2, what: 'shift', k: 0.5 }, { at: 0.4, what: 'pull', k: 0.35, say: 'buckle' }, { at: 0.62, what: 'pull', k: 0.35, say: 'buckle' }, { at: 0.82, what: 'reach', k: 0.6, say: 'cloth' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, go = o ? 1 - ramp(0.12, 0.55, o) : c.go, pick = swell(0, 0.08, 0.82, 0.92, u) * (o ? 0 : 1), a = c.t * 14, slip = ramp(0.84, 0.98, u);
    down(h, 'knee', go, { lean: 0.84, nod: 0.42 }); h.twist = go * (0.03 + 0.03 * Math.sin(a * 0.5) * pick); h.roll = 0.04 * go; h.nod += o ? 0.42 * swell(0.1, 0.4, 0.72, 0.85, o) : 0; h.lean += o ? 0.06 * swell(0.3, 0.5, 0.7, 0.85, o) : 0; h.px = 0.01 * Math.sin(u * 7) * c.go;
    // Up at your chest, the right hand goes round the left, three times, each turn a little smaller.
    const chest: V = [-0.05, h.py + 0.16 - 0.02 * go, h.pz - 0.38 - 0.12 * go], rise = ramp(0.05, 0.4, o), w = (o * 3.6) * Math.PI * 2, r = 0.095 * swell(0.02, 0.14, 0.7, 0.8, o), stow = ramp(0.76, 0.9, o);
    const L = between(between([-0.035, POLE + 0.03 - 0.02 * slip, -0.58], chest, rise), [-0.18, 0.99, -0.1], stow), R = between(between([0.035 + Math.cos(a) * 0.014 * pick, POLE + 0.035 + Math.sin(a) * 0.016 * pick + 0.03 * slip, -0.57 + 0.05 * slip], [chest[0] + 0.03 + Math.cos(w) * r * 0.5, chest[1] + 0.03 + Math.sin(w) * r, chest[2] - 0.02 - Math.cos(w) * r], ramp(0, 0.2, o)), [0.12, 1.04, -0.26], stow);
    const k = o ? 1 - ramp(0.88, 1, o) : ramp(0.35, 1, c.go); hand(h, 'L', L, [0.95, 0.2, -0.3], k, mix(0.45, 0.15, ramp(0, 0.15, o)), 0.25); hand(h, 'R', R, [-0.7, 0.35, -0.6], k, 0.45, 0.2);
    if (o && o < 0.88) { x.props.push({ what: 'game-coil', hand: 'L', at: [0, 0, 0], dir: [0, 0, -1], size: mix(0.7, 1, ramp(0, 0.6, o)) }); if (o < 0.74) { const d: V = [h.rx - h.lx, h.ry - h.ly, h.rz - h.lz]; x.props.push({ what: 'game-wire', at: L, dir: d, size: Math.hypot(...d) }); } }
  },
};
/**
 * Twisting one out of cord, sat down with the pack off: the strands rolled down your thigh under a flat hand, and back, while the other keeps them taut; then the end put through its own eye, and the
 * noose run up and down on it, held up to the light, to see that it slides.
 */
const twist: Act = {
  into: 1000, beat: 2300, out: 1400, least: 1, most: 1, low: 'sit', start: [{ at: 0.12, what: 'grab', k: 0.6, say: 'buckle' }, { at: 0.5, what: 'place', k: 0.9, say: 'pack' }, { at: 0.75, what: 'shift', k: 0.8 }], beats: [{ at: 0.03, what: 'push', k: 0.5, say: 'rubhands' }, { at: 0.17, what: 'push', k: 0.5, say: 'rubhands' }, { at: 0.31, what: 'push', k: 0.5, say: 'rubhands' }, { at: 0.62, what: 'pull', k: 0.6 }, { at: 0.8, what: 'pull', k: 0.5 }], end: [{ at: 0.2, what: 'reach', k: 0.4 }, { at: 0.42, what: 'shift', k: 0.7 }, { at: 0.5, what: 'grab', k: 0.6, say: 'pack' }, { at: 0.89, what: 'place', k: 0.8, say: 'pack' }, { at: 0.96, what: 'place', k: 0.5, say: 'buckle' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, g = c.go, sits = o ? 1 - ramp(0.22, 1, o) : ramp(0.25, 1, g), roll = path(u, [[0, 0], [0.11, 1], [0.15, 0], [0.26, 1], [0.3, 0], [0.4, 1], [0.44, 1]])[0], tie = ramp(0.44, 0.56, u), pull = path(u, [[0.56, 0], [0.69, 1], [0.76, 0.15], [0.86, 1], [0.94, 0.7], [1, 0.7]])[0], hold = ramp(0.62, 0.8, u);
    down(h, 'sit', sits, { lean: mix(0.36, 0.2, tie), nod: mix(0.52, 0.3, tie) - 0.12 * hold, kL: 0.75, kR: 0.4, fzR: -0.52, fzL: -0.3 }); h.turn = g * mix(-0.22, 0.1, tie); h.twist = g * (-0.12 + 0.07 * roll) * (1 - tie); h.roll = g * -0.04 * (1 - tie); h.tilt = 0.12 * hold * g; unload(h, o ? 1 - ramp(0.4, 1, o) : ramp(0, 0.55, g));
    if (o) { const f = ramp(0, 0.35, o), away = ramp(0.3, 0.85, o); h.fzL = mix(h.fzL, mix(-0.1, -0.005, away), f); h.fzR = mix(h.fzR, mix(-0.16, -0.005, away), f); h.lean += 0.75 * swell(0.05, 0.35, 0.45, 0.9, o); h.pz -= 0.06 * swell(0.1, 0.4, 0.5, 0.8, o); } // (feet drawn in, and your weight over them, before you can get up)
    const k = o ? 1 - ramp(0.3, 0.6, o) : ramp(0.5, 0.95, g), L: V = between([-0.02, 0.5, -0.2], [-0.07, 0.68 + 0.05 * hold, -0.3], tie), R = between([0.17, 0.35 + 0.035 * roll, -0.14 - 0.2 * roll], [0.0 + 0.24 * pull, 0.66 + 0.05 * hold + 0.015 * pull, -0.3 + 0.02 * pull], tie);
    const lift = u < 0.44 ? 0.035 * (bump(0.13, 0.02, u) + bump(0.28, 0.02, u)) : 0; R[1] += lift;
    hand(h, 'L', o ? between(between(L, [-0.05, 0.46, -0.3], ramp(0, 0.18, o)), [-0.21, 0.36, -0.46], ramp(0.18, 0.4, o)) : L, between([0.8, 0.2, -0.5], [0.75, 0.6, -0.2], tie), k, 0.2, 0.2);
    hand(h, 'R', o ? between(between(R, [0.16, 0.4, -0.24], ramp(0, 0.22, o)), [0.23, 0.36, -0.46], ramp(0.2, 0.42, o)) : R, between([-0.95, 0.1, -0.25], [-0.75, 0.6, -0.2], tie), k, mix(0.85, 0.25, tie), 0.3);
    if (k < 0.9 && !o || o > 0.28) return;
    const d: V = [h.rx - h.lx, h.ry - h.ly - 0.02 * (1 - tie), h.rz - h.lz]; x.props.push({ what: 'game-cord', at: [h.lx, h.ly, h.lz], dir: d, size: Math.max(0.03, Math.hypot(...d)) });
    if (u > 0.5) x.props.push({ what: 'game-eye', at: [h.lx, h.ly + 0.012, h.lz - 0.01], dir: [-0.35, 0.9, -0.2], up: [0.3, 0, 1], size: mix(1, 0.4, pull) * ramp(0.5, 0.6, u) || 0.01 }); else x.props.push({ what: 'game-strands', at: [R[0] - 0.02, R[1] - 0.012, R[2]], dir: [0.45, -0.25 - 0.3 * roll, -1], size: 1 });
  },
};
/** Looking over the lodge: bent with your hands on your knees, along the foot of it from one end to the other; then up on one hand, pointing out where their run must go, and following it with the arm. */
const lodge: Act = {
  into: 500, beat: 1250, out: 700, least: 1, most: 1, spot: [0, 0.5, -0.4], low: 'stoop', start: [{ at: 0.8, what: 'shift', k: 0.3 }], beats: [{ at: 0.48, what: 'reach', k: 0.9, say: 'cloth' }], end: [{ at: 0.2, what: 'reach', k: 0.7, say: 'cloth' }],
  pose(h, c) {
    const u = c.u, k = c.go, look = path(u, [[0, 0.55], [0.08, 0.6], [0.36, -0.55], [0.44, -0.5], [0.54, 0.35], [0.88, -0.65], [1, -0.7]])[0], up = ramp(0.42, 0.58, u), sweep = ramp(0.54, 0.88, u);
    down(h, 'stoop', k, { lean: mix(0.72, 0.42, up), nod: mix(0.02, -0.12, up), py: mix(0.86, 0.91, up), pz: 0.16, ppitch: 0.12, fxL: -0.2, fxR: 0.2, fzL: -0.12 });
    h.turn = look * k; h.twist = k * (look * 0.12 + up * mix(0.12, -0.3, sweep)); h.px = k * look * -0.03; h.roll = k * 0.05 * up;
    hand(h, 'L', [-0.19, 0.53 + 0.05 * up, -0.21], [0.75, 0.1, -0.7], ramp(0.35, 1, k), 0.75, 0.45);
    hand(h, 'R', between([0.21, 0.53, -0.17], [mix(-0.08, 0.46, sweep), mix(1.17, 1.24, sweep) + 0.01 * Math.sin(c.t * 7), mix(-0.72, -0.56, sweep)], up), between([-0.75, 0.1, -0.7], [mix(-0.25, 0.1, sweep), 1, -0.1], up), ramp(0.35, 1, k), mix(0.75, 0.55, up), mix(0.45, 0.15, up));
  },
};
/** Lying in over a hole in the ice, or the edge of the water, the pack off: knees wide, chest down by the one hand, your face turned aside from it. `k`: how low. */
function over(h: Hold, go: number, k: number) {
  down(h, 'knees', go, { lean: mix(0.72, 2.08, k), nod: mix(0.34, -0.72, k), py: mix(0.44, 0.38, k), pz: mix(0.1, -0.1, k), fxL: -0.15, fxR: 0.15 }); h.turn = go * k * 0.55; h.twist = go * k * 0.25; h.roll = -go * k * 0.12; h.px += 0.02 * k * go;
}
/**
 * Setting wire for a beaver: a stake with the loop on it fed down hand under hand into the water; the sleeve shoved up; and then down on your chest with the arm in to the elbow, leaning on it till it
 * bites in the mud of the run and the loop hangs right. Out with it, and the water shaken off quick, before it freezes.
 */
const bwire: Act = {
  into: 950, beat: 2300, out: 1200, least: 1, most: 1, spot: [0, -0.3, -0.62], low: 'knees', start: [{ at: 0.12, what: 'grab', k: 0.6, say: 'buckle' }, { at: 0.55, what: 'place', k: 0.9, say: 'pack' }, { at: 0.75, what: 'shift', k: 0.7 }], beats: [{ at: 0.09, what: 'push', k: 0.35, say: 'slosh' }, { at: 0.22, what: 'push', k: 0.45, say: 'slosh' }, { at: 0.35, what: 'pull', k: 1, say: 'cloth' }, { at: 0.52, what: 'reach', k: 1, say: 'slosh' }, { at: 0.66, what: 'push', k: 0.5, say: 'dig' }, { at: 0.87, what: 'free', k: 0.8, say: 'slosh' }], end: [{ at: 0.08, what: 'swing', k: 1, say: 'drip' }, { at: 0.36, what: 'shift', k: 0.5 }, { at: 0.46, what: 'grab', k: 0.6, say: 'pack' }, { at: 0.88, what: 'place', k: 0.8, say: 'pack' }, { at: 0.96, what: 'place', k: 0.5, say: 'buckle' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, low = swell(0.42, 0.56, 0.8, 0.94, u), work = swell(0.54, 0.6, 0.76, 0.8, u), lean = work * Math.sin((u - 0.56) * 48) * 0.5, sleeve = swell(0.26, 0.34, 0.41, 0.48, u);
    over(h, c.go, low); h.lean += 0.05 * lean; h.twist += 0.06 * lean + 0.12 * sleeve * c.go; h.nod += 0.1 * sleeve; unload(h, o ? 1 - ramp(0.35, 1, o) : ramp(0.04, 0.6, c.go));
    const top = path(u, [[0, 0.86], [0.03, 0.85], [0.12, 0.58], [0.16, 0.56], [0.26, 0.24], [0.5, 0.2], [0.62, -0.02], [0.68, -0.035], [0.76, -0.06], [1, -0.06]])[0], S: V = [0.02, top, -0.62], g = o ? 1 : c.go, held = between([0.36, h.py + 0.06, h.pz + 0.06], S, ramp(0.62, 0.99, g));
    // Each hand in turn lower down it, the other sliding up to the top; then the right alone, right down with it.
    const [ra, la] = path(u, [[0, 0.06, 0.3], [0.03, 0.06, 0.3], [0.12, 0.05, 0.3], [0.16, 0.24, 0.05], [0.26, 0.1, 0.0], [0.32, 0.04, 0.02]]), out = ramp(0.79, 0.97, u), shake = o ? Math.sin(o * 60) * 0.03 * swell(0.02, 0.06, 0.2, 0.28, o) : 0;
    let R: V = [S[0], (c.go < 1 && !o ? held[1] : S[1]) - ra, S[2]]; if (c.go < 1 && !o) R = [held[0], R[1], held[2]];
    R = between(R, [0.12, 0.44, -0.46], sleeve); R = between(R, [0.17, 0.5, -0.5], out); R[1] += shake; if (o) R = between(R, [0.2, 0.55, -0.24], ramp(0.28, 0.5, o));
    hand(h, 'R', R, between([0.05, 1, 0.05], [-0.8, 0.2, -0.5], Math.max(sleeve, out)), o ? 1 - ramp(0.6, 0.95, o) : ramp(0.05, 0.3, c.go), mix(0.1 + 0.4 * out, 0.7, ramp(0, 0.2, o)), 0.2);
    const push = path(u, [[0.28, 0], [0.33, 0], [0.41, 1], [0.46, 1]])[0], down_: V = [-0.24, 0.05, -0.5];
    let L: V = [S[0] - 0.01, S[1] - la, S[2]]; L = between(L, between([0.08, 0.5, -0.4], [0.17, 0.62, -0.2], push), ramp(0.26, 0.32, u)); L = between(L, down_, ramp(0.44, 0.54, u)); L = between(L, [-0.16, 0.42, -0.34], out);
    hand(h, 'L', L, between([0.05, 1, 0.05], [0.95, 0.2, -0.3], ramp(0.27, 0.33, u)), o ? 1 - ramp(0.4, 0.9, o) : ramp(0.6, 1, c.go), mix(0.15, 0.85, ramp(0.42, 0.5, u)), 0.25);
    if (c.go > 0.57 && !o) x.props.push({ what: 'game-runstake', at: held, dir: between([-0.05, -1, 0.25], [0.02, -1, 0.03 + 0.012 * lean], ramp(0.65, 0.95, c.go)) }); // (it was tied on the side of the pack)
  },
};
/**
 * And looking to it: down on your chest straight away, the arm in, feeling about for the wire; then back up onto your knees with it, hand over hand, until the loop comes up out of the water; turned
 * over once in the fingers, and let down again.
 */
const bcheck: Act = {
  into: 750, beat: 1350, out: 1300, least: 1, most: 1, spot: [0, -0.3, -0.62], low: 'knees', start: [{ at: 0.12, what: 'grab', k: 0.6, say: 'buckle' }, { at: 0.5, what: 'place', k: 0.9, say: 'pack' }, { at: 0.72, what: 'shift', k: 0.7 }, { at: 0.94, what: 'reach', k: 1, say: 'slosh' }], beats: [{ at: 0.12, what: 'push', k: 0.4, say: 'slosh' }, { at: 0.3, what: 'pull', k: 0.7, say: 'slosh' }, { at: 0.52, what: 'pull', k: 0.35, say: 'slosh' }, { at: 0.7, what: 'free', k: 0.9, say: 'drip' }, { at: 0.8, what: 'grab', k: 0.4, say: 'buckle' }], end: [{ at: 0.2, what: 'reach', k: 0.6, say: 'slosh' }, { at: 0.46, what: 'swing', k: 1, say: 'drip' }, { at: 0.5, what: 'grab', k: 0.6, say: 'pack' }, { at: 0.89, what: 'place', k: 0.8, say: 'pack' }, { at: 0.97, what: 'place', k: 0.5, say: 'buckle' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, low = (o ? 0 : ramp(0.35, 1, c.go)) * (1 - ramp(0.22, 0.48, u)), feel = swell(0, 0.03, 0.18, 0.24, u) * (o ? 0 : 1), a = c.t * 12, see = ramp(0.76, 0.88, u) * (1 - ramp(0, 0.2, o)), put = swell(0, 0.22, 0.3, 0.45, o);
    over(h, c.go, low); h.twist += 0.04 * Math.sin(a) * feel; h.nod += 0.1 * see - 0.04 * feel; h.lean += -0.22 * see * c.go + 0.12 * put; h.turn += 0.08 * see; unload(h, o ? 1 - ramp(0.4, 1, o) : ramp(0, 0.6, c.go));
    // Hand over hand: each takes hold low, comes up with it, and goes back down for more as the other lifts.
    const [rx, ry, rz] = path(u, [[0, 0.02, -0.13, -0.6], [0.2, 0.02, -0.15, -0.59], [0.38, 0.02, 0.3, -0.52], [0.44, 0.04, 0.32, -0.5], [0.54, 0.02, 0.1, -0.58], [0.72, 0.03, 0.46, -0.48], [0.84, 0.04, 0.5, -0.46], [1, 0.04, 0.5, -0.46]]), [lx, ly, lz] = path(u, [[0, -0.24, 0.05, -0.5], [0.24, -0.24, 0.05, -0.5], [0.36, -0.02, 0.08, -0.6], [0.55, -0.02, 0.4, -0.5], [0.6, -0.04, 0.38, -0.5], [0.72, -0.05, 0.24, -0.52], [0.84, -0.07, 0.33, -0.48], [1, -0.05, 0.31, -0.47]]);
    const shake = o ? Math.sin(o * 55) * 0.03 * swell(0.42, 0.47, 0.6, 0.68, o) : 0, letgo = ramp(0.26, 0.4, o), wet: V = [0.18, 0.5, -0.46];
    const R: V = o ? between(between([0.04, 0.5, -0.46], [0.02, 0.06, -0.6], ramp(0, 0.24, o)), wet, letgo) : [rx + Math.sin(a) * 0.05 * feel, ry + Math.cos(a * 0.7) * 0.025 * feel, rz + Math.cos(a) * 0.04 * feel], L: V = o ? between([-0.05, 0.31, -0.47], [-0.17, 0.42, -0.3], ramp(0, 0.2, o)) : [lx, ly, lz]; R[1] += shake;
    hand(h, 'R', R, between([-0.35, 1, -0.2], [-0.8, 0.25, -0.5], Math.max(letgo, low)), o ? 1 - ramp(0.7, 0.98, o) : ramp(0.4, 0.95, c.go), mix(0.15 + 0.3 * feel, 0.7, ramp(0.05, 0.5, letgo)), 0.2);
    hand(h, 'L', L, between([0.95, 0.2, -0.3], [0.35, 1, -0.2], ramp(0.24, 0.34, u) * (1 - ramp(0, 0.2, o))), o ? 1 - ramp(0.5, 0.95, o) : ramp(0.3, 0.8, c.go), mix(0.85, 0.2, ramp(0.24, 0.36, u)), 0.25);
    // The wire comes taut out of the water to whichever hand is higher; the loop is at the end of it.
    if (u < 0.24 || o > 0.27) return;
    const up = ramp(0.7, 0.82, u) * (1 - ramp(0.02, 0.2, o)), H = o || u > 0.6 || u < 0.42 ? [h.rx, h.ry, h.rz] : u < 0.46 ? between([h.rx, h.ry, h.rz], [h.lx, h.ly, h.lz], ramp(0.42, 0.46, u)) : u > 0.56 ? between([h.lx, h.ly, h.lz], [h.rx, h.ry, h.rz], ramp(0.56, 0.6, u)) : [h.lx, h.ly, h.lz], end = between([0, -0.12, -0.62], [H[0] - 0.05, H[1] - 0.16, H[2] - 0.02], up), d: V = [end[0] - H[0], end[1] - H[1], end[2] - H[2]];
    x.props.push({ what: 'game-wire', at: H as V, dir: d, size: Math.max(0.05, Math.hypot(...d)) }, { what: 'game-noose', at: end, dir: [-0.15, -1, 0.1], up: [1, 0, 0.6], size: 0.9 });
  },
};

/**
 * A hare skinned, on one knee: out of the pack by its hind legs and hung from the left fist, two nicks at the hocks; then the knife's put by, the fur taken hold of there and drawn down off it like
 * a sock, in two long pulls, and clear off over its head.
 */
const hare = (what: Blade): Act => ({
  into: 620, beat: 1330, out: 1000, least: 1, most: 1, low: 'knee', start: [{ at: 0.35, what: 'grab', k: 0.7, say: 'rummage' }, { at: 0.7, what: 'shift', k: 0.6 }], beats: [{ at: 0.06, what: 'pull', k: 0.4, say: 'slice' }, { at: 0.17, what: 'pull', k: 0.4, say: 'slice' }, { at: 0.5, what: 'pull', k: 0.7 }, { at: 0.74, what: 'pull', k: 0.8 }], end: [{ at: 0.3, what: 'place', k: 0.7, say: 'rummage' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, tug = bump(0.55, 0.06, u) + bump(0.8, 0.06, u), slid = path(u, [[0, 0], [0.45, 0], [0.6, 0.19], [0.68, 0.2], [0.82, 0.46], [1, 0.47]])[0], clear = ramp(0.78, 0.92, u), g = o ? 1 : c.go, stow = ramp(0.05, 0.4, o);
    down(h, 'knee', c.go, { lean: 0.3 + 0.1 * tug, nod: 0.5, py: 0.53 }); h.twist = c.go * (0.05 - 0.1 * tug); h.roll = c.go * (0.02 - 0.05 * tug); h.turn = 0.06 * c.go; h.lean += 0.1 * swell(0, 0.2, 0.4, 0.7, o);
    const behind: V = [-0.28, h.py - 0.02, h.pz + (o ? 0.02 : 0.12)], up = ramp(0.34, 0.96, g), L = between(between(behind, [-0.05 - 0.06 * clear, 0.9 + 0.15 * ramp(0.5, 0.82, u), -0.36], up), behind, stow); L[0] -= 0.12 * Math.sin(Math.PI * up) * (o ? 0 : 1); L[2] -= 0.05 * Math.sin(Math.PI * up);
    hand(h, 'L', L, [0.35, 1, -0.15], o ? 1 - ramp(0.5, 0.9, o) : ramp(0.05, 0.32, c.go), 0, 0.35);
    const hang: V = [0.04 * Math.sin(c.t * 9) * (1 - ramp(0.1, 0.4, u)) - 0.05 * tug, 1, 0.1 - 0.12 * tug], at = (d: number): V => [L[0] - hang[0] * d, L[1] - d, L[2] - hang[2] * d];
    const n = path(u, [[0, 0], [0.04, 0], [0.1, 1], [0.14, 0.2], [0.2, 1], [0.27, 0.3]])[0], q = at(0.07), p = at(0.05 + slid), R = between(between([0.14, 0.72, -0.34], between([p[0] + 0.025, p[1], p[2] - 0.01], [0.2, 0.62, -0.4], clear), ramp(0.34, 0.43, u)), [0.31, h.py - 0.02, h.pz + 0.02], stow); hand(h, 'R', R, between([-0.5, 0.6, -0.5], [-0.2, 1, -0.25], ramp(0.34, 0.43, u)), o ? 1 - ramp(0.5, 0.9, o) : c.go, 0.05, 0.3);
    if (!o) cutting(h, x, what, [q[0] + 0.09 - 0.04 * n, q[1] - 0.01, q[2] - 0.015 + 0.03 * n], [-0.85, 0.1, -0.5 + 0.5 * n], [0, -0.5, 0.8], c.go, 1 - ramp(0.23, 0.31, u));
    if (c.go < 0.33 && !o || o > 0.42) return;
    x.props.push({ what: 'game-hare', at: L, dir: hang }, { what: 'game-sock', at: slid > 0.01 ? [h.rx - 0.03 * (1 - stow) * (1 - clear), h.ry + 0.05, h.rz + 0.01 * (1 - clear)] : at(0), dir: between(hang, [-0.28 * bump(0.9, 0.06, u), 1, 0.05], clear) });
  },
});
/**
 * A beaver, that's all fat and has to be cut out of its hide: the pack's stood beside you and it's lifted out of that onto its back; one cut down the belly, and then the hide worked off to the side a
 * hand's breadth at a time, held up tight in the left hand with the blade laid flat along under it.
 */
const beaver = (what: Blade): Act => ({
  into: 1100, beat: 2300, out: 1900, least: 1, most: 1, low: 'knees', start: [{ at: 0.12, what: 'grab', k: 0.6, say: 'buckle' }, { at: 0.48, what: 'place', k: 0.9, say: 'pack' }, { at: 0.7, what: 'shift', k: 0.7 }, { at: 0.94, what: 'grab', k: 0.8, say: 'rummage' }], beats: [{ at: 0.23, what: 'place', k: 0.5, say: 'logdrop' }, { at: 0.37, what: 'pull', k: 0.5 }, { at: 0.57, what: 'pull', k: 0.35 }, { at: 0.69, what: 'pull', k: 0.35 }, { at: 0.82, what: 'pull', k: 0.35 }, { at: 0.95, what: 'free', k: 0.6 }], end: [{ at: 0.06, what: 'grab', k: 0.5 }, { at: 0.46, what: 'place', k: 0.8, say: 'rummage' }, { at: 0.64, what: 'shift', k: 0.6 }, { at: 0.72, what: 'grab', k: 0.6, say: 'pack' }, { at: 0.92, what: 'place', k: 0.8, say: 'pack' }, { at: 0.98, what: 'place', k: 0.5, say: 'buckle' }],
  pose(h, c, x) {
    const u = c.u, o = c.over, down_ = o ? 1 - ramp(0.1, 0.44, o) : path(u, [[0, 0], [0.04, 0], [0.24, 1], [1, 1]])[0], go = o ? 1 - ramp(0.55, 1, o) : c.go, work = swell(0.47, 0.53, 0.86, 0.9, u), saw = Math.sin((u - 0.49) * 48) * work, far = ramp(0.49, 0.95, u), turn = (1 - down_) * (o ? go : ramp(0.55, 1, c.go));
    down(h, 'knees', go, { lean: mix(0.4, 0.86, down_) , nod: 0.36, pz: 0.1 }); h.twist = go * (0.02 + 0.06 * saw) - 0.75 * turn; h.turn = -0.4 * turn; h.pyaw = -0.25 * turn; h.px += 0.04 * turn; unload(h, o ? 1 - ramp(0.62, 1, o) : ramp(0, 0.5, c.go));
    // Where the middle of it is: up out of the pack, over, and down on the ground before you.
    const r = o ? 0.25 * (1 - ramp(0.07, 0.56, o)) : u, M = path(r, [[0, 0.6, 0.36, 0.27], [0.02, 0.6, 0.39, 0.27], [0.1, 0.53, 0.72, 0.04], [0.165, 0.33, 0.58, -0.3], [0.24, 0.03, 0.15, -0.53], [1, 0.03, 0.15, -0.53]]) as V, lie = ramp(0.07, 0.22, r);
    const size = mix(0.4, 1, ramp(0, 0.08, r)), D = unit(between([0.1, 1, 0.1], [-1, 0, 0.06], lie)), U = unit(across(D, across(between([0.6, 0, -1], [0, 1, 0.05], lie), D))), X = across(D, U);
    // Its hide comes back in two folds, the one hinged on the other: how far each is turned over, and where its edge has got to (which is where you have it).
    const back = far * (1 - ramp(0, 0.12, o)), low = 0.75 * ramp(0.35, 1, back) + 0.03 * saw, high = low + 1.15 * ramp(0, 0.65, back) + 0.05 * saw, on = (q: V, x: number, y: number, a: number): V => { const f = (x * Math.cos(a) + y * Math.sin(a)) * size, g = (y * Math.cos(a) - x * Math.sin(a)) * size; return [q[0] + X[0] * f + U[0] * g, q[1] + X[1] * f + U[1] * g, q[2] + X[2] * f + U[2] * g]; };
    const [A, B] = HINGE, h1 = on(M, B[0], B[1], 0), h2 = on(h1, A[0] - B[0], A[1] - B[1], low), edge = on(h2, -A[0] - 0.01, 0.036, high), cut = path(u, [[0.3, 0], [0.365, 0], [0.47, 1]])[0], top = Math.max(M[1], 0.7) - M[1];
    const hold = (s: number): V => [M[0] + 0.13 * s - (s < 0 ? 0.17 * turn : 0), M[1] + mix(0.1, 0.02, lie) + top * (1 - lie), M[2] + 0.02], had = ramp(0, 0.09, o), k = o ? 1 - ramp(0.57, 0.8, o) : ramp(0.6, 0.98, c.go);
    hand(h, 'L', between(between(between(hold(-1), [0.07, 0.27, -0.52], ramp(0.24, 0.31, u)), edge, ramp(0.44, 0.52, u)), hold(-1), had), between(between([0.6, 0.5, -0.6], [0.95, 0.2, -0.2], ramp(0.24, 0.53, u)), [0.6, 0.5, -0.6], had), k, 0.25, 0.25);
    hand(h, 'R', hold(0.95), [-0.6, 0.5, -0.6], k, 0.3, 0.25); cutting(h, x, what, between([mix(-0.12, 0.2, cut), 0.285, -0.45 + 0.02 * cut], [0.11 - 0.05 * saw, 0.29, -0.46 - 0.07 * far - 0.02 * saw], ramp(0.475, 0.54, u)), between([-0.55, -0.5, -0.6], [-0.75, -0.2, -0.55 - 0.2 * saw], ramp(0.46, 0.53, u)), [0.4, -0.75, 0.3], 1, ramp(0.22, 0.29, u) * (1 - ramp(0, 0.08, o)), ramp(0.34, 0.42, u));
    if (c.go > 0.9 && !o || o > 0 && o < 0.56) x.props.push({ what: 'game-beaver', at: M, dir: D, up: U, size }, { what: 'game-fold-low', at: h1, dir: D, up: on([0, 0, 0], 0, 1 / size, low), size }, { what: 'game-fold', at: h2, dir: D, up: on([0, 0, 0], 0, 1 / size, high), size });
  },
});

export const acts: Record<string, Act> = {};
for (const what of ['knife', 'hatchet', 'axe', 'flake'] as const) {
  const as = what === 'knife' ? '' : `-${what}`; acts[`dress-deer${as}`] = dress(DEER, what, false); acts[`dress-moose${as}`] = dress(MOOSE, what, true);
  acts[`skin-deer${as}`] = skin(DEER, what, false); acts[`skin-moose${as}`] = skin(MOOSE, what, true); acts[`wolfkill${as}`] = wolfkill(what);
  acts[`skin-hare${as}`] = hare(what); acts[`skin-beaver${as}`] = beaver(what);
  for (const sled of [false, true]) { acts[`haul-deer${as}${sled ? '-sled' : ''}`] = haul(DEER, what, false, sled); acts[`haul-moose${as}${sled ? '-sled' : ''}`] = haul(MOOSE, what, true, sled); }
}
Object.assign(acts, { 'drag-deer': drag(DEER), 'drag-moose': drag(MOOSE), 'snare-set': set, 'snare-look': look, 'snare-clear': clear, 'snare-bait': bait, 'snare-takeup': takeup, 'snare-twist': twist, lodge, 'beaver-wire': bwire, 'beaver-look': bcheck });
for (const [n, a] of Object.entries(acts)) acts[n] = { ...a, pose(h, c, x) { a.pose(h, c, x); reaching(h, x, c); if (a.low === 'knee') rising(h, c); } };

export function pick(j: Job): string | null {
  const label = j.label ?? '', big = /moose/.test(label) ? 'moose' : 'deer', b = blade(j), as = b === 'knife' ? '' : `-${b}`;
  switch (j.id) {
    case 'dress': case 'skin': return `${j.id}-${big}${as}`;
    case 'haul': return `haul-${big}${as}${/toboggan/.test(label) ? '-sled' : ''}`;
    case 'drag': return `drag-${big}`;
    case 'wolfkill': return `wolfkill${j.has('hatchet') ? '-hatchet' : as}`; // frozen through: that's for the hatchet, if you've one
    case 'skin-small': return `skin-${/beaver/.test(label) ? 'beaver' : 'hare'}${as}`;
    case 'build-snare': return 'snare-set';
    case 'check': return /net/.test(label) ? null : 'snare-look'; // (the gill net's is done at the water)
    case 'clear': return 'snare-clear';
    case 'bait': return 'snare-bait';
    case 'snareup': return 'snare-takeup';
    case 'cordsnare': return 'snare-twist';
    case 'lodge': return 'lodge';
    case 'bwire': return 'beaver-wire';
    case 'bcheck': return 'beaver-look';
  }
  return null;
}
