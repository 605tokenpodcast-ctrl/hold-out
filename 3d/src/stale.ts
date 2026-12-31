/**
 * Stale, smoky air in a shut cabin (#268). The rules say how stale it is (`stale` on the cabin); here it hangs in flat sheets under the rafters, as smoke does in a room
 * nobody opens, and comes down lower the thicker it gets. It's in the room and not on the lens: what's near you stands clear of it, and it has the light of whatever is
 * by it. The daylight that falls in at the door or the window shows in it as a shaft; and in fresh air too (#316), as the ghost of one, with a little dust adrift in it. Looks only.
 */
import * as THREE from 'three';
import { U, clamp, ease, mix } from './kit';

/** How thick the smoke is at a height (metres), 0..1, in air this stale: nothing low down till it's bad, and never much at the floor. */
export function smokeAt(y: number, stale: number): number { const s = clamp(stale), low = 2 - 1.9 * s; return s && s ** 0.75 * ease(low, low + mix(1.3, 2.4, s), y); }

/** Its sheets: how high each hangs, and how much of the smoke is in it. None is at the height of your eyes, where it would be a line across the room. */
const SHEETS = [{ y: 1.12, deep: 0.22 }, { y: 1.95, deep: 0.23 }, { y: 2.26, deep: 0.23 }, { y: 2.58, deep: 0.26 }] as const;
/** On devices short of time only these are drawn, each with its neighbour's smoke in it. */
const FEW = [1, 3] as const;
/** How bright the shaft is in fresh air at its plainest, beside half for the thickest smoke. */
const FRESH = 0.19;
/** Seconds for the air to go from fresh to as thick as it gets, or back, as it's shown: the rules' clock can jump by an hour at a time. */
const SLOW = 1.8;
/** And between them, everywhere, a little that only tells across the room: the scene's own haze, which a room has for its shaders' sake (room.ts) and which does nothing in fresh air. It starts this far off, and at its worst would hide all in `whole` metres more. */
const VEIL = { from: 0.7, whole: 11 } as const;
/** Where a cabin's roof starts and how high its ridge is (room.ts). */
const EAVE = 2.0, RIDGE = 3.0;

/**
 * How plainly the shaft of daylight shows in fresh air, 0..1: the sun's own, if it's low and stands before that wall and no cloud hides it, and a little of the sky's at any time of the day.
 * `deg`: how high the sun is; `square`: how squarely it stands before the wall, 1 straight out from it, below 0 behind the cabin; `grey`: how much cloud there is, `day`: how much daylight, 0..1.
 */
export function shaftIn(deg: number, square: number, grey: number, day: number): number {
  const sun = ease(1, 5, deg) * (1 - 0.8 * ease(13, 32, deg)) * (1 - ease(0.25, 0.8, grey)) * ease(-0.05, 0.5, square); return clamp(day) * (0.3 - 0.2 * clamp(grey) + 0.7 * sun);
}
/** Bits of dust in it, at most, and on devices with less time to spare. */
const MOTES = 26, FEWER = 10;

/** What lights it. `sky`: the light outside; `day`: how much of that there is, 0..1; `open`: how far the door is, 0..1; `fire`, `lamp`: how bright each burns, 0..1. */
export interface Lit { sky: THREE.Color; day: number; open: number; fire: number; lamp: number; /** How plainly the shaft shows in fresh air (shaftIn), how low the sun is that throws it (warm, and not blue), 0..1 each, and whether there's dust in it: 0 none, 1 a little, 2 more. */ fresh?: number; low?: number; dust?: 0 | 1 | 2 }

