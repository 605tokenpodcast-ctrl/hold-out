/**
 * Shadows by firelight and by your headlamp (#315). The sun's shadow map is no use to a light that stands among things, so there is one map more, and only one: it goes to whichever
 * of these lights leads just now (casts.ts says which, and what's drawn in it). For a fire it holds four views, side by side: the four ways round about it, or in a cabin three
 * wider ones round about the hearth and one up at the rafters. For the headlamp it holds one, straight down the beam.
 *
 * To three.js it is the shadow of the scene's one spotlight, which is the headlamp out of doors and the daylight at the door in a room, so that the shaders have the same lights and
 * shadows in both. The shaders' sums below, put in place of three.js's own for a spotlight, look it up for the first of the point lights instead (the nearest fire, or the hearth) as
 * long as the map is a fire's. Which it is goes along with the way from the light, as its fourth number (`HOW`), so nothing has to be told apart by a shader of its own.
 */
import * as THREE from 'three';

type V = readonly [number, number, number];
/** What the map holds: the views round a fire in the open, those from a cabin's hearth, or the one down the headlamp's beam. */
export const HOW = { round: 1, hearth: 2, beam: 3 } as const;
/** How near the light a thing may be, and how far off, and still throw a shadow (metres): your own brow isn't in the headlamp's way, nor a fire's own flames and wood in its. */
export const NEAR = 0.3, FAR = 18;
/**
 * How far to each side the headlamp shines (radians), and how much of that is its fading rim. A lamp's spot has no edge: light spills out round it, fainter and fainter, where the bare
 * rule stops short at a line that shows on snow before your boots. So the rim is wide, and its share of the light is taken twice over, which leaves the spot itself as it was (tone.ts).
 */
export const LAMP_WIDE = 0.76, LAMP_SOFT = 0.755;
/** How far a view reaches to each side, as the tangent of its angle: a fire's a little past the half of a quarter turn, and a hearth's of a third, so that a soft edge never feels past the rim of one view into the next; and the headlamp's as far as its light. */
export const WIDE = 1.11, WIDER = 1.85, BEAM = Math.tan(LAMP_WIDE);
/** How much nearer the light everything is taken to be than it is, or rough bark would throw its shadow on itself (metres). */
export const LIFT = 0.035;
/** The views from a fire in the open, and from a hearth: which way each looks, what's to the right and up in it, and its quarter of the map. */
export interface Look { to: V; right: V; up: V; at: readonly [number, number] }
const out = (x: number, z: number, at: readonly [number, number]): Look => ({ to: [x, 0, z], right: [-z, 0, x], up: [0, 1, 0], at }), SIDE = Math.sqrt(0.75);
export const ROUND: Look[] = [out(1, 0, [0, 0]), out(-1, 0, [1, 0]), out(0, 1, [0, 1]), out(0, -1, [1, 1])];
export const HEARTH: Look[] = [out(0, 1, [0, 0]), out(SIDE, -0.5, [1, 0]), out(-SIDE, -0.5, [0, 1]), { to: [0, 1, 0], right: [-1, 0, 0], up: [0, 0, -1], at: [1, 1] }];
/** Drawn into this map: only what's in this layer as well (casts.ts puts it there). The cameras don't look at it. */
export const LIT = 7;

