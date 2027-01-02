/**
 * What the wind leaves in the snow round whatever stands in it about your camp: a post, a leg, a peg. It scours a narrow moat close about it, throws up
 * a low lip round that, and lays a little tail in its lee; and along a shelter's walls it has banked up. Without them a post just stopped at a white sheet, and a cabin stood on it. Drawn into the picture of how far
 * down the snow went (pressed.ts), so the ground itself has the shape, with its own light and shade. Looks only: where that isn't drawn, nor is this.
 */
import * as THREE from 'three';
import { INTO, ORDER, intoSnow, type Bearing } from './snowmap';

/** What stands in the snow: where (metres over the map), and half how thick it is. */
export interface Foot { x: number; z: number; r: number }
/** A wall it's banked up against: from where to where (metres over the map; out is to the right of the way from the one to the other, seen from above with z down), and how high (metres). */
export interface Wall { from: [x: number, z: number]; to: [x: number, z: number]; high: number }
/** How far past it the wind has been at it (metres). */
const PAST = 0.75, OUT = 1.05;
const VERT = `${INTO} attribute vec4 foot, wall; varying vec2 at; varying vec4 g, w;
  void main() { at = position.xz * ( foot.w < 0.0 ? foot.z * 1.22 : wall.w > 0.0 ? wall.z + ${OUT} : foot.z + ${PAST} ) * 2.0; g = foot; w = wall; gl_Position = into( foot.xy + at ); }`;
const FRAG = `varying vec2 at; varying vec4 g, w;
  float h21( vec2 v ) { v = fract( v * vec2( 123.34, 456.21 ) ); v += dot( v, v + 45.32 ); return fract( v.x * v.y ); }
  float vn( vec2 v ) { vec2 i = floor( v ), f = fract( v ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  void main() {
    if ( g.w < 0.0 ) {
      // A mound over something buried (mounds.ts has the same shape): g: where it is, how long and, under 0, how high; w: how it's turned and how wide.
      vec2 q = vec2( w.x * at.x - w.y * at.y, w.y * at.x + w.x * at.y ) / vec2( g.z, w.z ); float a = atan( q.x, q.y ), far = length( q ) / ( 1.0 + 0.13 * sin( a * 2.0 + 1.0 ) + 0.08 * sin( a * 3.0 ) ), k = max( 0.0, 1.0 - far * far );
      gl_FragColor = vec4( 0.0, - g.w * k * k * ( 1.0 + 0.12 * far * sin( a * 2.0 + far * 5.0 ) ), 0.0, 1.0 ); return;
    }
    if ( w.w > 0.0 ) {
      // Against a wall: highest a hand from it, where the wind turns back, and out from there in a long soft slope, here further and there less. (w: which way it runs, half how long, how high)
      vec2 p = g.xy + at; float along = dot( at, w.xy ), off = dot( at, vec2( -w.y, w.x ) ), n = vn( p * 1.3 ), m = vn( p * 3.7 + 5.0 ), wide = ${OUT} * ( 0.66 + 0.34 * n );
      // Toward the ends of it the wind gets round, and it runs out long and low before the corner. Where the next wall goes on from there (g.z, g.w: at the one end, at the other) it lies on round the corner, as high as it's near.
      float left = w.z + along, right = w.z - along, past = max( g.z > 0.5 ? - left : 0.0, g.w > 0.5 ? - right : 0.0 ), ends = min( g.z > 0.5 ? 9.0 : left, g.w > 0.5 ? 9.0 : right );
      if ( past > 0.0 ) off = length( vec2( past, off ) );
      float fall = clamp( 1.0 - max( off - 0.07, 0.0 ) / wide, 0.0, 1.0 ) * smoothstep( -0.12, min( w.z, 1.1 ), ends + 0.25 * ( m - 0.5 ) );
      gl_FragColor = vec4( 0.0, w.w * ( 0.72 + 0.36 * n + 0.1 * ( m - 0.5 ) ) * fall * fall * ( 1.5 - 0.5 * fall ) * smoothstep( -0.16, 0.05, off ) * mix( 1.0, smoothstep( -0.03, 0.09, off ), 0.35 ), 0.0, 1.0 ); return;
    }
    // (g: where it is, how thick, and how deep the moat goes)
    float odd = h21( floor( g.xy * 8.0 ) ), way = 0.7 + 0.9 * ( odd - 0.5 ), d = length( at ); vec2 lee = vec2( cos( way ), sin( way ) ), p = g.xy + at;
    float along = dot( at, lee ), side = dot( at, vec2( -lee.y, lee.x ) ), big = 0.5 + 0.5 * smoothstep( 0.015, 0.08, g.z ), wide = ( 0.07 + 0.13 * big ) * ( 0.7 + 0.6 * vn( p * 9.0 ) ) * ( 1.0 - 0.45 * clamp( along / max( d, 1e-3 ), 0.0, 1.0 ) );
    float moat = g.w * pow( clamp( 1.0 - ( d - g.z ) / wide, 0.0, 1.0 ), 1.7 ), crumb = 0.7 + 0.6 * vn( p * 21.0 );
    float lip = 0.016 * big * smoothstep( g.z + 0.6 * wide, g.z + 1.15 * wide, d ) * smoothstep( g.z + 2.2 * wide, g.z + 1.15 * wide, d ) * crumb;
    float wake = g.z * 1.1 + 0.05, tail = 0.06 * big * smoothstep( g.z, g.z + 0.16, along ) * smoothstep( g.z + ${PAST}, g.z, along ) * exp( - side * side / ( wake * wake ) ) * ( 0.8 + 0.4 * vn( p * 7.0 ) );
    gl_FragColor = vec4( moat, ( lip + tail ) * smoothstep( g.z + ${PAST}, g.z + 0.3, d ) * smoothstep( 0.0, 0.03, g.w ), 0.0, 1.0 );
  }`;

