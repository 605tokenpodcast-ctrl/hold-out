/**
 * What spruce boughs are drawn with: laid from photographs of real shoots (../art/spruces.py for the trees', ../art/boughs.py for the rest). On the trees (./plants.ts) they sway and carry
 * what has snowed on them; cut and laid on a roof or for a bed (./camp.ts) they lie still, and under a roof no snow falls on them.
 */
import * as THREE from 'three';
import { clamp, mix, patch, rand, type Patch } from './kit';
import { picture, relief, tiered } from './models';

/** Right in front of you the picture is too coarse for single needles: split its tufts along the two ways they grow, and ragged at the edge. */
const NEAR = `if (uSheen > 0.5 && SPLIT) {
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
  vec2 load = texture2D(uLoad, vMapUv).ra; float fine = 170.0;
  LAID
  // Its edges crumble, and single needles stand out through it.
  float grit = 0.5; if (load.y > 0.02 && distance(vWP, uEye) < (uSheen > 0.5 ? 16.0 : 8.0)) { grit = vnoise(vMapUv * fine); load.y -= (0.34 * (grit - 0.35) + 0.5 * smoothstep(0.02, 0.10, diffuseColor.g) * smoothstep(0.8, 0.35, load.y) * diffuseColor.a * smoothstep(0.5, 0.75, grit)); }
  float most = smoothstep(0.25, 0.8, uSnow) * (1.0 - uShed) * (0.7 + 0.3 * sin(vWP.x * 2.3 + vWP.y * 2.9 + 2.0 * sin(vWP.z * 2.1 - vWP.y))) * top, edge = mix(1.0, 0.3, clamp(most, 0.0, 1.0));
  float k = smoothstep(edge, edge + 0.1, load.y) * step(0.02, most);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (0.10 + 0.34 * smoothstep(0.35, 0.7, grit) * smoothstep(-0.12, 0.62, up)));
  float deep = 1.0;
  #ifdef USE_COLOR
    deep = smoothstep(0.3, 1.0, vColor.b < 0.0 ? vColor.g : dot(vColor.rgb, vec3(0.333)));
  #endif
  // Each pad is rounded: darker where it turns under at the edge and between the twigs, white on top.
  float round_ = smoothstep(edge, edge + 0.42, load.y) * smoothstep(0.45, 0.92, load.x);
  #ifdef USE_COLOR
    if (vColor.b < 0.0) round_ = mix(round_, 1.0, 0.4); // (what has a shape of its own is shaded by that)
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.355, 0.385, 0.425), vec3(0.92, 0.935, 0.955), round_ * (0.35 + 0.65 * deep)) * (0.93 + 0.14 * grit), k);
  diffuseColor.a = max(diffuseColor.a, k);
}`;
/** A bough right at your eye goes leaf by leaf (`cut`): of one made of shoots, shoot by shoot, each of which has a lightness of its own, and the snow before any of them, or it would hang in the air. */
const BIT = `vColor.b < 0.0 ? 0.94 : vMapUv.x > 0.49 && vMapUv.x < 0.7031 && vMapUv.y > 0.6475 ? 0.9 * fract(dot(vColor.rg, vec2(937.0, 613.0))) : clamp(vnoise(vMapUv * 90.0 + vColor.rg * vec2(23.0, 310.0)) * 1.5 - 0.25, 0.0, 1.0)`;
/** Cut boughs fade to a dull olive, and it's dark in between their twigs. */
export const FADED = `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = diffuseColor.r > diffuseColor.g ? diffuseColor.rgb : mix(diffuseColor.rgb, l * vec3(0.98, 1.06, 0.56), 0.68) * (0.64 + 0.48 * smoothstep(0.01, 0.10, l)); }\n`;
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
const ASIDE = '(step(0.4395, vMapUv.y) * (1.0 - step(0.7031, vMapUv.x) * step(0.6465, vMapUv.y)) + step(0.7031, vMapUv.x) * step(vMapUv.y, 0.4395)) * (1.0 - SHOOTS) * step(0.0, vColor.b)'.replace('SHOOTS', 'step(0.4900, vMapUv.x) * step(0.6475, vMapUv.y) * step(vMapUv.x, 0.7031)');
/** Between which distances (m) from your eye a spruce's low boughs change from cards to single shoots (plants.ts). */
export const CLOSE = { value: new THREE.Vector2(-2, -1) };
/**
 * Bough by bough, each at a distance of its own (`aBough`): under nothing it's a card, over nothing the same bough made of shoots (`twigged`), and one is there just when the other isn't. What only holds snow (its colour says so: less than no blue) waits for it.
 */