export class Shade extends THREE.LightShadow<THREE.PerspectiveCamera> {
  /** Where the light is, which way the headlamp points, and which of the three it is, for the next drawing. */
  readonly at = new THREE.Vector3(); readonly turn = new THREE.Quaternion(); how: number = HOW.round;
  /** Told of each view just before it's drawn. */
  onView: ((i: number) => void) | null = null;
  private m = new THREE.Matrix4();
  private eyes = [ROUND, HEARTH].map((looks) => looks.map(({ to, right, up }) => {
    const c = new THREE.PerspectiveCamera(2 * Math.atan(looks === ROUND ? WIDE : WIDER) * 180 / Math.PI, 1, NEAR, FAR); c.quaternion.setFromRotationMatrix(this.m.makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...up), new THREE.Vector3(...to).negate())); return c;
  }));
  private beam = new THREE.PerspectiveCamera(2 * Math.atan(BEAM) * 180 / Math.PI, 1, NEAR, FAR);
  private ends = ROUND.map(() => new THREE.Frustum());

  constructor() {
    super(new THREE.PerspectiveCamera(90, 1, NEAR, FAR));
    this.camera.layers.set(LIT); this.autoUpdate = false; this.intensity = 0; this.normalBias = 0.012;
  }
  /** `px`: how many dots across one view of a fire is; 0 lets go of the map. */
  size(px: number) { if (px && px === this.mapSize.x) return; if (px) this.mapSize.set(px, px); this.drop(); }
  private drop() { const m = this.map; if (!m) return; m.depthTexture?.dispose(); m.dispose(); this.map = null; }
  override dispose() { this.drop(); }

  // What three.js asks as it draws the map.
  override getFrameExtents() { return EXTENT; }
  override getViewportCount() { return this.how === HOW.beam ? 1 : 4; }
  override getViewport(i: number) { return this.how === HOW.beam ? WHOLE : QUARTERS[i]; }
  override getCamera(i = 0) { this.onView?.(i); return this.how === HOW.beam ? this.beam : this.eyes[this.how - 1][i]; }
  override getFrustum(i = 0) { return this.ends[i]; }
  /** Sets up the views, and the shaders' way from the light to a place: in the light's own axes, with which light it is for the fourth number. */
  override updateMatrices() {
    const end = (i: number, c: THREE.PerspectiveCamera) => { c.position.copy(this.at); c.updateMatrixWorld(); this.ends[i].setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); };
    if (this.how === HOW.beam) { this.beam.quaternion.copy(this.turn); end(0, this.beam); this.matrix.copy(this.beam.matrixWorldInverse); }
    else {
      this.eyes[this.how - 1].forEach((c, i) => end(i, c));
      this.matrix.makeTranslation(-this.at.x, -this.at.y, -this.at.z);
    }
    this.matrix.elements[15] = this.how;
  }
}
const EXTENT = new THREE.Vector2(2, 2), WHOLE = new THREE.Vector4(0, 0, 2, 2), QUARTERS = ROUND.map((v) => new THREE.Vector4(v.at[0], v.at[1], 1, 1));

// ---- The shaders' half of it

const n = (v: number) => v.toFixed(6), along = (v: V) => ['x', 'y', 'z'].flatMap((k, i) => (Math.abs(v[i]) > 1e-9 ? [`${n(v[i])} * d.${k}`] : [])).join(' + ');
const seen = ({ to, right, up, at }: Look) => `{ q = vec3( ${along(right)}, ${along(up)}, ${along(to)} ); tile = vec2( ${n(at[0])}, ${n(at[1])} ); }`;
/** How deep something lies in the map, `z` metres along a view. The light goes on past the end of what's drawn, and so do the shadows of what is. */
const deep = (z: string) => `min( ${n(FAR / (FAR - NEAR))} - ${n(FAR * NEAR / (FAR - NEAR))} / max( ${z} - ${n(LIFT)}, ${n(NEAR)} ), 1.0 )`;
/**
 * Where in the map to look for what stands between the light and a place, and how deep that place lies in it: from `c`, the way from the light. The last number is how much the answer
 * counts, 0..1: past the upper and lower rims of the views nothing's known, and a fire lights what's right under it whatever stands about.
 */
export const IN_SHADE = `
  vec4 inShade( vec4 c ) {
    vec3 d = c.xyz, a = abs( d ), q; vec2 tile; float wide = ${n(WIDE)}, knows = 1.0;
    if ( c.w > 2.5 ) { float z = max( - d.z, ${n(NEAR)} ); return vec4( d.x / ( z * ${n(BEAM)} ) * 0.5 + 0.5, d.y / ( z * ${n(BEAM)} ) * 0.5 + 0.5, ${deep('z')}, 1.0 ); }
    if ( c.w > 1.5 ) {
      wide = ${n(WIDER)};
      if ( d.y > 0.7 * length( d.xz ) ) ${seen(HEARTH[3])}
      else {
        if ( d.z > ${n(1 / Math.sqrt(3))} * a.x ) ${seen(HEARTH[0])} else if ( d.x > 0.0 ) ${seen(HEARTH[1])} else ${seen(HEARTH[2])}
        knows = smoothstep( 0.98, 0.86, - q.y / ( max( q.z, 1e-3 ) * wide ) );
      }
    } else {
      if ( a.x > a.z ) { if ( d.x > 0.0 ) ${seen(ROUND[0])} else ${seen(ROUND[1])} } else if ( d.z > 0.0 ) ${seen(ROUND[2])} else ${seen(ROUND[3])}
      knows = smoothstep( 0.98, 0.86, a.y / ( max( q.z, 1e-3 ) * wide ) );
    }
    float z = max( q.z, 1e-3 );
    return vec4( ( clamp( q.x / ( z * wide ), -1.0, 1.0 ) * 0.5 + 0.5 + tile.x ) * 0.5, ( clamp( q.y / ( z * wide ), -1.0, 1.0 ) * 0.5 + 0.5 + tile.y ) * 0.5, ${deep('z')}, knows );
  }`;
