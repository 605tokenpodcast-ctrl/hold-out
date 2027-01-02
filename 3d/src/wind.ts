/**
 * How what grows moves in the wind. A tree isn't one stick: the trunk leans over and swings slowly, at a pace of its own that's slower the taller it is; each bough nods and swings on the trunk, quicker;
 * and leaves and needles tremble on the boughs. All of it goes by how hard it blows at that very spot and moment. Eddies drift through all the time, and gusts come in from the east as every wind here does:
 * they bend one tree after another, and the grass between them, and the trees spring back behind them. A gust you hear is the gust you see (./airs.ts).
 *
 * After GPU Gems 3, chapters 6 (trunk, bough, and which side of the tree a bough is on) and 16 (leaves), and SpeedTree's wind for games (shared, branch, ripple). The numbers are from trees that were measured:
 * a conifer's swing goes by its thickness over its height squared (Moore & Maguire 2004, Jackson et al. 2019), which for trees shaped alike is one over their height; tall pines were timed at 0.28 to 0.38
 * swings a second; and a tree without its leaves swings about a fifth quicker, and is pushed less.
 *
 * It's worked out in the vertex shader from the time alone (`BLOWN`), for the picture and for the shadows both. `leanAt` is the trunk's part of the same sums here, for what sits up in a tree: change one and change the other.
 */
import * as THREE from 'three';
import type { Gust } from './airs';
import { BRUSH, PARTED } from './brush';

/** What a thing does in the wind. */
export interface Sway {
  /** `tree`: trunk and boughs. `low`: grass and herbs, which bend from the foot. `board`: the picture of a far tree, whose boughs stir in the picture itself. */
  as: 'tree' | 'low' | 'board';
  /** How far it's pushed over in a full wind: a tree of the usual height at 9 m up, in metres; a low plant for each metre of its height. */
  lean: number;
  /** How far its boughs swing, radians; and how far leaves or needles tremble, metres. */
  bough?: number; leaf?: number;
  /** How quickly the trunk swings beside a spruce of the same height. */
  quick?: number;
  /** It loses its leaves in the fall, and with them half of what the wind has to push against. */
  sheds?: boolean;
  /** How readily it gives way to what goes through it (./brush.ts), 1 unless told: 0 for what nothing goes through. */
  gives?: number;
  /** A tree's numbers are asked for, not written into its shader, so that it can share one with others of its stuff. */
  shared?: boolean;
  /** Code for how high over its own foot a point of a low plant is, metres, if that isn't its height in the shape. */
  high?: string;
}

/** How far off its height a gust is felt going away, for each second it takes to come; how much stronger it is than the wind between gusts; and how fast a gust goes over the ground (metres a second) when nobody hears it. */
const TAIL = 2.1, OVER = 0.62, SPEED = [9, 13] as const;
/** Swings: a 9 m spruce's, radians a second. */
const SWING = 3.3;

/** For every material that moves: the wind up in the trees (x) and down among the grass (y), how free the boughs are (z: less with snow or ice on them) and how much leaf there's left on what sheds it (w); and the last two gusts: when each is at its height at x = 0, by U.time, how much later that is a metre further east, how hard it is (0..1), and how long it takes to come up. */
export const WIND = { blow: { value: new THREE.Vector4() }, a: { value: new THREE.Vector4(-1e4, 0, 0, 1) }, b: { value: new THREE.Vector4(-1e4, 0, 0, 1) } };