const CHANGES = `#ifdef USE_INSTANCING
            { float off = clamp((distance(instanceMatrix[3].xz, uEye.xz) - uClose.x) / (uClose.y - uClose.x), 0.0, 1.0);
              if (aBough > 0.0 && off < aBough || aBough < 0.0 && off >= -aBough || color.b < 0.0 && uSnow < 0.25) { transformed = vec3(0.0, -60.0, 0.0); wpp = instanceMatrix * vec4(transformed, 1.0); }
              else if (color.b < 0.0) { transformed += normal * 0.024 * smoothstep(0.45, 0.85, uSnow); wpp = instanceMatrix * vec4(transformed, 1.0); } } // (the more has fallen, the thicker it lies: over the needles at last)
          #endif`;
/** A cushion of snow over a bough's side twigs, from its stem to near their tips: how far along, how high of its most, how deep to the shader. */
const PAD: readonly (readonly [number, number, number])[] = [[0, 0.92, 1.06], [0.28, 1, 1.05], [0.58, 0.88, 0.98], [0.84, 0.54, 0.82], [0.96, 0, 0.52]];
/** Snow with a shape of its own (`twigged`): how deep it lies comes with its corners. */
const LAID = `float heavy = smoothstep(0.45, 0.8, uSnow); // (what is thick slides off a steep twig; cushions, pad() below, have that in them: they lie a little further down the picture)
  if (vColor.b < 0.0) { load = vec2(1.0, vColor.r); fine = 900.0; top = step(-0.05, up); if (vMapUv.y < 0.15674) load.y -= 1.1 * smoothstep(0.60, 0.34, up) * heavy; }
  else if (vMapUv.x > 0.49 && vMapUv.x < 0.7031 && vMapUv.y > 0.6475) { // (a shoot holds none on its needles where it hangs: its own way in the world, from how the picture runs over it)
    vec2 ux = vec2(dFdx(vMapUv.x), dFdy(vMapUv.x)); vec3 way = dFdy(vWP) * ux.x - dFdx(vWP) * ux.y; load.y *= 1.0 - (0.4 + 0.6 * heavy) * smoothstep(0.30, 0.62, abs(way.y) / max(length(way), 1e-9)); }`;
/** What only holds snow shows none of its needles. */
const ONLY = `#ifdef USE_COLOR
  if (vColor.b < 0.0) diffuseColor = vec4(0.05, 0.07, 0.05, 0.0);
#endif
`;
/** `bumps`: with their own relief, which is for near by. `sheltered`: some of them may be dry. `tree`: a grown tree's, which have a picture of their own. */
export function needleMat(p: Patch, bumps = true, sheltered = false, tree = false) {
  const more: Partial<Patch> = sheltered ? SHELTERED : tree ? { uniforms: { uClose: CLOSE }, vpars: `${p.vpars ?? ''} attribute float aBough; uniform vec2 uClose;`, vmain: `${p.vmain ?? ''}\n${CHANGES}` } : {}, snow = SNOW.replace('ASIDE', tree ? ASIDE : '0.0').replace('LAID', tree ? LAID : '');
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture(tree ? 'spruces' : 'needles'), ...(bumps ? relief(tree ? 'spruces_n' : 'needles_n') : {}), alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }), { full: 0,
    ...p, ...more, soft: true, ...(tree ? { bit: BIT } : {}), uniforms: { uLoad: { value: picture(tree ? 'spruces_s' : 'needles_s') }, ...p.uniforms, ...more.uniforms }, pars: `uniform sampler2D uLoad;${more.pars ?? ''}`,
    // Needles shade each other: what lies deep in a bough gets little of the sun, and next to none comes through.
    through: 0.2, light: 'max(ndl, 0.0) * clamp(0.25 + 5.0 * dot(material.diffuseColor, vec3(0.333)), 0.25, 1.0)',
    // The dark grey green of spruces in Alaska; cut boughs laid about a camp are a little fresher. The beard lichen on the bare twigs is a yellower green, or in the shade it takes the sky's blue whole.
    color: `diffuseColor.rgb *= ${sheltered ? 'vec3(1.80, 1.62, 1.42)' : 'vec3(1.87, 1.44, 1.38)'};${tree ? ' if (vMapUv.y > 0.822 && vMapUv.x < 0.49) diffuseColor.rgb *= vec3(1.42, 1.28, 0.66);' : ''}\n${sheltered ? FADED : ''}${NEAR.replace('SPLIT', tree ? '!(vMapUv.x > 0.49 && vMapUv.x < 0.7031 && vMapUv.y > 0.6475)' : 'true')}\n${tree ? ONLY : ''}${sheltered ? `if (vDry < 0.5) { ${snow} }` : snow}`,
  });
  if (sheltered) { // You stand right by these, and a smooth copy of their picture makes cedar of spruce: where each picture is laid over the ones before (frame.ts) it's looked up a size finer, needles and all.
    const make = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { make.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, uSheen > 0.5 ? -1.0 : 0.0);'); };
  }
  return mat;
}

