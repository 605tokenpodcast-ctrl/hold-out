/** Felling, sawing and splitting. */
import { bump, down, hand, path, ramp, tool, type Act } from '../acts';
import { play } from '../moves';
import type { Job } from './index';

/** The body of somebody chopping (79_01), all but the arms and feet. */
const BODY = ['py', 'px', 'pz', 'pyaw', 'proll', 'lean', 'twist', 'roll', 'nod', 'turn', 'tilt', 'fpL', 'fpR'] as const;
/** Where in the recording a stroke of ours is: ours lands at LAND, and hurries the part where he stands and looks at what he's done. */
const LAND = 0.6, chopped = (u: number) => path(u, [[0, 0.04], [0.16, 0.2], [LAND, 0.638], [0.76, 0.75], [1, 1.04]])[0];

const fell: Act = {
  into: 420, beat: 1180, out: 700, least: 2, most: 4, spot: [-0.12, 0.74, -1.12], toward: [-0.95, -0.3], flies: 'wood',
  start: [{ at: 0.4, what: 'grab', k: 0.4 }], beats: [{ at: LAND - 0.12, what: 'swing' }, { at: LAND, what: 'strike' }, { at: 0.93, what: 'free', k: 0.6 }],
  pose(h, c, x) {
    const u = c.u, q = chopped(u), bite = bump(LAND + 0.03, 0.035, u);
    play(h, 'chop', q, BODY);
    // The left foot nearer the tree, the right one back and turned out, its heel coming up as the hips go through.
    Object.assign(h, { fxL: -0.17, fzL: -0.16, fxR: 0.2, fzR: 0.22, faL: 0.06, faR: 0.55, kL: 0.2, kR: 0.22, fpL: 0, fpR: Math.max(0, h.pyaw) * 1.6 });
    h.pz -= 0.04; h.py -= 0.03 + bite * 0.015; h.twist *= 1.15; h.pyaw -= 0.06; h.nod += 0.1;
    // The hands go round by the right hip and up behind the shoulder; the head of the axe hangs back, and whips over last.
    const [px, py, pz] = path(u, [[0, 0.03, 0.96, -0.55], [0.12, 0.12, 1.02, -0.5], [0.3, 0.4, 1.08, -0.2], [0.42, 0.34, 1.5, -0.06], [0.5, 0.12, 1.66, -0.16], [0.555, 0.04, 1.36, -0.46], [LAND, 0.0, 0.95, -0.55], [0.7, 0.0, 0.94, -0.55], [0.85, 0.01, 0.95, -0.55]], true);
    const [du, dv, dw] = path(u, [[0, -0.05, -0.05, -1], [0.12, 0.3, 0.1, -0.95], [0.3, 0.75, 0.25, 0.5], [0.42, 0.45, 0.45, 0.8], [0.5, 0.2, 0.62, 0.72], [0.555, 0.1, 0.9, -0.55], [LAND, -0.1, -0.16, -1], [0.7, -0.1, -0.16, -1], [0.85, -0.08, -0.12, -1]], true);
    const near = path(u, [[0, 0.02], [0.3, -0.2], [0.45, -0.12], [LAND, 0.0], [0.8, 0]], true)[0]; // the right hand slides up to the head to lift it, and down again as it falls
    tool(h, x, 'axe', [px, py, pz], [du, dv, dw], path(u, [[0, -0.7, -0.7, 0], [0.3, -0.1, -0.9, -0.3], [0.45, -0.3, 0.6, -0.8], [0.555, -0.5, -0.5, -0.8], [LAND, -0.72, -0.68, 0.1], [0.85, -0.72, -0.68, 0.1]], true) as [number, number, number], [0.2, near]);
  },
};
const saw: Act = {
  into: 620, beat: 880, out: 800, least: 2, most: 4, spot: [0.02, 0.5, -0.72], low: 'knee', flies: 'wood',
  beats: [{ at: 0.02, what: 'pull' }, { at: 0.5, what: 'push' }],
  pose(h, c, x) {
    const a = c.u * Math.PI * 2, s = Math.cos(a + 0.35 * Math.sin(a)), long = 0.2 * (1 + 0.1 * c.vary(1)) * c.go;
    down(h, 'knee', c.go, { lean: 0.5, nod: 0.42 });
    h.px += s * 0.03; h.pyaw -= s * 0.1; h.twist = 0.05 - s * 0.24; h.lean -= s * 0.05; h.roll = -s * 0.05; h.turn = -0.2; h.kL += s * 0.05;
    tool(h, x, 'saw', [0.4 + s * long, 0.52 + Math.sin(a) * 0.006, -0.6 + s * 0.03], [-1, s * 0.03, -0.14], [-0.14, -0.1, -1], [NaN, 0]);
    hand(h, 'L', [-0.2, 0.92, -0.58], [0.15, 1, 0.1], ramp(0.5, 1, c.go), 0.3);
  },
};
export const acts = { 'fell-axe': fell, 'fell-saw': saw } satisfies Record<string, Act>;
export function pick({ id, tool }: Job): string | null {
  if (id === 'fell' || id === 'snag') return tool === 'saw' ? 'fell-saw' : 'fell-axe';
  return null;
}