/** A gust's front is ragged: here it comes a little sooner, there later (s, by the place across the wind). */
const ragged = (z: number) => 0.55 * Math.sin(z * 0.075) + 0.3 * Math.sin(z * 0.19 + 1.3);
const wave = (G: THREE.Vector4, t: number, x: number, z: number) => { const u = t - G.x - x * G.y - ragged(z), q = u / (u < 0 ? G.w : G.w * TAIL); return { u, k: G.z * (0.82 + 0.18 * Math.sin(z * 0.11 + G.x)) * Math.exp(-q * q) }; };
/** How hard it blows at a place (metres), as a share of the wind there is: about 0.4 to 0.8 between gusts, and up to 1.4 at the height of one. */
export function swell(t: number, x: number, z: number): number {
  const e = Math.sin(x * 0.16 + t * 1.35 + 1.9 * Math.sin(z * 0.11 + t * 0.13)) * Math.sin(z * 0.19 - t * 0.21 + 0.8 * Math.sin(x * 0.07 + t * 0.6));
  return 0.6 + 0.2 * e + OVER * (wave(WIND.a.value, t, x, z).k + wave(WIND.b.value, t, x, z).k);
}
/** Where the trunk of a tree that stands at (x, z) is pushed to, `h` metres up (metres). `s`: its size (1: 9 m high). */
export function leanAt(t: number, x: number, z: number, s: number, h: number, how: Sway = SPRUCE): { x: number; z: number } {
  const W = WIND.blow.value.x * swell(t, x, z), F = W * Math.sqrt(W), w = SWING * (how.quick ?? 1) / s, p = x * 0.7 + z * 0.45, a = wave(WIND.a.value, t, x, z), b = wave(WIND.b.value, t, x, z);
  const back = (g: { u: number; k: number }, G: THREE.Vector4) => (g.u > 0 ? G.z * Math.exp(-0.13 * w * g.u) * Math.sin(w * g.u) : 0), k = how.lean * (how.sheds ? 0.5 + 0.5 * WIND.blow.value.w : 1) * s * (h / s / 9) ** 2, spring = 0.45 * WIND.blow.value.x * (back(a, WIND.a.value) + back(b, WIND.b.value));
  return { x: -k * (F * (1 + 0.42 * (0.6 * Math.sin(w * t + p) + 0.4 * Math.sin(0.87 * w * t + 1.7 * p))) - spring), z: k * F * 0.3 * (0.6 * Math.sin(1.04 * w * t + 2.3 * p + 1.1) + 0.4 * Math.sin(0.83 * w * t + p)) };
}

/** What stands in the woods: the spruce, a birch, a dead trunk, and a young spruce. */
export const SPRUCE: Sway = { as: 'tree', lean: 0.46, bough: 0.075, leaf: 0.006 }, BIRCH: Sway = { as: 'tree', lean: 0.6, bough: 0.1, leaf: 0.016, sheds: true }, SNAG: Sway = { as: 'tree', lean: 0.09, quick: 1.5 };

/** How far a tree is still standing, 1 to 0 as it's laid down: a tree on its way over no longer swings. */
export const STOOD = 'pow(max(0.0, instanceMatrix[1].y / length(instanceMatrix[1].xyz)), 2.0)';

export const BLOWN = `${PARTED}
  uniform vec4 uGale, uGustA, uGustB; varying vec2 vRock;
  vec2 gusty(vec4 G, vec2 p) { // how hard it is here now, and how long ago its height went by
    float u = uTime - G.x - p.x * G.y - 0.55 * sin(p.y * 0.075) - 0.3 * sin(p.y * 0.19 + 1.3), q = u / (u < 0.0 ? G.w : G.w * ${TAIL.toFixed(2)});
    return vec2(G.z * (0.82 + 0.18 * sin(p.y * 0.11 + G.x)) * exp(-q * q), u);
  }
  float swell(vec2 p, vec2 a, vec2 b) {
    return 0.6 + 0.2 * sin(p.x * 0.16 + uTime * 1.35 + 1.9 * sin(p.y * 0.11 + uTime * 0.13)) * sin(p.y * 0.19 - uTime * 0.21 + 0.8 * sin(p.x * 0.07 + uTime * 0.6)) + ${OVER.toFixed(2)} * (a.x + b.x);
  }
  float sprung(vec4 G, float u, float w) { return u > 0.0 ? G.z * exp(-0.13 * w * u) * sin(w * u) : 0.0; }`;

