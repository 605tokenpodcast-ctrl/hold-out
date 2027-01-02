/**
 * Snow that's really pushed down: by boots and snowshoes, hooves and paws, the toboggan, and your legs as you wade. Everything that has gone into
 * the snow near you is drawn from straight above into a picture of how far down it went (`Pressed.draw`), and the ground there is drawn in
 * pieces fine enough to follow it, in place of its own squares. So a print has walls that hide its floor and throw their shade into it.
 * Looks only. It goes into drifts too (drifts.ts). Farther off, on ice, and on devices short of time, prints lie flat on the ground as they always have (fx.ts, grooves.ts).
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { snowCover } from '../../src/sim/climate';
import { SWEPT, deepAt, packed } from '../../src/sim/winter';
import { Tile } from '../../src/sim/world';
import { FIRES } from './firemarks';
import { S, clamp, patch, type Patch } from './kit';
import type { Drifts } from './drifts';
import { CUTS, SWEEP, isLake, type Land } from './land';
import { DOWN, EDGE, FAR, NEAR, ORDER, P, asks, rimOff, type Bearing } from './snowmap';

const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
/** How far off the ground's finer pieces are drawn, a little further than they're needed. */
const REACH = EDGE[1] + 0.75;
/** Half a tile: a square of the ground's own (metres). The most of them drawn finely at once. */
const CELL = S / 2, MOST = 512, KEPT = 480;
/** Ground that's cut finer than that (creeks' banks, shores, broken rock) goes in pieces as small as it is cut, so many to a square; and so many of such squares at once. */
const BITS = CUTS * CUTS, CUT = 112;
/** What's known of a square, in numbers, for each of its four corners: how high it is, which way it faces (x, z) and its colour, three roots in one number (a corner may have no more than 16 sorts of number to it); and its covers. */
const KNOWN = 32, ABOUT = [['sqLie', 16], ['sqCover', 16]] as const;
export const inOne = (r: number, g: number, b: number) => { const q = (v: number) => Math.round(Math.sqrt(clamp(v)) * 255); return q(r) * 65536 + q(g) * 256 + q(b); };
/** How many dots across the pictures are, at the pace's first steps and at its third. */
const DOTS = [2048, 1280];
/** How many steps a side the pieces have by how near they are to the eye (metres), at the pace's first steps and at its third. */
const FINE = [[64, 32, 12], [40, 20, 8]], FINE_CUT = [[6, 4, 2], [5, 3, 1]], AWAY = [6.5, 9.5];

/** A piece of ground stands where one of its squares did: its corners as the square has them, carried across the same two triangles, and then pushed down. */
const PIECE = {
  vpars: `attribute vec3 sq; attribute mat4 sqLie, sqCover; ${DOWN}`,
  vmain: `{
    float a = position.x, b = position.z; vec4 w = a + b <= 1.0 ? vec4(1.0 - a - b, a, b, 0.0) : vec4(0.0, 1.0 - b, 1.0 - a, a + b - 1.0), lie = vec4(0.0), k; vec3 c, tone = vec3(0.0);
    for (int i = 0; i < 4; i++) { k = sqLie[i]; c = floor(vec3(k.w / 65536.0, mod(k.w / 256.0, 256.0), mod(k.w, 256.0))) / 255.0; tone += c * c * w[i]; lie += vec4(k.x, k.y, sqrt(max(0.0, 1.0 - k.y * k.y - k.z * k.z)), k.z) * w[i]; }
    vec2 at = sq.xy + (sq.z > 0.0 ? vec2(a, b) * normal.y * ${CELL.toFixed(1)} : vec2(0.0)); vCover = sqCover * w; vColor = vec4(tone, 1.0);
    wpp = vec4(at.x, lie.x, at.y, 1.0); wnn = lie.yzw; ${SWEEP.main} if (sq.z > 0.0) wpp.y += pressed(at, sq.z); transformed = wpp.xyz - vec3(0.0, position.y * 0.07, 0.0);
    transformedNormal = normalMatrix * wnn; vNormal = normalize(transformedNormal);
  }`,
};