/** So many of them to draw at once, each told by its `foot` and its `wall`; one shader for all. */
export function wellInk(max: number) {
  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), four = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('position', plane.attributes.position); g.setIndex(plane.index);
  const foot = four(), wall = four(); g.setAttribute('foot', foot); g.setAttribute('wall', wall); g.instanceCount = 0; const inks = new THREE.Mesh(g, intoSnow({}, VERT, FRAG)); inks.renderOrder = ORDER.heaped; return { inks, foot, wall };
}

export class Wells {
  readonly inks: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; snow: Bearing | null = null;
  /** Goes up each time they're laid again. */
  rev = 0;
  private foot: THREE.InstancedBufferAttribute; private wall: THREE.InstancedBufferAttribute; private was = '';
  constructor(private max = 96) { const k = wellInk(max); this.inks = k.inks; this.foot = k.foot; this.wall = k.wall; }
  /** Who stands in it now, and how much lies there, 0 to 1 (0: none of them leaves anything). Lays them again only if that's changed, or `anew`. */
  lay(feet: readonly Foot[], walls: readonly Wall[], lies: number, anew = false) {
    if (!this.snow) return;
    const now = this.snow.on && lies ? `${lies}|${feet.map((f) => `${f.x.toFixed(2)},${f.z.toFixed(2)},${f.r}`).join(' ')}|${walls.map((w) => [...w.from, ...w.to, w.high].map((v) => v.toFixed(2)).join()).join(' ')}` : ''; if (now === this.was && !anew) return; this.was = now; this.rev++;
    this.snow.begin(); let n = 0;
    const ends = walls.flatMap((w) => [w.from, w.to]), meets = (x: number, z: number) => ends.filter(([u, v]) => Math.hypot(u - x, v - z) < 0.02).length > 1;
    if (now) for (const { from: [x, z], to: [u, v], high } of walls) {
      const long = Math.hypot(u - x, v - z), dx = (u - x) / long, dz = (v - z) / long; if (n === this.max || long < 0.1) continue;
      for (let i = 0, k = Math.ceil(long); i <= k; i++) this.snow.rise(x + (u - x) * i / k - dz * 0.45, z + (v - z) * i / k + dx * 0.45, 0.75);
      this.foot.setXYZW(n, (x + u) / 2, (z + v) / 2, +meets(x, z), +meets(u, v)); this.wall.setXYZW(n++, dx, dz, long / 2, high * lies);
    }
    if (now) for (const { x, z, r } of feet) {
      if (n === this.max) break; const room = this.snow.take(x, z, r + PAST); if (!room) continue; this.snow.rise(x, z, 0.4); // (for its lip)
      this.wall.setXYZW(n, 1, 0, 0, 0); this.foot.setXYZW(n++, x, z, r, Math.min(room, (0.07 + Math.min(r, 0.09) * 1.1) * lies));
    }
    this.inks.geometry.instanceCount = n; this.foot.needsUpdate = this.wall.needsUpdate = true;
  }
}