const n = (v: number) => v.toFixed(4);
/** A thing's numbers as the shaders of shadows ask for them (`uWay`, `uWay2`): so that one shader does for every kind of tree and one for all that's low. Every shader has to be made before a run starts. */
/** Whether the shader it's drawn with asks for them too: what's low and far trees' pictures, of which there are many kinds that differ in nothing else. (Near trees have theirs written in: they're the most corners there are.) */
export const asksWay = (s: Sway) => s.as !== 'tree' || !!s.shared;
/** What makes one kind's code other than another's. */
export const wayKey = (s: Sway) => (asksWay(s) ? `${s.as}${s.high ?? ''}${s.gives === 0 ? '-stiff' : ''}` : JSON.stringify(s));
export const wayOf = (s: Sway) => ({ uWay: { value: new THREE.Vector4(s.lean, s.bough ?? 0, s.leaf ?? 0, SWING * (s.quick ?? 1)) }, uWay2: { value: new THREE.Vector2(s.sheds ? 1 : 0, s.gives ?? 1) } });
/** The code that moves a corner (`transformed`, before the instance's own place is worked in), and tips its face with it (`tip`: added to the way it faces, over the map). For kit.ts, which knows the rest. `asked`: with its numbers asked for instead of written in. */
export function blown(s: Sway, asked = asksWay(s)): string {
  const lean = asked ? 'uWay.x' : n(s.lean), gives = asked ? 'uWay2.y' : n(s.gives ?? 1), bough = asked ? 'uWay.y' : n(s.bough ?? 0), leafy = asked ? 'uWay.z' : n(s.leaf ?? 0);
  // What holds for a tree that sheds its leaves, and for one that doesn't.
  const either = (sheds: string, not: string) => (asked ? `mix(${not}, ${sheds}, uWay2.x)` : s.sheds ? sheds : not);
  // Over the map, then back into the thing's own turned and stretched shape.
  const put = 'transformed += vec3(dot(go, im[0]) / dot(im[0], im[0]), dot(go, im[1]) / dot(im[1], im[1]), dot(go, im[2]) / dot(im[2], im[2]));';
  if (s.as === 'low') return `{
    #ifdef USE_INSTANCING
      mat3 im = mat3(instanceMatrix); vec2 at = instanceMatrix[3].xz;
    #else
      mat3 im = mat3(modelMatrix); vec2 at = (modelMatrix * vec4(transformed, 1.0)).xz;
    #endif
    float W = uGale.y * swell(at, gusty(uGustA, at), gusty(uGustB, at)), high = max(0.0, ${s.high ?? 'transformed.y'}) * length(im[1]), p = at.x * 1.9 + at.y * 2.7, up = high * min(1.0, high * 2.2 + 0.1), w = 8.6 + 1.8 * sin(p * 3.1);
    // It goes over with the wind and trembles about there, and comes down as it goes over.
    float over = ${lean} * W * (0.72 + 0.34 * sin(w * uTime + p + 1.4 * high) + 0.16 * sin(1.7 * w * uTime + 2.3 * p + transformed.x * 3.0)), side = ${lean} * W * 0.3 * sin(0.83 * w * uTime + 1.7 * p); over = min(over, 0.85);
    vec3 go = vec3(-over, -0.5 * (over * over + side * side), side) * up; tip = vec3(-over, 0.0, side) * 0.5;${s.gives === 0 ? '' : `
    // Something's going through it, or just has: it lies over out of the way, the wind has less of it.
    #ifdef USE_INSTANCING
      vec2 b = parted(at + (im * transformed).xz) * ${gives};
    #else
      vec2 b = parted(at) * ${gives};
    #endif
    float m = length(b); if (m > 0.005) { go *= 1.0 - 0.6 * min(m, 1.0); go += vec3(b.x / m * sin(m), cos(m) - 1.0, b.y / m * sin(m)) * up; tip += vec3(b.x, 0.0, b.y) * 0.6; }`}
    ${put}
  }`;
  const tree = `
    mat3 im = mat3(instanceMatrix); vec2 at = instanceMatrix[3].xz; float s = length(im[1]), h = max(0.0, transformed.y), p = at.x * 0.7 + at.y * 0.45, w = ${asked ? 'uWay.w' : n(SWING * (s.quick ?? 1))} / s;
    vec2 ga = gusty(uGustA, at), gb = gusty(uGustB, at); float stood = ${STOOD}, W = uGale.x * stood * swell(at, ga, gb), F = W * sqrt(W);
    // The trunk: leaning, swinging about there both ways at once so its top goes round in loops, and springing back once a gust has gone by.
    float k = ${lean} * ${either('(0.5 + 0.5 * uGale.w)', '1.0')} * s * h * h / 81.0;
    vec3 go = vec3(-k * (F * (1.0 + 0.42 * (0.6 * sin(w * uTime + p) + 0.4 * sin(0.87 * w * uTime + 1.7 * p))) - 0.45 * uGale.x * stood * (sprung(uGustA, ga.y, w) + sprung(uGustB, gb.y, w))), 0.0, k * F * 0.3 * (0.6 * sin(1.04 * w * uTime + 2.3 * p + 1.1) + 0.4 * sin(0.83 * w * uTime + p)));`;
  if (s.as === 'board') return `
    #ifdef USE_INSTANCING
      { ${tree} ${put} vRock = vec2(W * ${bough} * ${either('1.0', 'uGale.z')}, p); }
    #endif`;
  return `
    #ifdef USE_INSTANCING
    { ${tree}
      ${s.bough || asked ? `// A bough: how far out along it this is, and which way it points. Those a hand's breadth apart move all but alike, so limbs keep their twigs; those on the next side or the next storey don't.
      vec2 out1 = (im * vec3(transformed.x, 0.0, transformed.z)).xz; float far1 = length(out1), free = smoothstep(0.15, 1.2, h) * ${either('1.0', 'uGale.z')};
      if (far1 > 0.001) {
        vec2 d = out1 / far1; float lee = -d.x, q = p * 2.0 + 4.1 * d.x + 3.7 * d.y + 2.9 * h, b = ${bough} * W * free * far1 * mix(0.6, 1.3, 0.5 + 0.5 * lee), v = 1.0 / sqrt(s);
        // On the side the wind comes from boughs are pressed in and held; on the far side they stream out, and swing the more.
        float nod = b * (0.56 + 0.26 * sin(0.9 * uTime + 1.3 * q) + 0.2 * sin(1.43 * uTime + 2.1 * p + q)) * (0.6 * sin(6.4 * v * uTime + q) + 0.4 * sin(10.7 * v * uTime + 1.9 * q)), swing = b * 0.7 * (0.6 * sin(5.1 * v * uTime + 1.4 * q + 2.0) + 0.4 * sin(8.3 * v * uTime + q));
        go += vec3(-d.y * swing, nod, d.x * swing) + vec3(-1.0, 0.25 * lee, 0.0) * (${bough} * 1.6 * F * free * far1);
        tip = vec3(-d.x, 0.0, -d.y) * (nod / far1 * 2.5);
        // Low down, something going by pushes it aside (but not a trunk), and it springs all the way back: it isn't trodden down as grass is.
        float reach = smoothstep(2.3, 1.3, h * s) * smoothstep(0.15, 0.5, h) * smoothstep(0.2, 0.8, far1${asked ? ' + 0.5 * h * s * uWay2.x * step(0.0001, uWay.z)' : s.sheds && s.leaf ? ' + 0.5 * h * s' : ''})${asked ? ' * step(0.0001, uWay.y)' : ''}; if (reach > 0.0) { vec2 b = parted(at + out1); b *= smoothstep(0.35, 0.9, length(b)); go += vec3(b.x, -0.25 * length(b), b.y) * (0.5 * reach); }
      }` : ''}
      ${s.leaf || asked ? `go += ${leafy} * W * min(1.0, far1 * 1.5) * smoothstep(0.15, 0.5, h) * ${either('1.0', 'uGale.z')} * vec3(sin(20.0 * uTime + dot(transformed, vec3(9.0, 13.0, 11.0)) + p), sin(25.0 * uTime + dot(transformed, vec3(12.0, 7.0, 15.0))), sin(17.0 * uTime + dot(transformed, vec3(14.0, 10.0, 8.0)) + p));` : ''}
      ${put} vRock = vec2(W, p);
    }
    #else
      vRock = vec2(0.0);
    #endif`;
}