/** How a spot of it is lit: how steep it is, how much of the sky it sees past what stands round it, and whether that stands in a light's way. */
const PIT = {
  pars: `${DOWN} uniform float uLies; float gStir = 0.0, gHigh = 0.0, gSky = 1.0, gHeap = 0.0; vec2 gLean = vec2(0.0); vec3 gRound = vec3(0.0);
    float past(vec3 way) {
      if (gStir <= 0.0) return 1.0;
      vec3 w = (vec4(way, 0.0) * viewMatrix).xyz, n = normalize(vWN); float f = max(length(w.xz), 1e-3); vec2 d = w.xz / f; if (w.y <= 0.0) return 1.0;
      // (on a slope that's turned from the sun it comes in flat along the snow, and into no hole at all)
      float up = max((w.y + dot(n.xz, w.xz) / n.y) / f, 0.0);
      float far = min((0.05 - gHigh) / max(up, 0.02), 1.7), lit = 1.0; if (far < 0.006) return 1.0;
      for (int i = 1; i <= 14; i++) { float t = far * pow(float(i) / 14.0, 1.5), over = gHigh + t * up - pressed(vWP.xz + d * t, 0.004 + t * 0.09); lit = min(lit, 1.0 + over / (0.012 + 0.16 * t)); if (lit <= 0.0) break; }
      return max(smoothstep(0.0, 1.0, lit), smoothstep(-0.02, 0.01, gHigh)); // (the rim itself stands in nobody's way: its crest had a dark crack along it)
    }`,
  before: `{
    float wide = max(max(length(dFdx(vWP.xz)), length(dFdy(vWP.xz))), 0.004), away = distance(vWP, uEye); vec2 p = vWP.xz, q = (p - uWinFar.xy) / uWinFar.z;
    gStir = uHere.z * dot(textureLod(uDown, vec3(q, 1.0), 5.0).rg + textureLod(uDown, vec3(q, 1.0), 2.0).rg, vec2(1.0)); if (gStir < 0.0004) gStir = 0.0;
    if (gStir > 0.0) {
      float e = max(wide * 0.8, 0.006); gHigh = pressed(p, wide);
      // (its walls are looked at a little more widely too, or each crumb of them shows as a rib from top to bottom; what's shallow, a bird's toes, keeps its edges)
      float even = 0.85 * smoothstep(0.012, 0.04, -pressed(p, 0.05)); gLean = vec2(0.0); for (int i = 0; i < 2; i++) { float s = i == 0 ? e : e + 0.026; gLean += (i == 0 ? 1.0 - even : even) * vec2(pressed(p + vec2(s, 0.0), wide) - pressed(p - vec2(s, 0.0), wide), pressed(p + vec2(0.0, s), wide) - pressed(p - vec2(0.0, s), wide)) / (2.0 * s); }
      // (Seen from above a wall is a line, so all there is about it runs straight down it in streaks. Snow breaks in crumbs, which differ with the height too; but none so steep that a sunlit wall would be dark there.)
      float y = vWP.y, l = length(gLean); gLean += 0.35 * l * smoothstep(0.4, 1.4, l) * (vec2(vnoise(p * 41.0 + y * vec2(37.0, -29.0)), vnoise(p.yx * 41.0 + y * vec2(-33.0, 39.0) + 9.0)) - 0.5); gLean *= min(1.0, 3.5 / max(length(gLean), 1e-4));
      if (gHigh > 0.002) gHeap = smoothstep(0.002, 0.02, gHigh) * length(vec2(pressed(p + vec2(0.09, 0.0), 0.07) - pressed(p - vec2(0.09, 0.0), 0.07), pressed(p + vec2(0.0, 0.09), 0.07) - pressed(p - vec2(0.0, 0.09), 0.07))) / 0.18; // (how steep it is as a whole)
      gSky = 0.0; for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472 + 0.35; vec2 d = vec2(cos(a), sin(a)); float t = max((pressed(p + d * 0.13, 0.06) - gHigh) / 0.13, (pressed(p + d * 0.34, 0.16) - gHigh) / 0.34);
        if (away < 9.0) t = max(t, (pressed(p + d * 0.045, 0.022) - gHigh) / 0.045); t = max(t, 0.0); gSky += 1.0 / (1.0 + t * t) / 6.0;
      }
      gOpen = gSky * gSky * gSky * smoothstep(-0.03, 0.0, gHigh); // (what's down in a hole has only the sky straight over it)
      // Where little snow lies a foot goes right through it to the ground; and what's trodden has lost its ripples.
      float into = max(-gHigh, 0.0); gBare = 1.0 - smoothstep(0.6, 0.95, into / uLies) * smoothstep(0.13, 0.07, uLies); gCalm = 1.0 - 0.75 * smoothstep(0.004, 0.03, into);
    }
  }`,
  // Packed, it's a little darker; and the light that has been through snow is bluer the deeper it went.
  // The crumbs along its rim stand steep, but they're small and light goes through them: with all of that slope they'd catch the light as a white
  // fringe, and the hole would look like a lump. (Not so a whole bank of it: that's lit by its slope, or it would start with an edge.)
  after: `if (gStir > 0.0) { gLie += gLean * min(1.0, (mix(0.25, 3.5, smoothstep(0.0, 0.09, -gHigh)) + gHeap) / max(length(gLean), 1e-4)); float into = clamp(-gHigh / 0.3, 0.0, 1.0); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.79, 0.86, 0.945), sqrt(into) * 0.75 * gCover); }`,
  glow: `if (gStir > 0.0) outgoingLight *= mix(vec3(0.36, 0.44, 0.56), vec3(1.0), mix(1.0, gSky * mix(0.6, 1.0, gSky), gCover)); if (gStir > 0.0) outgoingLight += diffuseColor.rgb * RECIPROCAL_PI * gRound * vec3(0.055, 0.08, 0.125) * (1.0 - gSky) * gCover;`,
};

