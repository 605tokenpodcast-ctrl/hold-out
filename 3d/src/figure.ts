/**
 * The body everyone wears: one skinned shape sculpted by ../art/figure.py, coloured and dressed here as you or as
 * a medic, with the cloth, frost, wet and thinning that show on it. ../src/people.ts moves its joints.
 */
import * as THREE from 'three';
import packed from './art/figure.bin?inline';
import { patch } from './kit';
import { lods } from './lods';
import { fabric } from './paint';

type V = [number, number, number];
interface Head { corners: number; runs: number[]; bones: [string, number, number, number, number][]; grip: [number, number]; frame: number[][]; slots: string[]; tools: [number, number][] }

function unpack() {
  const text = atob(packed.slice(packed.indexOf(',') + 1)), b = new Uint8Array(text.length);
  for (let i = 0; i < b.length; i++) b[i] = text.charCodeAt(i);
  const n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head;
  let at = 4 + n;
  const take = (bytes: number) => { const s = b.slice(at, at + bytes); at += bytes; return s; };
  const metres = (count: number) => Float32Array.from(new Int16Array(take(count * 6).buffer), (v) => v / 16384);
  const c = head.corners, tris = head.runs.reduce((a, v) => a + v, 0) * 3;
  const body = { pos: metres(c), index: new Uint16Array(take(tris * 2).buffer), normal: new Int8Array(take(c * 3).buffer), bone: take(c * 4), weight: take(c * 4), slot: take(c), shade: take(c) };
  const tools = head.tools.map(([k, m]) => { const t = { pos: metres(k), index: new Uint16Array(take(m * 2).buffer), normal: new Int8Array(take(k * 3).buffer), color: take(k * 3) }; at += at % 2; return t; });
  return { head, body, tools };
}
const F = unpack();
export const BONES = F.head.bones.map(([name, parent, x, y, z]) => ({ name, parent, at: new THREE.Vector3(x, y, z) }));
export const BONE = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<string, number>;
/** Where a handle runs through a fist: metres down from the wrist, and toward the palm. */
export const GRIP = { down: F.head.grip[0], palm: F.head.grip[1] };
/** Each hand as sculpted (left, right): down the arm, toward the palm, and forward. */
export const HAND = F.head.frame.map((f) => ({ down: new THREE.Vector3(f[0], f[1], f[2]), palm: new THREE.Vector3(f[3], f[4], f[5]), fwd: new THREE.Vector3(f[6], f[7], f[8]) }));

/** What each thing is made of: its colour on you and on a medic, its weave (see `fabric` in paint.ts), and what the weather does to it. */
interface Stuff { you: string; medic?: string; weave?: 'coat' | 'twill' | 'knit' | 'hide'; k?: number; frost?: number; wet?: number; thin?: number; mitt?: boolean }
const STUFF: Record<string, Stuff> = {
  coat: { you: '#742a21', medic: '#c2560f', weave: 'coat', k: 0.8, frost: 0.55, wet: 1, thin: 1 }, trim: { you: '#43201b', medic: '#7c340c', weave: 'coat', k: 0.8, frost: 0.4, wet: 1, thin: 1 },
  trousers: { you: '#33383a', medic: '#1c2531', weave: 'twill', k: 1, frost: 0.15, wet: 1, thin: 0.7 },
  boot: { you: '#33241a', medic: '#2a241f', weave: 'hide', k: 1, wet: 0.5 }, sole: { you: '#15120f' }, lace: { you: '#a08a5e' }, sock: { you: '#6f6656', weave: 'knit', k: 1, frost: 0.4 },
  glove: { you: '#3a2c20', medic: '#1b1e22', weave: 'hide', k: 0.7, mitt: true }, skin: { you: '#b67c5e' }, lip: { you: '#95584a' }, hair: { you: '#3d2a1d', frost: 0.55 }, eye: { you: '#cfc6bc' }, iris: { you: '#1b1411' },
  hat: { you: '#2c3b4c', weave: 'knit', k: 1.1, frost: 0.5 }, band: { you: '#223040', weave: 'knit', k: 1.1, frost: 0.4 }, fur: { you: '#8b7152', medic: '#3a3430', weave: 'knit', k: 0.6, frost: 0.85 },
  canvas: { you: '#5f5136', weave: 'twill', k: 1.2, frost: 0.35, wet: 0.5 }, lid: { you: '#443a26', weave: 'twill', k: 1.2, frost: 0.6, wet: 0.5 }, strap: { you: '#29231a', medic: '#1a1c1e', weave: 'twill', k: 0.8 }, metal: { you: '#8d8a80' }, roll: { you: '#38452f', weave: 'twill', k: 0.8, frost: 0.6, wet: 0.5 },
  lens: { you: '#e9f0f6' }, shell: { you: '#e4e7e8' }, stripe: { you: '#c04a16' }, visor: { you: '#1c2730' }, cross: { you: '#e6e6df', frost: 0.3 },
};
const WEAVES = ['coat', 'twill', 'knit', 'hide'];