/**
 * For the fragment shader of what has `vRock`: the picture is looked up a little to one side, so what's painted on it stirs too. On a far tree's picture (`board`) its boughs nod and reach; on a birch's
 * leaves (`leaves`, uv for a centimetre) each few leaves tremble by themselves, and flash as they turn over (`gTurn`).
 */
export const stirred = {
  board: 'float u = gUv.x - 0.5, q = vRock.y * 2.0 + 21.0 * gUv.y + (u > 0.0 ? 0.0 : 2.1); gUv += vRock.x * abs(u) * smoothstep(0.08, 0.25, gUv.y) * vec2(0.5 * sin(5.3 * uTime + 1.4 * q) * sign(u), 0.45 * (0.6 * sin(6.2 * uTime + q) + 0.4 * sin(10.3 * uTime + 1.9 * q)));',
  leaves: (cm: number) => `float off = distance(vWP, uEye); if (uSheen > 0.5 && off < 18.0 && uGale.w > 0.0) {
      float q = 40.0 * vnoise(gUv * ${n(0.22 / cm)}), k = min(1.0, vRock.x * 1.6) * uGale.w * smoothstep(18.0, 9.0, off); gTurn = k * sin(23.0 * uTime + q) * sin(5.1 * uTime + 0.7 * q);
      gUv += k * ${n(cm)} * vec2(sin(19.0 * uTime + q), cos(24.0 * uTime + 1.3 * q)); }`,
};

