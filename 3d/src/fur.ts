/**
 * Fur and feathers on the animals built in Blender: their hide drawn again a few times, each time a little further out, with only what reaches that far left of it
 * (`combedMat`). Which way the hair lies and how long it is comes from the locks laid on the model, which stand out past it and break up its edge. All the layers are one draw.
 */
import * as THREE from 'three';
import { JOINTED, picture, relief, type AnimalModel, type Group, type Shape } from './models';
import { patch } from './kit';

const made = new Set<THREE.BufferGeometry>();
/** Parts of a hide that grow no hair. */
const BALD = new Set(['claw', 'hoof', 'antler', 'beak', 'feet']);
/** A nose, and any pupils on the same piece out to its sides: for each, its middle and how far it reaches from there, along x, y and z in turn. */
function lumps(a: ArrayLike<number>): number[][] {
  const boxes = [0, 1, 2].map(() => new THREE.Box3()), v = new THREE.Vector3(), left: number[] = [];
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i]) < 0.003) boxes[0].expandByPoint(v.fromArray(a, i)); else left.push(i);
  for (let was = -1; was !== left.length;) { was = left.length; for (let k = left.length - 1; k >= 0; k--) if (boxes[0].distanceToPoint(v.fromArray(a, left[k])) < 0.005) { boxes[0].expandByPoint(v); left.splice(k, 1); } }
  for (const i of left) boxes[a[i] > 0 ? 1 : 2].expandByPoint(v.fromArray(a, i));
  return boxes.filter((b) => !b.isEmpty()).map((b) => [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z]).map((b) => [0, 2, 4].flatMap((k) => [(b[k] + b[k + 1]) / 2, Math.max(1e-4, (b[k + 1] - b[k]) / 2)]));
}
/** How the hair lies at each corner of the hide, as far as it reaches (metres), read off the locks nearest it; short where there are none. `nap`: how short. `torn`: where there are none it's flesh. `least`: how much of it there is right beside an eye (a bird's feathers come up to its lids). */
export function combed(hide: Group, coat: Group, wet: Group[], nap: number, torn = false, least = 0): Float32Array {
  const P = hide.attributes.position.array, N = hide.attributes.normal.array, Q = coat.attributes.position.array, UV = coat.attributes.uv.array, n = hide.corners, out = new Float32Array(n * 3), locks = Math.floor(coat.corners / 4), root = new Float32Array(locks * 3), way = new Float32Array(locks * 3);
  let span = 0;
  for (let i = 0; i < locks; i++) {
    const up = UV[i * 8 + 1] > UV[i * 8 + 5] ? 0 : 6;
    for (let k = 0; k < 3; k++) { const a = (Q[i * 12 + up + k] + Q[i * 12 + up + 3 + k]) / 2, b = (Q[i * 12 + 6 - up + k] + Q[i * 12 + 9 - up + k]) / 2; root[i * 3 + k] = a; way[i * 3 + k] = b - a; }
    span += Math.hypot(way[i * 3], way[i * 3 + 1], way[i * 3 + 2]) / locks;
  }
  const cell = span, key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512, grid = new Map<number, number[]>();
  for (let i = 0; i < locks; i++) { const k = key(root[i * 3], root[i * 3 + 1], root[i * 3 + 2]), g = grid.get(k); if (g) g.push(i); else grid.set(k, [i]); }
  const bare = new Uint8Array(n); for (const p of hide.parts) if (BALD.has(p.name)) bare.fill(1, p.at, p.at + p.corners);
  // Round the eyes it's bare skin, and on the nose; but there the hair comes right up to the leather, shorter and shorter, and only the leather is smooth.
  const noses: number[][] = [];
  const balls = wet.flatMap((g) => { const a = g.attributes.position.array, s: number[][] = []; let pair = true; for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i]) < 0.003) pair = false; /* a nose, not two eyes */ for (let i = 0; i < a.length; i += 3) { let b = s.find((q) => (pair ? q[0] * a[i] > 0 : q[0] * a[i] > -0.0012) && Math.hypot(q[0] - a[i], q[1] - a[i + 1], q[2] - a[i + 2]) < nap * 9); if (!b) s.push(b = [a[i], a[i + 1], a[i + 2], a[i], a[i + 1], a[i + 2]]); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], a[i + k]); b[k + 3] = Math.max(b[k + 3], a[i + k]); } } if (!pair) { noses.push(...lumps(a)); return []; } return s.map((b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2]); });
  for (let i = 0; i < n; i++) {
    if (bare[i]) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3] / 127, ny = N[i * 3 + 1] / 127, nz = N[i * 3 + 2] / 127; let hx = 0, hy = 0, hz = 0, w = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const q of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) {
      const d = Math.hypot(root[q * 3] - x, root[q * 3 + 1] - y, root[q * 3 + 2] - z), k = d < cell ? (1 - d / cell) ** 2 : 0; if (!k) continue;
      hx += way[q * 3] * k; hy += way[q * 3 + 1] * k; hz += way[q * 3 + 2] * k; w += k;
    }
    if (torn && !w) continue;
    // The nap: back and down over the skin.
    const dot = -0.35 * ny + 0.94 * nz; let s = nap * Math.max(0.15, 1 - w * 3), ax = -nx * dot, ay = -0.35 - ny * dot, az = 0.94 - nz * dot; const l = Math.hypot(ax, ay, az) || 1; w = Math.max(w, 0.35);
    hx = hx / w + ax / l * s; hy = hy / w + ay / l * s; hz = hz / w + az / l * s;
    s = 1; for (const b of balls) { const r = b[3] * (least ? 0.65 : 1.05), k = (Math.hypot(x - b[0], y - b[1], z - b[2]) - r) / (b[3] * 0.9); s = Math.min(s, k > 0 ? Math.min(1, Math.max(least, k)) : 0); }
    for (const b of noses) { const k = Math.hypot((x - b[0]) / b[1], (y - b[2]) / b[3], (z - b[4]) / b[5]); s = Math.min(s, k < 1.12 ? 0 : Math.min(1, 0.3 + (k - 1.12) * 0.35)); }
    out[i * 3] = hx * s; out[i * 3 + 1] = hy * s; out[i * 3 + 2] = hz * s;
  }
  return out;
}
const FEATHERED = new Set(['jay', 'owl', 'grouse']);
/** The most layers drawn. */
export const LAYERS = 8;
/** The hide's shape for its fur: the same corners and triangles, drawn over and over, each with the way its hair lies. */
export function furShape(s: Shape, name: string, nap: number, skull = -1, torn = false): THREE.InstancedBufferGeometry {
  const hide = s.groups.get('hide')!, geo = new THREE.InstancedBufferGeometry(), lie = combed(hide, s.groups.get('coat')!, ['eye', 'eyes', 'nose'].flatMap((n) => s.groups.get(n) ?? []), nap, torn, FEATHERED.has(name) ? 0.35 : 0);
  for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) if (hide.attributes[n]) geo.setAttribute(n, hide.attributes[n]);
  geo.setAttribute('aLie', new THREE.BufferAttribute(lie, 3));
  // The middling triangles: the simplest have no true place on the picture. On the head (joint `skull`), where the hair is shortest, the hide's own finest: the
  // two lie a few millimetres apart, and the skin would show through in smooth patches. One that was `torn` open has few triangles and much of it is flesh: the finest all over, where there's hide.
  const J = hide.attributes.skinIndex?.array, W = hide.attributes.skinWeight, own = (c: number) => { let w = 0; if (J) for (let k = 0; k < 4; k++) if (J[c * 4 + k] === skull) w += W.getComponent(c, k); return w > 0.6 && Math.hypot(lie[c * 3], lie[c * 3 + 1], lie[c * 3 + 2]) < nap * 0.75; };
  const ix: number[] = [], grows = (c: number) => lie[c * 3] || lie[c * 3 + 1] || lie[c * 3 + 2];
  for (const p of hide.parts) if (!BALD.has(p.name)) { for (const level of torn ? [0] : skull < 0 ? [1] : [0, 1]) { const t = p.index[level]; for (let i = 0; i < t.length; i += 3) if ((grows(t[i]) || grows(t[i + 1]) || grows(t[i + 2])) && (skull < 0 || (own(t[i]) && own(t[i + 1]) && own(t[i + 2])) === !level)) ix.push(t[i], t[i + 1], t[i + 2]); } }
  geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(ix), 1)); geo.instanceCount = LAYERS; geo.name = `${name} fur`; made.add(geo);
  return geo;
}

