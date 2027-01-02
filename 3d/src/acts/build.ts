/** Putting things up and keeping them up: logs, poles, boughs, snow, stones, doors and tarps. */
import * as THREE from 'three';
import { DOWN, between, bump, down, hand, path, ramp, smooth, swell, tool, type Act, type Clock, type Hands } from '../acts';
import { BONE, BONES, GRIP } from '../figure';
import { tool as toolOf } from '../gear';
import { REST, type Hold } from '../hold';
import { Build, clamp, mix, rand } from '../kit';
import { shovel } from '../things';
import type { Job } from './index';
import type { Make } from './props';
import type { Stuffs } from './stuff';

type V = [number, number, number]; type At = readonly [number, number, number];
/** Snow, a shade bluer than it lies: whiter than this, the stuff things in the hand are made of takes it for steel. */
const SNOW = '#c8daf4', CORD = '#cdb684';

// ---- What bends

/** A cord or a cloth: the pose says where it lies, corner by corner, every frame, so it hangs and flies and pulls tight as a thing of one shape can't. The skin is the module's own: there's one survivor. */
class Soft extends Build {
  constructor(private form: THREE.BufferGeometry, private stuff: THREE.Material) { super(); }
  override group(cast = true, receive = true) { const m = new THREE.Mesh(this.form, this.stuff); m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; return new THREE.Group().add(m); }
}
const skin = (nu: number, nv: number, paint: (a: number, b: number) => number, color: string) => {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { const k = paint(i % (nu + 1) / nu, Math.floor(i / (nu + 1)) / nv); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  g.deleteAttribute('uv'); return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
};
const ROPES = [0, 1].map(() => skin(4, 26, (a, b) => 0.82 + 0.18 * Math.cos(a * 6.28) + 0.16 * Math.cos(b * 160), CORD));
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3();
/** A place `t` (0..1) along the bend through `pts`. */
const along = (pts: readonly At[], t: number) => path(t * (pts.length - 1), pts.map((p, i) => [i, ...p])) as V;
/** A cord through `pts`, `r` thick; two of them can be out at a time (`which`). */
function cord(x: Hands, pts: readonly At[], r = 0.007, which = 0) {
  const g = ROPES[which], p = g.attributes.position, n = 26;
  for (let j = 0; j <= n; j++) {
    _p.set(...along(pts, j / n)); _q.set(...along(pts, Math.min(1, (j + 0.5) / n))).sub(_u.set(...along(pts, Math.max(0, (j - 0.5) / n)))); if (_q.lengthSq() < 1e-10) _q.set(0, -1, 0); _q.normalize();
    _s.set(0.3, 0.1, 1).cross(_q); if (_s.lengthSq() < 0.01) _s.set(1, 0, 0).cross(_q); _s.normalize(); _u.crossVectors(_q, _s);
    for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; p.setXYZ(j * 5 + i, _p.x + _s.x * c + _u.x * s, _p.y + _s.y * c + _u.y * s, _p.z + _s.z * c + _u.z * s); }
  }
  p.needsUpdate = true; g.computeVertexNormals(); x.props.push({ what: which ? 'build-cord2' : 'build-cord' });
}
const NU = 16, NV = 14, TARP = skin(NU, NV, (a, b) => (a < 0.04 || a > 0.96 || b < 0.04 || b > 0.96 ? 0.72 : 1) * (Math.round(a * NU) % 4 === 0 || Math.round(b * NV) % 4 === 0 ? 1.18 : 0.95), '#46698a');
const HIDE = skin(NU, NV, (a, b) => (0.8 + 0.16 * Math.sin(a * 9 + b * 4) + 0.12 * Math.sin(b * 13 - a * 5)) * (a < 0.04 || a > 0.96 || b > 0.95 ? 0.6 : 1) * (Math.abs(a - 0.5) < 0.04 ? 0.7 : 1), '#8a6b4c');
/** A cloth: `at` says where each part of it is, from side to side and from the edge you hold (0) to the other. */
function cloth(x: Hands, what: 'build-tarp' | 'build-hide', at: (a: number, b: number) => At) {
  const g = what === 'build-tarp' ? TARP : HIDE, p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(i % (NU + 1) / NU, Math.floor(i / (NU + 1)) / NV) as V);
  p.needsUpdate = true; g.computeVertexNormals(); x.props.push({ what });
}

// ---- Things in hand and underfoot

/** A cut bough with its stem along `dir` and its flat side to `up`: a card, and half of one hanging under the stem. */
const bough = (b: Build, S: Stuffs, at: V, dir: V, up: V, w: number, l: number, color: THREE.Color) => {
  const y = new THREE.Vector3(...dir).normalize(), x = y.clone().cross(new THREE.Vector3(...up)).normalize(), z = x.clone().cross(y), mat = S.bough ?? S.plain, c = S.bough ? color : new THREE.Color('#3c4a2c');
  const g = new THREE.PlaneGeometry(1, l).translate(0.5, l / 2, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 - uv.getX(i) * 0.5);
  b.add(mat, new THREE.PlaneGeometry(w, l).translate(0, l / 2, 0), c, new THREE.Matrix4().makeBasis(x, y, z).setPosition(...at)).add(mat, g.scale(w * 0.28, 1, 1), c.clone().multiplyScalar(0.8), new THREE.Matrix4().makeBasis(z.clone().negate(), y, x).setPosition(...at));
};
/** An armful of them, laid one way: butts to the right, tips to the left, a forearm deep. */
const armful = (S: Stuffs, seed: number, brown: number) => {
  const b = new Build(), r = rand(seed);
  for (let i = 0; i < 16; i++) {
    const k = 0.3 + 0.28 * r(), c = r() < brown ? new THREE.Color(k * 1.2, k * 0.8, k * 0.5) : new THREE.Color(k * 0.78, k * 0.95, k * 0.86), deep = (i / 15 - 0.5) * 0.17, z = (r() - 0.5) * 0.2, at: V = [0.42 - r() * 0.34, deep, z], d: V = [-1, (r() - 0.6) * 0.22, z * 2.2 + (r() - 0.5) * 0.5];
    bough(b, S, at, d, [0, 1, (r() - 0.5) * 1.1], 0.34 + r() * 0.16, 0.52 + r() * 0.24, c); if (i % 3 === 0) b.log(S.bark, [at[0] + 0.12, at[1] - d[1] * 0.12, at[2] - d[2] * 0.12], [at[0] - 0.24, at[1] + d[1] * 0.24, at[2] + d[2] * 0.24], 0.008, '#8a7862', 0.005, 5);
  }
  return b;
};
const lump = (b: Build, S: Stuffs, at: V, size: V, color: string, seed: number, rough = 0.12, detail = 12) => b.ball(S.plain, at, size, color, [0, seed * 2.1, 0], detail, rough, seed);
/** A heap of dead leaves: a low mound, and leaves lying every way all over it. */
const leafy = (S: Stuffs, size: V, seed: number, n: number) => {
  const b = lump(new Build(), S, [0, 0, 0], [size[0] * 0.92, size[1] * 0.86, size[2] * 0.92], '#38291a', seed, 0.12, 16), r = rand(seed), L = ['#5b4227', '#684b2b', '#49351f', '#725431', '#53391f', '#3f301c'];
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.4, q = i === 8 ? 0.1 : 0.5 + r() * 0.15; lump(b, S, [Math.cos(a) * q * size[0], size[1] * (i === 8 ? 0.5 : 0.34), Math.sin(a) * q * size[2]], [size[0] * 0.4, size[1] * 0.4, size[2] * 0.42], L[i % 2 ? 5 : 2], i + seed, 0.2, 8); }
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, y = 1 - r() * 1.25, q = Math.sqrt(1 - y * y), w = 0.024 + r() * 0.022;
    b.add(S.plain, new THREE.CircleGeometry(w, 5).scale(0.8, 1.6, 1), L[Math.floor(r() * 6)], new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-1.57 + Math.sin(a) * q * 1.1 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9,
      r() * 6.28)).setPosition(Math.cos(a) * q * size[0], y * size[1], Math.sin(a) * q * size[2]));
  }
  return b;
};
export const props: Record<string, Make> = {
  'build-cord': (S) => new Soft(ROPES[0], S.plain), 'build-cord2': (S) => new Soft(ROPES[1], S.plain), 'build-tarp': (S) => new Soft(TARP, S.plain), 'build-hide': (S) => new Soft(HIDE, S.plain),
  // Poles and a log run along -z from their butts.
  'build-pole': (S) => new Build().log(S.bark, [0, 0, 0.05], [0, 0, -2.35], 0.036, '#b0a392', 0.024, 8),
  'build-short': (S) => new Build().log(S.bark, [0, 0, 0.05], [0, 0, -1.62], 0.03, '#b0a392', 0.022, 8),
  'build-post': (S) => new Build().log(S.bark, [0, 0, 0.2], [0, 0, -2.7], 0.062, '#a59a8a', 0.045, 9),
  'build-log': (S) => new Build().log(S.wood, [0, 0, 1.35], [0, 0, -1.35], 0.115, '#b3a692', 0.1, 10),
  // Cord round where two poles cross.
  'build-lash': (S) => S.tool ? new Build().add(S.tool, toolOf('lash')) : new Build().ball(S.plain, [0, 0, 0], [0.06, 0.05, 0.06], CORD),
  'build-stake': (S) => new Build().log(S.bark, [0, 0, 0.02], [0, 0, -2.05], 0.04, '#a89a88', 0.032, 8),
  'build-rod': (S) => new Build().log(S.bark, [0, 0, 0.62], [0, 0, -0.62], 0.021, '#a89a86', 0.018, 7),
  'build-stick': (S) => new Build().log(S.bark, [0, 0, 0.32], [0.012, 0, -0.2], 0.014, '#8c7c68', 0.013, 7).log(S.bark, [0.012, 0, -0.2], [0, 0.008, -0.72], 0.013, '#8c7c68', 0.008, 7),
  'build-coil': (S) => { const b = new Build(); for (let i = 0; i < 4; i++) b.add(S.plain, new THREE.TorusGeometry(0.085 + 0.006 * (i % 2), 0.0075, 5, 16).rotateY(Math.PI / 2).rotateZ((i - 1.5) * 0.09).translate((i - 1.5) * 0.012, -0.02, 0), CORD);
    return b.box(S.plain, [0, 0.062, 0], [0.05, 0.03, 0.026], '#b79f6c'); },
  'build-peg': (S) => new Build().log(S.wood, [0, 0, 0], [0, 0, -0.34], 0.017, '#c7ab7f', 0.014, 7).log(S.wood, [0, 0, -0.34], [0, 0, -0.42], 0.014, '#dcc79c', 0.003, 7),
  'build-boughs': (S) => armful(S, 5, 0.1), 'build-boughs2': (S) => armful(S, 23, 0.35),
  // Leaves and needles raked up together: what a debris hut is heaped with.
  'build-litter': (S) => leafy(S, [0.86, 0.34, 0.4], 9, 260), 'build-leaves': (S) => leafy(S, [0.27, 0.1, 0.16], 12, 190),
  'build-shovel': (S) => { const b = new Build(); shovel(b, S, [0, 0, -0.86], [0, 0, 0.12], 2); return b; },
  // The scoop you have without one: a slab of bark. (Your snowshoes are on your feet.)
  'build-slab': (S) => new Build().plank(S.bark, [0, 0, -0.26], [0.26, 0.74, 0.022], '#a08a70', [-Math.PI / 2, 0, 0]),
  'build-snow': (S) => { const b = new Build(), r = rand(8); lump(b, S, [0, 0.01, 0], [0.125, 0.062, 0.13], SNOW, 1.7, 0.12, 13);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i < 4 ? 0.075 : 0.13 + r() * 0.05, w = i < 4 ? 0.06 : 0.014 + r() * 0.014; lump(b, S, [Math.cos(a) * q, i < 4 ? 0.03 : (r() - 0.4) * 0.09, Math.sin(a) * q], [w, w * 0.75, w], SNOW, i + 2.7, 0.14, i < 4 ? 9 : 5); } return b; },
  'build-drift': (S) => { const b = new Build(), r = rand(4); lump(b, S, [0, -0.12, 0], [0.76, 0.57, 0.58], SNOW, 3.1, 0.12, 22);
    // (shovelfuls lying as they fell, all over it)
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = i / 21 * 1.35, w = 0.09 + r() * 0.09; lump(b, S, [Math.cos(a) * Math.cos(q) * 0.7, -0.13 + Math.sin(q) * 0.53, Math.sin(a) * Math.cos(q) * 0.53], [w * 1.4, w * 0.6, w * 1.2], SNOW, i + 0.6, 0.2, 9); } return b; },
  'build-stone1': (S) => lump(new Build(), S, [0, 0, 0], [0.17, 0.085, 0.14], '#857a6b', 2.2, 0.1, 15),
  'build-stone2': (S) => lump(new Build(), S, [0, 0, 0], [0.145, 0.075, 0.12], '#77705f', 5.4, 0.11, 15),
  'build-stone3': (S) => lump(new Build(), S, [0, 0, 0], [0.105, 0.068, 0.09], '#8b8172', 7.7, 0.12, 14),
  'build-moss': (S) => { const b = new Build(), r = rand(3); for (let i = 0; i < 6; i++) lump(b, S, [(r() - 0.5) * 0.09, (r() - 0.5) * 0.05, (r() - 0.5) * 0.09], [0.045, 0.034, 0.045], ['#6a6d38', '#7a7a42', '#5c5a30'][i % 3], i + 2.1, 0.3, 8); return b; },
};

// ---- Ways of moving that several of them share

/** The body as numbers set down in time say, `k` of the way from standing. */
type Key = keyof Hold;
const body = (h: Hold, u: number, k: number, keys: readonly Key[], rows: readonly (readonly number[])[]) => { const v = path(u, rows); for (let i = 0; i < keys.length; i++) h[keys[i]] = mix(h[keys[i]], v[i], k); };
/** Lowers a body that's already doing something into one of the ways of being down, `q` of the way. */
const SCRATCH: Hold = { ...REST };
const sink = (h: Hold, low: NonNullable<Act['low']>, q: number, more: Partial<Hold> = {}) => { Object.assign(SCRATCH, REST); down(SCRATCH, low, 1, more); for (const n of new Set([...Object.keys(DOWN[low]), ...Object.keys(more)]) as Set<Key>) h[n] = mix(h[n], SCRATCH[n], q); };
/** What's picked up is under the snow or the leaves at first, and comes to light as you bend down to it: how far under it still is. */
const buried = (c: Clock, deep: number) => (c.n || c.u > 0 || c.over ? 0 : -deep * (1 - ramp(0.35, 0.85, c.go)));
/** Where a hand is on a pole that stands (or lies) at `foot` and runs `dir`, `d` along it. */
const on = (foot: At, dir: At, d: number): V => { const l = Math.hypot(...dir); return [foot[0] + dir[0] / l * d, foot[1] + dir[1] / l * d, foot[2] + dir[2] / l * d]; };
const POCKET: V = [0.19, 0.97, -0.1];


