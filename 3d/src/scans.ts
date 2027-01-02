/**
 * Scanned things from Poly Haven (free, CC0; see ../art/CREDITS.md): a fallen log, old stumps, dead branches,
 * scraps of bark, a pot, a bowl and a first aid tin, cut down by ../art/scans.mjs.
 * All share one picture (`scans` in photos.ts). Until both have come, or if they can't, callers draw their own.
 * And stone: boulders and loose stones, scanned too, but gone over in Blender (rocks.bin and rocks.webp).
 */
import * as THREE from 'three';
import file from './art/scans.bin?url';
import { patch, roughen, trs } from './kit';
import { loadLods } from './lods';
import { model, picture, tiered } from './models';
import { packed } from './packed';
import type { Textures } from './paint';

export type Scan = 'log' | 'stump' | 'stump2' | 'branch1' | 'branch2' | 'branch3' | 'bark1' | 'bark2' | 'pot' | 'bowl' | 'kit';
interface Thing { pos: Float32Array; uv: Float32Array; normal: Float32Array; index: Uint16Array; low?: Uint16Array }
const things = new Map<Scan, Thing>();
let coming: Promise<void> | null = null;

/** Reads the packed file (written at the bottom of scans.mjs). */
export function unpackScans(b: Uint8Array): Map<Scan, Thing> {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), heads = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as { name: Scan; corners: number; corner3: number; size: number }[], out = new Map<Scan, Thing>();
  let at = 4 + n;
  const take = (bytes: number) => { const s = b.slice(at, at + bytes); at += bytes; return s.buffer; };
  for (const h of heads) {
    const c = h.corners, pos = Float32Array.from(new Int16Array(take(c * 6)), (v) => v / 32767 * h.size), uv = Float32Array.from(new Uint16Array(take(c * 4)), (v, i) => i % 2 ? 1 - v / 65535 : v / 65535), normal = Float32Array.from(new Int8Array(take(c * 3)), (v) => v / 127);
    at += c % 2; out.set(h.name, { pos, uv, normal, index: new Uint16Array(take(h.corner3 * 2)) });
  }
  return out;
}
/** Fetches the shapes, once. Never rejects. */
export function loadScans(): Promise<void> {
  return coming ??= Promise.all([packed(file), loadLods()]).then(([b, low]) => { for (const [k, t] of unpackScans(b)) things.set(k, { ...t, low: low?.scans.get(k) }); }).catch(() => { coming = null; });
}

/** A scanned thing in its own size (metres), standing on its middle, longest way along x or z as it was scanned. `low`: a quarter of the triangles, for further off. */
export function scan(name: Scan, low = false): THREE.BufferGeometry {
  const t = things.get(name)!, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(t.pos.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(t.normal.slice(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(t.uv.slice(), 2));
  g.setIndex([...(low && t.low || t.index)]);
  return g;
}
/** What scans are drawn with; null when the shapes or their picture didn't come. */
export function scanMat(tex: Textures, key: string, fade?: [number, number]): THREE.MeshLambertMaterial | null {
  return tex.scans && things.size ? patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.scans }), { key: `scan-${key}`, snow: key !== 'in', cut: true, fade, shine: { wet: key === 'in' ? 0 : 0.75, grain: 0.007 } }) : null;
}

type V = [number, number, number];
/** The stones in rocks.bin: three boulders, three rocks as long as your arm or so, broken bits and rounded ones. */
export type Stone = `${'big' | 'mid' | 'small' | 'cobble'}${1 | 2 | 3}`;
/** One of several stones laid together: which, where its foot is (metres), its size (times its own), its turn and its colour. */
export type Lay = [name: Stone, at: V, size: number, turn: number | V, color: string];
/** The stones' own picture, rocks.webp; until it has come, level rock with no moss on it. */
const PLAIN = new THREE.DataTexture(new Uint8Array([153, 153, 153, 255]), 1, 1), FORM: { value: THREE.Texture } = { value: PLAIN };
PLAIN.needsUpdate = true;
/** Whether the stones are the scanned ones yet. */
export const scanned = () => { if (model('rocks')) FORM.value = picture('rocks'); return FORM.value !== PLAIN; };

