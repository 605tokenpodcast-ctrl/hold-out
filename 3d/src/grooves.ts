/**
 * Grooves in deep snow: the furrow you plough wading, the trough of a trail broken on snowshoes, the flat track of your toboggan and the
 * hares' runways. Each is a strip laid on the ground as it is; how far down it goes is worked out in its shader, by following the eye and
 * the light into it, and it darkens and lightens the snow that's there, as the prints do (fx.ts, Marks). All that's laid together is one draw.
 */
import * as THREE from 'three';
import { LIGHT_IN } from './fx';
import { S, U } from './kit';
import { INTO, LEFT_FLAT, P, intoSnow, type Bearing } from './snowmap';

/** A point on the middle of a groove (metres), how deep it is there (metres), how much of it the weather has left (0..1), when it was made (seconds of play; it sinks in, not all at once), and how far along it is (metres: what's broken about it goes by that, so it has to stay the same as more is added; else it's counted from its start). */
export interface Bed { x: number; z: number; deep: number; left?: number; born?: number; far?: number }
/** What kind of groove: half its width, the snow thrown up along it (metres), and how broken it is, 0 (smooth as a board) to 1 (ploughed by a pair of legs), and how much darker its floor is than fresh snow, packed hard and dirtied by many feet. */
export interface Cut { half: number; rim: number; rough: number; worn: number }
export interface Groove extends Cut { at: Bed[] }
export const CUTS = {
  plough: { half: 0.27, rim: 0.075, rough: 1, worn: 0 }, trough: { half: 0.33, rim: 0.05, rough: 0.6, worn: 0 }, sled: { half: 0.2, rim: 0.016, rough: 0, worn: 0 }, hare: { half: 0.09, rim: 0.022, rough: 0.5, worn: 0.2 }, knee: { half: 0.085, rim: 0.013, rough: 0.6, worn: 0 },
} satisfies Record<string, Cut>;
/** Metres between two rows of a strip's corners at the most, corners to a row, and how far it reaches past the groove's edge. */
const ROW = 0.34, ACROSS = 5, PAST = 0.24;
/** Seconds it takes to sink in under you. */
const SINKS = 0.22;

const VERT = `${LIGHT_IN.pars} ${LEFT_FLAT}
  attribute vec4 place, cut; attribute vec2 along; attribute vec2 state; uniform float now;
  varying vec2 p; varying vec4 g; varying vec3 eye; varying float left, worn;
  void main() {
    // Its own right, back and up, as the camera has them.
    vec3 up = normal, f = vec3( along.x, 0.0, along.y ); f = normalize( f - up * dot( f, up ) );
    vec3 n = normalize( mat3( viewMatrix ) * up ), d = -normalize( mat3( viewMatrix ) * f ), r = cross( n, d );
    vec4 world = vec4( position, 1.0 ), at = viewMatrix * world; vec3 mid = at.xyz;
    ${LIGHT_IN.main('0.8')}
    p = place.xy; g = vec4( place.z * smoothstep( 0.0, ${SINKS.toFixed(2)}, now - state.y ), cut.xyz ); worn = place.w; left = state.x * smoothstep( 44.0, 26.0, -at.z ) * leftFlat( world.xz, cut.w );
    eye = vec3( dot( -at.xyz, r ), dot( -at.xyz, d ), dot( -at.xyz, n ) ); gl_Position = projectionMatrix * at;
  }`;
/** What the snow looks like across it. Wants `g`: how deep it is, half its width, its rim and how broken it is. */
const SHAPE = `
  float h21( vec2 v ) { v = fract( v * vec2( 123.34, 456.21 ) ); v += dot( v, v + 45.32 ); return fract( v.x * v.y ); }
  float vn( vec2 v ) { vec2 i = floor( v ), f = fract( v ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  // How far out each side of it is, and how steep that is, here along it; and its bare shape across, 0 at the top and 1 on its floor.
  vec2 edge; float bank;
  float bowl( float v ) { float a = v < 0.0 ? edge.x : edge.y; return smoothstep( a + bank * 0.35, a - bank, abs( v ) ); }
  // How high the snow is at a place, with all that's broken and thrown about in it.
  float high( vec2 v, float lod ) {
    float o = abs( v.y ) - ( v.y < 0.0 ? edge.x : edge.y ), in_ = bowl( v.y ), lump = vn( v * vec2( 5.1, 6.3 ) + 3.0 ) - 0.5, clod = lod * ( vn( v * vec2( 15.0, 17.0 ) ) - 0.5 );
    float h = -g.x * in_ * ( 1.0 + g.w * ( 0.42 * lump + 0.14 * clod ) );
    if ( g.w > 0.8 ) { float k = floor( v.x / 0.62 ), s = mod( k, 2.0 ) * 2.0 - 1.0; h -= g.x * 0.3 * smoothstep( 0.21, 0.06, length( ( v - vec2( ( k + 0.5 ) * 0.62, s * 0.1 ) ) * vec2( 0.8, 1.0 ) ) ); } // where each leg went in
    // What was pushed out lies along the edge, in lumps where it's rough.
    h += g.z * smoothstep( -0.05, 0.03, o ) * smoothstep( 0.05 + 1.6 * g.z, 0.02, o ) * mix( 1.0, 1.7 * smoothstep( 0.15, 0.85, vn( v * vec2( 4.3, 6.0 ) + 11.0 ) ) + 0.35 * clod, g.w );
    return h;
  }
  void shaped( vec2 p ) { float wob = max( g.y * 0.33, 0.07 ) * g.w; edge = vec2( g.y ) + wob * ( vec2( vn( vec2( p.x * 1.7, 2.0 ) ), vn( vec2( p.x * 1.6, 31.0 ) ) ) + 0.3 * vec2( vn( vec2( p.x * 5.3, 7.0 ) ), vn( vec2( p.x * 5.9, 19.0 ) ) ) - 0.65 ) * 2.0; bank = mix( 0.035, max( 0.4 * g.y, 0.07 ), min( 1.0, g.w * 2.0 ) ); }`;