const shapes = new Map<string, THREE.BufferGeometry>(), lows = new Map<string, THREE.BufferGeometry>();
/** Whether bodies are drawn with fewer triangles; the pace steps turn it on. */
export const BODY = { simple: false };
export function bodyShape(kind: 'you' | 'medic'): THREE.BufferGeometry { const g = shape(kind); return BODY.simple ? lows.get(kind)! : g; }
/** The shape and its colours for you or a medic; made once and kept. */
function shape(kind: 'you' | 'medic'): THREE.BufferGeometry {
  let g = shapes.get(kind);
  if (g) return g;
  const { body: B, head: H } = F, n = H.corners, col = new Float32Array(n * 3), weave = new Uint8Array(n * 4), stuff = new Uint8Array(n * 4), c = new THREE.Color();
  const table = H.slots.map((name) => { const s = STUFF[name]; return { s, c: new THREE.Color(kind === 'medic' ? s.medic ?? s.you : s.you), w: s.weave ? WEAVES.indexOf(s.weave) : -1 }; });
  for (let i = 0; i < n; i++) {
    const t = table[B.slot[i]], a = B.shade[i] / 255, s = t.s;
    c.copy(t.c).multiplyScalar(0.3 + 0.75 * a).toArray(col, i * 3);
    if (t.w >= 0) weave[i * 4 + t.w] = Math.min(255, (s.k ?? 1) * 200);
    stuff[i * 4] = (s.frost ?? 0) * 255; stuff[i * 4 + 1] = (s.wet ?? 0) * 255; stuff[i * 4 + 2] = (s.thin ?? 0) * 255; stuff[i * 4 + 3] = s.mitt ? 255 : 0;
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(B.normal, 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(B.bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(B.weight, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aWeave', new THREE.BufferAttribute(weave, 4, true)); g.setAttribute('aStuff', new THREE.BufferAttribute(stuff, 4, true));
  // Kept as: what both wear, then what's only yours, then what's only a medic's.
  const [both, you] = H.runs.map((r) => r * 3), own = kind === 'you' ? B.index.subarray(both, both + you) : B.index.subarray(both + you);
  const ix = new Uint16Array(both + own.length); ix.set(B.index.subarray(0, both)); ix.set(own, both);
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  shapes.set(kind, g);
  // The same corners with a third of the triangles, for devices that need it.
  const L = lods().figure, few = L[kind === 'you' ? 1 : 2], lx = new Uint16Array(L[0].length + few.length); lx.set(L[0]); lx.set(few, L[0].length);
  const low = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) low.setAttribute(name, a);
  low.setIndex(new THREE.BufferAttribute(lx, 1)); lows.set(kind, low);
  return g;
}

/** What the weather and the weeks do to the look of a figure. */
export interface Wear { frost: { value: number }; wet: { value: number }; thin: { value: number }; mitt: { value: number } }

function cloth(w: Wear): THREE.MeshLambertMaterial {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    key: 'figure', rim: 0.9, uniforms: { uFrostK: w.frost, uWet: w.wet, uThin: w.thin, uMitt: w.mitt, uWeave: { value: fabric() } },
    vpars: 'attribute vec4 aWeave; attribute vec4 aStuff; uniform float uThin; varying vec3 vOP; varying vec3 vON; varying vec4 vWeave; varying vec4 vStuff;',
    // Worked out after the joints have moved it, since the light, haze and frost need where it really is.
    vmain: `transformed -= normal * aStuff.z * uThin * 0.011;
      vOP = position; vON = normal; vWeave = aWeave; vStuff = aStuff;
      #ifdef USE_SKINNING
        wpp = bindMatrix * vec4(transformed, 1.0);
        wpp = bindMatrixInverse * (boneMatX * wpp * skinWeight.x + boneMatY * wpp * skinWeight.y + boneMatZ * wpp * skinWeight.z + boneMatW * wpp * skinWeight.w);
        wnn = objectNormal;
      #endif`,
    pars: `varying vec3 vOP; varying vec3 vON; varying vec4 vWeave; varying vec4 vStuff; uniform float uFrostK, uWet, uMitt; uniform sampler2D uWeave; float weaveH = 0.0;`,
    color: `{ float near = 1.0 - smoothstep(6.0, 14.0, distance(vWP, uEye));
      vec3 w = pow(abs(normalize(vON)), vec3(4.0)); w /= w.x + w.y + w.z;
      vec4 t = texture2D(uWeave, vOP.zy * 5.0) * w.x + texture2D(uWeave, vOP.xz * 5.0) * w.y + texture2D(uWeave, vOP.xy * 5.0) * w.z;
      weaveH = dot(t - 0.5, vWeave) * near;
      float worn = vnoise(vOP.xy * vec2(9.0, 13.0) + vOP.z * 11.0) - 0.5, any = clamp(dot(vWeave, vec4(1.3)), 0.0, 1.0);
      diffuseColor.rgb *= 1.0 + weaveH * 0.75 + worn * 0.2 * any;
      diffuseColor.rgb *= 1.0 - 0.5 * uWet * vStuff.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.55, 0.62), uMitt * vStuff.w * 0.85);
      if (uFrostK > 0.01) {
        // #142: hoarfrost from your own breath and the bitter air, on the upward faces (hood, shoulders) in specks.
        float up = smoothstep(-0.1, 0.95, normalize(vWN).y), sp = smoothstep(0.3, 0.7, vnoise(vOP.xy * 70.0 + vOP.z * 45.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), uFrostK * vStuff.x * up * (0.35 + 0.65 * sp));
      } }`,
    bump: `{ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float hx = dFdx(weaveH), hy = dFdy(weaveH);
      vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
      normal = normalize(abs(det) * normal + 0.0011 * sign(det) * (hx * r1 + hy * r2)); }`,
  });
}

export interface Body { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; mat: THREE.MeshLambertMaterial; wear: Wear }
export function makeBody(kind: 'you' | 'medic'): Body {
  const wear: Wear = { frost: { value: 0 }, wet: { value: 0 }, thin: { value: 0 }, mitt: { value: 0 } }, mat = cloth(wear), mesh = new THREE.SkinnedMesh(shape(kind), mat);
  const bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
  BONES.forEach((b, i) => { if (b.parent < 0) { bones[i].position.copy(b.at); mesh.add(bones[i]); } else { bones[i].position.copy(b.at).sub(BONES[b.parent].at); bones[b.parent].add(bones[i]); } });
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; // it's always by you, and its box doesn't follow its joints
  return { mesh, bones, mat, wear };
}

/** A scanned tool's shape: its handle runs forward (-z), its edge looks down. */
export function toolShape(which: 'axe' | 'hatchet', size: number, at: V): THREE.BufferGeometry {
  const t = F.tools[which === 'axe' ? 0 : 1], g = new THREE.BufferGeometry(), col = Float32Array.from(t.color, (v) => v / 255), c = new THREE.Color();
  for (let i = 0; i < col.length; i += 3) c.setRGB(col[i], col[i + 1], col[i + 2], THREE.SRGBColorSpace).toArray(col, i);
  g.setAttribute('position', new THREE.BufferAttribute(t.pos.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(t.normal, (v) => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(t.pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex([...t.index]);
  return g.scale(size, size, size).translate(...at);
}