// How far it is from each joint to the next, as sculpted, for `follow`.
const joint = (n: string, from: string) => BONES[BONE[n]].at.clone().sub(BONES[BONE[from]].at), SPINE = joint('spine', 'pelvis'), CHEST = joint('chest', 'spine'), SHOULDER = [joint('upperL', 'chest'), joint('upperR', 'chest')];
const ARM = (joint('foreR', 'upperR').length() + joint('handR', 'foreR').length() + GRIP.down) * 0.975;
const _e = new THREE.Euler(), _t = new THREE.Quaternion(), turned = (v: THREE.Vector3, x: number, y: number, z: number) => v.applyQuaternion(_t.setFromEuler(_e.set(x, y, z, 'YXZ')));
/** How much further it is to where a hand is to be than its arm is long, metres (below 0: there's arm to spare). */
function short(h: Hold, i: number, x: number, y: number, z: number): number {
  _s.copy(SHOULDER[i]); turned(_s, -h.lean, h.twist, h.roll); turned(_u.copy(CHEST), -h.lean * 0.62, mix(h.pyaw, h.twist, 0.5), h.roll * 0.5); _s.add(_u); turned(_u.copy(SPINE), -h.ppitch - h.lean * 0.3, h.pyaw, h.proll); _s.add(_u);
  return Math.hypot(_s.x + h.px - x, _s.y + h.py - y, _s.z + h.pz - z) - ARM;
}
/** What the body has to give, how readily, and how far it goes: the back bends, the hips drop and shift, the shoulders turn. */
const GIVES: readonly (readonly [key: Key, much: number, from: number, to: number])[] = [['lean', 0.55, -0.3, 1.42], ['py', 0.24, 0.4, 0.985], ['pz', 0.16, -0.3, 0.3], ['px', 0.12, -0.6, 0.6], ['twist', 0.4, -0.9, 0.9], ['roll', 0.2, -0.45, 0.45]];
/** The body goes after the hands: as far as either is short of where it's to be, the back and the hips make up for it between them, whichever way is easiest. */
function follow(h: Hold, x: Hands) {
  const T = h as Record<string, number>, l = Math.hypot(h.tu, h.tv, h.tw) || 1, was0 = [0, 0]; h.ly = Math.max(h.ly, 0.035); h.ry = Math.max(h.ry, 0.035);
  for (let turn = 0; turn < 8; turn++) for (let i = 0; i < 2; i++) {
    const held = x.tool && !Number.isNaN(x.held[i]) ? x.held[i] / l : null, g = held === null ? (i ? h.gR : h.gL) : 1; if (i ? h.cR : h.cL) continue;
    const X = held === null ? (i ? h.rx : h.lx) : h.tx - h.tu * held, Y = held === null ? (i ? h.ry : h.ly) : h.ty - h.tv * held, Z = held === null ? (i ? h.rz : h.lz) : h.tz - h.tw * held, all_ = short(h, i, X, Y, Z);
    // A hand that's only half on its way asks for half as much.
    if (!turn) was0[i] = Math.max(0, all_) * (1 - g ** 5); const far = all_ - was0[i]; if (far <= 0) continue;
    let sum = 0.004; const by = GIVES.map(([n, much]) => { const was = T[n]; T[n] = was + 0.01; const d = (short(h, i, X, Y, Z) - all_) / 0.01; T[n] = was; sum += d * d * much * much; return d * much * much; });
    GIVES.forEach(([n, , from, to], q) => { const was = T[n]; T[n] = clamp(was - by[q] * far / sum, Math.min(was, from), Math.max(was, to)); });
  }
}