let last: Gust | null = null, next = 0, across = 0;
/** One more gust: the older of the two makes room. */
function comes(peak: number, late: number, hard: number, rise: number, z: number) {
  WIND.b.value.copy(WIND.a.value); WIND.a.value.set(peak - ragged(across = z), late, hard, rise);
}
/**
 * Each frame. `t`: U.time; `wind`: the weather's own, 0..1; `low`: what's left of it down where you are; `hold`: how stiff snow and frost make the boughs, 0..1; `leaves`: what's left of them on the birches, 0..1; `push`: a
 * blizzard's shoves (`gustAt` in ./sky.ts), about 1; `me`: where you are, metres. `calm`: for those who asked for less movement; `heard`: the last gust heard and the sound's own clock, or null with the sound off.
 */
export function blowOn(t: number, { wind, low, hold, leaves, push, me, calm, heard }: { wind: number; low: number; hold: number; leaves: number; push: number; me: { x: number; z: number }; calm: boolean; heard: { gust: Gust | null; now: number } | null }) {
  const k = (calm ? 0.35 : 1) * push; WIND.blow.value.set(wind * k, low * k, 1 - 0.55 * hold, leaves);
  const gust = heard?.gust;
  if (heard && gust) {
    // Heard gusts go by the sound's own clock; so that the two never part, when this one comes is asked again each frame.
    const at = (x: number) => t + gust.at(x / 2) - heard.now, x0 = at(0), late = (at(100) - x0) / 100;
    if (gust !== last) { if (at(me.x) > t - 1) comes(x0, late, gust.hard, gust.rise, me.z); last = gust; } else if (WIND.a.value.y === late) WIND.a.value.x = x0 - ragged(across);
    next = t + 32;
  } else if (wind > 0.24 && t > next) { // with the sound off they come all the same, about as often
    if (next && next > t - 60) { const v = SPEED[0] + (SPEED[1] - SPEED[0]) * Math.random(); comes(t + 4 + Math.random() * 2 + me.x / v, -1 / v, Math.min(1, wind), 0.9 + 0.5 * Math.random(), me.z); }
    next = t + (9 + 13 * Math.random()) * (1.3 - 0.6 * wind);
  }
}
/** No wind at all, and nothing going through, for pictures of single trees; hands back what puts it on again. */
export function becalmed(): () => void {
  const { blow } = WIND, was = blow.value.clone(), { mid } = BRUSH, at = mid.value.clone(); blow.value.set(0, 0, was.z, was.w); mid.value.set(1e5, 1e5); return () => { blow.value.copy(was); mid.value.copy(at); };
}
