/**
 * What a tarp is made of: woven poly cloth with a heavier thread every centimetre or so, a hem turned over and stitched, a weld down its middle where two widths meet, brass eyelets
 * along its edges, and the folds it was packed in. Drawn from where each part is on the cloth, which `sheet` in ./camp.ts puts in its corners' colours; snow lies on its outside in drifts.
 */
export const CLOTH = {
  vpars: 'varying vec3 vCloth;',
  // (Its own blue, by how bright the corner is; the wind and `tone` leave the rest alone.)
  vmain: 'vCloth = vec3(color.rg / max(color.b, 0.001), uv.y); vColor.rgb = vec3(0.0497, 0.1195, 0.2051) * color.b;',
  pars: `varying vec3 vCloth; const vec2 TARP = vec2(3.17, 2.77);
    float lineAt(float d, float half_, float px) { return clamp((half_ - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 / px); }
    // Folded in eight one way and four the other: how near a fold, and which way it was turned.
    vec2 foldAt(vec2 q) { vec2 n = q / vec2(0.4, 0.65), k = floor(n + 0.5), d = (n - k) * vec2(0.4, 0.65); k *= vec2(1.0) - step(vec2(0.1), -k) - step(vec2(7.9, 3.9), k); vec2 on = step(0.5, k); return exp(-abs(d) / 0.012) * on * (mod(k, 2.0) * 2.0 - 1.0); }
    // The few long folds of a cloth that's pulled: they run out from its corners, and from where it's tied halfway along its sides, and die away across it.
    // How they slope, worked out and not measured from one pixel to the next, which left steps along them.
    vec2 fan(vec2 d, float n, float turn) { float r = max(length(d), 0.001), w = r * 2.2 + turn, a = atan(d.y, d.x) * n + turn + 0.8 * sin(w) + 1.2 * vnoise(d * 1.3 + turn), c = 0.5 + 0.5 * cos(a), E = exp(-r * 1.15) * smoothstep(0.02, 0.3, r) * c * c; return E * (-1.5 * sin(a) * (n * vec2(-d.y, d.x) / (r * r) + d / r * 1.76 * cos(w)) - 1.15 * c * d / r); }
    vec2 pulled(vec2 q) { vec2 o = TARP - q; float h = q.x - TARP.x * 0.5; return fan(q, 11.0, 0.6) + fan(vec2(o.x, q.y), 11.0, 1.9) * vec2(-1.0, 1.0) + 0.8 * fan(vec2(q.x, o.y), 9.0, 0.2) * vec2(1.0, -1.0) - 0.8 * fan(o, 9.0, 2.6) + 0.6 * fan(vec2(h, q.y), 12.0, 1.1) + 0.5 * fan(vec2(h, o.y), 12.0, 3.1) * vec2(1.0, -1.0); }
    // How deep snow lies at q, z of the way down: it has let go of the top along a cracked line, and lies in one sheet below that with a few places slid bare; scraps are left above. Under 0 there's none, and it's as deep as it gets from 1.
    // (Two added to z: the snow's built on it as a shape, ./ontop.ts, which has none of the finest noise; here there's only what's left on the cloth round that.)
    float lain(vec2 q, float z) { bool built = z > 1.5; if (built) z -= 2.0; float line = 0.27 + 0.34 * (vnoise(vec2(q.x * 1.25 + 3.0, 1.5)) - 0.5) + 0.10 * (vnoise(vec2(q.x * 6.5, q.y * 3.0)) - 0.5), n = vnoise(q * vec2(2.3, 1.2) + 4.0) * 0.66 + vnoise(q * vec2(8.0, 4.5)) * 0.24 + (built ? 0.5 : vnoise(q * 24.0)) * 0.10; return z > line ? min((z - line) * 7.0, (0.78 - n) * 6.0) : max((z - line) * 7.0, min((n - 0.72) * 6.0, (line - z) * 7.0 - 0.3)); }
    `,
  color: `{
    vec2 q = vCloth.xy * TARP, px = max(fwidth(q), vec2(0.0004)); vec2 rim = min(q, TARP - q); float e = min(rim.x, rim.y), pe = max(px.x, px.y);
    // Ripstop: a heavier thread each way every so often.
    vec2 g = abs(fract(q / 0.012) - 0.5) * 0.012; float net = max(lineAt(0.006 - g.x, 0.0011, px.x), lineAt(0.006 - g.y, 0.0011, px.y)); diffuseColor.rgb *= 1.0 + 0.16 * net * (1.0 - smoothstep(0.002, 0.006, pe));
    // The hem, turned over and stitched; the weld where two widths meet.
    float hem = clamp((0.034 - e) / pe + 0.5, 0.0, 1.0), weld = lineAt(q.x - TARP.x * 0.5, 0.013, px.x); diffuseColor.rgb *= 1.0 - 0.20 * hem - 0.14 * weld;
    diffuseColor.rgb *= 1.0 - 0.35 * lineAt(e - 0.029, 0.0012, pe) - 0.25 * lineAt(abs(q.x - TARP.x * 0.5) - 0.013, 0.001, px.x);
    vec2 f = abs(foldAt(q)); float fold = max(f.x, f.y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + vec3(0.010, 0.014, 0.018), fold * fold * (0.35 + 0.5 * vnoise(q * 9.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.062, 0.045), 0.5 * smoothstep(0.80, 1.0, vCloth.z > 1.5 ? vCloth.z - 2.0 : vCloth.z) * (0.3 + 0.7 * vnoise(q * 14.0))); // mud splashed up its foot
    // Eyelets: brass, in a patch, with a hole through each.
    vec2 c = vec2(0.4529, 0.4557); vec2 m = rim.x < rim.y ? vec2(rim.x - 0.018, (fract((q.y - 0.018) / c.y + 0.5) - 0.5) * c.y) : vec2((fract(q.x / c.x + 0.5) - 0.5) * c.x, rim.y - 0.018);
    float d = length(m); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.33, 0.16), clamp((0.0125 - d) / pe + 0.5, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), clamp((0.0062 - d) / pe + 0.5, 0.0, 1.0));
    if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.62, 0.92, 1.22); // from beneath it's its own dye the daylight comes through
    // Snow slides off a tarp and stays where it can: in drifts, thicker toward the foot, and never on the underside. Rime grows on both, more of it outside.
    if (uSnow > 0.25) {
      float deep = lain(q, vCloth.z), lie = smoothstep(0.0, 0.14, deep) * smoothstep(0.1, 0.45, abs(normalize(vWN).y)), much = smoothstep(0.25, 0.75, uSnow);
      if (gl_FrontFacing) { diffuseColor.rgb *= 1.0 - 0.35 * much * smoothstep(-0.5, 0.0, deep) * (1.0 - lie); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (1.0 - 0.12 * uThaw) * (0.84 + 0.16 * smoothstep(0.0, 0.7, deep)), (vCloth.z > 1.5 ? 0.10 + 0.5 * smoothstep(-1.3, 0.0, deep) * smoothstep(0.3, 0.8, vnoise(vec2(q.x * 13.0 + 1.5 * vnoise(q * 5.0), q.y * 3.1 + 0.8 * vnoise(q.yx * 7.0 + 3.0))) * 0.6 + vnoise(vec2(q.x * 37.0 + q.y * 9.0, q.y * 8.0 - q.x * 3.0)) * 0.4) : max(lie * 0.97, 0.10)) * much); }
      else diffuseColor.rgb *= 1.0 - 0.38 * lie * much; // less daylight comes through where it lies
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (gl_FrontFacing ? 0.38 : 0.07));
  }`,
  bump: `if (uSheen > 0.5) { float aw = distance(vWP, uEye); if (aw < 16.0) { vec2 q = vCloth.xy * TARP, f = foldAt(q); vec2 rim = min(q, TARP - q); float e = min(rim.x, rim.y), h = (gl_FrontFacing && uSnow > 0.25 && vCloth.z < 1.5 ? 0.045 * smoothstep(0.25, 0.75, uSnow) * smoothstep(0.0, 1.0, lain(q, vCloth.z)) : 0.0) + (f.x + f.y) * 0.003 + 0.0012 * smoothstep(0.036, 0.032, e) + 0.0010 * smoothstep(0.015, 0.012, abs(q.x - TARP.x * 0.5));
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec2 w = pulled(q) * 0.034; normal = normalize(abs(det) * normal - sign(det) * ((dFdx(h) + dot(w, dFdx(q))) * R1 + (dFdy(h) + dot(w, dFdy(q))) * R2) * (1.0 - smoothstep(8.0, 16.0, aw))); } }
    `,
};
/** How big it is, metres (TARP in the shader). */
export const TARP = [3.17, 2.77] as const;
const part = (v: number) => v - Math.floor(v);
const dice = (x: number, y: number) => { let a = part(x * 123.34), b = part(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return part(a * b); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = dice(i, j), b = dice(i + 1, j), c = dice(i, j + 1), d = dice(i + 1, j + 1); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
/** The shader's own `lain`, for what's built of that snow (./ontop.ts), less its finest noise, as it is there too where there's such a shape: the two must say the same. */
export function lain(x: number, y: number, z: number): number {
  const line = 0.27 + 0.34 * (noise(x * 1.25 + 3, 1.5) - 0.5) + 0.1 * (noise(x * 6.5, y * 3) - 0.5), n = noise(x * 2.3 + 4, y * 1.2 + 4) * 0.66 + noise(x * 8, y * 4.5) * 0.24 + 0.05;
  return z > line ? Math.min((z - line) * 7, (0.78 - n) * 6) : Math.max((z - line) * 7, Math.min((n - 0.72) * 6, (line - z) * 7 - 0.3));
}
/** Cloth lets the sun through, and asked its own shadow whether it was in the sun: the answer went in stripes across its back, like ripples on water. So it asks from this far (metres) toward the sun. */
const CLEAR = 0.45;
export function ownShadowOff<M extends import('three').Material>(mat: M): M {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunD;').replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * (worldPosition + vec4(uSunD * ${CLEAR.toFixed(2)}, 0.0));
      #endif`);
  }; return mat;
}
