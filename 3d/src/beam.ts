/**
 * The headlamp's beam in the air (#316): snow, rain and mist throw its light back at you, so in thick weather there's a soft brightness before you that falls off
 * into the dark, and in clear night air nothing. It's no cone with a skin: each point works out how much of its line of sight lies in the lamp's light and how strong
 * that is there. What it ends on isn't known (nothing here can read how far off things are, and drawing them once more would cost too much), so it's drawn in a few
 * sheets one behind another, each with the light between it and the next: a trunk hides those behind it, and the ground, which is known, ends the light before it is met.
 * The flakes have a light of their own (falling.ts); this is all that's too small or too far off to be seen one by one. Looks only.
 */
import * as THREE from 'three';
import { clamp, mix, rand } from './kit';

/** What's in the air: snow and rain as they're drawn, how much of a blizzard it is, 0..1 each, and how thick the mist lies at the lake's level, per metre (U.mist). */
export interface Air { snow: number; rain: number; storm: number; mist: number }
/** How much of it there is to light up: what falls is everywhere, mist lies low; and how much of the light each metre of it takes away. Clear air has nothing in it to see. */
export function beamIn(a: Air): { falling: number; low: number; lost: number } {
  const falling = 0.7 * a.snow + 0.55 * a.storm + 0.16 * a.rain, low = 14 * a.mist; return { falling, low, lost: 0.02 + 0.1 * falling + 0.05 * low };
}

/** How far along it there's light enough to see (metres); how many sheets it takes, by pace step, and through your own eyes, where each fills the screen; and how near the eye they start. */
const REACH = 13, SHEETS = [8, 8, 8, 4, 4, 0, 0], OWN = 4, NEAREST = 0.6;
/** Points round the lamp's cone, for where its sheets have to reach to. */
const ROUND = 10;

/** One sheet, as the eye has it (looking down -z): how far off it stands and the next one does, and how far it reaches, left, down, right and up. */
export interface Sheet { z: number; next: number; box: [number, number, number, number] }
/** The sheets that take in the light of a lamp at `at` that shines the way `way` (a unit), `wide` to each side of it (radians) and `far` along it: `n` of them or none, closest together by the lamp, where the light is. */
export function sheets(at: THREE.Vector3, way: THREE.Vector3, wide: number, far: number, n: number): Sheet[] {
  const side = new THREE.Vector3(Math.abs(way.y) < 0.9 ? 0 : 1, Math.abs(way.y) < 0.9 ? 1 : 0, 0).cross(way).normalize(), up = new THREE.Vector3().crossVectors(way, side), r = far * Math.tan(wide) / Math.cos(Math.PI / ROUND), ring: THREE.Vector3[] = [];
  for (let i = 0; i < ROUND; i++) { const a = i / ROUND * Math.PI * 2; ring.push(at.clone().addScaledVector(way, far).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)); }
  const all = [at, ...ring], from = Math.max(NEAREST, Math.min(...all.map((p) => -p.z))), to = Math.max(...all.map((p) => -p.z)); if (to <= from + 0.01) return [];
  const u = (z: number) => Math.asinh((z + at.z) / 0.8), a = u(from), b = u(to), out: Sheet[] = [], z = (i: number) => (i <= 0 ? from : i >= n ? to : 0.8 * Math.sinh(mix(a, b, i / n)) - at.z);
  for (let i = 0; i < n; i++) {
    const s: Sheet = { z: z(i), next: z(i + 1), box: [Infinity, Infinity, -Infinity, -Infinity] }, B = s.box;
    const take = (p: THREE.Vector3) => { const k = s.z / -p.z, x = p.x * k, y = p.y * k; B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], y); };
    /** An edge of the cone, as much of it as lies between this sheet and the next. */
    const edge = (p: THREE.Vector3, q: THREE.Vector3) => { const d = p.z - q.z, t0 = d ? (p.z + s.z) / d : -p.z >= s.z && -p.z <= s.next ? 0 : 2, t1 = d ? (p.z + s.next) / d : 1, lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(1, Math.max(t0, t1)); if (lo > hi) return; take(E.lerpVectors(p, q, lo)); take(E.lerpVectors(p, q, hi)); };
    ring.forEach((p, k) => { edge(at, p); edge(p, ring[(k + 1) % ROUND]); }); if (B[0] < B[2]) out.push(s);
  }
  return out;
}
const E = new THREE.Vector3();