/**
 * How much of the light gets to a place, 0..1: felt for at five spots in a small ring round it, which softens the shadow's edge the more, the further off it falls. Nearly everywhere they'd all
 * say the same, so three of them, well apart and out at the rim, are asked first, and only where these don't agree are the two nearer the middle looked up as well (#323). (Two first, or fewer
 * out at the rim, is a little quicker still, and leaves the edges grainy.)
 */
export const FELT = `float felt( vec4 s ) {
    float open = lookUp( 2 ) + lookUp( 3 ) + lookUp( 4 );
    if ( open < 0.001 || open > 2.999 ) return open / 3.0;
    return ( open + lookUp( 0 ) + lookUp( 1 ) ) * 0.2;
  }`;
/** Where the five are, for a ring one across: from near the middle outwards, each a golden turn on from the last. */
export const RING = [0, 1, 2, 3, 4].map((i) => { const r = Math.sqrt((i + 0.5) / 5), a = i * Math.PI * (3 - Math.sqrt(5)); return [Math.cos(a) * r, Math.sin(a) * r] as const; });
const chunk = THREE.ShaderChunk as Record<string, string>, pars = chunk.shadowmap_pars_fragment, begin = chunk.lights_fragment_begin;
// What's turned away from a light gets none of it, shadow or no shadow, and nothing need be looked up for it: about half of a room of round logs. Leaves, fur and skin let some through from behind (kit.ts says so with LIT_BEHIND).
// Which of the two lights the map is for is known before either is reckoned, so it's looked up once, ahead of both: Windows writes a function out wherever it's asked for, and a second place made every shader of the night a seventh slower to make.
const FIRE = 'vSpotLightCoord[ 0 ].w < 2.5';
chunk.shadowmap_pars_fragment = `${pars}
#ifdef LIT_BEHIND
  #define TOWARDS true
#else
  #if NUM_POINT_LIGHTS > 0
    #define FROM ( ${FIRE} ? pointLights[ 0 ].position : spotLights[ 0 ].position )
  #else
    #define FROM spotLights[ 0 ].position
  #endif
  #define TOWARDS ( dot( geometryNormal, FROM - geometryPosition ) > 0.0 )
#endif
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_SPOT_LIGHT_SHADOWS > 0
  ${IN_SHADE}
  const vec2 RING[ 5 ] = vec2[ 5 ]( ${RING.map(([x, y]) => `vec2( ${n(x)}, ${n(y)} )`).join(', ')} );
  mat2 shadeTurn; // (the whole ring turned a little at each dot of the screen, or its five spots would show: one turn for all of them)
  #define lookUp( i ) texture( spotShadowMap[ 0 ], vec3( s.xy + shadeTurn * RING[ i ], s.z ) )
  ${FELT}
  float shadeHere( vec4 c ) {
    vec4 s = inShade( c ); if ( s.w <= 0.0 ) return 1.0;
    float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, a = cos( phi ), b = sin( phi ); shadeTurn = mat2( a, b, - b, a ) * spotLightShadows[ 0 ].shadowRadius;
    return mix( 1.0, felt( s ), spotLightShadows[ 0 ].shadowIntensity * s.w );
  }
#endif`;
chunk.lights_fragment_begin = begin
  .replace('IncidentLight directLight;', (s) => `${s}
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	float shaded = 1.0; if ( receiveShadow && spotLightShadows[ 0 ].shadowIntensity > 0.0 && TOWARDS ) shaded = shadeHere( vSpotLightCoord[ 0 ] );
	#endif`)
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', (s) => `${s}
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX == 0 ) && NUM_SPOT_LIGHT_SHADOWS > 0
		if ( ${FIRE} ) directLight.color *= shaded;
		#endif`)
  .replace(/directLight\.color \*= [^;]*getShadow\( spotShadowMap\[ i \][^;]*;/, `if ( !( ${FIRE} ) ) directLight.color *= shaded;`);
/** Whether both places in the engine's own sums were found and changed (a new three.js may word them otherwise). */
export const shaded = (chunk.lights_fragment_begin.match(/< 2\.5( \))+ directLight\.color \*= shaded;/g) ?? []).length === 2 && /shaded = shadeHere\(/.test(chunk.lights_fragment_begin) && !/getShadow\( spotShadowMap/.test(chunk.lights_fragment_begin);
