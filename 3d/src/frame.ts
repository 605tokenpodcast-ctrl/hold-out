/**
 * The picture before it goes to the screen, kept with how far off everything in it is. From that comes what a sun, a sky and a fire alone don't give:
 * the shade in every crease and corner, under every tuft and stone and between the logs, where less of the open sky (or of the room) gets in; and the small
 * shadow right where a thing touches what it stands on, finer than the sun's own shadow picture can draw.
 *
 * It's found from the picture just drawn and used in the next: each material looks up where its own spot was a picture ago (`OCC`), and takes the shade from the
 * light it's true of, the sky's for the one and the sun's for the other, so what lies in the open sun isn't greyed. A spot that wasn't in sight then has none for one picture.
 *
 * The shade: "Screen Space Indirect Lighting with Visibility Bitmask" (Therrien, Levesque, Gilet 2023). Round each spot the half circle over it is split in 32, and what
 * stands before it covers as many of those as it's thick: a blade of grass hides a sliver of the sky and not all that's behind it, as older ways have it.
 * And what covers them sends its own light on: sunlit snow lights the logs over it, a fire's bright ground the legs beside it, red leaves the stone they lie on.
 */
import * as THREE from 'three';
import { MOVERS, U } from './kit';
import { FELT, SUN } from './sunshade';

/** For the materials (kit.ts): the last picture's shade, how much of it counts, and how that picture was looked at. */
export const O = {
  occ: { value: null as THREE.Texture | null }, k: { value: 0 }, was: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2(1, 1) }, back: { value: 0 },
  airK: { value: 0 }, tint: { value: new THREE.Vector3() },
};
/** How far off the light in the air is added up to, metres (a quarter, a half, three quarters and all of the steps along the way, squared). */
const AIR = 85, AWAY = [1 / 16, 1 / 4, 9 / 16, 1].map((x) => (AIR * x).toFixed(2));
/** For any fragment shader: `aired`. */
export const AIRED = `
  uniform sampler2D uOcc; uniform mat4 uOccWas; uniform vec2 uOccPx; uniform float uAirK; uniform vec3 uAirTint;
  // The sun in the air (\`beams\`, below): so much of it as lies between the eye and this spot, laid over what's there. \`c\`: its colour on the screen.
  vec3 aired(vec3 c, vec3 at, vec3 eye) {
    if (uAirK <= 0.0) return c; vec4 p = uOccWas * vec4(at, 1.0); if (p.w <= 0.0) return c;
    vec2 q = clamp(p.xy / p.w * 0.5 + 0.5, 0.75 / uOccPx, 1.0 - 0.75 / uOccPx); vec4 t = texture2D(uOcc, vec2(q.x, (q.y + 2.0) / 3.0)); float d = distance(at, eye);
    float much = d < ${AWAY[0]} ? t.x * d / ${AWAY[0]} : d < ${AWAY[1]} ? mix(t.x, t.y, (d - ${AWAY[0]}) / (${AWAY[1]} - ${AWAY[0]})) : d < ${AWAY[2]} ? mix(t.y, t.z, (d - ${AWAY[1]}) / (${AWAY[2]} - ${AWAY[1]})) : mix(t.z, t.w, min((d - ${AWAY[2]}) / (${AWAY[3]} - ${AWAY[2]}), 1.0));
    return c + (1.0 - min(c, 1.0)) * uAirTint * min(much * uAirK, 0.75);
  }`;
/** For a fragment shader that has `vWP`: `gOcc`, how much of the sky (x) reaches this spot and of the sun past what it touches (y), `gSun`, how much of the sun gets by what's further off (x) and how far to go by that (y), and `gBack`, the light thrown on it by what's near. `aired` lays the sun in the air over a colour. (All of them are in one picture, one over the other: the ground has no room for more.) */
export const OCC = `${AIRED}
  uniform float uOccK, uOccBack; vec2 gOcc = vec2(1.0), gSun = vec2(1.0, 0.0); vec3 gBack = vec3(0.0);
  void occluded(vec3 at) {
    if (uOccK <= 0.0) return;
    vec4 c = uOccWas * vec4(at, 1.0); vec2 q = c.xy / c.w * 0.5 + 0.5; if (c.w <= 0.0 || any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) return;
    // Of the four spots round it only those as far off as this one: a trunk's shade doesn't bleed on to the wood behind it.
    vec2 p = q * uOccPx - 0.5, f = fract(p); ivec2 i = ivec2(floor(p)), most = ivec2(uOccPx) - 1; vec4 s = vec4(0.0), b = vec4(0.0);
    for (int n = 0; n < 4; n++) {
      ivec2 o = ivec2(n & 1, n >> 1), g = clamp(i + o, ivec2(0), most); vec4 t = texelFetch(uOcc, g, 0);
      float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.01, off = abs(t.z - c.w) / (0.02 * c.w + 0.05); w *= exp(-off * off); s += vec4(t.xy, 1.0, t.w) * w; b += texelFetch(uOcc, g + ivec2(0, most.y + 1), 0) * w;
    }
    float sure = smoothstep(0.0, 0.08, s.z) * uOccK, all = 1.0 / max(s.z, 1e-5); gOcc = mix(vec2(1.0), s.xy * all, sure); gBack = b.rgb * all * sure * uOccBack; gSun = vec2(s.w * all, b.w * all * sure);
  }
  // Light that comes off a pale thing's own hollows lights them again: snow and birch bark keep bright creases, dark earth doesn't (Jimenez and others 2016).
  vec3 creased(vec3 c) { float x = gOcc.x; return max(vec3(x), ((x * (2.0404 * c - 0.3324) + (-4.7951 * c + 0.6417)) * x + (2.7552 * c + 0.6903)) * x); }`;

