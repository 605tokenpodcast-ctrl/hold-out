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
    `,
  color: `{
    vec2 q = vCloth.xy * TARP, px = max(fwidth(q), vec2(0.0004)); vec2 rim = min(q, TARP - q); float e = min(rim.x, rim.y), pe = max(px.x, px.y);
    // Ripstop: a heavier thread each way every so often.
    vec2 g = abs(fract(q / 0.012) - 0.5) * 0.012; float net = max(lineAt(0.006 - g.x, 0.0011, px.x), lineAt(0.006 - g.y, 0.0011, px.y)); diffuseColor.rgb *= 1.0 + 0.16 * net * (1.0 - smoothstep(0.002, 0.006, pe));
    // The hem, turned over and stitched; the weld where two widths meet.
    float hem = clamp((0.034 - e) / pe + 0.5, 0.0, 1.0), weld = lineAt(q.x - TARP.x * 0.5, 0.013, px.x); diffuseColor.rgb *= 1.0 - 0.20 * hem - 0.14 * weld;
    diffuseColor.rgb *= 1.0 - 0.35 * lineAt(e - 0.029, 0.0012, pe) - 0.25 * lineAt(abs(q.x - TARP.x * 0.5) - 0.013, 0.001, px.x);
    vec2 f = abs(foldAt(q)); float fold = max(f.x, f.y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + vec3(0.010, 0.014, 0.018), fold * fold * (0.35 + 0.5 * vnoise(q * 9.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.115, 0.09), 0.42 * smoothstep(0.80, 1.0, vCloth.z) * (0.3 + 0.7 * vnoise(q * 14.0))); // mud splashed up its foot
    // Eyelets: brass, in a patch, with a hole through each.
    vec2 c = vec2(0.4529, 0.4557); vec2 m = rim.x < rim.y ? vec2(rim.x - 0.018, (fract((q.y - 0.018) / c.y + 0.5) - 0.5) * c.y) : vec2((fract(q.x / c.x + 0.5) - 0.5) * c.x, rim.y - 0.018);
    float d = length(m); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.33, 0.16), clamp((0.0125 - d) / pe + 0.5, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), clamp((0.0062 - d) / pe + 0.5, 0.0, 1.0));
    // Snow slides off a tarp and stays where it can: in drifts, thicker toward the foot, and never on the underside. Rime grows on both, more of it outside.
    if (uSnow > 0.25 && gl_FrontFacing) { float n = vnoise(q * vec2(3.1, 1.7) + 4.0) * 0.62 + vnoise(q * vec2(9.0, 5.0)) * 0.24 + vnoise(q * 31.0) * 0.08, lie = smoothstep(0.44, 0.60, n + 0.34 * vCloth.z * vCloth.z) * smoothstep(0.1, 0.45, normalize(vWN).y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (1.0 - 0.12 * uThaw), max(lie * 0.96, 0.10) * smoothstep(0.25, 0.75, uSnow)); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (gl_FrontFacing ? 0.55 : 0.3));
  }`,
  bump: `if (uSheen > 0.5) { float aw = distance(vWP, uEye); if (aw < 16.0) { vec2 q = vCloth.xy * TARP, f = foldAt(q); vec2 rim = min(q, TARP - q); float e = min(rim.x, rim.y), h = (f.x + f.y) * 0.0045 + 0.0012 * smoothstep(0.036, 0.032, e) + 0.0010 * smoothstep(0.015, 0.012, abs(q.x - TARP.x * 0.5));
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * R1 + dFdy(h) * R2) * (1.0 - smoothstep(8.0, 16.0, aw))); } }
    `,
};