/** A stone from rocks.bin with the way its relief leans at each corner (`tangent`; see ../art/blender/rocks.py), and its triangles near, middling and far. Without the file, a rough lump. */
function stoneOf(name: Stone): { geo: THREE.BufferGeometry; runs: ArrayLike<number>[] } {
  const g = model('rocks')?.groups.get(name), geo = new THREE.BufferGeometry();
  let runs: ArrayLike<number>[];
  if (g) { for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, new THREE.BufferAttribute(Float32Array.from({ length: g.corners * g.attributes[k].itemSize }, (_, i) => g.attributes[k].getComponent(Math.floor(i / g.attributes[k].itemSize), i % g.attributes[k].itemSize)), g.attributes[k].itemSize)); runs = g.parts[0].index; }
  else {
    const size = { big: 1.5, mid: 1, small: 0.5, cobble: 0.45 }[name.slice(0, -1)]!, b = new THREE.SphereGeometry(1, 12, 8);
    roughen(b, 0.16, name.length + +name.slice(-1)); b.scale(size / 2, size * 0.36, size * 0.42).translate(0, size * 0.2, 0);
    geo.setAttribute('position', b.attributes.position); geo.setAttribute('normal', b.attributes.normal); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.attributes.position.count * 2), 2)); runs = [b.index!.array];
  }
  const n = geo.attributes.normal, lean = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) || 1, x = n.getX(i) / l, a = 1 / (1 + Math.max(-0.98, n.getY(i) / l)); lean.set([1 - x * x * a, -x, -x * n.getZ(i) / l * a], i * 3); }
  geo.setAttribute('tangent', new THREE.BufferAttribute(lean, 3));
  return { geo, runs };
}
/** Stones laid together as one shape, in the same three amounts of detail. `less`: how many of those amounts a small one is drawn below the rest, and so left out of it from afar. */
export function heap(lay: Lay[], less?: number[]): THREE.BufferGeometry {
  const kinds = new Map<Stone, { geo: THREE.BufferGeometry; runs: ArrayLike<number>[] }>(), of = (n: Stone) => { let k = kinds.get(n); if (!k) kinds.set(n, k = stoneOf(n)); return k; }, NONE: number[] = [], runOf = (n: Stone, k: number) => { const { runs } = of(n); return k > 2 ? NONE : runs[Math.min(Math.floor(k), runs.length - 1)]; };
  const many = lay.reduce((n, [name]) => n + of(name).geo.attributes.position.count, 0), P = new Float32Array(many * 3), N = new Float32Array(many * 3), T = new Float32Array(many * 3), C = new Float32Array(many * 3), UV = new Float32Array(many * 2), out = new THREE.BufferGeometry(), c = new THREE.Color(), turned = new THREE.Matrix3();
  const long = [0, 1, 2].map((k) => lay.reduce((n, [name], i) => n + runOf(name, k + (less?.[i] ?? 0)).length, 0)), ix = new (many > 65535 ? Uint32Array : Uint16Array)(long[0] + long[1] + long[2]), to = [0, long[0], long[0] + long[1]]; let base = 0;
  lay.forEach(([name, at, size, turn, color], n) => {
    const { geo } = of(name), { position: p, normal: q, uv, tangent: t } = geo.attributes, m = trs(at, typeof turn === 'number' ? [0, turn, 0] : turn, [size, size, size]), e = m.elements; c.set(color);
    turned.setFromMatrix4(m).multiplyScalar(1 / size); const r = turned.elements; UV.set(uv.array as Float32Array, base * 2);
    for (let i = 0, k = base * 3; i < p.count; i++, k += 3) {
      const j = i * 3, a = p.array, b = q.array, d = t.array;
      for (let o = 0; o < 3; o++) { P[k + o] = e[o] * a[j] + e[4 + o] * a[j + 1] + e[8 + o] * a[j + 2] + e[12 + o]; N[k + o] = r[o] * b[j] + r[3 + o] * b[j + 1] + r[6 + o] * b[j + 2]; T[k + o] = r[o] * d[j] + r[3 + o] * d[j + 1] + r[6 + o] * d[j + 2]; }
      C[k] = c.r; C[k + 1] = c.g; C[k + 2] = c.b;
    }
    for (let k = 0; k < 3; k++) { const run = runOf(name, k + (less?.[n] ?? 0)); for (let i = 0; i < run.length; i++) ix[to[k]++] = run[i] + base; }
    base += p.count;
  });
  for (const [k, v] of [['position', P], ['normal', N], ['tangent', T], ['color', C]] as const) out.setAttribute(k, new THREE.BufferAttribute(v, 3)); out.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  return tiered(out, ix, [[0, long[0]], [long[0], long[1]], [long[0] + long[1], long[2]]]);
}
/** The ones to build with, by number; each a metre every way, on its middle. */
export const LAID: Stone[] = ['mid1', 'small1', 'cobble1', 'mid3', 'cobble3', 'cobble2', 'small3', 'small2', 'mid2'];
export function rock(i: number): THREE.BufferGeometry {
  const { geo, runs } = stoneOf(LAID[i]);
  geo.setIndex(Array.from(runs[0])); geo.computeBoundingBox();
  const b = geo.boundingBox!, s = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3());
  return geo.translate(-m.x, -m.y, -m.z).scale(1 / s.x, 1 / s.y, 1 / s.z);
}
/** The ground's height on its half-tile grid (land.ts), so a stone knows how far up out of it each part of it is, and how much of it there is shingle, where no needles lie. Level till there's a world, and again once it's gone: then nothing here holds on to that run's graphics either. */
export const GROUND = { value: new THREE.DataTexture(new Float32Array(2), 1, 1, THREE.RGFormat, THREE.FloatType) };
export function onGround({ grid, n, beach, cuts }: { grid: Float32Array; n: number; beach?(x: number, y: number): number; cuts?: { at(x: number, y: number): number } } = { grid: new Float32Array(1), n: 1 }) {
  const two = new Float32Array(grid.length * 2); for (let i = 0; i < grid.length; i++) { two[i * 2] = grid[i] + (cuts?.at((i % n) / 2, Math.floor(i / n) / 2) ?? 0); /* (banks and ledges are cut out of the grid: without that, a stone by one took what stood in the air for buried) */ if (beach && grid[i] < 4) two[i * 2 + 1] = beach.call(arguments[0], (i % n) / 2, Math.floor(i / n) / 2); }
  PLAIN.dispose(); GROUND.value.dispose(); GROUND.value = new THREE.DataTexture(two, n, grid.length / n, THREE.RGFormat, THREE.FloatType); GROUND.value.needsUpdate = true;
}
/** Granite from close to: crystals a few millimetres across, some pale, some black. How much lighter or darker they make it `far` metres off; `p` is metres along its face. */
export const CRYSTALS = `float crystals(vec2 p, float far) {
    if (far > 7.0) return 1.0;
    p = fract(p / 3.0) * 3.0; float a = vnoise(p * 110.0) - 0.5; // kept small, or the noise turns to stripes
    return 1.0 + (1.0 - smoothstep(2.5, 7.0, far)) * (0.30 * a + 0.20 * (vnoise(p * 253.0) - 0.5) - 0.35 * smoothstep(0.76, 0.95, vnoise(p * 173.0 + 7.0) + 0.3 * a));
  }`;
