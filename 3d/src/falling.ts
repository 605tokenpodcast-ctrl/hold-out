/**
 * What comes down or blows past: snowflakes, rain, and snow driven low along the ground. Each is a small
 * card stretched along the way it moved while the "shutter" was open, so calm snow falls as flakes, a
 * blizzard as streaks and rain as threads. In the hard cold of deep winter there's ice hanging in the still air, that glints. All of it is worked out on the graphics chip from one list of points.
 */
import * as THREE from 'three';
import { FLEET, U, clamp, rand } from './kit';

/** Most flakes or drops at once, by pace step. */
const COUNT = [26000, 21000, 14000, 8000, 4500, 3500, 2500], DRIFT = 420, DBOX = 22, SPLASH = 1500, NEARBY = 8;
/**
 * Flakes live in two boxes, metres across: a near one, so the air close by is full, and a far one. They repeat over the whole land, so the
 * boxes can stand before the eye instead of round it, and nearly half of them are in sight. Their speeds go in tenths, so the drift can wrap.
 */
/** Half as wide as a card of several flakes is, in metres, near and far: near by, in a small one, they'd be seen to keep together. */
const CLUSTER = [0.38, 0.14];
const NEAR = 6.5, FAR = 26, WRAP = FAR * 10;
/** Bits of ice in the air of a cold spell, and the box round you they hang in, metres across. */
const GLINTS = 2400, GBOX = 13;
/** How much they glitter, 0..1: the hard cold's own, lit by the sun or a little by the moon. */
export const glitterAt = (hard: number, dark: number, moon: number) => clamp(hard) * (1 - clamp(dark) + 0.4 * clamp(dark) * clamp(moon));

export class Falling {
  readonly group = new THREE.Group();
  readonly u = {
    uTime: U.time, eye: U.eye, me: U.me, snow: { value: 0 }, rain: { value: 0 }, col: { value: new THREE.Vector3(1, 1, 1) },
    snowAt: { value: new THREE.Vector3() }, rainAt: { value: new THREE.Vector3() }, snowV: { value: new THREE.Vector3() }, rainV: { value: new THREE.Vector3() },
    /** Pixels a metre covers a metre away. */
    px: { value: 900 },
    /** The headlamp (its place, its way, its strength) and the nearest fire (its place, its strength): they light what falls near them. */
    lampAt: { value: new THREE.Vector3() }, lampTo: { value: new THREE.Vector3(0, 0, -1) }, lampK: { value: 0 }, fire: { value: new THREE.Vector4() },
    /** Whether a card of snow further off shows several flakes: 1, or 0 on a slow device. */
    lots: { value: 1 },
    glint: { value: 0 }, sunD: U.sun, sunC: U.sunCol,
    drift: { value: 0 }, flow: { value: 0 }, flowAt: { value: 0 },
    /** #277: how hard a blizzard is driving just now, 0 (none) to 1 (the worst of a gust). */
    gale: { value: 0 },
  };
  private air: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private low: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  private ice: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private hit: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private hitKey = '';
  /** How high the ground (or the water) is at a place, in metres: where drops land. None yet: no splashes. */
  floor: ((x: number, z: number) => number) | null = null;