/** Two poles stood up from where they lie, one after the other, till they cross overhead, and cord wound round where they do: an A-frame's end. The far hand goes up each as it rises, hand over hand. */
const raise: Act = {
  into: 520, beat: 2850, out: 900, least: 1, most: 1, low: 'squat', spot: [0, 1.7, -0.46],
  start: [{ at: 0.35, what: 'shift' }, { at: 0.95, what: 'grab', say: 'sticks', k: 1 }], end: [{ at: 0.4, what: 'shift', k: 0.4 }],
  beats: [{ at: 0.13, what: 'grab', say: 'cloth', k: 0.7 }, { at: 0.28, what: 'place', say: 'knock', k: 0.5 }, { at: 0.43, what: 'grab', say: 'sticks', k: 1 }, { at: 0.61, what: 'place', say: 'knock', k: 0.9 }, { at: 0.69, what: 'reach', say: 'cloth', k: 0.8 },
    { at: 0.78, what: 'pull', say: 'rope', k: 0.4 }, { at: 0.86, what: 'pull', say: 'rope', k: 0.5 }, { at: 0.95, what: 'pull', say: 'rope', k: 1 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), deep = path(u, [[0, 0.95], [0.06, 0.9], [0.2, 0], [0.28, 0.03], [0.44, 0.78], [0.47, 0.74], [0.6, 0], [0.9, 0.02], [0.96, 0.2], [1, 0.16]])[0];
    down(h, 'squat', deep * k, { lean: 0.95, nod: 0.3 });
    body(h, u, k, ['twist', 'pyaw', 'px', 'roll'], [[0, -0.12, 0, 0.05, 0], [0.12, -0.3, -0.08, 0.05, -0.04], [0.28, 0.12, 0.05, -0.02, 0.03], [0.42, 0.34, 0.08, -0.07, 0.05], [0.55, 0.05, 0, 0, 0], [0.7, -0.12, -0.03, 0.02, 0], [0.82, 0.06, 0, 0, 0],
      [0.96, -0.1, -0.06, 0.04, -0.05], [1, -0.08, -0.05, 0.03, -0.04]]);
    h.nod += k * path(u, [[0, 0.1], [0.2, -0.2], [0.42, 0.2], [0.58, -0.4], [0.7, -0.2], [0.9, -0.42], [1, -0.3]])[0]; h.lean += k * path(u, [[0, 0], [0.5, 0.05], [0.62, 0.02], [0.9, -0.02], [0.97, -0.16], [1, -0.1]])[0];
    // How far up each has come, and how far along it the hands are.
    const up1 = path(u, [[0, 0.02], [0.05, 0.12], [0.16, 0.7], [0.28, 1.21], [1, 1.21]])[0], up2 = path(u, [[0.36, 0], [0.43, 0.02], [0.48, 0.2], [0.55, 0.8], [0.61, 1.21], [1, 1.21]])[0];
    const A: V = [-0.66, buried(c, 0.08), -0.5], B: V = [0.66, -0.05 * (1 - ramp(0.4, 0.46, u)), -0.43], a: V = [Math.cos(up1), Math.sin(up1), 0], b: V = [-Math.cos(up2), Math.sin(up2), 0];
    if (c.over) return hand(h, 'L', on(A, a, 1.8), a, k * (1 - ramp(0, 0.5, c.over)), ramp(0, 0.2, c.over)), hand(h, 'R', [0.24, 1.3, -0.3], [-0.8, 0.3, -0.5], k * (1 - ramp(0.1, 0.7, c.over)), ramp(0, 0.2, c.over));
    x.props.push({ what: 'build-pole', at: A, dir: a, up: [0, 0, 1] });
    if (u > 0.38) x.props.push({ what: 'build-pole', at: B, dir: b, up: [0, 0, 1] });
    const X: V = [0, 1.73, -0.465];
    const l = path(u, [[0, 0.5], [0.05, 0.5], [0.12, 1.15], [0.2, 1.15], [0.27, 1.7], [0.33, 1.7], [0.41, 1.12], [0.57, 1.15], [0.65, 1.8], [1, 1.8]])[0], r1 = path(u, [[0, 0.95], [0.11, 0.95], [0.18, 1.5], [0.29, 1.62]])[0], r2 = path(u, [[0.42, 0.98], [0.5, 1.02], [0.57, 1.35], [0.62, 1.6]])[0];
    const turn = (u - 0.735) / 0.165 * Math.PI * 4.2, wind: V = [X[0] + Math.sin(turn) * 0.13, X[1] - 0.02 - Math.cos(turn) * 0.13, X[2] + 0.09 + 0.05 * Math.sin(turn + 1)], tug = path(u, [[0.9, 0], [0.96, 1], [1, 1]])[0], end: V = [0.24, 1.3, -0.3];
    const R1 = on(A, a, r1), R2 = on(B, b, r2), R = u < 0.43 ? between(R1, R2, ramp(0.27, 0.43, u)) : u < 0.7 ? between(R2, POCKET, ramp(0.62, 0.685, u)) : u < 0.9 ? between(POCKET, wind, ramp(0.7, 0.745, u)) : between(wind, end, tug);
    hand(h, 'L', on(A, a, l), a, k, bump(0.09, 0.03, u) * 0.6 + bump(0.235, 0.03, u) * 0.6); hand(h, 'R', R, between(between(a, b, ramp(0.3, 0.4, u)), [-0.8, 0.3, -0.5], ramp(0.61, 0.7, u)), k, 0.5 * (bump(0.145, 0.03, u) + swell(0.29, 0.32, 0.38, 0.42, u) + bump(0.66, 0.03, u)), 0.15);
    if (u > 0.78) x.props.push({ what: 'build-lash', at: X, dir: [0, 0, 1], size: 0.45 + 0.2 * ramp(0.78, 0.9, u) });
    if (u > 0.69) { const e: V = [h.rx, h.ry, h.rz]; cord(x, [[X[0] + 0.03, X[1] - 0.03, X[2] + 0.05], between(X, e, 0.5).map((v, i) => v - (i === 1 ? 0.05 * (1 - tug) : 0)) as V, e, [e[0] + 0.03, e[1] - 0.12, e[2] + 0.02], [e[0] + 0.05, e[1] - 0.26, e[2] + 0.04]]); }
  },
};
/** Snow heaped up: down into it on the right with a shovel, up with the back and the legs, and over onto the heap in front, the last of it shaken off; and at the end the heap's slapped firm with the flat of the blade. `on`: onto a heap begun just now, one that's there already, or up on a roof. */
const heaping = (scoop: 'build-shovel' | 'build-slab', on_: 'new' | 'heap' | 'roof'): Act => {
  const long = scoop === 'build-shovel', grip = long ? -0.06 : -0.05, low = long ? 0.32 : 0.13, tip = long ? 0.8 : 0.5, fresh = on_ === 'new', high = on_ === 'roof' ? 0.3 : 0, H = fresh ? 0.44 : 0.7 + high * 1.25, reach = fresh ? 0 : 0.12 + high * 0.15, bend = clamp(1.2 - H, 0, 0.76);
  return {
    into: 460, beat: 1000, out: 700, least: high ? 2 : 3, most: 3, spot: [-0.05, 0.4, -1.12], flies: 'ice',
    start: [{ at: 0.3, what: 'reach', say: 'cloth', k: 0.8 }], beats: [{ at: 0.12, what: 'dig', say: 'scoop', k: 1, not: 'last' }, { at: 0.36, what: 'pull', say: 'cloth', k: 0.8, not: 'last' }, { at: 0.86, what: 'place', say: 'scoop', k: 0.6, not: 'last' },
      { at: 0.15, what: 'strike', say: 'scoop', k: 0.9, only: 'last' }, { at: 0.72, what: 'strike', say: 'scoop', k: 0.7, only: 'last' }], end: [{ at: 0.4, what: 'shift', k: 0.4 }],
    pose(h, c, x) {
      const u = c.u, k = ramp(0, 0.9, c.go), v = 0.06 * c.vary(1), more = long ? 0 : 0.22, pat = c.of > 1 && c.n === c.of - 1, next = c.of > 1 && c.n === c.of - 2, hi = high * 0.5;
      Object.assign(h, { fxL: mix(-0.115, -0.24, k), fzL: mix(0, -0.2, k), faL: 0.2, fxR: mix(0.115, 0.24, k), fzR: mix(0, 0.12, k), faR: mix(0.12, 0.45, k), kL: 0.25, kR: 0.3 });
      // By the snow, ready to go in; and up over the heap, ready to come down flat on it.
      const B0 = [0.9, 0.04, 0.02, 0.55, -0.35, -0.03, -0.1, 0.34, -0.15], B1 = [0.955, 0.01, 0.03, 0.02 + bend * 0.25, -0.16, 0.02, -0.04, 0.2, 0], hit = [0.925 - bend * 0.13, -0.01, -0.03, 0.16 + bend * 0.95, 0.04, 0, 0.02, 0.24, 0], T0 = [0.5, 0.42, -0.85],
        T1 = [0.06, H + 0.42, -0.92], G0 = [-0.02, 0.95, -0.3], G1 = [-0.03, Math.min(1.35, H * 0.5 + 0.72), -0.24], G2 = [-0.02, fresh ? 0.62 : H - 0.06, -0.36 - reach * 0.6], row = (t: number, r: readonly number[]) => [t, ...r];
      body(h, u, k, ['py', 'px', 'pz', 'lean', 'twist', 'roll', 'pyaw', 'nod', 'turn'], pat ? [row(0, B1), row(0.15, hit), row(0.24, hit), row(0.46, B1), row(0.6, B1), row(0.72, hit), row(0.8, hit), row(1, B0)] : [row(0, B0),
        [0.14, 0.8 - more * 0.3, 0.07, -0.03, 0.96 + more, -0.52, -0.08, -0.16, 0.36, -0.12], [0.26, 0.78 - more * 0.3, 0.07, 0, 0.94 + more, -0.5, -0.05, -0.14, 0.3, -0.1], [0.42, 0.88, 0.02, -0.02, 0.5, -0.2, 0.02, -0.06, 0.18, 0],
        [0.58, 0.945 + hi * 0.15, -0.04, -0.1, 0.2 - hi, 0.22, 0.04, 0.12, 0.12 - hi * 2, 0.06], [0.7, 0.93, -0.03, -0.09, 0.3 - hi * 1.4, 0.2, 0.02, 0.08, 0.26 - hi * 2.4, 0.02], row(1, next ? B1 : B0)]);
      const G = path(u, pat ? [row(0, G1), row(0.15, G2), row(0.24, G2), row(0.46, G1), row(0.6, G1), row(0.72, G2), row(0.8, G2), row(1, G0)] : [row(0, G0), [0.14, 0.02, 0.8, -0.36], [0.26, 0.0, 0.66, -0.3], [0.42, -0.08, 0.86, -0.28], [0.58, -0.16, 1.1 + hi, -0.42],
        [0.7, -0.14, 1.06 + hi, -0.36], row(1, next ? G1 : G0)]) as V, T = path(u, pat ? [row(0, T1), [0.15, -0.06, H, -1.16 - reach], [0.24, -0.06, H + 0.01, -1.15 - reach], [0.46, 0.13, H + 0.4, -0.94], [0.6, 0.12, H + 0.43, -0.92],
        [0.72, 0.09, H + 0.02, -1.14 - reach], [0.8, 0.09, H + 0.04, -1.12 - reach], row(1, T0)] : [row(0, T0), [0.1, 0.52, 0.12, -0.92], [0.17, 0.5, -0.02 + v * 0.4, -0.96], [0.27, 0.46, 0.2, -1.0], [0.42, 0.28, 0.72 + hi, -1.0],
        [0.57, -0.02 + v, 1.34 + v + high, -1.12], [0.64, -0.06 + v, 1.16 + high, -1.18], [0.74, 0.04, 0.9 + high, -1.06], row(1, next ? T1 : T0)]) as V;
      if (!long) { G[1] -= 0.14; G[2] -= 0.1; T[1] -= pat ? 0 : next ? 0.06 * (1 - ramp(0.76, 1, u)) : 0.06; }
      if (long) G[0] += 0.34; // (its handle's end goes by your right hip)
      const d: V = [T[0] - G[0], T[1] - G[1], T[2] - G[2]], tilt = pat ? 0 : path(u, [[0, 0], [0.5, 0], [0.6, 1.1], [0.72, 0.8], [0.9, 0]])[0], up: V = [Math.sin(tilt) * -0.9, Math.cos(tilt), 0.1];
      // It comes off the back of the pack, by the right hip, and goes back there (the broad slab of bark swung out round it).
      const l = Math.hypot(...d); if (!long) G.splice(0, 3, ...on(G, d, 0.07)); // (its near end clear of your coat)
      const out = ramp(0.34, 0.86, c.go), at = between([0.24, 0.98, 0.2], G, out), dir = between([0.1, -0.8, 0.6], d.map((q) => q / l), out), g = between([0.6, 0, 0.8], up, out);
      if (!long) at[0] += 0.3 * Math.sin(Math.PI * out); if (c.go > 0.33) x.props.push({ what: scoop, at, dir, up: g }); const side: V = [dir[1] * g[2] - dir[2] * g[1], dir[2] * g[0] - dir[0] * g[2], dir[0] * g[1] - dir[1] * g[0]], sl = long ? 0 : 0.125 / Math.hypot(...side), edge = (d: number, q: number): V => on(on(at, dir, d), side, q * sl); // (the slab is held by its two edges)
      hand(h, 'L', edge(low, -1), dir, ramp(0.5, 0.92, c.go), 0, 0.1); hand(h, 'R', edge(grip, 1), dir, ramp(0, 0.32, c.go), 0, 0.2);
      const B = on(G, d, tip); B[1] += 0.03;
      const fly = clamp((u - 0.57) / 0.33), off = long ? 0 : 1 - fly, Q: V = fly > 0 ? [mix(-0.05, -0.06, fly) + v, 1.4 + high + fly * 0.5 - fly * fly * (fresh ? 1.75 : high ? 0.62 : 1.2) - 0.12 * off, mix(-1.18, high ? -1.75 : -1.48, fly) + 0.28 * off] : B, S_ = between(B, Q, ramp(0, 0.2, fly));
      if (!pat && u > 0.15 && u < 0.9) x.props.push({ what: 'build-snow', at: S_, dir: d, size: (0.55 + 0.6 * ramp(0.15, 0.25, u)) * (1 + 0.15 * v) });
      if (fresh && !c.over) { const n = pat ? c.n - 0.12 * ramp(0.12, 0.16, u) : c.n + ramp(0.84, 0.94, u); if (n > 0) x.props.push({ what: 'build-drift', at: [-0.05, -0.46 + 0.2 * n, -1.5], size: 0.8 + 0.1 * n }); }
    },
  };
};
/** A wall log got up an end at a time: the legs lift it, not the back; the belly shoves it over; then the other end, and the whole of it rolled over and thumped down into its notches. `H`: how high the wall is so far. */
const heave = (H: number): Act => ({
  into: 520, beat: 2900, out: 800, least: 1, most: 1, low: 'squat', spot: [0, H, -0.58], flies: 'wood',
  start: [{ at: 0.4, what: 'shift' }, { at: 0.96, what: 'grab', say: 'logroll', k: 0.8 }], end: [{ at: 0.3, what: 'shift', k: 0.5 }],
  beats: [{ at: 0.14, what: 'shift', k: 0.6 }, { at: 0.3, what: 'place', say: 'logdrop', k: 0.8 }, { at: 0.39, what: 'shift', k: 0.5 }, { at: 0.5, what: 'grab', say: 'logroll', k: 0.7 }, { at: 0.755, what: 'place', say: 'logdrop', k: 0.8 },
    { at: 0.83, what: 'push', say: 'logroll', k: 1 }, { at: 0.94, what: 'strike', say: 'logdrop', k: 1 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), top = H + 0.115, Z = -0.8, side = path(u, [[0, 0.2], [0.32, 0.2], [0.46, -0.32], [0.78, -0.3], [0.88, -0.12], [1, -0.08]])[0],
      deep = path(u, [[0, 1], [0.04, 0.98], [0.17, 0.12], [0.24, 0.2], [0.3, 0.1 + 0.4 * (H < 0.4 ? 1 : 0)], [0.35, H < 0.4 ? 0.5 : 0.1], [0.485, 1], [0.51, 0.98], [0.62, 0.12], [0.68, 0.2], [0.75, H < 0.4 ? 0.7 : 0.1], [0.9, H < 0.4 ? 0.8 : 0.12], [1, H < 0.4 ? 0.7 : 0.05]])[0], roll = ramp(0.8, 0.92, u);
    down(h, 'squat', deep * k, { lean: 0.86, py: 0.5 });
    const go = side * k; h.px += go; h.fxL += go - 0.04 * k; h.fxR += go + 0.04 * k; h.fzL -= 0.05 * k;
    // The lower the wall, the further over it you go.
    const w = clamp((1.1 - H) / 0.55, 0, 1.5), send = path(u, [[0.17, 0], [0.26, 0.6], [0.3, 1], [0.42, 0], [0.62, 0], [0.7, 0.75], [0.75, 1], [0.8, 0.88], [0.86, 0.8], [0.93, 1.1], [1, 0.75]])[0];
    h.lean += k * (path(u, [[0, 0], [0.12, 0.16], [0.2, 0], [0.47, 0], [0.57, 0.16], [0.64, 0]])[0] + send * (0.18 + 0.52 * w) * (1 - deep * 0.7)); h.py -= k * send * 0.11 * w * (1 - deep); h.pz -= k * (0.03 * bump(0.17, 0.06, u) + send * 0.14);
    h.nod += k * path(u, [[0, 0], [0.18, 0.25], [0.3, 0.3], [0.47, 0], [0.62, 0.25], [1, 0.25]])[0]; h.twist += k * path(u, [[0, -0.1], [0.3, 0.05], [0.47, 0.12], [0.75, -0.04], [0.92, 0.05], [1, 0]])[0]; h.turn = k * path(u, [[0, 0], [0.33, 0], [0.4, 0.35], [0.5, 0.05], [1, 0]])[0];
    // How high each end is, and how far in.
    const lift: [number, number, number][] = [[0, -0.1, -0.52], [0.06, 0.12, -0.52], [0.17, Math.max(0.68, H * 0.8), -0.42], [0.24, top + 0.13, -0.56], [0.3, top, Z], [0.31, top, Z]], at = (t: number) => path(clamp(t, 0, 0.31), lift), r = at(u),
      l0 = path(u, [[0, -0.1, -0.52], [0.08, 0.11, -0.52], [0.28, 0.11, -0.6], [1, 0.11, -0.6]]), l1 = at((u - 0.455) * 1), l = u < 0.46 ? l0 : between([0, ...l0] , [0, Math.max(l1[0], 0.11), l1[1]], ramp(0.46, 0.52, u)).slice(1);
    const R: V = [0.86, r[0], r[1]], L: V = [-1.0, l[0], l[1]], M = between(L, R, 0.5), d: V = [L[0] - R[0], L[1] - R[1], L[2] - R[2]], a = roll * Math.PI * 0.95 + 0.25;
    if (!c.over) x.props.push({ what: 'build-log', at: [M[0], M[1] + buried(c, 0.06) + 0.02 * bump(0.93, 0.02, u), M[2]], dir: d, up: [0, Math.cos(a), -Math.sin(a)], size: 0.72 });
    // Under it to lift, then flat on top of it to send it over.
    const grip = (X: number): V => { const t = (X - L[0]) / (R[0] - L[0]), p = between(L, R, t); return [p[0], Math.max(0.035, p[1] - 0.075), p[2] + 0.06]; },
      over = (X: number, q: number): V => { const t = (X - L[0]) / (R[0] - L[0]), p = between(L, R, t); return [p[0], p[1] + 0.1, p[2] + 0.07 - 0.15 * q]; };
    const mid = clamp(top + 0.22, u < 0.6 ? 0.42 : 0.3, 0.9), s = path(u, [[0, 0], [0.3, 0], [0.4, 1], [0.41, 1], [0.5, 0], [0.72, 0], [0.87, 2], [1, 2]])[0],
      hold = (X: number, m: number): V => s <= 1 ? between(grip(X), [side + m * 0.3, mid, -0.38], smooth(s)) : between([side + m * 0.3, mid, -0.38], over(side + m * 0.2, roll), smooth(s - 1));
    const w2 = ramp(0.36, 0.46, u), wide = [mix(0.0, -0.6, w2), mix(0.42, -0.18, w2)], th = 1 - Math.min(1, Math.abs(s - 0));
    // (the palms turn over by way of the thumbs up)
    const tq = clamp(th), lies = (m: number): V => [-m * Math.cos(Math.PI * tq), 0.12 + 0.95 * Math.sin(Math.PI * tq), -0.2 + 0.4 * tq];
    hand(h, 'L', hold(wide[0], -1), lies(-1), k, mix(0.8, 0.35, tq), 0.2); hand(h, 'R', hold(wide[1], 1), lies(1), k, mix(0.8, 0.35, tq), 0.2);
  },
});
/** Chopping a notch in the top log of the wall: the axe over the shoulder and down on it, first from one side of the cut and then from the other, till the chip between flies. `H`: how high that log's top is; the lower, the more you bend to it. */
const notch = (H: number): Act => ({
  into: 460, beat: 900, out: 700, least: 2, most: 3, spot: [0.02, H, -0.86], flies: 'wood',
  start: [{ at: 0.4, what: 'grab', k: 0.4 }], beats: [{ at: 0.42, what: 'swing', say: 'swish', k: 1 }, { at: 0.55, what: 'strike', say: 'axe' }, { at: 0.74, what: 'free', say: 'wrench', k: 0.8 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), way = c.n % 2 ? -1 : 1, s = way * path(u, [[0, 0], [0.3, 0.7], [0.55, 1], [0.8, 0.9], [1, 0]])[0], hit = bump(0.57, 0.035, u), v = c.vary(2) * 0.02, less = 1.12 - H;
    Object.assign(h, { fxL: mix(-0.115, -0.21, k), fzL: mix(0, -0.12, k), faL: 0.15, fxR: mix(0.115, 0.23, k), fzR: mix(0, 0.13, k), faR: 0.4, kL: 0.22, kR: 0.25 });
    body(h, u, k, ['py', 'pz', 'lean', 'twist', 'nod', 'roll'], [[0, 0.92, -0.03, 0.34, -0.05, 0.4, 0], [0.32, 0.955, 0.02, 0.02, -0.32, 0.36, -0.06], [0.44, 0.95, 0, 0.14, -0.2, 0.36, -0.03], [0.55, 0.885, -0.06, 0.52, 0.1, 0.3, 0.02],
      [0.68, 0.89, -0.05, 0.48, 0.06, 0.34, 0.02], [1, 0.92, -0.03, 0.34, -0.05, 0.4, 0]]); h.py -= hit * 0.012 + k * less * 0.2; h.lean += k * less * path(u, [[0, 0.7], [0.34, 0.3], [0.55, 0.95], [0.7, 0.9], [1, 0.7]])[0];
    const at = path(u, [[0, 0.05, 1.1, -0.38], [0.18, 0.14, 1.26, -0.34], [0.34, 0.2, 1.62, -0.08], [0.43, 0.14, 1.66, -0.2], [0.5, 0.06, 1.42, -0.42], [0.55, 0.03, 1.2, -0.42], [0.68, 0.03, 1.18, -0.42], [0.78, 0.05, 1.2, -0.39], [1, 0.05, 1.1, -0.38]]) as V,
      dir = path(u, [[0, 0, 0.1, -1], [0.18, 0.15, 0.55, -0.7], [0.34, 0.25, 0.35, 0.9], [0.43, 0.1, 0.75, 0.55], [0.5, 0.02, 0.75, -0.7], [0.55, 0, -0.12, -1], [0.68, 0, -0.12, -1], [0.78, 0, 0.14, -1], [1, 0, 0.1, -1]]) as V;
    at[0] += s * 0.09 + v; at[1] -= less * path(u, [[0, 0.9], [0.18, 0.7], [0.34, 0.35], [0.43, 0.4], [0.55, 1], [0.68, 1], [1, 0.9]])[0]; dir[0] -= s * 0.12;
    const edge = path(u, [[0, 0, -1, 0], [0.18, 0, -0.8, -0.6], [0.34, 0, 0.7, -0.7], [0.43, 0, 0.5, -0.9], [0.5, 0, -0.6, -0.8], [0.55, 0, -1, 0], [1, 0, -1, 0]]).map((q, i) => (i ? q : -s * 0.55)) as V;
    // From behind the hip out to the log, the left hand coming to the butt of it as it gets there; and when it's done, down by your side and away.
    const out = c.over ? 1 - ramp(0, 0.5, c.over) : ramp(0.4, 1, c.go), two = c.over ? out : ramp(0.42, 0.95, c.go), butt = 0.085; if (c.over > 0.52) return;
    const A = between([0.25, 0.88, -0.04], at, out), D = between([0.08, -0.75, -0.5], dir, out), l = Math.hypot(...D); tool(h, x, 'axe', A, D, between([0, -0.5, -0.8], edge, out), [two > 0.99 ? butt : NaN, mix(0, path(u, [[0, -0.16], [0.34, -0.3], [0.5, -0.09], [0.55, -0.06], [0.8, -0.08], [1, -0.16]])[0], out)]);
    hand(h, 'L', between([-0.2, 0.9, -0.16], [A[0] - D[0] / l * butt, A[1] - D[1] / l * butt, A[2] - D[2] / l * butt], two), between([0.2, 0.2, -1], D, two), ramp(0, 0.75, two), 0.4 * (1 - two), 0.1);
  },});
