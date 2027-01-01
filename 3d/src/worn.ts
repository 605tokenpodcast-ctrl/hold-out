/**
 * What you stand up in, as the weeks leave it (#292): coat, boots and mittens faded and scuffed, then frayed, split and holed with what's under
 * them showing, scorched by a fire, or mended with hide or fur; and what's thawing inside your coat (#294). It's all worked out where the cloth lies
 * at rest, in the two bodies' own shaders (figure.ts), so nothing is added to the shape and no picture is needed. The numbers never show.
 */
import * as THREE from 'three';
import { GARMENTS, worn } from '../../src/sim/wear';
import type { Game } from '../../src/sim/game';
import { clamp } from './kit';

/** How worn coat, boots and mittens are, 0..1 each; what each is mended with (0 nothing, 1 hide, 2 fur); whether a boot or a mitten is scorched; and whether boots and mittens are off you, drying. */
export interface Garb { worn: number[]; mend: number[]; burnt: [boolean, boolean]; off: boolean }

const BURNT = /scorched a (boot|mitten)/g;
/** Whether you've scorched a boot or a mitten this run: the journal has it, and today's news before that. */
export function burntOf(g: Game): [boolean, boolean] {
  const out: [boolean, boolean] = [false, false], read = (t: string) => { for (const m of t.toLowerCase().matchAll(BURNT)) out[m[1] === 'boot' ? 0 : 1] = true; };
  for (const e of g.s.dayFlags.events) read(e);
  for (const e of g.s.journal) read(e.text);
  return out;
}
export function garbOf(g: Game, burnt = burntOf(g)): Garb {
  // Mended isn't new: round the patches it stays a little frayed.
  const mend = GARMENTS.map((k) => g.s.gear[`${k}Patch`] ?? 0);
  return { worn: GARMENTS.map((k, i) => Math.max(worn(g, k), mend[i] ? 0.22 : 0)), mend, burnt, off: !!g.s.dry };
}
/** The same, frame after frame: the journal is only gone through when there's something new in it. */
export class Clothes {
  private key = ''; private burnt: [boolean, boolean] = [false, false];
  of(g: Game): Garb {
    const key = `${g.s.journal.length},${g.s.dayFlags.events.length}`; if (key !== this.key) { this.key = key; this.burnt = burntOf(g); }
    return garbOf(g, this.burnt);
  }
}

/** What the shaders are told of it. */
export interface GarbU { uWorn: { value: THREE.Vector4 }; uMend: { value: THREE.Vector3 }; uBurnt: { value: THREE.Vector2 }; uTuck: { value: number }; /** How far undone the coat is, 0..1 (./undone.ts). */ uOpen: { value: number }; /** Snow sticking to each knee and shin (left, right), 0..1. */ uKnee: { value: THREE.Vector2 } }
export const garbU = (): GarbU => ({ uWorn: { value: new THREE.Vector4() }, uMend: { value: new THREE.Vector3() }, uBurnt: { value: new THREE.Vector2() }, uTuck: { value: 0 }, uOpen: { value: 0 }, uKnee: { value: new THREE.Vector2() } });
/** How much snow is on a knee (`k`) a moment later: caked on while it's down in it (`down`), and dropping off over a minute or so, sooner with every step, and soon indoors. */
export const caked = (k: number, dt: number, down: boolean, walking: boolean, inside: boolean) => clamp(k + dt * (down ? 2.2 : inside ? -0.12 : walking ? -1 / 45 : -1 / 110));
export function dressIn(u: GarbU, k: Garb, tuck: number) {
  u.uWorn.value.set(k.worn[0], k.worn[1], k.worn[2], k.off ? 1 : 0); u.uMend.value.set(k.mend[0], k.mend[1], k.mend[2]);
  // Hide or fur over the place covers what the fire did.
  u.uBurnt.value.set(k.burnt[0] && !k.mend[1] ? 1 : 0, k.burnt[1] && !k.mend[2] ? 1 : 0); u.uTuck.value = clamp(tuck);
}

