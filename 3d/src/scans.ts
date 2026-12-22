/**
 * Scanned things from Poly Haven (free, CC0; see ../art/CREDITS.md): a fallen log, old stumps, dead branches,
 * scraps of bark, a pot, a bowl and a first aid tin, cut down by ../art/scans.mjs. Rocks are in ./art/rocks.
 * All share one picture (`scans` in photos.ts). Until both have come, or if they can't, callers draw their own.
 */
import * as THREE from 'three';
import { ROCKS } from './art/rocks';
import file from './art/scans.bin?url';
import { patch } from './kit';
import { loadLods } from './lods';
import { packed } from './packed';
import type { Textures } from './paint';

export type Scan = 'log' | 'pole' | 'stump' | 'stump2' | 'branch1' | 'branch2' | 'branch3' | 'bark1' | 'bark2' | 'pot' | 'bowl' | 'kit';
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

/** How many scanned rocks there are, and how high each stands for its width. */
export const ROCK_HIGH = ROCKS.map(({ p }) => { let hi = 0; for (let i = 1; i < p.length; i += 3) hi = Math.max(hi, p[i]); return hi / 500; });
/** One of the scanned rocks, a metre across. */
export function rock(i: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), { p, i: ix } = ROCKS[i];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.map((v) => v / 1000), 3));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** Rock: the photo of stone from three sides, with moss creeping up it out in the woods. */
export function rockMat(tex: Textures, key: string, moss: boolean): THREE.MeshLambertMaterial {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key, snow: true, cut: true, shine: { wet: moss || key === 'c-rock' ? 1 : 0, grain: 0.013 }, uniforms: { uStone: { value: tex.stone } }, pars: 'uniform sampler2D uStone;', color: `{
        vec3 an = abs(normalize(vWN)); an /= an.x + an.y + an.z;
        vec3 t = texture2D(uStone, vWP.zy * 0.6).rgb * an.x + texture2D(uStone, vWP.xz * 0.6).rgb * an.y + texture2D(uStone, vWP.xy * 0.6).rgb * an.z;
        diffuseColor.rgb *= t * t * 4.6;
        ${moss ? `float m = smoothstep(0.5, 0.75, vnoise(vWP.xz * 3.1 + vWP.y * 2.0) + 0.25 * normalize(vWN).y - 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.13, 0.035), m * 0.75);` : ''}
      }` });
}