/** Covering a frame: an armful of boughs scraped together off the ground, swung up against the chest, laid on and pressed home with the flats of the hands; and back for more. `low`: there's nothing there yet, and it's leaves and boughs by turns heaped on the ground. */
const laying = (low: boolean): Act => ({
  into: 480, beat: 1040, out: 800, least: 2, most: 3, low: 'stoop', spot: low ? [0, 0.3, -0.8] : [0, 0.5, -0.32], flies: 'needles',
  start: [{ at: 0.5, what: 'shift' }], beats: [{ at: 0.06, what: 'grab', k: 0.8 }, { at: 0.24, what: 'pull', say: 'leaf', k: 0.7 }, { at: low ? 0.6 : 0.56, what: 'place', k: 0.8 }, { at: 0.72, what: 'push', say: 'leaf', k: 0.9 }, { at: 0.82, what: 'push', say: 'twig', k: 0.4 }],
    end: [{ at: 0.4, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, last = c.n === c.of - 1, k = ramp(0, 1, c.go), v = c.vary(3), b = last ? 1 - ramp(0.8, 1, u) : 1, to: V = low ? [[-0.16, 0.11, -0.74], [0.18, 0.2, -0.78], [0, 0.29, -0.76]][c.n % 3] as V : [[-0.2, 0.6, -0.66], [0.2, 0.74, -0.72], [-0.04, 0.92, -0.78]][c.n % 3] as V, w = low ? 0.05 : 0;
    down(h, 'stoop', k, { fxL: -0.2, fzL: -0.16, fxR: 0.22, fzR: 0.12, faR: 0.4 });
    const far = low ? 1 : clamp(1.25 - to[1]), rest = 0.8;
    body(h, u, k, ['py', 'px', 'pz', 'lean', 'twist', 'roll', 'pyaw', 'nod', 'turn'], [[0, c.n ? 0.8 : 0.76, 0.06, 0.08, 1.08, -0.62, -0.1, -0.16, 0.24, -0.25], [0.1, 0.74, 0.06, 0.08, 1.12, -0.6, -0.08, -0.16, 0.24, -0.2], [0.33, 0.9, 0.03, 0.02, 0.38, -0.3, 0, -0.06, 0.3, 0],
      [0.43, 0.93, 0, -0.02, 0.22, 0.02, 0.02, 0.02, 0.28, 0.02], [0.56 + w, 0.92 - far * 0.1, -0.02, -0.02 + far * 0.03, 0.42 + far * 0.6, to[0] * -0.5, 0, 0, 0.2, 0], [0.66, 0.925 - far * 0.1, -0.02, -0.01 + far * 0.03, 0.38 + far * 0.58, to[0] * -0.5, 0, 0, 0.22, 0],
      [0.72, 0.915 - far * 0.1, -0.02, -0.03 + far * 0.03, 0.45 + far * 0.62, to[0] * -0.5 + 0.06, 0, 0, 0.2, 0], [rest, 0.92 - far * 0.1, 0, 0, 0.36 + far * 0.55, to[0] * -0.5, 0, 0, 0.2, 0],
      [1, 0.8, 0.06, 0.08, 1.08, -0.62, -0.1, -0.16, 0.24, -0.25].map((q, i) => mix([1, 0.93, 0, 0, 0.2, 0, 0, 0, 0.2, 0][i], q, b))]);
    // The armful: down on the right, up across the chest, and on.
    const P = path(u, [[0, 0.42, c.n ? 0.17 : 0.06, -0.42], [0.07, 0.41, 0.06, -0.42], [0.1, 0.4, 0.06, -0.42], [0.18, 0.37, 0.18, -0.42], [0.34, 0.1, 0.88 - 0.22 * +low, -0.36], [0.42, 0.0, 1.02 - 0.3 * +low, -0.42], [0.56 + w, to[0], to[1] + 0.05, to[2]], [0.63 + w, ...to], [0.7 + w / 2, to[0], to[1] - 0.02, to[2] - 0.02],
      [1, to[0], to[1] - 0.02, to[2] - 0.02]]) as V, what = low && c.n % 2 ? 'build-leaves' : 'build-boughs', lie = low ? 0.1 : 0.95 * ramp(0.42, 0.56, u), up: V = [0, Math.cos(lie), Math.sin(lie)],
      slant = (n: number) => (low ? 0.35 * Math.sin(n * 2.6) : 0.95 + 0.2 * Math.sin(n * 2.6)), over = (t: number, q: number): [V, V] => [[Math.cos(t), Math.sin(t) * Math.sin(q), -Math.sin(t) * Math.cos(q)],
      [-Math.sin(t), Math.cos(t) * Math.sin(q), -Math.cos(t) * Math.cos(q)]], [along_, dir] = over(slant(c.n) * ramp(0.38, 0.56, u), lie);

    for (let i = Math.max(0, c.n - 2); i < c.n && !c.over; i++) { const q: V = low ? [[-0.16, 0.09, -0.76], [0.18, 0.18, -0.8], [0, 0.27, -0.78]][i % 3] as V : [[-0.2, 0.58, -0.68], [0.2, 0.72, -0.74], [-0.04, 0.9, -0.8]][i % 3] as V;
      x.props.push({ what: low && i % 2 ? 'build-leaves' : 'build-boughs', at: q, dir: over(slant(i), low ? 0.1 : 0.95)[1], up: [0, Math.cos(low ? 0.1 : 0.95), Math.sin(low ? 0.1 : 0.95)] }); }
    if (u > 0.02 && !c.over) x.props.push({ what, at: [P[0], P[1] - (c.n ? 0.33 : 0.22) * (1 - ramp(0, 0.13, u)), P[2]], dir, up, size: 0.4 + 0.6 * ramp(0, 0.15, u) });
    if (low && !c.over) x.props.push({ what: 'build-litter', at: [0, -0.36 + 0.085 * (c.n + ramp(0.56, 0.7, u)), -0.9] });
    // Under it with both arms; then the palms on top of it, twice, and down again for the next.
    const pat = 0.05 * swell(0.6, 0.65, 0.66, 0.71, u) + 0.04 * swell(0.72, 0.76, 0.77, 0.81, u), ha = ramp(0.52 + w, 0.62 + w, u) * (1 - ramp(rest, rest + 0.1, u) * 1), back = ramp(rest - 0.02, 1, u);
    const held = (m: number): V => { const q = m * mix(0.24, 0.2, ramp(0.1, 0.3, u)); return [P[0] + along_[0] * q, P[1] + along_[1] * q - 0.05 + (m < 0 ? 0.03 : 0), P[2] + along_[2] * q + 0.06]; },
      press = (m: number): V => [to[0] + m * 0.17 + 0.03 * v, to[1] + (low ? 0.13 : 0.09) + pat * (m < 0 ? 1 : 0.7), to[2] + (low ? 0.02 : 0.12) + pat * 0.6], next = (m: number): V => last ? [m * 0.2, 0.95, -0.25] : [0.42 + m * 0.24, 0.12 + (m < 0 ? 0.03 : 0), -0.36];
    const go = (m: number): V => between(between(held(m), press(m), ramp(0.55 + w, 0.64 + w, u)), next(m), back);
    hand(h, 'L', go(-1), between([0.7, 0.55, -0.45], [0.95, 0.35, 0.1], ha), k, 0.45 + 0.5 * ha, 0.25); hand(h, 'R', go(1), between([-0.7, 0.45, -0.6], [-0.95, 0.35, 0.1], ha), k, 0.45 + 0.5 * ha, 0.25);
  },
});
/** Two short poles, one in each hand: stood up from where they lie either side of you, leaned together at chest height, pinched there and wound round, hauled tight with a knee's bend, and the weight of a hand put on them to see if they'll hold. */
const shears: Act = {
  into: 480, beat: 2150, out: 700, least: 1, most: 1, low: 'squat', spot: [0, 1.15, -0.5],
  start: [{ at: 0.4, what: 'shift' }, { at: 0.95, what: 'grab', say: 'sticks', k: 1 }], beats: [{ at: 0.27, what: 'place', say: 'knock', k: 0.8 }, { at: 0.37, what: 'reach', say: 'cloth', k: 0.8 }, { at: 0.5, what: 'pull', say: 'rope', k: 0.4 }, { at: 0.61, what: 'pull', say: 'rope', k: 0.4 },
    { at: 0.74, what: 'pull', say: 'rope', k: 1 }, { at: 0.88, what: 'push', say: 'sticks', k: 0.7 }], end: [{ at: 0.5, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), deep = path(u, [[0, 1], [0.05, 0.96], [0.2, 0.1], [0.3, 0.04], [0.66, 0.06], [0.74, 0.26], [0.8, 0.12], [0.88, 0.2], [1, 0.05]])[0], X: V = [0, 1.15, -0.5];
    down(h, 'squat', deep * k, { lean: 0.95, nod: 0.25 }); body(h, u, k, ['twist', 'roll'], [[0, 0, 0], [0.35, -0.12, 0], [0.5, 0.08, 0.02], [0.62, -0.05, 0], [0.74, -0.16, -0.05], [0.88, 0.05, 0.02], [1, 0, 0]]);
    h.lean += k * path(u, [[0, 0], [0.22, 0.02], [0.3, 0.2], [0.66, 0.24], [0.74, -0.06], [0.82, 0.24], [0.88, 0.34], [1, 0.12]])[0]; h.nod += k * path(u, [[0, 0], [0.25, 0.1], [0.4, 0.22], [0.8, 0.24], [1, 0.2]])[0];
    const t = path(u, [[0, 0], [0.05, 0.12], [0.13, 0.46], [0.2, 0.78], [0.27, 1]])[0], low = buried(c, 0.1), spring = 0.02 * bump(0.88, 0.04, u),
      pole = (m: number): [V, V] => { const q = t * Math.PI / 2, a = 0.36 * smooth(t); return [[m * 0.42, low, m < 0 ? -0.53 : -0.47], [-m * a, Math.sin(q) - spring, Math.cos(q)]]; };
    const [A, a] = pole(-1), [B, b] = pole(1); if (!c.over) x.props.push({ what: 'build-short', at: A, dir: a, up: [0, 0, 1] }, { what: 'build-short', at: B, dir: b, up: [0, 0, 1] });
    const d = path(u, [[0, 0.5], [0.05, 0.52], [0.13, 0.82], [0.27, 1.04], [0.33, 1.14]])[0], turn = (u - 0.43) / 0.23 * Math.PI * 4, wind: V = [X[0] + Math.sin(turn) * 0.12, X[1] - 0.02 - Math.cos(turn) * 0.12, X[2] + 0.1 + 0.05 * Math.sin(turn + 1)],
      tug = ramp(0.66, 0.74, u) * (1 - ramp(0.79, 0.85, u)), lean = ramp(0.8, 0.86, u), top: V = [0.02, X[1] + 0.13 - spring * 2, X[2] + 0.02];
    const L = on(A, a, d), R1 = on(B, b, d), R = u < 0.42 ? between(between(R1, POCKET, ramp(0.29, 0.37, u)), wind, ramp(0.37, 0.43, u)) : between(between(wind, [0.3, 0.86, -0.2], ramp(0.66, 0.74, u)), top, lean);
    hand(h, 'L', L, a, k * (1 - ramp(0, 0.6, c.over)), 0, 0.1); hand(h, 'R', R, between(between(b, [-0.8, 0.3, -0.5], ramp(0.3, 0.4, u)), [-1, 0.1, 0.1], lean), k * (1 - ramp(0, 0.6, c.over)), 0.4 * swell(0.29, 0.32, 0.36, 0.38, u) + 0.8 * lean, 0.15);
    if (u > 0.49 && !c.over) x.props.push({ what: 'build-lash', at: X, dir: [0, 0, 1], size: 0.42 + 0.16 * ramp(0.49, 0.66, u) });
    if (u > 0.37 && u < 0.82) { const e: V = [h.rx, h.ry, h.rz], drop = ramp(0.77, 0.82, u); cord(x, [[X[0] + 0.03, X[1] - 0.02, X[2] + 0.06], between(X, e, 0.5).map((q, i) => q - (i === 1 ? 0.05 * (1 - tug) : 0)) as V, e, [e[0] + 0.03, e[1] - 0.1, e[2] + 0.02],
      [e[0] + 0.05, e[1] - 0.22, e[2] + 0.04]].map((q) => between(q as V, X, drop)), 0.007); }
  },
};
/** A corner post: up off the ground hand under hand till it stands, lifted and dropped into its hole, turned in it, the earth trodden down round its foot, and a shove to see that it stays. */
const post: Act = {
  into: 520, beat: 2850, out: 750, least: 1, most: 1, low: 'squat', spot: [0.02, 0.05, -0.5], flies: 'dirt',
  start: [{ at: 0.4, what: 'shift' }, { at: 0.95, what: 'grab', say: 'logroll', k: 0.7 }], end: [{ at: 0.5, what: 'shift', k: 0.4 }],
  beats: [{ at: 0.15, what: 'grab', say: 'cloth', k: 0.8 }, { at: 0.43, what: 'dig', say: 'logdrop', k: 0.8 }, { at: 0.52, what: 'push', say: 'dig', k: 0.4 }, { at: 0.65, what: 'dig', say: 'dig', k: 0.9 }, { at: 0.75, what: 'dig', say: 'dig', k: 0.8 },
    { at: 0.85, what: 'dig', say: 'dig', k: 1 }, { at: 0.95, what: 'push', say: 'cloth', k: 0.9 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), deep = path(u, [[0, 0.95], [0.05, 0.92], [0.2, 0.1], [0.3, 0], [0.35, 0.16], [0.39, 0], [0.43, 0.2], [0.5, 0.06], [1, 0.02]])[0], stamp = [0.64, 0.74, 0.84].map((t) => bump(t - 0.045, 0.03, u)),
      down_ = [0.64, 0.74, 0.84].reduce((q, t) => q + bump(t + 0.012, 0.018, u), 0), tread = ramp(0.55, 0.6, u) * (1 - ramp(0.87, 0.92, u));
    down(h, 'squat', deep * k, { lean: 0.95, nod: 0.25, twist: -0.4, roll: -0.05 });
    body(h, u, k, ['twist', 'roll', 'px', 'turn', 'pyaw'], [[0, -0.45, -0.06, 0.06, -0.2, -0.12], [0.1, -0.5, -0.08, 0.08, -0.15, -0.12], [0.25, -0.15, -0.02, 0.02, 0, -0.04], [0.35, 0, 0, 0, 0, 0], [0.5, 0.12, 0, 0, 0, 0.04], [0.56, 0.05, 0.02, -0.05, 0, 0],
      [0.88, 0.05, 0.03, -0.05, 0, 0], [0.95, 0.02, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0]]);
    h.lean += k * path(u, [[0, 0], [0.25, 0.05], [0.36, 0.14], [0.43, 0.26], [0.6, 0.1], [0.88, 0.12], [0.95, 0.24], [1, 0.12]])[0]; h.nod += k * path(u, [[0, 0], [0.22, -0.1], [0.36, 0.3], [0.5, 0.2], [0.6, 0.48], [0.86, 0.48], [0.94, 0.1], [1, 0.05]])[0];
    h.py -= (down_ * 0.014 + tread * 0.015) * k; h.pz -= k * 0.05 * bump(0.95, 0.03, u);
    // The right boot, round the foot of it.
    const F = path(u, [[0, 0.19, 0.04], [0.55, 0.16, 0.02], [0.6, 0.2, -0.38], [0.66, 0.2, -0.38], [0.71, 0.26, -0.54], [0.76, 0.26, -0.54], [0.8, 0.13, -0.32], [0.87, 0.13, -0.32], [0.94, 0.14, 0.04], [1, 0.14, 0.03]]); const step = ramp(0.46, 0.56, u) * k;
    h.fxR = mix(h.fxR, F[0], step); h.fzR = mix(h.fzR, F[1], step); h.fyR = 0.17 * Math.max(...stamp) * k; h.fpR = mix(h.fpR, -0.15 * Math.max(...stamp), step); h.kR = mix(h.kR, 0.3, step); h.faR = mix(h.faR, 0.25, step);
    const t = path(u, [[0, 0], [0.05, 0.13], [0.18, 0.62], [0.3, 1], [1, 1]])[0], q = t * Math.PI / 2, lift = path(u, [[0, 0], [0.32, 0], [0.38, 0.16], [0.43, -0.22], [1, -0.24]])[0],
      wob = 0.03 * bump(0.5, 0.03, u) - 0.025 * bump(0.56, 0.03, u) - 0.03 * bump(0.955, 0.025, u), foot: V = [0.02, 0.03 * (1 - ramp(0.05, 0.3, u)) - 0.02 + buried(c, 0.14) + lift, -0.52], dir: V = [Math.cos(q) * 0.93 + wob * 0.5, Math.sin(q), Math.cos(q) * 0.3 + wob];
    if (!c.over) { const a = 0.5 * ramp(0.46, 0.53, u); x.props.push({ what: 'build-post', at: foot, dir, up: [Math.sin(a), 0, Math.cos(a)] }); }
    const l = path(u, [[0, 0.46], [0.1, 0.5], [0.16, 1.0], [0.24, 1.0], [0.3, 1.32], [0.43, 1.42 - 0], [0.46, 1.6], [1, 1.6]])[0], r = path(u, [[0, 0.8], [0.05, 0.84], [0.11, 1.35], [0.19, 1.35], [0.26, 0.98], [0.43, 1.0], [0.47, 1.22], [0.56, 1.22], [1, 1.24]])[0],
      off = 1 - ramp(0, 0.5, c.over), free = tread;
    hand(h, 'L', on(foot, dir, l), dir, k * off, 0.6 * (bump(0.13, 0.025, u) + bump(0.27, 0.025, u) + bump(0.45, 0.015, u)), 0.1);
    hand(h, 'R', between(on(foot, dir, r), [0.44, 1.0, -0.05], free), between(dir, [-0.2, -0.2, -1], free), k * off, 0.6 * (bump(0.08, 0.025, u) + bump(0.225, 0.025, u) + bump(0.45, 0.015, u)) + 0.4 * free, 0.25);
  },
};
/** Stones for a mark: down on a knee, one prised up off the ground at your side, set on the last, turned this way and that till it sits, and let go of slowly. */
const cairn: Act = {
  into: 410, beat: 720, out: 800, least: 2, most: 3, low: 'knee', spot: [0, 0.1, -0.56],
  start: [{ at: 0.6, what: 'shift' }], beats: [{ at: 0.1, what: 'grab', k: 0.7 }, { at: 0.58, what: 'place', k: 1 }, { at: 0.8, what: 'push', k: 0.1 }], end: [{ at: 0.45, what: 'shift', k: 0.5 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0.1, 1, c.go), last = c.n === c.of - 1, H = [0.07, 0.225, 0.35][Math.min(2, c.n)], b = last ? 1 - ramp(0.85, 1, u) : 1;
    down(h, 'knee', c.go, { lean: 0.78, nod: 0.3 });
    body(h, u, k, ['lean', 'twist', 'roll', 'px', 'nod', 'turn'], [[0, 0.98, -0.5, -0.12, 0.04, 0.28, -0.2], [0.14, 1.0, -0.52, -0.12, 0.04, 0.24, -0.16], [0.36, 0.72, -0.12, -0.02, 0, 0.32, 0], [0.56, 0.86 - H * 0.6, 0.04, 0, -0.01, 0.34, 0],
      [0.72, 0.84 - H * 0.6, 0, 0.02, -0.01, 0.34, 0.03], [0.85, 0.8 - H * 0.6, 0, 0, 0, 0.34, 0], [1, mix(0.62, 0.98, b), -0.5 * b, -0.12 * b, 0.04 * b, 0.28, -0.2 * b]]);
    const P = path(u, [[0, 0.44, -0.06, -0.38], [0.1, 0.44, -0.05, -0.38], [0.2, 0.42, 0.1, -0.38], [0.38, 0.14, 0.32 + H * 0.4, -0.44], [0.5, 0.02, H + 0.08, -0.56], [0.58, 0, H, -0.56], [1, 0, H, -0.56]]) as V,
      a = 0.5 * path(u, [[0, 1], [0.58, 0.6], [0.68, -0.5], [0.78, 0.15], [0.84, 0], [1, 0]])[0] + c.n * 1.3, dir: V = [Math.sin(a), 0, -Math.cos(a)];
    if (!c.over) x.props.push({ what: `build-stone${Math.min(3, c.n + 1)}`, at: [P[0], P[1] + buried(c, 0.15), P[2]], dir });
    for (let i = 0; i < c.n && !c.over; i++) { const q = i * 1.3; x.props.push({ what: `build-stone${i + 1}`, at: [0, [0.07, 0.225, 0.35][i], -0.56], dir: [Math.sin(q), 0, -Math.cos(q)] }); }
    const w = 0.128 - 0.016 * c.n, t = a - c.n * 1.3, w2 = w - 0.016, next: V = last ? [0.2, 0.62, -0.3] : [0.44 + w2 * 0.94, 0.035, -0.36 + w2 * 0.34], let_ = ramp(0.8, 1, u), side = (m: number): V => [P[0] + m * w * Math.cos(t * 0.7), P[1] + 0.02, P[2] + 0.02 + m * w * Math.sin(t * 0.7)];
    hand(h, 'R', between(side(1), next, let_), [-0.25, 0.55, -0.8], k, 0.55, 0.2); hand(h, 'L', between(side(-1), last ? [-0.18, 0.62, -0.28] : [0.44 - w2 * 0.94, 0.035, -0.36 - w2 * 0.34], let_), [0.25, 0.55, -0.8], k, 0.55, 0.2);
  },
};
/** Hollowing the heap out: on the knees with your head in the hole, clawing the snow loose and raking it back between your knees, a hand at a time, like a dog. */
const hollow: Act = {
  into: 620, beat: 660, out: 900, least: 2, most: 4, low: 'knees', spot: [0, 0.42, -0.72], flies: 'ice',
  start: [{ at: 0.6, what: 'shift' }], beats: [{ at: 0.1, what: 'dig', say: 'scoop', k: 1 }, { at: 0.35, what: 'pull', say: 'cloth', k: 0.6 }, { at: 0.6, what: 'dig', say: 'scoop', k: 0.9 }, { at: 0.85, what: 'pull', say: 'cloth', k: 0.6 }], end: [{ at: 0.4, what: 'shift', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0.1, 1, c.go), s = Math.sin((u - 0.02) * Math.PI * 2), v = c.vary(4) * 0.03;
    down(h, 'knees', c.go, { py: 0.5, pz: 0.02, lean: 1.02, nod: 0.05, fzL: 0.36, fzR: 0.4, kL: 0.35, kR: 0.35, fxL: -0.17, fxR: 0.17 });
    h.twist += k * s * 0.3; h.roll += k * s * -0.12; h.px += k * s * 0.03; h.lean += k * (0.06 * Math.cos(u * Math.PI * 4) + v); h.turn = k * s * -0.12; h.pz -= k * 0.03 * Math.cos(u * Math.PI * 4);
    // Each hand in turn: into it high up, down and under with a full palm, and back past the knee.
    const arm = (t: number, m: number): [V, number] => { const q = path(t, [[0, 0.12, 0.6, -0.86], [0.1, 0.1, 0.42, -0.9], [0.22, 0.08, 0.18, -0.74], [0.42, 0.06, 0.07, -0.34], [0.52, 0.09, 0.09, -0.12], [0.64, 0.17, 0.26, -0.2], [0.84, 0.18, 0.56, -0.58]], true);
      return [[m * q[0], q[1] + v, q[2]], t]; };
    const R = ['R', 1, u] as const, L = ['L', -1, (u + 0.5) % 1] as const; for (const [side, m, t] of u < 0.5 ? [L, R] : [R, L]) { // (the older handful first)
      const [p] = arm(t, m), palm = swell(0.05, 0.16, 0.5, 0.62, t); hand(h, side, p, between([-m * 0.9, 0.35, 0.1], [-m * 0.9, -0.25, 0.4], palm), k, 0.55, 0.3);
      if (c.go === 1 && t > 0.1 && t < 0.72 && (c.n || side === 'R')) { const f = clamp((t - 0.5) / 0.22); x.props.push({ what: 'build-snow', at: f > 0 ? [m * 0.08, 0.1 + f * 0.3 - f * f * 0.55, -0.08 + f * 0.75] : [p[0] * 0.8, p[1] - 0.03, p[2] + 0.06], size: 0.5 + 0.35 * ramp(0.1, 0.25, t) }); }
    }
  },
};
/** Mending a wall: the snow swept off it with a forearm, then moss out of a pocket and pressed into the seam between the logs with the heel of the hand, a bit at a time along it. */
const chink: Act = {
  into: 420, beat: 640, out: 650, least: 3, most: 3, spot: [0, 1.05, -0.5],
  start: [{ at: 0.6, what: 'reach', say: 'cloth', k: 0.7 }], beats: [{ at: 0.12, what: 'pull', say: 'scoop', k: 0.6, only: 'first' }, { at: 0.42, what: 'pull', say: 'scoop', k: 0.4, only: 'first' }, { at: 0.14, what: 'grab', say: 'grass', k: 0.8, not: 'first' }, { at: 0.48, what: 'push', say: 'grass', k: 1, not: 'first' }, { at: 0.72, what: 'push', say: 'grass', k: 0.8, not: 'first' }], end: [{ at: 0.3, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), T = c.n + u, X = path(T, [[0, -0.3], [0.7, 0.36], [1.2, -0.2], [1.9, -0.16], [2.25, 0.1], [3, 0.12]])[0], sweep = 1 - ramp(0.8, 1.1, T), Z = -0.55, jab = c.n ? 0.035 * (bump(0.48, 0.06, u) + 0.8 * bump(0.72, 0.06, u)) : 0;
    Object.assign(h, { fxL: mix(-0.115, -0.17, k), fzL: mix(0, -0.13, k), fxR: mix(0.115, 0.17, k), fzR: mix(0, 0.12, k), faR: 0.35 });
    h.py = mix(0.962, 0.9 - 0.02 * sweep, k); h.lean = k * (0.36 + jab * 2 + 0.06 * sweep); h.pz = -k * (0.03 + jab); h.px = k * X * 0.35; h.twist = k * (-X * 0.7 * sweep - 0.12 * (1 - sweep)); h.nod = k * 0.3; h.turn = k * -X * 0.5; h.roll = k * -X * 0.12;
    const low = 1.0 + 0.012 * c.vary(5);
    // The right arm along the wall, snow coming down before it; then taking moss off the wad in the left, and in with it.
    const S: V = [X + 0.04, 1.16 - 0.1 * ramp(0, 0.8, T), Z + 0.05], W: V = path(T, [[0, -0.16, 0.95, -0.12], [0.35, -0.19, 0.96, -0.12], [0.55, -0.19, 0.97, -0.1], [1.05, -0.24, 1.06, -0.38], [2, -0.22, 1.05, -0.38], [2.3, -0.06, 1.04, -0.38],
      [3, -0.06, 1.04, -0.38]]) as V, P: V = [X, low, Z + 0.05 - jab];
    const take = c.n ? swell(0.02, 0.14, 0.18, 0.36, u) : 0, R = between(between(S, P, ramp(0.85, 1.12, T)), [W[0] + 0.07, W[1] + 0.03, W[2] + 0.02], take);
    hand(h, 'R', R, between([-0.25, 0.75, 0.3], [-0.85, 0.5, -0.1], ramp(0.8, 1.1, T)), k, mix(0.8, 0.35, ramp(0.9, 1.1, T)), 0.5 * sweep + 0.25); hand(h, 'L', W, [0.4, 0.85, -0.2], k, 0.15, 0.1);
    if (T > 0.55 && !c.over) x.props.push({ what: 'build-moss', at: [W[0] + 0.02, W[1] + 0.055, W[2] - 0.03], size: 1.1 - 0.12 * T });
    if (T > 2 && !c.over) x.props.push({ what: 'build-moss', at: [-0.16, 1.0, Z - 0.02], dir: [0, 1, -0.2], size: 0.62 }); if (c.n && u > 0.16 && !c.over) x.props.push({ what: 'build-moss', at: u < 0.5 ? [R[0] - 0.01, R[1] - 0.01, R[2] - 0.05] : [X, low, Z - 0.02], dir: [0, 1, -0.2], size: 0.62 });
    if (T < 1.1) for (const [i, t0] of [0.08, 0.26, 0.44].entries()) { const f = (T - t0) / 0.42; if (f > 0 && f < 1) x.props.push({ what: 'build-snow', at: [-0.2 + i * 0.22, 1.2 - f * f * 1.3, Z + 0.07 + 0.08 * f], size: 0.5 + 0.1 * i }); }
  },
};
/** A pole for the roof: walked up off the ground till it leans on the wall, then sent up it from below, hand over hand, with the legs under it, and tipped over the top. */
const rafter: Act = {
  into: 520, beat: 2650, out: 700, least: 1, most: 1, low: 'squat', spot: [0.02, 1.7, -0.7],
  start: [{ at: 0.4, what: 'shift' }, { at: 0.95, what: 'grab', say: 'sticks', k: 1 }], end: [{ at: 0.5, what: 'shift', k: 0.4 }],
  beats: [{ at: 0.13, what: 'grab', say: 'cloth', k: 0.7 }, { at: 0.36, what: 'place', say: 'knock', k: 1 }, { at: 0.5, what: 'grab', k: 0.3, say: 'sticks' }, { at: 0.58, what: 'push', say: 'logroll', k: 0.6 }, { at: 0.77, what: 'push', say: 'logroll', k: 0.7 }, { at: 0.96, what: 'place', say: 'logdrop', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), deep = path(u, [[0, 0.95], [0.05, 0.92], [0.2, 0.1], [0.36, 0.04], [0.49, 0.85], [0.53, 0.85], [0.64, 0.1], [0.72, 0.28], [0.82, 0], [1, 0]])[0];
    down(h, 'squat', deep * k, { lean: 0.8, nod: 0.2 }); body(h, u, k, ['twist', 'roll', 'pyaw', 'fzL', 'fzR'], [[0, -0.45, -0.05, -0.1, -0.06, 0.03], [0.12, -0.45, -0.05, -0.1, -0.06, 0.03], [0.3, 0, 0, 0, -0.1, 0.08], [0.6, -0.05, 0, 0, -0.14, 0.14],
      [0.86, 0.12, 0, 0.05, -0.14, 0.16], [1, 0, 0, 0, -0.08, 0.1]]);
    h.nod += k * path(u, [[0, 0], [0.2, -0.1], [0.34, -0.35], [0.5, 0.1], [0.64, -0.25], [0.85, -0.55], [1, -0.4]])[0]; h.lean += k * path(u, [[0, 0], [0.3, 0.05], [0.5, 0], [0.64, 0.12], [0.84, 0.04], [1, 0]])[0];
    h.fpR = Math.max(h.fpR, k * 0.35 * swell(0.76, 0.84, 0.92, 1, u)); h.fpL = Math.max(h.fpL, k * 0.2 * swell(0.76, 0.84, 0.92, 1, u));
    // It comes up from the right, leans on the top log, goes up along itself, and tips over it.
    const t = path(u, [[0, 0.01], [0.05, 0.12], [0.17, 0.62], [0.3, 1], [1, 1]])[0], q = t * Math.PI / 2, [fy, fz, lean] = path(u, [[0, 0.02, -0.24, 0], [0.2, 0.02, -0.24, 0], [0.36, 0.02, -0.24, 0.24], [0.53, 0.02, -0.24, 0.24], [0.64, 0.6, -0.4, 0.25],
      [0.7, 0.64, -0.42, 0.25], [0.84, 1.2, -0.5, 0.34], [0.92, 1.44, -0.43, 0.6], [1, 1.62, -0.38, 0.9]]), tip = ramp(0.86, 1, u), dir: V = [Math.cos(q) * 0.93, Math.sin(q) * Math.cos(lean), Math.cos(q) * 0.3 - Math.sin(lean)], l = Math.hypot(...dir);
    const foot: V = [0.12, fy + buried(c, 0.11), fz]; if (!c.over) x.props.push({ what: 'build-pole', at: foot, dir, up: [0, 0, 1] });
    const L = path(u, [[0, 0.42], [0.1, 0.46], [0.17, 1.02], [0.26, 1.02], [0.33, 1.3], [0.38, 1.3], [0.49, 0.5], [0.66, 0.5], [0.7, 0.42], [1, 0.36]])[0],
      r = path(u, [[0, 0.76], [0.05, 0.8], [0.12, 1.32], [0.21, 1.32], [0.28, 1.0], [0.38, 1.0], [0.48, 0.16], [0.66, 0.16], [0.71, 0.1], [1, 0.05]])[0], off = 1 - ramp(0, 0.5, c.over), d = dir.map((v) => v / l) as V;
    hand(h, 'L', on(foot, d, L), d, k * off, 0.6 * (bump(0.135, 0.025, u) + bump(0.3, 0.025, u) + bump(0.44, 0.03, u)), 0.15); hand(h, 'R', on(foot, d, r), d, k * off, 0.6 * (bump(0.08, 0.025, u) + bump(0.245, 0.025, u) + bump(0.43, 0.03, u)) + 0.6 * tip, 0.2);
  },
};
/** A cord over the roof: the coil swung low and thrown up over the ridge, paying out behind it; then both hands to it and the whole weight back against it, twice; and down to a peg to make it fast. */
const lashing: Act = {
  into: 460, beat: 2050, out: 1150, least: 1, most: 1, spot: [0, 0.6, -0.55],
  start: [{ at: 0.5, what: 'reach', k: 0.5 }], beats: [{ at: 0.23, what: 'swing', say: 'swish', k: 1 }, { at: 0.47, what: 'place', say: 'bough', k: 0.6 }, { at: 0.63, what: 'pull', say: 'rope', k: 1 }, { at: 0.82, what: 'pull', say: 'rope', k: 1 }],
    end: [{ at: 0.28, what: 'shift', k: 0.6 }, { at: 0.43, what: 'pull', say: 'rope', k: 0.7 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), haul = path(u, [[0.5, 0], [0.56, 0.05], [0.66, 1], [0.73, 0.35], [0.86, 1.1], [1, 1]])[0], tie = swell(0.02, 0.3, 0.62, 0.95, c.over);
    const w = c.over ? 1 - ramp(0.1, 0.5, c.over) : k;
    Object.assign(h, { fxL: mix(-0.115, -0.16, w), fzL: mix(0, -0.24, w), fxR: mix(0.115, 0.2, w), fzR: mix(0, 0.16, w), faR: 0.2 + 0.35 * w, kL: 0.2, kR: 0.25 });
    body(h, u, w, ['py', 'pz', 'lean', 'twist', 'roll', 'nod'], [[0, 0.94, 0.02, 0.12, -0.1, 0, 0.32], [0.13, 0.9, 0.05, 0.22, -0.42, -0.06, 0.1], [0.25, 0.955, -0.07, 0.08, 0.26, 0.03, -0.38], [0.34, 0.95, -0.07, 0.14, 0.3, 0.03, -0.3],
      [0.5, 0.94, -0.04, 0.2, 0.02, 0, 0], [0.58, 0.93, -0.06, 0.3, 0, 0, 0.08], [0.66, 0.84, 0.13, -0.16, 0.14, 0.02, 0.05], [0.74, 0.9, -0.02, 0.22, -0.06, 0, 0.1], [0.86, 0.82, 0.15, -0.2, 0.12, -0.02, 0.05], [1, 0.83, 0.13, -0.14, 0.08, 0, 0.12]]);
      h.fpL = -0.3 * haul * w * ramp(0.55, 0.62, u); if (c.over) sink(h, 'knee', tie, { lean: 0.85, nod: 0.4 });
    const R0 = path(u, [[0, 0.16, 0.92, -0.28], [0.13, 0.3, 0.74, 0.22], [0.2, 0.22, 1.0, -0.3], [0.26, 0.12, 1.75, -0.5], [0.36, 0.1, 1.5, -0.55], [0.48, 0.02, 1.2, -0.58], [0.56, 0.02, 1.28, -0.56], [0.66, 0.06, 0.98, -0.16], [0.7, 0.05, 1.0, -0.2],
      [0.77, 0.03, 1.27, -0.56], [0.86, 0.07, 0.96, -0.14], [1, 0.07, 0.95, -0.16]]) as V, L0 = path(u, [[0, -0.14, 0.98, -0.3], [0.14, -0.16, 0.98, -0.32], [0.26, -0.16, 1.02, -0.32], [0.48, -0.06, 1.05, -0.42], [0.56, -0.06, 1.12, -0.44], [0.66, -0.04, 0.86, -0.06],
      [0.7, -0.05, 0.9, -0.12], [0.76, -0.05, 1.16, -0.44], [0.86, -0.03, 0.84, -0.04], [1, -0.03, 0.83, -0.06]]) as V;
    const knot = c.over * 34, peg: V = [-0.06, 0.12, -0.5], R1: V = [peg[0] + 0.1 + 0.05 * Math.sin(knot), peg[1] + 0.04 + 0.05 * Math.cos(knot) + 0.12 * bump(0.44, 0.03, c.over), peg[2] + 0.04], L1: V = [peg[0] - 0.07 - 0.1 * bump(0.44, 0.03, c.over), peg[1] + 0.02, peg[2] + 0.05];
    hand(h, 'R', c.over ? between(R0, R1, ramp(0, 0.28, c.over)) : R0, between(between([-0.4, 0.2, -0.9], [0, 0.5, -0.85], ramp(0.4, 0.5, u)), [-0.7, 0.2, -0.6], ramp(0, 0.25, c.over)), c.over ? 1 - ramp(0.62, 0.92, c.over) : k, 0.8 * swell(0.255, 0.28, 0.4, 0.48, u),
      0.15); hand(h, 'L', c.over ? between(L0, L1, ramp(0, 0.28, c.over)) : L0, between([0.1, 0.55, -0.8], [0.7, 0.2, -0.6], ramp(0, 0.25, c.over)), c.over ? 1 - ramp(0.62, 0.92, c.over) : k, 0, 0.1);
    // (the peg stands ready in the ground)
    x.props.push({ what: 'build-peg', at: [peg[0], peg[1] + 0.12 - 0.3 * (1 - (c.over ? 1 : ramp(0.2, 0.8, c.go))), peg[2]], dir: [0.06, -1, -0.3], up: [0, 0, 1] });
    if (c.over) {
      // Down to it, round it, and drawn tight there; and what's left hangs from it when the hands are gone.
      const fast = ramp(0.46, 0.6, c.over), K: V = [peg[0], peg[1] + 0.05, peg[2] + 0.02], l: V = between([h.lx, h.ly, h.lz], K, fast), r: V = between([h.rx, h.ry, h.rz], K, fast);
      return cord(x, [[l[0] - 0.04, Math.max(0.02, l[1] - 0.3), l[2] + 0.06], l, r, [mix(r[0], 0.04, 0.5), mix(r[1], 1.86, 0.5), mix(r[2], -1.55, 0.5)], [0.04, 1.86, -1.55], [0.04, 1.35, -2.4], [0.04, 0.5, -3.0]], 0.008);
    }
    if (c.go < 0.6) return;
    // The coil flies; the cord goes after it, lies down over the roof, and comes up straight as it's hauled on.
    const f = clamp((u - 0.255) / 0.22), C: V = f > 0 ? [0.12 - 0.08 * f, 1.67 + 3.6 * f - 3.85 * f * f, -0.51 - 3.1 * f] : [R0[0], R0[1] - 0.08, R0[2] - 0.02];
    if (f < 1) x.props.push({ what: 'build-coil', at: C, dir: [Math.sin(f * 7), 0.2, -Math.cos(f * 7)], up: [0, 1, 0.3 * f], size: 1 - 0.55 * f });
    const l: V = [h.lx, h.ly, h.lz], r: V = [h.rx, h.ry, h.rz], tail: V = [l[0] - 0.02, l[1] - 0.3, l[2] + 0.02];
    if (f < 1) cord(x, [tail, l, [mix(l[0], C[0], 0.35), mix(l[1], C[1], 0.35) - 0.12 - 0.3 * f, mix(l[2], C[2], 0.35)], [mix(l[0], C[0], 0.7), mix(l[1], C[1], 0.7) - 0.02 - 0.1 * f, mix(l[2], C[2], 0.7)],
      C]); else { const s = 0.3 * (1 - ramp(0.475, 0.56, u)) + 0.05 * (1 - Math.min(1, haul)); cord(x, [tail, l, r, [mix(r[0], 0.04, 0.5), mix(r[1], 1.86, 0.5) - s, mix(r[2], -1.55, 0.5)], [0.04, 1.86, -1.55], [0.04, 1.35, -2.4], [0.04, 0.5, -3.0]], 0.008); }
  },
};
/** How a tarp lies along its middle, from the edge you hold (y, z of five places along it), set down in time; then how wide it is spread, and how deep its folds are. */
type Drape = readonly (readonly number[])[];
const drape = (x: Hands, u: number, X: number, rows: Drape, spread: Drape, flap: number) => {
  const p = path(u, rows), [W, fold, drop] = path(u, spread), at = [0, 1, 2, 3, 4].map((i) => [0, p[i * 2], p[i * 2 + 1]] as V), side = Math.min(0.5, W / 2);
  cloth(x, 'build-tarp', (a, b) => {
    const [, y, z] = along(at, b), q = (a - 0.5) * W, far = Math.max(0, Math.abs(q) - side), sag = far * far * drop, w = fold * Math.cos(a * 41 + b * 3) + flap * (0.035 * Math.sin(b * 9 - u * 40 + a * 4) + 0.02 * Math.sin(a * 11 + u * 31)) * Math.min(1, b * 3 + far * 2);
    return [X + q * (1 - 0.12 * Math.abs(b - 0.5)), Math.max(0.03, y - sag + w * 0.6), z + w + far * 0.1];
  }); return side;
};
/** The tarp over the roof: out of the pack in a bundle, shaken open with a crack, swung back low and flung up and over so it fills with air; then drawn down by its near edge, and tied. */
const tarpOver: Act = {
  into: 480, beat: 1850, out: 1050, least: 1, most: 1, spot: [0, 0.6, -0.5],
  start: [{ at: 0.4, what: 'grab', say: 'rummage', k: 0.5 }, { at: 0.85, what: 'pull', k: 0.2 }], beats: [{ at: 0.2, what: 'swing', say: 'tarp', k: 1 }, { at: 0.46, what: 'swing', say: 'tarp', k: 1 }, { at: 0.68, what: 'place', k: 0.4 }, { at: 0.84, what: 'pull', k: 0.7 }],
    end: [{ at: 0.3, what: 'shift', k: 0.5 }, { at: 0.44, what: 'pull', say: 'rope', k: 0.8 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), tie = swell(0.02, 0.3, 0.6, 0.95, c.over), w = c.over ? 1 - ramp(0.1, 0.5, c.over) : k;
    Object.assign(h, { fxL: mix(-0.115, -0.2, w), fzL: mix(0, -0.16, w), fxR: mix(0.115, 0.21, w), fzR: mix(0, 0.12, w), faR: 0.4, kL: 0.2, kR: 0.22 });
    body(h, u, w, ['py', 'pz', 'lean', 'twist', 'nod', 'fpR', 'fpL'], [[0, 0.94, 0, 0.12, -0.05, 0.3, 0, 0], [0.12, 0.955, -0.02, -0.02, 0, 0.12, 0, 0], [0.22, 0.95, -0.02, 0.02, 0.05, 0.1, 0, 0], [0.36, 0.86, 0.06, 0.34, 0.1, 0.12, 0, 0],
      [0.49, 0.97, -0.08, -0.06, 0, -0.36, 0.35, 0.18], [0.6, 0.965, -0.09, 0, -0.04, -0.42, 0.3, 0.1], [0.75, 0.94, -0.03, 0.12, 0, -0.1, 0.1, 0], [0.88, 0.84, 0.1, 0.1, 0.04, 0.1, 0, 0], [1, 0.86, 0.06, 0.24, 0, 0.18, 0, 0]]);
      if (c.over) sink(h, 'stoop', tie, { lean: 0.8, py: 0.8, nod: 0.35 });
    const rows: Drape = [[0, 1.02, -0.3, 0.98, -0.36, 1.05, -0.38, 0.96, -0.32, 1.02, -0.36], [0.1, 1.4, -0.42, 1.22, -0.5, 1.12, -0.44, 1.02, -0.42, 0.94, -0.44], [0.2, 1.46, -0.5, 1.02, -0.72, 0.6, -0.72, 0.32, -0.56, 0.16, -0.5],
      [0.27, 1.5, -0.46, 1.16, -0.92, 0.72, -1.0, 0.4, -0.76, 0.2, -0.56], [0.37, 0.86, -0.28, 0.7, -0.76, 0.42, -0.98, 0.18, -0.9, 0.07, -0.62], [0.44, 1.35, -0.42, 1.05, -0.95, 0.85, -1.3, 0.6, -1.35, 0.35, -1.2],
      [0.51, 1.86, -0.44, 1.95, -0.98, 1.85, -1.5, 1.55, -1.85, 1.2, -1.9], [0.6, 1.82, -0.46, 2.35, -1.0, 2.6, -1.65, 2.5, -2.3, 2.1, -2.6], [0.7, 1.6, -0.5, 2.4, -1.05, 2.8, -1.75, 2.6, -2.4, 2.1, -2.8],
      [0.8, 1.26, -0.48, 1.95, -0.98, 2.52, -1.55, 2.58, -2.2, 2.0, -2.75], [0.9, 0.9, -0.36, 1.68, -0.93, 2.4, -1.5, 2.52, -2.15, 1.9, -2.7], [1, 0.84, -0.38, 1.63, -0.93, 2.37, -1.5, 2.5, -2.15, 1.88, -2.7]];
    const take = c.over ? 1 : ramp(0.36, 0.9, c.go), side = c.over || c.go < 0.36 ? 0.5 : drape(x, u, mix(0.2, 0, take), take < 1 ? rows.map((r, i) => (i ? r : r.map((v, j) => (j ? mix(j % 2 ? 0.94 : 0.2, v, take) : v)))) : rows,
      [[0, mix(0.1, 0.4, take), 0.05, 0], [0.1, 0.8, 0.07, 0.3], [0.2, 1.7, 0.05, 0.5], [0.37, 1.9, 0.045, 0.4], [0.51, 2.4, 0.03, 0.3], [0.65, 2.9, 0.01, 0.4], [0.8, 3, 0.012, 0.75], [1, 3, 0.012, 1]],
      path(u, [[0, 0], [0.12, 0.3], [0.24, 1.5], [0.36, 0.6], [0.55, 1.8], [0.75, 1], [0.92, 0.35], [1, 0.3]])[0]);
    const e = path(u, rows.map((r) => [r[0], r[1], r[2]])), hx = Math.min(side, 0.42) - 0.02, knot = c.over * 32, P: V = [-0.12, 0.27, -0.5], loose = c.over ? 1 - ramp(0.6, 0.92, c.over) : k, m0 = (m: number): V => [m * hx, e[0], e[1] + 0.01];
    const go = (m: number): V => c.over ? between(m0(m), [P[0] + m * (0.08 + 0.03 * Math.sin(knot + m) + 0.1 * bump(0.45, 0.03, c.over)), P[1] + 0.04 * Math.cos(knot) * m, P[2]], ramp(0, 0.28, c.over)) : m0(m), from: V = [0.23, 0.95, 0.18];
    hand(h, 'R', c.over ? go(1) : between(from, go(1), take), between([0.3, -0.5, 0.8], [-0.95, 0.1, -0.25], c.over ? 1 : take), c.over ? loose : ramp(0, 0.34, c.go), 0, 0.15); hand(h, 'L', go(-1), [0.95, 0.1, -0.25], c.over ? loose : ramp(0.5, 0.95, c.go), 0, 0.15);
    // (a cord from the tarp's edge, made fast to a peg)
    if (c.over) {
      const fast = ramp(0.48, 0.6, c.over), K: V = [P[0], 0.13, P[2] + 0.04], tied = between([(h.lx + h.rx) / 2, (h.ly + h.ry) / 2, h.rz], K, fast), end = between([h.rx, h.ry, h.rz], K, fast);
      cord(x, [[P[0], 0.88, -0.42], between([P[0], 0.88, -0.42], tied, 0.5), tied, end, [end[0] + 0.05, Math.max(0.02, end[1] - 0.22), end[2] + 0.05]], 0.006); x.props.push({ what: 'build-peg', at: [P[0], 0.2 - 0.3 * (1 - ramp(0, 0.2, c.over)), P[2] + 0.04], dir: [0, -1, -0.3], up: [0, 0, 1] });
    }
  },
};
/** The lean-to: a post stood up and driven down into the ground, the tarp shaken out and thrown over the top of it, its edge drawn up and tied there with a cord; and a corner pegged. */
const pitch: Act = {
  into: 500, beat: 2850, out: 1200, least: 1, most: 1, low: 'squat', spot: [0, 1.7, -0.6],
  start: [{ at: 0.4, what: 'shift' }, { at: 0.95, what: 'grab', say: 'sticks', k: 1 }], end: [{ at: 0.3, what: 'shift', k: 0.5 }, { at: 0.46, what: 'strike', say: 'peg', k: 0.4 }, { at: 0.6, what: 'strike', say: 'peg', k: 0.5 }],
  beats: [{ at: 0.2, what: 'dig', say: 'peg', k: 0.8 }, { at: 0.27, what: 'dig', say: 'peg', k: 1 }, { at: 0.35, what: 'grab', say: 'rummage', k: 0.5 }, { at: 0.44, what: 'swing', say: 'tarp', k: 1 }, { at: 0.58, what: 'swing', say: 'tarp', k: 1 }, { at: 0.74, what: 'place', say: 'tarp', k: 0.7 },
    { at: 0.85, what: 'pull', say: 'rope', k: 0.5 }, { at: 0.94, what: 'pull', say: 'rope', k: 1 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), deep = path(u, [[0, 0.95], [0.04, 0.9], [0.13, 0], [0.2, 0.22], [0.23, 0.05], [0.27, 0.25], [0.34, 0], [1, 0]])[0], peg = swell(0.02, 0.42, 0.66, 0.98, c.over);
    const w = c.over ? 1 - ramp(0.1, 0.5, c.over) : k; down(h, 'squat', deep * w, { lean: 0.9, nod: 0.2 }); body(h, u, w, ['twist', 'pyaw'], [[0, -0.42, -0.1], [0.07, -0.45, -0.1], [0.16, 0, 0], [0.3, 0, 0], [0.35, -0.3, -0.04], [0.42, 0, 0], [0.85, 0.06, 0],
      [0.95, -0.12, -0.03], [1, -0.08, 0]]); h.py += w * path(u, [[0.3, 0], [0.42, -0.02], [0.51, -0.1], [0.6, 0.012], [0.68, 0], [0.9, 0], [0.95, -0.05], [1, -0.03]])[0];
      h.lean += w * path(u, [[0, 0], [0.16, 0.08], [0.27, 0.2], [0.34, 0.02], [0.45, 0], [0.52, 0.28], [0.61, -0.08], [0.72, 0.04], [0.9, 0.06], [0.95, -0.1], [1, -0.04]])[0];
    h.nod += w * path(u, [[0, 0], [0.12, -0.1], [0.26, 0.2], [0.36, 0.1], [0.45, 0.1], [0.52, 0.1], [0.62, -0.5], [0.76, -0.4], [1, -0.4]])[0]; if (c.over) sink(h, 'knee', peg, { lean: 0.8, nod: 0.4, twist: -0.3 });
    // The post: up, and down hard, twice.
    const t = path(u, [[0, 0.01], [0.04, 0.12], [0.1, 0.62], [0.16, 1], [1, 1]])[0], q = t * Math.PI / 2, foot: V = [0, buried(c, 0.1) + path(u, [[0, 0], [0.13, 0.02], [0.17, 0.16], [0.2, -0.16], [0.24, 0.04], [0.27, -0.3], [1, -0.3]])[0], -0.62],
      dir: V = [Math.cos(q) * 0.93, Math.sin(q), Math.cos(q) * 0.35], top: V = [0, 1.72, -0.62];
    if (!c.over) x.props.push({ what: 'build-stake', at: foot, dir, up: [0, 0, 1] });
    const l = path(u, [[0, 0.44], [0.07, 0.48], [0.12, 1.25], [0.3, 1.35]])[0], r = path(u, [[0, 0.8], [0.04, 0.82], [0.09, 1.2], [0.14, 0.95], [0.3, 1.02]])[0];
    // And the tarp, from behind the hip.
    const rows: Drape = [[0.34, 1.0, 0.16, 0.95, 0.2, 1.0, 0.24, 0.92, 0.2, 0.96, 0.22], [0.4, 1.2, -0.28, 1.1, -0.34, 1.15, -0.36, 1.05, -0.32, 1.06, -0.36], [0.46, 1.42, -0.4, 1.0, -0.5, 0.6, -0.48, 0.32, -0.42, 0.18, -0.38],
      [0.51, 0.9, -0.22, 0.68, -0.42, 0.42, -0.5, 0.18, -0.46, 0.07, -0.36], [0.585, 1.82, -0.36, 2.2, -0.5, 2.3, -0.6, 2.0, -0.56, 1.72, -0.52], [0.63, 1.86, -0.4, 2.3, -0.8, 2.45, -1.2, 2.3, -1.5, 1.95, -1.6], [0.69, 1.84, -0.44, 2.3, -1.0, 2.35, -1.7, 1.9, -2.25, 1.35, -2.45],
      [0.76, 1.76, -0.5, 1.8, -1.05, 1.45, -1.6, 0.85, -2.1, 0.25, -2.5], [0.84, 1.74, -0.52, 1.5, -1.05, 1.05, -1.55, 0.55, -2.05, 0.04, -2.5], [0.95, 1.76, -0.52, 1.52, -1.03, 1.07, -1.54, 0.56, -2.05, 0.04, -2.5], [1, 1.76, -0.52, 1.52, -1.03, 1.07, -1.54, 0.56, -2.05, 0.04, -2.5]];
    const out = ramp(0.34, 0.4, u), side = u > 0.34 && !c.over ? drape(x, u, mix(0.22, 0, out), rows, [[0.34, 0.1, 0.03, 0], [0.4, 0.45, 0.06, 0], [0.46, 1.6, 0.05, 0.4], [0.52, 1.8, 0.045, 0.3], [0.62, 2.5, 0.02, 0.3], [0.76, 2.8, 0.012, 0.35], [1, 2.8, 0.01, 0.3]],
      path(u, [[0.34, 0], [0.47, 1.2], [0.52, 0.5], [0.63, 1.8], [0.76, 1], [0.9, 0.3], [1, 0.15]])[0]) : c.over ? 0.5 : 0.05;
    const e = path(u, rows.map((v) => [v[0], v[1], v[2]])), held = (m: number): V => [m * (Math.min(side, 0.42) - 0.02) , e[0], e[1] + 0.01], turn = (u - 0.8) / 0.12 * Math.PI * 4, tying = ramp(0.75, 0.82, u), tug = ramp(0.92, 0.955, u),
      knot = (m: number): V => m < 0 ? [-0.09 - 0.12 * tug, 1.7 - 0.03 * tug, -0.54] : [0.09 + 0.05 * Math.sin(turn) * (1 - tug) + 0.14 * tug, 1.69 + 0.07 * Math.cos(turn) * (1 - tug) - 0.1 * tug, -0.52 + 0.06 * tug];
    const pin: V = [0.3, 0.3 - 0.24 * path(c.over, [[0.42, 0], [0.48, 0.5], [0.53, 0.5], [0.59, 1]])[0], -0.42], off = c.over ? 1 - ramp(0.64, 0.92, c.over) : k;
    const Lp: V = u < 0.38 ? between(on(foot, dir, l), held(-1), ramp(0.31, 0.39, u)) : between(held(-1), knot(-1), tying), Rp: V = u < 0.34 ? between(on(foot, dir, r), [0.23, 0.96, 0.18], ramp(0.285, 0.335, u)) : between(between([0.23, 0.96, 0.18], held(1), out), knot(1), tying);
    hand(h, 'L', c.over ? between(knot(-1), [pin[0] - 0.13, 0.12, pin[2] + 0.02], ramp(0, 0.4, c.over)) : Lp, between(dir, between([0.95, 0.1, -0.25], [0.5, 0.6, -0.6], tying), ramp(0.3, 0.4, u)), off, 0.5 * swell(0.3, 0.32, 0.35, 0.38, u), 0.15);
    hand(h, 'R', c.over ? between(knot(1), [pin[0], pin[1] + 0.02, pin[2]], ramp(0, 0.4, c.over)) : Rp, c.over ? between([-0.5, 0.6, -0.6], [0, 1, 0], ramp(0, 0.3, c.over)) : between(between(dir, [0.3, -0.5, 0.8], ramp(0.28, 0.335, u)),
      between([-0.95, 0.1, -0.25], [-0.5, 0.6, -0.6], tying), ramp(0.34, 0.4, u)), off, 0.5 * swell(0.28, 0.3, 0.32, 0.345, u), 0.15);
    if (u > 0.8 && !c.over) { const e2: V = [h.rx, h.ry, h.rz], e1: V = [h.lx, h.ly, h.lz]; cord(x, [[e1[0] - 0.03, e1[1] - 0.24, e1[2]], e1, [top[0] - 0.03, top[1] - 0.02, top[2] + 0.06], [top[0] + 0.03, top[1] - 0.02, top[2] + 0.06], e2, [e2[0] + 0.03, e2[1] - 0.26, e2[2] + 0.01]]); }
    if (c.over > 0.24 && c.over < 0.7) x.props.push({ what: 'build-peg', at: [pin[0], pin[1] + 0.05, pin[2]], dir: [0.1, -1, -0.12], up: [0, 0, 1] });
  },
};
/** Pulling a door open: a hand on the latch, up with it, and the weight back; and letting it swing past you. From out of doors (-1) with the left, stood out past its edge, or it would swing through you. */
const doorPull = (s: 1 | -1): Act => ({
  into: 320, beat: 440, out: 650, least: 1, most: 1, spot: [s > 0 ? 0.12 : -0.28, 1.0, -0.52],
  start: [{ at: 0.9, what: 'grab', k: 0.7 }], beats: [{ at: 0.2, what: 'push', k: 0.3 }, { at: 0.6, what: 'pull', k: 0.8 }], end: [{ at: 0.25, what: 'shift', k: 0.3 }],
  pose(h, c, x) {
    void x; const u = c.u, k = ramp(0, 1, c.go), lift = ramp(0.1, 0.35, u), pull = ramp(0.4, 1, u), by = ramp(0, 0.45, c.over), g = c.over ? 1 - ramp(0.4, 0.8, c.over) : ramp(0, 0.9, c.go);
    Object.assign(h, s > 0 ? { fxL: mix(-0.115, -0.13, k), fzL: mix(0, -0.12, k), fxR: 0.13, fzR: mix(0, 0.12, k), faR: 0.35 } : { fxR: mix(0.115, 0.13, k), fzR: mix(0, -0.12, k), fxL: -0.13, fzL: mix(0, 0.12, k), faL: 0.35 });
    h.lean = k * (0.2 - 0.26 * pull); h.pz = k * (-0.05 + 0.13 * pull); h.py = 0.962 - 0.03 * k; h.twist = s * k * (0.16 - 0.36 * pull) + 0.25 * by * g; h.nod = 0.22 * k * (1 - 0.6 * by); h.turn = 0.3 * by * k; h.roll = -0.03 * s * k * pull;
    hand(h, s > 0 ? 'R' : 'L', [s > 0 ? 0.12 - 0.42 * by : -0.28 - 0.2 * by, 0.98 + 0.03 * lift, -0.5 + 0.17 * pull + 0.05 * by], [-0.35 * s, 0.92 - 0.3 * lift, -0.1], g, 0.15 + 0.4 * by, 0.2 + 0.2 * pull); hand(h, s > 0 ? 'L' : 'R', [-0.26 * s, 1.2, -0.46], [0.5 * s, 0.85, 0], (c.over ? 1 - ramp(0, 0.4, c.over) : ramp(0.2, 1, c.go)) * (1 - 0.5 * pull), 0.85, 0.2);
  },
});
/** Pushing one to: round from the side it stands at with the flat of a hand, and home with a shoulder behind it. */
const doorPush: Act = {
  into: 320, beat: 480, out: 650, least: 1, most: 1, spot: [0.05, 1.05, -0.52],
  start: [{ at: 0.9, what: 'grab', k: 0.5 }], beats: [{ at: 0.3, what: 'push', k: 0.6 }, { at: 0.92, what: 'place', k: 1 }], end: [{ at: 0.2, what: 'push', k: 0.4 }, { at: 0.6, what: 'shift', k: 0.3 }],
  pose(h, c, x) {
    void x; const u = c.u, k = ramp(0, 1, c.go), go = path(u, [[0, 0], [0.5, 0.62], [0.9, 1], [1, 1]])[0], home = ramp(0.7, 0.95, u), let_ = 1 - ramp(0.35, 0.8, c.over);
    Object.assign(h, { fxL: mix(-0.115, -0.15, k), fzL: mix(0, -0.16, k), fxR: 0.14, fzR: mix(0, 0.18, k), faR: 0.4, fpR: 0.3 * home * k });
    h.py = 0.962 - 0.04 * k; h.pz = -0.1 * home * k; h.lean = k * (0.14 + 0.24 * home); h.twist = k * mix(0.6, -0.22, go); h.turn = k * mix(0.4, 0, go); h.nod = k * 0.12; h.roll = 0.05 * k * (1 - go); h.pyaw = k * mix(0.12, 0, go);
    hand(h, 'L', path(go, [[0, -0.56, 1.06, -0.1], [0.5, -0.42, 1.1, -0.46], [1, -0.12, 1.14, -0.52]]) as V, [0.35, 0.92, 0], k * let_, mix(0.35, 1, ramp(0, 0.4, u)), 0.25);
    hand(h, 'R', path(go, [[0, 0.1, 1.0, -0.34], [0.5, 0.12, 1.12, -0.46], [1, 0.16, 1.16, -0.52]]) as V, [-0.4, 0.9, 0], ramp(0.3, 0.75, u) * let_ * k, 0.95, 0.25);
  },
};
/** A hide hung in the doorway: rolled on its pole and lifted overhead onto its pegs, one end tied and then the other, let fall open, and smoothed down. */
const hang: Act = {
  into: 520, beat: 2350, out: 700, least: 1, most: 1, spot: [0, 1.74, -0.5],
  start: [{ at: 0.35, what: 'grab', k: 0.6 }], beats: [{ at: 0.05, what: 'grab', say: 'curtain', k: 0.4 }, { at: 0.17, what: 'place', say: 'knock', k: 0.8 }, { at: 0.3, what: 'pull', k: 0.2 }, { at: 0.41, what: 'pull', k: 0.6 }, { at: 0.56, what: 'pull', k: 0.2 }, { at: 0.67, what: 'pull', k: 0.6 },
    { at: 0.76, what: 'place', say: 'curtain', k: 1 }, { at: 0.9, what: 'push', say: 'cloth', k: 1 }], end: [{ at: 0.4, what: 'shift', k: 0.3 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), take = ramp(0.34, 0.9, c.go), end = path(u, [[0.15, 0], [0.28, -1], [0.4, -1], [0.57, 1], [0.69, 1], [0.81, 0]])[0], up = path(u, [[0, 0], [0.13, 1.03], [0.17, 1], [1, 1]])[0],
      open = path(u, [[0.71, 0], [0.8, 0.8], [0.84, 0.92], [1, 1]])[0], wipe = ramp(0.84, 0.98, u);
    Object.assign(h, { fxL: mix(-0.115, -0.17, k), fzL: mix(0, -0.12, k), fxR: mix(0.115, 0.17, k), fzR: mix(0, 0.07, k), faR: 0.3 });
    body(h, u, k, ['py', 'lean', 'nod', 'fpL', 'fpR'], [[0, 0.93, 0.14, 0.3, 0, 0], [0.1, 0.95, 0, -0.1, 0, 0], [0.16, 0.975, 0.02, -0.4, 0.2, 0.25], [0.7, 0.975, 0.03, -0.42, 0.2, 0.25], [0.8, 0.955, 0.02, 0.05, 0, 0], [0.98, 0.93, 0.2, 0.3, 0, 0],
      [1, 0.93, 0.2, 0.3, 0, 0]]); h.px = k * end * 0.12; h.twist = k * -end * 0.16; h.roll = k * -end * 0.07; h.turn = k * -end * 0.3;
    const P = between([0.2, 0.96, 0.2], between([0, 1.04, -0.36], [0, 1.76, -0.44], up), take), D: V = between([0.1, -0.9, 0.3], [-1, 0, 0], take), L = 1.62, top: V = [P[0], P[1], P[2]], r0 = 0.055, span = 0.96;
    if (c.go > 0.34 && !c.over) {
      const l = Math.hypot(...D), d = D.map((v) => v / l) as V, B = Math.min(0.999, open); x.props.push({ what: 'build-rod', at: top, dir: d, up: [0, 0, 1] });
      const n: V = [-d[1], d[0] * -1, 0]; if (n[1] > 0) { n[0] *= -1; n[1] *= -1; } // the way it hangs
      cloth(x, 'build-hide', (a, b) => { const s = b * L, hung = B * L, q = (a - 0.5) * span * (1 + 0.1 * b * open), wav = 0.03 * open * Math.sin(a * 13 + 1) * b + 0.1 * bump(0.8, 0.05, u) * Math.sin(b * 5), r = r0 * (1 - 0.6 * B), t = (s - hung) / r,
        y = s < hung ? s + 0.02 : hung + 0.02 + r * Math.sin(t) * (1 - 0.2 * Math.min(1, t / 40)), z = s < hung ? wav : r * (1 - Math.cos(t)) * (1 - 0.2 * Math.min(1, t / 40));
      return [top[0] - d[0] * q + n[0] * y, Math.max(0.03, top[1] - d[1] * q + n[1] * y), top[2] - d[2] * q + z + 0.03 * (1 - open)]; });
    }
    const wind = (m: number): V => { const t = u * 70 + m; return [end * 0.46 + m * 0.06 + 0.025 * Math.sin(t), 1.75 + 0.035 * Math.cos(t) * m, -0.4]; }, hold = (m: number): V => [top[0] + m * 0.27 * take, top[1], top[2]], tie = ramp(0, 0.9, Math.abs(end)),
      tug = 0.07 * (bump(0.41, 0.02, u) + bump(0.67, 0.02, u));
    const at = (m: number): V => { const a = between(hold(m), wind(m), tie); a[0] += m * tug + (1 - tie) * h.px * 0.6 * ramp(0.17, 0.2, u); a[2] += 0.09 * ramp(0.68, 0.74, u); const s: V = [m * 0.2, mix(1.6, 0.98, wipe), -0.345]; return between(a, s, ramp(0.76, 0.84, u)); };
    hand(h, 'R', take < 1 ? between([0.2, 0.96, 0.2], at(1), take) : at(1), between([0.1, -0.5, 0.8], between([-0.95, 0.2, -0.15], [-0.5, 0.85, 0], ramp(0.76, 0.84, u)), take), c.over ? 1 - ramp(0, 0.6, c.over) : ramp(0, 0.32, c.go), 0.9 * ramp(0.78, 0.85, u), 0.2);
    hand(h, 'L', at(-1), between([0.95, 0.2, -0.15], [0.5, 0.85, 0], ramp(0.76, 0.84, u)), c.over ? 1 - ramp(0, 0.6, c.over) : ramp(0.5, 0.95, c.go), 0.9 * ramp(0.78, 0.85, u), 0.2);
  },
};
/** An air hole: a stick off the side of the pack, leant into the roof with both hands, worked round and round, and drawn out again in a spill of snow. */
const vent: Act = {
  into: 420, beat: 900, out: 850, least: 1, most: 1, spot: [0.02, 1.42, -0.9], flies: 'ice',
  start: [{ at: 0.35, what: 'grab', say: 'sticks', k: 0.7 }], beats: [{ at: 0.14, what: 'dig', k: 0.8 }, { at: 0.44, what: 'push', k: 0.2 }, { at: 0.8, what: 'pull', k: 0.7 }], end: [{ at: 0.3, what: 'shift', k: 0.4 }],
  pose(h, c, x) {
    const u = c.u, k = ramp(0, 1, c.go), take = ramp(0.34, 0.95, c.go), into = path(u, [[0, 0], [0.18, 0.55], [0.26, 0.6], [0.4, 0.95], [0.66, 1], [0.86, 0.1], [1, 0]])[0], round = swell(0.38, 0.46, 0.6, 0.7, u), a = u * 34;
    Object.assign(h, { fxL: mix(-0.115, -0.16, k), fzL: mix(0, -0.2, k), fxR: mix(0.115, 0.19, k), fzR: mix(0, 0.14, k), faR: 0.4, kL: 0.2, kR: 0.2, fpR: 0.35 * into * k });
    h.py = mix(0.962, 0.93 + 0.02 * into, k); h.pz = k * (0.03 - 0.14 * into); h.lean = k * (0.06 + 0.2 * into); h.nod = k * (0.0 - 0.12 * into + 0.35 * bump(0.86, 0.1, u)); h.twist = k * (-0.14 + 0.2 * into + 0.05 * round * Math.sin(a));
    h.roll = k * 0.03 * round * Math.cos(a); h.turn = k * 0.4 * bump(0.86, 0.08, u);
    const S: V = [0.02, 1.42, -0.9], dir: V = [0.05 * round * Math.sin(a), 0.14 + 0.05 * round * Math.cos(a), -1], l = Math.hypot(...dir), tip = 0.04 - 0.42 * into, at = [0, 1, 2].map((i) => S[i] - dir[i] / l * (0.72 + tip)) as V,
      p = between([0.24, 1.0, 0.2], at, take), d = between([0.1, -0.8, 0.5], dir, take);
    if (c.go > 0.33) x.props.push({ what: 'build-stick', at: p, dir: d, up: [0, 1, 0] }); const D = on([0, 0, 0], d, 1); hand(h, 'R', on(p, D, -0.02), D, ramp(0, 0.32, c.go), 0, 0.2); hand(h, 'L', on(p, D, 0.3), D, ramp(0.5, 0.95, c.go), 0, 0.1);
    for (const [i, t0, X] of [[0, 0.2, 0], [1, 0.5, -0.08], [2, 0.8, 0.06]] as const) { const f = (u - t0) / 0.2 * (i === 2 ? 1 : 0.8); if (f > 0 && f < 1.25 && c.go > 0.9) x.props.push({ what: 'build-snow', at: [X, 1.36 - 0.9 * f * f, -0.86 + 0.16 * f], size: 0.45 + 0.15 * i }); }
  },
};
const all: Record<string, Act> = {
  'build-raise': raise, 'build-thatch': laying(false), 'build-debris': laying(true), 'build-rack': shears, 'build-cache': post, 'build-cairn': cairn, 'build-pitch': pitch,
  'build-sill': heave(-0.02), 'build-log': heave(0.46), 'build-loghigh': heave(0.96), 'build-notch-low': notch(0.6), 'build-notch': notch(1.08), 'build-rafter': rafter, 'build-chink': chink,
  'build-heap': heaping('build-shovel', 'new'), 'build-heap-bark': heaping('build-slab', 'new'), 'build-heap-on': heaping('build-shovel', 'heap'), 'build-heap-on-bark': heaping('build-slab', 'heap'),
  'build-mend': heaping('build-shovel', 'roof'), 'build-mend-bark': heaping('build-slab', 'roof'), 'build-hollow': hollow,
  'build-lash-down': lashing, 'build-tarp-over': tarpOver, 'build-door-pull': doorPull(1), 'build-door-open': doorPull(-1), 'build-door-push': doorPush, 'build-hang': hang, 'build-vent': vent,
};
/** All of them, the body following the hands. */
export const acts: Record<string, Act> = Object.fromEntries(Object.entries(all).map(([n, a]) => [n, { ...a, pose(h, c, x) { a.pose(h, c, x); follow(h, x); } }]));
/** What each kind of shelter is begun with; for a cabin, what's done to it from then on is by how far it's come. */
const BEGIN: Record<string, string> = { leanto: 'build-pitch', debris: 'build-debris', aframe: 'build-raise', cabin: 'build-sill', rack: 'build-rack', cache: 'build-cache', cairn: 'build-cairn' };
const CABIN = ['build-sill', 'build-log', 'build-notch-low', 'build-loghigh', 'build-notch', 'build-loghigh', 'build-notch', 'build-rafter', 'build-chink', 'build-chink'];
export function pick(j: Job): string | null {
  const says = j.label ?? '', done = Number(/(\d+)% done/.exec(says)?.[1] ?? 0), scoop = j.has('shovel') ? '' : '-bark';
  if (j.id === 'build-quinzhee') return 'build-heap' + scoop; if (j.id.startsWith('build-')) return BEGIN[j.id.slice(6)] ?? null;
  switch (j.id) {
    case 'work': {
      if (/quinzhee/i.test(says)) return /hollow/i.test(says) ? 'build-hollow' : 'build-heap-on' + scoop;
      if (/cabin/i.test(says)) { const n = CABIN[Math.min(9, Math.floor(done / 10))]; return n.startsWith('build-notch') && !j.has('axe') ? (done < 34 ? 'build-log' : 'build-loghigh') : n; }
      return /a-?frame/i.test(says) ? (done < 34 ? 'build-raise' : 'build-thatch') : /debris/i.test(says) ? 'build-thatch' : /lean/i.test(says) ? 'build-pitch' : /rack/i.test(says) ? 'build-rack' : /cache/i.test(says) ? 'build-cache' : /cairn/i.test(says) ? 'build-cairn' : null;
    }
    case 'upkeep': return /snow on|sagging/i.test(says) ? 'build-mend' + scoop : 'build-chink';
    case 'lash': return 'build-lash-down'; case 'tarproof': return 'build-tarp-over'; case 'curtain': return 'build-hang'; case 'vent': return 'build-vent';
    // It opens outwards: from inside you push it open and pull it shut.
    case 'door': return /open/i.test(says) === j.inside ? 'build-door-push' : j.inside ? 'build-door-pull' : 'build-door-open';
  }
  return null;
}