/** Fur sewn round the cuffs, the mittens' wrists and the boots' tops stands out from them; and a lump inside the coat, against your ribs. */
export const WORN_VPARS = 'uniform vec3 uMend; uniform float uTuck;';
export const WORN_VMAIN = `{ vec3 o = vec3(abs(position.x), position.yz); float a = dot(vec2(o.x - 0.182, 1.405 - o.y), vec2(0.66, 0.752)), off = dot(vec2(o.x - 0.182, o.y - 1.405), vec2(0.752, 0.66));
        if (abs(off) < 0.1 && (uMend.x > 1.5 && a > 0.462 && a < 0.535 || uMend.z > 1.5 && a > 0.535 && a < 0.565)) transformed += normal * 0.011;
        if (uMend.y > 1.5 && o.y > 0.285 && o.y < 0.352) transformed += normal * 0.012;
        if (uTuck > 0.0) { vec3 d = (position - vec3(-0.075, 1.2, -0.125)) / vec3(0.075, 0.095, 0.12); transformed += (normal * 0.4 + vec3(0.0, 0.0, -0.6)) * 0.05 * uTuck * exp(-dot(d, d)); } }`;
/** Snow on the knees and down the shins, from kneeling in it: caked at first, then only what's caught in the weave. Goes on last, over the wet. */
export const KNEES = `if (uKnee.x + uKnee.y > 0.0 && vOP.y < 0.64 && vStuff.w < 0.5) {
        float k = (vOP.x > 0.0 ? uKnee.y : uKnee.x) * (vWeave.w > 0.3 ? 0.36 : 0.56), y = (vOP.y - 0.485) / 0.085, on = (exp(-y * y) + 0.72 * smoothstep(0.5, 0.4, vOP.y) * smoothstep(0.04, 0.2, vOP.y)) * smoothstep(0.1, -0.65, normalize(vON).z);
        float bits = vnoise(vOP.xy * 62.0 + vOP.z * 40.0) * 0.55 + vnoise(vOP.yx * 210.0 + vOP.z * 170.0) * 0.45, much = smoothstep(-0.05, 0.2, on * (0.25 + 0.85 * k) - bits * (1.12 - 0.42 * k)) * smoothstep(0.0, 0.08, k);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.91) * (0.86 + 0.2 * bits), much * 0.86);
      }`;