/** How much of the light thrown back counts: some of it's in the sky light's own underside already. */
const THROWN = 0.9;
/** From how bright a thing is shown (`BRIGHT`) back to how much light it sends, about: so much of so high a power (tests/frame.check.ts holds it against tone.ts). */
export const BACK = [0.61, 0.78];
/** How bright something shown is, reckoned past where the screen gives out: white is some twelve times a middling grey, and not three. */
export const BRIGHT = 'vec3 bright(vec3 c) { c *= c; return c / (1.04 - min(max(c.r, max(c.g, c.b)), 0.96)); }';
const FLAT = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** (`two`: it draws two pictures at once, `o1` the other. None of what they look up has smaller copies, and it's said so: else in a loop it isn't sure which would be meant.) */
const pass = (uniforms: Record<string, THREE.IUniform>, body: string, two = false, fragmentShader = `#define look(s, p) textureLod(s, p, 0.0)\n${body.replace(/\btexture(2D)?\(/g, 'look(')}`) => new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, ...(two ? { glslVersion: THREE.GLSL3, fragmentShader: `layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;\n${fragmentShader.replace(/gl_FragColor/g, 'o0')}` } : { fragmentShader }), depthTest: false, depthWrite: false, toneMapped: false });
/** From the depth picture to a place before the eye. */
const PLACE = `
  uniform highp sampler2D deep; uniform vec4 lens; uniform vec2 depths; varying vec2 at;
  float far(vec2 q) { return depths.x / (texture2D(deep, q).r * 2.0 - 1.0 + depths.y); }
  vec3 spot(vec2 q, float z) { return vec3((q * 2.0 - 1.0 + lens.zw) / lens.xy * z, -z); }
  vec3 spot(vec2 q) { return spot(q, far(q)); }`;

/** The sun in the air: how much of it, its colour on the screen, how much more lies low down, the sun's shadow picture, the way into it and how much is let off there, and whether the far one's there too. */
export interface Air { k: number; tint: THREE.Vector3; low: number; map: THREE.Texture | null; way: THREE.Matrix4; bias: number; wide: boolean }

/** The k-th number of an even scatter between 0 and 1, by the digits of k turned round. */
export function radical(k: number, base: number) { let f = 1, s = 0; for (; k > 0; k = Math.floor(k / base)) { f /= base; s += f * (k % base); } return s; }

/**
 * How much of the pictures before is kept where the view stands still and where it goes by, and how much crispness is given back for it (it goes along in the kept picture's fourth number).
 * Grass sways before you though the view stands still, and where it was isn't known: close by, where a blade is many dots wide and hardly glitters, little is kept (SWAYS: that share of it).
 * Each step a picture is moved by a part of a dot, and is softer for it: kept for long on the way, fallen leaves are mush. Measured walking: this leaves a third less glitter than none, and
 * things are as crisp as when you stand.
 */
