/**
 * The sun's shadows as they fall out of doors. The sun is half a degree wide, so a shadow is sharp at the foot of what throws it and softer the further that is off: a blade's edge
 * on the moss under it, but only a blur from the boughs overhead. That's found with a small picture of what stands nearest the sun (`near`). Past the thirty metres that picture and
 * the engine's own reach, a second one has every tree's shadow for a hundred metres round (`far`), from the pictures they're drawn as far off. And the clouds' shadows drift over it all.
 */
import * as THREE from 'three';

/** How wide the sun looks (the shadow's soft edge for each metre to what throws it; a little more than the bare half degree, for the bright sky round it), and the furthest off a shadow's edge is felt for, metres. */
export const WIDTH = 0.013, SEEK = 0.45;
/** Half the width of the engine's own picture and how deep it is (sky.ts), and the same for the far one. */
const HALF = 30, DEEP = 149, FAR = 105, FAR_DEEP = 420;
/** The clouds' shadows: how much of the sun gets by them, for the land you walk on (r) and for the country round it (g), how much of each it takes in (m), and how far they've blown since it was drawn (m). */
export const SHADE = { pic: { value: null as THREE.Texture | null }, go: { value: new THREE.Vector2() } };
export const NEAR = 400, WIDE = 64000;
/** For the materials (kit.ts). `k`: whether the edges soften (below nought: they're looked up once and no more), how much of the far shadows there is, how dark a cloud's shadow is, and how much of the land lies in one. */
export const SUN = {
  near: { value: null as THREE.Texture | null }, far: { value: null as THREE.Texture | null }, way: { value: new THREE.Matrix4() }, k: { value: new THREE.Vector4(0, 0, 0, 0) },
  right: { value: new THREE.Vector3(1, 0, 0) }, up: { value: new THREE.Vector3(0, 1, 0) }, mid: { value: 160 }, sky: SHADE.pic, drift: SHADE.go, was: { value: new THREE.Matrix4() },
};
/** For a fragment shader with `vWP`, vnoise() and frame.ts's `gSun`: `sunnyHere`, how much of the sun gets to this spot, 0..1. `wide`: how far round it looks where edges don't soften, as three.js has it: one way for both, as this is in each of a hundred shaders and Windows takes its time over every one. (Written out and not a loop: it warns of a shadow looked up in a loop, in each of them.) */
export const SUNNY = `
  uniform vec4 uSunK; uniform vec2 uSkyGo; uniform float uSkyMid; uniform sampler2D uSkyPic;
  // (The sun of a day with clouds is already the weaker for them: between them it's as strong as it is on a clear one.)
  float cloudShade(vec2 p) { return (1.0 + 0.9 * uSunK.w * uSunK.z) * (1.0 - uSunK.z * (1.0 - textureLod(uSkyPic, (p - uSkyMid) * ${(1 / NEAR).toFixed(8)} + 0.5 + uSkyGo, 0.0).r)); }
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform highp sampler2DShadow uSunFar; uniform mat4 uSunWay;
  float sunnyHere(highp sampler2DShadow map, vec4 c, float bias, float wide) {
    float open = uSunK.z > 0.0 ? cloudShade(vWP.xz) : 1.0; if (gSun.y >= 1.0) return gSun.x * open; // its edge is a wide one: that's been felt out already
    vec3 s = c.xyz / c.w; vec2 e = abs(s.xy * 2.0 - 1.0); float out1 = s.z > 1.0 ? 1.0 : smoothstep(0.86, 0.98, max(e.x, e.y)), lit = 1.0;
    if (out1 < 1.0 && uSunK.x < 0.0) lit = textureLod(map, vec3(s.xy, s.z + bias), 0.0); // (a device short of time takes one look for five)
    else if (out1 < 1.0) { float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2; float r = uSunK.x > 0.5 ? ${(0.035 / HALF / 2).toFixed(6)} : wide; lit = (${[0, 1, 2, 3, 4].map((i) => `textureLod(map, vec3(s.xy + vogelDiskSample(${i}, 5, phi) * r, s.z + bias), 0.0)`).join(' + ')}) * 0.2; }
    if (out1 > 0.0 && uSunK.y > 0.0) {
      vec4 q = uSunWay * vec4(vWP, 1.0);
      #ifdef ALOOF
        q.z -= float(ALOOF) / ${FAR_DEEP.toFixed(1)};
      #endif
      vec2 f = abs(q.xy * 2.0 - 1.0); lit = mix(lit, mix(1.0, textureLod(uSunFar, vec3(q.xy, q.z - ${(0.4 / FAR_DEEP).toFixed(6)}), 0.0), 1.0 - smoothstep(0.85, 1.0, max(f.x, f.y))), out1);
    }
    return mix(lit, gSun.x, gSun.y) * open;
  }
  #endif`;

