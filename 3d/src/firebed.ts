/**
 * What a fire burns in: its ring of the game's own scanned stones, each standing on the ground where it is, the ash between them, the coals and the logs burnt through; and the shade the ring throws
 * on the ground round it. Which stone lies where, and how much light gets past them, were worked out in Blender (../art/blender/camp/5_firebed.py). How it burns: burning.ts and fx.ts; what it does to the snow: firemarks.ts.
 */
import * as THREE from 'three';
import data from './art/firering.json';
import { between, laid } from './gear';
import { FIRE_COLD, FIRES } from './firemarks';
import { Build, ease, patch, trs, type V } from './kit';
import type { Textures } from './paint';
import { rock, rockMat } from './scans';
import { lie } from './burning';

type Foot = (x: number, z: number) => number;
const RING: { stones: { stone: number; at: number[]; size: number[]; turn: number[]; light: number[]; tone: number }[]; out: number[]; fire: number[]; sky: number[] } = data;
/** Where in the ring (the angle from x to z) its stones are narrow, so a pot stands close: it touches them, and is within reach of your hands. */
export const NARROW = 3.05;
const TONES = ['#8a857b', '#746f67', '#948b7d', '#6c6963', '#857a6c'].map((c) => new THREE.Color(c));

/** Burnt wood breaks up into blocks, square across its grain: how far a place is from the nearest crack (0 to about 0.5), and a number for its block. Two looks, a hair apart, give which way the block rounds off. */
const BLOCKS = `float gHot = 0.0, gCrack = 0.0; vec2 gSlope = vec2(0.0);
      vec2 blocks(vec2 q) {
        vec2 i = floor(q), f = q - i; float a = 9.0, b = 9.0, id = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), c = i + o; float h = h21(c + 0.5); vec2 d = abs(o + 0.5 + 0.34 * (vec2(h, h21(c + 17.3)) - 0.5) * 2.0 - f); float m = max(d.x, d.y) * 0.75 + 0.25 * (d.x + d.y); if (m < a) { b = a; a = m; id = h; } else b = min(b, m); }
        return vec2(b - a, id);
      }`;
/** How hot things look, from a dull red to nearly yellow. */
const HEAT = 'vec3 heat(float t) { return vec3(1.0, 0.135, 0.0) * smoothstep(0.08, 0.5, t) + vec3(1.25, 0.60, 0.012) * smoothstep(0.42, 1.0, t); }';

/** No brighter than so many times its own colour, whatever light falls on it. */
const held = (most: number) => `{ vec3 l = outgoingLight / max(diffuseColor.rgb, vec3(0.004)); outgoingLight /= max(1.0, max(l.r, max(l.g, l.b)) / ${most.toFixed(2)}); }`;

