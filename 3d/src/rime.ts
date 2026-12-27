/** Food frozen like a board (#294; ../../src/sim/frozen.ts): pale and dull under a skin of rime, and dark and wet again as it thaws by a fire. */
import type { Game } from '../../src/sim/game';
import { ease } from './kit';

/** How far it has frozen, as it's seen, 0..1: a bloom of rime while it's going, all of it once the rules call it frozen. Shared by whatever's drawn with it, so nothing is made again. */
export const FROZEN = { uFrozen: { value: 0 } };
export const rimeOf = (g: { s: Pick<Game['s'], 'frost'> }) => ease(0.25, 0.7, g.s.frost ?? 0);
/** Follows the rules' own, over a second or two: it never jumps. */
export function rime(g: Game, dt: number) { const u = FROZEN.uFrozen, to = rimeOf(g); u.value += (to - u.value) * Math.min(1, dt * 1.5); if (Math.abs(to - u.value) < 0.002) u.value = to; }
/** Crystals first in the hollows of its own grain and along whatever faces up or out, then nearly all over, with a few glints. */
export const RIMED = {
  uniforms: FROZEN, pars: 'uniform float uFrozen;',
  color: `if (uFrozen > 0.0) {
        vec3 n = normalize(vWN); vec2 q = vWP.xy + vWP.zx * vec2(0.7, 1.3); float grey = dot(diffuseColor.rgb, vec3(0.3333));
        float fern = vnoise(q * 95.0) * 0.5 + vnoise(q.yx * 260.0 + 3.0) * 0.5, lie = 0.42 + 0.3 * n.y + 0.4 * (vnoise(q * 17.0 + 9.0) - 0.5);
        float on = uFrozen * smoothstep(1.35 - 0.6 * uFrozen, 1.75 - 0.6 * uFrozen, fern + lie);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * vec3(1.1, 1.16, 1.24) + 0.03, 0.42 * uFrozen);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.56, 0.62) * (0.7 + 0.5 * fern), on * 0.75);
      }`,
};