/**
 * For frame.ts, which has every spot in sight once and not each leaf behind another: `felt(X, n, turn)`, how much of the sun gets to a spot `X` that faces `n` (x), and how wide the shadow's edge is there, 0..1 from sharp to
 * worth using (y). A few looks a picture, other ones each time, and evened out over the pictures after: so a wide edge is smooth and not made of dots.
 */
export const FELT = `
  uniform highp sampler2DShadow map, sunFar; uniform sampler2D sunNear; uniform mat4 way, sunWay, sunWas; uniform vec3 sunR, sunU, sunD; uniform vec4 sunK; uniform float bias;
  vec2 round1(int i, float n, float phi) { float a = float(i) * 2.399963 + phi; return vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / n); }
  vec2 felt(vec3 X, vec3 n, float turn) {
    float phi = turn * 6.2831853, to = dot(n, sunD), lit = 1.0, wide1 = 0.0; if (to < -0.3) return vec2(0.0, 0.0);
    vec3 s = (way * vec4(X, 1.0)).xyz; vec2 e = abs(s.xy * 2.0 - 1.0); float out1 = s.z > 1.0 ? 1.0 : smoothstep(0.86, 0.98, max(e.x, e.y));
    if (out1 < 1.0) {
      s.z += bias; vec2 lean = clamp(-vec2(dot(n, sunR), dot(n, sunU)) / max(to, 0.12), -5.0, 5.0) * ${(2 * HALF / DEEP).toFixed(5)}; // how the ground falls away from the sun across the picture, or a wide edge would find the ground itself in the way
      float n1 = 0.0, sum = 0.0; vec3 w = (sunWas * vec4(X, 1.0)).xyz; // (by the way that picture was drawn: it's a turn older than the other)
      for (int i = 0; i < 8; i++) { vec2 o = round1(i, 8.0, phi) * ${(SEEK / HALF / 2).toFixed(5)}; float b = texture2D(sunNear, w.xy + o).r; if (b < w.z - dot(lean, o) - ${(0.12 / DEEP).toFixed(6)}) { sum += w.z - b; n1 += 1.0; } }
      if (n1 > 0.0) {
        float far1 = sum / n1 * ${(DEEP * WIDTH / 2).toFixed(4)}, r = clamp(far1, 0.035, ${SEEK.toFixed(2)}) * ${(1 / HALF / 2).toFixed(5)}; wide1 = smoothstep(0.035, 0.065, far1); lit = 0.0;
        for (int i = 0; i < 10; i++) { vec2 o = round1(i, 10.0, phi + 1.0) * r; lit += texture(map, vec3(s.xy + o, s.z - dot(lean, o))); }
        lit *= 0.1;
      }
    }
    if (out1 > 0.0 && sunK.y > 0.0) {
      vec3 q = (sunWay * vec4(X, 1.0)).xyz; vec2 f = abs(q.xy * 2.0 - 1.0); float fark = 1.0 - smoothstep(0.85, 1.0, max(f.x, f.y)), much = 0.0;
      for (int i = 0; i < 4; i++) much += texture(sunFar, vec3(q.xy + round1(i, 4.0, phi) * ${(0.16 / FAR / 2).toFixed(6)}, q.z - ${(0.4 / FAR_DEEP).toFixed(6)})); lit = mix(lit, mix(1.0, much * 0.25, fark), out1); wide1 *= 1.0 - out1;
    }
    return vec2(lit, wide1);
  }`;