/**
 * Stone. A stone's own light and dark, its lie of the land and where moss sits on it are from its scan (rocks.webp: what's in it is told in ../art/blender/rocks.py); its colour and
 * its crust of lichen are laid on from the side it faces, by where it stands, so no two are alike. Where it comes out of the ground, needles, earth and moss
 * lie up against it, and in winter a drift; and snow is heaped on what faces the sky.
 * `small`: loose stones, gone between these distances. `moss`: out in the woods. `brook`: in a creek (stones.ts), each corner knowing how far it stands over the water (`aOver`).
 */
export function rockMat(tex: Textures, key: string, moss: boolean, small?: [number, number], brook = false, more: { lies?: string; /** How much is blown up against its foot, 0..1 (1). */ foot?: string; before?: string; glow?: string; pars?: string; uniforms?: Record<string, THREE.IUniform> } = {}): THREE.MeshLambertMaterial {
  const fine = small ? '0.8' : '0.42', per = small ? '1.125' : '2.143', lies = more.lies ? ` * ${more.lies}` : ''; scanned(); // `per`: the moss's picture is 1.1 m across, whatever the stone's
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    key, cut: !small, fade: small, shine: brook ? { wet: 1, gloss: '0.4 * gDamp' } : { wet: 1 }, uniforms: { uStone: { value: tex.stone }, uForm: FORM, uGround: GROUND, ...(moss ? { uMoss: { value: tex.moss }, uLitter: { value: tex.litter } } : {}), ...more.uniforms }, glow: more.glow,
    vpars: (brook ? 'attribute float aOver; ' : '') + 'attribute vec3 tangent; uniform highp sampler2D uGround; varying vec3 vLean; varying vec2 vAt; varying float vFoot; varying float vShingle;',
    vmain: `vAt = uv; vLean = tangent;
          #ifdef USE_INSTANCING
            vLean = im3 * vLean;
          #endif
          vLean = mat3(modelMatrix) * vLean;
          ${brook ? 'vFoot = aOver; vShingle = 0.0;' : `// The same two triangles to a square of the grid that the ground is drawn with.
          vec3 at = (modelMatrix * wpp).xyz; ivec2 q = ivec2(floor(at.xz)); vec2 b = at.xz - vec2(q); bool far = b.x + b.y > 1.0; if (far) b = 1.0 - b.yx;
          vec2 gs = texelFetch(uGround, far ? q + 1 : q, 0).rg; float g = gs.r; vShingle = gs.g; vFoot = at.y - g - (texelFetch(uGround, q + ivec2(1, 0), 0).r - g) * b.x - (texelFetch(uGround, q + ivec2(0, 1), 0).r - g) * b.y;`}`,
    pars: `uniform sampler2D uStone, uForm; varying vec3 vLean; varying vec2 vAt; varying float vFoot; varying float vShingle; vec3 gUp; float gDamp = 0.0; ${moss ? 'uniform sampler2D uMoss, uLitter;\n#define MOSSY(o) smoothstep(0.42, 0.34, dot(texture2D(uForm, vAt + (o)).rgb, vec3(0.299, 0.587, 0.114)))\n' : ''} ${CRYSTALS} ${more.pars ?? ''}`,
    color: `{ ${more.before ?? ''}
        vec3 f = texture2D(uForm, vAt).rgb, up = normalize(vWN), an = abs(up), t = vec3(0.0); vec2 p = vWP.xz; float tone = dot(f, vec3(0.299, 0.587, 0.114)), near = 0.0;${moss ? ' vec2 px = vec2(0.0), py = px; vec3 tuft = vec3(0.44); float hem = 0.0, dim = 1.0, rough = 0.0;' : ''}
        gUp = up + normalize(vLean) * (f.b - tone) * 4.316 + normalize(cross(vLean, up)) * (f.r - tone) * 5.454;
        if (uSheen > 0.5) {
          // Laid on along the nearest of 17 ways to the one it faces, so it's never drawn out; where two of them meet, the edge is as ragged as the crust itself.
          vec3 w = normalize(up + (vec3(vnoise(vWP.xy * 31.0 + vWP.z * 7.0), vnoise(vWP.zy * 31.0 + 9.0), vnoise(vWP.xz * 31.0 + 5.0)) - 0.5) * 0.5), U = vec3(1.0, 0.0, 0.0), V = vec3(0.0, 0.0, 1.0);
          float turn = 0.0; if (w.y < 0.85) { turn = floor(atan(w.z, w.x) * 1.27324 + 0.5); float a = turn * 0.785398, e = w.y > 0.38 ? 0.64 : 0.0; U = vec3(-sin(a), 0.0, cos(a)); V = vec3(-e * cos(a), sqrt(1.0 - e * e), -e * sin(a)); }
          ${moss ? '' : 'vec2 px, py; '}px = vec2(dot(dFdx(vWP), U), dot(dFdx(vWP), V)) * ${fine}; py = vec2(dot(dFdy(vWP), U), dot(dFdy(vWP), V)) * ${fine};
          p = vec2(dot(vWP, U), dot(vWP, V)) * ${fine} + turn * 0.37; t = textureGrad(uStone, p, px, py).rgb;
          // Close by, that crust has its own ups and downs.
          float dist = distance(vWP, uEye); near = 1.0 - smoothstep(5.0, 11.0, dist);
          if (near > 0.0) { vec2 s = (vec2(textureGrad(uStone, p + vec2(0.0016, 0.0), px, py).g, textureGrad(uStone, p + vec2(0.0, 0.0016), px, py).g) - t.g) * 1.7 * near; gUp -= U * s.x + V * s.y; t *= crystals(p / ${fine}, dist); }
        } else t = texture2D(uStone, an.y > 0.6 ? vWP.xz * ${fine} : an.x > an.z ? vWP.zy * ${fine} + 0.37 : vWP.xy * ${fine} + 0.71).rgb; // slow devices look it up from one of three sides
        ${small && !moss ? 't = mix(vec3(0.46), t, 0.4); gUp = mix(gUp, up, 0.4); // the waves have washed these smooth' : ''}
        gUp = normalize(gUp);
        float m = smoothstep(0.42, 0.34, tone);
        ${moss ? `float s = m, by = smoothstep(0.6, 1.0, near); if (by > 0.0) for (int i = 0; i < 4; i++) s += MOSSY(vec2(i < 2 ? 0.0065 : 0.002, i < 2 ? 0.002 : -0.0065) * (i % 2 == 0 ? 1.0 : -1.0));
        if (uSheen > 0.5 && (s > 0.01${small ? '' : ' || vFoot < 0.4'})) tuft = textureGrad(uMoss, p * ${per}, px * ${per}, py * ${per}).rgb;
        if (by > 0.0 && s > 0.01 && s < 4.99) {
          // Close by, moss doesn't end along a line: its longer sprigs reach out over the stone, it's thin and brown at its edge, and it stands a finger high and shades the stone beside it.
          for (int i = 0; i < 4; i++) s += MOSSY(vec2(i < 2 ? 0.0024 : -0.0021, i < 2 ? 0.0021 : 0.0024) * (i % 2 == 0 ? 1.0 : -1.0));
          s /= 9.0; vec3 dx = dFdx(vWP), dy = dFdy(vWP), a = cross(dy, up), b = cross(up, dx); float crisp = smoothstep(0.012, 0.003, length(dx) + length(dy)); // are single sprigs big enough to see?
          float full = smoothstep(0.38, 0.64, s + (tuft.g - 0.44) * mix(0.6, 1.5, crisp)) * smoothstep(0.02, 0.12, s); hem = by * smoothstep(1.0, 0.45, s); m = mix(m, full, by);
          float h = 0.028 * smoothstep(0.1, 0.9, s) + 0.008 * tuft.g * full * crisp, d = dot(dx, a); rough = gUp.y;
          gUp = normalize(gUp - by * mix(0.35, 1.0, crisp) * clamp((dFdx(h) * a + dFdy(h) * b) * sign(d) / max(abs(d), 1e-9), -0.6, 0.6)); gUp.y = max(gUp.y, rough - 0.25); rough -= gUp.y; // (snow lies by the cushion's shape, not by each sprig's)
          tone = mix(tone, max(tone, 0.5), by * (1.0 - full)); dim = 1.0 - 0.4 * by * smoothstep(0.03, 0.5, s) * (1.0 - full);
        }` : 'tone = mix(tone, 0.56, m); m = 0.0;'}
        ${moss && !small && !brook ? 'float shore = smoothstep(0.35, 0.95, vWP.y + (t.g - 0.45) * 0.3) * smoothstep(0.7, 0.3, vShingle); // ice and waves scour it bare as far up as they reach\n        ' : ''}${small ? '' : `float crust = vnoise(vWP.xz * 1.3 + vWP.y * 0.9) * 0.6 + t.g * 0.55; t *= mix(vec3(0.72, 0.76, 0.82), vec3(1.0, 1.03, 1.07), smoothstep(0.42, 0.68, crust)) * mix(vec3(1.0), vec3(1.14, 0.80, 0.44), smoothstep(0.70, 0.82, vnoise(vWP.zx * 1.9 - vWP.y * 1.3 + 4.0) * 0.55 + vnoise(vWP.xz * 11.0 + vWP.y * 9.0) * 0.34 + t.g * 0.22)); // black crust, clean stone, and lichen the colour of rust
        `}// Darker toward its foot, where less of the sky reaches, and stained by the soil.
        diffuseColor.rgb *= t * mix(t, vec3(1.0), 0.28) * max(tone, 0.33) * max(tone, 0.33) * ${small && !moss ? '5.6' : '4.7'} * mix(${moss ? 'vec3(0.62, 0.55, 0.47)' : 'vec3(0.7)'}, vec3(1.0), smoothstep(0.0, ${small ? '0.08' : '0.26'}, vFoot))${moss ? ' * dim' : ''};
        ${small ? 'diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.22, 0.02, vWP.y); // wet by the water' : ''}
        ${brook ? 'gDamp = smoothstep(0.075, 0.03, vFoot + (t.g - 0.45) * 0.10) * smoothstep(0.7, 0.3, uSnow); diffuseColor.rgb *= 1.0 - 0.55 * gDamp; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.85, 0.80, 0.45), smoothstep(0.02, -0.06, vFoot) * 0.6); m *= smoothstep(0.02, 0.10, vFoot + (t.g - 0.45) * 0.12); // wet as far as the water splashes it, with a brown skin of algae under it, and no moss where the spring floods scour it' : ''}
        ${moss && !small && !brook ? `// Moss creeps up it in places, and needles lie against its foot as they lie on the ground there.
        if (uSheen > 0.5) m = max(m, smoothstep(0.22, 0.12, vFoot + (t.g - 0.45) * 0.3) * smoothstep(0.56, 0.68, vnoise(vWP.xz * 1.7 + 3.0)) * shore);
        ` : ''}${moss ? `if (m > 0.01) { vec3 c = uSheen < 0.5 ? vec3(0.44, 0.45, 0.35) * (0.6 + 0.85 * t.g) : tuft; float old = smoothstep(0.35, 0.75, vnoise(vWP.xz * 2.1 + vWP.y * 1.3) + (c.g - 0.45) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, c * c * mix(mix(vec3(0.36, 0.41, 0.17), vec3(0.47, 0.43, 0.21), old), vec3(0.34, 0.27, 0.13), hem) * min(tone, 0.4) * 2.8, m); }
        ` : ''}${moss && !small && !brook ? `if (vFoot < 0.16) {
          vec3 c = uSheen < 0.5 ? vec3(0.42) : texture2D(uLitter, p * 1.24).rgb; float lie = smoothstep(0.07, 0.025, vFoot + (0.42 - c.g) * 0.16 + (t.g - 0.45) * 0.12) * smoothstep(-0.26, -0.12, vFoot);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.057, 0.030) * c * (c + 0.12) * 3.6, lie *= shore); gUp = normalize(mix(gUp, vec3(0.0, 1.0, 0.0), lie * 0.7));
        }` : ''}
        if (uSnow > 0.25 || uRime > 0.0) {
          float lie = smoothstep(0.56, 0.70, ${moss ? '(gUp.y + rough)' : 'gUp.y'} * 0.35 + up.y * 0.65 + (t.g - 0.5) * 0.34 + 0.3 * (smoothstep(0.25, 0.9, uSnow) - 1.0)) * smoothstep(0.25, 0.6, uSnow)${lies};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * 0.45${lies});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.91), lie); gUp = normalize(mix(gUp, up, lie * 0.7));
          // Blown up against its foot, and lying as the ground does.
          float drift = smoothstep(${small ? '0.07, 0.03' : '0.15, 0.05'}, vFoot + (t.g - 0.45) * 0.1) * smoothstep(0.4, 0.8, uSnow)${lies}${more.foot ? ` * ${more.foot}` : ''}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.79, 0.85), drift); gUp = normalize(mix(gUp, vec3(0.0, 1.0, 0.0), drift * 0.8));
          // Wind crust and soft hollows in it.
          if (uSheen > 0.5) { lie = max(lie, drift); vec2 q = vWP.xz * 3.1 + vWP.y * 1.7; float h = vnoise(q) + 0.35 * vnoise(q * 4.3); gUp = normalize(gUp - vec3(vnoise(q + vec2(0.3, 0.0)) + 0.35 * vnoise(q * 4.3 + vec2(1.3, 0.0)) - h, 0.0, vnoise(q + vec2(0.0, 0.3)) + 0.35 * vnoise(q * 4.3 + vec2(0.0, 1.3)) - h) * 0.55 * lie); }
        }
      }`,
    bump: 'normal = normalize((viewMatrix * vec4(gUp, 0.0)).xyz);',
  });
}