/** Where it's looked how high the ground is, before the lamp: so many metres on, and as many to each side of that for each. */
const ON = [1, 2.2, 4, 6.5, 9], ASIDE = [-0.4, 0, 0.4];
/** The flat piece of ground that lies closest to the land in the lamp's light (`x`, `y`, `z`: which way it faces, not a unit; `w`: how far down it lies), most by what's near. `floor`: how high the land is; water lies at 0. */
export function groundUnder(at: THREE.Vector3, way: THREE.Vector3, floor: (x: number, z: number) => number, out: THREE.Vector4): THREE.Vector4 {
  const l = Math.hypot(way.x, way.z) || 1, dx = way.x / l, dz = way.z / l; let n = 0, X = 0, Z = 0, Y = 0, XX = 0, ZZ = 0, XZ = 0, XY = 0, ZY = 0;
  for (const d of ON) for (const s of ASIDE) { const x = dx * d - dz * d * s, z = dz * d + dx * d * s, y = Math.max(0, floor(at.x + x, at.z + z)), w = 1 / d; n += w; X += x * w; Z += z * w; Y += y * w; XX += x * x * w; ZZ += z * z * w; XZ += x * z * w; XY += x * y * w; ZY += z * y * w; }
  X /= n; Z /= n; Y /= n; const a = XX / n - X * X, b = XZ / n - X * Z, c = ZZ / n - Z * Z, p = XY / n - X * Y, q = ZY / n - Z * Y, k = a * c - b * b, gx = (p * c - q * b) / k, gz = (q * a - p * b) / k;
  return out.set(-gx, 1, -gz, -(Y - gx * (X + at.x) - gz * (Z + at.z)));
}

/** How it's to be drawn: the pace step, whether graphics are set to fast, whether less motion is wanted, and whether it's seen through your own eyes (a hunt). */
export interface Look { level: number; fast: boolean; still: boolean; own: boolean }

export class Beam {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private at: THREE.BufferAttribute; private on: THREE.BufferAttribute;
  private lamp = new THREE.Vector3(); private way = new THREE.Vector3(); private v = new THREE.Vector3();