export function fireMats(tex: Textures) {
  const cold = { uniforms: FIRE_COLD.uniforms, pars: FIRE_COLD.pars };
  return {
    /** Its stones while it burns: no snow stays on them, and the lit ground throws some of its light back at their dark sides. */
    stone: rockMat(tex, 'fire-stone', false, undefined, false, { lies: '0.0', glow: 'outgoingLight += diffuseColor.rgb * vec3(0.3, 0.12, 0.035);' }),
    /** And once it's out: new snow lies on them only as it comes. */
    stoneCold: rockMat(tex, 'fire-stone-cold', false, undefined, false, { ...cold, lies: 'fallen', before: `float fallen = 1.0; for (int i = 0; i < 3; i++) if (uAsh[i].w > 0.5 && distance(vWP.xz, uMelt[i].xy) < 1.1) fallen = smoothstep(0.1, 0.9, uMelt[i].w * 1.3 + (vnoise(vWP.xz * 11.0) - 0.5) * 0.5);` }),
    /** Ash: pale and fine in the middle, black toward the stones, with crumbs of charcoal in it. Its corners' red says how far out they are. */
    ash: patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'fire-ash', cut: true, shine: { wet: 0.8 }, uniforms: cold.uniforms, vpars: 'varying vec2 vAt;', vmain: 'vAt = uv;', pars: `varying vec2 vAt; ${FIRE_COLD.pars} float grit(vec2 p) { return 0.5 * vnoise(p * 23.0) + 0.3 * vnoise(p.yx * 61.0 + 3.0) + 0.2 * vnoise(p * 170.0); } float crumbs(vec2 p, float k) { vec2 i = floor(p), f = p - i; float h = h21(i + 0.7), g = h21(i + 9.3); vec2 d = f - 0.5 - 0.3 * (vec2(g, h21(i + 4.1)) - 0.5); float a = g * 6.28, c = cos(a), s = sin(a); d = vec2(d.x * c + d.y * s, (d.y * c - d.x * s) * 1.7); return step(1.0 - k, h) * smoothstep(0.30 * h, 0.22 * h, max(abs(d.x), abs(d.y)) * 0.7 + 0.3 * length(d)); }`,
      color: `{
        vec2 p = vAt, q = mat2(0.79, 0.61, -0.61, 0.79) * p; float r = vColor.r, n = grit(p), many = 0.28 + 0.4 * smoothstep(0.35, 0.8, r) + 0.3 * (vnoise(p * 9.0) - 0.5), crumb = max(crumbs(q * 62.0, many), max(crumbs(p * 128.0 + 3.0, many * 1.2), crumbs(q.yx * 31.0 + 11.0, many * 0.45)));
        vec3 c = mix(vec3(0.30, 0.288, 0.272), vec3(0.045, 0.039, 0.035), smoothstep(0.35, 0.92, r + (n - 0.5) * 1.1)); diffuseColor.rgb = mix(c * (0.35 + 1.3 * n), vec3(0.016, 0.014, 0.013), crumb * 0.94);
      }` + FIRE_COLD.color,
      bump: 'if (uSheen > 0.5) { float h = grit(vAt); vec2 g = vec2(grit(vAt + vec2(0.003, 0.0)), grit(vAt + vec2(0.0, 0.003))) - h; normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 2.2); }',
      glow: held(2.2) }),
    /** Charcoal: coals and the logs burnt through. Its corners: how hot (red), how much ash lies on it (green), and which piece it is (blue). In the fire's own light it would be white as glass, so that is held back. */
    coal: patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'fire-coal', cut: true, ...cold, vpars: 'varying vec2 vAt;', vmain: 'vAt = uv;', pars: `varying vec2 vAt; ${FIRE_COLD.pars} ${BLOCKS} ${HEAT}`,
      color: `{
        vec2 q = vAt * vec2(44.0, 31.0); q += 0.25 * vec2(vnoise(vAt * 60.0), vnoise(vAt.yx * 60.0 + 7.0)); vec2 k = blocks(q), fine = blocks(q * 2.7 + 5.0); gSlope = (vec2(blocks(q + vec2(0.07, 0.0)).x, blocks(q + vec2(0.0, 0.07)).x) - k.x) * smoothstep(0.34, 0.06, k.x);
        float n = 0.6 * vnoise(vAt * 190.0) + 0.4 * vnoise(vAt.yx * 520.0), film = smoothstep(0.50, 0.80, vColor.g * 0.7 + 0.25 * k.y + 0.9 * (vnoise(vAt * 39.0 + vColor.b * 9.0) - 0.5) + 0.35 * (n - 0.5));
        gCrack = max(smoothstep(0.11, 0.015, k.x), 0.5 * smoothstep(0.10, 0.02, fine.x)); film *= 1.0 - 0.85 * gCrack;
        // It glows in patches that come and go with the draught, hottest down in its cracks there, and dull where ash has settled.
        float breath = 0.5 * vnoise(vWP.xz * 8.0 + vec2(uTime * 0.3, vWP.y * 9.0)) + 0.5 * vnoise(vWP.zx * 21.0 - vec2(uTime * 0.5, -vWP.y * 13.0)), part = vnoise(vAt * 24.0 + vColor.b * 31.0) * 0.6 + vnoise(vAt.yx * 57.0 + 3.0) * 0.4;
        float at = vColor.r * (0.35 + 0.6 * breath) + 0.9 * (part - 0.5) * smoothstep(0.02, 0.3, vColor.r) - 0.1; gHot = vColor.r <= 0.004 ? 0.0 : max(0.0, at * (1.0 - 0.75 * film) * (0.8 + 0.3 * k.y) + gCrack * 0.35 * smoothstep(0.1, 0.45, at));
        diffuseColor.rgb = mix(vec3(0.020, 0.018, 0.017) * (0.6 + 0.9 * n), vec3(0.24, 0.228, 0.215) * (0.5 + 0.8 * n), film * 0.8) * (1.0 - 0.6 * gCrack);
      }` + FIRE_COLD.color.replace('bed = q.w', 'bed = 0.0 * q.w'),
      bump: 'if (uSheen > 0.5) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 flat_ = normalize(cross(px, py)); normal = normalize(mix(normal, flat_ * sign(dot(flat_, normal)), 0.5)); vec3 s = normalize(px - normal * dot(px, normal)), t = cross(normal, s); vec2 ax = vec2(dFdx(vAt.x), dFdy(vAt.x)), ay = vec2(dFdx(vAt.y), dFdy(vAt.y)); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 gu = (ax.x * r1 + ax.y * r2), gv = (ay.x * r1 + ay.y * r2); float l = length(gu) + length(gv); if (l > 0.0) normal = normalize(normal - 2.6 * sign(det) * (gu * gSlope.x + gv * gSlope.y) / l); }',
      glow: held(1.5) + ' outgoingLight += heat(gHot);' }),
    /** The shade of the ring on the ground: of the sky's light close in against the stones, and of the fire's out behind them. Its corners: how much of each is kept off, and how brightly it burns (and 1 more in a room, where it's always dark). */
    shade: patch(new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { key: 'fire-shade', uniforms: { uNight: FIRES.night }, pars: 'uniform float uNight;',
      color: `{ float lit = min(vColor.b, 1.0) * mix(0.3, 1.0, max(uNight, step(1.5, vColor.b))); vec3 c = vColor.rgb; diffuseColor = vec4(0.012, 0.009, 0.007, max(c.g * 0.72, c.r * lit * (0.66 - 0.2 * uSnow)) * smoothstep(40.0, 15.0, distance(vWP, uEye))); }` }),
  };
}
export type FireMats = ReturnType<typeof fireMats>;

