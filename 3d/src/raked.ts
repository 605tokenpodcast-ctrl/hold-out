/**
 * The heap a debris hut is: leaves raked up by the armful, over each other in their thousands, brown but for the last that fell. Most of them are a picture laid on the heap from three sides (the square of
 * fallen leaves the ground under the birches wears, leaves.ts), standing up from it by how far up the pile each lies; over that lie single ones, loose, every way up, so that it has no smooth edge anywhere. Looks only.
 */
import * as THREE from 'three';
import { clamp, mix, rand } from './kit';
import { CARPET } from './leaves';

let laidOut: THREE.DataTexture | null = null;
/** The square of leaves as a picture of its own: how light it is there, and how far down the heap the leaf there lies. */
const strewnTex = (px: Uint8Array = new Uint8Array([128, 128])) => {
  if (laidOut) return laidOut; const n = Math.round(Math.sqrt(px.length / 2)), t = laidOut = new THREE.DataTexture(px, n, n, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
};
/** Off the graphics card with it. */
export const freeHeaped = () => laidOut?.dispose();
const K = (1 / CARPET).toFixed(4);
/** For duffMat (camp.ts): what a heap of leaves wears over the forest floor. One side's picture at each place, never two through each other, or the leaves would be ghosts; where one goes over into the next wanders. */
/** (`under`: seen from inside, an arm's length off: smaller, darker, and behind the single ones that make the wall there.) */
export const heaped = (px?: Uint8Array, under = false) => ({
  uniforms: { uHeap: { value: strewnTex(px) } },
  pars: `uniform sampler2D uHeap; vec2 hP, hX, hY; vec2 hL; float hOn;
    vec2 hAt(vec3 p, int s) { return (s == 0 ? p.zy + 0.37 : s == 1 ? p.xz : p.xy + 0.71) * ${under ? (1.5 / CARPET).toFixed(4) : K}; }`,
  color: `{ vec3 a = abs(normalize(vWN)) + 0.22 * vec3(vnoise(vWP.zy * 9.0), vnoise(vWP.xz * 9.0 + 3.0), vnoise(vWP.xy * 9.0 + 7.0)); int s = a.y > max(a.x, a.z) ? 1 : a.x > a.z ? 0 : 2; hP = hAt(vWP, s); hX = hAt(vWP + dFdx(vWP), s) - hP; hY = hAt(vWP + dFdy(vWP), s) - hP; hL = textureGrad(uHeap, hP, hX, hY).rg;
      float patchy = vnoise(vWP.xz * 2.3 + vWP.y * 1.7 + 2.0), few = vnoise(vWP.zx * 5.1 - vWP.y * 4.0); hOn = smoothstep(-0.03, 0.03, 0.86 + 0.5 * (patchy - 0.35) + 0.3 * (few - 0.5) - hL.g);
      vec3 dry = mix(mix(vec3(0.36, 0.225, 0.115), vec3(0.25, 0.15, 0.08), few), mix(vec3(0.17, 0.105, 0.06), vec3(0.34, 0.25, 0.16), smoothstep(0.75, 1.15, hL.r)), smoothstep(0.0, 0.45, hL.g + 0.25 * (patchy - 0.5)));
      // (what lies deepest is in the shade of what's over it)
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, dry * hL.r * 2.5 * (1.0 - 0.45 * smoothstep(0.1, 0.9, hL.g)) * min(1.15, 4.5 * dot(vColor.rgb, vec3(0.5, 0.4, 0.1)))${under ? ' * 0.28' : ''}, hOn);
      // Below the sheet that lies over its back, snow is held on the leaves that lie proud and level enough, in patches: whole leaves are white, and the dark between them stays.
      if (uSnow > 0.25) { float held = smoothstep(0.0, 0.10, normalize(vWN).y * 1.15 - 0.50 + 0.30 * smoothstep(0.6, 1.0, uSnow) + 0.75 * (patchy - 0.4) + 0.40 * (few - 0.5) - 0.38 * hL.g) * smoothstep(0.25, 0.75, uSnow) * (1.0 - 0.6 * uThaw);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.91) * (0.86 + 0.14 * hL.r), held); hOn *= 1.0 - 0.55 * held; } }`,
  flat: 'hOn',
  // Each leaf lies on the one under it, and is a little tilted: its edge catches the light or stands in its own shade.
  bump: `{ float near = ${under ? '0.0' : '0.005'} * (1.0 - smoothstep(4.0, 13.0, length(vViewPosition))) * faceDirection; if (near != 0.0) {
      vec2 x = textureGrad(uHeap, hP + hX, hX, hY).rg, y = textureGrad(uHeap, hP + hY, hX, hY).rg; float h = (1.0 - hL.g) + 0.35 * hL.r, hx = (1.0 - x.g) + 0.35 * x.r, hy = (1.0 - y.g) + 0.35 * y.r;
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * near * hOn * ((hx - h) * r1 + (hy - h) * r2));
    } }`,
});

/** Which of the picture's leaves (four across: floor.webp) a raked heap is made of: brown, tan, nearly black, one in a dozen yellow yet; and what each is toned by. */
const KIND: [number, number, number, number][] = [[2, 0.66, 1.15, 4], [4, 0.46, 0.42, 0.52], [5, 2.2, 2.4, 2.9], [4, 0.34, 0.29, 0.33], [2, 0.5, 0.8, 3.5], [7, 2.6, 2.7, 2.6], [4, 0.62, 0.58, 0.7], [4, 0.28, 0.24, 0.28], [5, 1.7, 1.75, 2], [2, 0.75, 1.2, 3.6], [4, 0.42, 0.35, 0.38], [6, 0.55, 0.5, 1.2]];
/** Shape of one: a kite round it, folded along its rib: how far along (-1 tip .. 1 stem) and to the side each corner is. */
const KITE = [[0, -1], [1.24, 0.24], [0, 1], [-1.24, 0.24]] as const;
/** `n` single leaves lying loose over a shape (the faces that look away from `inside`, mostly), and `more` of them at the places it gives, on the level. */
export function looseLeaves(over: THREE.BufferGeometry | null, n: number, seed: number, inside: (x: number, y: number, z: number) => boolean, more: [number, number, number][] = [], size = 1): THREE.BufferGeometry {
  const r = rand(seed * 7 + 3), all = n + more.length, pos = new Float32Array(all * 12), nor = new Float32Array(all * 12), uv = new Float32Array(all * 8), col = new Float32Array(all * 12), ix = new Uint16Array(all * 6), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(), s = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3();
  const p = over?.attributes.position, faces = over?.index, sum: number[] = []; let area = 0;
  const corners = (f: number) => { a.fromBufferAttribute(p!, faces!.getX(f * 3)); b.fromBufferAttribute(p!, faces!.getX(f * 3 + 1)); c.fromBufferAttribute(p!, faces!.getX(f * 3 + 2)); };
  if (p && faces) for (let f = 0; f < faces.count / 3; f++) { corners(f); const big = q.crossVectors(s.subVectors(b, a), t.subVectors(c, a)).length(); area += big * (inside((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3) ? 0.12 : 1); sum.push(area); }
  for (let i = 0; i < all; i++) {
    let proud = 0.006 + 0.03 * r() * r();
    if (i < n) {
      const v = r() * area; let lo = 0, hi = sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < v) lo = m + 1; else hi = m; } corners(lo); let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
      up.crossVectors(s.subVectors(b, a), t.subVectors(c, a)).normalize(); at.copy(a).addScaledVector(s, u).addScaledVector(t, w);
    } else { at.set(...more[i - n]); up.set(0, 1, 0); proud = 0.008 + 0.006 * r(); }
    // Some lie flat on the rest; some stand half on edge, as they came off the rake.
    const loose = i < n ? (r() < 0.3 ? 0.9 : 0.35) : 0.22, half = (0.031 + 0.019 * r()) * size, turn = r() * 6.2832, fold = half * (r() - 0.35) * 0.9, [k, R, G, B] = KIND[Math.floor(r() * KIND.length)], lot = mix(0.78, 1.38, r()); q.copy(up); up.x += loose * (r() - 0.5) * 2; up.y += loose * (r() - 0.5) * 2; up.z += loose * (r() - 0.5) * 2; up.normalize();
    s.set(Math.cos(turn), 0.3 * Math.sin(turn * 3), Math.sin(turn)).cross(up).normalize(); t.crossVectors(up, s); const lift = proud + half * 0.5 * Math.max(0, 1 - up.dot(q)) * 2;
    for (let j = 0; j < 4; j++) {
      const [x, y] = KITE[j], o = (i * 4 + j) * 3, rib = x === 0 ? 0 : fold; for (let d = 0; d < 3; d++) { const D = 'xyz'[d] as 'x'; pos[o + d] = at[D] + q[D] * lift + s[D] * x * half + t[D] * y * half + up[D] * rib; nor[o + d] = q[D] * 0.55 + up[D] * 0.6 + s[D] * (x && -Math.sign(x) * Math.sign(fold) * 0.28); }
      uv[(i * 4 + j) * 2] = (k % 4 + 0.5 + x * 0.5) / 4; uv[(i * 4 + j) * 2 + 1] = (Math.floor(k / 4) + clamp(0.5 + y * 0.5)) / 4; col[o] = R * lot; col[o + 1] = G * lot; col[o + 2] = B * lot;
    }
    ix.set([0, 2, 1, 0, 3, 2].map((v) => i * 4 + v), i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.normalizeNormals(); return g;
}
