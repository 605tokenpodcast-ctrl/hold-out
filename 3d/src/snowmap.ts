/**
 * What those who leave marks in the snow (fx.ts, grooves.ts, tracks.ts) and the ground that's pushed down by them (pressed.ts) share: the
 * pictures of how far down it went, seen from straight above, and how to draw into them.
 */
import * as THREE from 'three';

/** The two pictures, one lying on the other in one texture (the ground has room for no more: see pressed.ts): how many metres across each is. The near one is for what's between you and the eye. */
export const NEAR = 10.24, FAR = 25.6;
/** How far from you it goes over into prints that lie flat (metres), and the ground's finer pieces a little further than that. */
export const EDGE = [9.4, 11.2] as const;
/** What the shaders know: the pictures and where they lie (x, z, metres across), the middle of it all (x, z) and how much it counts (0: not at all), and how deep the snow lies that isn't trodden (metres). */
export const P = {
  down: { value: null as THREE.Texture | null }, win: { value: new THREE.Vector3(0, 0, NEAR) }, winFar: { value: new THREE.Vector3(0, 0, FAR) },
  here: { value: new THREE.Vector3() }, lies: { value: 0.2 },
};
/** How high the snow is at a place (metres, under 0 where it's pushed down), evened out over so many metres. What was pushed out is kept apart from what went down, or one print's rim would fill the next. */
export const DOWN = `
  uniform sampler2DArray uDown; uniform vec3 uWin, uWinFar, uHere;
  float fallen(vec2 v) { return v.y * exp(-v.x * 45.0) - v.x; }
  float pressed(vec2 p, float wide) {
    vec2 q = (p - uWin.xy) / uWin.z, o = abs(q - 0.5); float k = smoothstep(0.492, 0.455, max(o.x, o.y)), h = 0.0, dots = wide * float(textureSize(uDown, 0).x);
    if (k > 0.0) h += k * fallen(textureLod(uDown, vec3(q, 0.0), log2(dots / uWin.z)).rg);
    if (k < 1.0) h += (1.0 - k) * fallen(textureLod(uDown, vec3((p - uWinFar.xy) / uWinFar.z, 1.0), log2(dots / uWinFar.z)).rg);
    return h * uHere.z * (1.0 - smoothstep(${EDGE[0].toFixed(2)}, ${EDGE[1].toFixed(2)}, distance(p, uHere.xy)));
  }`;
/** What the shader that asks that needs. */
export const asks = { uDown: P.down, uWin: P.win, uWinFar: P.winFar, uHere: P.here };

/** For the prints and grooves that lie flat: how much of one at a place (x, z) is left to them. */
export const LEFT_FLAT = `uniform vec3 pressHere; float leftFlat( vec2 at, float into ) { return into > 0.0 ? 1.0 - pressHere.z * ( 1.0 - smoothstep( ${EDGE[0].toFixed(2)}, ${EDGE[1].toFixed(2)}, distance( at, pressHere.xy ) ) ) : 1.0; }`;

/** From over the map into one of the pictures, for what draws there: the higher of two that overlap stays. */
export const INTO = 'uniform vec3 win; vec4 into( vec2 at ) { return vec4( ( at - win.xy ) / win.z * 2.0 - 1.0, 0.0, 1.0 ); }';
/** How far before ground that isn't drawn so what's heaped up has run out (metres). */
export const RIM = 0.4;
/** Takes off what has been drawn so far, over each such square (`rim`: its middle, half its size) and for that far round it. What's drawn into the pictures goes in this order: what's heaped up, this, and what goes down. */
export const ORDER = { heaped: -2, rim: -1 };
export const rimOff = () => { const m = intoSnow({}, `${INTO} attribute vec3 rim; varying vec3 o; void main() { o = vec3( position.xz * 2.0 * ( rim.z + ${RIM} * step( 1e-4, rim.z ) ), rim.z ); gl_Position = into( rim.xy + o.xy ); }`, `varying vec3 o; void main() { gl_FragColor = vec4( smoothstep( 0.0, ${RIM}, length( max( abs( o.xy ) - o.z, 0.0 ) ) ) ); }`); m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.SrcColorFactor; return m; };
export const intoSnow = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, win: { value: new THREE.Vector3() } }, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
});

/** Where marks are laid, and how deep they can go there (pressed.ts). */
export interface Bearing {
  readonly on: boolean;
  /** All of them are about to be laid again. */
  begin(): void;
  /** One is laid at a place, reaching so far (metres): how deep it can go (metres), or 0 if it has to lie flat. */
  take(x: number, z: number, r: number): number;
  /** Something that only heaps it up is laid there. It needs no room under it: it goes on whatever of that ground is drawn so, and runs out where the rest begins. */
  rise(x: number, z: number, r: number): void;
}