/** One of its stones, in its own place (or at `at`, turned by `turn` more): darker where the others keep the sky off, and sooted on the side the fire was. */
function stone(b: Build, mat: THREE.Material, i: number, down: number, at: V | null = null, turn: V | null = null) {
  const s = RING.stones[i], g = rock(s.stone), q = s.turn as V, r = Math.hypot(s.at[0], s.at[2]), ix = -s.at[0] / r, iz = -s.at[2] / r;
  g.applyMatrix4(trs([0, 0, 0], q, s.size as V)); const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), t = TONES[s.tone];
  for (let j = 0; j < p.count; j++) {
    const nx = n.getX(j), ny = n.getY(j), nz = n.getZ(j), x = p.getX(j), y = p.getY(j), z = p.getZ(j), v = [nx, ny, nz]; let sky = 0; for (let a = 0; a < 3; a++) sky += s.light[v[a] > 0 ? a : a + 3] * v[a] * v[a];
    const way = nx * ix + nz * iz, wave = 0.5 * Math.sin(x * 41 + i) * Math.sin(y * 37 + z * 29 + i * 2) + 0.5 * Math.sin(x * 97 + y * 71) * Math.sin(z * 89 + i), soot = ease(-0.25, 0.75, way + 0.35 * ny + (x * ix + z * iz) * 3.5 + 0.35 * wave) * ease(0.5, -0.5, y / s.size[1] - 0.42 + 0.3 * wave) * 0.93;
    for (let a = 0; a < 3; a++) col[j * 3 + a] = t.toArray()[a] * sky * (1 - soot * [0.96, 0.975, 0.985][a]);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (turn) g.applyMatrix4(trs([0, 0, 0], turn, [1, 1, 1]));
  b.add(mat, g.translate(...(at ?? [s.at[0], s.at[1] + down, s.at[2]] as V)));
}
/** How high the ground is under a stone: the mean of its two ends, so it beds in on a slope. */
const under = (on: Foot, x: number, z: number) => (on(x * 0.9, z * 0.9) + on(x * 1.1, z * 1.1)) / 2;
const of = (name: 'coals' | 'brand1' | 'brand2', hot: number, ash = 1, more = 0) => { const g = laid(name), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, hot && Math.min(1, c.getX(i) * hot + more * hot), c.getY(i) * ash, c.getZ(i)); return g; };