export interface FurLook { layers: { value: number }; show: { value: number }; white?: { value: number } }
/**
 * Turns the brown grouse into a willow ptarmigan in winter, by where each spot is on the bird at rest (`vRest`; its bill is towards -z): no crest but a low round
 * crown, a shorter tail, a thicker neck, and feathers down to the claws. For `vmain`, ahead of the joints. Needs `uWhite`, 0 for the brown one.
 */
export const WINTER = `vRest = transformed;
      if (uWhite > 0.0) {
        if (transformed.z < -0.07 && abs(transformed.x) < 0.05) { float c = 0.3065 - 14.0 * min(0.003, (transformed.z + 0.15) * (transformed.z + 0.15)) - 20.0 * transformed.x * transformed.x; if (transformed.y > c) transformed.y = c + (transformed.y - c) * 0.16; }
        if (transformed.z > 0.1) transformed.z = 0.1 + (transformed.z - 0.1) * 0.7;
        if (transformed.z < -0.174) { transformed.z = -0.174 + (transformed.z + 0.174) * 0.72; transformed.y = 0.2785 + (transformed.y - 0.2785) * 0.85; }
        float shank = smoothstep(0.085, 0.06, transformed.y) * (0.45 + 0.55 * smoothstep(0.006, 0.03, transformed.y)) * step(-0.06, transformed.z);
        transformed += normal * (0.0125 * shank + 0.017 * smoothstep(-0.16, -0.12, transformed.z) * smoothstep(-0.02, -0.09, transformed.z) * smoothstep(0.13, 0.18, transformed.y) * smoothstep(0.29, 0.25, transformed.y));
        if (vRest.y < 0.06) transformed.y = max(transformed.y, 0.001);
      }`;