/** The ground's own material, for the pieces. */
export function pressedGround(spec: Patch): THREE.MeshLambertMaterial {
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    ...spec, key: 'ground-pressed', uniforms: { ...spec.uniforms, ...asks, uLies: P.lies },
    vpars: `${spec.vpars ?? ''} ${PIECE.vpars}`, vmain: PIECE.vmain, pars: `${spec.pars ?? ''} ${PIT.pars}`, color: `${PIT.before} ${spec.color ?? ''} ${PIT.after}`, glow: `${PIT.glow} ${spec.glow ?? ''}`,
  });
  const make = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    make.call(mat, sh, r);
    // (The hem is lit as the edge it hangs from, not as what's under the snow: where it shows at all it was a row of dark dots.)
    sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', 'transformed.y += position.y * 0.07;\n#include <worldpos_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('occluded(vWP);', 'occluded(vWP); gOcc.x = min(gOcc.x, gSky * mix(0.25, 1.0, gSky)); gBack *= smoothstep(-0.02, 0.0, gHigh) * gSky; /* (what the walls throw on each other is reckoned in already) */')
      .replace(/RE_Direct\( directLight,/g, 'if (gStir > 0.0) { gRound += directLight.color * max((vec4(directLight.direction, 0.0) * viewMatrix).y, 0.0); directLight.color *= past(directLight.direction); }\nRE_Direct( directLight,');
  };
  return mat;
}

