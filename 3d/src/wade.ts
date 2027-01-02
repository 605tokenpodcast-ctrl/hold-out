/**
 * Standing in shallow water: the rings that run out from each step over a bog's black pools and over a creek, you upside down in a pool, and how wet your boots are of it. One
 * small sheet lies on the water round you (on nothing where there is none), and adds to what's drawn under it. Where the bottom is, land.ts says (`Land.pooled`). Looks only.
 */
import * as THREE from 'three';
import { Tile } from '../../src/sim/world';
import { S, clamp, ease, patch } from './kit';
import { MIRRORED, type Land } from './land';

/** The sheet: so many squares a side, each so wide (metres), and how far you go from its middle before it's laid out afresh. */
const SIDE = 34, CELL = 0.17, STRAY = 0.9;
/** How many rings there can be at once, how long one is seen (seconds), and how fast it runs out (metres a second). */
const RINGS = 8, LAST = 2.6, RUN = 0.42;

export class Wade {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  /** Each ring: where it began, how old it is, and how high it was (0: none). */
  readonly rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 99, 0)); private next = 0;
  /** How high up your boots they're wet (metres from the sole), and how wet still, 0..1. */
  readonly boots = new THREE.Vector2(0, 0);
  private at = { x: 1e9, z: 1e9 }; private any = false; private was = ''; private feet = new THREE.Vector4(); private own = new THREE.Vector4();

  constructor(private land: Land, private creek: (x: number, y: number) => boolean, tex: { ground: THREE.Texture }) {
    const n = (SIDE + 1) ** 2, g = new THREE.BufferGeometry(), up = new Float32Array(n * 3), index: number[] = []; for (let k = 0; k < n; k++) up[k * 3 + 1] = 1;
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const a = j * (SIDE + 1) + i, b = a + SIDE + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('aWater', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(index);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
    // (White, to know how much sun gets there: that isn't seen.) What it adds comes ready weighed, and its alpha is how much it hides of what was there.
    mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.mesh = new THREE.Mesh(g, patch(mat, {
      key: 'wade', uniforms: { uRings: { value: this.rings }, uOwn: { value: this.own }, uFeet: { value: this.feet }, uMarks: land.wu.uMarks, uSize: land.wu.uSize, uGrain: { value: tex.ground } },
      vpars: 'attribute vec2 aWater; varying vec2 vWater;', vmain: 'vWater = aWater;',
      pars: `varying vec2 vWater; uniform vec4 uRings[${RINGS}]; uniform vec4 uOwn, uFeet; uniform sampler2D uMarks, uGrain; uniform vec2 uSize; float wHide = 0.0; ${MIRRORED}
        float shows(vec3 n, vec3 to, float sky) { float f = 1.0 - max(0.0, dot(n, to)); f *= f * f * f * f; return (0.02 + 0.9 * f) * mix(0.10, 1.0, sky); }`,
      glow: `{
        vec3 to = uEye - vWP; float d = length(to); to /= d; vec2 lean = vec2(0.0);
        for (int i = 0; i < ${RINGS}; i++) { vec4 R = uRings[i]; if (R.w <= 0.0) continue;
          vec2 p = vWP.xz - R.xy; float r = max(length(p), 0.01), x = r - 0.06 - ${RUN.toFixed(2)} * R.z, wide = 0.10 + 0.05 * R.z;
          lean += p / r * R.w * sin(x * 62.0 / (1.0 + 0.25 * R.z)) * exp(-x * x / (wide * wide)) * exp(-1.5 * R.z) * smoothstep(${LAST.toFixed(1)}, 1.6, R.z) * smoothstep(0.02, 0.10, r); }
        // You, upside down: legs from where your feet are up to the hips, the coat, and your head.
        vec2 away = -normalize(to.xz + 1e-4), o = uOwn.xy - vWP.xz + lean * 1.2; float t = dot(o, away), side = dot(o, vec2(away.y, -away.x)), high = t * to.y / max(0.05, length(to.xz)), me = 0.0;
        if (uOwn.z > 0.0 && t > -0.2) {
          vec2 f = vec2(dot(uFeet.xy - vWP.xz, vec2(away.y, -away.x)), dot(uFeet.zw - vWP.xz, vec2(away.y, -away.x))); float k = clamp(high / 0.85, 0.0, 1.0), e = 0.03 + 0.02 * k;
          vec2 leg = mix(f, vec2(side) + sign(f - side) * 0.09, k); me = high < 0.9 ? max(smoothstep(0.075 + e, 0.075, abs(leg.x)), smoothstep(0.075 + e, 0.075, abs(leg.y))) * smoothstep(-0.25, -0.02, high) : 0.0;
          float half2 = 0.25 - 0.05 * smoothstep(0.8, 1.1, high) + 0.05 * smoothstep(1.1, 1.3, high); me = max(me, smoothstep(half2 + 0.04, half2 - 0.02, abs(side)) * smoothstep(0.70, 0.80, high) * smoothstep(1.56, 1.44, high + 1.6 * side * side)); me = max(me, smoothstep(1.0, 0.8, length(vec2(side / 0.13, (high - 1.64) / 0.19))));
        }
        vec3 n = normalize(vec3(-lean.x, 1.0, -lean.y)), seen = reflect(-to, n); float calm = mirrored(vWP.xz, to), was = shows(vec3(0.0, 1.0, 0.0), to, calm), now = shows(n, to, (1.0 - 0.95 * me * vWater.x) * (abs(lean.x) + abs(lean.y) > 0.003 ? mirrored(vWP.xz, normalize(vec3(-seen.x, max(0.02, seen.y), -seen.z))) : calm)), here = max(vWater.x, 0.4 * vWater.y), sun = min(1.0, dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(uSunC, vec3(0.33)), 0.004));
        float more = now - was; wHide = here * clamp(-more / max(was, 1e-3), 0.0, 0.92);
        outgoingLight = here * max(more, 0.0) * uSkyC + uSunC * sun * here * min(1.0, 20.0 * length(lean)) * pow(max(0.0, dot(n, normalize(to + uSunD))), 260.0) * 0.5;
        diffuseColor.a = wHide; }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; this.mesh.receiveShadow = true;
  }

  /** How deep water stands over where a foot goes (tiles; metres). */
  deep(x: number, y: number): number { const L = this.land; return L.wu.uIce.value > 0 ? 0 : this.creek(x, y) ? clamp(L.relief.creekAt(x, y) - L.relief.at(x, y), 0, 0.6) : L.pooled(x, y); }
  /** A foot has come down (metres), at so many metres a second. */
  step(x: number, z: number, v: number) {
    const deep = this.deep(x / S, z / S); if (deep < 0.03) return false;
    this.rings[this.next].set(x, z, 0, (0.10 + 0.07 * Math.min(2, v)) * ease(0.02, 0.10, deep)); this.next = (this.next + 1) % RINGS; return true;
  }
  /** `you`: where you are (metres), or null if you aren't to be seen there. */
  update(dt: number, you: { x: number; z: number } | null, feet?: readonly { x: number; z: number }[]) {
    for (const r of this.rings) if (r.w > 0) { r.z += dt; if (r.z > LAST) r.w = 0; }
    const B = this.boots; B.y = Math.max(0, B.y - dt / 110); if (!B.y) B.x = 0;
    if (!you) { this.mesh.visible = false; return; }
    for (const f of feet ?? [you]) { const d = this.deep(f.x / S, f.z / S); if (d > 0.03) { B.x = B.y > 0.02 ? Math.max(B.x, d) : d; B.y = 1; } }
    const key = `${this.land.wu.uIce.value > 0}`; if (Math.hypot(you.x - this.at.x, you.z - this.at.z) > STRAY || key !== this.was) { this.was = key; this.lay(you.x, you.z); }
    this.own.set(you.x, you.z, 1, 0); const [l, r] = feet ?? [you, you]; this.feet.set(l.x, l.z, r.x, r.z); this.mesh.visible = this.any;
  }
  /** Lays the sheet out on what water there is round a place. */
  private lay(x: number, z: number) {
    const { land } = this, R = land.relief; this.at.x = x; this.at.z = z; this.any = false; if (land.wu.uIce.value > 0) return; const x0 = Math.round(x / CELL - SIDE / 2) * CELL, z0 = Math.round(z / CELL - SIDE / 2) * CELL;
    // (Mostly there's none near, and then it needn't be gone over.)
    let near = false; for (let b = -3; b <= 3 && !near; b++) for (let a = -3; a <= 3; a++) { const u = (x + a) / S, v = (z + b) / S; if (R.boggy(Math.floor(u * 2), Math.floor(v * 2)) || R.pits.in(Math.floor(u * 2), Math.floor(v * 2)) || this.creek(u, v)) { near = true; break; } }
    if (!near) return; const g = this.mesh.geometry, P = g.attributes.position as THREE.BufferAttribute, W = g.attributes.aWater as THREE.BufferAttribute;
    for (let j = 0, k = 0; j <= SIDE; j++) for (let i = 0; i <= SIDE; i++, k++) {
      const px = x0 + i * CELL, pz = z0 + j * CELL, u = px / S, v = pz / S, brook = this.creek(u, v), pool = brook ? 0 : land.pooled(u, v); if (pool || brook) this.any = true;
      P.setXYZ(k, px, (brook ? R.creekAt(u, v) : R.at(u, v)) + 0.008, pz); W.setXY(k, ease(0.005, 0.06, pool), +brook);
    }
    P.needsUpdate = W.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