/** The whole of it, built about the fire's own place. `hot`: 1 burning, less for coals alone (down to 0.3), 0 when it's out; `n`: how many logs lie on it. */
export function firebed(b: Build, F: FireMats, { hot, burning, n, on, indoors, turn = 0 }: { hot: number; burning: boolean; n: number; on: Foot; indoors: boolean; turn?: number }) {
  const c = Math.cos(turn), s = Math.sin(turn), out: Foot = (x, z) => on(x * c + z * s, z * c - x * s), keep = b.at, tilt = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, (out(0.4, 0) - out(-0.4, 0)) / 0.8, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, (out(0, 0.4) - out(0, -0.4)) / 0.8, 1)).setPosition(0, (out(0.4, 0) + out(-0.4, 0) + out(0, 0.4) + out(0, -0.4)) / 4, 0);
  b.at = trs([0, 0, 0], [0, turn, 0]);
  RING.stones.forEach((q, i) => stone(b, hot > 0 ? F.stone : F.stoneCold, i, under(out, q.at[0], q.at[2])));
  b.add(F.ash, laid('ashbed').applyMatrix4(tilt), new THREE.Color(1, hot, 1));
  const big = burning ? 1 : 0.78 + hot * 0.2; b.add(F.coal, of('coals', hot, burning ? 0.8 : 1.1, 0.16).applyMatrix4(trs([0, hot ? 0 : -0.012, 0], [0, 0, 0], [big, 0.8 * big, big])).applyMatrix4(tilt));
  b.add(F.shade, shadeOf(out, burning ? 1 : hot * 0.6, indoors));
  b.at = keep;
  for (let i = 0; i < n; i++) { const [p, q] = lie(i); p[1] += 0.035 + on(p[0], p[2]); q[1] += 0.03 + on(0, 0); b.add(F.coal, of(i % 2 ? 'brand2' : 'brand1', hot, 0.9), 0xffffff, between(new THREE.Vector3(...p), new THREE.Vector3(...q), 0.235, 1 - i * 0.05)); }
}
/** The ring's shade, laid over the ground as it runs there. */
function shadeOf(on: Foot, lit: number, indoors: boolean): THREE.BufferGeometry {
  const R = RING.out, many = RING.fire.length / R.length, w = many + 1, P = new Float32Array(w * R.length * 3), C = new Float32Array(w * R.length * 3), I: number[] = [];
  for (let j = 0; j < R.length; j++) for (let i = 0; i <= many; i++) {
    const a = i / many * 6.28319, x = Math.cos(a) * R[j], z = Math.sin(a) * R[j], k = j * many + i % many, edge = j === R.length - 1 ? 0 : j === R.length - 2 ? 0.6 : 1;
    P.set([x, on(x, z) + 0.008, z], (j * w + i) * 3); C.set([(1 - RING.fire[k] / 99) * edge, (1 - RING.sky[k] / 99) * edge, lit && lit + (indoors ? 1 : 0)], (j * w + i) * 3);
    if (j && i) { const d = j * w + i; I.push(d - w - 1, d - w, d - 1, d - 1, d - w, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** Kicked apart: most of its stones hardly shifted, one or two sent a foot away, each on the ground where it's come to lie; and the black ends of its wood. */
export function strewn(b: Build, F: FireMats, r: () => number, on: Foot, ends: [V, V][]) {
  RING.stones.forEach((s, i) => { const a = Math.atan2(s.at[2], s.at[0]) + (r() - 0.5) * 0.14, d = Math.hypot(s.at[0], s.at[2]) + 0.05 * r() + 0.42 * r() ** 4, x = Math.cos(a) * d, z = Math.sin(a) * d; stone(b, F.stoneCold, i, 0, [x, s.at[1] + on(x, z), z], [(r() - 0.5) * 0.35, (r() - 0.5) * 1.1, (r() - 0.5) * 0.35]); });
  ends.forEach(([p, q], i) => b.add(F.coal, of(i % 2 ? 'brand2' : 'brand1', 0, 0.5), 0xffffff, between(new THREE.Vector3(...p), new THREE.Vector3(...q), 0.235, 0.75 + r() * 0.3)));
}