  constructor() {
    const r = rand(41);
    const cards = (n: number) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4));
      g.instanceCount = n; return g;
    };
    const look = { ...FLEET, transparent: true, depthWrite: false, toneMapped: false, uniforms: this.u };
    // A card from `a` to `b` (view space), `hw` half as wide, never thinner than a pixel but fainter instead.
    const card = `uniform float px; varying vec2 q; varying float alpha;
      vec4 card(vec3 a, vec3 b, float hw, float lines) {
        float z = -a.z, thin = 0.8 * lines * z / px; alpha *= min(1.0, hw / thin); hw = max(hw, thin);
        vec2 d = (b - a).xy; float l = length(d); vec2 way = l > 1e-5 ? d / l : vec2(1.0, 0.0);
        q = position.xy; vec3 m = (a + b) * 0.5;
        m.xy += way * position.x * (l * 0.5 + hw) + vec2(-way.y, way.x) * position.y * hw;
        q.x *= (l * 0.5 + hw) / hw; stretch = l * 0.5 / hw;
        return projectionMatrix * vec4(m, 1.0);
      }`;
    this.air = new THREE.Mesh(cards(COUNT[0]), new THREE.ShaderMaterial({
      ...look,
      vertexShader: `attribute vec4 at; uniform float uTime, snow, rain, lampK, gale, lots; uniform vec3 eye, col, snowAt, rainAt, snowV, rainV, lampAt, lampTo; uniform vec4 fire;
        varying float stretch, wet, many, kind, fuzzy, size; varying vec3 c; ${card}
        void main() {
          float s = at.w, pick = fract(s * 7.31), other = fract(s * 31.7); wet = other * (snow + rain) < rain ? 1.0 : 0.0; alpha = 1.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); stretch = 0.0; q = vec2(0.0); c = col; many = kind = fuzzy = 0.0; size = 1.0;
          if (pick >= max(snow, rain)) return;
          float box = s < 0.27 ? ${NEAR.toFixed(1)} : ${FAR}.0, k = 0.7 + 0.1 * floor(fract(s * 91.7) * 7.0);
          vec3 p = at.xyz * ${FAR}.0 + (wet > 0.5 ? rainAt : snowAt) * k, mid = eye - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * box * 0.42;
          if (wet < 0.5) p += vec3(sin(uTime * 1.3 + s * 40.0), 0.25 * sin(uTime * 1.9 + s * 90.0), cos(uTime * 1.1 + s * 60.0)) * 0.3; // flakes flutter
          vec3 way = snowV;
          if (gale > 0.0 && wet < 0.5) { vec2 q = uTime * vec2(4.3, 5.1) + s * vec2(50.0, 80.0); p.yz += sin(q) * 0.24 * gale; way.yz += cos(q) * vec2(1.0, 1.2) * gale; } // #277: and in a blizzard weave and dart
          p = mod(p - mid, box) - box * 0.5 + mid;
          vec3 v = (viewMatrix * vec4(p, 1.0)).xyz, e = abs(p - mid) / box; float z = -v.z, far = length(v);
          if (z < 0.3) return;
          alpha = smoothstep(0.3, 0.8, z) * smoothstep(0.5, 0.43, max(e.x, max(e.y, e.z)));
          vec3 b = (viewMatrix * vec4(p - (wet > 0.5 ? rainV * 0.017 : way * (0.0008 + 0.0008 * length(snowV)) * (1.0 + 1.1 * gale)) * k, 1.0)).xyz;
          // Pale against the trees, but grey against the sky they hide: from below you see their unlit side. (A blizzard's sky is darker than they are.)
          c = col * (wet > 0.5 ? 0.9 : mix(0.88, 1.06, fract(s * 53.0)) * (1.0 - 0.24 * (1.0 - min(1.0, 2.0 * gale)) * smoothstep(0.0, 0.45, (p.y - eye.y) / far)));
          vec3 l = p - lampAt; float d = length(l);
          c += vec3(0.85, 0.92, 1.0) * lampK * smoothstep(0.80, 0.95, dot(l / d, lampTo)) / (1.0 + d * d * 0.07);
          vec3 f = p - fire.xyz; c += vec3(1.0, 0.55, 0.22) * fire.w / (1.0 + dot(f, f) * 0.08);
          // Past an arm's length a card of rain is several drops side by side, or it would take ten times the cards to look like more than a sprinkle.
          many = wet > 0.5 && z > 2.5 ? 1.0 : 0.0; kind = fract(s * 211.7);
          // Most flakes are a few millimetres, a few are clumps. Those close by are out of focus: wider and fainter.
          float hw = wet > 0.5 ? 0.0016 * (1.0 + 11.0 * many) : 0.0024 + 0.0060 * other * other + 0.0020 * gale * other, blur = wet > 0.5 ? 0.0 : 0.010 * max(0.0, 1.0 - z / 4.5), wide = sqrt(hw * hw + blur * blur);
          alpha *= (wet > 0.5 ? 0.26 : 1.9 - 0.55 * gale) * hw / wide * min(1.0, hw / wide * 1.4); fuzzy = blur / wide;
          // So does snow: ten flakes to a card from a few steps off on, where one each left the air between you and the trees nearly empty.
          if (wet < 0.5 && s >= 0.27 && lots > 0.5 && z > 3.2) { many = smoothstep(3.2, 6.0, z); alpha *= 1.0 - 0.78 * min(1.0, 1.4 * gale) * smoothstep(4.0, 13.0, z); /* (a blizzard's further ones are lost in the white) */ float thin = 0.8 * z / px; alpha *= min(1.0, wide / thin); float half1 = mix(${CLUSTER[0]}, ${CLUSTER[1]}, smoothstep(5.0, 14.0, z)); size = max(wide, thin) / half1; wide = half1; }
          gl_Position = card(v, b, wide, wet > 0.5 ? 1.0 + 11.0 * many : 1.0);
        }`,
      fragmentShader: `uniform float uTime; varying vec2 q; varying float alpha, stretch, wet, many, kind, fuzzy, size; varying vec3 c;
        void main() {
          if (wet < 0.5 && size < 1.0) {
            float a = 0.0, lie = 1.0 / (1.0 + stretch / size * 0.2);
            for (int i = 0; i < 10; i++) { float k = fract(kind * 7.3 + float(i) * 0.618), t = k * 6.2832 + uTime * (k - 0.5); vec2 o = i > 0 ? sqrt(fract(k * 13.7)) * 0.86 * vec2(cos(t), sin(t)) : vec2(0.0), p = vec2(max(abs(q.x - o.x) - stretch, 0.0), q.y - o.y) / (size * (i > 0 ? 0.75 + 0.5 * fract(k * 31.0) : 1.0)); a += smoothstep(1.0, 0.1, length(p)) * (i > 0 ? many : 1.0); }
            a = min(0.95, a * alpha * lie); if (a < 0.004) discard; gl_FragColor = vec4(c, a); return;
          }
          if (wet > 0.5) {
            float along = abs(q.x) / (stretch + 1.0), y = q.y * mix(1.0, 12.0, step(0.5, many)), t = q.x / (stretch + 1.0), a = 0.0;
            if (many < 0.5) a = smoothstep(1.0, 0.25, abs(y)) * smoothstep(1.0, 0.5, along);
            else for (int i = 0; i < 4; i++) { float k = fract(kind * 7.3 + float(i) * 0.618), l = (fract(k * 13.7) - 0.5) * 1.1; a += smoothstep(1.0, 0.2, abs(y - (k - 0.5) * 22.0)) * smoothstep(0.45, 0.2, abs(t - l)); }
            a *= alpha; if (a < 0.004) discard;
            gl_FragColor = vec4(c, a); return;
          }
          vec2 p = vec2(max(abs(q.x) - stretch, 0.0) * sign(q.x), q.y);
          p += 0.24 * (1.0 - fuzzy) * sin(p.yx * 4.6 + kind * 40.0 + uTime * 1.7); // no two clumps the same shape, and all of them turning
          float a = min(0.95, alpha * smoothstep(1.0, 0.1, length(p))) * (1.0 - 0.75 * min(1.0, stretch * 0.4) * smoothstep(0.0, stretch + 1.0, abs(q.x))) / (1.0 + stretch * 0.2);
          if (a < 0.004) discard;
          gl_FragColor = vec4(c, a);
        }`,
    }));
    // #137: streaks run west with the wind (it blows from the east) a hand or two above the snow, wavering, and fade in and out.
    this.low = new THREE.Mesh(cards(DRIFT), new THREE.ShaderMaterial({
      ...look,
      vertexShader: `attribute vec4 at; uniform float uTime, drift, flow, flowAt, gale; uniform vec3 me; varying float stretch; ${card}
        void main() {
          float s = at.w, life = fract(uTime * (0.35 + 0.3 * s) + s * 9.0); alpha = 0.0; stretch = 0.0; q = vec2(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          // #277: in a blizzard a few are long veils of it, tearing past as high as the trees' lower boughs.
          float veil = gale > 0.0 ? step(fract(s * 57.3), 0.11 * min(1.0, 3.0 * gale)) : 0.0;
          if (veil < 0.5 && fract(s * 13.7) >= drift) return;
          vec2 g = mod(at.xz * ${DBOX}.0 - vec2(flowAt * (0.7 + 0.1 * floor(s * 7.0) + 0.5 * veil), 0.0) - me.xz, ${DBOX}.0) - ${DBOX / 2}.0 + me.xz;
          vec3 p = vec3(g.x, me.y - 1.02 + mix(0.5 * s * s, 0.7 + 4.2 * fract(s * 23.1), veil) + 0.07 * sin(uTime * 3.0 + s * 30.0 + g.x), g.y);
          vec3 v = (viewMatrix * vec4(p, 1.0)).xyz; float z = -v.z;
          if (z < 0.6) return;
          alpha = sin(life * 3.14159) * smoothstep(0.6, 2.2, z) * smoothstep(${DBOX / 2}.0, 4.0, distance(g, me.xz)) * 0.34;
          if (veil > 0.5) alpha *= (0.25 + 0.35 * gale) * smoothstep(2.0, 5.0, z);
          gl_Position = card(v, (viewMatrix * vec4(p + vec3((0.7 + 1.3 * at.y) * flow * (1.0 + 1.4 * veil), 0.05 * sin(s * 50.0) + 0.5 * veil * at.y, 0.22 * sin(s * 17.0 + g.x)), 1.0)).xyz, (0.018 + 0.05 * at.y) * (1.0 + 5.0 * veil), 1.0);
        }`,
      fragmentShader: `uniform vec3 col; varying vec2 q; varying float alpha, stretch;
        void main() { float e = 1.0 - abs(q.x) / (stretch + 1.0), w = 1.0 - q.y * q.y; gl_FragColor = vec4(col, alpha * w * smoothstep(0.0, 0.5, e)); }`,
    }));
    // Flat crystals sinking slowly and turning over: each is lost to sight until, for an instant, it throws the light at you. They flash most toward the sun.
    this.ice = new THREE.Mesh(cards(GLINTS), new THREE.ShaderMaterial({
      ...look, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 at; uniform float uTime, glint, lampK; uniform vec3 eye, sunD, sunC, lampAt, lampTo; varying float stretch; varying vec3 c; ${card}
        void main() {
          float s = at.w; alpha = 0.0; stretch = 0.0; q = vec2(0.0); c = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vec3 mid = eye - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * ${(GBOX * 0.4).toFixed(1)}, p = at.xyz * ${GBOX.toFixed(1)};
          p += vec3(0.25 * sin(uTime * 0.21 + s * 40.0), -uTime * (0.10 + 0.10 * fract(s * 7.0)), 0.25 * cos(uTime * 0.17 + s * 60.0));
          p = mod(p - mid, ${GBOX.toFixed(1)}) - ${(GBOX / 2).toFixed(2)} + mid;
          vec3 v = (viewMatrix * vec4(p, 1.0)).xyz, e = abs(p - mid) / ${GBOX.toFixed(1)}; float z = -v.z; if (z < 0.5) return;
          float turn = sin(uTime * (1.4 + 2.6 * fract(s * 31.7)) + s * 170.0), flash = min(1.0, 1.7 * pow(max(0.0, turn), 12.0)), to = max(0.0, dot(normalize(p - eye), sunD));
          alpha = flash * glint * smoothstep(0.5, 0.9, z) * smoothstep(0.5, 0.42, max(e.x, max(e.y, e.z))) * (0.55 + 0.45 * to * to);
          vec3 l = p - lampAt; float d = length(l), lamp = lampK * smoothstep(0.80, 0.95, dot(l / d, lampTo)) / (1.0 + d * d * 0.07);
          alpha = min(1.0, alpha + flash * lamp * 0.6); if (alpha < 0.01) return;
          // Some split the light, as a prism does.
          c = mix(vec3(1.0), 0.6 + 0.6 * cos(6.2832 * (fract(s * 91.7) + vec3(0.0, 0.33, 0.67))), 0.35) * min(vec3(1.0), sunC * 0.9 + 0.25 + lamp);
          gl_Position = card(v, v, 0.0062, 1.8);
        }`,
      fragmentShader: `varying vec2 q; varying float alpha; varying vec3 c; void main() { float r = length(q); if (r > 1.0) discard; gl_FragColor = vec4(c, alpha * (1.0 - r * r)); }`,
    }));
    // Where drops land close by, each throws up a few beads for a moment, somewhere a little new every time.
    this.hit = new THREE.Mesh(cards(SPLASH), new THREE.ShaderMaterial({
      ...look,
      vertexShader: `attribute vec4 at; uniform float uTime, rain, px; uniform vec3 me, col; varying vec2 q; varying float t, seed, k;
        void main() {
          float turn = uTime * 1.6 + at.w * 17.0, n = floor(turn); t = fract(turn) * 4.5; seed = fract(at.w * 91.7 + n * 0.377); q = position.xy; k = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (t > 1.0 || fract(at.w * 57.3) >= rain) return;
          vec3 v = (viewMatrix * vec4(at.xyz + vec3(seed - 0.5, 0.0, fract(seed * 7.7) - 0.5) * 0.3, 1.0)).xyz; float far = distance(at.xz, me.xz);
          k = (1.0 - smoothstep(${(NEARBY * 0.6).toFixed(1)}, ${NEARBY.toFixed(1)}, far)) * smoothstep(0.8, 1.6, -v.z) * min(1.0, 0.05 * px / -v.z / 5.0);
          float w = 0.07 + 0.05 * seed; v.xy += vec2(position.x * w, (position.y * 0.5 + 0.5) * w * 1.3); gl_Position = projectionMatrix * vec4(v, 1.0);
        }`,
      fragmentShader: `uniform vec3 col; varying vec2 q; varying float t, seed, k;
        void main() {
          float a = 0.0, y = q.y * 0.5 + 0.5;
          for (int i = 0; i < 5; i++) { float h = fract(seed * 13.1 + float(i) * 0.618), x = (h - 0.5) * 1.7 * t, up = 4.0 * t * (1.0 - t) * (0.35 + 0.55 * fract(h * 9.3)); a += (1.0 - smoothstep(0.02, 0.10, length(vec2(q.x - x, (y - up - 0.04) * 1.3)))); }
          a += 0.6 * (1.0 - smoothstep(0.0, 0.3, abs(abs(q.x) - t * 0.8))) * (1.0 - smoothstep(0.0, 0.14, y)); // and a little crown spreading at its foot
          a = min(1.0, a) * k * 0.42 * smoothstep(0.0, 0.18, t) * (1.0 - t * t); if (a < 0.01) discard; gl_FragColor = vec4(col, a);
        }`,
    }));
    for (const o of [this.air, this.low, this.hit, this.ice]) { o.frustumCulled = false; o.renderOrder = 20; this.group.add(o); }
  }

  /** `snow`, `rain`, `drift`: how much of each, 0..1. `blow`: how hard the wind drives it. `level`: the pace step. `glint`: how much the air glitters with ice. `storm`: how much of a blizzard it is, and `gust`: how hard it's gusting (0 in a lull), 0..1. */
  update(dt: number, snow: number, rain: number, drift: number, blow: number, level: number, glint = 0, storm = 0, gust = 0) {
    const u = this.u; u.glint.value = glint; this.ice.visible = glint > 0.02 && level <= 4;
    u.lots.value = level < 4 ? 1 : 0; u.snow.value = snow; u.rain.value = rain; u.drift.value = drift; u.flow.value = 0.6 + blow * 0.9;
    const hard = u.gale.value = storm * (0.35 + 0.65 * gust); u.snowV.value.set(-(0.45 + blow * 11) * (1 + 0.6 * hard), -(1.0 + blow * 1.6) * (1 - 0.35 * storm), blow * 1.6); u.rainV.value.set(-1.5 - blow * 5, -13, 0.8);
    for (const [at, v] of [[u.snowAt, u.snowV], [u.rainAt, u.rainV]] as const) { const p = at.value.addScaledVector(v.value, dt); p.set(p.x % WRAP, p.y % WRAP, p.z % WRAP); }
    u.flowAt.value = (u.flowAt.value + dt * u.flow.value * 6) % (DBOX * 10);
    this.air.geometry.instanceCount = COUNT[level] ?? COUNT[6];
    this.air.visible = Math.max(snow, rain) > 0.02; this.low.visible = drift > 0.03;
    if (this.hit.visible = rain > 0.05 && level <= 4 && !!this.floor) this.land();
  }
  /** Lays the splashes' spots on the ground round you, again whenever you've gone a couple of steps. */
  private land() {
    const m = U.me.value, cx = Math.round(m.x / 2) * 2, cz = Math.round(m.z / 2) * 2, key = `${cx}|${cz}`; if (key === this.hitKey) return; this.hitKey = key;
    const at = this.hit.geometry.attributes.at as THREE.InstancedBufferAttribute, wide = NEARBY * 2;
    // A spot keeps its place on the map while it's near; only the ones left behind move to the other side.
    for (let i = 0; i < SPLASH; i++) { const s = at.getW(i), px = (s * 7919) % 1 * wide, pz = (s * 104729) % 1 * wide, x = px + Math.round((cx - px) / wide) * wide, z = pz + Math.round((cz - pz) / wide) * wide; at.setXYZ(i, x, Math.max(0, this.floor!(x, z)) + 0.01, z); }
    at.needsUpdate = true;
  }
  dispose() { for (const o of [this.air, this.low, this.hit, this.ice]) { o.geometry.dispose(); o.material.dispose(); } }
}