/** And its colours: a little warm, and duller from as far off as you shoot from, or it couldn't be told from the snow. The bill is black, and the claws, and all of the tail but its middle feathers. The folded wing is darkest on the brown bird, so more is made of what shows its feathers. Each `part` that differs needs a key of its own. */
export const pale = (part: string) => `if (uWhite > 0.0) { float l = dot(diffuseColor.rgb, vec3(0.33)); vec3 w = vec3(0.87, 0.86, 0.845) * ${part === 'wing' ? '(0.80 + 0.20 * smoothstep(0.012, 0.085, l))' : '(0.88 + 0.12 * smoothstep(0.004, 0.16, l))'} * mix(1.0, 0.76, smoothstep(2.5, 7.0, distance(vWP, uEye)));
      ${part === 'hide' || part === 'fur' ? 'w = mix(w, vec3(0.018, 0.017, 0.018), smoothstep(-0.1742, -0.1756, vRest.z) * smoothstep(0.0084, 0.0070, length(vRest.xy - vec2(0.0, 0.2795))));' : ''}
      ${part === 'hide' ? 'if (vRest.y < 0.012) w = mix(w, vec3(0.05), smoothstep(-0.036, -0.041, vRest.z) * 0.9);' : ''}
      ${part === 'tail' ? 'w = mix(w, vec3(0.022, 0.020, 0.021), smoothstep(0.009, 0.013, abs(vRest.x)) * smoothstep(0.247, 0.238, vRest.z));' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, w, uWhite); }`;
/**
 * The sky, and the snow under it, on hair: what shows the shape of a dark coat in the shade, and makes black fur look cool and not brown or flat. `k`: how much
 * (a dark coat's guard hairs are the glossiest), `hair`: how light this strand is, 0..1.
 */
export const skied = (k: string, hair: string) => `{ vec3 n = normalize(vWN); float e = 1.0 - abs(dot(n, normalize(uEye - vWP))); vec3 c = mix(uSkyC, vec3(dot(uSkyC, vec3(0.33))), 0.92); outgoingLight += c * ${k} * (0.22 + 0.78 * e * e) * mix(smoothstep(-0.7, 0.8, n.y), 1.0, 0.45 * uSnow) * ${hair}; }`;
/** A camera set for the day takes some of the sky's blue out of the shade: without this, by the day's strong colours (./tone.ts), grey and black animals come out blue there. */
export const SHADED = 'outgoingLight += reflectedLight.indirectDiffuse * vec3(0.12, 0.01, -0.20);';
/** Locks of hair keep the sun off one another, though not the sky: how much of it, `uTrap`. */
export const TRAPPED = 'outgoingLight -= reflectedLight.directDiffuse * uTrap;';
/**
 * A coat that was combed hair by hair (../art/blender/groom.py): the hide's own picture shows every hair from above, and a second one how high the coat stands at each place.
 * Each layer is cut out where the coat reaches it, so the locks that are painted stand up just where they're painted, and the light goes by them. `gleam`: how much it shines; `deep`: how thick the coat is for the hair's length; `dark`: how
 * much light is left at the foot of a hair (white fur hands it on from hair to hair, black swallows it); `sky`: see `skied`. `first`: what the hide's own shader does to its shape first.
 */
