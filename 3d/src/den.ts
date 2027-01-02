/**
 * A debris hut or an A-frame from inside (room.ts): how high its roof is over any place, for the eye and for you to keep under; what it's built of, seen from beneath; and the country outside
 * its open end. Such a hut is open from the ground to the ridge, so you see the ground before it too: the picture of the country (World3D.lookOut) is taken from just inside the mouth and
 * laid out on the ground and on a far screen from there, so that as you move about the ground stays where it is and near things go by far ones. Looks only.
 */
import * as THREE from 'three';
import { boughWall, type CampMats } from './camp';
import type { Kind, Plan } from './indoors';
import { type Build, type Grain, mix, rand } from './kit';
import { looseLeaves } from './raked';

type V = [number, number, number];

/** Where the picture of the country is taken from: this far inside the mouth, this high over the floor (metres), and looking this far down (radians). It takes in this much across and up (the tangent of half the angle). */
export const MOUTH = { in: 0.3, high: 1.0, tilt: 0.27, across: 1.75, up: 1, w: 2048 };
/** How much higher the ridge of a debris hut is than its foot end: that's this high (metres). */
export const FOOT = 0.58;
/** How far out before the mouth the floor itself goes, before it's the country's own ground. A debris hut's fire is out there. */
export const SILL: Record<Kind, number> = { cabin: 0, aframe: 0.3, debris: 1.25 };

/** How high the roof is over a place on the floor (metres); nothing's over you once you're out from under it. */
export function roofOver(kind: Kind, P: Plan, x: number, z: number): number {
  if (kind === 'cabin' || z > P.d / 2 + 0.3) return 9;
  const ridge = kind === 'aframe' ? P.h : mix(P.h, FOOT, Math.max(0, P.d / 2 - z) / P.d);
  return ridge * Math.max(0, 1 - Math.abs(x) / (P.w / 2));
}
/** How far to either side you can go there and still have `high` metres over you. */
export const widthAt = (kind: Kind, P: Plan, z: number, high: number): number => { const r = roofOver(kind, P, 0, z); return r > 8 ? 9 : P.w / 2 * Math.max(0, 1 - high / r); };