  constructor() {
    const most = Math.max(...SHEETS), g = new THREE.BufferGeometry(), ix: number[] = []; for (let i = 0; i < most; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    this.at = new THREE.BufferAttribute(new Float32Array(most * 12), 3).setUsage(THREE.DynamicDrawUsage); this.on = new THREE.BufferAttribute(new Float32Array(most * 8), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.at); g.setAttribute('on', this.on); g.setIndex(ix); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
      uniforms: { lamp: { value: new THREE.Vector3() }, way: { value: new THREE.Vector3(0, 0, -1) }, rim: { value: new THREE.Vector2(0.8, 0.95) }, air: { value: new THREE.Vector3() }, ground: { value: new THREE.Vector4(0, 1, 0, 0) }, near: { value: new THREE.Vector2(0.8, 3) }, flow: { value: new THREE.Vector3() }, rough: { value: 0 }, k: { value: 0 } },
      vertexShader: 'attribute vec2 on; varying vec3 at; varying vec2 to; void main() { at = position; to = on; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 lamp, way, air, flow; uniform vec2 rim, near; uniform vec4 ground; uniform float rough, k; varying vec3 at; varying vec2 to;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p), j = mod(i + 1.0, 64.0); i = mod(i, 64.0); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(vec2(j.x, i.y)), f.x), mix(h21(vec2(i.x, j.y)), h21(j), f.x), f.y); } // over and over every 64, so that what drifts by never has to jump
        /** How much of the lamp's light gets to a place: less toward the rim of it, none far off, and it only starts to show an arm's length before the lamp. */
        float gets(vec3 q) { float s = dot(q, way), r = length(q); float e = smoothstep(rim.x, rim.y, s / max(r, 0.01)); return e * e * smoothstep(0.1, 1.5, s) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.6).toFixed(1)}, s) * exp(-air.z * r); }
        void main() {
          // From this sheet to the next along the line of sight, or to the ground if that's sooner (a little over it, for it isn't as flat as that).
          vec3 d = at - cameraPosition; float a = length(d), b = a * to.x; d /= a;
          float high = dot(ground.xyz, cameraPosition) + ground.w - 0.06, down = -dot(ground.xyz, d); if (down > 0.0) b = min(b, high / down);
          if (b <= a) discard;
          // The lamp's light thins out with the square of how far it has come, and that adds up to an angle: the one this piece of the way is seen under from the lamp. (Softened by the lamp, where there's a hand's breadth of air and not a blaze.)
          vec3 o = cameraPosition - lamp; float mid = -dot(o, d), off = sqrt(max(dot(o, o) - mid * mid, 0.0) + 3.0), u = atan((a - mid) / off), v = atan((b - mid) / off), t = clamp(mid + off * tan(0.5 * (u + v)), a, b);
          vec3 p = cameraPosition + d * t, q = o + d * t; float onward = max(0.0, -dot(q, d) / max(length(q), 0.01));
          float lit = (v - u) / off * 0.5 * (gets(o + d * (mid + off * tan(mix(u, v, 0.21)))) + gets(o + d * (mid + off * tan(mix(u, v, 0.79))))) * exp(-air.z * t) * smoothstep(near.x, near.y, t) * mix(1.0, 0.35, onward * onward); // looking into the lamp it would dazzle, and hide you
          // What falls is everywhere; mist lies over the lake and the low ground, a little of it higher up (kit.ts).
          float much = air.x + air.y * (0.85 * smoothstep(2.7, 0.7, p.y) + 0.22 * exp(-max(p.y, 0.0) * 0.22));
          if (rough > 0.0) { vec3 w = p - flow; float n = vnoise(vec2(w.x * 0.55 + w.z * 0.2, w.y * 0.9 + w.z * 0.6)) * 0.62 + vnoise(vec2(w.x * 1.5 - w.z * 0.5, w.y * 2.3 + w.z * 1.7) + 7.0) * 0.38; much *= 1.0 + rough * (n * 2.0 - 1.0) * 1.5; }
          float g = (h21(gl_FragCoord.xy * 0.37 + to.y) - 0.5) / 255.0; // each sheet is fainter than the screen has steps for: scattered, they add up right
          gl_FragColor = vec4(max(vec3(0.85, 0.92, 1.0) * lit * much * k + g, 0.0), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; this.mesh.visible = false;
  }

  /** `lamp`: the headlamp, and `lit` how bright it burns, 0..1. `floor`: how high the ground is at a place, metres. */
  update(dt: number, lamp: THREE.SpotLight, lit: number, air: Air, cam: THREE.Camera, floor: (x: number, z: number) => number, o: Look) {
    const { falling, low, lost } = beamIn(air), n = o.fast ? 0 : Math.min(SHEETS[o.level] ?? 0, o.own ? OWN : 99), u = this.mesh.material.uniforms, fine = o.level < 3 && !o.still;
    // What makes it uneven goes by with the wind (from the east), and sinks as it falls.
    if (o.still) u.flow.value.set(0, 0, 0); else { const f = u.flow.value as THREE.Vector3; f.x = (f.x - dt * (0.25 + 1.2 * air.snow + 5.5 * air.storm)) % 1280; f.y = (f.y - dt * (0.5 * air.snow + 0.5 * air.storm + 1.5 * air.rain)) % 640; }
    if (!(this.mesh.visible = n > 0 && lit > 0.01 && falling + low > 0.01)) return;
    const at = u.lamp.value.copy(lamp.position), way = u.way.value.copy(lamp.target.position).sub(at).normalize(), eye = cam.matrixWorldInverse;
    u.rim.value.set(Math.cos(lamp.angle), Math.cos(lamp.angle * (1 - lamp.penumbra))); u.air.value.set(falling, low, lost); u.rough.value = fine ? clamp(0.3 + 0.3 * air.storm - 0.15 * air.rain) : 0;
    // On a hunt what matters is what stands out there: the air right before your eyes stays dark, and the rest is fainter.
    u.near.value.set(o.own ? 2 : 0.8, o.own ? 7 : 3); u.k.value = lit * BRIGHT * (o.own ? 0.5 : 1); groundUnder(at, way, floor, u.ground.value);
    const S = sheets(this.lamp.copy(at).applyMatrix4(eye), this.way.copy(way).transformDirection(eye), lamp.angle, REACH, n), v = this.v;
    S.forEach((s, i) => { const [l, d, r, t] = s.box; [[l, d], [r, d], [r, t], [l, t]].forEach(([x, y], k) => { v.set(x, y, -s.z).applyMatrix4(cam.matrixWorld); this.at.setXYZ(i * 4 + k, v.x, v.y, v.z); this.on.setXY(i * 4 + k, s.next / s.z, SEEDS[i]); }); });
    this.at.needsUpdate = this.on.needsUpdate = true; this.mesh.geometry.setDrawRange(0, S.length * 6);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
/** How bright it is. */
const BRIGHT = 2.1;
const SEEDS = ((r) => Array.from({ length: 8 }, () => r() * 60))(rand(17));
