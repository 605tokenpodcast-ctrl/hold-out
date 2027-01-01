/**
 * What goes through the lake or into it: the boat, the floats of a plane, a loon, an otter, hands that dip for water. Each presses the surface down where it is, and lets it up again behind. All the
 * waves that makes are followed one size and one way at a time, each running at the speed its size has in deep water, and that is all it takes: added up they come out as the narrow fan
 * of waves that a boat draws after it (Kelvin 1887), the bow wave that runs on and comes ashore after the boat has stopped, and the rings round a thing that dips.
 *
 * The sizes and ways lie in a picture (`STIR`), one dot each, and are only ever turned and added to, so nothing in it can grow by itself. It's added up into a picture of the water each
 * frame as the wind's waves are (sea.ts), and costs nothing when nothing stirs.
 */
import * as THREE from 'three';
import { clamp } from './kit';

/** What presses on the water: where (metres, over the map), which way it points (radians, as `heading`: 0 east, a quarter turn south), how far its weight reaches along and across (metres), and how deep it sits (metres). `foam`: how much it churns up, 0..1, so wide, and so far behind its middle. */
export interface Press { x: number; z: number; way: number; long: number; wide: number; deep: number; foam?: number; broad?: number; behind?: number }

/** Where the wakes lie, for the lake's shader: the middle (x, z), how far across the picture is, and how much of it shows, 0..1. */
export const WAKE = { value: new THREE.Vector4(0, 0, 60, 0) };
/** So many sizes each way, and the most things that press at once. */
const MANY = 128, MOST = 4;
/** How far across (metres) the water is that's followed: for craft, and for small things. */
export const WIDE = { craft: 60, small: 11 } as const;
/** How long it goes on after the last of what stirred it (s). */
const LASTS = 22;
/** How quickly waves die away, for each second: all of them, by what made them, and the shortest there are besides. */
export const DIES = { craft: 0.05, small: 0.25, shortest: 0.5 } as const;

const TAU = (Math.PI * 2).toFixed(6), FULL = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** `o0`: each wave as it would stand if time had stopped at the start; `o1`: as it stands now. */
const STIR = `layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; uniform highp sampler2D was; uniform float now, past, size, fresh, dies; uniform vec4 at[${MOST}], shape[${MOST}]; uniform int many;
  vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy); vec2 n = vec2(q - ${MANY / 2}), k = n * ${TAU} / size; float l = length(k); vec2 b = fresh > 0.5 ? vec2(0.0) : texelFetch(was, q, 0).xy; if (l <= 0.0) { o0 = o1 = vec4(0.0); return; }
    float w = sqrt(9.81 * l + 7.4e-5 * l * l * l), far = length(n) / ${(MANY / 2).toFixed(1)}; b *= exp(-past * (dies + ${DIES.shortest.toFixed(3)} * far * far));
    vec2 turn = vec2(cos(w * now), sin(w * now));
    for (int i = 0; i < many; i++) {
      // (how the thing's weight is spread, as waves; those the picture is too coarse for are let go of smoothly)
      vec2 a = shape[i].xy; float u = dot(k, a) * shape[i].z, v = dot(k, vec2(-a.y, a.x)) * shape[i].w, p = exp(-0.5 * (u * u + v * v)) * smoothstep(1.0, 0.7, far) * at[i].z; float t = -${TAU} * (fract(n.x * fract(at[i].x / size)) + fract(n.y * fract(at[i].y / size)));
      b += mul(vec2(0.0, -w * p), mul(vec2(cos(t), sin(t)), turn));
    }
    o0 = vec4(b, 0.0, 1.0); o1 = vec4(mul(b, vec2(turn.x, -turn.y)), 0.0, 1.0);
  }`;
const ROWS = `layout(location = 0) out vec4 o0; uniform highp sampler2D waves; uniform float side, size;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy); float z = (float(q.y) + 0.5) / side; o0 = vec4(0.0);
    for (int j = 0; j < ${MANY}; j++) { float n = float(j - ${MANY / 2}), a = ${TAU} * fract(n * z); vec2 s = texelFetch(waves, ivec2(q.x, j), 0).xy, e = vec2(cos(a), sin(a)), h = vec2(s.x * e.x - s.y * e.y, s.x * e.y + s.y * e.x); o0 += vec4(h, n * ${TAU} / size * h); }
  }`;
/** Slopes east and south, foam, and height. */
const SUMS = `layout(location = 0) out vec4 o0; uniform highp sampler2D rows, froth; uniform float side, size;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy); float x = gl_FragCoord.x / side; vec3 s = vec3(0.0);
    for (int i = 0; i < ${MANY}; i++) { float n = float(i - ${MANY / 2}), a = ${TAU} * fract(n * x); vec2 e = vec2(cos(a), sin(a)); vec4 h = texelFetch(rows, ivec2(i, q.y), 0); s += vec3(-n * ${TAU} / size * (h.x * e.y + h.y * e.x), -(h.z * e.y + h.w * e.x), h.x * e.x - h.y * e.y); }
    o0 = vec4(s.xy, texelFetch(froth, q, 0).g, s.z);
  }`;
const shader = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const plain = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;

