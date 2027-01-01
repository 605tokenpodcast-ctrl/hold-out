// Other ways of saying the same, one at a time and all at once: what each costs Direct3D's compiler.
const must = (t, a, b) => { const q = t.replace(a, typeof b === 'string' ? () => b : b); if (q === t) globalThis.__missed = (globalThis.__missed ?? 0) + 1; return q; };
export default (body) => {
  const N = {};
  N.occ2 = (t) => body(t, 'void occluded(vec3 at) {', `
    if (uOccK > 0.0) {
      vec4 c = uOccWas * vec4(at, 1.0); vec2 q = c.xy / c.w * 0.5 + 0.5, mid = abs(q - 0.5);
      if (c.w > 0.0 && max(mid.x, mid.y) <= 0.5) {
        vec2 p = q * uOccPx - 0.5, f = fract(p), h = 1.0 - f; ivec2 most = ivec2(uOccPx) - 1, i = ivec2(floor(p)), lo = clamp(i, ivec2(0), most), hi = clamp(i + 1, ivec2(0), most); int up = most.y + 1;
        vec4 t0 = texelFetch(uOcc, lo, 0), t1 = texelFetch(uOcc, ivec2(hi.x, lo.y), 0), t2 = texelFetch(uOcc, ivec2(lo.x, hi.y), 0), t3 = texelFetch(uOcc, hi, 0);
        vec4 off = (vec4(t0.z, t1.z, t2.z, t3.z) - c.w) / (0.02 * c.w + 0.05), w = (vec4(h.x, f.x, h.x, f.x) * vec4(h.y, h.y, f.y, f.y) + 0.01) * exp(-off * off);
        vec3 s = t0.xyw * w.x + t1.xyw * w.y + t2.xyw * w.z + t3.xyw * w.w; lo.y += up; hi.y += up;
        vec4 b = texelFetch(uOcc, lo, 0) * w.x + texelFetch(uOcc, ivec2(hi.x, lo.y), 0) * w.y + texelFetch(uOcc, ivec2(lo.x, hi.y), 0) * w.z + texelFetch(uOcc, hi, 0) * w.w;
        float sum = dot(w, vec4(1.0)), sure = smoothstep(0.0, 0.08, sum) * uOccK, all1 = 1.0 / max(sum, 1e-5); gOcc = mix(vec2(1.0), s.xy * all1, sure); gBack = b.rgb * all1 * sure * uOccBack; gSun = vec2(s.z * all1, b.w * all1 * sure);
      }
    }`);
  const R = [0, 1, 2, 3, 4].map((i) => { const r = Math.sqrt((i + 0.5) / 5), a = i * 2.399963229728653; return [r * Math.cos(a), r * Math.sin(a)]; });
  N.sun2 = (t) => must(t, /float phi = interleavedGradientNoise\(gl_FragCoord\.xy\) \* PI2; float r = (uSunK\.x > 0\.5 \? [\d.]+ : wide); lit = \([^;]*\) \* 0\.2;/, (_, r) => `float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2, r = ${r}; vec2 k = vec2(cos(phi), sin(phi)) * r, j = vec2(-k.y, k.x); s.z += bias; lit = (${R.map(([x, y]) => `textureLod(map, vec3(s.xy + k * ${x.toFixed(7)} + j * ${y.toFixed(7)}, s.z), 0.0)`).join(' + ')}) * 0.2;`);
  N.sun3 = (t) => must(must(N.sun2(t), 'if (gSun.y >= 1.0) return gSun.x * open;', ''), 'if (out1 < 1.0) { float phi', 'if (out1 < 1.0 && gSun.y < 1.0) { float phi');
  N.mistA = (t) => must(t, /if \(run > 0\.0\) \{/, '{');
  N.mistB = (t) => must(t, 'float run = uMist > 0.0 ? distance(vWP, uEye) - 3.0 : 0.0;', 'float run = distance(vWP, uEye) - 3.0;');
  N.mistC = (t) => must(t, 'float run = uMist > 0.0 ? distance(vWP, uEye) - 3.0 : 0.0;\n        if (run > 0.0) {', 'if (uMist > 0.0) { float run = max(distance(vWP, uEye) - 3.0, 0.0);');
  N.mistD = (t) => must(t, '- log(1.0 + exp(min((high - z) / 0.36, 60.0)))', '');
  N.haze = (t) => must(t, 'uStorm.x > 0.0 ? fogColor * heavy(normalize(vWP - uEye)) : fogColor', 'fogColor');
  N.hazeK = (t) => must(t, 'uGlowK > 0.0 ? pow(max(dot(normalize(vWP - uEye), uSunD), 0.0), 5.0) * uGlowK : 0.0', '0.0');
  N.tone2 = (t) => { const i = t.indexOf('if ( dim > 0.0 ) {'), j = t.indexOf('color = pow( max( mat3', i); if (i < 0 || j < 0) { must(t, 'nope', ''); return t; } const kc = /mix\( ([\d.]+), ([\d.]+), dim0 \)/.exec(t.slice(i, j)); return `${t.slice(0, i)}dim *= ( 1.0 - smoothstep( 0.22, 0.60, bright ) ) * ( 1.0 - 0.75 * fire ); color = mix( mix( vec3( bright ), color, mix( ${kc[1]}, ${kc[2]}, soft ) ), dot( color, vec3( 0.06, 0.60, 0.34 ) ) * vec3( 0.86, 0.98, 1.16 ), dim * 0.72 );\n  ${t.slice(j)}`; };
  N.shade2 = (t) => { if (!t.includes('directLight.color *= shadeHere(')) return t; const c = 'vSpotLightCoord[ 0 ]';
    t = must(t, /IncidentLight directLight;/, `IncidentLight directLight; float gShade = 1.0;\n#if defined( USE_SHADOWMAP ) && 1 > 0\nif ( receiveShadow && spotLightShadows[ 0 ].shadowIntensity > 0.0 && dot( geometryNormal, ( ${c}.w < 2.5 ? pointLights[ 0 ].position : spotLights[ 0 ].position ) - geometryPosition ) > 0.0 ) gShade = shadeHere( ${c} );\n#endif`);
    t = must(t, /if \( receiveShadow && directLight\.visible && spotLightShadows\[ 0 \]\.shadowIntensity > 0\.0 && vSpotLightCoord\[ 0 \]\.w < 2\.5 && TOWARDS \) directLight\.color \*= shadeHere\( vSpotLightCoord\[ 0 \] \);/, `if ( ${c}.w < 2.5 ) directLight.color *= gShade;`);
    return must(t, /if \( receiveShadow && directLight\.visible && spotLightShadows\[ 0 \]\.shadowIntensity > 0\.0 && vSpotLightCoord\[ 0 \]\.w > 2\.5 && TOWARDS \) directLight\.color \*= shadeHere\( vSpotLightCoord\[ 0 \] \);/, `if ( ${c}.w > 2.5 ) directLight.color *= gShade;`); };
  const B = { occ: (t) => body(t, 'void occluded(vec3 at) {', ''), mist: (t) => body(t, 'if (run > 0.0) {', ''), sun: (t) => body(t, 'float sunnyHere(highp sampler2DShadow map, vec4 c, float bias, float wide) {', 'return 1.0;'), tone: (t) => body(t, 'vec3 AgXToneMapping( vec3 color ) {', 'return color;'), air: (t) => body(t, 'vec3 aired(vec3 c, vec3 at, vec3 eye) {', 'return c;') };
  const MI = 'if (run > 0.0) {', OC = 'void occluded(vec3 at) {', TO = 'vec3 AgXToneMapping( vec3 color ) {', E0 = 'float much = 0.0, pale = 1.05;', E1 = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uAir * pale, uGlow, hazeK * 0.7), 1.0 - exp(-uMist * max(much, 0.0)));', EA = 'float a = exp(-max(uEye.y, 0.0) * 0.42), b = exp(-max(vWP.y, 0.0) * 0.42), up = 0.42 * (vWP.y - uEye.y);';
  const occ = (mid) => `if (uOccK <= 0.0) return; vec4 c = uOccWas * vec4(at, 1.0); vec2 q = c.xy / c.w * 0.5 + 0.5; vec4 s, b; float z; vec2 p = q * uOccPx - 0.5, f = fract(p), h = 1.0 - f; ivec2 most = ivec2(uOccPx) - 1, i = ivec2(floor(p)), lo = clamp(i, ivec2(0), most), hi = clamp(i + 1, ivec2(0), most); ${mid} float sure = smoothstep(0.0, 0.08, z) * uOccK, all1 = 1.0 / max(z, 1e-5); gOcc = mix(vec2(1.0), s.xy * all1, sure); gBack = b.rgb * all1 * sure * uOccBack; gSun = vec2(s.w * all1, b.w * all1 * sure);`;
  const M = {
    me1: (t) => body(t, MI, `${E0} ${EA} much = run * (abs(up) < 0.02 ? a : (a - b) / up) * 0.72; ${E1}`),
    me2: (t) => body(t, MI, `${E0} ${EA} much = run * a * 0.72; ${E1}`),
    me3: (t) => body(t, MI, `${E0} ${EA} much = run * (a + b) * 0.36; ${E1}`),
    me4: (t) => body(t, MI, `${E0} much = run; ${E1}`),
    me5: (t) => body(t, MI, `${E0} if (uSheen > 0.5) much = run * 0.5; else much = run; ${E1}`),
    me6: (t) => body(t, MI, `${E0} ${EA} much = run * (a - b) / (up + 0.001) * 0.72; ${E1}`),
    me7: (t) => body(t, MI, `${E0} ${EA} much = run * a * (1.0 - exp(-up)) / up * 0.72; ${E1}`),
    oc1: (t) => body(t, OC, occ('s = texelFetch(uOcc, lo, 0); b = s.zyxw; z = s.z;')),
    oc2: (t) => body(t, OC, occ('s = texelFetch(uOcc, lo, 0); b = texelFetch(uOcc, hi, 0); z = s.z;')),
    oc3: (t) => body(t, OC, occ('s = texelFetch(uOcc, lo, 0) * f.x + texelFetch(uOcc, hi, 0) * f.y + texelFetch(uOcc, ivec2(lo.x, hi.y), 0) * h.x + texelFetch(uOcc, ivec2(hi.x, lo.y), 0) * h.y; b = s.zyxw; z = s.z;')),
    oc4: (t) => body(t, OC, occ('s = textureLod(uOcc, q, 0.0); b = textureLod(uOcc, q.yx, 0.0); z = s.z;')),
    oc5: (t) => body(t, OC, 'vec4 s = textureLod(uOcc, at.xy, 0.0); gOcc = s.xy; gBack = s.xyz; gSun = s.zw;'),
    oc6: (t) => body(t, OC, 'gOcc = at.xy; gBack = at.xyz; gSun = at.zy;'),
    oc7: (t) => body(t, OC, 'vec4 s = textureLod(uOcc, at.xy, 0.0); gOcc = s.xy;'),
    to1: (t) => must(t, /color = agxDefaultContrastApprox\([^;]*;/, ''), to2: (t) => must(t, /color = pow\( max\( mat3[^;]*;/, ''), to3: (t) => must(t, /return clamp\( mat3[^;]*;/, 'return color;'),
    to4: (t) => body(t, TO, 'return pow(color * toneMappingExposure, vec3(0.7));'), to5: (t) => { const i = t.indexOf(TO), j = t.indexOf('float dim = floor', i), k = t.indexOf('color = pow( max( mat3', i); return `${t.slice(0, j)}${t.slice(k)}`; },
    su1: (t) => must(t, / \+ textureLod\(map, vec3\(s\.xy \+ vogelDiskSample\(1, 5, phi\)[^;]*;/, ') * 0.2;'),
    su2: (t) => body(body(t, 'if (out1 > 0.0 && uSunK.y > 0.0) {', ''), 'if (out1 < 1.0) {', ''), su3: (t) => must(t, 'if (gSun.y >= 1.0) return gSun.x * open;', ''), su4: (t) => must(su3(t), 'return mix(lit, gSun.x, gSun.y) * open;', 'return lit * open;'),
    su5: (t) => body(t, 'float sunnyHere(highp sampler2DShadow map, vec4 c, float bias, float wide) {', 'return textureLod(map, c.xyz, 0.0);'), su6: (t) => body(t, 'float sunnyHere(highp sampler2DShadow map, vec4 c, float bias, float wide) {', 'return gSun.x;'),
  }; const su3 = M.su3;
  return M;
};