/** The ground before the mouth and a far screen all about it, for `outMat`. */
export function outside(kind: Kind, P: Plan): THREE.BufferGeometry {
  const z0 = P.d / 2 + SILL[kind] - 0.55, R = 26, n = 24, pos: number[] = [], ix: number[] = [];
  // A fan of ground from the sill out to the foot of the screen, and the screen standing on that.
  for (let i = 0; i <= n; i++) { const a = mix(-1.95, 1.95, i / n), s = Math.sin(a), c = Math.cos(a), near: [number, number] = [mix(-7, 7, i / n), z0]; pos.push(near[0], 0.006, near[1], s * R, 0.006, z0 + Math.max(0, c) * R + 0.01, s * R, 20, z0 + Math.max(0, c) * R + 0.01); }
  for (let i = 0; i < n; i++) for (const q of [0, 1]) { const a = i * 3 + q, b = a + 3; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}
/** What lays the picture of the country on that: `seen`, `wide`, `halves`, `edge` and `gain` are RoomMats.view's own. `from` is where it was taken from and `tilt` the cosine and sine of how far down it looked; `sill`: where the floor gives way to it. `fire`: where the fire is over x and z, and how much of its light falls out there. */
export function outMat(view: THREE.ShaderMaterial): THREE.ShaderMaterial {
  const { seen, wide, halves, edge, gain } = view.uniforms;
  return new THREE.ShaderMaterial({
    uniforms: { seen, wide, halves, edge, gain, from: { value: new THREE.Vector3() }, tilt: { value: new THREE.Vector2(1, 0) }, sill: { value: 0 }, fire: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D seen; uniform vec2 wide, edge, tilt; uniform float halves, gain, sill; uniform vec3 from, fire; varying vec3 at;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
      void main() {
        vec3 to = at - from; to = vec3(to.x, to.y * tilt.x + to.z * tilt.y, to.z * tilt.x - to.y * tilt.y);
        vec2 q = clamp(vec2(-to.x, to.y) / max(to.z, 0.05 * length(to)) / wide * 0.5 + 0.5, 0.0, 1.0);
        float which = min(floor(q.x * halves), halves - 1.0);
        vec2 uv = clamp(vec2(q.x * halves - which, q.y), edge, 1.0 - edge);
        vec3 c = texture2D(seen, vec2(uv.x, (uv.y + which) / halves)).rgb * gain;
        float low = 1.0 - smoothstep(0.0, 0.4, at.y), d = distance(at.xz, fire.xy);
        c += (c * 1.6 + 0.05) * vec3(1.0, 0.52, 0.2) * low * fire.z / (1.0 + 1.1 * d * d);
        // It comes in over the floor in tongues: trodden earth, needles and what you've carried in on your feet.
        float lie = at.z - sill + 0.34 * (n(at.xz * 2.3) - 0.5) + 0.2 * (n(at.xz * 7.1 + 4.0) - 0.5) + 0.08 * (n(at.xz * 23.0) - 0.5);
        gl_FragColor = vec4(c, max(1.0 - low, smoothstep(-0.16, 0.2, lie)));
      }`,
  });
}

/** What a hut is built with in here: the room's own floor, wood (peeled and in its bark) and boughs; `cord` lashes two poles where they cross. */
export interface DenKit { floor: THREE.Material; bough: THREE.Material; /** Leaves raked up in a heap, seen from under it (raked.ts). */ heap: THREE.Material; bark: Grain; wood: Grain; M: CampMats; /** The boughs' own picture is here. */ boughs: boolean; cord(b: Build, at: V, r: number, steep?: boolean): void }
/** Boughs packed close behind those you see, over a four-sided patch: the dark between them. */
function packed(b: Build, mat: THREE.Material, pts: [V, V, V, V], col: THREE.ColorRepresentation, lump: number, tiled: boolean): THREE.BufferGeometry {
  const [a, q, c, e] = pts.map((p) => new THREE.Vector3(...p)), g = new THREE.PlaneGeometry(1, 1, 20, 12), p = g.attributes.position, t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3().subVectors(q, a).cross(new THREE.Vector3().subVectors(e, a)).normalize(), uv = g.attributes.uv, wide = a.distanceTo(q), high = a.distanceTo(e);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.5, y = p.getY(i) + 0.5; t.lerpVectors(a, q, x); s.lerpVectors(e, c, x); t.lerp(s, y).addScaledVector(n, -lump * (0.5 + 0.5 * Math.sin(x * 19 + y * 7) * Math.cos(y * 13 + x * 5))); p.setXYZ(i, t.x, t.y, t.z); if (tiled) uv.setXY(i, uv.getX(i) * wide / 1.5, uv.getY(i) * high / 1.5); }
  g.computeVertexNormals(); b.add(mat, g, col); return g;
}
/** An A-frame seen from within: three pairs of poles crossed and lashed under a ridge pole, lighter ones laid along them, boughs over those, and a back wall of boughs stood against sticks. */
export function aframeWithin(b: Build, K: DenKit, { w, d, h }: Plan, id: number) {
  const r = rand(id * 7 + 3), { M } = K, sl = Math.hypot(w / 2, h), nx = h / sl, ny = w / 2 / sl, tone = () => ['#a08a72', '#b09a80', '#8f7b66', '#a8957c'][Math.floor(r() * 4)], col = K.boughs ? new THREE.Color(0.5, 0.45, 0.32) : new THREE.Color('#a5834f'), up = h + 0.02;
  for (const s of [-1, 1]) {
    packed(b, K.bough, s < 0 ? [[-w / 2, 0, d / 2], [-w / 2, 0, -d / 2], [0, up, -d / 2], [0, up, d / 2]] : [[w / 2, 0, -d / 2], [w / 2, 0, d / 2], [0, up, d / 2], [0, up, -d / 2]], col, 0.05, K.boughs);
    if (K.boughs && M.laid) boughWall(b, M, [[s * w / 2, 0, d / 2 + 0.1], [s * w / 2, 0, -d / 2]], [[0, up, d / 2 + 0.1], [0, up, -d / 2]], [-s * nx, -ny, 0], id + s, 3, 1);
    /** A place on the slope: `u` up it from the ground, `z` along it, `q` in from the boughs. */
    const on = (u: number, z: number, q: number): V => [s * (w / 2 * (1 - u) - nx * q), h * u - ny * q, z];
    for (let i = 1; i <= 7; i++) { const u = (i - 0.3 + 0.25 * r()) / 7.6, end = d / 2 + 0.06 + 0.16 * r(); b.log(K.bark, on(u, end, 0.035), on(u + (r() - 0.5) * 0.02, -d / 2 - 0.1, 0.03), 0.032 + 0.008 * r(), tone(), 0.024, 8); }
    for (const z of [d / 2 - 0.03, 0.02, -d / 2 + 0.06]) { const f = on(0, z, 0.1), t = on(1, z, 0.1); b.log(K.bark, [f[0], -0.12, f[2]], [t[0] - s * 0.16, t[1] + 0.14, z + s * 0.05], 0.06, '#cfba9e', 0.046, 10); for (const u of [0.2, 0.47, 0.74]) K.cord(b, on(u, z, 0.07), 0.062); }
  }
  b.log(K.bark, [0, h - 0.05, d / 2 + 0.3], [0, h - 0.07, -d / 2 - 0.1], 0.062, '#a08a72', 0.055, 10);
  for (const z of [d / 2 - 0.03, 0.02, -d / 2 + 0.06]) K.cord(b, [0, h - 0.13, z], 0.11, true);
  // The back: sticks stood from the ground to the slopes, boughs against the outside of them, and one tied across.
  packed(b, K.bough, [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [0.02, up, -d / 2], [-0.02, up, -d / 2]], col, 0.05, K.boughs);
  if (K.boughs && M.laid) boughWall(b, M, [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2]], [[-0.03, up, -d / 2], [0.03, up, -d / 2]], [0, -0.1, 1], id + 7, 2, 1.15);
  for (const x of [-1.02, -0.56, -0.1, 0.42, 0.93]) { const X = x + 0.1 * (r() - 0.5), top = h * (1 - Math.abs(X) / (w / 2)) - 0.06; b.log(K.bark, [X, -0.1, -d / 2 + 0.07], [X * 0.94, top, -d / 2 + 0.05], 0.027, tone(), 0.018, 7); }
  b.log(K.bark, [-0.95, 0.78, -d / 2 + 0.12], [0.98, 0.84, -d / 2 + 0.12], 0.03, tone(), 0.024, 8); for (const x of [-0.9, 0.9]) K.cord(b, [x, 0.8 + 0.02 * x, -d / 2 + 0.1], 0.055);
}
/** The floor: earth trodden hard, out over the sill. */
export function floorWithin(b: Build, K: DenKit, kind: Kind, { w, d }: Plan) {
  const out = SILL[kind] + 0.3, g = new THREE.PlaneGeometry(w + 1.6, d + out, 16, 20).rotateX(-Math.PI / 2).translate(0, 0, out / 2); b.add(K.floor, g, '#5c5145');
}
/** A debris hut seen from within: a ridge pole from the crossed poles at its mouth down to the ground behind, ribs leant on it from both sides, and the heap of boughs and leaves held out by them. */
export function debrisWithin(b: Build, K: DenKit, { w, d, h }: Plan, id: number) {
  const r = rand(id * 7 + 3), { M } = K, tone = () => ['#a08a72', '#b09a80', '#8f7b66', '#a8957c'][Math.floor(r() * 4)], col = K.boughs ? new THREE.Color(0.55, 0.46, 0.3) : new THREE.Color('#a5834f'), ridge = (z: number) => mix(h, FOOT, (d / 2 - z) / d);
  for (const s of [-1, 1]) {
    // What's heaped over it shows between its ribs: leaves, held up by sticks laid across them, the odd one let through.
    const L = M.laid, skin = packed(b, L ? K.heap : K.bough, s < 0 ? [[-w / 2, 0, d / 2], [-w / 2, 0, -d / 2], [0, FOOT, -d / 2], [0, h, d / 2]] : [[w / 2, 0, -d / 2], [w / 2, 0, d / 2], [0, h, d / 2], [0, FOOT, -d / 2]], L ? '#62523b' : col, 0.06, !L && K.boughs);
    const at = (u: number, z: number, q: number): V => [s * (w / 2 * (1 - u) - 0.72 * q), ridge(z) * u - 0.69 * q, z];
    if (L) {
      b.add(L.leaves, looseLeaves(skin, 5200, id + s, () => false, [], 0.64));
      for (let i = 0; i < 9; i++) { const u = (i + 0.5 + 0.5 * (r() - 0.5)) / 9.6, z0 = d / 2 + 0.08, z1 = -d / 2 + 0.1 + 0.9 * r() * (i % 3 ? 1 : 0), bow = () => 0.05 * (r() - 0.5), m: V[] = [0, 0.33, 0.67, 1].map((f) => at(u + bow(), mix(z0, z1, f), 0.012 + 0.014 * r())); for (let k = 0; k < 3; k++) b.log(K.bark, m[k], m[k + 1], 0.012 + 0.008 * r(), tone(), 0.011, 6); }
    }
    for (let i = 0; i < 11; i++) { const z = d / 2 - 0.12 - i * (d - 0.25) / 10 + (r() - 0.5) * 0.06, y = ridge(z); b.log(K.bark, [s * (w / 2 - 0.05), -0.08, z + (r() - 0.5) * 0.14], [-s * 0.03, y + 0.02, z], 0.026 + 0.008 * r(), tone(), 0.018, 7); }
  }
  b.log(K.wood, [0, h - 0.02, d / 2 + 0.22], [0, FOOT - 0.1, -d / 2 - 0.05], 0.05, '#a5937c', 0.04, 12);
  // The crossed poles at the mouth that hold it up.
  for (const s of [-1, 1]) b.log(K.bark, [s * 0.5, -0.1, d / 2 + 0.06 + s * 0.03], [-s * 0.1, h + 0.2, d / 2 + 0.02 + s * 0.03], 0.045, '#e6d2b4', 0.036, 10);
  K.cord(b, [0, h - 0.02, d / 2 + 0.03], 0.085, true);
}