export const staleMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: {
    uTime: U.time, much: { value: new THREE.Vector4() }, beam: { value: 0 }, fresh: { value: 0 }, motes: { value: 0 }, sunny: { value: new THREE.Vector3() }, drift: { value: new THREE.Vector2() }, half2: { value: new THREE.Vector2(2.2, 2) }, sky: { value: new THREE.Vector3() }, day: { value: new THREE.Vector3() },
    fire: { value: new THREE.Vector4() }, lamp: { value: new THREE.Vector4() }, mouth: { value: new THREE.Vector4() }, from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3(0, -1, 0) }, you: { value: new THREE.Vector2() },
  },
  vertexShader: `attribute float which; uniform vec4 much; uniform vec3 from, to; uniform vec2 drift; uniform float beam, fresh, motes, uTime; varying vec3 at; varying float deep, sort, clear; varying vec2 q;
    void main() {
      sort = which; at = position; q = vec2(0.0); clear = 0.0;
      if (which > 4.5) { // a mote: somewhere in that light, sinking no faster than the air stirs it, and lost to sight and back as it turns
        float s = position.z, a = s * 40.0 + uTime * (0.05 + 0.05 * fract(s * 9.1)), r = 0.85 * sqrt(fract(s * 13.7)), along = fract(s * 7.31 + uTime * 0.006 * (1.0 + fract(s * 5.3))); vec3 way = to - from, side = normalize(vec3(way.z, 0.0, -way.x)), up = normalize(cross(side, way));
        float wide = mix(0.3, 0.52, smoothstep(1.0, 0.0, from.x)); at = from + way * along + (side * cos(a) + up * sin(a * 0.83 + s * 9.0)) * r * wide + 0.03 * sin(uTime * vec3(0.23, 0.31, 0.19) + s * vec3(50.0, 70.0, 90.0));
        vec3 eye = at - cameraPosition; float d = length(eye); clear = which - 5.0 < motes ? fresh * 7.0 * (1.0 - r * r) * smoothstep(0.0, 0.1, along) * (1.0 - 0.8 * along) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.4 + 0.7 * fract(s * 3.7)) + s * 60.0), 2.0)) * smoothstep(0.5, 1.0, d) : 0.0;
        deep = clear; q = position.xy; float size = max(0.0026, 0.001 * d); vec3 x = normalize(cross(eye, vec3(0.0, 1.0, 0.0))); at += (x * q.x + normalize(cross(x, eye)) * q.y) * size;
      } else if (which > 3.5) { // the light that falls in through it: a card along the way it falls, turned to you
        q = position.xy; vec3 way = to - from, p = from + way * q.y, eye = p - cameraPosition; float along = abs(dot(normalize(way), normalize(eye)));
        float turned = 1.0 - smoothstep(0.9, 0.99, along); deep = beam * turned; clear = max(fresh - beam, 0.0) * turned; at = p + normalize(cross(way, eye)) * q.x * mix(0.3, 0.52, smoothstep(1.0, 0.0, from.x)) * (1.0 + 0.25 * q.y);
      } else {
        deep = which < 0.5 ? much.x : which < 1.5 ? much.y : which < 2.5 ? much.z : much.w;
        at.y += 0.05 * sin((at.x - drift.x) * 1.9 + which * 2.0) * sin((at.z - drift.y) * 1.6 + which + uTime * 0.13); // it never lies quite flat
      }
      gl_Position = deep + clear > 0.0005 ? projectionMatrix * viewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: `uniform vec4 fire, lamp, mouth; uniform vec3 sky, day, sunny; uniform vec2 drift, half2, you; uniform float uTime; varying vec3 at; varying float deep, sort, clear; varying vec2 q;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    float near(vec4 l, float k) { vec3 d = at - l.xyz; return l.w / (1.0 + k * dot(d, d)); }
    void main() {
      float grain = (h21(gl_FragCoord.xy * 0.37) - 0.5) / 160.0; // or it falls into bands in the dark
      if (sort > 4.5) { gl_FragColor = vec4(sunny * clear * max(1.0 - dot(q, q), 0.0), 0.0); return; }
      if (sort > 3.5) {
        float e = 1.0 - q.x * q.x, k = e * e * smoothstep(0.0, 0.06, q.y) * (1.0 - 0.75 * q.y) * (0.6 + 0.55 * vnoise(vec2(q.x * 2.6 + uTime * 0.03, q.y * 3.0 - uTime * 0.07)));
        gl_FragColor = vec4(max(day * deep * k + sunny * clear * k * smoothstep(1.0, 0.6, q.y) + grain * step(0.004, (deep + clear) * k), 0.0), 0.0); return;
      }
      vec3 to = at - cameraPosition; float far = length(to), slant = abs(to.y) / far;
      // In streaks, one drawn out along another, that slide slowly over each other.
      vec2 p = at.xz - drift; float a = vnoise(p * 1.15 + sort * 5.3), b = vnoise(p * vec2(2.7, 1.7) + a * 2.2 + vec2(uTime * 0.021, sort * 3.1)), c = vnoise(p * vec2(7.0, 3.6) + b * 2.6 - uTime * 0.03), wisp = smoothstep(0.18, 0.86, a * 0.42 + b * 0.38 + c * 0.2);
      // It stops short of the walls and the roof, or each sheet would draw a line on them.
      float roof = at.y > ${EAVE.toFixed(2)} ? half2.x * (1.0 - (at.y - ${EAVE.toFixed(2)}) / ${(RIDGE - EAVE).toFixed(2)}) : half2.x, edge = smoothstep(0.0, 0.42, min(roof - abs(at.x), half2.y - abs(at.z)) + 0.14 * (b - 0.5));
      // And across the room it has to go by how it looks from here and not by metres: so far along the way to its edge, that way.
      vec2 way = to.xz / max(length(to.xz), 1e-3), out2 = (vec2(roof, half2.y) * sign(way) - cameraPosition.xz) / (sign(way) * max(abs(way), vec2(1e-3)));
      edge *= 1.0 - smoothstep(0.45, 1.0, length(to.xz) / max(min(out2.x, out2.y), 1e-3)); edge *= smoothstep(0.05, 0.3, abs(to.y));
      if (sort < 0.5) edge *= smoothstep(0.25, 0.85, distance(at.xz, you)) * smoothstep(0.55, 1.2, distance(at.xz, fire.xz)); // the lowest would cut you off at the waist, and the hearth across its mouth
      // As much of it as you look through: more at a slant, less right by your face.
      float thick = deep * mix(0.4, 1.6, wisp) * edge * min(1.0 / max(slant, 0.05), 2.6 * far), cover = 1.0 - exp(-thick);
      if (cover < 0.003) discard;
      vec3 l = sky * (0.75 + 0.5 * wisp) + vec3(1.0, 0.5, 0.2) * near(fire, 1.1) + vec3(1.0, 0.66, 0.32) * near(lamp, 4.0) + day * near(mouth, 1.3);
      gl_FragColor = vec4(max((1.0 - exp(-l * 1.3)) * cover + grain, 0.0), cover);
    }`,
});

export class Haze {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How thick the air is shown to be, 0..1. */
  thick: number;
  private few = 0;
  /** `w`, `d`: the room's; `hearth`: where its fire is. `stale`: how it is as you come in. */
  constructor(mat: THREE.ShaderMaterial, w: number, d: number, hearth: readonly [number, number, number], stale = 0) {
    const pos: number[] = [], which: number[] = [], ix: number[] = [], N = 9, g = new THREE.BufferGeometry();
    const sheet = (n: number) => { const y = SHEETS[n].y, base = which.length, half = w / 2 * (y > EAVE ? 1 - (y - EAVE) / (RIDGE - EAVE) : 1); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { pos.push((i / N * 2 - 1) * half, y, (j / N - 0.5) * d); which.push(n); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); } };
    for (const n of FEW) sheet(n);
    const base = which.length; pos.push(-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0); which.push(4, 4, 4, 4); ix.push(base, base + 1, base + 2, base, base + 2, base + 3); this.few = ix.length;
    for (let i = 0; i < MOTES; i++) { const at = which.length, s = (i + 0.5) / MOTES; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, s); which.push(5 + i); } ix.push(at, at + 1, at + 2, at, at + 2, at + 3); }
    SHEETS.forEach((_, n) => { if (!(FEW as readonly number[]).includes(n)) sheet(n); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('which', new THREE.Float32BufferAttribute(which, 1)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.thick = clamp(stale);
    const u = mat.uniforms; u.half2.value.set(w / 2, d / 2); u.fire.value.set(hearth[0], 0.7, hearth[2], 0); u.drift.value.set(0, 0);
  }
  /** `stale`: how it is by the rules. `spot`: the light at the door or the window (Room.door), which falls from there to its target. `you`: where you stand. `few`: draw half of it. `fog`: the room's. At 0 there's nothing to see, but it's never taken out of the room: its shader has to be there when the air thickens. */
  update(dt: number, stale: number, L: Lit, spot: THREE.SpotLight, lampAt: THREE.Vector3, you: { x: number; z: number }, few: boolean, fog: THREE.Fog) {
    const u = this.mesh.material.uniforms; u.you.value.set(you.x, you.z); const s = this.thick = this.thick + clamp(clamp(stale) - this.thick, -dt / SLOW, dt / SLOW), v = SHEETS.map((q) => smokeAt(q.y, s) * q.deep), t = U.time.value;
    if (few) u.much.value.set(0, v[1] / SHEETS[1].deep * (SHEETS[0].deep + SHEETS[1].deep), 0, v[3] / SHEETS[3].deep * (SHEETS[2].deep + SHEETS[3].deep)); else u.much.value.set(v[0], v[1], v[2], v[3]);
    this.mesh.geometry.setDrawRange(0, few ? this.few : this.mesh.geometry.index!.count);
    // Shut in, it goes round slowly over the hearth; with the door open it's drawn out that way.
    u.drift.value.x += dt * 0.028 * (1 - 0.6 * L.open) * (1 + 0.4 * Math.sin(t * 0.11)); u.drift.value.y += dt * (0.02 * Math.sin(t * 0.07 + 1) + 0.42 * L.open);
    const c = L.sky, k = L.day * mix(0.55, 1, L.open); u.sky.value.set(0.104 + 0.325 * k * mix(c.r, 0.86, 0.6), 0.122 + 0.36 * k * mix(c.g, 0.9, 0.6), 0.142 + 0.36 * k * mix(c.b, 1, 0.6));
    u.day.value.set(mix(c.r, 1, 0.45), mix(c.g, 1, 0.45), mix(c.b, 1, 0.45)); u.fire.value.w = 1.25 * L.fire; u.lamp.value.set(lampAt.x, lampAt.y, lampAt.z, 0.9 * L.lamp);
    if (s) { const q = u.sky.value, f = L.fire; fog.near = VEIL.from; fog.far = VEIL.from + VEIL.whole / s; fog.color.setRGB(q.x * 1.05 + 0.13 * f, q.y * 1.05 + 0.07 * f, q.z * 1.05 + 0.025 * f); } else { fog.near = 1e4; fog.far = 2e4; }
    // From the wall inward, down to the floor.
    const a = spot.position, b = spot.target.position, wall = u.half2.value.y, f = (wall - a.z) / (b.z - a.z), e = a.y / (a.y - b.y + 1e-3);
    u.from.value.lerpVectors(a, b, clamp(f)); u.to.value.lerpVectors(a, b, Math.min(e, 1.2)); u.mouth.value.set(u.from.value.x, u.from.value.y + 0.1, wall - 0.1, 0.9 * k);
    // In fresh air it's the least of a haze: where there's smoke that shows it better, none is added.
    const low = clamp(L.low ?? 0); u.fresh.value = few ? 0 : FRESH * clamp(L.fresh ?? 0) * mix(0.8, 1, L.open); u.motes.value = few || !u.fresh.value ? 0 : [0, FEWER, MOTES][L.dust ?? 0] * (1 - ease(0.1, 0.4, s)); u.sunny.value.set(mix(u.day.value.x, 1, low), mix(u.day.value.y, 0.86, low), mix(u.day.value.z, 0.66, low));
    u.beam.value = 0.5 * smokeAt(1.6, s) ** 0.6 * L.day * (s > 0 ? 1 : 0);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