/** How deep a foot goes that finds no hold till the bottom of what's loose, at a place (tiles): metres. None where there's no snow to speak of or none lies. `shade`: how deep in the trees' shade it is, 0..1. */
export function loose(g: Game, x: number, y: number, shade = 0): number {
  const tx = Math.floor(x), ty = Math.floor(y), c = snowCover(g.season); if (c < 0.25 || !g.inBounds(tx, ty)) return 0;
  const t = g.tileAt(tx, ty), k = lying(c); if (t === Tile.Rock) return 0.25 * k; if (SWEPT.has(t)) return 0;
  if (g.crust()) return 0.012; if (packed(g, tx, ty)) return Math.min(k, 0.03);
  return (deepAt(g, tx, ty) ? 0.45 : k) * (1 - 0.4 * shade) * nearFire(x * S, y * S);
}
/** How deep it lies over open ground (metres), by how much of it there is, 0..1. */
export const lying = (cover: number) => 0.045 + 0.165 * clamp((cover - 0.25) / 0.75);
const nearFire = (x: number, z: number) => { let k = 1; for (const f of FIRES.melt.value) if (f.z > 0) k = Math.min(k, clamp((Math.hypot(x - f.x, z - f.y) - f.z * 0.9) / 0.5)); return k; };

/** One of those who leave marks (Marks, Grooves). */
export class Layer implements Bearing {
  readonly at = new Set<number>();
  /** Those of them something's heaped up on. */
  readonly heaped = new Set<number>();
  /** `smooth`: all it has is broad and even, so where there's nothing else the ground needn't be drawn any finer than from afar. */
  constructor(private of: Pressed, readonly smooth = false) {}
  get on() { return this.of.on; }
  /** All of it is about to be laid again. */
  begin() { this.at.clear(); this.heaped.clear(); this.of.stale(); }
  /** A mark is laid at a place, reaching so far (metres). How deep it can go (metres): 0, and it lies flat, on ice, drifts and the like. */
  take(x: number, z: number, r: number): number {
    if (!this.of.on) return 0;
    const W = this.of.wide, a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL); let room = 9;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) room = Math.min(room, this.of.roomAt(i, j, x - r, z - r, x + r, z + r)); if (room < 0.004) return 0;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) this.at.add(j * W + i); return room;
  }
  /** Something's heaped up there, as far as the ground is drawn so (`rim`). */
  rise(x: number, z: number, r: number) {
    if (!this.of.on) return; const W = this.of.wide;
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) { this.at.add(j * W + i); this.heaped.add(j * W + i); }
  }
}

export class Pressed {
  readonly group = new THREE.Group();
  /** Whether it's drawn so at all: some devices haven't the time, and some can't. */
  on = false;
  readonly wide: number;
  private layers: Layer[] = []; private marks = new THREE.Scene(); private inked: THREE.ShaderMaterial[] = [];
  /** The two pictures, near and far. */
  private down: THREE.WebGLArrayRenderTarget | null = null; private fresh = false; private able: boolean | null = null; private step = -1;
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = []; private bits: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = []; private first: THREE.Mesh; readonly material: THREE.MeshLambertMaterial;
  /** Each square drawn finely, and what's known of it; and how much room each square has under it, once asked. */
  private fine = new Map<number, Float32Array>(); private rooms = new Map<number, number>();
  private dirty = true; private laid = true; private at = new THREE.Vector2(1e9, 0); private eye = new THREE.Vector2(1e9, 0); private till = 0; private worn = -1; private lay = '';