export function combedMat(name: AnimalModel, w: FurLook, look: { gleam: number; sky?: readonly [number, number]; deep?: number; dark?: number; trap?: number; lift?: number }, first?: { key: string; uniforms: Record<string, { value: unknown }>; vpars: string; vmain: string }): THREE.Material {
  return patch(new THREE.MeshLambertMaterial({ color: new THREE.Color().setScalar(look.lift ?? 1), map: picture(name), ...relief(`${name}_n`), alphaTest: 0.5, alphaToCoverage: true }), {
    key: `combed${w.white ? '-pale' : ''}${first?.key ?? ''}`, rim: 0.3, uniforms: { ...first?.uniforms, ...(w.white && { uWhite: w.white }), uLayers: w.layers, uShow: w.show, uHair: { value: picture(`${name}_h`) }, uGleam: { value: look.gleam }, uDark: { value: look.dark ?? 0.55 }, uTrap: { value: look.trap ?? 0 }, uDeep: { value: look.deep ?? 0.17 }, uSky: { value: new THREE.Vector2(...look.sky ?? [0, 0]) } },
    vpars: `${first?.vpars ?? ''} ${w.white ? 'uniform float uWhite; varying vec3 vRest; ' : ''}attribute vec3 aLie; uniform float uLayers, uDeep; varying float vLayer; varying vec3 vAlong;`,
    vmain: `vLayer = (float(gl_InstanceID) + 0.6) / uLayers;
      ${w.white ? WINTER : ''} ${first?.vmain ?? ''}
      { float long_ = length(aLie); transformed += normal * long_ * uDeep * vLayer + aLie * 0.10 * vLayer * vLayer; if (long_ < 0.0008) transformed -= normal * 0.004; }
      vAlong = aLie;
      ${JOINTED}
      #ifdef USE_SKINNING
        vAlong = mat3(bindMatrixInverse) * mat3(boneMatX * skinWeight.x + boneMatY * skinWeight.y + boneMatZ * skinWeight.z + boneMatW * skinWeight.w) * mat3(bindMatrix) * vAlong;
      #endif
      vAlong = mat3(modelMatrix) * vAlong;`,
    pars: `${w.white ? 'uniform float uWhite; varying vec3 vRest; ' : ''}varying float vLayer; varying vec3 vAlong; uniform float uShow, uGleam, uDark, uTrap; uniform vec2 uSky; uniform sampler2D uHair; float gHigh = 1.0;`,
    color: `{ if (uShow < 0.999 && uShow <= dither(gl_FragCoord.xy)) discard;
      gHigh = texture2D(uHair, vMapUv).r; diffuseColor.a = 0.5 + (gHigh - vLayer * 0.9) * 4.0; if (diffuseColor.a < 0.2) discard;
      ${w.white ? pale('fur') : ''}
      // What's seen of a tall hair at a low layer is its foot, in the shade of the rest.
      diffuseColor.rgb *= mix(uDark, 1.06, smoothstep(0.0, 0.9, vLayer / max(gHigh, 0.25))); }`,
    light: '0.45 * max(ndl, 0.0) + 0.55 * smoothstep(-0.3, 1.0, ndl)',
    glow: `${SHADED} outgoingLight -= reflectedLight.directDiffuse * uTrap * (1.3 - 0.6 * gHigh); ${skied('mix(uSky.x, uSky.y, uSnow)', 'gHigh * gHigh * vLayer * smoothstep(0.1, 0.8, gHigh)')} if (uSheen > 0.5) { float run = length(vAlong); if (run > 1e-5) { vec3 to = normalize(uEye - vWP), t = normalize(vAlong / run + normalize(vWN) * (0.12 + 0.3 * (gHigh - 0.5)));
        float s = dot(t, normalize(to + uSunD)), lit = min(1.0, dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb * uSunC, vec3(0.33)), 0.004)); s = max(0.0, 1.0 - s * s);
        outgoingLight += uSunC * lit * uGleam * gHigh * (pow(s, 60.0) * 0.05 + pow(s, 9.0) * diffuseColor.rgb * 0.7); } }`,
  });
}
/** A combed coat's loose locks stand only along its outline: seen from above they'd lie over the hairs in the picture like leaves. Its whiskers, which are the only ones on the middle of a lock in the picture, always show. */
export const OUTLINE = { vpars: 'varying float vThin;', vmain: 'vThin = step(abs(uv.x - 0.125), 0.012);', pars: 'varying float vThin;', color: 'if (vThin < 0.5) diffuseColor.a *= smoothstep(0.62, 0.3, abs(dot(normalize(vWN), normalize(uEye - vWP))));' };
/** Draws `m` (its shape from `furShape`) with as many layers as `many` says. */
export function layered(m: THREE.Mesh, w: FurLook, many: () => number, over = 0) {
  const mat = m.material as THREE.Material; mat.polygonOffset = over > 0;
  m.onBeforeRender = (_r, _s, cam) => {
    (m.geometry as THREE.InstancedBufferGeometry).instanceCount = w.layers.value = Math.max(1, Math.min(LAYERS, many()));
    // The coat has fewer corners than the hide under it, which would come through where the two cross: it's drawn as if it lay `over` metres nearer.
    if (over) { const z = Math.max(0.3, m.getWorldPosition(spot).distanceTo(cam.getWorldPosition(eye))); mat.polygonOffsetUnits = -over * (cam as THREE.PerspectiveCamera).near / (z * z) * 2 ** 24; }
  };
}
const spot = new THREE.Vector3(), eye = new THREE.Vector3();
/** Frees what the graphics card holds of it when a run ends. */
export function freeFur() { for (const g of made) g.dispose(); }
