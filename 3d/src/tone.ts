/**
 * How light becomes a picture: the film-like curve every lit material goes through on the way to the screen (AgX, with
 * a little more contrast and colour than it comes with), and the same sums in code for the sky, whose colours are worked out ahead.
 */
import * as THREE from 'three';

/** From linear colour to the curve's own, and back (each two of three.js's matrices in one), by row. */
const IN = [[0.544812, 0.373797, 0.081381], [0.140419, 0.754108, 0.105397], [0.088817, 0.178860, 0.732315]];
const TO_AGX = [[1.1271005818, -0.1106066431, -0.0164939387], [-0.1413297635, 1.1578237022, -0.0164939387], [-0.1413297635, -0.1106066431, 1.2519364066]];
const TO_SRGB = [[1.6605, -0.5876, -0.0728], [-0.1246, 1.1329, -0.0083], [-0.0182, -0.1006, 1.1187]];
/**
 * Contrast (a power) and colour (a share), laid on after the curve: by night, and (`DAY`) by day. By day they're set against photographs of Lake Clark in Alaska, where the
 * land is (its mountains are the ones on the skyline): there the brightest of a picture is near white and its shade near black, and the colours of the fall are strong.
 * The film's own curve only comes to white at four stops more light than snow has in the sun, so by day what's bright is taken `white` of the way there (WHITE: from where, to where).
 * Taken there red, green and blue each by itself, a clear sky and a glacier's lake keep the colour they have in photographs; but dry grass, peeled logs, fur and skin go yellow,
 * their red and green lifted and their blue left behind. So what's warm (red over blue by WARM, from none of it to all) is lifted by how bright it is as a whole, and keeps its colour.
 * And none of it too soon, or a birch's trunk in the sun, a white coat and the snow come out one blank white, where a photograph still shows which side of it is round: of fresh snow in
 * the sun it makes some 215 to 235 of 255, and its shade is no darker than 110.
 */
const PUNCH = 1.18, COLOUR = 1.16, DAY = { punch: 1.23, colour: 1.19, white: 0.52 };
const WHITE = [0.46, 0.96], WARM = [-0.02, 0.12];
const MIN = -12.47393, SPAN = 16.5;
const glsl = (m: number[][]) => `mat3(${[0, 1, 2].map((c) => m.map((r) => r[c].toFixed(8)).join(', ')).join(', ')})`;

const chunk = THREE.ShaderChunk as Record<string, string>, was = chunk.tonemapping_pars_fragment;
chunk.tonemapping_pars_fragment = was.replace(/vec3 AgXToneMapping\( vec3 color \) \{[^]*?\n\}/, `vec3 AgXToneMapping( vec3 color ) {
  float lit = floor( toneMappingExposure / 1024.0 ) / 8.0, hearth = lit * smoothstep( 1.0, 3.2, color.r / max( color.b, 1e-6 ) );
  float fire = smoothstep( 3.0, 8.0, color.r / max( color.b, 1e-6 ) ) * lit; // light this warm comes from a flame, if there's one about (by any other light a red or yellow leaf has as little blue in it)
  color = ${glsl(IN)} * color * mod( toneMappingExposure, 16.0 );
  color = agxDefaultContrastApprox( clamp( log2( max( color, 1e-10 ) ) / ${SPAN.toFixed(1)} + ${(-MIN / SPAN).toFixed(6)}, 0.0, 1.0 ) );
  float dim = floor( mod( toneMappingExposure, 1024.0 ) / 16.0 ) / 32.0, soft = min( dim, 1.0 ); if ( dim > 1.01 ) dim = 0.0; // past 1 is a room
  color = pow( max( color, 0.0 ), vec3( mix( ${DAY.punch.toFixed(3)}, ${PUNCH.toFixed(3)}, soft ) ) );
  float bright = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 each = ( 1.0 - min( color, 1.0 ) ) * smoothstep( ${WHITE[0].toFixed(2)}, ${WHITE[1].toFixed(2)}, color ), whole = color / max( bright, 0.01 ) * ( 1.0 - min( bright, 1.0 ) ) * smoothstep( ${WHITE[0].toFixed(2)}, ${WHITE[1].toFixed(2)}, bright );
  color += mix( each, whole, smoothstep( ${WARM[0].toFixed(2)}, ${WARM[1].toFixed(2)}, color.r - color.b ) ) * ${DAY.white.toFixed(2)} * ( 1.0 - soft );
  bright = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  if ( dim > 0.0 ) {
    float dim0 = dim; dim *= ( 1.0 - smoothstep( 0.22, 0.60, bright ) ) * ( 1.0 - 0.75 * fire * smoothstep( 0.03, 0.14, bright ) ); // (and bright enough to be a flame's)
    color = mix( mix( vec3( bright ), color, mix( ${DAY.colour.toFixed(3)}, ${COLOUR.toFixed(3)}, dim0 ) ), dot( color, vec3( 0.06, 0.60, 0.34 ) ) * vec3( 0.86, 0.98, 1.16 ), dim * 0.72 );
  } else color = mix( vec3( bright ), color, mix( ${DAY.colour.toFixed(3)}, ${COLOUR.toFixed(3)}, soft ) );
  // What's pale and lit by a flame is golden: the curve alone, which fades all that's bright, makes snow by a fire pink.
  hearth *= smoothstep( 0.30, 0.65, bright ) * smoothstep( 0.40, 0.18, 1.0 - color.b / max( color.r, 1e-3 ) ); // (what has its own colour keeps it as it is)
  color = mix( vec3( bright ), color, 1.0 + 0.45 * hearth ) * mix( vec3( 1.0 ), vec3( 1.01, 0.995, 0.90 ), hearth );
  color = pow( max( ${glsl(TO_AGX)} * color, 0.0 ), vec3( 2.2 ) );
  return clamp( ${glsl(TO_SRGB)} * color, 0.0, 1.0 );
}`);
/** Whether the engine's own curve was found and changed (a new three.js may word it otherwise). */
export const toned = chunk.tonemapping_pars_fragment !== was;