export const WORN_PARS = `uniform vec2 uKnee; uniform vec4 uWorn; uniform vec3 uMend; uniform vec2 uBurnt;
    float grit(vec2 v) { return vnoise(v) * 0.6 + vnoise(v.yx * 2.9 + 5.0) * 0.4; }
    // Hide (1) or fur (2) sewn on: \`e\` is how far in from its edge this is, \`run\` how far along that edge, \`q\` a place on it (metres).
    void sew(inout vec3 c, float e, float run, vec2 q, float with, float near) {
      e += 0.005 * (vnoise(vec2(run * 70.0, 3.0)) - 0.5);
      if (with > 1.5) e += 0.009 * (vnoise(vec2(run * 330.0, 8.0)) - 0.3);
      vec3 skin; float on = smoothstep(-0.0012, 0.0012, e);
      if (with > 1.5) { vec2 w = q + 0.004 * vec2(vnoise(q.yx * 90.0), vnoise(q * 70.0 + 3.0)); float s = vnoise(vec2(w.y * 620.0, w.x * 75.0)), t = vnoise(vec2(w.y * 210.0 + 7.0, w.x * 34.0)), row = fract(q.x * 38.0 + 2.6 * vnoise(vec2(q.y * 60.0, 2.0)) + 0.8 * s); skin = mix(vec3(0.026, 0.018, 0.012), vec3(0.21, 0.152, 0.1), clamp(0.62 * s * s + 0.42 * t + 0.26 * (row - 0.5), 0.0, 1.0)); } // hairs, lying in locks one over the next
      else skin = vec3(0.27, 0.152, 0.07) * (0.55 + 0.75 * grit(q * 46.0));
      c *= 1.0 - 0.6 * (1.0 - on) * smoothstep(-0.009, -0.001, e); // it stands up from the cloth, and shades it
      c = mix(c, skin * (0.72 + 0.28 * smoothstep(0.0, 0.006, e)), on);
      if (with < 1.5) c = mix(c, vec3(0.43, 0.35, 0.23), near * 0.9 * smoothstep(0.35, 0.5, abs(fract(run / 0.0135) - 0.5) * 2.0 - 0.1) * smoothstep(0.0085, 0.006, abs(e - 0.002)));
    }
    // What there is here of a hole and of a patch: each place on you says what it has, the nearer counts, and it's painted once, at the end.
    // (A compiler writes a function out wherever it's called. With each hole and patch painted on its own, Windows took 8 seconds over this shader alone.)
    vec4 tornAt = vec4(9.0, 9.0, 1.0, 0.0), sewnAt = vec4(-1.0, 0.0, 0.0, 0.0); vec3 tornOn = vec3(0.0); float tornBy = 9.0, sewnWith = 0.0;
    void torn(vec2 q, vec2 h, vec3 under) { float d = length(q / max(h, vec2(1e-4))); if (h.y >= 0.001 && d < tornBy) { tornBy = d; tornAt = vec4(q, h); tornOn = under; } }
    void sewn(float e, float run, vec2 q, float with) { if (sewnWith == 0.0 || e > -0.004 || e > sewnAt.x) { sewnAt = vec4(e, run, q); sewnWith = with; } } // (one laid later lies over one before)
    void piece(vec2 q, vec2 h, float with) { vec2 d = abs(q) - h + 0.014; sewn(0.014 - length(max(d, 0.0)) - min(max(d.x, d.y), 0.0), atan(q.y / h.y, q.x / h.x) * (h.x + h.y) * 0.64, q, with); }
    // A hole, as wide open as it has got, with ragged edges and \`under\` showing in it.
    void hole(inout vec3 c, vec2 q, vec2 h, vec3 under) {
      float d = length(q / h) + 0.55 * (vnoise(q * 210.0 + 3.0) - 0.5) + 0.3 * (vnoise(q * 640.0) - 0.5);
      c = mix(c, c * 1.5 + vec3(0.075, 0.062, 0.045), smoothstep(1.4, 1.05, d));
      c = mix(c, mix(vec3(0.012, 0.01, 0.008), under * (0.6 + 0.7 * grit(q * 260.0)), smoothstep(1.02, 0.62, d)), smoothstep(1.06, 0.96, d));
    }`;
