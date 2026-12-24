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
/** `small`: loose stones, finer in the grain, gone between these distances.
 * Rock: weathered granite from three sides, cut in by its own height, with moss in its hollows out in the woods, soil round its foot and snow on what faces the sky. */
export function rockMat(tex: Textures, key: string, moss: boolean, small?: [number, number]): THREE.MeshLambertMaterial {
  const fine = small ? '1.1' : '0.6', foot = small ? '0.045' : '0.16';
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    key, cut: !small, fade: small, shine: { wet: 1 }, uniforms: { uStone: { value: tex.stone }, ...(moss ? { uMoss: { value: tex.moss } } : {}) },
    vpars: 'varying float vFoot;', vmain: 'vFoot = position.y;', pars: `uniform sampler2D uStone; varying float vFoot; float gHigh = 0.5; ${moss ? 'uniform sampler2D uMoss;' : ''}`,
    color: `{
        vec3 up = normalize(vWN), an = pow(abs(up), vec3(3.0)); an /= an.x + an.y + an.z;
        vec4 t = vec4(0.0); float least = uSheen > 0.5 ? 0.02 : 0.3; // slow devices look it up from fewer sides
        if (an.x > least) t += texture2D(uStone, vWP.zy * ${fine} + 0.37) * an.x;
        if (an.y > least) t += texture2D(uStone, vWP.xz * ${fine}) * an.y;
        if (an.z > least) t += texture2D(uStone, vWP.xy * ${fine} + 0.71) * an.z;
        t /= dot(step(least, an), an); gHigh = t.a;
        float n1 = vnoise(vWP.xz * 2.1 + vWP.y * 1.7), n2 = uSheen > 0.5 ? vnoise(vWP.zx * 9.0 - vWP.y * 7.0) : 0.5;
        diffuseColor.rgb *= t.rgb * t.rgb * 4.6 * (0.72 + 0.5 * n1);
        ${moss ? `float m = smoothstep(0.52, 0.72, n1 * 0.62 + n2 * 0.2 + 0.3 * up.y + (0.5 - t.a) * 0.5 - 0.05);
        if (m > 0.01) { vec4 c = uSheen < 0.5 ? vec4(0.44, 0.45, 0.35, 0.45) : texture2D(uMoss, (up.y > 0.6 ? vWP.xz : abs(up.x) > abs(up.z) ? vWP.zy : vWP.xy) * 0.9); m *= smoothstep(0.25, 0.6, c.a + m * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * c.rgb * vec3(0.5, 0.485, 0.26), m); gHigh = mix(gHigh, c.a + 0.3, m); }
        // Earth splashed up round its foot.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.056, 0.037), 0.7 * smoothstep(${foot}, 0.0, vFoot + (n2 - 0.5) * 0.7 * ${foot}) * (1.0 - m));` : ''}
        if (uSnow > 0.25 || uRime > 0.0) {
          float lie = smoothstep(0.42, 0.66, up.y + (n1 - 0.5) * 0.35 + (n2 - 0.5) * 0.16 + (0.5 - t.a) * 0.25 + 0.3 * (smoothstep(0.25, 0.9, uSnow) - 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * 0.45);
          lie *= smoothstep(0.25, 0.6, uSnow); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.885, 0.96), lie); gHigh = mix(gHigh, 0.9 + 0.1 * n2, lie);
        }
      }`,
    bump: `{
        float deep = 0.05 * (1.0 - smoothstep(6.0, 18.0, length(vViewPosition)));
        if (uSheen > 0.5 && deep > 0.001) {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * deep * (dFdx(gHigh) * r1 + dFdy(gHigh) * r2));
        }
      }`,
  });
}