/**
 * The headlamp sits a hand's breadth above your eyes. By the bare rule a stone a stride ahead takes many times the light of the pool on the ground
 * beyond it, and the snow on it burns out to a blank white disc, where an eye would still see its shape. So the lamp's light thins out as if the
 * lamp stood LAMP_BACK metres off to one side as well: what's near is still the brightest, but keeps its form, and what's far is lit as it was
 * (a tenth less at six metres).
 * Only the lamp: every spotlight goes through the same shaders, and the daylight in at a room's door (room.ts) is one too. So a spotlight is taken
 * for the lamp by how fast its light thins out, which each light tells the shaders for itself: the lamp's is LAMP_DECAY, and no other's may come near it.
 */
export const LAMP_BACK = 2.4, LAMP_DECAY = 1.3;
/** The slowest a spotlight's light may thin out and still be taken for the headlamp. */
export const LAMP_FROM = LAMP_DECAY - 0.05;
/**
 * A fire outdoors is no point either but a heap of flames half a metre wide and a metre high: what lies beside it takes the light of all of that from
 * many sides, and not of its middle. So its light is softened in the same way, or snow within two metres of it burns out to a blank. (These lights'
 * is the only point light that thins out by FIRE_DECAY; those in a room have their own.)
 */
export const FIRE_BACK = 2.1, FIRE_DECAY = 1.7;
const lampWas = chunk.lights_pars_begin;
chunk.lights_pars_begin = lampWas.replace('if ( spotAttenuation > 0.0 ) {', `if ( spotLight.decay > ${LAMP_FROM.toFixed(2)} ) spotAttenuation = spotAttenuation * spotAttenuation + 0.05 * smoothstep( 0.2, 0.9, angleCos );\n\t\tif ( spotAttenuation > 0.0 ) {`)
  .replace('getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay )', `getDistanceAttenuation( spotLight.decay > ${LAMP_FROM.toFixed(2)} ? length( vec2( lightDistance, ${LAMP_BACK.toFixed(1)} ) ) : lightDistance, spotLight.distance, spotLight.decay )`)
  .replace('getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay )', `getDistanceAttenuation( pointLight.decay > ${(FIRE_DECAY - 0.05).toFixed(2)} ? length( vec2( lightDistance, ${FIRE_BACK.toFixed(1)} ) ) : lightDistance, pointLight.distance, pointLight.decay )`);
/** Whether the engine's spotlight was found and changed. */
export const lampSpread = chunk.lights_pars_begin !== lampWas;

/**
 * The number three.js hands every material for its exposure, with how dark it is out (0..1) tucked in above it, sixteen at a time.
 * In the dark an eye sees little colour, what's red goes black first, and what's left looks bluish; what a lamp or a fire lights keeps its colours.
 * Above that again, 1024 at a time, is how near a lit flame is (0..1, `flame`, in eighths): with none about nothing is firelit, however warm its colour.
 */
export const exposed = (exposure: number, dark: number, flame = 0) => exposure + 16 * Math.round(32 * Math.min(1, Math.max(0, dark))) + 1024 * Math.round(8 * Math.min(1, Math.max(0, flame)));

/** The same for a room you stand in: the softer contrast of the night, but all its colours. */
export const indoors = (exposure: number) => exposure + 16 * 33;

export type RGB = [number, number, number];
const by = (m: number[][], c: readonly number[]): RGB => m.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) as RGB;
const curve = (v: number) => { const x = Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-10)) - MIN) / SPAN)), a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; };
const over = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The colour on screen (0..1, as in CSS) of so much light; `dim`: how dark it is out, 0..1, as in `exposed`. */
export function shown(light: readonly number[], exposure: number, dim = 0): RGB {
  const less = (a: number, b: number) => a + (b - a) * dim;
  const up = (x: number) => { const t = Math.min(1, Math.max(0, (x - WHITE[0]) / (WHITE[1] - WHITE[0]))); return (1 - Math.min(x, 1)) * t * t * (3 - 2 * t) * DAY.white * (1 - dim); };
  const d = by(IN, light).map((v) => Math.max(0, curve(v * exposure)) ** less(DAY.punch, PUNCH)), b = d[0] * 0.2126 + d[1] * 0.7152 + d[2] * 0.0722, k = Math.min(1, Math.max(0, (d[0] - d[2] - WARM[0]) / (WARM[1] - WARM[0]))), warm = k * k * (3 - 2 * k), whole = up(b) / Math.max(b, 0.01);
  const c = d.map((v) => v + up(v) * (1 - warm) + v * whole * warm), l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const eye = dim * (1 - over(0.22, 0.6, l)) * 0.72, pale = (c[0] * 0.06 + c[1] * 0.6 + c[2] * 0.34), night = [0.86, 0.98, 1.16];
  return by(TO_SRGB, by(TO_AGX, c.map((v, i) => { const q = l + (v - l) * less(DAY.colour, COLOUR); return q + (pale * night[i] - q) * eye; })).map((v) => Math.max(0, v) ** 2.2)).map((v) => { const x = Math.min(1, Math.max(0, v)); return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055; }) as RGB;
}