const SWAYS = 0.55, STANDS = { keep: 0.9, crisp: 0.4 }, GOES = { keep: 0.65, crisp: 0.8 };
/** How many moving things are followed, the nearest first, and how far off at the most, metres: farther off a step is less than a dot. */
const MOST = 8, FAR = 45;
export class Frame {
  private rt: THREE.WebGLRenderTarget; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private b2: THREE.WebGLRenderTarget; private c: THREE.WebGLRenderTarget; private d: THREE.WebGLRenderTarget; private e: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private turn = 0; private fresh = true; private sunny = false;
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  private size = new THREE.Vector2(); private seen = new THREE.Matrix4(); private now = new THREE.Matrix4(); private v = new THREE.Vector3();
  private u = { deep: { value: null as THREE.Texture | null }, lens: { value: new THREE.Vector4() }, depths: { value: new THREE.Vector2() } };
  private find = pass({ ...this.u, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3() }, turn: { value: 0 }, reach: { value: 1 }, bright: { value: null }, map: { value: null }, way: { value: new THREE.Matrix4() }, back: { value: new THREE.Matrix4() }, bias: { value: 0 }, sunD: { value: new THREE.Vector3() }, sunNear: SUN.near, sunFar: SUN.far, sunWay: SUN.way, sunWas: SUN.was, sunR: SUN.right, sunU: SUN.up, sunK: SUN.k, soft: { value: 0 } }, `${PLACE} ${FELT}
    uniform mat4 back; uniform float soft;
    uniform sampler2D bright; uniform vec2 px; uniform vec3 sun; uniform float turn, reach;
    uint bits(uint b) { b = b - ((b >> 1) & 0x55555555u); b = (b & 0x33333333u) + ((b >> 2) & 0x33333333u); return (((b + (b >> 4)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24; }
    uint part(vec2 h) { uint from = uint(h.x * 31.99), n = uint(max(ceil((h.y - h.x) * 32.0 - 0.3), 0.0)); return n == 0u ? 0u : (n >= 32u ? 0xFFFFFFFFu : (1u << n) - 1u) << from; }
    void main() {
      float z = far(at); o1 = vec4(0.0); if (z > 400.0) { gl_FragColor = vec4(1.0, 1.0, 1000.0, 1.0); return; }
      vec3 P = spot(at, z), to = normalize(-P);
      // Which way the face looks: by the nearer of its neighbours each way, so an edge doesn't bend it.
      vec3 l = P - spot(at - vec2(px.x, 0.0)), r = spot(at + vec2(px.x, 0.0)) - P, d = P - spot(at - vec2(0.0, px.y)), u = spot(at + vec2(0.0, px.y)) - P;
      vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float n1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(0.06711056, 0.00583715)))), n2 = fract(n1 * 7.31 + turn * 0.618034);
      // As far as it looks: a stride near by, further where that would be too small to see. In the picture never more than a seventh of its height.
      // (Light is thrown on from further than shade is.)
      float R = reach * (0.8 + 0.045 * z), wide = R * 2.6, most = min(wide * lens.y / z * 0.5, 0.26), lit = 0.0; vec3 thrown = vec3(0.0);
      for (int k = 0; k < SLICES; k++) {
        float a = (float(k) + n1) * 3.14159265 / float(SLICES); vec2 way = vec2(cos(a), sin(a)); vec3 W = vec3(way, 0.0), ax = normalize(cross(W, to)), T = cross(to, ax), Np = N - ax * dot(N, ax); // (T: as W goes, square to the eye)
        float len = length(Np), g = sign(dot(Np, T)) * acos(clamp(dot(Np, to) / max(len, 1e-4), -1.0, 1.0)); uint full = 0u, met = 0u;
        for (int side = 0; side < 2; side++) for (int j = 0; j < STEPS; j++) {
          float s = side == 0 ? 1.0 : -1.0, e = (float(j) + n2) / float(STEPS); e = e * e * most + px.y * 1.5; vec2 q = at + way * s * e * vec2(px.x / px.y, 1.0); if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) break;
          vec3 D = spot(q) - P; float far2 = length(D); if (far2 > wide) continue;
          vec3 B = D - to * (0.12 + 0.012 * z); // its back: as thick as a bough or a stone
          vec2 h = acos(clamp(vec2(dot(D / far2, to), dot(normalize(B), to)), -1.0, 1.0)) * s; h = clamp((h - g + 1.5707963) / 3.14159265, 0.0, 1.0); if (s < 0.0) h = h.yx;
          uint own = part(h), more = own & ~met; if (more != 0u) { met |= own; thrown += min(texture2D(bright, q).rgb, 9.0) * float(bits(more)) * smoothstep(wide, wide * 0.5, far2) * 1.6 * max(dot(D / far2, N) - 0.07, 0.0); } // (what's level with the face lights it least, and flat ground not itself)
          h.y = mix(h.x, h.y, smoothstep(R * 1.6, R * 0.5, far2)); full |= part(h);
        }
        lit += 1.0 - float(bits(full)) / 32.0;
      }
      lit /= float(SLICES);
      // Toward the sun, a hand's breadth or two: anything just before the way there throws its shadow here.
      float open = 1.0; if (sun.z > -2.0 && dot(N, sun) > 0.0) {
        float L = 0.22 + 0.02 * z, thick = 0.07 + 0.012 * z;
        for (int j = 0; j < TOUCH; j++) {
          vec3 S = P + N * (0.004 + 0.0016 * z) + sun * L * (float(j) + 0.3 + 0.7 * n2) / float(TOUCH); vec2 q = (S.xy * lens.xy / -S.z - lens.zw) * 0.5 + 0.5; if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) break;
          float gap = -S.z - far(q); if (gap > 0.002 + 0.0012 * z && gap < thick) { open = smoothstep(0.55, 1.0, float(j) / float(TOUCH)); break; }
        }
      }
      vec2 by = soft > 0.5 ? felt((back * vec4(P, 1.0)).xyz, normalize(mat3(back) * N), n1) : vec2(1.0, 0.0);
      gl_FragColor = vec4(lit, open, z, by.x); thrown = pow(thrown / (32.0 * float(SLICES)), vec3(${BACK[1]})) * ${BACK[0]}; o1 = vec4(mix(vec3(dot(thrown, vec3(0.2126, 0.7152, 0.0722))), thrown, 0.8), by.y); // (from how bright it's shown back to how much light that is)
    }`, true);
  /** Laid over what was found for the pictures before, where those still hold. */
  private keep = pass({ found: { value: null }, old: { value: null }, found1: { value: null }, old1: { value: null }, was: { value: new THREE.Matrix4() }, back: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, lens: this.u.lens, fresh: { value: 1 } }, `
    uniform sampler2D found, old, found1, old1; uniform mat4 was, back; uniform vec2 px; uniform vec4 lens; uniform float fresh; varying vec2 at;
    void main() {
      vec4 c = texture2D(found, at); o1 = vec4(0.0); if (c.z > 900.0) { gl_FragColor = c; return; }
      vec3 lo = c.xyw, hi = lo, mid = vec3(0.0); vec4 bk = vec4(0.0), top = bk; float n = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 t = texture2D(found, at + vec2(i, j) * px); lo = min(lo, t.xyw); hi = max(hi, t.xyw); float w = exp(-abs(t.z - c.z) / (0.02 * c.z + 0.02)); mid += t.xyw * w; n += w; vec4 e = texture2D(found1, at + vec2(i, j) * px); bk += e * w; top = max(top, e); }
      mid /= n; bk /= n; vec4 p = was * back * vec4((at * 2.0 - 1.0 + lens.zw) / lens.xy * c.z, -c.z, 1.0); vec2 q = p.xy / p.w * 0.5 + 0.5; float hold = 0.0; vec4 o = vec4(0.0);
      if (fresh < 0.5 && p.w > 0.0 && all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) { o = texture2D(old, q); hold = 1.0 - smoothstep(0.02, 0.06, abs(o.z - p.w) / p.w); }
      vec3 m = mix(mid, clamp(o.xyw, lo, hi), hold * 0.9); gl_FragColor = vec4(m.xy, c.z, m.z); o1 = mix(bk, min(texture2D(old1, q), top * 1.5 + 0.01), hold * 0.92);
    }`, true);
  /** And smoothed, over what's as far off: the shade in the lowest third, the light thrown back in the next, and over them the sun in the air. */
  private even = pass({ from: { value: null }, from1: { value: null }, air: { value: null }, px: { value: new THREE.Vector2() } }, `
    uniform sampler2D from, from1, air; uniform vec2 px; varying vec2 at;
    void main() {
      float third = floor(at.y * 3.0); vec2 q = vec2(at.x, at.y * 3.0 - third); bool up = third > 0.5;
      if (third > 1.5) { vec4 a = vec4(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) a += texture2D(air, q + vec2(i, j) * px * 1.2) * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = a / 16.0; return; }
      vec4 c = texture2D(from, q); vec4 s = up ? texture2D(from1, q) : c; float n = 1.0, step = up ? 0.75 : 0.33;
      for (int k = 0; k < 8; k++) { float a = float(k) * 2.399963, r = 0.9 + step * float(k); vec2 o = q + vec2(cos(a), sin(a)) * r * px; vec4 t = texture2D(from, o); float w = exp(-abs(t.z - c.z) / (0.012 * c.z + 0.015)) * exp(-r * r * (up ? 0.03 : 0.12)); s += (up ? texture2D(from1, o) : t) * w; n += w; }
      s /= n; if (!up) s.z = c.z; gl_FragColor = s;
    }`);
  /**
   * The sun in the air: how much of the way from the eye lies in the light. Damp air throws it on, most of it onward, so it's strongest looking toward the sun, and the trees' shadows
   * stand in it as dark shafts between bright ones. Looked for at a few places along the way, other ones each picture, and evened out over the next. It's kept for four distances, and each
   * material takes what lies before it (`aired`): so the edge of a trunk, and a tree half faded away before your eyes, have what's before and what's behind each in its share.
   */
  private beams = pass({ lens: this.u.lens, sun: { value: new THREE.Vector3() }, map: { value: null }, way: { value: new THREE.Matrix4() }, far2: SUN.far, wide: SUN.way, both: { value: 0 }, back: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() }, old: { value: null }, turn: { value: 0 }, fresh: { value: 1 }, low: { value: 0 }, eye: { value: new THREE.Vector3() } }, `
    uniform highp sampler2DShadow map, far2; uniform mat4 way, wide, back, was; uniform vec3 sun, eye; uniform vec4 lens; uniform sampler2D old; uniform float turn, fresh, low, both; varying vec2 at;
    void main() {
      vec3 D = normalize((back * vec4((at * 2.0 - 1.0 + lens.zw) / lens.xy, -1.0, 0.0)).xyz); vec4 got = vec4(0.0); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(0.06711056, 0.00583715)))), sum = 0.0, before = 0.0;
      for (int i = 0; i < 20; i++) {
        float e = (float(i) + n) / 20.0, next = float(i + 1) / 20.0; next *= next * ${AIR}.0; vec3 X = eye + D * (${AIR}.0 * e * e + 0.2);
        vec3 q = (way * vec4(X, 1.0)).xyz; vec2 a = abs(q.xy * 2.0 - 1.0); float lit = 1.0;
        if (max(a.x, a.y) < 0.98 && q.z < 1.0) lit = texture(map, q); else if (both > 0.5) { q = (wide * vec4(X, 1.0)).xyz; a = abs(q.xy * 2.0 - 1.0); if (max(a.x, a.y) < 1.0) lit = texture(far2, q); }
        // Thickest near the ground and over the water, where the damp lies.
        sum += lit * (next - before) * (0.35 + low * exp(-max(X.y, 0.0) * 0.16)); before = next; if (i == 4) got.x = sum; else if (i == 9) got.y = sum; else if (i == 14) got.z = sum;
      }
      got.w = sum; float to = max(dot(D, sun), 0.0); got *= (0.05 + 0.25 * to * to + 0.9 * pow(to, 9.0)) * 0.02;
      vec4 p = was * vec4(eye + D * 20.0, 1.0); vec2 q = p.xy / p.w * 0.5 + 0.5;
      gl_FragColor = fresh < 0.5 && p.w > 0.0 && all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0))) ? mix(got, texture2D(old, q), 0.88) : got;
    }`);
  /** What an eye or a lens does with something bright: some of its light is spread wide over what's round it. Reckoned from how bright things were before the screen's own limits. */
  private down = pass({ from: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D from; uniform vec2 px; uniform float first; varying vec2 at; ${BRIGHT}
    vec3 one(vec2 o) { vec3 c = texture2D(from, at + o * px).rgb; return first > 0.5 ? bright(c) : c; }
    void main() { gl_FragColor = vec4((one(vec2(-1.0)) + one(vec2(1.0, -1.0)) + one(vec2(-1.0, 1.0)) + one(vec2(1.0)) + 2.0 * (one(vec2(-2.0, 0.0)) + one(vec2(2.0, 0.0)) + one(vec2(0.0, -2.0)) + one(vec2(0.0, 2.0))) + 4.0 * one(vec2(0.0))) / 16.0, 1.0); }`);
  private rise = pass({ from: { value: null }, own: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D from, own; uniform vec2 px; varying vec2 at;
    void main() { vec3 c = vec3(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c += texture2D(from, at + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = vec4(mix(texture2D(own, at).rgb, c / 16.0, 0.62), 1.0); }`);
  /**
   * Leaves, needles and grass are finer than the screen's dots, so what a dot shows of them is luck, and it glitters as you walk. So each picture is taken a part of a dot to one side of the
   * last, and laid over what the ones before showed of the same place: where that still holds, which is where it isn't further from what's round it now than that differs itself.
   * Close to something that moves (kit.ts `moves`) a dot may be of that or of what's behind it, so both are looked up: where it was if it went along, and where it was if it stood.
   */
  private calm = pass({ ...this.u, from: { value: null }, old: { value: null }, back: { value: new THREE.Matrix4() }, now: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, hold: { value: 0 }, near: { value: 1 }, moved: { value: Array.from({ length: MOST }, () => new THREE.Matrix4()) }, round: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, many: { value: 0 } }, `${PLACE}
    uniform sampler2D from, old; uniform mat4 back, now, was, moved[${MOST}]; uniform vec4 round[${MOST}]; uniform vec2 px; uniform float hold, many, near;
    // The old picture between its dots, without going softer each time it's looked up (Catmull and Rom's curve, by five looks).
    vec3 older(vec2 q) {
      vec2 p = q / px, c = floor(p - 0.5) + 0.5, f = p - c, a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), d = f * (0.5 + f * (2.0 - 1.5 * f)), e = f * f * (-0.5 + 0.5 * f), m = b + d;
      vec2 l = (c - 1.0) * px, h = (c + 2.0) * px, k = (c + d / m) * px;
      vec4 s = vec4(texture2D(old, vec2(k.x, l.y)).rgb, 1.0) * m.x * a.y + vec4(texture2D(old, vec2(l.x, k.y)).rgb, 1.0) * a.x * m.y + vec4(texture2D(old, k).rgb, 1.0) * m.x * m.y + vec4(texture2D(old, vec2(h.x, k.y)).rgb, 1.0) * e.x * m.y + vec4(texture2D(old, vec2(k.x, h.y)).rgb, 1.0) * m.x * e.y;
      return max(s.rgb / s.a, 0.0);
    }
    bool inside(vec2 q) { return all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0))); }
    float past(vec3 off, vec3 wide) { vec3 k = abs(off) / wide; return max(k.r, max(k.g, k.b)); }
    void main() {
      vec4 C = texture2D(from, at); vec3 c = C.rgb; float a2 = C.a * C.a, a4 = a2 * a2, a8 = a4 * a4, keep = hold * a8 * a8; if (keep <= 0.0) { gl_FragColor = vec4(c, 0.0); return; } // (a streak of rain hides a tenth of what's behind it, and is still to be seen)
      vec3 sum = c, sq = c * c; float z = far(at); vec2 by = at;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue; vec2 q = at + vec2(i, j) * px; vec3 t = texture2D(from, q).rgb; sum += t; sq += t * t; float d = far(q); if (d < z) { z = d; by = q; } } // (an edge goes with what's nearer)
      vec4 W = back * vec4(spot(by, min(z, 2000.0)), 1.0), a = now * W, b = was * W; vec2 here = a.xy / a.w, q = at + (b.xy / b.w - here) * 0.5;
      vec3 mid = sum / 9.0, wide = sqrt(max(sq / 9.0 - mid * mid, 0.0)) * 1.25 + 0.004, o = mid; float over = 99.0, gone = length((q - at) / px); bool going = false;
      if (b.w > 0.0 && inside(q)) { o = older(q); over = past(o - mid, wide); }
      for (int i = 0; i < ${MOST}; i++) { if (float(i) >= many) break; if (distance(W.xyz, round[i].xyz) > round[i].w) continue; going = true;
        b = was * (moved[i] * W); q = at + (b.xy / b.w - here) * 0.5; if (b.w <= 0.0 || !inside(q)) continue; vec3 t = older(q); float e = past(t - mid, wide); if (e < over) { o = t; over = e; gone = length((q - at) / px); } }
      if (over > 98.0) keep = 0.0; else if (over > 1.0) { o = mid + (o - mid) / over; if (going) keep /= over * over; } // (an arm that swings fits neither: it's shown as it is now)
      float goes = smoothstep(0.05, 0.8, gone); keep *= min(mix(1.0, ${(GOES.keep / STANDS.keep).toFixed(3)}, goes), mix(near, 1.0, smoothstep(3.0, 9.0, z))); gl_FragColor = vec4(mix(c, o, keep), keep > 0.0 ? mix(${STANDS.crisp.toFixed(2)}, ${GOES.crisp.toFixed(2)}, goes) : 0.0);
    }`);
  private h: THREE.WebGLRenderTarget; private h2: THREE.WebGLRenderTarget; private plain = new THREE.Matrix4(); private plainWas = new THREE.Matrix4(); private at = 0;
  /** Whether pictures are laid over each other. */
  calmed = true;
  private small = [2, 4, 8, 16, 32].map(() => [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })));
  private lay = pass({ from: { value: null }, show: { value: 0 }, glare: { value: null }, much: { value: 0 }, crisp: { value: new THREE.Vector3() } }, `
    uniform sampler2D from, glare; uniform float show, much; uniform vec3 crisp; varying vec2 at; ${BRIGHT}
    vec3 dulled(vec3 x) { return sqrt(max(x * (1.04 / (1.0 + max(x.r, max(x.g, x.b)))), 0.0)); }
    void main() {
      vec4 c = texture2D(from, at); if (show > 0.5) { c = texture2D(from, vec2(at.x, (at.y + (show > 5.5 ? 1.0 : show > 4.5 ? 0.0 : show > 3.5 ? 1.0 : show > 2.5 ? 2.0 : 0.0)) / 3.0)); gl_FragColor = vec4(show > 6.5 ? texture2D(glare, at).aaa : show > 4.5 ? c.aaa : show > 3.5 ? sqrt(c.rgb) : show > 2.5 ? c.aaa : show > 1.5 ? c.ggg : c.rrr, 1.0); return; }
      vec3 o = c.rgb; if (crisp.z > 0.0) { // (laid over each other, pictures are a little softer than one)
        vec3 l = texture2D(from, at - vec2(crisp.x, 0.0)).rgb, r = texture2D(from, at + vec2(crisp.x, 0.0)).rgb, d = texture2D(from, at - vec2(0.0, crisp.y)).rgb, u = texture2D(from, at + vec2(0.0, crisp.y)).rgb;
        o = clamp(o + (o - (l + r + d + u) * 0.25) * crisp.z * c.a, min(o, min(min(l, r), min(d, u))), max(o, max(max(l, r), max(d, u)))); }
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      if (much > 0.0) { vec3 x = bright(o); o += dulled(mix(x, texture2D(glare, at).rgb, much)) - dulled(x); } // (as a change, so that with nothing bright about each colour stays just what it was)
      gl_FragColor = vec4(o + n / 255.0, 1.0);
    }`);
  /** For trying things out: 1 shows the shade itself, 2 the touching shadows, 3 the light in the air, 4 the light thrown back, 5 the soft shadows and 6 where they're gone by. */
  show = 0;

  constructor() {
    for (const [k, v] of Object.entries({ SLICES: 2, STEPS: 8, TOUCH: 12 })) (this.find.defines ??= {})[k] = v;
    this.rt = new THREE.WebGLRenderTarget(16, 16, { samples: 4, depthTexture: new THREE.DepthTexture(16, 16, THREE.UnsignedIntType), generateMipmaps: false });
    // Has three draw into it as it draws to the screen: same tones, same colours, same programs (as mirror.ts).
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true; this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8'; // (or three makes the picture of one kind and its samples of another, and can't put the one into the other)
    const half = (count = 1) => new THREE.WebGLRenderTarget(8, 8, { count, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = half(2); this.b = half(2); this.b2 = half(2); this.c = half(); this.d = half(); this.e = half(); this.h = half(); this.h2 = half(); this.tri.frustumCulled = false; this.scene.add(this.tri); this.u.deep.value = this.rt.depthTexture;
  }
  /** Draws the scene to the screen by way of the kept picture. `sun`: the way to the sun or moon that lights it, or null; `reach`: how far off things shade each other (1 out of doors). */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, C: THREE.PerspectiveCamera, sun: THREE.Vector3 | null, reach = 1, air: Air | null = null, glare = 0) {
    r.getDrawingBufferSize(this.size); const w = this.size.x, h = this.size.y, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); for (const t of [this.h, this.h2]) t.setSize(w, h); for (const t of [this.a, this.b, this.b2]) t.setSize(hw, hh); for (const t of [this.d, this.e]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); this.c.setSize(hw, hh * 3); this.small.forEach((p, i) => { for (const t of p) t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))); }); this.again(); }
    O.k.value = this.fresh ? 0 : 1; O.occ.value = this.c.texture; O.px.value.set(hw, hh); O.back.value = THROWN / (r.toneMappingExposure % 16);
    O.airK.value = this.fresh || !this.sunny || !air ? 0 : air.k; if (air) O.tint.value.copy(air.tint);
    const P = C.projectionMatrix.elements, [p8, p9] = [P[8], P[9]], t = performance.now(), dt = t - this.at; this.at = t;
    this.plainWas.copy(this.plain); this.plain.copy(C.projectionMatrix);
    if (this.calmed) { const k = this.turn % 8 + 1; P[8] += (radical(k, 2) - 0.5) * 2 / w; P[9] += (radical(k, 3) - 0.5) * 2 / h; C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); }
    U.turn.value = this.calmed ? this.turn : 0; r.setRenderTarget(this.rt); r.render(scene, C); O.k.value = O.airK.value = U.turn.value = 0;
    this.plain.multiply(C.matrixWorldInverse); // (only now is it sure where the eye is)
    const u = this.u; u.lens.value.set(P[0], P[5], P[8], P[9]); u.depths.value.set(P[14], P[10]);
    this.now.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
    const S = this.small, D = this.down.uniforms; let from = this.rt.texture, fw = w, fh = h;
    S.forEach(([t], i) => { D.from.value = from; D.px.value.set(1 / fw, 1 / fh); D.first.value = i ? 0 : 1; this.run(r, this.down, t); from = t.texture; fw = t.width; fh = t.height; });
    const f = this.find.uniforms; f.bright.value = S[1][0].texture; f.px.value.set(1 / hw, 1 / hh); f.reach.value = reach; f.turn.value = this.turn = (this.turn + 1) % 64;
    if (sun) (f.sun.value as THREE.Vector3).copy(this.v.copy(sun).transformDirection(C.matrixWorldInverse)); else f.sun.value.set(0, 0, -9);
    f.soft.value = sun && air?.map && SUN.k.value.x > 0.5 ? 1 : 0; if (f.soft.value) { f.map.value = air!.map; f.way.value.copy(air!.way); f.bias.value = air!.bias; f.sunD.value.copy(sun!); f.back.value.copy(C.matrixWorld); }
    this.run(r, this.find, this.a);
    const k = this.keep.uniforms; k.found.value = this.a.texture; k.old.value = this.b.texture; k.was.value.copy(this.seen); k.back.value.copy(C.matrixWorld); k.px.value.set(1 / hw, 1 / hh); k.fresh.value = this.fresh ? 1 : 0;
    k.found1.value = this.a.textures[1]; k.old1.value = this.b.textures[1]; this.run(r, this.keep, this.b2); [this.b, this.b2] = [this.b2, this.b];
    const sunny = !!air && !!sun && air.k > 0.004 && !!air.map; if (sunny) {
      const a = this.beams.uniforms; a.sun.value.copy(sun); a.map.value = air.map; a.way.value.copy(air.way); a.both.value = air.wide ? 1 : 0; a.back.value.copy(C.matrixWorld); a.was.value.copy(this.seen); a.old.value = this.e.texture; a.turn.value = this.turn; a.fresh.value = this.fresh || !this.sunny ? 1 : 0; a.low.value = air.low; a.eye.value.copy(C.position);
      this.run(r, this.beams, this.d); [this.d, this.e] = [this.e, this.d];
    }
    this.sunny = sunny; this.even.uniforms.air.value = this.e.texture;
    this.even.uniforms.from.value = this.b.texture; this.even.uniforms.from1.value = this.b.textures[1]; this.even.uniforms.px.value.set(1 / hw, 1 / hh); this.run(r, this.even, this.c);
    const l = this.lay.uniforms; l.much.value = glare; l.crisp.value.set(1 / w, 1 / h, this.calmed ? 1 : 0);
    if (glare > 0) {
      const R = this.rise.uniforms;
      for (let i = S.length - 2; i >= 0; i--) { R.from.value = from; R.px.value.set(1 / fw, 1 / fh); R.own.value = S[i][0].texture; this.run(r, this.rise, S[i][1]); from = S[i][1].texture; fw = S[i][1].width; fh = S[i][1].height; }
      l.glare.value = from;
    }
    if (this.calmed) {
      const q = this.calm.uniforms; q.from.value = this.rt.texture; q.old.value = this.h.texture; q.back.value.copy(C.matrixWorld); q.now.value.copy(this.plain); q.was.value.copy(this.plainWas); q.px.value.set(1 / w, 1 / h); q.near.value = reach < 1 ? 1 : SWAYS; q.hold.value = this.fresh ? 0 : Math.max(0.75, STANDS.keep ** Math.max(1, dt / 16.7)); // (as long by the clock on a slow machine as on a quick one)
      this.follow(scene, C); this.run(r, this.calm, this.h2); [this.h, this.h2] = [this.h2, this.h]; P[8] = p8; P[9] = p9; C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
    }
    O.was.value.copy(this.now); this.seen.copy(this.now); this.fresh = false;
    if (this.show === 7) l.glare.value = this.rt.texture;
    l.from.value = this.show ? this.c.texture : this.calmed ? this.h.texture : this.rt.texture; l.show.value = this.show; this.run(r, this.lay, null);
  }
  private count = 0; private m = new THREE.Matrix4();
  /** Finds what moves and is near, and how each has gone since the last picture. */
  private follow(scene: THREE.Scene, C: THREE.PerspectiveCamera) {
    const n = ++this.count, near: { d: number; was: THREE.Matrix4; now: THREE.Matrix4; at: THREE.Vector4 }[] = [], q = this.calm.uniforms;
    for (const k of MOVERS) {
      const o = k.of.deref(); if (!o) { MOVERS.delete(k); continue; }
      let p: THREE.Object3D | null = o; while (p && p !== scene && p.visible) p = p.parent; if (p !== scene) continue; // (it's put away, hidden or in another world)
      const M = o.matrixWorld, e = M.elements, d = Math.hypot(e[12] - C.position.x, e[13] - C.position.y, e[14] - C.position.z), r = k.r * M.getMaxScaleOnAxis();
      if (k.at === n - 1 && d < FAR + r) near.push({ d: d - r, was: k.was.clone(), now: M, at: new THREE.Vector4(e[12] + e[4] * k.up, e[13] + e[5] * k.up, e[14] + e[6] * k.up, r) });
      k.was.copy(M); k.at = n;
    }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, MOST); q.many.value = near.length;
    near.forEach((k, i) => { (q.round.value as THREE.Vector4[])[i].copy(k.at); (q.moved.value as THREE.Matrix4[])[i].multiplyMatrices(k.was, this.m.copy(k.now).invert()); });
  }
  /** Draws with what it only needs once the sun's shadows are there, for its shader. */
  ask(r: THREE.WebGLRenderer) { this.run(r, this.beams, this.d); }
  private run(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.tri.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); }
  /** Forgets the pictures before: the screen's another size, or the graphics were lost and are back. */
  again() { this.fresh = true; }
  private get pictures() { return [this.rt, this.a, this.b, this.b2, this.c, this.d, this.e, this.h, this.h2, ...this.small.flat()]; }
  /** Gives back what its pictures take up (some 15 screens' worth), while the device draws without them: they're made again with the next one drawn. */
  rest() { for (const t of this.pictures) t.dispose(); O.occ.value = null; this.again(); }
  dispose() { this.rt.depthTexture?.dispose(); for (const t of this.pictures) t.dispose(); for (const m of [this.find, this.keep, this.even, this.beams, this.down, this.rise, this.calm, this.lay]) m.dispose(); this.tri.geometry.dispose(); }
}
