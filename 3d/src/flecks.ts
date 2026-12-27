/**
 * Ash and soot from a cabin's chimney, come down on the snow downwind of it (#289): scattered flecks over a faint grey, thickest a few metres out. It
 * gathers while the hearth burns, pales slowly, and new snow buries it. Looks only; how much lies there is kept with the chimney's own soot (soot.ts).
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { dayOf, snowCover } from '../../src/sim/climate';
import type { Air } from './sky';

/** Minutes: for a hearth to put down most of what can lie there, for the hardest snow to cover all of it, and for sun and wind to take most of it with none. */
const FALLS = 1300, BURIES = 260, PALES = 9 * 1440;
/** Less snow on the ground than this (0..1) and there's none to see it on. */
const LIES = 0.3;

/** How much lies there after so many minutes more, 0..1, when there was `now` of it at minute `from`: the hearth burned for the first `burned` of them. */
export function fallen(g: Game, sky: (minute: number) => Pick<Air, 'snow'>, now: number, from: number, minutes: number, burned: number): number {
  for (let t = 0; t < minutes;) {
    const n = Math.min(20, (t < burned ? burned : minutes) - t), m = from + t + n / 2;
    if (snowCover(g.seasonOf(dayOf(m))) < LIES) now = 0;
    else {
      if (t < burned) now += (1 - now) * (1 - Math.exp(-n / FALLS));
      now = Math.max(0, now * Math.exp(-n / PALES) - sky(m).snow * n / BURIES);
    }
    t += n;
  }
  return now;
}

/** The chimneys nearest you, for the ground's shader: where (x, z) and how much lies downwind (z). */
const MOST = 2;
export const FLECKS = { value: Array.from({ length: MOST }, () => new THREE.Vector4()) };
/** For the ground (land.ts), 0..1: x, the flecks themselves, which run together with distance; y, how grey the snow is with what's too fine to see. The wind is from the east. */
export const FLECK_GROUND = `uniform vec4 uFleck[${MOST}];
  vec2 flecksAt(vec2 p, float dist, sampler2D grain) {
    vec2 d = vec2(0.0); float o = 0.0;
    for (int i = 0; i < ${MOST}; i++) {
      vec2 e = p - uFleck[i].xy; if (uFleck[i].z < 0.01 || e.x > 2.5 || e.x < -17.0 || abs(e.y) > 8.0) continue;
      float u = -e.x, v = (e.y + 0.45 * sin(u * 0.42 + uFleck[i].x)) / (1.25 + 0.26 * max(u, 0.0)), a = uFleck[i].z * exp(-1.5 * v * v) * smoothstep(-2.5, 3.0, u) * smoothstep(17.0, 4.5, u);
      if (a > o) { o = a; d = e; }
    }
    if (o < 0.004) return vec2(0.0);
    o *= 0.35 + 0.65 * smoothstep(0.25, 0.7, 0.6 * vnoise(d * 0.8) + 0.4 * vnoise(d.yx * 2.3 + 4.0)); // it comes down in drifts and patches
    float k = 0.0;
    for (int i = 0; i < 2; i++) { // a few big flakes, and many small ones
      vec2 q = d * (i == 0 ? 6.5 : 15.0) + 40.0, c = floor(q), at = 0.25 + 0.5 * vec2(h21(c + 5.1), h21(c + 9.7)), e = q - c - at; float turn = 6.28 * h21(c + 2.9), size = h21(c + 17.3);
      e = vec2(e.x * cos(turn) + e.y * sin(turn), 1.7 * (e.y * cos(turn) - e.x * sin(turn))); float r = mix(0.07, 0.21, size * size);
      k = max(k, step(1.0 - (i == 0 ? 0.62 : 0.8) * o * (0.4 + 0.6 * o), h21(c)) * smoothstep(r, 0.45 * r, length(e)) * (0.5 + 0.5 * size) * smoothstep(i == 0 ? 32.0 : 13.0, i == 0 ? 11.0 : 4.5, dist));
    }
    float fine = 0.55 * texture2D(grain, d * 0.31).r + 0.45 * texture2D(grain, d.yx * 0.83 + 0.4).r; // and a peppering of dust between them
    return vec2(k, o * (0.3 + 0.7 * smoothstep(0.36, 0.56, fine)));
  }`;