  /** `other`: ground someone else draws at a point in tiles (what moose have trodden). `over`: what lies on the ground and can be pushed down with it (drifts.ts). */
  constructor(private g: Game, private land: Land, private other: (x: number, y: number) => boolean, private over: Pick<Drifts, 'has' | 'points' | 'hole' | 'finer'> | null = null) {
    this.wide = g.world.w * 2; this.material = pressedGround(land.spec);
    // (Never seen: it's here so that the pieces' shader is made with all the others at the start (World3D.makeShaders), also where the pace only gets to them later on.)
    this.ink(this.rim); const first = new THREE.Mesh(piece(1), this.material); first.geometry.instanceCount = 1; first.visible = false; first.receiveShadow = true; first.frustumCulled = false; this.group.add(this.first = first);
  }
  /** The squares next to those something's heaped up on that aren't drawn finely: it has to have run out before them, or it would end in a cut. */
  private rim = rims(); private rimmed = '';
  private rims(now: Set<number>) {
    const W = this.wide, out = new Set<number>(); for (const l of this.layers) for (const s of l.heaped) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = s + b * W + a; if (!now.has(q)) out.add(q); }
    const key = [...out].join(); if (key === this.rimmed) return; this.rimmed = key; this.dirty = true;
    const at = this.rim.geometry.attributes.rim as THREE.InstancedBufferAttribute; let n = 0; for (const s of out) if (n < at.count) at.setXYZ(n++, (s % W + 0.5) * CELL, (Math.floor(s / W) + 0.5) * CELL, CELL / 2);
    if (!n) at.setXYZ(n++, 0, 0, 0); (this.rim.geometry as THREE.InstancedBufferGeometry).instanceCount = n; at.needsUpdate = true; // (one of no size is always drawn, so its shader is made at the start)
  }
  /** Asked before it's settled what ground is drawn from here: whoever heaps up what has been walked on does it now (mounds.ts). */
  humps: ((me: THREE.Vector3) => void) | null = null;
  /** Whether anyone but `own` has left marks somewhere, so far round it (metres), on ground that can all be drawn from here. */
  marked(own: Layer, x: number, z: number, r: number): boolean {
    let some = false; for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) { if (!this.room(i, j)) return false; some ||= this.layers.some((l) => l !== own && l.at.has(j * this.wide + i)); }
    return some;
  }
  layer(smooth = false): Layer { const l = new Layer(this, smooth); this.layers.push(l); return l; }
  /** Something that draws marks into the snow (`intoSnow`). */
  ink(o: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) { o.frustumCulled = false; this.marks.add(o); this.inked.push(o.material); }

  /** For the step of the pace (pace.ts) it's drawn at. True if that has turned it on or off, so all marks have to be laid again. */
  set(r: THREE.WebGLRenderer, level: number, fast: boolean): boolean {
    this.able ??= r.extensions.has('EXT_color_buffer_float'); const step = !this.able || fast || level > 2 ? -1 : level > 1 ? 1 : 0; if (step === this.step) return false;
    const was = this.on; this.step = step; this.on = step >= 0; this.drop();
    if (this.on) this.build(step); else { for (const s of [...this.fine.keys()]) this.give(s); P.here.value.z = 0; this.lay = ''; }
    this.stale(); return was !== this.on;
  }
  private drop() { for (const m of [...this.mesh, ...this.bits]) { m.geometry.dispose(); m.removeFromParent(); } this.mesh = []; this.bits = []; this.down?.dispose(); this.down = null; }
  private build(step: number) {
    const px = DOTS[step]; this.fresh = true; this.down = new THREE.WebGLArrayRenderTarget(px, px, 2, { format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    P.down.value = this.down.texture;
    const put = (g: THREE.InstancedBufferGeometry) => { const m = new THREE.Mesh(g, this.material); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 5; this.group.add(m); return m; };
    this.mesh = FINE[step].map((n) => put(piece(n))); this.bits = FINE_CUT[step].map((n) => put(piece(n, 1 / CUTS, CUT * BITS))); for (const m of this.bits) m.visible = false;
  }
  stale() { this.dirty = this.laid = true; }
  /** The graphics card has forgotten the pictures. */
  again() { this.stale(); this.fresh = true; }

  /** How far down it can go in a square (metres): none in water, on ice, or on ground that isn't the land's own to draw; and near water no further than would let that in. */
  room(i: number, j: number): number {
    const k = j * this.wide + i, had = this.rooms.get(k); if (had !== undefined) return had;
    const { w, h, tiles } = this.g.world, x = i >> 1, y = j >> 1, R = this.land.relief; let v = 9;
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || this.other((i + 0.5) / 2, (j + 0.5) / 2) || this.over?.finer((i + 0.5) / 2, (j + 0.5) / 2) && !this.over.has(k)) v = 0;
    else if (R.cuts.has(i, j)) v = 9; // (it goes by the very spot there: `roomAt`)
    else {
      const t = tiles[y * w + x]; if (isLake(t) || t === Tile.Creek) v = 0;
      let creek = false, lake = false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = tiles[(y + b) * w + x + a]; creek ||= q === Tile.Creek; lake ||= isLake(q); }
      if (creek || lake) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = (j + b) * R.n + i + a; v = Math.min(v, R.grid[c] - Math.max(lake ? 0.02 : -9, creek ? R.creek[c] : -9) - 0.05); }
    }
    this.rooms.set(k, v = Math.max(0, v)); return v;
  }

  /** The same for a mark that reaches from one place to another (metres) in a square that's cut finely: above the water no further than that, and not at all down a broken rock's face. */
  roomAt(i: number, j: number, x0: number, z0: number, x1: number, z1: number): number {
    const all = this.room(i, j), R = this.land.relief; if (!all || !R.cuts.has(i, j)) return all;
    const at = (v: number, o: number) => clamp(v / CELL - o, 0, 1) * CUTS, a = Math.floor(at(x0, i)), b = Math.ceil(at(x1, i)), c = Math.floor(at(z0, j)), d = Math.ceil(at(z1, j)); let low = 9, high = -9, v = all;
    for (let q = c; q <= d; q++) for (let p = a; p <= b; p++) { const x = (i + p / CUTS) / 2, y = (j + q / CUTS) / 2, h = R.at(x, y); low = Math.min(low, h); high = Math.max(high, h); v = Math.min(v, h - Math.max(0.02, R.inBrook(x, y) > 0 ? R.creekAt(x, y) : -9) - 0.05); }
    return R.stony(i, j) && high - low > 0.16 ? 0 : Math.max(0, v);
  }

  /** Every frame, before the picture's drawn. `me`, `eye`: over the map; `now`: seconds of play; `till`: when the last of it will have sunk in; `lay`: goes over when drifts and the like have changed. */
  draw(r: THREE.WebGLRenderer, me: THREE.Vector3, eye: THREE.Vector3, now: number, till: number, lay: string) {
    if (!this.on || !this.down) return;
    if (lay !== this.lay) { this.lay = lay; this.rooms.clear(); for (const s of [...this.fine.keys()]) this.give(s); this.laid = true; }
    P.here.value.set(me.x, me.z, 1); P.lies.value = lying(snowCover(this.g.season));
    if (this.worn !== this.land.wornRev) { this.worn = this.land.wornRev; for (const [s, d] of this.fine) this.ask(s, d); this.laid = true; }
    if (this.laid || Math.hypot(me.x - this.at.x, me.z - this.at.y) > 0.5 || Math.hypot(eye.x - this.eye.x, eye.z - this.eye.y) > 0.8) this.pick(me, eye);
    // The near picture lies between you and the eye, the far one round you; each moves on by whole metres.
    const dx = eye.x - me.x, dz = eye.z - me.z, k = Math.min(0.5, 2.6 / Math.max(0.01, Math.hypot(dx, dz))); this.move(P.win.value, me.x + dx * k, me.z + dz * k); this.move(P.winFar.value, me.x, me.z);
    if (this.dirty || now < this.till + 0.05) { this.print(r, 0, P.win.value); this.print(r, 1, P.winFar.value); this.dirty = this.fresh = false; }
    this.till = till;
  }
  private move(win: THREE.Vector3, x: number, z: number) {
    const mx = win.x + win.z / 2, mz = win.y + win.z / 2; if (Math.abs(x - mx) < 0.6 && Math.abs(z - mz) < 0.6) return;
    win.x = Math.round(x) - win.z / 2; win.y = Math.round(z) - win.z / 2; this.dirty = true;
  }
  private print(r: THREE.WebGLRenderer, which: number, win: THREE.Vector3) {
    // (Its smaller copies are made of both at once, so only after the second; but the first time, three.js makes room for them by this.)
    this.down!.texture.generateMipmaps = which > 0 || this.fresh;
    for (const m of this.inked) (m.uniforms.win.value as THREE.Vector3).copy(win);
    const was = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.autoClear;
    r.setClearColor(0, 0); r.autoClear = false; r.setRenderTarget(this.down!, which); r.clear(true, false, false); r.render(this.marks, flat); r.setRenderTarget(was); r.setClearColor(color, alpha); r.autoClear = auto;
  }

  /** Which squares are drawn finely, and how finely. */
  private pick(me: THREE.Vector3, eye: THREE.Vector3) {
    this.humps?.(me); this.laid = false; this.at.set(me.x, me.z); this.eye.set(eye.x, eye.z);
    const W = this.wide, want: { s: number; d: number }[] = [], seen = new Set<number>(), plain = new Set<number>();
    for (const l of [...this.layers].sort((a, b) => +a.smooth - +b.smooth)) for (const s of l.at) {
      if (seen.has(s) || !this.room(s % W, Math.floor(s / W))) continue; seen.add(s); if (l.smooth) plain.add(s);
      const d = Math.hypot((s % W + 0.5) * CELL - me.x, (Math.floor(s / W) + 0.5) * CELL - me.z); if (d < REACH) want.push({ s, d });
    }
    if (want.length > KEPT) { want.sort((a, b) => a.d - b.d); want.length = KEPT; }
    const cut = want.filter((q) => this.cut(q.s)); if (cut.length > CUT) { cut.sort((a, b) => a.d - b.d); const over = new Set(cut.slice(CUT)); want.splice(0, want.length, ...want.filter((q) => !over.has(q))); }
    const now = new Set(want.map((q) => q.s)); for (const s of [...this.fine.keys()]) if (!now.has(s)) this.give(s);
    for (const { s } of want) if (!this.fine.has(s)) { const d = new Float32Array(KNOWN * (this.cut(s) ? BITS : 1)); this.fine.set(s, d); this.land.hole(s, true); this.over?.hole(s, true); this.ask(s, d); } // (in that order: it tells how the ground lies once it's drawn from here)
    this.rims(now); const many = this.mesh.map(() => 0);
    // (One with no size to it is always drawn, or the shader would be made at the first print.)
    const small = this.bits.map(() => 0); for (const m of this.mesh) { this.about(m, 'sq').setXYZ(0, 0, 0, -1); }
    many[many.length - 1] = 1;
    for (const { s } of want) {
      const x = s % W * CELL, z = Math.floor(s / W) * CELL, d = Math.hypot(x + CELL / 2 - eye.x, z + CELL / 2 - eye.z), l = plain.has(s) || d >= AWAY[1] ? 2 : d < AWAY[0] ? 0 : 1;
      const known = this.fine.get(s)!; if (known.length > KNOWN) {
        const m = this.bits[l], sq = this.about(m, 'sq'), to = ABOUT.map(([k]) => this.about(m, k).array as Float32Array), blur = CELL / CUTS / FINE_CUT[this.step][l] * 0.7;
        for (let b = 0; b < BITS; b++) { const n = small[l]++; sq.setXYZ(n, x + b % CUTS * CELL / CUTS, z + Math.floor(b / CUTS) * CELL / CUTS, blur); for (let k = 0; k < 16; k++) { to[0][n * 16 + k] = known[b * KNOWN + k]; to[1][n * 16 + k] = known[b * KNOWN + 16 + k]; } }
        continue;
      }
      const n = many[l]++; this.about(this.mesh[l], 'sq').setXYZ(n, x, z, CELL / FINE[this.step][l] * 0.7);
      let o = 0; for (const [k, size] of ABOUT) { (this.about(this.mesh[l], k).array as Float32Array).set(known.subarray(o, o + size), n * size); o += size; }
    }
    [...this.mesh, ...this.bits].forEach((m, k) => { const l = k % this.mesh.length, n = (k < this.mesh.length ? many : small)[l]; m.geometry.instanceCount = n; m.visible = n > 0; for (const k of ['sq', ...ABOUT.map((q) => q[0])]) { const a = this.about(m, k); a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } });
  }
  private about(m: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>, k: string) { return m.geometry.attributes[k] as THREE.InstancedBufferAttribute; }
  private give(s: number) { this.fine.delete(s); this.land.hole(s, false); this.over?.hole(s, false); }
  private corner = new Float32Array(12); private points = new Float32Array(12 * (CUTS + 1) ** 2);
  private cut(s: number) { return this.land.relief.cuts.has(s % this.wide, Math.floor(s / this.wide)) || !!this.over?.has(s); }
  private ask(s: number, to: Float32Array) {
    const i = s % this.wide, j = Math.floor(s / this.wide), D = this.corner;
    if (to.length > KNOWN) { // each bit of it, by the very points it's cut to
      const D = this.points; if (this.over?.has(s)) this.over.points(s, D); else if (!this.land.points(s, D)) return;
      for (let b = 0; b < BITS; b++) for (let k = 0; k < 4; k++) { const o = ((Math.floor(b / CUTS) + (k >> 1)) * (CUTS + 1) + b % CUTS + (k & 1)) * 12, t = b * KNOWN + k * 4; to[t] = D[o]; to[t + 1] = D[o + 1]; to[t + 2] = D[o + 3]; to[t + 3] = inOne(D[o + 8], D[o + 9], D[o + 10]); for (let q = 0; q < 4; q++) to[t + 16 + q] = D[o + 4 + q]; }
      return;
    }
    for (let k = 0; k < 4; k++) { this.land.corner(i + (k & 1), j + (k >> 1), D, 0); to.set([D[0], D[1], D[3], inOne(D[8], D[9], D[10])], k * 4); to.set(D.subarray(4, 8), 16 + k * 4); }
  }
  /** Whether snow's heaped up at a point in tiles against what stands there. */
  banked(x: number, y: number) { const i = Math.floor(x * 2), j = Math.floor(y * 2), s = j * this.wide + i; return this.on && this.layers.some((l) => l.heaped.has(s)) && this.room(i, j) > 0; }
  /** How many squares are drawn finely now. */
  get count() { return this.fine.size; }
  dispose() { this.drop(); this.rim.geometry.dispose(); this.first.geometry.dispose(); this.material.dispose(); for (const m of this.inked) m.dispose(); P.here.value.z = 0; P.down.value = null; }
}