const FRAG = `
  uniform float fine; varying vec2 p; varying vec4 g; varying vec3 eye, beam, shade, q; varying float left, worn; ${SHAPE}
  void main() {
    if ( left < 0.01 || g.x < 0.002 ) discard;
    shaped( p );
    vec2 v = p;
    if ( fine > 0.5 && dot( eye, eye ) < 700.0 ) {
      // Down along the line of sight to where it meets the snow, so the near side hides the floor and the far side stands up.
      vec2 run = -vec2( -eye.y, eye.x ) / max( eye.z, 0.02 ); run *= min( 1.0, 4.0 / max( length( run ), 1e-3 ) );
      float dt = g.x / 9.0, t = 0.0;
      for ( int i = 0; i < 9; i ++ ) { t += dt; if ( bowl( v.y + run.y * t ) * g.x < t ) break; }
      for ( int i = 0; i < 4; i ++ ) { dt *= 0.5; t += bowl( v.y + run.y * t ) * g.x < t ? -dt : dt; }
      v += run * t;
    }
    float near = smoothstep( 260.0, 60.0, dot( eye, eye ) ), e = 0.022, h = high( v, near ), down = max( -h, 0.0 );
    vec2 lean = vec2( high( v + vec2( 0.0, e ), near ) - h, h - high( v + vec2( e, 0.0 ), near ) ) / -e; // to its right, and back
    // How much of the sky it sees over its two sides, and whether they stand in the light's way.
    vec2 far = vec2( edge.x + v.y, edge.y - v.y ); vec2 rise = down / max( far, 0.03 ); float sky = 0.5 + 0.25 * dot( vec2( 1.0 ), 1.0 / ( 1.0 + rise * rise ) );
    float out_ = beam.x > 0.0 ? far.y : far.x, over = max( out_, 0.0 ) / max( abs( beam.x ), 1e-3 ) - down, sun = clamp( dot( vec3( lean, 1.0 ), beam ) * inversesqrt( 1.0 + dot( lean, lean ) ), 0.0, 2.6 ) * smoothstep( -0.05, 0.06, over + 0.02 );
    ${LIGHT_IN.shown('-down * 1.9', '0.0')}
    gl_FragColor = vec4( mix( vec3( 1.0 ), lit * ( 1.0 - worn * bowl( v.y ) * vec3( 0.93, 1.0, 1.09 ) ), left ) * 0.5, 1.0 );
  }`;

/** And drawn from straight above into the picture of how far down the snow went (pressed.ts). Its sides stand steeper there, as snow does. */
const DEEP_VERT = `${INTO} attribute vec4 place, cut; attribute vec2 state; uniform float now; varying vec2 p; varying vec4 g; varying float left;
  void main() { p = place.xy; g = vec4( place.z * smoothstep( 0.0, ${SINKS.toFixed(2)}, now - state.y ), cut.xyz ); left = smoothstep( 0.0, 0.4, state.x ) * smoothstep( 0.0, 1.0, cut.w ); gl_Position = into( position.xz ); }`;
const DEEP_FRAG = `varying vec2 p; varying vec4 g; varying float left; ${SHAPE}
  void main() { if ( left < 0.01 || g.x < 0.002 ) discard; shaped( p ); bank *= 0.7; float h = high( p, 1.0 ); float b = bowl( p.y ); h = ( h + g.w * min( 1.0, abs( h ) * 25.0 ) * ( 1.0 - 3.6 * b * ( 1.0 - b ) ) * ( 0.016 * ( vn( p * 15.0 ) - 0.5 ) + 0.007 * ( vn( p * 43.0 ) - 0.5 ) ) ) * left; /* crumbs, but few on its sides: they'd run down them as ribs */ gl_FragColor = vec4( max( -h, 0.0 ), max( h, 0.0 ), 0.0, 1.0 ); }`;