/** Goes in where the colour is known, dirt and all, before the wet and the frost. Coats have the weave's x, leather its w, and mittens the stuff's w. */
export const WORN_COLOR = `if (uWorn.x + uWorn.y + uWorn.z + uWorn.w + uMend.x + uMend.y + uMend.z + uBurnt.x + uBurnt.y > 0.0) {
        vec3 o = vec3(abs(vOP.x), vOP.yz), n = normalize(vON); n.x *= sign(vOP.x); vec3 C = diffuseColor.rgb; bool right = vOP.x > 0.0;
        float near = 1.0 - smoothstep(2.5, 6.0, distance(vWP, uEye)), blot = vnoise(vOP.xy * 15.0 + vOP.z * 11.0) * 0.6 + vnoise(vOP.yx * 48.0 + vOP.z * 33.0) * 0.4;
        vec4 burn = vec4(0.0); // where, how charred, and how browned
        const vec3 LINING = vec3(0.34, 0.285, 0.2), SOCK = vec3(0.3, 0.265, 0.2), RAW = vec3(0.24, 0.165, 0.105), CHAR = vec3(0.009, 0.0075, 0.007);
        if (vStuff.w > 0.5) {
          // A mitten: down the hand, across it, and which way it faces from the palm.
          vec3 h = o - vec3(0.536, 1.0015, -0.029); float w = uWorn.z, t = dot(h, vec3(0.651, -0.742, -0.159)), f = dot(h, vec3(-0.105, 0.12, -0.987)), palm = dot(n, vec3(-0.752, -0.659, 0.0));
          if (uWorn.w > 0.5) C = vec3(0.17, 0.155, 0.13) * (0.7 + 0.5 * grit(vec2(t, f) * 190.0)) * (0.86 + 0.14 * sin(f * 1500.0)); // the thin wool ones under them
          else {
            C = mix(C, RAW * (0.5 + 0.8 * blot), w * clamp(0.65 * smoothstep(0.0, 0.7, palm) + 0.55 * smoothstep(0.075, 0.12, t) * blot + 0.25 * blot, 0.0, 0.85));
            if (uMend.z < 0.5) { torn(vec2(t - 0.07, f) + 9.0 * step(palm, 0.2), vec2(0.026, 0.021) * smoothstep(0.35, 0.9, w), LINING); torn(vec2(t - (right ? 0.112 : 0.1), f - (right ? 0.016 : -0.012)), vec2(0.017, 0.0125) * smoothstep(0.55, 1.0, w), vec3(0.38, 0.2, 0.135)); }
            else { sewn(min(palm - 0.05, 1.0) * 0.045 + 0.02 * min(0.0, 0.5 - abs(t - 0.06) / 0.11), t, vec2(t, f), 1.0); if (uMend.z > 1.5) sewn(0.028 - t, f + h.x, vec2(t, atan(palm, f * 22.0) * 0.04), 2.0); }
            if (!right) burn = vec4(t, f, uBurnt.y * smoothstep(0.35, 0.6, smoothstep(-0.5, 0.5, palm) * smoothstep(-0.01, 0.05, t) + 0.5 * (blot - 0.5)), 0.0);
          }
        } else if (vWeave.x > 0.3) {
          // The coat. On a sleeve: how far down it, how far round it from its back, and in from its cut edge; or up from the hem.
          float w = uWorn.x, a = dot(vec2(o.x - 0.182, 1.405 - o.y), vec2(0.66, 0.752)), p = dot(vec2(o.x - 0.182, o.y - 1.405), vec2(0.752, 0.66)), z = o.z - mix(0.012, -0.029, smoothstep(0.285, 0.52, a)), v = atan(p, z) * 0.056;
          bool arm = abs(p) < 0.1 && a > 0.05; vec2 elbow = vec2(a - 0.285, v - 0.012), seam = vec2(o.z - 0.02, a - 0.028), way = arm ? vec2(v, 0.0) : vOP.xz;
          float edge = arm ? 0.517 - a : o.y - 0.751, rub = arm ? max(exp(-dot(elbow, elbow) * 260.0), smoothstep(0.42, 0.51, a)) : max(smoothstep(0.92, 0.77, o.y), smoothstep(0.5, 0.95, n.y));
          C = mix(C, dot(C, vec3(0.3333)) * vec3(2.3, 1.95, 1.6) + vec3(0.03, 0.026, 0.021), w * clamp(0.18 + 0.34 * blot + 0.5 * rub * (0.4 + blot), 0.0, 0.88));
          float gone = smoothstep(0.1, 1.0, w) * (0.042 * smoothstep(0.42, 0.85, vnoise(way * 34.0 + 7.0)) + 0.016 * vnoise(way * 120.0) + 0.012 * near * vnoise(way * 430.0));
          if (w > 0.1 && edge < gone && o.y < 1.2) discard;
          C = mix(C, vec3(0.25, 0.195, 0.13) * (0.45 + 0.9 * vnoise(way * 420.0)), 0.85 * min(1.0, w * 1.6) * smoothstep(0.024, 0.0, edge - gone) * step(o.y, 1.2));
          if (uMend.x < 0.5) {
            // Torn up from the hem behind, through at the elbows, and open along the shoulder seam.
            float up = (o.y - 0.751) / 0.17, wide = 0.026 * smoothstep(0.3, 0.9, w) * (1.0 - up), at = abs(vOP.x + 0.09 + 0.012 * sin(vOP.y * 60.0) + 0.006 * (vnoise(vec2(vOP.y * 230.0, 4.0)) - 0.5));
            if (!arm && vOP.z > 0.0 && up < 1.0) { if (at < wide) discard; C = mix(C, LINING, 0.8 * smoothstep(0.011, 0.002, at - wide) * step(0.001, wide)); }
            if (arm) torn(elbow, vec2(0.046, 0.032) * smoothstep(right ? 0.28 : 0.6, right ? 0.8 : 1.0, w), LINING);
            if (n.y > 0.2 && abs(p) < 0.12) torn(seam, vec2(0.055, 0.017) * smoothstep(right ? 0.7 : 0.4, 1.0, w), LINING);
          } else {
            if (arm && right) piece(elbow, vec2(0.052, 0.045), uMend.x);
            if (!right && n.y > 0.1 && abs(p) < 0.12) piece(seam, vec2(0.058, 0.04), uMend.x);
            if (!arm && vOP.z > 0.0) piece(vec2(vOP.x + 0.092, vOP.y - 0.852), vec2(0.05, 0.066), uMend.x);
            if (arm && uMend.x > 1.5) sewn(a - 0.462, v, vec2(a, v), 2.0);
          }
        } else if (o.y < 0.35 && vWeave.y < 0.3) {
          // A boot, its sole and its laces: scraped pale at toe and heel, then parted from the sole along its side.
          float w = uWorn.y, hide = step(0.3, vWeave.w), side = n.x;
          if (uWorn.w > 0.5) C = SOCK * (0.55 + 0.6 * grit(vec2(atan(o.x - 0.115, o.z) * 0.05, o.y) * 160.0)) * (0.84 + 0.16 * sin(o.y * 1100.0)); // off, and you in your socks
          else {
            float toe = smoothstep(-0.095, -0.165, o.z), heel = smoothstep(0.045, 0.095, o.z) * smoothstep(0.16, 0.08, o.y);
            C = mix(C, RAW * (0.45 + 0.9 * blot), hide * w * clamp(0.75 * toe + 0.6 * heel + 0.6 * smoothstep(0.55, 0.75, blot) + 0.18, 0.0, 0.85));
            if (uMend.y < 0.5) {
              if (side > 0.25) torn(vec2(o.z + 0.085, o.y - 0.052), vec2(0.068, 0.0165) * smoothstep(right ? 0.25 : 0.5, right ? 0.75 : 1.0, w), SOCK);
              if (o.z < -0.14) torn(vec2(o.x - 0.125, o.y - 0.05), vec2(0.045, 0.017) * smoothstep(0.55, 1.0, w), SOCK);
              if (o.z > 0.03) torn(vec2(o.x - 0.11, o.y - 0.175), vec2(0.012, 0.05) * smoothstep(0.5, 1.0, w), SOCK);
            } else {
              sewn(min(-0.1 - o.z + 0.014 * cos((o.x - 0.12) * 32.0), o.y - 0.028), o.x + o.y, vec2(o.x, o.y + o.z), 1.0);
              sewn(min(o.z - 0.035, min(o.y - 0.028, 0.15 - o.y)), o.x * 1.4 + o.y, vec2(o.x, o.y), 1.0);
              if (uMend.y > 1.5) sewn(o.y - 0.285, atan(o.x - 0.107, o.z) * 0.06, vec2(o.y, atan(o.x - 0.107, o.z) * 0.06), 2.0);
            }
            if (right) { float b = uBurnt.x * smoothstep(0.3, 0.62, smoothstep(-0.05, -0.145, o.z) + 0.55 * (blot - 0.5)); burn = vec4(o.x, o.z + o.y, b * b, min(1.0, b * 2.0)); }
          }
        }
        if (tornBy < 1.9) hole(C, tornAt.xy, tornAt.zw, tornOn);
        if (sewnWith > 0.0 && sewnAt.x > -0.018) sew(C, sewnAt.x, sewnAt.y, sewnAt.zw, sewnWith, near);
        if (burn.z + burn.w > 0.0) C = mix(mix(C, vec3(0.05, 0.026, 0.013), burn.w), CHAR * (0.6 + 1.7 * grit(burn.xy * 160.0)), burn.z);
        diffuseColor.rgb = C;
      }`;