/** Where the boughs' tops lie on the trees' picture (left, top, where the stem starts; CELLS in ../art/spruces.py), its dots to a side and to a metre, and how much of a top there is either side of its stem (m, as drawn). */
const TOPS = [[0, 0, 360, 890, 720, 900], [720, 0, 360, 890, 720, 900], [1440, 1324, 304, 716, 608, 724]], DOTS = 2048, METRE = 820;
/** The shoots drawn from close to: where they start, how wide one is and how tall (dots), and how long that is (m). */
const SHOOT = { x: 1006, y: 1330, wide: 108, high: 356, long: 0.134 };
/**
 * A spruce's low boughs (those that leave the trunk less than `upTo` metres up), twig by twig: along each bough's card, which says where it goes, how wide it is and how light, run side twigs, some flat and some hanging, and round
 * those stand shoots with the needles all round them: two cards crossed for what goes on along a twig, one for what branches off. Their cards are marked with when they go (`aBough`). In winter snow lies
 * along every twig as a ridge with a shape of its own, for a picture of snow is a comb of stripes to who looks along it.
 */
export function twigged(geo: THREE.BufferGeometry, upTo: number, seed: number, young = false): THREE.BufferGeometry {
  const P = geo.attributes.position, V = geo.attributes.uv, C = geo.attributes.color, N = geo.attributes.normal, ix = geo.index!.array, [at, count] = (geo.userData.runs as [number, number][])[0], r = rand(seed), when = new Float32Array(P.count);
  const up = Int32Array.from({ length: P.count }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, sheets = new Map<number, number[]>(), seen = new Uint8Array(P.count), g1 = young ? 0.62 : 1, warm = young ? 1.06 : 1, cool = young ? 0.78 : 1; // (a young one's shoots are a fresher green)
  for (let i = at; i < at + count; i += 3) { const a = top(ix[i]); up[top(ix[i + 1])] = a; up[top(ix[i + 2])] = a; }
  for (let i = at; i < at + count; i++) { const v = ix[i]; if (seen[v]) continue; seen[v] = 1; const t = top(v), l = sheets.get(t); if (l) l.push(v); else sheets.set(t, [v]); }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], own: number[] = [], to: number[] = [], lie: number[] = [], V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), spot = (i: number) => V3(P.getX(i), P.getY(i), P.getZ(i)), c0 = V3(), c1 = V3(), n0 = V3(), tmp = V3(), wide = V3(), deep = V3();
  let mark = 0;
  const put = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Vector3) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z, 0); uv.push(u / DOTS, v / DOTS); col.push(c.x * warm, c.y, c.z > 0 ? c.z * cool : c.z); own.push(-mark); return own.length - 1; };
  /** A shoot from `o` toward `d`, `l` long: `cards` of them, turned about it. */
  const shoot = (o: THREE.Vector3, d: THREE.Vector3, l: number, cards: number, kind: number, c: THREE.Vector3, n: THREE.Vector3, roll: number) => {
    tmp.set(0, 1, 0).addScaledVector(d, -d.y); if (tmp.lengthSq() < 0.01) tmp.set(1, 0, 0).addScaledVector(d, -d.x); tmp.normalize(); deep.crossVectors(d, tmp);
    const x = SHOOT.x + kind * SHOOT.wide, flip = r() < 0.5 ? 1 : 0, high = SHOOT.high * Math.min(1, l / SHOOT.long), half = 0.5 * SHOOT.wide / SHOOT.high * SHOOT.long * Math.max(1, l / SHOOT.long) * (young ? 0.76 : 1.12), e = o.clone().addScaledVector(d, l);
    for (let i = 0; i < cards; i++) {
      const a = roll + i * 1.5708; wide.copy(deep).multiplyScalar(Math.cos(a) * half).addScaledVector(tmp, Math.sin(a) * half); const u0 = x + 1.5 + flip * (SHOOT.wide - 3), u1 = x + 1.5 + (1 - flip) * (SHOOT.wide - 3), v0 = SHOOT.y + high - 1, v1 = SHOOT.y + 1;
      const k = put(o.clone().sub(wide), n, u0, v0, c); put(o.clone().add(wide), n, u1, v0, c); put(e.clone().sub(wide), n, u0, v1, c); put(e.clone().add(wide), n, u1, v1, c); to.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  };
  /** Snow along a twig, as it lies on one: a ridge, in lumps, `w` wide to a side at its thickest, thin at its tip. `deep`: how light it is there. */
  const heap = (pts: THREE.Vector3[], w: number, deep: number) => {
    const n = pts.length, a = V3(), b = V3(), o = V3(), q = 0.5 + 0.5 * r(); let run = r() * 20; const less = young ? 0.05 : 0;
    for (let k = 0; k < n; k++) {
      a.copy(pts[Math.min(n - 1, k + 1)]).sub(pts[Math.max(0, k - 1)]).normalize(); b.set(-a.z, 0, a.x); if (b.lengthSq() < 1e-4) b.set(1, 0, 0); b.normalize(); if (k) run += pts[k].distanceTo(pts[k - 1]) * 160;
      const f = k / (n - 1), l = w * (k === n - 1 ? 0.3 : 0.72 + 0.56 * r()) * (k ? 1 : 0.7), h = 0.012 + l * (0.55 + 0.35 * r()), v = 303 + run % 17, s = less + 0.4 * clamp((Math.abs(a.y) - 0.65) / 0.35);
      o.copy(pts[k]).addScaledVector(b, -l); o.y -= 0.006; put(o, tmp.copy(b).multiplyScalar(-0.72).setY(0.7), 1623, v, c0.set(0.56 - s, deep, -1)); o.copy(pts[k]).addScaledVector(b, (r() - 0.5) * l * 0.5); o.y += h; put(o, tmp.set(0, 1, 0), 1632, v, c0.set(1.05 + 0.3 * q - 0.25 * f - s, deep, -1)); o.copy(pts[k]).addScaledVector(b, l); o.y -= 0.006; const e = put(o, tmp.copy(b).multiplyScalar(0.72).setY(0.7), 1641, v, c0.set(0.56 - s, deep, -1));
      if (k) for (const g of [e - 5, e - 4]) lie.push(g, g + 3, g + 1, g + 1, g + 3, g + 4);
    }
  };
  /**
   * After weeks of it the snow on a bough is no longer a ridge a twig: it has grown together over them into broad cushions, hollow between two twigs, rounded off at the edge, where the tips stick out. `rows`: the side twigs of one side from
   * the stem out, each as places along it. How deep it lies (its red) is least between them and at the edge, so that's where it closes last.
   */
  const pad = (rows: THREE.Vector3[][], high: number, deep: number) => {
    const w = PAD.length, full: [THREE.Vector3[], number][] = []; rows.forEach((a, i) => { full.push([a, 1]); const b = rows[i + 1]; if (b) full.push([a.map((q, k) => q.clone().lerp(b[k], 0.35 + 0.3 * r())), 0]); });
    for (const i of [0, full.length - 1]) { const a = full[i][0]; full[i][0] = a.map((q) => a[0].clone().lerp(q, 0.4)); } // (rounded off at both ends)
    const lump = full.map(([, on], i) => PAD.map((_, k) => (on ? 0.8 + 0.45 * r() : 0.5 + 0.35 * r()) * (i === 0 || i === full.length - 1 ? 0.1 : i === 1 || i === full.length - 2 ? 0.7 : 1))), n = pos.length / 3;
    // (rounded: each lump runs over into those beside it)
    const even = lump.map((l, i) => l.map((v, k) => { const a = lump[Math.max(0, i - 1)], b = lump[Math.min(lump.length - 1, i + 1)]; return 0.4 * v + 0.2 * (a[k] + b[k]) + 0.1 * (l[Math.max(0, k - 1)] + l[Math.min(w - 1, k + 1)]); })), tops = full.map(([q], i) => q.map((o, k) => V3(o.x, o.y + high * PAD[k][1] * even[i][k] + (k === w - 1 ? -0.012 : 0.008), o.z)));
    tops.forEach((q, i) => q.forEach((o, k) => {
      const a = tops[Math.min(i + 1, tops.length - 1)][k], b = tops[Math.max(0, i - 1)][k], c = q[Math.min(k + 1, w - 1)], d = q[Math.max(0, k - 1)], m = V3().subVectors(a, b).cross(tmp.subVectors(c, d)).normalize(), on = full[i][1]; if (m.y < 0) m.negate(); m.y += 0.35; m.normalize();
      const steep = clamp((Math.abs(c.y - d.y) / Math.max(c.distanceTo(d), 1e-4) - 0.55) / 0.35), out = i === 0 || i === tops.length - 1 ? 0.25 : 0; put(o, m, 1626 + k * 3, 323 + (i * 7) % 16, c0.set(PAD[k][2] - (on ? 0 : 0.12) - 0.3 * steep - out - (young ? 0.1 : 0) + 0.16 * (r() - 0.5), deep, -1));
      if (i && k) { const e = n + i * w + k; lie.push(e - w - 1, e - w, e - 1, e - 1, e - w, e); }
    }));
  };
  const keep: number[] = [], hangs: number[][] = [], boughs: { from: THREE.Vector3; end: THREE.Vector3; mark: number }[] = [];
  for (const sheet of sheets.values()) {
    let u = 0, v = 0; for (const i of sheet) { u += V.getX(i) * DOTS / sheet.length; v += V.getY(i) * DOTS / sheet.length; }
    const cell = TOPS.find(([x, y, , , w, h]) => u > x && u < x + w && v > y && v < y + h && sheet.length % 3 === 0 && sheet.length > 6); if (!cell) { if (v > 900 && v < 1684 && u < (v < 1324 ? DOTS : 1000)) hangs.push(sheet); else if (young && !sheet.some((i) => P.getY(i) > 0.97)) keep.push(...sheet); continue; }
    const [x0, y0, fx, fy] = cell, rows = sheet.map((i) => [i, V.getX(i) * DOTS - x0 - fx, y0 + fy - V.getY(i) * DOTS]).sort((a, b) => a[2] - b[2]), mid: THREE.Vector3[] = [], side: THREE.Vector3[] = [], cm: THREE.Vector3[] = [], ce: THREE.Vector3[] = [], nm: THREE.Vector3[] = [], n = rows.length / 3;
    for (let j = 0; j < n; j++) { const [a, b, c] = rows.slice(j * 3, j * 3 + 3).sort((p, q) => p[1] - q[1]).map((q) => q[0]); mid.push(spot(b)); side.push(spot(c).sub(spot(a)).multiplyScalar(0.5)); cm.push(V3(C.getX(b), C.getY(b), C.getZ(b))); ce.push(V3(C.getX(a) + C.getX(c), C.getY(a) + C.getY(c), C.getZ(a) + C.getZ(c)).multiplyScalar(0.5)); nm.push(V3(N.getX(b), N.getY(b), N.getZ(b)).normalize()); }
    if (mid[0].y > upTo) continue;
    mark = young ? 0 : 0.04 + 0.92 * r(); for (const i of sheet) when[i] = mark; boughs.push({ from: mid[0], end: mid[n - 1], mark });
    let L = 0; for (let j = 1; j < n; j++) L += mid[j].distanceTo(mid[j - 1]);
    const on = (t: number, l: THREE.Vector3[], o = V3()) => { const q = clamp(t, 0, 0.9999) * (n - 1), i = Math.floor(q); return o.copy(l[i]).lerp(l[i + 1], q - i); }, half = side[1].length(), depth = 0.34 * (0.42 + 0.58 * L) * g1, ax = V3(), sd = V3(), nn = V3();
    const along = (t: number) => { on(t + 0.03, mid, ax).sub(on(t - 0.03, mid, tmp)).normalize(); on(t, side, sd).normalize(); nn.crossVectors(ax, sd).normalize(); if (nn.y < 0) nn.negate(); };
    const light = (t: number, f: number, k: number, c: THREE.Vector3) => on(t, cm, c).lerp(on(t, ce, tmp), f).multiplyScalar(k), faces = (t: number, o: THREE.Vector3) => on(t, nm, o).normalize();
    // Its stem: three sides, brown.
    { let was = 0; for (let j = 0; j < n; j++) { const t = j / (n - 1), w = mix(0.012, 0.003, t) * (0.6 + 0.4 * L) * g1; along(t); const c = light(t, 0, 1.1, c0), k = own.length; for (const a of [1.57, 3.67, 5.76]) { const d = sd.clone().multiplyScalar(Math.cos(a)).addScaledVector(nn, Math.sin(a)); put(mid[j].clone().addScaledVector(d, w), d, 360, 882, c); } if (j) for (let q = 0; q < 3; q++) { const e = (q + 1) % 3; to.push(was + q, was + e, k + q, was + e, k + e, k + q); } was = k; } }
    const sides: THREE.Vector3[][][] = [[], []], turns = r() < 0.5 ? -1 : 1; let y = 0.09 * L, s = turns, i = 0; const small = young ? g1 : L < 0.5 ? 0.8 : 1;
    while (y < L * 0.97) {
      s = -s; i++; const t = y / L; along(t); const ang = (50 + 14 * r() - 16 * t) * 0.01745, end = Math.min(1, t + 0.16), full = Math.min(1, end / 0.42) ** 0.75 * Math.max(0, Math.min(1, (1.05 - end) / 0.5)) ** 0.8 + 0.12, hung = r() < 0.24, l = half * full / Math.sin(ang) * (0.62 + 0.46 * r()) * (hung ? 0.72 : 0.98), drop = depth * full * (hung ? 0.3 + 0.5 * r() : 0.02 + 0.12 * r()), o = on(t, mid), m = young ? Math.max(1, Math.round(l / 0.10)) : Math.max(2, Math.round(l / 0.085));
      const d = ax.clone().multiplyScalar(Math.cos(ang)).addScaledVector(sd, s * Math.sin(ang)), ahead = ax.clone().multiplyScalar(0.22 * l), lift = nn.clone(), curve = (f: number) => { const q = o.clone().addScaledVector(d, l * f).addScaledVector(ahead, f * f).addScaledVector(lift, -half * 0.45 * (f * l / half) ** 1.6 * 0.6); q.y = Math.max(0.03, q.y - drop * f ** 1.5); return q; };
      const tone = 0.84 + 0.32 * r(), dark = hung ? 0.72 : 1, n1 = faces(t, n0).addScaledVector(sd, s * 0.25).normalize().clone(), pts = Array.from({ length: m + 1 }, (_, k) => curve(k / m)); light(t, 0.6, 1, c1); if (!hung) heap(pts, 0.034 * (young ? 0.7 : 1) * (0.8 + 0.5 * r()) * small, (c1.x + c1.y + c1.z) / 3);
      if (!hung) sides[s > 0 ? 1 : 0].push(PAD.map(([f]) => curve(f * 0.92)));
      for (let k = 0; k < m; k++) {
        const a = pts[k], b = pts[k + 1], w = b.clone().sub(a), g = w.length(); w.divideScalar(g || 1); const f = (k + 0.5) / m, last = k === m - 1; light(t, f, tone * dark * (0.72 + 0.3 * f), c1);
        shoot(a, w, last ? g * 1.25 : g * 1.35, 2, last ? 0 : r() < 0.3 ? 3 : 1, c1, n1, r() * 1.57);
        const across = V3().crossVectors(lift, w).normalize();
        for (let q = 0; q < 2; q++) {
          const u = (k + (q + 0.25 + 0.5 * r()) / 2) / m, e = (k * 2 + q) % 2 ? 1 : -1, left = l * (1 - u); if (left < 0.03 * g1) continue; const b2 = (32 + 20 * r()) * 0.01745, sl = clamp((0.05 + 0.32 * left) * (0.75 + 0.5 * r()), 0.055, 0.145) * small * (young ? 1.25 : 1);
          const way = w.clone().multiplyScalar(Math.cos(b2)).addScaledVector(across, e * Math.sin(b2)).addScaledVector(lift, 0.5 * (r() - 0.42)); way.y -= hung ? 0.2 : 0.05; way.normalize(); light(t, Math.min(1, u + 0.15), tone * dark * (0.78 + 0.42 * r()), c1);
          shoot(a.clone().lerp(b, u * m - k), way, sl, 1, sl > 0.1 && r() < 0.5 ? 2 : r() < 0.6 ? 0 : 1, c1, n1, (r() - 0.5) * 1.5);
        }
      }
      y += (0.6 + 0.8 * r()) * (young ? 0.033 : 0.047) * (L > 0.8 ? 1.1 : 1);
    }
    for (const rows of sides) if (rows.length > 1) pad(rows, 0.10 * small * (0.85 + 0.4 * r()) * (0.6 + 0.4 * Math.min(1, half / 0.3)), (light(0.6, 0.4, 1, c1), (c1.x + c1.y + c1.z) / 3));
    // And along its own stem, to a last shoot at its tip.
    light(0.6, 0.4, 1, c1); heap(Array.from({ length: n + 2 }, (_, k) => on(0.08 + 0.9 * k / (n + 1), mid)), 0.036 * small, (c1.x + c1.y + c1.z) / 3);
    const m = Math.max(2, Math.round(L * 0.9 / 0.10)); for (let k = 0; k < m; k++) { const t = 0.10 + 0.9 * k / m, a = on(t, mid), b = on(t + 0.9 / m, mid), w = b.sub(a), g = w.length(); w.divideScalar(g || 1); shoot(a, w, k === m - 1 ? 0.12 : g * 1.3, 2, k === m - 1 ? 0 : 1, light(t, 0.3, 0.95 + 0.2 * r(), c1).clone(), faces(t, n0).clone(), r() * 1.57); }
  }
  // What hung under a bough goes with it.
  for (const sheet of hangs) {
    const rows = sheet.map((i) => [i, V.getX(i)]).sort((a, b) => a[1] - b[1]), a = spot(rows[0][0]).add(spot(rows[1][0])).multiplyScalar(0.5), b = spot(rows[rows.length - 1][0]).add(spot(rows[rows.length - 2][0])).multiplyScalar(0.5); let best = 0.7, m = a.y < upTo ? 0.04 + 0.92 * r() : 0;
    for (const q of boughs) { const d = Math.abs(q.from.y - a.y - 0.1) * 1.5 + Math.hypot(q.from.x - a.x, q.from.z - a.z) * 2 + Math.hypot(q.end.x - b.x, q.end.z - b.z) * 0.8; if (d < best) { best = d; m = q.mark; } } for (const i of sheet) when[i] = m;
  }
  if (young) { // Its stem stays as it is. What it grew this year stands over the last storey: one straight shoot, thin, with the needles all round it to its bud, and a ring of short ones at its foot.
    const up1 = V3(0, 1, 0), fresh = V3(0.92, 1.0, 0.95), n1 = V3(0.3, 0.8, 0.3).normalize(); mark = 0;
    for (const [y, l] of [[0.79, 0.085], [0.85, 0.085], [0.91, 0.09]] as const) for (let i = 0; i < 2; i++) shoot(V3((r() - 0.5) * 0.004, y, (r() - 0.5) * 0.004), up1, l, 2, y > 0.9 ? 0 : 3, fresh, n1, i * 0.785 + r());
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + r() * 0.5; shoot(V3(0, 0.80 + 0.02 * r(), 0), V3(Math.cos(a), 0.9 + 0.5 * r(), Math.sin(a)).normalize(), 0.07 + 0.03 * r(), 2, 0, fresh, n1, r() * 1.57); }
    const at2 = new Map<number, number>(); for (const i of keep) at2.set(i, put(spot(i), tmp.set(N.getX(i), N.getY(i), N.getZ(i)), V.getX(i) * DOTS, V.getY(i) * DOTS, c0.set(C.getX(i), C.getY(i), C.getZ(i)))); for (let i = at; i < at + count; i++) { const k = at2.get(ix[i]); if (k !== undefined) to.push(k); }
  } else geo.setAttribute('aBough', new THREE.BufferAttribute(when, 1));
  const g = new THREE.BufferGeometry(), bytes = (l: number[], k: number) => Int8Array.from(l, (v) => clamp(v, -1, 1) * k);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(bytes(nor, 127), 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aBough', new THREE.Float32BufferAttribute(own, 1));
  g.computeBoundingBox(); g.userData.bare = to.length; return tiered(g, Uint32Array.from([...to, ...lie]), [[0, to.length + lie.length]]);
}