export class Grooves {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private now = { value: 0 };
  /** The same strips, for the snow that's really pushed down, if anyone draws it; and when the last of them will have sunk in (seconds of play). */
  readonly inks: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; snow: Bearing | null = null; till = 0;
  private data: Record<'position' | 'normal' | 'place' | 'cut' | 'along' | 'state', THREE.BufferAttribute>;

  /** `floor`: the ground at a place in tiles. `rows`: how many rows of corners there's room for, in all that's laid at once. */
  constructor(private floor: (x: number, y: number) => number, private rows = 420) {
    const g = new THREE.BufferGeometry(), n = rows * ACROSS, expo = { value: 1 }, attr = (k: number) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.data = { position: attr(3), normal: attr(3), place: attr(4), cut: attr(4), along: attr(2), state: attr(2) };
    for (const [k, a] of Object.entries(this.data)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(rows * (ACROSS - 1) * 6), 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      lights: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, // twice the colour drawn times what's there, as Marks has it
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), fine: U.shine, expo, now: this.now, pressHere: P.here }, vertexShader: VERT, fragmentShader: FRAG,
    }));
    this.inks = new THREE.Mesh(g, intoSnow({ now: this.now }, DEEP_VERT, DEEP_FRAG));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1;
    this.mesh.onBeforeRender = (r) => { expo.value = r.toneMappingExposure % 16; };
  }
  /** `now`: seconds of play. */
  tick(now: number) { this.now.value = now; }
  /** Lays these, in place of what was there. */
  lay(all: Iterable<Groove>) {
    const D = this.data, I = this.mesh.geometry.index!; let n = 0, tris = 0; this.snow?.begin();
    for (const G of all) {
      const at = rows(G.at); if (at.length < 2) continue;
      const most = Math.max(...at.map((p) => p.deep), 0.001);
      const wide = G.half + PAST * Math.min(1, 0.3 + G.half * 2.5); let far = 0;
      for (let i = 0; i < at.length; i++) {
        if (n >= this.rows) break;
        const p = at[i], a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
        far = p.far ?? (i ? far + Math.hypot(p.x - at[i - 1].x, p.z - at[i - 1].z) : 0);
        const e = 0.12, x = p.x / S, y = p.z / S, nx = (this.floor(x - e, y) - this.floor(x + e, y)) / (2 * e * S), nz = (this.floor(x, y - e) - this.floor(x, y + e)) / (2 * e * S), nl = Math.hypot(nx, 1, nz);
        const down = this.snow && p.deep > 0.004 ? Math.min(p.deep, this.snow.take(p.x, p.z, wide)) : 0; if (p.born) this.till = Math.max(this.till, p.born + SINKS);
        const narrow = 0.15 + 0.85 * Math.sqrt(Math.min(1, p.deep / most)); // it closes in at its ends
        for (let j = 0; j < ACROSS; j++) {
          const side = (j / (ACROSS - 1) * 2 - 1) * wide, X = p.x - dz * side, Z = p.z + dx * side, k = n * ACROSS + j;
          D.position.setXYZ(k, X, this.floor(X / S, Z / S) + 0.012, Z); D.normal.setXYZ(k, nx / nl, 1 / nl, nz / nl);
          D.place.setXYZW(k, far, side, down || p.deep, G.worn); D.cut.setXYZW(k, G.half * narrow, G.rim * narrow, G.rough, down > 0 ? 1 : 0); D.along.setXY(k, dx, dz); D.state.setXY(k, p.left ?? 1, p.born ?? -9);
          if (i && j) for (const v of [k - ACROSS - 1, k - ACROSS, k - 1, k - 1, k - ACROSS, k]) I.setX(tris++, v);
        }
        n++;
      }
    }
    const g = this.mesh.geometry; g.setDrawRange(0, tris); this.mesh.visible = tris > 0;
    for (const a of [...Object.values(D), I]) { a.clearUpdateRanges(); a.addUpdateRange(0, a === I ? tris : n * ACROSS * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.inks.material.dispose(); }
}
/** Its points, with as many more between as the bends of it and of the ground need. */
function rows(at: Bed[]): Bed[] {
  const out: Bed[] = [], round = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  for (let i = 0; i < at.length - 1; i++) {
    const a = at[Math.max(0, i - 1)], b = at[i], c = at[i + 1], d = at[Math.min(at.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / ROW));
    for (let k = 0; k < n; k++) { const t = k / n, L = b.left ?? 1, B = b.born ?? -9; out.push({ x: round(a.x, b.x, c.x, d.x, t), z: round(a.z, b.z, c.z, d.z, t), deep: b.deep + (c.deep - b.deep) * t, left: L + ((c.left ?? 1) - L) * t, born: Math.max(B, t ? c.born ?? -9 : -9), far: b.far === undefined || c.far === undefined ? undefined : b.far + (c.far - b.far) * t }); }
  }
  if (at.length) out.push(at[at.length - 1]);
  return out;
}