/** What throws a far shadow: a kind of tree's picture, its size in metres, and where each stands. */
export interface Row { map: THREE.Texture; w: number; h: number; at: THREE.InstancedBufferAttribute; n: number }
const FLAT = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class SunShade {
  private small = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private big: THREE.WebGLRenderTarget; private cam = new THREE.OrthographicCamera(-FAR, FAR, FAR, -FAR, 1, 1 + FAR_DEEP); private flat = new THREE.Camera();
  private pick = new THREE.ShaderMaterial({ uniforms: { deep: { value: null }, px: { value: 1 / 2048 } }, vertexShader: FLAT, depthTest: false, depthWrite: false, toneMapped: false,
    fragmentShader: 'uniform highp sampler2D deep; uniform float px; varying vec2 at; void main() { float d = 1.0; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) d = min(d, textureLod(deep, at + (vec2(i, j) - 1.5) * px, 0.0).r); gl_FragColor = vec4(d, 0.0, 0.0, 1.0); }' });
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.pick);
  private sheet = new THREE.Scene(); private wood = new THREE.Scene(); private rows: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[] = [];
  private at = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private key = ''; private v = new THREE.Vector3();

  constructor() {
    const deep = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType); deep.compareFunction = THREE.LessEqualCompare; deep.minFilter = deep.magFilter = THREE.LinearFilter;
    this.big = new THREE.WebGLRenderTarget(2048, 2048, { format: THREE.RedFormat, depthTexture: deep, generateMipmaps: false }); this.tri.frustumCulled = false; this.sheet.add(this.tri);
  }
  /** After the engine's own picture is drawn: what's nearest the sun in it, small. */
  close(r: THREE.WebGLRenderer, sun: THREE.DirectionalLight) {
    const deep = sun.shadow.map?.depthTexture; if (!deep) return false;
    SUN.near.value = this.small.texture; const gl = r.getContext() as WebGL2RenderingContext, tex = (r.properties.get(deep) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!tex) return false;
    // It's kept for asking whether a spot is in shadow; here the depths themselves are wanted.
    const way = (compare: number, filter: number) => { r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, compare); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); };
    way(gl.NONE, gl.NEAREST); this.pick.uniforms.deep.value = deep; this.pick.uniforms.px.value = 1 / sun.shadow.mapSize.x;
    const was = r.getRenderTarget(); r.setRenderTarget(this.small); r.render(this.sheet, this.flat); r.setRenderTarget(was); way(gl.COMPARE_REF_TO_TEXTURE, gl.LINEAR);
    const e = sun.shadow.camera.matrixWorld.elements; SUN.right.value.set(e[0], e[1], e[2]); SUN.up.value.set(e[4], e[5], e[6]); SUN.was.value.copy(sun.shadow.matrix); return true;
  }
  /** Draws with what it only needs once the sun's shadows are there, for its shader. */
  ask(r: THREE.WebGLRenderer) { r.setRenderTarget(this.small); r.render(this.sheet, this.flat); }
  /** The far trees' shadows, drawn again when you've gone a way, the sun has, or the woods have changed (`key`). */
  wide(r: THREE.WebGLRenderer, me: THREE.Vector3, dir: THREE.Vector3, key: string, rows: () => Row[]) {
    SUN.far.value = this.big.depthTexture; if (key === this.key && this.at.distanceTo(me) < 14 && this.dir.dot(dir) > 0.99995) return;
    if (key !== this.key) {
      for (const m of this.rows) { this.wood.remove(m); m.geometry.dispose(); m.material.dispose(); }
      this.rows = rows().filter((q) => q.n).map((q) => {
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('spot', q.at); g.instanceCount = q.n;
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: q.map }, size: { value: new THREE.Vector2(q.w, q.h) }, sun: { value: this.dir } }, side: THREE.DoubleSide, toneMapped: false,
          vertexShader: 'attribute vec4 spot; uniform vec2 size; uniform vec3 sun; varying vec2 at; void main() { at = position.xy + vec2(0.5, 0.0); vec2 side = normalize(vec2(-sun.z, sun.x)); vec3 p = spot.xyz; p.xz += side * position.x * size.x * spot.w; p.y += position.y * size.y * spot.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
          fragmentShader: 'uniform sampler2D map; varying vec2 at; void main() { if (texture2D(map, at).a < 0.35) discard; gl_FragColor = vec4(1.0); }' }));
        m.frustumCulled = false; this.wood.add(m); return m;
      });
    }
    this.key = key; this.at.copy(me); this.dir.copy(dir);
    const C = this.cam; C.position.copy(me).addScaledVector(dir, FAR_DEEP / 2); C.up.set(0, 1, 0); C.lookAt(me); C.updateMatrixWorld();
    SUN.way.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse);
    const was = r.getRenderTarget(); r.setRenderTarget(this.big); r.clear(); r.render(this.wood, C); r.setRenderTarget(was);
  }
  /** The graphics were lost and are back. */
  again() { this.at.set(1e9, 0, 0); }
  /** Gives back what its pictures take up, while nobody asks for them: they're made again when somebody does. */
  rest() { this.small.dispose(); this.big.dispose(); SUN.near.value = SUN.far.value = null; this.again(); }
  dispose() { this.small.dispose(); this.big.depthTexture?.dispose(); this.big.dispose(); this.pick.dispose(); this.tri.geometry.dispose(); for (const m of this.rows) { m.geometry.dispose(); m.material.dispose(); } SUN.k.value.set(0, 0, 0, 0); }
}