export class Wake {
  private state: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null; private rows: THREE.WebGLRenderTarget | null = null;
  private clock = 0; private left = 0; private fresh = true; private now: Press[] = []; private seen = new Map<string, number>(); private made = 256;
  private uStir = { was: { value: null as THREE.Texture | null }, now: { value: 0 }, past: { value: 0 }, size: { value: 1 }, dies: { value: 0 }, fresh: { value: 1 }, at: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, shape: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, many: { value: 0 } };
  private uRows = { waves: { value: null as THREE.Texture | null }, side: { value: 256 }, size: this.uStir.size };
  private uSums = { rows: { value: null as THREE.Texture | null }, froth: { value: null as THREE.Texture | null }, side: this.uRows.side, size: this.uStir.size };
  private passes = [shader(this.uStir, STIR), shader(this.uRows, ROWS), shader(this.uSums, SUMS)] as const;
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.passes[0] as THREE.ShaderMaterial);
  private scene = new THREE.Scene(); private cam = new THREE.Camera();
  constructor() { this.tri.frustumCulled = false; this.scene.add(this.tri); }

  /** Whether any of it is to be seen. */
  get on() { return this.left > 0; }
  /** Nothing has stirred. */
  still() { this.left = 0; this.fresh = true; this.now = []; WAKE.value.w = 0; }
  /**
   * What presses on the water this frame. `craft`: it's as big as a boat, and the picture is wide; that comes before small things, which have to be near to show. What's seen of it is what lies round `mid`, which may go along: the picture comes round again at its edges, and what runs out over one has died away before it's back in sight.
   */
  press(all: Press[], craft: boolean, mid: { x: number; z: number }) {
    const size = craft ? WIDE.craft : WIDE.small, W = WAKE.value, far = Math.hypot(mid.x - W.x, mid.z - W.y) > size * 0.3;
    if (this.left > 0 && !craft && W.z > WIDE.small) return; // a boat's been by: small things wait till that's over
    if (this.left <= 0 || W.z !== size || far) { this.still(); this.clock = 0; W.set(mid.x, mid.z, size, 0); }
    W.x = mid.x; W.y = mid.z; if (this.now.length > 2 * MOST) this.now = []; // (nobody's drawing it: too far from the lake)
    this.now.push(...all); this.left = LASTS;
  }
  /** And what would be there by now if it had gone on so for a while: `at` tells what pressed so many seconds ago. */
  before(r: THREE.WebGLRenderer, secs: number, at: (ago: number) => Press[], mid: { x: number; z: number }) {
    const was = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false;
    for (let t = secs; t > 0; t -= 0.05) { this.press(at(t), true, mid); this.stir(r, 0.05); this.now = []; } r.setRenderTarget(was); r.autoClear = auto;
  }
  private stir(r: THREE.WebGLRenderer, dt: number) {
    const U = this.uStir, W = WAKE.value, past = Math.min(dt, 0.1); this.state ??= [0, 1].map(() => new THREE.WebGLRenderTarget(MANY, MANY, { ...plain, count: 2, type: THREE.FloatType })) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    const [a, b] = this.state; this.clock += past; this.left -= past; U.was.value = a.textures[0]; U.now.value = this.clock; U.past.value = past; U.size.value = W.z; U.dies.value = W.z > WIDE.small ? DIES.craft : DIES.small; U.fresh.value = this.fresh ? 1 : 0; this.fresh = false;
    U.many.value = Math.min(MOST, this.now.length); this.now.slice(0, MOST).forEach((p, i) => { U.at.value[i].set(p.x, p.z, p.deep * past * 2 * Math.PI * p.long * p.wide / (W.z * W.z), 0); U.shape.value[i].set(Math.cos(p.way), Math.sin(p.way), p.long, p.wide); });
    this.run(r, 0, b); this.state = [b, a];
  }
  /** A frame's worth. `side`: how many steps a side the picture has it goes into. True if there's any of it. */
  update(r: THREE.WebGLRenderer, dt: number, side: number): boolean {
    this.made = side; if (this.left <= 0) { if (WAKE.value.w) this.still(); return false; }
    this.stir(r, dt); WAKE.value.w = clamp(this.left / 4); return true;
  }
  /** What's being churned up now, for the foam (sea.ts): where (x, z), how wide, and how much. */
  churned(to: THREE.Vector4[]): number {
    let n = 0; for (const p of this.now) if (p.foam && n < to.length) { const b = p.behind ?? 0; to[n++].set(p.x - Math.cos(p.way) * b, p.z - Math.sin(p.way) * b, p.broad ?? p.wide, p.foam); } this.now = []; return n;
  }
  /** Adds it all up into a layer of the lake's picture. */
  draw(r: THREE.WebGLRenderer, to: THREE.WebGLArrayRenderTarget, layer: number, froth: THREE.Texture) {
    const side = this.made; if (this.rows?.height !== side) { this.rows?.dispose(); this.rows = new THREE.WebGLRenderTarget(MANY, side, { ...plain, type: THREE.FloatType }); }
    this.uRows.side.value = side; this.uRows.waves.value = this.state![0].textures[1]; this.run(r, 1, this.rows); this.uSums.rows.value = this.rows.texture; this.uSums.froth.value = froth; this.run(r, 2, to, layer);
  }
  private run(r: THREE.WebGLRenderer, which: 0 | 1 | 2, to: THREE.WebGLRenderTarget, layer = 0) { this.tri.material = this.passes[which]; r.setRenderTarget(to, layer); r.render(this.scene, this.cam); }
  ask(r: THREE.WebGLRenderer) { for (const m of this.passes) { this.tri.material = m; r.compile(this.scene, this.cam); } }
  dispose() { for (const t of [...this.state ?? [], this.rows]) t?.dispose(); this.state = this.rows = null; for (const m of this.passes) m.dispose(); this.tri.geometry.dispose(); this.still(); }
}