function rims(most = 400) {
  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.setAttribute('position', plane.attributes.position); g.setIndex(plane.index);
  g.setAttribute('rim', new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3)); g.instanceCount = 1; const m = new THREE.Mesh(g, rimOff()); m.renderOrder = ORDER.rim; return m;
}

/** A square of so many steps a side, 1 across, with a hem hanging from its edges (`y` 1 there) that hides the hairline between it and a neighbour cut coarser. `size`: how much of a square it is across. */
function piece(n: number, size = 1, most = MOST): THREE.InstancedBufferGeometry {
  const pos: number[] = [], ix: number[] = [], m = n + 1;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) pos.push(i / n, 0, j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i; ix.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  const hem = (at: (k: number) => number) => { for (let k = 0; k < m; k++) { const a = at(k), o = pos.length / 3; pos.push(pos[a * 3], 1, pos[a * 3 + 2]); if (k) { const b = at(k - 1); ix.push(b, o - 1, a, a, o - 1, o); } } };
  hem((k) => k * m); hem((k) => n * m + k); hem((k) => (n - k) * m + n); hem((k) => n - k);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? size : 0)), 3)); g.setIndex(ix); // (with no directions of its own three.js would light it flat; they aren't needed, so how big it is goes in them)
  for (const [k, much] of [['sq', 3], ...ABOUT] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(most * much), much).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
  return g;
}
