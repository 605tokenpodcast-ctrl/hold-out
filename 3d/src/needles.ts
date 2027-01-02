/**
 * What spruce boughs are drawn with: laid from photographs of real shoots (../art/spruces.py for the trees', ../art/boughs.py for the rest). On the trees (./plants.ts) they sway and carry
 * what has snowed on them; cut and laid on a roof or for a bed (./camp.ts) they lie still, and under a roof no snow falls on them.
 */
import * as THREE from 'three';
import { patch, type Patch } from './kit';
import { picture, relief } from './models';

/** Right in front of you the picture is too coarse for single needles: split its tufts along the two ways they grow, and ragged at the edge. */
const NEAR = `if (uSheen > 0.5) {
  vec2 q = vMapUv * mat2(0.7071, -0.7071, 0.7071, 0.7071); float near = 1.0 - smoothstep(0.35, 0.8, 620.0 * length(fwidth(q)));
  if (near > 0.0) {
    float side = step(0.5, vnoise(vMapUv * 60.0)), s = vnoise(mix(q, q.yx, side) * vec2(620.0, 90.0));
    diffuseColor.a -= near * 0.6 * smoothstep(0.52, 0.30, s) * smoothstep(1.02, 0.55, diffuseColor.a); diffuseColor.rgb *= 1.0 + near * (s - 0.5) * 0.8;
  }
}`;
/** Snow was laid on their every twig (`uLoad`: how light it is, and how deep): it builds up from the thickest places out, the more the more level a bough is, on the side that's up, and hangs over the needles' edges a little. */
const SNOW = `if (uSnow > 0.25 || uRime > 0.0) {
  // Spruce goes a darker, bluer green in the cold.
  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vec3(0.72, 0.98, 0.74), 0.62 * smoothstep(0.25, 0.8, uSnow));
  vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP)));
  float up = fn.y * sign(dot(fn, uEye - vWP)), top = max(smoothstep(0.3, 0.8, up), ASIDE);
  vec2 load = texture2D(uLoad, vMapUv).ra;
  // Its edges crumble, and single needles stand out through it.
  float grit = 0.5; if (load.y > 0.02 && distance(vWP, uEye) < (uSheen > 0.5 ? 16.0 : 8.0)) { grit = vnoise(vMapUv * 170.0); load.y -= (0.34 * (grit - 0.35) + 0.5 * smoothstep(0.02, 0.10, diffuseColor.g) * smoothstep(0.8, 0.35, load.y) * diffuseColor.a * smoothstep(0.5, 0.75, grit)); }
  float most = smoothstep(0.25, 0.8, uSnow) * (1.0 - uShed) * (0.7 + 0.3 * sin(vWP.x * 2.3 + vWP.y * 2.9 + 2.0 * sin(vWP.z * 2.1 - vWP.y))) * top, edge = mix(1.0, 0.3, clamp(most, 0.0, 1.0));
  float k = smoothstep(edge, edge + 0.1, load.y) * step(0.02, most);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (0.10 + 0.34 * smoothstep(0.35, 0.7, grit) * smoothstep(-0.12, 0.62, up)));
  float deep = 1.0;
  #ifdef USE_COLOR
    deep = smoothstep(0.3, 1.0, dot(vColor.rgb, vec3(0.333)));
  #endif
  // Each pad is rounded: darker where it turns under at the edge and between the twigs, white on top.
  float round_ = smoothstep(edge, edge + 0.42, load.y) * smoothstep(0.45, 0.92, load.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.355, 0.385, 0.425), vec3(0.92, 0.935, 0.955), round_ * (0.35 + 0.65 * deep)) * (0.93 + 0.14 * grit), k);
  diffuseColor.a = max(diffuseColor.a, k);
}`;
/** Cut boughs fade to a dull olive, and it's dark in between their twigs. */
export const FADED = `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = diffuseColor.r > diffuseColor.g ? diffuseColor.rgb : mix(diffuseColor.rgb, l * vec3(0.98, 1.06, 0.56), 0.68) * (0.46 + 0.56 * smoothstep(0.01, 0.10, l)); }\n`;
/** Added to the place across the picture of boughs that lie in the dry. */
export const DRY = 2;
/** A place on the picture runs from 0 to 1, so past that there's room to say it's dry (`DRY`), and one material does for a roof and the bed under it. */
const SHELTERED: Partial<Patch> = {
  vpars: 'varying float vDry;', vmain: `vDry = step(1.5, uv.x); vMapUv.x -= ${DRY.toFixed(1)} * vDry;
          #ifdef USE_NORMALMAP
            vNormalMapUv.x -= ${DRY.toFixed(1)} * vDry;
          #endif`, pars: 'varying float vDry;',
};
/** Where the trees' own picture shows boughs from the side (0 or 1): there the snow was laid along the top of each as you see it, so it's all to be drawn, though the card stands on edge. */
const ASIDE = '(step(0.4395, vMapUv.y) * (1.0 - step(0.7031, vMapUv.x) * step(0.6465, vMapUv.y)) + step(0.7031, vMapUv.x) * step(vMapUv.y, 0.4395))';
/** `bumps`: with their own relief, which is for near by. `sheltered`: some of them may be dry. `tree`: a grown tree's, which have a picture of their own. */
export function needleMat(p: Patch, bumps = true, sheltered = false, tree = false) {
  const more: Partial<Patch> = sheltered ? SHELTERED : {}, snow = SNOW.replace('ASIDE', tree ? ASIDE : '0.0');
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture(tree ? 'spruces' : 'needles'), ...(bumps ? relief(tree ? 'spruces_n' : 'needles_n') : {}), alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }), { full: 0,
    ...p, ...more, soft: true, uniforms: { uLoad: { value: picture(tree ? 'spruces_s' : 'needles_s') }, ...p.uniforms }, pars: `uniform sampler2D uLoad;${more.pars ?? ''}`,
    // Needles shade each other: what lies deep in a bough gets little of the sun, and next to none comes through.
    through: 0.2, light: 'max(ndl, 0.0) * clamp(0.25 + 5.0 * dot(material.diffuseColor, vec3(0.333)), 0.25, 1.0)',
    // The dark grey green of spruces in Alaska; cut boughs laid about a camp are a little fresher. The beard lichen on the bare twigs is a yellower green, or in the shade it takes the sky's blue whole.
    color: `diffuseColor.rgb *= ${sheltered ? 'vec3(1.80, 1.62, 1.42)' : 'vec3(1.87, 1.44, 1.38)'};${tree ? ' if (vMapUv.y > 0.822 && vMapUv.x < 0.49) diffuseColor.rgb *= vec3(1.42, 1.28, 0.66);' : ''}\n${sheltered ? FADED : ''}${NEAR}\n${sheltered ? `if (vDry < 0.5) { ${snow} }` : snow}`,
  });
  if (sheltered) { // You stand right by these, and a smooth copy of their picture makes cedar of spruce: where each picture is laid over the ones before (frame.ts) it's looked up a size finer, needles and all.
    const make = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { make.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, uSheen > 0.5 ? -1.0 : 0.0);'); };
  }
  return mat;
}
